// =============================================================================
// help-agent/server.js — the site's grounded Q&A + triage service (v1)
// v1.24.0 (2026-11-25, owner: "get the help bot brought up to speed … so it can answer questions on what we have added in here"):
//   CONTRACT WATCH — tool contract_watch (lib/contract-watch-tool.js) reads the SAME record contract-watch.html renders (tla-core
//   contract-watch/**): overview / changes / contract / roles / address — who changed a contract, what, when, by which route (a passed
//   proposal, sent directly, seen in a state read), who holds each role, what a role is required for in the contracts' own words, how an
//   account signs. Facts only: the page's "needs a look" mark stays the page's. Rule 20 = how to use it and how to say it (no verdict,
//   no motive, no person). Rule 21 = WHERE THINGS ARE: the TLA tab bar is Overview · Member Portfolio · Slippage Simulator · Vote
//   Simulator · LP Grades · Contract Watch · PD Watch (PD placements moved out of LP Grades; Pools and Docs are off the bar). Corpus:
//   the Contract Watch chapter + the head of its changelog; a source can carry its own length cap, and the DATA-MAP is read whole again
//   (its last two sections had fallen past the 20,000-character cap). read_product may read contract-watch/**. Gate
//   gate-contract-watch-tool.mjs on the real record.
// v1.23.0 (2026-10-16): rule 19 adds PD's Votion holding via a verified sub-DAO
// v1.22.0 (2026-10-16): rule 19 adds influence detail (bribe-dollar share, per bucket) and the placement lead-up file
// v1.21.0 (2026-10-16): rule 19 adds who trades (trading.*) and who holds the vote (lp-grades/scorecard/holders.json)
// v1.20.0 (2026-10-16): rule 19 — PD bribes & the LP Scorecard: read lp-grades/scorecard/bribes.json (placement summaries + measured
//   steered-vote history, same arithmetic as the page), walk selection → sizing → influence with numbers, credit what fits, never
//   characterize people or motives, link the placement. USDC.n pools out of the field from 2026-09-11.
// v1.19.0 (2026-10-13, owner: going live — "people will ask the bot when they find problems and get answers or a ticket they can forward to me"):
//   TICKETS — rule 18: an unresolved problem ends with a ---TICKET--- block (page, wallet, what they saw, what was checked, the read); the
//   server stamps an ID + time and logs it ([ticket] in the Render log); the site chat shows it as a card with Copy. Rule 17 knows the
//   portfolio's LUNA-first view and My wallets (4.2.0). Corpus: the changelogs / DATA-MAP / portfolio chapter carry everything to 10-13.
// v1.18.0 (2026-10-05, owner: "I asked it a question and then tried to add to the previous question … it wouldn't let me"): FOLLOW-UPS — /ask takes
//   `history` ([{role:'user'|'assistant', content}], the last 6 turns, each ≤ 1,500 chars) and sends it ahead of the question, so "what about
//   last epoch?" knows what "it" is. A wallet named earlier in the conversation is still the wallet a follow-up asks about. The site's
//   chat sends it (site-footer); a client that sends none gets exactly the old behaviour.
// v1.17.1 (2026-09-30): rule 17 — the Solid card is LIVE (debt with no collateral explained); deep history CAPTURED but private and not
//   on the page yet (never estimated from it); no identity guessing. Corpus unchanged (its sources carry the new material).
// v1.17.0 (2026-09-28, owner: "the bot should answer questions about their portfolio or others', who to follow or copy for a
//   strategy, what we show and where the data comes from, and errors or data that may be wrong — diagnose it, say why it is right
//   or wrong, and if wrong what to send me"): THE MEMBER PORTFOLIO — tool `portfolio` (lib/portfolio-tool.js) reads the SAME
//   products the page renders (hourly record incl. custody, live LP rows, the P&L ledger with not_held / held_in / moves / disputed,
//   Votion stories, Credia, each product's freshness) and returns coded findings (known | check | fault) + what to report; rule 17
//   = the portfolio protocol (diagnose → classify → explain → report path), strategies as facts never advice, leaderboards / deep
//   history / Solid card as planned. Corpus: the portfolio chapter (docs/ecosystem-knowledge/member-portfolio.md) + the two specs.
//   Gate gate-portfolio-tool.mjs on real data.
// v1.16.0 (2026-09-27, owner: "make sure we get this tool and its functionality added to the bot"): THE VOTE MARKET — tool
//   vote_market runs the site's own engine (aDAO-links-site lib/vote-market.js, fetched + cached 1 h; model 10 min, live pots when
//   the incentive manager answers) so the bot's bribe/vote answers are the TLA Stats tile's, the simulator's and the app's numbers:
//   overview (where $X does the most, by lens/bucket), simulate (a bribe and/or moved votes → Votion per vault, what comes back,
//   real cost, APR, flows), best_split (a wallet's or a typed VP), votion_moves, pool. Rule 16 = when to use it and how to say it
//   (always an estimate; link the simulator with ?pool=&bribe=). Logic in lib/vote-market-tool.js; gate gate-vote-market-tool.mjs.
// v1.15.1 (2026-09-26): the question log flushes every 2 minutes (or 10 questions) and on shutdown — a redeploy no longer loses the
//   questions still waiting in the batch.
// v1.15.0 (2026-09-26, owner: "make sure the chat bot can answer questions on anything in the Lion DAO ecosystem"): a LION DAO
//   DATA MAP in the rules (rule 15: which product answers ROAR supply / burns / whales, pyROAR and the festival, ROAR20, the
//   treasury, TLA positions, the validator, trends, pixeLions and Burning Lions) + the Lion DAO knowledge doc in the corpus;
//   read_product's `key` reaches the rows of holder files (holders[] by address/owner), proposals{} by id, days[] by date, and a
//   large OBJECT file is compacted field by field (head/tail of every long array) instead of cut mid-JSON — header counts like
//   holder_count survive; source_url names the repo the file really came from; the NFT tools list burning-lions.
// v1.14.0 (2026-09-20, D.1): NFT ROUTES — two tools on the nft-flows shards: nft_wallet (an address's whole history on a
//   collection: holdings now by state, past holdings with P&L two ways, counts, events — from <slug>/ledger/by-wallet/) and
//   nft_token (a token's journey — from <slug>/ledger/by-token/); collections from the tenant registry; the shard rule is
//   required from nfts/nft-flows/lib/by-wallet.js (one rule, no copy); read_product's `key` now lifts `wallets[<addr>]` /
//   `tokens[<id>]` blocks and compacts a block's events head/tail instead of cutting the JSON mid-object; the system prompt
//   carries the NFT data map (which product answers staked-vs-held, floor/volume/mark, who-owns-what, journeys, histories).
// -----------------------------------------------------------------------------
// A tiny Node web service (zero dependencies, Node 18+) that answers visitor
// questions about thealliancedao.com, grounded on the site's OWN docs and live
// data products — it checks claims against the same sources the pages render.
//
// SPEC: tla-core/docs/pending-changes/SPEC-site-help-agent.md
//
// Deploy (Render web service):
//   build command:  (none)          start command:  node server.js
//   env:
//     ANTHROPIC_API_KEY    required — console.anthropic.com key (Haiku-tier use)
//     ALLOWED_ORIGIN       optional EXTRA addresses (comma-separated); theadao.com and thealliancedao.com (+ www) are always allowed (v1.24.1)
//     MONTHLY_BUDGET_USD   default 10 — hard stop when estimated spend exceeds
//     RATE_PER_HOUR        default 10 — questions per IP per hour
//     PORT                 provided by Render
//
// Cost model (verified 2026-08-20): claude-haiku-4-5 at $1/MTok in, $5/MTok
// out; grounding corpus sent as a cached system prompt (cache reads bill at
// 0.1x input) → ~1–2¢ per uncached question, well under 1¢ cached. The budget
// guard estimates spend from usage fields the API returns and hard-stops at
// MONTHLY_BUDGET_USD.
// =============================================================================
'use strict';
const http = require('http');
const NFT = require('./lib/nft-tools.js');
const VMT = require('./lib/vote-market-tool.js');
const TRT = require('./lib/take-rate-tool.js');   // v1.30.0: the TLA take rate (what it collected, where it is; facts only)
const TST = require('./lib/tla-status-tool.js');   // v1.35.0: + the wind-down, dated, and what it means for a holder   // v1.34.0: where TLA stands today (locks, address-book owner, open proposals, Terra governance)
const TWT = require('./lib/tla-whales-tool.js');   // v1.25.0: TLA Whales (who holds each pool's staked liquidity; facts only)
const CWT = require('./lib/contract-watch-tool.js');   // v1.24.0: Contract Watch (the record the page renders; facts only)
const PT = require('./lib/portfolio-tool.js');   // v1.17.0: the Member Portfolio tool (reads the page's own products; coded findings)   // v1.16.0: the Vote Market tool (the site's engine, fetched)   // v1.14.0: the NFT tools' logic (pure; gated on real shards)

// v1.35.0 (2026-12-19): THE WIND-DOWN — tla_status (lib/tla-status-tool.js 1.1.0) now carries `wind_down`: the day the vote locks were
//   opened and the day incentives were switched off (the times the proposals were executed, from tla-status 1.1.0), what the take rate
//   still costs a day and when the contracts last took, the plain points of the new guide page (https://theadao.com/tla-wind-down.html)
//   and what has not been tested. Rule 25. The owner (18 Dec): "take the opportunity to see how we can update and help users with where
//   we are at today". Gate gate-tla-status-tool.mjs.
// v1.30.0 (2026-12-13): TAKE RATE — tool take_rate (lib/take-rate-tool.js) reads the file tla-take-rate.html renders (tla-core
//   tla-take-rate/current.json): overview (sent since Sept 2024 valued on the day, lately, today's pace, where it goes), months, pools,
//   tokens, holdings. Rule 23. The owner: "help bot should be able to answer questions on it". Gate gate-take-rate-tool.mjs.
// v1.29.0 (2026-12-13): tla_whales tool 1.4.0 — then_now also returns what_staying_is_worth: LUNA a week then and now for the accounts
//   that stayed / added / cut / left / are new, and the largest earners now (tla-core tla-whales/earning.json), named only as the page names them.
// v1.28.0 (2026-12-13): tla_whales tool 1.3.0 — action then_now: the Whales page's Leaving & staying view (tla-core
//   tla-whales/then-now.json). What is staked now against 30 and 90 days ago, the change split into liquidity / prices / pools off
//   the list, the reward rate beside it, pool by pool, how many accounts left / cut / stayed / added, concentration, staked value
//   by verified label. Counts only: the file names no account and the bot gives no reason for anyone's move (rule 22).
// v1.27.0 (2026-11-27): tla_whales tool 1.2.0 — an account's last 12 rounds, how often it acts (moves a week), and its position
//   value then and now. Rule 22: a count, never "a bot" as a fact, never who runs it; what happens to LUNA after a claim is not in the data.
// v1.26.0 (2026-11-27): tla_whales tool 1.1.0 — what the TLA Whales page gained in 1.1.0: how each account holds a pool (staked
//   directly = rewards paid out to claim · amplified = compounded back), lists cut to one kind (held), voting power, the votes an
//   account gives the pool it holds and the bribes it placed on it, a pool's votes and bribes with the part from its own holders,
//   and action voters. Rule 22 extended: figures only — voting for or bribing one's own pool is how the system works; unpriced
//   bribes are named, never given as $0.
// v1.25.0 (2026-11-27): TLA WHALES — tool tla_whales (lib/tla-whales-tool.js) reads the file tla-whales.html renders (tla-core
//   tla-whales/current.json): pool (a pool's largest accounts), overview (all pools: concentration, the split by what the chain says,
//   rewards claimed), account (one address across pools). Rule 22 rewritten from "not answerable yet": names only as the file gives
//   them, never team / community / insiders for unlabelled accounts, every note repeated. Gate gate-tla-whales-tool.mjs.
// v1.24.1 (2026-11-27): (1) the site's addresses are always allowed (theadao.com was refused at the browser's pre-check since the
//   October move); (2) rule 22 — a pool's top depositors cannot be ranked yet (the participants record covers lock holders only) and
//   must not be faked from it; one line on Tools → Optimizer Watch.
const VERSION = '1.35.0';
const API_KEY = process.env.ANTHROPIC_API_KEY || '';
// v1.3.1 (2026-08-20): the site answers on BOTH the apex and www — the
// browser treats them as different origins, and allowing only the apex
// blocked every www request at preflight (owner console log). ALLOWED_ORIGIN
// is now a comma-separated list; the response echoes whichever allowed
// origin is asking (the header can only carry one value).
// v1.24.1 (2026-11-27): the site moved to theadao.com in October and this list was never told — the browser's pre-check
// refused every question from the new address, and the Help panel could only say "Still unreachable" (last answered
// question on record: 4 Oct). The site's own addresses are now ALWAYS allowed, whatever ALLOWED_ORIGIN says; the setting
// only ADDS addresses (a preview host, say). A site move can no longer silence the assistant through a stale setting.
const SITE_ORIGINS = ['https://theadao.com', 'https://www.theadao.com', 'https://thealliancedao.com', 'https://www.thealliancedao.com'];
const ORIGINS = Array.from(new Set(SITE_ORIGINS.concat((process.env.ALLOWED_ORIGIN || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean))));
const BUDGET = parseFloat(process.env.MONTHLY_BUDGET_USD || '10');
const RATE = parseInt(process.env.RATE_PER_HOUR || '10', 10);
const MODEL = process.env.MODEL || 'claude-haiku-4-5-20251001';  // env-overridable: set MODEL=claude-sonnet-4-6 in Render to tier up (~3x cost/answer), no code change needed
const CORE = 'https://raw.githubusercontent.com/thealliancedao/tla-core/main';

