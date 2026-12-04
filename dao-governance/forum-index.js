/* forum-index.js — 1.0.0 (2026-12-04) — which forum threads discuss which proposal.
 * Owner: "we should try and have link to forum.phoenix.money in Terra props too so people can check for these".
 *
 * forum.phoenix.money is Discourse, and Discourse is public JSON: /latest.json?page=N lists topics, /t/<id>.json?page=M gives a
 * topic's posts (cooked HTML, 20 a page). No login, no key. This reads the topic list, re-reads only the topics whose last post
 * moved since the previous index, and writes ONE file to dao-originations:
 *
 *   forum/phoenix-forum.json
 *   { schemaVersion: 1, site, base, capturedAt, pagesRead, topicsRead, errors: [...],
 *     topics: { "<id>": { id, slug, title, url, category, posts, replies, views, created, last, refs: { terra: [4862], pd: [313] } } },
 *     byProposal: { "l4862": [87, 104], "pd313": [104] } }           ← the site's card key → topic ids, newest activity first
 *
 * Matching is deliberately narrow, so a card never claims a thread that merely contains a number:
 *   Terra x/gov   "proposal 4862", "prop. 4862", "#4862", "Proposal #4862", "4862 ·" in a TITLE, or a link whose path ends in
 *                 /proposals/4862, /proposal/4862, /gov/4862 (Station, Mintscan, ping.pub, chainsco.pe). Ids 4000–9999 only.
 *   PD Stewardship "A313" or "A-313" (a capital A, no space — "A 100 LUNA" is prose), or a daodao.zone link …/proposals/A313 — only on the PD DAO address, or without an
 *                 address at all (the forum writes them as "A305"). Ids 1–999.
 * Bare numbers in prose are not matched. A topic's title counts as text too.
 *
 * Fail-soft: a forum that cannot be read keeps the previous index (with `errors` filled) — the site then shows the search link only.
 * FORUM_INDEX=0 disables the step. Pure except for the injected fetchJson(url) → parsed JSON or null; the CLI below runs it alone.
 */
'use strict';
const VERSION = '1.0.0';
const SITE = { site: 'forum.phoenix.money', base: 'https://forum.phoenix.money' };
const CATEGORIES = { 4: 'General', 5: 'Proposals', 6: 'Ideas' };   // /site.json would list them; these three are the forum's (read 2026-12-04)
const PD_DAO = 'terra1k8ug6dkzntczfzn76wsh24tdjmx944yj6mk063wum7n20cwd7lxq4lppjg';

