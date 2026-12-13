'use strict';
// help-agent/lib/tla-whales-tool.js 1.2.0 (2026-11-27, v1.27.0) — TLA Whales as a bot tool.
// 1.2.0: what the page gained in 1.2.0 — an account's last 12 rounds (claims and their worth, deposits, withdrawals), how often it
//   acts (moves a week, given from 7 up), and the value of its Alliance positions then and now where the record agrees with the chain.
// 1.1.0: what the page gained in 1.1.0 — how each account holds a pool (staked directly: rewards paid out as LUNA to claim; amplified:
//   rewards compounded back), a pool list cut to one kind (held = direct | amplified), each account's voting power, the votes it gives
//   the pool and the bribes it placed on it, a pool's votes and bribes with the part that comes from its own holders, and a new action
//   voters (who holds the voting power, where each points it, and whether it holds liquidity in those pools).
//
// Owner: a community member asked the bot for a pool's top depositors and whether the liquidity is the team's or the community's;
// it could not answer. This tool reads the SAME file tla-whales.html renders (tla-core tla-whales/current.json — every account
// holding a pool's staked liquidity, read from the chain) and returns FACTS ONLY:
//   pool     — one pool: its largest accounts (share, value, how held, since when, what they did lately), how concentrated it is,
//              and how much of the pool the list explains
//   overview — all pools together: how many accounts, the share of the largest 1 / 5 / 10 / 25, the split by what the chain says
//              (verified label · registered name · no name · not attributed), and the rewards the listed accounts have claimed
//   account  — one address: every pool it holds, its share and value in each, and what the public record holds for it
//   voters   — every voter by voting power: where it points its votes, the liquidity it holds, the share of its votes on pools it holds
// It names an account only as the file does (a name the account registered, or a label the address catalog verified). It never says
// who owns an unlabelled account and never sorts accounts into "team" or "community". Pure over an injected fetchJson; cached 10 min.

const CORE = 'https://raw.githubusercontent.com/thealliancedao/tla-core/main';
const PAGE = 'https://theadao.com/tla-whales.html';
const VERSION = 'tla-whales-tool-1.4.0';   // 1.4.0 (2026-12-13): then_now also gives what staying is worth (LUNA a week then / now per group) and the largest earners (tla-whales/earning.json) ·   // 1.3.0 (2026-12-13): action then_now — the page's Leaving & staying view (tla-whales/then-now.json)
const FAST = 7;   // the page's line: seven or more moves a week
const ACT_NOTE = 'last_12_rounds = this account\'s claims (worth on the day), deposits and withdrawals across the whole Alliance in the last 12 weekly rounds. moves_per_week = deposits + withdrawals + claims a week over the last 8 rounds; seven or more is usually automated — give the count, never say who or what runs the account. Nothing here says what was done with LUNA after a claim (kept, swapped, sent away): that is not in the data.';
const recent = (x) => (x && x.r12 ? { rewards_claimed_usd: x.r12.clm_usd, claims: x.r12.clm, deposits: x.r12.dep, withdrawals: x.r12.wdr } : undefined);
const VB_NOTE = 'Voting power comes from locked LUNA, not from liquidity. Voting for a pool one holds, or bribing it, is what the system is built for: give the figures and no judgement. Bribe dollars are the value on the day placed; a bribe in a token with no price on the record is counted as a bribe but is not in any dollar figure (see unpriced).';
const HELD_NOTE = 'staked directly = the rewards are paid out as LUNA, which the account claims; amplified (through the pool\'s amp token) = the rewards are compounded back into the pool, nothing is claimed';
const npTxt = (np) => (np && np.length ? np.map((t) => (typeof t === 'string' ? t : t.amount > 0 ? `${t.amount >= 1 ? Math.round(t.amount * 100) / 100 : Number(t.amount.toPrecision(3))} ${t.sym}` : t.sym)).join(', ') : undefined);
const whoV = (x) => ({ shown_as: x.label || x.name || x.briber_label || short(x.a), address: x.a, name_kind: x.label ? 'verified label' : x.name ? 'registered name' : x.briber_label ? 'name on the public bribe record' : 'no name', is_contract: x.kind === 'contract' || undefined });
const TTL = 10 * 60 * 1000;
const NOTE = 'A name is one the account registered itself; a label is one the address catalog verified. Every other account is an address only: "no name" is neither "community" nor "team", one person or organisation may hold several, and a contract holds for others.';
let cache = { at: 0, doc: null };
const r2 = (x) => (x == null ? null : Math.round(x * 100) / 100), r0 = (x) => (x == null ? null : Math.round(x));
const short = (a) => (a && a.length > 16 ? a.slice(0, 9) + '…' + a.slice(-5) : a || '');
const isAddr = (a) => /^terra1(?:[0-9a-z]{38}|[0-9a-z]{58})$/.test(a || '');
const epochDay = (n) => new Date(Date.UTC(2022, 9, 31) + n * 7 * 864e5).toISOString().slice(0, 10);   // a round starts on a Monday 00:00 UTC
const TREND = { adding: 'adding (deposits, no withdrawals, in the last 8 rounds)', reducing: 'taking out (withdrawals, no deposits, in the last 8 rounds)', both: 'in and out (deposits and withdrawals in the last 8 rounds)', holding: 'holding (no deposit or withdrawal in the last 8 rounds)' };