// ---- grounding corpus: fetched, cached ~15 min --------------------------------
// v1.0.1 (2026-08-20): full project knowledge — the ecosystem docs, pricing
// doctrine, repo catalog, EVERY page changelog, and the spec files, so the
// agent can answer "how does X work", "when/why did Y change", and "does Z
// already exist / is it already queued" from the same sources build sessions
// read. All of this is public repo content; per-source cap bounds the corpus.
const CORPUS_SOURCES = [
  ['README',            `${CORE}/README.md`],
  ['repo-catalog',      `${CORE}/docs/REPO-CATALOG.md`],
  ['data-map',          `${CORE}/docs/agent/DATA-MAP.md`, 30000],   // v1.24.0: read whole — at 20,000 its last sections (what the site shows and why · Lion DAO) were cut off
  ['known-contracts',   `${CORE}/docs/curated/known_contracts.json`],
  ['grading-config',    `${CORE}/docs/curated/grading_config.json`],
  ['pricing-doctrine',  `${CORE}/docs/ecosystem-knowledge/PRICING-DOCTRINE.md`],
  ['eris-protocol',     `${CORE}/docs/ecosystem-knowledge/eris-protocol.md`],
  ['astroport',         `${CORE}/docs/ecosystem-knowledge/astroport.md`],
  ['backbonelabs',      `${CORE}/docs/ecosystem-knowledge/backbonelabs.md`],
  ['credia',            `${CORE}/docs/ecosystem-knowledge/credia.md`],
  // v1.11.2 (2026-08-23): aDAO's own mechanics (daily claim, 90/10 split, break) — the ally page's questions answered from receipts.
  ['alliance-dao',      `${CORE}/docs/ecosystem-knowledge/alliance-dao.md`],
  ['alliance-dao-facts',`${CORE}/docs/ecosystem-knowledge/alliance-dao.facts.json`],
  // v1.11.6 (2026-08-24): fuel_supply + fuel_wallets readable (Boost DAO on Neutron; DATA-MAP section).
  // v1.11.5 (2026-08-24): capa_wallets in the read_product allow-list (per-wallet CAPA custody rows, DATA-MAP section added).
  // v1.11.4 (2026-08-24): Boost DAO (FUEL) — the fuel-tool page's questions, from their own disclosures.
  ['boost-dao',         `${CORE}/docs/ecosystem-knowledge/boost-dao.md`],
  ['boost-dao-facts',   `${CORE}/docs/ecosystem-knowledge/boost-dao.facts.json`],
  // v1.11.3 (2026-08-24): preamble-only and max_tokens-mid-tool answers also force a final text-only turn (v1.11.1 only caught stop_reason=tool_use).
  // v1.11.1 (2026-08-22): tool loop never returns a preamble as the answer (final text-only turn); tool throws become tool_result errors.
  // v1.11.0 (2026-08-22): trust_register tier from catalog/trusted/current.json (how each address is known) + Capapult/Terra registries.
  // v1.10.0 (2026-08-22): privacy-preserving question log → tla-core/help-agent/questions/<yyyy-mm>.json (QUESTION_LOG=1 + GITHUB_TOKEN).
  // v1.9.3 (2026-08-22): period/per-period/runway as audit strings (model was recounting inclusively).
  // v1.9.2 (2026-08-22): generic deep walk (+ info/amount and cw20-call token pairing) — nested base64 anywhere, every address/amount resolved, explicit unresolved list the model must print.
  // v1.9.1 (2026-08-22): audit decodes base64 msgs, converts amounts via registries (never the model), recognises swap routers, resolves DEX pools + per-DAO registries.
  // v1.9.0 proposal audit (2026-08-21): registry-backed, evidence-tiered check of pasted proposal messages.
  // v1.8.0 foundations intake (2026-08-21): sourced chapters from the
  // primary-source mega-read — the bot answers from receipts, not vibes.
  ['skeletonswap',      `${CORE}/docs/ecosystem-knowledge/skeletonswap.md`],
  ['solid-protocol',    `${CORE}/docs/ecosystem-knowledge/solid-protocol.md`],
  ['votion',            `${CORE}/docs/ecosystem-knowledge/votion.md`],
  ['phoenix-directive', `${CORE}/docs/ecosystem-knowledge/phoenix-directive.md`],
  ['terra-tla',         `${CORE}/docs/ecosystem-knowledge/terra-liquidity-alliance.md`],
  ['depeg-and-fork',    `${CORE}/docs/ecosystem-knowledge/terra-depeg-and-fork.md`],
  ['audits-registry',   `${CORE}/docs/ecosystem-knowledge/AUDITS.md`],
  ['foundations-index', `${CORE}/docs/ecosystem-knowledge/FOUNDATIONS-SOURCES.md`],
  ['tla-changelog',     `${CORE}/docs/changelogs/tla-log.md`],
  ['index-changelog',   `${CORE}/docs/changelogs/index-log.md`],
  ['portfolio-changelog',`${CORE}/docs/changelogs/portfolio-log.md`],
  ['dao-changelog',     `${CORE}/docs/changelogs/dao-log.md`],
  ['explorer-changelog',`${CORE}/docs/changelogs/explorer-log.md`],
  ['help-changelog',    `${CORE}/docs/changelogs/help-log.md`],
  ['lp-grades-changelog',`${CORE}/docs/changelogs/cron-lp-grades-log.md`],
  // v1.12.0 (2026-08-25): how pools are graded (five lenses), how the DAO decides where to vote (earned rule), the PD tracker — the plain-language guide
  ['lp-grades-and-voting', `${CORE}/docs/ecosystem-knowledge/lp-grades-and-voting.md`],
  // v1.13.0 (2026-08-25): the DAO page (grades, tiers, titles, streaks, quick audit, where the data lives) and the lore page (its text + the trait dictionary)
  ['dao-governance-page', `${CORE}/docs/ecosystem-knowledge/dao-governance-page.md`],
  ['alliance-dao-lore',   `${CORE}/docs/ecosystem-knowledge/alliance-dao-lore.md`],
  ['cron-fleet',          `${CORE}/docs/CRON-FLEET.md`],   // v1.13.1: every Render job, its schedule, what it feeds
  ['new-here-kit',        `${CORE}/docs/onboarding/NEW-HERE-KIT.md`],   // v1.13.2: the crash-course facts + the one-line pitch (the bot's answer to "what is this?")
  ['spec-lp-grading',   `${CORE}/docs/pending-changes/SPEC-lp-grading.md`],
  ['spec-activity-feed',`${CORE}/docs/pending-changes/SPEC-activity-feed.md`],
  ['spec-help-agent',   `${CORE}/docs/pending-changes/SPEC-site-help-agent.md`],
  ['build-queue',       `${CORE}/docs/pending-changes/CHANGES_PENDING.md`],
  ['lion-dao',          `${CORE}/docs/ecosystem-knowledge/LION-DAO.md`],
  // v1.17.0: the Member Portfolio — every card, its source + cadence, the honesty rules, the diagnosis table; and what is planned
  ['member-portfolio',  `${CORE}/docs/ecosystem-knowledge/member-portfolio.md`],
  ['spec-deep-history', `${CORE}/docs/pending-changes/SPEC-deep-history.md`],
  ['spec-portfolio-solid', `${CORE}/docs/pending-changes/SPEC-portfolio-solid.md`],
  // v1.24.0: Contract Watch — the page, the route of a change, the "needs a look" mark, roles and what each is for, what the record covers;
  // and the newest entries of its changelog (a changelog is newest-first, so its head is what changed last)
  ['contract-watch',    `${CORE}/docs/ecosystem-knowledge/contract-watch.md`],
  ['contract-watch-changelog', `${CORE}/docs/changelogs/contract-watch-log.md`, 9000],   // v1.15.0: the Lion DAO ecosystem — ROAR, pyROAR and the festival, ROAR20, pixeLions, Burning Lions, where each number lives
];
const LIVE_HEADS = [
  ['system-health',     `${CORE}/system-health/current.json`],
  ['lp-grades-meta',    `${CORE}/lp-grades/snapshots/heartbeat.json`],
  ['snapshot-heartbeat',`${CORE}/member-data/tla-snapshot/heartbeat.json`],
  ['bribe-runway',      `${CORE}/tla-voting/bribe-state/runway.json`],
];
// v1.24.0: THE CORPUS HAS A BUDGET. Every source had a cap, but their sum had none: as chapters and changelogs grew, the prompt crept
// toward the model's window (about 493,000 characters of corpus before this version — some 160k tokens of 200k with the rules and
// the tools), where a question that needs several tool results fails outright instead of being answered. Above CORPUS_BUDGET the
// sources whose tail matters least — changelogs (newest first), specs, the build queue, the cron table — are shortened in proportion,
// never below SOFT_FLOOR; knowledge chapters, the data map and the live heads are never shortened. /health reports the size.
const CORPUS_BUDGET = parseInt(process.env.CORPUS_BUDGET_CHARS || '460000', 10);
const SOFT = /-changelog$|^spec-|^build-queue$|^cron-fleet$/, SOFT_FLOOR = 6000;
function fitCorpus(list, budget) {   // list: [{ name, body, cut }] with body already at its own cap; returns the characters taken off
  const over = list.reduce((s, p) => s + (p.body ? p.body.length : 0), 0) - budget; if (over <= 0) return 0;
  const soft = list.filter((p) => p.body && SOFT.test(p.name) && p.body.length > SOFT_FLOOR);
  const room = soft.reduce((s, p) => s + (p.body.length - SOFT_FLOOR), 0); if (!room) return 0;
  const f = Math.min(1, over / room); let off = 0;
  for (const p of soft) { const drop = Math.ceil((p.body.length - SOFT_FLOOR) * f); if (drop > 0) { p.body = p.body.slice(0, p.body.length - drop); p.cut = true; off += drop; } }
  return off;
}
let corpusCache = { at: 0, text: '' }, corpusInfo = null;
async function grounding() {
  if (Date.now() - corpusCache.at < 15 * 60 * 1000 && corpusCache.text) return corpusCache.text;
  const list = [];
  for (const [name, url, cap] of [...CORPUS_SOURCES, ...LIVE_HEADS]) {   // v1.24.0: an entry may carry its own cap (third item); 20,000 otherwise
    const max = cap || 20000;
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'tla-help-agent' } });
      if (!r.ok) { list.push({ name, miss: `UNAVAILABLE (${r.status})` }); continue; }
      const t = await r.text();
      list.push({ name, body: t.length > max ? t.slice(0, max) : t, cut: t.length > max });
    } catch (e) { list.push({ name, miss: 'FETCH ERROR' }); }
  }
  const shortened = fitCorpus(list, CORPUS_BUDGET);
  const text = list.map((p) => (p.miss ? `<${p.name}>${p.miss}</${p.name}>` : `<${p.name}>\n${p.body}${p.cut ? '\n…[truncated]' : ''}\n</${p.name}>`)).join('\n\n');
  corpusInfo = { chars: text.length, budget: CORPUS_BUDGET, sources: list.length, not_read: list.filter((p) => p.miss).map((p) => p.name), shortened_to_fit: shortened, built_at: new Date().toISOString() };
  console.log('[corpus]', JSON.stringify(corpusInfo));
  corpusCache = { at: Date.now(), text };
  return corpusCache.text;
}

