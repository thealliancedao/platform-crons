// MOCK GATE — forum-index. Discourse shapes as forum.phoenix.money serves them (latest.json → topic_list.topics; /t/<id>.json →
// post_stream.posts[].cooked), with the real titles of 2026-12 and post bodies that use every way the forum writes a proposal number.
const F = require('./forum-index.js');
let pass = 0, fail = 0; const T = (n, c, d = '') => { c ? (pass++, console.log('  ✓ ' + n)) : (fail++, console.log('  ✗ ' + n + ' ' + d)); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('===== G1: extractRefs — what counts as a reference =====');
T('"Proposal #4856" → terra 4856', eq(F.extractRefs('Vote no on Proposal #4856 and 4857.').terra, [4856]));
T('bare "4857" in prose is NOT matched', eq(F.extractRefs('and 4857 is bad').terra, []));
T('"proposal 4862" / "prop. 4858" / "proposals 4855"', eq(F.extractRefs('see proposal 4862, prop. 4858 and proposals 4855 (passed)').terra, [4855, 4858, 4862]));
T('"#4863" standalone', eq(F.extractRefs('I voted on #4863 today').terra, [4863]));
T('mintscan / station / ping.pub links', eq(F.extractRefs('<a href="https://www.mintscan.io/terra/proposals/4856">x</a> https://station.terra.money/proposal/phoenix-1/4861 https://ping.pub/terra/gov/4860').terra, [4856, 4860, 4861]));
T('a 4-digit id under 4000 is ignored (years, amounts)', eq(F.extractRefs('in 2026 we paid proposal 1500 LUNA #2024').terra, []));
T('title "Why Terra Proposal 4858 Breaks…"', eq(F.extractRefs('Why Terra Proposal 4858 Breaks the Things That Keep This Chain Alive', true).terra, [4858]));
T('title "My Concerns Regarding Proposal #4859 – PFC"', eq(F.extractRefs('My Concerns Regarding Proposal #4859 – PFC CosmWasm Authorization', true).terra, [4859]));
T('"A305" / "A-272" / "A296\'s" → pd', eq(F.extractRefs('A305 failed like A-272; A296\'s ratification expired').pd, [272, 296, 305]));
T('"A 100 LUNA" is prose, not pd100', eq(F.extractRefs('A 100 LUNA deposit').pd, []));
T('"A1" inside a word (USDC.A1, 0xA12) is not matched', eq(F.extractRefs('token USDC.A1 and 0xA12 and A1234').pd, []));
T('daodao link on the PD DAO → pd; on another DAO → nothing', eq(F.extractRefs('https://daodao.zone/dao/terra1k8ug6dkzntczfzn76wsh24tdjmx944yj6mk063wum7n20cwd7lxq4lppjg/proposals/A313 and https://daodao.zone/dao/terra1sffd4efk2jpdt894r04qwmtjqrrjfc52tmj6vkzjxqhd8qqu2drs3m5vzm/proposals/A40').pd, [313]));
T('html is stripped, hrefs kept', eq(F.extractRefs('<p>See <a href="https://www.mintscan.io/terra/proposals/4863">this</a>&nbsp;and A309.</p>'), { terra: [4863], pd: [309] }));

console.log('===== G2: buildIndex — list, per-topic read, incremental re-read, byProposal =====');
const topics = [
  { id: 104, slug: 'proposal-to-transfer-tla', title: 'Proposal to transfer TLA and Treasury upgrade authority to PD Stewardship', category_id: 5, posts_count: 1, reply_count: 0, views: 55, created_at: '2026-12-03T03:06:00Z', last_posted_at: '2026-12-03T03:06:00Z', tags: [] },
  { id: 87, slug: 'preserve-tla', title: 'Preserve TLA liquidity incentives while removing validator stake and ending PD Treasury Alliance funding', category_id: 5, posts_count: 21, reply_count: 20, views: 240, created_at: '2026-11-28T00:00:00Z', last_posted_at: '2026-12-03T20:00:00Z', tags: [] },
  { id: 82, slug: 'why-4858', title: 'Why Terra Proposal 4858 Breaks the Things That Keep This Chain Alive', category_id: 5, posts_count: 1, reply_count: 0, views: 52, created_at: '2026-11-26T14:34:00Z', last_posted_at: '2026-11-26T14:34:00Z', tags: [] },
  { id: 5, slug: 'welcome', title: 'Welcome to Phoenix\'s Community Forum! :wave:', category_id: 4, posts_count: 1, reply_count: 0, views: 173, created_at: '2025-09-28T00:00:00Z', last_posted_at: '2025-09-28T00:00:00Z', tags: [] },
];
const pages = {
  'https://forum.phoenix.money/latest.json?no_definitions=true&page=0': { topic_list: { topics, more_topics_url: null } },
  'https://forum.phoenix.money/t/104.json': { id: 104, title: topics[0].title, posts_count: 1, post_stream: { posts: [{ post_number: 1, cooked: '<p>A YES vote hands over the ten TLA contracts under #4817, reaffirmed by #4856. Related: <a href="https://www.mintscan.io/terra/proposals/4863">4863</a>. The Stewardship answered with A313.</p>' }] } },
  'https://forum.phoenix.money/t/87.json': { id: 87, title: topics[1].title, posts_count: 21, post_stream: { posts: Array.from({ length: 20 }, (_, i) => ({ post_number: i + 1, cooked: i === 0 ? '<p>The Treasury change is Proposal #4862; 4858 was the expedited attempt.</p>' : '<p>reply ' + i + '</p>' })) } },
  'https://forum.phoenix.money/t/87.json?page=2': { id: 87, title: topics[1].title, posts_count: 21, post_stream: { posts: [{ post_number: 21, cooked: '<p>cryptobull: vote NO on 4862 and on prop 4861 too — see A305.</p>' }] } },
  'https://forum.phoenix.money/t/82.json': { id: 82, title: topics[2].title, posts_count: 1, post_stream: { posts: [{ post_number: 1, cooked: '<p>Vote no.</p>' }] } },
  'https://forum.phoenix.money/t/5.json': { id: 5, title: topics[3].title, posts_count: 1, post_stream: { posts: [{ post_number: 1, cooked: '<p>Welcome!</p>' }] } },
};
const calls = []; const fetchJson = async (u) => { calls.push(u); return pages[u] || null; };
(async () => {
  const d = await F.buildIndex({ fetchJson, prev: null, now: Date.parse('2026-12-04T17:00:00Z') });
  T('four topics listed, four read, no errors', d.listed === 4 && d.topicsRead === 4 && d.errors.length === 0, JSON.stringify([d.listed, d.topicsRead, d.errors]));
  T('topic 87 read on two pages (21 posts)', calls.includes('https://forum.phoenix.money/t/87.json?page=2'));
  T('104 → terra 4817, 4856, 4863 (title + body + link) and pd 313', eq(d.topics['104'].refs, { terra: [4817, 4856, 4863], pd: [313] }), JSON.stringify(d.topics['104'].refs));
  T('87 → terra 4861, 4862 (not bare 4858) and pd 305', eq(d.topics['87'].refs, { terra: [4861, 4862], pd: [305] }), JSON.stringify(d.topics['87'].refs));
  T('82 → terra 4858 from the title alone', eq(d.topics['82'].refs, { terra: [4858], pd: [] }));
  T('byProposal l4862 → [87]; l4856 → [104]; pd313 → [104]; pd305 → [87]', eq(d.byProposal.l4862, [87]) && eq(d.byProposal.l4856, [104]) && eq(d.byProposal.pd313, [104]) && eq(d.byProposal.pd305, [87]));
  T('the welcome topic carries no refs and no key', eq(d.topics['5'].refs, { terra: [], pd: [] }) && !Object.values(d.byProposal).some(a => a.includes(5)));
  T('topic url and category', d.topics['104'].url === 'https://forum.phoenix.money/t/proposal-to-transfer-tla/104' && d.topics['104'].category === 'Proposals');
  // incremental: topic 87 gets a new post; 104 unchanged → only 87 is re-read
  calls.length = 0;
  topics[1].posts_count = 22; topics[1].last_posted_at = '2026-12-04T10:00:00Z';
  pages['https://forum.phoenix.money/t/87.json?page=2'].post_stream.posts.push({ post_number: 22, cooked: '<p>and now also #4863</p>' }); pages['https://forum.phoenix.money/t/87.json'].posts_count = 22; pages['https://forum.phoenix.money/t/87.json?page=2'].posts_count = 22;
  const d2 = await F.buildIndex({ fetchJson, prev: d, now: Date.parse('2026-12-05T03:00:00Z') });
  T('second run re-reads only the moved topic (1 read, 3 kept)', d2.topicsRead === 1 && d2.kept === 3 && !calls.includes('https://forum.phoenix.money/t/104.json'), JSON.stringify([d2.topicsRead, d2.kept]));
  T('87 now also refs 4863; l4863 lists 87 first (newer) then 104', eq(d2.topics['87'].refs.terra, [4861, 4862, 4863]) && eq(d2.byProposal.l4863, [87, 104]), JSON.stringify(d2.byProposal.l4863));
  // a topic that falls off the list pages is kept from the previous index
  pages['https://forum.phoenix.money/latest.json?no_definitions=true&page=0'] = { topic_list: { topics: topics.slice(0, 2), more_topics_url: null } };
  const d3 = await F.buildIndex({ fetchJson, prev: d2, now: Date.parse('2026-12-06T03:00:00Z') });
  T('topics 82 and 5 kept from the previous index when the list no longer shows them', !!d3.topics['82'] && !!d3.topics['5'] && eq(d3.byProposal.l4858, [82]));
  // forum down: previous index kept, errors filled
  const d4 = await F.buildIndex({ fetchJson: async () => null, prev: d3, now: Date.parse('2026-12-07T03:00:00Z') });
  T('forum unreachable → previous topics and byProposal kept, errors says so', Object.keys(d4.topics).length === 4 && eq(d4.byProposal.l4862, d3.byProposal.l4862) && d4.errors.length === 1);
  // one topic unreadable: kept partial, title refs still used
  const d5 = await F.buildIndex({ fetchJson: async (u) => u.includes('/t/104.json') ? null : pages[u] || null, prev: null, now: Date.parse('2026-12-07T03:00:00Z') });
  T('one unreadable topic → marked partial, refs from its title, error recorded', d5.topics['104'] && d5.topics['104'].partial === true && d5.errors.length === 1);
  console.log(`\n${fail ? '❌' : '✅'} forum-index gate: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