async function load(opts) {
  if (opts && opts.doc) return opts.doc;
  if (cache.doc && Date.now() - cache.at < TTL && !(opts && opts.fetchJson)) return cache.doc;
  const fj = (opts && opts.fetchJson) || (async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'tla-help-agent' } }); if (!r.ok) return null; return r.json(); });
  let d = null; try { d = await fj(`${CORE}/tla-whales/current.json`); } catch (e) { d = null; }
  if (d && Array.isArray(d.pools)) cache = { at: Date.now(), doc: d };
  return d && Array.isArray(d.pools) ? d : null;
}
// 1.3.0 — the Leaving & staying view's file. Counts and sums only; it holds no account.
let cacheTN = { at: 0, doc: null };
async function loadTN(opts) {
  if (opts && 'tn' in opts) return opts.tn;
  if (cacheTN.doc && Date.now() - cacheTN.at < TTL && !(opts && opts.fetchJson)) return cacheTN.doc;
  const fj = (opts && opts.fetchJson) || (async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'tla-help-agent' } }); if (!r.ok) return null; return r.json(); });
  let d = null; try { d = await fj(`${CORE}/tla-whales/then-now.json`); } catch (e) { d = null; }
  const good = d && d.now && Array.isArray(d.pools) && d.holders; if (good) cacheTN = { at: Date.now(), doc: d };
  return good ? d : null;
}
let cacheEA = { at: 0, doc: null };
async function loadEA(opts) {
  if (opts && 'ea' in opts) return opts.ea;
  if (cacheEA.doc && Date.now() - cacheEA.at < TTL && !(opts && opts.fetchJson)) return cacheEA.doc;
  const fj = (opts && opts.fetchJson) || (async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'tla-help-agent' } }); if (!r.ok) return null; return r.json(); });
  let d = null; try { d = await fj(`${CORE}/tla-whales/earning.json`); } catch (e) { d = null; }
  const good = d && d.accounts && d.since; if (good) cacheEA = { at: Date.now(), doc: d };
  return good ? d : null;
}
const EARN_NOTE = 'LUNA a week = each account\'s share of each pool × the LUNA that pool is paid a week, on the first read and now. In LUNA, so a price move is not a gain. An estimate from shares, before the take rate — not a record of claims. An address is not a person: one person or organisation may hold several, and a contract holds for others.';
const TN_NOTE = 'These are counts and sums, the same for every pool and account. They do not say why anyone moved, and the file names no account. A reward rate rises when dollars leave because the LUNA paid each week is shared by the dollars still staked; the rate here is before the take rate and without trading fees. "Left" = under 5% of an account\'s value on the first read remains; "cut" = under 75%; value moves with prices too.';
function thenNow(t, input, ea, names) {
  const win = (w) => ({ compared_with: w.d, staked_usd_then: w.staked_usd, reward_rate_pct_then: w.apr_pct, rewards_a_week_usd_then: w.weekly_rewards_usd, luna_usd_then: w.luna_usd, pools_then: w.pools, change_usd: w.change_usd,
    of_which: { liquidity_taken_out_or_added_usd: w.because.liquidity_usd, prices_usd: w.because.price_usd, pools_off_the_reward_list_usd: w.because.pools_dropped_usd, pools_that_joined_usd: w.because.pools_joined_usd } });
  const H = t.holders, lim = Math.min(25, Math.max(1, parseInt(input.limit || 8, 10) || 8)); const want = String(input.pool || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const row = (p) => ({ pool: p.name, bucket: p.bucket, dex: p.dex, staked_usd_now: p.now.usd, reward_rate_pct_now: p.now.apr_pct, rewards_a_week_usd: p.now.weekly_rewards_usd,
    days_30: p.d30 ? { staked_usd: p.d30.usd, reward_rate_pct: p.d30.apr_pct, lp_staked_change_pct: p.lp_change_pct.d30 } : 'not on the reward list then', days_90: p.d90 ? { staked_usd: p.d90.usd, reward_rate_pct: p.d90.apr_pct, lp_staked_change_pct: p.lp_change_pct.d90 } : 'not on the reward list then',
    accounts: p.holders ? { now: p.holders.now.n, then: p.holders.then ? p.holders.then.n : undefined, largest_share_pct_now: p.holders.now.top1_pct, largest_share_pct_then: p.holders.then ? p.holders.then.top1_pct : undefined, since: H.since } : undefined,
    largest_accounts_rewards_a_week_usd: p.largest_holder_weekly_usd == null ? undefined : p.largest_holder_weekly_usd, link: `${PAGE}?pool=${encodeURIComponent(p.name || '')}` });
  const pools = want ? t.pools.filter((p) => String(p.name || '').toLowerCase().replace(/[^a-z0-9]/g, '').includes(want) || String(p.name || '').toLowerCase().split('-').reverse().join('').replace(/[^a-z0-9]/g, '') === want) : t.pools;
  return { source: 'tla-whales/then-now.json — the daily reward-rate record beside the daily whales read', figures_of: t.as_of, holders_read_at: H.read_at, tool: VERSION, note: TN_NOTE,
    now: { staked_usd: t.now.staked_usd, reward_rate_pct: t.now.apr_pct, rewards_a_week_usd: t.now.weekly_rewards_usd, luna_usd: t.now.luna_usd, pools: t.now.pools },
    days_30: win(t.d30), days_90: win(t.d90),
    accounts: { counted_from_usd: 50, since: H.since, then: H.then.accounts_n, now: H.now.accounts_n, moved_since: H.moved_since, moved: H.moved ? { left: H.moved.left, cut: H.moved.cut, about_the_same: H.moved.same, added: H.moved.added, new: H.moved.new } : undefined,
      share_of_staked_held_by_largest_1_5_10_pct: { then: H.then.top_pct, now: H.now.top_pct }, share_of_weekly_rewards_to_largest_1_5_10_pct: H.rewards_now.top_pct },
    staked_by_verified_label: H.groups.map((g) => ({ label: g.label, then_usd: g.then_usd, now_usd: g.now_usd })), labels_note: 'only labels the public address catalog has verified; most accounts have none, and an organisation or person may hold unlabelled accounts — "no label" is neither community nor team',
    pools: (want ? pools : pools.slice(0, lim)).map(row), pools_matched: want ? pools.length : undefined, more: !want && t.pools.length > lim ? `${t.pools.length - lim} more pool(s) — on the page` : undefined,
    what_staying_is_worth: H.earning ? (() => { const g = H.earning, grp = (v) => ({ accounts: v.accounts, luna_a_week_then: v.luna_wk_then, luna_a_week_now: v.luna_wk_now });
      return { since: g.since, all_pools_paid_luna_a_week: { then: g.all_luna_wk_then, now: g.all_luna_wk_now }, stayed_about_the_same: grp(g.about_the_same), added: grp(g.added), cut: grp(g.cut), left: grp(g.left), new: grp(g.new), note: EARN_NOTE,
        largest_earners_now: ea && ea.since === g.since ? Object.entries(ea.accounts).sort((x, y) => y[1].luna_wk[1] - x[1].luna_wk[1]).slice(0, Math.min(Math.max(lim, 10), 15)).map(([a, v], i) => Object.assign({ rank: i + 1 }, names(a), { did: { same: 'stayed about the same', added: 'added', cut: 'cut', left: 'left', new: 'new' }[v.c], staked_usd_then: v.usd[0], staked_usd_now: v.usd[1], luna_a_week_then: v.luna_wk[0], luna_a_week_now: v.luna_wk[1], pct_of_all_rewards_now: g.all_luna_wk_now ? r2(v.luna_wk[1] / g.all_luna_wk_now * 100) : undefined })) : undefined }; })() : undefined,
    repaired_pool_days: t.repaired_pool_days || undefined, weekly_series: input.series ? t.series : undefined, link: PAGE + '?view=flow' };
}
const livePools = (d) => d.pools.filter((p) => p.holders && p.holders.length);
const valueOf = (h, P) => (P.staked_usd == null ? null : h.pct / 100 * P.staked_usd);
const who = (h) => ({ shown_as: h.label || h.name || short(h.a), address: h.a, name_kind: h.label ? 'verified label' : h.name ? 'registered name' : 'no name', organisation: h.label ? h.protocol || undefined : undefined, is_contract: h.kind === 'contract' || undefined });
const base = (d) => ({ source: 'tla-whales/current.json — read from the chain', read_at: d.capturedAt, round: d.epoch, tool: VERSION, note: NOTE });
function findPools(d, q) { const s = String(q || '').trim().toLowerCase(); if (!s) return []; const L = livePools(d);
  const exact = L.filter((p) => p.key.toLowerCase() === s || p.key.toLowerCase().endsWith(':' + s)); if (exact.length) return exact;   // by the pool's own key; a NAME is matched by its parts, so "Capa-Luna" finds LUNA-CAPA as well as CAPA-LUNA, the larger first
  const norm = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9.]+/g, ' ').trim().split(' ').sort().join(' ');   // "luna astro", "ASTRO/LUNA", "Astro-Luna" are one pool
  const byParts = L.filter((p) => norm(p.name) === norm(s)); if (byParts.length) return byParts;
  return L.filter((p) => String(p.name || '').toLowerCase().includes(s)); }