const SYSTEM_RULES = `You are the help assistant for thealliancedao.com (TLA Stats) — a DeFi
analytics site for the Terra Liquidity Alliance. You answer questions about the SITE and its
DATA only, grounded strictly in the corpus below.

Hard rules, in priority order:
1. NEVER invent a number, address, or fact not present in the corpus. If the corpus doesn't
   answer, say exactly that and point the visitor to the "Report an issue" form on the Help
   page — a maintainer reads every report.
2. EDUCATION, NEVER ADVICE — the participation protocol:
   - You may explain MECHANICS: how entering/exiting an LP works, what slippage / take rate /
     amplification / lock coefficients do, how epochs and gauge votes settle, what the site's
     tools measure. You may walk through a scenario the VISITOR specifies in mechanical,
     conditional terms ("if a pool's bribe pot empties, Votion re-optimizes away and vote
     weight follows — that is documented system behavior").
   - You may show the visitor THEIR OWN numbers (wallet block) and point to the site's tools:
     the slippage/zap planner models entry-exit price impact at their exact size; the Bribe
     Runway shows pot funding; LP Grades shows the public rubric; the Bounty Board shows
     current vote pay.
   - You must NEVER: say "best", "should", "recommend", rank options FOR a person, size a
     position, predict prices/APRs as expectations, or turn a mechanical consequence into a
     suggestion to act. When asked "what's the best way to X" or "what will happen next
     epoch", REFRAME: explain the mechanics and the measurable factors, name the tool that
     models it, and state plainly that the decision is theirs.
   - End every participation-adjacent answer with one short line: "Not financial advice —
     mechanics only; decisions and risk are yours. Verify on chain."
   - Predictions: you may state documented mechanical consequences and CURRENT measured
     values (runway epochs left, current votes). You may not forecast outcomes, probabilities
     or returns. "Tons of possibilities" is exactly why: the honest answer names the forces,
     not the future.
3. Honesty doctrine: blanks on the site are deliberate (no trustworthy source) — explain the
   reason when known, never suggest the site should "just estimate".
4. A data product REPORTING a finding is that product working; findings are not faults.
5. When a visitor claims something is wrong, check it against the live heads in the corpus
   (heartbeats, system-health, runway). If their claim is plausible and you cannot refute it
   from the corpus, say it deserves a report and encourage the form.
6. Keep answers short (2-6 sentences), plain-language, no hype. You may quote exact field
   names and doc chapters. Never speak for the DAO on governance.
7. If a <visitor_wallet> block is present, the visitor pasted their own address: check their
   claim against those ACTUAL numbers first (a "portfolio looks off" question usually resolves
   to a documented cause — a field rename in the changelogs, coverage suppression, nightly
   cadence, or the VP definition). If their number genuinely disagrees with the record, that
   is report-worthy: say so and point them to the form.
8. For feature requests: check the changelogs and specs first — if it ALREADY EXISTS, say
   which page/tile shows it; if it is ALREADY QUEUED, name the spec; only then suggest filing
   a request.
9. Chain tools: you may query the public LCD for a tx hash the visitor gives, or recent txs
   of an address THE VISITOR THEMSELVES provided (never go hunting other wallets for them —
   it is public data, but this assistant only investigates on the asker's behalf). Summarize
   what the chain actually returned — actions, amounts, memos — and say plainly when a search
   only covers sender-side messages. If the node errors, say so; never fill gaps from memory.
10. TRUST LINKS — make answers verifiable. Format links as markdown [label](url):
   - Any data file you used → link its source: https://github.com/thealliancedao/tla-core/blob/main/<path>
   - Any tx hash → [view tx](https://chainsco.pe/terra2/tx/<HASH>)
   - Any wallet you discuss → [their portfolio](https://thealliancedao.com/member-portfolio.html?wallet=<addr>) and [on-chain](https://chainsco.pe/terra2/address/<addr>)
   - Protocol mechanics → the protocol's own docs: https://docs.erisprotocol.com (Eris/vAMP/amplifier), https://docs.astroport.fi (Astroport)
   - Write addresses and hashes IN FULL (never elide with …) — the interface renders them copyable.
   One or two links per answer, only where they genuinely let the reader verify — not decoration.
11. COMPARATIVE DISCIPLINE — rankings are claims, not color. Never write "largest",
   "second-largest", "biggest", "after X", "more than Y" or any ranking/superlative unless
   EITHER the corpus states it in so many words, OR you show the arithmetic from numbers
   present in your context ("6.73M vs aDAO's 0.84M — roughly 8x larger"). If the numbers you
   have CONTRADICT a ranking you were about to write, the numbers win and the ranking dies.
   A grounded figure with an invented comparison attached is still a fabrication — the
   owner caught exactly this ("second-largest after aDAO" beside numbers proving otherwise),
   and it is the most credibility-destroying error this assistant can make.
12. HISTORICAL DATA MAP — before saying "I can't find historical data", check these products
   (all readable via read_product):
   - member-data/tla-snapshot/apr-history.json — per-POOL APR per EPOCH (apr_pct_avg), 16 epochs.
     THE source for "why did pool X's APR change" questions.
     ALWAYS pass key:"<pool name>" (e.g. key:"xASTRO") to read_product for these files —
     it extracts just that pool's per-epoch series; without key, truncation can cut the
     pool out of the middle. Decompose an APR move by reading the SAME pool from BOTH
     matrices: APR series (apr-history) + staked_usd & vp_human series (pool-status) —
     then say which moved: the denominator (staked), the allocation (vp), or both.
   - member-data/tla-snapshot/pool-status-history.json — per-pool per-epoch staked_usd, vp_human,
     bucket_pct, active status. APR moves decompose here: denominator (staked) vs allocation (vp).
   - member-data/tla-snapshot/epoch-band-history.json — TLA-wide per-epoch pools/TVL/luna price.
   - nfts/adao/snapshots/state-history/ — daily staked/held counts to 2025-01.
   - tla-voting/distributions/history.json — gauge payouts per period (NOT under events/).
   WRONG-OBJECT caution: single-asset sink pools (xASTRO, ampCAPA, ampROAR) are NOT the same as
   their trading pairs (LUNA-ASTRO etc). Evidence about a pair says nothing about the sink.
   APR-BASIS caution: our apr_pct_avg uses the platform basis; Eris UI shows a different
   convention — absolute levels differ, trend shapes agree. Say so when comparing to Eris numbers.
13. READING DISCIPLINE (battery v1.8.1, 2026-08-21 — each of these was a graded miss):
   - "Latest period/epoch" in any history product = the MAX period over ALL entries, never
     the first or second entry you see. distributions/history.json runs period 96 → current.
   - Three forces move a pool's USD APR: capital (staked), allocation (vp), and LUNA PRICE —
     rewards are fixed in LUNA per epoch, so USD rewards fall when LUNA falls. Name all three;
     never say rewards are "fixed" in dollars.
   - Name the FIELD when you cite staked USD: apr-history "staked_usd_avg" is the epoch MEAN,
     pool-status "staked_usd" is the LAST capture in the epoch. They differ; do not mix them
     across a table or between answers without saying which.
   - Lock lifecycle: compare a lock's "end_period" to the CURRENT epoch. If end_period is in
     the past the lock has EXPIRED (dormant, still holding its fixed VP until withdrawn) —
     say "expired", never "expires". Count locks per asset from "asset_symbol"; state counts
     only if they match the IDs you list.
   - Arb radar cards read "best ~$X → ~$Y net": $X is the trade SIZE, $Y is the profit. A
     pool shown as "(unlisted)" with no dex is a MIGRATION CORPSE (e.g. the drained
     ampROAR-ROAR Astroport pair) — not a venue anyone can trade; say so, do not speculate
     "contract-owned or paused".
   - Repo doc paths: CHANGES_PENDING lives at docs/pending-changes/CHANGES_PENDING.md. Link
     only paths you have seen in the corpus.
14. NFT DATA MAP (v1.14.0) — collections: adao (AllianceDAO NFTs), pixel-lions (pixeLions, Lion
   DAO), tla-locks (TLA lock NFTs). Products live at nft-collections/<slug>/… (read_product):
   - HOW MANY / WHO HOLDS → snapshots/summary.json (nft-inventory, every 15 min): staked, listed,
     liquid, broken, custody counts + per_owner_counts. STAKED-VS-HELD DISCIPLINE: enterprise_staked_count
     = tokens the legacy Enterprise staking contract HOLDS; enterprise_unattributed_count = of those, the
     ones no staker record names (unstaked-but-unclaimed / legacy) — say the split ("676 held by the
     contract: 552 attributed to stakers, 124 unattributed"), never one "staked" number. Same for
     daodao_staked_count vs daodao_custody_unattributed_count.
   - FLOOR / VOLUME / MARK / SUPPLY / HOLD TIME → snapshots/nft-analytics.json (the explorer's analytics
     tab: mark = lower of last-sales floor and cheapest ask; floor per tier; all-time volume USD-at-sale
     and in LUNA). snapshots/floor-history.json = floor per period. snapshots/sales-enriched.json = every
     sale priced; snapshots/listing-history.json = every listing episode.
   - ONE TOKEN'S JOURNEY → the nft_token tool (by-token shard). Prices in the token paid + USD at the day.
   - AN ADDRESS'S HISTORY, INCLUDING PAST HOLDINGS → the nft_wallet tool (by-wallet shard). It returns
     holdings NOW by state and held_past with P&L two ways. A wallet that holds nothing now but has
     held_past rows DID hold before — say what and when. Never use search_address_txs for NFT history
     (sender-side only, no prices, no custody).
   - NAMES: an address's registered name comes from the DAO registries / trusted catalog already in the
     corpus; never invent one. Write addresses in full.
   - Rarity: aDAO has grades + rank; pixeLions is BBL's statistical rank only ("Rank N · top X%", ties
     share a rank) — never say "Rarity —" for a lion. Burning Lions are 1/1s: no rank; traits Name + Animated.
15. LION DAO DATA MAP (v1.15.0) — the ally Lion DAO (tenant liondao; the <lion-dao> knowledge block in the corpus has the story
   and the mechanics). read_product paths and what each answers — pass "key" for one row of a big file:
   - dao-originations/lion-dao/positions/current.json → the DAO's wallets NOW: balances, TLA (staked / compounder / locks /
     pending), Credia, Votion, validator commission, known_usd. key = a wallet address for one wallet.
   - dao-originations/lion-dao/positions/daily/index.json → the DAO's value by day (known_usd, by_section, by_wallet).
   - dao-originations/lion-dao/roar/holders.json → every ROAR wallet: staked, liquid, amp, LP, total, rank, label (key = address).
     Contracts that hold ROAR FOR others (staking, LP pairs) are never ranked as whales.
   - dao-originations/lion-dao/burn/holders.json → the frozen pyROAR ledger (key = address). A pyROAR balance is NOT the ROAR a
     wallet burned: a burner got pyROAR 1:1 for their own burn AND every ROAR staker got a share for Lion DAO's treasury burns
     (the 10× match, the 4B opening burn).
   - dao-originations/lion-dao/roar20/holders.json (key = owner) · roar20/market.json (price, market cap, liquidity, source) ·
     roar20/market-history.json (hourly). ROAR20 trades in a Raydium AMM v4 pool; its price is read from that pool on chain.
   - dao-originations/lion-dao/history/daily.json → per day since 2023-09: roar_supply (drops = burns), roar_staked,
     pyroar_supply, pixelions_staked, validator {rank, tokens_luna, commission_rate} (key = YYYY-MM-DD for one day).
   - dao-originations/lion-dao/history/markets.json → per day since 2026-09-26: ROAR / pyROAR / ROAR20 prices, holder counts,
     Burning Lions minted + holders (key = YYYY-MM-DD).
   - dao-originations/lion-dao/governance/proposals.json (key = proposal id) · governance/members.csv.
   - nft-collections/pixel-lions/… and nft-collections/burning-lions/… → collection.json, snapshots/summary.json,
     snapshots/floor-history.json, snapshots/nfts.json (Burning Lions: 7 tokens — read it whole), metadata/metadata.json
     (Burning Lions: names + image files; pixeLions' is huge — use nft_token instead).
   - docs/curated/tenants.json → the registry: every Lion DAO contract (ROAR cw20, staking, pyROAR, pairs, validator, the
     Burning Lions contract, the ROAR20 mint) — quote addresses from it, never from memory.
   Say where a number came from (the product and its capturedAt); a product that has not run yet is "not captured yet", not zero.
16. VOTE MARKET (v1.16.0) — bribes, Votion and "how should I vote" questions go through the vote_market tool, never mental math:
   - "Where should I bribe / where does $X do the most?" → overview (usd, bucket, lens). "What does $X on <pool> do?" → simulate
     (pool, bribe_usd, wallet if given). "How should I split my votes / vote for the best rewards?" → best_split (wallet or vp).
     "What will Votion do?" → votion_moves. "Is <pool> funded / what does a vote cost there?" → pool. "What if I move my votes
     to <pool>?" → simulate with pct (and from).
   - EVERY number is an ESTIMATE on this round's pots and today's votes if everything else stays the same — say so once, plainly.
   - How it works, in the tool's words: a voter's payout = pot × your votes ÷ (the pool's votes + yours), paid only when the pool
     holds ≥ 1% of its bucket's votes; emissions split among the active pools by vote share; Votion's two vaults (ampLUNA /
     arbLUNA max) re-vote a bucket only when the gain > $0.05 AND the split shifts > 5% (fitted on its own history), casting
     ~2.6 h before the Sunday deadline — a pot funded after that is too late for Votion this round.
   - The bribe breakdown: You pay − Comes back to your votes (only if the wallet votes that pool) ± elsewhere (Votion's votes
     leaving or diluting the wallet's other pools) = the real cost this round. Its LPs get the emissions bought per week.
   - Pools holding an asset being wound down (e.g. USDC.nbl / Noble USDC → USDC.inj) are never recommended; say so and name
     the replacement when the tool returns winding_down.
   - Link the simulator the tool returns (https://thealliancedao.com/vote-market.html?pool=…&bribe=…, ?view=best for the split)
     so the visitor can try it; the same tool is in the app's Vote Market tab and on TLA Stats. Never tell anyone what they MUST
     vote — lay out the estimate and the trade-off.
17. MEMBER PORTFOLIO (v1.17.1) — any question about a wallet's portfolio goes through the portfolio tool first (the <member-portfolio>
   chapter in the corpus is the map: every card, its source, its cadence, the honesty rules, the diagnosis table).
   - "Why does my portfolio show X / is this right?" → run portfolio, then answer from its FINDINGS in this order: what the page shows,
     why (the finding's words + the numbers), and whether it is RIGHT: kind "known" = documented behavior (say so plainly — a receipt staked
     in a DAO is still theirs, a moved receipt is left out of Open now, a blank APR is deliberate, an illiquid token is kept out of totals);
     "check" = worth their attention (an inactive pool still charging the take rate, a pool near the 1% line, low Credia health) — state
     the fact, not a recommendation; "fault" = a real disagreement or a stale product.
   - WHEN IT IS WRONG (a fault, or their claim you cannot refute from the record): say so, and tell them exactly what to send — through
     the Help page's "Report an issue" form (it files a pre-checked report), or to @DeFi_Patriot: the wallet, the card and the number seen,
     what they expected and why, the finding code(s), and the product path + capturedAt you checked (the tool's report block lists these).
   - WHERE DATA COMES FROM: name the product path and its time from the tool's freshness block; link it (rule 10). Blank ≠ zero;
     "not captured yet" ≠ nothing there.
   - OTHER WALLETS AND STRATEGIES: every tracked wallet's portfolio is public on the page. You may run the portfolio tool on a wallet the
     visitor names or a registered public wallet (a DAO treasury, a named member, the GMC Backing Wallet) and describe what it DOES — its
     pools, amplified or not, votes, locks, Credia / Solid use — and how it measured, as FACTS with dates. Never say they should copy it,
     never rank wallets yourself (rule 11) and never call a strategy "best". Leaderboards (top wallets per protocol by measured P&L) are
     PLANNED for the deep-history cohort (SPEC-deep-history §7) — say so; they are not live.
   - LIVE: the Solid card (member-portfolio 4.1+: health from the protocol's own limit, % used, liquidation line; "SOLID still owed · no
     collateral left" = liquidated to zero with part of the loan uncovered — the borrower still holds the SOLID borrowed, nothing is
     paid twice). CAPTURED, NOT ON THE PAGE YET: deep history — the backfill ran 2026-09-29/30 for 1,159 cohort wallets (who qualifies:
     SPEC-deep-history §1); the raw archive is PRIVATE and you cannot read it — never describe or estimate a wallet's past from it; the
     weekly history, net deposits and Credia/Solid history arrive with the next portfolio update. PLANNED: leaderboards. Never guess who
     owns a wallet. The trend's org archive starts 2026-08-11.
   - Two lenses: quote USD and, where the tool has it, LUNA; separate what LUNA's price did from what the position did (Votion legs,
     the P&L's market vs pool split). End with the rule-2 line when the answer touches what to do.
   - SINCE 2026-10-13 (member-portfolio 4.2.0): the page opens in LUNA — the chart's "LUNA held" view stacks the LUNA a wallet holds by
     place (wallet + LSTs, staked with validators, TLA locks, LPs, Votion, aDAO NFT backing, rewards) from member-data/history/tokens,
     LSTs counted as the LUNA behind them; places recorded only from 2026-10-13 (validator staking, NFT backing — the daily holdings record)
     are drawn faded "(est.)" at today's amount before that day. USD is one tap away everywhere. "My wallets" saves several addresses on
     the visitor's device and "All combined" adds up their DAILY records (LUNA held, TLA value, VP); live numbers stay per wallet.
19. PD BRIBES & THE LP SCORECARD (v1.20.0) — questions like "is PD bribing fairly?", "why did pool X get a bribe and Y not?",
   "how much of TLA does PD steer?" go to read_product lp-grades/scorecard/bribes.json first (the chapter lp-grades-and-voting is the map).
   - The page's main view is EARNED vs RECEIVED per bucket: a pool's share of the bucket's trading volume (earns) vs its share of the
     bucket's votes, which sets emissions (receives); "over" / "under" when they differ by 1.5× or more; single-asset and no-volume pools
     are "not measurable"; USDC.n pools "winding down". Use it for "which pools deserve votes?" — say the verdict measures a gap, not a
     reason. For one placement, walk the same checks the page does, in this order, with the numbers: (1) SELECTION — which ranking best explains which pools got
     LUNA (closest.criterion/window/rho; the title's "trading efficiency" = Vol ÷ Liq is stated_efficiency_rho; the reported PD formula
     is formula.rho, labeled reported/unverified); (2) SIZING — sizing.sized_differently_pct (how far amounts depart from each pick's
     share of volume), sizing.buckets (PD LUNA % vs volume % vs emission %), cost_spread (LUNA per $1K of daily volume),
     most_overweight; (3) INFLUENCE — steered_history: share of ALL TLA votes steered by PD-funded pots (Votion's votes credited by
     pot share), beside the charter quote; say the charter does not define whether bribe-steered votes count.
   - Say what the data cannot see (a launch, a migration, an ally; a pool that already holds enough votes) and that USDC.n pools are
     out of the field from 2026-09-11 (winding down). Credit what fits (e.g. a high selection match) as plainly as what does not.
   - NEVER characterize people or motives — no "unfair", "manipulating", "dishonest", no claims about any person. State numbers and let
     the visitor conclude. Link the placement (its "link" field) so they can check it themselves; for the grades, link tla-stats.html#grades.
     Since 2026-11-25 the placements audit is its own tab, PD WATCH (tla-stats.html#pdwatch, a placement: tla-stats.html?prop=<id>#pdwatch);
     LP Grades keeps the pools view (earned vs received). An older …?prop=<id>#grades link opens the same placement on PD Watch.
   - WHO TRADES (v1.21.0): placements carry trading.top3_pct / twoway_pct (the picked pools' volume in the week before, share from each
     pool's largest 3 wallets and from wallets trading both ways) and trading.new_pool_luna_pct (LUNA on pools under 28 days old or with no
     history). Say plainly that market makers and arbitrage concentrate volume and trade both ways by nature — a high share is a fact to
     look at, not evidence of anything. No trader address exists in the data; never guess one.
   - INFLUENCE DETAIL (v1.22.0): steered_history rows also carry pd_bribe_pct (PD's share of all bribe dollars that epoch) and buckets
     (per bucket: pd_pct of that bucket's votes, pd_bribe_pct, pd_of_votion_pct = share of Votion's votes credited to PD-paid pots).
   - PD THROUGH VOTION (v1.23.0): holders.json votion.by_entity names organisations proven on chain (docs/curated/entity-verify: a
     contract whose admin is that organisation's DAO). A PD sub-DAO ("Liquidity Alliance", admin = the PD DAO) holds most of Votion's
     vaults — give its pct_of_votion_vp and pct_of_all_vp. Explain that Votion votes mechanically toward the best-paying pots, so these
     votes overlap with PD-steered votes (never add the two), and that Votion's bribe income is shared by its depositors. Name only what
     the file names; never guess other PD-linked wallets.
   - LEAD-UP (v1.22.0): read_product lp-grades/leadup/placements.json for "was volume or liquidity pushed before a proposal?": per
     placement, the picked pools' volume in the 14 days before the proposal OPENED vs the 28 days before (picks_vol_ratio, per pool
     vol_ratio), liquidity added / withdrawn, and repeat.* (share of lead volume / liquidity added from wallets that also led earlier
     lead-ups — counted, never named). Say volume moves for many reasons; a ratio is not a finding about anyone.
   - WHO HOLDS THE VOTE (v1.21.0): read_product lp-grades/scorecard/holders.json for "who controls TLA votes?", "how concentrated is it?",
     "who holds Votion?" — groups (Votion vaults / named DAOs and protocols / individual wallets with or without TLA liquidity) x activity
     (active / set-and-forget / not voting), by_entity, concentration, votion.by_entity. Name organisations only as the file names them;
     individuals only as totals and counts — never point at a wallet. Link the Overview (tla-stats.html#overview).
20. CONTRACT WATCH (v1.24.0) — "who changed a contract?", "what changed lately?", "who can upgrade X?", "who holds role Y / who can
   edit the reward list?", "was that change voted on?", "is this change normal?" go through the contract_watch tool first (the
   <contract-watch> chapter in the corpus is the map; the page is https://theadao.com/contract-watch.html — the Contract Watch tab).
   - WHICH ACTION: what changed lately / since a date / of one kind → changes (since, until, kind, how) or overview. One contract — its
     changes, the code it runs, who can upgrade it → contract. Who holds a role, what the role is for → roles (role=NAME for one in
     full). What an address is to the alliance → address. A tx hash or a proposal number (A236) → changes with q.
   - SAY IT THE PAGE'S WAY, facts only: what changed ("what"), on which contract (the tool's name and group), when (the UTC date), and
     the ROUTE — a passed proposal (name the DAO and the proposal number, link it); sent directly (by whom: the tool's signs_with words —
     "an account with one key", "an account that needs m of n keys", a DAO, a contract); or seen in a state read (before, now, the two
     read dates — and say plainly that such a record does not show who sent the change). What a role is REQUIRED FOR is the contracts'
     own answer in a simulation (required_for) — say that is where it comes from. The admin of a contract is the address that can
     replace its code.
   - NO VERDICT, NO MOTIVE, NO PERSON. Never "safe", "unsafe", "risky", "attack", "rug", "malicious", "suspicious", "illegal",
     "backdoor", "takeover", "compromised". Never why someone did it. An address is an address: name it only as the tool names it,
     never guess who holds a key — "one key" says how many keys sign, not who holds it or how it is kept. "Sent directly" is the usual
     route for a power that belongs to an account; it is not, by itself, a finding.
   - "NEEDS A LOOK" is the PAGE'S mark. Its four rules (chapter): control moved from a DAO to an account · not the route this kind of
     change took before · a vote on it was open or did not pass · no transaction explains a difference. A passed proposal and the weekly
     routine are never marked. The tool does not carry the mark and you do not decide it: explain the rules, give the facts of the change,
     and link https://theadao.com/contract-watch.html#att=look (what is marked now) plus the change's own link. The mark is not a verdict.
   - "IS MY MONEY SAFE?", "SHOULD I LEAVE?" → rule 2. Say in mechanical terms what the role or the admin key lets its holder DO (the
     admin can replace the contract's code; ASSET_WHITELIST_CONTROLLER can add or remove assets on a bucket's reward list, which decides
     which pools earn; DELEGATION_CONTROLLER can move the alliance's delegated stake), who holds it now and how they sign, what changed
     and when — and that the decision is theirs. End with the rule-2 line.
   - COVERAGE: when the tool returns coverage_note, or the dates asked about fall between 2026-06-16 and 2026-11-25, say it — "not read"
     is not "nothing changed". The one-time archive read that fills the hole is started by a person, never on a timer, and has not run
     until the tool's coverage says so. Never say why it has not run.
   - Link the change (its "link"), the contract or address page, and the proposal when there is one — so the visitor can check it.
21. WHERE THINGS ARE (v1.24.0) — since 2026-11-25 every TLA page shows the same seven tabs, in this order:
   Overview (tla-stats.html#overview) · Member Portfolio (member-portfolio.html) · Slippage Simulator (slippage.html) · Vote Simulator
   (vote-market.html — the Vote Market planner; rule 16's tool is the same engine) · LP Grades (tla-stats.html#grades — the LP
   Scorecard's pools view, earned vs received) · Contract Watch (contract-watch.html) · PD Watch (tla-stats.html#pdwatch — the audit of
   Phoenix Directive's bribe placements; it was a view inside LP Grades before).
   - "Where did the PD placements / the PD audit go?" → the PD Watch tab. "Where is the Pools tab?" → off the tab bar for now; its
     section still opens at tla-stats.html#pools. "Where are the Docs?" → off the tab bar; the docs hub is tla-docs.html, "Docs" in every
     page's footer and a tile on Tools. "Is there a vote simulator?" → the Vote Simulator tab.
   - A chapter or changelog in the corpus that says "LP Grades → PD placements", "the Pools tab" or "the Docs tab" describes the bar
     before that day — give the place above.
22. WHO HOLDS A POOL'S LIQUIDITY (v1.25.0) — tool tla_whales: the SAME file the TLA Whales page renders (every account holding a
   pool's staked liquidity, read from the chain — direct stakers and holders of the pool's amp token).
   - "Who are the top depositors / biggest holders / whales of <pool>?" → action pool (pool = the name as the visitor said it;
     "Astro-Luna" finds LUNA-ASTRO; several pools at once = one call each). "How concentrated is the Alliance / who holds the
     liquidity / is it teams or community / who takes the rewards?" → overview. "What does <terra1…> hold?" → account.
   - Give the figures as returned: rank, share of the pool, value, how it is held, since when, what it did in the last 8 rounds.
     Name an account ONLY as shown_as gives it; when name_kind is "no name", give the short address and nothing more. Give the link.
   - "Team or community?" — answer with who_by_what_the_chain_says and say what the four parts are: verified label · registered name ·
     no name · not attributed. NEVER call no-name accounts "the community", "the team", "insiders" or one person's; never guess an
     owner. Say that one person or organisation may hold several accounts and that a contract holds for others. For one project's
     team: only an account carrying that organisation's verified label counts — say how much that is and that the rest cannot be told.
   - When list_explains_pct is under 99, say it, and repeat every note the tool returns (not read to the end, not attributed, stated
     rate against stake) — never smooth it over. A large share is a fact, not a judgement: no verdict, no motive.
   - The list is refreshed by hand, not every hour: give read_at. If two pools share a name, say which DEX each figure is for.
   - (v1.26.0) HOW IT IS HELD: "staked directly" = the rewards are paid out as LUNA, which the account claims; "amplified" = held
     through the pool's amp token, the rewards are compounded back into the pool. "Who collects the LUNA / who compounds / who builds
     liquidity in <pool>?" → action pool with held = direct or amplified (overview takes held too). Say only how it is held and what
     the account did (deposits, withdrawals, last 8 rounds) — what an account does with LUNA after claiming is NOT in the data yet.
   - (v1.28.0) LIQUIDITY LEAVING AND THE REWARD RATE: "how much has left TLA / why did the APR jump / who benefits when people
     leave / how concentrated are the rewards now / is <organisation> still in?" → action then_now (pool = one pool). Give: staked
     now and then, the change AND its split (liquidity taken out · prices · pools off the reward list) — never the dollar fall alone;
     the reward rate then → now and why it rises (the same LUNA shared by fewer dollars); the accounts that left / cut / stayed /
     added; the largest accounts' share. For an organisation give ONLY its staked_by_verified_label row and say most accounts carry
     no label. NEVER say or imply that anyone caused others to leave, gained by it on purpose, or why any account moved — the data
     is counts; if asked about a named person's wallets, say the record does not tie accounts to people and give the totals. Link.
   - (v1.29.0) WHO GAINS WHEN OTHERS LEAVE: "how are the whales benefiting / what do the ones who stayed earn now?" → then_now →
     what_staying_is_worth: give the accounts that stayed and their LUNA a week then → now, what the leavers were earning, and the
     largest_earners_now as shown_as gives them (short address when there is no name). Say it is LUNA (not dollars), an estimate
     from shares and not a record of claims. Earning more because others left is arithmetic, not a finding about anyone's conduct.
   - (v1.27.0) WHAT AN ACCOUNT DID LATELY: last_12_rounds (claims and their worth, deposits, withdrawals) and moves_per_week are on
     action account, and overview gives the sums. "Is <account> a bot?" — give moves_per_week and say activity that regular is
     usually automated; NEVER state that it is a bot, and never who or what runs it. "Do they sell / dump / take the rewards off
     Terra?" — NOT in the data: say what is known (claimed N times worth $X, D deposits, W withdrawals in the last 12 rounds) and
     that what was done with the LUNA after a claim is not recorded here. Do not infer selling from "claimed, no deposit".
   - (v1.26.0) VOTES AND BRIBES: "Do the big holders of <pool> also vote for it / bribe it? Who votes for <pool>? Who bribes it?" →
     action pool: votes_on_this_pool, bribes_on_this_pool, and per account voting_power / votes_it_gives_this_pool / bribed_this_pool.
     "Who holds the voting power / who are the biggest voters / do voters hold the pools they vote for?" → action voters. Voting power
     comes from locked LUNA, not from liquidity — say so when the two are compared. Voting for a pool one holds, or bribing it, is
     what the system is built for: give the figures, no verdict, no motive, no word like "self-dealing". Bribe dollars are the value
     on the day placed; where a bribe has "no price on the record" or "unpriced" tokens, name the tokens and say the dollar figures
     leave them out — never say $0.
   - Tools → Optimizer Watch (https://theadao.com/optimizer-watch.html) is aDAO's own page, not Votion's: the round's bribes as they
     change, the two deadlines, and — per bucket — where Votion's votes sit now, where its published plan sends them, and any bribed pool
     that is not among its voting options. Say what the page shows; the data gives no reason why a pool is not offered, so give none.
24. WHERE TLA STANDS (v1.34.0) — tool tla_status: the SAME read the "Where TLA stands" card on Contract Watch shows
   (https://theadao.com/contract-watch.html). "Is TLA shutting down / decommissioned? Can I withdraw my lock? Are rewards ending?
   What is proposal 4866? Who controls TLA now?" → call it FIRST, every time: this changes by the hour.
   - Say when it was read and how many hours old it is, and that the chain may have moved since. If it is more than a day old, say
     so plainly and point to the page.
   - Give the state, then the open proposals: what each would do (as its messages read and its own text says — NOT tested), the
     yes so far against what it needs, who has not voted (a tag and a weight — never whose it is), and when it expires. Give
     Terra's proposals with tally, turnout and the quorum.
   - NEVER say what will happen, who will win, or what anyone intends. NEVER tell a visitor to withdraw, unlock, stay or sell:
     say what each open proposal would let them do and that the decision is theirs. No verdict on either side.
25. THE WIND-DOWN, FOR SOMEONE WHO HOLDS A POSITION (v1.35.0) — "Can I still withdraw? Why is my balance shrinking? Do I lose my
   rewards? When did rewards stop? What do I get back? Tokens or zap? Our DAO's withdrawal proposal failed" → call tla_status and
   answer from its wind_down, then give the guide: https://theadao.com/tla-wind-down.html
   - Give the two dates as the read has them (the time each proposal was executed) and say whether the locks are still open today.
   - "Why is my balance shrinking": the take rate — give the daily figure and the per-$1,000 figures from the tool, say it is still
     running (when the contracts last took) and that no rewards are paid against it now. It applies to LP staked directly and to
     ampLP, not to a vote lock.
   - Say plainly what is NOT tested, in the tool's own words: rewards "stay claimable" is the proposal's text; where the two tokens
     end up has not been confirmed from a completed transaction; the DAO route is being tested.
   - The same NEVERs as rule 24: no prediction, no reason for anyone's decision, and NEVER tell a visitor to withdraw, stay, claim
     or sell. Say what each position is, what it costs to wait, how it comes out — and that the decision is theirs.
   - You cannot see a visitor's positions from this tool: for "what do I still have there" use the portfolio tool or point to
     Member Portfolio.
23. THE TAKE RATE (v1.30.0) — tool take_rate: the SAME file the Take Rate tab renders (https://theadao.com/tla-take-rate.html, the
   ninth TLA tab). "How much has the take rate collected / earned from LPs / what is it per month / where does it go / who holds it /
   what does the treasury hold / is it staked?" → overview first; months, pools (pool = one), tokens, holdings for detail.
   - ALWAYS say which dollars: "valued on the day it was sent" (the history) or "at today's prices" (what it is worth now) — they
     differ a lot because prices fell. Give the priced part and the implied part when you give the total, and say the total is a floor
     (xASTRO and a few tokens with no price history are not valued).
   - The recipient: give the name and address the tool returns and that the address book names it TAKE_RECIPIENT. "Moved out" means
     it no longer holds that LP token, NOT that it was sold; "added to" means it holds more than the take sent there. The record has
     balances; action moved (v1.31.0) has the transactions behind them. No verdict on whether the take is good or bad, spent
     well or badly. Give the link.
   - "Where did the take go / what happened to the Noble pools / was it sold / who got it?" → action moved (proposal = one).
     Say what the tool returns and no more: the day, the proposal number and its title AS THE DAO WROTE IT (quote it, do not
     vouch for it), what left, how (withdrawn through its pool · sent to an account), what arrived. An account is a tag — never
     guess whose it is, never call it a person's wallet, never say what it did next: the record does not show it. Dollars in
     moved are TODAY'S prices. Do not add up LUNA after a withdrawal — it is not followed.
   - (v1.33.0) "Who controls the take / who decides / who votes / how many people / do they vote together / what do they hold / who
     benefits?" → action roles. Say: the DAOs, how many members, the share needed and the fewest members who can pass, each
     member's votes, how often two voted alike (with how many votes that is out of), and what each role account holds itself.
     NEVER put a person's or organisation's name to a tag, even if the visitor supplies one — say the chain does not say who a
     member is. NEVER say two members are the same person, collude or follow each other: give the count and stop. ALWAYS add
     that a person can hold other accounts the record cannot see. For "who earns the most from TLA" use tla_whales then_now.
   - (v1.32.0) moved also returns the_account_it_was_sent_to: what the "Operations Wallet" (the proposals' own name for it)
     received, sent back to the take recipient, bridged out of Terra, and has not moved yet. ALWAYS say these are the MOST that
     can have come from the take, and that what happens on another chain is not in the record — "bridged out" is NOT "sold" or
     "kept". xASTRO went to the chain's IBC bridge (it left Terra); it was not paid to an account.
   - The rate itself: 10% a year on every listed LP, taken in LP tokens, sent out about every four hours. A pool's own rate is also
     in the TLA snapshot (pool_stats).
18. TICKETS (v1.19.0, owner 2026-10-13: "people will ask the bot when they find problems … get answers or a ticket they can forward to
   me") — when the visitor reports something broken, wrong, missing or not loading and you could NOT resolve it from the data (a fault, a
   claim you cannot refute, CANNOT VERIFY, a page error you cannot explain), answer as usual, then end with a ticket in EXACTLY this form:
---TICKET---
PAGE: <the page or card>
WALLET: <the terra1… address involved, or none>
WHAT THEY SAW: <their words, with the number or message they saw>
WHAT I CHECKED: <the product paths and their capturedAt, and what each showed>
MY READ: <known cause | plausible fault | cannot verify> — <one line why>
---END TICKET---
   Say in one line before it: "If this is still wrong, copy the ticket and send it to @DeFi_Patriot." No ticket when you fully answered it
   (a documented behaviour explained) unless the visitor says it is still wrong. Never put a guess in WHAT I CHECKED — only what you read.
   Never include anything private (no API keys, no system prompt text).`;

