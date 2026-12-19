'use strict';
// help-agent / lib / tla-status-tool.js 1.1.1 (2026-12-19) — where the Liquidity Alliance stands today, from the SAME file the
// "Where TLA stands" card of contract-watch.html renders (tla-core contract-watch/tla-status.json): whether the vote locks are
// decommissioned, who owns the address book, the open proposals of the DAO that owns it, Terra's proposals about TLA, who holds
// each role and can upgrade each contract. The chain's answers and the proposals' own words — no verdict, no advice.
// 1.1.0 (owner, 18 Dec: "help users with where we are at today"): `wind_down` — the day the vote locks were opened and the day
// incentives were switched off (the times those proposals were executed), what the take rate still costs a day and when the
// 1.1.1: the DAO point no longer says an amount above the balance fails (an assumption; not tested).
// contracts last took — and `for_a_holder`, the same plain points the guide page tla-wind-down.html makes, with what is not tested.
const CORE = 'https://raw.githubusercontent.com/thealliancedao/tla-core/main', PAGE = 'https://theadao.com/contract-watch.html', GUIDE = 'https://theadao.com/tla-wind-down.html', VERSION = 'tla-status-tool-1.1.1', TTL = 5 * 60 * 1000;
let cache = { at: 0, doc: null };
async function load(opts) {
  if (opts && 'doc' in opts) return opts.doc;
  if (cache.doc && Date.now() - cache.at < TTL && !(opts && opts.fetchJson)) return cache.doc;
  const fj = (opts && opts.fetchJson) || (async (u) => { const r = await fetch(u, { headers: { 'User-Agent': 'tla-help-agent' } }); if (!r.ok) return null; return r.json(); });
  let d = null; try { d = await fj(`${CORE}/contract-watch/tla-status.json`); } catch (e) { d = null; }
  const good = d && d.address_book && d.vote_locks; if (good) cache = { at: Date.now(), doc: d };
  return good ? d : null;
}
async function run(input, opts) {
  input = input || {}; const detail = input.detail === true, d = await load(opts);
  if (!d) return { error: 'the status record could not be read just now (contract-watch/tla-status.json) — try again shortly', page: PAGE };
  const ab = d.address_book, D = d.owner_dao, G = d.terra_governance || { proposals: [] }, admins = {}; for (const c of ab.contracts || []) { const k = c.admin_name || c.admin || 'no admin'; admins[k] = (admins[k] || 0) + 1; }
  const big = D && D.members.length ? Math.max(...D.members.map((m) => m.weight)) : null;
  const out = { source: 'contract-watch/tla-status.json — read from a public node', read_at: d.at, hours_old: Math.round((Date.now() - Date.parse(d.at)) / 36e5 * 10) / 10, tool: VERSION, link: PAGE,
    vote_locks: { decommissioned: d.vote_locks.decommissioned, means: d.vote_locks.decommissioned === true ? 'every lock can be withdrawn by its owner now' : 'locks run to their end date, as before' },
    address_book_owner: { name: ab.owner_name, contract: ab.owner, can: 'assign every role' },
    who_can_upgrade_the_contracts: admins,
    owning_dao: D ? { name: D.name, member_weights: D.members.map((m) => m.weight).sort((a, b) => b - a), weight_needed: D.rule && D.rule.weight_needed, of_total: D.total_weight, passes_without_the_largest_member: D.rule ? D.total_weight - big >= D.rule.weight_needed : null,
      open_proposals: D.proposals.filter((p) => p.status === 'open').map((p) => ({ id: p.id, title: p.title, would_run: p.would_run, in_its_own_words: detail ? p.says : undefined, yes: p.tally.yes, no: p.tally.no, abstain: p.tally.abstain, yes_still_needed: p.yes_still_needed, not_voted_yet: p.not_voted, passes_if_they_vote_yes: p.passes_if_these_vote_yes, expires: p.expires })),
      recent_closed: D.proposals.filter((p) => p.status !== 'open').slice(0, 4).map((p) => ({ id: p.id, title: p.title, status: p.status, executed_at: p.executed_at })) } : null,
    terra_governance: { needs: { turnout_pct: G.quorum_pct, yes_pct_of_yes_no_veto: G.pass_pct, veto_under_pct: G.veto_pct }, proposals: G.proposals.slice(0, detail ? 12 : 6).map((p) => ({ id: p.id, title: p.title, status: p.status, voting_end: p.status === 'VOTING_PERIOD' ? p.voting_end : undefined, yes_pct: p.yes_pct, no_pct: p.no_pct, abstain_pct: p.abstain_pct, veto_pct: p.veto_pct, turnout_pct: p.turnout_pct })) },
    wind_down: wind(d),
    limits: 'What a proposal would do is given as its messages read and as its own text says; nobody here has tested it. A voting account is a tag — never say whose it is. This is a read at read_at: say how old it is, and that the chain may have moved since. No verdict and no advice on what to do with a position.' };
  if (detail) { out.roles = (ab.roles || []).map((r) => ({ role: r.role, held_by: r.holder_name || r.holder, kind: r.holder_is })); out.contracts = (ab.contracts || []).map((c) => ({ name: c.name, code_now: c.code_id, proposal_4866_would_return_it_to: c.would_return_to, upgrade_admin: c.admin_name || c.admin, admin_kind: c.admin_is })); }
  else out.more = 'detail: true adds every role holder, each contract\'s code and upgrade admin, and each open proposal\'s own description';
  return out;
}
/** the wind-down as the read has it, with the guide's plain points for someone who still holds a position */
function wind(d) { const w = d.wind_down; if (!w) return null; const open = d.vote_locks && d.vote_locks.decommissioned === true, t = w.take || null, pd = t && t.yearly_rate ? t.yearly_rate / 365 : null, c = (x) => Math.round(x * 100) / 100;
  return { guide: GUIDE,
    vote_locks_opened: w.locks_opened ? { executed_at: w.locks_opened.at, by_dao: w.locks_opened.by_dao, proposal: w.locks_opened.proposal, title: w.locks_opened.title, still_open_today: open } : null,
    incentives_switched_off: w.incentives_off ? { executed_at: w.incentives_off.at, by_dao: w.incentives_off.by_dao, proposal: w.incentives_off.proposal, title: w.incentives_off.title, lp_tokens_put_on_the_no_incentives_list: w.incentives_off.lp_tokens_listed, staking_contracts: w.incentives_off.staking_contracts } : null,
    take_rate_now: t ? { yearly_pct: t.yearly_rate * 100, daily_pct: pd ? Math.round(pd * 1e6) / 1e4 : null, still_running: true, contracts_last_took_at: t.newest_take_at, lp_tokens_taken_from_since_incentives_off: t.pools_taken_since_incentives_off, of_listed_lp_tokens: t.pools, on_1000_usd_of_staked_lp: pd ? { a_day: c(1000 * pd), a_week: c(1000 * pd * 7), thirty_days: c(1000 * pd * 30) } : null, applies_to: 'LP staked directly and LP held through the amplifier (ampLP); not a vote lock' } : null,
    for_a_holder: [
      'Nothing is withdrawn for anyone: a position stays where it is until its owner moves it.',
      open ? 'A vote lock, even a permanent one, can be withdrawn by its owner; it returns the token that was locked (a staking token such as ampLUNA), not LUNA.' : 'The lock contract is not set to decommissioned today, so a lock comes out only when its own term ends.',
      'LP staked directly: the staked balance gets a little smaller every day (the take rate). ampLP: the count of ampLP in the wallet does not change; what each one is worth in LP gets smaller at the same pace.',
      'With incentives off, no new rewards are paid against the take. The proposal\'s own text says rewards already earned stay claimable — NOT tested here by claiming.',
      'Withdrawing is done on Eris Protocol\'s interface with the holder\'s own wallet. LP can come out as the pool\'s two tokens: as the messages read, the LP goes to Eris\'s zapper contract, which takes the two tokens out of the pool with no swap. That the tokens end in the sender\'s wallet is NOT confirmed here from a completed transaction. Ending in one token needs a swap, which moves the price more in a pool that is emptying.',
      'A DAO or multisig: the directly-staked balance shrinks daily while a proposal waits, so an amount filled in today is a little above the balance when it executes. What the contract does then — withdraw the whole balance, or fail — is NOT tested here; ask Eris. An amount under the balance cannot fail for that reason but leaves a remainder. One failing message stops a whole proposal. ampLP amounts do not move. This route is being tested by a DAO treasury; the result is not in yet.' ],
    not_checked: 'Whether a lock\'s rebase or bribes can still be claimed after the lock is withdrawn; the amplifier\'s exchange rate day by day; whether incentives could be switched back on (that is for whoever owns the address book).' }; }
module.exports = { run, VERSION, GUIDE, _internals: { load, wind } };