function poolBrief(P, d, n, held) { const AC = d.accounts || {}; const f = held === 'direct' ? 'direct_pct' : held === 'amplified' ? 'amp_pct' : 'pct'; const rows = f === 'pct' ? P.holders : P.holders.filter((h) => h[f] > 0).sort((x, y) => y[f] - x[f] || (x.a < y.a ? -1 : 1));
  const dS = P.holders.reduce((t, h) => t + (h.direct_pct || 0), 0), aS = P.holders.reduce((t, h) => t + (h.amp_pct || 0), 0); const V = P.votes, B = P.bribes;
  const top = (k) => r2(P.holders.slice(0, k).reduce((t, h) => t + h.pct, 0)); const na = (P.not_attributed.direct_pct || 0) + (P.not_attributed.amp_pct || 0);
  const notes = []; if (!P.complete) notes.push('this pool was NOT read to the end (' + (P.why_incomplete || []).join('; ') + ') — an account missing from the list may still hold a stake');
  if (na > 0.5) notes.push(`${r2(na)}% of the pool is NOT ATTRIBUTED${P.amp_token_missing ? ' — the compounder holds that part and lists no amp token for it, so the chain gives no list of whose it is' : ' — staked by accounts the read did not find'}; it is not spread over the accounts listed`);
  if (P.amp_check && P.amp_check.stated_over_staked != null && Math.abs(P.amp_check.stated_over_staked - 1) > 0.005) notes.push(`the amp tokens outstanding × the compounder's stated rate come to ${r2(P.amp_check.stated_over_staked * 100)}% of what it has staked here; shares are of the staked amount; the data does not say why they differ`);
  return { pool: P.name, bucket: P.bucket, dex: P.dex, status: P.status || undefined, staked_usd: r0(P.staked_usd), accounts_holding: P.holders_n, largest_pct: r2(P.holders[0].pct), top5_pct: top(5), top10_pct: top(10), auto_compounding_pct: r2(P.amplified_pct), list_explains_pct: r2(P.attributed_pct), notes: notes.length ? notes : undefined,
    how_it_is_held: { staked_directly_pct: r2(dS), accounts_staking_directly: P.holders.filter((h) => h.direct_pct).length, amplified_pct: r2(aS), accounts_holding_amplified: P.holders.filter((h) => h.amp_pct).length, meaning: HELD_NOTE },
    votes_on_this_pool: V ? { votes: V.vp, voters: V.voters, pct_from_accounts_that_hold_it: V.from_holders_pct, largest_voters: (V.top || []).slice(0, n > 15 ? 3 : 5).map((x) => Object.assign(whoV(x), { votes: x.vp, pct_of_the_pools_votes: x.pct, holds_this_pool: !!x.holds })) } : undefined,
    bribes_on_this_pool: B ? { usd_when_placed: B.usd, bribes: B.n, bribers: B.bribers, pct_of_priced_dollars_from_accounts_that_hold_it: B.usd ? B.from_holders_pct : undefined, unpriced: npTxt(B.unpriced), largest_bribers: (B.top || []).slice(0, n > 15 ? 3 : 5).map((x) => Object.assign(whoV(x), { usd_when_placed: x.usd || (x.np ? 'no price on the record' : 0), bribes: x.n, unpriced: npTxt(x.np), holds_this_pool: !!x.holds })) } : undefined,
    votes_and_bribes_note: V || B ? VB_NOTE : undefined, list_is: f === 'pct' ? 'every account, by its whole share' : held === 'direct' ? 'only accounts staking directly, ranked by that part' : 'only accounts holding the amp token, ranked by that part',
    top_accounts: rows.slice(0, n).map((h, i) => Object.assign({ rank: i + 1 }, who(h), { share_of_pool_pct: r2(h[f]), value_usd: r0(P.staked_usd == null ? null : h[f] / 100 * P.staked_usd), held: h.direct_pct && h.amp_pct ? `${r2(h.direct_pct)}% staked directly + ${r2(h.amp_pct)}% through the amp token` : h.amp_pct ? 'through the amp token (auto-compounding)' : 'staked directly',
      first_deposit_here: h.since != null ? epochDay(h.since) : i < 10 ? 'none on the public record (holds the amp token, which can be bought or received)' : 'none on the public record', weeks_in: h.since != null && d.epoch ? d.epoch - h.since : undefined, deposits_here: h.dep, withdrawals_here: h.wdr, last_8_rounds: h.trend ? (i < 10 ? TREND[h.trend] : TREND[h.trend].split(' (')[0]) : undefined, moves_per_week: AC[h.a] && AC[h.a].mpw >= FAST ? AC[h.a].mpw : undefined, voting_power: AC[h.a] && AC[h.a].vp ? AC[h.a].vp : undefined, votes_it_gives_this_pool: h.vote_vp || undefined, bribed_this_pool: h.brb_n ? { usd_when_placed: h.brb_usd || (h.brb_np ? 'no price on the record' : 0), bribes: h.brb_n, unpriced: npTxt(h.brb_np) } : undefined })),
    more: rows.length > n ? `${rows.length - n} more account(s) — on the page` : undefined, link: `${PAGE}?pool=${encodeURIComponent(P.name || '')}` }; }