const stripHtml = (h) => String(h || '').replace(/<a\b[^>]*href="([^"]*)"[^>]*>/gi, ' $1 ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** the proposal ids a piece of text refers to → { terra: [4862…], pd: [313…] } (each sorted, unique) */
function extractRefs(text, isTitle) {
  const t = ' ' + stripHtml(text) + ' ';
  const terra = new Set(), pd = new Set();
  const okT = (n) => n >= 4000 && n <= 9999, okP = (n) => n >= 1 && n <= 999;
  let m;
  const reT = /\b(?:proposal|prop\.?|proposals)\s*#?\s*(\d{4})\b/gi; while ((m = reT.exec(t))) { const n = Number(m[1]); if (okT(n)) terra.add(n); }
  const reH = /(?:^|[\s(\[])#(\d{4})\b/g; while ((m = reH.exec(t))) { const n = Number(m[1]); if (okT(n)) terra.add(n); }
  const reL = /https?:\/\/[^\s"'<>)]*\/(?:proposals?|gov)\/(?:[a-z0-9-]+\/)?(\d{4})(?![\d])/gi;   /* …/proposals/4856 · …/proposal/phoenix-1/4861 · …/gov/4860 */ while ((m = reL.exec(t))) { const n = Number(m[1]); if (okT(n)) terra.add(n); }
  if (isTitle) { const reTitle = /(?:^|\s)(\d{4})(?=\s*[·:—–-]|\s*$)/g; while ((m = reTitle.exec(t.trim()))) { const n = Number(m[1]); if (okT(n)) terra.add(n); } }
  const reA = /(?:^|[\s(\[,;])A-?(\d{1,3})\b(?![.,]?\d)/g;   /* not after "/" — a link's A40 is judged by reD (which DAO it is on) */ while ((m = reA.exec(t))) { const n = Number(m[1]); if (okP(n)) pd.add(n); }
  const reD = /daodao\.zone\/dao\/(terra1[0-9a-z]+)\/proposals\/A(\d{1,3})\b/gi; while ((m = reD.exec(t))) { if (m[1] === PD_DAO) { const n = Number(m[2]); if (okP(n)) pd.add(n); } }
  return { terra: [...terra].sort((a, b) => a - b), pd: [...pd].sort((a, b) => a - b) };
}
const mergeRefs = (a, b) => ({ terra: [...new Set([...(a.terra || []), ...(b.terra || [])])].sort((x, y) => x - y), pd: [...new Set([...(a.pd || []), ...(b.pd || [])])].sort((x, y) => x - y) });

/** read one topic's posts (every page) and return its refs; null when it could not be read */
async function readTopic(fetchJson, id, maxPages) {
  let refs = { terra: [], pd: [] }, title = null, posts = 0, pagesRead = 0;
  for (let page = 1; page <= (maxPages || 5); page++) {
    const d = await fetchJson(`${SITE.base}/t/${id}.json${page > 1 ? '?page=' + page : ''}`);
    if (!d || !d.post_stream) { if (page === 1) return null; break; }
    pagesRead++;
    if (page === 1) { title = d.title || null; posts = Number(d.posts_count) || 0; refs = mergeRefs(refs, extractRefs(d.title || '', true)); }
    const ps = Array.isArray(d.post_stream.posts) ? d.post_stream.posts : [];
    for (const p of ps) refs = mergeRefs(refs, extractRefs(p.cooked || p.raw || '', false));
    const seen = page * 20; if (!ps.length || seen >= posts) break;
  }
  return { refs, title, posts, pagesRead };
}

/** build the index. o: { fetchJson, prev (the previous index or null), now, maxListPages (default 3), maxTopicPages (default 5) } */
async function buildIndex(o) {
  const fetchJson = o.fetchJson, prev = (o.prev && o.prev.topics) ? o.prev : { topics: {} }, now = o.now || Date.now();
  const errors = [], topics = {}; let pagesRead = 0, topicsRead = 0, listed = 0;
  // 1. the topic list (newest activity first); stop when a page is empty
  const list = [];
  for (let page = 0; page < (o.maxListPages || 3); page++) {
    const d = await fetchJson(`${SITE.base}/latest.json?no_definitions=true&page=${page}`);
    const ts = d && d.topic_list && Array.isArray(d.topic_list.topics) ? d.topic_list.topics : null;
    if (!ts) { if (page === 0) { errors.push('the topic list could not be read'); } break; }
    pagesRead++; for (const t of ts) if (t && t.id != null) list.push(t); if (!ts.length || !(d.topic_list.more_topics_url)) break;
  }
  if (errors.length && !list.length) { return Object.assign({}, prev, { schemaVersion: 1, version: VERSION, site: SITE.site, base: SITE.base, capturedAt: new Date(now).toISOString(), pagesRead, topicsRead, errors, byProposal: prev.byProposal || {}, topics: prev.topics || {} }); }
  listed = list.length;
  // 2. per topic: keep the previous read when the last post has not moved; else re-read every page
  for (const t of list) {
    const id = String(t.id), old = prev.topics[id];
    const last = t.last_posted_at || t.bumped_at || null, posts = Number(t.posts_count) || 0;
    const base = { id: t.id, slug: t.slug || null, title: t.title || (old && old.title) || null, url: `${SITE.base}/t/${t.slug || 'topic'}/${t.id}`, category: CATEGORIES[t.category_id] || (t.category_id != null ? 'category ' + t.category_id : null), posts, replies: Number(t.reply_count) || 0, views: Number(t.views) || 0, created: t.created_at || null, last, tags: Array.isArray(t.tags) ? t.tags : [] };
    if (old && old.last === last && old.posts === posts && old.refs) { topics[id] = Object.assign({}, base, { refs: old.refs, readAt: old.readAt || null }); continue; }
    const r = await readTopic(fetchJson, t.id, o.maxTopicPages);
    if (!r) { errors.push(`topic ${id} could not be read`); topics[id] = Object.assign({}, base, { refs: old && old.refs ? old.refs : extractRefs(t.title || '', true), readAt: old && old.readAt ? old.readAt : null, partial: true }); continue; }
    topicsRead++;
    topics[id] = Object.assign({}, base, { title: r.title || base.title, refs: r.refs, readAt: new Date(now).toISOString() });
  }
  // topics that dropped off the list pages we read are kept from the previous index (old threads do not stop mattering)
  for (const [id, old] of Object.entries(prev.topics || {})) if (!topics[id]) topics[id] = old;
  // 3. the card key → topic ids, newest activity first
  const byProposal = {};
  for (const t of Object.values(topics)) { const r = t.refs || {}; for (const n of r.terra || []) (byProposal['l' + n] = byProposal['l' + n] || []).push(t); for (const n of r.pd || []) (byProposal['pd' + n] = byProposal['pd' + n] || []).push(t); }
  for (const k of Object.keys(byProposal)) byProposal[k] = byProposal[k].sort((a, b) => String(b.last || '').localeCompare(String(a.last || ''))).map(t => t.id);
  return { schemaVersion: 1, version: VERSION, site: SITE.site, base: SITE.base, capturedAt: new Date(now).toISOString(), listed, pagesRead, topicsRead, kept: Object.keys(topics).length - topicsRead, errors, topics, byProposal };
}

module.exports = { VERSION, SITE, extractRefs, readTopic, buildIndex, stripHtml };

if (require.main === module) {   // node forum-index.js [prev.json] → prints the index (no write)
  const https = require('https'), fs = require('fs');
  const fetchJson = (url) => new Promise((resolve) => { const r = https.get(url, { headers: { 'User-Agent': 'org-dao-governance forum-index/' + VERSION, Accept: 'application/json' } }, (res) => { let d = ''; res.on('data', c => d += c); res.on('end', () => { try { resolve(res.statusCode === 200 ? JSON.parse(d) : null); } catch (e) { resolve(null); } }); }); r.on('error', () => resolve(null)); r.setTimeout(20000, () => { r.destroy(); resolve(null); }); });
  const prev = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : null;
  buildIndex({ fetchJson, prev }).then(d => { console.log(JSON.stringify(d, null, 1)); });
}
