#!/usr/bin/env node
/* The companion's copy of what the app knows and the Sheet does not (Avsha's PC, 2026-12-16).
 *
 *   node tools/companion/build.js      writes tools/companion/dist/ (index.html, data.json, sheet.json): the files to publish
 *
 * The companion (index.html beside this file) is a page of Avsha's own in Claude, installed on his PC as an app. It
 * reads the family's rows from the Sheet through his Google connector, and may load nothing else from outside,
 * so the banks' outline goes with it as a file: each question's id, topic and level in the bank's own order (the
 * order is what splits a pool between the twins), the tracks, what each class has reached, and the facts' count.
 * No question's text, and nothing of the family: names and rows come from the Sheet when he opens it.
 * Run it again and publish again after a refill or a change to STUDYING, or its "days left" are of the old banks.
 * To publish: the three files of dist, to the page whose slug is in tools/companion/published.json (this PC only).
 * For a look first: node tools/companion/serve.js (its head says how).
 */
const fs = require("fs"), path = require("path"), cp = require("child_process");
const ROOT = path.join(__dirname, "..", ".."), OUT = path.join(__dirname, "dist");
const die = m => { console.error("STOPPED: " + m); process.exit(1); };

const app = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const cut = (from, to) => { const a = app.indexOf(from), b = app.indexOf(to, a); if (a < 0 || b < 0) die("app.js has no `" + (a < 0 ? from : to) + "`"); return app.slice(a, b); };
// the tracks, the classes' topics and the subjects' names are plain tables in app.js: read as they are, not copied
const T = new Function(cut("const TRACKS = {", "const subjOf") + "; return { TRACKS, STUDYING, SUBJ };")();
const AURAS = new Function(cut("const AURAS = {", "/* ---------- this phone's own memory") + "; return AURAS;")();
const PATH = new Function("return " + (app.match(/const PATH = (\{[^}]+\})/) || die("no PATH"))[1])();
const num = (name, re) => { const m = app.match(re); if (!m) die("app.js has no " + name); return m[1]; };

const banks = {};
for (const f of fs.readdirSync(path.join(ROOT, "data", "bank")).filter(f => f.endsWith(".json")).sort()) {
  const pool = f.slice(0, -5), items = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "bank", f), "utf8"));
  const topics = [...new Set(items.map(q => q.topic))];
  banks[pool] = { topics, q: items.map(q => [q.id, topics.indexOf(q.topic), q.level | 0]) };
}
const facts = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "facts.json"), "utf8"));
const git = a => (cp.spawnSync("git", a, { cwd: ROOT, encoding: "utf8" }).stdout || "").trim();

const data = {
  built: new Date().toISOString(), commit: git(["rev-parse", "--short", "HEAD"]),
  version: (fs.readFileSync(path.join(ROOT, "sw.js"), "utf8").match(/VERSION = "([^"]+)"/) || die("sw.js has no VERSION"))[1],
  tracks: T.TRACKS, studying: T.STUDYING, subj: T.SUBJ, path: PATH,
  auras: Object.fromEntries(Object.entries(AURAS).map(([k, v]) => [k, v.c])),
  rules: { weekDays: 5, know: +num("KNOW", /const KNOW = (\d+)/), lead: +num("TEST_LEAD", /const TEST_LEAD = (\d+)/) },
  facts: { start: facts.start, n: facts.facts.length },
  banks
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, "data.json"), JSON.stringify(data));
const page = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
for (const m of page.matchAll(/<script>([\s\S]*?)<\/script>/g)) { try { new Function(m[1]); } catch (e) { die("index.html's script does not parse: " + e.message); } }
fs.copyFileSync(path.join(__dirname, "index.html"), path.join(OUT, "index.html"));
// which Sheet to read is this PC's own note (ignored by git: the repo is public); without it the page shows its example
const sheet = path.join(__dirname, "sheet.json");
if (fs.existsSync(sheet)) { JSON.parse(fs.readFileSync(sheet, "utf8")).spreadsheetId || die("sheet.json has no spreadsheetId"); fs.copyFileSync(sheet, path.join(OUT, "sheet.json")); }
else console.log("no tools/companion/sheet.json: the page will show its example only");
const n = Object.values(banks).reduce((s, b) => s + b.q.length, 0);
console.log("data.json: " + Object.keys(banks).length + " pools, " + n + " questions, " + data.facts.n + " facts, " + data.version + " @" + data.commit +
  ", " + Math.round(fs.statSync(path.join(OUT, "data.json")).size / 1024) + " KB");