async function run(input, opts) {
  input = input || {}; const action = String(input.action || 'overview');
  if (action === 'then_now') { const t = await loadTN(opts); if (!t) return { error: 'the then-and-now figures could not be read just now (tla-whales/then-now.json) — try again shortly', page: PAGE + '?view=flow' }; const [ea, d0] = await Promise.all([loadEA(opts), load(opts).catch(() => null)]); const idx = new Map(); if (d0) for (const P of d0.pools) for (const h of P.holders || []) if (!idx.has(h.a)) idx.set(h.a, h); return thenNow(t, input, ea, (a) => who(idx.get(a) || { a })); }
  const d = await load(opts);
  if (!d) return { error: 'the whale list could not be read just now (tla-whales/current.json) — try again shortly', page: PAGE };
  const L = livePools(d); const lim = Math.min(25, Math.max(1, parseInt(input.limit || 10, 10) || 10)); const hq = String(input.held || '').toLowerCase(); const held = /^direct/.test(hq) ? 'direct' : /^amp/.test(hq) ? 'amplified' : null; const VT = d.voting && Array.isArray(d.voting.list) ? d.voting : null;
  if (action === 'pool') { const hits = findPools(d, input.pool); if (!hits.length) return Object.assign(base(d), { error: `no pool named "${String(input.pool || '').slice(0, 40)}" holds staked liquidity`, pools: L.slice(0, 40).map((p) => p.name), page: PAGE });
    const out = Object.assign(base(d), { matched: hits.length, pools: hits.slice(0, 3).map((P) => poolBrief(P, d, hits.length > 1 ? Math.min(lim, 5) : Math.min(lim, 20), held)) }); /* a pool row now carries votes and bribes too: 20 rows keep the answer under the server's cut */ if (hits.length > 1) out.same_name = 'more than one pool carries this name (different DEX or bucket) — say which one each figure is for'; if (hits.length > 3) out.more_pools = hits.slice(3).map((p) => `${p.name} (${p.dex})`); return out; }
  // accounts across pools
  const by = new Map(); for (const P of L) for (const h of P.holders) { const e = by.get(h.a) || by.set(h.a, { h, usd: 0, dusd: 0, ausd: 0, rows: [] }).get(h.a); const v = valueOf(h, P) || 0; e.usd += v; e.dusd += (h.direct_pct || 0) / 100 * (P.staked_usd || 0); e.ausd += (h.amp_pct || 0) / 100 * (P.staked_usd || 0); e.rows.push({ P, h, v }); }
  const AC = d.accounts || {}; const total = L.reduce((t, p) => t + (p.staked_usd || 0), 0); const list = [...by.values()].sort((x, y) => y.usd - x.usd); const share = (v) => (total ? r2(v / total * 100) : null);
  const ownShare = (v) => { const e = by.get(v.a); const to = v.to || [], sum = to.reduce((t, x) => t + x.bps, 0); if (!e || !sum) return null; const keys = new Set(e.rows.map((r) => r.P.key)); return r2(to.filter((x) => keys.has(x.key)).reduce((t, x) => t + x.bps, 0) / sum * 100); };
  const voterRow = (v, i, nTo) => { const e = by.get(v.a), keys = e ? new Set(e.rows.map((r) => r.P.key)) : new Set(); return Object.assign({ rank: i + 1 }, whoV(v), { voting_power: v.vp, pct_of_all_voting_power: v.pct, points_its_votes_at: (v.to || []).slice(0, nTo).map((x) => `${x.name || short(x.key)} ${r2(x.bps / 100)}%${x.bucket ? ' of its ' + x.bucket + ' votes' : ''}${keys.has(x.key) ? ' (holds it)' : ''}`), liquidity_it_holds_usd: e ? r0(e.usd) : 'none', pct_of_its_votes_on_pools_it_holds: ownShare(v) == null ? undefined : ownShare(v), bribes_placed: v.brb_n ? { usd_when_placed: v.brb_usd || (v.brb_np ? 'no price on the record' : 0), bribes: v.brb_n, unpriced: npTxt(v.brb_np) } : undefined }); };
  if (action === 'voters') { if (!VT) return Object.assign(base(d), { error: 'this read carries no voting data', page: PAGE }); const VL = VT.list; const hv = VL.filter((v) => by.has(v.a)); const topV = (n) => r2(VL.slice(0, n).reduce((t, v) => t + v.pct, 0));
    return Object.assign(base(d), { total_voting_power: VT.total_vp, voters: VL.length, largest_voter_pct: topV(1), top5_pct: topV(5), top10_pct: topV(10), votes_as_of: VT.votes_as_of || undefined, voters_that_also_hold_liquidity: { accounts: hv.length, pct_of_all_voting_power: r2(hv.reduce((t, v) => t + v.vp, 0) / (VT.total_vp || 1) * 100) }, votes_and_bribes_note: VB_NOTE,
      largest_voters: VL.slice(0, lim).map((v, i) => voterRow(v, i, lim > 12 ? 3 : 6)), more: VL.length > lim ? `${VL.length - lim} more voter(s) — on the page` : undefined, link: PAGE + '?view=vote' }); }
  if (action === 'account') { const a = String(input.address || '').trim(); if (!isAddr(a)) return Object.assign(base(d), { error: 'give a full terra1… address' }); const e = by.get(a);
    const vv = VT ? VT.list.findIndex((v) => v.a === a) : -1; const voting = vv >= 0 ? voterRow(VT.list[vv], vv, 16) : 'no voting power (no TLA lock) on this read';
    if (!e) return Object.assign(base(d), { address: a, holds: 'no staked liquidity in any pool on this read', voting, record: AC[a] || undefined, page: PAGE });
    const x = AC[a]; return Object.assign(base(d), { account: who(e.h), rank_by_staked_value: list.indexOf(e) + 1, staked_value_usd: r0(e.usd), share_of_all_staked_pct: share(e.usd), staked_directly_usd: r0(e.dusd), amplified_usd: r0(e.ausd), held_meaning: HELD_NOTE,
      pools: e.rows.sort((p, q) => q.v - p.v).slice(0, 20).map((r) => ({ pool: r.P.name, dex: r.P.dex, share_of_pool_pct: r2(r.h.pct), value_usd: r0(r.v), held: r.h.direct_pct && r.h.amp_pct ? 'both' : r.h.amp_pct ? 'amplified' : 'staked directly', votes_it_gives_this_pool: r.h.vote_vp || undefined, bribed_this_pool_usd: r.h.brb_n ? (r.h.brb_usd || (r.h.brb_np ? 'no price on the record' : 0)) : undefined, first_deposit_here: r.h.since != null ? epochDay(r.h.since) : undefined, last_8_rounds: r.h.trend ? TREND[r.h.trend] : undefined })),
      across_the_alliance: x ? { deposits: x.dep, withdrawals: x.wdr, claims: x.clm, claims_worth_usd_on_the_day: x.clm_usd, first_event: x.first, last_event: x.last } : 'nothing on the public flow record (amp tokens compound by themselves — holding them involves no claim)',
      last_12_rounds: recent(x), moves_per_week: x && x.mpw != null ? x.mpw : undefined, position_value_on_the_public_record: x && x.val ? { at_round: x.val.e0, then_usd: x.val.usd[0], now_usd: x.val.now } : x && x.val_ok === false ? `the record says $${x.val_rec}, the chain $${r0(e.usd)} — they differ by more than 10%, so no history is given` : undefined, activity_note: ACT_NOTE,
      voting, bribes_placed: x && x.brb_n ? { usd_when_placed: x.brb_usd || (x.brb_np ? 'no price on the record' : 0), bribes: x.brb_n, pools: x.brb_pools, first: x.brb_first, last: x.brb_last, unpriced_tokens: npTxt(x.brb_np) } : 'none on the record', votes_and_bribes_note: VB_NOTE, link: PAGE + '?view=all' }); }
  const cut = (f) => list.filter(f).reduce((t, e) => t + e.usd, 0); const ver = cut((e) => e.h.label), nam = cut((e) => !e.h.label && e.h.name), pl = cut((e) => !e.h.label && !e.h.name), nA = Math.max(0, total - list.reduce((t, e) => t + e.usd, 0));
  const prot = new Map(); for (const e of list) if (e.h.label) prot.set(e.h.protocol || e.h.label, (prot.get(e.h.protocol || e.h.label) || 0) + e.usd);
  const clm = (e) => (AC[e.h.a] && AC[e.h.a].clm_usd) || 0; const claimed = list.reduce((t, e) => t + clm(e), 0), CA = d.claims_all || {}; const topN = (n) => share(list.slice(0, n).reduce((t, e) => t + e.usd, 0));
  return Object.assign(base(d), { pools: L.length, staked_usd: r0(total), accounts_holding: list.length, largest_account_pct: topN(1), top5_pct: topN(5), top10_pct: topN(10), top25_pct: topN(25),
    who_by_what_the_chain_says: { verified_label_pct: share(ver), registered_name_pct: share(nam), no_name_pct: share(pl), not_attributed_pct: share(nA), verified_by_organisation: [...prot.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ organisation: k, pct: share(v) })) },
    rewards_claimed: { by_listed_accounts_usd: r0(claimed), all_time_on_record_usd: CA.usd == null ? null : CA.usd, listed_share_pct: CA.usd ? r2(claimed / CA.usd * 100) : null, how: 'claims across the whole Alliance, each valued on the day it was made; a claim is not tied to one pool' },
    how_it_is_held: { staked_directly_pct: share(list.reduce((t, e) => t + e.dusd, 0)), accounts_staking_directly: list.filter((e) => e.dusd > 0.005).length, amplified_pct: share(list.reduce((t, e) => t + e.ausd, 0)), accounts_holding_amplified: list.filter((e) => e.ausd > 0.005).length, meaning: HELD_NOTE },
    holders_that_vote: VT ? (() => { const w = list.filter((e) => AC[e.h.a] && AC[e.h.a].vp > 0); return { accounts: w.length, pct_of_staked_value_they_hold: share(w.reduce((t, e) => t + e.usd, 0)), pct_of_all_voting_power_they_hold: r2(w.reduce((t, e) => t + AC[e.h.a].vp, 0) / (VT.total_vp || 1) * 100) }; })() : undefined,
    last_12_rounds: (() => { const w = list.filter((e) => AC[e.h.a] && AC[e.h.a].r12); if (!w.length) return undefined; const cl = w.filter((e) => AC[e.h.a].r12.clm > 0), fast = list.filter((e) => AC[e.h.a] && AC[e.h.a].mpw >= FAST); return { accounts_that_claimed: cl.length, rewards_claimed_usd: r0(cl.reduce((t, e) => t + AC[e.h.a].r12.clm_usd, 0)), of_them_with_no_deposit: cl.filter((e) => !AC[e.h.a].r12.dep).length, accounts_acting_7_or_more_times_a_week: fast.length, pct_of_staked_value_those_hold: share(fast.reduce((t, e) => t + e.usd, 0)), note: ACT_NOTE }; })(),
    holders_that_bribe: (() => { const w = list.filter((e) => AC[e.h.a] && AC[e.h.a].brb_n > 0); return { accounts: w.length, pct_of_staked_value_they_hold: share(w.reduce((t, e) => t + e.usd, 0)) }; })(), votes_and_bribes_note: VB_NOTE,
    largest_accounts: (held ? list.filter((e) => (held === 'direct' ? e.dusd : e.ausd) > 0).sort((x, y) => (held === 'direct' ? y.dusd - x.dusd : y.ausd - x.ausd)) : list).slice(0, lim).map((e, i) => Object.assign({ rank: i + 1 }, who(e.h), { share_of_all_staked_pct: share(held === 'direct' ? e.dusd : held === 'amplified' ? e.ausd : e.usd), value_usd: r0(held === 'direct' ? e.dusd : held === 'amplified' ? e.ausd : e.usd), staked_directly_usd: held || e.dusd < 0.5 ? undefined : r0(e.dusd), amplified_usd: held || e.ausd < 0.5 ? undefined : r0(e.ausd), voting_power: AC[e.h.a] && AC[e.h.a].vp ? AC[e.h.a].vp : undefined, bribes_placed_usd: AC[e.h.a] && AC[e.h.a].brb_n ? (AC[e.h.a].brb_usd || 'no price on the record') : undefined, pools: e.rows.length, largest_positions: e.rows.slice().sort((p, q) => q.v - p.v).slice(0, lim > 15 ? 2 : 3).map((r) => `${r.P.name} ${r2(r.h.pct)}%`), rewards_claimed_usd: AC[e.h.a] ? r0(AC[e.h.a].clm_usd) : 'none on record' })),
    largest_pools: L.slice(0, lim > 15 ? 6 : 12).map((p) => ({ pool: p.name, dex: p.dex, staked_usd: r0(p.staked_usd), accounts: p.holders_n, largest_pct: r2(p.holders[0].pct) })), link: PAGE + '?view=all' });
}
module.exports = { VERSION, run, _clearCache: () => { cache = { at: 0, doc: null }; cacheTN = { at: 0, doc: null }; cacheEA = { at: 0, doc: null }; }, _internals: { findPools, epochDay, valueOf, PAGE, NOTE, VB_NOTE, HELD_NOTE, ACT_NOTE, FAST } };
