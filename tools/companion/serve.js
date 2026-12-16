#!/usr/bin/env node
/* The companion on this PC without Claude, for a look before it is published (Avsha's PC, 2026-12-16).
 *
 *   node tools/companion/build.js
 *   node tools/companion/serve.js [PORT] [ROWS.json]      then http://127.0.0.1:PORT/
 *
 * Serves tools/companion/dist on 127.0.0.1. With no ROWS.json the page finds no connector and shows its example.
 * With ROWS.json the page gets a stand-in for Claude's Google Sheets connector that answers from that file, so the
 * reading is walked as it runs in Claude: { "Profiles": [[head...], [row...]], "Answers": [...], "Tests": [...],
 * "Pages": [...], "Tokens": [...], "Settings": [["key", "value"], ...] }, each tab as rows, the head row first, every
 * cell as text. ROWS.json holds the family's rows and names: keep it outside the repo.
 * In the address: ?fail=CODE makes every reading fail with that code (needs_reauth, approval_required, ...),
 * ?lag=MS slows each reading, ?today=YYYY-MM-DD is not offered: the page's day is the PC's.
 */
const http = require("http"), fs = require("fs"), path = require("path");
const DIST = path.join(__dirname, "dist"), PORT = +process.argv[2] || 8791, ROWS = process.argv[3];
if (!fs.existsSync(path.join(DIST, "index.html"))) { console.error("STOPPED: no dist yet. Run node tools/companion/build.js first."); process.exit(1); }
const TYPES = { ".html": "text/html; charset=utf-8", ".json": "application/json; charset=utf-8" };

// the stand-in: only what the page calls, answering as the connector does (cells as text, empty ends left off)
const STAND_IN = `<script>
window.claude = { use: async name => name !== "mcp" ? null : {
  async callTool(server, tool, input) {
    const q = new URLSearchParams(location.search);
    if (q.get("lag")) await new Promise(ok => setTimeout(ok, +q.get("lag")));
    if (q.get("fail")) throw Object.assign(new Error("stand-in: " + q.get("fail")), { code: q.get("fail") });
    const T = window.__ROWS || (window.__ROWS = await (await fetch("/__rows")).json());
    const m = /^'?([^'!]+)'?!([A-Z]+)(\\d*)(?::([A-Z]+)(\\d*))?$/.exec(input.range);
    if (server !== "Google Sheets" || tool !== "get_values" || !m) throw Object.assign(new Error("stand-in: not a reading it knows"), { code: "tool_error" });
    (window.__READS = window.__READS || []).push(input.range);
    const col = t => [...t].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
    const c1 = col(m[2]), r1 = +(m[3] || 1), c2 = m[4] ? col(m[4]) : c1, r2 = m[5] ? +m[5] : m[4] ? Infinity : r1;
    const rows = (T[m[1]] || []).slice(r1 - 1, r2 === Infinity ? undefined : r2).map(r => { const a = r.slice(c1, c2 + 1).map(v => v == null ? "" : String(v)); while (a.length && a[a.length - 1] === "") a.pop(); return a; });
    while (rows.length && !rows[rows.length - 1].length) rows.pop();
    return { payload: rows.length ? { range: input.range, values: rows } : { range: input.range }, cache: { storedAt: Date.now() } };
  } } };
</script>`;

http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1"), name = url.pathname === "/" ? "/index.html" : url.pathname;
  const send = (code, type, body) => { res.writeHead(code, { "content-type": type, "cache-control": "no-store" }); res.end(body); };
  if (name === "/__rows") return ROWS ? send(200, TYPES[".json"], fs.readFileSync(ROWS)) : send(404, "text/plain", "no rows");
  const file = path.join(DIST, path.basename(name));
  if (!fs.existsSync(file) || !TYPES[path.extname(file)]) return send(404, "text/plain", "not here");
  let body = fs.readFileSync(file, "utf8");
  if (name === "/index.html" && ROWS) body = body.replace('<div class="wrap" id="app">', STAND_IN + '\n<div class="wrap" id="app">');
  send(200, TYPES[path.extname(file)], body);
}).listen(PORT, "127.0.0.1", () => console.log("the companion: http://127.0.0.1:" + PORT + "/" + (ROWS ? "  (rows: " + ROWS + ")" : "  (no rows: its example)")));
