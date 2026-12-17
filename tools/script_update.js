#!/usr/bin/env node
/* The Sheet's script by one command, in place of a paste (clasp; Avsha, 2026-12-16).
 *
 *   node tools/script_update.js          look: what is in the Sheet beside the repo, and where the web app points.
 *                                        Changes nothing.
 *   node tools/script_update.js go       put backend/Code.gs in the Sheet and move the web app to it,
 *                                        at the same address, so no phone is cut off
 *   node tools/script_update.js go --allowed   the same, after he has allowed a new permission (below)
 *   node tools/script_update.js go --dry       what `go` would do, and nothing done
 *   node tools/script_update.js back N   move the web app back to version N (the code in the editor stays as it is)
 *
 * Needs: clasp signed in on this PC (`clasp.cmd login`, his own sign-in), and `.clasp.json` at the repo's top with
 * the Sheet's Script ID (git ignores it: the repo is public). The deployment is read from config.js: the web app's
 * address is its id, and `update-deployment` moves that one deployment to a new version, so the address stays.
 *
 * It never calls the web app itself. That the address still answers is read from Google's own list of the
 * deployment's entry points (`clasp open-web-app`, which only prints the address when no screen is attached).
 * It stops, with nothing moved, if the Sheet's manifest is not the repo's (the manifest holds who the web app runs
 * as and who may reach it), if the script does not parse, or if what came back after the push is not what was sent.
 * **A script that uses a Google service the running one does not** (DriveApp came this way on 2026-11-26) needs a
 * permission only he can give: `go` then puts the code in the editor and stops before the web app, and says what
 * he does there (choose `setup`, Run, allow); after that it is `go --allowed`. Moving the web app first would
 * leave every phone and the evening email with a script that may not run.
 * The timers (the evening email, the month's close) run the code in the editor, the web app its version: after
 * `go` the two are the same.
 */
const fs = require("fs"), path = require("path"), os = require("os"), cp = require("child_process");

const ROOT = path.join(__dirname, "..");
const say = m => console.log(m);
const die = m => { console.error("\nSTOPPED: " + m); process.exit(1); };
const same = s => s.replace(/\r\n/g, "\n").replace(/\s+$/, "");      // line ends and the last newline are not a difference
const short = id => id.slice(0, 12) + "…";

function clasp(dir, args) {
  const r = cp.spawnSync("clasp " + args, { cwd: dir, shell: true, encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || "");
  if (r.error || r.status !== 0) die("clasp " + args.split(" ")[0] + " did not work:\n" + (r.error ? String(r.error) : out.trim()) +
    "\n(signed out? run `clasp.cmd login` in the terminal)");
  return out;
}
function jsonOf(out) {                                              // clasp's --json answer, whatever it printed round it
  const a = out.indexOf("["), o = out.indexOf("{"), at = a < 0 ? o : o < 0 ? a : Math.min(a, o);
  try { return JSON.parse(out.slice(at)); } catch (e) { die("could not read clasp's answer:\n" + out.trim()); }
}

// --- what this PC knows ---
function local() {
  let id = "";
  try { id = JSON.parse(fs.readFileSync(path.join(ROOT, ".clasp.json"), "utf8")).scriptId || ""; } catch (e) {}
  if (!/^[\w-]{20,}$/.test(id)) die("no Script ID: .clasp.json at the repo's top should hold it (CLAUDE.md, \"His PC\").");
  const m = fs.readFileSync(path.join(ROOT, "config.js"), "utf8").match(/https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec/);
  if (!m) die("config.js has no web app address.");
  const code = fs.readFileSync(path.join(ROOT, "backend", "Code.gs"), "utf8");
  const manifest = fs.readFileSync(path.join(ROOT, "backend", "appsscript.json"), "utf8");
  try { new Function(code); } catch (e) { die("backend/Code.gs does not parse: " + e.message); }
  return { id, url: m[0], dep: m[1], code, manifest, api: apiOf(code) };
}
const apiOf = code => +((code.match(/^var API = (\d+)/m) || [])[1] || 0);
const services = code => [...new Set(code.match(/\b[A-Z][A-Za-z]+(?:App|Service)\b/g) || [])].sort();

// a folder of its own for every clasp call, so nothing but the two files can ever be pushed; none is left behind
const MADE = [];
process.on("exit", () => MADE.forEach(d => { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) {} }));
function folder(L, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aura-script-"));
  MADE.push(dir);
  fs.writeFileSync(path.join(dir, ".clasp.json"), JSON.stringify({ scriptId: L.id, rootDir: "." }));
  for (const k in files || {}) fs.writeFileSync(path.join(dir, k), files[k]);
  return dir;
}

