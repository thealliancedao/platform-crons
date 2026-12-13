'use strict';
// help-agent / lib / take-rate-tool.js 1.0.0 (2026-12-13) — the TLA take rate, from the SAME file tla-take-rate.html renders
// (tla-core tla-take-rate/current.json): what the staking contracts have sent to the take recipient since Sept 2024 (valued on the
// day), month by month, in tokens, pool by pool, and what the recipient holds today. Facts only: no verdict on the recipient.
const CORE = 'https://raw.githubusercontent.com/thealliancedao/tla-core/main', PAGE = 'https://theadao.com/tla-take-rate.html', VERSION = 'take-rate-tool-1.0.0', TTL = 10 * 60 * 1000;
let cache = { at: 0, doc: null };
async function load(opts) {
  if (opts && 'doc' in opts) return opts.doc;
  if (cache.doc && Date.now() - cache.at < TTL && !(opts && opts.fetchJson)) return cache.doc;
  const fj = (opts && opts.fetchJson) || (async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'tla-help-agent' } }); if (!r.ok) return null; return r.json(); });
  let d = null; try { d = await fj(`${CORE}/tla-take-rate/current.json`); } catch (e) { d = null; }
  const good = d && d.totals && Array.isArray(d.months) && d.months.length; if (good) cache = { at: Date.now(), doc: d };
  return good ? d : null;
}
const NOTE = 'The amounts are the staking contracts\' own counters (what each has sent to the take recipient per LP token), read at the start of every round. Dollars "on the day" are the value when sent, not today\'s. "implied" = a pool side that had no price that day, counted as equal to the priced side and kept apart. The totals are a floor: xASTRO and a few tokens with no price history are not valued. The page shows where the take is; it does not say what the recipient\'s DAO decided to do with it or why.';
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
function poolRows(d) { const now = d.now ? Object.fromEntries(d.now.lp.map((x) => [x.key, x])) : {}, by = {};
  for (const p of d.pools) { const e = (by[p.key] = by[p.key] || { key: p.key, pool: p.name, buckets: [], sent_usd_on_the_day: 0, implied_part_usd: 0, first: p.first, last: p.last }); e.buckets.push(p.bucket); e.sent_usd_on_the_day += p.usd_on_the_day + (p.usd_implied || 0); e.implied_part_usd += p.usd_implied || 0; if (p.first < e.first) e.first = p.first; if (p.last > e.last) e.last = p.last; }
  return Object.values(by).map((e) => { const n = now[e.key]; return { pool: e.pool || (n && n.name) || e.key.slice(0, 28) + '…', buckets: e.buckets, sent_usd_on_the_day: Math.round(e.sent_usd_on_the_day), of_which_implied_usd: Math.round(e.implied_part_usd) || undefined, first_sent: e.first, last_sent: e.last,
    the_same_lp_today_usd: n ? Math.round(n.sent_usd_today) : 'not valued today', held_now_usd: n ? Math.round(n.held_usd) : undefined, held_pct_of_sent: n ? n.held_pct_of_sent : undefined, what_became_of_it: n ? n.status : undefined, inside_what_is_held: n && n.held_tokens && n.held_usd >= 1 ? n.held_tokens : undefined }; }).sort((a, b) => b.sent_usd_on_the_day - a.sent_usd_on_the_day); }