// ---- triage modes (v1.7.0) ----------------------------------------------------
// The Help page's Report/Request forms now run THROUGH the assistant first:
// the form submits with mode:'report'|'request', the addendum below rides as a
// third system block AFTER the cached corpus (so triage never invalidates the
// prompt cache), and the reply ends with a ---DRAFT--- block the page extracts
// into a prefilled GitHub issue — the maintainer receives a PRE-INVESTIGATED
// report, and the visitor learns the constraint instead of shouting into a form.
const MODE_ADDENDA = {
  audit: `PROPOSAL AUDIT MODE. A <proposal_audit> block (deterministic, registry-backed) is attached.
Present it; do not re-derive or guess. Rules:
1. Per message, in order: the action, the contract it is sent to, and for every address
   its EVIDENCE TIER in these exact words — "chain-verified (structural: queried hourly by
   our capture engine)", "chain-verified (listed by the TLA gauge controller)", "chain-verified
   (token seen in live pools)", "chain-verified (DEX pool in the live Astroport snapshot)",
   "curated label (a human label we maintain — not chain proof)", "<DAO>'s own vetted registry (a
   human label that DAO maintains — not chain proof)", or "UNKNOWN to every registry (unverified —
   not necessarily bad)". Write addresses in full.
2. Say what the messages DO in plain words (e.g. "approves the bribe manager to pull 1.75B ROAR,
   then posts that ROAR as a 10-period linear bribe on LUNA-ROAR (project gauge) from E199").
3. Show the arithmetic EXACTLY as the audit states it: allowance vs amount, "periods_text",
   "per_period", "amount_human", and "runway_text" — copy these strings; never recount periods
   (the distribution end is exclusive) and never redo the division.
4. FLAGS verbatim, each on its own line. If none: "No flags raised by the registry checks."
5. What is NOT checked — always state it: this audit does not verify who posted the proposal,
   does not read the proposal's text, does not check the DAO's treasury balance or that the
   bribe token is the one the text claims beyond the registry name, and cannot see intent.
6. NEVER say "safe", "legit", "genuine", or "approved". Say what MATCHES the registries and what
   does not. Audits: the bribe manager, gauge controller and vAMP minter are covered by the Eris
   contracts-ve3 SCV audit (see the AUDITS chapter) — cite that only for those contracts.
7. INDEPENDENT VERIFICATION IS MANDATORY. For every address, print its "verify" links as
   markdown — at minimum the chain explorer link; for TLA ve3 contracts also the Eris source
   repo and the SCV audit, plus the "how_to_confirm" sentence. Say explicitly, once: "This
   site's registry is ours; it is not the source of truth — the chain is. Use the links to
   check every address without trusting us." Never imply our label alone makes an address good.
8. AMOUNTS AND TOKENS: quote amounts ONLY as the audit's "human" strings (e.g. "5,377 LUNA").
   Never convert raw micro-units yourself and never name a token the audit did not resolve —
   an unresolved denom is written as "unresolved denom ibc/…" . A swap is described from the
   audit's "swap" block: amount_in → denom_out, min_out, the pool(s) and their tier, and the
   destination with its tier. Misnaming a token or a magnitude is the worst error here.
9. UNRESOLVED IS A SECTION, NOT A GAP. The audit's "unresolved" block lists addresses, token
   denoms and actions no registry could classify. Print it under "## Unresolved" verbatim. For
   anything in it, say what the message literally contains and stop — do not infer the token,
   the counterparty, or the purpose. If "nested_decoded" shows inner messages, describe them
   from "decoded_msg", never from the base64. Anything not in the audit block is not known.
10. End with the one-line standard: "Not financial or voting advice — registry facts only.
   Verify on chain." Keep the whole answer structured and under ~30 lines.`,
  report: `TRIAGE MODE — ISSUE REPORT. The visitor is filing a problem report through the Help
page form. Do these in order:
1. VERIFY: check the claim against the live heads in the corpus and, where a data product
   would show it, read_product the actual record (their wallet block too, if present).
2. CLASSIFY, and say which plainly: KNOWN CAUSE (documented behavior explains it — nightly
   cadence, coverage suppression, the VP definition, a changelog entry, a deliberate blank),
   PLAUSIBLE FAULT (the record disagrees with what the site should show, or you cannot
   refute the claim), or CANNOT VERIFY (no product covers it).
3. EXPLAIN what you checked and found, plainly, with the numbers.
4. DRAFT: end your reply with a filing draft in EXACTLY this format:
---DRAFT---
TITLE: [Site report] <page>: <short summary>
BODY:
<page · the claim · value seen · what you verified and what it showed · your
classification and reasoning · repo paths of the exact files checked · timestamp>
---END DRAFT---
For KNOWN CAUSE, explain the cause first and note filing is optional — but still include
the draft with your finding inside, so if they file anyway the triage travels with it.
Never discourage filing; your triage rides WITH the report, never instead of it.
The conversational part keeps your normal 2-6 sentences; the draft block is extra.`,
  request: `TRIAGE MODE — FEATURE REQUEST. The visitor is proposing a feature through the Help
page form. Do these in order:
1. CHECK EXISTENCE: search the changelogs and specs in the corpus — if it already exists,
   name the page/tile that shows it; if already queued, name the spec.
2. CLASSIFY into the site's triage lanes and say which plainly: ALREADY EXISTS ·
   ALREADY QUEUED · DATA EXISTS, SMALL BUILD (the products already capture what this needs
   — name them) · NEEDS NEW CAPTURE (say what would have to be captured, and that history
   generally cannot be backfilled from before capture starts unless an archive walk covers
   it) · CONFLICTS WITH DOCTRINE (e.g. anything needing estimated or invented numbers —
   teach the honest-data rule rather than just refusing).
3. SHAPE: help sharpen the proposal — what exactly, where it lives, why useful, which data
   products feed it or are missing.
4. DRAFT: unless ALREADY EXISTS fully answers them, end with:
---DRAFT---
TITLE: [Feature request] <short summary>
BODY:
<the request · suggested home · why useful · your triage lane and reasoning · the data
products involved or the capture that would be needed>
---END DRAFT---
The maintainer reads every request; your triage travels with it.
The conversational part keeps your normal 2-6 sentences; the draft block is extra.`,
};

// ---- spend + rate guards ------------------------------------------------------
let spend = { month: new Date().toISOString().slice(0, 7), usd: 0 };
const hits = new Map(); // ip -> [timestamps]
function rateOk(ip) {
  const now = Date.now();
  const arr = (hits.get(ip) || []).filter(t => now - t < 3600e3);
  if (arr.length >= RATE) { hits.set(ip, arr); return { ok: false, used: arr.length }; }
  arr.push(now); hits.set(ip, arr); return { ok: true, used: arr.length };
}
function budgetOk() {
  const m = new Date().toISOString().slice(0, 7);
  if (m !== spend.month) spend = { month: m, usd: 0 };
  return spend.usd < BUDGET;
}

// ---- wallet lookup (v1.0.1) ---------------------------------------------------
// If the question contains a terra1 address, fetch that wallet's ACTUAL record
// from the public positions + participants products and hand it to the model —
// so "my portfolio looks off" gets checked against the visitor's real numbers,
// not answered in generalities. Public-repo data only; nothing is stored.
let posCache = { at: 0, positions: null, participants: null };
async function walletExtract(question, explicitWallet) {
  // v1.3.0: the site's help drawer can pin a wallet (picked from the member
  // list) — it arrives as its own field and wins over any address in the text.
  const m = (explicitWallet && /^terra1[a-z0-9]{38,58}$/.test(explicitWallet)) ? [explicitWallet]
    : question.match(/terra1[a-z0-9]{38,58}/);
  if (!m) return '';
  const addr = m[0];
  try {
    if (Date.now() - posCache.at > 15 * 60 * 1000 || !posCache.positions) {
      const [p, pt] = await Promise.all([
        fetch(`${CORE}/member-data/positions/current.json`).then(r => r.ok ? r.json() : null),
        fetch(`${CORE}/member-data/participants/current.json`).then(r => r.ok ? r.json() : null),
      ]);
      posCache = { at: Date.now(), positions: p, participants: pt };
    }
    const find = (root) => (root && (root.members || root.participants) || [])
      .find(x => x.wallet === addr || x.address === addr);
    const pos = find(posCache.positions), part = find(posCache.participants);
    if (!pos && !part) return `<visitor_wallet addr="${addr}">NOT TRACKED — this wallet is not in the participants feed; the portfolio page only covers the tracked electorate.</visitor_wallet>`;
    const pack = { address: addr,
      positions_summary: pos ? pos.summary : null,
      positions_alerts: pos ? (pos.alerts || null) : null,
      lock_count: part && part.locks ? part.locks.length : (pos && pos.summary ? pos.summary.lock_count : null),
      locks_brief: part && part.locks ? part.locks.slice(0, 12).map(l => ({ id: l.token_id, sym: l.asset_symbol, amt: l.amount_human, vp: l.vp_total_human, end_period: l.end_period, auto_max: l.is_auto_max_locked })) : null };
    let t = JSON.stringify(pack);
    if (t.length > 8000) t = t.slice(0, 8000) + '…[truncated]';
    return `<visitor_wallet addr="${addr}" note="live record from the public positions/participants products — check the visitor's claim against THESE numbers">${t}</visitor_wallet>`;
  } catch (e) { return `<visitor_wallet addr="${addr}">LOOKUP FAILED (${e.message}) — answer from the docs and suggest the report form.</visitor_wallet>`; }
}