// --- what the Sheet has ---
function live(L) {
  const dir = folder(L);
  clasp(dir, "pull");
  const names = fs.readdirSync(dir).filter(f => f !== ".clasp.json").sort();
  if (names.join() !== "Code.js,appsscript.json") die("the Sheet's project holds " + names.join(", ") + " and not Code and its manifest alone: look at it in the editor first.");
  const code = fs.readFileSync(path.join(dir, "Code.js"), "utf8"), manifest = fs.readFileSync(path.join(dir, "appsscript.json"), "utf8");
  const deps = jsonOf(clasp(dir, "list-deployments --json"));
  const mine = deps.find(d => d.deploymentId === L.dep);
  if (!mine) die("the deployment of config.js (" + short(L.dep) + ") is not one of this script's: is .clasp.json the right Sheet's?");
  const versions = jsonOf(clasp(dir, "list-versions --json")).map(v => v.versionNumber | 0);
  const web = (clasp(dir, "open-web-app " + L.dep).match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [""])[0];
  const version = mine.versionNumber | 0;
  let served = code;                                                 // what the web app runs: its version's code, not the editor's
  if (version) { const d = folder(L); clasp(d, "pull --versionNumber " + version); served = fs.readFileSync(path.join(d, "Code.js"), "utf8"); }
  return { dir, code, manifest, served, version, newest: Math.max(0, ...versions), web };
}
const manifestSame = (a, b) => JSON.stringify(JSON.parse(a)) === JSON.stringify(JSON.parse(b));

function look(L) {
  const S = live(L);
  const vs = code => same(code) === same(L.code) ? "the same as backend/Code.gs" : "backend/Code.gs here is api " + L.api + ", and differs";
  say("The Sheet's script");
  say("  the web app:     api " + apiOf(S.served) + ", version " + (S.version || "HEAD") + " of deployment " + short(L.dep) + "  (" + vs(S.served) + ")");
  say("  in the editor:   " + (same(S.code) === same(S.served) ? "the same as the web app's" : "api " + apiOf(S.code) + ", not what the web app runs  (" + vs(S.code) + ")"));
  say("  its address:     " + (S.web === L.url ? "the one in config.js" : "NOT the one in config.js: " + (S.web || "no web app on this deployment")));
  say("  the manifest:    " + (manifestSame(S.manifest, L.manifest) ? "the same as backend/appsscript.json" : "differs from backend/appsscript.json"));
  return S;
}

function moved(L, dir, version) {                                    // after a move: is it where it should be, at the same address?
  // Google's list can lag behind the move by some seconds (2026-12-17: api 15 had landed, and one reading said it
  // had not, with the advice to go back): five readings, four seconds apart, before it is called a failure
  for (let i = 0; i < 5; i++) {
    if (i) cp.spawnSync(process.execPath, ["-e", "setTimeout(() => {}, 4000)"]);
    const mine = jsonOf(clasp(dir, "list-deployments --json")).find(d => d.deploymentId === L.dep);
    const web = (clasp(dir, "open-web-app " + L.dep).match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec/) || [""])[0];
    if (!!mine && (mine.versionNumber | 0) === version && web === L.url) return true;
  }
  return false;
}

