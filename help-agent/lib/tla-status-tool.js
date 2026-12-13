'use strict';
// help-agent / lib / tla-status-tool.js 1.0.0 (2026-12-13) — where the Liquidity Alliance stands today, from the SAME file the
// "Where TLA stands" card of contract-watch.html renders (tla-core contract-watch/tla-status.json): whether the vote locks are
// decommissioned, who owns the address book, the open proposals of the DAO that owns it, Terra's proposals about TLA, who holds
// each role and can upgrade each contract. The chain's answers and the proposals' own words — no verdict, no advice.
const CORE = 'https://raw.githubusercontent.com/thealliancedao/tla-core/main', PAGE = 'https://theadao.com/contract-watch.html', VERSION = 'tla-status-tool-1.0.0', TTL = 5 * 60 * 1000;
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
      recent_closed: D.proposals.filter((p) => p.status !== 'open').slice(0, 4).map((p) => ({ id: p.id, title: p.title, status: p.status })) } : null,
    terra_governance: { needs: { turnout_pct: G.quorum_pct, yes_pct_of_yes_no_veto: G.pass_pct, veto_under_pct: G.veto_pct }, proposals: G.proposals.slice(0, detail ? 12 : 6).map((p) => ({ id: p.id, title: p.title, status: p.status, voting_end: p.status === 'VOTING_PERIOD' ? p.voting_end : undefined, yes_pct: p.yes_pct, no_pct: p.no_pct, abstain_pct: p.abstain_pct, veto_pct: p.veto_pct, turnout_pct: p.turnout_pct })) },
    limits: 'What a proposal would do is given as its messages read and as its own text says; nobody here has tested it. A voting account is a tag — never say whose it is. This is a read at read_at: say how old it is, and that the chain may have moved since. No verdict and no advice on what to do with a position.' };
  if (detail) { out.roles = (ab.roles || []).map((r) => ({ role: r.role, held_by: r.holder_name || r.holder, kind: r.holder_is })); out.contracts = (ab.contracts || []).map((c) => ({ name: c.name, code_now: c.code_id, proposal_4866_would_return_it_to: c.would_return_to, upgrade_admin: c.admin_name || c.admin, admin_kind: c.admin_is })); }
  else out.more = 'detail: true adds every role holder, each contract\'s code and upgrade admin, and each open proposal\'s own description';
  return out;
}
module.exports = { run, VERSION, _internals: { load } };
