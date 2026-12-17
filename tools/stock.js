/* What the questions are short of: the app's own count, outside a browser.
 *
 *   node tools/stock.js TABS.json [--days=35] [--acc=0.85]
 *
 * TABS.json holds the Sheet's tabs as the Sheets connector gives them (rows of cells, the heading first):
 *   { "Profiles": [[id, "", track, pair, slot, flavor, aura], ...], "Answers": [...], "Tests": [...], "Pages": [...],
 *     "blocked": "the text of the setting blocked" }
 * A name is not needed and is dropped. The file holds the family's answers: keep it in .weekly/ (git leaves it out).
 *
 * It runs app.js itself on stand-ins for the page (nothing is drawn, nothing is sent), so the pools, the halves of the
 * twins, what each class has reached and the pick of every day are the app's and not a copy. It prints, as JSON:
 *   stock    for each girl and subject, the new questions left and how many days of play they last, the fewest first
 *   ahead    the coming days played with the app's pick at the given accuracy: when a question first comes round again
 *   exams    the exams of the next three weeks, and whether their topics are in EXAM_TOPICS
 *   stuck    the topic each girl is stuck in, if any, and whether it has an idea and a moving picture
 *   marks    how many "not learned yet" marks wait, and pages that wait for questions
 *   facts    the last day that has a fact of its own */
const fs = require("fs"), path = require("path"), vm = require("vm");
const ROOT = path.join(__dirname, ".."), arg = (k, d) => { const a = process.argv.find(x => x.startsWith("--" + k + "=")); return a ? +a.split("=")[1] : d; };
const file = process.argv[2];
if (!file || file.startsWith("--")) { console.error("node tools/stock.js TABS.json [--days=35] [--acc=0.85]"); process.exit(2); }
const tabs = JSON.parse(fs.readFileSync(file, "utf8")), body = n => (tabs[n] || []).slice(1).filter(r => r && r.length);
const day = v => String(v || "").slice(0, 10);

/* the page: anything asked of it answers with itself */
const any = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => "" : k === Symbol.iterator ? function* () {} : k === "length" ? 0 : k === "then" ? undefined : any, apply: () => any, construct: () => any, set: () => true, has: () => true });
const store = {}, kept = { getItem: k => store[k] === undefined ? null : store[k], setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
const banks = {}; fs.readdirSync(path.join(ROOT, "data/bank")).forEach(f => { banks[f.replace(/\.json$/, "")] = JSON.parse(fs.readFileSync(path.join(ROOT, "data/bank", f), "utf8")); });
const win = { FQ_TEST: {}, FQ_PREVIEW: true, FQ_CONFIG: { apiUrl: "" }, FQ_BANKS: banks, addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1, scrollTo() {}, scrollY: 0 };
win.FQ_DEMO = { profiles: body("Profiles").filter(r => r[0]).map(r => ({ id: String(r[0]), name: String(r[0]), track: String(r[2]), pair: String(r[3] || ""), slot: +r[4] || 0, flavor: String(r[5] || "stage"), aura: String(r[6] || "orchid") })), tokens: {} };
class Quiet { constructor() {} observe() {} disconnect() {} }
const box = Object.assign(win, { window: win, document: any, navigator: { userAgent: "stock" }, location: { href: "http://x/", search: "", protocol: "http:", reload() {} }, localStorage: kept, sessionStorage: kept, performance: { now: () => 0 },
  requestAnimationFrame: () => 0, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, MutationObserver: Quiet, IntersectionObserver: Quiet, ResizeObserver: Quiet, AudioContext: undefined, Image: any, getComputedStyle: () => any,
  fetch: () => Promise.reject(new Error("offline")), console: { log() {}, warn() {}, error(e) { throw e; } }, URL, URLSearchParams, innerWidth: 390, innerHeight: 844, AbortController, crypto: any });
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(ROOT, "app.js"), "utf8"), box, { filename: "app.js" });

setImmediate(() => setImmediate(() => setTimeout(run, 60)));
function run() {
  const T = win.FQ_TEST.api, F = T.family();
  const rows = body("Answers").filter(r => r[2]).map(r => { const k = +r[8] || 0; return { d: day(r[1]), p: String(r[2]), q: String(r[3]), pool: String(r[4]), t: String(r[5]), l: +r[6] || 1, ok: +r[7] ? 1 : 0, r: k, s: +r[9] || 0, f: String(r[10] || ""), a: String(r[11] || "") }; });
  try { F.settings.blocked = JSON.parse(tabs.blocked || "[]"); } catch (e) { F.settings.blocked = []; }
  F.tests = body("Tests").filter(r => r[1]).map(r => ({ p: String(r[1]), date: day(r[2]), subj: String(r[3]), note: String(r[4] || ""), grade: r[5] === undefined ? "" : r[5] }));
  T.setRows(rows); T.setTests(F.tests);
  const today = T.today(), add = (s, n) => { const [y, m, d] = s.split("-").map(Number), x = new Date(y, m - 1, d + n), p = v => String(v).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; };
  const out = { today, rows: rows.length, stock: {}, ahead: {}, exams: [], stuck: {}, marks: rows.filter(r => r.f).length, pages: body("Pages").filter(r => r[5] && !String(r[6] || "").trim()).length };
  F.profiles.forEach(p => { out.stock[p.id] = T.stockOf(p).map(x => ({ pool: x.pool, left: x.left, days: x.days }));
    const st = T.stuckOf(p); out.stuck[p.id] = st ? { pool: st.pool, topic: st.topic, miss: st.miss, of: st.n, idea: T.hasIdea(st.pool, st.topic), moves: !!(T.MOVES[st.pool] || {})[st.topic] } : null; });
  out.exams = F.tests.filter(t => t.date >= today && t.date <= add(today, 21)).sort((a, b) => a.date < b.date ? -1 : 1).map(t => ({ p: t.p, date: t.date, subj: t.subj, topics: T.examTopics(T.profile(t.p), t) }));
  // the coming days, with the app's own pick
  let seed = 7; const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const acc = arg("acc", 0.85), days = arg("days", 35), sim = rows.slice(), rep = {}; let shared = 0;
  F.profiles.forEach(p => { rep[p.id] = { again: {}, first: {} }; });
  for (let i = 1; i <= days; i++) {
    const d = add(today, i), sets = F.profiles.map(p => T.dailySet(p, d, sim));
    const ids = F.profiles.map((p, k) => p.pair ? sets[k].map(q => q.id) : []), twins = ids.filter(x => x.length); if (twins.length === 2) shared += twins[0].filter(x => twins[1].includes(x)).length;
    F.profiles.forEach((p, k) => sets[k].forEach(q => {
      if (sim.some(r => r.p === p.id && r.q === q.id)) { rep[p.id].again[q.pool] = (rep[p.id].again[q.pool] || 0) + 1; if (!rep[p.id].first[q.pool]) rep[p.id].first[q.pool] = d; }
      sim.push({ d, p: p.id, q: q.id, pool: q.pool, t: q.topic, l: q.level, ok: rand() < acc ? 1 : 0, r: 0, s: 20 }); }));
  }
  out.ahead = { days, acc, sharedByTwins: shared, girls: rep };
  const facts = JSON.parse(fs.readFileSync(path.join(ROOT, "data/facts.json"), "utf8")); out.facts = { last: add(facts.start, facts.facts.length - 1) };
  process.stdout.write(JSON.stringify(out, null, 1) + "\n");
  process.exit(0);
}