function go(L, allowed) {
  const S = look(L);
  if (S.web !== L.url) die("the deployment has no web app at config.js's address. Nothing was changed.");
  if (!manifestSame(S.manifest, L.manifest)) die("the manifest in the Sheet is not backend/appsscript.json. Nothing was changed.\n  Sheet: " + S.manifest.replace(/\s+/g, " ") + "\n  repo:  " + L.manifest.replace(/\s+/g, " "));
  if (same(S.code) === same(L.code) && same(S.served) === same(L.code)) { say("\nNothing to do: the Sheet already has this script, and the web app is on it."); return; }
  const fresh = services(L.code).filter(x => !services(S.served).includes(x));

  if (DRY) {
    say("\n(dry) would " + (same(S.code) !== same(L.code) ? "push backend/Code.gs (api " + L.api + ") into the editor, then " : "") +
      (fresh.length && !allowed ? "STOP before the web app: the new script uses " + fresh.join(", ") + ", which needs his permission first." : "move the web app from version " + S.version + " to a new one."));
    return;
  }
  if (same(S.code) !== same(L.code)) {
    const stage = folder(L, { "Code.js": L.code.replace(/\r\n/g, "\n"), "appsscript.json": S.manifest });
    say("\nPushing backend/Code.gs (api " + L.api + ") into the editor…");
    clasp(stage, "push -f");
    const back = folder(L);
    clasp(back, "pull");
    if (same(fs.readFileSync(path.join(back, "Code.js"), "utf8")) !== same(L.code))
      die("what the Sheet gave back after the push is not what was sent. The web app was NOT moved: it is still version " + S.version + ".");
  }
  if (fresh.length && !allowed) die("the new script uses " + fresh.join(", ") + ", which the running one does not, so Google may ask him for a new permission." +
    "\n  The code is in the editor; the web app was NOT moved (still version " + S.version + ", and the phones are as they were)." +
    "\n  His part, in the Sheet: Extensions, Apps Script; choose `setup` beside Run; Run; allow what Google asks." +
    "\n  Then:  node tools/script_update.js go --allowed");
  const sha = (cp.spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: ROOT, encoding: "utf8" }).stdout || "").trim().replace(/[^\w]/g, "");
  say("Making a version and moving the web app to it…");
  const r = jsonOf(clasp(S.dir, 'update-deployment ' + L.dep + ' -d "api ' + L.api + (sha ? " " + sha : "") + '" --json'));
  const v = r.versionNumber | 0;
  if (!moved(L, S.dir, v)) die("the web app did not land on version " + v + " at config.js's address.\n  Go back now:  node tools/script_update.js back " + S.version +
    "\n  or in the editor: Deploy, Manage deployments, the pencil, Version " + S.version + ", Deploy.");
  say("\nDone. The Sheet's script is api " + L.api + ", version " + v + ", at the same address.");
  say("To go back:  node tools/script_update.js back " + S.version);
}

function back(L, n) {
  if (!(n > 0)) die("which version? e.g.  node tools/script_update.js back 15");
  const S = look(L);
  if (n > S.newest) die("there is no version " + n + " (the newest is " + S.newest + ").");
  if (n === S.version) { say("\nThe web app is already on version " + n + "."); return; }
  clasp(S.dir, "update-deployment " + L.dep + " -V " + n + ' -d "back to ' + n + '" --json');
  if (!moved(L, S.dir, n)) die("the web app did not land on version " + n + ". In the editor: Deploy, Manage deployments, the pencil, Version " + n + ", Deploy.");
  say("\nDone. The web app is back on version " + n + " (it was " + S.version + "). The code in the editor was not changed:");
  say("the timers run that code. To put an older script there too, check out its backend/Code.gs and run `go`.");
}

const FLAGS = process.argv.slice(2).filter(a => a.startsWith("--")), DRY = FLAGS.includes("--dry");
const [cmd, arg] = process.argv.slice(2).filter(a => !a.startsWith("--"));
const L = local();
if (!cmd || cmd === "look") look(L);
else if (cmd === "go") go(L, FLAGS.includes("--allowed"));
else if (cmd === "back") back(L, arg | 0);
else die("look (or nothing), go, or back N");