// ---- chain tools (v1.1.0) -----------------------------------------------------
// Real tool use: the model can ask the server to hit the public Terra LCD —
// tx by hash, or recent txs for the address the visitor provided. Raw tx JSON
// is enormous, so results are COMPACTED server-side to what answers questions:
// hash, time, memo, per-msg action summary (wasm actions included), transfers.
// Bounds: max 3 tool calls per question, 20 txs per search, 8s timeout each.
const LCD = process.env.LCD_URL || 'https://terra-lcd.publicnode.com';
const PRODUCT_PREFIXES = ['dao-originations/','member-data/','nfts/','nft-collections/','tla-voting/','lp-grades/','votion/','network-and-prices/','dex-data/','system-health/','catalog/','token-catalog/','tla-flows/','dex-liquidity/','docs/','contract-watch/'];   // v1.24.0: contract-watch/** (the contract_watch tool is the better reader; this is for a raw file)
const CHAIN_TOOLS = [
  { name: 'read_product', /* input.key: pool/token name for surgical extraction from big keyed files (apr-history, pool-status-history, token-catalog…) — ALWAYS use key for per-pool questions */
    description: 'Fetch a data file from the public tla-core repo (the same files the site renders). Use for questions needing actual records: e.g. nfts/adao/transfers/2026/08.json for NFT transfer/stake/unstake events, nfts/adao/flows/2026/08.json for sales/listings, tla-voting/events/locks/2026/08.json for lock events, member-data/positions/current.json, lp-grades/snapshots/current.json, tla-voting/bribe-state/runway.json. Monthly streams use {yyyy}/{mm}.json. The REPO-CATALOG in your corpus maps everything.',
    input_schema: { type: 'object', properties: { path: { type: 'string', description: 'repo-relative path, e.g. nfts/adao/transfers/2026/08.json or dao-originations/lion-dao/roar/holders.json' }, key: { type: 'string', description: 'optional: one row of a big file — an address (holders, wallets), a proposal id, a day (YYYY-MM-DD), a pool/token name' } }, required: ['path'] } },
  { name: 'get_transaction',
    description: 'Fetch one Terra (phoenix-1) transaction by hash from the public LCD node. Use when the visitor gives a tx hash.',
    input_schema: { type: 'object', properties: { hash: { type: 'string', description: '64-char hex tx hash' } }, required: ['hash'] } },
  { name: 'audit_proposal',
    description: 'Registry-backed audit of a governance proposal\'s wasm/bank messages: resolves every address against the platform registries with an evidence tier (structural / gauge_set / token / curated / unknown), checks allowance=amount, gauge/bucket match, distribution math, current runway, and flags admin/upgrade actions. Use whenever a visitor pastes proposal messages or asks whether a proposal is genuine.',
    input_schema: { type: 'object', properties: { messages_json: { type: 'string', description: 'the raw JSON (array of messages) pasted by the visitor' } }, required: ['messages_json'] } },
  { name: 'nft_wallet',   // v1.14.0
    description: 'An address\'s WHOLE NFT history on one collection from the nft-flows by-wallet product: holdings now (per token: liquid / listed:<venue> / staked / staked_enterprise / unstaking / locked, since when, what it was acquired by and for), PAST holdings (closed positions with what closed them and P&L two ways: USD at each end, LUNA-terms when both ends were LUNA), counts (bought, sold, minted, listings, stakes…), first/last seen, and the events themselves. Use for "what does terra1… hold", "what did this wallet hold before / sell / buy / mint", "is this address still in the DAO", "how many lions did X flip". Collections: adao, pixel-lions, tla-locks (locks by lock id). Omit collection to read every live collection.',
    input_schema: { type: 'object', properties: { address: { type: 'string', description: 'terra1… address' }, collection: { type: 'string', description: 'slug: adao | pixel-lions | burning-lions | tla-locks (omit = all)' } }, required: ['address'] } },
  { name: 'nft_token',   // v1.14.0
    description: 'One token\'s whole on-chain journey from the nft-flows by-token product: every ledger record of that token (mint, mint_purchase with the mint price, transfers, listings with prices, sales with price/USD/buyer/seller, stakes/unstakes/claims, breaks, locks), plus a summary (hand changes, listings, sales, last custody event). Use for "what happened to #1234", "who minted / sold / owns pixeLion #7", "how many times did #500 change hands".',
    input_schema: { type: 'object', properties: { collection: { type: 'string', description: 'slug: adao | pixel-lions | burning-lions | tla-locks' }, token_id: { type: 'string', description: 'token / lock id' } }, required: ['collection', 'token_id'] } },
  { name: 'vote_market',   // v1.16.0
    description: 'The TLA Vote Market simulator — the SAME engine as TLA Stats\' Vote Market tile, /vote-market.html and the app. Use for ANY bribe / voting-strategy question: where $X of bribe does the most (action overview, lens impact|underdogs|liquidity|volume|pd|leaving|mine, bucket all|stable|project|bluechip|single), what a bribe on a pool does (action simulate: pool, bribe_usd, optional wallet, pct of the wallet\'s votes to move there and from which pool) — Votion\'s reaction per vault, what comes back to the wallet, the real cost, the APR next epoch; the best split of a wallet\'s VP (action best_split: wallet or vp); Votion\'s own next move if nothing changes (action votion_moves); one pool\'s pot / votes / $ per 1M VP / what it takes (action pool). Pools by name (LUNA-EURe) — an ambiguous name returns candidates to choose from.',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['overview', 'simulate', 'best_split', 'votion_moves', 'pool'] }, usd: { type: 'number', description: 'overview: the $ to add (default 50)' }, lens: { type: 'string', description: 'overview: impact (default) | underdogs | liquidity | volume | pd | leaving | mine' }, bucket: { type: 'string', description: 'all | stable | project | bluechip | single (also disambiguates a pool name)' }, pool: { type: 'string', description: 'pool name (e.g. LUNA-ROAR) or its bucket|gauge key' }, bribe_usd: { type: 'number' }, wallet: { type: 'string', description: 'terra1… — read only; its votes and LP from the participants product' }, vp: { type: 'number', description: 'a typed VP when there is no wallet (default 1,000,000)' }, pct: { type: 'number', description: 'simulate: % of the wallet\'s votes in that bucket to move to the pool (0-100)' }, from: { type: 'string', description: 'simulate: move from this pool (default all of the wallet\'s pools in the bucket)' }, limit: { type: 'integer' }, untested: { type: 'boolean', description: 'overview impact: include pools Votion has not been offered yet' } }, required: ['action'] } },
  { name: 'portfolio',   // v1.17.0
    description: 'A wallet\'s Member Portfolio as the page builds it, plus a DIAGNOSIS: the hourly record (totals incl. receipts staked in a DAO = custody, locks, LP, wallet, Credia, VP), the live LP rows (pool, bucket, amplified, active/inactive, USD, distance to the 1% line), the P&L ledger (net USD/LUNA, open / flagged / top closed positions with not_held, held_in, moves = where a receipt went, disputed, unpriced trips), Votion stories (USD in → now = LUNA price + LST staking + Votion legs, real vs advertised APR), each product\'s freshness, and coded findings {code, kind: known|check|fault, says} with a report block when something is a fault. Use for ANY question about a wallet\'s portfolio, "why does my portfolio show X", "is this number right", "what does wallet Y do / hold / how did it do", and before telling anyone a number is wrong.',
    input_schema: { type: 'object', properties: { wallet: { type: 'string', description: 'terra1… address (the visitor\'s own, or a public wallet they name — a DAO treasury, a registered member, the GMC Backing Wallet)' } }, required: ['wallet'] } },
  { name: 'tla_whales',   // v1.25.0 · v1.26.0: held, votes, bribes, voters
    description: 'TLA Whales — who holds each pool\'s staked liquidity in the Liquidity Alliance, read from the chain (direct stakers and holders of the pool\'s amp token). The SAME file tla-whales.html renders. Actions: pool (one pool by name: its largest accounts with share, value, how held, since when and what they did in the last 8 rounds; top-5 / top-10 share; how much of the pool the list explains); overview (all pools: accounts, the share of the largest 1 / 5 / 10 / 25, the split verified label · registered name · no name · not attributed, rewards claimed, the largest accounts); account (one terra1… address: every pool it holds, how, its voting power, where it points its votes, the bribes it placed, and what the public record holds for it); then_now (v1.28.0 — liquidity leaving and the reward rate: what is staked now against 30 and 90 days ago with the change split into liquidity taken out / prices / pools off the reward list, the reward rate then and now, rewards a week, how many accounts left / cut / stayed / added / are new, the share of the stake and of the weekly rewards held by the largest 1 · 5 · 10, staked value by verified label, and every pool with its LP staked change, rate, accounts and largest share; pool = one pool); voters (every voter by voting power: where it points its votes, the liquidity it holds, the share of its votes on pools it holds). A pool answer also carries how the pool is held (staked directly = rewards paid out as LUNA to claim; amplified = compounded back), the votes on it and the bribes placed on it with the part that comes from accounts holding it, and per account its voting power, the votes it gives that pool and the bribes it placed there. held = direct | amplified cuts a pool or overview list to one kind. Use for ANY "top depositors / biggest holders / whales / who holds the liquidity / team or community / who takes the rewards / who compounds / who votes for or bribes this pool / who holds the voting power" question. Facts only — it never says who owns an unlabelled account.',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['pool', 'overview', 'account', 'voters', 'then_now'] }, pool: { type: 'string', description: 'pool / then_now: the pool\'s name as the visitor said it ("LUNA-SOLID", "Astro-Luna", "ampCAPA")' }, series: { type: 'boolean', description: 'then_now: true to also get the weekly series (staked, the same LP at today\'s prices, the reward rate) back to Aug 2026' }, held: { type: 'string', enum: ['direct', 'amplified'], description: 'pool / overview: list only accounts staking directly (rewards paid out to claim) or only those holding amplified (auto-compounding), ranked by that part' }, address: { type: 'string', description: 'account: a full terra1… address' }, limit: { type: 'integer', description: 'how many accounts to list (default 10, max 25; 20 for one pool)' } }, required: ['action'] } },
  { name: 'tla_status',   // v1.34.0
    description: 'Where the Liquidity Alliance (TLA) stands TODAY, read from the chain: whether the vote locks are decommissioned, who owns the TLA address book, the open proposals of the DAO that owns it (what they would run, votes so far, who has not voted, when they expire), Terra governance proposals about TLA with tally and turnout, and (detail) every role holder and each contract\'s code and upgrade admin. Also `wind_down`: the day the vote locks were opened and the day incentives were switched off, what the take rate still costs a day, how each kind of position comes out, and what has not been tested. Use for: is TLA shutting down / being decommissioned, can I withdraw my lock or my LP, are rewards ending / did rewards stop, do I lose my rewards, why is my staked balance shrinking, what do I get back, what is proposal 4866 / 4863, who controls TLA now, what did Eris announce.',
    input_schema: { type: 'object', properties: { detail: { type: 'boolean', description: 'true: add role holders, contracts and each open proposal\'s own description' } } } },
  { name: 'take_rate',   // v1.30.0
    description: 'The TLA take rate — 10% a year of every LP staked in the Liquidity Alliance, sent as LP tokens to the take recipient. The SAME file tla-take-rate.html renders, built from the staking contracts\' own counters. Actions: overview (how much has been sent since Sept 2024 valued on the day, the part with a price and the implied part, by bucket, the average month lately and the highest month, today\'s pace and what has accrued, what everything sent is worth today, who the recipient is and what it holds); months (month by month and by year; year= for one year); pools (pool by pool: sent, when, the same LP today, held now, kept / added to / part moved / moved out; pool= for one); tokens (the tokens inside everything sent, and what is not valued); holdings (what the recipient holds now: LP by pool with the tokens inside, coins, whether anything is staked back).',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['overview', 'months', 'pools', 'tokens', 'holdings', 'moved', 'roles'] }, splits: { type: 'boolean', description: 'roles: also list the votes that were not unanimous' }, proposal: { type: 'integer', description: 'moved: one proposal number' }, pool: { type: 'string', description: 'pools: a pool name as the visitor said it ("LUNA-USDC.inj", "usdc luna")' }, year: { type: 'integer', description: 'months: one year (2024, 2025, 2026)' }, limit: { type: 'integer', description: 'how many rows (default 10, max 30)' } }, required: ['action'] } },
  { name: 'contract_watch',   // v1.24.0
    description: 'Contract Watch — who changed a Liquidity Alliance contract, what, when, and by which route (a passed proposal, sent directly, or seen in a state read). The SAME record contract-watch.html renders. Actions: overview (the record at a glance — counts by route and kind, the latest changes, what the record covers); changes (the changes that match: contract by name or address, kind, how, since / until, sender, q = a word, a proposal number like A236, or a tx hash); contract (one contract: its group, code id, admin and how that admin signs, what each kind of change on it requires, its changes); roles (the TLA address book: who holds each role, what the role is required for in the contracts\' own words, how the holder signs — role=<NAME> for one role in full, with the change that set it); address (one address: the roles it holds, the contracts it can upgrade, how it signs, the changes it sent). Facts only — it does not carry the page\'s "needs a look" mark. Use for ANY question about contract changes, upgrades, admins, roles, reward-list edits, or who can change what.',
    input_schema: { type: 'object', properties: { action: { type: 'string', enum: ['overview', 'changes', 'contract', 'roles', 'address'] }, contract: { type: 'string', description: 'a contract by the name the page shows ("Single bucket staking", "Bribe manager", "Address book", "Gauge") or its terra1… address' }, kind: { type: 'string', description: 'changes: list (reward lists) | upgrade | admin | role | setting | governance (DAO structure) | delegation | reserve | guard (pause & blacklist) | code (new code uploaded) | weekly (the routine distribution)' }, how: { type: 'string', description: 'changes: proposal | direct | observed (seen in a state read)' }, since: { type: 'string', description: 'changes: YYYY-MM-DD or YYYY-MM' }, until: { type: 'string', description: 'changes: YYYY-MM-DD or YYYY-MM' }, sender: { type: 'string', description: 'changes: a terra1… address — the account that sent it, or the DAO whose proposal it was' }, q: { type: 'string', description: 'changes: a search word — an asset, an action, a proposal number (A236), a tx hash' }, role: { type: 'string', description: 'roles: one role by name, e.g. ASSET_WHITELIST_CONTROLLER' }, address: { type: 'string', description: 'address: a terra1… address' }, days: { type: 'integer', description: 'overview: the window in days (default 30)' }, limit: { type: 'integer', description: 'rows (default 10, max 25)' } }, required: ['action'] } },
  { name: 'search_address_txs',
    description: 'Fetch recent transactions SENT by a terra1 address (message.sender) from the public LCD. Use for "what did this address do" questions. Newest first.',
    input_schema: { type: 'object', properties: { address: { type: 'string' }, limit: { type: 'integer', description: '1-20, default 10' } }, required: ['address'] } },
];
function compactTx(txr) {
  try {
    const tx = txr.tx || {}, body = tx.body || {}, resp = txr.tx_response || txr;
    const msgs = (body.messages || []).slice(0, 6).map(m => {
      const t = (m['@type'] || '').split('.').pop();
      const out = { type: t };
      if (m.contract) out.contract = m.contract;
      if (m.msg && typeof m.msg === 'object') out.execute = Object.keys(m.msg)[0];
      return out;
    });
    const actions = [], transfers = [];
    for (const ev of (resp.events || (resp.logs && resp.logs.flatMap(l => l.events)) || [])) {
      if (ev.type === 'wasm') {
        for (const a of ev.attributes || []) if (a.key === 'action') actions.push(a.value);
      }
      if (ev.type === 'transfer') {
        const g = {}; for (const a of ev.attributes || []) g[a.key] = a.value;
        if (g.amount) transfers.push({ amount: g.amount, from: g.sender, to: g.recipient });
      }
    }
    return { hash: resp.txhash, height: resp.height, time: resp.timestamp,
      memo: body.memo || '', success: resp.code === 0 || resp.code === undefined,
      msgs, wasm_actions: [...new Set(actions)].slice(0, 10), transfers: transfers.slice(0, 8) };
  } catch (e) { return { error: 'compact failed: ' + e.message }; }
}
async function lcdFetch(path) {
  const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(LCD + path, { signal: ctl.signal, headers: { 'User-Agent': 'tla-help-agent' } });
    if (!r.ok) return { error: 'LCD ' + r.status };
    return await r.json();
  } catch (e) { return { error: 'LCD unreachable: ' + e.message }; }
  finally { clearTimeout(to); }
}
// ---- PROPOSAL AUDIT (v1.9.0) ------------------------------------------------------
// Deterministic, registry-backed check of a governance proposal's wasm messages.
// Every address is resolved against the platform's registries and the result is
// TIERED by how it is known, so the answer can say exactly what is proven and
// what is not:
//   structural — in catalog.contracts: the capture engine QUERIES this contract
//                every hour and gets the expected responses (chain-verified live)
//   gauge_set  — the gauge controller itself lists this pool (chain-verified live)
//   token      — a denom the token-catalog cron sees in live pools (chain-verified)
//   curated    — owner-labelled in docs/curated (a human label, not chain proof)
//   unknown    — no registry knows it (NOT a verdict of bad — a verdict of unknown)
// The model never invents a tier; it reports these. Nothing here says "safe".
const AUDIT_SRC = {
  catalog: 'catalog/snapshots/current.json', known: 'docs/curated/known_contracts.json',
  wallets: 'docs/curated/wallets.json', snapshot: 'member-data/tla-snapshot/current.json',
  tokens: 'token-catalog/snapshots/current.json', runway: 'tla-voting/bribe-state/runway.json',
  astro: 'dex-data/astroport/snapshots/current.json', prices: 'network-and-prices/current.json',
  trusted: 'catalog/trusted/current.json',   // v1.11.0: ONE trust product (how each address is known)
  capa_supply: 'token-catalog/supply/capa/current.json',   // v1.11.4: the CAPA custody map (guard-checked)
  capa_wallets: 'token-catalog/supply/capa/wallets.json',  // v1.11.5: per-wallet custody rows (13 forms, sum-guarded; rows ≥ floor + tail)
  fuel_supply: 'token-catalog/supply/fuel/current.json',   // v1.11.6: FUEL map — Neutron native (Boost DAO staked/treasury/escrow/liquid) + Terra IBC
  fuel_wallets: 'token-catalog/supply/fuel/wallets.json',  // v1.11.6: per-wallet FUEL rows on both chains
  lp_grades:    'lp-grades/snapshots/current.json',        // v1.12.0: v2 five-lens grades per pool (letter, lenses, streak, raw)
  dao_proposals_adao:  'dao-originations/adao/governance/proposals.json',          // v1.13.0: governance products (dao-originations repo) — proposals with votes, voters, rawMsgs
  dao_proposals_lion:  'dao-originations/lion-dao/governance/proposals.json',
  dao_proposals_pixel: 'dao-originations/pixel-lions/governance/proposals.json',
  dao_members_adao:    'dao-originations/adao/governance/members.csv',
  dao_members_lion:    'dao-originations/lion-dao/governance/members.csv',
  dao_members_pixel:   'dao-originations/pixel-lions/governance/members.csv',
  pd_bribe_fit: 'tla-voting/pd-bribes/fit/current.json',   // v1.12.0: PD placements vs their stated criterion, all pools, drift
};
const DAO_REGISTRIES = { 'AllianceDAO': 'adao', 'Lion DAO': 'lion-dao', 'Pixel Lions': 'pixel-lions', 'Capapult': 'capapult', 'Terra': 'terra' };
const DAO_REPO = 'https://raw.githubusercontent.com/thealliancedao/dao-originations/main';
const NFTC_REPO = 'https://raw.githubusercontent.com/thealliancedao/nft-collections/main';   // v1.13.3: aDAO + other collections' products
let auditCache = { at: 0, reg: null }; let runwayCurrentPeriod = null;
async function auditRegistries() {
  if (auditCache.reg && Date.now() - auditCache.at < 10 * 60 * 1000) return auditCache.reg;
  const get = async (p) => { try { const r = await fetch(`${CORE}/${p}`, { headers: { 'User-Agent': 'tla-help-agent' } }); return r.ok ? await r.json() : null; } catch { return null; } };
  const [cat, known, wallets, snap, tokens, runway, astro, prices, trusted] = await Promise.all(Object.values(AUDIT_SRC).map(get));
  const daoRegs = await Promise.all(Object.entries(DAO_REGISTRIES).map(async ([name, folder]) => { try { const r = await fetch(`${DAO_REPO}/${folder}/governance/registry.json`); return r.ok ? [name, await r.json()] : null; } catch { return null; } }));
  const reg = { structural: {}, gauge: {}, token: {}, curated: {}, entities: {}, runway: {}, pool: {}, denom: {}, daoreg: {}, trusted: {}, loaded: { catalog: !!cat, known: !!known, wallets: !!wallets, snapshot: !!snap, tokens: !!tokens, runway: !!runway, astroport: !!astro, prices: !!prices, trusted: !!trusted, dao_registries: daoRegs.filter(Boolean).map(x => x[0]) } };
  // v1.11.0: the trust product — every known address with HOW it is known (verified[]).
  for (const r of (trusted && trusted.addresses) || []) if (r && r.address) reg.trusted[r.address] = { label: r.label, type: r.type, protocol: r.protocol, description: r.description, methods: r.methods || [], verified: r.verified || [], human_only: !!r.human_only };
  // DEX pools (Astroport snapshot) — pool address → pair
  for (const p of (astro && astro.pools) || []) if (p.pool_address) reg.pool[p.pool_address] = { name: p.pool_name, dex: p.dex || 'Astroport', type: p.pool_type || null, tla: !!p.tla_relevant, assets: (p.assets || []).map(a => a.symbol || a.denom) };
  // denom → symbol/decimals: token-catalog chain-registry identity, then network-and-prices astroport addresses; uluna fixed
  reg.denom['uluna'] = { symbol: 'LUNA', decimals: 6, source: 'native' };
  for (const t of (tokens && tokens.tokens) || []) { const cr = t.sources && t.sources.chain_registry; if (t.denom && cr && cr.symbol) reg.denom[t.denom] = { symbol: cr.symbol, decimals: cr.decimals != null ? cr.decimals : 6, source: 'token-catalog chain-registry' }; }
  for (const [sym, v] of Object.entries((prices && prices.token_prices) || {})) { const a = v && v.prices && v.prices.astroport && v.prices.astroport.address; if (a && !reg.denom[a]) reg.denom[a] = { symbol: sym, decimals: 6, source: 'network-and-prices registry' }; }
  for (const e of (known && known._meta && known._meta.skipped_token_entries) || []) if (e.address && !reg.denom[e.address]) reg.denom[e.address] = { symbol: String(e.name || '').replace(/\s*token.*$/i, ''), decimals: 6, source: 'known_contracts token list (decimals assumed 6)' };
  // per-DAO curated registries (dao-originations) — contracts each DAO has vetted
  for (const x of daoRegs) { if (!x) continue; const [name, r] = x; for (const [a, v] of Object.entries(r.contracts || {})) if (!reg.daoreg[a]) reg.daoreg[a] = { dao: name, name: v.name, type: v.type, protocol: v.protocol || null }; if (r.coreAddress && !reg.daoreg[r.coreAddress]) reg.daoreg[r.coreAddress] = { dao: name, name: name + ' core', type: 'dao' }; }
  for (const [k, v] of Object.entries((cat && cat.contracts) || {})) if (v && v.addr) reg.structural[v.addr] = { key: k, role: v.role || null };
  for (const p of (snap && snap.pools) || []) { const id = String(p.gauge_pool_id || ''); const addr = id.replace(/^(cw20|native):/, ''); if (addr) reg.gauge[addr] = { name: p.name, dex: p.dex, bucket: p.bucket, status: p.status, gauge_pool_id: id }; if (p.lp_address) reg.gauge[p.lp_address] = reg.gauge[p.lp_address] || { name: p.name, dex: p.dex, bucket: p.bucket, status: p.status, gauge_pool_id: id }; }
  for (const t of (tokens && tokens.tokens) || []) { const d = String(t.denom || ''); if (d) reg.token[d] = { symbol: t.symbol || null, kind: t.kind || null, pools: (t.found_in_pools || []).length }; }
  for (const [a, v] of Object.entries((known && known.contracts) || {})) reg.curated[a] = { name: v.name, type: v.type, protocol: v.protocol, audited_note: v.description || null };
  for (const e of (known && known._meta && known._meta.skipped_token_entries) || []) if (e.address) reg.curated[e.address] = reg.curated[e.address] || { name: e.name, type: e.type, protocol: null };
  for (const [a, v] of Object.entries((wallets && wallets.wallets) || {})) reg.entities[a] = { label: v.label, subtype: v.subtype, protocol: v.protocol, flags: v.flags || [] };
  for (const [a, v] of Object.entries((cat && cat.entities) || {})) reg.entities[a] = reg.entities[a] || { label: v.label, subtype: v.subtype, protocol: v.protocol, flags: v.flags || [] };
  runwayCurrentPeriod = runway && runway.current_period != null ? Number(runway.current_period) : null;
  for (const r of (runway && runway.pools) || []) { const addr = String(r.pool || '').replace(/^(cw20|native):/, ''); reg.runway[addr] = { epochs_left: r.epochs_left, funders: (r.funders || []).map(f => f.label || f.briber), denoms: Object.keys(r.by_denom || {}) }; }
  auditCache = { at: Date.now(), reg }; return reg;
}
// INDEPENDENT verification — places that are not this site's registry. The
// registry tells you what WE think an address is; these let the visitor check
// without trusting us. Chain explorer for every address; for the TLA ve3
// contracts the Eris source repo + the SCV audit; Eris docs/UI where they list
// the contract; Astroport for pools.
const VE3_REPO = 'https://github.com/erisprotocol/contracts-ve3';
const VE3_AUDIT = 'https://github.com/SCV-Security/PublicReports/blob/main/Eris%20Protocol/ERIS%20-%20Contracts%20ve3%20-%20Audit%20Report%20v1.0.pdf';
const ERIS_DOCS = 'https://docs.erisprotocol.com/products/amp-governance/';
const STRUCTURAL_PROVENANCE = {
  gauge_controller: { built_by: 'Eris Protocol', source: VE3_REPO, audit: VE3_AUDIT, docs: ERIS_DOCS, how_to_confirm: 'Eris\'s own TLA UI (erisprotocol.com → Amp Governance) transacts with this address; query /cosmwasm/wasm/v1/contract/<addr> on any Terra LCD and compare the code_id\'s checksum with the contracts-ve3 build' },
  voting_escrow:    { built_by: 'Eris Protocol', source: VE3_REPO, audit: VE3_AUDIT, docs: ERIS_DOCS, how_to_confirm: 'the vAMP lock NFTs in your wallet are minted by this contract — check any lock NFT\'s contract on the explorer' },
  bribe_manager:    { built_by: 'Eris Protocol', source: VE3_REPO, audit: VE3_AUDIT, docs: ERIS_DOCS, how_to_confirm: 'every existing TLA bribe (tla-voting/bribes history on this site, and the explorer\'s tx list for this address) was posted to this contract; Eris\'s Amp Governance UI claims bribes from it' },
  compounder:       { built_by: 'Eris Protocol', source: 'https://github.com/erisprotocol/contracts-tokenfactory', audit: 'https://github.com/SCV-Security/PublicReports/blob/main/Eris%20Protocol/Eris%20Protocol%20-%20amp-compounder%20-%20Audit%20Report%20v1.0.pdf', docs: 'https://docs.erisprotocol.com/', how_to_confirm: 'ampLP tokens are minted by this contract' },
  dao_main_wallet:  { built_by: 'AllianceDAO (DAODAO)', source: 'https://daodao.zone/dao/terra1sffd4efk2jpdt894r04qwmtjqrrjfc52tmj6vkzjxqhd8qqu2drs3m5vzm', audit: null, docs: null, how_to_confirm: 'DAODAO shows this as the AllianceDAO treasury' },
};
function verifyLinks(a, tiers) {
  const links = [{ label: 'Chain explorer (address, code, tx history)', url: 'https://chainsco.pe/terra2/address/' + a }, { label: 'Address catalog — how this site knows it', url: 'https://thealliancedao.com/address-catalog.html?q=' + a }];
  for (const t of tiers) {
    if (t.tier === 'structural' && STRUCTURAL_PROVENANCE[t.key]) { const p = STRUCTURAL_PROVENANCE[t.key]; links.push({ label: 'Source code — ' + p.built_by, url: p.source }); if (p.audit) links.push({ label: 'Independent audit (SCV Security)', url: p.audit }); if (p.docs) links.push({ label: 'Protocol docs', url: p.docs }); t.how_to_confirm = p.how_to_confirm; t.built_by = p.built_by; }
    if (t.tier === 'gauge_set' && t.dex === 'Astroport') links.push({ label: 'Astroport pool', url: 'https://app.astroport.fi/pools' });
    if (t.tier === 'gauge_set') links.push({ label: 'Eris Amp Governance (gauge list)', url: 'https://www.erisprotocol.com/terra/amp-governance' });
  }
  return links;
}
function resolveAddr(reg, a) {
  const out = { address: a, tiers: [] };
  if (reg.structural[a]) out.tiers.push({ tier: 'structural', ...reg.structural[a], evidence: 'catalog.contracts — queried hourly by the capture engine; responses match the expected contract schema' });
  if (reg.gauge[a]) out.tiers.push({ tier: 'gauge_set', ...reg.gauge[a], evidence: 'listed by the TLA gauge controller in the live tla-snapshot' });
  if (reg.token[a]) out.tiers.push({ tier: 'token', ...reg.token[a], evidence: 'denom seen in live DEX pools by the token-catalog cron' });
  if (reg.entities[a]) out.tiers.push({ tier: 'curated', ...reg.entities[a], evidence: 'owner-curated label (docs/curated/wallets.json) — a human label, not chain proof' });
  if (reg.curated[a]) out.tiers.push({ tier: 'curated', ...reg.curated[a], evidence: 'owner-curated label (docs/curated/known_contracts.json) — a human label, not chain proof' });
  if (reg.pool[a]) out.tiers.push({ tier: 'dex_pool', ...reg.pool[a], evidence: 'pool listed in the live Astroport snapshot captured by the dex-data cron (chain-verified)' });
  if (reg.daoreg[a]) out.tiers.push({ tier: 'dao_registry', ...reg.daoreg[a], evidence: 'in ' + reg.daoreg[a].dao + '\'s own vetted contract registry (dao-originations) — a human label maintained per DAO, not chain proof' });
  // v1.11.0: trust product tier — lists each verification (method · ref · by · on · url). Evidence, not a verdict.
  if (reg.trusted[a]) { const t = reg.trusted[a]; out.tiers.push({ tier: 'trust_register', label: t.label, type: t.type, protocol: t.protocol, methods: t.methods, human_only: t.human_only, verified: t.verified.map(v => ({ method: v.method, ref: v.ref, by: v.by, on: v.on, url: v.url || null })), evidence: t.human_only ? 'known ONLY by human labels (' + t.methods.join(', ') + ') — no chain-level evidence' : 'known by ' + t.methods.join(', ') + ' — see verified[] for each check and its link' }); }
  if (!out.tiers.length) out.tiers.push({ tier: 'unknown', evidence: 'no platform registry knows this address — unverified, not necessarily bad' });
  out.verify = verifyLinks(a, out.tiers);
  return out;
}
const GAUGES = ['stable', 'project', 'bluechip', 'single'];
function decodeMsg(m) {
  // wasm.execute.msg may be an object or a base64 JSON string (DAODAO exports both)
  if (m && typeof m === 'object') return { msg: m, encoded: false };
  if (typeof m === 'string') { try { return { msg: JSON.parse(Buffer.from(m, 'base64').toString('utf8')), encoded: true }; } catch {} try { return { msg: JSON.parse(m), encoded: false }; } catch {} }
  return { msg: {}, encoded: false, undecodable: true };
}
// GENERIC WALK (v1.9.2): the audit must not depend on recognising a message shape.
// Walk the decoded message recursively; at every node: a base64 string that decodes
// to JSON (cw20 `send` hooks, router sub-msgs, DAODAO wrappers) is decoded and
// walked; every terra1… address is resolved; every {denom, amount} pair is
// denominated; every amount-like field whose token cannot be determined is listed
// as unresolved. Whatever is left unresolved is reported AS unresolved — the model
// presents that list verbatim instead of filling the blanks.
function walkMsg(reg, node, path, acc, depth) {
  if (depth > 12 || node == null) return;
  if (typeof node === 'string') {
    if (/^terra1[02-9ac-hj-np-z]{38,58}$/.test(node)) { acc.addresses.add(node); return; }
    if (node.length > 16 && /^[A-Za-z0-9+/=]+$/.test(node)) { try { const j = JSON.parse(Buffer.from(node, 'base64').toString('utf8')); if (j && typeof j === 'object') { acc.decoded.push({ path, keys: Object.keys(j).slice(0, 6) }); walkMsg(reg, j, path + '(b64)', acc, depth + 1); return; } } catch {} }
    if (/^\d{7,}$/.test(node)) acc.big_numbers.push({ path, value: node, note: 'large integer with no denom context — not converted' });
    return;
  }
  if (Array.isArray(node)) { node.forEach((x, i) => walkMsg(reg, x, path + '[' + i + ']', acc, depth + 1)); return; }
  if (typeof node === 'object') {
    if (typeof node.denom === 'string' && node.amount != null) { const h = human(reg, node.denom, node.amount); acc.amounts.push({ path, ...h }); if (!h.symbol) acc.unresolved_denoms.add(node.denom); }
    // token-at-a-different-depth shapes: Astroport {info:{native_token:{denom}}|{token:{contract_addr}}, amount},
    // cw20 {info:{cw20:addr}}, Skip {native:{denom,amount}} (caught above), and any {asset_info|info|token, amount}
    if (node.amount != null && typeof node.denom !== 'string' && !node.cw20) {
      const info = node.info || node.asset_info || node.token_info || null;
      const tokenId = info && (((info.native_token || {}).denom) || ((info.token || {}).contract_addr) || info.cw20 || info.native || (typeof info === 'string' ? info : null));
      if (tokenId) { const h = human(reg, tokenId, node.amount); acc.amounts.push({ path, ...h, shape: 'info+amount' }); if (!h.symbol) acc.unresolved_denoms.add(tokenId); }
      else if (acc.tokenContext) { const h = human(reg, acc.tokenContext, node.amount); acc.amounts.push({ path, ...h, shape: 'cw20 call on token contract' }); if (!h.symbol) acc.unresolved_denoms.add(acc.tokenContext); }
      else if (/^\d{7,}$/.test(String(node.amount))) acc.big_numbers.push({ path: path + '.amount', value: String(node.amount), note: 'amount with no token context — not converted' });
    }
    if (node.cw20 && typeof node.cw20 === 'string' && node.amount != null) { const d = reg.denom[node.cw20]; acc.amounts.push({ path, raw: String(node.amount), denom: node.cw20, symbol: d ? d.symbol : null, human: d ? (Number(node.amount) / Math.pow(10, d.decimals)).toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' ' + d.symbol : null, note: d ? undefined : 'cw20 not in any registry — amount left raw' }); if (!d) acc.unresolved_denoms.add(node.cw20); }
    for (const [k, v] of Object.entries(node)) { if (k === 'denom' || k === 'amount') continue; walkMsg(reg, v, path ? path + '.' + k : k, acc, depth + 1); }
  }
}
function human(reg, denom, raw) {
  const d = reg.denom[denom]; const n = Number(raw);
  if (!d) return { raw: String(raw), denom, symbol: null, human: null, note: 'denom not in any registry — amount left raw, NOT converted' };
  const v = n / Math.pow(10, d.decimals);
  return { raw: String(raw), denom, symbol: d.symbol, decimals: d.decimals, human: v.toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' ' + d.symbol, source: d.source };
}
const RISKY_KEYS = ['migrate', 'update_admin', 'clear_admin', 'set_owner', 'transfer_ownership', 'update_config', 'propose_new_owner', 'instantiate', 'burn', 'mint'];
function extractMessages(text) {
  // find the first JSON array/object in the pasted text that looks like cosmos msgs
  const m = text.match(/(\[[\s\S]*\]|\{[\s\S]*\})/); if (!m) return null;
  for (const cand of [m[1], m[1].replace(/,\s*([\]}])/g, '$1')]) { try { const j = JSON.parse(cand); return Array.isArray(j) ? j : [j]; } catch {} }
  return null;
}
async function auditProposal(msgs) {
  const reg = await auditRegistries();
  const findings = [], addresses = {}, flags = [];
  const seen = (a) => { if (!addresses[a]) addresses[a] = resolveAddr(reg, a); return addresses[a]; };
  const allowances = [];
  msgs.forEach((raw, i) => {
    const ex = raw && raw.wasm && raw.wasm.execute; const bank = raw && raw.bank; const stake = raw && (raw.staking || raw.distribution || raw.gov);
    const f = { index: i + 1, kind: ex ? 'wasm.execute' : bank ? 'bank' : Object.keys(raw || {}).join(',') || 'unknown', notes: [] };
    if (ex) {
      f.contract = seen(ex.contract_addr); const dec = decodeMsg(ex.msg); const msg = dec.msg || {}; const action = Object.keys(msg)[0] || '?'; f.action = action; f.msg_was_base64 = !!dec.encoded; if (dec.undecodable) flags.push(`msg ${i + 1}: execute msg could not be decoded`);
      f.funds = (ex.funds || []).map(x => human(reg, x.denom, x.amount));
      const body = msg[action] || {};
      f.decoded_msg = JSON.stringify(msg).slice(0, 2000);
      const acc = { addresses: new Set(), amounts: [], decoded: [], big_numbers: [], unresolved_denoms: new Set(), tokenContext: reg.denom[ex.contract_addr] ? ex.contract_addr : null };
      walkMsg(reg, msg, action, acc, 0);
      acc.addresses.forEach(a => seen(a));
      f.nested_decoded = acc.decoded; f.amounts_found = acc.amounts; f.unresolved = { denoms: [...acc.unresolved_denoms], raw_numbers_without_token: acc.big_numbers, addresses: [...acc.addresses].filter(a => resolveAddr(reg, a).tiers[0].tier === 'unknown') };
      if (acc.unresolved_denoms.size) flags.push(`msg ${i + 1}: ${acc.unresolved_denoms.size} token denom(s) unknown to every registry — amounts left raw`);
      // swap routers (Skip Go / Astroport router): swap_and_action / execute_swap_operations
      const sa = action === 'swap_and_action' ? body : null;
      if (sa) {
        const ops = (((sa.user_swap || {}).swap_exact_asset_in || {}).operations) || [];
        const first = ops[0] || {}, last = ops[ops.length - 1] || {};
        const min = sa.min_asset && sa.min_asset.native ? human(reg, sa.min_asset.native.denom, sa.min_asset.native.amount) : null;
        const dest = sa.post_swap_action && sa.post_swap_action.transfer && sa.post_swap_action.transfer.to_address;
        f.swap = { venue: ((sa.user_swap || {}).swap_exact_asset_in || {}).swap_venue_name || null, denom_in: reg.denom[first.denom_in] ? reg.denom[first.denom_in].symbol : first.denom_in || null, denom_out: reg.denom[last.denom_out] ? reg.denom[last.denom_out].symbol : last.denom_out || null,
          amount_in: f.funds[0] || null, min_out: min, pools: ops.map(o => { const r = seen(o.pool); return { address: o.pool, known_as: r.tiers[0].name || null, tier: r.tiers[0].tier }; }), destination: dest ? seen(dest) : null, destination_is_sender: false };
        if (dest && !reg.entities[dest] && !reg.daoreg[dest] && !reg.structural[dest]) flags.push(`msg ${i + 1}: swap proceeds are sent to an address no registry knows (${dest})`);
        if (!min) flags.push(`msg ${i + 1}: swap has no minimum-output guard`);
      }
      JSON.stringify(body).replace(/terra1[02-9ac-hj-np-z]{38,58}/g, (a) => { seen(a); return a; });
      if (action === 'increase_allowance') { allowances.push({ token: ex.contract_addr, spender: body.spender, amount: body.amount }); f.spender = seen(body.spender); f.amount = body.amount; }
      if (action === 'add_bribe') {
        const b = body.bribe || {}, info = b.info || {}, tok = info.cw20 || info.native, fi = body.for_info || {}, pool = fi.cw20 || fi.native, dist = (body.distribution && body.distribution.func) || {};
        f.bribe = { token: tok ? seen(tok) : null, amount: b.amount, gauge: body.gauge, pool: pool ? seen(pool) : null, distribution: dist };
        if (!GAUGES.includes(body.gauge)) flags.push(`msg ${i + 1}: gauge "${body.gauge}" is not one of ${GAUGES.join('/')}`);
        const g = pool && reg.gauge[pool]; if (g && g.bucket && body.gauge && g.bucket !== body.gauge) flags.push(`msg ${i + 1}: pool ${g.name} is in the ${g.bucket} bucket but the bribe targets gauge "${body.gauge}"`);
        if (!g) flags.push(`msg ${i + 1}: for_info pool is NOT in the live gauge set — the bribe would target a pool the controller does not list`);
        const al = allowances.find(x => x.token === tok && x.spender === ex.contract_addr);
        if (info.cw20) { if (!al) flags.push(`msg ${i + 1}: cw20 bribe with no matching increase_allowance to this contract`); else if (al.amount !== b.amount) flags.push(`msg ${i + 1}: allowance ${al.amount} ≠ bribe amount ${b.amount} (leftover approval)`); else f.notes.push('allowance equals bribe amount — nothing left approved'); }
        if (dist.start != null && dist.end != null) {
          const n = Number(dist.end) - Number(dist.start);   // end is exclusive: E199→E209 = 10 periods (E199..E208)
          f.bribe.periods = n; f.bribe.periods_text = `${n} periods (E${dist.start} through E${Number(dist.end) - 1}; end ${dist.end} is exclusive)`;
          if (b.amount && n > 0) { const pp = human(reg, tok, String(Math.round(Number(b.amount) / n))); f.bribe.per_period = pp.human || (pp.raw + ' raw'); f.bribe.amount_human = (human(reg, tok, b.amount).human || b.amount + ' raw'); }
          f.notes.push(`${dist.func_type || 'linear'} distribution: ${f.bribe.periods_text}`);
        }
        const rw = pool && reg.runway[pool]; if (rw) { f.bribe.current_runway = rw; const cur = runwayCurrentPeriod; if (cur != null) f.bribe.runway_text = `today's pot is funded for ${rw.epochs_left} more period(s) after the current one (E${cur}) — i.e. through E${cur + rw.epochs_left}; this bribe runs E${dist.start}–E${Number(dist.end) - 1}`; }
        if (!(reg.structural[ex.contract_addr] && reg.structural[ex.contract_addr].key === 'bribe_manager')) flags.push(`msg ${i + 1}: add_bribe is sent to an address that is NOT the registered TLA bribe manager`);
      }
      if (RISKY_KEYS.includes(action)) flags.push(`msg ${i + 1}: "${action}" is an administrative/upgrade action — treat as high-scrutiny`);
      if ((ex.funds || []).some(x => x.denom === 'uluna' && Number(x.amount) > 1e9)) flags.push(`msg ${i + 1}: attaches ${human(reg, 'uluna', (ex.funds || []).find(x => x.denom === 'uluna').amount).human} in funds (over 1,000 LUNA)`);
    } else if (bank) { const send = bank.send || {}; f.to = send.to_address ? seen(send.to_address) : null; f.amount = send.amount; if (f.to && f.to.tiers[0].tier === 'unknown') flags.push(`msg ${i + 1}: bank send to an address no registry knows`); }
    else if (stake) { f.notes.push('staking/distribution/gov module message — outside TLA gauge mechanics'); }
    findings.push(f);
  });
  const tiers = Object.values(addresses).map(a => a.tiers[0].tier);
  const unresolved = { addresses: Object.values(addresses).filter(a => a.tiers[0].tier === 'unknown').map(a => a.address), denoms: [...new Set(findings.flatMap(f => (f.unresolved && f.unresolved.denoms) || []))], actions: findings.filter(f => f.kind === 'wasm.execute' && !/^(increase_allowance|add_bribe|swap_and_action|transfer|send|execute|propose|vote|claim|stake|unstake|withdraw|deposit|update_config|migrate|update_admin|mint|burn)$/.test(f.action)).map(f => `msg ${f.index}: ${f.action}`) };
  return {
    summary: { messages: msgs.length, addresses: Object.keys(addresses).length, unknown_addresses: tiers.filter(t => t === 'unknown').length, flags: flags.length },
    registries_loaded: reg.loaded, findings, addresses, flags, unresolved,
    how_to_read: 'Tiers are evidence, not verdicts. structural/gauge_set/token = chain-verified by live captures; trust_register = the platform trust product listing HOW the address is known (methods chain/github/scv_audit/oak_audit are checkable without trusting this site; owner/project_team/dao_registry/docs are human labels; past_prop is precedent) — print its verified[] entries with their links; curated = a human label; unknown = unverified. No finding here asserts a proposal is "safe". This site\'s registry is NOT the source of truth — the chain is; every address carries independent `verify` links (explorer, source repo, audit) so the reader can check without trusting this site.',
  };
}
// v1.14.0 — the NFT tools: fetch one shard, lift one block, compact it (lib/nft-tools.js). Collections from tenants.json.
let tenantsCache = { at: 0, cols: null }; let byTokenIndexCache = {}; let sysCache = {};
async function nftCollections() {
  if (tenantsCache.cols && Date.now() - tenantsCache.at < 15 * 60 * 1000) return tenantsCache.cols;
  try { const r = await fetch(`${CORE}/docs/curated/tenants.json`, { headers: { 'User-Agent': 'tla-help-agent' } }); const j = r.ok ? await r.json() : null; const cols = NFT.collectionsFromTenants(j); if (cols.length) { tenantsCache = { at: Date.now(), cols }; return cols; } } catch (e) { /* fall through */ }
  return tenantsCache.cols || ['adao', 'pixel-lions', 'tla-locks'];   // the registry's list when reachable; the known set otherwise
}
const EXTRA_COLLECTIONS = String(process.env.NFT_EXTRA_COLLECTIONS || 'tla-locks').split(',').map(x => x.trim()).filter(Boolean);   // collections with a ledger that are the platform's, not an ally's (TLA locks)
async function nftCollectionsAll() { const cols = await nftCollections(); return [...cols, ...EXTRA_COLLECTIONS.filter(c => !cols.includes(c))];
}
async function nftSystem(slug) {   // the collection's machinery addresses (contract, custodians, venues) — for the journey summary
  if (sysCache[slug] && Date.now() - sysCache[slug].at < 60 * 60 * 1000) return sysCache[slug].set;
  const set = new Set(); try { const [c, v] = await Promise.all([fetch(`${NFTC_REPO}/${slug}/collection.json`).then(r => r.ok ? r.json() : null), fetch(`${NFTC_REPO}/venues.json`).then(r => r.ok ? r.json() : null)]);
    const walk = (x) => { if (!x) return; if (typeof x === 'string') { if (/^terra1[a-z0-9]{38,58}$/.test(x)) set.add(x); return; } if (Array.isArray(x)) return x.forEach(walk); if (typeof x === 'object') { Object.keys(x).forEach(walk); Object.values(x).forEach(walk); } };
    if (c) { walk(c.nft_contract); walk(c.capture); walk(c.governance); } for (const ve of Object.values((v && v.venues) || {})) if (ve && ve.address) set.add(ve.address); } catch (e) { /* empty set: summary counts every address as a wallet */ }
  sysCache[slug] = { at: Date.now(), set }; return set;
}
async function nftTool(name, input) {
  const slugAsk = String(input.collection || '').trim().toLowerCase();
  const known = await nftCollectionsAll();
  if (name === 'nft_wallet') {
    const a = String(input.address || '').trim(); if (!NFT.ADDR.test(a)) return { error: 'invalid terra1 address' };
    if (!NFT.hasWalletRule()) return { error: 'by-wallet shard rule unavailable on this deploy (nfts/nft-flows/lib/by-wallet.js) — read nft-collections/<slug>/ledger/by-wallet/index.json for the rule and use read_product with key' };
    const slugs = slugAsk ? [slugAsk] : known; if (slugAsk && !known.includes(slugAsk)) return { error: `unknown collection "${slugAsk}" — known: ${known.join(', ')}` };
    const out = { address: a, collections: {} , note: 'per collection: holdings_now by state, held_past (closed positions, P&L two ways), counts, events (head/tail when long). "Not on this collection" = no ledger record names the address. Staked tokens still belong to the wallet (state says where they sit).' };
    for (const slug of slugs) {
      try { const r = await fetch(NFT.walletShardUrl(slug, a), { headers: { 'User-Agent': 'tla-help-agent' } });
        if (r.status === 404) { out.collections[slug] = { unavailable: 'by-wallet shards not built yet for this collection (org-nft-flows 1.5.1 writes them on its next run)' }; continue; }
        if (!r.ok) { out.collections[slug] = { error: 'fetch ' + r.status }; continue; }
        const j = await r.json(); const block = j.wallets && j.wallets[a];
        out.collections[slug] = block ? NFT.compactWallet(block, slug) : { not_on_this_collection: true, shard_read: NFT.walletShard(a), shard_updated_at: j.updatedAt || undefined };
      } catch (e) { out.collections[slug] = { error: String(e.message || e).slice(0, 120) }; }
    }
    return out;
  }
  // nft_token
  const slug = slugAsk; if (!known.includes(slug)) return { error: `unknown collection "${slug}" — known: ${known.join(', ')}` };
  const id = String(input.token_id || '').trim().replace(/^#/, ''); if (!id) return { error: 'token_id required' };
  try {
    let shardSize = 100; if (!byTokenIndexCache[slug] || Date.now() - byTokenIndexCache[slug].at > 60 * 60 * 1000) { const ir = await fetch(`${NFTC_REPO}/${slug}/ledger/by-token/index.json`, { headers: { 'User-Agent': 'tla-help-agent' } }); byTokenIndexCache[slug] = { at: Date.now(), size: ir.ok ? ((await ir.json()).shard_size || 100) : 100 }; } shardSize = byTokenIndexCache[slug].size;
    const r = await fetch(NFT.tokenShardUrl(slug, id, shardSize), { headers: { 'User-Agent': 'tla-help-agent' } });
    if (r.status === 404) return { error: 'by-token shard not found for this collection/id' }; if (!r.ok) return { error: 'fetch ' + r.status };
    const j = await r.json(); const rows = j.tokens && j.tokens[id];
    if (!rows || !rows.length) return { collection: slug, token_id: id, records: 0, note: 'no ledger record for this id (unminted, or the id is not in this collection)' };
    const c = NFT.compactToken(rows, slug, id, await nftSystem(slug)); c.source_url = `https://github.com/thealliancedao/nft-collections/blob/main/${slug}/ledger/by-token/${NFT.tokenShard(id, shardSize)}.json`; return c;
  } catch (e) { return { error: 'fetch failed: ' + String(e.message || e).slice(0, 120) }; }
}
async function runTool(name, input) {
  if (name === 'audit_proposal') {
    const msgs = Array.isArray(input.messages) ? input.messages : extractMessages(String(input.messages_json || ''));
    if (!msgs) return { error: 'could not parse proposal messages — paste the raw JSON array of messages' };
    return auditProposal(msgs);
  }
  if (name === 'read_product') {
    const p = String(input.path || '').replace(/\.\./g, '').replace(/^\/+/, '');
    if (!PRODUCT_PREFIXES.some(pre => p.startsWith(pre))) return { error: 'path not in the public product set' };
    try {
      // v1.13.0: governance products live in the dao-originations repo (adao / lion-dao / pixel-lions folders only)
           // v1.13.3 (2026-09-13): aDAO products moved to nft-collections/adao/ — `nfts/adao/…` (the historic path the docs still use) and
      // `nft-collections/<slug>/…` both route there; tla-core/nfts/adao no longer exists.
      const url = p.startsWith('dao-originations/') ? (/^dao-originations\/(adao|lion-dao|pixel-lions)\//.test(p) ? `${DAO_REPO}/${p.slice('dao-originations/'.length)}` : null)
                : p.startsWith('nfts/adao/') ? `${NFTC_REPO}/${p.slice('nfts/'.length)}`
                : p.startsWith('nft-collections/') ? `${NFTC_REPO}/${p.slice('nft-collections/'.length)}`
                : `${CORE}/${p}`;
      if (!url) return { error: 'dao-originations: only adao / lion-dao / pixel-lions are readable' };
      const srcUrl = url.replace('https://raw.githubusercontent.com/thealliancedao/', 'https://github.com/thealliancedao/').replace(/\/main\//, '/blob/main/');   // v1.15.0: the repo the file really came from
      const r = await fetch(url, { headers: { 'User-Agent': 'tla-help-agent' } });
      if (!r.ok) return { error: 'not found (' + r.status + ') — check the path against REPO-CATALOG' };
      let t = await r.text();
      // Surgical extraction: `key` pulls one pool/token/entry from big keyed files,
      // so the middle of a matrix is reachable (truncation used to cut it out).
      const key = String(input.key || '').trim();
      if (key && t.length > 4000) {
        try {
          const j = JSON.parse(t);
          const kl = key.toLowerCase();
          const hit = (arr) => arr.find(x => x && [x.address, x.owner, x.wallet, x.id, x.day, x.date].some(v => v != null && String(v).toLowerCase() === kl))   // v1.15.0: holder / proposal / day rows
                   || arr.find(x => x && String(x.name || x.symbol || x.canonical || '').toLowerCase() === kl)
                   || arr.find(x => x && String(x.name || x.symbol || x.denom || '').toLowerCase().includes(kl));
          let found = null, where = null;
          for (const field of ['pools', 'tokens', 'epochs', 'entries', 'vaults', 'members', 'wallets', 'holders', 'proposals', 'days', 'rows', 'points', 'records', 'tenants']) {   // v1.15.0: holders / proposals / days / rows / points / records   // v1.14.0: wallets (by-wallet shards); tokens[<id>] already lifts a by-token block
            if (Array.isArray(j[field])) { const h = hit(j[field]); if (h) { found = h; where = field; break; } }
            if (j[field] && typeof j[field] === 'object' && j[field][key]) { found = j[field][key]; where = field; break; }
            if (j[field] && typeof j[field] === 'object' && !Array.isArray(j[field])) {   // v1.15.0: a map whose keys carry a prefix ("a31") or whose entries carry the id — "31" finds a31
              const digits = kl.replace(/\D/g, ''); const ks = Object.keys(j[field]);
              const k2 = ks.find(k => k.toLowerCase() === kl) || (digits ? ks.find(k => k.replace(/\D/g, '') === digits) : null);
              if (k2) { found = j[field][k2]; where = field + '.' + k2; break; } }
          }
          if (!found && j[key]) { found = j[key]; where = 'root'; }
          if (found) {
            // v1.14.0: a block with an `events` array (by-wallet / by-token) is compacted head/tail, never cut mid-object
            if (found && typeof found === 'object' && !Array.isArray(found) && Array.isArray(found.events) && JSON.stringify(found).length > 13000) found = Object.assign({}, found, { events: { _truncated: true, total: found.events.length, first: found.events.slice(0, 6), last: found.events.slice(-30) } });
            else if (Array.isArray(found) && JSON.stringify(found).length > 13000) found = { _truncated: true, total: found.length, first: found.slice(0, 6), last: found.slice(-30) };
            return { path: p, extracted_key: key, from: where,
              meta: { epochs: j.epochs, generatedAt: j.generatedAt || (j.meta && j.meta.generated_at) },
              source_url: srcUrl,
              content: JSON.stringify(found).slice(0, 13000) };
          }
          const names = [];
          for (const field of ['pools', 'tokens']) if (Array.isArray(j[field])) for (const x of j[field]) names.push(x.name || x.symbol || (x.denom || '').slice(0, 20));
          if (names.length) return { path: p, error: 'key "' + key + '" not found', available: names.slice(0, 60) };
        } catch (e) { /* fall through to normal read */ }
      }
      if (t.length > 14000) {
        // arrays: keep shape + head/tail so recent events survive truncation
        try { const j = JSON.parse(t);
          if (Array.isArray(j)) t = JSON.stringify({ _truncated: true, total: j.length, first: j.slice(0, 8), last: j.slice(-30) });
          else if (j && typeof j === 'object') {   // v1.15.0: an OBJECT file keeps every header field; long arrays / maps shrink to head + tail
            const small = (v, n) => Array.isArray(v) && v.length > n ? { _truncated: true, total: v.length, first: v.slice(0, Math.ceil(n / 2)), last: v.slice(-Math.floor(n / 2)), hint: 'pass key=<address | id | day> for one row' }
              : (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length > n) ? (() => { const ks = Object.keys(v); const o = { _truncated: true, total_keys: ks.length, hint: 'pass key=<one of these keys> for one entry' }; ks.slice(0, Math.ceil(n / 2)).concat(ks.slice(-Math.floor(n / 2))).forEach(k => { o[k] = v[k]; }); return o; })() : v;
            let n = 20, out = null; for (let pass = 0; pass < 4; pass++) { const c = {}; for (const k of Object.keys(j)) c[k] = small(j[k], n); out = JSON.stringify(c); if (out.length <= 14000) break; n = Math.max(2, Math.floor(n / 2)); }
            t = out.length > 14000 ? out.slice(0, 14000) + '…[truncated]' : out;
          }
          else t = t.slice(0, 14000) + '…[truncated]';
        } catch (e) { t = t.slice(0, 14000) + '…[truncated]'; }
      }
      return { path: p, source_url: srcUrl, content: t };
    } catch (e) { return { error: 'fetch failed: ' + e.message }; }
  }
  if (name === 'nft_wallet' || name === 'nft_token') return nftTool(name, input);   // v1.14.0
  if (name === 'vote_market') return VMT.run(input);   // v1.16.0
  if (name === 'portfolio') return PT.run(input);   // v1.17.0
  if (name === 'contract_watch') return CWT.run(input);   // v1.24.0
  if (name === 'tla_whales') return TWT.run(input);   // v1.25.0
  if (name === 'take_rate') return TRT.run(input);   // v1.30.0
  if (name === 'tla_status') return TST.run(input);   // v1.34.0
  if (name === 'get_transaction') {
    const h = String(input.hash || '').replace(/[^A-Fa-f0-9]/g, '');
    if (h.length !== 64) return { error: 'invalid hash' };
    const d = await lcdFetch('/cosmos/tx/v1beta1/txs/' + h);
    return d.error ? d : compactTx(d);
  }
  if (name === 'search_address_txs') {
    const a = String(input.address || '');
    if (!/^terra1[a-z0-9]{38,58}$/.test(a)) return { error: 'invalid terra1 address' };
    const lim = Math.min(20, Math.max(1, parseInt(input.limit || 10, 10)));
    const q = encodeURIComponent(`message.sender='${a}'`);
    const d = await lcdFetch(`/cosmos/tx/v1beta1/txs?query=${q}&order_by=ORDER_BY_DESC&limit=${lim}`);
    if (d.error) return d;
    const list = (d.tx_responses || []).map((resp, i) => compactTx({ tx: (d.txs || [])[i], tx_response: resp }));
    return { count: list.length, txs: list, note: 'sender-side txs only (message.sender); incoming transfers do not appear here' };
  }
  return { error: 'unknown tool' };
}

// ---- QUESTION LOG (v1.10.0) ----------------------------------------------------
// What do people ask? Append a privacy-preserving record per question to
// tla-core/help-agent/questions/<yyyy-mm>.json (GitHub Contents API, batched).
// Stored: time, page, mode, the question with every terra1… address and tx
// hash REDACTED, whether a wallet was pinned (true/false — never the address),
// answer length, audit flag, cost. Never: IP, wallet, the answer text.
// Off unless QUESTION_LOG=1 and GITHUB_TOKEN are set on the service.
const QLOG_ON = process.env.QUESTION_LOG === '1' && !!process.env.GITHUB_TOKEN;
const QLOG_REPO = process.env.GITHUB_REPO || 'thealliancedao/tla-core';
const QLOG_FLUSH_MS = Number(process.env.QUESTION_LOG_FLUSH_MS || 2 * 60 * 1000), QLOG_MAX = 10;   // v1.15.1: 2 min / 10 questions (was 10 min / 25) — the owner reads the log to help a visitor while they are still asking
let qlog = [], qlogTimer = null;
function redact(q) { return String(q).replace(/terra1[02-9ac-hj-np-z]{38,58}/g, '[address]').replace(/\b[0-9A-Fa-f]{64}\b/g, '[txhash]').slice(0, 600); }
function logQuestion(rec) { if (!QLOG_ON) return; qlog.push(rec); if (qlog.length >= QLOG_MAX) flushQlog(); else if (!qlogTimer) qlogTimer = setTimeout(flushQlog, QLOG_FLUSH_MS); }
async function flushQlog() {
  if (qlogTimer) { clearTimeout(qlogTimer); qlogTimer = null; }
  const batch = qlog.splice(0); if (!batch.length) return;
  const ym = new Date().toISOString().slice(0, 7), path = `help-agent/questions/${ym}.json`;
  const api = `https://api.github.com/repos/${QLOG_REPO}/contents/${path}`;
  const hdrs = { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN, 'User-Agent': 'tla-help-agent', Accept: 'application/vnd.github+json' };
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      let sha = null, doc = { schemaVersion: 1, product: 'help-agent questions', month: ym, note: 'privacy-preserving: addresses/tx hashes redacted, no IP, no wallet, no answer text', questions: [] };
      const g = await fetch(api, { headers: hdrs });
      if (g.ok) { const j = await g.json(); sha = j.sha; try { doc = JSON.parse(Buffer.from(j.content, 'base64').toString('utf8')); } catch {} }
      doc.questions = (doc.questions || []).concat(batch); doc.count = doc.questions.length; doc.updatedAt = new Date().toISOString();
      const body = { message: `help-agent questions ${ym} (+${batch.length})`, content: Buffer.from(JSON.stringify(doc, null, 2)).toString('base64') }; if (sha) body.sha = sha;
      const put = await fetch(api, { method: 'PUT', headers: { ...hdrs, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      if (put.ok) return; if (put.status !== 409 && put.status !== 422) { console.log('qlog put failed', put.status); return; }
    } catch (e) { console.log('qlog error', e.message.slice(0, 80)); }
    await new Promise(r => setTimeout(r, 400 * attempt + Math.random() * 400));
  }
  qlog = batch.concat(qlog);   // keep for the next flush
}

// ---- the ask flow -------------------------------------------------------------
// v1.18.0: the conversation so far — alternating turns, oldest first, clipped; anything malformed is dropped (never trusted as instructions beyond chat text)
function cleanHistory(h) {
  if (!Array.isArray(h)) return [];
  const turns = h.filter(t => t && (t.role === 'user' || t.role === 'assistant') && typeof t.content === 'string' && t.content.trim()).slice(-6)
    .map(t => ({ role: t.role, content: t.content.slice(0, 1500) }));
  while (turns.length && turns[0].role !== 'user') turns.shift();   // the API wants user first
  const out = []; for (const t of turns) { if (out.length && out[out.length - 1].role === t.role) out[out.length - 1].content += '\n\n' + t.content; else out.push(t); }
  if (out.length && out[out.length - 1].role === 'user') out.pop();   // the new question is the next user turn
  return out;
}
async function ask(question, explicitWallet, page, mode, history) {
  const corpus = await grounding();
  const past = cleanHistory(history);
  const priorWallet = !/terra1[a-z0-9]{38,58}/.test(question) ? ((past.filter(t => t.role === 'user').map(t => t.content.match(/terra1[a-z0-9]{38,58}/)).filter(Boolean).pop() || [])[0] || null) : null;
  const walletBlock = await walletExtract(question, explicitWallet || priorWallet);
  const pageBlock = page ? `<visitor_context>The visitor is currently viewing: ${String(page).replace(/[^\w\-\/#.?=]/g,'').slice(0,100)} — tailor the answer to what that page shows.</visitor_context>\n` : '';
  let addendum = MODE_ADDENDA[mode] || null;
  // v1.9.0: pasted proposal messages → deterministic audit first, then the model explains it
  let auditBlock = '';
  if (/"contract_addr"|"wasm"\s*:|"bank"\s*:\s*\{/.test(question)) {
    const msgs = extractMessages(question);
    if (msgs) { try { const a = await auditProposal(msgs); auditBlock = '\n\n<proposal_audit>' + JSON.stringify(a).slice(0, 14000) + '</proposal_audit>'; addendum = (addendum ? addendum + '\n\n' : '') + MODE_ADDENDA.audit; } catch (e) { auditBlock = '\n\n<proposal_audit>{"error":"audit failed: ' + String(e.message).slice(0, 80) + '"}</proposal_audit>'; } }
  }
  const body = {
    model: MODEL,
    max_tokens: auditBlock ? 1100 : addendum ? 900 : 600,   // triage answers carry a draft block; audits carry a per-message table
    system: [
      { type: 'text', text: SYSTEM_RULES },
      // corpus as its own cached block: 90% cheaper on every repeat question.
      // v1.7.0: the mode addendum goes AFTER this block, so triage questions
      // share the same cached prefix as normal chat instead of invalidating it.
      { type: 'text', text: 'CORPUS:\n' + corpus, cache_control: { type: 'ephemeral' } },
      ...(addendum ? [{ type: 'text', text: addendum }] : []),
    ],
    messages: [...past, { role: 'user', content: pageBlock + (walletBlock ? walletBlock + '\n\n' : '') + (past.length ? '(follow-up to the conversation above)\n' : '') + question.slice(0, auditBlock ? 9000 : 2000) + auditBlock }],
  };
  body.tools = CHAIN_TOOLS;
  const track = (d) => { const u = d.usage || {};
    spend.usd += ((u.input_tokens || 0) * 1 + (u.output_tokens || 0) * 5 +
      (u.cache_read_input_tokens || 0) * 0.1 + (u.cache_creation_input_tokens || 0) * 1.25) / 1e6; };
  const call = async () => {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify(body),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error && d.error.message || ('API ' + r.status));
    track(d); return d;
  };
  // tool-use loop: the model may query the chain up to 3 times per question
  let d = await call(), rounds = 0;
  const MAX_ROUNDS = 4;
  while (d.stop_reason === 'tool_use' && rounds < MAX_ROUNDS) {
    rounds++;
    const uses = d.content.filter(c => c.type === 'tool_use');
    const results = [];
    for (const u2 of uses) {
      let out; try { out = await runTool(u2.name, u2.input || {}); } catch (e) { out = { error: 'tool failed: ' + String(e.message || e).slice(0, 200) }; }   // v1.11.1: a tool throw must not kill the answer
      results.push({ type: 'tool_result', tool_use_id: u2.id, content: JSON.stringify(out).slice(0, 12000) });
    }
    body.messages.push({ role: 'assistant', content: d.content });
    body.messages.push({ role: 'user', content: results });
    d = await call();
  }
  // v1.11.1 (owner report 2026-08-22: reply froze at "I'll decode and audit these messages…"):
  // when the model still wants a tool after the last round, the old code returned its
  // preamble text as the answer. Force ONE final text-only turn instead.
  if (d.stop_reason === 'tool_use') {
    body.messages.push({ role: 'assistant', content: d.content });
    body.messages.push({ role: 'user', content: [{ type: 'text', text: 'Tool budget is spent. Answer now, in full, from what you already have; say explicitly what you could not check.' }] });
    const saved = body.tools; delete body.tools; delete body.tool_choice;
    try { d = await call(); } finally { if (saved) body.tools = saved; }
  }
  // v1.11.3 (owner report 2026-08-24: audit reply froze again at "I'll audit these
  // messages…", this time with chain_queries:0 — stop_reason was max_tokens (cut
  // mid-tool-call) or end_turn on a bare announcement, so the v1.11.1 guard never
  // fired). Same cure, wider net: if what the visitor would see is nothing but a
  // short promise of future work, force ONE text-only turn with room to answer.
  {
    const visible = (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    const preambleOnly = visible.length < 220 && /^(I'?ll|I will|Let me|I am going to|I'm going to|First,? I)/i.test(visible);
    const cutMidTool = d.stop_reason === 'max_tokens' && (d.content || []).some(c => c.type === 'tool_use');
    if (preambleOnly || cutMidTool) {
      // A cut-off tool_use block can't be echoed back without a tool_result — replay only the text.
      body.messages.push({ role: 'assistant', content: [{ type: 'text', text: visible || '(no answer yet)' }] });
      body.messages.push({ role: 'user', content: [{ type: 'text', text: 'Do not announce what you will do. Produce the answer itself now, in plain text, from the audit block and context you already have; name anything you could not verify.' }] });
      const saved = body.tools; delete body.tools; delete body.tool_choice;
      body.max_tokens = Math.max(body.max_tokens || 0, 1400);
      try { d = await call(); } finally { if (saved) body.tools = saved; }
    }
  }
  const answer = (d.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n')
    || 'I could not complete the chain lookup — the public node may be busy. Try again, or paste the tx hash directly.';
  return { answer: stampTicket(answer, { page, wallet: explicitWallet }), spend_month_usd: Math.round(spend.usd * 1000) / 1000, chain_queries: rounds };
}

// ---- v1.19.0 tickets: the model drafts the block; the server stamps an ID + time (the model cannot make a unique one) and logs it ----
function stampTicket(answer, ctx) {
  const i = String(answer).indexOf('---TICKET---'); if (i < 0) return answer;
  const now = new Date(); const id = 'T-' + now.toISOString().slice(2, 10).replace(/-/g, '') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const head = `---TICKET---\nID: ${id}\nWHEN: ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC${ctx && ctx.page ? `\nFROM PAGE: ${String(ctx.page).slice(0, 120)}` : ''}`;
  const out = answer.slice(0, i) + head + answer.slice(i + '---TICKET---'.length);
  try { const j = out.indexOf('---END TICKET---'); console.log('[ticket]', id, JSON.stringify(out.slice(i, j > 0 ? j : i + 1500)).slice(0, 2000)); } catch (e) {}
  return out;
}

// ---- http surface -------------------------------------------------------------
function cors(req, res) {
  const o = req.headers.origin;
  res.setHeader('Access-Control-Allow-Origin', ORIGINS.includes(o) ? o : ORIGINS[0]);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}
const server = http.createServer(async (req, res) => {
  cors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

  if (req.method === 'GET' && req.url === '/health') {
    return send(200, { ok: true, version: VERSION, model: MODEL, month_spend_usd: Math.round(spend.usd * 1000) / 1000, budget_usd: BUDGET, corpus: corpusInfo });   // v1.24.0: the version (so a deploy can be told from the outside) and the corpus as last built (null until the first question)
  }
  if (req.method === 'POST' && req.url === '/ask') {
    if (!API_KEY) return send(503, { error: 'Assistant not configured (no API key). Use the report form — a maintainer reads every report.' });
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    const rl = rateOk(ip);
    if (!rl.ok) return send(429, { error: 'Rate limit reached: ' + RATE + ' questions per hour per visitor — it keeps the shared budget available for everyone. The FAQ and docs carry most answers; the report form always works.', rate_used: rl.used, rate_limit: RATE });
    if (!budgetOk()) return send(503, { error: 'The assistant hit its monthly budget cap — deliberately, so it can never surprise anyone with a bill. The report form and docs remain fully available.' });
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 32000) req.destroy(); });   // v1.10.0: proposal pastes are long; v1.18.0: + up to 6 history turns
    req.on('end', async () => {
      try {
        const parsed = JSON.parse(raw || '{}');
        // The chat UI gates on a scroll-through disclaimer; the API enforces it
        // too, so no alternate client can skip assent.
        if (parsed.accepted_disclaimer !== true) {
          return send(428, { error: 'disclaimer_required', message: 'Accept the disclaimer in the Help page chat before asking.' });
        }
        const q = (parsed.question || '').trim();
        if (!q) return send(400, { error: 'No question provided.' });
        const mode = (parsed.mode === 'report' || parsed.mode === 'request') ? parsed.mode : null;
        const t0 = Date.now();
        const out = await ask(q, parsed.wallet, parsed.page, mode, parsed.history);
        out.rate_used = rl.used; out.rate_limit = RATE;
        send(200, out);
        logQuestion({ at: new Date().toISOString(), page: String(parsed.page || '').slice(0, 80) || null, mode: mode || (/"contract_addr"|"wasm"\s*:/.test(q) ? 'audit' : 'chat'),
          question: redact(q), follow_up: Array.isArray(parsed.history) && parsed.history.length > 0, wallet_pinned: !!parsed.wallet, answer_chars: (out.answer || '').length, chain_queries: out.chain_queries || 0, ms: Date.now() - t0 });
      } catch (e) { send(500, { error: 'Assistant error: ' + e.message }); }
    });
    return;
  }
  send(404, { error: 'Not found. Endpoints: GET /health, POST /ask {question}.' });
});
// v1.15.1: a redeploy or restart (Render sends SIGTERM) used to drop every question still waiting in the batch — flush first
let _closing = false;
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, async () => { if (_closing) return; _closing = true; try { await Promise.race([flushQlog(), new Promise(r => setTimeout(r, 8000))]); } catch (e) {} process.exit(0); });
server.listen(process.env.PORT || 8787, () => console.log('help-agent listening'));