async function run(input, opts) {
  input = input || {}; const action = String(input.action || 'overview'); const d = await load(opts);
  if (!d) return { error: 'the take-rate record could not be read just now (tla-take-rate/current.json) — try again shortly', page: PAGE };
  const lim = Math.min(30, Math.max(1, parseInt(input.limit || 10, 10) || 10)), t = d.totals, n = d.now;
  const base = { source: 'tla-take-rate/current.json — the staking contracts\' own counters, read from the chain', history_from: d.first_day, history_to: d.last_day, balances_read_at: n ? n.at : null, tool: VERSION, note: NOTE, link: PAGE };
  if (action === 'months') { const ms = d.months.map((m) => ({ month: m.m, usd_on_the_day: Math.round(m.usd_all), implied_usd: Math.round(m.usd_implied || 0), by_bucket: Object.fromEntries(Object.entries(m.usd).map(([k, v]) => [k, Math.round(v)])) })); const yr = {}; for (const m of ms) yr[m.month.slice(0, 4)] = (yr[m.month.slice(0, 4)] || 0) + m.usd_on_the_day + m.implied_usd;
    return Object.assign(base, { by_year_usd_with_implied: yr, months: input.year ? ms.filter((m) => m.month.startsWith(String(input.year))) : ms }); }
  if (action === 'pools' || action === 'pool') { const all = poolRows(d), want = norm(input.pool); const hits = want ? all.filter((p) => norm(p.pool).includes(want) || norm(String(p.pool).split('-').reverse().join('')) .includes(want)) : all;
    if (want && !hits.length) return Object.assign(base, { error: `no pool named "${String(input.pool).slice(0, 40)}" on the take-rate record`, pools: all.slice(0, 30).map((p) => p.pool) });
    return Object.assign(base, { pools_on_record: all.length, pools: hits.slice(0, want ? 5 : lim), more: !want && all.length > lim ? `${all.length - lim} more — on the page` : undefined }); }
  if (action === 'tokens') return Object.assign(base, { what_it_is: 'the tokens inside every LP token sent, with their value on the day', tokens: d.tokens.slice(0, lim + 5).map((x) => ({ token: x.symbol, amount: x.amount, usd_on_the_day: Math.round(x.usd_on_the_day), implied_usd: x.usd_implied ? Math.round(x.usd_implied) : undefined, amount_with_no_price: x.amount_without_a_price })), not_valued: (d.not_valued || []).map((x) => x.why), no_price: (d.unpriced || []).slice(0, 12).map((u) => u.what) });
  if (action === 'holdings') { if (!n) return Object.assign(base, { error: 'today\'s balances are not in the record yet' }); return Object.assign(base, { recipient: n.recipient, held_as_lp_usd: Math.round(n.held_as_lp_usd), held_coins_usd: Math.round(n.held_coins_usd), staked_back_into_tla: n.staked_back_into_tla, what_became_of_what_was_sent: n.by_status,
      largest_lp_holdings: n.lp.filter((x) => x.held_usd > 0).sort((a, b) => b.held_usd - a.held_usd).slice(0, lim).map((x) => ({ pool: x.name, held_usd: Math.round(x.held_usd), sent_there_usd_today: Math.round(x.sent_usd_today), status: x.status, inside: x.held_tokens })), coins: n.coins.filter((c) => c.symbol).slice(0, 12), status_note: '"added to" = it holds more of that LP token than the take sent there; "moved out" = it no longer holds that LP token. The record shows balances, not the transactions that moved them.' }); }
  // overview
  const full = d.months.slice(-4, -1), top = d.months.reduce((a, b) => (b.usd_all + (b.usd_implied || 0) > a.usd_all + (a.usd_implied || 0) ? b : a));
  return Object.assign(base, { the_rate: '10% a year of every LP token staked in the Alliance, taken as LP tokens and sent out every four hours', rounds_read: d.rounds,
    sent_since_start: { usd_with_implied: Math.round(t.usd_with_implied), usd_with_a_price_on_the_day: Math.round(t.usd_on_the_day), usd_implied: Math.round(t.usd_implied), by_bucket_priced: Object.fromEntries(Object.entries(t.by_bucket).map(([k, v]) => [k, Math.round(v)])) },
    lately: { average_month_usd: full.length ? Math.round(full.reduce((a, m) => a + m.usd_all + (m.usd_implied || 0), 0) / full.length) : null, months_averaged: full.map((m) => m.m), highest_month: { month: top.m, usd: Math.round(top.usd_all + (top.usd_implied || 0)) } },
    today: n ? { pace_usd_a_year: n.pace_usd_a_year, staked_in_active_pools_usd: n.staked_in_active_pools_usd, accrued_not_sent_usd: Math.round(n.accrued_not_sent_usd), everything_sent_at_todays_prices_usd: Math.round(n.everything_sent_at_todays_prices_usd), recipient_holds_lp_usd: Math.round(n.held_as_lp_usd), recipient_holds_coins_usd: Math.round(n.held_coins_usd), staked_back_into_tla: n.staked_back_into_tla } : null,
    where_it_goes: n ? { name: n.recipient.name, address: n.recipient.address, is_a_dao_contract: n.recipient.is_contract, also_admin_of_the_staking_contracts: n.recipient.also_admin_of_the_staking_contracts, named_by: 'the TLA address book, role TAKE_RECIPIENT', distributions_read: d.sampled_transactions ? d.sampled_transactions.transactions : undefined, only_recipient_in_all_of_them: d.sampled_transactions ? d.sampled_transactions.sent_to.length === 1 : undefined, since: d.sampled_transactions ? d.sampled_transactions.first_day : undefined } : null,
    largest_sources: poolRows(d).slice(0, 5).map((p) => ({ pool: p.pool, sent_usd_on_the_day: p.sent_usd_on_the_day, what_became_of_it: p.what_became_of_it })), more: 'actions: months (year=) · pools (pool=) · tokens · holdings' });
}
module.exports = { VERSION, run, _clearCache: () => { cache = { at: 0, doc: null }; }, _internals: { PAGE, NOTE, poolRows } };
