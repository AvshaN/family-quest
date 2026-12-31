/* Aura (a working name; the girls will vote on it): a daily five-question quest for three sisters.
 *
 * Two modes, picked by config.js:
 *  - demo (no apiUrl): example history and everything kept in this browser. The preview and a fresh checkout run so.
 *  - live (apiUrl set): the family's Google Sheet is the record, through the Apps Script in backend/Code.gs.
 *
 * The scoring here (stats) must match the Apps Script's (scoreMonth_): the board on the phones and the
 * token the script awards on the 1st are worked out from the same rows by the same rules.
 */
(() => {
"use strict";

const CFG = window.FQ_CONFIG || {};
const LIVE = !!(CFG.apiUrl && String(CFG.apiUrl).trim());
const PREVIEW = !!window.FQ_PREVIEW;

/* ---------- helpers ---------- */
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* Math inside Hebrew flips without an isolate ("−1" shows as "1−"), so the banks mark left-to-right runs with {...}. */
/* {...} marks a left-to-right run (math, a year range) in Hebrew text. It is an inline block, so a line that wraps
 * moves it whole to the next line: wrapping inside it put "3(x" at one line's end and "− 2) = 3x − 6" before the
 * question mark on the next, and "(1984–" and "1985)" apart (2026-11-13). One longer than a line wraps inside its own
 * box, still left to right. Brackets right round it go inside it, or a wrap could leave "(" on the line before. */
const fmt = s => esc(s).replace(/\(\{([^}]*)\}\)/g, "{($1)}").replace(/\{([^}]*)\}/g, '<bdi dir="ltr" class="ltr">$1</bdi>');
const plain = s => String(s).replace(/[{}]/g, "");
const optDir = s => /[֐-׿]/.test(s) ? "rtl" : "ltr";
const pad2 = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const parseYmd = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const EPOCH = Date.UTC(2026, 0, 1);
const dayIndex = s => { const [y, m, d] = s.split("-").map(Number); return Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000); };
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => dayIndex(b) - dayIndex(a);
const mod = (a, n) => ((a % n) + n) % n;

const NOW = new Date();
const TODAY = ymd(NOW);
const Y = NOW.getFullYear(), M = NOW.getMonth() + 1, D = NOW.getDate();
const monthKey = (y, m) => `${y}-${pad2(m)}`;
const THIS_MONTH = monthKey(Y, M);
const prevMonth = (y, m) => m === 1 ? [y - 1, 12] : [y, m - 1];
const daysIn = (y, m) => new Date(y, m, 0).getDate();
const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const DAYS = ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"];
const DAYS_FULL = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
const APPARATUS = ["Rope", "Hoop", "Ball", "Clubs", "Ribbon"];
const REDUCED = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

function hash(str) { let h = 2166136261 >>> 0; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function shuffle(arr, r) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; }

/* ---------- tracks: which pools each girl's five come from ---------- */
/* Every day: 2 math, 2 English and 1 "other", drawn by weight from the track's other pools. A date after a weight is
 * the day the pool joined: otherPool leaves it out of the days before, so none of them is picked otherwise. A second
 * weight and its date after those: what it weighs from that day on (weightOn). */
const TRACKS = {
  "g10-bio": { grade: "כיתה י׳", math: "g10-math", eng: "g10-eng", other: [["g10-bio", 3], ["g10-bible", 1], ["g10-hist", 1], ["g10-civ", 1], ["g10-lit", 1], ["g10-heb", 1], ["g10-comm", 2, "2026-12-18", 5, "2026-12-24"], ["g10-sci", .5, "2026-12-20"]] },
  "g7":      { grade: "כיתה ז׳", math: "g7-math", eng: "g7-eng", other: [["g7-sci", 2], ["g7-heb", 1], ["g7-hist", 1], ["g7-midrash", 1], ["g7-bible", 1], ["g7-geo", 1]] },
  "g7-art":  { grade: "כיתה ז׳", math: "g7-math", eng: "g7-eng", other: [["g7-art", 2], ["g7-sci", 2], ["g7-heb", 1], ["g7-hist", 1], ["g7-midrash", 1], ["g7-bible", 1], ["g7-geo", 1]] }
};
const weightOn = (o, date) => o[4] && date >= o[4] ? o[3] : o[1];
/* A girl who needs another mix (Avsha, 2026-12-23, of the eldest: more communications after her first
 * report, and "we might need to bump up her math questions as well" after a math exam on equations and analytic
 * geometry; her English can spare them). From its day on:
 *   three math questions a day and one English, where the others have two and two; the week before an English exam two
 *   and two, before a math exam four math, before another subject's exam two math beside its three (dailySet);
 *   `mend`: the first of the day's math questions comes from these topics (take): by her misses alone (weakTopic)
 *   they would leave the day as soon as she had a few right. Each line has the day it starts, the newest first, so
 *   that no day already played is picked otherwise. Equations from the 24th; analytic geometry from the 28th, when
 *   the school's site showed that the exam this mix was made for was the one of 17.12, on that, and not the earlier
 *   one on equations;
 *   `lead`: until its day the day's fifth question is always of this pool, and those days are not held against it
 *   when the subjects are weighed again after (otherPool).
 * To end it, take the line out: the days before its date never knew it. */
const ANALYTIC = ["שיפוע", "משוואת הישר", "ישרים מקבילים", "ישרים מאונכים", "הפונקציה הקווית", "חיתוך עם הצירים", "חיתוך בין ישרים", "אמצע קטע", "מרחק בין נקודות", "שטח משולש", "מקבילית ומעוין"];
const MIX = {
  "g10-bio": { from: "2026-12-24", mend: [
    ["2027-01-15", ANALYTIC],
    ["2027-01-01", ["משולשים", "מקבילית ומלבן", "סטטיסטיקה", "טווח וסטיית תקן"]],   // what her exam of 14.1 has and she has never met here
    ["2026-12-28", ANALYTIC],
    ["2026-12-24", ["משוואות", "מערכות משוואות"]]
  ], lead: { pool: "g10-comm", to: "2027-01-03" } }
};
const mixOf = (prof, date) => { const m = MIX[prof.track]; return m && date >= m.from ? m : null; };
const mendOn = (mix, date) => { const x = mix && (mix.mend || []).find(m => date >= m[0]); return x ? x[1] : null; };
const trackPools = tr => { const t = TRACKS[tr] || TRACKS.g7; return [t.math, t.eng, ...t.other.map(o => o[0])]; };
/* What each track's class has reached (Avsha's rule, 2026-11-13: a topic the curriculum states beside one in her
 * notebook counts as studied; the topic that comes after it does not): a pool listed here gives her only these topics, in the daily five and in
 * revenge rounds; a pool not listed gives all its topics. On 2026-11-13 the eldest met probability, modals of
 * deduction and word formation, none studied yet; her notebook's test list was the straight line, and in English
 * her class was on the present simple and progressive and reading. Open a topic here as the class reaches it. */
const STUDYING = {
  "g10-bio": {
    // Perpendicular lines and the line's rising or falling (2026-11-13): stated beside parallel lines in the curriculum.
    // Her math notebook (same day) adds the test's algebra and the parallelogram and rhombus.
    "g10-math": ["שיפוע", "משוואת הישר", "ישרים מקבילים", "ישרים מאונכים", "הפונקציה הקווית", "חיתוך עם הצירים",
                 "חיתוך בין ישרים", "מערכות משוואות", "אמצע קטע", "מרחק בין נקודות", "שטח משולש", "פיתגורס",
                 "משוואות", "נוסחאות הכפל המקוצר", "שברים אלגבריים", "מקבילית ומעוין",
                 // Her exam of 14.1.2027 (its list, 2026-12-31): kinds of triangle, the isosceles one, the median to the
                 // hypotenuse, the rectangle, and statistics, by the Ministry's programme for grade 10, 4 units. The range and
                 // the standard deviation are a topic of their own, so that they can be stopped alone; quartiles and
                 // deciles, which the programme names after them, are not written.
                 "משולשים", "מקבילית ומלבן", "סטטיסטיקה", "טווח וסטיית תקן"],
    // English from her notebook too: George Eliot's poem, simile and metaphor, Unit 1's words, Test 2's word list.
    "g10-eng": ["Present Simple", "Present Progressive", "Reading", "Count That Day Lost", "Literary Terms",
                "Vocabulary: Unit 1", "Vocabulary: Test 2"],
    // Her biology notebook: homeostasis, surface and volume, the membrane and transport, the molecules of life
    // (water's properties beside them), the cell's organelles (taught without notes, she said) and the scientific
    // inquiry. Enzymes and the body's systems wait.
    // The levels of organisation (2026-12-17): a unit she was graded on in October, seen on the school's site.
    // Cellular respiration and ATP (2026-12-31): the first words she gave of her exam of 12.1.2027. The respiratory system the
    // same evening: her class's course site shows it is where they are, and that course takes cellular respiration
    // whole, with no stages. So glycolysis and fermentation ("שלבי הנשימה התאית", "תסיסה") wait with enzymes and photosynthesis.
    "g10-bio": ["רמות ארגון", "הומאוסטזיס", "שטח פנים ונפח", "מעבר חומרים דרך קרום התא", "מולקולות החיים", "מבנה התא", "החקר המדעי",
                "נשימה תאית", "אנרגיה בתא", "מערכת הנשימה", "מנגנון הנשימה וויסותה", "זיהום אוויר ועישון"],
    // Her Hebrew language notebook: the argument text, parts of speech, subject and predicate, connectors, numbers.
    "g10-heb": ["טקסט טיעון", "חלקי הדיבור", "חלקי המשפט", "קשרים לוגיים", "שם המספר", "בניין קל ובניין נפעל", "שבעת הבניינים"],
    // Her history notebook: time, the five W's, the nation, the French Revolution, Zionism's causes.
    "g10-hist": ["מושגי זמן", "חמשת המ״מים", "הלאומיות", "המהפכה הצרפתית", "הגורמים לציונות"],
    // Her civics notebook: rights, democracy's principles, and the electoral system (its page came with her history).
    "g10-civ": ["זכויות האדם והאזרח", "עקרונות הדמוקרטיה", "שיטת הבחירות"],
    // Communications, her second major, theory and production (2026-12-17): no notebook of it came. The topics are
    // the units she was graded on (the school's site), written from the Ministry's curriculum. Semiotics, the
    // functions of communication and the history of its technologies come after them and are not written.
    "g10-comm": ["תהליך התקשורת", "תקשורת כהעברה וכהתכנסות", "מציאות והבניית מציאות", "מטאפורות בתקשורת",
                 "תחקיר ורעיון לסרט", "מודוסים וז׳אנרים"],
    // Science and technology, one hour a week (2026-12-19; the eldest, by Avsha: not in the app until then). No notebook
    // of it: the Ministry's course for pupils who do not major in science, its values edition. Its units have no fixed
    // order; her class is in health and food (the school's site), and the two skills topics run through every unit.
    "g10-sci": ["הלב וכלי הדם", "מזון ובריאות", "אוריינות מדעית", "מדע וערכים", "בלשי המחלות"],
    // Her Bible notebook (2026-11-13): the Tanakh's structure and Genesis 1-3, the sentences of Genesis 3 read as an
    // aetiological story (a page that came with her history).
    "g10-bible": ["מבנה התנ״ך", "בראשית א: הבריאה", "בראשית ב: גן עדן", "שני סיפורי הבריאה", "בראשית ג: הפיתוי",
                  "בראשית ג: העונש והגירוש"],
    // Literature is on hold (Avsha, 2026-11-30: she "isn't studying literature (ספרות) at the moment, please hold any
    // related questions until further notice"). An empty list is no topic at all: nothing of the pool is asked, in the
    // five, the revenge rounds, practice or a lesson, and it leaves her map (asks, below). What she answered stays
    // counted. To bring it back, take this line out (every topic) or list the topics her class has reached.
    "g10-lit": []
  }
};
/* The twins are in one class, so one list serves both tracks. From their notebook pages and worksheets (2026-11-13;
 * one notebook each for all subjects): history is time, migration and identity, not the ancient world written for
 * them at first; science is what science is, units, the lab, body and material (states of matter beside it) and the
 * greenhouse effect; Hebrew is reading skills, question types, fact and opinion and their word lists (synonyms
 * beside them); English is their word lists, reading and the present tenses. Their math showed only one worksheet
 * (the distributive law, early October), too little to limit by, so math is not limited yet. */
STUDYING.g7 = STUDYING["g7-art"] = {
  "g7-hist": ["ציר זמן וחשיבה היסטורית", "רונית אלקבץ", "גורמי דחיפה ומשיכה", "העליות אחרי קום המדינה", "כור ההיתוך",
              "לאום, דת ואזרחות", "זהות"],
  // Their science book is Matmon Hadash, "Exploring Matter and Energy A": its first gate, a journey among materials, is
  // where their notes are; the particle model is the second gate and waits.
  "g7-sci": ["מדע וטכנולוגיה", "יחידות מידה", "בטיחות במעבדה", "גוף וחומר", "תכונות של חומרים", "מצבי צבירה", "אפקט החממה"],
  "g7-heb": ["מיומנויות קריאה", "סוגי שאלות", "עובדה, דעה ושמועה", "אוצר מילים", "מילים נרדפות והפכים"],
  // Their English book is Teamwork (7th grade, Band II of the Ministry's word list); no unit started yet.
  "g7-eng": ["Vocabulary", "Vocabulary: Word List 1", "Vocabulary: Band II", "Reading", "Present Simple", "Present Progressive"]
};
/* What Dad stopped (2026-11-26: "if a flag is clicked, notify me ... and I'll decide if to block or remove the
 * flag"). A "not learned yet" mark changes nothing by itself. He removes it, or stops what it is about until the
 * class gets there: the one question, or its whole topic, for her and for the girl she shares a class with (the
 * pair's name, or her own id). The Sheet keeps the list (settings.blocked; block_ in Code.gs), and a stopped
 * question is as one her class has not reached: out of the five, the revenge rounds, practice, the lesson, the map. */
const blocks = () => (FAM && FAM.settings && FAM.settings.blocked) || [];
const scopeOf = prof => prof.pair || prof.id;
const stopped = (prof, q) => blocks().some(b => b.s === scopeOf(prof) && b.pool === q.pool && (b.q ? b.q === q.id : b.t === q.topic));
const studied = (prof, q) => { const t = (STUDYING[prof.track] || {})[q.pool]; return (!t || t.includes(q.topic)) && !stopped(prof, q); };
/* Is there anything of the pool to ask her: not when it is on hold (an empty list above) or Dad stopped all of it.
 * Such a pool is not the day's "other" subject, takes no week of focus before an exam, and is not named to Dad as a
 * subject that has had no questions yet. */
const asks = (prof, pool) => (BANKS[pool] || []).some(q => studied(prof, q));
const SUBJ = {
  math: "מתמטיקה", eng: "אנגלית", sci: "מדע", heb: "לשון", hist: "היסטוריה", civ: "אזרחות", midrash: "בית מדרש", bible: "תנ״ך",
  geo: "גאוגרפיה", art: "אמנות", bio: "ביולוגיה", lit: "ספרות", comm: "תקשורת"
};
const subjOf = pool => String(pool || "").split("-")[1] || "math";

/* ---------- auras: each girl picks her own colours ---------- */
const AURAS = {
  orchid: { name: "Orchid", c: ["#A855F7", "#EC4899", "#6366F1"] },
  lagoon: { name: "Lagoon", c: ["#14B8A6", "#3B82F6", "#67E8F9"] },
  ember:  { name: "Ember",  c: ["#F97316", "#EF4444", "#FACC15"] },
  cherry: { name: "Cherry", c: ["#F43F5E", "#FB7185", "#9F1239"] },
  matcha: { name: "Matcha", c: ["#84CC16", "#22C55E", "#BEF264"] },
  chrome: { name: "Chrome", c: ["#CBD5E1", "#8B95A8", "#F8FAFC"] }
};

/* ---------- this phone's own memory ---------- */
const KEY = "fq.v2";
const L = (() => {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
  s = s && typeof s === "object" ? s : {};
  const def = { me: null, parent: false, code: "", auras: {}, avatars: {}, rows: [], outbox: [], tests: [], progress: {},
                sound: true, haptics: true, seenRecap: "", demoTokens: null, demoSettings: null, cache: null };
  for (const k in def) if (s[k] === undefined) s[k] = def[k];
  return s;
})();
function save() { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch (e) { /* private window: the page still works */ } }

/* ---------- how each phone runs (2026-12-17) ----------
 * "Never seen on a real phone" stood beside nearly everything built since November, and the only way to know was to ask
 * Dad. Now each phone says it itself, once a day and again when it has something new to say (TELE.sends at most): how
 * long the first screen and the Sheet took, how many pictures a second it draws on her home screen and in her creature's
 * world, what went wrong in the code, which voices it has for English, the kind of phone and the app's version. It goes to a
 * tab of the Sheet, "Phones", a row a phone a day (api 16), and Dad's screen shows the latest of each (phonesBox).
 * Nothing in it is hers but which of the three she is: no answer, no name, no address, and the family code is cut
 * out of any text. Her own screen says that Dad sees it. */
const TELE = { errs: 6, sends: 5, wait: 15000, secs: 4 };
function tele() {
  if (!L.tele || L.tele.d !== TODAY) L.tele = { d: TODAY, n: 0, err: [], fps: {}, due: true };
  return L.tele;
}
const teleClean = s => { let t = String(s || "").replace(/(?:https?|blob|file):\/\/[^\s)]*\/([\w.-]+)(?:\?[^\s:)]*)?/g, "$1"); if (L.code) t = t.split(String(L.code)).join("•"); return t.replace(/[?&]k=\w+/g, "").replace(/\s+/g, " ").trim().slice(0, 160); };
function noteErr(msg, at) {
  const m = teleClean(msg) + (at ? " @ " + teleClean(at) : "");
  if (!m || /Script error|Failed to fetch|Load failed|NetworkError|AbortError|aborted|timed out|ResizeObserver/i.test(m)) return;   // no connection is not a fault of the app's
  const t = tele();
  if (t.err.includes(m) || t.err.length >= TELE.errs) return;
  t.err.push(m); t.due = true; save(); clearTimeout(noteErr.h); noteErr.h = setTimeout(teleSend, 4000);
}
window.addEventListener("error", e => { if (e.message) noteErr(e.message, `${e.filename || ""}:${e.lineno || 0}:${e.colno || 0}`); });
window.addEventListener("unhandledrejection", e => { const r = e.reason || {}; noteErr(r.message || r, (String(r.stack || "").match(/[\w.-]+\.js[^\s)]*/) || [""])[0]); });
const canTele = () => LIVE && !SANDBOX && !!FAM && (FAM.api | 0) >= 16 && !!(L.parent || me());
/* how many pictures a second this screen gets, and how many of them came late, over a few seconds of it */
function teleFrames(where, still) {
  const t = tele();
  if (!canTele() || REDUCED || t.fps[where]) return;
  let n = 0, late = 0, last = 0, from = 0;
  requestAnimationFrame(function f(now) {
    if (!still() || document.hidden) return;   // she left it: another time
    if (!from) from = now; else { n++; if (now - last > 50) late++; }
    last = now;
    if (now - from < TELE.secs * 1000) { requestAnimationFrame(f); return; }
    const x = tele(); x.fps[where] = `${Math.round(n / ((now - from) / 1000))}/${n ? Math.round(late / n * 100) : 0}`; x.due = true; save(); teleSend();
  });
}
/* the kind of phone, as its browser tells it ("iPhone · 18.1", "Redmi Note 8 · Android 11") */
async function teleDevice() {
  const ua = navigator.userAgent, hi = navigator.userAgentData && navigator.userAgentData.getHighEntropyValues ? await navigator.userAgentData.getHighEntropyValues(["model", "platformVersion"]).catch(() => null) : null;
  const ios = /(iPhone|iPad)[^)]*OS (\d+[_\d]*)/.exec(ua), an = /Android (\d+)[^;)]*;\s*([^;)]+?)(?: Build|\)|;)/.exec(ua);
  if (ios) return `${ios[1]} · iOS ${ios[2].replace(/_/g, ".")}`;
  if (hi && hi.platform === "Android") return `${hi.model || "Android"} · Android ${String(hi.platformVersion || "").split(".")[0]}`;
  if (an) return `${an[2]} · Android ${an[1]}`;
  return hi ? hi.platform : /Windows/.test(ua) ? "Windows" : /Mac/.test(ua) ? "Mac" : "?";
}
let TELE_ON = false;
async function teleSend() {
  const t = tele();
  if (!canTele() || !t.due || t.n >= TELE.sends || TELE_ON) return;
  TELE_ON = true;
  try {
    const keys = "caches" in window ? await caches.keys().catch(() => []) : [], ver = keys.map(k => +(/^fq-(\d+)$/.exec(k) || [])[1] || 0).reduce((a, b) => Math.max(a, b), 0);
    if (!L.phoneId) { L.phoneId = Math.random().toString(36).slice(2, 8); save(); }
    const voices = enVoices(), s1 = n => Math.round(n / 100) / 10, home = matchMedia("(display-mode: standalone)").matches || !!navigator.standalone;
    t.due = false;
    await api("phone", { id: L.phoneId, who: L.parent ? "dad" : me().id, ver: ver ? "fq-" + ver : "", dev: (await teleDevice()).slice(0, 60), first: L.load && L.load.shown ? s1(L.load.shown) : "", sheet: L.load && L.load.ok ? s1(L.load.ms) : "",
      fps: Object.entries(t.fps).map(([k, v]) => `${k} ${v}`).join(", "), err: t.err.join(" | "), info: [`${voices.length} en${voices[0] ? " (" + voices[0].name.slice(0, 40) + ")" : ""}`, soundLine(), t.ear ? "ear " + t.ear : "", home ? "installed" : "browser", `${innerWidth}x${innerHeight}`].filter(Boolean).join(" · ") });
    t.n++;
  } catch (e) { t.due = true; }
  TELE_ON = false; save();
}
/* On Dad's screen: each phone's latest day, read from the Sheet when the box is looked at. */
let PHONES = null;
const canPhones = () => LIVE && (FAM.api | 0) >= 16;
function loadPhones() {
  if (!canPhones() || !parentOK || (PHONES && Date.now() - PHONES.at < 60000)) return;
  const had = PHONES; PHONES = { at: Date.now(), rows: had ? had.rows : null };
  api("phones", { pin: parentPin }).then(j => { PHONES = { at: Date.now(), rows: j.phones || [] }; $$(".phonesbox").forEach(el => { el.innerHTML = phonesHTML(); }); }).catch(() => { PHONES = had; if (!had) $$(".phonesbox").forEach(el => { el.innerHTML = `<p class="small muted">הגיליון לא ענה.</p>`; }); });
}
function phonesHTML() {
  if (!PHONES || !PHONES.rows) return `<p class="small muted">${WAIT_TEXT}</p>`;
  const last = {};
  PHONES.rows.forEach(r => { if (!last[r.id] || r.d >= last[r.id].d) last[r.id] = r; });
  const list = Object.values(last).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  if (!list.length) return `<p class="small muted">עוד לא הגיע דיווח. כל טלפון מדווח בעצמו, פעם ביום, אחרי שהאפליקציה נפתחת בו.</p>`;
  const frames = s => String(s || "").split(", ").filter(Boolean).map(x => { const m = /^(\w+) (\d+)\/(\d+)$/.exec(x); return m ? { k: m[1] === "pet" ? "החיה" : "בית", f: +m[2], late: +m[3] } : null; }).filter(Boolean);
  return list.map(r => { const p = profile(r.who), bad = String(r.err || "").split(" | ").filter(Boolean), fs = frames(r.fps);
    return `<div class="phrow"><div class="row"><span class="nm">${p ? dot(p) : ""}<b>${p ? esc(p.name) : "אבא"}</b> <span class="small muted" dir="ltr">${esc(r.dev)}</span></span><span class="small faint num">${+r.d.slice(8)}.${+r.d.slice(5, 7)}</span></div>
      <div class="chips">${r.first !== "" ? `<span class="chip ${+r.first > 4 ? "warn" : ""}">נפתח ב־<bdi class="num">${r.first}</bdi> ש׳</span>` : ""}${r.sheet !== "" ? `<span class="chip ${+r.sheet > 6 ? "warn" : ""}">הגיליון ענה ב־<bdi class="num">${r.sheet}</bdi> ש׳</span>` : ""}${fs.map(x => `<span class="chip ${x.f < 25 ? "warn" : x.f >= 45 ? "good" : ""}" title="${x.late}% מהתמונות איחרו">${x.k}: <bdi class="num">${x.f}</bdi> תמונות בשנייה</span>`).join("")}${bad.length ? "" : `<span class="chip good">בלי תקלות</span>`}</div>
      ${bad.length ? `<details class="pmore"><summary><span class="bad-t">${bad.length === 1 ? "תקלה אחת" : `${bad.length} תקלות`}</span><span class="pchev">${PCHEV}</span></summary><div class="stack">${bad.map(x => `<p class="small muted" dir="ltr">${esc(x)}</p>`).join("")}</div></details>` : ""}
      <p class="small faint" dir="ltr">${esc([r.ver, r.info].filter(Boolean).join(" · "))}</p></div>`; }).join("");
}
const phonesBox = () => { setTimeout(loadPhones, 0); return `<div class="phonesbox stack">${phonesHTML()}</div>`; };

/* ---------- the family: from the Sheet when live, from the example otherwise ---------- */
let FAM = null;
let EXAMPLE = [];
function demoFamily() {
  const base = window.FQ_DEMO || {};
  return {
    profiles: base.profiles || [
      { id: "a", name: "מאיה", track: "g10-bio", pair: "", slot: 0, flavor: "portfolio", aura: "orchid" },
      { id: "b", name: "טל", track: "g7", pair: "twins", slot: 0, flavor: "routine", aura: "cherry" },
      { id: "c", name: "שיר", track: "g7-art", pair: "twins", slot: 1, flavor: "stage", aura: "lagoon" }
    ],
    settings: Object.assign({ goal: 250, goalReward: "ערב פיצה, ואתן בוחרות סרט", prize5: "", prize10: "", tokenValue: 100,
      improvedReward: "פרס קטן מאבא", parentPin: "1234", digestHour: 21 }, base.settings || {}, L.demoSettings || {}),
    tokens: L.demoTokens || Object.assign({ a: 2, b: 1, c: 3 }, base.tokens || {}),
    rows: [], tests: []
  };
}
/* Dad's test profile (Avsha, 2026-11-14: "a test profile similar to the girls, accessible from the parent profile,
 * where I can experiment with entering wrong/right answers without impacting the total score"). While SANDBOX is set
 * the app is a girl's app for a profile called "test" that only this phone knows: it follows the questions of the
 * girl he picked (her track, topics and result style; not her half of a shared pool), its answers and exams are
 * kept in this phone's memory (L.sand), and nothing of it is sent to the Sheet or counted for the girls. */
let SANDBOX = null;
const profile = id => FAM.profiles.find(p => p.id === id) || (SANDBOX && SANDBOX.p.id === id ? SANDBOX.p : null);
const me = () => SANDBOX ? SANDBOX.p : (profile(L.me) || null);
const everyone = () => SANDBOX ? FAM.profiles.concat(SANDBOX.p) : FAM.profiles;
const auraOf = p => (p && (L.auras[p.id] || p.aura)) || "orchid";
function rows() {
  // live: what the Sheet sent, what waits to be sent, and what was sent after the Sheet's last answer was asked for
  const src = (LIVE ? FAM.rows.concat(...L.outbox.map(b => b.rows), ...(L.sent || []).map(b => b.rows)) : L.rows.concat(EXAMPLE)).concat(SANDBOX ? L.sand.rows : []);
  const seen = new Set(), out = [];
  for (const r of src) { const k = `${r.d}|${r.p}|${r.q}|${r.r | 0}`; if (!seen.has(k)) { seen.add(k); out.push(r); } }
  return out;
}
const tests = () => (LIVE ? (FAM.tests || []) : L.tests).concat(SANDBOX ? L.sand.tests : []);

/* ---------- question banks ----------
 * A phone keeps its own copy of each bank (the cache BANK_KEPT, which the service worker leaves alone when the app's
 * version changes), so the app opens from it with no wait; each opening then asks the site for the banks again and
 * takes any that changed (freshBanks) before she starts the day. */
const BANKS = {}, QIDX = {}, BANK_SIG = {};
const BANK_KEPT = "fq-banks";
const bankUrl = p => new URL(`data/bank/${p}.json`, location.href).href;
function setBank(p, items, text) {
  (BANKS[p] || []).forEach(q => { delete QIDX[q.id]; });
  BANKS[p] = Array.isArray(items) ? items : [];
  BANKS[p].forEach(q => { q.pool = p; QIDX[q.id] = q; });
  BANK_SIG[p] = text == null ? "" : text.length + "." + hash(text);
  delete PERM[p];
}
async function bankKept(p) {
  try {
    if (!("caches" in window)) return null;
    const r = (await (await caches.open(BANK_KEPT)).match(bankUrl(p))) || (await caches.match(bankUrl(p)));
    return r ? await r.text() : null;
  } catch (e) { return null; }
}
async function bankFetch(p) {
  try {
    const r = await fetch(bankUrl(p), { cache: "no-cache" });
    if (!r.ok) return null;
    const text = await r.text();
    JSON.parse(text);
    if ("caches" in window) caches.open(BANK_KEPT).then(c => c.put(bankUrl(p), new Response(text, { headers: { "Content-Type": "application/json" } }))).catch(() => {});
    return text;
  } catch (e) { return null; }
}
/* kept: start from the copies this phone holds, and fetch only a bank it has none of. */
async function loadBanks(pools, kept) {
  await Promise.all(pools.filter(p => !BANKS[p]).map(async p => {
    const given = window.FQ_BANKS && window.FQ_BANKS[p];
    if (given) { setBank(p, given, null); return; }
    let text = kept ? await bankKept(p) : null, items = null;
    try { items = text == null ? null : JSON.parse(text); } catch (e) { items = null; }
    if (!items) { text = await bankFetch(p); try { items = text == null ? null : JSON.parse(text); } catch (e) { items = null; } }
    setBank(p, items, items ? text : null);
  }));
}
/* The site's banks, asked again: true if any is not the one on screen. */
async function freshBanks(pools) {
  let changed = false;
  await Promise.all(pools.map(async p => {
    if (window.FQ_BANKS && window.FQ_BANKS[p]) return;
    const text = await bankFetch(p);
    if (text == null || text.length + "." + hash(text) === BANK_SIG[p]) return;
    setBank(p, JSON.parse(text), text); changed = true;
  }));
  return changed;
}

/* ---------- today's five ----------
 * Each pool has one fixed shuffled order. The girls who share a pool (the twins) split it by that order,
 * alternate questions each, so they can never get the same question, this month or any other. Each girl
 * takes, in her own order, the first questions she has not answered yet (in the two months of history the
 * app holds), then the ones she answered longest ago. The pick reads only the days before `date`, so the
 * day's five stay the same all day, on every phone.
 * The first scheme (day n read positions 6n onward, live on 2026-11-11) skipped a third of every pool and
 * wrapped the 15-question pools every 2.5 days: a girl would have met the same history question in 5. */
const PERM = {};
const permOf = pool => PERM[pool] || (PERM[pool] = shuffle(BANKS[pool].map((_, i) => i), rng(hash("order|" + pool))));
function sharers(prof, pool) {
  if (!prof.pair) return [prof];
  return FAM.profiles.filter(p => p.pair === prof.pair && trackPools(p.track).includes(pool))
    .sort((a, b) => (a.slot - b.slot) || (a.id < b.id ? -1 : 1));
}
function shareOf(prof, pool) {
  const bank = BANKS[pool] || [];
  if (!bank.length) return [];
  const grp = sharers(prof, pool), gi = Math.max(0, grp.findIndex(p => p.id === prof.id));
  return permOf(pool).filter((_, k) => k % grp.length === gi).map(i => bank[i]);
}
/* Questions a twin has answered never come to the other: adding questions to a bank reshuffles its order and so
 * the halves, and a question one twin met last week could otherwise land in the other's half. */
/* What an exam covers, when Avsha sends its page: for its week the three questions of its subject, and practice,
 * come from these topics first. The eldest's English test of 24.11.2026 is the word list "Module E - Test 2
 * Vocabulary" (43 words, each asked by translation, by definition and in a sentence) and reading texts (her own note
 * on the exam). Without an entry the week draws on everything her class has reached in the subject.
 * Topics in groups are the parts of the exam: each day's questions, and a rehearsal's, are dealt from the parts in turn
 * (examParts). In one list they come by how many questions a topic has: of the 47 the eldest would have met before her math
 * exam of 14.1.2027, three were on statistics, one of its three headings. */
const EXAM_TOPICS = [
  { track: "g10-bio", subj: "eng", date: "2026-11-24", topics: ["Vocabulary: Test 2", "Reading"] },
  // The twins' math exam of 22.12.2026, by the school's own notice (Avsha, 2026-12-17): angles (naming, kinds, measuring
  // and comparing, adjacent and vertical angles), the coordinate system (a point's coordinates, lengths of segments and
  // parallels to the axes, points on the axes), perimeter and area, word problems.
  { track: "g7", subj: "math", date: "2026-12-22", topics: ["זוויות", "מערכת צירים", "היקף ושטח"] },
  { track: "g7-art", subj: "math", date: "2026-12-22", topics: ["זוויות", "מערכת צירים", "היקף ושטח"] },
  // The eldest's Hebrew exam of 21.12.2026: her class reviewed binyan qal and learned nif'al on 13.12 (the school's site),
  // and the pool had nothing on either. What else the exam holds is not known: these come first, the rest after.
  { track: "g10-bio", subj: "heb", date: "2026-12-21", topics: ["בניין קל ובניין נפעל"] },
  // The eldest's biology exam of 12.1.2027: "cellular respiration, ATP" by her word (Avsha, 2026-12-31), and the
  // respiratory system by her class's course site, whose three units of it were set for her (she confirmed it).
  { track: "g10-bio", subj: "bio", date: "2027-01-12", topics: [["מערכת הנשימה"], ["נשימה תאית", "אנרגיה בתא"], ["מנגנון הנשימה וויסותה"], ["זיהום אוויר ועישון"]] },
  // The eldest's math exam of 14.1.2027, by the list her class was given (Avsha, 2026-12-31): equations; the parallelogram
  // and the rectangle; triangles (kinds, area, the isosceles one's height, Pythagoras, the median to the hypotenuse); the
  // line (slope, equation, perpendiculars, the axes, two lines meeting, midpoint, distance); statistics, with no detail.
  { track: "g10-bio", subj: "math", date: "2027-01-14", topics: [["משוואות"], ["מקבילית ומלבן", "משולשים", "שטח משולש", "פיתגורס"],
    ["שיפוע", "משוואת הישר", "ישרים מאונכים", "חיתוך עם הצירים", "חיתוך בין ישרים", "אמצע קטע", "מרחק בין נקודות"],
    ["סטטיסטיקה", "טווח וסטיית תקן"]] }
];
const examOf = (prof, test) => (test && EXAM_TOPICS.find(x => x.track === prof.track && x.subj === test.subj && x.date === test.date)) || null;
const examTopics = (prof, test) => { const e = examOf(prof, test); return e ? e.topics.flat() : null; };
const examParts = (prof, test) => { const e = examOf(prof, test); return e && Array.isArray(e.topics[0]) ? e.topics : null; };
/* Her weakest topic in a pool (Avsha, 2026-11-22: the twins' misses pile up in a topic or two, one's in signed
 * numbers and the other's in perimeter and area, while the daily pick spreads over the whole pool): over the last
 * four weeks a miss counts one and a right answer takes half off, and the topic with the most left over is it. One
 * of her two math questions a day is drawn from it, a new question of the topic if there is one (the revenge round
 * already brings back the very questions she missed). A topic Dad stopped is left out, as everywhere (studied);
 * until 2026-11-26 a "not learned yet" mark of hers or her twin's left it out by itself. */
const NO_ANS = "—";   // a rehearsal's question she left empty (a row's `a`): not a mistake of hers in the topic
const WEAK = { days: 28, right: 0.5 };
function weakTopic(prof, pool, date, src) {
  const score = {}, missed = {};
  src.forEach(r => {
    if (r.p !== prof.id || r.pool !== pool || r.d >= date || daysBetween(r.d, date) > WEAK.days || r.a === NO_ANS) return;
    const q = QIDX[r.q], t = q && q.topic;
    if (!q || !studied(prof, q)) return;
    score[t] = (score[t] || 0) + (r.ok ? -WEAK.right : 1);
    if (!r.ok && !(missed[t] >= r.d)) missed[t] = r.d;
  });
  return Object.keys(missed).filter(t => score[t] > 0)
    .sort((a, b) => score[b] - score[a] || (missed[a] < missed[b] ? 1 : missed[a] > missed[b] ? -1 : (a < b ? -1 : 1)))[0] || null;
}
/* Difficulty that follows her (2026-11-26): since her questions were limited to what her class has reached, the
 * eldest got 43 of her 45 daily questions right, and the twins sat near three in four. Over her last two weeks in a
 * pool (the daily five only, eight answers at least): nine in ten right or more and her new questions come hardest
 * first; six in ten or fewer and they come easiest first; between the two, in the pool's own order. It moves by
 * itself: harder questions bring her accuracy down into the middle band, and easier ones bring it up. */
const LEVEL = { days: 14, min: 8, up: 0.9, down: 0.6 };
function bandOf(prof, pool, date, src) {
  let n = 0, ok = 0;
  (src || rows()).forEach(r => { if (r.p !== prof.id || r.pool !== pool || r.r || r.d >= date || daysBetween(r.d, date) > LEVEL.days) return; n++; if (r.ok) ok++; });
  return n < LEVEL.min ? 0 : ok / n >= LEVEL.up ? 1 : ok / n <= LEVEL.down ? -1 : 0;
}
function take(prof, pool, n, date, src, focus, weak, mend, parts) {
  const share = shareOf(prof, pool), now = share.filter(q => studied(prof, q)), mine = now.length ? now : share;
  const last = {}, theirs = new Set(), others = new Set(sharers(prof, pool).map(p => p.id).filter(id => id !== prof.id));
  src.forEach(r => {
    if (r.pool !== pool || r.d >= date) return;
    if (r.p === prof.id) { if (!(last[r.q] >= r.d)) last[r.q] = r.d; } else if (others.has(r.p)) theirs.add(r.q);
  });
  const band = bandOf(prof, pool, date, src);
  let fresh = mine.filter(q => !last[q.id] && !theirs.has(q.id));
  // by level, and within a level the pool's own order (the place is the tie-break, so every phone sorts alike)
  if (band) fresh = fresh.map((q, i) => [q, i]).sort((a, b) => band * (b[0].level - a[0].level) || a[1] - b[1]).map(x => x[0]);
  const seen = mine.filter(q => last[q.id]).sort((a, b) => last[a.id] < last[b.id] ? -1 : last[a.id] > last[b.id] ? 1 : 0);
  let order = fresh.concat(seen);
  // a question of the topic she has not met; failing that one she met a week ago or more, so that a small topic
  // does not send the same few questions round every other day
  const due = q => !last[q.id] || daysBetween(last[q.id], date) >= 7;
  const w = weak && !focus && order.find(q => q.topic === weak && due(q));
  if (w) { const rest = order.filter(q => q !== w); order = rest.slice(0, 1).concat(w, rest.slice(1)); }   // the second of the two
  const e = mend && !focus && order.find(q => q !== w && mend.includes(q.topic) && due(q));   // and one of what is being mended, before it
  if (e) order = [e].concat(w ? [w] : [], order.filter(q => q !== e && q !== w));
  if (focus && parts) {   // one of each part of the exam in turn, a different part first each day
    const dealt = [];
    for (let i = 0; i < parts.length * n && dealt.length < n; i++) { const part = parts[mod(dayIndex(date) + i, parts.length)], q = order.find(x => part.includes(x.topic) && !dealt.includes(x)); if (q) dealt.push(q); }
    order = dealt.concat(order.filter(q => !dealt.includes(q)));
    if (dealt.length >= n) return dealt;
  }
  return (focus ? order.filter(q => focus.includes(q.topic)).concat(order.filter(q => !focus.includes(q.topic))) : order).slice(0, n);
}
/* The day's "other" subject. Until 2026-11-26 it was drawn at random by weight, each day by itself. After sixteen days
 * the art twin had met eight art questions and not one of science or Bible (her one science day fell in the week of
 * her Hebrew exam, when the exam's subject takes the place; her one Bible day she did not play), and Avsha asked why
 * she had no accuracy in them beside her twin of the same class; the next thirty days held two science days for her.
 * From OTHER_FAIR it is the subject she is most owed: the one that her daily questions of the last OTHER_DAYS days
 * (before the day, so the day's five stay put) held on the fewest days for its weight. A day she skips and an exam
 * week are made up for, and every subject of her class comes round, in the proportion of the weights. Earlier dates
 * keep the old draw. */
const OTHER_FAIR = "2026-11-27", OTHER_DAYS = 21;
const OTHER_OLD = { "g7-art": 3 };   // art's weight until Avsha dialled it back to 2 (2026-11-26): the old draw of past days keeps it
function otherPool(prof, date, src) {
  const all = (TRACKS[prof.track] || TRACKS.g7).other.filter(o => !o[2] || date >= o[2]), r = rng(hash("other|" + prof.id + "|" + date));
  if (date < OTHER_FAIR) {
    const opts = all.filter(([p]) => (BANKS[p] || []).length).map(([p, w]) => [p, OTHER_OLD[p] || w]);
    if (!opts.length) return null;
    let x = r() * opts.reduce((s, o) => s + o[1], 0);
    for (const [p, w] of opts) { x -= w; if (x < 0) return p; }
    return opts[opts.length - 1][0];
  }
  const opts = all.filter(([p]) => asks(prof, p));   // a subject with nothing to ask is not owed
  if (!opts.length) return null;
  const mix = mixOf(prof, date), lead = mix && mix.lead;
  if (lead && date <= lead.to && opts.some(o => o[0] === lead.pool)) return lead.pool;
  // days, not questions, and only the last OTHER_DAYS: an exam week is three questions a day of one subject, and by
  // questions and for ever a week of Hebrew kept Hebrew away for months
  const had = {}, from = addDays(date, -OTHER_DAYS), on = {}, mine = new Set(opts.map(o => o[0]));
  let lastDay = "";
  (src || rows()).forEach(x => {
    if (x.p !== prof.id || x.r || x.d >= date || x.d < from || !mine.has(x.pool)) return;
    if (!on[x.pool + x.d]) { on[x.pool + x.d] = 1; if (!lead || x.pool !== lead.pool || x.d < mix.from || x.d > lead.to) had[x.pool] = (had[x.pool] || 0) + 1; }
    if (x.d > lastDay) lastDay = x.d;
  });
  // not the subject of the last day she played, when there is another: catching up on a subject she never met
  // would otherwise deal it three days out of five
  const fresh = opts.filter(([p]) => !on[p + lastDay]);
  let best = [], low = Infinity;
  (fresh.length ? fresh : opts).forEach(o => { const p = o[0], v = ((had[p] || 0) + 1) / weightOn(o, date);
    if (v < low - 1e-9) { low = v; best = [p]; } else if (Math.abs(v - low) <= 1e-9) best.push(p); });
  return best[Math.floor(r() * best.length)];   // subjects equally owed: one of them, the same one all that day
}
function subjectsOf(prof) { return [...new Set(trackPools(prof.track).map(subjOf))]; }
function poolFor(prof, subj) { return trackPools(prof.track).find(p => subjOf(p) === subj) || null; }
/* For a week before an exam, three of her five come from its subject (Avsha, 2026-11-13; it was three days). */
const TEST_LEAD = 7;
const inDays = n => n <= 0 ? "היום" : n === 1 ? "מחר" : n === 2 ? "מחרתיים" : `בעוד ${n} ימים`;
const dateHe = d => `${DAYS_FULL[parseYmd(d).getDay()]} ${+d.slice(8)}.${+d.slice(5, 7)}`;
function activeTest(prof, date) {
  return tests().filter(t => t.p === prof.id && t.date >= date && daysBetween(date, t.date) <= TEST_LEAD)
    .sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
}
/* Two exams on one day, or a day apart, share the days before them (2026-12-17: the eldest's English exam of 20.12
 * took every day before her Hebrew exam of 21.12, whose questions would have come on its own morning alone; that
 * English exam then moved to the 24th, so the rule sleeps). The nearest exam takes the week's exam questions, and
 * an exam after it has only the days between the two: with TWO_GAP days or fewer, the second is asked beside the
 * first. The second is the next exam in another subject that is asked. From TWO_EXAMS on, so that no day already
 * played is picked otherwise. Two days apart since January: the eldest's biology of 12.1.2027 would have left her math of
 * the 14th, the harder one for her, one day of its own. */
const TWO_EXAMS = "2026-12-18", TWO_GAP = date => date < "2027-01-01" ? 1 : 2;
function secondTest(prof, date, first, pool) {
  if (date < TWO_EXAMS || !first) return null;
  return tests().filter(t => t.p === prof.id && t.date >= date && daysBetween(first.date, t.date) <= TWO_GAP(date))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0)
    .find(t => { const p = poolFor(prof, t.subj); return p && p !== pool && asks(prof, p); }) || null;
}
function dailySet(prof, date, src) {
  src = src || rows();
  const t = TRACKS[prof.track] || TRACKS.g7, other = otherPool(prof, date, src);
  const mix = mixOf(prof, date);
  let slots = mix ? [t.math, t.eng, t.math, other, t.math] : [t.math, t.eng, other, t.math, t.eng];
  // an exam in a subject that is on hold takes no questions: take() would otherwise fall back on the whole pool
  const test = activeTest(prof, date), tp0 = test && poolFor(prof, test.subj), tp = tp0 && asks(prof, tp0) ? tp0 : null;
  // a second exam within TWO_GAP days: two of the nearer exam's subject, two of the other's, one of math or English; with
  // her own mix (MIX) and math one of the two, the fifth is math
  const test2 = tp ? secondTest(prof, date, test, tp) : null, tp2 = test2 ? poolFor(prof, test2.subj) : null;
  if (tp2) slots = [tp, tp2, tp, tp2, mix && (tp === t.math || tp2 === t.math) ? t.math : [t.math, t.eng, other].find(p => p && p !== tp && p !== tp2) || t.math];
  else if (tp === t.math) slots = mix ? [t.math, t.math, other, t.math, t.math] : [t.math, t.eng, t.math, other, t.math];
  else if (tp === t.eng) slots = mix ? [t.eng, t.math, other, t.math, t.eng] : [t.eng, t.math, t.eng, other, t.eng];
  else if (tp) slots = [t.math, tp, mix ? t.math : t.eng, tp, tp];
  slots = slots.map((p, i) => p && (BANKS[p] || []).length ? p : (i % 2 ? t.eng : t.math));
  const need = {}, got = {}, used = {};
  slots.forEach(p => { need[p] = (need[p] || 0) + 1; });
  for (const p in need) got[p] = take(prof, p, need[p], date, src, p === tp ? examTopics(prof, test) : p === tp2 ? examTopics(prof, test2) : null, p === t.math ? weakTopic(prof, p, date, src) : null, p === t.math ? mendOn(mix, date) : null, p === tp ? examParts(prof, test) : p === tp2 ? examParts(prof, test2) : null);
  return slots.map(p => { used[p] = used[p] || 0; return got[p][used[p]++]; }).filter(Boolean);
}
/* A question she missed 2-21 days ago comes back as a revenge round, until she wins it. */
function revengeFor(prof, date, todays) {
  const ids = new Set(todays.map(q => q.id));
  const mine = rows().filter(r => r.p === prof.id);
  const closed = new Set(mine.filter(r => r.r === 1 && (r.ok || daysBetween(r.d, date) < 2)).map(r => r.q));
  const c = mine.filter(r => !r.r && !r.ok && QIDX[r.q] && studied(prof, QIDX[r.q]) && !ids.has(r.q) && !closed.has(r.q))
    .filter(r => { const g = daysBetween(r.d, date); return g >= 2 && g <= 21; })
    .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : (a.q < b.q ? -1 : 1));
  return c.length ? QIDX[c[0].q] : null;
}

/* ---------- scoring (keep in step with scoreMonth_ in backend/Code.gs) ----------
 * A day counts once its five are done. Until November 2026: 10 points a day, 4 a right answer, 8 a revenge round
 * won, and 15 for every week of the month (Sunday to Saturday) with five such days.
 * From December 2026 (Avsha, 2026-11-14): 5 a day, 5 a right answer, 5 more for a perfect day, 5 a revenge round.
 * Under the old rule a day of random taps earned half a perfect day's points (10 + a quarter of 20, of 30), and one
 * twin got 18 for none right of five and a revenge round; now it earns a third. The revenge round pays what a
 * right answer does: at double, missing a question on purpose and winning it back paid more than knowing it.
 * Practice rounds (r = 2) earn no points: they count for the map and the family goal only.
 * A fix-it lesson (r = 3, from 2026-11-26) earns `lesson` once its three questions are answered, on a day that
 * counts, whatever she got right: it pays for the work. No row of that kind exists before that date, so adding it
 * to both lines changes no closed month.
 * A notebook page she photographed that became questions earns `page` in the month it was marked, the first two
 * of each calendar week (pagesCounted; pagesCounted_ in Code.gs). None existed before 2026-11-26 either.
 * From December 2026 a lesson earns nothing on the board (Avsha, 2026-12-01: "we need to make sure the system
 * rewards perfect runs, atm it seems the best way to win is to answer 4 out of 5 and revenge"). November went to
 * the gymnast twin, 640 to the eldest's 602, on the same nineteen days and with 76 right of 95 to her sister's 83:
 * a miss won back paid 4 more than knowing it (96 points of revenge rounds to 40). December's rule had closed that,
 * and the lesson, added after it, opened it again: 5 a day for whoever has a topic stuck, which is whoever misses,
 * so four right, a revenge round and a lesson made 35, a perfect day's worth, and a perfect day with both 45, which
 * a girl with nothing to mend cannot reach. November's rows under December's rule give the eldest 635 to 605; with
 * a lesson every day from the day a topic stuck, 625 to 640. Without the lesson's points, 625 to 585. A lesson
 * still grows her creature (PET.lesson), as practice does: the board counts what she knew, the creature her work.
 * The script must count the same, so a line may name the script it needs (its third item): with an older script
 * in the Sheet the app keeps the line below it, and the phones and the month's close never disagree.
 * From December 2026 a revenge round is no points on the board either (Avsha, 2026-12-07: the art twin led the
 * eldest "although [the eldest] has the same number of days answered with a slightly higher accuracy"). On 1-6 December
 * both played six days, 25 right of 30 against 24, two perfect days each; the art twin led 200 to 190 on her
 * revenge rounds, 25 points to 10. A revenge round comes back for a miss 2-21 days old, so whoever missed more,
 * November included, has one waiting nearly every day, a perfect day too (hers of 2 and 3 December were 40, her
 * sister's perfect day 35). At any value above 1 it put her ahead here (at 3, 190 to 186), so none: the board now
 * counts the five, and a won revenge round lights the map and the family goal. 1-6 December: 180, 175, 140.
 * From December 2026 a full week counts whole, in the month of its Saturday (`whole`; Avsha, 2026-12-17: "why [does]
 * the table ... show 1 week for [the gymnast twin] while she didn't miss any"). Weeks were cut at the month's ends: of
 * 29.11 to 5.12 December held five days, so all five were needed, and she had played six of the seven, two of them
 * in November; the week was in neither month's table and cost her 15 points and second place. A week that ends in the
 * next month is in the next month's table. November keeps the cut weeks it was closed with. Needs the script of
 * api 17, which also sends the rows from the Sunday before the two months. */
const POINTS_BY = [["2026-12", { day: 5, right: 5, perfect: 5, revenge: 0, lesson: 0, page: 5, week: 15, weekDays: 5, whole: 1 }, 17],
                   ["2026-12", { day: 5, right: 5, perfect: 5, revenge: 0, lesson: 0, page: 5, week: 15, weekDays: 5 }, 12],
                   ["2026-12", { day: 5, right: 5, perfect: 5, revenge: 5, lesson: 0, page: 5, week: 15, weekDays: 5 }, 10],
                   ["2026-12", { day: 5, right: 5, perfect: 5, revenge: 5, lesson: 5, page: 5, week: 15, weekDays: 5 }],
                   ["", { day: 10, right: 4, perfect: 0, revenge: 8, lesson: 5, page: 5, week: 15, weekDays: 5 }]];
const ruleApi = () => !LIVE ? 99 : FAM ? FAM.api | 0 : 0;
const pointsOf = mk => POINTS_BY.find(x => mk >= x[0] && (!x[2] || ruleApi() >= x[2]))[1];
/* This month's rule, read each time it is asked: which line is this month's can change when the Sheet answers. */
const POINTS = {};
Object.keys(POINTS_BY[0][1]).forEach(k => Object.defineProperty(POINTS, k, { enumerable: true, get: () => pointsOf(THIS_MONTH)[k] }));
const dayPoints = (e, P) => P.day + e.ok * P.right + (e.ok >= 5 ? P.perfect : 0) + e.revOk * P.revenge + ((e.fix | 0) >= FIX.n ? P.lesson : 0);
/* How many full weeks count in a month: weeks cut at the month's ends (days: her days of the month), or, from December
 * 2026, whole weeks by the month their Saturday is in. */
function monthWeeks(pid, y, m, P, days) {
  if (!P.whole) { const n = {}, dow = new Date(y, m - 1, 1).getDay(); days.forEach(e => { const w = Math.floor((+e.d.slice(8) - 1 + dow) / 7); n[w] = (n[w] || 0) + 1; }); return Object.values(n).filter(k => k >= P.weekDays).length; }
  const played = playedDays(pid); let full = 0;
  for (let d = 1; d <= daysIn(y, m); d++) { const sat = new Date(y, m - 1, d); if (sat.getDay() !== 6) continue;
    let k = 0; for (let i = 0; i < 7; i++) if (played.has(addDays(ymd(sat), -i))) k++;
    if (k >= P.weekDays) full++; }
  return full;
}
function stats(pid, y, m) {
  const mk = monthKey(y, m), P = pointsOf(mk);
  const rs = rows().filter(r => r.p === pid && r.d.slice(0, 7) === mk);
  const byDay = {}, bySubj = {}, miss = {};
  let pracOk = 0, fixOk = 0;
  rs.forEach(r => {
    const e = byDay[r.d] || (byDay[r.d] = { reg: 0, ok: 0, rev: 0, revOk: 0, prac: 0, fix: 0 });
    if (r.r === 2 || r.r === 4) { e.prac++; if (r.ok) pracOk++; }   // practice, and a rehearsal of an exam: the family goal and the map, no points
    else if (r.r === 3) { e.fix++; if (r.ok) fixOk++; }
    else if (r.r) { e.rev++; if (r.ok) e.revOk++; } else { e.reg++; if (r.ok) e.ok++; }
    const s = subjOf(r.pool); bySubj[s] = bySubj[s] || [0, 0]; bySubj[s][1]++;
    if (r.ok) bySubj[s][0]++; else if (r.a !== NO_ANS) miss[r.t] = (miss[r.t] || 0) + 1;
  });
  const days = Object.keys(byDay).sort().filter(d => byDay[d].reg >= 5).map(d => Object.assign({ d }, byDay[d]));
  const fullWeeks = monthWeeks(pid, y, m, P, days);
  const reg = days.reduce((s, e) => s + e.reg, 0), ok = days.reduce((s, e) => s + e.ok, 0), revOk = days.reduce((s, e) => s + e.revOk, 0);
  const perfect = days.filter(e => e.ok >= 5).length, lessons = days.filter(e => e.fix >= FIX.n).length;
  const pgs = pagesCounted(pid).filter(x => x.done.slice(0, 7) === mk).length;
  const elapsed = mk === THIS_MONTH ? D : daysIn(y, m);
  return {
    days, byDay, played: days.length, reg, ok, revOk, pracOk, fixOk, perfect, lessons, pages: pgs, fullWeeks, bySubj, right: ok + revOk + pracOk + fixOk,
    points: days.length * P.day + ok * P.right + perfect * P.perfect + revOk * P.revenge + lessons * P.lesson + pgs * P.page + fullWeeks * P.week,
    part: elapsed ? Math.round(days.length / elapsed * 100) : 0,
    acc: reg ? Math.round(ok / reg * 100) : 0,
    weak: Object.entries(miss).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 3).map(x => x[0])
  };
}
function ranking(y, m) {
  return everyone().map(p => Object.assign({ id: p.id }, stats(p.id, y, m)))
    .sort((a, b) => b.points - a.points || b.acc - a.acc || b.played - a.played || (a.id < b.id ? -1 : 1));
}
/* Equal points, accuracy and days share a place: on 2026-11-11 all three finished 3/5 and the board had
 * put them 1st, 2nd and 3rd by their letters. */
const ahead = (a, b) => a.points !== b.points ? a.points > b.points : a.acc !== b.acc ? a.acc > b.acc : a.played > b.played;
function placeOf(rk, id) { const me = rk.find(r => r.id === id); return me ? 1 + rk.filter(r => ahead(r, me)).length : rk.length; }
function playedOn(pid, date) { return rows().filter(r => r.p === pid && r.d === date && !r.r).length >= 5; }
function improved(y, m) {
  const [py, pm] = prevMonth(y, m);
  let best = null;
  FAM.profiles.forEach(p => {
    const a = stats(p.id, y, m), b = stats(p.id, py, pm);
    if (a.played < 8 || b.played < 8) return;
    const gain = a.acc - b.acc;
    if (gain > 0 && (!best || gain > best.gain)) best = { id: p.id, gain };
  });
  return best;
}

/* ---------- full weeks: the streak and her own path to a token (Avsha, 2026-11-14) ----------
 * A full week is a calendar week, Sunday to Saturday, with five days played (the month's week bonus cuts weeks at
 * the month's ends; these do not). Every fourth full week is a token, in a row or not, so a girl far behind on the
 * month's board still has one to play for; the script grants it (pathTokens_). The streak is the full weeks in a
 * row, and a week still running never breaks it. The Sheet sends the weeks before this one (the phones hold only
 * two months of rows); this week is counted here. */
const PATH = { start: "2026-11-15", every: 4 };
const weekStart = d => addDays(d, -parseYmd(d).getDay());
function playedDays(pid) {
  const n = {};
  rows().forEach(r => { if (r.p === pid && !r.r) n[r.d] = (n[r.d] || 0) + 1; });
  return new Set(Object.keys(n).filter(d => n[d] >= 5));
}
function weeksOf(pid) {
  const played = playedDays(pid), cur = weekStart(TODAY), sv = LIVE && FAM.path && FAM.path[pid];
  const inWeek = w => { let n = 0; for (let i = 0; i < 7; i++) if (played.has(addDays(w, i))) n++; return n; };
  let full = 0, streak = 0;
  if (sv) { full = +sv.full || 0; streak = +sv.streak || 0; }
  else {
    const first = LIVE ? PATH.start : weekStart([...played].sort()[0] || TODAY);
    for (let w = first; w < cur; w = addDays(w, 7)) { if (inWeek(w) >= POINTS.weekDays) { full++; streak++; } else streak = 0; }
  }
  const now = cur >= PATH.start || !LIVE ? inWeek(cur) : 0;
  if (now >= POINTS.weekDays) { full++; streak++; }
  return { full, streak, now, left: PATH.every - full % PATH.every };
}

/* ---------- the sisters' streak (2026-11-26) ----------
 * The board ranks them, and a ranking lifts whoever leads and discourages whoever is last. This is the one count
 * they can only raise together: a week in which every sister has a full week (five days played) is a week of
 * theirs, and the weeks in a row are the streak. Weeks, not days: five days of seven is the app's rule, and a
 * streak of days would break on a rest day and set them blaming each other. Duolingo found that people who share a
 * streak with a friend are 22% likelier to do their day's lesson. The Sheet sends the weeks before this one
 * (state's `sis`); this week is counted here, with each sister's days so far. */
/* Avsha, 2026-12-07: "the sisters' streak should have rewards tied to their creatures ... the streak should only count
 * consecutive weeks and when broken, it resets to zero. each consecutive week the counter is flaming hotter and
 * hotter (peaks at week 12)", and, asked, it counts on after 12 with its flame at the peak and the rewards coming
 * round again (16, 20, 24 are a second 4, 8, 12). A week he pauses from his Settings (a trip, an exam week; the
 * setting `pause`, api 13) cannot break it, and still counts if all of them played it full. */
const SIS = { peak: 12, rung: 4 };
const pauseWeeks = () => { const v = FAM && FAM.settings && FAM.settings.pause; return Array.isArray(v) ? v : []; };
const canPause = () => !LIVE || (FAM.api | 0) >= 13;
function sisOf() {
  const girls = FAM.profiles;
  if (girls.length < 2) return null;
  const pl = girls.map(p => playedDays(p.id)), cur = weekStart(TODAY), sv = LIVE && FAM.sis, paused = new Set(pauseWeeks());
  const inWeek = (i, w) => { let n = 0; for (let d = 0; d < 7; d++) if (pl[i].has(addDays(w, d))) n++; return n; };
  // the weeks before this one, from the rows this phone holds: and the week the run began (since), which the
  // streak's rewards are keyed by. The Sheet's count stands where it has one (it sees every row, the phone two
  // months): it counts the weeks before the week of its own day, so a copy taken last week is carried on here
  // over the weeks since (a new week's first opening, before the Sheet answers); api 13 sends since, an older
  // script leaves it to the count (no week is paused there)
  let full = 0, streak = 0, since = "";
  const first = LIVE ? PATH.start : weekStart(pl.flatMap(x => [...x]).sort()[0] || TODAY);
  const week = w => { if (girls.every((_, i) => inWeek(i, w) >= POINTS.weekDays)) { full++; if (!streak++) since = w; } else if (!paused.has(w)) { streak = 0; since = ""; } };
  if (sv) {
    const fw = weekStart(FAM.today || L.cacheAt || TODAY), from = fw < cur ? fw : cur;
    full = +sv.full || 0; streak = +sv.streak || 0; since = !streak ? "" : sv.since || addDays(from, -7 * streak);
    for (let w = from; w < cur; w = addDays(w, 7)) week(w);
  } else for (let w = first; w < cur; w = addDays(w, 7)) week(w);
  const now = girls.map((p, i) => ({ p, n: cur >= PATH.start || !LIVE ? inWeek(i, cur) : 0 })), done = now.every(x => x.n >= POINTS.weekDays);
  const before = streak;   // the streak as last week ended
  if (done) { full++; if (!streak++) since = cur; }
  return { full, streak, before, since, now, done, paused: paused.has(cur) };
}
/* How hot the flame is: one step a week in a row up to the peak, and there it stays (0 is out). */
const sisHeat = n => Math.min(n, SIS.peak);
/* Where the streak stands in the round of twelve, 1 to 12 (a 16th week is the second round's 4th), 0 for none. */
const sisLap = n => n > 0 ? ((n - 1) % SIS.peak) + 1 : 0;
/* The flame's colours by heat: a deep ember, orange, gold, white-hot, and at the peak a blue-white core. */
const HEAT = ["#6b7280", "#9a3412", "#b8400f", "#d9520f", "#ea6a10", "#f27c13", "#f59416", "#f7ab1f", "#f9c32e", "#fbd84a", "#fde98a", "#fff3c4", "#dbeafe"];
const HEAT_CORE = ["#9ca3af", "#f97316", "#fb8b24", "#fb9d2e", "#fdb03c", "#fdc04f", "#fdd068", "#fedc82", "#fee69e", "#fff0bd", "#fff7d9", "#ffffff", "#93c5fd"];
function sisFlame(n, cls) {
  const h = sisHeat(n);
  return `<span class="hflame ${cls || ""} ${h ? "on" : ""} ${h >= SIS.peak ? "peak" : ""}" style="--hc:${HEAT[h]};--hk:${HEAT_CORE[h]};--hs:${(0.85 + h * 0.06).toFixed(2)};--hg:${(h / SIS.peak).toFixed(2)}" aria-hidden="true">
    <svg viewBox="0 0 24 24" class="o"><path d="M12 2.5c1 4.2 5.6 6 5.6 11.2a5.6 5.6 0 0 1-11.2 0c0-2.6 1.4-4.2 2.5-5.1 0 1.8.9 3 2 3C11 8 10.4 5.2 12 2.5z"/></svg>
    <svg viewBox="0 0 24 24" class="i"><path d="M12 9.5c.6 2.2 3 3.3 3 6a3 3 0 0 1-6 0c0-1.4.8-2.3 1.4-2.8 0 1 .5 1.6 1.1 1.6-.1-1.6-.3-3 .5-4.8z"/></svg>${h >= 6 ? "<i></i><i></i><i></i>" : ""}</span>`;
}
/* The round of twelve as a track: a step a week, lit in the flame's colour, and at 4, 8 and 12 the creatures' rewards,
 * lit once passed; the next one breathes. */
function sisTrack(n) {
  const lap = sisLap(n), next = Math.min(SIS.peak, (Math.floor(lap / SIS.rung) + 1) * SIS.rung);
  return `<div class="htrack" role="img" aria-label="${lap} מתוך ${SIS.peak} שבועות ברצף בסבב">${Array.from({ length: SIS.peak }, (_, i) => {
    const w = i + 1, rung = w % SIS.rung === 0;
    return `<i class="${w <= lap ? "on" : ""} ${rung ? "rung" : ""} ${rung && w === next && lap < w ? "next" : ""}" style="--c:${HEAT[Math.max(1, w)]}">${rung ? I(w === SIS.peak ? '<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>' : '<path d="M4 11h16v9H4z"/><path d="M3 7.5h18V11H3z"/><path d="M12 7.5V20"/>') : ""}</i>`; }).join("")}</div>`;
}
const sisDots = n => `<span class="sdots" role="img" aria-label="${Math.min(n, 5)} מתוך 5 ימים">${[0, 1, 2, 3, 4].map(i => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;
function sisCard(bare) {   // bare: under a title of its own (Dad's month tab), so without its label
  const x = sisOf();
  if (!x) return "";
  const left = x.now.filter(g => g.n < POINTS.weekDays);
  return `<section class="glass pad stack sisheat"><div class="row">${bare ? "" : `<span class="eyebrow">Sisters' streak</span>`}
      <span class="streak" style="gap:8px">${sisFlame(x.streak)}<b class="n num">${x.streak}</b><span class="small muted">${x.streak === 1 ? "שבוע של שלושתכן" : "שבועות של שלושתכן ברצף"}</span></span>${x.paused ? `<span class="chip pchip">${ICON.pause}שבוע הפסקה</span>` : ""}</div>
    ${sisTrack(x.streak)}${sisNextLine(x)}
    ${x.now.map(g => { const a = AURAS[auraOf(g.p)]; return `<div class="sisrow" style="--a1:${a.c[0]};--a2:${a.c[1]}">${avatar(g.p, "sm")}<b>${esc(g.p.name)}</b>${sisDots(g.n)}<span class="small ${g.n >= 5 ? "good-t" : "muted"} num" dir="ltr">${Math.min(g.n, 5)}/5</span></div>`; }).join("")}
    <p class="small muted">${x.done ? "השבוע הזה כבר של שלושתכן." : x.paused ? "אבא עצר את השבוע הזה: הוא לא שובר את הרצף, ואם שלושתכן משלימות אותו הוא עוד נספר." : `שבוע שבו כל אחת משחקת חמישה ימים מוסיף לרצף, ושבוע שלא הושלם מחזיר אותו לאפס. ${left.length === 1 ? `חסרים רק הימים של ${esc(left[0].p.name)}.` : "אף אחת לא יכולה לבד."}`}</p></section>`;
}
/* What the streak's next rung gives, when its tier has things to choose (the 8th and the 12th wait for theirs). */
function sisNextLine(x) {
  const lap = sisLap(x.streak), n = x.streak + (Math.floor(lap / SIS.rung) + 1) * SIS.rung - lap;
  if (!PET_LIVE || !fireTierHas(FIRE_TIER(n))) return "";
  const left = n - x.streak;
  return `<p class="small sisnext">${sisFlame(n, "sm")}${left === 1 ? "עוד שבוע אחד ברצף" : `עוד ${left} שבועות ברצף`}: כל אחת בוחרת לחיה שלה דבר שמגיע רק מהרצף.</p>`;
}
/* Her own last week, to beat (the board shows who leads; this shows whether she is ahead of herself). The points of
 * the days played this week so far, against last week up to the same weekday, and against all of last week; the
 * week's bonus is left out of both. */
function daysScore(pid, from, to) {
  const by = {};
  rows().forEach(r => {
    if (r.p !== pid || r.d < from || r.d > to || r.r === 2 || r.r === 4) return;
    const e = by[r.d] || (by[r.d] = { reg: 0, ok: 0, revOk: 0, fix: 0 });
    if (r.r === 3) e.fix++; else if (r.r) { if (r.ok) e.revOk++; } else { e.reg++; if (r.ok) e.ok++; }
  });
  let pts = 0, days = 0;
  Object.keys(by).forEach(d => { if (by[d].reg >= 5) { pts += dayPoints(by[d], pointsOf(d.slice(0, 7))); days++; } });
  return { pts, days };
}
function versusSelf(pid) {
  const cur = weekStart(TODAY), dow = NOW.getDay();
  return { now: daysScore(pid, cur, TODAY), then: daysScore(pid, addDays(cur, -7), addDays(cur, dow - 7)), last: daysScore(pid, addDays(cur, -7), addDays(cur, -1)) };
}
function selfLine(pid) {
  const v = versusSelf(pid);
  if (!v.last.days) return "";
  const d = v.now.pts - v.then.pts;
  if (v.now.pts > v.last.pts) return `<span class="good-t">כבר עברת את כל השבוע שעבר שלך</span> <span class="muted num" dir="ltr">${v.now.pts} / ${v.last.pts}</span>`;
  if (d > 0) return `<span class="good-t"><bdi dir="ltr">+${d}</bdi> נקודות מול השבוע שעבר שלך, עד אותו יום</span>`;
  return `<span class="muted">השבוע שעבר שלך, עד היום ${DAYS_FULL[NOW.getDay()]}: <b class="num">${v.then.pts}</b> נק׳. השבוע: <b class="num">${v.now.pts}</b>.</span>`;
}
function selfCard(bare) {   // bare: under a title of its own (her board), so without its label
  const list = FAM.profiles.map(p => [p, versusSelf(p.id)]).filter(([, v]) => v.last.days || v.now.days);
  if (!list.length) return "";
  return `<section class="glass pad stack"><div class="row">${bare ? "" : `<span class="eyebrow">Against yourself</span>`}<span class="small muted">השבוע מול השבוע שעבר, עד אותו יום</span></div>
    ${list.map(([p, v]) => { const d = v.now.pts - v.then.pts, a = AURAS[auraOf(p)], top = Math.max(v.now.pts, v.last.pts, 1);
      return `<div class="selfrow" style="--a1:${a.c[0]};--a2:${a.c[1]}"><div class="row"><span class="nm">${dot(p)}<b>${esc(p.name)}</b></span>
          <span class="small num" dir="ltr">${v.now.pts}${d > 0 ? ` <span class="good-t">+${d}</span>` : ""}</span></div>
        <div class="selfbar"><i style="width:${v.now.pts / top * 100}%"></i><u style="inset-inline-start:${v.then.pts / top * 100}%"></u></div></div>`; }).join("")}
    <p class="small faint">הפס הוא הנקודות של השבוע עד היום. הקו הוא איפה שהיית באותו יום בשבוע שעבר: לעבור אותו זה להשתפר מול עצמך, בלי קשר למקום בטבלה.</p></section>`;
}

/* ---------- what she knows: the map (Avsha, 2026-11-14) ----------
 * A topic fills with right answers on three different days, in the five, a revenge round or practice: the goal the
 * app shows beside the points is knowing the material. The Sheet sends the days older than the rows the phone holds. */
const KNOW = 3;
function knowOf(prof) {
  const older = (LIVE && FAM.know && FAM.know[prof.id]) || {}, days = {}, out = {};
  rows().forEach(r => {
    if (r.p !== prof.id || !r.ok) return;
    const k = r.pool + "|" + (QIDX[r.q] ? QIDX[r.q].topic : r.t);
    (days[k] = days[k] || new Set()).add(r.d);
  });
  new Set(Object.keys(older).concat(Object.keys(days))).forEach(k => { out[k] = (+older[k] || 0) + (days[k] ? days[k].size : 0); });
  return out;
}
/* A topic she knows fades (2026-11-26): four weeks with no right answer in it, and its star dims on the map until
 * one right answer, anywhere, lights it again. Coming back to a thing after a gap is one of the two best-supported
 * ways to keep it (the other, being tested on it, is what the app does all day), and the map only ever filled.
 * The phones hold at least four weeks of rows, so a topic with no right answer among them has faded. */
const FADE = { days: 28 };
function knowLast(prof) {
  const last = {};
  rows().forEach(r => { if (r.p !== prof.id || !r.ok) return; const k = r.pool + "|" + (QIDX[r.q] ? QIDX[r.q].topic : r.t); if (!(last[k] >= r.d)) last[k] = r.d; });
  return last;
}
const fadedIn = (know, last, k) => (know[k] || 0) >= KNOW && !(last[k] && daysBetween(last[k], TODAY) <= FADE.days);
function topicsOf(prof, pool) {
  const all = [...new Set((BANKS[pool] || []).map(q => q.topic))], lim = (STUDYING[prof.track] || {})[pool];
  const off = new Set(blocks().filter(b => !b.q && b.s === scopeOf(prof) && b.pool === pool).map(b => b.t));
  return (lim ? lim.filter(t => all.includes(t)) : all).filter(t => !off.has(t));
}
/* Her pools, the one with an exam this week first, each with its topics and how many are known. */
function knowMap(prof) {
  const know = knowOf(prof), last = knowLast(prof), test = activeTest(prof, TODAY), tp = test && poolFor(prof, test.subj);
  const pools = trackPools(prof.track).filter(p => (BANKS[p] || []).length);
  if (tp) pools.sort((a, b) => (b === tp) - (a === tp));
  return pools.map(pool => {
    const topics = topicsOf(prof, pool).map(t => ({ t, n: Math.min(KNOW, know[pool + "|" + t] || 0), fade: fadedIn(know, last, pool + "|" + t) }));
    return { pool, test: pool === tp ? test : null, topics, known: topics.filter(x => x.n >= KNOW && !x.fade).length, fading: topics.filter(x => x.fade).length };
  }).filter(x => x.topics.length);
}

/* ---------- practice: more questions after the five, if she wants (Avsha, 2026-11-14) ----------
 * No points for the board. First what she last got wrong, then what she has seen in topics not yet known (the
 * longest ago first), then new questions of her own share in those topics, then anything seen. Mostly a review, so
 * the pools the daily five draw on last as long; the subject of an exam this week comes first. Two rounds a day. */
// In the week of an exam, up to eight rounds a day: the eldest used all four she was allowed on the day of her
// English exam (24.11.2026: 20 questions, 15 the day before), and the limit exists only to make the pools last.
const PRACTICE = { n: 5, rounds: 2, examRounds: 8, perTopic: 2 };
const canPractice = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 2;   // an older script would score a practice row as a revenge round
function practiceLeft(pid) {
  const done = rows().filter(r => r.p === pid && r.d === TODAY && r.r === 2).length;
  return Math.max(0, (activeTest(profile(pid), TODAY) ? PRACTICE.examRounds : PRACTICE.rounds) - Math.ceil(done / PRACTICE.n));
}
function practiceSet(prof) {
  const all = rows(), today = new Set(), mend = new Set(), last = {}, theirs = new Set(), know = knowOf(prof), lastOk = knowLast(prof);
  const faded = q => fadedIn(know, lastOk, q.pool + "|" + q.topic);
  const pools = trackPools(prof.track).filter(p => (BANKS[p] || []).length);
  const sis = new Set(pools.flatMap(p => sharers(prof, p).map(x => x.id)).filter(id => id !== prof.id));
  all.forEach(r => {
    if (r.p === prof.id) { if (r.d === TODAY) { if (r.r === 4 && !r.ok) mend.add(r.q); else { today.add(r.q); mend.delete(r.q); } } if (!last[r.q] || r.d >= last[r.q].d) last[r.q] = { d: r.d, ok: r.ok }; }
    else if (sis.has(r.p)) theirs.add(r.q);
  });
  // what she missed in today's rehearsal of an exam may come back the same day, and comes first (2026-12-17)
  const can = q => q && pools.includes(q.pool) && studied(prof, q) && !today.has(q.id);
  const days = q => know[q.pool + "|" + q.topic] || 0;
  const old = (a, b) => last[a.id].d < last[b.id].d ? -1 : last[a.id].d > last[b.id].d ? 1 : (a.id < b.id ? -1 : 1);
  const seen = Object.keys(last).map(id => QIDX[id]).filter(can);
  const missed = seen.filter(q => !last[q.id].ok).sort((a, b) => mend.has(b.id) - mend.has(a.id) || old(a, b));
  const learning = seen.filter(q => last[q.id].ok && days(q) < KNOW).sort(old);
  const fresh = shuffle(pools.flatMap(p => shareOf(prof, p)).filter(q => can(q) && !last[q.id] && !theirs.has(q.id) && (days(q) < KNOW || faded(q))),
                        rng(hash("practice|" + prof.id + "|" + TODAY))).sort((a, b) => faded(b) - faded(a) || days(a) - days(b));
  const fading = seen.filter(q => last[q.id].ok && faded(q)).sort(old);
  const known = seen.filter(q => last[q.id].ok && days(q) >= KNOW && !faded(q)).sort(old);
  let list = missed.concat(fading, learning, fresh, known);
  const test = activeTest(prof, TODAY), tp = test && poolFor(prof, test.subj);
  // a second exam close behind it (see secondTest): its questions take turns with the nearer exam's
  const test2 = tp && asks(prof, tp) ? secondTest(prof, TODAY, test, tp) : null, tp2 = test2 ? poolFor(prof, test2.subj) : null;
  // An exam with known topics: what she missed in them, then what she has not met (a known topic's too: the exam
  // asks every word), then what she has, the longest ago first. As many of one topic in a round as there are.
  const focusIn = (t, pool) => { const f = examTopics(prof, t); return f ? q => q.pool === pool && f.includes(q.topic) : null; };
  const in1 = tp ? focusIn(test, tp) : null, in2 = tp2 ? focusIn(test2, tp2) : null, inF = q => !!(in1 && in1(q)) || !!(in2 && in2(q));
  const examList = (pool, isIn, seed) => {
    const rest = list.filter(q => q.pool === pool);
    if (!isIn) return rest;
    const unmet = shuffle(shareOf(prof, pool).filter(q => can(q) && isIn(q) && !last[q.id] && !theirs.has(q.id)), rng(hash(seed + "|" + prof.id + "|" + TODAY)));
    const first = missed.filter(isIn).concat(unmet, seen.filter(q => last[q.id].ok && isIn(q)).sort(old));
    return first.concat(rest.filter(q => !first.includes(q)));
  };
  if (tp) {
    const l1 = examList(tp, in1, "exam"), l2 = tp2 ? examList(tp2, in2, "exam2") : [], both = [];
    for (let i = 0; i < Math.max(l1.length, l2.length); i++) { if (i < l1.length) both.push(l1[i]); if (i < l2.length) both.push(l2[i]); }
    list = both.concat(list.filter(q => q.pool !== tp && q.pool !== tp2));
  }
  if (mend.size) list = list.filter(q => mend.has(q.id)).concat(list.filter(q => !mend.has(q.id)));   // before a nearer exam's too
  const per = {}, out = [];
  for (const q of list) {
    const k = q.pool + "|" + q.topic;
    if (!inF(q) && !mend.has(q.id) && (per[k] || 0) >= PRACTICE.perTopic) continue;
    per[k] = (per[k] || 0) + 1; out.push(q);
    if (out.length >= PRACTICE.n) break;
  }
  return out;
}

/* ---------- the fix-it lesson (2026-11-26) ----------
 * Their first fifteen days showed the app testing a gap again and again without closing it: one twin had signed
 * numbers wrong 7 times of 12, the other perimeter and area 6 of 10, and each met an explanation only after a miss.
 * A topic is stuck when, over four weeks, her misses in it less half her right answers come to three or more (a
 * miss one, a right answer half off, as the weakest topic's count; every kind of row). The topic most stuck is
 * offered as a lesson, once a day, from the day after: the idea in a few lines (LESSONS, written for the math
 * topics so far), an example worked through, then three questions, the easier first and the one she last missed
 * to close. It is a round like any other (a miss comes back until it is right) and its rows are kind 3: they count
 * for the map and the family goal, and three of them in a day earn `lesson` points. The count reads the days before
 * today, so the offer does not change through the day. A "not learned yet" mark changes nothing here; what Dad
 * stopped is left out, as everywhere (studied). Needs the script that knows kind 3 (api 6). */
const FIX = { min: 3, days: 28, right: 0.5, n: 3, rest: 7, back: 14 };
const canFix = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 6;
function stuckOf(prof, date) {
  date = date || TODAY;
  const by = {};
  rows().forEach(r => {
    if (r.p !== prof.id || r.d >= date || daysBetween(r.d, date) > FIX.days || r.a === NO_ANS) return;
    const q = QIDX[r.q];
    if (!q || !studied(prof, q)) return;
    const k = q.pool + "|" + q.topic;
    const e = by[k] || (by[k] = { pool: q.pool, topic: q.topic, n: 0, miss: 0, score: 0, last: "" });
    e.n++; e.score += r.ok ? -FIX.right : 1;
    if (!r.ok) { e.miss++; if (r.d > e.last) e.last = r.d; }
  });
  return Object.keys(by).filter(k => by[k].score >= FIX.min).map(k => by[k])
    .sort((a, b) => b.score - a.score || (a.last < b.last ? 1 : a.last > b.last ? -1 : (a.topic < b.topic ? -1 : 1)))[0] || null;
}
const fixToday = pid => rows().filter(r => r.p === pid && r.d === TODAY && r.r === 3).length;
/* The lesson on offer today: its topic and questions, or null (none stuck, done already, or too few questions). */
function fixOffer(prof) {
  if (!canFix()) return null;
  const st = stuckOf(prof), done = fixToday(prof.id);
  if (!st || done >= FIX.n) return null;
  const today = new Set(), last = {}, theirs = new Set(), sis = new Set(sharers(prof, st.pool).map(x => x.id).filter(id => id !== prof.id));
  rows().forEach(r => {
    if (r.pool !== st.pool) return;
    if (r.p === prof.id) { if (r.d === TODAY) today.add(r.q); if (!last[r.q] || r.d >= last[r.q].d) last[r.q] = { d: r.d, ok: r.ok }; }
    else if (sis.has(r.p)) theirs.add(r.q);
  });
  const share = shareOf(prof, st.pool), mine = share.filter(q => q.topic === st.topic && studied(prof, q) && !today.has(q.id) && (last[q.id] || !theirs.has(q.id)));
  const need = FIX.n - done;
  /* Until 2026-12-17 the easiest were taken by their level and number, so the lesson asked the same three or four
   * questions day after day (one twin met g7-math-087 on seven lessons of seven, the other 063 on eight of eight)
   * and asked what she remembered, not what she knew. Now a question rests FIX.rest days after she met it, a new one
   * comes before one she has met, the second is a step harder than the first, and after a lesson that went all right
   * the next begins a step higher. The last is still one she has wrong: the one that has waited longest, a day old or
   * more. What has no rested question left takes the longest rested. */
  const gap = q => last[q.id] ? daysBetween(last[q.id].d, TODAY) : 99, cost = (q, want) => Math.abs(q.level - want) + (!last[q.id] ? 0 : gap(q) >= FIX.rest ? 0.5 : 20 - gap(q));
  const held = rows().filter(r => r.p === prof.id && r.r === 3 && r.d < TODAY && daysBetween(r.d, TODAY) <= FIX.back && r.pool === st.pool && (QIDX[r.q] ? QIDX[r.q].topic : r.t) === st.topic), day = held.reduce((d, r) => r.d > d ? r.d : d, "");
  const low0 = day && held.filter(r => r.d === day).every(r => r.ok) ? 2 : 1, pickAt = (want, not) => mine.filter(q => !not.includes(q)).sort((a, b) => cost(a, want) - cost(b, want) || gap(b) - gap(a) || (a.id < b.id ? -1 : 1))[0];
  const closer = mine.filter(q => last[q.id] && !last[q.id].ok && gap(q) >= 2).sort((a, b) => gap(b) - gap(a) || (a.id < b.id ? -1 : 1))[0] || null, easy = [];
  for (let i = 0; easy.length < (closer ? need - 1 : need); i++) { const q = pickAt(Math.min(3, low0 + i), easy.concat(closer || [])); if (!q) break; easy.push(q); }
  const set = easy.sort((a, b) => a.level - b.level || (a.id < b.id ? -1 : 1)).concat(closer ? [closer] : []);
  if (set.length < Math.min(2, need)) return null;
  // the worked example: a question she will not be asked (her twin's half of the pool), else one she has got right;
  // the easiest there is, another each day
  const used = new Set(set.map(q => q.id)), inTopic = (BANKS[st.pool] || []).filter(q => q.topic === st.topic && !used.has(q.id));
  const hers = new Set(share.map(q => q.id));
  let ex = inTopic.filter(q => !hers.has(q.id));
  if (!ex.length) ex = inTopic.filter(q => last[q.id] && last[q.id].ok);
  if (!ex.length) ex = inTopic;
  const low = Math.min(...ex.map(q => q.level)), pick = ex.filter(q => q.level === low);
  return { st, set, example: pick.length ? pick[mod(dayIndex(TODAY), pick.length)] : null, idea: (LESSONS[st.pool] || {})[st.topic] || null };
}
/* The idea of a topic, in the words of the questions' own explanations. Add a topic's lines as it shows up stuck;
 * a topic without them gets the worked example alone. */
const LESSONS = {
  "g10-bio": {
    "רמות ארגון": [
      "בתוך היצור: מולקולה, אברון, תא, רקמה, איבר, מערכת, יצור. התא הוא הרמה הנמוכה ביותר שיש בה חיים.",
      "רקמה היא תאים דומים שפועלים יחד. איבר בנוי מכמה סוגי רקמות, ומערכת בנויה מכמה איברים.",
      "מעל היצור: אוכלוסייה (מין אחד באזור), חברה (כמה מינים), מערכת אקולוגית (גם הגורמים הלא חיים), ביוספרה.",
      "בכל רמה מופיעות תכונות חדשות, שאין למרכיבים לבדם: תא לב אחד מתכווץ, ורק לב שלם מזרים דם."
    ],
    "נשימה תאית": [
      "גלוקוז וחמצן נכנסים, פחמן דו־חמצני ומים יוצאים. חלק מהאנרגיה נאגר ב־{ATP} והשאר נפלט כחום.",
      "רוב התהליך מתרחש במיטוכונדריה. תא שצריך הרבה אנרגיה מכיל הרבה מיטוכונדריות.",
      "כל תא חי עושה זאת כל הזמן, גם בצמח. הנשימה בריאות רק מביאה את החמצן ומסלקת את הפחמן הדו־חמצני."
    ],
    "שלבי הנשימה התאית": [
      "שלב ראשון, גליקוליזה: בציטופלסמה, בלי חמצן, מעט {ATP}.",
      "שלב שני, אירובי: במיטוכונדריה, עם חמצן, רוב ה־{ATP}."
    ],
    "מערכת הנשימה": [
      "הדרך פנימה: אף, קנה, סימפונות, סימפוניות, נאדיות. טבעות סחוס שומרות על הקנה פתוח.",
      "באף האוויר מתחמם, נעשה לח ומסתנן. ריר לוכד חלקיקים, וריסים מניעים אותו לעבר הלוע.",
      "בנאדיות חמצן עובר לדם ופחמן דו־חמצני יוצא ממנו, בדיפוזיה: מן הריכוז הגבוה לנמוך.",
      "החילוף מהיר כי שטח הפנים עצום, המרחק קצר והדופן לחה."
    ],
    "מנגנון הנשימה וויסותה": [
      "שאיפה, תהליך אקטיבי: שרירים מתכווצים, הסרעפת יורדת והצלעות עולות, הנפח גדל, הלחץ יורד, ואוויר נכנס.",
      "נשיפה, תהליך פסיבי: השרירים נרפים, הנפח מצטמצם, הלחץ עולה, ואוויר יוצא.",
      "הגירוי העיקרי הוא פחמן דו־חמצני בדם, והחומציות שהוא יוצר ({pH} נמוך). חיישנים בגזע המוח קולטים אותו, ומרכז הנשימה מגביר את הקצב ואת העומק.",
      "זה משוב שלילי: הנשימה מורידה את הפחמן הדו־חמצני, והגירוי נחלש."
    ],
    "זיהום אוויר ועישון": [
      "פחמן חד־חמצני נקשר להמוגלובין במקום החמצן. אין לו צבע ואין לו ריח.",
      "עטרן שוקע בריאות ומסרטן, ניקוטין ממכר, והעשן משתק את הריסים, ולכן ריר וחיידקים נשארים.",
      "דלקת סימפונות ואסתמה מצרות את המעבר. דלקת ריאות ונפחת פוגעות בנאדיות."
    ],
    "אנרגיה בתא": [
      "{ATP} מתפרק ל־{ADP} ולזרחה, ומשתחררת אנרגיה. כדי לבנות אותו מחדש צריך להשקיע אנרגיה.",
      "הוא מתווך: הפירוק של הגלוקוז יוצר אותו, והתכווצות שריר, בניית חומרים והעברה פעילה משתמשות בו.",
      "דיפוזיה ואוסמוזה אינן זקוקות ל־{ATP}. מעבר נגד מפל הריכוזים זקוק לו."
    ],
    "תסיסה": [
      "כשאין די חמצן, הגלוקוז מתפרק רק בחלקו, בציטופלסמה, ונוצרות רק {2} מולקולות {ATP}.",
      "בתאי שריר ובחיידקי יוגורט נוצרת חומצת חלב.",
      "בשמרים נוצרים כוהל ופחמן דו־חמצני. הגז הוא שמתפיח את הבצק."
    ]
  },
  "g10-sci": {
    "הלב וכלי הדם": [
      "הלב מזרים את הדם, העורקים מובילים אותו מן הלב, והוורידים מחזירים אותו אליו.",
      "תאים אדומים נושאים חמצן, תאים לבנים מגינים, טסיות עוזרות לדם להיקרש.",
      "עישון ותזונה תלויים בהתנהגות; גיל ותורשה לא. מניעה ראשונית: לפני מחלה. שניונית: אחרי אירוע, כדי שלא יחזור."
    ],
    "מזון ובריאות": [
      "פחמימות ושומנים: אנרגיה. חלבונים: בניית הגוף ותיקון רקמות.",
      "סידן לעצמות, ברזל לתאי הדם האדומים, ויטמין D לספיגת סידן, ויטמין K לקרישת הדם.",
      "ברשימת המרכיבים שעל האריזה, הראשון הוא זה שיש ממנו הכי הרבה."
    ],
    "אוריינות מדעית": [
      "עובדה אפשר למדוד או לבדוק. פרשנות מסבירה, וייתכן גם הסבר אחר.",
      "טענה היא מה שאומרים, והנימוק הוא למה. הנימוק בא בדרך כלל אחרי ״כי״.",
      "קשר בין שני דברים הוא עוד לא סיבה. שואלים: מי כתב, מתי, ומה הוא מרוויח?"
    ],
    "מדע וערכים": [
      "יושרה מדעית: מדווחים על כל מה שנמצא, גם כשזה לא מתאים להשערה.",
      "ספקנות: מבקשים ראיות לפני שמקבלים טענה, וגם לפני שדוחים אותה.",
      "דילמה היא התנגשות בין ערכים. אין בה תשובה אחת, ולכן מה שחשוב הוא הנימוק."
    ],
    "בלשי המחלות": [
      "חוקרי מחלות שואלים קודם: מי חלה, איפה ומתי? מה שמשותף לחולים וחסר אצל הבריאים הוא המקור החשוד.",
      "משווים: כמה חלו מבין מי שנחשפו, וכמה מבין מי שלא. פער גדול מצביע על המקור, ובדיקת מעבדה מאשרת.",
      "מחלה מידבקת עוברת ממחולל: חיידק, נגיף או טפיל. הדרכים: מים ומזון, אוויר, מגע, עקיצת חרק.",
      "קשר בין שני דברים הוא עוד לא סיבה: ייתכן שגורם שלישי משפיע על שניהם."
    ]
  },
  "g10-comm": {
    "תהליך התקשורת": [
      "במודל הקווי: מוען (שולח), מסר, ערוץ (האמצעי), נמען (מקבל).",
      "משוב הוא תגובת הנמען שחוזרת אל המוען. רעש הוא כל דבר שמשבש את המסר בדרך.",
      "תקשורת בין־אישית: המשוב מיידי. תקשורת המונים: מקור אחד, קהל רחב, משוב חלקי."
    ],
    "תקשורת כהעברה וכהתכנסות": [
      "העברה: מידע עובר במרחב לכמה שיותר אנשים. התקשורת מתארת את המציאות, כמו מראה.",
      "התכנסות: התקשורת היא טקס, ״מדורת שבט״. היא מחברת אנשים סביב אמונות וסמלים ובונה תמונת מציאות.",
      "כדי להבחין, שואלים: מה העיקר כאן, מידע חדש או חוויה משותפת? אותו שידור יכול להיות גם זה וגם זה."
    ],
    "מציאות והבניית מציאות": [
      "אובייקטיבי: אינו תלוי במי שמתאר. סובייקטיבי: תלוי ברגש, בדעה ובניסיון של האדם.",
      "הבניה אינה שקר: בוחרים מה להראות, מאיזו זווית ובאילו מילים, וכך נוצרת תמונת עולם.",
      "משל המערה ו״המופע של טרומן״: מי שמכיר רק מציאות חלקית חושב שהיא העולם כולו."
    ],
    "מטאפורות בתקשורת": [
      "מטאפורה לוקחת מילה מתחום אחד ומתארת בה דבר מתחום אחר. שואלים: מה היא מדגישה, וממה היא מתעלמת?",
      "מראה וחלון: התקשורת משקפת. שומר סף: היא בוחרת. כלב שמירה: היא מפקחת על השלטון. מדורת שבט: היא מכנסת."
    ]
  },
  "g10-heb": {
    "בניין קל ובניין נפעל": [
      "בניין קל: בעבר רק אותיות השורש וסיומת הגוף (שָׁמַר, שָׁמַרְתִּי). בהווה שׁוֹמֵר, בעתיד יִשְׁמֹר, ושם הפועל לִשְׁמֹר.",
      "בניין נפעל בעבר ובהווה: נ׳ בראש המילה ואחריה אותיות השורש. העבר בפתח (נִשְׁמַר), ההווה בקמץ (נִשְׁמָר).",
      "בעתיד, בציווי ובשם הפועל ה־נ׳ של נפעל נבלעת, ובא דגש באות הראשונה של השורש: יִשָּׁמֵר, הִשָּׁמֵר, לְהִשָּׁמֵר. באות גרונית וב־ר׳ אין דגש: יֵעָלֵם.",
      "נפעל הוא בדרך כלל הסביל של קל (כָּתַב ← נִכְתַּב), אבל לא תמיד: נכנס, נרדם ונלחם מביעים פעולה או מצב של הנושא עצמו."
    ],
    "שבעת הבניינים": [
      "שלושה זוגות של פעיל וסביל: קל ← נפעל, פיעל ← פֻּעַל, הפעיל ← הופעל. התפעל עומד לבדו.",
      "פיעל, פֻּעַל והתפעל דגושים באות האמצעית של השורש: דִּבֵּר, דֻּבַּר, הִתְלַבֵּשׁ. באות גרונית וב־ר׳ אין דגש.",
      "הפעיל: ה׳ בראש המילה בעבר ו־י׳ לפני האות האחרונה של השורש (הִזְמִין, מַזְמִין, יַזְמִין). הופעל: קובוץ בתחילית (הֻזְמַן, מֻזְמָן).",
      "התפעל: התחילית הִתְ־. אחרי ס׳ או ש׳ ה־ת׳ מחליפה מקום (הִסְתַּכֵּל), אחרי צ׳ היא גם הופכת ל־ט׳ (הִצְטַלֵּם), ואחרי ז׳ ל־ד׳ (הִזְדַּקֵּן).",
      "שמות הפעולה, בדרך כלל: פיעל קִטּוּל (דיבור), הפעיל הַקְטָלָה (הזמנה), התפעל הִתְקַטְּלוּת (התקדמות)."
    ]
  },
  "g7-math": {
    "מספרים מכוונים": [
      "חיבור: כשהסימנים שווים, מחברים ושומרים על הסימן. כשהם שונים, מחסרים, והתוצאה מקבלת את הסימן של המספר הרחוק יותר מאפס: {−7 + 12 = 5}, {−12 + 7 = −5}.",
      "חיסור של מספר שלילי הוא חיבור של הנגדי שלו: {6 − (−9) = 6 + 9 = 15}.",
      "כפל וחילוק: סימנים שווים נותנים תוצאה חיובית, סימנים שונים נותנים תוצאה שלילית: {(−4) · (−6) = 24}, {(−36) : 9 = −4}.",
      "כשמתבלבלים, ציר המספרים עוזר: חיבור הוא צעדים ימינה, חיסור צעדים שמאלה."],
    "חזקות של מספרים מכוונים": [
      "חזקה היא כפל חוזר: {(−2)³ = (−2) · (−2) · (−2) = −8}.",
      "מספר שלילי בחזקה זוגית נותן תוצאה חיובית, ובחזקה אי־זוגית תוצאה שלילית.",
      "בלי סוגריים החזקה חלה רק על המספר, והמינוס נשאר לפניה: {−3² = −9}, אבל {(−3)² = 9}."],
    "היקף ושטח": [
      "היקף הוא אורך הדרך מסביב לצורה: מחברים את כל הצלעות. היחידות הן ס״מ.",
      "שטח הוא כמה מקום הצורה תופסת. היחידות הן סמ״ר.",
      "מלבן: אורך כפול רוחב. משולש: בסיס כפול גובה, חלקי 2. מקבילית: צלע כפול הגובה אליה. טרפז: סכום הבסיסים כפול הגובה, חלקי 2.",
      "לפני שעונים, בודקים מה שאלו. במלבן של 9 על 4 ההיקף הוא 26 והשטח 36."],
    "זוויות": [
      "זוויות צמודות יוצרות יחד קו ישר: סכומן {180°}.",
      "זוויות קודקודיות, זו מול זו בנקודת החיתוך, שוות.",
      "סכום הזוויות במשולש הוא {180°}.",
      "בין ישרים מקבילים זוויות מתחלפות שוות, וזוויות חד־צדדיות משלימות זו את זו ל־{180°}."],
    "מערכת צירים": [
      "לכל נקודה שני שיעורים, {(x, y)}: קודם {x}, כמה ימינה או שמאלה מהראשית, ואחריו {y}, כמה למעלה או למטה.",
      "נקודה על ציר ה־{x} לא עלתה ולא ירדה: שיעור ה־{y} שלה 0. בנקודה על ציר ה־{y} שיעור ה־{x} הוא 0.",
      "בקטע שמקביל לציר ה־{x} לשני הקצוות אותו שיעור {y}, ואורכו הוא ההפרש בין שיעורי ה־{x}: מ־{(−2, 3)} עד {(5, 3)} האורך הוא {5 − (−2) = 7}.",
      "במלבן שצלעותיו מקבילות לצירים מוצאים כך את אורכי שתי הצלעות, ומהם את ההיקף ואת השטח."],
    "סדר פעולות חשבון": [
      "קודם מה שבסוגריים.",
      "אחר כך כפל וחילוק, משמאל לימין.",
      "בסוף חיבור וחיסור, משמאל לימין.",
      "{2 + 3 × 4 = 14}, ולא 20: הכפל קודם לחיבור."],
    "אחוזים": [
      "אחוז הוא חלק ממאה: {15%} הם {15/100}.",
      "כמה הם אחוזים ממספר: כופלים. {15%} מ־80 הם {80 · 15/100 = 12}.",
      "כמה אחוזים הם חלק מהשלם: מחלקים את החלק בשלם. 8 מתוך 32 הם {8/32 = 1/4}, כלומר {25%}.",
      "הנחה והתייקרות מחושבות תמיד מהמחיר שלפני השינוי."],
    "משוואות": [
      "משוואה היא מאזניים: מה שעושים לאגף אחד, עושים גם לשני.",
      "מעבירים את איברי ה־{x} לאגף אחד ואת המספרים לאגף השני. איבר שעובר אגף מחליף סימן.",
      "בסוף מחלקים במקדם של {x}, עם הסימן שלו.",
      "בודקים: מציבים את התשובה במשוואה המקורית."],
    "ביטויים אלגבריים": [
      "{2a} פירושו {2 · a}. מספר שלילי מציבים בתוך סוגריים: {2 · (−3)}.",
      "מכנסים רק איברים דומים: איברי {x} עם איברי {x}, מספרים עם מספרים. כל איבר לוקח איתו את הסימן שלפניו.",
      "בפתיחת סוגריים כופלים את מה שבחוץ בכל איבר שבפנים, עם הסימן: {−3(2x − 5) = −6x + 15}."],
    "חוק הפילוג": [
      "כופלים את המספר שמחוץ לסוגריים בכל אחד מהמחוברים: {4 × (10 + 3) = 4 × 10 + 4 × 3}.",
      "כך מחשבים בראש: מפרקים לעשרות ולאחדות. {8 × 14 = 80 + 32 = 112}."],
    "יחס ופרופורציה": [
      "יחס של {3 : 2} מחלק את השלם ל־{3 + 2 = 5} חלקים שווים.",
      "מוצאים כמה שווה חלק אחד, וכופלים במספר החלקים שמבקשים.",
      "במחיר קבוע מוצאים קודם את המחיר של אחד."],
    "בעיות מילוליות": [
      "בוחרים מה יהיה {x}: בדרך כלל מה ששואלים עליו, או הקטן מבין הגדלים.",
      "כותבים את שאר הגדלים בעזרת {x}.",
      "בונים משוואה ממה שנתון, ופותרים.",
      "בסוף חוזרים לשאלה: שאלו על {x}, או על גודל אחר?"],
    "סטטיסטיקה": [
      "ממוצע: סכום הנתונים חלקי מספרם.",
      "חציון: הנתון האמצעי אחרי שממיינים. כשמספר הנתונים זוגי, הממוצע של שני האמצעיים.",
      "שכיח: הנתון שמופיע הכי הרבה פעמים."]
  },
  "g10-math": {
    "משוואות": [
      "במשוואה ריבועית מעבירים הכול לאגף אחד, כך שבאגף השני נשאר 0.",
      "אם אפשר, מפרקים לגורמים: מכפלה שווה 0 כשאחד הגורמים שווה 0. {x(x − 3) = 0} נותן {x = 0} או {x = 3}.",
      "אם לא, נוסחת השורשים: {x = (−b ± √(b² − 4ac)) / 2a}.",
      "לא מחלקים ב־{x}: כך מאבדים את הפתרון {x = 0}.",
      "במשוואה עם שברים כופלים במכנה המשותף, ומינוס שלפני שבר חל על כל המונה שלו."],
    "ישרים מאונכים": [
      "מכפלת השיפועים של שני ישרים מאונכים היא {−1}.",
      "כדי למצוא שיפוע מאונך הופכים את השבר ומחליפים סימן: המאונך ל־{2/3} הוא {−3/2}, והמאונך ל־2 הוא {−1/2}.",
      "ישרים מקבילים, לעומתם, הם בעלי אותו שיפוע."],
    "ישרים מקבילים": [
      "לישרים מקבילים אותו שיפוע, וחיתוך שונה עם ציר ה־{y}.",
      "ישר מקביל דרך נקודה: אותו שיפוע, ומציבים את הנקודה כדי למצוא את {b}."],
    "שיפוע": [
      "שיפוע הוא השינוי ב־{y} חלקי השינוי ב־{x}: {m = (y₂ − y₁) / (x₂ − x₁)}.",
      "שומרים על אותו סדר במונה ובמכנה, ונזהרים במספרים שליליים: {3 − (−1) = 4}.",
      "כשהמשוואה אינה בצורה {y = mx + b}, מבודדים קודם את {y}. השיפוע הוא המקדם של {x}."],
    "משוואת הישר": [
      "{y = mx + b}: {m} הוא השיפוע, ו־{b} נקודת החיתוך עם ציר ה־{y}.",
      "שיפוע ונקודה: מציבים את הנקודה במשוואה ומוצאים את {b}.",
      "שתי נקודות: קודם מחשבים את השיפוע, ואז מציבים אחת מהן.",
      "נקודה נמצאת על הישר אם היא מקיימת את המשוואה שלו."],
    "שטח משולש": [
      "{S = (a · h) / 2}: צלע כפול הגובה אליה, חלקי 2.",
      "במערכת צירים בוחרים צלע שמקבילה לאחד הצירים: אורכה הוא הפרש השיעורים, והגובה אליה הוא המרחק של הקדקוד השלישי ממנה.",
      "במשולש קהה זווית הגובה יוצא אל המשך הצלע, מחוץ למשולש."],
    "מערכות משוואות": [
      "מחפשים זוג מספרים שמקיים את שתי המשוואות.",
      "חיבור או חיסור של המשוואות מבטל נעלם אחד. אפשר גם לבודד נעלם ולהציב אותו במשוואה השנייה.",
      "מוצאים נעלם אחד, מציבים ומוצאים את השני, ובודקים בשתי המשוואות."],
    "מרחק בין נקודות": [
      "{d = √((x₂ − x₁)² + (y₂ − y₁)²)}: ההפרשים הם הניצבים, והמרחק הוא היתר.",
      "נזהרים במספרים שליליים: {2 − (−1) = 3}."],
    "פיתגורס": [
      "במשולש ישר זווית {a² + b² = c²}, ו־{c} הוא היתר: הצלע שמול הזווית הישרה.",
      "מחפשים יתר: מחברים את ריבועי הניצבים ומוציאים שורש.",
      "מחפשים ניצב: מחסרים מריבוע היתר את ריבוע הניצב הידוע, ומוציאים שורש."],
    "נוסחאות הכפל המקוצר": [
      "{(a + b)² = a² + 2ab + b²} ו־{(a − b)² = a² − 2ab + b²}: לא שוכחים את האיבר האמצעי.",
      "{(a + b)(a − b) = a² − b²}.",
      "{(2x)² = 4x²}: מעלים בריבוע גם את המקדם."],
    "שברים אלגבריים": [
      "מצמצמים רק גורמים, לא מחוברים: קודם מפרקים את המונה ואת המכנה לגורמים.",
      "הכלים הם הוצאת גורם משותף והכפל המקוצר: {x² − 9 = (x + 3)(x − 3)}.",
      "{(4 − x) = −(x − 4)}: היפוך הסדר מוסיף מינוס."],
    "סטטיסטיקה": [
      "ממוצע: סכום כל הנתונים חלקי מספרם. בטבלה כופלים כל ערך בשכיחות שלו, מחברים, ומחלקים בסכום השכיחויות.",
      "חציון: מסדרים מהקטן לגדול ולוקחים את הנתון האמצעי. כשמספר הנתונים זוגי, הממוצע של שני האמצעיים.",
      "שכיח: הערך שמופיע הכי הרבה פעמים. התשובה היא הערך, לא השכיחות שלו.",
      "נתון קיצוני מושך את הממוצע, אבל כמעט לא את החציון."],
    "טווח וסטיית תקן": [
      "טווח: הנתון הגדול ביותר פחות הקטן ביותר.",
      "סטיית תקן מודדת עד כמה הנתונים רחוקים מהממוצע. כשכולם שווים, היא 0.",
      "מחשבים בסדר הזה: ממוצע, המרחק של כל נתון ממנו, הריבועים, הממוצע שלהם, ובסוף שורש.",
      "הוספת אותו מספר לכל הנתונים לא משנה אותה. הכפלה של כולם ב־3 מכפילה גם אותה ב־3."],
    "משולשים": [
      "סכום הזוויות הוא {180°}. זווית אחת של {90°}: ישר זווית. זווית גדולה מ־{90°}: קהה זווית.",
      "במשולש שווה שוקיים זוויות הבסיס שוות, והגובה לבסיס הוא גם תיכון וגם חוצה את זווית הראש.",
      "במשולש ישר זווית התיכון ליתר שווה למחצית היתר.",
      "במערכת צירים: אורכי הצלעות מגלים שוקיים שוות, ומכפלת שיפועים {−1} מגלה זווית ישרה."],
    "מקבילית ומלבן": [
      "במקבילית: צלעות נגדיות שוות ומקבילות, זוויות נגדיות שוות, זוויות סמוכות משלימות ל־{180°}, והאלכסונים חוצים זה את זה.",
      "מלבן הוא מקבילית שכל זוויותיה ישרות, והאלכסונים שלו שווים.",
      "כדי להוכיח שמקבילית היא מלבן מספיקה זווית ישרה אחת (מכפלת שיפועים {−1}), או אלכסונים שווים.",
      "שטח מקבילית: צלע כפול הגובה אליה, בלי לחלק ב־2."]
  }
};

/* ---------- an idea that moves (2026-12-17) ----------
 * The lesson told its idea in lines of text and showed a solved example; nothing in it moved, and what is hard in these
 * topics is a movement: steps along a number line, the same thing taken off both pans of a scale, a walk round a shape
 * against tiles laid inside it. MOVES draws one for a topic: ex, its examples, played one after the other; secs, how long
 * one takes; draw(example, seconds) gives the picture at that moment as SVG, so the last moment is a whole still picture
 * (what reduced motion shows). A tap on it goes to the next example. It opens the lesson, and since a lesson comes only
 * with a stuck topic it is also behind a small play button after a question answered wrong and beside its topic on her
 * map (ideaOpen). Two colours, checked to stay apart for every eye, and neither turns brown where it is faint on the dark
 * ground (the sketches' orange did). */
const MV = {
  W: 320, A: "#4A98F2", B: "#E85D9A", G: "var(--good)",
  k: (t, a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); },
  n: v => (v < 0 ? "−" : "") + Math.abs(v), par: v => v < 0 ? `(−${-v})` : String(v),
  t: (x, y, s, o) => `<text x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" text-anchor="${(o && o.a) || "middle"}" style="font-size:${(o && o.s) || 14}px${o && o.c ? ";fill:" + o.c : ""}${o && o.b ? ";font-weight:700" : ""}"${o && o.o != null ? ` opacity="${(+o.o).toFixed(2)}"` : ""}>${s}</text>`,
  line: (x1, y1, x2, y2, c, w, more) => `<path d="M${(+x1).toFixed(1)} ${(+y1).toFixed(1)}L${(+x2).toFixed(1)} ${(+y2).toFixed(1)}" fill="none" stroke="${c || "var(--text-3)"}" stroke-width="${w || 1.4}" stroke-linecap="round" ${more || ""}/>`,
  box: (x, y, w, h, c, o, r, more) => `<rect x="${(+x).toFixed(1)}" y="${(+y).toFixed(1)}" width="${(+w).toFixed(1)}" height="${(+h).toFixed(1)}" rx="${r == null ? 3 : r}" fill="${c}" opacity="${o == null ? 1 : (+o).toFixed(2)}" ${more || ""}/>`,
  arc: (cx, cy, r, a, b, c) => { const p = d => [cx + r * Math.cos(d * Math.PI / 180), cy - r * Math.sin(d * Math.PI / 180)], s = p(a), e = p(b); return `<path d="M${cx} ${cy}L${s[0].toFixed(1)} ${s[1].toFixed(1)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 0 ${e[0].toFixed(1)} ${e[1].toFixed(1)}Z" fill="${c}" fill-opacity=".28" stroke="${c}" stroke-width="1.8"/>`; },
  at: (cx, cy, r, d) => [cx + r * Math.cos(d * Math.PI / 180), cy - r * Math.sin(d * Math.PI / 180)]
};
/* signed numbers: start at the first, and walk: adding goes right, taking away goes left, taking away a negative turns round */
function mvLine(e, t) {
  const [a, op, b] = e, turn = op === "−" && b < 0, r = op === "+" ? a + b : a - b, m = r - a, s = Math.sign(m), n = Math.abs(m), t0 = turn ? 2.2 : 1, dt = Math.min(0.42, 3 / n);
  const lo = Math.min(0, a, r) - 1, hi = Math.max(0, a, r) + 1, X = v => 18 + (v - lo) * 284 / (hi - lo), y = 104, go = Math.max(0, Math.min(n, (t - t0) / dt)), full = Math.floor(go), part = go - full, u = X(1) - X(0), end = go >= n;
  let o = MV.line(8, y, 312, y, "var(--text-3)", 1.6);
  for (let v = lo; v <= hi; v++) o += MV.line(X(v), y - (v ? 4 : 7), X(v), y + (v ? 4 : 7), "var(--text-3)", v ? 1.2 : 2) + (v === 0 || v === a || (end && v === r) ? MV.t(X(v), y + 22, MV.n(v), { s: 13, c: v === r && end ? MV.G : v === a ? MV.A : "var(--text-2)", b: v !== 0 }) : "");
  for (let i = 0; i <= full && i < n; i++) { const k = i < full ? 1 : part; if (k <= 0) continue; const x0 = X(a + s * i), h = Math.min(26, u * 0.9 + 6);
    let d = `M${x0.toFixed(1)} ${y}`; for (let j = 1; j <= 8; j++) { const q = k * j / 8; d += `L${(x0 + s * u * q).toFixed(1)} ${(y - 4 * h * q * (1 - q)).toFixed(1)}`; } o += `<path d="${d}" fill="none" stroke="${MV.B}" stroke-width="2.2" stroke-linecap="round"/>`; }
  const h = Math.min(26, u * 0.9 + 6), px = X(a) + s * u * go, py = y - (end ? 0 : 4 * h * part * (1 - part));
  o += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(6.5 * MV.k(t, 0, 0.4)).toFixed(1)}" fill="${end ? MV.G : MV.A}" stroke="var(--bg)" stroke-width="2"/>`;
  const flip = turn ? MV.k(t, 1.1, 1.8) : 0, say = flip > 0.5 ? `${MV.n(a)} + ${-b}` : `${MV.n(a)} ${op} ${MV.par(b)}`;
  return o + MV.t(160, 34, say + (end ? ` = ${MV.n(r)}` : ""), { s: 23, b: 1, c: flip > 0 && flip < 1 ? MV.B : "var(--text)", o: flip > 0 && flip < 1 ? 0.35 + Math.abs(flip - 0.5) * 1.3 : 1 });
}
/* an equation as a scale: what is taken off one pan is taken off the other, then each bag gets its equal share */
function mvScale(e, t) {
  const [k, c, r] = e, x = (r - c) / k, off = MV.k(t, 1, 2.1), split = k > 1 ? MV.k(t, 3, 4) : 0, one = k > 1 ? MV.k(t, 4.4, 5.2) : MV.k(t, 2.4, 3), left = r - c, sway = Math.sin(t * 2.2) * 0.8;
  let o = `<g transform="rotate(${sway.toFixed(2)} 160 26)">${MV.line(58, 26, 262, 26, "var(--text-2)", 3)}${MV.line(82, 26, 30, 112, "var(--text-3)", 1)}${MV.line(82, 26, 134, 112, "var(--text-3)", 1)}${MV.line(238, 26, 186, 112, "var(--text-3)", 1)}${MV.line(238, 26, 290, 112, "var(--text-3)", 1)}${MV.line(22, 113, 142, 113, "var(--text-2)", 3)}${MV.line(178, 113, 298, 113, "var(--text-2)", 3)}`;
  const tint = i => ["#4A98F2", "#A688F2", "#3EC7B4"][i % 3];
  for (let i = 0; i < k; i++) { const dim = i ? 1 - one * 0.8 : 1, bx = 28 + i * 27; o += MV.box(bx, 85, 24, 26, tint(split > 0.3 || k === 1 ? i : 0), dim, 7) + `<text x="${bx + 12}" y="103" text-anchor="middle" style="font-size:15px;font-style:italic;font-weight:700;fill:#fff" opacity="${dim.toFixed(2)}">x</text>`; }
  for (let j = 0; j < c; j++) o += MV.box(28 + k * 27 + j % 2 * 14, 98 - Math.floor(j / 2) * 14 - off * 34, 12, 12, MV.B, 1 - off);
  for (let j = 0; j < r; j++) { const x0 = 203 + j % 5 * 14, y0 = 98 - Math.floor(j / 5) * 14;
    if (j >= left) { o += MV.box(x0, y0 - off * 34, 12, 12, MV.B, 1 - off); continue; }
    const g = Math.floor(j / x), q = j % x, gx = 238 + (g - (k - 1) / 2) * 34 - 13 + q % 2 * 14, gy = 98 - Math.floor(q / 2) * 14;
    o += MV.box(x0 + (gx - x0) * split, y0 + (gy - y0) * split, 12, 12, split > 0.3 || k === 1 ? tint(g) : "#9AA3B8", g ? 1 - one * 0.8 : 1); }
  const kx = k > 1 ? `${k}x` : "x", say = one > 0.6 ? `x = ${x}` : off > 0.6 ? `${kx} = ${left}` : `${kx} + ${c} = ${r}`;
  return o + `</g>${`<path d="M160 26l-7 12h14z" fill="var(--text-2)"/>`}` + MV.t(160, 146, say, { s: 22, b: 1, c: one > 0.6 ? MV.G : "var(--text)" });
}
/* the way round against the floor inside: the same rectangle, two different questions */
function mvRect(e, t) {
  const [a, b] = e, u = Math.min(27, 190 / a, 108 / b), x = 20, y = 20 + (112 - b * u) / 2, per = 2 * (a + b), p = MV.k(t, 0.6, 3.4), f = Math.max(0, Math.min(1, (t - 4) / 2.6)), tiles = Math.floor(f * a * b + 1e-6);
  let o = "";
  for (let j = 0; j < a * b; j++) { const c = j % a, q = Math.floor(j / a); o += MV.box(x + c * u + 1, y + q * u + 1, u - 2, u - 2, j < tiles ? MV.A : "rgba(255,255,255,.05)", j < tiles ? 0.75 : 1, 2); }
  o += `<rect x="${x}" y="${y}" width="${a * u}" height="${b * u}" fill="none" stroke="var(--text-3)" stroke-width="1.4"/>`;
  o += `<rect x="${x}" y="${y}" width="${a * u}" height="${b * u}" fill="none" stroke="${MV.B}" stroke-width="4" stroke-linecap="round" pathLength="100" stroke-dasharray="${(p * 100).toFixed(2)} 200" opacity="${f > 0 ? 0.45 : 1}"/>`;
  if (p > 0 && p < 1) { let d = p * per, px = x, py = y; const go = (n, dx, dy) => { const q = Math.min(d, n); px += dx * q * u; py += dy * q * u; d -= q; }; go(a, 1, 0); go(b, 0, 1); go(a, -1, 0); go(b, 0, -1); o += `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="#fff" stroke="${MV.B}" stroke-width="3"/>`; }
  o += MV.t(x + a * u / 2, y - 7, a, { s: 12, c: "var(--text-2)" }) + MV.t(x + a * u + 10, y + b * u / 2 + 4, b, { s: 12, c: "var(--text-2)" });
  o += MV.t(268, 44, "היקף", { s: 13, c: MV.B }) + MV.t(268, 68, Math.round(p * per), { s: 24, b: 1, c: p ? "var(--text)" : "var(--text-3)" });
  return o + MV.t(268, 102, "שטח", { s: 13, c: MV.A }) + MV.t(268, 126, tiles, { s: 24, b: 1, c: tiles ? "var(--text)" : "var(--text-3)" });
}
/* a point by its two numbers: first along the x axis, then up or down */
function mvPoint(e, t) {
  const [x, y] = e, u = 22, cx = 132, cy = 84, kx = MV.k(t, 0.7, 0.9 + Math.abs(x) * 0.34), t1 = 1.3 + Math.abs(x) * 0.34, ky = MV.k(t, t1, t1 + 0.2 + Math.abs(y) * 0.34);
  let o = "";
  for (let i = -5; i <= 5; i++) o += MV.line(cx + i * u, cy - 3.4 * u, cx + i * u, cy + 3.4 * u, "var(--text-3)", i ? 0.5 : 1.6, i ? 'opacity=".5"' : "");
  for (let i = -3; i <= 3; i++) o += MV.line(cx - 5.4 * u, cy - i * u, cx + 5.4 * u, cy - i * u, "var(--text-3)", i ? 0.5 : 1.6, i ? 'opacity=".5"' : "");
  const px = cx + x * u * kx, py = cy - y * u * ky, done = ky >= 1;
  o += MV.line(cx, cy, px, cy, MV.A, 4) + (ky > 0 ? MV.line(px, cy, px, py, MV.B, 4) : "") + `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="${done ? MV.G : "#fff"}" stroke="var(--bg)" stroke-width="2"/>`;
  const gx = 276; return o + MV.t(gx, 60, `<tspan style="fill:var(--text-2)">(</tspan><tspan style="fill:${kx > 0 ? MV.A : "var(--text-3)"}">${MV.n(x)}</tspan><tspan style="fill:var(--text-2)">, </tspan><tspan style="fill:${ky > 0 ? MV.B : "var(--text-3)"}">${MV.n(y)}</tspan><tspan style="fill:var(--text-2)">)</tspan>`, { s: 21, b: 1 })
    + MV.t(gx, 92, x > 0 ? "→" : x < 0 ? "←" : "·", { s: 22, c: kx > 0 ? MV.A : "var(--text-3)" }) + MV.t(gx, 118, y > 0 ? "↑" : y < 0 ? "↓" : "·", { s: 22, c: ky > 0 ? MV.B : "var(--text-3)" });
}
/* angles: the kinds as an arm opens; two that share a straight line; two that face each other */
function mvAngle(e, t) {
  const [kind, a, b] = e, cx = 160, cy = kind === "vert" ? 74 : 112, L = 100;
  if (kind === "kinds") { const d = 88 * MV.k(t, 0.4, 2.2) + 2 * MV.k(t, 2.2, 2.6) + 45 * MV.k(t, 3.8, 4.8) + 45 * MV.k(t, 5.6, 6.6), w = Math.round(d), p = MV.at(cx, cy, L, d);
    const name = w < 1 ? "" : w < 90 ? "חדה" : w === 90 ? "ישרה" : w < 180 ? "קהה" : "שטוחה", c = w === 90 || w === 180 ? MV.G : w < 90 ? MV.A : MV.B;
    return (w === 90 ? `<path d="M${cx + 16} ${cy}v-16h-16" fill="none" stroke="${c}" stroke-width="2.2"/>` : w ? MV.arc(cx, cy, 30, 0, d, c) : "") + MV.line(cx, cy, cx + L, cy, "var(--text)", 2.6) + MV.line(cx, cy, p[0], p[1], "var(--text)", 2.6) + MV.t(52, 34, w + "°", { s: 22, b: 1 }) + MV.t(52, 58, name, { s: 16, c }); }
  const d = a + (b - a) * MV.k(t, 1, 4), w = Math.round(d), p = MV.at(cx, cy, L * 0.9, d);
  if (kind === "adj") { const q = MV.at(cx, cy, 50, d / 2), z = MV.at(cx, cy, 50, (180 + d) / 2);
    return MV.arc(cx, cy, 28, 0, d, MV.A) + MV.arc(cx, cy, 28, d, 180, MV.B) + MV.line(cx - L, cy, cx + L, cy, "var(--text)", 2.6) + MV.line(cx, cy, p[0], p[1], "var(--text)", 2.6) + MV.t(q[0] + 6, q[1] + 4, w + "°", { s: 14, b: 1 }) + MV.t(z[0] - 6, z[1] + 4, 180 - w + "°", { s: 14, b: 1 })
      + MV.t(160, 144, `<tspan style="fill:${MV.A}">${w}°</tspan> + <tspan style="fill:${MV.B}">${180 - w}°</tspan> = 180°`, { s: 18, b: 1 }); }
  const s = MV.at(cx, cy, L * 0.72, d), z = MV.at(cx, cy, L * 0.72, d + 180), l = (g, v, c) => { const q = MV.at(cx, cy, 46, g); return MV.t(q[0], q[1] + 5, v + "°", { s: 14, b: 1, c }); };
  return MV.arc(cx, cy, 26, 0, d, MV.A) + MV.arc(cx, cy, 26, 180, 180 + d, MV.A) + MV.line(cx - L, cy, cx + L, cy, "var(--text)", 2.6) + MV.line(s[0], s[1], z[0], z[1], "var(--text)", 2.6) + l(d / 2, w) + l(180 + d / 2, w) + MV.t(52, 36, `${w}° = ${w}°`, { s: 17, b: 1, c: MV.A });
}
/* per cent: the whole cut in ten; one part is a tenth of it, and so many of them */
function mvPercent(e, t) {
  const [p, N] = e, w = 28, x = 20, n = p / 10, one = N / 10, f = Math.max(0, Math.min(n, (t - 2.4) / 0.45)), cut = MV.k(t, 0.8, 1.6);
  let o = MV.t(160, 24, `${p}% &nbsp;·&nbsp; ${N}`, { s: 19, b: 1 });
  for (let i = 0; i < 10; i++) { const k = Math.max(0, Math.min(1, f - i)); o += MV.box(x + i * w + cut, 48, w - 2 * cut, 40, "rgba(255,255,255,.09)", 1, 3 * cut) + (k ? MV.box(x + i * w + 1, 48 + 40 * (1 - k), w - 2, 40 * k, MV.A, 0.85) : "") + (cut > 0.5 && (i === 0 || i < f) ? MV.t(x + i * w + w / 2, 73, one, { s: 12.5, b: 1 }) : ""); }
  o += cut > 0.5 ? MV.t(x + w / 2, 106, "10%", { s: 12, c: "var(--text-2)" }) : "";
  return o + (f >= n ? MV.t(160, 136, `${n} · ${one} = <tspan style="fill:${MV.G}">${n * one}</tspan>`, { s: 21, b: 1 }) : cut > 0.5 ? MV.t(160, 136, `${N} : 10 = ${one}`, { s: 18, c: "var(--text-2)" }) : "");
}
/* a ratio: so many equal parts in all, what one is worth, and each side takes its own */
function mvRatio(e, t) {
  const [m, n, T] = e, k = m + n, one = T / k, w = Math.min(48, 280 / k), x = 160 - k * w / 2, inn = Math.max(0, Math.min(k, (t - 1.8) / 0.4)), end = MV.k(t, 2.2 + k * 0.4, 2.8 + k * 0.4);
  let o = MV.t(160, 24, `<tspan style="fill:${MV.A}">${m}</tspan> : <tspan style="fill:${MV.B}">${n}</tspan>`, { s: 21, b: 1 }) + MV.t(286, 24, T, { s: 18, c: "var(--text-2)" });
  for (let i = 0; i < k; i++) { const gap = (i < m ? -1 : 1) * 7 * end; o += MV.box(x + i * w + 1.5 + gap, 46, w - 3, 38, i < m ? MV.A : MV.B, 0.35 + 0.55 * MV.k(inn, i, i + 1), 5) + (inn >= i + 0.6 ? MV.t(x + i * w + w / 2 + gap, 71, one, { s: 15, b: 1 }) : ""); }
  return o + (end > 0.4 ? MV.t(x + m * w / 2 - 7, 108, m * one, { s: 20, b: 1, c: MV.A, o: end }) + MV.t(x + (m + n / 2) * w + 7, 108, n * one, { s: 20, b: 1, c: MV.B, o: end }) : "") + (t > 0.8 ? MV.t(160, 140, `${T} : ${k} = ${one}`, { s: 18, c: "var(--text-2)" }) : "");
}
/* the distributive law: one floor, cut into two that are easy to count */
function mvParts(e, t) {
  const [k, a, b] = e, u = Math.min(15, 250 / (a + b)), h = Math.min(62, k * u * 1.15), x = 160 - (a + b) * u / 2, y = 44, cut = MV.k(t, 1, 1.9), g = 8 * cut, s1 = t > 2.5, s2 = t > 3.5, end = t > 4.6;
  return MV.t(160, 24, `${k} · ${a + b}`, { s: 21, b: 1 }) + MV.box(x - g, y, a * u, h, MV.A, 0.32 + (s1 ? 0.4 : 0)) + MV.box(x + a * u + g, y, b * u, h, cut > 0.05 ? MV.B : MV.A, 0.32 + (s2 ? 0.4 : 0))
    + MV.t(x - g - 12, y + h / 2 + 5, k, { s: 14, c: "var(--text-2)" }) + (cut > 0.5 ? MV.t(x - g + a * u / 2, y + h + 17, a, { s: 14, c: MV.A, b: 1 }) + MV.t(x + a * u + g + b * u / 2, y + h + 17, b, { s: 14, c: MV.B, b: 1 }) : "")
    + (s1 ? MV.t(x - g + a * u / 2, y + h / 2 + 6, k * a, { s: 17, b: 1 }) : "") + (s2 ? MV.t(x + a * u + g + b * u / 2, y + h / 2 + 6, k * b, { s: 17, b: 1 }) : "")
    + (end ? MV.t(160, 146, `${k * a} + ${k * b} = <tspan style="fill:${MV.G}">${k * (a + b)}</tspan>`, { s: 20, b: 1 }) : "");
}
/* a line's slope: how far across, how far up, the second by the first */
function mvSlope(e, t) {
  const [x1, y1, x2, y2] = e, u = 18, cx = 104, cy = 92, X = v => cx + v * u, Y = v => cy - v * u, run = MV.k(t, 1.2, 2.4), rise = MV.k(t, 2.8, 4), m = (y2 - y1) / (x2 - x1), dx = x2 - x1, dy = y2 - y1, g = (a, b) => b ? g(b, a % b) : Math.abs(a), q = g(dy, dx) || 1;
  let o = ""; for (let i = -5; i <= 5; i++) o += MV.line(X(i), Y(4.4), X(i), Y(-2.6), "var(--text-3)", i ? 0.5 : 1.5, i ? 'opacity=".45"' : ""); for (let i = -2; i <= 4; i++) o += MV.line(X(-5.3), Y(i), X(5.3), Y(i), "var(--text-3)", i ? 0.5 : 1.5, i ? 'opacity=".45"' : "");
  const far = [-5.3, 5.3].map(v => [v, y1 + m * (v - x1)]).map(([v, w]) => { const c = Math.max(-2.6, Math.min(4.4, w)); return [c === w ? v : x1 + (c - y1) / m, c]; });
  o += MV.line(X(far[0][0]), Y(far[0][1]), X(far[1][0]), Y(far[1][1]), "var(--text)", 2.2) + MV.line(X(x1), Y(y1), X(x1 + dx * run), Y(y1), MV.A, 4) + (rise > 0 ? MV.line(X(x2), Y(y1), X(x2), Y(y1 + dy * rise), MV.B, 4) : "");
  o += [[x1, y1], [x2, y2]].map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="#fff" stroke="var(--bg)" stroke-width="2"/>`).join("");
  const val = q === Math.abs(dx) ? MV.n(dy / dx) : `${MV.n(dy / q * Math.sign(dx))}/${Math.abs(dx / q)}`;
  return o + (run > 0.9 ? MV.t(262, 98, MV.n(dx), { s: 22, b: 1, c: MV.A }) + MV.line(240, 74, 284, 74, "var(--text-2)", 2) : "") + (rise > 0.9 ? MV.t(262, 62, MV.n(dy), { s: 22, b: 1, c: MV.B }) : "") + (t > 4.6 ? MV.t(262, 134, `= ${val}`, { s: 21, b: 1, c: MV.G }) : "") + MV.t(262, 32, "m", { s: 17, c: "var(--text-2)" });
}
const MOVES = {
  "g7-math": {
    "מספרים מכוונים": { draw: mvLine, h: 136, secs: 5.4, ex: [[-7, "+", 12], [4, "−", 9], [6, "−", -5], [-3, "+", -4], [5, "+", -8], [-6, "−", -9]] },
    "משוואות": { draw: mvScale, h: 156, secs: 5.6, ex: [[1, 4, 9], [2, 3, 11], [3, 2, 14], [2, 5, 13]] },
    "היקף ושטח": { draw: mvRect, h: 152, secs: 7, ex: [[6, 4], [5, 3], [7, 2]] },
    "מערכת צירים": { draw: mvPoint, h: 168, secs: 5, ex: [[3, 2], [-4, 1], [2, -3], [-3, -2], [0, 3], [-4, 0]] },
    "זוויות": { draw: mvAngle, h: 152, secs: 7, ex: [["kinds"], ["adj", 40, 125], ["vert", 35, 110]] },
    "אחוזים": { draw: mvPercent, h: 148, secs: 5.6, ex: [[30, 80], [20, 150], [60, 50]] },
    "יחס ופרופורציה": { draw: mvRatio, h: 150, secs: 5.4, ex: [[3, 2, 40], [1, 3, 24], [4, 3, 56]] },
    "חוק הפילוג": { draw: mvParts, h: 154, secs: 5.2, ex: [[4, 10, 3], [6, 10, 2], [3, 20, 4]] }
  },
  "g10-math": {
    "שיפוע": { draw: mvSlope, h: 150, secs: 5, ex: [[-2, -1, 2, 3], [-3, 3, 1, 1], [-1, -2, 1, 4]] },
    "משוואת הישר": { draw: mvSlope, h: 150, secs: 5, ex: [[0, 1, 2, 4], [0, 3, 3, -1]] }
  }
};
const moveOf = (pool, topic) => (MOVES[pool] || {})[topic] || null;
const moveBox = (pool, topic) => moveOf(pool, topic) ? `<figure class="qfig move" data-act="moveNext" data-pool="${esc(pool)}" data-t="${esc(topic)}" role="button" tabindex="0" aria-label="הדגמה של ${esc(topic)}. נגיעה מראה עוד דוגמה"><svg viewBox="0 0 320 ${moveOf(pool, topic).h}" aria-hidden="true"></svg><span class="mvdots" aria-hidden="true">${moveOf(pool, topic).ex.map(() => "<i></i>").join("")}</span></figure>` : "";
/* plays every moving idea on the screen: an example, a rest on its last picture, the next */
function movePlay(root) {
  $$(".move", root || document).forEach(box => {
    if (box.mv) return;
    const M = moveOf(box.dataset.pool, box.dataset.t), svg = $("svg", box), dots = $$(".mvdots i", box), HOLD = 2.4;
    if (!M) return;
    const S = box.mv = { i: mod(dayIndex(TODAY), M.ex.length), t0: performance.now() };
    const put = t => { svg.innerHTML = M.draw(M.ex[S.i], t); };
    const mark = () => dots.forEach((d, k) => d.classList.toggle("on", k === S.i));
    S.next = () => { S.i = (S.i + 1) % M.ex.length; S.t0 = performance.now(); mark(); if (REDUCED) put(M.secs + 9); };
    mark();
    if (REDUCED) { put(M.secs + 9); return; }
    let last = 0;
    requestAnimationFrame(function f(now) {
      if (!box.isConnected) return;
      requestAnimationFrame(f);
      if (document.hidden || now - last < 30) return;
      last = now; const t = (now - S.t0) / 1000;
      if (t > M.secs + HOLD) S.next(); else if (t <= M.secs + 0.1) put(Math.max(0, t));
    });
  });
}
/* the idea of a topic over whatever is on the screen: from a question answered wrong, or from her map */
const hasIdea = (pool, topic) => !!moveOf(pool, topic) || !!(LESSONS[pool] || {})[topic];
function ideaOpen(pool, topic) {
  if (!hasIdea(pool, topic) || $(".formbg")) return;
  const lines = (LESSONS[pool] || {})[topic], el = document.createElement("div");
  el.className = "sheet-bg formbg"; el.dataset.act = "closeFormulas";
  el.innerHTML = `<div class="sheet idsheet" role="dialog" aria-modal="true" aria-label="${esc(topic)}"><h3>${esc(topic)}</h3>${moveBox(pool, topic)}
    ${lines ? `<ul class="idea">${lines.map(t => `<li>${fmt(t)}</li>`).join("")}</ul>` : ""}
    <button type="button" class="btn btn-primary wide" data-act="formulasDone">הבנתי</button></div>`;
  document.body.appendChild(el); movePlay(el);
}
const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.8"/><path d="M10.2 8.8l5 3.2-5 3.2z" fill="currentColor"/></svg>';
const BULB_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 17.2h6M10 20.2h4M8.6 14.4a5.8 5.8 0 1 1 6.8 0c-.5.4-.7 1-.7 1.6v1.2H9.3V16c0-.6-.2-1.2-.7-1.6z"/></svg>';   // an idea in words only

/* ---------- after an exam, and over time (2026-11-26) ----------
 * The eldest did 35 extra questions in the two days before her English exam and none in the weeks without one: an
 * exam is what makes practice worth doing, and nothing afterwards said what it gave. An exam that has passed asks
 * for its grade on her home screen (hers to give or not; Dad can enter it too), and Dad's all-time tab sets each
 * grade beside what she did in the exam's subject in the week before it, with every girl's weeks as a chart. The
 * Sheet works these out from all its rows (state's `exams` and `trend`, api 6); the demo and Dad's test profile
 * from the rows the phone holds. */
const canGrade = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 6;
/* Three exams above 85 are a token (Avsha, 2026-11-26: "3 exams above 85 grants a token, each will need to add an
 * image of the graded test, not only enter the grade"). She adds a photo of the graded exam to the grade; it waits
 * for Dad's yes (it is his 100 shekels), and a grade he enters himself is a yes at once. Every third such exam is a
 * token, granted by the script (examTokens_, reason "exams N"), and all of us see it once (starCheck). "Above 85"
 * is taken as it is written: 86 and up. */
const EXAMTOK = { min: 85, n: 3 };
const canProve = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 8;
const counts = e => hasGrade(e) && +e.grade > EXAMTOK.min && e.yes === "yes";
function examCount(pid) {
  if (LIVE && !SANDBOX && FAM.examTok) return +FAM.examTok[pid] || 0;
  return pastExams().filter(e => e.p === pid && counts(e)).length;
}
/* Where a grade stands for the token, as a chip (nothing for a grade of 85 or less that is settled). */
function examChip(e) {
  if (!hasGrade(e) || !canProve()) return "";
  if (e.yes === "no") return `<span class="chip warn">לא אושר</span>`;
  if (e.yes === "yes") return +e.grade > EXAMTOK.min ? `<span class="chip good">נספר לאסימון</span>` : "";
  if (+e.grade <= EXAMTOK.min) return "";
  return e.f ? `<span class="chip">מחכה לאישור של אבא</span>` : `<span class="chip warn">בלי צילום: לא נספר</span>`;
}
const examDots = pid => { const n = examCount(pid) % EXAMTOK.n; return `<span class="path" role="img" aria-label="${n} מתוך ${EXAMTOK.n} מבחנים לאסימון">${Array.from({ length: EXAMTOK.n }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`; };
/* A grade that would count for the token and has no word of Dad's yet. */
const waitsYes = e => hasGrade(e) && +e.grade > EXAMTOK.min && !e.yes;
const driveFile = id => `https://drive.google.com/file/d/${encodeURIComponent(id)}/view`;
const hasGrade = t => t.grade !== "" && t.grade != null;
function pastExams() {
  if (LIVE && !SANDBOX) return FAM.exams || [];
  const all = rows();
  return (SANDBOX ? L.sand.tests : L.tests).filter(t => t.date < TODAY).sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0).map(t => {
    const lo = addDays(t.date, -7), mine = all.filter(r => r.p === t.p && r.d >= lo && r.d < t.date && subjOf(r.pool) === t.subj);
    return { p: t.p, date: t.date, subj: t.subj, note: t.note || "", grade: t.grade == null ? "" : t.grade, n: mine.length, ok: mine.filter(r => r.ok).length, extra: mine.filter(r => r.r >= 2).length,
             f: t.f || "", yes: t.yes || "" };
  });
}
/* Her exams of the last 30 days with no grade yet, unless she put the question off (for four days). */
const GRADE = { days: 30, later: 4 };
function gradeDue(p) {
  if (!canGrade()) return [];
  const later = L.gradeLater || {};
  return pastExams().filter(t => t.p === p.id && !hasGrade(t) && daysBetween(t.date, TODAY) <= GRADE.days && !(later[luckId(t)] > TODAY));
}
let GR = null;   // the photo she is adding to a grade
function gradeSheet(pid, date, subj) {
  const t = pastExams().find(x => x.p === pid && x.date === date && x.subj === subj), dad = view === "parent";
  if (GR && GR.url) URL.revokeObjectURL(GR.url);
  GR = { file: null, url: "" };
  const data = `data-p="${esc(pid)}" data-date="${esc(date)}" data-subj="${esc(subj)}"`;
  sheet(`<h3>הציון במבחן ב${esc(SUBJ[subj] || subj)}</h3><p class="small muted">${dateHe(date)}${dad ? ` · ${esc(profile(pid).name)}` : ""}. מספר בין 0 ל־100.${dad ? "" : " אבא יראה אותו, ליד מה שתרגלת לפני המבחן."}</p>
    <div class="field"><label for="gval">ציון</label><input id="gval" type="number" inputmode="numeric" min="0" max="100" dir="ltr" value="${t && hasGrade(t) ? +t.grade : ""}"></div>
    ${canProve() && !dad ? `<div class="field"><label>צילום של המבחן הבדוק</label>
      <input type="file" id="gradeFile" accept="image/*" hidden>
      <button type="button" class="btn btn-ghost wide" data-act="gradePick">${ICON.cam.replace("<svg", '<svg width="18" height="18"')} ${t && t.f ? "להחליף את הצילום" : "לצרף צילום"}</button>
      <div class="pthumbs" id="gthumb"></div>
      <span class="small faint">${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min} שווים אסימון. מבחן נספר כשיש צילום שלו ואבא אישר${t && t.f ? " (כבר יש צילום)" : ""}.</span></div>` : ""}
    ${canProve() && dad ? `<p class="small faint">ציון שאתה מזין נספר מיד לאסימון של ${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}, בלי צילום.</p>` : ""}
    <button type="button" class="btn btn-primary wide" data-act="gradeSave" id="gradeSave" ${data}>שמירה</button>
    ${t && hasGrade(t) ? `<button type="button" class="link" style="align-self:center" data-act="gradeSave" data-clear="1" ${data}>למחוק את הציון</button>` : ""}`);
}
/* Dad's Today: the grades that wait for his yes, each with its photo (in his Drive). */
function gradesCard() {
  if (!canProve()) return "";
  const wait = pastExams().filter(e => waitsYes(e) && profile(e.p));
  if (!wait.length) return "";
  return `<section class="glass pad stack"><div class="row"><b class="plabel">ציונים לאישור</b><span class="small muted">${EXAMTOK.n} מעל ${EXAMTOK.min} = אסימון</span></div>
    ${wait.map(gradeRow).join("")}
    <p class="small faint">מבחן נספר לאסימון רק אחרי ה״כן״ שלך. ציון שאתה מזין בעצמך נספר מיד.</p></section>`;
}
function gradeRow(e) {
  const p = profile(e.p), data = `data-p="${esc(e.p)}" data-date="${esc(e.date)}" data-subj="${esc(e.subj)}"`;
  return `<div class="markrow"><div class="row"><span><span class="nm">${dot(p)}<b>${esc(p.name)}</b></span> <span class="small muted">${esc(SUBJ[e.subj] || e.subj)} · ${+e.date.slice(8)}.${+e.date.slice(5, 7)}</span></span><b class="big num">${+e.grade}</b></div>
    <div class="markacts">${e.f ? (LIVE ? `<a class="btn btn-ghost btn-sm" href="${driveFile(e.f)}" target="_blank" rel="noopener">הצילום</a>` : `<span class="chip">יש צילום</span>`) : `<span class="chip warn">בלי צילום</span>`}
      <button type="button" class="btn btn-ghost btn-sm" data-act="gradeOk" data-yes="1" ${data}>לאשר</button>
      <button type="button" class="btn btn-ghost btn-sm" data-act="gradeOk" data-yes="" ${data}>לא לאשר</button></div></div>`;
}
/* The demo's own count: every third exam above 85 with a yes is a token, as the script grants it. */
function demoExamTokens(pid) {
  const due = Math.floor(examCount(pid) / EXAMTOK.n);
  let given = (L.demoLog || []).filter(t => t.p === pid && /^exams /.test(t.reason)).length;
  for (; given < due; given++) { FAM.tokens[pid] = (+FAM.tokens[pid] || 0) + 1; L.demoTokens = FAM.tokens; L.demoLog = (L.demoLog || []).concat({ d: TODAY, p: pid, change: 1, reason: "exams " + (given + 1) * EXAMTOK.n }); }
  save();
}
/* Each girl's weeks, the oldest first: { w (its Sunday), n and ok (the daily questions), days, extra }. */
function trendOf(pid) {
  if (LIVE && !SANDBOX && FAM.trend) return FAM.trend[pid] || [];
  const by = {};
  rows().forEach(r => {
    if (r.p !== pid) return;
    const w = weekStart(r.d), e = by[w] || (by[w] = { w, n: 0, ok: 0, extra: 0, day: {} });
    if (r.r >= 2) { e.extra++; return; }
    if (r.r) return;
    e.n++; if (r.ok) e.ok++; e.day[r.d] = (e.day[r.d] || 0) + 1;
  });
  return Object.keys(by).sort().map(w => ({ w, n: by[w].n, ok: by[w].ok, days: Object.values(by[w].day).filter(n => n >= 5).length, extra: by[w].extra }));
}
/* The weeks as a chart: one line a girl, in her colour, her share of right answers week by week (a week with fewer
 * than five answers leaves a gap). The last twelve weeks. */
function trendChart(profs) {
  const data = profs.map(p => [p, trendOf(p.id)]), weeks = [...new Set(data.flatMap(([, t]) => t.map(x => x.w)))].sort().slice(-12);
  if (!weeks.length) return `<p class="small muted">עוד אין מספיק ימים בשביל מגמה.</p>`;
  const W = 320, H = 150, L0 = 30, R0 = 10, T0p = 10, B0 = 24, lo = 40, hi = 100;
  const x = i => weeks.length === 1 ? (L0 + W - R0) / 2 : L0 + 12 + (W - L0 - R0 - 12) * i / (weeks.length - 1);
  const y = v => T0p + (H - T0p - B0) * (1 - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo));
  const grid = [60, 80, 100].map(v => `<line x1="${L0}" x2="${W - R0}" y1="${y(v)}" y2="${y(v)}" class="tg"/><text x="${L0 - 5}" y="${y(v) + 3.5}" text-anchor="end" class="tt">${v}%</text>`).join("");
  const lab = [...new Set([0, Math.floor((weeks.length - 1) / 2), weeks.length - 1])].map(i => `<text x="${x(i)}" y="${H - 6}" text-anchor="middle" class="tt">${+weeks[i].slice(8)}.${+weeks[i].slice(5, 7)}</text>`).join("");
  const lines = data.map(([p, t], gi) => {
    const c = AURAS[auraOf(p)].c[0], dash = trendDash(profs, gi), pts = weeks.map((w, i) => { const e = t.find(z => z.w === w); return e && e.n >= 5 ? [x(i), y(e.ok / e.n * 100)] : null; });
    let d = "", pen = false;
    pts.forEach(pt => { if (!pt) { pen = false; return; } d += `${pen ? "L" : "M"}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`; pen = true; });
    const last = pts.filter(Boolean).pop();
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ""}/>${pts.filter(Boolean).map(pt => `<circle cx="${pt[0].toFixed(1)}" cy="${pt[1].toFixed(1)}" r="${pt === last ? 4 : 2.8}" fill="${c}"${pt === last ? ' stroke="#fff" stroke-width="1.2"' : ""}/>`).join("")}`;
  }).join("");
  return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="דיוק לפי שבוע" dir="ltr">${grid}${lab}${lines}</svg>`;
}
/* Two girls in the same colours: the later one's line is dashed, the third's dotted, and the legend shows which. */
const trendDash = (profs, i) => ["", "7 5", "2 5"][profs.slice(0, i).filter(q => auraOf(q) === auraOf(profs[i])).length] || "";
const trendKey = profs => profs.map((p, i) => `<span class="nm"><svg width="26" height="8" viewBox="0 0 26 8" aria-hidden="true"><path d="M2 4H24" stroke="${AURAS[auraOf(p)].c[0]}" stroke-width="2.6" stroke-linecap="round"${trendDash(profs, i) ? ` stroke-dasharray="${trendDash(profs, i)}"` : ""}/></svg>${esc(p.name)}</span>`).join("");
const weekHe = w => `${+w.slice(8)}.${+w.slice(5, 7)}`;
/* One girl over time: her weeks as a table, and her exams with the week before each and its grade. */
function overTime(p, dad, noExams) {   // noExams: her own screen, whose exams are in the class tab
  const t = trendOf(p.id).slice(-8).reverse(), ex = pastExams().filter(e => e.p === p.id).slice(0, 8);
  const wk = t.map(e => `<tr><td class="num">${weekHe(e.w)}</td><td class="num">${e.days}</td><td class="num" dir="ltr" style="text-align:end">${e.n ? Math.round(e.ok / e.n * 100) + "%" : "—"}</td><td class="num">${e.extra || "—"}</td></tr>`);
  const er = ex.map(e => `<tr><td class="num"><b>${+e.date.slice(8)}.${+e.date.slice(5, 7)}</b><br><span class="small">${esc(SUBJ[e.subj] || e.subj)}</span></td>
    <td style="white-space:normal" class="small">${e.n ? `${e.n} שאלות במקצוע, ${e.ok} נכונות${e.extra ? `<br><span class="muted">מהן ${e.extra} בתרגול ובחיזוק</span>` : ""}` : `<span class="faint">בלי שאלות במקצוע</span>`}</td>
    <td>${hasGrade(e) ? `<b class="big num">${+e.grade}</b>` : `<span class="faint">—</span>`}${examChip(e) ? `<br>${examChip(e)}` : ""}${canGrade() ? `<br><button type="button" class="link" style="min-height:0;font-size:13px" data-act="gradeOpen" data-p="${esc(e.p)}" data-date="${esc(e.date)}" data-subj="${esc(e.subj)}">${hasGrade(e) ? "לתקן" : "להזין"}</button>` : ""}</td></tr>`);
  return `${wk.length ? table(["שבוע מ־", "ימים", "דיוק", "תרגול וחיזוק"], wk) : `<p class="small muted">עוד אין שבועות.</p>`}
    ${noExams ? "" : er.length ? `<span class="eyebrow" style="margin-top:6px">Exams</span>${table(["מבחן", "בשבוע שלפניו", "ציון"], er)}` : dad ? `<p class="small faint">כשמבחן שברשימה עובר, הוא מופיע כאן עם מה שהיא עשתה בשבוע שלפניו ועם הציון.</p>` : ""}`;
}

/* ---------- a page from her notebook (Avsha, 2026-11-26) ----------
 * The questions follow what her class has reached only as fast as someone sends Claude the notebooks. Now she
 * photographs a page or a worksheet herself: the app shrinks the photo and the script saves it in a folder of Dad's
 * Drive, with a row in the Pages tab. When Avsha says "there are new notebook pages", Claude reads the waiting rows
 * and photos, writes the questions, and lists each page's file in data/pages.json ({ "<file id>": { "n": 12 } }, or
 * { "skip": "why" }). The first phone to see a waiting page listed there tells the script (syncPages), which marks
 * the row: the questions and the mark arrive together, and Claude writes nothing into the Sheet.
 * A page that became questions earns `page` points, the first two of each calendar week. Needs api 7. */
const PAGE = { max: 1500000, side: 1800, send: 8, week: 2 };
let PAGES_DONE = {}, PAGES_READY = Promise.resolve();
const canPage = () => !!SANDBOX || !LIVE || (FAM.api | 0) >= 7;   // Dad's test profile keeps its pages on his phone, as the demo does
const pages = () => !FAM ? [] : SANDBOX ? (L.sand.pages || []) : LIVE ? (FAM.pages || []) : (L.pages || []);
function pagesCounted(pid) {
  const per = {};
  return pages().filter(x => x.p === pid && x.st === "done" && x.done)
    .sort((a, b) => a.done < b.done ? -1 : a.done > b.done ? 1 : a.i - b.i)
    .filter(x => { const w = weekStart(x.done); per[w] = (per[w] || 0) + 1; return per[w] <= PAGE.week; });
}
/* A photo as it is sent: its longer side 1800 px at most, a JPEG, small enough for one request. */
function fitPage(file) {
  return new Promise((done, fail) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let side = PAGE.side, q = 0.8, out = "";
      for (let k = 0; k < 6; k++) {
        const z = Math.min(1, side / Math.max(img.width, img.height)), cv = document.createElement("canvas");
        cv.width = Math.max(1, Math.round(img.width * z)); cv.height = Math.max(1, Math.round(img.height * z));
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        out = cv.toDataURL("image/jpeg", q);
        if (out.length <= PAGE.max) break;
        side *= 0.82; q = Math.max(0.6, q - 0.05);
      }
      if (out.length <= PAGE.max && /^data:image\/jpeg;base64,/.test(out)) done(out); else fail(new Error("too big"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error("unreadable")); };
    img.src = url;
  });
}
/* ---------- one camera button (Avsha, 2026-12-31) ----------
 * The eldest sent her father the list of an exam's topics by message: "unfortunately she still prefers to message me instead
 * of sharing it on aura which makes me wonder if we need to rethink aura's sharing features". In the class tab's first
 * month one notebook page came, while she had photographed five graded exams, which count for a token: the upload was
 * never what stopped her. A photo asked for a kind, a subject and a note, and a coming exam took no picture. So now: a tap
 * opens the camera, and nothing is asked (api 19; Claude finds what it is); an exam that is coming takes a picture; and
 * what she sends her father counts as shared: he passes it on in her name (`by`), and she is shown what it became.
 * pickPhotos opens the phone's own chooser, and only from inside a tap. */
const canPlain = () => !!SANDBOX || !LIVE || (FAM.api | 0) >= 19;   // an older script refuses a photo with no subject: then the sheet asks it
const isPhoto = f => !f.type || /^image\//.test(f.type);
/* While the phone's own camera or gallery is open nothing of ours is in `layer`: PICK says so, and the popups of an
 * opening wait (HELD), or the photo's sheet would take the place of one already counted as seen. gone: when she closed
 * the chooser with nothing chosen. */
let PICK = null, HELD = false;
function pickPhotos(then, gone) {
  let el = $("#snapFile");
  if (!el) { el = document.createElement("input"); el.type = "file"; el.id = "snapFile"; el.accept = "image/*"; el.hidden = true; el.multiple = true; document.body.appendChild(el);
    el.addEventListener("cancel", () => { const g = PICK && PICK.gone; PICK = null; if (g) g(); else if (HELD) openPopups(); }); }
  el.value = ""; PICK = { then, gone }; el.click();
}
let PG = null;   // what is about to be sent: { files, busy, p (whose it is; "" until Dad says), dad, exam }
const thumbsHTML = (files, more) => files.map((f, i) => `<span class="pthumb"><img src="${f.url}" alt=""><button type="button" class="x" data-act="pageDrop" data-i="${i}" aria-label="הסרה">${ICON.close.replace("<svg", '<svg width="14" height="14"')}</button></span>`).join("")
  + (more ? `<button type="button" class="pthumb pmoreph" data-act="pageMore" aria-label="להוסיף תמונה">${ICON.plus}</button>` : "");
/* room: how many more fit; what does not is said, not dropped in silence. rid: this photo's own number, so that one sent
 * again after its answer was lost on the way is kept once (api 19). */
const asFiles = (list, room = PAGE.send) => { const ok = [...list].filter(isPhoto);
  if (ok.length > room) toast(`${PAGE.send} תמונות בפעם. את השאר אפשר לשלוח אחר כך.`);
  return ok.slice(0, Math.max(0, room)).map(file => ({ file, url: URL.createObjectURL(file), rid: Date.now().toString(36) + Math.random().toString(36).slice(2, 8) })); };
/* o: { dad, p, exam }. Dad's: whose picture it is, three faces. Hers: only the pictures and the button. */
function snapSheet(o, list) {
  const files = asFiles(list || []);
  if (!files.length || !FAM || !FAM.profiles.length) return;
  const dad = !!o.dad, ex = o.exam || null;
  if (!dad && !me()) return;
  PG = { files, busy: false, p: o.p || (dad ? "" : me().id), dad, exam: ex };
  const asks = !canPlain() && !ex, subs = !asks ? [] : dad ? [...new Set(FAM.profiles.flatMap(subjectsOf))] : subjectsOf(me());
  sheet(`<h3>${ex ? `הנושאים למבחן ב${esc(SUBJ[ex.subj] || ex.subj)}` : dad ? "תמונה שקיבלת" : "מהכיתה"}</h3>
    ${dad && !ex ? `<div class="whoface" id="pwho" role="group" aria-label="ממי התמונה?">${FAM.profiles.map(q => `<button type="button" data-act="passWho" data-id="${esc(q.id)}" aria-pressed="${q.id === PG.p}">${avatar(q)}<span>${esc(q.name)}</span></button>`).join("")}</div>` : ""}
    <div class="pthumbs big" id="pthumbs"></div>
    ${asks ? `<div class="field"><label>מקצוע</label><div class="seg-pick" id="psub">${subs.map((x, i) => `<button type="button" data-act="pagePickSub" data-k="${x}" aria-pressed="${i === 0}">${SUBJ[x]}</button>`).join("")}</div></div>` : ""}
    ${ex ? "" : `<div class="field"><input id="pnote" maxlength="80" aria-label="משהו שכדאי לדעת (לא חובה)" placeholder="משהו שכדאי לדעת? (לא חובה)"></div>`}
    <button type="button" class="btn ${dad ? "btn-primary" : "btn-aura"} wide" data-act="pageSend" id="pageSend">שליחה</button>
    ${dad ? "" : `<p class="small faint">רואים את זה רק אבא ומי שכותב איתו את השאלות.</p>`}`);
  pageThumbs();
}
function pageThumbs() {
  const box = $("#pthumbs"), go = $("#pageSend");
  if (!box || !PG) return;
  box.innerHTML = thumbsHTML(PG.files, PG.files.length < PAGE.send);
  go.disabled = !PG.files.length; go.textContent = PG.files.length > 1 ? `שליחה של ${PG.files.length}` : "שליחה";
}
function pageAdd(list) {
  if (!PG || PG.busy) return;
  PG.files.push(...asFiles(list, PAGE.send - PG.files.length)); pageThumbs();
}
/* Sends the pictures one after the other; say(i, n) tells how far it is. Gives back { left, bad }: those that did not go,
 * and how many of them are no picture this phone can open (the others go on without them; with no connection it stops).
 * The last answer brings the Sheet as it now is (api 12). */
async function sendPhotos(files, x, say) {
  const all = files.slice(), left = []; let sent = 0, bad = 0, fresh = false, off = false;
  for (const f of all) {
    if (off) { left.push(f); continue; }
    if (say) say(sent + bad, all.length);
    let data;
    try { data = await fitPage(f.file); } catch (err) { left.push(f); bad++; continue; }
    try {
      const asked = Date.now();
      if (LIVE && !SANDBOX) {
        const j = await api("page", Object.assign({ p: x.p, subj: x.subj, note: x.note, data, rid: f.rid }, x.dad ? { by: "dad" } : {}, f === all[all.length - 1] ? { back: "state" } : {}), 90000);
        fresh = !!j.state; if (j.state) takeState(j.state, asked);
      } else { const kept = SANDBOX ? (L.sand.pages = L.sand.pages || []) : (L.pages = L.pages || []); kept.push({ i: kept.length, p: x.p, d: TODAY, subj: x.subj, note: x.note, f: "", st: "", n: 0, why: "", done: "", by: x.dad ? "dad" : "" }); save(); }
      URL.revokeObjectURL(f.url); sent++;
    } catch (err) { left.push(f); off = true; }
  }
  if (sent && LIVE && !SANDBOX && !fresh) { try { await refresh(); } catch (err) { /* the next opening shows them */ } }
  return { left, bad };
}
const notSent = (r, dad) => r.bad === r.left.length ? `${r.bad > 1 ? "יש תמונות שלא נפתחות" : "התמונה לא נפתחת"} כאן. צילום מסך שלה יעבוד.` : `${r.left.length > 1 ? `${r.left.length} לא עברו` : "לא עבר"}. ${dad ? "אפשר לנסות שוב" : "נסי שוב"} כשיש אינטרנט טוב.`;
async function pageSend() {
  if (!PG || PG.busy || !PG.files.length) return;
  if (!PG.p) { if (!nope($("#pwho"))) toast("ממי התמונה?"); return; }   // the faces shake: whose is it?
  const X = PG, p = profile(X.p), go = $("#pageSend"), n = X.files.length, chip = $("#psub [aria-pressed=true]"), said = $("#pnote") ? $("#pnote").value.trim() : "";
  const subj = X.exam ? X.exam.subj : chip ? chip.dataset.k : "", note = X.exam ? examTag(X.exam) : said;
  X.busy = true; busy(go, true);
  const r = await sendPhotos(X.files, { p: p.id, subj, note, dad: X.dad }, (i, all) => { if (all > 1) go.textContent = `${i + 1} / ${all}`; });
  const here = go.isConnected, went = n - r.left.length, thanks = went > 1 ? `${went} צילומים נשלחו. תודה!` : "נשלח. תודה!";   // here: its sheet is still open; closed meanwhile, whatever is on the screen now stays
  X.files = r.left; X.busy = false; busy(go, false);
  if (r.left.length) { if (here && PG === X) pageThumbs(); toast(notSent(r, X.dad)); if (went && !X.dad) petCredit(p); return; }
  if (PG === X) PG = null;
  if (X.dad) { if (here) show("parent"); else repaint(); toast(`נכנס על שם ${p.name}. היא תראה את זה באפליקציה שלה.`); return; }
  const grew = petCredit(p);   // what she sent is growth for her creature
  if (here) { show("share"); arrived(X.exam ? examEl(p.id, X.exam.date, X.exam.subj) : $(".pgrow", app)); }   // its row arrives in a glow; the thanks, and what it gave, in words
  else repaint();
  sharedToast(p, thanks, grew);
  if (HELD) setTimeout(openPopups, 2600);   // what the camera kept waiting
}
/* A picture handed to the installed app by another app's share button (an Android: his phone, the art twin's; an iPhone
 * gives a web app none). sw.js keeps it aside and opens the app with ?shared. */
async function sharedIn() {
  if (!/[?&]shared=/.test(location.search) || !window.caches) return;
  history.replaceState(null, "", location.pathname + location.search.replace(/([?&])shared=[^&]*&?/, "$1").replace(/[?&]$/, ""));
  try {
    const c = await caches.open("fq-shared"), files = [];
    for (const k of await c.keys()) { const r = await c.match(k), b = await r.blob(); if (Date.now() - (+r.headers.get("x-at") || 0) < 3600000) files.push(new File([b], "shared.jpg", { type: b.type || "image/jpeg" })); await c.delete(k); }
    if (files.length) snapSheet({ dad: L.parent || !me() }, files);
  } catch (e) { /* nothing was handed over */ }
}
/* What became of the pages (data/pages.json on the site), and telling the script of any that waits in the Sheet. */
async function loadPagesDone() {
  if (!LIVE) return;   // the demo marks nothing, and a preview opened as a file cannot fetch
  try { const r = await fetch(new URL("data/pages.json", location.href).href, { cache: "no-cache" }); if (r.ok) PAGES_DONE = (await r.json()) || {}; } catch (e) { /* the next opening */ }
}
/* What a photo is now, by the Sheet's row and by data/pages.json, which a phone may have seen first. */
const pageMade = x => (x.f && PAGES_DONE[x.f]) || null;
const pageState = x => x.st || (pageMade(x) ? (pageMade(x).skip ? "skip" : "done") : "");
const pageN = x => x.n || (pageMade(x) || {}).n || 0;
const pageSubj = x => x.subj || (pageMade(x) || {}).s || "";
/* Her photos that were just written into questions are marked here at once (before the popups of an opening, so that what
 * they gave is counted), and the script is told after. */
let MARKED = [];
function markPages() {
  const due = LIVE && !SANDBOX && (FAM.api | 0) >= 7 ? pages().filter(x => !x.st && pageMade(x)) : [];
  due.forEach(x => { const e = pageMade(x); x.st = e.skip ? "skip" : "done"; x.n = +e.n || 0; x.why = e.skip ? String(e.skip) : ""; x.done = TODAY; });
  MARKED.push(...due);
}
async function syncPages() {
  markPages();
  const due = MARKED.splice(0);
  if (!due.length) return;
  for (const x of due) {
    const e = pageMade(x);
    try { await api("pagedone", Object.assign({ f: x.f }, e.skip ? { skip: String(e.skip) } : { n: +e.n || 0 }, e.s ? { s: e.s } : {}, e.t ? { t: e.t } : {})); } catch (err) { return; }
  }
  try { await refresh(); repaint(); } catch (err) { /* the next opening */ }
}
const pageChip = (x, counted) => pageState(x) === "done" ? `<span class="chip good">${pageN(x)} שאלות${counted ? ` · <bdi dir="ltr">+${POINTS.page}</bdi>` : ""}</span>`
  : pageState(x) === "skip" ? `<span class="chip warn">לא נקרא</span>` : `<span class="chip">התקבל</span>`;
/* The question on her screen came from a page of hers (pages.json's `q`: the first and last question written from it, one
 * pair or more): a small camera by its subject. */
function fromHer(q) {
  const p = me(), at = id => +(/-(\d+)$/.exec(id) || [])[1];
  return !!p && pages().some(x => { const r = x.p === p.id && (pageMade(x) || {}).q; if (!r) return false;
    for (let i = 0; i + 1 < r.length; i += 2) if (r[i].startsWith(q.pool + "-") && at(q.id) >= at(r[i]) && at(q.id) <= at(r[i + 1])) return true; return false; });
}
/* ---------- what became of it, shown to her once ----------
 * A picture her father passed on has arrived; a photo became questions, or could not be read. For the last GOT.days days,
 * each photo once in each state (L.seenGot, by girl), all that is new in one popup. */
const GOT = { days: 10 };
let GOTP = null;
function gotDue(p) {
  const seen = (L.seenGot || {})[p.id] || {};
  return pages().filter(x => x.p === p.id && x.f).filter(x => { const st = pageState(x);
    return st ? seen[x.f] !== st && daysBetween(x.done || TODAY, TODAY) <= GOT.days : x.by === "dad" && !seen[x.f] && daysBetween(x.d, TODAY) <= GOT.days; });
}
function gotCheck(p) {
  if (SANDBOX || layer.innerHTML || !canPage()) return false;
  const all = gotDue(p), kind = ["done", "", "skip"].find(k => all.some(x => pageState(x) === k)), due = all.filter(x => pageState(x) === kind);   // one kind at a time: what is left comes as this one is closed
  if (!due.length) return false;
  L.seenGot = L.seenGot || {}; const seen = L.seenGot[p.id] = L.seenGot[p.id] || {};
  due.forEach(x => { seen[x.f] = pageState(x) || "in"; }); save();
  petCredit(p);
  renderGot(p, due);
  return true;
}
const camBig = () => `<span class="gotcam">${ICON.cam}</span>`;
function renderGot(p, list, preview) {
  const of = st => list.filter(x => pageState(x) === st), done = of("done"), bad = of("skip"), kind = done.length ? "done" : bad.length ? "bad" : "in", mine = kind === "done" ? done : kind === "bad" ? bad : list;
  const pet = petOn() ? petOf(p.id) : null, n = done.reduce((t, x) => t + pageN(x), 0), subj = pageSubj(mine[0]), names = [...new Set(mine.map(pageTitle))], what = names.length === 1 && names[0] ? `<b>${esc(names[0])}</b>` : "";
  // what they really gave: the first PET.pages of a day count, and others of hers may have been before them
  const gave = day => [...new Set(mine.map(day))].reduce((t, d) => { const k = mine.filter(x => day(x) === d).length, rest = pages().filter(x => x.p === p.id && (kind !== "done" || pageState(x) === "done") && day(x) === d && !mine.some(y => y.f === x.f)).length; return t + Math.min(k, Math.max(0, PET.pages - rest)); }, 0);
  const grow = kind === "done" ? PET.made * (preview ? 1 : gave(x => x.done || TODAY)) : kind === "in" ? PET.page * gave(x => x.d) : 0, pts = preview ? 1 : pagesCounted(p.id).filter(x => done.some(y => y.f === x.f)).length;
  GOTP = { p, preview: !!preview };
  const body = kind === "done" ? `<div class="gothead">${emb(subj) || camBig()}${emb(subj) ? camBig() : ""}</div><h2 class="display num" dir="ltr" data-got="${n}">${REDUCED ? n : 0}</h2>
      <p>שאלות חדשות ${what ? `מ${what} ` : ""}ששלחת</p>`
    : kind === "in" ? `<div class="gothead">${camBig()}</div><h2 class="display">הגיע!</h2><p>מה ששלחת לאבא נכנס, ובתוך יום־יומיים יהיו ממנו שאלות.</p>`
    : `<div class="gothead">${camBig()}</div><h2 class="display">לא יצא ברור</h2><p>${esc(mine[0].why || (pageMade(mine[0]) || {}).skip || "")}</p>`;
  layer.innerHTML = `<div class="ceremony got ${kind}" role="dialog" aria-modal="true" aria-label="${kind === "done" ? "מה ששלחת נהפך לשאלות" : kind === "in" ? "מה ששלחת הגיע" : "צילום שלא נקרא"}">${body}
    ${grow || (kind === "done" && pts) ? `<div class="gotgain">${pet && grow ? `<span role="img" aria-label="${grow} נקודות גדילה ל${esc(pet.n)}">${petPic(pet.k, petWorn(pet))}<bdi class="num" dir="ltr">+${grow}</bdi></span>` : ""}${kind === "done" && pts ? `<span role="img" aria-label="${pts * POINTS.page} נקודות בטבלה">${ICON.board}<bdi class="num" dir="ltr">+${pts * POINTS.page}</bdi></span>` : ""}</div>` : ""}
    ${kind === "bad" ? `<button type="button" class="btn btn-aura" data-act="gotAgain">${ICON.cam.replace("<svg", '<svg width="20" height="20"')} לצלם שוב</button><button type="button" class="link" data-act="gotClose">אחר כך</button>` : `<button type="button" class="btn btn-primary" data-act="gotClose">מעולה</button>`}</div>`;
  if (kind === "bad") return;
  auraMood({ energy: 0.9 }); SFX.done(); buzz([20, 40, 30]);
  const num = $("[data-got]", layer);
  if (num && !REDUCED) countUp(num, n, 0, 500);
  setTimeout(() => { const h = $(".gothead", layer); if (h) { const r = h.getBoundingClientRect(); sparks(r.left + r.width / 2, r.top + r.height / 2, AURAS[auraOf(p)].c.slice(0, 3), 110, 7); } }, 420);
}
function closeGot(again) {
  const X = GOTP; GOTP = null; layer.innerHTML = "";
  if (!X || X.preview) { applyAura("chrome"); show("parent"); return; }
  repaint();
  if (!again) popupsFrom(POP_GOT, X.p);
}
/* Dad's Today: a picture one of them sent him, passed on in her name: her face, and the phone's own chooser. (Or without
 * coming here: on his Android, the share button of the app the picture is in; on the PC, a paste or a drop.) */
function passCard() {
  if (!canPage() || SANDBOX) return "";
  const phone = /Android/.test(navigator.userAgent);
  return `<section class="glass pad stack"><div class="whoface">${FAM.profiles.map(p => `<button type="button" data-act="passPick" data-id="${esc(p.id)}" aria-label="להעביר תמונה מ${esc(p.name)}">${avatar(p)}<i class="wcam">${ICON.cam}</i><span>${esc(p.name)}</span></button>`).join("")}</div>
    <p class="small muted">שלחה לך צילום בהודעה? נוגעים בה ובוחרים אותו, והוא נכנס על שמה.${DESK ? " כאן במחשב אפשר גם להדביק (Ctrl+V) או לגרור לחלון." : phone ? " בוואטסאפ, קצר יותר: שיתוף, ואז Aura." : ""} <button type="button" class="link" style="min-height:0;font-size:13px" data-act="gotPreview">מה היא רואה כשזה נהפך לשאלות</button></p></section>`;
}
/* Dad's Today: the pages that wait, by girl, and how to turn them into questions. */
function pagesWaitCard() {
  if (!canPage()) return "";
  const wait = pages().filter(x => !x.st && profile(x.p)), done = pages().filter(x => x.st === "done" && profile(x.p)).sort((a, b) => a.done < b.done ? 1 : -1).slice(0, 3), subjOr = k => k ? esc(SUBJ[k] || k) : "עוד לא מוין";
  const by = {};
  wait.forEach(x => { const k = x.p + "|" + pageSubj(x) + "|" + pageKind(x); by[k] = (by[k] || 0) + 1; });
  const rowsHTML = Object.keys(by).map(k => { const [pid, subj, kind] = k.split("|"); return `<tr><td>${nameCell(profile(pid))}</td><td>${subjOr(subj)}${kind !== "nb" ? ` <span class="small muted">· ${PAGE_KINDS[kind].n}</span>` : ""}</td><td class="num">${by[k]}</td></tr>`; });
  const foot = `${done.length ? `<p class="small faint">נכנסו לאחרונה: ${done.map(x => `${esc(profile(x.p).name)}, ${subjOr(pageSubj(x))} (${pageN(x)} שאלות)`).join(" · ")}</p>` : ""}
    ${FAM.pagesUrl ? `<a class="link" style="align-self:flex-start" href="${esc(FAM.pagesUrl)}" target="_blank" rel="noopener">לתיקייה ב־Drive</a>` : ""}`;
  // pages that wait are a card among what waits for him; with none, a fold at the foot of his Today (2026-12-01)
  if (!wait.length) return pfold("today.pages", `<b class="plabel">צילומים מהכיתה</b><span class="pgist small muted">אין צילומים שמחכים</span>`,
    `<p class="small muted">מה שאחת הבנות מצלמת בלשונית ״כיתה״, או שאתה מעביר בשמה, מופיע בראש המסך הזה עד שנהפך לשאלות, ונשמר ב־Drive שלך.</p>${foot}`, false);
  return `<section class="glass pad stack"><div class="row"><b class="plabel">צילומים מהכיתה</b><span class="small muted">${wait.length} מחכים</span></div>
    ${table(["", "מקצוע", "צילומים"], rowsHTML)}<p class="small">כדי שיהפכו לשאלות, אומרים ל־Claude: <b>״יש דפים חדשים מהמחברות״</b>.</p>
    ${foot}</section>`;
}

/* ---------- the class tab: what she shares of school (Avsha, 2026-12-01) ----------
 * "right now they can add screenshots for tests but I want them to add homework or papers they received that will help
 * us shape their questions accordingly and get a clearer idea of their current progress in each subject. the test
 * additions and now homework sharing should have its own tab and easy access, maybe even offering growth points when
 * done, I really think encouraging them to share with us as much as possible is the key for keeping the app relevant
 * and synced to their currently learned subjects". (A notebook page could be sent since 2026-11-26, from a small
 * button at the foot of her home screen: he had not seen it there, which is the case for a tab.) So her exams and
 * everything she photographs are one tab: five large buttons (a notebook page, homework, a paper she was handed, an
 * exam that is coming, an exam that came back), what waits for her there (a grade to enter), her exams, and what
 * became of what she sent.
 * What a photo is (PAGE_KINDS) is written at the head of the row's note, in words: the script of api 7 keeps a note
 * as it comes, so nothing is pasted and the row reads right in the Sheet. An exam that came back and was never
 * entered can be entered with its past date (the script always took any date; the form asked for today or later).
 * Sharing is growth for her creature (PET.page a photo, the first PET.pages of a day; PET.exam an exam entered and
 * PET.grade a grade, each once a day). Growth and not points: the board still counts only what she knew. */
/* (Since 2026-12-31 nothing asks what a photo is: one button takes it. The kinds are what older rows say of themselves,
 * and the list of an exam's topics, which is tied to its exam by its date: examTag.) */
const PAGE_KINDS = {
  nb: { n: "דף מהמחברת", tag: "", d: '<path d="M7 3.5h10.5a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H7z"/><path d="M7 3.5v17M4.5 7.5H7M4.5 12H7M4.5 16.5H7M10.5 8.5h5M10.5 12h5"/>' },
  hw: { n: "שיעורי בית", tag: "שיעורי בית", d: '<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M13.5 7.5l3 3M12 20h8"/>' },
  ws: { n: "דף שקיבלנו", tag: "דף עבודה", d: '<path d="M6.5 3.5h8l4 4v13h-12z"/><path d="M14.5 3.5v4h4M9.5 12h6M9.5 15.5h6"/>' },
  ex: { n: "רשימת נושאים למבחן", tag: "נושאים למבחן", d: '<path d="M9.5 6.5H19M9.5 12H19M9.5 17.5H19"/><path d="M4.5 6.5l1 1 1.8-2M4.5 12l1 1 1.8-2M4.5 17.5l1 1 1.8-2"/>' }
};
const pageKind = x => { const n = String((x || {}).note || ""); return Object.keys(PAGE_KINDS).find(k => PAGE_KINDS[k].tag && n.startsWith(PAGE_KINDS[k].tag)) || "nb"; };
const pageNote = x => { const t = PAGE_KINDS[pageKind(x)].tag, n = String((x || {}).note || ""); return t ? n.slice(t.length).replace(/^[:\s]+/, "") : n; };
/* A photo in words: what it turned out to be, or what she said it is; a photo with neither has no name but "a photo". */
const pageTitle = x => (pageMade(x) || {}).t || (pageKind(x) !== "nb" ? PAGE_KINDS[pageKind(x)].n : x.subj ? PAGE_KINDS.nb.n : "");
/* The picture of what an exam that is coming covers: a photo whose note names the exam by its date, hers or her
 * classmate's, or one that pages.json says is that exam's (x its date). */
const examTag = t => `${PAGE_KINDS.ex.tag} ${+t.date.slice(8)}.${+t.date.slice(5, 7)}`;
function examPhotos(t) {
  const tag = examTag(t), pair = (profile(t.p) || {}).pair, own = id => id === t.p || (!!pair && (profile(id) || {}).pair === pair);
  return pages().filter(x => own(x.p) && pageSubj(x) === t.subj && (x.note === tag || String(x.note).startsWith(tag + ":") || (pageMade(x) || {}).x === t.date));
}
function examShot(t) {
  if (!canPage()) return "";
  const got = examPhotos(t), n = got.reduce((k, x) => k + (pageState(x) === "done" ? pageN(x) : 0), 0), d = `data-p="${esc(t.p)}" data-date="${esc(t.date)}" data-subj="${esc(t.subj)}"`;
  return n ? `<span class="chip good">${n} שאלות</span>` : got.some(x => pageState(x) !== "skip") ? `<span class="shotok" role="img" aria-label="רשימת הנושאים נשלחה">${I(PAGE_KINDS.ex.d)}${I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="3"')}</span>`
    : `<button type="button" class="shotbtn" data-act="examShot" ${d} aria-label="לצלם את רשימת הנושאים של המבחן">${ICON.cam}</button>`;
}
/* What sharing gives her creature at the moment it is done: an exam entered (X), a grade (G), each once a day. (A
 * page sent is read off the Pages rows by petCredit, D, so that another phone of hers counts it too.) The growth. */
function petGive(p, ch) {
  const pet = p && petOn() ? petOf(p.id) : null;
  if (!pet || !PET_PTS[ch]) return 0;
  pet.c = pet.c || {};
  const have = String(pet.c[TODAY] || "");
  if (have.includes(ch)) return 0;
  pet.c[TODAY] = have + ch; petEarn(pet); petSave(p.id, pet);
  return PET_PTS[ch];
}
/* said after something was shared: the thanks, and what it gave her creature */
const sharedToast = (p, text, grew) => { const pet = grew > 0 && petOn() ? petOf(p.id) : null; toast(pet ? `${text} ⁦+${grew}⁩ ל${pet.n}` : text); };   // the number is kept left to right inside the Hebrew
/* Her home screen's quiet line, when she has sent nothing for a week: it opens the camera. */
function shareNudge(p) {
  if (!canPage() || pages().some(x => x.p === p.id && x.d >= addDays(TODAY, -6))) return "";
  const pet = petOn() ? petOf(p.id) : null;
  return `<button type="button" class="glass shnudge" data-act="snap"><span class="shico">${ICON.cam}</span>
    <span class="stack"><b>מה למדתן השבוע?</b><span class="small muted">צילום אחד מכוון את השאלות שלך</span></span>${pet ? `<span class="shgain">${petPic(pet.k)}<bdi dir="ltr">+${PET.page}</bdi></span>` : `<span class="chev" aria-hidden="true">‹</span>`}</button>`;
}
const examRow = e => `<div class="exrow"><span class="exwhat">${emb(e.subj)}<span><b>${esc(SUBJ[e.subj] || e.subj)}</b><span class="small muted">${dateHe(e.date)}${e.note ? ` · ${esc(e.note)}` : ""}</span></span></span>
  <span class="exend">${hasGrade(e) ? `<b class="big num">${+e.grade}</b>` : ""}${examChip(e)}${canGrade() ? `<button type="button" class="${hasGrade(e) ? "link" : "btn btn-ghost btn-sm"}" data-act="gradeOpen" data-p="${esc(e.p)}" data-date="${esc(e.date)}" data-subj="${esc(e.subj)}">${hasGrade(e) ? "לתקן" : "להזין ציון"}</button>` : ""}</span></div>`;
function renderShare() {
  petCredit(me());
  const p = me(), pet = petOn() ? petOf(p.id) : null, have = pet ? String((pet.c || {})[TODAY] || "") : "";
  const due = gradeDue(p), up = tests().filter(t => t.p === p.id && t.date >= TODAY).sort((a, b) => a.date < b.date ? -1 : 1), past = pastExams().filter(e => e.p === p.id).slice(0, 12);
  const mine = pages().filter(x => x.p === p.id).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : b.i - a.i), counted = new Set(pagesCounted(p.id).map(x => x.i));
  // what a tile gives her creature today: the growth, with its face; a check once today's is taken
  const gain = (ch, most) => { if (!pet) return ""; const used = [...have].filter(c => c === ch).length >= most;
    return `<span class="shgain ${used ? "done" : ""}">${petPic(pet.k)}${used ? I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="2.6"') : `<bdi dir="ltr">+${PET_PTS[ch]}</bdi>`}</span>`; };
  const tile = (act, attrs, d, name, what, g, wide) => `<button type="button" class="glass shtile ${wide ? "wide" : ""}" data-act="${act}" ${attrs}><span class="shico">${I(d)}</span><span class="stack"><b>${name}</b><span class="small muted">${what}</span></span>${g}</button>`;
  // one button for whatever is on paper: the camera, and four small signs of what can go through it
  const tiles = `<div class="shgrid">${canPage() ? `<button type="button" class="glass snaptile" data-act="snap"><span class="shico">${ICON.cam}</span><span class="stack"><b>לצלם ולשלוח</b><span class="snapwhat" role="img" aria-label="דף מהמחברת, שיעורי בית, דף שקיבלתן, רשימת נושאים למבחן">${Object.values(PAGE_KINDS).map(k => I(k.d)).join("")}</span></span>${gain("D", PET.pages)}</button>` : ""}
    ${tile("addTest", "", '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/><path d="M12 12.5v4.5M9.8 14.8h4.4"/>', "מבחן בדרך", "שבוע לפניו, השאלות ממנו", gain("X", 1))}
    ${canGrade() ? tile("examBack", "", '<path d="M6.5 3.5h8l4 4v13h-12z"/><path d="M14.5 3.5v4h4"/><path d="M9.3 14.2l2.1 2.1 3.6-4.1"/>', "מבחן שחזר", canProve() ? "הציון, וצילום של המבחן הבדוק" : "הציון שקיבלת", gain("G", 1)) : ""}</div>
    <p class="small muted">בתוך יום־יומיים יהיו שאלות ממה ששלחת. שלחת לאבא בהודעה? גם זה נחשב, כשהוא מעביר.</p>`;
  const wait = due.map(t => `<section class="glass pad stack"><div class="row"><b class="fixname">איך היה המבחן ב${esc(SUBJ[t.subj] || t.subj)}?</b><span class="small muted">${dateHe(t.date)}</span></div>
    <p class="small muted">כשמגיע הציון מזינים אותו כאן.${canProve() ? ` עם צילום של המבחן הבדוק, ${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min} שווים אסימון.` : ""}</p>
    <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-aura" data-act="gradeOpen" data-p="${esc(t.p)}" data-date="${esc(t.date)}" data-subj="${esc(t.subj)}">להזין ציון</button>
      <button type="button" class="link" data-act="gradeLater" data-k="${esc(luckId(t))}">לא עכשיו</button></div></section>`).join("");
  const exams = `<section class="glass pad stack"><div class="row"><b class="plabel">בקרוב</b><button type="button" class="btn btn-ghost btn-sm" data-act="addTest">${ICON.plus.replace("<svg", '<svg width="16" height="16"')} מבחן</button></div>
      ${up.length ? up.map(t => `<div class="exrow uprow"><span class="exwhat">${emb(t.subj)}<span><b>${esc(SUBJ[t.subj] || t.subj)}</b><span class="small muted">${dateHe(t.date)}${t.note ? ` · ${esc(t.note)}` : ""}</span></span></span><span class="exend">${examShot(t)}${mockMarks(t)}${delTest(t)}</span></div>`).join("")
        : `<p class="small muted">אין מבחן ברשימה. יש מבחן בקרוב? בשבוע שלפניו יהיו יותר שאלות מהמקצוע שלו.</p>`}</section>
    ${past.length ? `<section class="glass pad stack"><div class="row"><b class="plabel">מבחנים שעברו</b>${canProve() ? `<span class="small muted" style="display:inline-flex;align-items:center;gap:8px">מעל ${EXAMTOK.min} ${examDots(p.id)}</span>` : ""}</div>
      ${past.slice(0, 3).map(examRow).join("")}${past.length > 3 ? pmore("share.past", `עוד ${past.length - 3} מבחנים`, past.slice(3).map(examRow).join("")) : ""}
      ${canProve() ? `<p class="small faint">כל ${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min} שווים אסימון: מזינים את הציון, מצרפים צילום של המבחן הבדוק, ואבא מאשר.</p>` : ""}</section>` : ""}`;
  // its picture (the subject's emblem, once it is known) and what it is; under it, small, the rest
  const pageRow = x => { const what = pageTitle(x), subj = pageSubj(x), said = pageKind(x) === "ex" && pageNote(x) ? `המבחן ב־${pageNote(x)}` : pageNote(x), bad = pageState(x) === "skip", more = [subj ? esc(SUBJ[subj] || subj) : "", said && said !== what ? esc(said) : "", x.by === "dad" ? "דרך אבא" : "", bad ? esc(x.why || (pageMade(x) || {}).skip || "") : ""];
    if (!what) more[1] = "";
    return `<div class="exrow pgrow"><span class="exwhat">${subj ? emb(subj) : `<i class="pgcam">${ICON.cam}</i>`}<span><b>${esc(what || said || "צילום")}</b><span class="small muted">${[`${+x.d.slice(8)}.${+x.d.slice(5, 7)}`].concat(more).filter(Boolean).join(" · ")}</span></span></span><span class="exend">${pageChip(x, counted.has(x.i))}</span></div>`; };
  const shared = !canPage() ? "" : `<section class="glass pad stack">${mine.length ? mine.slice(0, 4).map(pageRow).join("") + (mine.length > 4 ? pmore("share.pages", `עוד ${mine.length - 4}`, mine.slice(4, 30).map(pageRow).join("")) : "")
      : `<p class="small muted">עוד לא שיתפת כלום. צילום אחד מספיק כדי להתחיל.</p>`}
    ${pmore("share.how", "מי רואה, ומה זה נותן", `<ul class="shhow"><li>הצילומים נשמרים אצל אבא. רואים אותם רק הוא ומי שכותב איתו את השאלות.</li>
      <li>דף שנהפך לשאלות שווה ${POINTS.page} נקודות בטבלה, עד ${PAGE.week} בשבוע.</li>${pet ? `
      <li>כל צילום מגדל את ${esc(pet.n)} ב־<bdi dir="ltr">${PET.page}</bdi>, ועוד <bdi dir="ltr">${PET.made}</bdi> כשהוא נהפך לשאלות (עד ${PET.pages} ביום), מבחן שהוספת ב־<bdi dir="ltr">${PET.exam}</bdi> וציון ב־<bdi dir="ltr">${PET.grade}</bdi>.</li>` : ""}${canProve() ? `
      <li>${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}, עם צילום ואישור של אבא, שווים אסימון.</li>` : ""}</ul>`)}</section>`;
  return gpage(ghead("מהכיתה", "מה שאת משתפת מכוון את השאלות שלך למה שלומדים עכשיו"), [
    psec("share", "לשתף", "מה לומדים עכשיו?", tiles),
    psec("call", "מחכה לך", "מחכה לך", wait, "", due.length),
    psec("exams", "מבחנים", "המבחנים שלך", exams),
    psec("shared", "ששיתפתי", "מה ששיתפתי", shared, mine.length ? `<span class="small muted num">${mine.length}</span>` : "")]);
}
/* "An exam that came back": the exams of hers that have passed and have no grade, to pick from, and the way to enter
 * one that was never on the list. */
function examBackSheet() {
  const p = me(), open = pastExams().filter(e => e.p === p.id && !hasGrade(e) && daysBetween(e.date, TODAY) <= 2 * GRADE.days).slice(0, 5);
  if (!open.length) { testSheet(null, null, true); return; }
  sheet(`<h3>מבחן שחזר</h3><p class="small muted">איזה מבחן חזר? מזינים את הציון${canProve() ? " ומצרפים צילום של המבחן הבדוק" : ""}.</p>
    ${open.map(e => `<button type="button" class="glass exrow" data-act="gradeOpen" data-p="${esc(e.p)}" data-date="${esc(e.date)}" data-subj="${esc(e.subj)}"><span class="exwhat">${emb(e.subj)}<span><b>${esc(SUBJ[e.subj] || e.subj)}</b><span class="small muted">${dateHe(e.date)}${e.note ? ` · ${esc(e.note)}` : ""}</span></span></span><span class="chev" aria-hidden="true">‹</span></button>`).join("")}
    <button type="button" class="btn btn-ghost wide" data-act="addTest" data-past="1">מבחן אחר, שלא ברשימה</button>`);
}

/* ---------- how fast she answers (Avsha, 2026-11-14) ----------
 * Each first answer is timed, and nothing on her screen shows a clock. A day with three of the five answered in
 * under three seconds each is marked as rushed for Dad: a question and four options are not read in that time. */
const RUSH = { secs: 3, n: 3 };
const fastOnes = rs => rs.filter(r => +r.s > 0 && +r.s < RUSH.secs).length;
const median = a => { const x = a.slice().sort((p, q) => p - q), n = x.length; return n ? (n % 2 ? x[(n - 1) / 2] : (x[n / 2 - 1] + x[n / 2]) / 2) : 0; };

/* ---------- example history for the demo (marked as such on screen) ---------- */
function makeExample() {
  const [py, pm] = prevMonth(Y, M), out = [];
  const EX = { portfolio: [0.8, 0.84], routine: [0.64, 0.8], stage: [0.86, 0.74] };
  FAM.profiles.forEach(prof => {
    const [p, acc] = EX[prof.flavor] || [0.75, 0.8];
    for (let d = ymd(new Date(py, pm - 1, 1)); d < TODAY; d = addDays(d, 1)) {
      const r = rng(hash("example|" + prof.id + "|" + d));
      if (r() > p || L.rows.some(x => x.p === prof.id && x.d === d)) continue;
      dailySet(prof, d, L.rows.concat(out)).forEach(q => out.push({ d, p: prof.id, q: q.id, pool: q.pool, t: q.topic, l: q.level, ok: r() < acc ? 1 : 0, r: 0, s: Math.round(60 + r() * 240) / 10 }));
    }
  });
  return out;
}

/* ---------- the Sheet (live mode) ---------- */
const API_WAIT = 40000;   // a request with no answer by then has failed: on a weak signal a fetch can hang for minutes
async function api(action, body, wait) {
  const url = String(CFG.apiUrl).trim(), ac = window.AbortController ? new AbortController() : null;
  const timer = ac ? setTimeout(() => ac.abort(), wait || API_WAIT) : 0, sig = ac ? { signal: ac.signal } : {};
  let r;
  try {
    if (action === "state" || action === "photos") r = await fetch(`${url}?action=${action}&code=${encodeURIComponent(L.code)}`, Object.assign({ redirect: "follow" }, sig));
    else r = await fetch(url, Object.assign({ method: "POST", redirect: "follow", headers: { "Content-Type": "text/plain;charset=utf-8" },
                                body: JSON.stringify(Object.assign({ action, code: L.code }, body || {})) }, sig));
  } finally { clearTimeout(timer); }
  if (!r.ok) throw new Error("http " + r.status);
  const j = await r.json();
  if (!j.ok) { const e = new Error(j.error || "refused"); e.refused = true; throw e; }   // the script said no: sending it again will not help
  return j;
}
/* An answer of the Sheet's that was asked for before her rows were sent can arrive after them (the opening asks in
 * the background, and the script of before 2026-11-26 took 20 seconds): it would put back a day without her
 * answers, the home screen would offer the day again, and the copy kept for the next opening would lack them.
 * So the batches sent are kept (L.sent) until an answer that was asked for after them has come. */
async function refresh() {
  const asked = Date.now();
  takeState(await api("state"), asked);
}
/* An answer of the Sheet's, asked for at `asked`: what it says, with the writes it may not have seen made again over it. */
function takeState(s, asked) {
  L.sent = (L.sent || []).filter(b => b.at > asked);
  FAM = { profiles: s.profiles || [], settings: s.settings || {}, tokens: s.tokens || {}, rows: s.rows || [], tests: s.tests || [],
          lifetime: s.lifetime || null, tokenLog: s.tokenLog || [], api: s.api | 0, path: s.path || null, know: s.know || null,
          exams: s.exams || null, trend: s.trend || null, sis: s.sis || null, pages: s.pages || [], pagesUrl: s.pagesUrl || "", examTok: s.examTok || null,
          today: s.today || "" };
  L.pend = (L.pend || []).filter(w => !w.done || w.done > asked);
  L.pend.forEach(w => mirror(w, FAM));
  L.cache = FAM; L.cacheAt = ymd(new Date()); save();
}
/* back: the last batch asks for the Sheet as it now is in the same answer (api 12; an older script ignores it). Says
 * "fresh" when that came, true when all is sent, false when something waits. */
/* One run at a time (2026-12-16, found reading the code on Avsha's PC): flush is called from the opening, from the end
 * of a round and from the connection coming back, and two runs at once both sent the first waiting round and then
 * each dropped "the first" from the outbox, so with two rounds waiting the second left the phone unsent, for good. A
 * second caller now waits for the run that is on and sends only what is still waiting after it; a round leaves the
 * outbox by being that round, not by being first. And a send that got no answer goes again in 20 seconds and when
 * the app comes to the front: it used to wait for the next opening. */
let FLUSHING = null, OUT_RETRY = 0;
function flush(back) {
  if (FLUSHING) return FLUSHING.then(() => L.outbox.length ? flush(back) : true, () => flush(back));
  const done = v => { FLUSHING = null; clearTimeout(OUT_RETRY); if (v === false && L.outbox.length) OUT_RETRY = setTimeout(() => { if (LIVE && L.outbox.length) flush(); }, 20000); return v; };
  FLUSHING = flushRun(back).then(done, e => { done(false); throw e; });
  return FLUSHING;
}
async function flushRun(back) {
  let got = null;
  while (L.outbox.length) {
    // The rows stay in what the phone holds once the Sheet has them. They used to leave the outbox here and come
    // back only with the next reading of the Sheet, a second or three later: in between the day looked unplayed,
    // and its home screen, drawn then, kept the start button (one twin played 22.11 twice, for a second revenge round).
    try {
      const b = L.outbox[0], asked = Date.now(), j = await api("submit", back && L.outbox.length === 1 ? Object.assign({ back: "state" }, b) : b);
      if (FAM && FAM.rows) FAM.rows = FAM.rows.concat(b.rows); L.sent = (L.sent || []).concat({ at: Date.now(), rows: b.rows }); L.outbox = L.outbox.filter(x => x !== b); save();
      if (j.state) got = { s: j.state, asked };
    } catch (e) { return false; }
  }
  if (got) { takeState(got.s, got.asked); return "fresh"; }
  return true;
}

/* ---------- a change that does not wait for the Sheet (Avsha, 2026-12-07) ----------
 * "approving a test or entering a choice for 'not learned yet' takes a few seconds of screen freeze to register".
 * Each such tap waited for two answers of the Sheet's in turn, the write and then a fresh reading of everything, a
 * few seconds each, with nothing on the screen to say the tap was taken. Now the phone makes the change to its own
 * copy at once (mirror: the script's change, written again here), shows it, and sends it after; the reading comes
 * back with the write from api 12, and is asked for after it before that. A change the Sheet has not taken is kept
 * (L.pend) and sent again at the next chance (a connection back, the next opening), and is made again over any
 * answer of the Sheet's that may not have seen it (takeState), so an older answer arriving late never undoes it on the
 * screen. A change the script refuses is dropped and the screen goes back to the Sheet's, with a word.
 * Only changes that can be sent twice without harm go this way (the script's own version of each leaves the same
 * thing when done again; an exam entered twice is kept once from api 12): a token given or cashed, and a grade with
 * its photo, wait for their answer (sendNow), but no longer for the reading after it.
 * The PIN is never kept with them: a change of Dad's (w.pin) takes it when it is sent, and waits for his unlock. */
let PUSHING = null, PEND_RETRY = 0;
function write(action, body, needsPin) {
  const w = { k: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), a: action, b: body, pin: !!needsPin, at: Date.now(), done: 0 };
  mirror(w, FAM);
  L.pend = (L.pend || []).concat(w); L.cache = FAM; save();
  Promise.resolve().then(() => pushPend());   // after the tap's other changes (an exam for both twins is two), so the last of them asks for the Sheet's reading
}
const pendWaiting = () => (L.pend || []).some(w => !w.done);
/* quiet: as part of an opening's sync, which reads the Sheet itself afterwards */
function pushPend(quiet) {
  if (PUSHING) return PUSHING;
  const run = (async () => {
    let sent = 0, got = null, refused = false, stuck = false;
    for (;;) {
      const w = (L.pend || []).find(x => !x.done);
      if (!w) break;
      if (w.pin && !parentPin) { stuck = true; break; }   // his, and he has not unlocked since the app was opened: it waits for him
      const last = !quiet && (L.pend || []).filter(x => !x.done).length === 1, asked = Date.now();
      try {
        const j = await api(w.a, Object.assign({}, w.b, w.pin ? { pin: parentPin } : {}, last ? { back: "state" } : {}));
        w.done = Date.now(); sent++; save();
        if (j.state) got = { s: j.state, asked };
      } catch (e) {
        if (!e.refused) { stuck = true; clearTimeout(PEND_RETRY); if (navigator.onLine !== false) PEND_RETRY = setTimeout(() => pushPend(), 20000); break; }   // no answer: again in a while, or when the connection is back
        L.pend = (L.pend || []).filter(x => x !== w); save(); refused = true; sent++;
      }
    }
    if (quiet || !sent) return stuck;
    try { if (got) takeState(got.s, got.asked); else await refresh(); } catch (e) { /* the next opening */ }
    if (refused) toast("משהו לא נשמר בגיליון, והמסך חזר למה שבו. נסה שוב.");
    repaint();
    if (view === "parent" && parentOK && !layer.innerHTML) starCheck(null);   // a third exam above 85 approved: the token's popup, once the Sheet has granted it
    return stuck;
  })();
  PUSHING = run;
  // a change made while this one read the Sheet after its writes (seconds, with a script before api 12) goes next;
  // one that could not be sent waits for its retry, the connection or his unlock
  run.then(stuck => { if (PUSHING === run) PUSHING = null; if (!stuck && pendWaiting()) pushPend(); }, () => { if (PUSHING === run) PUSHING = null; });
  return run;
}
/* A change that must not be sent twice (a token), or that carries a photo: sent at once and waited for, but the
 * reading of the Sheet comes back with it (api 12), or after it in the background while the screen moves on with
 * the change made here. The button shows it is on its way meanwhile (busy). */
async function sendNow(action, body, local, btn, wait) {
  busy(btn, true);
  try { await pushPend(true); } catch (e) { /* what waited still waits */ }   // an exam entered a moment ago goes first: its grade needs its row
  const asked = Date.now();
  try {
    const j = await api(action, Object.assign({ back: "state" }, body), wait);
    if (j.state) takeState(j.state, asked);
    else { if (local) local(FAM); L.cache = FAM; save(); refresh().then(repaint).catch(() => {}); }
    return j;
  } finally { busy(btn, false); }
}
function busy(btn, on) { if (!btn || !btn.isConnected) return; btn.classList.toggle("busy", on); btn.setAttribute("aria-busy", String(on)); btn.disabled = on; }
/* The script's change, made to the phone's copy F. Each can be made again over a copy that has it already. */
function mirror(w, F) {
  const b = w.b, same = x => x.p === b.p && x.date === b.date && x.subj === b.subj;
  const exams = F.exams || [], examTok = d => { if (F.examTok) F.examTok[b.p] = Math.max(0, (+F.examTok[b.p] || 0) + d); };
  const onExams = fn => exams.filter(same).forEach(x => { const was = counts(x); fn(x); const now = counts(x); if (was !== now) examTok(now ? 1 : -1); });
  F.rows = F.rows || []; F.tests = F.tests || []; F.settings = F.settings || {};
  switch (w.a) {
    case "unflag": F.rows.forEach(r => { if (r.f && r.p === b.p && r.d === b.d && r.q === b.q) r.f = ""; }); break;
    case "block": case "unblock": {
      const e = w.a === "block" ? Object.assign({ s: profile(b.p) ? scopeOf(profile(b.p)) : b.p, pool: b.pool, t: String(b.t || "").slice(0, 80), d: ymd(new Date(w.at)), by: b.p, text: String(b.text || "").slice(0, 300) }, b.q ? { q: b.q } : {})
        : { s: b.s, pool: b.pool, t: b.t, q: b.q || "" };
      const like = x => x.s === e.s && x.pool === e.pool && String(x.q || "") === String(e.q || "") && (x.q ? true : x.t === e.t);
      const list = (F.settings.blocked || []).filter(x => !like(x));
      F.settings.blocked = w.a === "block" ? list.concat(e) : list;
      if (w.a === "block") F.rows.forEach(r => {   // the marks it settles: the one on that question, or every mark of the class in the topic
        if (!r.f || r.pool !== e.pool || !profile(r.p) || scopeOf(profile(r.p)) !== e.s) return;
        if (r.q === b.mark || (e.q ? r.q === e.q : (QIDX[r.q] ? QIDX[r.q].topic : r.t) === e.t)) r.f = "";
      });
      break;
    }
    case "gradeok": onExams(x => { if (hasGrade(x)) x.yes = b.yes ? "yes" : "no"; }); F.tests.filter(same).forEach(x => { if (hasGrade(x)) x.yes = b.yes ? "yes" : "no"; }); break;
    case "grade": {
      const set = x => { if (b.grade === "") { x.grade = ""; x.f = ""; x.yes = ""; } else { x.grade = Math.round(+b.grade); x.yes = w.pin ? "yes" : ""; } };
      onExams(set); F.tests.filter(same).forEach(set); break;
    }
    case "test": {
      const t = { p: b.p, date: b.date, subj: b.subj, note: String(b.note || "").slice(0, 40), grade: "", f: "", yes: "" };
      if (!F.tests.some(same)) F.tests.push(t);
      if (F.exams && b.date < ymd(new Date()) && !exams.some(same)) {   // one that came back: it has passed, and the next screen asks its grade
        const lo = addDays(b.date, -7), mine = (F.rows || []).filter(r => r.p === b.p && r.d >= lo && r.d < b.date && subjOf(r.pool) === b.subj);
        F.exams = [Object.assign({ n: mine.length, ok: mine.filter(r => r.ok).length, extra: mine.filter(r => r.r >= 2).length }, t)].concat(exams)
          .sort((x, y) => x.date < y.date ? 1 : x.date > y.date ? -1 : 0);
      }
      break;
    }
    case "untest":
      F.tests = F.tests.filter(x => !same(x));
      if (F.exams) { exams.filter(same).forEach(x => { if (counts(x)) examTok(-1); }); F.exams = exams.filter(x => !same(x)); }
      break;
    case "settings": {
      const S = F.settings;
      ["prize5", "prize10", "goalReward"].forEach(k => { if (b[k] !== undefined) S[k] = String(b[k]).slice(0, 80); });
      if (b.goal !== undefined) S.goal = Math.round(+b.goal);
      if (b.bonus !== undefined) { const m = /^(\d{4}-\d{2})\|([A-Za-z0-9,]*)\|(\d)\|(\d{4}-\d{2}-\d{2})$/.exec(String(b.bonus));
        S.bonus = m ? { month: m[1], ids: m[2] ? m[2].split(",") : [], days: +m[3], week: m[4], note: (S.bonus || {}).note || "" } : null; }
      if (b.bonusNote !== undefined && S.bonus) S.bonus.note = String(b.bonusNote).slice(0, 160);
      if (Array.isArray(b.pause)) S.pause = [...new Set(b.pause.map(String))].sort();
      break;
    }
  }
}

/* ---------- sound, touch, sparks ---------- */
let AC = null;
/* An iPhone and its ringer switch (Avsha, 2026-11-30: "there's no sound on apple devices, only in the xiaomi phone").
 * A page's own sound (all of ours: the beeps, the creature's sounds, its music) is "ambient" to an iPhone, and the
 * ringer switch on silent mutes it, where a video in a page plays on; an Android has no such switch for media. Since
 * iOS 16.4 a page can say its sound is "playback": it then follows the volume buttons alone, as on the Xiaomi. The
 * price: while the app's sound is on, music from another app stops when ours starts, as it does for a video. With the
 * app's own sound switch off the phone is told nothing and the app is silent. Not heard on a real iPhone from here:
 * Dad's Settings say what this phone answers (soundCard). */
function audioKind() {
  try { const s = navigator.audioSession, want = L.sound ? "playback" : "auto"; if (s && s.type !== want) s.type = want; } catch (e) { /* an older iPhone: its switch rules */ }
}
/* The one AudioContext. A phone lets a page start sound only from a tap, and holds a context made at another time
 * until one: it is asked to go on whenever a sound is wanted, which works once she has tapped anything. An iPhone
 * also holds it ("interrupted") after a call or a while in the background, and takes the asking only from inside a
 * tap: so every tap asks (below), not only the taps that beep. */
function acOn() {
  try {
    audioKind();
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state !== "running" && AC.state !== "closed") { const r = AC.resume(); if (r && r.catch) r.catch(() => {}); }
    return AC;
  } catch (e) { return null; }
}
["touchend", "click", "keydown"].forEach(ev => document.addEventListener(ev, () => { if (L.sound && AC && AC.state !== "running") acOn(); }, true));
/* A page that is not in front makes no sound: the context is held when the app is left or the phone is locked (as
 * playback, an iPhone might otherwise play the creature's music on from a pocket), and asked to go on when she is
 * back; where that takes a tap, her next tap does it. */
document.addEventListener("visibilitychange", () => {
  if (!AC) return;
  try { if (document.hidden) { if (AC.state === "running") { const r = AC.suspend(); if (r && r.catch) r.catch(() => {}); } } else if (L.sound) acOn(); } catch (e) { /* as it was */ }
});
/* The sound switch: turned on, it is heard at once (so she knows this phone gives sound); turned off, the phone is
 * told the page's sound is ordinary again, and her music can play beside the app. */
function soundSwitched() { audioKind(); if (L.sound) SFX.good(); }
function tone(notes) {
  if (!L.sound) return;
  try {
    if (!acOn()) return;
    const t0 = AC.currentTime + 0.01;
    notes.forEach(([f, at, dur, vol, type]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type || "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at);
      g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(AC.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.05);
    });
  } catch (e) { /* no audio here */ }
}
const SFX = {
  tap: () => tone([[880, 0, 0.05, 0.025]]),
  good: () => tone([[1318.5, 0, 0.18, 0.07], [1975.5, 0.07, 0.3, 0.05]]),
  bad: () => tone([[196, 0, 0.22, 0.05, "triangle"], [164.8, 0.08, 0.26, 0.045, "triangle"]]),
  done: () => tone([[659.3, 0, 0.3, 0.06], [830.6, 0.09, 0.3, 0.06], [987.8, 0.18, 0.35, 0.06], [1318.5, 0.3, 0.7, 0.05]]),
  coin: () => tone([[1568, 0, 0.12, 0.04, "square"], [2093, 0.06, 0.22, 0.035, "square"]])
};
function buzz(p) { if (!L.haptics || !navigator.vibrate) return; try { navigator.vibrate(p); } catch (e) { /* not on iPhone */ } }
/* ---------- recorded sounds (the creature's) ----------
 * Avsha makes them in Suno from prompts written here (SOUNDS.md). tools/sounds.py cuts and levels each into
 * audio/<name>.mp3 (MP3: every phone here decodes it; an iPhone does not play OGG) and writes the table below from
 * audio/sounds.json: for each name its takes (n: files <name>_1 ... when more than one, played in turn), its level
 * (v), and where they matter the moment in it that a motion should meet (cue, in seconds) and the part that repeats
 * (loop: from, to).
 * They are decoded into the same AudioContext as the beeps and played from memory, so a sound that follows a tap by
 * a second (a cheer after care, the steps of its walk) still plays on an iPhone. snd() says whether there is such a
 * sound: where there is none (not made yet) the caller beeps as it did before. They follow the sound switch, and one
 * that belongs to a screen stops when the screen is gone (alive). */
/* SOUNDS:begin (written by tools/sounds.py table: not by hand) */
const SOUNDS = {
  adopt: { n: 1, v: 0.85, cue: 2.05 },
  heart: { n: 1, v: 0.6 },
  level_up: { n: 1, v: 0.8 },
  new_item: { n: 1, v: 0.75 },
  pet_bed: { n: 1, v: 0.45 },
  pet_bump: { n: 1, v: 0.6 },
  pet_chirp: { n: 6, v: 0.4 },
  pet_eat: { n: 1, v: 1.0 },
  pet_play: { n: 1, v: 0.65 },
  pet_scrub: { n: 2, v: 0.5 },
  pet_shine: { n: 1, v: 0.5 },
  pet_sleep: { n: 1, v: 0.3, loop: [0.12, 9.87] },
  pet_swing: { n: 1, v: 0.5 },
  pet_theme: { n: 1, v: 0.14, loop: [0.12, 126.07] },
  pet_wake: { n: 1, v: 0.45 },
  pet_walk: { n: 1, v: 0.9, loop: [0.12, 4.12] },
  pet_wash: { n: 1, v: 0.6 },
  pet_yawn: { n: 2, v: 0.6 },
  wear_on: { n: 1, v: 1.0 }
};
/* SOUNDS:end */
const SND = { buf: {}, turn: {}, live: [], timer: 0 };
/* is there such a sound to play: not in a page opened from a file (the one-file preview), which cannot fetch them */
const sndHas = name => !!SOUNDS[name] && location.protocol !== "file:";
const sndFile = (name, k) => (SOUNDS[name].n || 1) > 1 ? `${name}_${k + 1}` : name;
function sndBuf(file) {
  if (SND.buf[file]) return SND.buf[file];
  const ac = acOn();
  if (!ac) return Promise.resolve(null);
  return (SND.buf[file] = fetch("audio/" + file + ".mp3").then(r => { if (!r.ok) throw new Error("no sound"); return r.arrayBuffer(); })
    .then(a => new Promise((ok, no) => { const pr = ac.decodeAudioData(a, ok, no); if (pr && pr.catch) pr.catch(no); }))   // an older iPhone takes the callbacks, not a promise
    .catch(() => { delete SND.buf[file]; return null; }));   // asked for again the next time
}
/* fetched and decoded ahead, when the screen they belong to opens: a sound that comes late is not played */
function sndWarm(names) { if (!L.sound) return; (names || Object.keys(SOUNDS)).forEach(nm => { const s = sndHas(nm) && SOUNDS[nm]; if (s) for (let k = 0; k < (s.n || 1); k++) sndBuf(sndFile(nm, k)); }); }
function sndEnd(item) {
  SND.live = SND.live.filter(x => x !== item);
  try { const t = AC.currentTime, f = item.fade || 0;   // one that fades (the music) goes out over its fade, and says how far through it was
    if (item.gone) item.gone(item.from + (t - item.t0));
    item.g.gain.cancelScheduledValues(t); item.g.gain.setTargetAtTime(0.0001, t, f ? f / 4 : 0.05); item.src.stop(t + (f || 0.25)); } catch (e) { /* it had ended */ }
}
function sndWatch() {
  if (SND.timer) return;
  SND.timer = setInterval(() => {
    SND.live.slice().forEach(x => { if (!L.sound || (x.alive && !x.alive()) || (x.till && AC.currentTime >= x.till)) sndEnd(x);
      else if (x.pan) { try { x.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, +x.side() || 0)), AC.currentTime, 0.08); } catch (e) { /* it plays from the middle */ } } });
    if (!SND.live.length) { clearInterval(SND.timer); SND.timer = 0; }
  }, 120);
}
/* opt: alive (a function: the sound stops when it turns false), secs (repeat it for so long), loop (repeat it until
 * alive turns false), vol (a share of its own level), late (ms it may come late and still play; a repeating one may
 * always), rate (played so much faster and higher: 1.1; or slower and lower); and for the music: fade (seconds: it comes in and goes out over them), from (seconds into its repeating
 * part to begin at), gone (called with how far through it was when it stopped), began (called when it has started,
 * or could not). False when there is no such sound. */
function snd(name, opt) {
  const s = SOUNDS[name];
  if (!sndHas(name)) return false;
  if (!L.sound) return true;
  const ac = acOn();
  if (!ac) return true;
  opt = opt || {};
  const k = SND.turn[name] = ((SND.turn[name] == null ? -1 : SND.turn[name]) + 1) % (s.n || 1), asked = performance.now(), again = !!(opt.secs || opt.loop);
  sndBuf(sndFile(name, k)).then(buf => {
    if (!buf || !L.sound || (opt.alive && !opt.alive()) || (!again && performance.now() - asked > (opt.late || 600))) { if (opt.began) opt.began(false); return; }
    const src = ac.createBufferSource(), g = ac.createGain(), item = { name, src, g, alive: opt.alive || null, till: 0, pan: null, side: null, fade: opt.fade || 0, gone: opt.gone || null, t0: ac.currentTime, from: 0 };
    const level = (s.v == null ? 1 : s.v) * (opt.vol == null ? 1 : opt.vol);
    src.buffer = buf; if (opt.rate) src.playbackRate.value = opt.rate;
    if (opt.fade) { g.gain.value = 0.0001; g.gain.setTargetAtTime(level, ac.currentTime, opt.fade / 4); } else g.gain.value = level;
    // pan: a function that says where the sound is, from -1 (the left of the screen) to 1: the steps go with the walker
    if (opt.pan && ac.createStereoPanner) { item.pan = ac.createStereoPanner(); item.side = opt.pan; src.connect(g).connect(item.pan).connect(ac.destination); }
    else src.connect(g).connect(ac.destination);
    if (again) { src.loop = true; if (s.loop) { src.loopStart = s.loop[0]; src.loopEnd = s.loop[1]; } if (opt.secs) item.till = ac.currentTime + opt.secs; }
    src.onended = () => { SND.live = SND.live.filter(x => x !== item); };
    const span = s.loop ? s.loop[1] - s.loop[0] : buf.duration; item.from = again ? ((+opt.from || 0) % span + span) % span : 0;
    src.start(0, (again && s.loop ? s.loop[0] : 0) + item.from);
    SND.live.push(item); sndWatch(); if (opt.began) opt.began(true);
    if (window.FQ_TEST) (window.FQ_TEST.snd = window.FQ_TEST.snd || []).push(sndFile(name, k) + (again ? "~" : ""));
  });
  return true;
}
/* ---------- motion (Avsha, 2026-11-14: "the girls react well to animations and interesting graphics") ----------
 * One canvas over the page (#fx) carries the short effects: sparks, a ring off a right answer, motes that fly from
 * the answer to its place on the round's bar, a comet at a streak of three and five. They stop drawing when done. */
const FX = { parts: [], acts: [], on: false };
function fxRun() {
  if (FX.on) return;
  FX.on = true;
  const cv = $("#fx"), ctx = cv.getContext("2d"), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  (function frame() {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    ctx.globalCompositeOperation = "lighter";
    FX.parts = FX.parts.filter(p => p.life > 0);
    for (const p of FX.parts) {
      p.vy += 0.16; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.life -= p.decay; p.rot += 0.1;
      ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c;
      if (p.sq) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillRect(-p.s, -p.s / 2, p.s * 2, p.s); ctx.restore(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    const now = performance.now();
    FX.acts = FX.acts.filter(a => a(ctx, now));
    ctx.globalAlpha = 1;
    if (FX.parts.length || FX.acts.length) requestAnimationFrame(frame);
    else { ctx.clearRect(0, 0, innerWidth, innerHeight); FX.on = false; }
  })();
}
function sparks(x, y, colors, n, power) {
  if (REDUCED) return;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * power;
    FX.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * 0.35, life: 1, decay: 0.012 + Math.random() * 0.02,
                    s: 1.5 + Math.random() * 3, c: colors[i % colors.length], sq: Math.random() < 0.4, rot: Math.random() * 6 });
  }
  fxRun();
}
function ring(x, y, color, size) {
  if (REDUCED) return;
  const t0 = performance.now();
  FX.acts.push((ctx, now) => {
    const k = (now - t0) / 560; if (k >= 1) return false;
    const e = 1 - Math.pow(1 - k, 3);
    ctx.globalAlpha = (1 - k) * 0.85; ctx.strokeStyle = color; ctx.lineWidth = 3 * (1 - k) + 0.6;
    ctx.beginPath(); ctx.arc(x, y, 14 + e * (size || 110), 0, 7); ctx.stroke();
    return true;
  });
  fxRun();
}
/* Motes with short tails, from (x0, y0) along an arc to (x1, y1). */
function streamTo(x0, y0, x1, y1, colors, n) {
  if (REDUCED) return;
  const t0 = performance.now();
  const motes = Array.from({ length: n }, (_, i) => ({ d: i * 26 + Math.random() * 50, bx: (Math.random() - 0.5) * 240, by: -30 - Math.random() * 110,
                                                       c: colors[i % colors.length], s: 1.8 + Math.random() * 2.2 }));
  FX.acts.push((ctx, now) => {
    let alive = false;
    for (const m of motes) {
      const k = (now - t0 - m.d) / 640;
      if (k >= 1) continue;
      alive = true;
      if (k < 0) continue;
      const mx = (x0 + x1) / 2 + m.bx, my = Math.min(y0, y1) + m.by;
      for (let j = 0; j < 7; j++) {
        const u = Math.max(0, k - j * 0.03), e = u * u * (3 - 2 * u), v = 1 - e;
        ctx.globalAlpha = (1 - j / 7) * 0.9; ctx.fillStyle = m.c;
        ctx.beginPath(); ctx.arc(v * v * x0 + 2 * v * e * mx + e * e * x1, v * v * y0 + 2 * v * e * my + e * e * y1, m.s * (1 - j / 9), 0, 7); ctx.fill();
      }
    }
    return alive;
  });
  fxRun();
}
function comet(colors) {
  if (REDUCED) return;
  const t0 = performance.now(), y = innerHeight * (0.13 + Math.random() * 0.08), W = innerWidth;
  FX.acts.push((ctx, now) => {
    const k = (now - t0) / 800; if (k >= 1) return false;
    const x = -60 + (W + 300) * (k * k * (3 - 2 * k)), g = ctx.createLinearGradient(x - 240, 0, x, 0);
    g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.75, colors[1]); g.addColorStop(1, "#ffffff");
    ctx.globalAlpha = Math.sin(k * Math.PI); ctx.strokeStyle = g; ctx.lineWidth = 3.5; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x - 240, y + 34 * (1 - k)); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill();
    return true;
  });
  fxRun();
}

/* The living aura: her three colours as slow smoke, drawn by a small shader on a canvas behind everything. It is
 * the round's mood: it brightens and quickens as right answers follow each other, a ring runs through it from each
 * one, a miss drains it grey for a moment, and a perfect day turns it gold. Drawn about 120 px across and stretched
 * (smoke has no detail to lose), every second frame, and not at all while the page is hidden: light enough for the
 * oldest of the three phones. Without WebGL, or with reduced motion, the three drifting discs stay as they were. */
const AURA_FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 R; uniform float T, E, D, G, K; uniform vec3 A, B, C; uniform vec3 P[3];
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return v; }
void main(){
  vec2 p = (gl_FragCoord.xy - .5 * R) / min(R.x, R.y);
  vec2 q = vec2(fbm(p * 1.25 + vec2(0., T)), fbm(p * 1.25 + vec2(5.2, -T * .8)));
  vec2 r = vec2(fbm(p * 1.5 + 2.4 * q + vec2(1.7, 9.2) + .6 * T), fbm(p * 1.5 + 2.4 * q + vec2(8.3, 2.8) - .5 * T));
  float f = fbm(p * 1.1 + 2.2 * r);
  vec3 col = mix(A, B, smoothstep(.3, .68, f));
  col = mix(col, C, smoothstep(.45, .95, length(q)) * .75);
  col = mix(col, vec3(.95, .77, .42), G * smoothstep(.35, .8, r.x));
  // wisps of light on near black: the first version sat between 0.1 and 0.4 everywhere and read as one flat colour
  float l = smoothstep(.1, .6, 1.5 * f * f * f + f * r.y);
  float lum = (.05 + .8 * l) * (.6 + .6 * E) * (1. - .45 * K);
  lum *= 1. - .28 * dot(p, p);
  for (int i = 0; i < 3; i++) {
    float age = P[i].z;
    if (age >= 0.) { float d = distance(p, P[i].xy), w = (d - age * 1.5) * 5.5; float ringv = exp(-w * w) * exp(-age * 2.4); lum += ringv * .8; col = mix(col, vec3(1.), ringv * .3); }
  }
  col *= lum;
  float g = dot(col, vec3(.3, .59, .11));
  col = mix(col, vec3(g) * .55, D);
  gl_FragColor = vec4(col + vec3(.035, .035, .058), 1.);
}`;
const hex3 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const GLA = { gl: null, e: 0.3, eTo: 0.3, dim: 0, gold: 0, calm: 0, calmTo: 0, pulses: [], col: null, colTo: null, phase: Math.random() * 40 };
/* energy 0-1 (how alive), calm 0-1 (dimmer, under text to read), dim and gold: a moment that fades by itself */
function auraMood(m) {
  if (m.energy != null) GLA.eTo = m.energy;
  if (m.calm != null) GLA.calmTo = m.calm;
  if (m.dim != null) GLA.dim = m.dim;
  if (m.gold != null) GLA.gold = m.gold;
}
function auraPulse(x, y) { GLA.pulses.push({ x, y, t: performance.now() }); if (GLA.pulses.length > 3) GLA.pulses.shift(); }
function auraStart() {
  if (REDUCED || GLA.gl) return;
  const cv = document.createElement("canvas");
  cv.id = "auragl"; cv.setAttribute("aria-hidden", "true");
  let gl = null;
  try { gl = cv.getContext("webgl", { antialias: false, alpha: false, depth: false, powerPreference: "low-power" }); } catch (e) { gl = null; }
  if (!gl) return;
  const shader = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
  const vs = shader(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"), fs = shader(gl.FRAGMENT_SHADER, AURA_FS);
  if (!vs || !fs) return;
  const pr = gl.createProgram();
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
  gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, "p");
  gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  const U = {}; ["R", "T", "E", "D", "G", "K", "A", "B", "C"].forEach(n => { U[n] = gl.getUniformLocation(pr, n); });
  U.P = gl.getUniformLocation(pr, "P[0]");
  let across = 120, seen = 0, spent = 0;
  const fit = () => { const k = across / Math.min(innerWidth, innerHeight); cv.width = Math.max(48, Math.round(innerWidth * k)); cv.height = Math.max(48, Math.round(innerHeight * k)); gl.viewport(0, 0, cv.width, cv.height); };
  fit(); window.addEventListener("resize", fit);
  document.body.insertBefore(cv, document.body.firstChild);
  document.documentElement.classList.add("gl");
  cv.addEventListener("webglcontextlost", () => { GLA.gl = null; cv.remove(); document.documentElement.classList.remove("gl"); });
  GLA.gl = gl;
  let last = performance.now(), odd = false;
  const P = new Float32Array(9);
  (function frame(now) {
    if (!GLA.gl) return;
    requestAnimationFrame(frame);
    odd = !odd;
    if (document.hidden || odd || GLA.off) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    // A phone that cannot keep up (under 20 frames a second over its first 60) gets a smaller picture, and if that
    // is still too much, the drifting discs it had before.
    if (seen >= 0 && dt < 0.1 && ++seen && (spent += dt) && seen === 60) {
      if (spent / 60 <= 0.05) seen = -1;
      else if (across > 80) { across = 72; fit(); seen = 0; spent = 0; }
      else { GLA.gl = null; cv.remove(); document.documentElement.classList.remove("gl"); return; }
    }
    GLA.e += (GLA.eTo - GLA.e) * Math.min(1, dt * 2.5); GLA.calm += (GLA.calmTo - GLA.calm) * Math.min(1, dt * 3);
    GLA.dim = Math.max(0, GLA.dim - dt * 1.1); GLA.gold = Math.max(0, GLA.gold - dt * 0.12);
    GLA.phase += dt * (0.05 + 0.13 * GLA.e);
    if (GLA.colTo) GLA.col = GLA.col ? GLA.col.map((c, i) => c.map((v, j) => v + (GLA.colTo[i][j] - v) * Math.min(1, dt * 2))) : GLA.colTo;
    const m = Math.min(innerWidth, innerHeight);
    for (let i = 0; i < 3; i++) {
      const pu = GLA.pulses[i], age = pu ? (now - pu.t) / 1000 : -1;
      P[i * 3] = pu ? (pu.x - innerWidth / 2) / m : 0; P[i * 3 + 1] = pu ? (innerHeight / 2 - pu.y) / m : 0; P[i * 3 + 2] = age > 2.5 ? -1 : age;
    }
    const c = GLA.col || [[.66, .33, .97], [.93, .28, .6], [.39, .4, .95]];
    gl.uniform2f(U.R, cv.width, cv.height); gl.uniform1f(U.T, GLA.phase);
    gl.uniform1f(U.E, GLA.e); gl.uniform1f(U.D, GLA.dim); gl.uniform1f(U.G, Math.min(1, GLA.gold)); gl.uniform1f(U.K, GLA.calm);
    gl.uniform3fv(U.A, c[0]); gl.uniform3fv(U.B, c[1]); gl.uniform3fv(U.C, c[2]); gl.uniform3fv(U.P, P);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  })(last);
}
/* the voices this phone has for English: the list comes a moment after it is first asked for */
const enVoices = () => { try { return "speechSynthesis" in window ? speechSynthesis.getVoices().filter(v => /^en[-_]?/i.test(v.lang)) : []; } catch (e) { return []; } };
if ("speechSynthesis" in window) { enVoices(); try { speechSynthesis.addEventListener("voiceschanged", enVoices); } catch (e) { /* an older Safari: the list is there when asked again */ } }
function speak(text) {
  try { const u = new SpeechSynthesisUtterance(plain(text).replace(/_{2,}/g, "blank")); u.lang = "en-US"; u.rate = 0.95; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* no voice */ }
}

/* ---------- a generative piece a day, for the portfolio ---------- */
/* Her artwork of the day: the same seed gives the same piece. artPlan lays it out, artDraw paints it with the first
 * k shapes arrived (each grows into place) and, with a time, breathing a little. On the result screen it assembles
 * shape by shape and then stays alive; the month's small tiles are the finished piece, still. */
function artPlan(seed, pal, score, W, H) {
  const r = rng(hash(seed)), u = Math.min(W, H), plan = { gx: W * r(), gy: H * r(), shapes: [], gold: null };
  for (let i = 0, n = 3 + score * 2; i < n; i++) {
    const c = pal[Math.floor(r() * pal.length)], kind = Math.floor(r() * 4), al = 0.45 + r() * 0.45, x = W * r(), y = H * r(), rot = r() * Math.PI;
    const sh = { c, kind, al, x, y, rot };
    if (kind === 0) sh.rad = u * (0.06 + r() * 0.22);
    else if (kind === 1) { sh.lw = u * (0.02 + r() * 0.05); sh.rad = u * (0.15 + r() * 0.3); sh.sweep = Math.PI * (0.4 + r()); }
    else if (kind === 2) sh.w = u * (0.1 + r() * 0.4);
    plan.shapes.push(sh);
  }
  if (score >= 5) plan.gold = { x: W * (0.25 + r() * 0.5), y: H * (0.25 + r() * 0.5) };
  return plan;
}
const easeOut = x => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
function artDraw(ctx, plan, pal, W, H, k, t) {
  const u = Math.min(W, H);
  ctx.globalAlpha = 1; ctx.fillStyle = "#0E0E16"; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(plan.gx, plan.gy, 0, W / 2, H / 2, Math.max(W, H) * 0.8);
  g.addColorStop(0, pal[0] + "66"); g.addColorStop(1, "#0E0E1600");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  plan.shapes.forEach((sh, i) => {
    const e = easeOut(k - i);
    if (e <= 0) return;
    const dx = t ? Math.sin(t * 0.5 + i * 1.7) * u * 0.012 : 0, dy = t ? Math.cos(t * 0.4 + i * 2.3) * u * 0.012 : 0, dr = t ? Math.sin(t * 0.3 + i) * 0.03 : 0;
    ctx.globalAlpha = sh.al * e; ctx.fillStyle = sh.c; ctx.strokeStyle = sh.c;
    ctx.save(); ctx.translate(sh.x + dx, sh.y + dy + (1 - e) * u * 0.08); ctx.rotate(sh.rot + dr + (1 - e) * 0.6);
    if (sh.kind === 0) { ctx.beginPath(); ctx.arc(0, 0, sh.rad * (0.2 + 0.8 * e), 0, 7); ctx.fill(); }
    else if (sh.kind === 1) { ctx.lineWidth = sh.lw; ctx.beginPath(); ctx.arc(0, 0, sh.rad, 0, sh.sweep * e); ctx.stroke(); }
    else if (sh.kind === 2) ctx.fillRect(-sh.w / 2 * e, -sh.w / 6, sh.w * e, sh.w / 3);
    else {
      ctx.lineWidth = Math.max(1, u * 0.008);
      for (let j = 0; j < 6; j++) { const le = easeOut((k - i) * 1.7 - j * 0.12); ctx.beginPath(); ctx.moveTo(-u * 0.3, j * u * 0.03); ctx.lineTo(-u * 0.3 + u * 0.6 * le, j * u * 0.03); ctx.stroke(); }
    }
    ctx.restore();
  });
  const ge = plan.gold ? easeOut((k - plan.shapes.length) * 0.8) : 0;
  if (ge > 0) {
    ctx.globalAlpha = 0.95; ctx.strokeStyle = "#F2C56B"; ctx.lineWidth = Math.max(1.5, u * 0.012);
    ctx.beginPath(); ctx.arc(plan.gold.x, plan.gold.y, u * 0.12, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ge); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
function drawArt(cv, seed, pal, score) {
  artDraw(cv.getContext("2d"), artPlan(seed, pal, score, cv.width, cv.height), pal, cv.width, cv.height, 99, 0);
}
/* A canvas that draws while it is on the page, at most `fps` times a second. draw(seconds since it began). */
function animate(cv, draw, fps) {
  if (REDUCED) { draw(60); return; }
  const t0 = performance.now(), gap = 1000 / (fps || 60);
  let last = 0;
  (function frame(now) {
    if (!cv.isConnected) return;
    requestAnimationFrame(frame);
    if (document.hidden || now - last < gap - 4) return;
    last = now; draw((now - t0) / 1000);
  })(t0);
}
function liveArt(cv, seed, pal, score) {
  const ctx = cv.getContext("2d"), plan = artPlan(seed, pal, score, cv.width, cv.height), n = plan.shapes.length + 2;
  animate(cv, t => artDraw(ctx, plan, pal, cv.width, cv.height, t >= 50 ? 99 : Math.max(0, t - 0.6) * (n / 2.6), t >= 50 ? 0 : t), 30);
}
function paintArt(root) {
  $$("canvas[data-art]", root).forEach(cv => {
    const [seed, aura, score] = cv.dataset.art.split("~"), pal = AURAS[aura] ? AURAS[aura].c : AURAS.orchid.c;
    if (cv.closest(".piece")) liveArt(cv, seed, pal, +score); else drawArt(cv, seed, pal, +score);
  });
  $$("canvas.appar", root).forEach(liveAppar);
  $$("canvas.stagecv", root).forEach(liveStage);
  $$("canvas.sky", root).forEach(liveSky);
  $$("canvas.luckcv", root).forEach(liveLuck);
  $$("canvas.wreathcv", root).forEach(liveWreath);
  $$("canvas.spin", root).forEach(liveSpin);
  $$(".bcard-fig", root).forEach(liveCard);
  $$("[data-count]", root).forEach((el, i) => countUp(el, +el.dataset.count, el.dataset.dec == null ? 2 : +el.dataset.dec, 500 + i * 450));
}
function countUp(el, to, dec, delay) {
  if (REDUCED) { el.textContent = to.toFixed(dec); return; }
  el.textContent = (0).toFixed(dec);
  setTimeout(() => {
    const t0 = performance.now();
    (function step(now) { const k = Math.min(1, (now - t0) / 800); el.textContent = (to * easeOut(k)).toFixed(dec); if (k < 1 && el.isConnected) requestAnimationFrame(step); })(t0);
  }, delay);
}
const sized = cv => { const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight, ctx = cv.getContext("2d");
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = "round"; ctx.lineJoin = "round"; return { ctx, W, H }; };
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
/* The gymnast's result: the day's apparatus, performed in her colours as long as the screen is open. Rope, hoop,
 * ball, clubs, ribbon (APPARATUS); how wide it moves follows her execution score, and a perfect day is in gold. */
function liveAppar(cv) {
  const { ctx, W, H } = sized(cv), kind = +cv.dataset.appar, amp = 0.55 + 0.45 * Math.min(1, (+cv.dataset.e || 0) / 10), gold = cv.dataset.gold === "1";
  const grad = ctx.createLinearGradient(0, 0, W, 0);
  grad.addColorStop(0, gold ? "#F2C56B" : cssVar("--a1")); grad.addColorStop(0.5, cssVar("--a2")); grad.addColorStop(1, gold ? "#FFE9B0" : cssVar("--a3"));
  const ghosts = (n, step, fn) => { for (let g = n; g >= 0; g--) { ctx.globalAlpha = g ? 0.5 * Math.pow(1 - g / (n + 1), 2) : 1; fn(g * step, g); } ctx.globalAlpha = 1; };
  animate(cv, t => {
    ctx.clearRect(0, 0, W, H); ctx.strokeStyle = grad; ctx.fillStyle = grad;
    if (kind === 4) {            // ribbon: the stick's tip draws loops, and a band follows it, turning over as it goes
      const mid = x => [W / 2 + Math.cos(x * 1.7) * W * 0.34 * amp + Math.cos(x * 3.9) * W * 0.06, H / 2 + Math.sin(x * 2.5) * H * 0.3 * amp + Math.sin(x * 4.7) * H * 0.1];
      let prev = null;
      for (let i = 0, N = 70; i < N; i++) {
        const x = t - i * 0.02, a = mid(x), b = mid(x - 0.02), ang = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
        const sway = Math.sin(i * 0.28 - t * 7) * Math.min(11, i * 0.5), half = 1 + 7.5 * Math.abs(Math.cos(i * 0.16 - t * 2.4));
        const c = [a[0] + Math.cos(ang) * sway, a[1] + Math.sin(ang) * sway], e = [[c[0] + Math.cos(ang) * half, c[1] + Math.sin(ang) * half], [c[0] - Math.cos(ang) * half, c[1] - Math.sin(ang) * half]];
        if (prev) { ctx.globalAlpha = 0.92 * Math.pow(1 - i / N, 1.2); ctx.beginPath(); ctx.moveTo(prev[0][0], prev[0][1]); ctx.lineTo(e[0][0], e[0][1]); ctx.lineTo(e[1][0], e[1][1]); ctx.lineTo(prev[1][0], prev[1][1]); ctx.fill(); }
        prev = e;
      }
      ctx.globalAlpha = 1; const tip = mid(t), hand = mid(t + 0.09);
      ctx.strokeStyle = "rgba(255,255,255,.85)"; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.lineTo(tip[0] + (hand[0] - tip[0]) * 1.6, tip[1] + (hand[1] - tip[1]) * 1.6 + 10); ctx.stroke(); ctx.strokeStyle = grad;
    } else if (kind === 1) {     // hoop: tossed and spinning
      ghosts(6, 0.04, (back, g) => {
        const x = t - back, cx = W / 2 + Math.sin(x * 0.9) * W * 0.3, cy = H * 0.62 - Math.abs(Math.sin(x * 1.6)) * H * 0.24 * amp, R = H * 0.34;
        ctx.lineWidth = g ? 1.8 : 4.2; ctx.beginPath(); ctx.ellipse(cx, cy, Math.max(1.5, R * Math.abs(Math.cos(x * 3.4))), R, Math.sin(x * 1.3) * 0.5, 0, 7); ctx.stroke();
      });
    } else if (kind === 2) {     // ball: thrown from hand to hand in high arcs, turning, with the path it took behind it
      const pos = x => { const u = x * 0.62, ph = u - Math.floor(u), dir = Math.floor(u) % 2 ? -1 : 1; return [W / 2 + dir * (ph - 0.5) * W * 0.62, H - 30 - Math.sin(ph * Math.PI) * (H - 62) * amp]; };
      const r = H * 0.14, c = pos(t);
      ctx.lineWidth = 2;
      for (let i = 1; i < 26; i++) { const a = pos(t - i * 0.022), b = pos(t - (i + 1) * 0.022); if (Math.abs(a[0] - b[0]) > 40) continue; ctx.globalAlpha = 0.5 * (1 - i / 26); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.clip();        // a band round it, so the turning shows
      ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.ellipse(c[0], c[1], r, Math.max(0.5, r * Math.abs(Math.sin(t * 3.1))), t * 1.4, 0, 7); ctx.stroke();
      const hl = ctx.createRadialGradient(c[0] - r * 0.35, c[1] - r * 0.4, 0, c[0], c[1], r); hl.addColorStop(0, "rgba(255,255,255,.55)"); hl.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = hl; ctx.fillRect(c[0] - r, c[1] - r, 2 * r, 2 * r); ctx.restore(); ctx.strokeStyle = grad; ctx.fillStyle = grad;
    } else if (kind === 3) {     // clubs: two, turning in opposite hands, tossed in turn
      [-1, 1].forEach(side => ghosts(6, 0.022, (back, g) => {
        const x = t - back, cx = W / 2 + side * W * 0.2 + Math.sin(x * 1.1) * 12, cy = H * 0.56 - Math.pow(Math.abs(Math.sin(x * 1.5 + (side > 0 ? 1.57 : 0))), 2) * H * 0.26 * amp;
        const a = x * 7.5 * side, L = H * 0.3, ex = cx + Math.cos(a) * L, ey = cy + Math.sin(a) * L, sx = cx - Math.cos(a) * L * 0.45, sy = cy - Math.sin(a) * L * 0.45;
        ctx.lineWidth = g ? 2 : 3.2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.beginPath(); ctx.arc(ex, ey, g ? 4 : 6.5, 0, 7); ctx.fill();
        if (!g) { ctx.beginPath(); ctx.arc(sx, sy, 2.6, 0, 7); ctx.fill(); }
      }));
    } else {                     // rope: turning between two hands, thick as it comes to the front
      const x0 = W * 0.2, x1 = W * 0.8, y0 = H * 0.42;
      ghosts(7, 0.028, (back, g) => {
        const ph = (t - back) * 6.2, depth = (Math.sin(ph) + 1) / 2, sag = Math.cos(ph) * H * 0.5 * amp;
        ctx.lineWidth = (g ? 1.2 : 1.6) + 2.6 * depth; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(W / 2, y0 + sag * 2, x1, y0); ctx.stroke();
      });
      [x0, x1].forEach(x => { ctx.beginPath(); ctx.arc(x, y0, 4.5, 0, 7); ctx.fill(); });
    }
    if (gold) for (let i = 0; i < 9; i++) {   // a perfect routine glitters
      const a = Math.max(0, Math.sin(t * 2.2 + i * 2.1)), x = W * (0.08 + 0.84 * ((i * 0.618) % 1)), y = H * (0.12 + 0.76 * ((i * 0.383 + 0.2) % 1));
      ctx.globalAlpha = a * 0.9; ctx.fillStyle = "#FFE9B0"; ctx.beginPath(); ctx.arc(x, y, 1.2 + a * 1.6, 0, 7); ctx.fill(); ctx.fillStyle = grad; ctx.globalAlpha = 1;
    }
  }, 60);
}
/* The stage: spotlights sweeping in her colours, the sound in bars (as many lit as she got right), the crowd's
 * lights below, and fireworks over an encore. */
function liveStage(cv) {
  const { ctx, W, H } = sized(cv), lit = +cv.dataset.lit || 6, tier = +cv.dataset.tier || 0, cols = [cssVar("--a1"), cssVar("--a2"), cssVar("--a3")];
  const N = 26, bw = W / N, crowd = 14 + tier * 10, r = rng(hash("stage" + TODAY));
  const dots = Array.from({ length: crowd }, () => ({ x: r(), y: r(), p: r() * 6 }));
  animate(cv, t => {
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < 2 + Math.min(2, tier); i++) {   // beams
      const x0 = W * (0.15 + 0.7 * i / Math.max(1, 1 + Math.min(2, tier))), a = Math.sin(t * (0.5 + i * 0.13) + i * 2.1) * 0.5, x1 = x0 + Math.tan(a) * H;
      const g = ctx.createLinearGradient(x0, 0, x1, H); g.addColorStop(0, cols[i % 3] + "88"); g.addColorStop(1, cols[i % 3] + "00");
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x0 - 3, 0); ctx.lineTo(x0 + 3, 0); ctx.lineTo(x1 + H * 0.22, H); ctx.lineTo(x1 - H * 0.22, H); ctx.fill();
    }
    ctx.globalCompositeOperation = "source-over";
    const base = H - 22, bars = ctx.createLinearGradient(0, base, 0, base - H * 0.5); bars.addColorStop(0, cols[0]); bars.addColorStop(1, cols[1]);
    for (let i = 0; i < N; i++) {                        // the sound
      const on = i < lit, h = on ? H * 0.5 * (0.18 + 0.82 * Math.abs(Math.sin(t * (2.1 + (i % 5) * 0.6) + i * 1.3)) * Math.abs(Math.sin(t * 0.9 + i * 0.37))) : H * 0.05;
      ctx.fillStyle = on ? bars : "rgba(255,255,255,.13)"; ctx.fillRect(i * bw + 1.5, base - h, bw - 3, h);
    }
    for (const d of dots) {                              // the crowd's lights
      ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + d.p)); ctx.fillStyle = "#FFF3D6";
      ctx.beginPath(); ctx.arc(W * (0.04 + 0.92 * d.x) + Math.sin(t * 1.2 + d.p) * 3, base + 5 + d.y * 14, 1.5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (tier === 3) for (let b = 0; b < 2; b++) {         // encore
      const cyc = (t / 1.5 + b * 0.5), n = Math.floor(cyc), age = cyc - n, rr = rng(hash("fw" + n + b)), cx = W * (0.2 + 0.6 * rr()), cy = H * (0.15 + 0.25 * rr()), c = b ? "#F2C56B" : cols[n % 3];
      for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = easeOut(age) * H * 0.3; ctx.globalAlpha = Math.max(0, 1 - age * 1.15); ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d + age * age * 14, 2, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
    }
  }, 60);
}
/* The map's sky: a star for every topic her class has reached, in a cluster for each subject. A topic she has begun
 * is a coloured star, one she knows is bright, and the known ones of a subject are joined into its constellation. A
 * topic that became known since she last looked flares up. */
function liveSky(cv) {
  const { ctx, W, H } = sized(cv), p = me(), map = knowMap(p), cols = [cssVar("--a1"), cssVar("--a2")];
  L.sky = L.sky || {};
  const seen = new Set(L.sky[p.id] || []), first = !L.sky[p.id], nowKnown = [], cn = Math.ceil(map.length / 2) || 1, stars = [];
  map.forEach((x, i) => {
    const row = i % 2, col = Math.floor(i / 2), r = rng(hash("sky|" + x.pool));
    const cx = W * ((col + 0.5 + (row ? 0.28 : -0.05)) / (cn + 0.25)), cy = H * (row ? 0.7 : 0.3) + (r() - 0.5) * 16, spin = r() * 6;
    x.at = [cx, cy];
    x.topics.forEach((tp, j) => {
      const a = spin + j * 2.39996, d = 7 + 11.5 * Math.sqrt(j + 0.3), key = x.pool + "|" + tp.t;
      const st = { x: Math.max(8, Math.min(W - 8, cx + Math.cos(a) * d * 1.25)), y: Math.max(8, Math.min(H - 20, cy + Math.sin(a) * d * 0.85)), n: tp.n, ph: r() * 6, i: stars.length, g: i,
                   fade: !!tp.fade, nova: tp.n >= KNOW && !tp.fade && !seen.has(key) && !first };
      if (tp.n >= KNOW && !tp.fade) nowKnown.push(key);
      stars.push(st);
    });
  });
  L.sky[p.id] = nowKnown; save();
  const lines = map.map((x, i) => stars.filter(st => st.g === i && st.n >= KNOW && !st.fade).sort((a, b) => Math.atan2(a.y - x.at[1], a.x - x.at[0]) - Math.atan2(b.y - x.at[1], b.x - x.at[0])));
  const novas = stars.filter(st => st.nova);
  if (novas.length && !REDUCED) setTimeout(() => { if (!cv.isConnected) return; const b = cv.getBoundingClientRect(); novas.forEach(st => sparks(b.left + st.x, b.top + st.y, [cols[0], cols[1], "#ffffff", "#F2C56B"], 40, 4)); SFX.good(); }, 1500);
  animate(cv, t => {
    ctx.clearRect(0, 0, W, H);
    lines.forEach(ls => {                                 // the constellations draw themselves
      if (ls.length < 2) return;
      const k = Math.max(0, Math.min(1, (t - 0.9) / 1.4)) * (ls.length - 1);
      ctx.strokeStyle = "rgba(255,255,255,.34)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ls[0].x, ls[0].y);
      for (let i = 1; i < ls.length; i++) { const e = Math.max(0, Math.min(1, k - (i - 1))); if (e <= 0) break; ctx.lineTo(ls[i - 1].x + (ls[i].x - ls[i - 1].x) * e, ls[i - 1].y + (ls[i].y - ls[i - 1].y) * e); }
      ctx.stroke();
    });
    for (const st of stars) {
      const born = Math.max(0, Math.min(1, (t - st.i * 0.022) / 0.5)), tw = 0.72 + 0.28 * Math.sin(t * (1.1 + (st.i % 4) * 0.35) + st.ph);
      if (!born) continue;
      if (st.fade) {   // a star that has faded: its outline, breathing slowly, waiting to be lit again
        const R = (5.5 + 1.2 * Math.sin(t * 0.9 + st.ph)) * born;
        ctx.globalAlpha = born * 0.5; ctx.strokeStyle = cols[st.i % 2]; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(st.x, st.y, R, 0, 7); ctx.stroke();
        ctx.globalAlpha = born * 0.35; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(st.x, st.y, 1.4, 0, 7); ctx.fill();
      } else if (st.n >= KNOW) {
        const fl = st.nova ? Math.max(0, 1 - Math.abs(t - 1.6) / 0.9) : 0, R = (11 + 3 * tw + fl * 26) * born, g = ctx.createRadialGradient(st.x, st.y, 0, st.x, st.y, R);
        g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.18, cols[st.i % 2] + "cc"); g.addColorStop(1, cols[st.i % 2] + "00");
        ctx.globalAlpha = born * (0.75 + 0.25 * tw); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(st.x, st.y, R, 0, 7); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.lineWidth = 1; const f = (5 + 3 * tw + fl * 16) * born;
        ctx.beginPath(); ctx.moveTo(st.x - f, st.y); ctx.lineTo(st.x + f, st.y); ctx.moveTo(st.x, st.y - f); ctx.lineTo(st.x, st.y + f); ctx.stroke();
      } else if (st.n > 0) {
        ctx.globalAlpha = born * (0.55 + 0.4 * tw); ctx.fillStyle = cols[st.n - 1] || cols[0]; ctx.beginPath(); ctx.arc(st.x, st.y, 1.6 + st.n * 0.7, 0, 7); ctx.fill();
        ctx.globalAlpha = born * 0.18; ctx.beginPath(); ctx.arc(st.x, st.y, 5 + st.n * 1.5, 0, 7); ctx.fill();
      } else { ctx.globalAlpha = born * 0.3 * tw; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.arc(st.x, st.y, 1.1, 0, 7); ctx.fill(); }
    }
    const sh = (t % 9) / 0.7;                               // now and then, a shooting star
    if (sh < 1) { const x = W * 0.9 - sh * W * 0.5, y = 10 + sh * H * 0.3, g = ctx.createLinearGradient(x + 40, y - 24, x, y); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(255,255,255,.8)");
      ctx.globalAlpha = Math.sin(sh * Math.PI); ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x + 40, y - 24); ctx.lineTo(x, y); ctx.stroke(); }
    ctx.globalAlpha = Math.max(0, Math.min(1, t / 0.8)) * 0.55; ctx.fillStyle = "#F3F1F7"; ctx.font = '500 11px Heebo, system-ui, sans-serif'; ctx.textAlign = "center";
    map.forEach(x => ctx.fillText(SUBJ[subjOf(x.pool)] || "", x.at[0], Math.min(H - 5, x.at[1] + 46)));
    ctx.globalAlpha = 1;
  }, 30);
}
/* ---------- the app's art (Avsha, 2026-11-26: "elevate the app's design, added animations, appealing graphics") ----------
 * Objects that Meshy made for the app and tools/art.py cut: a gold token coin, a laurel wreath, a crown, a black card,
 * an emblem for each subject, and a piece of her own for each girl's kind of result (a palette, a rhythmic gymnast's
 * hoop, ball and clubs, a stage microphone). The coin, the crown and the pieces are 3D models, and no 3D engine runs
 * here: each was drawn once from every side (tools/spin) into one sheet, eight views a row, and a canvas shows the
 * view for its angle, blended with the next (liveSpin). The pictures are in art/; the service worker keeps them for
 * good, so a changed picture gets a new name. Each has what the app drew before it as a fallback: a picture that
 * has not arrived (a first opening with no signal) leaves the screen as it was. */
const ART = window.FQ_ART_BASE || new URL("art/", location.href).href;
const artImg = (() => {
  const kept = {};
  const get = rel => kept[rel] || (kept[rel] = new Promise((ok, no) => {
    const im = new Image();
    im.decoding = "async"; im.onload = () => ok(im); im.onerror = () => { delete kept[rel]; no(new Error("no picture: " + rel)); };
    im.src = ART + rel;
  }));
  get.drop = rel => { delete kept[rel]; };   // let go of one (a creature's long motion, once played): it is fetched again when wanted
  return get;
})();
/* A picture in the page. One that fails is taken out, and its parent loses "pic", so the CSS shows what was there before. */
const pic = (rel, cls) => `<img class="${cls || ""}" data-pic src="${ART}${rel}" alt="" decoding="async">`;
document.addEventListener("error", e => {
  const t = e.target;
  if (!t || t.tagName !== "IMG" || t.dataset.pic == null) return;
  if (t.classList.contains("world-img")) { const w = t.closest(".world"), scr = t.closest(".petscr"); if (w) w.remove(); worldMark(scr); return; }   // a world whose painting did not come: the aura, as before
  const par = t.parentNode; t.remove(); if (par && par.classList) par.classList.remove("pic");
}, true);
const emb = subj => SUBJ[subj] ? pic(`em/${subj}.webp`, "emb") : "";
/* The sheets of views: n of them, eight a row. The coin has two like faces, so its sheet is half a turn, edge to
 * edge, played twice a turn. */
const SPIN = {
  coin: { src: "spin/coin.webp", n: 24, half: true },
  crown: { src: "spin/crown.webp", n: 32 },
  palette: { src: "spin/palette.webp", n: 32 },
  gym: { src: "spin/gym.webp", n: 32 },
  mic: { src: "spin/mic.webp", n: 32 }
};
const PIECE = { portfolio: "palette", routine: "gym", stage: "mic" };
const PIECE_HE = { palette: "פלטת הצבעים", gym: "החישוק, הכדור והאלות", mic: "המיקרופון" };
const pieceOf = p => PIECE[p && p.flavor] || "";
const pieceCv = (p, cls, attrs) => pieceOf(p) ? `<canvas class="spin piece3d ${cls || ""}" data-spin="${pieceOf(p)}" ${attrs || ""} aria-hidden="true"></canvas>` : "";
/* A turning object. data-spin names it. data-turn is its idle speed in turns a second (0.1); data-rock sways it about
 * its front instead (the coin, whose face is the point); data-in is the spin it arrives with, in turns, coming to
 * rest on its front after data-ins seconds; data-hold holds all of it back, in seconds; data-drag lets a finger turn it. With
 * reduced motion it is its front, still. */
function liveSpin(cv) {
  const S = SPIN[cv.dataset.spin], ds = cv.dataset;
  if (!S || !cv.clientWidth) return;   // not shown (a short phone hides a popup's backdrop): its sheet is not fetched
  const idle = ds.turn == null ? 0.1 : +ds.turn, rock = +ds.rock || 0, entry = +ds.in || 0, ins = +ds.ins || 1.3, wait = +ds.hold || 0;
  const box = cv.closest(".coinbox");
  artImg(S.src).then(im => {
    if (!cv.isConnected) return;
    const { ctx, W, H } = sized(cv), fw = im.width / 8, side = Math.min(W, H), ox = (W - side) / 2, oy = (H - side) / 2, span = S.half ? 0.5 : 1;
    cv.classList.add("on"); if (box) box.classList.add("has3d");
    const put = (k, a) => { if (a < 0.004) return; k = ((k % S.n) + S.n) % S.n; ctx.globalAlpha = a; ctx.drawImage(im, (k % 8) * fw, Math.floor(k / 8) * fw, fw, fw, ox, oy, side, side); };
    const draw = turn => {
      const f = (((turn % span) + span) % span) / span * S.n, k = Math.floor(f), mix = f - k;
      ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = "lighter"; put(k, 1 - mix); put(k + 1, mix);   // two views that add up to one, edges and all
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };
    let ang = 0, vel = idle, held = null, last = 0, x0 = 0, a0 = 0, px = 0, pt = 0, free = 0;
    if (ds.drag && !REDUCED) {
      cv.style.touchAction = "pan-y";
      cv.addEventListener("pointerdown", e => { held = e.pointerId; x0 = px = e.clientX; a0 = ang; pt = performance.now(); vel = 0; free = 1; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* it still turns while the finger is on it */ } });
      cv.addEventListener("pointermove", e => {
        if (held !== e.pointerId) return;
        const now = performance.now(), dt = (now - pt) / 1000;
        ang = a0 + (e.clientX - x0) / side * 0.7;
        if (dt > 0.008) { vel = vel * 0.4 + (e.clientX - px) / side * 0.7 / dt * 0.6; px = e.clientX; pt = now; }
      });
      const up = e => { if (held === e.pointerId) { held = null; vel = Math.max(-2.5, Math.min(2.5, vel)); } };
      cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    }
    let drawn = -1;
    animate(cv, t => {
      if (REDUCED) { draw(0); return; }
      const dt = Math.min(0.1, t - last), u = t - wait; last = t;
      if (u < 0) { ctx.clearRect(0, 0, W, H); return; }
      let calm = false;
      if (held == null && !free && entry && u < ins) ang = -entry * Math.pow(1 - u / ins, 3);
      else if (held == null && !free && rock) { ang = rock * Math.sin((u - (entry ? ins : 0)) * 1.25); calm = true; }
      else if (held == null) { vel += (idle - vel) * (1 - Math.exp(-dt * 1.6)); ang += vel * dt; calm = Math.abs(vel - idle) < 0.03; }
      if (calm && t - drawn < 0.04) return;   // turning slowly, 24 pictures a second are plenty
      drawn = t; draw(ang);
    }, 60);
  }).catch(() => { cv.classList.add("none"); if (box) box.classList.add("flat"); });
}
/* The token's coin, in a ceremony: the 3D one spins in and comes to rest on its face. The coin drawn in CSS that the
 * app had before waits under it, and shows only if the sheet cannot be had. */
const coinBox = () => `<div class="coinbox" aria-hidden="true"><canvas class="spin coinspin" data-spin="coin" data-in="2.5" data-rock="0.045"></canvas>
  <div class="coin3d"><div class="face">${ICON.star.replace("<svg", '<svg fill="currentColor"')}</div><div class="face back"><span class="num">${+FAM.settings.tokenValue || 100}</span></div></div></div>`;
/* The wreath round her photo. The picture's clear middle, as shares of its width (tools/art.py prints them): the box
 * .wr is cut to the same shape in app.css, with her photo on that middle. Gold for what she has won; for a wish, the
 * same leaves in her own colours, shaded by the gold's light and dark. */
const WREATH = { cy: 0.443, r: 0.315, h: 0.948 };
const TINTS = {};
function tinted(im, cols) {
  const key = cols.join();
  if (TINTS[key]) return TINTS[key];
  const c = document.createElement("canvas"), W = c.width = im.width, H = c.height = im.height, x = c.getContext("2d");
  x.drawImage(im, 0, 0);
  try {
    const d = x.getImageData(0, 0, W, H), px = d.data, A = hex3(cols[0]), B = hex3(cols[1]);
    for (let y = 0, i = 0; y < H; y++) {
      const m = y / H, col = [0, 1, 2].map(j => A[j] * m + B[j] * (1 - m));   // her first colour at the foot, her second at the tips
      for (let k = 0; k < W; k++, i += 4) {
        if (!px[i + 3]) continue;
        const l = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255, sh = l < 0.6 ? 0.3 + l / 0.6 * 0.7 : 1, wh = l < 0.6 ? 0 : (l - 0.6) / 0.4 * 0.8;
        for (let j = 0; j < 3; j++) px[i + j] = (col[j] * sh * (1 - wh) + wh) * 255;
      }
    }
    x.putImageData(d, 0, 0);
  } catch (e) { /* a picture the page may not read (a preview opened from a file): it stays gold */ }
  return TINTS[key] = c;
}
const wreathed = (p, n, gold, crown) => {
  const a = AURAS[auraOf(p)] || AURAS.orchid;
  return `<span class="wr n${Math.min(3, n)}" style="--a1:${a.c[0]};--a2:${a.c[1]};--a3:${a.c[2]}"><canvas class="wreathcv" ${gold ? 'data-gold="1"' : ""} aria-hidden="true"></canvas>${avatar(p, "ring")}${
    crown ? `<canvas class="spin crownspin" data-spin="crown" data-in="1.25" data-ins="1.6" data-turn="0.09" data-hold="${crown}" style="animation-delay:${crown}s" aria-hidden="true"></canvas>` : ""}</span>`;
};
function liveWreath(cv) {
  const gold = cv.dataset.gold === "1", cs = getComputedStyle(cv), col = n => cs.getPropertyValue(n).trim();
  const cols = [col("--a1") || "#A855F7", col("--a2") || "#EC4899", col("--a3") || "#6366F1"];
  artImg("wreath.webp").then(im => {
    if (!cv.isConnected) return;
    const { ctx, W, H } = sized(cv), img = gold ? im : tinted(im, cols), glint = document.createElement("canvas"), g = glint.getContext("2d");
    glint.width = cv.width; glint.height = cv.height;
    animate(cv, t => {
      const k = REDUCED ? 1 : easeOut((t - 0.25) / 1.3);
      ctx.clearRect(0, 0, W, H);
      if (k <= 0) return;
      // it grows from the foot up
      ctx.save(); ctx.beginPath(); ctx.rect(0, H * (1 - k), W, H * k); ctx.clip();
      const sc = 0.9 + 0.1 * k; ctx.translate(W / 2, H); ctx.scale(sc, sc); ctx.translate(-W / 2, -H);
      ctx.drawImage(img, 0, 0, W, H); ctx.restore();
      // once grown, a light runs up the leaves now and then
      const ph = ((t - 1.7) % 3.6) / 1.2;
      if (REDUCED || t < 1.7 || ph >= 1) return;
      const gw = glint.width, gh = glint.height, at = 1.2 - ph * 1.4, band = g.createLinearGradient(0, gh * (at + 0.11), gw * 0.3, gh * (at - 0.11));
      band.addColorStop(0, "rgba(255,255,255,0)"); band.addColorStop(0.5, "rgba(255,255,255,.42)"); band.addColorStop(1, "rgba(255,255,255,0)");
      g.globalCompositeOperation = "source-over"; g.clearRect(0, 0, gw, gh); g.drawImage(img, 0, 0, gw, gh);
      g.globalCompositeOperation = "source-in"; g.fillStyle = band; g.fillRect(0, 0, gw, gh);
      ctx.globalCompositeOperation = "lighter"; ctx.drawImage(glint, 0, 0, W, H); ctx.globalCompositeOperation = "source-over";
    }, 40);
  }).catch(() => drawnWreath(cv, gold, cols));
}
/* The wreath the app drew before it had a picture of one, kept for when the picture cannot be had: two branches of
 * leaves that grow from the foot up each side of her photo, and a light running along them once they are grown. */
function drawnWreath(cv, gold, cols0) {
  if (!cv.isConnected) return;
  const { ctx, W } = sized(cv), cx = W / 2, cy = W * WREATH.cy, rx = W * 0.445, ry = rx, u = W / 207, per = 12, leaves = [];
  const cols = gold ? ["#F2C56B", cols0[0], "#FFE9B0"] : cols0;
  // A pair of leaves at each node of a branch, one leaning out and one in. A node at angle a on the left branch
  // (90° is the foot, 270° the top), mirrored for the right one; the leaves get smaller toward the tip.
  for (const side of [-1, 1]) for (let i = 0; i < per; i++) {
    const a = (99 + (i + 0.5) / per * 150) * Math.PI / 180, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry, tx = -Math.sin(a) * rx, ty = Math.cos(a) * ry;
    const along = Math.atan2(ty, side < 0 ? tx : -tx), size = (1 - 0.3 * (i / per)) * u;
    for (const lean of [1, -1]) leaves.push({ i, x: cx + (side < 0 ? ex : -ex), y: cy + ey, dir: along + lean * 0.62 * (side < 0 ? 1 : -1),
      at: 0.3 + i * 0.065 + (lean < 0 ? 0.05 : 0), len: (lean > 0 ? 23 : 18) * size, c: cols[(i + (lean > 0 ? 0 : 1)) % 3] });
  }
  const grown = 0.3 + per * 0.065 + 0.55;
  animate(cv, t => {
    ctx.clearRect(0, 0, W, W);
    const k = Math.max(0, Math.min(1, (t - 0.2) / (per * 0.065 + 0.3)));   // the two stems, as far as the leaves have come
    ctx.lineWidth = 2.4 * u; ctx.lineCap = "round";
    for (let side = -1; side <= 1; side += 2) {
      const g = ctx.createLinearGradient(cx, cy + ry, cx, cy - ry); g.addColorStop(0, cols[0]); g.addColorStop(1, cols[1]);
      ctx.strokeStyle = g; ctx.globalAlpha = 0.8; ctx.beginPath();
      for (let j = 0; j <= 40 * k; j++) { const a = (93 + j / 40 * 156) * Math.PI / 180, ex = Math.cos(a) * rx, ey = Math.sin(a) * ry; ctx[j ? "lineTo" : "moveTo"](cx + (side < 0 ? ex : -ex), cy + ey); }
      ctx.stroke();
    }
    leaves.forEach(l => {
      const e = easeOut((t - l.at) / 0.45);
      if (e <= 0) return;
      const glow = t > grown ? Math.max(0, Math.sin(t * 2.2 - l.i * 0.42)) : 0;
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.dir); ctx.scale(e, e);
      ctx.globalAlpha = 0.72 + 0.28 * glow; ctx.fillStyle = l.c;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(l.len * 0.45, -l.len * 0.42, l.len, 0); ctx.quadraticCurveTo(l.len * 0.45, l.len * 0.42, 0, 0); ctx.fill();
      if (glow > 0.05) { ctx.globalAlpha = glow * 0.55; ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.moveTo(l.len * 0.15, 0); ctx.quadraticCurveTo(l.len * 0.5, -l.len * 0.16, l.len * 0.85, 0); ctx.quadraticCurveTo(l.len * 0.5, l.len * 0.1, l.len * 0.15, 0); ctx.fill(); }
      ctx.restore();
    });
    ctx.globalAlpha = 1;
  }, 40);
}
/* The black card of the vault's ten-token prize leans toward the finger on it. */
function liveCard(fig) {
  const el = $(".bcard-in", fig);
  if (!el || REDUCED) return;
  const lean = e => { const r = fig.getBoundingClientRect(); el.classList.add("held");
    el.style.setProperty("--ry", (((e.clientX - r.left) / r.width - 0.5) * 34).toFixed(1) + "deg"); el.style.setProperty("--rx", (((e.clientY - r.top) / r.height - 0.5) * -26).toFixed(1) + "deg"); };
  const free = () => el.classList.remove("held");
  fig.addEventListener("pointerdown", lean); fig.addEventListener("pointermove", e => { if (el.classList.contains("held")) lean(e); });
  ["pointerup", "pointerleave", "pointercancel"].forEach(n => fig.addEventListener(n, free));
}
/* What she is likely to meet soon is fetched while the phone is idle, so a ceremony does not open on an empty place. */
function artWarm(p) {
  if (!p || SANDBOX) return;
  const pet = petOf(p.id);
  const go = () => [SPIN.coin.src, "wreath.webp"].concat(pieceOf(p) ? [SPIN[pieceOf(p)].src] : [], pet ? ["rest", "blink", "smile", "hop"].map(c => `pet/${pet.k}/${c}.webp`).concat(petLayers(petWorn(pet)).flatMap(k => ["rest", "hop"].map(c => `pet/${pet.k}/${k}/${c}.webp`))) : []).forEach(rel => artImg(rel).catch(() => {}));
  if (window.requestIdleCallback) requestIdleCallback(go, { timeout: 6000 }); else setTimeout(go, 3000);
}

/* ---------- a creature to care for (Avsha, 2026-11-26) ----------
 * The girls play a pet game, and it reminded him of the Tamagotchi: "they can pick a cute creature at first and then
 * care for it by answering questions, maybe daily points are also translated to the amount of actions allowed each
 * day. This is an added layer on the current, all other systems like rewards stay the same." So: each girl chooses
 * one of six creatures and names it. A day's points are that day's care (PET.per points an action, PET.max at
 * most): feeding, play, a wash, a walk, sleep. A stroke of the finger is free. Care and what she learns (the five, a
 * perfect day, a fix-it lesson, practice, the creature's wish of the day) give it growth points, and it grows by
 * levels. Nothing is ever taken from it: it does not get sick and does not die (his word), and a day off costs
 * nothing, as with full weeks. Tokens, the board and the prizes do not know it exists.
 * It lives on her phone (L.pet, by profile): its kind k, name n, the day it was chosen d, and for each day the
 * letters of what it was given (c: e p w k s for care; F the five, P a perfect day, L a lesson, R a practice round,
 * W its wish, h a gift a sister left it), days older than PET.keep folded into g0 and counted in t. The Sheet keeps
 * a copy in her profile once its script knows how (api 9), so it is still hers on a new phone, and her sisters and
 * Dad can see it.
 * Each creature is a Meshy model with a skeleton and eight of Meshy's ready-made motions, drawn ahead of time into
 * sheets of frames (art/pet/<kind>/<motion>.webp, tools/spin/clip.js): no 3D engine here, as with the coin.
 * What it wears (2026-11-27; the girls "enjoy all aspects: raising, dressing up, collecting, and showing each
 * other"): eleven things, each earned by learning or by care and never bought, one to a place on its body (w: head,
 * face, neck, back). A milestone (PET_MILES; m: the day it was reached) gives her a choice of two or three things,
 * of which she keeps one (pm: what each milestone gave; o: what she has, item: the day). Each is drawn as a layer of
 * its own over the creature's frame (art/pet/<kind>/<item>/<motion>.webp, tools/spin/wear.py), a quarter larger
 * than the creature's frame, which is its bottom middle: a hat rises over the frame at the top of a jump.
 * Sisters see each other's creatures and can leave one a gift a day, after their own five: a heart, a cookie or a
 * star, her pick (PET_GIFTS; h: sister: the days, a day alone for a heart and "day:t" or "day:s" for the others;
 * hs: how many in all). A gift is growth for the creature that got it, written by its own phone (hf: who, by day). */
const PET_KINDS = { fox: "שועל", dragon: "דרקון", axolotl: "אקסולוטל", bunny: "ארנב", cat: "חתול", spirit: "כוכבון" };
/* Avsha, 2026-11-27: "I'd like to review the creatures, animations and process before it's actually live". So the
 * girls see nothing of creatures until PET_LIVE is true: they are shown only in his test profile (and in the demo),
 * on his own phone, with tools to see all of it without waiting weeks (another creature, growth, every outfit) and
 * two made-up creatures for the girls, to visit (petReview; kept apart in L.petSand, never in L.pet, so that a made-up
 * creature can never be taken for a girl's own and sent to the Sheet). To open it to the girls: true, and a push.
 * Open since 2026-11-28, on his "let's go live" (he was seeing the girls that evening and pasted the script of api 9
 * as it went out). A walk can still see the state before with FQ_TEST.petOff. */
const PET_LIVE = !(window.FQ_TEST && window.FQ_TEST.petOff);
const petOn = () => PET_LIVE || !LIVE || !!SANDBOX;
const petReview = () => LIVE && !!SANDBOX && !PET_LIVE;
const PET = { per: 5, max: 7, care: 3, five: 5, perfect: 3, lesson: 6, practice: 2, rounds: 2, wish: 4, heart: 2, first: 100, step: 30, keep: 45, name: 16, fps: 12,
  page: 4, pages: 2, exam: 3, grade: 4, made: 6,   // what she shares of school (2026-12-01): a photo (D, the first two of a day), an exam entered (X), a grade (G); a photo that became questions (Q, 2026-12-31: the first two of a day)
  mock: 5, mockOk: 2, mockPer: 2 };       // a rehearsal of an exam handed in (M), and every two right answers in it (m)
const PET_PTS = { e: PET.care, p: PET.care, w: PET.care, k: PET.care, s: PET.care, F: PET.five, P: PET.perfect, L: PET.lesson, R: PET.practice, W: PET.wish, h: PET.heart,
  D: PET.page, Q: PET.made, X: PET.exam, G: PET.grade, M: PET.mock, m: PET.mockOk };
/* The frames of each motion's sheet, eight a row, the same for every creature (tools/spin/pets.py prints them). */
const PET_CLIPS = { rest: 1, blink: 1, smile: 1, look: 48, hop: 23, eat: 48, play: 67, wash: 54, sit: 30, asleep: 1, abed: 1, stroll: 24, flip: 26 };
/* A layer's frame is larger than the creature's by these shares of it: on each side, and above. */
const PET_OVER = { side: 0.125, top: 0.25 }, PET_FRAME = 272, PET_LAYER = PET_FRAME * (1 + 2 * PET_OVER.side);
/* A layer's sheet holds only the part of that frame its item ever touches in the motion: full frames, mostly empty,
 * were several hundred megabytes of pictures in memory with four things on. Where that part sits, [x, y, w, h] in
 * the layer's frame of PET_LAYER px, for each creature, item and motion. tools/spin/wear.py writes this table
 * together with the sheets; it is not written by hand. */
/* PET_BOX:begin */
const PET_BOX = {
  "fox": {"beanie":{"rest":[104,43,127,162],"look":[83,42,174,175],"hop":[20,9,217,263],"eat":[102,40,140,200],"play":[82,36,258,253],"wash":[97,40,142,167],"sit":[109,86,127,165],"asleep":[109,86,127,163],"flip":[57,0,190,340],"stroll":[77,41,142,157],"abed":[5,203,138,115]},"gradcap":{"rest":[102,93,122,84],"look":[71,88,197,100],"hop":[21,26,209,219],"eat":[95,89,141,120],"play":[75,80,262,185],"wash":[86,90,147,89],"sit":[111,133,118,89],"asleep":[111,133,118,87],"flip":[46,27,197,311],"stroll":[67,89,143,80],"abed":[49,217,70,111]},"flowers":{"rest":[107,125,120,72],"look":[87,124,166,82],"hop":[65,46,167,221],"eat":[104,121,134,113],"play":[85,115,212,171],"wash":[101,123,134,77],"sit":[113,161,119,82],"asleep":[113,161,119,80],"flip":[72,65,172,233],"stroll":[80,124,130,64],"abed":[83,213,53,104]},"wizard":{"rest":[92,53,150,135],"look":[75,51,195,152],"hop":[43,23,204,253],"eat":[90,51,164,186],"play":[71,46,269,253],"wash":[85,49,165,143],"sit":[97,97,150,141],"asleep":[97,98,150,137],"flip":[54,0,203,340],"stroll":[64,50,165,130],"abed":[13,194,113,137]},"crown":{"rest":[111,93,105,85],"look":[80,91,181,97],"hop":[38,22,187,225],"eat":[106,89,127,122],"play":[84,84,250,185],"wash":[103,92,129,88],"sit":[120,132,105,91],"asleep":[120,132,105,89],"flip":[54,30,187,304],"stroll":[84,92,126,80],"abed":[54,215,67,91]},"halo":{"rest":[125,105,80,55],"look":[100,105,142,61],"hop":[66,42,147,190],"eat":[121,103,98,91],"play":[99,97,207,158],"wash":[117,103,100,59],"sit":[132,144,80,61],"asleep":[132,144,80,59],"flip":[79,53,151,266],"stroll":[98,104,96,49],"abed":[63,231,42,66]},"headphones":{"rest":[88,140,168,126],"look":[85,139,176,152],"hop":[76,80,184,202],"eat":[89,137,170,129],"play":[72,133,215,164],"wash":[79,137,181,134],"sit":[88,180,168,122],"asleep":[89,180,167,121],"flip":[64,84,198,202],"stroll":[91,135,139,139],"abed":[93,189,120,122]},"glasses":{"rest":[128,201,85,33],"look":[99,187,142,55],"hop":[96,150,119,129],"eat":[124,175,93,80],"play":[109,160,148,126],"wash":[112,186,115,51],"sit":[130,244,85,32],"asleep":[130,246,85,29],"flip":[106,87,115,181],"stroll":[87,182,71,45],"abed":[139,253,33,61]},"hearts":{"rest":[126,203,87,28],"look":[99,183,143,55],"hop":[95,106,121,172],"eat":[124,178,97,76],"play":[108,162,150,124],"wash":[111,189,116,45],"sit":[129,244,87,30],"asleep":[129,246,87,26],"flip":[105,87,120,180],"stroll":[87,185,72,39],"abed":[141,249,28,65]},"bow":{"rest":[137,245,54,35],"look":[128,239,88,42],"hop":[126,164,72,131],"eat":[141,219,57,57],"play":[121,222,102,75],"wash":[132,228,77,45],"sit":[145,284,53,32],"asleep":[145,284,53,32],"flip":[129,112,75,163],"stroll":[100,225,55,49],"abed":[169,242,24,50]},"wings":{"rest":[84,151,189,127],"look":[76,149,199,142],"hop":[66,70,214,227],"eat":[84,147,193,156],"play":[62,124,248,196],"wash":[59,149,223,153],"sit":[76,190,196,115],"asleep":[77,190,195,114],"flip":[31,96,250,196],"stroll":[88,135,168,161],"abed":[128,165,123,162]},"helmet":{"rest":[92,89,152,178],"look":[71,75,198,196],"hop":[24,33,225,266],"eat":[91,81,163,198],"play":[72,74,255,238],"wash":[86,81,166,187],"sit":[97,127,151,182],"asleep":[97,128,151,179],"stroll":[63,79,162,181],"flip":[37,21,219,314],"abed":[42,196,161,137]},"wandy":{"rest":[54,184,91,101],"look":[51,155,120,148],"hop":[60,92,171,217],"eat":[54,183,93,113],"play":[64,114,162,200],"wash":[36,123,149,170],"sit":[43,225,123,106],"asleep":[43,225,123,105],"stroll":[5,171,115,116],"flip":[24,78,224,212],"abed":[0,0,4,4]},"wandp":{"rest":[54,184,91,101],"look":[51,155,120,148],"hop":[60,92,171,217],"eat":[54,183,93,113],"play":[64,114,162,200],"wash":[36,123,149,170],"sit":[43,225,123,106],"asleep":[43,225,123,105],"stroll":[5,171,115,116],"flip":[24,78,224,212],"abed":[0,0,4,4]},"wandw":{"rest":[54,184,91,101],"look":[51,155,120,148],"hop":[60,92,171,217],"eat":[54,183,93,113],"play":[64,114,162,200],"wash":[36,123,149,170],"sit":[43,225,123,106],"asleep":[43,225,123,105],"stroll":[5,171,115,116],"flip":[24,78,224,212],"abed":[0,0,4,4]},"firecap":{"rest":[100,82,134,126],"look":[76,80,190,149],"hop":[41,25,198,268],"eat":[98,78,150,165],"play":[79,74,256,228],"wash":[93,78,149,138],"sit":[102,124,137,133],"asleep":[102,124,136,131],"stroll":[75,102,148,98],"flip":[38,24,209,316],"abed":[23,206,111,118]},"fireshades":{"rest":[115,177,111,59],"look":[94,157,168,90],"hop":[82,132,148,152],"eat":[109,149,123,109],"play":[91,133,183,159],"wash":[98,159,145,80],"sit":[118,216,112,65],"asleep":[118,218,112,62],"stroll":[75,175,93,56],"flip":[103,68,127,208],"abed":[118,246,56,79]},"torch":{"rest":[65,188,55,92],"look":[62,157,106,140],"hop":[72,103,151,203],"eat":[67,188,54,97],"play":[82,124,129,184],"wash":[49,133,120,155],"sit":[67,256,76,82],"asleep":[67,256,75,81],"stroll":[29,189,77,104],"flip":[32,78,190,201],"abed":[0,0,4,4]},"firewings":{"rest":[56,134,244,146],"look":[0,76,340,264],"hop":[4,25,303,300],"eat":[54,125,254,191],"play":[0,82,340,232],"wash":[40,90,268,226],"sit":[53,168,249,145],"asleep":[54,168,248,144],"stroll":[45,1,241,298],"flip":[0,74,313,217],"abed":[107,153,141,184]}},
  "dragon": {"beanie":{"rest":[105,35,121,154],"look":[81,34,175,167],"hop":[14,13,219,248],"eat":[102,33,137,194],"play":[82,28,258,253],"wash":[97,33,138,158],"sit":[111,74,121,158],"asleep":[111,75,121,154],"flip":[52,0,193,340],"stroll":[96,33,141,150],"abed":[1,213,135,113]},"gradcap":{"rest":[104,84,116,78],"look":[70,79,196,94],"hop":[15,33,211,201],"eat":[96,80,137,117],"play":[75,73,265,185],"wash":[87,80,143,85],"sit":[112,120,114,84],"asleep":[113,120,112,82],"flip":[42,28,199,312],"stroll":[85,79,143,77],"abed":[45,227,67,109]},"flowers":{"rest":[108,114,114,68],"look":[85,113,167,77],"hop":[58,52,171,204],"eat":[104,110,130,111],"play":[85,105,219,173],"wash":[101,112,131,73],"sit":[114,147,114,77],"asleep":[114,148,114,74],"flip":[67,64,174,260],"stroll":[98,113,130,61],"abed":[77,223,52,101]},"wizard":{"rest":[94,45,142,127],"look":[73,43,195,144],"hop":[36,27,207,237],"eat":[91,43,159,180],"play":[71,38,269,253],"wash":[86,42,159,134],"sit":[99,85,143,133],"asleep":[100,86,142,130],"flip":[51,0,202,340],"stroll":[83,41,163,125],"abed":[9,204,110,135]},"crown":{"rest":[112,83,100,80],"look":[78,82,182,91],"hop":[31,29,191,207],"eat":[106,81,123,118],"play":[83,76,257,186],"wash":[103,82,126,83],"sit":[121,119,101,86],"asleep":[121,119,100,84],"flip":[50,31,189,309],"stroll":[103,82,125,76],"abed":[49,225,65,89]},"halo":{"rest":[126,94,76,51],"look":[96,94,146,58],"hop":[58,48,152,174],"eat":[121,92,95,90],"play":[98,87,216,161],"wash":[116,92,98,56],"sit":[133,130,76,57],"asleep":[133,130,76,56],"flip":[74,49,149,291],"stroll":[116,93,96,47],"abed":[57,240,41,65]},"headphones":{"rest":[90,128,161,121],"look":[88,127,172,145],"hop":[69,84,184,186],"eat":[91,125,164,127],"play":[73,122,222,158],"wash":[81,125,174,127],"sit":[91,165,160,116],"asleep":[91,165,160,115],"flip":[61,78,197,234],"stroll":[110,123,137,134],"abed":[87,200,117,76]},"glasses":{"rest":[120,187,95,41],"look":[87,172,163,62],"hop":[80,154,138,127],"eat":[116,158,104,97],"play":[101,144,169,148],"wash":[101,171,130,59],"sit":[123,227,95,40],"asleep":[123,230,95,36],"flip":[96,86,128,195],"stroll":[94,169,97,51],"abed":[132,267,40,65]},"hearts":{"rest":[119,182,97,42],"look":[86,166,165,64],"hop":[79,152,140,127],"eat":[116,161,105,92],"play":[100,146,170,145],"wash":[100,175,132,52],"sit":[122,227,97,37],"asleep":[122,229,96,34],"flip":[95,86,133,194],"stroll":[94,172,100,44],"abed":[135,260,33,73]},"bow":{"rest":[135,250,54,33],"look":[125,243,91,41],"hop":[125,173,72,124],"eat":[140,220,57,58],"play":[118,226,104,75],"wash":[130,230,79,45],"sit":[144,285,53,31],"asleep":[144,285,53,30],"flip":[129,121,73,161],"stroll":[116,231,55,48],"abed":[180,251,22,50]},"wings":{"rest":[86,149,183,118],"look":[76,148,195,132],"hop":[67,78,209,209],"eat":[85,147,187,154],"play":[63,124,245,190],"wash":[57,147,223,149],"sit":[76,185,191,105],"asleep":[77,185,190,105],"flip":[29,102,248,202],"stroll":[107,135,170,154],"abed":[134,172,126,162]},"helmet":{"rest":[97,102,141,161],"look":[80,90,178,178],"hop":[37,53,205,239],"eat":[96,95,150,178],"play":[77,89,233,215],"wash":[91,95,153,169],"sit":[101,137,140,164],"asleep":[101,138,140,162],"stroll":[89,92,154,168],"flip":[49,43,201,289],"abed":[59,204,151,131]},"wandy":{"rest":[49,185,94,106],"look":[46,159,125,144],"hop":[55,103,174,205],"eat":[48,181,91,114],"play":[59,114,163,200],"wash":[32,127,135,164],"sit":[44,222,121,104],"asleep":[45,222,120,103],"stroll":[20,181,118,115],"flip":[20,87,227,210],"abed":[0,0,4,4]},"wandp":{"rest":[49,185,94,106],"look":[46,159,125,144],"hop":[55,103,174,205],"eat":[48,181,91,114],"play":[59,114,163,200],"wash":[32,127,135,164],"sit":[44,222,121,104],"asleep":[45,222,120,103],"stroll":[20,181,118,115],"flip":[20,87,227,210],"abed":[0,0,4,4]},"wandw":{"rest":[49,185,94,106],"look":[46,159,125,144],"hop":[55,103,174,205],"eat":[48,181,91,114],"play":[59,114,163,200],"wash":[32,127,135,164],"sit":[44,222,121,104],"asleep":[45,222,120,103],"stroll":[20,181,118,115],"flip":[20,87,227,210],"abed":[0,0,4,4]},"firecap":{"rest":[101,72,128,120],"look":[74,70,190,142],"hop":[34,31,201,250],"eat":[98,68,146,162],"play":[78,65,262,229],"wash":[94,68,144,132],"sit":[103,110,131,128],"asleep":[104,111,130,125],"stroll":[94,92,147,93],"flip":[51,21,190,319],"abed":[17,215,111,117]},"fireshades":{"rest":[105,165,124,66],"look":[79,142,194,99],"hop":[67,140,166,149],"eat":[98,134,137,130],"play":[80,116,207,184],"wash":[85,145,164,89],"sit":[109,201,124,73],"asleep":[109,203,124,70],"stroll":[78,159,114,64],"flip":[89,63,144,226],"abed":[111,258,64,82]},"torch":{"rest":[59,190,54,90],"look":[56,166,113,131],"hop":[65,104,151,200],"eat":[61,186,54,98],"play":[75,122,139,187],"wash":[44,127,122,156],"sit":[66,251,74,83],"asleep":[67,251,73,82],"stroll":[44,200,79,98],"flip":[29,88,194,198],"abed":[0,0,4,4]},"firewings":{"rest":[59,128,237,142],"look":[0,73,299,252],"hop":[0,46,307,261],"eat":[58,123,244,188],"play":[0,37,340,303],"wash":[41,71,267,244],"sit":[57,157,240,142],"asleep":[57,157,240,140],"stroll":[55,0,253,290],"flip":[20,76,286,208],"abed":[120,165,138,174]}},
  "axolotl": {"beanie":{"rest":[116,69,101,123],"look":[93,67,152,138],"hop":[37,48,186,211],"eat":[112,66,116,162],"play":[94,63,246,215],"wash":[108,66,117,128],"sit":[121,103,101,130],"asleep":[121,104,101,127],"flip":[73,17,160,323],"stroll":[110,65,120,124],"abed":[22,210,115,94]},"gradcap":{"rest":[115,107,96,66],"look":[83,104,170,80],"hop":[36,61,182,178],"eat":[108,104,114,102],"play":[90,99,231,161],"wash":[100,104,120,72],"sit":[123,140,94,70],"asleep":[123,140,94,68],"flip":[63,52,164,288],"stroll":[100,103,123,66],"abed":[59,219,58,94]},"flowers":{"rest":[118,132,95,56],"look":[96,131,146,66],"hop":[71,74,149,181],"eat":[114,129,110,93],"play":[97,125,192,151],"wash":[111,130,111,62],"sit":[124,162,95,65],"asleep":[124,162,95,61],"flip":[82,83,142,229],"stroll":[112,131,110,50],"abed":[86,216,41,87]},"wizard":{"rest":[106,76,119,107],"look":[86,75,169,121],"hop":[54,60,177,204],"eat":[103,74,134,154],"play":[86,71,254,216],"wash":[99,73,134,113],"sit":[111,112,120,111],"asleep":[112,113,119,108],"flip":[70,26,172,314],"stroll":[99,72,139,105],"abed":[30,201,93,114]},"crown":{"rest":[122,107,83,66],"look":[90,106,158,78],"hop":[49,57,164,183],"eat":[116,105,103,101],"play":[96,101,223,162],"wash":[113,105,107,70],"sit":[129,139,84,72],"asleep":[130,139,83,70],"flip":[70,54,161,286],"stroll":[115,106,108,64],"abed":[63,218,55,75]},"halo":{"rest":[132,115,64,44],"look":[105,115,129,50],"hop":[70,71,134,157],"eat":[127,113,82,80],"play":[108,109,190,142],"wash":[124,113,84,48],"sit":[139,147,64,49],"asleep":[139,147,64,48],"flip":[88,69,123,262],"stroll":[126,113,84,41],"abed":[69,231,35,56]},"headphones":{"rest":[91,144,160,119],"look":[89,142,168,145],"hop":[75,100,178,181],"eat":[92,140,162,126],"play":[77,137,208,155],"wash":[83,140,170,127],"sit":[91,176,160,116],"asleep":[92,177,159,114],"flip":[68,94,188,210],"stroll":[114,139,136,134],"abed":[94,185,120,119]},"glasses":{"rest":[123,208,90,35],"look":[90,190,158,59],"hop":[88,181,127,113],"eat":[118,177,98,93],"play":[107,159,152,144],"wash":[101,191,130,55],"sit":[125,245,91,34],"asleep":[126,247,90,30],"flip":[101,94,119,193],"stroll":[97,188,74,47],"abed":[144,263,36,58]},"hearts":{"rest":[122,211,92,29],"look":[89,191,160,55],"hop":[87,180,129,113],"eat":[118,179,100,89],"play":[106,161,153,141],"wash":[100,194,131,49],"sit":[125,247,91,29],"asleep":[125,249,91,25],"flip":[97,95,124,192],"stroll":[97,191,75,41],"abed":[146,263,31,59]},"bow":{"rest":[140,254,48,29],"look":[132,248,78,36],"hop":[133,195,62,100],"eat":[144,229,50,50],"play":[126,234,89,64],"wash":[135,238,69,39],"sit":[147,285,47,28],"asleep":[147,285,47,27],"flip":[136,133,63,143],"stroll":[127,238,49,42],"abed":[187,238,16,45]},"wings":{"rest":[98,168,158,104],"look":[87,166,171,117],"hop":[79,97,184,192],"eat":[94,165,166,134],"play":[74,144,217,168],"wash":[72,165,193,132],"sit":[87,205,169,88],"asleep":[87,205,169,88],"flip":[50,122,215,169],"stroll":[115,154,151,137],"abed":[139,169,115,148]},"helmet":{"hop":[22,33,267,307],"play":[35,90,291,250],"sit":[54,143,234,177],"rest":[51,113,234,170],"look":[36,92,267,198],"eat":[50,104,244,212],"wash":[46,104,246,181],"asleep":[54,144,234,174],"stroll":[45,98,244,179],"flip":[22,37,270,303],"abed":[59,150,159,190]},"wandy":{"hop":[68,115,147,194],"play":[74,132,137,183],"sit":[56,234,107,92],"rest":[63,202,86,93],"look":[61,178,106,128],"eat":[63,201,83,97],"wash":[48,143,120,153],"asleep":[57,234,106,91],"stroll":[43,195,104,102],"flip":[38,96,196,192],"abed":[0,0,4,4]},"wandp":{"rest":[63,202,86,93],"look":[61,178,106,128],"hop":[68,115,147,194],"eat":[63,201,83,97],"play":[74,132,137,183],"wash":[48,143,120,153],"sit":[56,234,107,92],"asleep":[57,234,106,91],"stroll":[43,195,104,102],"flip":[38,96,196,192],"abed":[0,0,4,4]},"wandw":{"rest":[63,202,86,93],"look":[61,178,106,128],"hop":[68,115,147,194],"eat":[63,201,83,97],"play":[74,132,137,183],"wash":[48,143,120,153],"sit":[56,234,107,92],"asleep":[57,234,106,91],"stroll":[43,195,104,102],"flip":[38,96,196,192],"abed":[0,0,4,4]},"firecap":{"rest":[113,94,107,100],"look":[87,91,167,124],"hop":[50,56,176,220],"eat":[110,90,124,142],"play":[93,87,229,201],"wash":[106,90,123,111],"sit":[115,128,111,107],"asleep":[116,128,109,105],"stroll":[107,109,127,83],"flip":[47,41,184,299],"abed":[45,209,92,97]},"fireshades":{"rest":[109,183,118,63],"look":[81,161,189,94],"hop":[80,161,150,138],"eat":[101,149,131,129],"play":[87,132,188,168],"wash":[88,162,159,87],"sit":[112,215,119,70],"asleep":[112,218,119,66],"stroll":[83,182,98,57],"flip":[93,74,137,221],"abed":[121,249,62,85]},"torch":{"rest":[68,210,67,89],"look":[66,189,101,112],"hop":[68,169,138,135],"eat":[72,205,53,85],"play":[80,137,124,175],"wash":[49,149,118,144],"sit":[64,247,80,87],"asleep":[65,248,79,84],"stroll":[50,204,85,95],"flip":[44,96,182,193],"abed":[0,0,4,4]},"firewings":{"rest":[80,152,199,122],"look":[0,83,284,239],"hop":[22,71,265,235],"eat":[33,119,253,221],"play":[0,25,327,288],"wash":[0,0,340,326],"sit":[0,0,4,4],"asleep":[0,0,4,4],"stroll":[42,0,250,294],"flip":[47,0,245,287],"abed":[125,155,122,183]}},
  "bunny": {"beanie":{"rest":[119,101,96,120],"look":[93,97,152,132],"hop":[47,93,172,193],"eat":[114,94,108,164],"play":[100,91,226,210],"wash":[109,95,116,129],"sit":[123,131,96,125],"asleep":[123,133,96,121],"flip":[84,51,145,289],"stroll":[107,95,112,120],"abed":[57,236,110,92]},"gradcap":{"rest":[119,136,91,64],"look":[83,131,170,77],"hop":[46,105,168,160],"eat":[110,128,107,107],"play":[96,120,209,165],"wash":[97,131,123,72],"sit":[125,165,89,69],"asleep":[125,165,89,67],"flip":[74,75,153,263],"stroll":[99,130,113,64],"abed":[91,247,56,89]},"flowers":{"rest":[122,158,89,58],"look":[94,157,149,64],"hop":[78,115,138,167],"eat":[116,156,103,97],"play":[103,153,174,146],"wash":[110,156,112,63],"sit":[126,186,90,64],"asleep":[126,186,89,62],"flip":[93,104,133,208],"stroll":[109,157,103,51],"abed":[119,244,42,83]},"wizard":{"rest":[110,108,113,101],"look":[86,105,166,114],"hop":[63,104,164,185],"eat":[106,101,125,155],"play":[92,98,235,211],"wash":[99,102,134,111],"sit":[114,140,113,106],"asleep":[114,141,113,103],"flip":[79,60,157,280],"stroll":[97,101,130,101],"abed":[65,229,89,109]},"crown":{"rest":[125,144,78,57],"look":[91,134,153,74],"hop":[58,101,152,166],"eat":[118,131,96,106],"play":[102,124,201,163],"wash":[113,133,107,70],"sit":[131,176,79,59],"asleep":[131,178,79,55],"flip":[80,77,145,260],"stroll":[113,133,100,63],"abed":[95,246,54,72]},"halo":{"rest":[135,139,60,43],"look":[104,138,129,49],"hop":[75,112,127,142],"eat":[128,136,77,85],"play":[113,134,174,142],"wash":[124,136,85,49],"sit":[140,168,61,49],"asleep":[140,168,61,47],"flip":[95,95,122,238],"stroll":[122,139,69,37],"abed":[106,269,25,43]},"headphones":{"rest":[106,169,128,95],"look":[101,165,142,115],"hop":[84,142,152,149],"eat":[105,161,131,113],"play":[93,158,178,137],"wash":[101,163,135,103],"sit":[107,198,127,93],"asleep":[107,199,127,92],"flip":[87,115,152,190],"stroll":[119,162,108,108],"abed":[123,227,96,95]},"glasses":{"rest":[134,218,71,33],"look":[101,202,135,54],"hop":[100,163,108,134],"eat":[129,192,78,84],"play":[119,176,128,129],"wash":[112,205,107,49],"sit":[135,251,71,32],"asleep":[135,253,70,29],"flip":[108,118,103,173],"stroll":[111,203,103,42],"abed":[164,240,33,88]},"hearts":{"rest":[133,220,72,29],"look":[100,199,137,53],"hop":[99,150,114,146],"eat":[128,195,87,80],"play":[116,178,131,127],"wash":[112,203,107,48],"sit":[134,251,72,30],"asleep":[135,255,71,24],"flip":[107,118,105,173],"stroll":[110,202,106,40],"abed":[166,238,28,90]},"bow":{"rest":[137,271,52,32],"look":[129,264,83,40],"hop":[127,209,69,105],"eat":[140,245,55,55],"play":[124,248,89,66],"wash":[129,253,79,44],"sit":[144,300,52,28],"asleep":[144,300,52,28],"flip":[131,146,70,152],"stroll":[126,255,53,46],"abed":[196,253,32,51]},"wings":{"rest":[78,175,185,108],"look":[74,171,196,126],"hop":[65,107,209,194],"eat":[81,167,191,145],"play":[60,143,243,185],"wash":[63,163,208,146],"sit":[74,206,194,95],"asleep":[74,206,194,95],"flip":[42,123,232,187],"stroll":[103,154,172,151],"abed":[140,175,134,165]},"helmet":{"rest":[104,106,127,179],"look":[78,94,182,193],"hop":[26,88,208,223],"eat":[100,97,138,201],"play":[85,91,235,229],"wash":[95,98,145,188],"sit":[107,133,127,183],"asleep":[107,135,127,180],"stroll":[94,96,140,185],"flip":[48,49,194,291],"abed":[59,221,173,119]},"wandy":{"rest":[58,194,86,97],"look":[55,168,121,141],"hop":[67,132,176,181],"eat":[58,192,94,111],"play":[62,137,181,180],"wash":[42,145,184,154],"sit":[52,225,118,102],"asleep":[52,225,118,101],"stroll":[28,216,123,108],"flip":[36,116,215,199],"abed":[0,0,4,4]},"wandp":{"rest":[58,194,86,97],"look":[55,168,121,141],"hop":[67,132,176,181],"eat":[58,192,94,111],"play":[62,137,181,180],"wash":[42,145,184,154],"sit":[52,225,118,102],"asleep":[52,225,118,101],"stroll":[28,216,123,108],"flip":[36,116,215,199],"abed":[0,0,4,4]},"wandw":{"rest":[58,194,86,97],"look":[55,168,121,141],"hop":[67,132,176,181],"eat":[58,192,94,111],"play":[62,137,181,180],"wash":[42,145,184,154],"sit":[52,225,118,102],"asleep":[52,225,118,101],"stroll":[28,216,123,108],"flip":[36,116,215,199],"abed":[0,0,4,4]},"firecap":{"rest":[116,128,102,95],"look":[88,122,164,118],"hop":[61,100,161,202],"eat":[112,119,114,142],"play":[98,116,203,197],"wash":[107,121,122,109],"sit":[117,158,105,102],"asleep":[117,160,104,99],"stroll":[106,140,116,76],"flip":[81,76,156,264],"abed":[69,240,94,98]},"fireshades":{"rest":[123,203,92,50],"look":[95,185,158,76],"hop":[89,180,129,124],"eat":[115,174,104,108],"play":[104,159,156,149],"wash":[102,185,130,71],"sit":[125,231,93,57],"asleep":[125,233,93,53],"stroll":[101,199,81,48],"flip":[108,102,109,197],"abed":[146,269,54,69]},"torch":{"rest":[68,198,54,90],"look":[65,149,109,154],"hop":[73,128,151,180],"eat":[70,197,55,95],"play":[81,147,142,165],"wash":[51,163,158,131],"sit":[72,253,76,81],"asleep":[73,253,75,80],"stroll":[52,234,86,88],"flip":[44,117,182,185],"abed":[0,0,4,4]},"firewings":{"rest":[51,142,239,143],"look":[50,111,264,229],"hop":[0,59,303,261],"eat":[53,115,248,209],"play":[30,74,310,243],"wash":[42,78,259,250],"sit":[48,166,250,144],"asleep":[49,166,249,144],"stroll":[47,1,260,308],"flip":[0,72,309,244],"abed":[124,179,136,161]}},
  "cat": {"beanie":{"rest":[99,25,135,172],"look":[77,24,185,185],"hop":[4,0,236,272],"eat":[95,23,151,215],"play":[77,18,263,272],"wash":[91,23,151,175],"sit":[103,66,136,176],"asleep":[104,67,135,172],"flip":[44,0,206,340],"stroll":[96,23,154,168],"abed":[0,187,136,128]},"gradcap":{"rest":[96,80,128,86],"look":[64,75,210,102],"hop":[6,9,226,234],"eat":[88,76,151,128],"play":[70,67,270,198],"wash":[78,76,158,92],"sit":[105,118,126,90],"asleep":[105,118,126,88],"flip":[34,25,205,315],"stroll":[84,75,157,82],"abed":[32,202,76,124]},"flowers":{"rest":[102,114,124,73],"look":[80,113,178,80],"hop":[55,32,180,235],"eat":[98,110,142,120],"play":[81,105,225,182],"wash":[94,112,144,78],"sit":[107,148,127,86],"asleep":[107,149,127,82],"flip":[63,66,180,258],"stroll":[99,114,141,66],"abed":[69,198,58,116]},"wizard":{"rest":[86,36,159,143],"look":[67,34,209,162],"hop":[30,4,222,273],"eat":[83,35,175,200],"play":[66,30,274,272],"wash":[79,33,174,151],"sit":[91,78,159,150],"asleep":[91,79,159,146],"flip":[45,0,215,340],"stroll":[82,32,179,141],"abed":[0,177,116,153]},"crown":{"rest":[106,80,112,84],"look":[73,78,194,98],"hop":[25,4,203,242],"eat":[100,77,136,128],"play":[79,71,261,198],"wash":[97,79,138,87],"sit":[114,117,113,94],"asleep":[115,117,112,89],"flip":[43,28,200,312],"stroll":[104,78,137,81],"abed":[38,200,72,101]},"halo":{"rest":[122,95,84,57],"look":[95,94,151,65],"hop":[57,28,158,203],"eat":[116,93,104,98],"play":[96,87,218,168],"wash":[113,93,105,62],"sit":[128,131,86,65],"asleep":[129,132,84,62],"flip":[71,52,151,288],"stroll":[119,94,104,52],"abed":[50,217,45,74]},"headphones":{"rest":[82,131,179,133],"look":[80,129,187,162],"hop":[70,69,194,215],"eat":[82,128,181,138],"play":[68,125,225,171],"wash":[74,128,190,141],"sit":[82,169,178,129],"asleep":[82,169,178,128],"flip":[56,83,209,227],"stroll":[111,127,151,150],"abed":[82,171,134,130]},"glasses":{"rest":[109,201,121,52],"look":[71,180,197,81],"hop":[73,155,159,156],"eat":[104,162,130,122],"play":[93,139,182,178],"wash":[82,181,167,76],"sit":[111,245,121,50],"asleep":[111,248,121,45],"flip":[85,74,154,231],"stroll":[82,178,105,65],"abed":[135,226,52,109]},"hearts":{"rest":[108,203,123,45],"look":[69,182,201,72],"hop":[71,150,162,159],"eat":[103,166,132,115],"play":[91,142,185,175],"wash":[81,185,169,67],"sit":[109,243,124,49],"asleep":[110,247,123,43],"flip":[84,74,153,230],"stroll":[81,182,117,56],"abed":[139,230,43,106]},"bow":{"rest":[136,260,52,33],"look":[127,253,87,41],"hop":[126,182,70,125],"eat":[140,232,55,57],"play":[121,235,95,71],"wash":[128,242,82,44],"sit":[144,297,52,30],"asleep":[144,297,52,30],"flip":[130,122,70,164],"stroll":[122,242,53,47],"abed":[175,234,30,50]},"wings":{"rest":[84,156,183,112],"look":[78,154,192,127],"hop":[68,67,207,221],"eat":[86,150,186,149],"play":[63,127,239,187],"wash":[63,152,212,143],"sit":[78,194,190,99],"asleep":[78,194,190,99],"flip":[38,106,238,189],"stroll":[109,138,170,153],"abed":[127,155,127,163]},"helmet":{"rest":[87,82,161,195],"look":[62,68,214,212],"hop":[13,26,240,286],"eat":[84,73,173,218],"play":[68,66,269,257],"wash":[79,74,178,205],"sit":[90,119,162,198],"asleep":[90,120,161,196],"stroll":[76,71,176,201],"flip":[29,21,229,319],"abed":[31,184,184,152]},"wandy":{"rest":[53,193,95,103],"look":[50,171,120,138],"hop":[59,96,165,218],"eat":[51,190,94,110],"play":[63,120,152,197],"wash":[36,129,133,168],"sit":[46,232,118,102],"asleep":[46,232,118,101],"stroll":[26,199,119,111],"flip":[26,85,218,212],"abed":[0,0,4,4]},"wandp":{"rest":[53,193,95,103],"look":[50,171,120,138],"hop":[59,96,165,218],"eat":[51,190,94,110],"play":[63,120,152,197],"wash":[36,129,133,168],"sit":[46,232,118,102],"asleep":[46,232,118,101],"stroll":[26,199,119,111],"flip":[26,85,218,212],"abed":[0,0,4,4]},"wandw":{"rest":[53,193,95,103],"look":[50,171,120,138],"hop":[59,96,165,218],"eat":[51,190,94,110],"play":[63,120,152,197],"wash":[36,129,133,168],"sit":[46,232,118,102],"asleep":[46,232,118,101],"stroll":[26,199,119,111],"flip":[26,85,218,212],"abed":[0,0,4,4]},"firecap":{"rest":[95,66,143,134],"look":[69,64,205,161],"hop":[27,5,216,290],"eat":[91,62,162,181],"play":[75,59,265,248],"wash":[88,63,158,146],"sit":[97,106,146,143],"asleep":[97,107,145,140],"stroll":[95,88,160,103],"flip":[28,18,230,322],"abed":[0,203,143,131]},"fireshades":{"rest":[90,173,158,84],"look":[57,142,239,127],"hop":[57,139,194,180],"eat":[81,131,171,165],"play":[66,105,235,223],"wash":[63,146,209,115],"sit":[93,211,159,93],"asleep":[93,215,158,87],"stroll":[61,166,141,83],"flip":[69,47,180,256],"abed":[108,238,82,102]},"torch":{"rest":[61,197,62,97],"look":[58,179,112,124],"hop":[58,123,176,185],"eat":[63,195,55,95],"play":[74,124,132,190],"wash":[39,149,129,146],"sit":[60,252,81,88],"asleep":[60,252,80,88],"stroll":[41,210,91,100],"flip":[32,82,214,212],"abed":[0,0,4,4]},"firewings":{"rest":[57,129,237,142],"look":[0,0,340,334],"hop":[0,23,312,280],"eat":[56,115,248,194],"play":[0,0,340,309],"wash":[50,100,290,240],"sit":[56,163,241,135],"asleep":[56,163,242,135],"stroll":[38,0,271,292],"flip":[12,76,297,204],"abed":[133,162,116,178]}},
  "spirit": {"beanie":{"rest":[110,65,112,141],"look":[91,64,156,154],"hop":[34,35,194,235],"eat":[107,62,125,178],"play":[90,59,250,226],"wash":[103,62,127,147],"sit":[115,102,112,145],"asleep":[115,103,112,142],"flip":[69,13,170,327],"stroll":[106,62,129,140],"abed":[28,217,127,106]},"gradcap":{"rest":[109,108,107,74],"look":[80,104,176,89],"hop":[34,49,188,197],"eat":[102,104,125,109],"play":[85,98,235,166],"wash":[94,105,130,80],"sit":[117,143,104,79],"asleep":[117,143,104,77],"flip":[58,50,177,287],"stroll":[96,104,131,73],"abed":[68,229,65,103]},"flowers":{"rest":[113,137,105,63],"look":[94,135,150,73],"hop":[72,65,152,201],"eat":[110,133,118,102],"play":[94,131,191,151],"wash":[107,134,119,69],"sit":[118,168,105,72],"asleep":[118,169,105,70],"flip":[80,84,155,219],"stroll":[108,135,118,58],"abed":[97,226,52,95]},"wizard":{"rest":[100,74,132,118],"look":[83,72,175,134],"hop":[54,47,183,226],"eat":[97,71,145,167],"play":[81,68,259,226],"wash":[93,70,146,126],"sit":[104,112,132,124],"asleep":[105,113,131,120],"flip":[66,24,181,316],"stroll":[94,69,149,117],"abed":[36,208,103,127]},"crown":{"rest":[117,107,92,76],"look":[88,106,163,86],"hop":[48,45,169,203],"eat":[111,105,112,110],"play":[92,101,226,167],"wash":[109,106,114,79],"sit":[124,142,93,81],"asleep":[124,142,93,79],"flip":[66,53,167,281],"stroll":[112,107,115,72],"abed":[72,228,62,83]},"halo":{"rest":[129,116,71,49],"look":[104,116,131,55],"hop":[71,60,136,174],"eat":[124,114,87,85],"play":[105,110,190,144],"wash":[121,114,89,53],"sit":[135,150,71,55],"asleep":[135,150,71,53],"flip":[86,70,133,254],"stroll":[124,115,88,44],"abed":[78,242,39,62]},"headphones":{"rest":[96,149,149,111],"look":[94,147,157,134],"hop":[81,94,166,184],"eat":[96,145,152,117],"play":[82,142,194,145],"wash":[88,145,160,118],"sit":[96,184,149,107],"asleep":[96,184,149,107],"flip":[74,99,176,194],"stroll":[117,144,127,125],"abed":[107,204,111,112]},"glasses":{"rest":[127,196,87,48],"look":[91,187,155,62],"hop":[90,152,123,142],"eat":[122,174,94,97],"play":[109,157,148,144],"wash":[104,189,124,58],"sit":[128,244,86,39],"asleep":[128,246,85,36],"flip":[105,91,113,195],"stroll":[99,186,95,50],"abed":[150,273,40,60]},"hearts":{"rest":[125,208,87,33],"look":[90,190,157,55],"hop":[89,161,129,132],"eat":[121,178,95,91],"play":[106,159,151,142],"wash":[103,192,125,52],"sit":[127,245,87,35],"asleep":[128,248,86,31],"flip":[104,92,118,193],"stroll":[98,189,79,43],"abed":[153,240,33,94]},"bow":{"rest":[136,266,53,34],"look":[128,259,84,42],"hop":[124,182,72,131],"eat":[139,238,56,58],"play":[122,241,92,69],"wash":[127,248,84,45],"sit":[143,301,53,30],"asleep":[143,301,52,29],"flip":[129,125,71,167],"stroll":[120,248,52,48],"abed":[187,253,34,52]},"wings":{"rest":[84,155,185,118],"look":[77,153,194,134],"hop":[68,77,209,216],"eat":[84,151,189,154],"play":[63,129,241,190],"wash":[59,153,220,148],"sit":[76,190,193,106],"asleep":[77,190,191,106],"flip":[34,107,243,191],"stroll":[109,139,170,156],"abed":[139,171,128,164]},"helmet":{"rest":[109,106,118,172],"look":[89,96,160,184],"hop":[39,63,191,234],"eat":[106,99,127,182],"play":[88,94,219,207],"wash":[103,99,130,180],"sit":[112,140,117,174],"asleep":[112,141,117,172],"stroll":[101,96,130,179],"flip":[56,47,182,285],"abed":[63,217,164,112]},"wandy":{"rest":[50,191,99,105],"look":[47,157,121,151],"hop":[57,100,171,212],"eat":[49,188,96,112],"play":[59,120,177,198],"wash":[34,134,176,162],"sit":[42,226,121,105],"asleep":[42,227,121,103],"stroll":[24,201,118,114],"flip":[23,87,222,211],"abed":[0,0,4,4]},"wandp":{"rest":[50,191,99,105],"look":[47,157,121,151],"hop":[57,100,171,212],"eat":[49,188,96,112],"play":[59,120,177,198],"wash":[34,134,176,162],"sit":[42,226,121,105],"asleep":[42,227,121,103],"stroll":[24,201,118,114],"flip":[23,87,222,211],"abed":[0,0,4,4]},"wandw":{"rest":[50,191,99,105],"look":[47,157,121,151],"hop":[57,100,171,212],"eat":[49,188,96,112],"play":[59,120,177,198],"wash":[34,134,176,162],"sit":[42,226,121,105],"asleep":[42,227,121,103],"stroll":[24,201,118,114],"flip":[23,87,222,211],"abed":[0,0,4,4]},"firecap":{"rest":[107,98,118,111],"look":[84,96,171,132],"hop":[52,46,178,242],"eat":[104,94,133,149],"play":[88,90,228,206],"wash":[100,94,132,123],"sit":[109,134,120,118],"asleep":[109,135,120,116],"stroll":[105,117,133,87],"flip":[52,45,183,295],"abed":[44,219,103,109]},"fireshades":{"rest":[114,187,114,61],"look":[83,166,187,92],"hop":[83,152,148,150],"eat":[106,154,126,126],"play":[93,138,181,169],"wash":[92,167,155,84],"sit":[117,222,115,68],"asleep":[117,225,115,63],"stroll":[86,182,99,58],"flip":[97,74,133,223],"abed":[131,262,63,78]},"torch":{"rest":[59,195,68,106],"look":[55,169,114,134],"hop":[63,104,155,202],"eat":[59,193,59,96],"play":[72,125,154,187],"wash":[36,136,130,151],"sit":[50,238,87,102],"asleep":[50,238,86,100],"stroll":[32,210,97,107],"flip":[30,88,206,207],"abed":[0,0,4,4]},"firewings":{"rest":[57,132,239,143],"look":[0,91,302,249],"hop":[39,38,265,257],"eat":[55,122,249,195],"play":[35,79,305,232],"wash":[40,70,266,252],"sit":[52,162,246,141],"asleep":[52,162,246,138],"stroll":[59,0,251,298],"flip":[1,79,307,210],"abed":[120,165,145,175]}}
};
/* PET_BOX:end */
const petBox = (kind, item, motion) => ((PET_BOX[kind] || {})[item] || {})[motion === "blink" || motion === "smile" ? "rest" : motion];
/* What it can wear, and the places, in the order their layers are laid over it. A thing is everyday (tier 1) or
 * special (tier 2).
 * Avsha, 2026-11-27: "for the milestones rewards, let's allow them to choose an accessory from 2-3 options so they
 * won't be forced to get the same one as the others". So a milestone does not give a named thing: it gives a choice
 * (PET_MILES) of up to three things of its tier that she does not have, and she keeps one. There are fewer
 * milestones than things in each tier (six for eight, three for five), so the last choice is still a choice and no
 * two sisters need end with the same wardrobe. Which three are offered is drawn once for each girl and milestone.
 * 2026-12-01: one of the girls was not happy with the three a choice offered her and asked for wands, with a picture
 * of one (a glittering star on a stick, curled ribbons under it) and its colours: pink, white and yellow. So there
 * is a fifth place, its hand, and a wand in three looks; and the space helmet her father had thought of for the
 * moon. `set`: several looks of one thing (PET_SETS). A choice offers a set once, under its own name; a tap on it
 * shows the next look; taking it gives her every look, to wear whichever she likes. `fresh`: a thing added after
 * the creatures went live is offered first at each girl's next choice of its tier, the one that already waits too,
 * so that the girl who asked for it meets it at once (the others keep their drawn order behind it). */
const PET_SLOTS = ["back", "neck", "face", "head", "hand", "aura", "trail", "ride"];
const PET_WEAR = {
  bow:        { slot: "neck", n: "עניבת פרפר", tier: 1 },
  hearts:     { slot: "face", n: "משקפי לבבות", tier: 1 },
  beanie:     { slot: "head", n: "כובע צמר", tier: 1 },
  glasses:    { slot: "face", n: "משקפיים", tier: 1 },
  flowers:    { slot: "head", n: "זר פרחים", tier: 1 },
  headphones: { slot: "head", n: "אוזניות", tier: 1 },
  gradcap:    { slot: "head", n: "כובע סיום", tier: 1 },
  halo:       { slot: "head", n: "הילה", tier: 2 },
  wings:      { slot: "back", n: "כנפיים", tier: 2 },
  wizard:     { slot: "head", n: "כובע קוסמים", tier: 2 },
  crown:      { slot: "head", n: "כתר", tier: 2 },
  helmet:     { slot: "head", n: "קסדת חלל", tier: 2, fresh: 1 },
  wandy:      { slot: "hand", n: "שרביט צהוב", tier: 1, set: "wand", fresh: 1 },
  wandp:      { slot: "hand", n: "שרביט ורוד", tier: 1, set: "wand" },
  wandw:      { slot: "hand", n: "שרביט לבן", tier: 1, set: "wand" },
  // given only by the sisters' streak (2026-12-07): a choice among these at its 4th week in a row (tier 3; fire)
  firecap:    { slot: "head", n: "כובע להבה", tier: 3, fire: 1 },
  fireshades: { slot: "face", n: "משקפי להבה", tier: 3, fire: 1 },
  torch:      { slot: "hand", n: "לפיד", tier: 3, fire: 1 },
  // ... and among these five at its 8th (tier 4; Avsha, 2026-12-08: "let's create all 5 (we promise more options)").
  // `draw`: not a layer of sheets over its frame, but something the app itself draws: fire round it, a tail behind
  // it, or a thing it rides (PET_RIDE), which it stands on or by, does a trick on when it is tapped, goes for its
  // walk on, and plays a game on ("they need to be implemented in a way so the creature can interact with them,
  // maybe not only for the walk").
  fireaura:   { slot: "aura", n: "הילת אש", tier: 4, fire: 1, draw: "aura" },
  firewings:  { slot: "back", n: "כנפי אש", tier: 4, fire: 1 },
  comet:      { slot: "trail", n: "שובל שביט", tier: 4, fire: 1, draw: "trail" },
  hover:      { slot: "ride", n: "לוח ריחוף", tier: 4, fire: 1, draw: "ride" },
  scooter:    { slot: "ride", n: "קורקינט אש", tier: 4, fire: 1, draw: "ride" }
};
/* the things worn that are layers of sheets (the others the app draws) */
const petLayers = worn => (worn || []).filter(k => PET_WEAR[k] && !PET_WEAR[k].draw);
/* What it rides: a picture or two of art/ride, which tools/spin/rides.py makes from Meshy's models; it writes this
 * table too (never by hand), all shares of the creature's frame. w, a: the picture's width, and its height for its
 * width; x, y: the picture's middle and foot from the point under the creature's feet when it is on it; up: how high
 * it stands on it; stand: it is always on it (the board, which
 * hovers); park: where the scooter waits beside it, before it and a little to its right; pose: the frame of its walk
 * it rides in (seen from three quarters, as the scooter is). */
const PET_RIDE = {
  hover:   { pics: ["ride/hover.webp"], w: 0.5825, a: 0.3097, x: 0, y: 0.0413, up: 0.1861, stand: 1 },
  scooter: { pics: ["ride/scooter-aft.webp", "ride/scooter-fore.webp"], w: 0.2803, a: 1.3484, x: -0.0443, y: -0.0014, up: 0.1077, park: [0.3443, -0.035], pose: 8 }
};
/* a set's own name, and a dot for each of its looks, in the order of PET_WEAR */
const PET_SETS = { wand: { n: "שרביט קסמים", dots: ["#f8c63c", "#f57fab", "#fdfbf6"] } };
/* every look of a thing (itself alone, for a thing of one look): the first is the one a choice offers */
const petSet = k => PET_WEAR[k] && PET_WEAR[k].set ? Object.keys(PET_WEAR).filter(x => PET_WEAR[x].set === PET_WEAR[k].set) : [k];
/* The milestones, in the order she is likely to reach them; `of` gives how far she is, [has, needs]. `sis`: one that
 * needs sisters ("shared": and the Sheet carrying creatures, for the gifts). */
/* `bg`: a milestone whose choice is a world for it to live in (PET_WORLDS) and not a thing to wear (2026-12-01). Two
 * of the four are for what she shares of school, which is what he most wants more of. Fewer than the worlds there
 * are, as with the things: the first is her pick of five everyday worlds, then three choices among the four left, and
 * two among the three special ones. */
const PET_MILES = [
  { k: "lv2",     tier: 1, how: "להגיע לרמה 2", of: x => [x.lv, 2] },
  { k: "share3",  tier: 1, bg: 1, how: "לשתף 3 צילומים מהכיתה", of: x => [x.D, 3], page: 1 },
  { k: "exam1",   tier: 1, how: "חזרה גנרלית אחת לפני מבחן", of: x => [x.M, 1], mock: 1 },
  { k: "gifts",   tier: 1, how: "לשלוח 5 מתנות לחיות של האחיות", of: x => [x.sent, 5], sis: "shared" },
  { k: "five5",   tier: 1, how: "5 ימים של חמש השאלות", of: x => [x.F, 5] },
  { k: "perf3",   tier: 1, how: "3 ימים מושלמים", of: x => [x.P, 3] },
  { k: "lv3",     tier: 1, bg: 1, how: "להגיע לרמה 3", of: x => [x.lv, 3] },
  { k: "prac8",   tier: 1, how: "8 סבבי תרגול", of: x => [x.R, 8] },
  { k: "care60",  tier: 1, how: "60 טיפולים", of: x => [x.care, 60] },
  { k: "lv4",     tier: 2, how: "להגיע לרמה 4", of: x => [x.lv, 4] },
  { k: "exam4",   tier: 2, how: "4 חזרות גנרליות לפני מבחנים", of: x => [x.M, 4], mock: 1 },
  { k: "lv5",     tier: 1, bg: 1, how: "להגיע לרמה 5", of: x => [x.lv, 5] },
  { k: "sis",     tier: 2, how: "שבוע מלא של כל האחיות", of: x => [x.sis, 1], sis: "any" },
  { k: "share10", tier: 2, bg: 1, how: "לשתף 10 צילומים מהכיתה", of: x => [x.D, 10], page: 1 },
  { k: "lv6",     tier: 2, bg: 1, how: "להגיע לרמה 6", of: x => [x.lv, 6] },
  { k: "lv7",     tier: 2, how: "להגיע לרמה 7", of: x => [x.lv, 7] }
];
const petItems = () => Object.keys(PET_WEAR);
/* The sisters' streak gives their creatures things only it gives (Avsha, 2026-12-07: "special accessories granted
 * only through it ... 4 in a row reward - a choice from modest 2-3 options; 8 in a row - a choice from higher tier
 * 4-5 options; 12 in a row - a 2nd creature"). Every fourth week in a row is a rung: the 4th, 16th, 28th a choice
 * among the fire things of tier 3, the 8th, 20th of tier 4, the 12th, 24th of tier 5. Each rung is a milestone of
 * its own for each run of the streak, keyed by its number and the week the run began ("fire4@2026-11-15"), so a run
 * that breaks and starts again earns its rungs again, and one rung is never given twice. Only a rung whose tier has
 * things is offered (tier 3 so far): a later tier's rungs, reached before its things are made, are offered as soon as
 * they are, while the run goes on (fireReached lists every rung of the run so far). */
const FIRE_TIER = n => 3 + (n / SIS.rung - 1) % 3;
function fireMile(k) {
  const m = /^fire(\d+)@(\d{4}-\d{2}-\d{2})$/.exec(k);
  if (!m) return null;
  const n = +m[1];
  return { k, fire: n, tier: FIRE_TIER(n), how: `${n} שבועות ברצף של כל האחיות`, of: () => [1, 1], sis: "any" };
}
const fireTierHas = t => petItems().some(i => PET_WEAR[i].tier === t);
function fireReached() {
  const s = FAM && FAM.profiles.length > 1 && !SANDBOX ? sisOf() : null, out = [];
  if (!s || !s.since) return out;
  for (let n = SIS.rung; n <= s.streak; n += SIS.rung) if (fireTierHas(FIRE_TIER(n))) out.push(`fire${n}@${s.since}`);
  return out;
}
/* The streak's next rung whose tier has things, for the wardrobe's list: how far the streak is toward it. */
function fireNext(pet) {
  const s = FAM && FAM.profiles.length > 1 && !SANDBOX ? sisOf() : null;
  if (!s || !pet) return [];
  const free = t => petItems().some(k => PET_WEAR[k].fire && PET_WEAR[k].tier === t && !(pet.o || {})[k]);   // a rung with nothing left for her is no goal
  for (let n = (Math.floor(s.streak / SIS.rung) + 1) * SIS.rung, i = 0; i < 3; n += SIS.rung, i++)
    if (free(FIRE_TIER(n))) return [{ k: "fire-next", fire: n, tier: FIRE_TIER(n), how: `${n} שבועות ברצף של כל האחיות`, of: () => [s.streak, n] }];
  return [];
}
const petFire = pet => [...new Set(Object.keys((pet && pet.m) || {}).filter(k => /^fire/.test(k)).concat(pet ? fireReached() : []))].map(fireMile).filter(Boolean);
/* an only child has no sisters to send gifts to or to share a week with; and gifts need the Sheet to carry creatures.
 * A world's milestone is there once worlds are, one for sharing where she can share, and one for a rehearsal of an
 * exam (2026-12-17) where she can hold one: with those two the everyday things have seven milestones for eight, and
 * the special ones four for five, so the last choice is still a choice. */
const petMiles = pet => PET_MILES.filter(m => (!m.sis || (!!FAM && FAM.profiles.length > 1 && (m.sis !== "shared" || petShared()))) && (!m.bg || worldKeys().length > 0) && (!m.page || canPage()) && (!m.mock || canMock())).concat(petFire(pet));
/* the choices that wait: milestones reached whose thing, or world, she has not yet chosen (while one is left to choose) */
const petPending = pet => { const left = fire => petItems().some(k => !(pet.o || {})[k] && !!PET_WEAR[k].fire === fire), worlds = worldKeys().some(k => !(pet.bo || {})[k]);
  const things = left(false), fires = left(true);   // a rung of the streak gives only its own things, every other milestone only the rest
  return petMiles(pet).filter(m => (pet.m || {})[m.k] && !(pet.pm || {})[m.k] && (m.bg ? worlds : m.fire ? fires : things)); };
/* What a milestone offers her: up to three things (or worlds) of its tier that she does not have (of any tier, if that
 * tier is all hers), in an order drawn once for the girl and the milestone, so it is the same each time she looks. */
function petOptions(pet, pid, mile) {
  const all = mile.bg ? worldKeys() : petItems(), has = (mile.bg ? pet.bo : pet.o) || {}, T = mile.bg ? PET_WORLDS : PET_WEAR;
  const free = all.filter(k => !has[k] && (mile.bg || (petSet(k)[0] === k && !!T[k].fire === !!mile.fire))), tier = free.filter(k => T[k].tier === mile.tier), pool = tier.length ? tier : free;   // (a set is offered once, by its first look; the streak's fire things only by its rungs)
  const r = rng(hash(pid + "|" + mile.k)), key = {};
  all.forEach(k => { key[k] = r(); });   // one draw an item, whatever she owns: the order holds as her wardrobe fills (new things are added at the list's end, so the older ones keep their draws)
  if (!mile.bg) all.forEach(k => { if (T[k].fresh) key[k] -= 1; });   // a new thing is offered first
  return pool.sort((a, b) => key[a] - key[b]).slice(0, mile.fire && mile.tier >= 4 ? 5 : 3);   // (the streak's eighth week: "a choice from 'higher tier' 4-5 options")
}
/* What a sister can leave a creature: one a day, her pick of three. It is growth all the same; what differs is what
 * the creature does with it (another place where she chooses, and what her sister gets is not always the same). */
const PET_GIFTS = {
  h: { n: "לב", d: '<path d="M12 20.5C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 9 2.3c0 3.2-2 6.7-9 11.7z"/>', on: E => { E.spawn("heart", ...E.pt(0.5, 0.36), 14); if (!E.busy || E.soft) E.play([{ name: "hop" }]); } },
  t: { n: "עוגייה", d: '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9.5" r="1"/><circle cx="14.5" cy="10.5" r="1"/><circle cx="10.5" cy="14.5" r="1"/><circle cx="15" cy="15" r="1"/>', on: E => { if (E.busy && !E.soft) { E.spawn("heart", ...E.pt(0.5, 0.36), 6); return; } PET_ACTS.e(E); } },
  s: { n: "כוכב", d: '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>', on: E => { E.spawn("spark", ...E.pt(0.5, 0.32), 26); if (!E.busy || E.soft) E.play([{ name: "flip" }]); } }
};
const petGiftOf = x => { const g = String(x || "").slice(11); return PET_GIFTS[g] ? g : "h"; };
const petOf = pid => { L.pet = L.pet || {}; const x = L.pet[pid]; return x && PET_KINDS[x.k] ? x : null; };
/* Anyone's creature: her own from this phone; a sister's (and each girl's, for Dad) from the Sheet's copy. In the
 * demo every creature is on the one phone. */
const PET_FAR = {};
function petAny(pid) {
  if (petReview() && pid !== SANDBOX.p.id) return (L.petSand || {})[pid] || null;
  const mine = me(), near = petOf(pid);
  if (!LIVE || (SANDBOX && SANDBOX.p.id === pid) || (mine && mine.id === pid && near)) return near;
  const prof = FAM && FAM.profiles.find(q => q.id === pid), raw = prof && prof.pet;
  if (!raw) return null;
  if (!PET_FAR[pid] || PET_FAR[pid].raw !== raw) { let o = null; try { o = JSON.parse(raw); } catch (e) { o = null; } PET_FAR[pid] = { raw, o: o && PET_KINDS[o.k] ? o : null }; }
  return PET_FAR[pid].o;
}
const petSisters = p => (FAM ? FAM.profiles : []).filter(q => q.id !== p.id).map(q => ({ p: q, pet: petAny(q.id) }));
/* can creatures be seen across phones: always in the demo, and once the Sheet keeps them */
const petShared = () => petReview() || !LIVE || (PET_LIVE && !!FAM && (FAM.api | 0) >= 9);
const petWorn = pet => PET_SLOTS.map(s => (pet.w || {})[s]).filter((k, i) => k && PET_WEAR[k] && PET_WEAR[k].slot === PET_SLOTS[i]);
/* Its small picture: the resting frame, and over it the resting layer of each thing it wears. A layer's frame is
 * larger than the creature's, so each has its own size and place; with something on its head or back the picture
 * steps back a little, to hold it. */
/* What the app draws of what it wears, in the small picture: the thing it rides as a picture under or beside it, a
 * comet's tail as a small drawing behind it, and fire round it as a glow (.petpic.afire). */
const COMET_PIC = "url('data:image/svg+xml," + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><defs><linearGradient id='g' x1='50' y1='62' x2='97' y2='14' gradientUnits='userSpaceOnUse'><stop offset='0' stop-color='#fff6d2'/><stop offset='.35' stop-color='#ffc850' stop-opacity='.9'/><stop offset='.7' stop-color='#ff823c' stop-opacity='.5'/><stop offset='1' stop-color='#aa64ff' stop-opacity='0'/></linearGradient></defs><path d='M40 74C52 46 74 26 99 10C88 34 76 54 60 80Z' fill='url(#g)'/><path d='M82 20l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4-4.4-1.6 4.4-1.6zM70 42l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1z' fill='#fffbea'/></svg>").replace(/'/g, "%27").replace(/\(/g, "%28").replace(/\)/g, "%29") + "')";   // (no quote of either kind is left in it: it goes into a style attribute)
function petPic(kind, worn) {
  worn = (worn || []).filter(k => PET_WEAR[k]);
  if (!worn.length) return `<span class="petpic" style="background-image:url('${ART}pet/${kind}/rest.webp')" aria-hidden="true"></span>`;
  const lay = petLayers(worn), drawn = d => worn.find(k => PET_WEAR[k].draw === d), ride = drawn("ride"), R = ride && PET_RIDE[ride];
  const far = lay.some(k => ["head", "back", "hand"].includes(PET_WEAR[k].slot));
  // how large the creature's frame is in the box, how much of it is above the box, and how far it stands to a side:
  // with something on its head or back the picture steps back a little; on a board it stands higher, with the board
  // under it; with a scooter it stands to the left, the scooter beside it
  let z = far ? 1.2 : 1.36, top = far ? 0.09 : 0.2012, dx = 0;
  if (R) { z = far ? 1.02 : 1.1; top = 0.88 - (R.stand ? 0.78 : 0.9) / z; dx = R.stand ? 0 : -0.11; }
  const zo = z * (1 + 2 * PET_OVER.side), pc = v => (v * 100).toFixed(2) + "%", at = (left, up, w, h) => `${pc(left / (1 - w || 1e-3))} ${pc(up / (1 - h || 1e-3))}`;
  // a layer's picture is a part of the layer's frame: its size in the box, and where its corner falls (a place in
  // per cent is a share of the room left over, so it is divided by that room)
  const over = lay.slice().reverse().map(k => { const b = petBox(kind, k, "rest"); if (!b) return null;
    const w = b[2] / PET_LAYER * zo, h = b[3] / PET_LAYER * zo, left = -(zo - 1) / 2 + dx + b[0] / PET_LAYER * zo, up = -(top + PET_OVER.top) * z + b[1] / PET_LAYER * zo;
    return { url: `url('${ART}pet/${kind}/${k}/rest.webp')`, size: `${pc(w)} ${pc(h)}`, at: at(left, up, w, h) }; }).filter(Boolean);   // the first picture named is the one on top
  const body = { url: `url('${ART}pet/${kind}/rest.webp')`, size: pc(z), at: `${pc(0.5 + dx / (1 - z))} ${pc(top * z / (z - 1))}` };
  const feet = (0.88 - top) * z, under = [], before = [];
  if (R) { const w = R.w * z, h = w * R.a;   // (a: each picture's height for its width)
    const cx = 0.5 + dx + (R.stand ? 0 : (R.park[0] + R.x) * z), foot = feet + (R.stand ? (R.up - R.y) : -(R.park[1] + R.y)) * z;
    R.pics.forEach(rel => (R.stand ? under : before).push({ url: `url('${ART}${rel}')`, size: `${pc(w)} ${pc(h)}`, at: at(cx - w / 2, foot - h, w, h) })); }
  if (drawn("trail")) under.push({ url: COMET_PIC, size: "100% 100%", at: "0% 0%" });
  const all = over.concat(before.reverse(), [body], under);
  return `<span class="petpic${drawn("aura") ? " afire" : ""}" style="background-image:${all.map(o => o.url).join(",")};background-size:${all.map(o => o.size).join(",")};background-position:${all.map(o => o.at).join(",")}" aria-hidden="true"></span>`;
}
const petGrowth = pet => (+pet.g0 || 0) + Object.values(pet.c || {}).reduce((t, s) => t + [...String(s)].reduce((a, ch) => a + (PET_PTS[ch] || 0), 0), 0);
function petLevel(g) { let lv = 1, need = PET.first; while (g >= need) { g -= need; lv++; need = PET.first + PET.step * (lv - 1); } return { lv, have: g, need }; }
/* How many times it was given something, over all its days: the letters still held by day and the folded ones (t). */
const petCount = (pet, chars) => [...chars].reduce((t, ch) => t + (+((pet.t || {})[ch]) || 0), 0) + Object.values(pet.c || {}).reduce((t, s) => t + [...String(s)].filter(ch => chars.includes(ch)).length, 0);
const petTally = pet => ({ lv: petLevel(petGrowth(pet)).lv, F: petCount(pet, "F"), P: petCount(pet, "P"), R: petCount(pet, "R"), W: petCount(pet, "W"), D: petCount(pet, "D"), M: petCount(pet, "M"), care: petCount(pet, "epwks"), sent: +pet.hs || 0, sis: pet.sw ? 1 : 0 });
/* Has there been a week, since the day it was chosen, in which every sister played five days. */
function petSisWeek(d0) {
  const girls = FAM ? FAM.profiles : [];
  if (girls.length < 2) return false;
  const pl = girls.map(q => playedDays(q.id));
  for (let w = weekStart(d0); w <= weekStart(TODAY); w = addDays(w, 7)) if (pl.every(s => { let n = 0; for (let i = 0; i < 7; i++) if (s.has(addDays(w, i))) n++; return n >= POINTS.weekDays; })) return true;
  return false;
}
/* The milestones it has newly reached: written in m with the day, and noted in nw until she has been told. Each is a
 * choice that waits for her (petPending). A creature from before there were choices keeps what it was given, each
 * thing standing for one of the milestones it had reached. */
function petEarn(pet) {
  const x = petTally(pet), fresh = [];
  pet.o = pet.o || {}; pet.pm = pet.pm || {};
  if (!pet.m) { pet.m = {}; const had = Object.keys(pet.o); let i = 0;
    petMiles(pet).forEach(m => { const [h, n] = m.of(x); if (h >= n) { pet.m[m.k] = TODAY; if (!m.bg && !m.fire && i < had.length) pet.pm[m.k] = had[i++]; else fresh.push(m.k); } }); }
  else petMiles(pet).forEach(m => { if (pet.m[m.k]) return; const [h, n] = m.of(x); if (h >= n) { pet.m[m.k] = TODAY; fresh.push(m.k); } });
  if (fresh.length) pet.nw = (pet.nw || []).concat(fresh);
  return fresh;
}
/* She takes one of the things a milestone offers: it is hers, and on. */
function petTake(pid, mileKey, item) {
  const pet = petOf(pid), mile = petMiles(pet).find(m => m.k === mileKey);
  if (!pet || !mile || !(pet.m || {})[mileKey] || (pet.pm || {})[mileKey] || !petOptions(pet, pid, mile).includes(mile.bg ? item : petSet(item)[0])) return false;
  pet.o = pet.o || {}; pet.pm = pet.pm || {}; pet.w = pet.w || {};
  if (mile.bg) { pet.bo = pet.bo || {}; pet.bo[item] = TODAY; pet.b = item; pet.bv = Date.now(); pet.pm[mileKey] = item; }   // a world: hers, and it moves in
  else { petSet(item).forEach(k => { pet.o[k] = TODAY; }); pet.pm[mileKey] = item; pet.w[PET_WEAR[item].slot] = item; pet.wv = Date.now(); }   // every look of it is hers; the one she took it in is on
  pet.nw = (pet.nw || []).filter(k => k !== mileKey);
  petSave(pid, pet);
  return true;
}
/* Today's care: an action for every PET.per points of the day, and how many are used. */
function petCare(pid) {
  const pet = petAny(pid), e = stats(pid, Y, M).byDay[TODAY], played = !!e && e.reg >= 5;
  const max = played ? Math.min(PET.max, Math.floor(dayPoints(e, POINTS) / PET.per)) : 0;
  const used = [...String(((pet || {}).c || {})[TODAY] || "")].filter(ch => "epwks".includes(ch)).length;
  return { max, used, left: Math.max(0, max - used), played };
}
/* What it wishes for today: the thing that would help her most. Chosen once a day (her lesson, when one is offered;
 * the five, until she has played; else a practice round), and kept, so doing it does not change the wish. */
function petWish(p) {
  L.petWish = L.petWish || {};
  let w = L.petWish[p.id];
  if (!w || w.d !== TODAY) {
    const fx = canFix() ? fixOffer(p) : null;
    w = fx ? { d: TODAY, kind: "lesson", t: fx.st.topic, pool: fx.st.pool } : !playedOn(p.id, TODAY) ? { d: TODAY, kind: "five" } : { d: TODAY, kind: "practice" };
    L.petWish[p.id] = w; save();
  }
  const mine = rows().filter(r => r.p === p.id && r.d === TODAY);
  const done = w.kind === "lesson" ? mine.filter(r => r.r === 3).length >= FIX.n : w.kind === "five" ? playedOn(p.id, TODAY) : mine.filter(r => r.r === 2).length >= PRACTICE.n;
  return Object.assign({ done }, w);
}
/* Writes on its days what her learning has earned it and is not yet there, and the hearts her sisters left it, for
 * the last ten days (the rows a phone holds reach further, but a creature is looked at more often than that); folds
 * old days into one number and their letters into the counts; and notes what it has newly earned to wear.
 * Returns the growth it gained. */
function petCredit(p) {
  const pet = petOf(p.id);
  if (!pet) return 0;
  const all = rows().filter(r => r.p === p.id), was = petGrowth(pet), sisters = petShared() ? petSisters(p) : [], sent = canPage() ? pages().filter(x => x.p === p.id) : [];
  let changed = false;
  pet.c = pet.c || {};
  for (let i = 0; i <= 10; i++) {
    const d = addDays(TODAY, -i);
    if (d < pet.d) break;
    const day = all.filter(r => r.d === d), reg = day.filter(r => !r.r), have = String(pet.c[d] || "");
    let add = "";
    if (reg.length >= 5 && !have.includes("F")) add += "F";
    if (reg.length >= 5 && reg.filter(r => r.ok).length >= reg.length && !have.includes("P")) add += "P";
    if (day.filter(r => r.r === 3).length >= FIX.n && !have.includes("L")) add += "L";
    add += "R".repeat(Math.max(0, Math.min(PET.rounds, Math.floor(day.filter(r => r.r === 2).length / PRACTICE.n)) - [...have].filter(ch => ch === "R").length));
    if (d === TODAY && !have.includes("W") && petWish(p).done) add += "W";
    add += "D".repeat(Math.max(0, Math.min(PET.pages, sent.filter(x => x.d === d).length) - [...have].filter(ch => ch === "D").length));   // what she photographed of school that day
    add += "Q".repeat(Math.max(0, Math.min(PET.pages, sent.filter(x => x.st === "done" && x.done === d).length) - [...have].filter(ch => ch === "Q").length));   // and what of it became questions
    const held = mockDays(day), owe = (ch, n) => { const k = n - [...have].filter(x => x === ch).length; if (k > 0) add += ch.repeat(k); };   // rehearsals of exams handed in that day
    owe("M", held.length); owe("m", held.reduce((n, x) => n + Math.floor(x.ok / PET.mockPer), 0));
    const known = (pet.hf || {})[d] || [], gifts = sisters.map(s => ({ id: s.p.id, g: s.pet && ((s.pet.h || {})[p.id] || []).find(x => String(x).slice(0, 10) === d) })).filter(x => x.g && !known.includes(x.id));
    if (gifts.length) { add += "h".repeat(gifts.length); pet.hf = pet.hf || {}; pet.hf[d] = known.concat(gifts.map(x => x.id)); pet.hn = (pet.hn || []).concat(gifts.map(x => x.id + ":" + petGiftOf(x.g))); }
    if (add) { pet.c[d] = have + add; changed = true; }
  }
  const cut = addDays(TODAY, -PET.keep), near = addDays(TODAY, -12);
  Object.keys(pet.c).filter(d => d < cut).forEach(d => { pet.t = pet.t || {};
    [...String(pet.c[d])].forEach(ch => { pet.g0 = (+pet.g0 || 0) + (PET_PTS[ch] || 0); pet.t[ch] = (+pet.t[ch] || 0) + 1; }); delete pet.c[d]; changed = true; });
  Object.keys(pet.hf || {}).filter(d => d < near).forEach(d => { delete pet.hf[d]; });
  if (!pet.sw && petSisWeek(pet.d)) { pet.sw = 1; changed = true; }
  if (petEarn(pet).length) changed = true;
  if (changed) petSave(p.id, pet);
  return petGrowth(pet) - was;
}
function petSave(pid, pet) { pet.v = Date.now(); L.pet[pid] = pet; save(); petSend(); }
/* The Sheet's copy (api 9). Until the script there knows of creatures it lives on this phone alone; a phone whose
 * creature is newer than the Sheet's sends it, and a phone that has none, or an older one, takes the Sheet's. */
const canPetSync = () => LIVE && PET_LIVE && !SANDBOX && !!FAM && (FAM.api | 0) >= 9;
/* what of a creature the Sheet keeps, in one fixed order, to tell whether two copies say the same */
const petCanon = x => { const sorted = o => Array.isArray(o) ? o.map(sorted) : o && typeof o === "object" ? Object.keys(o).sort().reduce((a, k) => (a[k] = sorted(o[k]), a), {}) : o;
  return JSON.stringify(sorted([x.k, x.n, x.d, +x.g0 || 0, x.c || {}, x.t || {}, x.o || {}, x.w || {}, +x.wv || 0, x.h || {}, +x.hs || 0, x.hf || {}, x.sw ? 1 : 0, x.m || {}, x.pm || {}, x.b || "", x.bo || {}, +x.bv || 0])); };
function petSync() {
  const p = me();
  if (!p || !canPetSync()) return;
  const prof = FAM.profiles.find(q => q.id === p.id), near = petOf(p.id);
  let far = null;
  try { far = prof && prof.pet ? JSON.parse(prof.pet) : null; } catch (e) { far = null; }
  if (!far || !PET_KINDS[far.k]) { if (near && near.sent !== near.v) petSend(); return; }
  if (!near) { far.sent = far.v; L.pet[p.id] = far; save(); if (BOOTED && view === "home" && !layer.innerHTML) show("home", true); return; }
  if ((+far.v || 0) === (+near.v || 0)) return;
  // Two copies that differ (she used another phone): its kind and its name are the newer one's, what it wears is
  // as it was last dressed, and nothing either phone gave it is lost. A day's letters are joined, each as many times as the copy that has it most.
  const newer = (+far.v || 0) > (+near.v || 0) ? far : near, older = newer === far ? near : far, cut = addDays(TODAY, -PET.keep);
  const base = (+newer.g0 || 0) >= (+older.g0 || 0) ? newer : older, out = Object.assign({}, newer, { g0: +base.g0 || 0, c: {} });
  const count = (str, ch) => [...str].filter(x => x === ch).length;
  new Set(Object.keys(newer.c || {}).concat(Object.keys(older.c || {}))).forEach(d => {
    const x = String((newer.c || {})[d] || ""), y = String((older.c || {})[d] || "");
    if (d < cut) { if ((base.c || {})[d]) out.c[d] = String(base.c[d]); return; }   // days already folded into the larger g0 are not counted again
    let m = x; new Set(y).forEach(ch => { const more = count(y, ch) - count(x, ch); if (more > 0) m += ch.repeat(more); });
    out.c[d] = m;
  });
  const both = (f, join) => { const a = newer[f] || {}, b = older[f] || {}, o = {}; new Set(Object.keys(a).concat(Object.keys(b))).forEach(k => { o[k] = k in a && k in b ? join(a[k], b[k]) : k in a ? a[k] : b[k]; }); return o; };
  const lists = (a, b) => [...new Set([].concat(a || [], b || []))].sort().slice(-10);
  if (base.t) out.t = Object.assign({}, base.t); else delete out.t;
  out.o = both("o", (a, b) => a < b ? a : b);                       // hers since the earlier day
  const dressed = (+older.wv || 0) > (+newer.wv || 0) ? older : newer; out.w = Object.assign({}, dressed.w || {}); out.wv = +dressed.wv || 0;   // what it wears: as it was last dressed
  out.h = both("h", lists); out.hf = both("hf", lists); out.hs = Math.max(+newer.hs || 0, +older.hs || 0); out.sw = newer.sw || older.sw ? 1 : 0;
  if (newer.m || older.m) { out.m = both("m", (a, b) => a < b ? a : b); out.pm = both("pm", a => a); }   // a milestone is reached once; its choice is the newer copy's
  if (newer.bo || older.bo) { out.bo = both("bo", (a, b) => a < b ? a : b);   // her worlds: every one either phone has; the one it is in is where she last moved it
    const housed = (+older.bv || 0) > (+newer.bv || 0) ? older : newer, here = housed.b || newer.b || older.b; if (here) out.b = here; out.bv = +housed.bv || 0; }
  const same = petCanon(out) === petCanon(far);
  out.v = same ? far.v : Date.now(); out.sent = same ? far.v : 0; out.s = near.s; out.hn = near.hn;
  out.nw = near.nw || [];
  L.pet[p.id] = out; save();
  if (!same) petSend();
  if (BOOTED && view === "home" && !layer.innerHTML) show("home", true);
}
let PET_BUSY = false;
async function petSend() {
  const p = me(), pet = p && petOf(p.id);
  if (!pet || !canPetSync() || PET_BUSY || pet.sent === pet.v) return;
  PET_BUSY = true;
  const v = pet.v, copy = Object.assign({}, pet); ["sent", "s", "nw", "hn", "demo"].forEach(k => delete copy[k]);   // this phone's own notes
  try { await api("profile", { p: p.id, pet: JSON.stringify(copy) }); const now = petOf(p.id); if (now && now.v === v) { now.sent = v; save(); } } catch (e) { PET_BUSY = false; return; /* the next change, or the next opening */ }
  PET_BUSY = false;
  const now = petOf(p.id); if (now && now.sent !== now.v) petSend();   // it changed while this was on its way
}
/* The demo has no Sheet, so her sisters' creatures are made up once, for the screens that show them. In Dad's review
 * (petReview) two are made up for the girls afresh each day, one of which has left his test creature a cookie. */
function petDemo() {
  const p = me(), review = petReview();
  if (!p || (LIVE && !review) || (!LIVE && SANDBOX) || (review ? L.petSandDay === TODAY : L.petDemo)) return;
  const store = review ? (L.petSand = {}) : (L.pet = L.pet || {});
  if (review) L.petSandDay = TODAY; else L.petDemo = 1;
  const looks = [{ k: "dragon", n: "אש", g0: 262, w: { head: "wizard", neck: "bow" }, o: { bow: 1, beanie: 1, wizard: 1 } }, { k: "bunny", n: "שלג", g0: 131, w: { face: "glasses", head: "flowers" }, o: { bow: 1, glasses: 1, flowers: 1 } }];
  FAM.profiles.filter(q => q.id !== p.id && !store[q.id]).slice(0, looks.length).forEach((q, i) => { const x = looks[i];
    const home = worldKeys()[(i * 3 + 1) % Math.max(1, worldKeys().length)];   // a made-up creature lives somewhere too
    store[q.id] = Object.assign({ k: x.k, n: x.n, d: addDays(TODAY, -14), g0: x.g0, c: {}, w: x.w, o: Object.fromEntries(Object.keys(x.o).map(k => [k, addDays(TODAY, -3)])), h: i ? {} : { [p.id]: [TODAY + ":t"] }, v: 1, demo: 1 }, home ? { b: home, bo: { [home]: addDays(TODAY, -3) } } : {}); });
  save();
}

/* The creature, drawn: the frame of the motion it is in with what it wears laid over it, a short blend from one
 * motion into the next, a blink and a smile at rest, and small things that fly round it (hearts, bubbles, notes,
 * crumbs, sparks). A motion's sheet is fetched when it is first wanted, with the same motion's layer of each thing
 * worn, and the motion starts when they have come; one that cannot be had is passed over, and what it was for
 * happens all the same. The canvas is larger than the creature's frame (PET_OVER), which is its bottom middle. */
function petEngine(cv, fxc, kind, worn) {
  const T = cv.clientWidth, S = T / (1 + 2 * PET_OVER.side), dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = cv.height = Math.round(T * dpr); fxc.width = Math.round(fxc.clientWidth * dpr); fxc.height = Math.round(fxc.clientHeight * dpr);
  const ctx = cv.getContext("2d"), fx = fxc.getContext("2d"), snap = document.createElement("canvas"), sctx = snap.getContext("2d"), fr = document.createElement("canvas"), fctx = fr.getContext("2d"), sheets = {};
  snap.width = snap.height = fr.width = fr.height = cv.width;
  const bx = Math.round(PET_OVER.side * S * dpr), bs = cv.width - 2 * bx, by = cv.height - bs, u = cv.width / PET_LAYER;   // the creature's own frame on the canvas; a layer's px on it
  let wear = petLayers(worn), extra = (worn || []).filter(k => PET_WEAR[k] && PET_WEAR[k].draw), came = 0, frKey = "", shown = "";   // the layers of sheets; what the app draws itself
  let lifted = 0;   // how high it stands on what it rides, in px (the board), which the places of its hearts and its treat follow
  const base = name => `pet/${kind}/${name}.webp`, layerOf = (k, name) => `pet/${kind}/${k}/${name === "blink" || name === "smile" ? "rest" : name}.webp`;
  const get = rel => sheets[rel] !== undefined ? Promise.resolve(sheets[rel]) : artImg(rel).then(im => { came++; return (sheets[rel] = im); }, () => (sheets[rel] = null));
  const fetchClip = name => Promise.all([get(base(name))].concat(wear.map(k => get(layerOf(k, name))))).then(a => a[0]);
  const sheet = name => sheets[base(name)];
  const E = { S, W: fxc.clientWidth, H: fxc.clientHeight, busy: false, soft: false, lock: false, face: null, asleep: false, sleepPose: "asleep", parts: [], treat: null, after: null, tick: null, paint: null };
  E.cv = cv; E.grow = +getComputedStyle(cv).getPropertyValue("--grow") || 1;
  E.pt = (fx2, fy2) => [cv.offsetLeft + PET_OVER.side * S + (0.5 + (fx2 - 0.5) * E.grow) * S, cv.offsetTop + PET_OVER.top * S + (0.88 - (0.88 - fy2) * E.grow) * S - lifted];
  let cur = { name: "rest", t: 0, hold: true }, queue = [], blend = 0, onEnd = null, last = 0, blinkAt = 2.6, blinkTill = 0, token = 0;
  /* the frame k of a motion with what it wears, put together on a canvas of its own; done again only when it changes */
  const compose = (name, k) => {
    const real = sheet(name) ? name : "rest", im = sheet(real);
    if (!im) return false;
    const n = PET_CLIPS[real], F = im.width / Math.min(8, n);
    k = Math.max(0, Math.min(n - 1, k));
    const fl = !REDUCED && wear.some(w => PET_WEAR[w] && PET_WEAR[w].fire) ? Math.floor(performance.now() / 70) : 0;   // a fire thing flickers: a new picture every 70 ms
    const key = real + ":" + k + ":" + wear.join(",") + ":" + came + ":" + fl;
    if (key === frKey) return true;
    frKey = key; fctx.clearRect(0, 0, fr.width, fr.height);
    fctx.drawImage(im, (k % 8) * F, Math.floor(k / 8) * F, F, F, bx, by, bs, bs);
    for (const w of wear) { const om = sheets[layerOf(w, real)], b = petBox(kind, w, real); if (!om || !b) continue;
      fctx.drawImage(om, (k % 8) * b[2], Math.floor(k / 8) * b[3], b[2], b[3], b[0] * u, b[1] * u, b[2] * u, b[3] * u);
      if (fl && PET_WEAR[w].fire) {   // its own picture again, added as light: the flames and the gold brighten, the black stays black
        fctx.globalCompositeOperation = "lighter"; fctx.globalAlpha = 0.12 + 0.2 * (0.5 + 0.5 * Math.sin(fl * 1.9) * Math.sin(fl * 0.71 + 1.3));
        fctx.drawImage(om, (k % 8) * b[2], Math.floor(k / 8) * b[3], b[2], b[3], b[0] * u, b[1] * u, b[2] * u, b[3] * u);
        fctx.globalCompositeOperation = "source-over"; fctx.globalAlpha = 1; } }
    return true;
  };
  /* A long motion's sheets, with four things on, are tens of megabytes as pictures: when it has played they are let
   * go, and fetched again (from the phone's own copy) the next time. The short ones it is always in are kept. */
  const KEEP = ["rest", "blink", "smile", "asleep", "abed", "hop", "look"];
  const letGo = name => { if (KEEP.includes(name) || name === cur.name || queue.some(x => x.name === name)) return;
    [base(name)].concat(wear.map(k => layerOf(k, name))).forEach(rel => { if (sheets[rel] !== undefined) { delete sheets[rel]; artImg.drop(rel); } }); };
  /* a motion's sound (snd) starts when the motion does, or sndAt seconds into it; one that repeats (a walk's steps)
   * lasts as long as the motion and stops with it */
  const voice = (name, opt) => { if (!opt || !opt.snd) return; const secs = opt.loop ? (PET_CLIPS[name] || 1) / PET.fps * (opt.times || 1) : 0, mine = token;
    const go = () => { if (cv.isConnected && mine === token) snd(opt.snd, { alive: () => cv.isConnected && (!secs || cur.name === name), secs: secs, pan: opt.pan }); };
    if (opt.sndAt) setTimeout(go, opt.sndAt * 1000); else go(); };
  const start = (name, opt) => { const was = cur.name; if (cur.off) cur.off(); sctx.clearRect(0, 0, snap.width, snap.height); sctx.drawImage(cv, 0, 0); blend = REDUCED ? 0 : 1; cur = Object.assign({ name, t: 0, hold: false, loop: false, times: 1 }, opt || {}); cur.t = (cur.from || 0) / PET.fps; cur.total = cur.times; if (was !== name) letGo(was); voice(name, opt); if (REDUCED) draw(0); };
  /* E.after is what waits for the motion in hand (a new level's cheer); while a care scene has the creature (E.lock)
   * it waits for the scene too. */
  const later = () => { if (E.lock || E.busy) return; const g = E.after; E.after = null; if (g) g(); };
  const finish = () => { E.busy = false; E.soft = false; start(E.asleep ? E.sleepPose : "rest", { hold: true }); const f = onEnd; onEnd = null; if (f) f(); later(); };
  E.unlock = () => { E.lock = false; later(); };
  /* list: [{ name, loop, times, stay }]; done when the last has played; gentle: one that gives way to her tap */
  E.play = (list, done, gentle) => {
    const mine = ++token;
    E.busy = true; E.soft = !!gentle; onEnd = done || null;
    if (!REDUCED) { cv.classList.remove("pop"); void cv.offsetWidth; cv.classList.add("pop"); }
    Promise.all(list.map(x => fetchClip(x.name))).then(() => {
      if (mine !== token || !cv.isConnected) return;
      const have = list.filter(x => sheet(x.name));
      if (REDUCED || !have.length) { const v = list.find(x => x.snd); if (v) snd(v.snd, { alive: () => cv.isConnected }); finish(); return; }   // with no motion its sound is still heard, once
      queue = have.slice(1); start(have[0].name, have[0]);
    });
  };
  /* a quick squash, as at each bite; a happy shimmy where it stands; a motion's sheets asked for ahead */
  E.pulse = () => { if (REDUCED) return; cv.classList.remove("pop"); void cv.offsetWidth; cv.classList.add("pop"); };
  E.wiggle = () => { if (REDUCED) return; E.face = "smile"; cv.classList.remove("pop", "wig"); void cv.offsetWidth; cv.classList.add("wig"); setTimeout(() => { cv.classList.remove("wig"); E.face = null; }, 820); };
  E.warm = names => names.forEach(nm => fetchClip(nm));
  E.still = name => fetchClip(name).then(() => { if (cv.isConnected) { ++token; E.busy = false; queue = []; start(name, { hold: true }); } });
  /* one frame of a motion, held (seated: the last of "sit"); back to rest, or asleep, with rest() */
  E.pose = (name, frame) => fetchClip(name).then(() => { if (cv.isConnected) { ++token; E.busy = false; queue = []; onEnd = null; start(sheet(name) ? name : "rest", { hold: true, from: frame || 0 }); } });
  E.showing = () => cur.name;
  E.rest = () => { ++token; queue = []; onEnd = null; E.busy = false; E.soft = false; start(E.asleep ? E.sleepPose : "rest", { hold: true }); };
  /* a value eased from a to b over secs, handed to fn each frame; then done() */
  const tweens = [];
  E.tween = (a, b, secs, fn, done, ease) => { if (REDUCED || secs <= 0) { fn(b); if (done) done(); return; } tweens.push({ a, b, secs, fn, done, t: 0, ease: ease || (x => 1 - Math.pow(1 - x, 3)) }); };
  /* what it wears, changed while it is on screen */
  E.wear = list => { const all = (list || []).filter(k => PET_WEAR[k]), next = petLayers(all); return Promise.all(next.map(k => Promise.all([get(layerOf(k, "rest")), get(layerOf(k, cur.name))]))).then(() => { wear = next; extra = all.filter(k => PET_WEAR[k].draw); dress(); frKey = ""; shown = ""; if (REDUCED && cv.isConnected) draw(0); }); };
  E.spawn = (kind2, x, y, n) => { if (REDUCED) return; for (let i = 0; i < n; i++) E.parts.push({ kind: kind2, x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 16, vx: (Math.random() - 0.5) * 50, vy: -40 - Math.random() * 60, life: 0, max: 0.9 + Math.random() * 0.8, s: 6 + Math.random() * 7, r: Math.random() * 6 }); };
  const heart = (x, y, s) => { fx.beginPath(); fx.moveTo(x, y + s * 0.3); fx.bezierCurveTo(x - s, y - s * 0.5, x - s * 0.5, y - s * 1.1, x, y - s * 0.45); fx.bezierCurveTo(x + s * 0.5, y - s * 1.1, x + s, y - s * 0.5, x, y + s * 0.3); fx.fill(); };
  const star = (x, y, s, rot) => { fx.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + i * Math.PI / 5, r = i % 2 ? s * 0.45 : s; fx[i ? "lineTo" : "moveTo"](x + Math.sin(a) * r, y - Math.cos(a) * r); } fx.closePath(); fx.fill(); };
  const drawFx = dt => {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, fxc.clientWidth, fxc.clientHeight);
    E.parts = E.parts.filter(q => (q.life += dt) < q.max);
    for (const q of E.parts) {
      q.x += q.vx * dt; q.y += q.vy * dt; if (q.kind === "crumb") q.vy += 260 * dt; else q.vx *= 0.985;
      const k = q.life / q.max; fx.globalAlpha = Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.95;
      if (q.kind === "heart") { fx.fillStyle = k < 0.5 ? "#FF7FA8" : "#FFB3C9"; heart(q.x, q.y, q.s * (0.7 + k * 0.5)); }
      else if (q.kind === "bubble") { const bx2 = q.x + Math.sin(q.life * 5 + q.r) * 5; fx.strokeStyle = "rgba(190,240,255,.9)"; fx.lineWidth = 1.4; fx.beginPath(); fx.arc(bx2, q.y, q.s, 0, 7); fx.stroke(); fx.fillStyle = "rgba(255,255,255,.55)"; fx.beginPath(); fx.arc(bx2 - q.s * 0.35, q.y - q.s * 0.35, q.s * 0.22, 0, 7); fx.fill(); }
      else if (q.kind === "note") { fx.fillStyle = [cssVar("--a3") || "#67E8F9", "#F2C56B", "#FF9FC0"][Math.floor(q.r) % 3]; fx.font = `${Math.round(q.s * 2.4)}px serif`; fx.fillText(Math.floor(q.r) % 2 ? "♪" : "♫", q.x, q.y); }
      else if (q.kind === "crumb") { fx.fillStyle = "#F2C56B"; star(q.x, q.y, q.s * 0.5, q.r + q.life * 4); }
      else if (q.kind === "ember") { fx.fillStyle = k < 0.4 ? "#FFE08A" : k < 0.75 ? "#FF9A3C" : "#E2472A"; fx.beginPath(); fx.arc(q.x + Math.sin(q.life * 6 + q.r) * 3, q.y, q.s * (1 - k * 0.6), 0, 7); fx.fill(); }
      else { fx.fillStyle = "#FFF3C4"; star(q.x, q.y, q.s * (1 - k) * 0.9, q.r + q.life * 3); }
    }
    const tr = E.treat;
    if (tr) {   // the treat on its way to its mouth
      tr.t += dt; const k = Math.min(1, tr.t / tr.fly), e = 1 - Math.pow(1 - k, 3), x = tr.x0 + (tr.x1 - tr.x0) * e, y = tr.y0 + (tr.y1 - tr.y0) * e - Math.sin(k * Math.PI) * 70;
      // each bite: a piece of it gone, crumbs, and the eater squashes as it chews
      while (tr.bites.length && tr.t >= tr.bites[0]) { tr.bites.shift(); tr.left--; E.spawn("crumb", tr.x1, tr.y1, 6); E.pulse(); buzz(8); }
      if (tr.left <= 0) E.treat = null;
      else { const r = 15, spin = k < 1 ? tr.t * 5 : 0;
        fx.save(); fx.translate(x, y); fx.rotate(spin); fx.globalAlpha = 1;
        fx.shadowColor = "rgba(242,197,107,.75)"; fx.shadowBlur = 12; fx.fillStyle = "#D9A441"; fx.beginPath(); fx.arc(0, 0, r, 0, 7); fx.fill(); fx.shadowBlur = 0;
        fx.strokeStyle = "#B8832F"; fx.lineWidth = 1.6; fx.beginPath(); fx.arc(0, 0, r - 0.8, 0, 7); fx.stroke();
        fx.fillStyle = "#5B3A1E"; [[-5, -4, 2.3], [4, -6, 1.9], [6, 3, 2.4], [-3, 6, 2.1], [0, 0, 1.7]].forEach(c => { fx.beginPath(); fx.arc(c[0], c[1], c[2], 0, 7); fx.fill(); });
        // what was bitten off, on the side of its mouth
        fx.globalCompositeOperation = "destination-out";
        for (let b = 0; b < tr.whole - tr.left; b++) { fx.beginPath(); fx.arc(-r * 0.85 + b * 3, (b ? 1 : -1) * r * 0.5 * (b ? 1 : 0.9), r * (0.62 + b * 0.16), 0, 7); fx.fill(); }
        fx.restore(); }
    }
    fx.globalAlpha = 1;
    if (E.paint) { E.paint(fx, dt); fx.globalAlpha = 1; }   // a care scene's own drawing: foam, the place to press
  };
  /* ---- what the app itself draws of what it wears (PET_WEAR's `draw`): the streak's eighth week ----
   * A mantle of fire: what is on its canvas, small and so blurred, filled with fire and laid behind it three times,
   * each larger and taller from its feet, never still; embers rise round it. A comet's tail: a ribbon of light on a
   * canvas of its own behind it, a chain of points that follow its middle with a lag, so the tail trails up and away
   * while it stands and streams behind it when it moves; small stars run down it. What it rides: a picture or two
   * that move with it (PET_RIDE), set behind its canvas and before it. The board hovers and it stands on it; the
   * scooter waits beside it until it rides. While it sleeps or is in a care scene its ride is put away. */
  const st = cv.parentElement, am = document.createElement("canvas"), actx = am.getContext("2d"), bm = document.createElement("canvas"), bctx = bm.getContext("2d"), tail = [];
  const AURA = [[1.05, 1.02, 0.95, "#fff2a8", "#ffb52e"], [1.11, 1.08, 0.62, "#ffc640", "#ff6a14"], [1.19, 1.14, 0.34, "#ff7a1e", "#d42a0a"]];   // three coats, each wider and taller: how much, how strong, its colour at the foot and at the tip
  am.width = am.height = bm.width = bm.height = Math.max(48, Math.round(cv.width / 7));
  let under = null, uctx = null, ride = null, emberAt = 0, away = false;
  const has = d => extra.find(k => PET_WEAR[k].draw === d), setv = (k, v) => st.style.setProperty(k, v), pxOf = k => parseFloat(st.style.getPropertyValue(k)) || 0;
  const aura = t => {
    // its shape, small: each upright strip of two pixels is drawn taller from its feet by a flicker that runs
    // smoothly across it, so the top of the shape is tongues of flame that rise and fall (drawn back seven times
    // larger they are soft)
    const W = am.width, H = am.height, fs = H * 0.904, sw = 2, tt = REDUCED ? 0 : t;
    bctx.clearRect(0, 0, W, H); bctx.drawImage(cv, 0, 0, W, H);
    actx.globalCompositeOperation = "source-over"; actx.clearRect(0, 0, W, H);
    for (let x = 0; x < W; x += sw) { const u = x / W, f = Math.max(0, Math.sin(u * 38 + tt * 6.1) * 0.55 + Math.sin(u * 17 - tt * 4.3) * 0.45), k = 1.02 + 0.17 * f * f;
      actx.drawImage(bm, x, 0, sw, H, x, fs * (1 - k), sw, H * k); }
    const cx = cv.width / 2, fy = cv.height * 0.904;   // its feet: the fire grows from there
    ctx.save(); ctx.globalCompositeOperation = "destination-over";
    AURA.forEach((a, i) => { const wob = REDUCED ? 0 : Math.sin(t * (5.3 + i * 1.7) + i * 2.1), sx = a[0] + 0.012 * wob, sy = a[1] + (REDUCED ? 0 : 0.025 * Math.sin(t * (4.1 + i * 1.3) + i)), sk = REDUCED ? 0 : 0.025 * (i + 1) * Math.sin(t * (3.1 + i) + i * 1.7);
      actx.globalCompositeOperation = "source-in"; const g = actx.createLinearGradient(0, H * 0.92, 0, H * 0.05); g.addColorStop(0, a[3]); g.addColorStop(1, a[4]); actx.fillStyle = g; actx.fillRect(0, 0, W, H);   // (the shape keeps its own alpha: hottest next to it, red at the tips)
      ctx.globalAlpha = a[2] * (0.88 + 0.12 * wob) * (E.asleep ? 0.45 : 1);   // (asleep, its fire burns low)
      ctx.setTransform(sx, 0, -sk, sy, cx - sx * cx + sk * fy, fy - sy * fy);   // grown from its feet, and leaning a little, as a flame does
      ctx.drawImage(am, 0, 0, cv.width, cv.height); });
    ctx.restore();
  };
  const spark4 = (c, x, y, r) => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * 0.3 : r; c[i ? "lineTo" : "moveTo"](x + Math.sin(a) * q, y - Math.cos(a) * q); } c.closePath(); c.fill(); };
  const trail = (t, dt) => {
    const u2 = S * E.grow, N = 14, seg = u2 * 0.052;
    uctx.setTransform(dpr, 0, 0, dpr, 0, 0); uctx.clearRect(0, 0, fxc.clientWidth, fxc.clientHeight);
    if (E.asleep) { tail.length = 0; return; }   // asleep, it has no tail
    const p0 = E.pt(0.5, 0.52), hx = p0[0], hy = p0[1] + pxOf("--py");   // the middle of its body
    if (tail.length && Math.abs(hx - tail[0].x) > u2 * 1.1) tail.length = 0;   // it has gone off one side and come in from the other: the tail does not cross the screen after it
    if (!tail.length) for (let i = 0; i < N; i++) tail.push({ x: hx + i * seg * 0.92, y: hy - i * seg * 0.6 });
    tail[0].x = hx; tail[0].y = hy;
    for (let i = 1; i < N; i++) { const a = tail[i - 1], b = tail[i], wave = REDUCED ? 0 : Math.sin(t * 2.4 - i * 0.5) * seg * 0.34 * (i / N), k = REDUCED ? 1 : Math.min(1, dt * (20 - i));
      b.x += (a.x + seg * 0.92 + wave * 0.6 - b.x) * k; b.y += (a.y - seg * 0.6 + wave - b.y) * k; }
    const side = (sgn, w0) => tail.map((q, i) => { const a = tail[Math.max(0, i - 1)], b = tail[Math.min(N - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, w = w0 * Math.pow(1 - i / (N - 1), 0.8); return [q.x - dy / len * w * sgn, q.y + dx / len * w * sgn]; });
    const tip = tail[N - 1], g = uctx.createLinearGradient(hx, hy, tip.x, tip.y);
    g.addColorStop(0, "rgba(255,246,210,.95)"); g.addColorStop(0.3, "rgba(255,200,80,.85)"); g.addColorStop(0.65, "rgba(255,130,60,.5)"); g.addColorStop(1, "rgba(170,100,255,0)");
    uctx.fillStyle = g;
    [[u2 * 0.21, 0.18], [u2 * 0.16, 0.3], [u2 * 0.115, 0.55], [u2 * 0.065, 0.95]].forEach(w => { const pts = side(1, w[0]).concat(side(-1, w[0]).reverse()); uctx.globalAlpha = w[1]; uctx.beginPath(); pts.forEach((q, i) => uctx[i ? "lineTo" : "moveTo"](q[0], q[1])); uctx.closePath(); uctx.fill(); });   // wide and faint to narrow and bright: a soft edge
    uctx.fillStyle = "#FFFBEA";
    for (let j = 0; j < 6; j++) { const f = ((REDUCED ? 0.1 : t * 0.45) + j / 6) % 1, at = f * (N - 1), i = Math.floor(at), a = tail[i], b = tail[Math.min(N - 1, i + 1)];
      uctx.globalAlpha = Math.sin(f * Math.PI) * 0.95; spark4(uctx, a.x + (b.x - a.x) * (at - i) + Math.sin(j * 2.3) * u2 * 0.05 * (1 - f), a.y + (b.y - a.y) * (at - i) + Math.cos(j * 1.7) * u2 * 0.05 * (1 - f), u2 * 0.024 * (1.35 - f)); }
    uctx.globalAlpha = 1;
  };
  /* what it wears has changed (or it is new on the screen): the tail's canvas and the thing it rides, made or let go */
  const dress = () => {
    const tr = has("trail"), rk = has("ride") || null;
    if (tr && !under && st) { under = document.createElement("canvas"); under.className = "petfx under"; under.setAttribute("aria-hidden", "true"); st.insertBefore(under, st.querySelector(".petprops, .petcv")); under.width = fxc.width; under.height = fxc.height; uctx = under.getContext("2d"); }
    if (!tr && under) { under.remove(); under = uctx = null; tail.length = 0; }
    if ((ride ? ride.key : null) === rk || !st) return;
    if (ride) {   // taken off, perhaps in the middle of a trick: what is still running of it does nothing more (`gone`), and the creature is itself again, in the middle
      const was = ride; was.gone = true; was.els.forEach(d => d.remove());
      ["--rx", "--ry", "--rr", "--rs", "--rf", "--face", "--ride", "--bob"].concat(was.busy || (was.on && !was.R.stand) ? ["--walk", "--py", "--pr"] : []).forEach(k => st.style.removeProperty(k));
      st.classList.remove("riding", "onride"); if (was.on && !was.R.stand) E.rest();
      ride = E.ride = null; lifted = 0; }
    const R = rk && PET_RIDE[rk];
    if (!R) return;
    const mk = (cls, html) => { const d = document.createElement("div"); d.className = `petride ${rk} ${cls}`; d.setAttribute("aria-hidden", "true"); d.innerHTML = html; return d; };
    const pic = (i, cls) => `<img class="prop ${cls}" src="${ART}${R.pics[i]}" alt="" style="--x:${R.x};--y:${R.y};--w:${R.w}">`;
    const back = mk("back", pic(0, R.stand ? "board" : "aft")), front = mk("front", R.stand ? "" : pic(0, "aft") + pic(1, "fore"));
    st.insertBefore(back, cv); st.insertBefore(front, cv.nextSibling);
    const u2 = () => S * E.grow;
    const me = ride = E.ride = { key: rk, R, els: [back, front], on: !!R.stand, busy: false, gone: false, shown: "",
      get lift() { return R.up * u2(); }, get park() { return R.stand ? [0, 0] : [R.park[0] * u2(), -R.park[1] * u2()]; },
      away: () => away || me.gone,
      /* the creature and its ride together: x from the middle, how high over where they stand, a lean, and the way they face (1 left, -1 right) */
      at: (x, up, turn, face) => { if (me.gone) return; const y = (me.park[1] - up).toFixed(1) + "px";   // (the scooter is ridden along the line it is parked on, a little nearer than the creature stands)
        setv("--walk", x.toFixed(1) + "px"); setv("--py", y); setv("--pr", (turn || 0).toFixed(2) + "deg"); setv("--rx", x.toFixed(1) + "px"); setv("--ry", y); setv("--rr", (turn || 0).toFixed(2) + "deg"); if (face) { setv("--face", face); setv("--rf", face); } },
      /* the creature back in the middle, and its ride where it waits: under it, or parked beside it */
      home: () => { if (me.gone) return; ["--walk", "--py", "--pr", "--face", "--rr", "--rs", "--rf"].forEach(k => st.style.removeProperty(k)); const pk = me.park; if (R.stand) { st.style.removeProperty("--rx"); st.style.removeProperty("--ry"); } else { setv("--rx", pk[0].toFixed(1) + "px"); setv("--ry", pk[1].toFixed(1) + "px"); } },
      /* the scooter: the creature is on it (its rear part goes behind the creature) or off it */
      mount: v => { if (R.stand || me.gone) return; me.on = !!v; st.classList.toggle("riding", !!v); lifted = v ? me.lift : 0; me.shown = ""; },
      /* on to the scooter or off it (the board it is always on): it hops where it stands and the scooter rolls in
       * under it, or back to where it waits; at the hop's top it takes its riding pose, or its own again. (It
       * first hopped over to the scooter: a creature fully grown then rode half off the screen's side.) */
      hop: (on, done) => { if (R.stand || me.gone) { if (done) done(); return; }
        const X = me.park[0], Y = me.park[1], L0 = me.lift; let sw = false; E.pulse();
        E.tween(0, 1, 0.42, v => { const g = on ? v : 1 - v;
          if (me.gone) return;
          if (v > 0.5 && !sw) { sw = true; if (on) { E.pose("stroll", R.pose); me.mount(true); } else { E.rest(); me.mount(false); } }
          setv("--rx", (X * (1 - g)).toFixed(1) + "px"); setv("--py", (Y * g - (Math.sin(v * Math.PI) * 0.15 * u2() + L0 * g - (me.on ? L0 : 0))).toFixed(1) + "px"); },
          () => { if (!on) me.home(); if (done) done(); }, x => x); },
      hit: (x, y) => !away && !me.gone && me.els.some(d => Array.from(d.querySelectorAll("img")).some(im => { const r = im.getBoundingClientRect(); return r.width > 0 && x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8; })) };
    me.home(); if (!R.stand) fetchClip("stroll");
  };
  const rideTick = (t, dt) => {
    // (with reduced motion a scene is its plain motion, with nothing dropping round it, and nothing is drawn again
    // when it ends: its ride put away for it stayed away, the creature on the floor, until the next thing it did)
    const out = E.asleep || (!REDUCED && st.classList.contains("inscene") && !st.classList.contains("ridegame"));
    if (out !== away) { away = out; ride.els.forEach(d => { d.style.opacity = out ? "0" : ""; }); }
    const want = !out && ride.on ? ride.lift : 0;
    lifted += (want - lifted) * (REDUCED || ride.R.park ? 1 : Math.min(1, dt * 9)); if (Math.abs(want - lifted) < 0.4) lifted = want;   // (on to the board it rises; on to the scooter it hops)
    const bob = !out && ride.R.stand && !REDUCED ? Math.round(Math.sin(t * 2.2) * 0.012 * S * E.grow * 2) / 2 : 0, key = lifted.toFixed(1) + "|" + bob;
    if (key !== ride.shown) { ride.shown = key; setv("--ride", (-lifted).toFixed(1) + "px"); setv("--bob", bob + "px"); st.classList.toggle("onride", lifted > 1); }
  };
  const draw = t => {
    const dt = Math.min(0.1, Math.max(0, t - last)); last = t;
    for (let i = tweens.length - 1; i >= 0; i--) { const w = tweens[i]; w.t += dt; const k = Math.min(1, w.t / w.secs); w.fn(w.a + (w.b - w.a) * w.ease(k)); if (k >= 1) { tweens.splice(i, 1); if (w.done) w.done(); } }
    if (E.tick) E.tick(dt);
    if (ride) rideTick(t, dt);
    // a motion's item may name a part of it (from, to: frames) and a step(p) called with how far through it is
    const n = PET_CLIPS[cur.name] || 1, first = (cur.from || 0) / PET.fps, dur = Math.min(n, cur.to || n) / PET.fps;
    if (!cur.hold && sheet(cur.name)) { cur.t += dt;
      if (cur.step) cur.step(Math.max(0, Math.min(1, ((cur.total - cur.times) * (dur - first) + cur.t - first) / (cur.total * (dur - first)))));
      if (cur.t >= dur - 0.5 / PET.fps) { if (cur.loop && --cur.times > 0) cur.t = first; else if (queue.length) { const nx = queue.shift(); start(nx.name, nx); } else if (cur.stay) { cur.hold = true; cur.t = dur - 1 / PET.fps; E.busy = false; const f = onEnd; onEnd = null; if (f) f(); } else finish(); } }
    blend = Math.max(0, blend - dt / 0.2);
    let name = cur.name;
    if (name === "rest" && !REDUCED) { if (t > blinkAt) { blinkTill = t + 0.13; blinkAt = t + 2.4 + Math.random() * 2.6; } name = E.face && sheet(E.face) ? E.face : t < blinkTill && sheet("blink") ? "blink" : "rest"; }
    const fire = !!has("aura"), ok = compose(name, name === cur.name ? Math.round(cur.t * PET.fps) : 0), now = frKey + "|" + blend.toFixed(3) + (fire && !REDUCED ? "|" + Math.floor(t * 14) : "");   // (fire round it is never still: drawn again fourteen times a second)
    if (now !== shown) {   // a creature at rest is the same picture for seconds: it is not drawn again
      shown = now;
      ctx.globalCompositeOperation = "source-over"; ctx.clearRect(0, 0, cv.width, cv.height); ctx.globalCompositeOperation = "lighter";
      if (blend > 0) { ctx.globalAlpha = blend; ctx.drawImage(snap, 0, 0); }
      if (ok && 1 - blend > 0.004) { ctx.globalAlpha = 1 - blend; ctx.drawImage(fr, 0, 0); }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
      if (fire && ok) aura(t);
    }
    if (under) trail(t, dt);
    if (fire && !REDUCED && !E.asleep && t > emberAt) { emberAt = t + 0.08 + Math.random() * 0.1; const e0 = E.pt(0.5 + (Math.random() - 0.5) * 0.44, 0.36 + Math.random() * 0.46);
      E.parts.push({ kind: "ember", x: e0[0], y: e0[1] + pxOf("--py"), vx: (Math.random() - 0.5) * 16, vy: -34 - Math.random() * 46, life: 0, max: 0.7 + Math.random() * 0.6, s: 1.8 + Math.random() * 2.4, r: Math.random() * 6 }); }
    if (!REDUCED) drawFx(dt);
  };
  dress();
  fetchClip("rest").then(() => { fetchClip("blink"); fetchClip("smile"); if (REDUCED && cv.isConnected) draw(0); });
  animate(cv, draw, 60);
  return E;
}
/* What it does when it is stroked (Avsha, 2026-11-27: "a few more cheers to avoid repetitiveness when petted ... a
 * couple different animations as well"): one of six, none twice running, the two big ones seldom. The first is the
 * hop, which is on the phone already, while the dance's and the sway's sheets are fetched for the ones after. */
const PET_JOYS = [
  E => E.play([{ name: "hop" }]),
  E => E.wiggle(),                                              // a shimmy where it stands, smiling
  E => E.play([{ name: "wash", to: 22 }]),                      // a sway with its eyes shut
  E => E.play([{ name: "play", to: 20 }]),                      // a dance step
  E => { E.play([{ name: "play", from: 42 }]); E.spawn("heart", ...E.pt(0.5, 0.36), 6); },   // a spin
  E => { E.play([{ name: "flip" }]); E.spawn("heart", ...E.pt(0.5, 0.36), 9); }
];
function petJoy(E) {
  const u = PETUI;
  if (!u.joys || !u.joys.length) { u.joys = [0, 1, 2, 3, 1, 0, 2, 3].sort(() => Math.random() - 0.5); u.joys.splice(2 + Math.floor(Math.random() * 3), 0, Math.random() < 0.5 ? 4 : 5); if (u.pets === 1) u.joys.unshift(0); E.warm(["wash", "play"]); }
  let k = u.joys.shift();
  if (k === u.joy && u.joys.length) { u.joys.push(k); k = u.joys.shift(); }
  u.joy = k; PET_JOYS[k](E);
}
/* A finger drawn across a creature is a stroke: hearts under the finger, and every so often a cheer and a move of joy. */
function petStroke(stage, E) {
  const at = e => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  stage.addEventListener("pointerdown", e => { if (!PETUI || PETUI.E !== E) return; PETUI.at = [e.clientX, e.clientY]; PETUI.moved = 0; try { stage.setPointerCapture(e.pointerId); } catch (err) { /* it is stroked all the same */ }
    if (PETUI.scene) { if (PETUI.scene.down) PETUI.scene.down(at(e)); return; }   // in a care scene her finger is the scene's: the sponge, the push, the weight
    if (!E.busy && !E.lock && !E.asleep) E.face = "smile"; });
  stage.addEventListener("pointermove", e => {
    if (!PETUI || PETUI.E !== E || !PETUI.at || E.asleep) return;
    const r = stage.getBoundingClientRect(), dx = e.clientX - PETUI.at[0], d = Math.hypot(dx, e.clientY - PETUI.at[1]); PETUI.moved = (PETUI.moved || 0) + d;
    if (PETUI.scene || E.lock) { PETUI.at = [e.clientX, e.clientY]; if (PETUI.scene && PETUI.scene.move) PETUI.scene.move(at(e), d, dx); return; }
    PETUI.at = [e.clientX, e.clientY]; PETUI.strokes += d;
    if (Math.random() < d / 26) E.spawn("heart", e.clientX - r.left, e.clientY - r.top - 8, 1);
    if (PETUI.strokes > 150 && (!E.busy || E.soft)) { PETUI.strokes = 0; PETUI.pets++; E.face = null; buzz(12); snd("pet_chirp", { alive: () => PETUI && PETUI.E === E }); petJoy(E); }
  });
  const lift = e => { if (PETUI && PETUI.E === E) { if (PETUI.scene && PETUI.scene.up && PETUI.at) PETUI.scene.up(at(e));
      else if (e.type === "pointerup" && PETUI.at && !PETUI.scene && (PETUI.moved || 0) < 12 && E.ride && E.ride.hit(e.clientX, e.clientY)) rideTrick(E);   // a tap on what it rides: a trick
      PETUI.at = null; PETUI.strokes = 0; } E.face = null; };
  stage.addEventListener("pointerup", lift); stage.addEventListener("pointercancel", lift);
}
const petGrowCss = lv => (0.82 + Math.min(lv - 1, 6) * 0.03).toFixed(2);
/* How high over the foot of its frame the things on it reach at rest, in the layer's px, at its size for the level.
 * The stage is made tall enough for it (--rise, app.css): a wool hat on the cat's big head stood on the name above
 * it, and a wizard's hat on the line under a visit's name (found in the design review of 2026-11-27). */
function petRise(kind, worn, lv) {
  const top = worn.reduce((t, w) => { const b = petBox(kind, w, "rest"); return b ? Math.min(t, b[1]) : t; }, PET_LAYER), foot = (1 - 0.88) * PET_FRAME;
  const ride = worn.find(k => PET_WEAR[k] && PET_WEAR[k].draw === "ride"), lift = ride && PET_RIDE[ride].stand ? PET_RIDE[ride].up * PET_FRAME * +petGrowCss(lv) : 0;   // on its board it stands higher
  if (top >= PET_LAYER) return lift ? Math.ceil(0.76 * PET_FRAME * +petGrowCss(lv) + foot + lift) : 0;
  return Math.ceil((PET_LAYER - top - foot) * +petGrowCss(lv) + foot + lift);
}
const petFit = (stage, kind, worn, lv) => { if (stage) stage.style.setProperty("--rise", petRise(kind, worn, lv)); };

/* Her home screen's card: an invitation until she has a creature, then the creature, its level and today's care.
 * Until she has played, the invitation's button is the quiet kind: the day's own Start is the screen's one loud
 * button (the design review of 2026-11-27). */
function petCard(p) {
  if (!petOn() || petOf(p.id)) return "";   // once she has one it is a tab of its own (2026-12-01), with a dot on it when something waits there
  return `<section class="glass pad stack petcard new"><div class="petfaces" aria-hidden="true">${["fox", "axolotl", "spirit", "bunny"].map(k => petPic(k)).join("")}</div>
    <span class="eyebrow">New</span><b class="fixname">חיה משלך</b>
    <p class="small muted">בוחרים חיה, נותנים לה שם ומטפלים בה. כל יום של שאלות נותן לה טיפולים, והיא גדלה יחד איתך.</p>
    <button type="button" class="btn ${playedOn(p.id, TODAY) ? "btn-aura" : "btn-ghost"} wide" data-act="petOpen">לבחור חיה</button></section>`;
}
/* The creature's screen. With no creature yet it is the choice: the six, one of them alive, and a name. */
let PETUI = null;
function openPet() {
  const p = me();
  if (!p) return;
  Q = null;
  let pet = petOf(p.id);
  if (!pet) { petSync(); pet = petOf(p.id); }   // never the choice of six while the Sheet holds hers (see "claim")
  if (!pet) { renderPetPick("fox"); return; }
  petCredit(p);
  const T = window.FQ_TEST;   // a walk's creature is housed without the choice (FQ_TEST.world), as petLive is set for a walk
  if (T && T.world && worldDue(pet) && PET_WORLDS[T.world]) { pet.bo = { [T.world]: TODAY }; pet.b = T.world; pet.bv = 1; save(); }
  // her first world is still to choose: its choice opens by itself, once a day (its card stays on her creature's screen)
  L.worldAsked = L.worldAsked || {};
  if (worldDue(pet) && L.worldAsked[p.id] !== TODAY) { L.worldAsked[p.id] = TODAY; save(); renderWorlds("first"); return; }
  const g = petGrowth(pet), seen = pet.s == null ? g : Math.min(g, +pet.s || 0), wasLv = petLevel(seen).lv;
  pet.s = g; save();
  renderPet();
  if (g > seen) setTimeout(() => { if ($(".petscr", layer) && PETUI && PETUI.pid === p.id) petPaint(g - seen, wasLv); }, 700);
  setTimeout(petNews, g > seen ? 2300 : 900);
}
/* What came while she was away, said once: a gift from a sister (and the creature does with it what the gift is for),
 * a milestone reached (its choice waits in a card on this screen). */
function petNews() {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E;
  if (!pet || !E || !PETUI || PETUI.pid !== p.id || PETUI.mode || !$(".petscr", layer)) return;
  const gifts = (pet.hn || []).map(x => ({ who: profile(String(x).split(":")[0]), g: PET_GIFTS[String(x).split(":")[1]] ? String(x).split(":")[1] : "h" })).filter(x => x.who);
  const fresh = (pet.nw || []).filter(k => PET_MILES.some(m => m.k === k) || !!fireMile(k));
  if (!gifts.length && !fresh.length) return;
  if (gifts.length) { const names = [...new Set(gifts.map(x => x.who.name))];
    toast(`${joinHe(names)} ${names.length > 1 ? "שלחו" : "שלחה"} ל${pet.n} ${gifts.length > 1 ? "מתנות" : PET_GIFTS[gifts[0].g].n}`);
    snd("heart");
    if (!E.asleep && !E.lock) PET_GIFTS[gifts[0].g].on(E); }
  if (fresh.length) setTimeout(() => { if (!PETUI || PETUI.E !== E) return; E.spawn("spark", ...E.pt(0.5, 0.3), 24); if (!snd("new_item")) SFX.done(); buzz([20, 60, 20]); if (!E.asleep && !E.lock && (!E.busy || E.soft)) E.play([{ name: "flip" }]);
    petGiftShow(pet); const card = $("#petgiftbox .petgift", layer); if (card) { card.classList.add("fresh"); if (card.scrollIntoView) card.scrollIntoView({ block: "nearest", behavior: "smooth" }); } }, gifts.length ? 2800 : 0);   // its card says it, arriving in a glow
  pet.hn = []; pet.nw = []; save();
}
function renderPetPick(kind) {
  sndWarm(["adopt"]);
  const typed = ($("#petname", layer) || {}).value || "";
  layer.innerHTML = `<div class="quiz petscr" role="dialog" aria-modal="true" aria-label="בחירת חיה"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">
    <div class="row"><span class="eyebrow">Your creature</span><button type="button" class="round" data-act="closeQuiz" data-to="home" aria-label="סגירה">${ICON.close}</button></div>
    <h2 class="display" style="font-size:44px">איזו חיה תהיה שלך?</h2>
    <div class="petstage pick"><div class="petfloor"></div><canvas class="petcv" aria-hidden="true"></canvas><canvas class="petfx" aria-hidden="true"></canvas></div>
    <div class="petopts">${Object.keys(PET_KINDS).map(k => `<button type="button" class="petopt" data-act="petPick" data-k="${k}" aria-pressed="${k === kind}">${petPic(k)}<span>${PET_KINDS[k]}</span></button>`).join("")}</div>
    <div class="field"><label for="petname">איך קוראים לו/ה?</label><input id="petname" maxlength="${PET.name}" autocomplete="off" enterkeyhint="done" placeholder="שם" value="${esc(typed)}"></div>
    <p class="small muted" style="text-align:center">בוחרים אחת. בהמשך יהיו עוד.</p>
    <div class="petfoot"><button type="button" class="btn btn-primary wide" data-act="petAdopt" data-k="${kind}">זאת החיה שלי</button></div></div></div>`;
  const E = petEngine($(".petcv", layer), $(".petfx", layer), kind);
  PETUI = { E, kind, mode: "pick" }; petTheme();
  $("#petname", layer).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); petAdopt(kind); } });
  setTimeout(() => { if (PETUI && PETUI.E === E) E.play([{ name: "hop" }], null, true); }, 250);
}
function petAdopt(kind) {
  const p = me(), name = String(($("#petname", layer) || {}).value || "").trim().slice(0, PET.name);
  if (!p || !PET_KINDS[kind]) return;
  if (!name) { const el = $("#petname", layer); if (el) { el.classList.remove("need"); void el.offsetWidth; el.classList.add("need"); el.focus(); } buzz(20); return; }   // no name yet: its field shakes and glows
  petSave(p.id, { k: kind, n: name, d: TODAY, g0: 0, c: {}, o: {}, w: {}, m: {}, pm: {} });
  petCredit(p);
  petOf(p.id).s = petGrowth(petOf(p.id)); save();
  if (!snd("adopt", { late: 1500 })) SFX.good();
  renderPet(true);
}
/* Its wardrobe in one line: how much she has, and the choice she is nearest to. */
function petWardLine(pet) {
  const own = petItems().filter(k => (pet.o || {})[k]).length, tally = petTally(pet), wait = petPending(pet).length;
  const next = petMiles(pet).filter(m => !(pet.m || {})[m.k]).map(m => ({ m, r: m.of(tally) })).sort((a, b) => b.r[0] / b.r[1] - a.r[0] / a.r[1])[0];
  return `${own === 0 ? "עוד בלי פריטים" : own === 1 ? "פריט אחד" : `<span class="num" dir="ltr">${own}</span> פריטים`}${wait ? " · בחירה מחכה" : next ? ` · הבחירה הבאה: ${next.m.how}${next.r[1] > 1 ? ` <bdi dir="ltr">${Math.min(next.r[0], next.r[1])}/${next.r[1]}</bdi>` : ""}` : ""}`;
}
/* The choice that waits, on its screen: the way in. */
function petGiftCard(pet) {
  const wait = petPending(pet);
  if (!wait.length) return "";
  return `<button type="button" class="glass petgift" data-act="petChoose" data-m="${wait[0].k}">${I('<path d="M4 11h16v9H4z"/><path d="M3 7.5h18V11H3z"/><path d="M12 7.5V20"/><path d="M12 7.5c-1.5-3-5-3.5-5-1.2 0 1.4 2.5 1.2 5 1.2zM12 7.5c1.5-3 5-3.5 5-1.2 0 1.4-2.5 1.2-5 1.2z"/>')}
    <span class="stack"><b>${wait.length > 1 ? `${wait.length} בחירות מחכות ל${esc(pet.n)}` : `בחירה חדשה ל${esc(pet.n)}`}</b><span class="small">${wait[0].how}: בוחרים ${wait[0].bg ? "עולם אחד" : "פריט אחד"}</span></span><span class="chev" aria-hidden="true">‹</span></button>`;
}
const petGiftShow = pet => { const box = $("#petgiftbox", layer), ln = $("#petwardline", layer); if (box) box.innerHTML = petGiftCard(pet); if (ln) ln.innerHTML = petWardLine(pet); };
/* Today's care in words, beside its hearts (which say it by their look alone). */
const petCareLine = care => !care.played ? "עוד לא ענית היום: חמש השאלות נותנות טיפולים" : !care.max ? "היום לא נצברו מספיק נקודות לטיפול" : care.left ? `${care.left === 1 ? "נשאר טיפול אחד" : `נשארו ${care.left} טיפולים`} מתוך ${care.max} של היום` : `כל ${care.max} הטיפולים של היום ניתנו`;
/* Her sisters' creatures, on her creature's screen: each with what it wears, to visit. */
function petFamily(p, pet) {
  if (!petShared()) return "";
  const sis = petSisters(p);
  if (!sis.length) return "";
  return `<section class="glass pad stack"><span class="eyebrow">Your sisters' creatures</span>
    <div class="petfam">${sis.map(s => s.pet ? `<button type="button" class="petsis" data-act="petVisit" data-id="${esc(s.p.id)}">${petPic(s.pet.k, petWorn(s.pet))}<b>${esc(s.pet.n)}</b><span class="small muted">של ${esc(s.p.name)} · רמה ${petLevel(petGrowth(s.pet)).lv}</span></button>`
      : `<div class="petsis none">${avatar(s.p, "sm")}<span class="small muted">${esc(s.p.name)} עוד לא בחרה חיה</span></div>`).join("")}</div>
    <p class="small muted">האחיות שלך ואבא רואים את ${esc(pet.n)}: את הרמה ואת מה שלבוש. אחרי חמש השאלות אפשר לשלוח מתנה לחיה של אחות, פעם ביום.</p></section>`;
}
function renderPet(fresh) {
  const p = me(), pet = petOf(p.id), g = petLevel(petGrowth(pet)), care = petCare(p.id), w = petWish(p), have = String((pet.c || {})[TODAY] || ""), worn = petWorn(pet);
  L.petSleep = L.petSleep || {};
  const asleep = L.petSleep[p.id] === TODAY, fx = w.kind === "lesson";
  const wishText = w.kind === "lesson" ? `חיזוק ב${esc(w.t)}` : w.kind === "five" ? "חמש השאלות של היום" : "סבב תרגול";
  const wishAct = w.kind === "lesson" ? "fix" : w.kind === "five" ? "start" : "practice";
  const canGo = !w.done && (w.kind !== "practice" || (canPractice() && practiceLeft(p.id) > 0)) && (w.kind !== "lesson" || !!fixOffer(p));
  const hearts = Array.from({ length: Math.max(care.max, 1) }, (_, i) => `<svg viewBox="0 0 24 24" fill="currentColor" class="${i < care.left ? "" : "off"}" aria-hidden="true"><path d="M12 20.5C5 15.5 3 12 3 8.8A4.8 4.8 0 0 1 12 6.5a4.8 4.8 0 0 1 9 2.3c0 3.2-2 6.7-9 11.7z"/></svg>`).join("");
  const act = (k, label, d) => `<button type="button" class="petact" data-act="petAct" data-k="${k}" ${(k === "s" ? (!asleep && !have.includes("s") && !care.left) : (asleep || !care.left)) ? "disabled" : ""}>${I(d)}<span>${label}</span></button>`;
  const task = (done, label, pts, extra) => `<div class="pettask ${done ? "done" : ""}"><span class="ck">${I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="3"')}</span><span>${label}</span>${extra || ""}<small dir="ltr">+${pts}</small></div>`;
  const rounds = [...have].filter(ch => ch === "R").length, shares = [...have].filter(ch => ch === "D").length;
  layer.innerHTML = `<div class="quiz petscr ${asleep ? "night" : ""}" role="dialog" aria-modal="true" aria-label="${esc(pet.n)}"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${worldHTML(worldOf(pet))}
    <div class="row"><span class="petbtns">${view === "pet" ? "" : `<button type="button" class="round" data-act="closeQuiz" aria-label="סגירה">${ICON.close}</button>`}${sndHas("pet_theme") && L.sound ? `<button type="button" class="round petmusic ${L.petMusic === false ? "off" : ""}" data-act="petMusic" aria-label="מוזיקה" aria-pressed="${L.petMusic !== false}">${I('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>')}</button>` : ""}</span>
      <button type="button" class="petnamepill" data-act="petRename" aria-label="שינוי השם">${esc(pet.n)} ${I('<path d="M4 20l1-4L16 5l3 3L8 19z"/>')}</button><span class="petlv"><span class="eyebrow">רמה</span> <b class="num" id="petlv">${g.lv}</b></span></div>
    <div id="petrename" hidden><div class="row" style="flex-wrap:nowrap"><input id="petname" maxlength="${PET.name}" autocomplete="off" enterkeyhint="done" value="${esc(pet.n)}"><button type="button" class="btn btn-primary btn-sm" data-act="petRenameSave">שמירה</button></div></div>
    <div class="petstage" id="petstage" style="--grow:${petGrowCss(g.lv)};--rise:${petRise(pet.k, worn, g.lv)}"><div class="petfloor"></div>
      <div class="petprops" id="propback" aria-hidden="true"></div><canvas class="petcv" aria-hidden="true"></canvas><div class="petprops" id="propfront" aria-hidden="true"></div><canvas class="petfx" aria-hidden="true"></canvas>
      <div class="petmeter" id="petmeter" aria-hidden="true" hidden><i></i></div>
      <div class="petzzz" dir="ltr" aria-hidden="true"><span>z</span><span>z</span><span>z</span></div><div class="petgain" id="petgain" dir="ltr" aria-hidden="true"></div></div>
    <div class="petgrow"><div class="bar"><i id="petbar" style="width:${Math.min(100, g.have / g.need * 100)}%"></i></div>
      <div class="row small muted"><span><b class="num" id="petgp" dir="ltr" style="color:var(--text)">${g.have} / ${g.need}</b> נקודות גדילה</span><span id="petleft">עוד ${g.need - g.have} לרמה ${g.lv + 1}</span></div></div>
    <div id="petgiftbox">${petGiftCard(pet)}</div>${worldDue(pet) ? worldCard(pet) : ""}
    <div class="row petcare"><span><span class="eyebrow">Today's care</span><br><span class="small muted" id="petcareline">${petCareLine(care)}</span></span><span class="pethearts" id="pethearts" aria-hidden="true">${care.played ? hearts : ""}</span></div>
    ${care.played ? "" : `<button type="button" class="btn btn-aura wide" data-act="start" ${waitAttr()}>${waiting() ? WAIT_TEXT : "לשאלות של היום"}</button>`}
    <div class="petacts">${act("e", "האכלה", '<path d="M12 7c-4-3-8 0-7 5s4 8 7 7c3 1 6-2 7-7s-3-8-7-5z"/><path d="M12 7c0-2 1-3.5 3-4"/>')}${act("p", "משחק", '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>')}${act("w", "רחצה", '<circle cx="9" cy="14" r="5"/><circle cx="16.5" cy="8" r="3"/><circle cx="18" cy="16.5" r="1.6"/>')}${act("k", "טיול", '<path d="M7 20c1.5-1 2-3 2-5 0-2-2-2.5-2-5a3 3 0 0 1 6 0c0 2-1 3-1 5s1 4 3 5"/><path d="M15.5 9.5a2 2 0 1 1 3 2.5"/>')}${act("s", asleep ? "להעיר" : "שינה", '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>')}</div>
    <button type="button" class="glass petward" data-act="petWardrobe">${I('<path d="M12 8.5V7.4a2 2 0 1 0-2-2"/><path d="M12 8.5 3.6 15a1.5 1.5 0 0 0 .9 2.7h15a1.5 1.5 0 0 0 .9-2.7z"/>')}
      <span class="stack"><b>הארון של ${esc(pet.n)}</b><span class="small muted" id="petwardline">${petWardLine(pet)}</span></span><span class="chev" aria-hidden="true">‹</span></button>
    ${worldDue(pet) ? "" : worldCard(pet)}
    <section class="glass pad petwish ${w.done ? "done" : ""}"><div class="row"><span class="eyebrow">Wish of the day</span><span class="chip ${w.done ? "good" : ""}"><bdi dir="ltr">+${PET.wish}</bdi></span></div>
      <div class="row" style="flex-wrap:nowrap;justify-content:flex-start">${fx ? emb(subjOf(w.pool)) : ""}<b>ל${esc(pet.n)} מתחשק: ${wishText}</b></div>
      ${w.done ? `<p class="small muted">המשאלה של היום התגשמה.</p>` : w.kind === "five" && !care.played ? `<p class="small muted">הכפתור שלמעלה מגשים אותה.</p>` : canGo ? `<button type="button" class="btn btn-ghost wide" data-act="${wishAct}" ${waitAttr()}>${waiting() ? WAIT_TEXT : "להגשים"}</button>` : `<p class="small muted">${w.kind === "practice" ? "אחרי חמש השאלות של היום אפשר לתרגל." : "מחכה במסך הבית."}</p>`}</section>
    ${petFamily(p, pet)}
    <section class="glass pad"><span class="eyebrow">Growth</span>
      ${task(have.includes("F"), "חמש השאלות של היום", PET.five)}${task(have.includes("P"), "יום מושלם, חמש מחמש", PET.perfect)}
      ${fx || have.includes("L") ? task(have.includes("L"), "החיזוק של היום", PET.lesson) : ""}${task(rounds >= PET.rounds, "סבב תרגול", PET.practice, `<span class="small muted num" dir="ltr">${rounds}/${PET.rounds}</span>`)}
      ${task(have.includes("W"), "המשאלה של היום", PET.wish)}${task(care.max > 0 && !care.left, "כל טיפול", PET.care, care.max ? `<span class="small muted num" dir="ltr">${care.used}/${care.max}</span>` : "")}
      ${canPage() ? task(shares >= PET.pages, "צילום מהכיתה: דף, שיעורי בית", PET.page, `<span class="small muted num" dir="ltr">${shares}/${PET.pages}</span>`) : ""}${have.includes("Q") ? task(true, "צילום שנהפך לשאלות", PET.made) : ""}${have.includes("X") ? task(true, "מבחן שהוספת", PET.exam) : ""}${have.includes("G") ? task(true, "ציון שהזנת", PET.grade) : ""}
      ${!have.includes("M") && mockOffers(p).length ? task(false, "חזרה גנרלית למבחן, עד", mockMost(MOCK.n)) : ""}${have.includes("M") ? task(true, "חזרה גנרלית למבחן", [...have].reduce((n, ch) => n + (ch === "M" || ch === "m" ? PET_PTS[ch] : 0), 0)) : ""}${have.includes("h") ? task(true, "מתנה מאחות", PET.heart) : ""}
      <p class="small muted">ל${esc(pet.n)} לא קורה כלום כשלא באים. יום בלי שאלות הוא פשוט יום בלי טיפולים.</p></section>
    ${SANDBOX ? `<section class="glass pad stack"><span class="eyebrow">For your review</span>
      <p class="small muted">רק בפרופיל הבדיקה, כדי לראות הכול בלי לחכות שבועות. הבנות לא רואות את זה.</p>
      <div class="row" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-ghost btn-sm" data-act="petTry" data-k="grow"><bdi dir="ltr">+100</bdi> גדילה</button><button type="button" class="btn btn-ghost btn-sm" data-act="petTry" data-k="pick">עוד בחירה</button><button type="button" class="btn btn-ghost btn-sm" data-act="petTry" data-k="all">כל הפריטים</button><button type="button" class="btn btn-ghost btn-sm" data-act="petTry" data-k="worlds">כל העולמות</button><button type="button" class="btn btn-ghost btn-sm" data-act="petTry" data-k="new">חיה אחרת</button></div></section>` : ""}</div></div>`;
  const stage = $("#petstage", layer), E = petEngine($(".petcv", layer), $(".petfx", layer), pet.k, worn);
  PETUI = { E, kind: pet.k, pid: p.id, strokes: 0, pets: 0, at: null }; petTheme(); worldStart(layer);
  sndWarm();
  $("#petname", layer).addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const b = $("[data-act=petRenameSave]", layer); if (b) b.click(); } });
  E.asleep = asleep;
  auraMood(asleep ? { calm: 0.7, energy: 0.05 } : { calm: 0.15, energy: 0.4 });
  if (asleep) {   // found asleep: in its bed, lying; sitting with its eyes shut if the bed's pictures do not come
    // (its canvas is not shown until it is in its sleeping pose: it was seen standing awake for a moment first)
    let posed = false; const show = () => { E.cv.style.opacity = ""; }; E.cv.style.opacity = "0";
    const sit = () => { if (!posed && PETUI && PETUI.E === E && E.asleep) { posed = true; E.still("asleep").then(show); } };
    petSnore(E); petBed(E, stage, true, true).then(inBed => { if (inBed) { posed = true; setTimeout(show, 80); } else sit(); }); setTimeout(sit, 500); }
  else if (fresh) {
    /* The moment she chose it. The adoption's sound is a chord that rises and then a swoosh (Avsha: "a nice swoosh
     * sound at the end which will be nice to sync with the animation"): while the chord rises there are only sparks
     * gathering over the glow on the floor, and the creature appears with the swoosh (cue), in a flip. With sound
     * off, or no such sound, it is there at once as before. */
    const cue = sndHas("adopt") && SOUNDS.adopt.cue && L.sound && !REDUCED ? SOUNDS.adopt.cue * 1000 : 0;
    if (cue) { stage.classList.add("arriving");
      const h = setInterval(() => { if (!PETUI || PETUI.E !== E || !stage.classList.contains("arriving")) return clearInterval(h); E.spawn("spark", ...E.pt(0.5 + (Math.random() - 0.5) * 0.55, 0.3 + Math.random() * 0.4), 1); }, 90); }
    setTimeout(() => { stage.classList.remove("arriving"); if (PETUI && PETUI.E === E) { E.play([{ name: "flip" }], null, true); E.spawn("spark", ...E.pt(0.5, 0.38), cue ? 40 : 26); if (!sndHas("adopt")) SFX.done(); else buzz([20, 50, 30]); } }, cue ? Math.max(350, cue - 80) : 350);
  }
  else setTimeout(() => { if (PETUI && PETUI.E === E && !E.busy) E.play([{ name: "hop" }], null, true); }, 350);
  // now and then it looks about; a finger drawn across it is a stroke
  const idle = setInterval(() => { if (!PETUI || PETUI.E !== E || !stage.isConnected) return clearInterval(idle); if (!E.busy && !E.lock && !E.asleep && !PETUI.at) E.play([{ name: "look" }], null, true); }, 14000);
  petStroke(stage, E);
  const clips = ["look", "hop", "eat", "play", "wash", "stroll", "sit", "asleep", "abed", "flip"];
  clips.forEach((n, i) => setTimeout(() => { if (stage.isConnected) [`pet/${pet.k}/${n}.webp`].concat(petLayers(worn).map(k => `pet/${pet.k}/${k}/${n}.webp`)).forEach(rel => artImg(rel).catch(() => {})); }, 900 + i * 350));
  setTimeout(() => { if (stage.isConnected) Object.values(PET_PROP).forEach(rel => artImg(rel).catch(() => {})); }, 600);   // the care scenes' props: small, and wanted at a tap
}
/* The bar, the level and the hearts after something was given; a new level waits for the motion in hand to end. */
function petPaint(gained, wasLv) {
  const p = me(), pet = petOf(p.id), g = petLevel(petGrowth(pet)), care = petCare(p.id), E = PETUI && PETUI.E;
  const set = (sel, v) => { const el = $(sel, layer); if (el) el.textContent = v; };
  if ($("#petbar", layer)) $("#petbar", layer).style.width = Math.min(100, g.have / g.need * 100) + "%";
  set("#petgp", `${g.have} / ${g.need}`); set("#petleft", `עוד ${g.need - g.have} לרמה ${g.lv + 1}`); set("#petlv", g.lv);
  $$("#pethearts svg", layer).forEach((el, i) => el.classList.toggle("off", i >= care.left));
  set("#petcareline", petCareLine(care));
  const have = String((pet.c || {})[TODAY] || ""), asleep = (L.petSleep || {})[p.id] === TODAY;
  $$(".petact", layer).forEach(b => { b.disabled = b.dataset.k === "s" ? (!asleep && !have.includes("s") && !care.left) : (asleep || !care.left); });
  const gain = $("#petgain", layer);
  if (gain && gained > 0) { gain.textContent = "+" + gained; gain.classList.remove("on"); void gain.offsetWidth; gain.classList.add("on"); }
  if (E && g.lv > wasLv) {
    const cheer = () => { if (!PETUI || PETUI.E !== E) return; if ((E.busy && !E.soft) || E.lock) { E.after = cheer; return; }   // something began meanwhile: after it
      E.play([{ name: "flip" }]); E.spawn("spark", ...E.pt(0.5, 0.38), 30); if (!snd("level_up")) SFX.done(); buzz([20, 60, 20]);
      const lvEl = $(".petscr .petlv", layer); if (lvEl) { lvEl.classList.remove("up"); void lvEl.offsetWidth; lvEl.classList.add("up"); }   // the level's number pops and glows: no banner
      const st = $("#petstage", layer); if (st) { E.grow = +petGrowCss(g.lv); st.style.setProperty("--grow", E.grow.toFixed(2)); petFit(st, pet.k, petWorn(pet), g.lv); }
      if ((pet.nw || []).length) setTimeout(() => { if (PETUI && PETUI.E === E) petNews(); }, 2400); };   // a level that is a milestone: its choice is said after the cheer
    if ((E.busy && !E.soft) || E.lock) E.after = cheer; else setTimeout(cheer, 400);
  }
}
/* The creature section's music (Avsha, 2026-11-27: "we can have soft audio while they're in the creature section? I
 * can have suno generate a theme"; the song is his "Quest for the Crown", whole, as he made it). It plays low under
 * everything for as long as one of the creature's screens is open, comes in and goes out in a fade, and goes on from
 * where it stopped, so the opening bars are not heard again at every return from a round. The note in the header
 * turns it off and on (L.petMusic); the sound switch silences it with the rest. */
const THEME = { pos: 0, asked: false };
const themeOn = () => !!PETUI && !!$(".petscr", layer) && !!L.sound && L.petMusic !== false;
function petTheme() {
  if (!sndHas("pet_theme") || !themeOn() || THEME.asked || SND.live.some(x => x.name === "pet_theme")) return;
  THEME.asked = true;
  snd("pet_theme", { loop: true, fade: 1.4, from: THEME.pos, alive: themeOn, gone: pos => { THEME.pos = pos; }, began: () => { THEME.asked = false; } });
}
/* its breathing while it sleeps, for as long as it sleeps on this screen */
const petSnore = E => snd("pet_sleep", { loop: true, alive: () => !!PETUI && PETUI.E === E && E.asleep && !PETUI.mode && !!$(".petscr", layer) });
/* each care action's sound, started by its motion (petEngine: snd, and sndAt seconds into it) */
const PET_SND = { e: "pet_eat", p: "pet_play", w: "pet_wash", k: "pet_walk" };
const PET_ACTS = {
  /* Feeding (Avsha, 2026-11-27: "very simple, a star moving to creature's mouth without any reaction from it"). The
   * motion's first second is standing still, so it is entered at frame 10: the cookie lands as its head goes down
   * to it (frames 16 to 30), is eaten in three bites, each with crumbs, a squash and a crunch of the sound, and it
   * ends looking up, with hearts and a hop. Times are seconds from the tap: the bites are where the crunches of
   * pet_eat.mp3 are (0.68, 1.4 and 2.12 s into it), so another sound here needs its own three. */
  e: E => {
    // its mouth: under its glasses' place, which the outfits' table has for each creature (a cat's is far lower in its frame than a fox's)
    const g = petBox(PETUI.kind, "glasses", "rest"), edge = PET_OVER.side * PET_FRAME, roof = PET_OVER.top * PET_FRAME;
    const m = g ? E.pt((g[0] + g[2] / 2 - edge) / PET_FRAME, (g[1] + g[3] * 1.28 - roof) / PET_FRAME + 0.03) : E.pt(0.5, 0.55); E.treat = { t: 0, fly: 0.6, x0: E.W - 30, y0: E.H - 6, x1: m[0], y1: m[1], bites: [1.08, 1.8, 2.52], left: 3, whole: 3 };
    E.play([{ name: "eat", from: 10, snd: PET_SND.e, sndAt: 0.4 }], () => { E.spawn("heart", ...E.pt(0.5, 0.34), 6); E.play([{ name: "hop" }], null, true); }); },
  /* The walk (Avsha, the same day: "let the creature walk to one side of the screen until he disappears and emerge
   * from the other side walking back to the center"). It is drawn from three quarters, facing left ("stroll"): seen
   * from the front it stepped from side to side over a road that passed under it, "crab style". It goes off the left
   * of the screen in the walk's first half and comes in from the right in its second; its steps go with it. */
  k: E => { const st = $("#petstage", layer), half = st ? st.parentElement.clientWidth / 2 : 200, far = half + E.S * 0.45; let x = 0;
    E.play([{ name: "stroll", loop: true, times: 4, snd: PET_SND.k, pan: () => x / half,
      step: p => { x = p < 0.5 ? -far * p * 2 : far * (1 - (p - 0.5) * 2); if (st) st.style.setProperty("--walk", x.toFixed(1) + "px"); },
      off: () => { if (st) st.style.removeProperty("--walk"); } }]); }   // however the walk ends, it is back in the middle
};
/* ---------- the care scenes ----------
 * Avsha, 2026-11-27, of the wash, the play and the sleep: "we can generate an actual bath via meshy that drops down
 * from the top of the screen to the creature who looks like is in it ... allow the girls to 'hold' a sponge and scrub
 * the creature for a couple of seconds before the task is complete, the bath is pulled back up and the creature
 * shines clean for a second"; "a swing drops down and she can push it on the swing for a couple of seconds, another
 * rotating option is a seesaw drops down where she can use her finger to be on the other side"; "a pet's bed to drop
 * down and the creature lays in it comfortably".
 * A prop is a picture or two of art/prop (tools/spin/props.py). What the creature sits in is in two halves, one behind
 * its canvas and one before it. Every place is a share of the creature's frame (--pw) from the point on the floor it
 * is scaled about, so a prop is the creature's size at every level; --sz draws creature and prop smaller together
 * where a scene needs the room. A scene holds the creature (E.lock) until it ends. The care itself is written at the
 * tap, as before, so leaving in the middle loses nothing; and a scene she does not join plays itself after a few
 * seconds. With reduced motion, or a picture that has not come, each is the plain motion it was. */
const PET_PROP = { tubBack: "prop/tub-back.webp", tubFront: "prop/tub-front.webp", bedBack: "prop/bed-back.webp", bedFront: "prop/bed-front.webp",
  plank: "prop/seesaw-plank.webp", foot: "prop/seesaw-base.webp", seat: "prop/swing-seat.webp", sponge: "prop/sponge.webp" };
const propPic = (k, x, y, w, cls) => `<img class="prop ${cls || ""}" src="${ART}${PET_PROP[k]}" alt="" style="--x:${x};--y:${y};--w:${w}">`;
const propPics = keys => Promise.race([Promise.all(keys.map(k => artImg(PET_PROP[k]))), new Promise((ok, no) => setTimeout(() => no(new Error("the pictures did not come in time")), 2500))]);
const propsHave = keys => REDUCED ? Promise.reject(new Error("reduced motion")) : propPics(keys);
/* a prop's parts set behind the creature and before it, dropped from above the screen; lift() pulls them back up */
function propMount(stage, back, front, still) {
  const mk = (id, html) => { const d = document.createElement("div"); d.className = "propset" + (still || REDUCED ? "" : " drop"); d.innerHTML = html || ""; $(id, stage).appendChild(d); return d; };
  const els = [mk("#propback", back), mk("#propfront", front)];
  return { back: els[0], front: els[1], lift: () => new Promise(ok => { els.forEach(d => { d.classList.remove("drop"); void d.offsetWidth; d.classList.add("lift"); }); setTimeout(() => { els.forEach(d => d.remove()); ok(); }, REDUCED ? 0 : 480); }) };
}
const PROP_LAND = 0.38;   // seconds from the drop's start to its landing (propdrop in app.css)
const SEATED = PET_CLIPS.sit - 1, SEAT_DROP = 0.09;   // its seated frame; how far under the floor point its seat is, as a share of its frame
/* What every scene shares: the lock, her finger (down, move, up are the scene's own), the meter, the end.
 * What she is to do is never said in words (Avsha, 2026-11-27: "the banners 'push with your finger' and such could be
 * replaced by an animated glow on an object when an action needed"): the thing to touch glows and moves until she
 * touches it (the sponge; the swing's seat, with arrows to its two sides; the seesaw's other end), and a scene she
 * leaves alone shows her by playing itself. */
function petScene(E, stage, kind) {
  const meter = $("#petmeter", stage);
  const sc = { kind, S: E.S, ox: E.W / 2, oy: E.H - 0.12 * E.S, over: false, quiet: 0, t: 0 };
  E.lock = true; PETUI.scene = sc;
  if (stage.scrollIntoView) stage.scrollIntoView({ block: "nearest", behavior: "smooth" });
  sc.set = (k, v) => stage.style.setProperty(k, v);
  sc.place = (x, up, turn) => { sc.set("--walk", x.toFixed(1) + "px"); sc.set("--py", (-up).toFixed(1) + "px"); sc.set("--pr", (turn || 0).toFixed(2) + "deg"); };
  sc.meter = v => { if (meter) { meter.hidden = false; meter.firstElementChild.style.width = (Math.max(0, Math.min(1, v)) * 100).toFixed(0) + "%"; } };
  /* a hop from one place to another (x, how high over the floor), with what happens at its top */
  sc.hop = (a, b, secs, mid, done) => { let did = false; E.pulse();
    E.tween(0, 1, secs, u => { if (u > 0.42 && !did) { did = true; if (mid) mid(); } sc.place(a.x + (b.x - a.x) * u, a.up + (b.up - a.up) * u + Math.sin(u * Math.PI) * 0.16 * sc.S * E.grow, 0); }, done, x => x); };
  sc.end = () => { E.tick = null; E.paint = null; if (PETUI && PETUI.scene === sc) PETUI.scene = null; if (meter) meter.hidden = true;
    ["--walk", "--py", "--pr", "--sz"].forEach(k => stage.style.removeProperty(k)); E.unlock(); };
  return sc;
}
/* the happy end of a scene: hearts and a hop, and the care is painted (its +3, the bar, the hearts) */
const sceneJoy = (E, done) => { E.spawn("heart", ...E.pt(0.5, 0.34), 7); E.play([{ name: "hop" }], null, true); if (done) done(); };

/* The bath. The tub lands round it with a splash; she scrubs it with the sponge (foam where the sponge has been);
 * the foam is rinsed off, the tub is pulled up, and it shines for a second. */
function petBath(E, stage, done) {
  const sc = petScene(E, stage, "bath"), S = sc.S, k = E.grow, ox = sc.ox, oy = sc.oy;
  const tub = propMount(stage, propPic("tubBack", 0, -0.105, 0.8), propPic("tubFront", 0, -0.105, 0.8));
  const sponge = document.createElement("img"); sponge.className = "petsponge"; sponge.alt = ""; sponge.src = ART + PET_PROP.sponge; stage.appendChild(sponge);
  const up = 0.08 * S * k, body = { x: ox, y: oy - 0.47 * S * k, rx: 0.3 * S * k, ry: 0.26 * S * k };   // it stands on the tub's floor; what shows over the rim is what is scrubbed
  const sp = { x: ox + 0.36 * S * k, y: oy - 0.52 * S * k }, need = S * 3.6, foam = [];
  let landed = false, ready = false, held = false, auto = false, trav = 0, lastFoam = 0, ticks = 0, rinse = 0, ph = 0, cued = false;
  // waiting for her finger it glows (.cue) and bobs; held, it turns as it scrubs
  const lay = () => { const bob = cued ? Math.sin(sc.t * 5.5) * 4 : 0; sponge.style.transform = `translate(${sp.x.toFixed(1)}px,${(sp.y + bob).toFixed(1)}px) rotate(${(cued ? Math.sin(sc.t * 5.5 + 1) * 9 : Math.sin(trav / 26) * 14).toFixed(1)}deg)`; };
  let scrubbed = -9;   // when the sponge last scrubbed: its sound (two takes, in turn) lasts while it does, and goes out half a second after
  const scrub = d => {   // the sponge moved d px: over the creature it is a scrub
    const on = Math.pow((sp.x - body.x) / (body.rx * 1.25), 2) + Math.pow((sp.y - body.y) / (body.ry * 1.3), 2) < 1;
    if (!on || sc.over) return;
    scrubbed = sc.t; if (!SND.live.some(x => x.name === "pet_scrub")) snd("pet_scrub", { fade: 0.2, alive: () => !!PETUI && PETUI.scene === sc && !sc.over && sc.t - scrubbed < 0.45 });
    trav += d; lastFoam += d; ticks += d;
    if (lastFoam > 20 && foam.length < 34) { lastFoam = 0; foam.push({ x: sp.x + (Math.random() - 0.5) * 16, y: sp.y + 10 + (Math.random() - 0.5) * 14, r: 9 + Math.random() * 7, ph: Math.random() * 6, a: 0 }); }
    if (Math.random() < d / 60) E.spawn("bubble", sp.x, sp.y - 6, 1);
    if (ticks > 70) { ticks = 0; buzz(6); E.pulse(); }
    sc.meter(trav / need);
    if (trav >= need) finish();
  };
  const finish = () => {
    sc.over = true; sponge.classList.remove("on"); rinse = 0.001; E.spawn("bubble", body.x, body.y, 12);
    setTimeout(() => { if (!PETUI || PETUI.scene !== sc) return;
      E.rest(); E.tween(up, 0, 0.3, v => sc.place(0, v, 0));
      tub.lift().then(() => { if (!PETUI || PETUI.scene !== sc) return;
        sponge.remove(); sc.meter(0); const m = $("#petmeter", stage); if (m) m.hidden = true;
        // clean: it shines for a second (still the scene's: a walk begun while it shone was cut short by the hop that follows)
        E.cv.classList.remove("shine"); void E.cv.offsetWidth; E.cv.classList.add("shine"); setTimeout(() => E.cv.classList.remove("shine"), 1200);
        E.spawn("spark", ...E.pt(0.5, 0.42), 26); if (!snd("pet_shine")) SFX.good(); buzz([12, 40, 12]);
        setTimeout(() => { if (PETUI && PETUI.scene === sc) { sc.end(); sceneJoy(E, done); } }, 950); }); }, 520);
  };
  sc.down = pt => { if (!ready || sc.over) return; held = true; auto = false; sc.quiet = 0; sp.x = pt.x; sp.y = pt.y - 26; lay(); };
  sc.move = (pt, d) => { if (!ready || sc.over || !held) return; sc.quiet = 0; sp.x = pt.x; sp.y = pt.y - 26; lay(); scrub(d); };
  sc.up = () => { held = false; };
  E.tick = dt => {
    sc.t += dt;
    if (!landed && sc.t >= PROP_LAND) { landed = true; E.pulse(); buzz(16); snd(PET_SND.w); sc.place(0, up, 0);
      for (let i = 0; i < 14; i++) E.spawn("bubble", ox + (Math.random() - 0.5) * 0.6 * S * k, oy - 0.27 * S * k, 1);
      E.play([{ name: "wash", loop: true, times: 40 }]); }
    if (!ready && sc.t >= 0.85) { ready = true; lay(); sponge.classList.add("on"); sc.meter(0); }
    const cue = ready && !held && !auto && !sc.over;
    if (cue !== cued) { cued = cue; sponge.classList.toggle("cue", cue); }
    if (cued) lay();
    if (ready && !sc.over && !held) { sc.quiet += dt;
      if (sc.quiet > 3.2) auto = true;
      if (auto) { ph += dt; const nx = body.x + Math.cos(ph * 5.4) * body.rx * 0.7, ny = body.y + Math.sin(ph * 7.3) * body.ry * 0.6, d = Math.hypot(nx - sp.x, ny - sp.y); sp.x = nx; sp.y = ny; lay(); scrub(Math.min(d, S * 1.6 * dt)); } }
    if (rinse) { rinse += dt; foam.forEach(f => { f.y += 150 * dt; }); if (rinse > 0.5) foam.length = 0; }
  };
  E.paint = (fx, dt) => {   // the foam she has made, where the sponge has been
    for (const f of foam) { f.a = Math.min(1, f.a + dt * 6); fx.globalAlpha = f.a * (rinse ? Math.max(0, 1 - rinse / 0.45) : 1) * 0.94;
      const wob = Math.sin(sc.t * 2.2 + f.ph) * 1.2;
      const lobes = [[0, 0, 1], [-0.62, 0.22, 0.66], [0.6, 0.18, 0.7], [0.1, -0.5, 0.62]];
      fx.fillStyle = "#BFD6FF"; lobes.forEach(c => { fx.beginPath(); fx.arc(f.x + c[0] * f.r, f.y + c[1] * f.r + wob + 1.4, f.r * c[2] + 1, 0, 7); fx.fill(); });   // its shade first, then the white
      fx.fillStyle = "#FFFFFF"; lobes.forEach(c => { fx.beginPath(); fx.arc(f.x + c[0] * f.r, f.y + c[1] * f.r + wob, f.r * c[2], 0, 7); fx.fill(); }); }
  };
}

/* The swing. Its seat comes down on two ropes; it hops on; her finger pushes it (a drag across, or a tap), and after
 * a few seconds of swinging it slows, the creature hops off and the swing goes back up. Seen from the front it swings
 * from side to side, the seat level on its two ropes. */
function petSwing(E, stage, done) {
  const sz = 0.86, sc = petScene(E, stage, "swing"), S = sc.S, k = E.grow * sz, ox = sc.ox;
  sc.set("--sz", sz); E.warm(["sit"]);
  const Lr = 1.6 * S, seatW = 0.66, seatY = 0.09, ring = 0.352 * seatW, seatTop = (seatY + 0.2 * seatW * 0.6) * S;   // the rope's length; the seat's picture; where its rings and its top are
  const rope = sx => `<i class="proprope" style="left:${(sx * ring * S).toFixed(1)}px;bottom:${((seatY + 0.285 * seatW) * S).toFixed(1)}px;height:${Lr.toFixed(0)}px"></i>`;
  const swing = propMount(stage, rope(-1) + rope(1) + propPic("seat", 0, seatY, seatW, "seat"), "");
  const seat = $(".seat", swing.back), ropes = $$(".proprope", swing.back), lift = (seatTop + SEAT_DROP * S) * k, w0 = 3.4, want = 3.4;
  const top = Math.max(0.17, Math.min(0.3, (E.W / 2 - 0.34 * S * k) / (Lr * k)));   // as far as it swings: less on a narrow screen, so a wide creature stays in it
  let th = 0, om = 0, damp = 0.32, on = false, mounting = false, fun = 0, sang = false, moved = 0, leaving = false, was = 0, cued = false, touched = false, whee = -1, wheeAt = -9;
  const lay = () => { const sx = Lr * Math.sin(th), sy = Lr * (1 - Math.cos(th));
    seat.style.transform = `translate(calc(-50% + ${sx.toFixed(1)}px),${(-sy).toFixed(1)}px)`; ropes.forEach(r => { r.style.transform = `rotate(${(-th).toFixed(4)}rad)`; });
    if (on && !leaving) sc.place(sx * k, lift + sy * k, -th * 20); };
  const cap = () => { const amp = Math.hypot(th, om / w0); if (amp > top) { th *= top / amp; om *= top / amp; } };
  // its "whee": once a swing and at her push, never two within a second nor one over another (it has one voice), a little faster or slower each time and never the same twice running
  const voice = () => { if (sc.t - wheeAt < 1 || SND.live.some(x => x.name === "pet_swing")) return; wheeAt = sc.t; let r; do { r = Math.floor(Math.random() * SWING_RATES.length); } while (r === whee); whee = r; snd("pet_swing", { rate: SWING_RATES[r], alive: () => !!PETUI && PETUI.scene === sc }); };
  const push = v => { om += v; cap(); sc.quiet = 0; touched = true; buzz(8); voice(); };
  sc.down = () => { moved = 0; };
  sc.move = (pt, d, dx) => { if (!on || sc.over) return; moved += d; om += dx / (Lr * k) * 7.5; cap(); sc.quiet = 0; touched = true; if (moved > 30) voice(); };
  sc.up = pt => { if (!on || sc.over || moved > 10) return; push((Math.abs(om) > 0.25 ? Math.sign(om) : pt.x < ox + Lr * Math.sin(th) * k ? 1 : -1) * 1.05); };
  E.tick = dt => {
    sc.t += dt;
    if (!mounting && sc.t >= PROP_LAND + 0.1) { mounting = true; buzz(12);
      sc.hop({ x: 0, up: 0 }, { x: 0, up: lift }, 0.5, () => E.pose("sit", SEATED), () => { on = true; om = 0.55; sc.meter(0); }); }
    const cue = on && !leaving && !sc.over && (!touched || sc.quiet > 1.2);   // she has not pushed, or not for a moment: the seat glows, arrows show the way
    if (cue !== cued) { cued = cue; seat.classList.toggle("cue", cue); }
    if (!on || leaving) { lay(); return; }
    om += (-w0 * w0 * Math.sin(th) - damp * om) * dt; th += om * dt; lay();
    const amp = Math.hypot(th, om / w0);
    if (was * th < 0 && amp > 0.1) { E.spawn("note", ox + (Math.random() - 0.5) * 0.4 * S, sc.oy - 0.75 * S * k, 1); buzz(5);
      if (th > 0) voice(); }
    was = th || was;
    if (sc.over) { if (amp < 0.02 || (sc.quiet += dt) > 2.2) {   // it has come to rest: off it hops, and the swing goes up
        const x0 = Lr * Math.sin(th) * k; leaving = true; om = 0;
        sc.hop({ x: x0, up: lift }, { x: 0, up: 0 }, 0.45, () => E.rest(), () => { swing.lift(); sc.end(); sceneJoy(E, done); }); }
      return; }
    if (amp > 0.11) { fun += dt; if (!sang) { sang = true; if (!sndHas("pet_swing")) snd(PET_SND.p); } sc.meter(fun / want); }   // until it has a voice of its own for the swing, the play sound
    if (fun >= want) { sc.over = true; sc.quiet = 0; damp = 3.4; return; }
    sc.quiet += dt;
    if (sc.quiet > 2.4 && amp < 0.14 && Math.abs(th) < 0.05) om = (om < 0 ? -1 : 1) * w0 * 0.25;   // she does not push: it is pushed for her
  };
  E.paint = fx => {   // the arrows: to each side of the creature, running outward in turn
    if (!cued) return;
    const x = ox + Lr * Math.sin(th) * k, y = sc.oy - lift - 0.3 * S * k, off = 0.36 * S * k;
    fx.lineWidth = 4; fx.lineCap = "round"; fx.lineJoin = "round"; fx.strokeStyle = "#FFFFFF"; fx.shadowColor = "rgba(255,225,140,.95)"; fx.shadowBlur = 10;
    [-1, 1].forEach(side => { for (let i = 0; i < 2; i++) { const u = (sc.t * 1.1 + i * 0.5 + (side > 0 ? 0.5 : 0)) % 1, ax = x + side * (off + 6 + u * 22);
      fx.globalAlpha = Math.sin(u * Math.PI) * 0.9; fx.beginPath(); fx.moveTo(ax - side * 7, y - 10); fx.lineTo(ax + side * 3, y); fx.lineTo(ax - side * 7, y + 10); fx.stroke(); } });
    fx.shadowBlur = 0;
  };
}

const SWING_RATES = [0.9, 1, 1.1, 1.2];   // his one sound for the swing, "with different speeds to mix it up"
/* The seesaw. It sits on one end; her finger on the stage is the weight on the other: down goes her end and up goes
 * the creature, off its seat for a moment at the top; lifted, it comes down again with a bump. */
function petSeesaw(E, stage, done) {
  const sz = 0.72, sc = petScene(E, stage, "seesaw"), S = sc.S, k = E.grow * sz, ox = sc.ox, oy = sc.oy;
  sc.set("--sz", sz); E.warm(["sit"]);
  const Wp = 0.98 * S, footY = -0.075 * S, pivY = footY + 0.248 * Wp, arm = 0.37 * Wp, thick = 0.046 * Wp, max = 0.33, want = 4;
  const saw = propMount(stage, propPic("plank", 0, ((pivY - 0.143 * Wp) / S).toFixed(4), 0.98, "plank") + propPic("foot", 0, (footY / S).toFixed(4), (0.333 * 0.98).toFixed(4)), "");
  const plank = $(".plank", saw.back);
  const seatAt = f => ({ x: -arm * Math.cos(f) + thick * Math.sin(f), y: pivY + arm * Math.sin(f) + thick * Math.cos(f) });   // the creature's seat, from the floor point (right, up), the plank turned f
  let phi = -max, v = 0, on = false, mounting = false, pressed = false, autoT = 0, ups = 0, sang = false, leaving = false, cy = 0, cvy = 0, air = false, ring = 0;
  const lay = () => { plank.style.transform = `translateX(-50%) rotate(${phi.toFixed(4)}rad)`;
    if (on && !leaving) { const s = seatAt(phi); if (!air) cy = s.y; sc.place(s.x * k, (cy + SEAT_DROP * S) * k, air ? 0 : phi * 34); } };
  sc.down = () => { if (!on || sc.over) return; pressed = true; sc.quiet = 0; ring = 1; buzz(10); };
  sc.up = () => { pressed = false; };
  E.tick = dt => {
    sc.t += dt; ring = Math.max(0, ring - dt * 2.2);
    if (!mounting && sc.t >= PROP_LAND + 0.2) { mounting = true; buzz(12); const s = seatAt(-max);
      sc.hop({ x: 0, up: 0 }, { x: s.x * k, up: (s.y + SEAT_DROP * S) * k }, 0.55, () => E.pose("sit", SEATED), () => { on = true; sc.meter(0); }); }
    if (!on || leaving) { lay(); return; }
    let down = pressed;
    if (!sc.over && !pressed) { sc.quiet += dt; if (sc.quiet > 2.6) { autoT += dt; down = autoT % 1.5 < 0.55; } } else autoT = 0;   // she does not press: it is pressed for her
    v += (64 * ((down && !sc.over ? max : -max) * 1.5 - phi) - 9.5 * v) * dt; phi += v * dt;   // pushed past where it stops, so it meets the stop with a bump
    if (phi > max) { phi = max;
      if (v > 1.2 && !air) { air = true; cvy = Math.min(430, v * arm * 1.25); ups++; sc.meter(ups / want); buzz(8); E.spawn("note", ox + seatAt(max).x * k, oy - (seatAt(max).y + 0.5 * S) * k, 2); snd("pet_bump", { vol: 0.55 }); if (!sang) { sang = true; snd(PET_SND.p); } }
      v = -v * 0.2; }
    if (phi < -max) { phi = -max; if (v < -1.4) { E.pulse(); buzz(12); snd("pet_bump"); } v = -v * 0.25; }
    if (air) { cvy -= 1250 * dt; cy += cvy * dt; const s = seatAt(phi); if (cy <= s.y) { cy = s.y; air = false; E.pulse(); } }
    lay();
    if (!sc.over && ups >= want) { sc.over = true; pressed = false; sc.quiet = 0; }
    if (sc.over && !air && phi < -max + 0.03 && Math.abs(v) < 0.4) {   // down again after its last flight: back to the middle, and the seesaw goes up
      leaving = true; const s = seatAt(phi);
      sc.hop({ x: s.x * k, up: (s.y + SEAT_DROP * S) * k }, { x: 0, up: 0 }, 0.5, () => E.rest(), () => { saw.lift(); sc.end(); sceneJoy(E, done); }); }
  };
  E.paint = fx => {   // where her finger goes: the other end
    if (!on || sc.over) return;
    const x = ox + (arm * Math.cos(phi) - thick * Math.sin(phi)) * k, y = oy - (pivY - arm * Math.sin(phi) + thick * Math.cos(phi)) * k - 4, beat = 0.5 + 0.5 * Math.sin(sc.t * 5);
    if (!pressed) { const g = fx.createRadialGradient(x, y, 2, x, y, 34 + beat * 8); g.addColorStop(0, "rgba(255,230,150,.75)"); g.addColorStop(1, "rgba(255,230,150,0)"); fx.globalAlpha = 0.5 + beat * 0.5; fx.fillStyle = g; fx.beginPath(); fx.arc(x, y, 44, 0, 7); fx.fill(); }
    fx.strokeStyle = "#FFFFFF"; fx.lineWidth = 2.2; fx.globalAlpha = pressed ? 0.95 : 0.45 + beat * 0.4; fx.beginPath(); fx.arc(x, y, 15 + (pressed ? 0 : beat * 3), 0, 7); fx.stroke();
    fx.fillStyle = "#FFFFFF"; fx.globalAlpha = pressed ? 0.5 : 0.14 + ring * 0.3; fx.beginPath(); fx.arc(x, y, 11, 0, 7); fx.fill();
    if (!pressed) { fx.globalAlpha = 0.5 + beat * 0.4; fx.beginPath(); const ay = y - 30 + beat * 5; fx.moveTo(x - 7, ay); fx.lineTo(x + 7, ay); fx.lineTo(x, ay + 9); fx.closePath(); fx.fill(); }
  };
}

/* ---------- what it rides ----------
 * Avsha, 2026-12-08, of the board and the scooter: "they need to be implemented in a way so the creature can interact
 * with them, maybe not only for the walk". So: at rest it stands on its board, which hovers and bobs, or by its
 * scooter (petEngine); a tap on the ride is a trick, free as a stroke is; its walk is a ride off one side of the
 * screen and in from the other; and play has a third game, in which she steers it under falling stars. None of it is
 * said in words. With reduced motion the ride is there and still, and the walk and the play are as they were. */
const rideFree = E => !!(E && E.ride && !E.ride.away() && !E.ride.busy && !E.lock && !E.asleep && (!E.busy || E.soft) && !REDUCED);
function rideTrick(E) {
  if (!rideFree(E)) return false;
  const r = E.ride, st = E.cv.parentElement, u = E.S * E.grow, sparks = k => E.spawn("spark", E.W / 2 + (parseFloat(st.style.getPropertyValue("--walk")) || 0), E.H - 0.14 * E.S, k);
  const end = () => { r.busy = false; r.home(); st.style.removeProperty("--rs"); E.unlock(); };
  r.busy = true; E.lock = true; r.tricks = (r.tricks || 0) + 1; buzz(12); SFX.tap();
  if (r.R.stand) {
    if (r.tricks % 2) {   // up it hops, and the board turns over under it
      const b = r.els[0].querySelector("img"); b.classList.remove("kick"); void b.offsetWidth; b.classList.add("kick"); sparks(8);
      E.play([{ name: "hop" }], () => { b.classList.remove("kick"); r.busy = false; E.unlock(); });
      return true; }
    E.tween(0, 1, 0.95, p => r.at(0, Math.sin(p * Math.PI) * 0.36 * u, Math.sin(p * Math.PI * 2) * 15), () => { sparks(14); E.pulse(); buzz(10); end(); }, x => x);   // into the air, board and all, rocking over and back
    return true;
  }
  // the scooter: on it hops; a jump with the scooter spun right round under it; and off again
  r.hop(true, () => { const X = 0;
    E.tween(0, 1, 0.85, p => { if (r.gone) return; r.at(X, Math.sin(p * Math.PI) * 0.26 * u, 0); st.style.setProperty("--rs", (-360 * p).toFixed(1) + "deg"); },   // (--rs turns the scooter's pictures about their own middle; --rr would swing it round the point it stands on)
      () => { r.at(X, 0, 0); st.style.removeProperty("--rs"); sparks(12); E.pulse(); buzz(10); setTimeout(() => { if (E.cv.isConnected && E.ride === r) r.hop(false, end); else { r.busy = false; E.unlock(); } }, 260); }, x => x); });
  return true;
}
/* Its walk, on its ride: off the left of the screen, gathering speed, and in from the right, slowing to where it was. */
function rideWalk(E) {
  const r = E.ride, st = E.cv.parentElement, u = E.S * E.grow, half = st.parentElement.clientWidth / 2, far = half + E.S * 0.5, board = !!r.R.stand;
  r.busy = true; E.lock = true;
  const end = () => { r.busy = false; r.home(); E.unlock(); };
  const go = (x0, secs, after) => { let was = x0, f = 0;
    E.tween(0, 1, secs, p => { const x = p < 0.5 ? x0 + (-far - x0) * Math.pow(p * 2, 2) : far + (x0 - far) * (1 - Math.pow(1 - (p - 0.5) * 2, 2)), v = Math.abs(x - was) < half ? x - was : 0; was = x;
      r.at(x, 0, Math.max(-1, Math.min(1, v / 6)) * (board ? 9 : 3.5));   // it leans the way it goes
      if (++f % 4 === 0 && Math.abs(x) < half) E.spawn("spark", E.W / 2 + x + (board ? 0 : u * 0.14), E.H - 0.12 * E.S - (board ? u * 0.07 : 0), 1); }, after, x => x); };
  if (board) go(0, 5.2, end); else r.hop(true, () => go(0, 6, () => r.hop(false, end)));
}
/* Play, on its ride: stars fall and it catches them. Her finger steers it (it goes to where she touches); left alone,
 * it goes for the lowest star itself. Six stars and it rides back to its place. */
function petRideGame(E, stage, done) {
  const sc = petScene(E, stage, "ride"), r = E.ride, u = E.S * E.grow, ox = sc.ox, oy = sc.oy, board = !!r.R.stand, reach = Math.max(40, E.W / 2 - 0.22 * u), want = 6, top = 2.4 * u;
  const X0 = 0;
  let x = X0, vx = 0, aim = null, on = false, stars = [], next = 0.3, got = 0, touched = false, leaving = false, face = 1;
  r.busy = true;
  sc.down = pt => { if (!on || sc.over) return; aim = pt.x - ox; touched = true; sc.quiet = 0; };
  sc.move = pt => { if (!on || sc.over) return; aim = pt.x - ox; touched = true; sc.quiet = 0; };
  const begin = () => { on = true; sc.meter(0); };
  if (board) begin(); else r.hop(true, begin);
  E.tick = dt => {
    sc.t += dt;
    if (!on || leaving) return;
    if (!sc.over && (next -= dt) <= 0) { next = 0.7 + Math.random() * 0.5; stars.push({ x: (Math.random() * 2 - 1) * reach, y: -14, vy: (0.36 + Math.random() * 0.2) * E.H, r: Math.random() * 6, hit: 0 }); }
    sc.quiet += dt;
    let to = aim;
    if (!touched || sc.quiet > 2.4) { const low = stars.filter(s => !s.hit).sort((a, b) => b.y - a.y)[0]; to = low ? low.x : x; }   // she does not steer: it goes for the lowest star
    vx = Math.max(-top, Math.min(top, (Math.max(-reach, Math.min(reach, to == null ? x : to)) - x) * 7)); x += vx * dt;
    if (!board && Math.abs(vx) > 0.12 * u) face = vx < 0 ? 1 : -1;   // the scooter turns the way it goes
    r.at(x, 0, board ? Math.max(-11, Math.min(11, vx / top * 24)) : 0, face);
    const head = oy - r.lift - 0.74 * u, feet = oy - r.lift + 0.04 * u;
    for (const s of stars) { if (s.hit) { s.hit += dt; continue; } s.y += s.vy * dt; s.r += dt * 3;
      if (s.y > head && s.y < feet && Math.abs(s.x - x) < 0.25 * u) { s.hit = 0.001; got++; sc.meter(got / want); E.spawn("spark", ox + s.x, s.y, 9); E.pulse(); buzz(8); if (!snd("pet_shine", { vol: 0.4, alive: () => !!PETUI && PETUI.scene === sc })) SFX.good(); } }
    stars = stars.filter(s => s.hit < 0.3 && s.y < oy + 24);
    if (!sc.over && (got >= want || sc.t > 18)) sc.over = true;
    if (sc.over) { leaving = true; const x1 = x, fin = () => { r.busy = false; r.home(); sc.end(); sceneJoy(E, done); };
      E.tween(0, 1, 0.55, p => r.at(x1 + (X0 - x1) * p, 0, 0, 1), () => { if (board) fin(); else r.hop(false, fin); }); }
  };
  E.paint = fx => {
    fx.fillStyle = "#FFE9A6"; fx.shadowColor = "rgba(255,200,90,.9)"; fx.shadowBlur = 10;
    for (const s of stars) { const k = s.hit ? Math.max(0, 1 - s.hit / 0.3) : 1, R2 = 10 + (1 - k) * 9; fx.globalAlpha = k; fx.beginPath();
      for (let i = 0; i < 10; i++) { const a = s.r + i * Math.PI / 5, q = i % 2 ? R2 * 0.45 : R2; fx[i ? "lineTo" : "moveTo"](ox + s.x + Math.sin(a) * q, s.y - Math.cos(a) * q); } fx.closePath(); fx.fill(); }
    fx.shadowBlur = 0;
    if (!on || sc.over || (touched && sc.quiet < 2.4)) return;   // she has not steered, or not for a moment: arrows to its two sides, running outward
    const y = oy - r.lift - 0.3 * u, off = 0.36 * u;
    fx.lineWidth = 4; fx.lineCap = "round"; fx.lineJoin = "round"; fx.strokeStyle = "#FFFFFF"; fx.shadowColor = "rgba(255,225,140,.95)"; fx.shadowBlur = 10;
    [-1, 1].forEach(side => { for (let i = 0; i < 2; i++) { const f = (sc.t * 1.1 + i * 0.5 + (side > 0 ? 0.5 : 0)) % 1, ax = ox + x + side * (off + 6 + f * 22);
      fx.globalAlpha = Math.sin(f * Math.PI) * 0.9; fx.beginPath(); fx.moveTo(ax - side * 7, y - 10); fx.lineTo(ax + side * 3, y); fx.lineTo(ax - side * 7, y + 10); fx.stroke(); } });
    fx.shadowBlur = 0;
  };
}
/* A thing the app draws is shown off as it is put on: a ride by its trick, a comet's tail by a dart to each side. */
function petShowOff(E, k) {
  const it = PET_WEAR[k], st = E && E.cv.parentElement;
  if (!it || !it.draw || !st || REDUCED) return;
  if (it.draw === "ride") setTimeout(() => { if (E.cv.isConnected && E.ride && E.ride.key === k) rideTrick(E); }, 700);
  else if (it.draw === "trail" && !E.lock) { E.lock = true; E.tween(0, 1, 1.3, p => st.style.setProperty("--walk", (Math.sin(p * Math.PI * 2) * 0.17 * E.S).toFixed(1) + "px"), () => { st.style.removeProperty("--walk"); E.unlock(); }, x => x); }
}

/* Play is the swing and the seesaw in turn (the dance it was is what a phone with reduced motion still gets). */
const petDance = E => { E.play([{ name: "play", snd: PET_SND.p }]); const h = setInterval(() => { if (!E.busy || !PETUI || PETUI.E !== E) return clearInterval(h); E.spawn("note", ...E.pt(0.5 + (Math.random() - 0.5) * 0.6, 0.34), 1); }, 380); };
const petSuds = E => { E.play([{ name: "wash", snd: PET_SND.w }], () => E.spawn("spark", ...E.pt(0.5, 0.4), 16)); const h = setInterval(() => { if (!E.busy || !PETUI || PETUI.E !== E) return clearInterval(h); E.spawn("bubble", ...E.pt(0.5 + (Math.random() - 0.5) * 0.44, 0.3 + Math.random() * 0.3), 2); }, 140); };
/* A scene is begun when its pictures are on the phone; until then, and if they never come, the plain motion. `turn`
 * is how many times this care was given before: play takes the swing and the seesaw by it. Returns true when a scene
 * (which paints the care itself, at its end) was begun, false when the plain motion was. */
const PET_SCENES = {
  w: () => ({ keys: ["tubBack", "tubFront", "sponge"], run: petBath, plain: petSuds }),
  p: (turn, E) => { const games = [{ keys: ["seat"], run: petSwing, plain: petDance }, { keys: ["plank", "foot"], run: petSeesaw, plain: petDance }];
    if (E && E.ride && !E.ride.away() && !E.ride.busy) {   // with something to ride there is a third game: the first time she plays after getting it, then in its turn
      const g = { keys: [], run: petRideGame, plain: petDance, ride: 1 }, pid = PETUI && PETUI.pid; L.rideGame = L.rideGame || {};
      if (pid && L.rideGame[pid] !== E.ride.key) { L.rideGame[pid] = E.ride.key; save(); return g; }
      games.push(g); }
    return games[turn % games.length]; }
};
function petSceneRun(k, E, stage, turn, done) {
  const s = PET_SCENES[k](turn, E), mine = PETUI;
  E.lock = true;   // from the tap: nothing else begins while its pictures are fetched
  stage.classList.add("inscene"); if (s.ride) stage.classList.add("ridegame");   // (its ride is put away for a scene, but for the one that is played on it)
  const end = () => { stage.classList.remove("inscene", "ridegame"); done(); };   // (a scene lifts and tilts the creature by CSS, which a reflection in its world's floor would follow the wrong way)
  propsHave(s.keys).then(() => { if (PETUI !== mine || !stage.isConnected) return; s.run(E, stage, end); },
    () => { if (PETUI !== mine || !stage.isConnected) return; E.unlock(); s.plain(E); setTimeout(end, 800); });
}

/* The bed. It comes down round the creature, which hops in and lies down in it, curled up on its side ("abed": Avsha,
 * "the creature lays in it comfortably"), and stays while it sleeps; `still` is a creature found asleep when the
 * screen opens (no drop). Waking, it hops out and the bed goes up. Resolves true when the bed is there; false, with
 * its pictures not come, leaves the caller to the sleep it had (sitting down, eyes shut). */
const BED = { sz: 0.88, w: 0.92, y: -0.115, up: 0.135 };   // drawn a little smaller; the bed's width and foot, and how high the lier is lifted onto its cushion, as shares of its frame
function petBed(E, stage, on, still) {
  const S = E.S, k = E.grow * BED.sz, up = BED.up * S * k, set = (key, v) => stage.style.setProperty(key, v), mine = PETUI;
  if (!on) { const bed = mine && mine.bed; E.sleepPose = "asleep"; if (!bed) return Promise.resolve(false); mine.bed = null; bed.lift();
    E.tween(up, 0, 0.3, v => set("--py", (-v).toFixed(1) + "px"), () => { if (!mine.bed) ["--py", "--sz"].forEach(key => stage.style.removeProperty(key)); }); return Promise.resolve(false); }
  return propPics(["bedBack", "bedFront"]).then(() => artImg(`pet/${mine.kind}/abed.webp`)).then(() => {   // with reduced motion too: the bed is simply there
    if (PETUI !== mine || !stage.isConnected || !E.asleep || mine.bed) return !!(mine && mine.bed);
    mine.bed = propMount(stage, propPic("bedBack", 0, BED.y, BED.w), propPic("bedFront", 0, BED.y, BED.w), still);
    set("--sz", BED.sz); E.sleepPose = "abed";
    if (still || REDUCED) { set("--py", (-up).toFixed(1) + "px"); E.still("abed"); return true; }
    setTimeout(() => { if (PETUI !== mine || !mine.bed || !E.asleep) return; let lain = false; E.pulse(); buzz(10);   // the bed has landed: in it hops, and lies down at the top of the hop
      E.tween(0, 1, 0.5, u => { if (u > 0.45 && !lain) { lain = true; E.still("abed"); setTimeout(() => snd("pet_bed", { alive: () => PETUI === mine && E.asleep }), 420); } set("--py", (-(up * u + Math.sin(u * Math.PI) * 0.17 * S * E.grow)).toFixed(1) + "px"); }, null, x => x); }, PROP_LAND * 1000);
    return true;
  }, () => false);
}
function petAct(k) {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E, stage = $("#petstage", layer);
  if (!pet || !E || !stage || !$(".petscr", layer) || PETUI.mode || E.lock) return;
  const care = petCare(p.id), have = String((pet.c || {})[TODAY] || ""), wasLv = petLevel(petGrowth(pet)).lv, scr = $(".petscr", layer), btn = $('.petact[data-k="s"] span', layer);
  L.petSleep = L.petSleep || {};
  if (k === "s") {   // sleep is a toggle; the first time in a day it is one of the day's care
    const asleep = L.petSleep[p.id] === TODAY;
    if (asleep) { delete L.petSleep[p.id]; save(); E.asleep = false; scr.classList.remove("night"); auraMood({ calm: 0.15, energy: 0.4 }); if (btn) btn.textContent = "שינה"; petBed(E, stage, false); E.play([{ name: "hop", snd: "pet_wake" }], null, true); petPaint(0, wasLv); return; }
    if (E.busy && !E.soft) return;
    const first = !have.includes("s");
    if (first && !care.left) return;
    L.petSleep[p.id] = TODAY; E.asleep = true; scr.classList.add("night"); auraMood({ calm: 0.7, energy: 0.05 }); if (btn) btn.textContent = "להעיר";
    snd("pet_yawn", { alive: () => !!PETUI && PETUI.E === E });
    petBed(E, stage, true).then(inBed => { if (!PETUI || PETUI.E !== E || !E.asleep) return;
      if (inBed) setTimeout(() => { if (PETUI && PETUI.E === E && E.asleep) petSnore(E); }, sndHas("pet_bed") ? 2800 : 1500);
      else E.play([{ name: "sit", stay: true }], () => { if (E.asleep) { E.still("asleep"); petSnore(E); } }); });   // no bed: it sits down and shuts its eyes, as before
    if (first) { pet.c = pet.c || {}; pet.c[TODAY] = have + "s"; petEarn(pet); pet.s = petGrowth(pet); petSave(p.id, pet); petPaint(PET.care, wasLv); } else { save(); petPaint(0, wasLv); }
    SFX.tap(); return;
  }
  if ((!PET_ACTS[k] && !PET_SCENES[k]) || (E.busy && !E.soft) || E.asleep || !care.left) return;
  const turn = petCount(pet, k);   // how many times it was given this before: play takes its two games by it
  pet.c = pet.c || {}; pet.c[TODAY] = have + k; petEarn(pet); pet.s = petGrowth(pet); petSave(p.id, pet);
  if (!sndHas(PET_SND[k])) SFX.good();
  // the care is written; what it gave is shown 0.8 s into a plain motion, and at the end of a scene
  const paint = () => { if (PETUI && PETUI.E === E) { petPaint(PET.care, wasLv); if ((pet.nw || []).length && petLevel(petGrowth(pet)).lv === wasLv) setTimeout(() => { if (PETUI && PETUI.E === E) petNews(); }, 1500); } };
  buzz(15);
  if (k === "k" && rideFree(E)) { SFX.good(); rideWalk(E); setTimeout(paint, 800); return; }   // it has something to ride: its walk is a ride
  if (PET_SCENES[k]) { petSceneRun(k, E, stage, turn, paint); return; }
  PET_ACTS[k](E); setTimeout(paint, 800);
}

/* Its wardrobe: what she has (a tap puts a thing on or takes it off, on the creature above), the choices she has
 * reached and those to come, each with how far she is, and what else there is to choose from. */
function renderWardrobe() {
  const p = me(), pet = p && petOf(p.id);
  if (!pet) return;
  const items = petItems(), tally = petTally(pet), worn = petWorn(pet), own = items.filter(k => (pet.o || {})[k]), rest = items.filter(k => !(pet.o || {})[k]);
  const tile = k => { const it = PET_WEAR[k], has = !!(pet.o || {})[k], on = worn.includes(k);
    return `<button type="button" class="pwi ${has ? "" : "locked"} ${it.fire ? "fire" : ""}" data-act="petWear" data-k="${k}" aria-pressed="${on}">${petPic(pet.k, [k])}${has ? "" : `<span class="pwlock" aria-hidden="true">${ICON.lock}</span>`}${it.fire ? `<span class="pwfire" aria-hidden="true">${ICON.flame}</span>` : ""}
      <b>${it.n}</b><span class="small muted">${has ? (on ? "לבוש עכשיו" : "להלביש") : it.fire ? "מהרצף של האחיות" : it.tier > 1 ? "פריט מיוחד" : "באחת הבחירות"}</span></button>`; };
  const wait = petPending(pet), mile = m => { const done = !!(pet.m || {})[m.k], got = (pet.pm || {})[m.k], [have, need] = m.of(tally);
    return `<div class="pettask ${done ? "done" : ""} ${m.fire ? "fire" : ""}" data-tier="${m.tier}"${m.bg ? ' data-bg="1"' : ""}><span class="ck">${m.fire && !done ? sisFlame(have) : I('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'stroke-width="3"')}</span><span>${m.how}${m.bg ? ` <span class="chip">${m.tier > 1 ? "עולם מיוחד" : "עולם"}</span>` : m.fire ? ` <span class="chip firechip">${ICON.flame}רק מהרצף</span>` : m.tier > 1 ? ` <span class="chip">מיוחד</span>` : ""}</span>${got ? `<span class="small muted">${PET_WEAR[got] ? PET_WEAR[got].n : PET_WORLDS[got] ? PET_WORLDS[got].n : ""}</span>`
      : wait.some(w => w.k === m.k) ? `<button type="button" class="btn btn-primary btn-sm" data-act="petChoose" data-m="${m.k}">לבחור</button>` : done ? "" : need > 1 ? `<span class="small muted num" dir="ltr">${Math.min(have, need)}/${need}</span>` : ""}</div>`; };
  layer.innerHTML = `<div class="quiz petscr" role="dialog" aria-modal="true" aria-label="הארון של ${esc(pet.n)}"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${worldHTML(worldOf(pet))}
    <div class="row"><button type="button" class="round" data-act="petBack" aria-label="חזרה">${ICON.back}</button><b class="petname">הארון של ${esc(pet.n)}</b><span class="small muted num" dir="ltr">${own.length}/${items.length}</span></div>
    <div class="petstage pick" id="petstage" style="--grow:${petGrowCss(tally.lv)};--rise:${petRise(pet.k, worn, tally.lv)}"><div class="petfloor"></div><canvas class="petcv" aria-hidden="true"></canvas><canvas class="petfx" aria-hidden="true"></canvas></div>
    ${own.length ? `<div class="petwear">${own.map(tile).join("")}</div>` : `<p class="small muted" style="text-align:center">עוד אין כאן פריטים. כל יעד שמגיעים אליו נותן בחירה.</p>`}
    <section class="glass pad"><div class="row"><span class="eyebrow">Choices</span><span class="small muted">כל יעד: פריט או עולם, לבחירתך</span></div>${petMiles(pet).concat(fireNext(pet)).map(mile).join("")}</section>
    ${rest.length ? `<section class="glass pad stack"><span class="eyebrow">Still to choose from</span><div class="petwear">${rest.map(tile).join("")}</div></section>` : ""}
    <p class="small muted" style="text-align:center">כל פריט מגיע מלמידה או מטיפול. שום דבר לא נקנה, ושום דבר לא נלקח בחזרה.</p></div></div>`;
  const stage = $("#petstage", layer), E = petEngine($(".petcv", layer), $(".petfx", layer), pet.k, worn);
  PETUI = { E, kind: pet.k, pid: p.id, mode: "wardrobe", strokes: 0, pets: 0, at: null }; petTheme(); worldStart(layer);
  petStroke(stage, E);
}
function petWear(k) {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E, it = PET_WEAR[k];
  if (!pet || !E || !it || PETUI.mode !== "wardrobe") return;
  if (!(pet.o || {})[k]) {   // not hers yet: it shakes, and the choices that can give it glow
    const el = $(`.pwi[data-k="${k}"]`, layer), from = $$(`.pettask[data-tier="${it.tier}"]:not(.done):not([data-bg])`, layer);
    if (!nope(el) || !from.map(x => cue(x, "arrived", 2400)).some(Boolean)) toast(`${it.n}: ${it.fire ? `מגיע רק מהרצף של האחיות, בשבוע ה־${SIS.rung * (it.tier - 2)} ברצף` : it.tier > 1 ? "פריט מיוחד, מגיע בבחירות הגדולות" : "אפשר לבחור אותו באחת הבחירות"}`);
    else if (from[0].scrollIntoView) from[0].scrollIntoView({ block: "nearest", behavior: REDUCED ? "auto" : "smooth" });
    return; }
  pet.w = pet.w || {};
  if (pet.w[it.slot] === k) delete pet.w[it.slot]; else pet.w[it.slot] = k;
  pet.wv = Date.now();   // when it was last dressed: of two phones' copies, the later dressing is kept
  petSave(p.id, pet);
  const worn = petWorn(pet), stage = $("#petstage", layer);
  if (!snd("wear_on")) SFX.tap();
  buzz(10);
  E.wear(worn).then(() => { if (PETUI && PETUI.E === E && (!E.busy || E.soft)) { E.play([{ name: "hop" }], null, true); if (worn.includes(k)) { E.spawn("spark", ...E.pt(0.5, 0.3), 10); petShowOff(E, k); } } });
  petFit(stage, pet.k, worn, petLevel(petGrowth(pet)).lv);
  $$(".pwi", layer).forEach(b => { const kk = b.dataset.k, on = worn.includes(kk), s = $("span.small", b); b.setAttribute("aria-pressed", on); if (s && (pet.o || {})[kk]) s.textContent = on ? "לבוש עכשיו" : "להלביש"; });
}
/* A choice: the two or three things a milestone offers. A tap tries one on the creature; one is taken. */
function renderChoose(mileKey) {
  const p = me(), pet = p && petOf(p.id);
  if (!pet) return;
  const wait = petPending(pet), mile = wait.find(m => m.k === mileKey) || wait[0];
  if (!mile) { renderPet(); return; }
  if (mile.bg) { renderWorlds("mile", mile.k); return; }   // this one's choice is a world
  const opts = petOptions(pet, p.id, mile), lv = petLevel(petGrowth(pet)).lv, worn = petWorn(pet);
  layer.innerHTML = `<div class="quiz petscr choosescr" role="dialog" aria-modal="true" aria-label="בחירת פריט"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${worldHTML(worldOf(pet))}
    <div class="row"><button type="button" class="round" data-act="petBack" aria-label="חזרה">${ICON.back}</button><b class="petname">בחירה ל${esc(pet.n)}</b><span class="small muted">${wait.length > 1 ? `ועוד ${wait.length - 1}` : ""}</span></div>
    <p class="small muted" style="text-align:center">${mile.how}. ${opts.length > 1 ? "נוגעים בפריט כדי למדוד אותו, ולוקחים אחד. האחרים יחזרו בבחירות הבאות." : "זה הפריט שנשאר לבחירה הזאת."}</p>
    <div class="petstage pick" id="petstage" style="--grow:${petGrowCss(lv)};--rise:${petRise(pet.k, worn, lv)}"><div class="petfloor"></div><canvas class="petcv" aria-hidden="true"></canvas><canvas class="petfx" aria-hidden="true"></canvas></div>
    <div class="petwear n${opts.length}">${opts.map(k => { const it = PET_WEAR[k], set = it.set && PET_SETS[it.set], looks = petSet(k);
      return `<button type="button" class="pwi ${it.fire ? "fire" : ""}" data-act="petTryOn" data-k="${k}" aria-pressed="false">${petPic(pet.k, [k])}${it.fire ? `<span class="pwfire" aria-hidden="true">${ICON.flame}</span>` : ""}<b>${set ? set.n : it.n}</b>${set ? `<span class="setdots" aria-hidden="true">${looks.map((x, i) => `<i style="background:${set.dots[i] || "#fff"}"${i ? "" : ' class="on"'}></i>`).join("")}</span><span class="small muted">${looks.length} צבעים</span>` : it.fire ? `<span class="small muted">מהרצף של האחיות</span>` : it.tier > 1 ? `<span class="small muted">פריט מיוחד</span>` : ""}</button>`; }).join("")}</div>
    <div class="petfoot"><button type="button" class="btn btn-primary wide" data-act="petTake" data-m="${mile.k}" disabled>בוחרים פריט</button></div></div></div>`;
  worldFit(".choosescr");   // (the stage gives way so that the button lies over nothing: with five to choose from the screen is long)
  const stage = $("#petstage", layer), E = petEngine($(".petcv", layer), $(".petfx", layer), pet.k, worn);
  PETUI = { E, kind: pet.k, pid: p.id, mode: "choose", mile: mile.k, pick: null, strokes: 0, pets: 0, at: null }; petTheme(); worldStart(layer);
  petStroke(stage, E);
  if (opts.length === 1) petTryOn(opts[0]);
}
function petTryOn(k) {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E;
  if (!pet || !E || !PET_WEAR[k] || PETUI.mode !== "choose" || PETUI.took) return;
  const looks = petSet(k), lead = looks[0];
  if (looks.length > 1 && looks.includes(PETUI.pick)) k = looks[(looks.indexOf(PETUI.pick) + 1) % looks.length];   // a thing of several looks: each tap on it shows the next
  const it = PET_WEAR[k];
  PETUI.pick = k;
  const w = Object.assign({}, pet.w || {}, { [it.slot]: k }), worn = PET_SLOTS.map(s => w[s]).filter(x => x && PET_WEAR[x]);
  if (!snd("wear_on")) SFX.tap();
  E.wear(worn).then(() => { if (PETUI && PETUI.E === E && (!E.busy || E.soft)) { E.play([{ name: "hop" }], null, true); petShowOff(E, k); } });
  petFit($("#petstage", layer), pet.k, worn, petLevel(petGrowth(pet)).lv);
  $$(".pwi", layer).forEach(b => { const on = b.dataset.k === lead; b.setAttribute("aria-pressed", on);
    if (on && looks.length > 1) { const pic = $(".petpic", b); if (pic) pic.outerHTML = petPic(pet.k, [k]); $$(".setdots i", b).forEach((d, i) => d.classList.toggle("on", i === looks.indexOf(k))); } });   // its tile shows the look that is on
  const go = $("[data-act=petTake]", layer);
  if (go) { go.disabled = false; go.textContent = `${it.set ? PET_SETS[it.set].n : it.n}: זה שלי`; }
}
function petTakeTap(mileKey) {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E, k = PETUI && PETUI.pick;
  if (!pet || !E || PETUI.mode !== "choose" || !k || PETUI.took) return;
  if (!petTake(p.id, mileKey, k)) return;
  PETUI.took = true;
  if (!snd("new_item")) SFX.done();
  buzz([20, 60, 20]); E.spawn("spark", ...E.pt(0.5, 0.3), 30); E.play([{ name: "flip" }]);
  // (no banner: the thing is seen on it)
  $$(".pwi, [data-act=petTake]", layer).forEach(b => { b.disabled = true; });
  setTimeout(() => { if (!PETUI || PETUI.E !== E) return; if (petPending(pet).length) renderChoose(); else renderPet(); }, 2300);
}

/* A visit to a sister's creature (and Dad's look at any of them): the creature with what it wears, its level, and,
 * for a sister who has played today, a gift to leave it, once a day: her pick of three (PET_GIFTS). */
function renderVisit(id, dad) {
  const who = profile(id), pet = who && petAny(id), p = dad ? null : me(), mine = p && petOf(p.id);
  if (!who || !pet) return;
  Q = null;
  const g = petLevel(petGrowth(pet)), worn = petWorn(pet), sent = !!mine && ((mine.h || {})[id] || []).find(x => String(x).slice(0, 10) === TODAY), played = !!p && playedOn(p.id, TODAY), care = dad ? petCare(id) : null;
  const own = petItems().filter(k => (pet.o || {})[k]).length;
  const heart = dad ? "" : !mine ? `<p class="small muted" style="text-align:center">כשתהיה לך חיה משלך, תוכלי לשלוח מתנה.</p>`
    : sent ? `<p class="small good-t" style="text-align:center" id="petsent">שלחת היום ${PET_GIFTS[petGiftOf(sent)].n} ל${esc(pet.n)}</p>`
    : `<div class="petgifts" id="petgifts">${Object.keys(PET_GIFTS).map(k => `<button type="button" class="petact" data-act="petHeart" data-id="${esc(id)}" data-g="${k}" ${played ? "" : "disabled"}>${I(PET_GIFTS[k].d)}<span>${PET_GIFTS[k].n}</span></button>`).join("")}</div>
      <p class="small muted" style="text-align:center" id="petgiftnote">${played ? `מתנה אחת ביום ל${esc(pet.n)}: מה לשלוח?` : "אחרי חמש השאלות של היום אפשר לשלוח מתנה."}</p>`;
  layer.innerHTML = `<div class="quiz petscr" role="dialog" aria-modal="true" aria-label="${esc(pet.n)}"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${worldHTML(worldOf(pet))}
    <div class="row">${dad ? `<button type="button" class="round" data-act="closeQuiz" data-to="parent" aria-label="סגירה">${ICON.close}</button>` : `<button type="button" class="round" data-act="petBack" aria-label="חזרה">${ICON.back}</button>`}
      <span class="petnamepill still">${esc(pet.n)}</span><span class="petlv"><span class="eyebrow">רמה</span> <b class="num">${g.lv}</b></span></div>
    <p class="small muted" style="text-align:center">${PET_KINDS[pet.k]} · של ${esc(who.name)}${worldOf(pet) ? ` · ${PET_WORLDS[worldOf(pet)].n}` : ""}</p>
    <div class="petstage" id="petstage" style="--grow:${petGrowCss(g.lv)};--rise:${petRise(pet.k, worn, g.lv)}"><div class="petfloor"></div><canvas class="petcv" aria-hidden="true"></canvas><canvas class="petfx" aria-hidden="true"></canvas></div>
    <div class="petgrow"><div class="bar"><i style="width:${Math.min(100, g.have / g.need * 100)}%"></i></div>
      <div class="row small muted"><span><b class="num" dir="ltr" style="color:var(--text)">${g.have} / ${g.need}</b> נקודות גדילה</span><span>עוד ${g.need - g.have} לרמה ${g.lv + 1}</span></div></div>
    ${heart}
    <section class="glass pad stack"><div class="row"><span class="eyebrow">Wearing</span><span class="small muted"><span class="num" dir="ltr">${own}/${petItems().length}</span> פריטים בארון</span></div>
      ${worn.length ? `<div class="row" style="justify-content:flex-start;gap:8px">${worn.slice().reverse().map(k => `<span class="chip">${PET_WEAR[k].n}</span>`).join("")}</div>` : `<p class="small muted">עוד בלי בגדים.</p>`}
      ${dad ? `<p class="small muted">${care.played ? `היום: ${care.used} טיפולים מתוך ${care.max}.` : "היום עוד לא שיחקה, אז עוד אין טיפולים."} נבחר ב־${dateHe(pet.d)}.</p>` : ""}</section></div></div>`;
  const stage = $("#petstage", layer), E = petEngine($(".petcv", layer), $(".petfx", layer), pet.k, worn);
  PETUI = { E, kind: pet.k, pid: id, mode: "visit", strokes: 0, pets: 0, at: null }; petTheme(); worldStart(layer);
  auraMood({ calm: 0.15, energy: 0.4 });
  setTimeout(() => { if (PETUI && PETUI.E === E && !E.busy) E.play([{ name: "hop" }], null, true); }, 350);
  const idle = setInterval(() => { if (!PETUI || PETUI.E !== E || !stage.isConnected) return clearInterval(idle); if (!E.busy && !PETUI.at) E.play([{ name: "look" }], null, true); }, 12000);
  petStroke(stage, E);
}
function petHeart(id, g) {
  const p = me(), pet = p && petOf(p.id), far = petAny(id), E = PETUI && PETUI.E;
  g = PET_GIFTS[g] ? g : "h";
  if (!pet || !far || !E || PETUI.mode !== "visit" || PETUI.pid !== id) return;
  if (!playedOn(p.id, TODAY)) { toast("אחרי חמש השאלות של היום אפשר לשלוח מתנה"); return; }
  pet.h = pet.h || {};
  const days = pet.h[id] || [];
  if (days.some(x => String(x).slice(0, 10) === TODAY)) return;
  pet.h[id] = days.concat(TODAY + (g === "h" ? "" : ":" + g)).slice(-10); pet.hs = (+pet.hs || 0) + 1;
  const got = petEarn(pet);
  petSave(p.id, pet);
  if (!snd("heart")) SFX.good();
  buzz([15, 40, 15]);
  PET_GIFTS[g].on(E);
  const box = $("#petgifts", layer), note = $("#petgiftnote", layer);
  if (note) note.remove();
  if (box) box.outerHTML = `<p class="small good-t" style="text-align:center" id="petsent">שלחת היום ${PET_GIFTS[g].n} ל${esc(far.n)}</p>`;
  if (got.length) setTimeout(() => toast(`הגעת ליעד: בחירה חדשה ל${pet.n}`), 1800);
}
/* ---------- the creature's world (Avsha, 2026-12-01) ----------
 * "they should have a tab for the pet, as if they enter their environment or world when clicking that tab, the music
 * starts playing, now thinking about it, can we add animated backgrounds? only shown in the pet's tab, they'll be able
 * to choose the 1st background out of a few options as with the creatures, then they can be offered as milestone
 * rewards and switched whenever they'd like"; and, before any was painted: "I don't want it too childish". He chose
 * the look (a real-feeling place at dusk or at night, painted as for a film) and the eight places.
 * On the first three, painted to fill the screen with the horizon a third of the way down: "the pets seem to be
 * floating in their background, I want it to feel as they're really there so they should be standing on the bg's
 * surface". The creatures are drawn from their own eye level, so a horizon behind their feet made them giants on
 * the far shore. Now a world is a 3:4 painting made from a camera at the creature's eye level (art/world/<key>.webp,
 * 720 x 960, from Meshy; tools/art.py world), its ground running to the viewer; it lies at the head of the creature's
 * screen and is set where its ground line belongs for a creature standing there (worldPlace: behind its head for a
 * horizon, a little over its feet for the foot of a wall), so its feet are on the near ground. It has the creature's
 * own shadow, no glowing disc under it, and on ice or a wet floor its reflection. The painting is part of what
 * scrolls, so the creature never leaves its ground.
 * Over the painting a canvas draws what moves there: lights that waver, snow, rain on a window, stars (worldStart;
 * WORLD_FX: a list of effects a world, each with its place in the painting, u across and v down, as shares of it).
 * The painting swells a little about the creature's feet, as breathing. In a world a card is not glass: a blur over
 * a picture that moves is drawn again every frame, which the oldest phone cannot afford; and the aura is not drawn
 * under a world's screen. With reduced motion the painting is still; one that does not come leaves the aura.
 * Her first world is her pick of the everyday ones (tier 1); the others are milestones' choices (PET_MILES, bg: two or
 * three offered each time, as with what it wears), and she moves between the ones that are hers whenever she likes.
 * The creature carries it (b: the world it is in; bo: the worlds that are hers, each with its day; bv: when she last
 * moved), so her sisters and Dad see it on a visit.
 * A world's line: n its name; tier; line: its ground line, as a share down the painting; rise: how far over the
 * creature's feet that line belongs, in creature frames (WORLD.rise where not given); ground "mirror": a floor that
 * reflects; fx: what moves. */
const WORLD = { w: 720, h: 960, foot: 0.12, rise: 0.55, under: 205 };   // foot: the creature's feet over its stage's bottom, in frames; under: how far the ground runs on below them, px
/* WORLDS:begin */
const PET_WORLDS = {
  loft:   { n: "חלון בגשם", tier: 1, line: 0.52, rise: 0.2, fx: [["rain", { box: [0.135, 0.07, 1, 0.435] }], ["bokeh", { n: 12, box: [0.17, 0.16, 0.98, 0.42], size: 0.04 }],
            ["lights", { at: [[0.132, 0.158], [0.136, 0.253], [0.154, 0.077], [0.221, 0.09], [0.241, 0.103], [0.489, 0.108], [0.554, 0.065], [0.594, 0.087], [0.75, 0.11], [0.846, 0.112], [0.866, 0.103], [0.938, 0.098], [0.953, 0.083], [0.978, 0.083]] }]] },
  beach:  { n: "חוף בשקיעה", tier: 1, line: 0.378, fx: [["stars", { n: 12, box: [0, 0, 1, 0.16] }], ["shoot", { box: [0, 0.01, 1, 0.14], every: 16 }], ["glints", { n: 34, box: [0, 0.385, 1, 0.47], a: 0.5 }],
            ["glints", { n: 10, box: [0.1, 0.48, 0.9, 0.55], a: 0.3, c: "rgb(255,214,190)" }]] },
  forest: { n: "קרחת יער", tier: 1, line: 0.427, rise: 0.45, fx: [["flies", { n: 18, box: [0.04, 0.1, 0.96, 0.42] }], ["flies", { n: 6, box: [0.08, 0.46, 0.92, 0.66], a: 0.8, size: 6 }], ["mist", { n: 3, box: [0, 0.36, 1, 0.43], c: "170,210,255", a: 0.07 }]] },
  desert: { n: "מדבר בלילה", tier: 1, line: 0.42, fx: [["stars", { n: 30, box: [0, 0, 1, 0.33] }], ["shoot", { box: [0, 0.02, 1, 0.26], every: 12 }], ["embers", { at: [0.045, 0.45], glow: 0.07, rise: 0.05, n: 6 }]] },
  roof:   { n: "גג בעיר", tier: 1, line: 0.464, rise: 0.2, ground: "mirror", fx: [
            ["lights", { r: 0.02, at: [[0.186, 0.39], [0.22, 0.392], [0.282, 0.382], [0.323, 0.372], [0.385, 0.383], [0.425, 0.385], [0.474, 0.38], [0.541, 0.378], [0.575, 0.385], [0.628, 0.387], [0.662, 0.383], [0.811, 0.398], [0.869, 0.38], [0.896, 0.372], [0.905, 0.398], [0.97, 0.395]] }],
            ["windows", { at: [[0.011, 0.193], [0.047, 0.265], [0.219, 0.155], [0.219, 0.248], [0.237, 0.21], [0.246, 0.258], [0.259, 0.18], [0.259, 0.308], [0.275, 0.268], [0.283, 0.19], [0.283, 0.215], [0.286, 0.153], [0.449, 0.25], [0.839, 0.318], [0.942, 0.318], [0.949, 0.11], [0.967, 0.31], [0.975, 0.22], [0.978, 0.177], [0.989, 0.262]] }],
            ["plane", { v: 0.07, every: 44 }], ["stars", { n: 8, box: [0, 0, 1, 0.1] }]] },
  aurora: { n: "אורות הצפון", tier: 2, line: 0.42, ground: "mirror", fx: [["aurora", { box: [0, 0, 1, 0.4] }], ["stars", { n: 20, box: [0, 0, 1, 0.3] }], ["fall", { n: 30, v: 0.03, size: 1.4, a: 0.7 }], ["mist", { n: 3, box: [0, 0.43, 1, 0.48], a: 0.06 }]] },
  sea:    { n: "מתחת לים", tier: 2, line: 0.489, rise: 0.4, fx: [["rays", { n: 5, h: 0.62, a: 0.075 }], ["rise", { n: 14, v: 0.045 }], ["flies", { n: 14, box: [0, 0.08, 1, 0.5], c: "150,255,225", size: 4.5, a: 0.8, roam: 0.05 }]] },
  moon:   { n: "הירח", tier: 2, line: 0.42, rise: 0.3, fx: [["stars", { n: 30, box: [0, 0, 1, 0.36], out: [0.488, 0.17, 0.085] }], ["glow", { at: [0.488, 0.17, 0.052] }], ["shoot", { box: [0, 0.02, 1, 0.28], every: 14 }],
            ["flies", { n: 8, box: [0, 0.5, 1, 0.66], c: "225,230,240", size: 3, a: 0.4, roam: 0.05 }]] }
};
/* WORLDS:end */
const worldKeys = () => Object.keys(PET_WORLDS);
const worldOf = pet => pet && PET_WORLDS[pet.b] ? pet.b : "";
const worldDue = pet => !!pet && worldKeys().length > 0 && !worldOf(pet);   // her first world is not chosen yet
/* A world's picture, for the head of a creature's screen (the first thing inside its scrolled part). `how`: "swap",
 * one that fades in over the one before it; else it comes in as a place stepped into when she has just come from
 * another tab (WORLD_IN, set by the tab), and is simply there when her creature's own screens follow each other. */
let WORLD_IN = false;
function worldHTML(key, how) {
  const cls = how || (WORLD_IN ? "in" : ""); WORLD_IN = false;
  // (its place is said in its own style too: an app.css of the version before, for one opening, must not lay a painting over her screen)
  const fill = 'style="position:absolute;top:0;left:0;width:100%;height:100%"';
  return PET_WORLDS[key] ? `<div class="world ${cls}" data-world="${key}" aria-hidden="true" style="position:absolute;z-index:-1;top:0;left:0;right:0;overflow:hidden;pointer-events:none"><div class="world-in"><img class="world-img" data-pic src="${ART}world/${key}.webp" alt="" decoding="async" ${fill}><canvas class="world-fx" ${fill}></canvas></div><i class="world-dusk"></i><i class="world-scrim"></i></div>` : "";
}
/* Each effect: (its settings, the tools) => a function that draws one frame (ctx, seconds, the canvas's width and
 * height). X, Y turn a share of the painting into the canvas's px, R a share of its width; r is a seeded draw. */
const WORLD_FX = {
  stars: (o, { r, X, Y }) => { const s = Array.from({ length: o.n || 24 }, () => ({ u: o.box[0] + r() * (o.box[2] - o.box[0]), v: o.box[1] + r() * (o.box[3] - o.box[1]), p: r() * 7, f: 0.5 + r() * 1.7, z: 0.7 + r() * 1.1 }))
      .filter(a => !o.out || Math.hypot(a.u - o.out[0], (a.v - o.out[1]) * WORLD.h / WORLD.w) > o.out[2]);
    return (c, t) => { c.fillStyle = o.c || "#fff"; s.forEach(a => { const tw = 0.5 + 0.5 * Math.sin(t * a.f + a.p); c.globalAlpha = 0.12 + 0.85 * tw * tw; c.beginPath(); c.arc(X(a.u), Y(a.v), a.z * (0.65 + 0.55 * tw), 0, 7); c.fill(); }); }; },
  shoot: (o, { X, Y }) => { let next = 5 + Math.random() * 6, s = null;
    return (c, t) => { if (!s && t > next) s = { t0: t, u: o.box[0] + Math.random() * (o.box[2] - o.box[0]), v: o.box[1] + Math.random() * (o.box[3] - o.box[1]) * 0.6, dir: Math.random() < 0.5 ? -1 : 1 };
      if (!s) return;
      const p = (t - s.t0) / 0.9; if (p >= 1) { s = null; next = t + (o.every || 11) + Math.random() * 9; return; }
      const x = X(s.u) + s.dir * p * 160, y = Y(s.v) + p * 72, a = Math.sin(p * Math.PI), g = c.createLinearGradient(x, y, x - s.dir * 64, y - 29);
      g.addColorStop(0, `rgba(255,255,255,${0.95 * a})`); g.addColorStop(1, "rgba(255,255,255,0)");
      c.globalAlpha = 1; c.strokeStyle = g; c.lineWidth = 1.7; c.lineCap = "round"; c.beginPath(); c.moveTo(x, y); c.lineTo(x - s.dir * 64, y - 29); c.stroke(); }; },
  /* curtains of light that sway and pass through each other: the northern lights */
  aurora: (o, { Y }) => (c, t, cw) => { const y0 = Y(o.box[1]), y1 = Y(o.box[3]), n = 20, w = cw / n; c.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) { const ph = i * 0.44, a = 0.5 + 0.5 * Math.sin(t * 0.55 + ph + Math.sin(t * 0.19 + i * 0.9) * 1.7), top = y0 + (y1 - y0) * (0.14 + 0.2 * Math.sin(t * 0.23 + ph * 1.3)), len = (y1 - y0) * (0.5 + 0.28 * Math.sin(t * 0.31 + i));
      const g = c.createLinearGradient(0, top, 0, top + len); g.addColorStop(0, "rgba(120,255,190,0)"); g.addColorStop(0.35, `rgba(${o.c || "110,255,180"},${(o.a || 0.13) * a})`); g.addColorStop(1, "rgba(150,110,255,0)");
      c.fillStyle = g; c.fillRect(i * w - 1, top, w + 2, len); }
    c.globalCompositeOperation = "source-over"; },
  /* things that come down the whole screen: snow, petals, dust */
  fall: (o, { r }) => { const s = Array.from({ length: o.n || 34 }, () => ({ x: r(), y: r(), z: 0.5 + r(), p: r() * 7 }));
    return (c, t, cw, ch) => { c.fillStyle = o.c || "#fff"; s.forEach(a => { const y = ((a.y + t * (o.v || 0.03) * a.z) % 1) * ch, x = (((a.x + Math.sin(t * 0.4 + a.p) * 0.02 + t * (o.wind || 0) * a.z) % 1) + 1) % 1 * cw;
      c.globalAlpha = (o.a || 0.7) * (0.35 + 0.43 * a.z); c.beginPath(); c.arc(x, y, (o.size || 1.5) * a.z, 0, 7); c.fill(); }); }; },
  /* drops that run down a window */
  rain: (o, { r, X, Y }) => { const s = Array.from({ length: o.n || 46 }, () => ({ x: r(), y: r(), z: 0.5 + r(), len: 0.025 + r() * 0.05 }));
    return (c, t) => { const x0 = X(o.box[0]), y0 = Y(o.box[1]), w = X(o.box[2]) - x0, h = Y(o.box[3]) - y0; c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip(); c.strokeStyle = "rgb(205,225,255)"; c.lineWidth = 1.1; c.lineCap = "round";
      s.forEach(a => { const y = y0 + ((a.y + t * 0.085 * a.z * a.z) % 1) * h * 1.1 - h * 0.08, x = x0 + a.x * w; c.globalAlpha = 0.16 + 0.24 * a.z; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + a.len * h); c.stroke(); }); c.restore(); }; },
  /* small lights at named places that twinkle: a string of bulbs, lamps */
  lights: (o, { X, Y, R }) => (c, t) => { c.globalCompositeOperation = "lighter"; const col = o.c || "255,214,140";
    o.at.forEach((p, i) => { const a = 0.3 + 0.7 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.1 + (i % 5) * 0.27) + i * 2.1), 2), x = X(p[0]), y = Y(p[1]), rad = R(o.r || 0.016), g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${col},${0.8 * a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); });
    c.globalCompositeOperation = "source-over"; },
  /* soft discs of light that come and go: a city out of focus, windows far off */
  bokeh: (o, { r, X, Y, R }) => { const cs = o.cs || ["255,200,120", "120,190,255"], s = Array.from({ length: o.n || 12 }, () => ({ u: o.box[0] + r() * (o.box[2] - o.box[0]), v: o.box[1] + r() * (o.box[3] - o.box[1]), z: (o.size || 0.03) * (0.6 + r()), p: r() * 7, f: 0.25 + r() * 0.6, c: cs[Math.floor(r() * cs.length)] }));
    return (c, t) => { c.globalCompositeOperation = "lighter"; s.forEach(a => { const al = (o.a || 0.2) * Math.pow(0.5 + 0.5 * Math.sin(t * a.f + a.p), 2), x = X(a.u), y = Y(a.v), rad = R(a.z), g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${a.c},${al})`); g.addColorStop(0.6, `rgba(${a.c},${al * 0.7})`); g.addColorStop(1, `rgba(${a.c},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }); c.globalCompositeOperation = "source-over"; }; },
  /* points of light that wander: fireflies, glowing plankton, dust in a beam */
  flies: (o, { r, X, Y }) => { const col = o.c || "210,255,140", s = Array.from({ length: o.n || 16 }, () => ({ u: o.box[0] + r() * (o.box[2] - o.box[0]), v: o.box[1] + r() * (o.box[3] - o.box[1]), p: r() * 7, q: r() * 7, f: 0.14 + r() * 0.24, g: 0.5 + r() }));
    return (c, t) => { c.globalCompositeOperation = "lighter"; s.forEach(a => { const al = Math.max(0, Math.sin(t * a.g + a.p)) * (o.a || 1); if (al < 0.03) return;
      const x = X(a.u + (o.roam || 0.06) * Math.sin(t * a.f + a.p) + 0.03 * Math.sin(t * a.f * 2.3 + a.q)), y = Y(a.v + (o.roam || 0.06) * 0.55 * Math.cos(t * a.f * 1.3 + a.q)), rad = o.size || 7, g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(${col},${0.9 * al})`); g.addColorStop(0.25, `rgba(${col},${0.35 * al})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }); c.globalCompositeOperation = "source-over"; }; },
  /* low bands of mist that drift across */
  mist: (o, { r, Y }) => { const col = o.c || "200,220,255", s = Array.from({ length: o.n || 4 }, (_, i) => ({ x: r(), v: o.box[1] + r() * (o.box[3] - o.box[1]), w: 0.7 + r() * 0.6, sp: (0.006 + r() * 0.008) * (i % 2 ? 1 : -1) }));
    return (c, t, cw) => { s.forEach(a => { const x = ((((a.x + t * a.sp) % 1.6) + 1.6) % 1.6 - 0.3) * cw, y = Y(a.v), rw = a.w * cw * 0.5, g = c.createRadialGradient(x, y, 0, x, y, rw);
      g.addColorStop(0, `rgba(${col},${o.a || 0.1})`); g.addColorStop(1, `rgba(${col},0)`); c.save(); c.translate(0, y); c.scale(1, 0.2); c.translate(0, -y); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - rw, y - rw, rw * 2, rw * 2); c.restore(); }); }; },
  /* short glints on water */
  glints: (o, { r, X, Y, R }) => { const s = Array.from({ length: o.n || 30 }, () => ({ u: o.box[0] + r() * (o.box[2] - o.box[0]), v: o.box[1] + r() * (o.box[3] - o.box[1]), p: r() * 7, f: 0.8 + r() * 1.6, w: 0.012 + r() * 0.03 }));
    return (c, t) => { c.strokeStyle = o.c || "rgb(255,236,214)"; c.lineWidth = 1.2; c.lineCap = "round"; s.forEach(a => { const al = Math.max(0, Math.sin(t * a.f + a.p)); if (al < 0.05) return;
      c.globalAlpha = al * (o.a || 0.55); const x = X(a.u + 0.012 * Math.sin(t * 0.3 + a.p)), y = Y(a.v), w = R(a.w) * (0.4 + (a.v - o.box[1]) / Math.max(0.01, o.box[3] - o.box[1])); c.beginPath(); c.moveTo(x - w / 2, y); c.lineTo(x + w / 2, y); c.stroke(); }); }; },
  /* a small fire: its glow wavers and sparks rise from it */
  embers: (o, { r, X, Y, R }) => { const s = Array.from({ length: o.n || 10 }, () => ({ p: r(), dx: (r() - 0.5) * 0.09, sp: 0.1 + r() * 0.1, w: r() * 7 }));
    return (c, t) => { c.globalCompositeOperation = "lighter"; const fl = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3), x = X(o.at[0]), y = Y(o.at[1]), rad = R(o.glow || 0.2), g = c.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,150,60,${0.2 * fl})`); g.addColorStop(1, "rgba(255,120,40,0)"); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); c.fillStyle = "#ffb060";
      s.forEach(a => { const q = (a.p + t * a.sp) % 1; c.globalAlpha = (1 - q) * 0.9; c.beginPath(); c.arc(X(o.at[0] + a.dx * q + 0.008 * Math.sin(t * 2 + a.w)), Y(o.at[1] - q * (o.rise || 0.13)), 1.3, 0, 7); c.fill(); });
      c.globalCompositeOperation = "source-over"; }; },
  /* the lit windows of a far city, at the places they are painted: now and then one goes dark, and is lit again */
  windows: (o, { r, X, Y, R }) => { const s = o.at.map(p => ({ u: p[0], v: p[1], p: r() * 60, d: 9 + r() * 22, k: 0.22 + r() * 0.2 }));
    return (c, t) => { c.fillStyle = o.c || "#0b1220"; s.forEach(a => { const ph = ((t + a.p) % a.d) / a.d; if (ph > a.k) return;
      const al = Math.min(1, ph * 25, (a.k - ph) * 25), z = R(o.size || 0.0065); c.globalAlpha = al * 0.9; c.fillRect(X(a.u) - z, Y(a.v) - z, z * 2, z * 2); }); }; },
  /* a plane far off, crossing with its blinking light */
  plane: (o, { X, Y }) => (c, t) => { const d = o.every || 40, q = (t % d) / d; if (q > 0.55) return;
    const u = -0.08 + q / 0.55 * 1.16, x = X(o.dir < 0 ? 1 - u : u), y = Y(o.v - 0.03 * q); c.globalAlpha = 0.85; c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, 1.1, 0, 7); c.fill();
    if ((t * 1.2) % 1 < 0.16) { c.fillStyle = "#ff5a5a"; c.beginPath(); c.arc(x - 3 * (o.dir < 0 ? -1 : 1), y + 0.5, 1.7, 0, 7); c.fill(); } },
  /* shafts of light from above that sway: under water */
  rays: o => (c, t, cw, ch) => { const col = o.c || "150,230,255"; c.globalCompositeOperation = "lighter";
    for (let i = 0; i < (o.n || 5); i++) { const x = cw * (0.08 + 0.2 * i + 0.05 * Math.sin(t * 0.2 + i * 1.7)), w = cw * (0.07 + 0.03 * Math.sin(t * 0.33 + i)), sl = cw * (0.22 + 0.05 * Math.sin(t * 0.15 + i * 2)), h = ch * (o.h || 0.6), a = (o.a || 0.07) * (0.6 + 0.4 * Math.sin(t * 0.5 + i * 2.2)), g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.moveTo(x - w * 0.3, 0); c.lineTo(x + w * 0.3, 0); c.lineTo(x + sl + w, h); c.lineTo(x + sl - w, h); c.fill(); }
    c.globalCompositeOperation = "source-over"; },
  /* things that rise the whole screen: bubbles */
  rise: (o, { r }) => { const s = Array.from({ length: o.n || 16 }, () => ({ x: r(), p: r(), z: 0.5 + r(), w: r() * 7 }));
    return (c, t, cw, ch) => { c.strokeStyle = o.c || "rgb(210,240,255)"; c.lineWidth = 1; s.forEach(a => { const q = (a.p + t * (o.v || 0.05) * a.z) % 1, x = (a.x + 0.015 * Math.sin(t * 1.3 + a.w)) * cw, y = (1 - q) * ch * (o.h || 0.9);
      c.globalAlpha = 0.5 * Math.min(1, q * 6, (1 - q) * 3); c.beginPath(); c.arc(x, y, (o.size || 2.4) * a.z, 0, 7); c.stroke(); }); }; },
  /* a soft ring of light round something that breathes: the Earth over the moon */
  glow: (o, { X, Y, R }) => (c, t) => { const col = o.c || "120,180,255", x = X(o.at[0]), y = Y(o.at[1]), r0 = R(o.at[2]), a = (o.a || 0.14) * (0.65 + 0.35 * Math.sin(t * 0.6)), g = c.createRadialGradient(x, y, r0 * 0.92, x, y, r0 * 1.55);
    c.globalCompositeOperation = "lighter"; g.addColorStop(0, `rgba(${col},${a})`); g.addColorStop(1, `rgba(${col},0)`); c.globalAlpha = 1; c.fillStyle = g; c.fillRect(x - r0 * 1.6, y - r0 * 1.6, r0 * 3.2, r0 * 3.2); c.globalCompositeOperation = "source-over"; }
};
/* Sets a painting where its ground meets the creature. The creature stands WORLD.foot frames over its stage's bottom;
 * the painting's ground line belongs `rise` frames over that. The painting is as wide as the screen at least, and
 * larger where its top must reach the screen's top or its ground must run on under the cards (WORLD.under). */
function worldPlace(box) {
  const W = PET_WORLDS[box.dataset.world], inn = box.parentElement, st = inn && $(".petstage", inn), wi = $(".world-in", box);
  if (!W || !st || !wi) return;
  const ir = inn.getBoundingClientRect(), sr = st.getBoundingClientRect(), pw = parseFloat(getComputedStyle(st).getPropertyValue("--pw")) || 340, R = WORLD.h / WORLD.w;
  const cw = ir.width, feet = sr.bottom - ir.top + inn.scrollTop - WORLD.foot * pw, lineY = feet - (W.rise == null ? WORLD.rise : W.rise) * pw;
  const hd = Math.max(cw * R, lineY / W.line, (feet + WORLD.under - lineY) / (1 - W.line)), wd = hd / R, top = lineY - W.line * hd;
  box.style.height = Math.round(feet + WORLD.under) + "px";
  wi.style.cssText = `position:absolute;right:auto;bottom:auto;left:${((cw - wd) / 2).toFixed(1)}px;top:${top.toFixed(1)}px;width:${wd.toFixed(1)}px;height:${hd.toFixed(1)}px;transform-origin:50% ${((feet - top) / hd * 100).toFixed(1)}%`;   // it breathes about the creature's feet, which stay where they stand
}
/* a screen with a world on it says so (its cards are not glass, its ground may reflect), and the aura rests under it */
function worldMark(scr) {
  const w = scr && $(".world", scr);
  if (scr) { scr.classList.toggle("inw", !!w); scr.dataset.ground = w && PET_WORLDS[w.dataset.world] ? PET_WORLDS[w.dataset.world].ground || "" : ""; }
  GLA.off = !!$(".petscr.inw", layer);
}
/* Starts what moves in the world that is on the screen. The canvas is the painting's own box, so a share of the
 * painting is the same share of the canvas. */
function worldStart(root) {
  $$(".world", root || layer).forEach(box => {
    worldPlace(box);
    const key = box.dataset.world, W = PET_WORLDS[key], cv = $(".world-fx", box);
    if (!W || !cv || REDUCED || box.dataset.on) return;
    box.dataset.on = "1";
    const ctx = cv.getContext("2d");
    let cw = 0, ch = 0;
    const fit = () => { cw = cv.width = Math.max(1, cv.clientWidth); ch = cv.height = Math.max(1, cv.clientHeight); };
    fit();
    const tools = { r: rng(hash("world|" + key)), X: u => u * cw, Y: v => v * ch, R: z => z * cw };
    const draws = (W.fx || []).map(f => WORLD_FX[f[0]] ? WORLD_FX[f[0]](f[1] || {}, tools) : null).filter(Boolean);
    animate(cv, t => { if (cv.width !== cv.clientWidth || cv.height !== cv.clientHeight) fit(); ctx.clearRect(0, 0, cw, ch);
      draws.forEach(d => { d(ctx, t, cw, ch); }); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }, 24);
  });
  worldMark($(".petscr", layer));
}
window.addEventListener("resize", () => { worldFit(); worldFit(".choosescr"); $$(".petscr .world", layer).forEach(worldPlace); });
/* Puts another world behind the screen that is open: the new one fades in over the old, which then goes. */
function worldSwap(key) {
  const scr = $(".petscr", layer), inn = scr && $(".quiz-in", scr), old = scr ? $$(".world", scr) : [];
  if (!inn) return;
  if (PET_WORLDS[key]) { inn.insertAdjacentHTML("afterbegin", worldHTML(key, "swap")); if (old.length) inn.insertBefore($(".world", inn), old[old.length - 1].nextSibling); worldStart(scr); }
  setTimeout(() => { old.forEach(x => x.remove()); worldMark(scr); }, PET_WORLDS[key] ? 650 : 0);
}
/* Her worlds' screen, in three uses: the first choice (mode "first": the everyday worlds, one of which becomes hers),
 * a milestone's choice ("mile": the two or three it offers), and moving between the worlds that are hers ("move":
 * all of them, the ones not yet hers shown locked, to look at). A tap on a world puts it behind her creature. */
function renderWorlds(mode, mileKey) {
  const p = me(), pet = p && petOf(p.id);
  if (!pet) return;
  const wait = petPending(pet), mile = mode === "mile" ? (wait.find(m => m.k === mileKey && m.bg) || wait.find(m => m.bg)) : null;
  if (mode === "mile" && !mile) { renderPet(); return; }
  if (mode === "first" && !worldDue(pet)) mode = "move";
  const own = k => !!(pet.bo || {})[k], lv = petLevel(petGrowth(pet)).lv, worn = petWorn(pet);
  const opts = mode === "mile" ? petOptions(pet, p.id, mile) : mode === "first" ? worldKeys().filter(k => PET_WORLDS[k].tier === 1) : worldKeys().sort((a, b) => (own(b) ? 1 : 0) - (own(a) ? 1 : 0));
  const cur = mode === "move" ? worldOf(pet) : "";
  const lead = mode === "first" ? `איפה ${esc(pet.n)} גר/ה? נוגעים בעולם כדי לראות אותו, ובוחרים אחד. עולמות נוספים מגיעים בבחירות הבאות.`
    : mode === "mile" ? `${mile.how}. ${opts.length > 1 ? "נוגעים בעולם כדי לראות אותו, ולוקחים אחד. האחרים יחזרו בבחירות הבאות." : "זה העולם שנשאר לבחירה הזאת."}`
    : "";   // (moving between hers: the locks, the count at the top and the button say it, and the card's three lines were what pushed the second row under the button)
  layer.innerHTML = `<div class="quiz petscr worldscr" role="dialog" aria-modal="true" aria-label="העולם של ${esc(pet.n)}"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${worldHTML(cur)}
    <div class="row"><button type="button" class="round" data-act="petBack" aria-label="חזרה">${ICON.back}</button><b class="petname">${mode === "mile" ? `עולם חדש ל${esc(pet.n)}` : `העולם של ${esc(pet.n)}`}</b><span class="small muted num" dir="ltr">${mode === "move" ? `${worldKeys().filter(own).length}/${worldKeys().length}` : ""}</span></div>
    <div class="petstage pick" id="petstage" style="--grow:${petGrowCss(lv)};--rise:${petRise(pet.k, worn, lv)}"><div class="petfloor"></div><canvas class="petcv" aria-hidden="true"></canvas><canvas class="petfx" aria-hidden="true"></canvas></div>
    ${lead ? `<p class="small worldlead">${lead}</p>` : ""}
    <div class="worldopts n${opts.length}">${opts.map(k => `<button type="button" class="worldopt ${mode === "move" && !own(k) ? "locked" : ""}" data-act="worldTry" data-k="${k}" aria-pressed="${k === cur}"><span class="worldthumb" style="background-image:url('${ART}world/${k}-s.webp')">${mode === "move" && !own(k) ? `<span class="pwlock" aria-hidden="true">${ICON.lock}</span>` : ""}</span><b>${PET_WORLDS[k].n}</b>${PET_WORLDS[k].tier > 1 && mode !== "move" ? `<span class="small muted">עולם מיוחד</span>` : ""}</button>`).join("")}</div>
    <div class="petfoot"><button type="button" class="btn btn-primary wide" data-act="worldTake" disabled>${mode === "move" ? `${cur ? PET_WORLDS[cur].n + ": " : ""}כאן עכשיו` : "בוחרים עולם"}</button></div></div></div>`;
  worldFit();   // (before the engine: it takes its canvas's size as it starts)
  const stage = $("#petstage", layer), E = petEngine($(".petcv", layer), $(".petfx", layer), pet.k, worn);
  PETUI = { E, kind: pet.k, pid: p.id, mode: "worlds", use: mode, mile: mile ? mile.k : "", pick: cur, strokes: 0, pets: 0, at: null }; petTheme();
  petStroke(stage, E); worldStart(layer);
  if (opts.length === 1 && mode !== "move") worldTry(opts[0]);
}
/* The worlds' screen fits its first view. Avsha, 2026-12-08, with a picture of his phone: "the button is covering the
 * whole bottom row ... I'd prefer the first screen you see when moving to this tab won't look like an oversight". The
 * button is held at the screen's foot over whatever is too long for it, and on a phone 360 px wide and up to 760 high
 * that was the second row of worlds (27 to 99 px of it). So the creature's stage gives way by what the screen is too
 * long, down to WORLD_FIT.min: its size and the painting's place follow --pw. A screen too short even so scrolls as before. */
const WORLD_FIT = { min: 150 };
function worldFit(sel) {
  const inn = $((sel || ".worldscr") + " .quiz-in", layer), st = inn && $("#petstage", inn);
  if (!st) return;
  if (view === "pet") document.body.classList.add("inworld");   // (the layer's observer says so a moment later, and the room left for the tab bar is part of what is measured: the first choice, opened with the tab, was measured without it)
  st.style.setProperty("--pw", "");
  const pw = parseFloat(getComputedStyle(st).getPropertyValue("--pw")) || 252, over = inn.scrollHeight - inn.clientHeight;
  if (over > 0) st.style.setProperty("--pw", Math.max(WORLD_FIT.min, Math.round(pw - over)) + "px");
}
function worldTry(k) {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E, W = PET_WORLDS[k];
  if (!pet || !E || !W || PETUI.mode !== "worlds" || PETUI.took) return;
  const was = PETUI.pick; PETUI.pick = k;
  if (was !== k) { worldSwap(k); SFX.tap(); if (!E.busy || E.soft) E.play([{ name: "look" }], null, true); }
  $$(".worldopt", layer).forEach(b => b.setAttribute("aria-pressed", b.dataset.k === k));
  const go = $("[data-act=worldTake]", layer), mine = !!(pet.bo || {})[k];
  if (!go) return;
  if (PETUI.use === "move") { go.disabled = !mine || worldOf(pet) === k; go.textContent = !mine ? `${W.n}: מגיע באחת הבחירות` : worldOf(pet) === k ? `${W.n}: כאן עכשיו` : `לעבור ל${W.n}`; }
  else { go.disabled = false; go.textContent = `${W.n}: זה העולם`; }
}
function worldTake() {
  const p = me(), pet = p && petOf(p.id), E = PETUI && PETUI.E, k = PETUI && PETUI.pick;
  if (!pet || !E || PETUI.mode !== "worlds" || !PET_WORLDS[k] || PETUI.took) return;
  if (PETUI.use === "mile") { if (!petTake(p.id, PETUI.mile, k)) return; }
  else if (PETUI.use === "first") { if (!worldDue(pet) || PET_WORLDS[k].tier !== 1) return; pet.bo = pet.bo || {}; pet.bo[k] = TODAY; pet.b = k; pet.bv = Date.now(); petSave(p.id, pet); }
  else { if (!(pet.bo || {})[k] || worldOf(pet) === k) return; pet.b = k; pet.bv = Date.now(); petSave(p.id, pet); }
  PETUI.took = true;
  $$(".worldopt, [data-act=worldTake]", layer).forEach(b => { b.disabled = true; });
  if (PETUI.use === "move") { SFX.tap(); renderPet(); return; }
  if (!snd("new_item")) SFX.done();
  buzz([20, 60, 20]); E.spawn("spark", ...E.pt(0.5, 0.3), 30); E.play([{ name: "flip" }]);
  setTimeout(() => { if (!PETUI || PETUI.E !== E) return; if (petPending(pet).length) renderChoose(); else renderPet(); }, 2300);   // (no banner: she is in it)
}
/* The way to her worlds, on her creature's screen: glowing while her first is still to choose. */
function worldCard(pet) {
  if (!worldKeys().length) return "";
  const due = worldDue(pet), mine = worldKeys().filter(k => (pet.bo || {})[k]).length;
  return `<button type="button" class="glass petward ${due ? "due worlddue" : ""}" data-act="petWorlds">${I('<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.4 3.9 5.2 3.9 8.5s-1.3 6.1-3.9 8.5c-2.6-2.4-3.9-5.2-3.9-8.5s1.3-6.1 3.9-8.5z"/>')}
    <span class="stack"><b>העולם של ${esc(pet.n)}</b><span class="small ${due ? "" : "muted"}">${due ? "בוחרים איפה גרים" : `${PET_WORLDS[worldOf(pet)].n} · <span class="num" dir="ltr">${mine}/${worldKeys().length}</span> עולמות`}</span></span><span class="chev" aria-hidden="true">‹</span></button>`;
}

/* Dad's look at the creatures, on his Today tab: each girl's, with its level and today's care. */
function petsCard() {
  if (!petShared() || (LIVE && !PET_LIVE)) return "";
  const all = FAM.profiles.map(q => ({ p: q, pet: petAny(q.id) }));
  if (!all.some(x => x.pet)) return "";
  return `<section class="glass pad stack">
    <div class="petfam ${all.length === 3 ? "n3" : ""}">${all.map(x => { if (!x.pet) return `<div class="petsis none">${avatar(x.p, "sm")}<span class="small muted">${esc(x.p.name)} עוד לא בחרה</span></div>`;
      const g = petLevel(petGrowth(x.pet)), care = petCare(x.p.id);
      return `<button type="button" class="petsis" data-act="petVisit" data-id="${esc(x.p.id)}" data-dad="1">${petPic(x.pet.k, petWorn(x.pet))}<b>${esc(x.pet.n)}</b><span class="small muted">של ${esc(x.p.name)} · רמה&nbsp;${g.lv}</span><span class="small muted">${care.played ? `היום ${care.used} מתוך ${care.max} טיפולים` : "היום עוד בלי טיפולים"}</span></button>`; }).join("")}</div></section>`;
}

/* A new token is a moment (they are rare: a month won, four full weeks, a gift): the coin spins in under turning
 * rays, the aura turns gold. Shown once, the next time she is on her home screen. */
/* Says whether it opened a ceremony: it is one of the popups of an opening (POPS), before the fact of the day. */
function tokenCheck() {
  const p = me();
  if (!p || view !== "home" || layer.innerHTML) return false;
  // a token for three exams has a popup of its own, which the whole family sees: hers comes from there
  if (!SANDBOX && starDue(p.id).some(t => t.p === p.id)) return !waiting() && starCheck(p);
  // and so has a token for four full weeks
  if (!SANDBOX && weeksDue(p.id).some(g => g.fresh.some(t => t.p === p.id))) return !waiting() && weeksCheck(p);
  L.seenTok = L.seenTok || {};
  const n = +FAM.tokens[p.id] || 0;
  let was = L.seenTok[p.id];
  if (was != null && n > was && L.preTok && L.preTok[p.id]) {   // taken in a month's popup before the Sheet granted it
    const k = Math.min(n - was, L.preTok[p.id]);
    L.preTok[p.id] -= k; was += k; L.seenTok[p.id] = was; save();
  }
  if (was === n) return false;
  L.seenTok[p.id] = n; save();
  if (was == null || n < was) return false;
  const lastIn = tokenLog().filter(t => t.p === p.id && t.change > 0).sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0)[0];
  auraMood({ energy: 1, gold: 1.4 });
  layer.innerHTML = `<div class="ceremony" role="dialog" aria-modal="true" aria-label="אסימון חדש"><div class="rays" aria-hidden="true"></div>
    ${coinBox()}
    <span class="eyebrow" style="color:var(--gold)">New token</span>
    <h2 class="display">${n - was > 1 ? `${n - was} אסימונים חדשים` : "אסימון חדש"}</h2>
    ${lastIn ? `<p class="muted">${reasonHe(lastIn)}</p>` : ""}
    <button type="button" class="btn btn-primary" data-act="closeQuiz" data-to="vault" data-pops="1">לכספת</button></div>`;
  paintArt(layer);
  SFX.coin(); buzz([30, 50, 30, 50, 60]);
  setTimeout(() => { const c = $(".ceremony .coinbox", layer); if (c) { const r = c.getBoundingClientRect(); sparks(r.left + r.width / 2, r.top + r.height / 2, ["#F2C56B", "#FFE9B0", "#ffffff"], 170, 9); SFX.done(); } }, 1250);
  return true;
}

/* ---------- icons ---------- */
const I = (d, extra) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra || ""}>${d}</svg>`;
const ICON = {
  home: I('<path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z"/>'),
  board: I('<path d="M4 20V11h4v9M10 20V5h4v15M16 20v-6h4v6"/>'),
  vault: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5l1.3 3.2 3.2 1.3-3.2 1.3L12 16.5l-1.3-3.2L7.5 12l3.2-1.3z"/>'),
  me: I('<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c1.2-3.6 4-5.4 7.5-5.4s6.3 1.8 7.5 5.4"/>'),
  close: I('<path d="M6 6l12 12M18 6 6 18"/>'),
  pause: I('<path d="M9 6v12M15 6v12"/>'),
  back: I('<path d="M9 5l7 7-7 7"/>'),
  soundOn: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'),
  listen: I('<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6"/>'),
  half: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  cal: I('<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M8 3.5v4M16 3.5v4M4 10h16"/>'),
  cam: I('<path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10.5H4z"/><circle cx="12" cy="13.3" r="3.4"/>'),
  share: I('<path d="M12 15V4M8 7.5 12 4l4 3.5M6 12v6.5h12V12"/>'),
  flame: I('<path d="M12 3c.8 3.8 5 5.6 5 10.4A5 5 0 0 1 7 13.4c0-2.3 1.3-3.8 2.2-4.6 0 1.6.8 2.7 1.8 2.7C11 8.2 10.6 5.6 12 3z"/>'),
  lock: I('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>'),
  image: I('<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8 8"/>'),
  flag: I('<path d="M6 21V4h11.5l-2.5 4 2.5 4H6"/>'),
  revenge: I('<path d="M20 12a8 8 0 1 1-2.3-5.6"/><path d="M20 4.5v4h-4"/>'),
  crown: I('<path d="M4 8l4.2 4L12 6l3.8 6L20 8l-1.6 10H5.6z"/>'),
  star: I('<path d="M12 3.5l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 17l-5.3 2.9 1.2-6-4.5-4.1 6-.7z"/>')
};

/* ---------- screens ---------- */
const app = $("#app"), tabsEl = $("#tabs"), layer = $("#layer");
let view = "home", parentOK = false, pin = "", parentPin = "", ptab = "today";
/* Dad's unlock lasts the session: pulling the page down to refresh reloads it, and the PIN was asked again
   (Avsha, 2026-11-14). The browser keeps sessionStorage over a reload and clears it when the app is closed,
   so a refresh stays in, and opening the app again asks for the PIN. */
const UNLOCK = "fq.parent";
/* A PIN as this phone may keep it: a digest with the family code, so the four digits are not in the phone's storage. */
async function pinDigest(pin) {
  const text = "aura|" + L.code + "|" + pin;
  try { const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)); return [...new Uint8Array(buf)].map(x => x.toString(16).padStart(2, "0")).join(""); }
  catch (e) { return "h" + hash(text) + "." + hash(text.split("").reverse().join("")); }   // no subtle crypto (an old browser, a page not on https)
}
function keepUnlock() { try { sessionStorage.setItem(UNLOCK, JSON.stringify({ pin: parentPin, tab: ptab })); } catch (e) { /* no storage: the PIN is asked again */ } }
function dropUnlock() { try { sessionStorage.removeItem(UNLOCK); } catch (e) { /* nothing kept */ } }
function takeUnlock() {
  let u = null;
  try { u = JSON.parse(sessionStorage.getItem(UNLOCK) || "null"); } catch (e) { u = null; }
  if (u && u.pin) { parentOK = true; parentPin = String(u.pin); ptab = u.tab || "today"; }
}
let deferredInstall = null;

function applyAura(key) {
  const a = AURAS[key] || AURAS.orchid, root = document.documentElement;
  root.style.setProperty("--a1", a.c[0]); root.style.setProperty("--a2", a.c[1]); root.style.setProperty("--a3", a.c[2]);
  GLA.colTo = a.c.map(hex3);
  const meta = $('meta[name="theme-color"]'); if (meta) meta.setAttribute("content", "#09090F");
}
const initial = n => (String(n || "?").trim()[0] || "?");
/* Her photo, for her sisters too (the girls asked, 2026-11-22: "the others should see my profile picture"). It was
 * kept on her own phone only. Now it is also a cell of the family's Sheet (192 px, under 40,000 characters: a cell
 * holds 50,000), the Sheet's state carries a stamp of each girl's photo, and a phone fetches the photos themselves
 * only when a stamp is new to it. Her colours were shared already. */
const PIC_OK = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/, PIC_MAX = 40000;
const canShare = () => LIVE && !SANDBOX && !!FAM && (FAM.api | 0) >= 3;
function fitPhoto(src) {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => {
      const S = 192, cv = document.createElement("canvas"); cv.width = cv.height = S;
      const k = Math.max(S / img.width, S / img.height), w = img.width * k, h = img.height * k;
      cv.getContext("2d").drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
      let q = 0.82, out = cv.toDataURL("image/jpeg", q);
      while (out.length > PIC_MAX && q > 0.35) { q -= 0.12; out = cv.toDataURL("image/jpeg", q); }
      done(out);
    };
    img.onerror = fail; img.src = src;
  });
}
/* Sends her photo if the Sheet has not got this one (also the photo she chose before photos were shared). */
async function sharePhoto() {
  const p = me();
  if (!p || !canShare()) return;
  L.picSent = L.picSent || {};
  const mine = L.avatars[p.id] || "", sig = mine ? String(hash(mine)) : "";
  if ((L.picSent[p.id] || "") === sig) return;
  try {
    const d = mine ? await fitPhoto(mine) : "";
    if (d && (!PIC_OK.test(d) || d.length > PIC_MAX)) return;
    await api("profile", { p: p.id, photo: d });
    L.picSent[p.id] = sig; save();
  } catch (e) { /* the next opening tries again */ }
}
async function fetchPhotos() {
  if (!LIVE || !FAM || (FAM.api | 0) < 3) return;
  L.pics = L.pics || {};
  if (!FAM.profiles.some(p => (p.pic || "") !== ((L.pics[p.id] || {}).v || ""))) return;
  try {
    const r = await api("photos");
    FAM.profiles.forEach(p => { const d = r.photos && r.photos[p.id]; if (d && PIC_OK.test(d)) L.pics[p.id] = { v: p.pic || "", d }; else delete L.pics[p.id]; });
    save();
    if (BOOTED && !layer.innerHTML && view === "board") show("board");
  } catch (e) { /* the next opening tries again */ }
}
let BOOTED = false;
function avatar(p, cls) {
  const a = AURAS[auraOf(p)] || AURAS.orchid, img = L.avatars[p.id] || ((L.pics || {})[p.id] || {}).d;
  return `<span class="av ${cls || ""}" style="--a1:${a.c[0]};--a2:${a.c[1]}" aria-hidden="true">${img ? `<img src="${img}" alt="">` : esc(initial(p.name))}</span>`;
}
function weekStrip(pid) {
  const dow = NOW.getDay(), cells = [];
  let n = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(TODAY, i - dow), on = d <= TODAY && playedOn(pid, d);
    if (on) n++;
    cells.push(`<span class="wd ${on ? "on" : ""} ${d === TODAY ? "today" : ""} ${d > TODAY ? "out" : ""}"><i></i>${DAYS[i]}</span>`);
  }
  return { html: `<div class="week" role="img" aria-label="השבוע: ${n} ימים">${cells.join("")}</div>`, n };
}
/* ---------- the girls' tab bar (Avsha, 2026-12-01) ----------
 * "do the same for the girls' tabs with a few updates ... the test additions and now homework sharing should have its
 * own tab and easy access ... they should have a tab for the pet, as if they enter their environment or world when
 * clicking that tab". Six tabs: today, her creature (its face and its name are the tab), the class (what she shares
 * of school), the map, the board, the vault. Her own screen is behind the round button at the head of each tab. A dot
 * on a tab says that something waits there: care, a choice or a gift for her creature; a grade to enter.
 * The bar is built here and not in index.html: the two files can be of two versions for one opening (sw.js), and the
 * page's own five buttons are what an older page had. */
const GIRL_TABS = ["home", "pet", "share", "know", "board", "vault"], GIRL_VIEWS = GIRL_TABS.concat("me");
const TAB_ICON = {
  home: ICON.home, board: ICON.board, vault: ICON.vault,
  know: I('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  pet: I('<circle cx="6.8" cy="10.4" r="1.7"/><circle cx="10.3" cy="6.6" r="1.7"/><circle cx="14.6" cy="6.6" r="1.7"/><circle cx="18" cy="10.4" r="1.7"/><path d="M12.4 12c-2.7 0-5 2.3-5 4.6 0 1.4 1 2.4 2.4 2.4 1 0 1.7-.5 2.6-.5s1.6.5 2.6.5c1.4 0 2.4-1 2.4-2.4 0-2.3-2.3-4.6-5-4.6z"/>'),
  share: I('<path d="M6.5 3.5h8l4 4v13h-12z"/><path d="M14.5 3.5v4h4"/><path d="M12.5 11v6M9.5 14h6"/>')
};
const TAB_NAME = { home: "היום", pet: "חיה", share: "כיתה", know: "מפה", board: "טבלה", vault: "כספת" };
function tabBar(v) {
  const p = me(), pet = p && petOn() ? petOf(p.id) : null, tabs = GIRL_TABS.filter(t => t !== "pet" || petOn());
  const due = { pet: !!pet && v !== "pet" && (petCare(p.id).left > 0 || petPending(pet).length > 0 || (pet.hn || []).length > 0 || worldDue(pet)), share: !!p && v !== "share" && gradeDue(p).length > 0 };
  tabsEl.innerHTML = `<div class="tabs-in"><div class="tabbar n${tabs.length}" style="grid-template-columns:repeat(${tabs.length},minmax(0,1fr))">${tabs.map(t => { const face = t === "pet" && pet;
    return `<button type="button" data-act="tab" data-to="${t}" aria-current="${t === v ? "page" : "false"}"${face ? ' class="tabpet"' : ""}>${face ? petPic(pet.k) : TAB_ICON[t]}<span>${face ? esc(pet.n) : TAB_NAME[t]}</span>${due[t] ? '<i class="tdot" aria-hidden="true"></i>' : ""}</button>`; }).join("")}</div></div>`;
}
function show(v, quiet) {
  if (v === "pet" && (!petOn() || !me())) v = "home";
  view = v;
  layer.innerHTML = "";
  DESK = v === "parent" && parentOK && DESK_MQ.matches;   // Dad's screen in a PC window
  document.body.classList.toggle("desk", DESK);
  const girlTabs = GIRL_VIEWS.includes(v);
  tabsEl.hidden = !girlTabs;
  if (v === "pet") {   // her creature's world is a screen over the page (the layer); the tab bar stays over it (body.inworld)
    app.innerHTML = ""; tabBar(v); window.scrollTo(0, 0); WORLD_IN = true; openPet(); WORLD_IN = false; setTimeout(() => teleFrames("pet", () => view === "pet" && !!$(".petscr", layer)), 5000); return;
  }
  const html = ({ home: renderHome, share: renderShare, know: renderKnow, board: renderBoard, vault: renderVault, me: renderMe, parent: renderParent,
                  code: renderCode, who: renderWho, aura: renderAuraPick, error: renderError })[v]();
  if (girlTabs) tabBar(v);   // after the screen: drawing it credits her creature, which the pet tab's dot reads
  app.innerHTML = (SANDBOX && girlTabs ? `<div class="sandbar"><span><b>פרופיל ניסיון</b><br><span class="small">נשאר בטלפון הזה. לא נשמר בגיליון ולא נספר לבנות.</span></span>
    <span class="sandbtns"><button type="button" class="btn btn-ghost btn-sm" data-act="sandReset">איפוס</button><button type="button" class="btn btn-primary btn-sm" data-act="sandExit">חזרה</button></span></div>` : "") + html;
  if (!quiet) { app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter"); }
  paintArt(app);
  if (!quiet) window.scrollTo(0, 0);
  auraMood({ calm: 0, energy: v === "parent" ? 0.15 : v === "know" ? 0.2 : 0.32 });
  if (v === "home") { setTimeout(tokenCheck, 500); setTimeout(() => teleFrames("home", () => view === "home" && !layer.innerHTML), 4000); }
  if (girlTabs || DESK) pspy();
}
const flavorTitle = p => ({ portfolio: "Portfolio", routine: "The season", stage: "Setlist" })[p.flavor] || "החודש";

/* A button that starts a round, while the Sheet's answer is on its way (sync): it says so and takes no tap. */
const WAIT_TEXT = "מתעדכן…";
const waitAttr = () => waiting() ? "disabled data-wait" : "";
function renderHome() {
  petDemo();
  petCredit(me());   // what she has learned since it was last looked at is its growth
  const p = me(), st = stats(p.id, Y, M), rk = ranking(Y, M), place = placeOf(rk, p.id);
  const done = playedOn(p.id, TODAY), set = dailySet(p, TODAY), rev = done ? null : revengeFor(p, TODAY, set);
  const test = activeTest(p, TODAY), wk = weekStrip(p.id), ws = weeksOf(p.id), h = NOW.getHours();
  const hi = h < 5 ? "לילה טוב" : h < 12 ? "בוקר טוב" : h < 17 ? "צהריים טובים" : h < 22 ? "ערב טוב" : "לילה טוב";
  let hero;
  if (done) {
    const e = st.byDay[TODAY] || { ok: 0, revOk: 0 }, pts = dayPoints(e, POINTS);
    const left = 24 * 60 - (h * 60 + NOW.getMinutes()), more = canPractice() && practiceLeft(p.id) > 0;
    hero = `<section class="glass hero-card">
      <span class="eyebrow">Done for today</span>
      <div class="row" style="align-items:flex-end"><span class="display big num" dir="ltr">${e.ok}/5</span><span class="display grad-text" style="font-size:40px" dir="ltr">+${pts}</span></div>
      <p class="muted">המשימה הבאה נפתחת בעוד ${Math.floor(left / 60)} שעות ו־${left % 60} דקות.</p>
      ${more ? `<button type="button" class="btn btn-primary wide" data-act="practice" ${waitAttr()}>${waiting() ? WAIT_TEXT : test ? `תרגול למבחן ב${esc(SUBJ[test.subj] || test.subj)}` : "עוד תרגול, בלי נקודות"}</button>
      <p class="small faint">לא חובה. חמש שאלות ממה שעוד לא מלא במפה שלך; נספר למפה וליעד המשפחתי.</p>` : ""}
      <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-ghost wide" data-act="tab" data-to="know">למפה</button>
        <button type="button" class="btn btn-ghost wide" data-act="tab" data-to="board">לטבלה</button></div></section>`;
  } else {
    const subj = {};
    set.forEach(q => { const s = subjOf(q.pool); subj[s] = (subj[s] || 0) + 1; });
    const chips = Object.entries(subj).map(([k, n]) => `<span class="chip emchip">${emb(k)}${n} ${SUBJ[k] || ""}</span>`).join("");
    const resumed = L.progress[p.id] && L.progress[p.id].date === TODAY ? L.progress[p.id].i : 0;
    hero = `<section class="glass hero-card">
      <span class="eyebrow">${DAYS_FULL[NOW.getDay()]} · ${D} ב${MONTHS[M - 1]}</span>
      <h1 class="display">${resumed ? `עוד ${set.length - resumed} שאלות` : "חמש שאלות"}</h1>
      <div class="chips">${chips}${test ? `<span class="chip warn">${ICON.cal.replace("<svg", '<svg width="14" height="14"')} מבחן ב${esc(SUBJ[test.subj] || test.subj)} ${inDays(daysBetween(TODAY, test.date))}</span>` : ""}${rev ? `<span class="chip warn">+1 סיבוב נקמה</span>` : ""}</div>
      <div class="meta"><span>בערך <b>3 דקות</b></span><span>עד <b class="num">${POINTS.day + 5 * POINTS.right + POINTS.perfect + (rev ? POINTS.revenge : 0)}</b> נקודות</span></div>
      <button type="button" class="btn btn-primary wide" data-act="start" ${waitAttr()}>${waiting() ? WAIT_TEXT : resumed ? "להמשיך" : "להתחיל"}</button></section>`;
  }
  const tiles = [];
  for (let d = 1; d <= daysIn(Y, M); d++) {
    const date = `${THIS_MONTH}-${pad2(d)}`, e = st.byDay[date], on = e && e.reg >= 5;
    const cls = `tile ${on ? "on" : ""} ${on && e.ok === 5 ? "perfect" : ""} ${d === D ? "today" : ""} ${d > D ? "future" : ""}`;
    let inner = "";
    if (on && p.flavor === "portfolio") inner = `<canvas width="60" height="80" data-art="${p.id}|${date}~${auraOf(p)}~${e.ok}"></canvas>`;
    else if (on) inner = `<i class="lvl" style="height:${20 + e.ok * 16}%"></i>`;
    tiles.push(`<div class="${cls}">${inner}<span class="num">${d}</span></div>`);
  }
  const [py, pm] = prevMonth(Y, M), showRecap = stats(p.id, py, pm).played > 0 && (D <= 10 || !LIVE);
  const fx = fixOffer(p);
  const fixCard = fx ? `<section class="glass pad stack fixcard"><div class="row"><span class="eyebrow">Focus · ${SUBJ[subjOf(fx.st.pool)]}</span>${POINTS.lesson ? `<span class="chip"><bdi dir="ltr">+${POINTS.lesson}</bdi></span>` : ""}</div>
    <b class="fixname">חיזוק: ${esc(fx.st.topic)}</b>
    <p class="small muted">בנושא הזה היו לך ${fx.st.miss} טעויות מתוך ${fx.st.n} שאלות בחודש האחרון. שלוש דקות: ${fx.idea ? "הרעיון, " : ""}דוגמה פתורה ו${fx.set.length === 1 ? "שאלה אחת" : `־${fx.set.length} שאלות`}, מהקלה לקשה.</p>
    <button type="button" class="btn btn-aura wide" data-act="fix" ${waitAttr()}>${waiting() ? WAIT_TEXT : "לחיזוק"}</button></section>` : "";
  const grade = gradeDue(p).slice(0, 1).map(t => `<section class="glass pad stack"><div class="row"><span class="eyebrow">After the exam</span><span class="small muted">${dateHe(t.date)}</span></div>
    <b class="fixname">איך היה המבחן ב${esc(SUBJ[t.subj] || t.subj)}?</b>
    <p class="small muted">כשמגיע הציון אפשר להזין אותו כאן. אבא יראה אותו, ליד מה שתרגלת בשבוע שלפני המבחן. לא חובה.${canProve() ? ` עם צילום של המבחן, ${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min} שווים אסימון.` : ""}</p>
    <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-aura" data-act="gradeOpen" data-p="${esc(t.p)}" data-date="${esc(t.date)}" data-subj="${esc(t.subj)}">להזין ציון</button>
      <button type="button" class="link" data-act="gradeLater" data-k="${esc(luckId(t))}">לא עכשיו</button></div></section>`).join("");
  // the day's own cards, with no title over them: the five, her lesson, a grade that waits, the line to the class tab,
  // and, until she has a creature, its invitation (her creature is a tab of its own; so are her exams and her pages)
  const today = `${hero}${mockCard(p)}${fixCard}${grade}${petOn() && !petOf(p.id) ? petCard(p) : ""}${shareNudge(p)}`;
  const week = `<section class="glass pad stack">${wk.html}
    <div class="streak"><span class="flame ${ws.streak ? "on" : ""}">${ICON.flame}</span><b class="n num">${ws.streak}</b>
      <span class="small muted">${ws.streak === 1 ? "שבוע מלא" : "שבועות מלאים ברצף"}</span>${pathDots(ws)}</div>
    <p class="small faint">חמישה ימים בשבוע מספיקים. אימון או שבת בלי משימה לא שוברים כלום. כל ${PATH.every} שבועות מלאים שווים אסימון: עוד ${ws.left}.</p>
    ${homeExtras(p)}</section>`;
  const month = `<div class="stats">
    <button type="button" class="glass stat" data-act="tab" data-to="board"><b class="num">${st.points}</b><span>נקודות</span></button>
    <button type="button" class="glass stat" data-act="tab" data-to="board"><b class="num">#${place}</b><span>בטבלה</span></button>
    <button type="button" class="glass stat" data-act="tab" data-to="vault"><b class="num">${FAM.tokens[p.id] || 0}</b><span>אסימונים</span></button>
  </div>
  <section class="glass pad"><div class="row"><span class="eyebrow pieceline">${pieceCv(p, "xs", 'data-turn="0.07"')}${flavorTitle(p)}</span><span class="small muted">${st.played} ימים</span></div>
    <div class="grid">${tiles.join("")}</div></section>
  ${showRecap ? `<button type="button" class="glass pad row" data-act="recap" style="text-align:start"><span><b class="plabel">הסיכום שלך ל${MONTHS[pm - 1]}</b></span>${ICON.back.replace("<svg", '<svg width="20" height="20" style="transform:scaleX(-1)"')}</button>` : ""}`;
  return gpage(`<header class="top"><div class="hello">${avatar(p, "ring")}<div><b>${hi}, ${esc(p.name)}</b><span>${esc((TRACKS[p.track] || TRACKS.g7).grade)}</span></div></div>
    <button type="button" class="round" data-act="tab" data-to="me" aria-label="ההגדרות שלי">${ICON.me}</button></header>`, [
    { html: today },
    psec("week", "השבוע", "השבוע", week, `<span class="small muted"><b class="num" style="color:var(--text)">${Math.min(wk.n, 5)}/5</b> ימים · שבוע מלא = 15 נק׳${POINTS.whole && addDays(weekStart(TODAY), 6).slice(0, 7) !== THIS_MONTH ? ` ל${MONTHS[parseYmd(addDays(weekStart(TODAY), 6)).getMonth()]}` : ""}</span>`),
    { html: factRow() },
    psec("month", "החודש", MONTHS[M - 1], month, `<span class="small muted">${st.played} ימים</span>`)
  ]) + (LIVE ? "" : `<p class="demo">תצוגה לדוגמה: ההיסטוריה עד היום היא נתוני דוגמה.</p>`);
}

/* Under her week on the home screen: where she stands against her own last week, the sisters' week, and any stars
 * that have faded on her map. */
function homeExtras(p) {
  if (SANDBOX) return "";
  const self = selfLine(p.id), sis = sisOf(), fading = knowMap(p).reduce((n, x) => n + x.fading, 0);
  return `${self ? `<p class="small">${self}</p>` : ""}
    ${sis ? `<button type="button" class="sismini" data-act="tab" data-to="board"><span class="small muted">${sisFlame(sis.streak, "sm")}רצף האחיות <b class="num" style="color:var(--text)">${sis.streak}</b></span>
      ${sis.now.map(g => { const a = AURAS[auraOf(g.p)]; return `<span class="sm1" style="--a1:${a.c[0]};--a2:${a.c[1]}">${avatar(g.p, "sm")}<span class="num small" dir="ltr">${Math.min(g.n, 5)}/5</span></span>`; }).join("")}</button>` : ""}
    ${fading ? `<button type="button" class="link" style="align-self:flex-start;min-height:0" data-act="tab" data-to="know">${fading === 1 ? "כוכב אחד דוהה במפה שלך" : `${fading} כוכבים דוהים במפה שלך`}: תשובה נכונה מדליקה מחדש</button>` : ""}`;
}
/* Her four-week path: a dot for each full week since the last token. */
const pathDots = ws => `<span class="path" role="img" aria-label="${ws.full % PATH.every} מתוך ${PATH.every} שבועות מלאים לאסימון">${Array.from({ length: PATH.every }, (_, i) => `<i class="${i < ws.full % PATH.every ? "on" : ""}"></i>`).join("")}</span>`;
/* An exam entered wrong can be taken off: hers by her, anyone's by Dad (nobody could, 2026-11-14). The script
 * learns "untest" with the version that sends api 2. */
const canEdit = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 2;
const delTest = t => canEdit() ? `<button type="button" class="x" data-act="delTest" data-p="${esc(t.p)}" data-date="${esc(t.date)}" data-subj="${esc(t.subj)}" aria-label="מחיקת המבחן">${ICON.close.replace("<svg", '<svg width="16" height="16"')}</button>` : "";
/* The map: every topic her class has reached, by subject, and how far each is to known. */
function renderKnow() {
  const p = me(), map = knowMap(p), all = map.reduce((n, x) => n + x.topics.length, 0), known = map.reduce((n, x) => n + x.known, 0);
  const left = practiceLeft(p.id), fading = map.reduce((n, x) => n + x.fading, 0);
  const cta = !canPractice() ? "" : !playedOn(p.id, TODAY) ? `<p class="small faint">אחרי חמש השאלות של היום אפשר לתרגל כאן עוד, בלי נקודות.</p>`
    : left ? `<button type="button" class="btn btn-aura wide" data-act="practice" ${waitAttr()}>${waiting() ? WAIT_TEXT : "לתרגל עכשיו"}</button>
      <p class="small faint">לא חובה. חמש שאלות ממה שעוד לא מלא, בלי נקודות לטבלה; נספר למפה וליעד המשפחתי.</p>`
    : `<p class="small faint">זה מספיק תרגול להיום. מחר יש עוד.</p>`;
  // a subject is a fold: its emblem, how much of it she knows, an exam that is near, stars that fade; its topics inside.
  // (Every subject open, the map was more than five screens long. A tap on a subject's tile above opens its fold.)
  const fold = x => { const s = subjOf(x.pool);
    return `<div class="subjbox" id="subj-${esc(x.pool)}">${pfold("know." + x.pool, `<b class="subjname">${emb(s)}${SUBJ[s]}</b><span class="pgist small muted">${x.test ? `<span class="chip warn">מבחן ${inDays(daysBetween(TODAY, x.test.date))}</span>` : ""}${x.fading ? `<span class="chip warn">${x.fading === 1 ? "כוכב דוהה" : `${x.fading} דוהים`}</span>` : ""}<span class="num" dir="ltr"><b>${x.known}</b>/${x.topics.length}</span></span>`,
      `<div class="kts">${x.topics.map(t => ktRow(t.t, t.n, t.fade, x.pool)).join("")}</div>`, false)}</div>`; };
  return gpage(ghead("מה אני יודעת", "", 46), [
    { html: `<section class="glass pad stack skybox"><canvas class="sky" role="img" aria-label="${known} נושאים שאת יודעת מתוך ${all}"></canvas>
    <div class="row"><span><b class="display num" style="font-size:34px">${known}</b> <span class="muted">מתוך ${all} נושאים</span></span></div>
    <div class="bar"><i style="width:${all ? known / all * 100 : 0}%"></i></div>
    <p class="small muted">נושא מתמלא אחרי ${KNOW} תשובות נכונות, בשלושה ימים שונים.</p>
    ${fading ? `<p class="small"><span class="chip warn">${fading === 1 ? "כוכב אחד דוהה" : `${fading} כוכבים דוהים`}</span> נושא שלא ענית עליו נכון ארבעה שבועות דוהה. תשובה נכונה אחת מדליקה אותו מחדש, והתרגול מביא אותם קודם.</p>` : ""}${cta}</section>
  <div class="embgrid">${map.map((x, i) => { const s = subjOf(x.pool); return `<button type="button" class="embtile ${x.known ? "" : "dim"}" data-act="toSubj" data-k="${esc(x.pool)}" style="animation-delay:${i * 0.05}s">${emb(s)}<span>${SUBJ[s] || ""}</span><b class="num" dir="ltr">${x.known}/${x.topics.length}</b></button>`; }).join("")}</div>` },
    psec("subj", "מקצועות", "לפי מקצוע", map.map(fold).join(""), `<span class="small muted">${map.length} מקצועות</span>`)]);
}

function renderBoard() {
  const p = me(), rk = ranking(Y, M), left = daysIn(Y, M) - D, lead = rk[0] ? rk[0].points : 0;
  const rowsHTML = rk.map(r => {
    const q = profile(r.id), pl = placeOf(rk, r.id);
    return `<li class="glass st ${r.id === p.id ? "me" : ""} ${pl === 1 ? "first" : ""}"><span class="st-pos num">${pl}</span>${avatar(q)}
      <div class="st-main"><b>${esc(q.name)}${pl === 1 && r.points ? `<span style="color:var(--gold);display:inline-flex">${ICON.crown.replace("<svg", '<svg width="18" height="18"')}</span>` : ""}</b>
        <span class="st-sub">${r.played} ימים · ${r.acc}% דיוק${lead > r.points ? ` · ${lead - r.points} מאחור` : ""}</span></div>
      <span class="st-pts num">${r.points}<small>נק׳</small></span></li>`;
  }).join("");
  const s = FAM.settings, goal = +s.goal || 250;
  const fam = everyone().reduce((t, q) => t + stats(q.id, Y, M).right, 0);
  const [ny, nm] = M === 12 ? [Y + 1, 1] : [Y, M + 1], N = pointsOf(monthKey(ny, nm));
  const rules = P => `${P.day} על יום עם משימה, ${P.right} על תשובה נכונה${P.perfect ? `, ${P.perfect} על יום מושלם (חמש מחמש)` : ""}${P.revenge ? `, ${P.revenge} על סיבוב נקמה מוצלח` : ""}`;
  const [py, pm] = prevMonth(Y, M), last = ranking(py, pm), imp = improved(py, pm);
  // what is no points on the board, and what it does instead (a revenge round grows no creature: it is in her five's round)
  const unpaid = () => { const fix = canFix() && !POINTS.lesson, pet = petOn() && fix;
    return `${!POINTS.revenge ? (fix ? "סיבוב נקמה, חיזוק ותרגול הם" : "סיבוב נקמה ותרגול הם") : "חיזוק ותרגול הם"} בלי נקודות לטבלה: הם מדליקים את המפה${pet ? (!POINTS.revenge ? ", וחיזוק ותרגול גם מגדלים את החיה" : " ומגדלים את החיה") : ""}.`; };
  const champs = last.filter(r => r.points && placeOf(last, r.id) === 1).map(r => profile(r.id));
  // a rule that changed inside the month is said on the board for a week (2026-12-17: weeks are no longer cut at the month's ends)
  const news = THIS_MONTH === "2026-12" && POINTS.whole && TODAY <= "2026-12-24" ? `<section class="glass pad stack"><b class="plabel">חדש בניקוד</b>
    <p class="small">שבוע מלא נספר שלם, בחודש שבו הוא נגמר. לכן גם הימים של 29 ו־30 בנובמבר נספרים בשבוע הראשון של דצמבר.</p></section>` : "";
  const board = `<ol class="standings">${rowsHTML}</ol>${news}
  ${N !== pointsOf(THIS_MONTH) ? `<section class="glass pad stack"><b class="plabel">מ־${nm}.${ny}</b>
    <p class="small"><b>מ־1 ב${MONTHS[nm - 1]} הניקוד משתנה:</b> ${rules(N)}. לדעת שווה יותר, ולהגיע בלי לענות נכון שווה פחות.</p></section>` : ""}
  ${champs.length ? `<section class="glass pad stack"><b class="plabel">${MONTHS[pm - 1]}</b>
    <div class="row"><span>${champs.length > 1 ? "האלופות" : "האלופה"}: <b>${champs.map(c => esc(c.name)).join(" ו")}</b></span>${imp ? `<span>השתפרה הכי הרבה: <b>${esc(profile(imp.id).name)}</b> <span class="muted">(+${imp.gain}% דיוק)</span></span>` : ""}</div></section>` : ""}
  <details class="glass pad how"><summary>איך סופרים נקודות <span class="muted">+</span></summary>
    <ul><li>${POINTS.day} על כל יום עם משימה</li><li>${POINTS.right} על כל תשובה נכונה</li>${POINTS.perfect ? `<li>${POINTS.perfect} על יום מושלם, חמש מחמש</li>` : ""}${POINTS.revenge ? `<li>${POINTS.revenge} על סיבוב נקמה מוצלח</li>` : ""}${canFix() && POINTS.lesson ? `<li>${POINTS.lesson} על חיזוק שהושלם (דוגמה פתורה ושלוש שאלות בנושא שעוד לא יושב)</li>` : ""}${canPage() ? `<li>${POINTS.page} על דף מהמחברת שצילמת ונהפך לשאלות, עד ${PAGE.week} בשבוע</li>` : ""}<li>${POINTS.week} על שבוע עם ${POINTS.weekDays} ימי משימה${POINTS.whole ? ", בחודש שבו השבוע נגמר" : ""}</li>
    <li>רק התשובה הראשונה נספרת. מה שפספסת חוזר בסוף הסבב עד שהוא נכון, בלי נקודות.</li>${POINTS.perfect ? `
    <li>הכי שווה לדעת בפעם הראשונה: יום מושלם שווה ${POINTS.day + 5 * POINTS.right + POINTS.perfect}, ויום של ארבע מחמש${POINTS.revenge ? ` עם סיבוב נקמה מוצלח ${POINTS.day + 4 * POINTS.right + POINTS.revenge}` : ` ${POINTS.day + 4 * POINTS.right}`}.</li>` : ""}${!POINTS.revenge || (canFix() && !POINTS.lesson) ? `
    <li>${unpaid()}</li>` : ""}
    <li>כל אחת עונה ברמה של הכיתה שלה, אז הניקוד הוגן בין ז׳ לי׳.</li>${s.improvedReward ? `<li>מי שמשתפרת הכי הרבה בדיוק לעומת החודש הקודם: ${esc(s.improvedReward)}.</li>` : ""}</ul></details>`;
  const together = `${SANDBOX ? "" : sisCard(true)}
  <section class="glass pad stack"><div class="row"><b class="plabel">היעד המשפחתי</b><span class="num small" dir="ltr"><b>${fam}</b> / ${goal}</span></div>
    <div class="bar"><i style="width:${Math.min(100, fam / goal * 100)}%"></i></div>
    <p class="small muted">${goal} תשובות נכונות של שלושתכן יחד החודש${canPractice() ? ", גם בתרגול" : ""}: ${esc(s.goalReward || "")}.</p></section>`;
  return gpage(ghead(MONTHS[M - 1], left > 0 ? `עוד ${left} ימים. ב־1 לחודש המובילה מקבלת אסימון והכול מתאפס.` : "היום האחרון. מחר מתחילים מאפס.", 58), [
    psec("board", "הטבלה", "הטבלה", board),
    psec("girls", "ביחד", "ביחד", together),
    psec("self", "מול עצמך", "מול עצמך", SANDBOX ? "" : selfCard(true))]);
}

function renderVault() {
  const p = me(), n = +FAM.tokens[p.id] || 0, s = FAM.settings, val = +s.tokenValue || 100, ws = weeksOf(p.id);
  const coins = Array.from({ length: Math.max(10, n) }, (_, i) => i < n
    ? `<span class="coin pic" style="animation-delay:${i * 0.06}s">${pic("coin-s.webp")}${ICON.star.replace("<svg", '<svg fill="currentColor"')}</span>`
    : `<span class="coin empty num">${i + 1}</span>`).join("");
  const tier = (k, label, text) => `<div class="glass tier ${n >= k ? "reached" : ""}"><span class="n num">${k}</span>
    <div><b>${esc(text)}</b><div class="small muted">${label}</div></div><span class="small ${n >= k ? "" : "muted"}" style="${n >= k ? "color:var(--gold)" : ""}">${n >= k ? "פתוח" : `עוד ${k - n}`}</span></div>`;
  const mine = `<section class="glass pad"><div class="coins">${coins}</div></section>
  <button type="button" class="btn btn-aura wide" data-act="redeem" ${n ? "" : "disabled"}>לפדות אסימון ב־${val} ₪</button>`;
  const how = `<section class="glass pad stack"><div class="row"><b class="plabel">שבועות מלאים</b>${pathDots(ws)}</div>
    <p class="small muted">כל ${PATH.every} שבועות מלאים (חמישה ימים עם משימה בשבוע) שווים אסימון, גם אם הם לא ברצף. יש לך ${ws.full % PATH.every} מתוך ${PATH.every}.</p></section>
  ${canProve() ? `<section class="glass pad stack"><div class="row"><b class="plabel">מבחנים מעל ${EXAMTOK.min}</b>${examDots(p.id)}</div>
    <p class="small muted">כל ${EXAMTOK.n} מבחנים עם ציון מעל ${EXAMTOK.min} שווים אסימון. מזינים את הציון אחרי המבחן, מצרפים צילום של המבחן הבדוק, ואבא מאשר. יש לך ${examCount(p.id) % EXAMTOK.n} מתוך ${EXAMTOK.n}.</p>
    <button type="button" class="link" style="align-self:flex-start;min-height:0" data-act="tab" data-to="share">למבחנים שלך</button></section>` : ""}
  <p class="small muted">אלופת החודש מקבלת אסימון ב־1 לחודש הבא, וכל אחת מקבלת אחד על כל ${PATH.every} שבועות מלאים${canProve() ? ` ועל כל ${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}` : ""}.</p>`;
  const prizes = `${tier(1, "אפשר לפדות כל אסימון מתי שרוצים", `${val} ₪`)}
  ${tier(5, "חמישה אסימונים שמורים", s.prize5 || "פרס גדול (אבא עוד מחליט)")}
  <section class="glass bcard ${n >= 10 ? "open" : "locked"}"><div class="bcard-fig pic" aria-hidden="true"><div class="bcard-in pic">${pic("card.webp")}<i class="sheen" style="-webkit-mask-image:url('${ART}card.webp');mask-image:url('${ART}card.webp')"></i></div></div>
    <div class="tier ${n >= 10 ? "reached" : ""}"><span class="n num">10</span><div><span class="eyebrow" style="color:var(--gold)">Black card</span><br><b>${esc(s.prize10 || "פרס ענק (אבא עוד מחליט)")}</b><div class="small muted">עשרה אסימונים שמורים</div></div>
      <span class="small ${n >= 10 ? "" : "muted"}" style="${n >= 10 ? "color:var(--gold)" : ""}">${n >= 10 ? "פתוח" : `עוד ${10 - n}`}</span></div></section>`;
  return gpage(ghead(`${n} <span class="muted" style="font-size:24px">אסימונים</span>`, "", 58), [
    psec("coin", "שלך", "האסימונים שלך", mine),
    psec("prize", "פרסים", "מה הם שווים", prizes),
    psec("path", "איך מקבלים", "איך מקבלים אסימון", how)]);
}

/* Which way her new questions lean in math and English, in words, or "" when they come in the pool's own order. */
function levelLine(p, her) {
  const t = TRACKS[p.track] || TRACKS.g7, bits = [];
  [t.math, t.eng].forEach(pool => { const b = bandOf(p, pool, TODAY); if (b) bits.push(`${SUBJ[subjOf(pool)]}: ${b > 0 ? "קשות יותר" : "קלות יותר"}`); });
  if (!bits.length) return "";
  return her ? `<p class="small"><span class="muted">רמת השאלות החדשות שלך:</span> ${bits.join(" · ")}. <span class="faint">היא עולה כשאת עונה נכון על תשע מכל עשר בשבועיים האחרונים, ויורדת כשזה שש מכל עשר או פחות.</span></p>`
    : `<p class="small"><span class="muted">רמת השאלות החדשות:</span> ${bits.join(" · ")} <span class="faint">(לפי הדיוק שלה בשבועיים האחרונים)</span></p>`;
}
/* Her accuracy by subject this month. With her profile (Dad's view), the subjects of her class that have no answer
 * yet are named under the bars: a subject with no bar looked as if it were missing from her list (Avsha, 2026-11-26). */
function subjectBars(st, prof) {
  const bars = Object.entries(st.bySubj).sort((a, b) => b[1][1] - a[1][1]).map(([s, [ok, t]]) => {
    const v = Math.round(ok / t * 100);
    return `<div class="sbar"><span>${emb(s)}${SUBJ[s] || s}</span><span class="bar"><i style="width:${v}%"></i></span><span class="num muted">${v}%</span></div>`;
  }).join("") || `<p class="small muted">עוד אין תשובות החודש.</p>`;
  const none = prof && Object.keys(st.bySubj).length ? subjectsOf(prof).filter(s => !st.bySubj[s] && asks(prof, poolFor(prof, s))).map(s => SUBJ[s] || s) : [];   // not a subject on hold
  return bars + (none.length ? `<p class="small faint">עוד בלי שאלות החודש: ${none.join(", ")}. מקצוע אחד ביום מתחלף ביניהם.</p>` : "");
}
function renderMe() {
  const p = me(), st = stats(p.id, Y, M), cur = auraOf(p);
  const sw = Object.entries(AURAS).map(([k, a]) => `<button type="button" class="sw" data-act="aura" data-k="${k}" aria-pressed="${k === cur}">
    <i style="background:radial-gradient(circle at 30% 30%,${a.c[2]},${a.c[0]} 45%,${a.c[1]})"></i>${a.name}</button>`).join("");
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  const others = LIVE || SANDBOX ? "" : `<section class="glass pad stack"><b class="plabel">תצוגה לדוגמה</b><p class="small muted">בתצוגה לדוגמה אפשר לעבור בין הבנות ולראות את המסך של אבא.</p>
    <div class="chips">${FAM.profiles.map(q => `<button type="button" class="chip" data-act="become" data-id="${q.id}">${esc(q.name)}</button>`).join("")}
    <button type="button" class="chip" data-act="parent">${ICON.lock.replace("<svg", '<svg width="14" height="14"')} אבא</button></div></section>`;
  const weeks = overTime(p, false, true);
  const look = `${pieceOf(p) ? `<section class="glass pad mypiece"><div class="pieceglow">${pieceCv(p, "lg", 'data-drag="1" data-in="1" data-turn="0.08"')}</div>
    <div class="stack"><b class="plabel">הפסלון שלך</b><b>${PIECE_HE[pieceOf(p)]}</b><p class="small muted">הוא מופיע ביום טוב, וכשאת זוכה. אפשר לסובב אותו באצבע.</p></div></section>` : ""}
  <section class="glass pad stack"><b class="plabel">הצבעים שלך</b><div class="swatches">${sw}</div></section>`;
  const dad = `<section class="glass pad stack"><div class="row"><b class="plabel">החודש</b><span class="small muted">${st.played} ימים · ${st.acc}% דיוק</span></div>
    ${subjectBars(st)}
    ${st.weak.length ? `<p class="small"><span class="muted">כדאי לחזק:</span> ${st.weak.map(esc).join(", ")}</p>` : ""}
    ${levelLine(p, true)}
    <p class="small faint">אבא רואה את זה, אילו שאלות קיבלת, במה טעית${canMock() ? " ומה ענית, אם נעזרת ב־50:50, את החזרות הגנרליות" : ""}, כמה זמן לקח לך לענות, את השבועות שלך, את הציונים שהזנת${petOn() ? ", את מה שצילמת מהכיתה ואת החיה שלך" : " ואת מה שצילמת מהכיתה"}${canTele() ? ", ואם האפליקציה איטית או נתקעת בטלפון שלך" : ""}. לא יותר.</p></section>`;
  const time = `<section class="glass pad stack"><div class="row"><b class="plabel">הדיוק שלך לפי שבוע</b></div>
    ${trendChart([p])}${weeks ? pmore("me.weeks", "השבועות במספרים", weeks) : ""}
    <p class="small faint">המבחנים והציונים שלך נמצאים בלשונית ״כיתה״.</p></section>
  <button type="button" class="glass pad row" data-act="recap" style="text-align:start"><span>הסיכום של ${MONTHS[prevMonth(Y, M)[1] - 1]}</span>${ICON.back.replace("<svg", '<svg width="18" height="18" style="transform:scaleX(-1)"')}</button>`;
  const set = `<section class="glass pad">
    <div class="toggle" style="border-top:0"><span>צלילים</span><button type="button" class="switch" role="switch" aria-checked="${L.sound}" data-act="toggle" data-k="sound" aria-label="צלילים"></button></div>
    <div class="toggle"><span>רטט <span class="small faint">(באנדרואיד)</span></span><button type="button" class="switch" role="switch" aria-checked="${L.haptics}" data-act="toggle" data-k="haptics" aria-label="רטט"></button></div>
  </section>
  ${!standalone && ios ? `<section class="glass pad stack"><b class="plabel">מסך הבית</b><p class="small muted">באייפון: כפתור השיתוף בספארי ואז ״הוספה למסך הבית״. ככה זה נפתח כמו אפליקציה.</p></section>` : ""}
  ${!standalone && deferredInstall ? `<button type="button" class="btn btn-ghost wide" data-act="install">להוסיף למסך הבית</button>` : ""}
  ${others}
  ${LIVE && !SANDBOX ? `<button type="button" class="link" style="align-self:center" data-act="forget">זה לא הטלפון שלי</button>` : ""}`;
  return gpage(`<header class="top"><button type="button" class="round" data-act="tab" data-to="home" aria-label="חזרה">${ICON.back}</button><span class="eyebrow">Me</span><span style="width:44px"></span></header>
  <section class="stack" style="align-items:center;text-align:center">
    <button type="button" data-act="photo" aria-label="החלפת תמונה">${avatar(p, "lg ring")}</button>
    <h1 class="display" style="font-size:44px">${esc(p.name)}</h1>
    <button type="button" class="link" data-act="photo">${L.avatars[p.id] ? "להחליף תמונה" : "להוסיף תמונה או ציור שלך"}</button>
    ${canShare() ? `<p class="small faint" style="margin-top:-8px">האחיות שלך ואבא רואים את התמונה ואת הצבעים שלך.${L.avatars[p.id] ? ` <button type="button" class="link" style="min-height:0;font-size:13px" data-act="photoOff">להסיר את התמונה</button>` : ""}</p>` : ""}
    <input type="file" id="photoFile" accept="image/*" hidden></section>`, [
    psec("look", "המראה", "המראה שלך", look),
    psec("dad", "אבא רואה", "מה אבא רואה", dad),
    psec("time", "לאורך זמן", "לאורך זמן", time),
    psec("set", "הגדרות", "הגדרות", set)]);
}

/* ---------- Dad's screen ---------- */
function renderParent() {
  if (!parentOK) {
    const dots = [0, 1, 2, 3].map(i => `<i class="${i < pin.length ? "on" : ""}"></i>`).join("");
    const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button type="button" data-act="pin" data-k="${k}">${k}</button>`).join("");
    return `<header class="top"><button type="button" class="round" data-act="leaveParent" aria-label="חזרה">${ICON.back}</button><span class="eyebrow">Parent</span><span style="width:44px"></span></header>
    <div class="pin"><span class="round" style="width:64px;height:64px">${ICON.lock}</span><p>הקוד של אבא</p><div class="pin-dots" id="pinDots">${dots}</div>
      <div class="keypad" dir="ltr">${keys}<span></span><button type="button" data-act="pin" data-k="0">0</button><button type="button" data-act="pin" data-k="del" aria-label="מחיקה">⌫</button></div>
      ${LIVE ? "" : `<p class="small faint">בתצוגה לדוגמה הקוד הוא 1234</p>`}</div>`;
  }
  const tabs = [["today", "היום"], ["month", "החודש"], ["life", "מכל הזמנים"]].concat(DESK ? [["track", "מעקב"]] : [], [["settings", "הגדרות"]]);
  if (!tabs.some(t => t[0] === ptab)) ptab = "today";   // the PC's own tab, in a window made narrow
  const secs = { today: parentToday, month: parentMonth, life: parentLife, track: parentTrack, settings: parentSettings }[ptab]().filter(Boolean);
  const named = secs.filter(x => x.id);
  if (DESK) return deskParent(tabs, secs, named);
  return `
  <header class="top"><button type="button" class="round" data-act="leaveParent" aria-label="יציאה">${ICON.back}</button><span class="eyebrow">Parent</span><span style="width:44px"></span></header>
  <h1 class="display" style="font-size:36px">${D} ${MONTHS[M - 1]}, יום ${DAYS_FULL[new Date(Y, M - 1, D).getDay()]}</h1>
  <nav class="pnav"><div class="ptabs" role="tablist">${tabs.map(([k, t]) => `<button type="button" role="tab" data-act="ptab" data-k="${k}" aria-selected="${k === ptab}">${t}</button>`).join("")}</div>
    ${named.length > 2 ? `<div class="pjump">${named.map(x => `<button type="button" data-act="pjump" data-to="ps-${x.id}"${x.n ? ' class="has"' : ""}>${PICON[x.id] || ""}<span>${x.name}</span>${x.n ? `<b class="num">${x.n}</b>` : ""}</button>`).join("")}</div>` : ""}</nav>
  ${secs.map(psecHTML).join("")}`;
}

/* ---------- Dad's screen in a PC window (Avsha, 2026-12-16) ----------
 * His words, of a read-only page first made for his PC: "I'd like this app to have the same options/features like the
 * parent phone app and then some. it's easier and more useful for me to review everything on this pc than on the
 * phone, which the email provides to some degree but not interactively. I only use my phone when necessary". So it is
 * this screen itself, opened on the PC from the family's link and installed from the browser as an app: every tab,
 * button and write is the phone's, by the same code, and nothing is written a second time. In a window 1000 px wide or
 * more (DESK) the tabs stand in a rail at the side with the tab's sections under them, the sections lie in two columns
 * (DESK_SIDE names the second column's, DESK_WIDE the ones that take the whole width), and each girl's fold is open,
 * the three side by side. One tab is the PC's alone, "מעקב" (parentTrack): eight weeks day by day for the three, any
 * day's questions as each answered them, and the new questions left in each subject. A window left open reads the
 * Sheet again when he comes back to it, every five minutes at most (deskSync), and by the round button at the rail's
 * foot. Under 1000 px it is the phone's screen, to the letter. */
const DESK_MQ = window.matchMedia("(min-width:1000px)");
let DESK = false, DDAY = "", DSYNC = Date.now(), DSYNC_BUSY = false;
const DESK_SIDE = { exams: 1, pass: 1, pets: 1, more: 1, streak: 1, all: 1, coin: 1, pause: 1, lab: 1, sys: 1 }, DESK_WIDE = { call: 1, girls: 1, days: 1, stock: 1, phones: 1 };
const DICON = {
  today: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'), month: I('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>'),
  life: I('<path d="M4 16.5l5-5 3.5 3L20 7"/><path d="M15.5 7H20v4.5"/>'), track: I('<path d="M4 6.5h16M4 12h16M4 17.5h16"/><path d="M8 4.6v3.8M15 10.1v3.8M10.5 15.6v3.8"/>'),
  settings: I('<path d="M5 7h7M16.5 7H19M5 12h2M11.5 12H19M5 17h8M17.5 17H19"/><circle cx="14.2" cy="7" r="2.1"/><circle cx="9.2" cy="12" r="2.1"/><circle cx="15.2" cy="17" r="2.1"/>'),
  sync: I('<path d="M19.5 12a7.5 7.5 0 1 1-2.3-5.4"/><path d="M19.6 4.4v4.3h-4.3"/>'),
  prev: I('<path d="M9 5l7 7-7 7"/>'), next: I('<path d="M15 5l-7 7 7 7"/>'),
  install: I('<path d="M12 4v10.5M7.8 10.6l4.2 4.2 4.2-4.2"/><path d="M5 19.5h14"/>')
};
/* what waits for his word: the marks, the grades to confirm, the notebook pages */
function waitsN() {
  const marks = canFlag() ? marksWaiting().slice(0, 20).length : 0, grades = canProve() ? pastExams().filter(e => waitsYes(e) && profile(e.p)).length : 0;
  const pgs = canPage() ? pages().filter(x => !x.st && profile(x.p)).length : 0;
  return { marks, grades, pgs, n: marks + grades + pgs };
}
function deskParent(tabs, secs, named) {
  const top = [], a = [], b = [], end = []; let seen = false;
  secs.forEach(x => { if (!x.id) (seen ? b : top).push(x); else if (DESK_WIDE[x.id]) (seen ? end : top).push(x); else { seen = true; (DESK_SIDE[x.id] ? b : a).push(x); } });
  const wn = waitsN().n, at = new Date(DSYNC), col = l => l.map(psecHTML).join("");
  return `<aside class="drail">
    <div class="dbrand"><span class="eyebrow">Aura · Parent</span><h1 class="display">${D} ${MONTHS[M - 1]}</h1><span class="small muted">יום ${DAYS_FULL[new Date(Y, M - 1, D).getDay()]}</span></div>
    <nav class="dtabs" role="tablist" aria-label="לשוניות">${tabs.map(([k, t]) => `<button type="button" role="tab" data-act="ptab" data-k="${k}" aria-selected="${k === ptab}">${DICON[k] || ""}<span>${t}</span>${k === "today" && wn ? `<b class="num" aria-label="מחכים לך ${wn}">${wn}</b>` : ""}</button>`).join("")}</nav>
    ${named.length > 1 ? `<nav class="pjump" aria-label="חלקי המסך">${named.map(x => `<button type="button" data-act="pjump" data-to="ps-${x.id}"${x.n ? ' class="has"' : ""}>${PICON[x.id] || ""}<span>${x.name}</span>${x.n ? `<b class="num">${x.n}</b>` : ""}</button>`).join("")}</nav>` : ""}
    <div class="dfoot">${LIVE ? `<button type="button" class="round${DSYNC_BUSY ? " busy" : ""}" data-act="dsync" aria-label="קריאה מחדש מהגיליון" title="קריאה מחדש מהגיליון">${DICON.sync}</button><span class="small faint num" title="נקרא מהגיליון" dir="ltr">${pad2(at.getHours())}:${pad2(at.getMinutes())}</span>` : "<span></span>"}
      ${deferredInstall && !(window.matchMedia && matchMedia("(display-mode: standalone)").matches) ? `<button type="button" class="round" data-act="install" aria-label="להתקין כאפליקציה במחשב" title="להתקין כאפליקציה במחשב">${DICON.install}</button>` : ""}
      <button type="button" class="round" data-act="leaveParent" aria-label="נעילה ויציאה" title="נעילה ויציאה">${ICON.lock}</button></div>
  </aside>
  <div class="dmain">${col(top)}${a.length || b.length ? `<div class="dcols${a.length && b.length ? "" : " one"}">${a.length ? `<div class="dcol">${col(a)}</div>` : ""}${b.length ? `<div class="dcol">${col(b)}</div>` : ""}</div>` : ""}${col(end)}</div>`;
}
function deskSync(force) {
  if (!LIVE || !BOOTED || !DESK || DSYNC_BUSY || document.hidden || (!force && Date.now() - DSYNC < 5 * 60000)) return;
  DSYNC_BUSY = true;
  const btn = $("[data-act=dsync]", app); if (btn) btn.classList.add("busy");
  sync().catch(() => false).then(() => { DSYNC = Date.now(); DSYNC_BUSY = false; repaint(); const b2 = $("[data-act=dsync]", app); if (b2) b2.classList.remove("busy"); });
}
setInterval(() => {   // a window left open over midnight starts the new day by itself; nothing brings a PC's window "back to the front"
  if (DESK && ymd(new Date()) !== TODAY && !layer.innerHTML && !$("input:focus, textarea:focus", app)) return location.reload();
  deskSync(false);
}, 60000);
/* a PC has a keyboard: his PIN can be typed, Backspace takes a digit back (the pad's own buttons do the work) */
document.addEventListener("keydown", e => {
  if (view !== "parent" || parentOK || layer.innerHTML || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = /^[0-9]$/.test(e.key) ? e.key : e.key === "Backspace" ? "del" : "", b = k && $(`.keypad [data-act=pin][data-k="${k}"]`, app);
  if (b) { e.preventDefault(); b.click(); }
});
document.addEventListener("visibilitychange", () => deskSync(false));
window.addEventListener("focus", () => deskSync(false));
DESK_MQ.addEventListener("change", () => { if (view === "parent" && parentOK && !layer.innerHTML) { const y = window.scrollY; show("parent", true); window.scrollTo(0, y); } });

/* the PC's own tab. A day is a cell in her colour, fuller the more of her five were right; a tap on any cell shows what
 * each of the three was asked that day and how she answered. Eight weeks at most, from the first week the phone holds
 * rows of (a week before them would show three girls who did not play); a week's date stands over its Sunday, its
 * first cell on the right; a day's tip has the hour of her five (Avsha, 2026-12-18; every day's from the script of
 * api 18, until then yesterday's and today's). */
const TRACK_WEEKS = 8;
function dayRow(r) {
  const q = QIDX[r.q], kind = r.r === 1 ? "נקמה" : r.r === 2 ? "תרגול" : r.r === 3 ? "חיזוק" : r.r === 4 ? "חזרה גנרלית" : "";
  return `<div class="rv mq"><span class="mk ${r.ok ? "ok" : "no"}">${r.ok ? "✓" : "✗"}</span><span class="t"><b>${SUBJ[subjOf(r.pool)] || ""} · ${esc(q ? q.topic : r.t)}</b>${kind ? ` <span class="chip">${kind}</span>` : ""}${+r.s > 0 ? ` <span class="small faint">${secText(+r.s)}</span>` : ""}${r.f ? ` <span class="chip warn dflag" role="img" aria-label="סימנה: עוד לא למדנו" title="סימנה: עוד לא למדנו">${ICON.flag}</span>` : ""}
    ${q ? `<br><span class="muted" ${q.ltr ? 'dir="ltr"' : ""}>${fmt(q.q)}</span>${herAns(r)}${r.ok ? "" : `<br><span class="good-t">✓ <span dir="${optDir(q.options[0])}">${fmt(q.options[0])}</span></span>`}` : ""}</span></div>`;
}
/* the new questions she has left in each subject, and for how many days of play: the questions of her share of the pool
 * (shareOf) that her class has reached (studied) and that neither she nor a girl of her class has met, at two a day for
 * math and English and by the subject's weight for the fifth. An estimate: an exam's week and the weakest-topic
 * question draw otherwise. */
function stockOf(p) {
  const tr = TRACKS[p.track] || TRACKS.g7, all = rows();
  const others = tr.other.filter(([pool]) => asks(p, pool)), sum = others.reduce((s, o) => s + weightOn(o, TODAY), 0) || 1, mix = mixOf(p, TODAY);
  return [[tr.math, mix ? 3 : 2], [tr.eng, mix ? 1 : 2]].concat(others.map(o => [o[0], weightOn(o, TODAY) / sum])).filter(([pool]) => asks(p, pool)).map(([pool, rate]) => {
    const ids = new Set(sharers(p, pool).map(x => x.id)), met = new Set(all.filter(r => r.pool === pool && ids.has(r.p)).map(r => r.q));
    const mine = shareOf(p, pool).filter(q => studied(p, q)), left = mine.filter(q => !met.has(q.id)).length;
    return { pool, left, of: mine.length, days: Math.floor(left / rate) };
  }).sort((x, y) => x.days - y.days);
}
function parentTrack() {
  const ps = FAM.profiles, all = rows(), first = all.reduce((m, r) => !m || r.d < m ? r.d : m, "");
  let s0 = addDays(weekStart(TODAY), -7 * (TRACK_WEEKS - 1));
  if (first && weekStart(first) > s0) s0 = weekStart(first);
  if (!DDAY || DDAY > TODAY || DDAY < s0) DDAY = TODAY;
  const by = {};
  all.forEach(r => { if (r.d < s0) return; const e = (by[r.p + "|" + r.d] = by[r.p + "|" + r.d] || { reg: 0, ok: 0, all: [], at: "", any: "" }); e.all.push(r);
    if (r.w) { if (!r.r && !e.at) e.at = r.w; if (!e.any || r.w < e.any) e.any = r.w; }
    if (!r.r) { e.reg++; if (r.ok) e.ok++; } });
  const nw = daysBetween(s0, weekStart(TODAY)) / 7 + 1;
  const weeks = Array.from({ length: nw }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(s0, w * 7 + i)));
  const dm = d => `${+d.slice(8)}.${+d.slice(5, 7)}`, hourOf = e => e ? e.at || e.any : "";
  const cell = (p, d) => { if (d > TODAY) return `<i class="dc off"></i>`;
    const e = by[p.id + "|" + d], full = e && e.reg >= 5, part = e && !full && e.all.length, h = hourOf(e);
    const say = `${dm(d)} · ${full ? `${e.ok} מתוך 5` : part ? "יום חלקי" : "לא שיחקה"}${h ? ` · ${h}` : ""}`;
    return `<button type="button" class="dc${full ? " p" : part ? " part" : ""}${d === DDAY ? " on" : ""}${d === TODAY ? " now" : ""}" ${full ? `style="--o:${[0.2, 0.26, 0.36, 0.5, 0.7, 1][e.ok]}" ` : ""}data-act="dday" data-d="${d}" aria-label="${esc(p.name)}, ${say}" title="${say}"></button>`; };
  const line = `<section class="glass pad stack"><div class="dline" style="--wk:${nw}">
    <div class="dl-row dl-head"><span></span>${weeks.map(w => `<span class="small faint num">${dm(w[0])}</span>`).join("")}</div>
    ${ps.map(p => `<div class="dl-row" style="--a1:${AURAS[auraOf(p)].c[0]}">${nameCell(p)}${weeks.map(w => `<span class="dl-wk">${w.map(d => cell(p, d)).join("")}</span>`).join("")}</div>`).join("")}</div></section>`;
  const dd = parseYmd(DDAY), head = `<div class="ddhead"><button type="button" class="round" data-act="dstep" data-n="-1" aria-label="היום הקודם"${DDAY <= s0 ? " disabled" : ""}>${DICON.prev}</button>
    <h3 class="display">יום ${DAYS_FULL[dd.getDay()]}, ${dd.getDate()} ${MONTHS[dd.getMonth()]}</h3>
    <button type="button" class="round" data-act="dstep" data-n="1" aria-label="היום הבא"${DDAY >= TODAY ? " disabled" : ""}>${DICON.next}</button></div>`;
  const day = `<div class="d3">${ps.map(p => { const e = by[p.id + "|" + DDAY], rs = e ? e.all.slice().sort((x, y) => (x.r | 0) - (y.r | 0)) : [];
    const secs = rs.filter(r => !r.r).map(r => +r.s).filter(x => x > 0), full = e && e.reg >= 5, h = hourOf(e);
    const gist = full ? `<span class="num" dir="ltr"><b>${e.ok}</b><span class="faint">/5</span></span>${h ? `<span class="small muted num" dir="ltr">${h}</span>` : ""}${secs.length ? `<span class="small muted">${secText(median(secs))}</span>` : ""}${fastOnes(rs.filter(r => !r.r)) >= RUSH.n ? `<span class="chip bad">מהר מדי</span>` : ""}` : `<span class="small ${rs.length ? "muted" : "bad-t"}">${rs.length ? "יום חלקי" : "לא שיחקה"}</span>`;
    return `<section class="glass pad stack dgirl" style="--a1:${AURAS[auraOf(p)].c[0]}"><div class="row"><span class="nm">${dot(p)}<b>${esc(p.name)}</b></span><span class="pgist">${gist}</span></div>${rs.map(dayRow).join("")}</section>`; }).join("")}</div>`;
  const stock = `<div class="d3">${ps.map(p => `<section class="glass pad stack dgirl" style="--a1:${AURAS[auraOf(p)].c[0]}"><div class="row"><span class="nm">${dot(p)}<b>${esc(p.name)}</b></span></div>
    ${stockOf(p).map(x => { const s = subjOf(x.pool), k = x.days < 7 ? " bad" : x.days < 14 ? " warn" : "";
      return `<div class="dsrow" title="${x.left} שאלות חדשות מתוך ${x.of}"><span class="nm">${emb(s)}${SUBJ[s]}</span><i class="dbar"><i style="width:${x.of ? Math.round(x.left / x.of * 100) : 0}%"></i></i><span class="chip${k} num">${x.days > 60 ? "60+" : x.days} ימים</span></div>`; }).join("")}</section>`).join("")}</div>`;
  return [
    psec("days", "יום אחר יום", "יום אחר יום", line + head + day),
    psec("stock", "שאלות חדשות", "שאלות חדשות שנשארו", stock, `<span class="small muted">ימי משחק עד שהשאלות חוזרות</span>`),
    psec("phones", "טלפונים", "הטלפונים", canPhones() ? `<section class="glass pad">${phonesBox()}</section>` : "")];
}

/* ---------- Dad's screen, laid out to be found in (Avsha, 2026-12-01) ----------
 * "although we have tabs, the scrolling down in some is very long and I find it hard to distinguish between the
 * sections at a glance, can you find ways to make the presentation more pleasant, clearer, easier to navigate". On the
 * family's rows his Today was 4.3 screens long (the exams' table alone more than one) and Settings 2.9, and every
 * section was the same glass card under a small grey English label. Now:
 *  - a tab is a list of sections (psec): each a title on open ground, an icon and its Hebrew name in the display face,
 *    with its cards under it. A section with nothing in it is not drawn;
 *  - the tabs, and under them a row of the tab's sections (a tap goes to one; the one in view is lit), stay at the top
 *    of the screen while it scrolls;
 *  - what waits for his word is the first section of Today and the only warm colour on the screen;
 *  - what is long starts folded, its gist on the fold (pfold; pmore inside a card), and a fold is as he last left it
 *    on this phone (L.pfold). A fold given "always" is open whatever he did: a fault he must see. */
const PCHEV = I('<path d="M6 9.5l6 6 6-6"/>', 'width="18" height="18"');
const PICON = {
  call: I('<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z"/><path d="M10 20.5a2.1 2.1 0 0 0 4 0"/>'),
  today: I('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  ask: I('<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.9"/><path d="M12 16.6v.1" stroke-width="2.4"/>'),
  exams: ICON.cal,
  more: I('<path d="M5.5 12h.1M12 12h.1M18.5 12h.1" stroke-width="2.8"/>'),
  pets: I('<path d="M12 19.5s-7-4.2-7-9.3A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.2c0 5.1-7 9.3-7 9.3z"/>'),
  board: ICON.board, streak: ICON.flame, pause: ICON.flame,
  girls: I('<circle cx="8.5" cy="9" r="2.6"/><circle cx="16" cy="10" r="2.2"/><path d="M3.5 18.5c.7-2.8 2.6-4.3 5-4.3s4.3 1.5 5 4.3"/><path d="M14.5 14.6c.5-.2 1-.3 1.5-.3 2 0 3.6 1.3 4.3 3.7"/>'),
  time: I('<path d="M4 16.5l5-5 3.5 3L20 7"/><path d="M15.5 7H20v4.5"/>'),
  all: I('<path d="M5 7h14M5 12h14M5 17h9"/>'),
  coin: ICON.vault,
  goal: I('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><path d="M12 12h.1" stroke-width="2.8"/>'),
  gift: I('<path d="M4 8h16v3.5H4z"/><path d="M5.5 11.5V20h13v-8.5M12 8v12"/><path d="M12 8c-1.2-3-4.6-3.2-4.6-1.1C7.4 8.3 9.8 8 12 8zm0 0c1.2-3 4.6-3.2 4.6-1.1C16.6 8.3 14.2 8 12 8z"/>'),
  lab: I('<path d="M9.5 4h5M10.5 4v5.5L5.6 17.8A1.5 1.5 0 0 0 6.9 20h10.2a1.5 1.5 0 0 0 1.3-2.2L13.5 9.5V4"/><path d="M8 15h8"/>'),
  pass: ICON.cam,
  phones: I('<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M11 17.8h2"/>'),
  sys: I('<path d="M3.5 12h4l2-5 4 10 2-5h5"/>')
};
/* The date at the top is the day, the month and the weekday, "1 דצמבר, יום שלישי", at 36 px (Avsha, 2026-12-01: "the month
 * and day at the top of the screen should be a bit smaller and structured as: 1 דצמבר, יום שלישי"; it was the month and
 * "day 1" at 46, with the date again in figures in the small label over it). */
const psec = (id, name, title, html, aside, n) => html ? { id, name, title, html, aside: aside || "", n: n || 0 } : null;
const psecHTML = x => !x.id ? x.html || "" : `<section class="psec${x.id === "call" ? " call" : ""}" id="ps-${x.id}"><div class="ptitle"><span class="pico">${PICON[x.id] || ""}</span><h2 class="display">${x.title}</h2>${x.aside ? `<span class="paside">${x.aside}</span>` : ""}</div>${x.html}</section>`;
function pfold(key, sum, body, open, cls, style) {
  const kept = (L.pfold || {})[key], always = open === "always", isOpen = always ? true : kept == null ? !!open || (DESK && /\bgirl\b/.test(cls || "")) : kept;
  return `<details class="glass pfold${cls ? " " + cls : ""}"${always ? "" : ` data-fold="${esc(key)}"`}${style ? ` style="${style}"` : ""}${isOpen ? " open" : ""}><summary>${sum}<span class="pchev">${PCHEV}</span></summary><div class="pfold-in stack">${body}</div></details>`;
}
const pmore = (key, label, body) => `<details class="pmore" data-fold="${esc(key)}"${(L.pfold || {})[key] ? " open" : ""}><summary><span>${label}</span><span class="pchev">${PCHEV}</span></summary><div class="stack">${body}</div></details>`;
document.addEventListener("toggle", e => { const d = e.target; if (d && d.dataset && d.dataset.fold) { L.pfold = L.pfold || {}; L.pfold[d.dataset.fold] = d.open; save(); } }, true);
/* the section in view is lit in the row of sections, and that row is moved so that its button shows */
let PSPY = 0;
function pspy() {
  const jump = $(".pjump", app), nav = $(".pnav", app);
  if (!nav && !DESK) return;
  if (nav) nav.classList.toggle("stuck", nav.getBoundingClientRect().top <= 0.5 && window.scrollY > 4);
  if (!jump) return;
  const line = nav ? nav.getBoundingClientRect().bottom + 90 : 170;   // a section is the one in view once its title is in the screen's top part
  let cur = "";
  $$(".psec", app).forEach(x => { if (x.getBoundingClientRect().top <= line) cur = x.id; });
  $$("button", jump).forEach(b => { const on = b.dataset.to === cur;
    if ((b.getAttribute("aria-current") === "true") === on) return;
    b.setAttribute("aria-current", on ? "true" : "false");
    if (on) { const r = b.getBoundingClientRect(), jr = jump.getBoundingClientRect(); if (r.left < jr.left + 12 || r.right > jr.right - 12) jump.scrollBy({ left: r.left - jr.left - (jr.width - r.width) / 2 }); } });
}
window.addEventListener("scroll", () => { if (!PSPY && (view === "parent" || GIRL_VIEWS.includes(view))) PSPY = requestAnimationFrame(() => { PSPY = 0; pspy(); }); }, { passive: true });
/* ---------- the girls' tabs, laid out as his (Avsha, 2026-12-01: "do the same for the girls' tabs") ----------
 * A girl's tab is a head (ghead: its title, and the round button to her own screen) and a list of sections as on
 * Dad's screen (psec; `{ html }` is a thing with no title). With more than two named sections their row stays at the
 * top of the screen (gpage, .gnav: the same row as his, without his tabs over it: hers are the bar at the foot).
 * What is long is a fold with its gist on it: each subject of her map, the weeks behind her chart, the older exams
 * and pages. On a copy of the family's rows her map was 5.2 screens and is 1.7. */
Object.assign(PICON, {
  days: DICON.month, stock: I('<path d="M4.5 8 12 4l7.5 4-7.5 4z"/><path d="M4.5 12 12 16l7.5-4M4.5 16 12 20l7.5-4"/>'),   // the PC's own tab
  week: ICON.flame, month: ICON.cal, subj: TAB_ICON.know, self: PICON.time, path: ICON.flame,
  prize: PICON.gift, share: ICON.cam, shared: ICON.image, look: ICON.star, set: I('<path d="M5 7h7M16.5 7H19M5 12h2M11.5 12H19M5 17h8M17.5 17H19"/><circle cx="14.2" cy="7" r="2.1"/><circle cx="9.2" cy="12" r="2.1"/><circle cx="15.2" cy="17" r="2.1"/>'),
  dad: I('<path d="M2.8 12s3.4-6.3 9.2-6.3 9.2 6.3 9.2 6.3-3.4 6.3-9.2 6.3S2.8 12 2.8 12z"/><circle cx="12" cy="12" r="2.8"/>')
});
const ghead = (title, sub, size) => `<header class="ghead"><div><h1 class="display"${size ? ` style="font-size:${size}px"` : ""}>${title}</h1>${sub ? `<span class="small muted">${sub}</span>` : ""}</div>
  <button type="button" class="round" data-act="tab" data-to="me" aria-label="המסך שלי">${ICON.me}</button></header>`;
function gpage(head, secs) {
  secs = secs.filter(Boolean);
  const named = secs.filter(x => x.id);
  return `${head}${named.length > 2 ? `<nav class="pnav gnav" aria-label="חלקי המסך"><div class="pjump">${named.map(x => `<button type="button" data-act="pjump" data-to="ps-${x.id}"${x.n ? ' class="has"' : ""}>${PICON[x.id] || ""}<span>${x.name}</span>${x.n ? `<b class="num">${x.n}</b>` : ""}</button>`).join("")}</div></nav>` : ""}${secs.map(psecHTML).join("")}`;
}

/* ---------- Dad's tabs: the same tables as the evening email ---------- */
const dot = p => `<i class="dot" style="background:${AURAS[auraOf(p)].c[0]}"></i>`;
const nameCell = p => `<span class="nm">${dot(p)}${esc(p.name)}</span>`;
const table = (heads, rowsHTML) => `<div class="tbl-wrap"><table class="tbl"><thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rowsHTML.join("")}</tbody></table></div>`;
const joinHe = a => a.length < 2 ? (a[0] || "") : a.slice(0, -1).join(", ") + " ו" + a[a.length - 1];
function todayOf(p) {
  const st = stats(p.id, Y, M), e = st.byDay[TODAY] || { reg: 0, ok: 0, rev: 0, revOk: 0 };
  const mine = rows().filter(r => r.p === p.id && r.d === TODAY), reg = mine.filter(r => !r.r), rev = mine.filter(r => r.r === 1);
  const prac = mine.filter(r => r.r === 2), fix = mine.filter(r => r.r === 3), secs = reg.map(r => +r.s).filter(x => x > 0);
  const played = reg.length >= 5;
  let points = 0;
  if (played) {
    points = dayPoints(e, POINTS);
    /* today's day finished a full week if it is the fifth and last of the week's days so far */
    const w0 = weekStart(TODAY), wk = POINTS.whole ? (addDays(w0, 6).slice(0, 7) === THIS_MONTH ? [...playedDays(p.id)].filter(d => d >= w0 && d <= TODAY).sort().map(d => ({ d })) : [])
      : st.days.filter(x => Math.floor((+x.d.slice(8) - 1 + new Date(Y, M - 1, 1).getDay()) / 7) === Math.floor((D - 1 + new Date(Y, M - 1, 1).getDay()) / 7));
    if (wk.length === POINTS.weekDays && wk[wk.length - 1].d === TODAY) points += POINTS.week;
  }
  return { played, ok: e.ok, rev: rev.length ? rev[0].ok : null, points, at: (reg[reg.length - 1] || {}).w || "",
           missed: [...new Set(reg.filter(r => !r.ok).map(r => r.t))], asked: reg.map(r => r.t), week: weekStrip(p.id).n,
           secs: secs.length ? median(secs) : 0, fast: fastOnes(reg), rushed: played && fastOnes(reg) >= RUSH.n,
           prac: prac.length, pracOk: prac.filter(r => r.ok).length, wrong: reg.concat(rev).filter(r => !r.ok),
           mock: mockDays(mine), fix: fix.length, fixOk: fix.filter(r => r.ok).length, fixTopic: fix.length ? fix[0].t : "", stuck: stuckOf(p, addDays(TODAY, 1)) };
}
function parentToday() {
  const ts = FAM.profiles.map(p => [p, todayOf(p)]), n = ts.filter(([, t]) => t.played).length;
  const missing = ts.filter(([, t]) => !t.played).map(([p]) => esc(p.name));
  const rowsHTML = ts.map(([p, t]) => `<tr><td>${nameCell(p)}</td>
    <td>${t.played ? `<span dir="ltr"><b class="big num">${t.ok}</b><span class="faint">/5</span></span>${t.rushed ? `<br><span class="chip bad">מהר מדי</span>` : ""}` : `<span class="bad-t small">לא שיחקה</span>`}</td>
    <td>${t.rev === null ? `<span class="faint">—</span>` : t.rev ? `<span class="good-t" aria-label="ניצחה">✓</span>` : `<span class="bad-t" aria-label="הפסידה">✗</span>`}</td>
    <td class="num">${t.points ? `<b dir="ltr">+${t.points}</b>` : "—"}</td><td class="num">${t.week}</td><td class="num faint">${t.at || "—"}</td></tr>`);
  // each girl's day is a fold: her score and what there is to talk about on it, her questions inside
  const asks = ts.map(([p, t]) => {
    const gist = (t.played ? `<span class="num" dir="ltr"><b>${t.ok}</b><span class="faint">/5</span></span>${t.rushed ? `<span class="chip bad">מהר מדי</span>` : ""}${t.wrong.length ? `<span class="chip">${t.wrong.length === 1 ? "טעות אחת" : `${t.wrong.length} טעויות`}</span>` : `<span class="chip good">בלי טעויות</span>`}`
      : `<span class="small bad-t">לא שיחקה</span>`) + (t.mock.length ? `<span class="chip">חזרה גנרלית <b class="num">${t.mock.map(x => x.pct).join(", ")}</b></span>` : "") + (t.stuck ? `<span class="chip warn">תקוע</span>` : "");
    const held = t.mock.map(x => `<p class="small"><span class="muted">חזרה גנרלית ב${SUBJ[x.s]}:</span> <b class="num">${x.pct}</b> · ${x.ok} נכונות מתוך ${x.n}${x.weak ? ` · הכי חלש: ${esc(x.weak)}` : ""}</p>`).join("");
    const body = `${held}${t.played ? `<p class="small"><span class="muted">היום:</span> ${t.asked.map(esc).join(" · ")}</p>
      ${t.secs ? `<p class="small"><span class="muted">זמן לשאלה:</span> ${secText(t.secs)} (החציון)${t.rushed ? ` · <span class="bad-t">${t.fast} תשובות בפחות מ־${RUSH.secs} שניות</span>` : ""}</p>` : ""}
      ${t.prac ? `<p class="small"><span class="muted">תרגלה עוד:</span> ${t.prac} שאלות, ${t.pracOk} נכונות</p>` : ""}
      ${t.fix ? `<p class="small"><span class="muted">חיזוק:</span> ${esc(t.fixTopic)}, ${t.fixOk} נכונות מתוך ${t.fix}</p>` : ""}
      ${t.wrong.length ? t.wrong.map(missedRow).join("") : `<p class="small good-t">בלי טעויות</p>`}`
      : `<p class="small"><span class="muted">מחכות לה:</span> ${dailySet(p, TODAY).map(q => esc(q.topic)).join(" · ")}</p>`}
      ${t.stuck ? `<p class="small"><span class="chip warn">תקוע</span> <b>${esc(t.stuck.topic)}</b> <span class="muted">(${SUBJ[subjOf(t.stuck.pool)]})</span>: ${t.stuck.miss} טעויות מתוך ${t.stuck.n} שאלות בארבעה שבועות.${(x => x ? ` <span class="chip warn">${x[0]}: ${x[1]} מתוך ${x[2]}</span>` : "")(slipsIn(p.id, t.stuck.pool, t.stuck.topic))} שווה לשבת איתה עשר דקות${canFix() ? "; האפליקציה מציעה לה חיזוק בנושא" : ""}.</p>` : ""}`;
    return pfold("today.q." + p.id, `<span class="nm">${dot(p)}<b>${esc(p.name)}</b></span><span class="pgist">${gist}</span>`, body, false, "girl", `--a1:${AURAS[auraOf(p)].c[0]}`); }).join("");
  const pairs = {};
  FAM.profiles.filter(p => p.pair).forEach(p => (pairs[p.pair] = pairs[p.pair] || []).push(p));
  const twins = Object.values(pairs).filter(g => g.length > 1).map(g => {
    const [a, b] = g.map(p => new Set(rows().filter(r => r.p === p.id && r.d === TODAY).map(r => r.q).concat(dailySet(p, TODAY).map(q => q.id))));
    const k = [...a].filter(x => b.has(x)).length;
    return `${joinHe(g.map(p => esc(p.name)))} קיבלו היום ${k ? `${k} שאלות משותפות` : "שאלות שונות לגמרי"}.`;
  }).join(" ");
  const { marks, grades, pgs } = waitsN();
  return [
    { html: scriptCard(true) },
    psec("call", "מחכה לך", "מחכה לך", (canFlag() ? flagsCard() : "") + gradesCard() + (pgs ? pagesWaitCard() : ""), "", marks + grades + pgs),
    psec("today", "מי שיחקה", "מי שיחקה היום", `<section class="glass pad stack">${table(["", "ציון", "נקמה", "נקודות", "השבוע", "שעה"], rowsHTML)}</section>`,
      `<span class="small muted">${n === ts.length ? "כולן" : `${n} מתוך ${ts.length}${missing.length ? ` · חסרה: ${joinHe(missing)}` : ""}`}</span>`),
    psec("ask", "שאלות", "השאלות של היום", asks + (twins ? `<p class="small faint pnote">${twins}</p>` : "")),
    psec("exams", "מבחנים", "מבחנים", examsCard(), `<button type="button" class="btn btn-ghost btn-sm" data-act="addTest">${ICON.plus.replace("<svg", '<svg width="16" height="16"')} מבחן</button>`),
    psec("pass", "להעביר", "תמונה שקיבלת מהן", passCard()),
    psec("pets", "חיות", "החיות", petsCard()),
    psec("more", "עוד", "עוד", stoppedCard() + (pgs ? "" : pagesWaitCard())),
    { html: factRow() }];
}
/* A question she got wrong, whole, with its right answer, so Dad can talk it through with her (he saw only the
 * topic's name, 2026-11-14), and how long she took over it. */
const secText = x => `${x < 10 ? Math.round(x * 10) / 10 : Math.round(x)} שניות`;
function missedRow(r) {
  const q = QIDX[r.q];
  return `<div class="rv mq"><span class="mk no">✗</span><span class="t"><b>${SUBJ[subjOf(r.pool)] || ""} · ${esc(q ? q.topic : r.t)}${r.r === 1 ? " · נקמה" : ""}</b>${+r.s > 0 ? ` <span class="small faint">${secText(+r.s)}</span>` : ""}
    ${q ? `<br><span class="muted" ${q.ltr ? 'dir="ltr"' : ""}>${fmt(q.q)}</span>${herAns(r)}<br><span class="good-t">✓ <span dir="${optDir(q.options[0])}">${fmt(q.options[0])}</span></span>` : ""}</span></div>`;
}
/* The "not learned yet" marks that wait for Dad's word, the newest first: who, the question whole with its right
 * answer, how she did, and his three ways out. A mark is there until he takes one (the last month's, at most). */
const canUnflag = () => !LIVE || (FAM.api | 0) >= 7;
const canDecide = () => !LIVE || (FAM.api | 0) >= 8;
const marksWaiting = () => rows().filter(r => r.f && profile(r.p) && daysBetween(r.d, TODAY) <= FLAG.days)
  .sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : (a.q < b.q ? -1 : 1));
/* Beside a mark, what the rows already say of whether the thing was learned (Avsha, 2026-12-01: "another addition to the
 * 'didn't learn yet' section, if they answered a similar question/s before and the results of those answers. in the
 * case of the twins, also adding if the other answered the exact or similar questions with outcomes"). A similar
 * question is one of the same topic of the same pool. Her own answers there, other than the marked one; the same
 * question again, if she met it another time; and her classmate's (the girl of her pair): the very question, and the
 * topic. Each as a count and a row of ✓ and ✗, the oldest first, with the questions themselves in a fold. From the rows
 * his phone holds, two months of them; "none" is said too, since a topic never asked before is news as well. */
function markPast(r) {
  const q = QIDX[r.q], topic = q ? q.topic : r.t, p = profile(r.p);
  const inTopic = rows().filter(x => x.pool === r.pool && (QIDX[x.q] ? QIDX[x.q].topic : x.t) === topic && x.a !== NO_ANS && !(x.p === r.p && x.d === r.d && x.q === r.q && (x.r || 0) === (r.r || 0)))
    .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
  const pips = list => `<span class="mpips" dir="ltr" role="img" aria-label="${list.filter(x => x.ok).length} נכון מתוך ${list.length}">${list.slice(-10).map(x => `<i class="${x.ok ? "ok" : "no"}">${x.ok ? "✓" : "✗"}</i>`).join("")}</span>`;
  const tally = list => { const k = list.filter(x => x.ok).length; return list.length === 1 ? (k ? "ענתה נכון" : "טעתה") : k === list.length ? `<b class="num">${list.length}</b>, כולן נכון` : k ? `<b class="num">${list.length}</b>, מהן <b class="num">${k}</b> נכון` : `<b class="num">${list.length}</b>, אף אחת לא נכון`; };
  const line = (label, list, none) => `<div class="mpast"><span class="small">${label}: ${list.length ? tally(list) : `<span class="faint">${none}</span>`}</span>${list.length ? pips(list) : ""}</div>`;
  const kind = x => x.r === 1 ? " · נקמה" : x.r === 2 ? " · תרגול" : x.r === 3 ? " · חיזוק" : x.r === 4 ? " · חזרה גנרלית" : "";
  const item = (x, who) => { const z = QIDX[x.q]; return `<div class="mpq"><i class="${x.ok ? "ok" : "no"}">${x.ok ? "✓" : "✗"}</i><span><span class="small faint">${who ? esc(who) + " · " : ""}${+x.d.slice(8)}.${+x.d.slice(5, 7)}${z ? ` · רמה ${z.level}` : ""}${kind(x)}${x.q === r.q ? " · אותה שאלה" : ""}</span><br><span class="small muted" dir="${optDir(z ? z.q : "")}">${z ? fmt(z.q) : "שאלה שכבר לא בבנק"}</span></span></div>`; };
  const mine = inTopic.filter(x => x.p === r.p), again = mine.filter(x => x.q === r.q), alike = mine.filter(x => x.q !== r.q);
  const mates = p.pair ? FAM.profiles.filter(x => x.pair === p.pair && x.id !== p.id) : [];
  let html = line("שאלות דומות שענתה (אותו נושא)", alike, "עוד לא היו לה");
  if (again.length) html += line("אותה שאלה, בפעם אחרת", again, "");
  const all = alike.concat(again).map(x => [x, ""]);
  mates.forEach(m => { const hers = inTopic.filter(x => x.p === m.id), same = hers.filter(x => x.q === r.q), other = hers.filter(x => x.q !== r.q);
    html += `<div class="mpwho small">${dot(m)}<b>${esc(m.name)}</b><span class="faint">מאותה כיתה</span></div>` + line("אותה שאלה", same, "לא קיבלה אותה") + line("שאלות דומות", other, "עוד לא היו לה");
    hers.forEach(x => all.push([x, m.name])); });
  const list = all.sort((a, b) => a[0].d < b[0].d ? 1 : a[0].d > b[0].d ? -1 : 0).slice(0, 12);
  return `<div class="mhist"><b class="small">מה כבר נענה בנושא הזה <span class="faint" style="font-weight:400">· חודשיים אחרונים</span></b>${html}
    ${list.length ? `<details class="pmore"><summary><span>השאלות עצמן</span><span class="pchev">${PCHEV}</span></summary><div class="stack">${list.map(([x, who]) => item(x, who)).join("")}</div></details>` : ""}</div>`;
}
/* What the rows say of a mark, as a pointer to one of his buttons (Avsha, 2026-12-16: one twin "is marking too many
 * questions" where her sister of the same class marks none, "it's not easy to base my decision on that alone, and
 * I'm not gonna contact their teacher every time. any other way to approximate what learned or not?"). Her classmate
 * is the yardstick: what one of a class answers right, the class was taught. In order: the question marked on two days
 * or more is stopped (she means it, and one question is cheap); she or her classmate answered it right, so it was
 * learned; both got it wrong, so it is stopped; one of them answers the topic's other questions of this level or
 * harder right (READ.hard of them), so it was learned and the miss is hers; she alone got it wrong READ.tries times,
 * so it is stopped. Otherwise nothing is pointed at, and a topic the class mostly misses is said in words. It never
 * points at stopping a topic: that is too much to take from a count. "to" is "un", "q" or nothing.
 * A right answer given after 50:50 (two of the four taken away) is no proof (Avsha, 2026-12-18, of the eldest's mark on a
 * nif'al question she had right that way: "yes, change it"): it is said in words, with nothing lit. */
const READ_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/></svg>';
const READ = { again: 2, hard: 2, tries: 2, weakN: 4, weak: 0.4 };
function markRead(r) {
  const q = QIDX[r.q], p = profile(r.p);
  if (!q || !p) return null;
  const mates = p.pair ? FAM.profiles.filter(x => x.pair === p.pair && x.id !== p.id) : [], cls = {};
  [p].concat(mates).forEach(x => { cls[x.id] = x; });
  const all = rows().filter(x => cls[x.p] && x.pool === r.pool && x.a !== NO_ANS), same = all.filter(x => x.q === r.q);
  const typed = typedOf(q) ? " בהקלדה" : "", days = new Set(same.filter(x => x.f).map(x => x.d)).size;
  if (days >= READ.again) return { to: "q", why: `סומנה ב־${days} ימים שונים` };
  const knows = x => x.ok && x.a !== HELPED, helped = same.find(x => x.ok && x.a === HELPED);
  if (same.some(x => x.p === p.id && knows(x))) return { to: "un", why: `ענתה עליה נכון${typed}` };
  const knew = mates.find(m => same.some(x => x.p === m.id && knows(x)));
  if (knew) return { to: "un", why: `${esc(knew.name)} ענתה עליה נכון${typed}` };
  if (!helped && mates.some(m => same.some(x => x.p === m.id))) return { to: "q", why: "אף אחת מהן לא ענתה עליה נכון" };
  const others = all.filter(x => x.q !== r.q && QIDX[x.q] && QIDX[x.q].topic === q.topic);
  const hard = id => others.filter(x => x.p === id && knows(x) && QIDX[x.q].level >= q.level).length;
  if (hard(p.id) >= READ.hard) return { to: "un", why: `כבר ענתה נכון על ${hard(p.id)} שאלות ברמה הזאת בנושא` };
  const able = mates.find(m => hard(m.id) >= READ.hard);
  if (able) return { to: "un", why: `${esc(able.name)} ענתה נכון על ${hard(able.id)} שאלות ברמה הזאת בנושא` };
  const wrong = same.filter(x => x.p === p.id && !x.ok).length;   // hers: her classmate's are here only when one was right after 50:50
  if (wrong >= READ.tries) return { to: "q", why: `טעתה בה ${wrong} פעמים` };
  if (helped) return { to: "", why: `${helped.p === p.id ? "" : esc(profile(helped.p).name) + " "}ענתה עליה נכון רק אחרי 50:50` };
  const k = others.filter(x => x.ok).length;
  if (others.length >= READ.weakN && k <= READ.weak * others.length) return { to: "", why: `הנושא קשה ${mates.length ? "לכיתה" : "לה"}: ${k} נכון מתוך ${others.length}` };
  return null;
}
function markRow(r) {
  const q = QIDX[r.q], p = profile(r.p), topic = q ? q.topic : r.t, n = q ? (BANKS[q.pool] || []).filter(x => x.topic === topic).length : 0;
  const data = `data-p="${esc(r.p)}" data-d="${esc(r.d)}" data-q="${esc(r.q)}" data-pool="${esc(r.pool)}" data-t="${esc(topic)}"`;
  const both = p.pair && FAM.profiles.filter(x => x.pair === p.pair).length > 1;
  // the reading, and the button it points to: lit only where that button is there to tap
  const read = markRead(r), lit = read && (read.to === "q" ? (canDecide() ? "q" : "") : read.to === "un" && canUnflag() ? "un" : "");
  return `<div class="markrow"><div class="rv mq"><span class="mk flagmk">${ICON.flag}</span><span class="t"><span class="nm">${dot(p)}<b>${esc(p.name)}</b></span> <span class="small faint">${+r.d.slice(8)}.${+r.d.slice(5, 7)} · ${r.ok ? "ענתה נכון" : "טעתה"}</span>
      <br><b>${SUBJ[subjOf(r.pool)] || ""} · ${esc(topic)}</b>${q ? ` <span class="small faint">רמה ${q.level} מתוך 3</span>` : ""}<br><span class="muted" dir="${optDir(q ? q.q : r.f)}">${fmt(q ? q.q : r.f)}</span>${herAns(r)}
      ${q ? `<br><span class="good-t">✓ <span dir="${optDir(q.options[0])}">${fmt(q.options[0])}</span></span>` : ""}</span></div>
    ${markPast(r)}
    ${read ? `<div class="mread small${read.to ? "" : " flat"}">${READ_ICON}<span>${read.why}</span></div>` : ""}
    <div class="markacts">${canUnflag() ? `<button type="button" class="btn btn-ghost btn-sm${lit === "un" ? " lit" : ""}" data-act="unflag" ${data}>זה נלמד: להסיר</button>` : ""}
      ${canDecide() ? `<button type="button" class="btn btn-ghost btn-sm${lit === "q" ? " lit" : ""}" data-act="block" data-kind="q" ${data}>לעצור רק את השאלה</button>
      <button type="button" class="btn btn-ghost btn-sm" data-act="block" data-kind="t" ${data}>לעצור את כל הנושא${n ? ` (${n} שאלות)` : ""}</button>` : ""}</div>
    ${canDecide() ? `<p class="small faint">״לעצור״: ${both ? "אצל שתי התאומות, " : ""}עד שתפתח מחדש. סימון לא משנה כלום עד שתחליט.</p>` : ""}</div>`;
}
function flagsCard() {
  const list = marksWaiting().slice(0, 20).map(markRow).join("");
  return list ? `<section class="glass pad stack"><div class="row"><b class="plabel">סומן ״עוד לא למדנו״</b><span class="small muted">ההחלטה שלך</span></div>${list}</section>` : "";
}
/* What is stopped now, and the way to open it again when the class gets there: a fold, shut until he looks. */
function stoppedCard() {
  const list = blocks();
  if (!list.length) return "";
  const who = b => FAM.profiles.filter(p => scopeOf(p) === b.s);
  return pfold("today.stop", `<b class="plabel">מה שנעצר</b><span class="pgist small muted">${list.length === 1 ? "דבר אחד" : `${list.length} דברים`}, עד שהכיתה תגיע</span>`,
    list.map(b => { const q = b.q && QIDX[b.q], ps = who(b);
      return `<div class="rv mq"><span class="t"><span class="nm">${ps.map(p => dot(p) + esc(p.name)).join(" ")}</span> <span class="small faint">${b.d ? `${+b.d.slice(8)}.${+b.d.slice(5, 7)}` : ""}</span>
        <br><b>${SUBJ[subjOf(b.pool)] || ""} · ${esc(b.t)}</b> <span class="small faint">${b.q ? "שאלה אחת" : "כל הנושא"}</span>
        ${b.q ? `<br><span class="muted" dir="${optDir(q ? q.q : b.text || "")}">${fmt(q ? q.q : b.text || "")}</span>` : ""}
        <br><button type="button" class="link" style="min-height:0;font-size:13px" data-act="unblock" data-s="${esc(b.s)}" data-pool="${esc(b.pool)}" data-t="${esc(b.t)}" data-q="${esc(b.q || "")}">הכיתה הגיעה לזה: לפתוח</button></span></div>`; }).join(""), false);
}
/* ---------- what waits for Dad, once, when he opens the app (Avsha, 2026-11-26) ----------
 * "I'd like any other changes that require my attention to appear as a popup once when opening the app (along with
 * the current), like when a new test is added or notebook images." After the month's popup and the good-luck one,
 * a sheet lists what is new since his phone last showed it: the marks that wait for his word (with their buttons,
 * and they stay on his Today tab until he decides), a token she redeemed, a topic she is newly stuck in, notebook
 * pages that wait, exams added, grades entered. Each thing is shown once (L.dadSeen, on his phone). The first time,
 * what is already there is taken as seen, but for the marks. */
let NEWS = null;
function newsItems() {
  const out = [], nm = p => `<b>${esc(p.name)}</b>`;
  marksWaiting().forEach(r => out.push({ k: `flag|${r.p}|${r.d}|${r.q}`, mark: r }));
  const nth = {};
  tokenLog().filter(t => t.change < 0 && profile(t.p)).forEach(t => { const k = `${t.p}|${t.d}`; nth[k] = (nth[k] || 0) + 1;
    out.push({ k: `redeem|${k}|${nth[k]}`, chip: "לשלם", html: `${nm(profile(t.p))} פדתה אסימון: <b>${(/\d+/.exec(t.reason) || [FAM.settings.tokenValue || 100])[0]} ₪</b> <span class="faint">(${+t.d.slice(8)}.${+t.d.slice(5, 7)})</span>` }); });
  FAM.profiles.forEach(p => { const st = stuckOf(p, addDays(TODAY, 1));
    if (st) out.push({ k: `stuck|${p.id}|${st.pool}|${st.topic}|${THIS_MONTH}`, chip: "תקוע", html: `${nm(p)} תקועה ב<b>${esc(st.topic)}</b> (${SUBJ[subjOf(st.pool)]}): ${st.miss} טעויות מתוך ${st.n} שאלות. שווה עשר דקות יחד.` }); });
  const pg = {};   // (what he passed on himself is no news to him)
  pages().filter(x => !x.st && x.by !== "dad" && profile(x.p)).forEach(x => { const k = x.p + "|" + x.subj; (pg[k] = pg[k] || []).push(x); });
  Object.keys(pg).forEach(k => { const [pid, subj] = k.split("|"), list = pg[k];
    out.push({ k: `page|${pid}|${subj}|${list.map(x => x.d + "." + x.i).join(",")}`, chip: "צילום", html: `${nm(profile(pid))} שלחה ${list.length === 1 ? "צילום" : `${list.length} צילומים`}${subj ? ` ב${esc(SUBJ[subj] || subj)}` : ""}. כדי שיהפכו לשאלות, אומרים ל־Claude: ״יש דפים חדשים מהמחברות״.` }); });
  const ex = {};
  tests().filter(t => t.date >= TODAY && profile(t.p)).forEach(t => { const k = t.date + "|" + t.subj; (ex[k] = ex[k] || []).push(t); });
  Object.keys(ex).sort().forEach(k => { const list = ex[k], t = list[0], notes = [...new Set(list.map(x => x.note).filter(Boolean))];
    out.push({ k: `test|${k}|${list.map(x => x.p).sort().join(",")}`, chip: "מבחן", html: `${joinHe(list.map(x => nm(profile(x.p))))}: מבחן ב${esc(SUBJ[t.subj] || t.subj)}, ${dateHe(t.date)} <span class="faint">(${inDays(daysBetween(TODAY, t.date))})</span>${notes.length ? `<br><span class="small faint">${notes.map(esc).join(" · ")}</span>` : ""}` }); });
  pastExams().filter(e => hasGrade(e) && profile(e.p)).slice(0, 10).forEach(e => out.push({ k: `grade|${e.p}|${e.date}|${e.subj}|${e.grade}`, chip: "ציון", grade: canProve() && waitsYes(e) ? e : null,
    html: `${nm(profile(e.p))}: <b>${+e.grade}</b> במבחן ב${esc(SUBJ[e.subj] || e.subj)} <span class="faint">(${+e.date.slice(8)}.${+e.date.slice(5, 7)})</span>` }));
  return out;
}
const dadSaw = keys => { L.dadSeen = L.dadSeen || {}; keys.forEach(k => { L.dadSeen[k] = TODAY; }); save(); };
function newsCheck() {
  if (SANDBOX || !parentOK || view !== "parent" || layer.innerHTML || !FAM || !FAM.profiles.length) return false;
  const all = newsItems();
  if (!L.dadSeen) dadSaw(all.filter(x => !x.mark).map(x => x.k));   // the first time: only the marks are news
  // forget what is long gone, so the list does not grow for ever
  Object.keys(L.dadSeen).forEach(k => { if (daysBetween(L.dadSeen[k], TODAY) > 120) delete L.dadSeen[k]; });
  const fresh = all.filter(x => !L.dadSeen[x.k]);
  if (!fresh.length) return false;
  NEWS = { keys: fresh.map(x => x.k) };
  dadSaw(NEWS.keys);
  renderNews();
  return true;
}
function renderNews() {
  const items = newsItems().filter(x => NEWS.keys.includes(x.k)), marks = items.filter(x => x.mark), rest = items.filter(x => !x.mark);
  if (!items.length) { NEWS = null; layer.innerHTML = ""; return; }
  layer.innerHTML = `<div class="sheet-bg" data-act="closeNews"><div class="sheet news" role="dialog" aria-modal="true" aria-label="מחכה לך">
    <h3>מחכה לך</h3>
    ${marks.length ? `<span class="eyebrow">Your call · סומן ״עוד לא למדנו״</span>${marks.map(x => markRow(x.mark)).join("")}` : ""}
    ${rest.length ? `${marks.length ? `<span class="eyebrow">New</span>` : ""}${rest.map(x => x.grade ? gradeRow(x.grade) : `<div class="newsrow"><span class="chip ${x.chip === "לשלם" || x.chip === "תקוע" ? "warn" : ""}">${x.chip}</span><span>${x.html}</span></div>`).join("")}` : ""}
    <button type="button" class="btn btn-primary wide" data-act="closeNews">${marks.length ? "אחר כך" : "ראיתי"}</button>
    <p class="small faint">${marks.length ? "הסימונים נשארים בלשונית ״היום״ עד שתחליט. " : ""}כל דבר מופיע כאן פעם אחת.</p></div></div>`;
}
/* The popups due at an opening come one after the other, each as the one before it is closed, in this order: the
 * month's winner (her recap of the month if she asks for it), a token for three exams (shared by all of us), good luck
 * for an exam tomorrow, for Dad what waits for him, for a girl a new token's ceremony and what became of a photo she sent
 * (gotCheck), and last the fact of the day.
 * Avsha, 2026-11-30, after a wish for an exam was all his opening showed and the fact came only when he had closed the
 * app and opened it again: "I don't believe the girls will open the app, close it completely and open it again daily
 * ... we need to show them one at the time, when closing the 1st, the 2nd pops up and the next ones if pending. fact
 * of the day can be the lowest priority and shown last". (Until then the fact kept away from an opening that had
 * shown another popup.) Each check opens its popup and says so; closing one calls popupsFrom with the place after its
 * own, and a popup that closes by another way must do the same: a chain that stops leaves the rest for another day.
 * viewer is a girl, or null for Dad. */
const POPS = [v => monthCheck(v), v => starCheck(v), v => weeksCheck(v), v => luckCheck(v), v => !v && newsCheck(), v => !!v && tokenCheck(), v => !!v && gotCheck(v), v => factCheck(v)];
const POP_LUCK = 3, POP_NEWS = 4, POP_TOKEN = 5, POP_GOT = 6, POP_FACT = 7;   // places in POPS, for the calls that go on from after one of them
function popupsFrom(i, viewer) { for (let k = i; k < POPS.length; k++) if (POPS[k](viewer)) return true; return false; }
const dadPopups = () => popupsFrom(0, null);
/* Upcoming exams, every girl's, soonest first, as in the evening email; the week of focus is lit. */
const EXAMS_NEAR = 14;   // days: the exams this near are on the card, three at the least; the rest of the year is a fold away
function examsCard() {
  const up = tests().filter(t => t.date >= TODAY && profile(t.p)).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
  const row = t => { const n = daysBetween(TODAY, t.date), p = profile(t.p);
    // when it is and how long until it share a cell: a fourth column ran off a phone's width
    return `<tr><td class="num"><b>${dateHe(t.date)}</b><br>${n <= TEST_LEAD ? `<span class="chip warn">${inDays(n)}</span>` : `<span class="small muted">${inDays(n)}</span>`}</td>
      <td>${nameCell(p)}</td><td style="white-space:normal">${emb(t.subj)}${esc(SUBJ[t.subj] || t.subj)}${t.note ? `<br><span class="small faint">${esc(t.note)}</span>` : ""}${n <= TEST_LEAD ? mockPips(mockPast(t).slice(-4)) : ""}</td>${canEdit() ? `<td style="padding:0">${delTest(t)}</td>` : ""}</tr>`; };
  const heads = ["מתי", "", "מקצוע"].concat(canEdit() ? [""] : []);
  const near = Math.max(3, up.filter(t => daysBetween(TODAY, t.date) <= EXAMS_NEAR).length), first = up.slice(0, near), rest = up.slice(near, near + 40);
  return `<section class="glass pad stack">${up.length ? table(heads, first.map(row)) : `<p class="small muted">אין מבחנים ברשימה. אפשר להוסיף כאן, והבנות מוסיפות במסך הבית שלהן (״+ מבחן״).</p>`}
    ${rest.length ? pmore("exams.more", rest.length === 1 ? "עוד מבחן אחד, רחוק יותר" : `עוד ${rest.length} מבחנים, רחוקים יותר`, table(heads, rest.map(row))) : ""}
    ${pmore("exams.how", "איך זה עובד", `<p class="small faint">בשבוע שלפני מבחן יש לה יותר שאלות יומיות מהמקצוע שלו. יום לפני המבחן, כל אחת מכם רואה פעם אחת ״בהצלחה״ עם התמונה שלה. <button type="button" class="link" style="min-height:0;font-size:13px" data-act="luckPreview">לראות איך זה נראה</button></p>
      ${canProve() ? `<p class="small faint">${EXAMTOK.n} מבחנים עם ציון מעל ${EXAMTOK.min}, כל אחד עם צילום ובאישור שלך, שווים אסימון, וכולנו רואים על זה חלון פעם אחת. <button type="button" class="link" style="min-height:0;font-size:13px" data-act="starPreview">לראות איך הוא נראה</button></p>` : ""}`)}</section>`;
}
function parentMonth() {
  const rk = ranking(Y, M), s = FAM.settings, lead = rk[0] ? rk[0].points : 0, goal = +s.goal || 250;
  const fam = rk.reduce((t, r) => t + r.right, 0);
  const rowsHTML = rk.map(r => { const p = profile(r.id), pl = placeOf(rk, r.id);
    return `<tr><td class="num" style="${pl === 1 && r.points ? "color:var(--gold)" : "color:var(--text-3)"}"><b>${pl}</b></td><td>${nameCell(p)}</td><td><b class="big num">${r.points}</b></td>
      <td class="num">${r.played}</td><td class="num" dir="ltr" style="text-align:end">${r.acc}%</td><td class="num">${r.fullWeeks}</td><td class="num faint" dir="ltr" style="text-align:end">${lead > r.points ? "−" + (lead - r.points) : "—"}</td></tr>`; });
  const girls = FAM.profiles.map(p => {
    const st = stats(p.id, Y, M), up = tests().filter(t => t.p === p.id && t.date >= TODAY);
    const spark = Array.from({ length: 14 }, (_, i) => { const d = addDays(TODAY, i - 13), x = rows().filter(r => r.p === p.id && r.d === d && !r.r);
      const ok = x.filter(r => r.ok).length; return `<i class="${x.length >= 5 ? "on" : ""}" style="height:${x.length >= 5 ? 20 + ok * 16 : 8}%" title="${d}"></i>`; }).join("");
    const a = AURAS[auraOf(p)];
    return pfold("month." + p.id, `<span class="nm">${dot(p)}<b>${esc(p.name)}</b></span><span class="pgist small muted">${st.played} ימים · ${st.acc}% · ${st.points} נק׳</span>`,
      `<b class="plabel">14 הימים האחרונים</b><div class="spark">${spark}</div>${subjectBars(st, p)}
      ${st.weak.length ? `<p class="small"><span class="muted">כדאי לחזק:</span> ${st.weak.map(esc).join(" · ")}</p>` : ""}
      ${levelLine(p, false)}
      ${up.length ? `<p class="small"><span class="muted">מבחנים:</span> ${up.map(t => `${esc(SUBJ[t.subj] || t.subj)}${t.note ? ` (${esc(t.note)})` : ""} ${+t.date.slice(8)}.${+t.date.slice(5, 7)}`).join(", ")}</p>` : ""}`,
      false, "girl pgirl", `--a1:${a.c[0]};--a2:${a.c[1]}`);
  }).join("");
  return [
    psec("board", "טבלה", "הטבלה", `<section class="glass pad stack">${table(["#", "", "נקודות", "ימים", "דיוק", "שבועות", "פער"], rowsHTML)}
      <div class="row small" style="margin-top:6px"><span class="muted">יעד משפחתי · ${esc(s.goalReward || "")}</span><span class="num" dir="ltr"><b>${fam}</b> / ${goal}</span></div>
      <div class="bar"><i style="width:${Math.min(100, fam / goal * 100)}%"></i></div></section>`, `<span class="small muted">עוד ${daysIn(Y, M) - D} ימים</span>`),
    psec("streak", "רצף", "הרצף של האחיות", sisCard(true)),
    psec("girls", "כל אחת", "כל אחת בנפרד", girls)];
}
/* All time: from the Sheet (state's lifetime) when live; from the rows and tokens the app holds in the demo. */
function demoTokenLog() {
  const out = [];
  FAM.profiles.forEach(p => { let [y, m] = [Y, M];
    for (let k = 0; k < (+(window.FQ_DEMO && window.FQ_DEMO.tokens || { a: 2, b: 1, c: 3 })[p.id] || 0); k++) {
      [y, m] = prevMonth(y, m); out.push({ d: `${y}-${pad2(m)}-01`, p: p.id, change: 1, reason: `winner ${y}-${pad2(m)}` }); } });
  return out.concat(L.demoLog || []);
}
const tokenLog = () => LIVE ? (FAM.tokenLog || []) : demoTokenLog();
function lifetimeOf(p) {
  if (LIVE && FAM.lifetime && FAM.lifetime[p.id]) return FAM.lifetime[p.id];
  const mine = rows().filter(r => r.p === p.id), reg = mine.filter(r => !r.r), ok = reg.filter(r => r.ok).length;
  let points = 0, days = 0;
  [...new Set(mine.map(r => r.d.slice(0, 7)))].forEach(mk => { const x = stats(p.id, +mk.slice(0, 4), +mk.slice(5, 7)); points += x.points; days += x.played; });
  const log = tokenLog().filter(t => t.p === p.id);
  const earned = log.reduce((a, t) => a + Math.max(0, t.change), 0), redeemed = log.reduce((a, t) => a + Math.max(0, -t.change), 0);
  return { days, answered: reg.length, acc: reg.length ? Math.round(ok / reg.length * 100) : 0, points,
           wins: log.filter(t => /^winner /.test(t.reason)).length, earned, redeemed, balance: +FAM.tokens[p.id] || 0 };
}
function reasonHe(t) {
  const w = /^winner (\d{4})-(\d{2})/.exec(t.reason);
  if (w) return `אלופת ${MONTHS[+w[2] - 1]}`;
  if (/^gift/.test(t.reason)) return "מתנה מאבא";
  if (/^dedication /.test(t.reason)) return "מתנה מאבא על ההתמדה";
  if (/^weeks /.test(t.reason)) return `${PATH.every} שבועות מלאים`;
  if (/^exams /.test(t.reason)) return `${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}`;
  if (/^redeemed/.test(t.reason)) return `פדתה ב־${(/\d+/.exec(t.reason) || [FAM.settings.tokenValue || 100])[0]} ₪`;
  return esc(t.reason);
}
function parentLife() {
  const ls = FAM.profiles.map(p => [p, lifetimeOf(p)]);
  const life = ls.map(([p, x]) => `<tr><td>${nameCell(p)}</td><td class="num">${x.days}</td><td class="num">${x.answered}</td><td class="num" dir="ltr" style="text-align:end">${x.acc}%</td><td><b class="big num">${x.points}</b></td></tr>`);
  const toks = ls.map(([p, x]) => `<tr><td>${nameCell(p)}</td><td class="num">${x.wins}</td><td class="num">${x.earned}</td><td class="num">${x.redeemed}</td><td><b class="big num">${x.balance}</b></td></tr>`);
  const all = tokenLog().slice().sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0);
  const log = all.slice(0, 15).map(t => { const p = profile(t.p);
    return `<div><span class="nm">${p ? dot(p) + esc(p.name) : esc(t.p)} <span class="muted" style="font-weight:400">· ${reasonHe(t)}</span></span><span class="num ${t.change > 0 ? "good-t" : "bad-t"}" dir="ltr">${t.change > 0 ? "+" : "−"}${Math.abs(t.change)}</span></div>
      <div class="faint small" style="margin-top:-6px">${+t.d.slice(8)}.${+t.d.slice(5, 7)}.${t.d.slice(0, 4)}</div>`; }).join("");
  const legend = trendKey(FAM.profiles);
  const over = FAM.profiles.map(p => { const a = AURAS[auraOf(p)];
    return pfold("life." + p.id, `<span class="nm">${dot(p)}<b>${esc(p.name)}</b></span><span class="pgist small muted">שבוע אחרי שבוע, ומבחנים</span>`, overTime(p, true), false, "girl pgirl", `--a1:${a.c[0]};--a2:${a.c[1]}`); }).join("");
  return [
    psec("time", "מגמה", "לאורך זמן", `<section class="glass pad stack">${trendChart(FAM.profiles)}<div class="chips" style="gap:14px">${legend}</div>
      <p class="small faint">הדיוק בשאלות היומיות. כל נקודה היא שבוע, מיום ראשון.</p></section>`),
    psec("girls", "כל אחת", "כל אחת בנפרד", over),
    psec("all", "סך הכול", "מכל הזמנים", `<section class="glass pad stack">${table(["", "ימים", "שאלות", "דיוק", "נקודות"], life)}</section>`),
    psec("coin", "אסימונים", "אסימונים", `<section class="glass pad stack">${table(["", "חודשים שניצחה", "קיבלה", "פדתה", "בכספת"], toks)}</section>`
      + pfold("life.log", `<b class="plabel">מה נכנס ומה יצא</b><span class="pgist small muted">${all.length ? (all.length === 1 ? "שורה אחת" : `${Math.min(all.length, 15)} שורות`) : "עוד אין אסימונים"}</span>`, `<div class="log">${log || `<p class="small muted">עוד אין אסימונים.</p>`}</div>`, false))];
}
/* Is the script in the Sheet the one this app was written for? The app is live the minute it is pushed, the script
 * only when Avsha pastes it, and nothing told him (or Claude: the Sheet shows no trace until a girl plays) whether a
 * paste had taken. SCRIPT_API is the `API` of backend/Code.gs: raise both together, and say here what an older
 * script leaves out. */
const SCRIPT_API = 19;
const SCRIPT_ADDS = { 2: "תרגול, מחיקת מבחן, זמן לשאלה, אסימון על ארבעה שבועות מלאים", 3: "תמונות הפרופיל אצל האחיות", 4: "הכפתור ״עוד לא למדנו את זה״", 5: "המתנה בסוף החודש",
  6: "פתיחה מהירה של הגיליון, החיזוק בנושא תקוע, ציון אחרי מבחן, המגמה לאורך זמן ורצף האחיות", 7: "צילום דפים מהמחברת, והסרת סימון ״עוד לא למדנו״ (אחרי ההדבקה מריצים setup פעם אחת ומאשרים גישה ל־Drive)",
  8: "ההחלטה על סימון ״עוד לא למדנו״ (לעצור שאלה או נושא), הסימונים שמחכים במייל של הערב, צילום ואישור לציון, ואסימון על שלושה מבחנים מעל 85",
  9: "החיה של כל אחת נשמרת גם בגיליון, כדי שתישאר שלה בטלפון חדש",
  10: "הניקוד מדצמבר בלי נקודות על חיזוק, כדי שיום מושלם יהיה תמיד השווה ביותר (עד ההדבקה גם האפליקציה סופרת בדרך הישנה)",
  11: "שינוי המספר של היעד המשפחתי מההגדרות שכאן",
  12: "הניקוד מדצמבר בלי נקודות על סיבוב נקמה, כדי שמי שעונה נכון יותר בפעם הראשונה תוביל (עד ההדבקה גם האפליקציה סופרת בדרך הישנה); אישורים מהירים יותר",
  13: "שבוע הפסקה ברצף האחיות, והשבוע שבו הרצף התחיל (הפרסים של הרצף לחיות)", 14: "אסימון נפדה פעם אחת, גם אם לחצו פעמיים",
  15: "תקשורת כמקצוע: מבחן, דף שנשלח והשם שלה במיילים",
  16: "החזרה הגנרלית לפני מבחן, מה היא ענתה כשטעתה, והדיווח של כל טלפון על המהירות שלו ועל תקלות",
  17: "שבוע מלא נספר שלם, בחודש שבו הוא נגמר (עד העדכון גם האפליקציה סופרת בדרך הישנה)",
  18: "השעה של כל יום בטבלת ״יום אחר יום״, ומייל הערב אומר מי שיחקה אחרי המייל של אתמול",
  19: "צילום בלי לבחור מקצוע, ותמונה שאתה מעביר על שמה" };
function scriptCard(brief) {
  if (!LIVE) return "";
  const have = FAM.api | 0, ok = have >= SCRIPT_API, missing = Object.keys(SCRIPT_ADDS).filter(k => +k > have).map(k => SCRIPT_ADDS[k]);
  const chip = ok ? `<span class="chip good">מעודכן</span>` : `<span class="chip warn">צריך עדכון</span>`;
  const body = ok ? `<p class="small muted">הסקריפט בגיליון הוא הגרסה שהאפליקציה צריכה (<bdi dir="ltr">${have}</bdi>).</p>`
    : `<p class="small">הסקריפט בגיליון הוא גרסה <bdi dir="ltr">${have || 1}</bdi>, והאפליקציה צריכה <bdi dir="ltr">${SCRIPT_API}</bdi>. עד שמדביקים את החדש ומפרסמים ״גרסה חדשה״, לא פועלים: ${missing.join("; ")}.</p>
    <p class="small faint">אם כבר הדבקת: סגור ופתח את האפליקציה. אם זה עדיין כאן, בפרסום נבחרה הגרסה הישנה ולא ״New version״.</p>`;
  // on his Today only when it is behind, as a card of the warm kind; in his Settings a fold, open when it is behind
  if (brief) return ok ? "" : `<section class="glass pad stack pwarn"><div class="row"><b class="plabel">הסקריפט בגיליון</b>${chip}</div>${body}</section>`;
  return pfold("set.script", `<b class="plabel">הסקריפט בגיליון</b><span class="pgist">${chip}</span>`, body, ok ? false : "always");
}
/* How long this phone's last opening waited for the Sheet (Avsha, 2026-11-26: half a minute before anything showed).
 * The screen no longer waits for it, so this line is how to know whether the Sheet's script is slow again. */
function loadCard() {
  const x = LIVE && L.load;
  if (!x) return "";
  const secs = n => (Math.round(n / 100) / 10).toFixed(1), slow = !x.ok || x.ms > 6000;
  return pfold("set.speed", `<b class="plabel">מהירות</b><span class="pgist">${slow ? `<span class="chip warn">${x.ok ? "איטי" : "לא ענה"}</span>` : `<span class="small muted">הגיליון ענה תוך <bdi dir="ltr">${secs(x.ms)}</bdi> שניות</span>`}</span>`,
    `<p class="small">${x.ok ? `בפתיחה האחרונה בטלפון הזה הגיליון ענה תוך <b dir="ltr">${secs(x.ms)}</b> שניות.` : "בפתיחה האחרונה בטלפון הזה הגיליון לא ענה (אין חיבור, או שהוא איטי מאוד)."}${x.shown ? ` המסך הופיע אחרי <b dir="ltr">${secs(x.shown)}</b> שניות.` : ""}</p>
    <p class="small faint">המסך נפתח ממה שהטלפון זוכר ולא מחכה לגיליון. אם הגיליון עונה אחרי יותר מ־6 שניות, שווה לספר ל־Claude.</p>`, slow ? "always" : false);
}
/* What this phone says of its sound (Avsha, 2026-11-30: the iPhones were silent, and nothing here can listen to an
 * iPhone). The line is for reading out to Claude: the switch, the context's state, what the phone was told its sound
 * is (audioKind), and whether a recorded sound could be fetched and decoded. Dad's screen opens on any phone with his
 * PIN, so he can read it on a girl's. */
function soundLine() {
  const s = navigator.audioSession;
  return [L.sound ? "on" : "off", AC ? AC.state : "no context", s ? "session " + s.type : "no session api"].join(" · ");
}
function soundCard() {
  return pfold("set.sound", `<b class="plabel">צליל</b><span class="pgist small muted">${L.sound ? "פועל" : "כבוי"} בטלפון הזה</span>`,
    `<p class="small"><bdi dir="ltr" id="sndline">${esc(soundLine())}</bdi></p>
    <button type="button" class="btn btn-ghost btn-sm" data-act="soundTest">צליל בדיקה</button>
    <p class="small faint">אמורים להישמע צלצול קצר ואחריו צליל של החיה, לפי כפתורי העוצמה של הטלפון (באייפון גם כשהוא על שקט). לא נשמע? שווה להעתיק ל־Claude את השורה שלמעלה.</p>`, false);
}
function soundTest() {
  const el = document.getElementById("sndline"), say = more => { if (el && el.isConnected) el.textContent = soundLine() + (more ? " · " + more : ""); };
  if (!L.sound) return say("");   // the switch is off on this phone: nothing is played, and the line says so
  acOn(); SFX.done();
  if (!sndHas("heart")) return setTimeout(() => say("no files here"), 900);
  setTimeout(() => snd("heart", { late: 8000 }), 700);
  sndBuf("heart").then(buf => setTimeout(() => say(buf ? "file ok" : "file failed"), 900));
}
/* The family goal's number is his to set from here (2026-12-01: "add a field for the goal number in settings", the day
 * Claude had changed it in the Sheet for him, 250 to 300). The script takes it from api 11; with an older one the
 * number is shown and not asked for, since a save would report success and change nothing. */
const GOAL = { min: 50, max: 5000 };
const canGoal = () => !LIVE || (FAM.api | 0) >= 11;
function parentSettings() {
  const s = FAM.settings, goal = +s.goal || 250;
  return [
    psec("goal", "יעד ופרסים", "יעד ופרסים", `<section class="glass pad stack">
      ${canGoal() ? `<div class="field"><label for="pgn">היעד המשפחתי: כמה תשובות נכונות של הבנות יחד בחודש</label><input id="pgn" type="number" inputmode="numeric" min="${GOAL.min}" max="${GOAL.max}" step="10" dir="ltr" value="${goal}"></div>`
        : `<p class="small muted">היעד המשפחתי: <b class="num">${goal}</b> תשובות נכונות יחד בחודש. כדי לשנות את המספר מכאן צריך את הסקריפט החדש בגיליון.</p>`}
      <div class="field"><label for="pg">הפרס של היעד המשפחתי</label><input id="pg" value="${esc(s.goalReward || "")}"></div>
      <div class="field"><label for="p5">הפרס של 5 אסימונים</label><input id="p5" value="${esc(s.prize5 || "")}" placeholder="למשל: הופעה לבחירתה"></div>
      <div class="field"><label for="p10">הפרס של 10 אסימונים</label><input id="p10" value="${esc(s.prize10 || "")}" placeholder="למשל: סוף שבוע באילת"></div>
      <button type="button" class="btn btn-primary" data-act="savePrizes">שמירה</button></section>`),
    psec("gift", "מתנות", "אסימונים במתנה", `<section class="glass pad stack"><b class="plabel">אסימון עכשיו</b><p class="small muted">מעבר לאסימון של אלופת החודש. היא תראה אותו בכספת.</p>
      <div class="chips">${FAM.profiles.map(p => `<button type="button" class="chip" data-act="grant" data-id="${p.id}">${dot(p)} +1 ל${esc(p.name)}</button>`).join("")}</div></section>
      ${canGift() ? bonusCard() : ""}`),
    psec("pause", "רצף", "הרצף של האחיות", pauseCard()),
    psec("lab", "ניסיון", "פרופיל ניסיון", `<section class="glass pad stack">
      <p class="small muted">פרופיל ניסיון, כמו של הבנות, שקיים רק בטלפון הזה: אפשר לענות נכון ולא נכון, לתרגל ולראות כל מסך. שום דבר ממנו לא נשלח לגיליון, לא נספר בטבלה של הבנות ולא מגיע למייל. בוחרים של מי השאלות:</p>
      <div class="chips">${FAM.profiles.map(p => `<button type="button" class="chip" data-act="sandbox" data-id="${p.id}">${dot(p)} כמו ${esc(p.name)}</button>`).join("")}</div>
      ${LIVE && !PET_LIVE ? `<p class="small muted">החיות עוד לא פתוחות לבנות. הן מופיעות רק כאן, בפרופיל הבדיקה, עד שתאשר.</p>` : ""}</section>`),
    psec("sys", "מערכת", "מצב המערכת", scriptCard() + loadCard() + soundCard() + (canPhones() ? pfold("set.phones", `<b class="plabel">הטלפונים</b><span class="pgist small muted">מהירות ותקלות</span>`, phonesBox(), false) : "")
      + pfold("set.mail", `<b class="plabel">המייל של הערב</b><span class="pgist small muted">סמוך ל־<bdi dir="ltr">${+s.digestHour || 21}:00</bdi></span>`, `<p class="small muted">סיכום עם הטבלאות האלה מגיע כל ערב סמוך ל־${+s.digestHour || 21}:00, וב־1 לחודש מגיעה הטבלה הסופית.</p>`, false)),
    { html: LIVE ? `<button type="button" class="link" style="align-self:center" data-act="forget">זה לא הטלפון שלי</button>` : "" }];
}

/* ---------- first run on a phone (live) ---------- */
function renderCode() {
  return `<div class="onb"><span class="eyebrow">Welcome</span><span class="wordmark" dir="ltr">Aura</span>
    <p class="muted">חמש שאלות ביום, טבלה חודשית, אסימונים. הכניסי את קוד המשפחה שאבא נתן.</p>
    <div class="field"><label for="code">קוד המשפחה</label><input id="code" autocomplete="off" autocapitalize="characters" dir="ltr" value="${esc(L.code)}"></div>
    <button type="button" class="btn btn-primary wide" data-act="joinCode">כניסה</button><p class="small muted" id="codeMsg"></p></div>`;
}
function renderWho() {
  return `<div class="onb"><span class="eyebrow"><bdi>Who’s this phone?</bdi></span><h1 class="display" style="font-size:48px">של מי הטלפון הזה?</h1>
    <div class="stack">${FAM.profiles.map(p => `<button type="button" class="glass pick" data-act="claim" data-id="${p.id}">${avatar(p)}<div><b>${esc(p.name)}</b><span class="small muted">${esc((TRACKS[p.track] || TRACKS.g7).grade)}</span></div></button>`).join("")}
    <button type="button" class="glass pick" data-act="claimParent"><span class="round">${ICON.lock}</span><div><b>אבא</b><span class="small muted">המסך של ההורה</span></div></button></div>
    <p class="small faint">הטלפון נשאר שלך: כל אחת משחקת רק מהטלפון שלה.</p></div>`;
}
function renderAuraPick() {
  const p = me(), cur = auraOf(p);
  return `<div class="onb"><span class="eyebrow">Pick your aura</span><h1 class="display" style="font-size:48px">הצבעים שלך</h1>
    <div class="swatches">${Object.entries(AURAS).map(([k, a]) => `<button type="button" class="sw" data-act="aura" data-k="${k}" aria-pressed="${k === cur}"><i style="background:radial-gradient(circle at 30% 30%,${a.c[2]},${a.c[0]} 45%,${a.c[1]})"></i>${a.name}</button>`).join("")}</div>
    <button type="button" class="btn btn-primary wide" data-act="tab" data-to="home">יאללה</button><p class="small faint">אפשר להחליף מתי שרוצים.</p></div>`;
}
function renderError() {
  return `<div class="onb"><span class="wordmark" dir="ltr">Aura</span><p class="muted">אין חיבור לגיליון של המשפחה כרגע. בדקי אינטרנט ונסי שוב.</p>
    <button type="button" class="btn btn-primary wide" data-act="retry">לנסות שוב</button>
    <button type="button" class="link" style="align-self:center" data-act="resetCode">להקליד קוד אחר</button></div>`;
}

/* ---------- the month's winner, and Dad's gift (Avsha, 2026-11-22) ----------
 * In a month's first week, the first time the app is opened (by each girl, and by Dad once his screen is unlocked),
 * a popup names last month's winner: her photo under a crown, her points, in her colours and with her own kind of
 * result piece (the artwork, the ribbon, the stage). The winner herself gets a "+1 token" to tap, and the coin
 * comes in. Her own recap follows from its last button.
 * Dad's gift: on his Settings tab he can promise each girl a token at the month's end, for those who played enough
 * days in the month's last full week, with a line of his own. The script grants it on the 1st (bonusTokens_), and
 * her popup comes after the winner's, with its own "+1 token". The first is for November 2026: "I appreciate their
 * dedication so far" (the winner has two).
 * The tokens are in the Sheet whatever she taps: the tap is the moment, and it stands in for the ceremony that a
 * new token would otherwise get (claimTok, tokenCheck). */
const BONUS_NOTE = "אני מעריך מאוד את ההתמדה שלכן החודש. לכל אחת מגיע אסימון.";
const lastFullWeek = (y, m) => { let d = `${monthKey(y, m)}-${pad2(daysIn(y, m))}`; while (parseYmd(d).getDay() !== 6) d = addDays(d, -1); return addDays(d, -6); };
const daysInWeekOf = (pid, w) => { const pl = playedDays(pid); let n = 0; for (let i = 0; i < 7; i++) if (pl.has(addDays(w, i))) n++; return n; };
const bonusOf = () => { const b = FAM && FAM.settings && FAM.settings.bonus; return b && b.month ? b : null; };
const canGift = () => !LIVE || (FAM.api | 0) >= 5;
function giftFor(p, mk) {
  const b = bonusOf();
  if (p && b && b.month === mk && b.ids.includes(p.id) && (!(b.days > 0) || daysInWeekOf(p.id, b.week) >= b.days)) return b;
  // Dad has since set the next month's gift (the setting holds one month): the token she was given for this one still
  // says she is owed its popup, with the line he wrote if he kept it
  return p && tokenLog().some(t => t.p === p.id && t.reason === "dedication " + mk) ? { note: (b && b.note) || "" } : null;
}
let POP = null;
function monthCheck(viewer) {
  if (SANDBOX || D > 7 || !FAM || !FAM.profiles.length) return false;
  const who = viewer ? viewer.id : "dad", [py, pm] = prevMonth(Y, M);
  L.seenWin = L.seenWin || {};
  if (L.seenWin[who] === THIS_MONTH || !openPops(py, pm, viewer, false)) return false;
  L.seenWin[who] = THIS_MONTH; save();
  return true;
}
function openPops(y, m, viewer, preview, note) {
  const rk = ranking(y, m), win = rk.filter(r => r.points > 0 && placeOf(rk, r.id) === 1 && profile(r.id));
  if (!win.length) return false;
  const gift = preview ? { note } : giftFor(viewer, monthKey(y, m));
  if (viewer && !preview) { L.seenTok = L.seenTok || {}; if (L.seenTok[viewer.id] == null) L.seenTok[viewer.id] = +FAM.tokens[viewer.id] || 0; }
  POP = { y, m, viewer, preview, win, steps: ["win"].concat(gift && viewer ? ["gift"] : []), i: 0, note: (gift && gift.note) || BONUS_NOTE, back: view };
  renderPop();
  return true;
}
function popButtons() {
  const P = POP, last = P.i === P.steps.length - 1;
  if (!last) return `<button type="button" class="btn btn-primary" data-act="popNext">המשך</button>`;
  const recap = P.viewer && !P.preview && stats(P.viewer.id, P.y, P.m).played > 0;
  return `${recap ? `<button type="button" class="btn btn-primary" data-act="popRecap">לסיכום החודש שלי</button>` : ""}
    <button type="button" class="btn ${recap ? "btn-ghost" : "btn-primary"}" data-act="popNext">סגירה</button>`;
}
function renderPop() {
  const P = POP, kind = P.steps[P.i], v = P.viewer, month = MONTHS[P.m - 1];
  const tokenBtn = `<button type="button" class="btn btn-gold" data-act="popToken">${ICON.star.replace("<svg", '<svg fill="currentColor" width="18" height="18"')}<bdi dir="ltr">+1</bdi> אסימון</button>`;
  const tag = P.preview ? `<span class="chip warn">תצוגה מקדימה</span>` : "";
  if (kind === "win") {
    const top = P.win[0], first = profile(top.id), many = P.win.length > 1, mine = !!v && P.win.some(r => r.id === v.id);
    applyAura(auraOf(first)); auraMood({ calm: 0.15, energy: 1, gold: 0.5 });
    const theme = first.flavor === "stage" ? `<canvas class="stagecv" data-lit="26" data-tier="3" aria-hidden="true"></canvas>`
      : first.flavor === "routine" ? `<canvas class="appar" data-appar="4" data-e="10" data-gold="1" aria-hidden="true"></canvas>`
      : `<div class="piece"><canvas width="640" height="300" data-art="champion|${first.id}|${monthKey(P.y, P.m)}~${auraOf(first)}~5" aria-hidden="true"></canvas></div>`;
    layer.innerHTML = `<div class="ceremony winpop" role="dialog" aria-modal="true" aria-label="אלופת החודש">${tag}
      <span class="eyebrow" style="color:var(--gold)">${many ? "Champions" : "Champion"} · ${month}</span>
      <div class="luckbox winbox"><canvas class="luckcv" data-gold="1" aria-hidden="true"></canvas>
        <div class="luckavs">${P.win.map((r, i) => `<span class="luckav" style="animation-delay:${0.2 + i * 0.14}s">${wreathed(profile(r.id), P.win.length, true, 0.95 + i * 0.2)}</span>`).join("")}</div></div>
      <h2 class="display">${joinHe(P.win.map(r => esc(profile(r.id).name)))}</h2>
      <p class="muted">${mine && !many ? `${month} היה שלך. את האלופה.` : many ? `האלופות של ${month}` : `האלופה של ${month}`}</p>
      <div class="winscore"><b class="display grad-text num" data-count="${top.points}" data-dec="0" dir="ltr">${top.points}</b>
        <span class="small muted">נקודות · ${top.played} ימים · <bdi dir="ltr">${top.acc}%</bdi> דיוק</span></div>
      <div class="themebox">${theme}${many ? "" : pieceCv(first, "onstage", 'data-in="1" data-hold="1.3" data-turn="0.11"')}</div>
      <div class="coinslot" id="popcoin"></div>
      <div class="popact" id="popact">${mine ? tokenBtn : popButtons()}</div></div>`;
    const a = AURAS[auraOf(first)].c;
    setTimeout(() => { if (POP === P) sparks(innerWidth / 2, innerHeight * 0.26, [a[0], a[1], a[2], "#F2C56B", "#ffffff"], 150, 9); }, 350);
    SFX.done(); buzz([20, 60, 20]);
  } else {
    applyAura(auraOf(v)); auraMood({ calm: 0.2, energy: 0.7, gold: 0.3 });
    layer.innerHTML = `<div class="ceremony giftpop" role="dialog" aria-modal="true" aria-label="מתנה מאבא">${tag}
      <span class="eyebrow" style="color:var(--gold)">From Dad</span>
      <h2 class="display">תודה על ההתמדה</h2>
      <p class="giftnote">${esc(P.note)}</p>
      <p class="small muted">${stats(v.id, P.y, P.m).played} ימים עם משימה ב${month}</p>
      <div class="coinslot" id="popcoin"></div>
      <div class="popact" id="popact">${tokenBtn}</div></div>`;
    SFX.good();
  }
  paintArt(layer);
}
/* The tap on "+1 token": the coin spins in under the rays, and the way on appears when it has landed. */
function popToken() {
  const P = POP, box = $(".ceremony", layer), slot = $("#popcoin", layer), act = $("#popact", layer);
  if (!P || !box || box.classList.contains("coining")) return;
  const kind = P.steps[P.i];
  box.classList.add("coining");
  slot.innerHTML = `<div class="rays" aria-hidden="true"></div>${coinBox()}`;
  paintArt(slot);
  act.innerHTML = "";
  auraMood({ energy: 1, gold: 1.4 }); SFX.coin(); buzz([30, 50, 30, 50, 60]);
  if (!P.preview) claimTok(P.viewer.id, (kind === "win" ? "winner " : "dedication ") + monthKey(P.y, P.m));
  setTimeout(() => {
    if (POP !== P || !slot.isConnected) return;
    const r = slot.getBoundingClientRect();
    sparks(r.left + r.width / 2, r.top + r.height / 2, ["#F2C56B", "#FFE9B0", "#ffffff"], 170, 9); SFX.done();
    act.innerHTML = `<p class="goldline">${kind === "win" ? "אסימון האלופה, בכספת שלך" : "עוד אסימון, בכספת שלך"}</p>${popButtons()}`;
  }, 1200);
}
/* She took this token in a popup: it gets no second ceremony, now or when the Sheet's grant reaches the phone. */
function claimTok(pid, reason) {
  L.seenTok = L.seenTok || {}; L.preTok = L.preTok || {};
  const n = +FAM.tokens[pid] || 0, was = L.seenTok[pid];
  if (!tokenLog().some(t => t.p === pid && t.reason === reason)) L.preTok[pid] = (L.preTok[pid] || 0) + 1;
  else if (was != null && n > was) L.seenTok[pid] = was + 1;
  save();
}
function closePops(then) {
  const P = POP;
  POP = null; layer.innerHTML = "";
  if (P.preview || !P.viewer) { applyAura("chrome"); show("parent"); if (!P.preview) popupsFrom(1, null); return; }
  applyAura(auraOf(P.viewer)); show("home");
  if (then === "recap") openRecap(P.viewer.id, () => popupsFrom(1, P.viewer)); else popupsFrom(1, P.viewer);
}
/* Dad's card for the gift: who, how many days of the month's last full week it takes, and his line. */
/* A week of pause (Avsha, 2026-12-07: a trip, an exam week, a holiday): it cannot break the sisters' streak, and if all
 * three still play five days in it, it counts. Her own full weeks and their token know nothing of it. This week and
 * the next two, a tap each; saved at once (api 13). */
function pauseCard() {
  const cur = weekStart(TODAY), on = new Set(pauseWeeks()), weeks = [0, 1, 2].map(i => addDays(cur, 7 * i));
  const span = w => { const e = addDays(w, 6); return `${+w.slice(8)}.${+w.slice(5, 7)}–${+e.slice(8)}.${+e.slice(5, 7)}`; };
  const later = [...on].filter(w => w > weeks[2]).sort();
  const preview = `<div class="row" style="justify-content:flex-start;flex-wrap:wrap;gap:8px"><span class="small muted">החלון של אסימון ארבעת השבועות:</span>${[1, 2, 3].slice(0, Math.max(1, FAM.profiles.length)).map(n => `<button type="button" class="btn btn-ghost" data-act="weeksPreview" data-n="${n}">${n === 1 ? "לאחת" : n === 2 ? "לשתיים" : "לשלוש"}</button>`).join("")}</div>`;
  if (!canPause()) return `<section class="glass pad stack"><b class="plabel">שבוע הפסקה</b><p class="small muted">כדי לעצור שבוע צריך את הסקריפט החדש בגיליון (ראה ״מצב המערכת״).</p>${preview}</section>`;
  return `<section class="glass pad stack"><b class="plabel">שבוע הפסקה</b>
    <p class="small muted">שבוע שעוצרים לא שובר את רצף האחיות. אם שלושתן בכל זאת משחקות בו חמישה ימים, הוא נספר כמו כל שבוע. השבועות המלאים של כל אחת והאסימון שלהם לא משתנים.</p>
    <div class="seg-pick" id="pweeks">${weeks.map((w, i) => `<button type="button" data-act="pickPause" data-w="${w}" aria-pressed="${on.has(w)}">${i ? i === 1 ? "בשבוע הבא" : "בעוד שבועיים" : "השבוע"} <span class="small" dir="ltr">${span(w)}</span></button>`).join("")}</div>
    ${later.length ? `<p class="small faint">עצורים גם: ${later.map(span).map(x => `<bdi dir="ltr">${x}</bdi>`).join(", ")}</p>` : ""}
    ${preview}</section>`;
}
function bonusCard() {
  const b = bonusOf(), on = !!b && b.month === THIS_MONTH, week = lastFullWeek(Y, M), end = addDays(week, 6), days = on ? b.days : 5;
  const ids = on ? b.ids : FAM.profiles.map(p => p.id), [ny, nm] = M === 12 ? [Y + 1, 1] : [Y, M + 1];
  const span = `${+week.slice(8)}.${+week.slice(5, 7)} עד ${+end.slice(8)}.${+end.slice(5, 7)}`;
  const due = on ? b.ids.map(profile).filter(Boolean).filter(p => !(b.days > 0) || daysInWeekOf(p.id, b.week) >= b.days) : [];
  // a form he fills once a month: a fold with its state on it, as he last left it
  return pfold("set.gift", `<b class="plabel">מתנה בסוף החודש</b><span class="pgist">${on ? `<span class="chip good">מתוזמן</span>` : `<span class="chip">כבוי</span>`}</span>`, `    <p class="small muted">ב־1 ב${MONTHS[nm - 1]}, אחרי החלון של אלופת החודש, כל מי שמסומנת כאן ועמדה בתנאי מקבלת אסימון, עם המילים שלך וכפתור ״+1 אסימון״.</p>
    <div class="field"><label>מי</label><div class="seg-pick" id="bids">${FAM.profiles.map(p => `<button type="button" data-act="pickBonus" data-id="${p.id}" aria-pressed="${ids.includes(p.id)}">${esc(p.name)} <span class="small" dir="ltr">${daysInWeekOf(p.id, week)}/7</span></button>`).join("")}</div>
      <span class="small faint">ליד כל שם: כמה ימים שיחקה בשבוע של ${span}.</span></div>
    <div class="field"><label>כמה ימים מהשבוע הזה צריך בשביל המתנה</label><div class="seg-pick" id="bdays">${[0, 3, 4, 5, 6, 7].map(k => `<button type="button" data-act="pickDays" data-k="${k}" aria-pressed="${k === days}">${k || "בלי תנאי"}</button>`).join("")}</div></div>
    <div class="field"><label for="bnote">המילים שלך</label><input id="bnote" maxlength="160" value="${esc(on && b.note ? b.note : BONUS_NOTE)}"></div>
    <div class="row" style="justify-content:flex-start"><button type="button" class="btn btn-primary" data-act="saveBonus">${on ? "עדכון" : "לתזמן"}</button>
      <button type="button" class="btn btn-ghost" data-act="popPreview">תצוגה מקדימה</button>${on ? `<button type="button" class="link" data-act="cancelBonus">לבטל את המתנה</button>` : ""}</div>
    ${on ? `<p class="small faint">${due.length ? `לפי הימים עד עכשיו, יקבלו: ${joinHe(due.map(p => esc(p.name)))}.` : "לפי הימים עד עכשיו, אף אחת עוד לא עמדה בתנאי."} אפשר לשנות עד סוף החודש.</p>` : ""}`, false);
}

/* ---------- three exams above 85: the token, seen by all of us (Avsha, 2026-11-26) ----------
 * "Another 'congrats' popup, animated and personalized as possible, shared once between all of us, when the token is
 * granted." When the script grants a token for exams (the token log's "exams N"), each sister and Dad see it once,
 * the next time they open the app: her photo in a gold wreath in her colours, her three grades as medals that turn
 * in one after another and count up, and her own kind of piece (the artwork, the ribbon, the stage). She herself
 * taps "+1 token" and the coin comes in, as in the month's popup, and gets no second ceremony for it. */
let STAR = null;
function starDue(who) {
  const seen = (L.seenStar || {})[who] || {};
  return tokenLog().filter(t => t.change > 0 && /^exams \d+/.test(t.reason) && profile(t.p) && daysBetween(t.d, TODAY) <= 21 && !seen[`${t.p}|${t.reason}`])
    .sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
}
function starCheck(viewer) {
  if (SANDBOX || !FAM || !FAM.profiles.length || layer.innerHTML) return false;
  const who = viewer ? viewer.id : "dad", due = starDue(who);
  if (!due.length) return false;
  if (viewer) { L.seenTok = L.seenTok || {}; if (L.seenTok[viewer.id] == null) L.seenTok[viewer.id] = +FAM.tokens[viewer.id] || 0; }
  STAR = { steps: due, i: 0, viewer, who, preview: false, back: view };
  renderStar();
  return true;
}
/* Her three latest exams that count, the newest last: what the medals show. */
const starExams = pid => pastExams().filter(e => e.p === pid && counts(e)).slice(0, EXAMTOK.n).reverse();
function renderStar() {
  const X = STAR, t = X.steps[X.i], p = profile(t.p), v = X.viewer, mine = !!v && v.id === p.id && !X.preview;
  if (!X.preview) { L.seenStar = L.seenStar || {}; (L.seenStar[X.who] = L.seenStar[X.who] || {})[`${t.p}|${t.reason}`] = TODAY; save(); }
  applyAura(auraOf(p)); auraMood({ calm: 0.1, energy: 1, gold: 0.7 });
  const ex = X.preview && X.fake ? X.fake : starExams(p.id);
  const theme = p.flavor === "stage" ? `<canvas class="stagecv" data-lit="26" data-tier="3" aria-hidden="true"></canvas>`
    : p.flavor === "routine" ? `<canvas class="appar" data-appar="4" data-e="10" data-gold="1" aria-hidden="true"></canvas>`
    : `<div class="piece"><canvas width="640" height="300" data-art="exams|${p.id}|${t.reason}~${auraOf(p)}~5" aria-hidden="true"></canvas></div>`;
  layer.innerHTML = `<div class="ceremony winpop starpop" role="dialog" aria-modal="true" aria-label="אסימון על שלושה מבחנים">
    ${X.preview ? `<span class="chip warn">תצוגה מקדימה</span>` : ""}
    <span class="eyebrow" dir="ltr" style="color:var(--gold)">${EXAMTOK.n} exams above ${EXAMTOK.min}</span>
    <div class="luckbox starbox"><canvas class="luckcv" data-gold="1" aria-hidden="true"></canvas>
      <div class="luckavs"><span class="luckav" style="animation-delay:.25s">${wreathed(p, 1, true)}</span></div></div>
    <h2 class="display">${esc(p.name)}</h2>
    <p class="muted">${mine ? `${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}. זה שלך, ביושר.` : `${EXAMTOK.n} מבחנים מעל ${EXAMTOK.min}. כל הכבוד!`}</p>
    <div class="medals">${ex.map((e, i) => `<div class="medal" style="animation-delay:${0.7 + i * 0.28}s"><b class="num" data-count="${+e.grade}" data-dec="0">${+e.grade}</b><span>${esc(SUBJ[e.subj] || e.subj)}</span></div>`).join("")}</div>
    <div class="themebox">${theme}${pieceCv(p, "onstage", 'data-in="1" data-hold="1.6" data-turn="0.11"')}</div>
    <div class="coinslot" id="popcoin"></div>
    <div class="popact" id="popact">${mine ? `<button type="button" class="btn btn-gold" data-act="starToken">${ICON.star.replace("<svg", '<svg fill="currentColor" width="18" height="18"')}<bdi dir="ltr">+1</bdi> אסימון</button>`
      : `<button type="button" class="btn btn-primary" data-act="starNext">${X.i < X.steps.length - 1 ? "המשך" : "כל הכבוד!"}</button>`}</div></div>`;
  paintArt(layer);
  const a = AURAS[auraOf(p)].c;
  SFX.done(); buzz([20, 60, 20]);
  setTimeout(() => { if (STAR === X && X.steps[X.i] === t) comet(a); }, 450);
  setTimeout(() => { if (STAR === X && X.steps[X.i] === t) { sparks(innerWidth / 2, innerHeight * 0.26, [a[0], a[1], "#F2C56B", "#FFE9B0", "#ffffff"], 160, 9); SFX.good(); } }, 1500);
}
/* Her tap on "+1 token": the coin comes in, and the way on appears when it has landed. */
function starToken() {
  const X = STAR, box = $(".ceremony", layer), slot = $("#popcoin", layer), act = $("#popact", layer);
  if (!X || !box || box.classList.contains("coining")) return;
  const t = X.steps[X.i];
  box.classList.add("coining");
  slot.innerHTML = `<div class="rays" aria-hidden="true"></div>${coinBox()}`;
  paintArt(slot);
  act.innerHTML = "";
  auraMood({ energy: 1, gold: 1.4 }); SFX.coin(); buzz([30, 50, 30, 50, 60]);
  claimTok(t.p, t.reason);
  setTimeout(() => {
    if (STAR !== X || !slot.isConnected) return;
    const r = slot.getBoundingClientRect();
    sparks(r.left + r.width / 2, r.top + r.height / 2, ["#F2C56B", "#FFE9B0", "#ffffff"], 170, 9); SFX.done();
    act.innerHTML = `<p class="goldline">אסימון על ${EXAMTOK.n} מבחנים, בכספת שלך</p><button type="button" class="btn btn-primary" data-act="starNext">${X.i < X.steps.length - 1 ? "המשך" : "סגירה"}</button>`;
  }, 1200);
}
function closeStar() {
  const X = STAR;
  STAR = null; layer.innerHTML = "";
  if (!X) return;
  if (X.preview || !X.viewer) { applyAura("chrome"); show("parent"); if (!X.preview) popupsFrom(2, null); return; }
  applyAura(auraOf(X.viewer)); show(X.back === "parent" ? "home" : X.back);
  popupsFrom(2, X.viewer);
}

/* ---------- four full weeks: the token, seen by all of us (Avsha, 2026-12-07) ----------
 * "Do we have a popup planned for the personal full weeks reward awarding the token? As we've done with the winner
 * of the month." Every fourth full week the script grants a token ("weeks 4", "weeks 8", ...); each sister and Dad
 * see it once: her photo in a gold wreath and her four weeks lighting one after another, five days in each. Girls
 * who reach it in the same calendar week share one popup ("if 2-3 earn it the same week they share one"), and one
 * who reaches it later that week brings the popup back with her sisters of that week beside her. She herself taps
 * "+1 token" and the coin comes in, with no second ceremony (claimTok). Her own comes as she closes the day that
 * made it (L.weeksMine), before the Sheet's grant reaches the phone. */
let WEEKS = null;
const weeksKey = t => `${t.p}|${t.reason}`;
const weeksN = t => +(/\d+/.exec(t.reason) || [PATH.every])[0];
function weeksDue(who) {
  const seen = (L.seenWeeks || {})[who] || {};
  const log = tokenLog().filter(t => t.change > 0 && /^weeks \d+/.test(t.reason) && profile(t.p) && daysBetween(t.d, TODAY) <= 14);
  (L.weeksMine || []).forEach(t => { if (profile(t.p) && daysBetween(t.d, TODAY) <= 14 && !log.some(x => weeksKey(x) === weeksKey(t))) log.push(t); });
  const fresh = log.filter(t => !seen[weeksKey(t)]);
  const order = FAM.profiles.map(p => p.id), byOrder = (a, b) => order.indexOf(a.p) - order.indexOf(b.p);
  return [...new Set(fresh.map(t => weekStart(t.d)))].sort()
    .map(w => ({ week: w, all: log.filter(t => weekStart(t.d) === w).sort(byOrder), fresh: fresh.filter(t => weekStart(t.d) === w) }));
}
function weeksCheck(viewer) {
  if (SANDBOX || !FAM || !FAM.profiles.length || layer.innerHTML) return false;
  const who = viewer ? viewer.id : "dad", due = weeksDue(who);
  if (!due.length) return false;
  if (viewer) { L.seenTok = L.seenTok || {}; if (L.seenTok[viewer.id] == null) L.seenTok[viewer.id] = +FAM.tokens[viewer.id] || 0; }
  WEEKS = { steps: due, i: 0, viewer, who, preview: false, back: view };
  renderWeeks();
  return true;
}
/* Her four weeks of the token, each with the days she played in it (five or more lights all five), lit one after
 * another; the fourth in gold. Read from her rows where the phone holds them, else simply full. */
function weeksPath(pid, n, i0) {
  const played = playedDays(pid), full = [];
  for (let w = weekStart(TODAY); w >= PATH.start && full.length < PATH.every; w = addDays(w, -7)) {
    let k = 0; for (let d = 0; d < 7; d++) if (played.has(addDays(w, d))) k++;
    if (k >= POINTS.weekDays) full.unshift(Math.min(5, k));
  }
  while (full.length < PATH.every) full.unshift(5);
  return `<span class="wkpath" role="img" aria-label="${n} שבועות מלאים">${full.map((k, i) => `<i class="${i === PATH.every - 1 ? "gold" : ""}" style="animation-delay:${(i0 + i * 0.32).toFixed(2)}s">${Array.from({ length: 5 }, () => "<u></u>").join("")}</i>`).join("")}</span>`;
}
function renderWeeks() {
  const X = WEEKS, g = X.steps[X.i], v = X.viewer, girls = g.all.map(t => profile(t.p)).filter(Boolean);
  const mineT = v && !X.preview ? g.fresh.find(t => t.p === v.id) : null, others = g.fresh.filter(t => !v || t.p !== v.id).map(t => profile(t.p)).filter(Boolean);
  if (!X.preview) { L.seenWeeks = L.seenWeeks || {}; const m = L.seenWeeks[X.who] = L.seenWeeks[X.who] || {}; g.fresh.forEach(t => { m[weeksKey(t)] = TODAY; }); save(); }
  const lead = profile((g.fresh[0] || g.all[0]).p), ns = [...new Set(g.all.map(weeksN))];
  applyAura(auraOf(mineT ? v : lead)); auraMood({ calm: 0.1, energy: 1, gold: 0.8 });
  const head = ns.length === 1 ? `<bdi class="num">${ns[0]}</bdi> שבועות מלאים` : "שבועות מלאים";
  const line = mineT ? (others.length ? `ואיתך השבוע ${joinHe(others.map(p => esc(p.name)))}. חמישה ימים בכל שבוע, וזה שלכן.` : "חמישה ימים בכל שבוע, שבוע אחרי שבוע. זה שלך, ביושר.")
    : g.fresh.length > 1 ? `${joinHe(g.fresh.map(t => esc(profile(t.p).name)))} השלימו כל אחת ${PATH.every} שבועות של חמישה ימים, ואסימון לכל אחת. כל הכבוד!`
    : `${esc(profile(g.fresh[0].p).name)} השלימה ${PATH.every} שבועות של חמישה ימים, ואסימון בכספת שלה. כל הכבוד!`;
  const last = X.i === X.steps.length - 1;
  layer.innerHTML = `<div class="ceremony luckpop weekspop n${Math.min(3, girls.length)}" role="dialog" aria-modal="true" aria-label="אסימון על ${PATH.every} שבועות מלאים">
    ${X.preview ? `<span class="chip warn">תצוגה מקדימה</span>` : ""}
    <span class="eyebrow" dir="ltr" style="color:var(--gold)">${PATH.every} full weeks</span>
    <div class="luckbox"><canvas class="luckcv" data-gold="1" aria-hidden="true"></canvas>
      <div class="luckavs n${girls.length}">${girls.map((p, i) => `<span class="luckav ${g.fresh.some(t => t.p === p.id) ? "" : "was"}" style="animation-delay:${0.25 + i * 0.14}s">${wreathed(p, girls.length, true)}<b>${esc(p.name)}</b>${weeksPath(p.id, weeksN(g.all[i]), 0.9 + i * 0.2)}</span>`).join("")}</div></div>
    <h2 class="display">${head}</h2>
    <p class="muted">${line}</p>
    <div class="coinslot" id="popcoin"></div>
    <div class="popact" id="popact">${mineT ? `<button type="button" class="btn btn-gold" data-act="weeksToken">${ICON.star.replace("<svg", '<svg fill="currentColor" width="18" height="18"')}<bdi dir="ltr">+1</bdi> אסימון</button>`
      : `<button type="button" class="btn btn-primary" data-act="weeksNext">${!last ? "המשך" : "כל הכבוד!"}</button>`}</div></div>`;
  paintArt(layer);
  const a = AURAS[auraOf(lead)].c;
  SFX.done(); buzz([20, 60, 20]);
  setTimeout(() => { if (WEEKS === X && X.steps[X.i] === g) comet(a); }, 450);
  setTimeout(() => { if (WEEKS === X && X.steps[X.i] === g) { sparks(innerWidth / 2, innerHeight * 0.26, [a[0], a[1], "#F2C56B", "#FFE9B0", "#ffffff"], 160, 9); SFX.good(); } }, 2100);
}
function weeksToken() {
  const X = WEEKS, box = $(".ceremony", layer), slot = $("#popcoin", layer), act = $("#popact", layer);
  if (!X || !box || box.classList.contains("coining")) return;
  const t = X.steps[X.i].fresh.find(x => X.viewer && x.p === X.viewer.id);
  if (!t) return;
  box.classList.add("coining");
  slot.innerHTML = `<div class="rays" aria-hidden="true"></div>${coinBox()}`;
  paintArt(slot);
  act.innerHTML = "";
  auraMood({ energy: 1, gold: 1.4 }); SFX.coin(); buzz([30, 50, 30, 50, 60]);
  claimTok(t.p, t.reason);
  setTimeout(() => {
    if (WEEKS !== X || !slot.isConnected) return;
    const r = slot.getBoundingClientRect();
    sparks(r.left + r.width / 2, r.top + r.height / 2, ["#F2C56B", "#FFE9B0", "#ffffff"], 170, 9); SFX.done();
    act.innerHTML = `<p class="goldline">אסימון על ${PATH.every} שבועות מלאים, בכספת שלך</p><button type="button" class="btn btn-primary" data-act="weeksNext">${X.i < X.steps.length - 1 ? "המשך" : "סגירה"}</button>`;
  }, 1200);
}
function closeWeeks() {
  const X = WEEKS;
  WEEKS = null; layer.innerHTML = "";
  if (!X) return;
  if (X.preview || !X.viewer) { applyAura("chrome"); show("parent"); if (!X.preview) popupsFrom(POP_LUCK, null); return; }
  applyAura(auraOf(X.viewer)); show(X.back === "parent" ? "home" : X.back);
  popupsFrom(POP_LUCK, X.viewer);
}
/* Her day made her fourth full week: the popup's step, kept until the Sheet's grant replaces it (or two weeks). */
function weeksMade(pid, n) {
  if (!LIVE || SANDBOX || !n || n % PATH.every) return;
  const reason = "weeks " + n;
  L.weeksMine = (L.weeksMine || []).filter(t => daysBetween(t.d, TODAY) <= 14 && !(t.p === pid && t.reason === reason)).concat({ d: TODAY, p: pid, change: 1, reason });
  save();
}

/* ---------- the fact of the day (Avsha, 2026-11-26) ----------
 * "A shared daily popup once when opening the app with an interesting fact of the day, a general fact not from their
 * classes ... something impressive they can share with their friends", with a picture. data/facts.json lists the
 * facts in order from a start date, so on a given day all of us read the same one; each of us sees its popup once
 * that day, and it stays as a card on the home screen (and on Dad's Today). On an opening that already showed another
 * popup the fact is not a second one in a row: it is on the card, and its popup comes at the day's next opening.
 * Nothing of it touches the Sheet.
 * Each fact: { id, cat, title, text, credit }, its picture data/facts/<id>.webp. Facts are added at the end of the
 * list, before it runs out; if it does run out it goes round again from the first. */
const FACT_CAT = { space: "Space", animals: "Animals", body: "The human body", earth: "Planet Earth", physics: "Physics", numbers: "Numbers", invent: "Inventions", history: "History" };
let FACTS = null, FACT = null, FACTS_READY = Promise.resolve();
async function loadFacts() {
  if (window.FQ_FACTS) { FACTS = window.FQ_FACTS; return; }   // the preview file carries them
  try { const r = await fetch(new URL("data/facts.json", location.href).href, { cache: "no-cache" }); if (r.ok) FACTS = await r.json(); } catch (e) { /* the next opening */ }
  const f = factOf(TODAY);
  if (f) new Image().src = factImg(f);   // on the phone before its popup opens
}
function factOf(day) {
  if (!FACTS || !Array.isArray(FACTS.facts) || !FACTS.facts.length) return null;
  const k = daysBetween(FACTS.start, day), n = FACTS.facts.length;
  return k < 0 ? null : FACTS.facts[k % n];
}
const factImg = f => (window.FQ_FACT_BASE || new URL("data/facts/", location.href).href) + f.id + ".webp";
function factCheck(viewer) {
  if (SANDBOX || layer.innerHTML) return false;
  const f = factOf(TODAY), who = viewer ? viewer.id : "dad";
  if (!f) return false;
  L.seenFact = L.seenFact || {};
  if (L.seenFact[who] === TODAY) return false;
  L.seenFact[who] = TODAY; save();
  openFact(f, viewer);
  return true;
}
/* The facts reached the phone after the popups of the opening were gone through (while one is still open, its
 * closing comes to the fact by itself). */
function factLate() {
  if (!BOOTED || layer.innerHTML || SANDBOX || PICK || waiting()) return;
  if (L.parent || view === "parent") { if (parentOK && view === "parent") factCheck(null); return; }
  const p = me();
  if (p && ["home", "know", "board", "vault", "me"].includes(view)) factCheck(p);
}
function openFact(f, viewer) {
  const X = FACT = { f, viewer, file: null };
  layer.innerHTML = `<div class="ceremony factpop" role="dialog" aria-modal="true" aria-label="העובדה של היום">
    <span class="eyebrow" dir="ltr">Fact of the day · ${FACT_CAT[f.cat] || "Did you know"}</span>
    <figure class="factfig"><img src="${esc(factImg(f))}" alt="" onload="this.parentNode.classList.add('in')" onerror="this.parentNode.classList.add('none')">
      ${f.credit ? `<figcaption dir="ltr">${esc(f.credit)}</figcaption>` : ""}</figure>
    <h2 class="display">${esc(f.title)}</h2>
    <p class="facttext">${esc(f.text)}</p>
    <div class="factacts"><button type="button" class="btn btn-primary" data-act="factClose">מגניב</button>
      <button type="button" class="btn btn-ghost" data-act="factShare">${ICON.share.replace("<svg", '<svg width="18" height="18"')} לשתף</button></div></div>`;
  auraMood({ calm: 0.25, energy: 0.6 });
  // the picture to share is made now: a share sheet opens only straight from her tap, with no waiting in between
  factPicture(f).then(file => { if (FACT === X) X.file = file; }).catch(() => {});
}
function closeFact() {
  const X = FACT;
  FACT = null; layer.innerHTML = "";
  if (X && view === "home") setTimeout(tokenCheck, 300);
}
/* The fact as one picture, 1080 wide, for WhatsApp and the like: its photo, the headline, the text and the photo's
 * credit (a licence asks that the credit travel with the photo). A JPEG: WhatsApp takes a WebP for a sticker. */
function factPicture(f) {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onerror = () => fail(new Error("no picture"));
    img.onload = () => {
      try {
        const W = 1080, PH = 720, pad = 64, cv = document.createElement("canvas"), c = cv.getContext("2d");
        const wrap = (text, font, max) => { c.font = font; const out = []; let line = "";
          String(text).split(/\s+/).forEach(w => { const t = line ? line + " " + w : w; if (line && c.measureText(t).width > max) { out.push(line); line = w; } else line = t; });
          if (line) out.push(line); return out; };
        const fT = '400 68px Bellefair, "Frank Ruhl Libre", serif', fB = '400 40px Heebo, Arial, sans-serif';
        cv.width = W; cv.height = 10;
        const title = wrap(f.title, fT, W - pad * 2), body = wrap(f.text, fB, W - pad * 2);
        const H = PH + 56 + title.length * 76 + 22 + body.length * 58 + 96;
        cv.height = H;
        c.fillStyle = "#0B0B12"; c.fillRect(0, 0, W, H);
        const k = Math.max(W / img.naturalWidth, PH / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
        c.drawImage(img, (W - w) / 2, (PH - h) / 2, w, h);
        const g = c.createLinearGradient(0, PH - 200, 0, PH); g.addColorStop(0, "rgba(11,11,18,0)"); g.addColorStop(1, "#0B0B12");
        c.fillStyle = g; c.fillRect(0, PH - 200, W, 200);
        c.fillStyle = "#0B0B12"; c.fillRect(0, PH, W, H - PH);
        c.direction = "rtl"; c.textAlign = "right"; c.textBaseline = "top";
        let y = PH + 30;
        c.fillStyle = "#F4F2FA"; c.font = fT; title.forEach(t => { c.fillText(t, W - pad, y); y += 76; });
        y += 22; c.fillStyle = "#B9B5CC"; c.font = fB; body.forEach(t => { c.fillText(t, W - pad, y); y += 58; });
        c.direction = "ltr"; c.textAlign = "left"; c.fillStyle = "#6E6A84"; c.font = '400 24px Heebo, Arial, sans-serif';
        if (f.credit) c.fillText(f.credit, pad, H - 58);
        cv.toBlob(b => b ? done(new File([b], "fact-" + f.id + ".jpg", { type: "image/jpeg" })) : fail(new Error("no blob")), "image/jpeg", 0.88);
      } catch (e) { fail(e); }
    };
    img.src = factImg(f);
  });
}
/* Sharing: the picture through the phone's share sheet when it takes files, else the words; with no share sheet,
 * WhatsApp's own link. The app's address is never shared: it carries the family code. */
function factShare() {
  if (!FACT) return;
  const f = FACT.f, text = f.title + "\n" + f.text, file = FACT.file;
  if (navigator.share) {
    const withFile = file && navigator.canShare && navigator.canShare({ files: [file] });
    navigator.share(withFile ? { files: [file], text: f.title } : { text }).catch(() => {});
    return;
  }
  window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
}
/* The day's fact as a card: on her home screen, and at the foot of Dad's Today. */
function factRow() {
  const f = SANDBOX ? null : factOf(TODAY);
  if (!f) return "";
  return `<button type="button" class="glass factcard" data-act="factOpen"><img src="${esc(factImg(f))}" alt="" loading="lazy" onerror="this.remove()">
    <span><span class="eyebrow" dir="ltr">Fact of the day · ${FACT_CAT[f.cat] || ""}</span><b>${esc(f.title)}</b></span></button>`;
}

/* ---------- good luck (Avsha, 2026-11-26) ----------
 * "An auto-triggered popup that wishes good luck on a test a day before the test is held and appears once for all
 * of us, showing the profile pic/s, name/s and בהצלחה במבחן ב(מקצוע) מחר, with a nice animation and graphic."
 * The day before an exam in the Tests tab, each sister and Dad see it the first time they open the app: her photo
 * (the twins side by side when they sit the same exam on the same day) inside a laurel wreath that grows leaf by
 * leaf in her colours, the wish, and the day. Once per person and exam (L.seenLuck); someone who did not open the
 * app that day sees it on the exam's own morning instead, worded "today". Dad can see one from his Exams card. */
let LUCK = null;
const luckId = t => `${t.date}|${t.subj}|${t.p}`;
function luckDue(who) {
  const seen = (L.seenLuck || {})[who] || {}, groups = {};
  tests().filter(t => profile(t.p) && (t.date === TODAY || t.date === addDays(TODAY, 1)) && !seen[luckId(t)]).forEach(t => {
    const g = groups[t.date + "|" + t.subj] || (groups[t.date + "|" + t.subj] = { date: t.date, subj: t.subj, who: [], notes: [] });
    if (!g.who.includes(t.p)) g.who.push(t.p);
    if (t.note && !g.notes.includes(t.note)) g.notes.push(t.note);
  });
  const order = FAM.profiles.map(p => p.id);
  return Object.values(groups).map(g => Object.assign(g, { who: g.who.sort((a, b) => order.indexOf(a) - order.indexOf(b)) }))
    .sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.subj < b.subj ? -1 : 1));
}
function luckCheck(viewer) {
  if (SANDBOX || !FAM || !FAM.profiles.length || layer.innerHTML) return false;
  const who = viewer ? viewer.id : "dad", steps = luckDue(who);
  // what is past is forgotten, so the list does not grow
  if (L.seenLuck && L.seenLuck[who]) { Object.keys(L.seenLuck[who]).forEach(k => { if (k.slice(0, 10) < TODAY) delete L.seenLuck[who][k]; }); }
  if (!steps.length) return false;
  LUCK = { steps, i: 0, viewer, who, preview: false, back: view };
  renderLuck();
  return true;
}
function renderLuck() {
  const X = LUCK, g = X.steps[X.i], v = X.viewer, girls = g.who.map(profile).filter(Boolean), today = g.date === TODAY && !X.preview;
  const mine = !!v && g.who.includes(v.id), when = today ? "היום" : "מחר", subj = SUBJ[g.subj] || g.subj;
  if (!X.preview) { L.seenLuck = L.seenLuck || {}; const m = L.seenLuck[X.who] = L.seenLuck[X.who] || {}; g.who.forEach(id => { m[luckId({ date: g.date, subj: g.subj, p: id })] = 1; }); save(); }
  applyAura(auraOf(girls[0])); auraMood({ calm: 0.1, energy: 0.9, gold: 0.25 });
  const line = mine ? (girls.length > 1 ? "בהצלחה לשתיכן. כולנו מחזיקים אצבעות." : "כולנו מחזיקים לך אצבעות.")
    : girls.length > 1 ? `${joinHe(girls.map(p => esc(p.name)))} נבחנות ${when}. שווה לאחל להן בהצלחה.` : `${esc(girls[0].name)} נבחנת ${when}. שווה לאחל לה בהצלחה.`;
  const last = X.i === X.steps.length - 1;
  layer.innerHTML = `<div class="ceremony luckpop n${Math.min(3, girls.length)}" role="dialog" aria-modal="true" aria-label="בהצלחה במבחן">
    ${X.preview ? `<span class="chip warn">תצוגה מקדימה</span>` : ""}
    <span class="eyebrow">Good luck</span>
    <div class="luckbox"><canvas class="luckcv" aria-hidden="true"></canvas>
      <div class="luckavs n${girls.length}">${girls.map((p, i) => `<span class="luckav" style="animation-delay:${0.25 + i * 0.14}s">${wreathed(p, girls.length, false)}<b>${esc(p.name)}</b></span>`).join("")}</div></div>
    <h2 class="display">בהצלחה במבחן ב${esc(subj)} ${when}!</h2>
    <p class="muted">${line}</p>
    <p class="small faint luckwhen">${emb(g.subj)}${dateHe(g.date)}${g.notes.length ? ` · ${g.notes.map(esc).join(" · ")}` : ""}</p>
    <button type="button" class="btn btn-primary" data-act="luckNext">${!last ? "המשך" : mine ? "תודה" : "בהצלחה!"}</button></div>`;
  paintArt(layer);
  const a = AURAS[auraOf(girls[0])].c;
  SFX.good(); buzz([15, 40, 15]);
  setTimeout(() => { if (LUCK === X && X.steps[X.i] === g) comet(a); }, 500);
  setTimeout(() => {
    const cv = $(".luckcv", layer);
    if (LUCK !== X || X.steps[X.i] !== g || !cv) return;
    const r = cv.getBoundingClientRect();
    sparks(r.left + r.width / 2, r.top + r.height * 0.4, [a[0], a[1], a[2], "#F2C56B", "#ffffff"], 110, 8); SFX.done();
  }, 1500);
}
function closeLuck() {
  const X = LUCK;
  LUCK = null; layer.innerHTML = "";
  if (!X) return;
  if (X.preview || !X.viewer) { applyAura("chrome"); show("parent"); if (!X.preview) popupsFrom(POP_NEWS, null); return; }
  applyAura(auraOf(X.viewer)); show(X.back === "parent" ? "home" : X.back);
  popupsFrom(POP_NEWS, X.viewer);
}
/* Motes rising behind the photos, in the colours on screen (or gold). The wreath itself is each photo's own
 * (wreathed, liveWreath). */
function liveLuck(cv) {
  const { ctx, W, H } = sized(cv);
  const cols = cv.dataset.gold === "1" ? ["#F2C56B", cssVar("--a1") || "#A855F7", "#FFE9B0"] : [cssVar("--a1") || "#A855F7", cssVar("--a2") || "#EC4899", cssVar("--a3") || "#6366F1"];
  const motes = Array.from({ length: 26 }, (_, i) => { const r = rng(hash("mote" + i)); return { x: r() * W, s: 1 + r() * 2.2, v: 14 + r() * 22, p: r() * 10, c: i % 4 === 3 ? "#ffffff" : cols[i % 3], sw: 6 + r() * 12 }; });
  animate(cv, t => {
    ctx.clearRect(0, 0, W, H);
    motes.forEach(m => {
      const life = ((t * m.v / (H + 20)) + m.p) % 1, y = H + 10 - life * (H + 20);
      ctx.globalAlpha = Math.sin(life * Math.PI) * 0.5; ctx.fillStyle = m.c;
      ctx.beginPath(); ctx.arc(m.x + Math.sin(t * 0.8 + m.p * 7) * m.sw, y, m.s, 0, 7); ctx.fill();
    });
    ctx.globalAlpha = 1;
  }, 40);
}

/* ---------- the formula sheet (the eldest, 2026-11-22) ----------
 * In a math test her class is handed a sheet of formulas, and the app asked the same questions without it: her
 * example was "what can be said of x² + 2x + 5 = 0?", which wants the roots' formula. A math question now has a
 * "formulas" button that opens the sheet over it: what the Ministry's sheet gives for the topics her class has
 * reached, and no more (the rule about the sign under the root is hers to know). The whole sheet every time, as in
 * the test: picking the formula is part of the question. Add a section when a topic with formulas opens. */
const FORMULAS = {
  "g10-math": [
    ["אלגברה", [["נוסחאות הכפל המקוצר", "{(a ± b)² = a² ± 2ab + b²}"], ["", "{(a + b)(a − b) = a² − b²}"],
                ["שורשי המשוואה {ax² + bx + c = 0}", "{x₁,₂ = (−b ± √(b² − 4ac)) / 2a}"]]],
    ["הישר", [["שיפוע דרך שתי נקודות", "{m = (y₂ − y₁) / (x₂ − x₁)}"], ["משוואת הישר", "{y = mx + n}"],
              ["ישר ששיפועו {m} דרך {(x₁, y₁)}", "{y − y₁ = m(x − x₁)}"], ["ישרים מקבילים", "{m₁ = m₂}"], ["ישרים מאונכים", "{m₁ · m₂ = −1}"]]],
    ["נקודות", [["אמצע קטע", "{x = (x₁ + x₂) / 2}   {y = (y₁ + y₂) / 2}"], ["מרחק בין שתי נקודות", "{d = √((x₂ − x₁)² + (y₂ − y₁)²)}"]]],
    ["גאומטריה", [["משפט פיתגורס", "{a² + b² = c²}"], ["שטח משולש", "{S = (a · h) / 2}"], ["שטח מקבילית", "{S = a · h}"],
                  ["שטח מעוין", "{S = (d₁ · d₂) / 2}"], ["שטח טרפז", "{S = ((a + b) · h) / 2}"]]],
    ["סטטיסטיקה", [["ממוצע", "{x̄ = (x₁f₁ + x₂f₂ + … + xₙfₙ) / N}"], ["סטיית תקן", "{S = √(((x₁−x̄)²f₁ + … + (xₙ−x̄)²fₙ)/N)}"]]]
  ]
};
function openFormulas(pool) {
  const f = FORMULAS[pool];
  if (!f || $(".formbg")) return;
  const el = document.createElement("div");
  el.className = "sheet-bg formbg"; el.dataset.act = "closeFormulas";
  el.innerHTML = `<div class="sheet formulas" role="dialog" aria-modal="true" aria-label="דף נוסחאות"><h3>דף נוסחאות</h3>
    ${f.map(([head, list]) => `<section><span class="eyebrow">${esc(head)}</span>${list.map(([name, text]) => `<div class="frow">${name ? `<span class="small muted">${fmt(name)}</span>` : ""}<span class="fx" dir="ltr">${fmt(text).replace(/[₀-₉ₙ]/g, c => `<sub>${c === "ₙ" ? "n" : "₀₁₂₃₄₅₆₇₈₉".indexOf(c)}</sub>`)}</span></div>`).join("")}</section>`).join("")}
    <button type="button" class="btn btn-primary wide" data-act="formulasDone">חזרה לשאלה</button></div>`;
  document.body.appendChild(el);
}

/* ---------- the quest ---------- */
let Q = null;
/* A round is the day's five (and a revenge round) or a practice round. Its queue is the items in order, and a
 * question answered wrong joins the end of it again, until she gets it right (Avsha, 2026-11-14: tapping at random
 * finished a day in seconds and nothing made her read the explanation; now reading it is the quickest way out).
 * Only the first answer is recorded and scored, with the seconds it took. */
function newRound(kind, p, items) {
  return { kind, pid: p.id, items, queue: items.map((_, k) => k), i: 0, res: [], secs: [], fixed: [], combo: 0,
           fifty: false, halfAt: -1, locked: false, t0: 0, form: "choice", ord: null, typed: "", m: null, flags: [], taps: [] };
}
const idsOf = items => items.map(it => it.q.id).join();
const cur = () => Q.items[Q.queue[Q.i]];
const again = () => Q.queue.indexOf(Q.queue[Q.i]) < Q.i;
const tryNo = () => Q.queue.slice(0, Q.i + 1).filter(k => k === Q.queue[Q.i]).length;
function startQuest() {
  const p = me();
  if (waiting()) { if (!waitCue()) toast("רגע, מתעדכן…"); return; }
  if (playedOn(p.id, TODAY)) { show("home"); return; }
  const set = dailySet(p, TODAY), rev = revengeFor(p, TODAY, set);
  const items = set.map(q => ({ q, rev: false }));
  if (rev) items.push({ q: rev, rev: true });
  Q = newRound("day", p, items);
  const sv = L.progress[p.id];
  if (sv && sv.date === TODAY && sv.ids === idsOf(items)) {
    Object.assign(Q, { i: sv.i, res: sv.res || [], secs: sv.secs || [], fixed: sv.fixed || [], fifty: !!sv.fifty, combo: sv.combo || 0,
                       halfAt: sv.halfAt == null ? -1 : sv.halfAt, flags: sv.flags || [], taps: sv.taps || [] });
    // progress kept by the version before the redo round: what she had missed still comes back
    Q.queue = Array.isArray(sv.queue) ? sv.queue : Q.queue.concat(Q.queue.filter(k => k < sv.i && !Q.res[k]));
    // She answered and left before "next": she has seen the answer, so the round moves on. (It used to show the
    // question again, unanswered: miss, look, leave, come back and get it right.)
    if (sv.locked) { if (Q.i >= Q.queue.length - 1) { finishQuest(); return; } Q.i++; }
  }
  renderQuestion();
}
/* The round opens out of the button that started it: a disc of her colours floods out from where the button was
 * (r, read before the screen changed) and thins away over the first question. It is a picture over the page that
 * takes no taps. The first version clipped the round itself to a growing circle, and a clip also cuts taps: a quick
 * tap outside the circle in the first half second was lost (found by the live test, 2026-11-14). */
function iris(r) {
  const q = $(".quiz", layer);
  if (!q || REDUCED) return;
  const x = r.left + r.width / 2, y = r.top + r.height / 2, d = 2.3 * Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const f = document.createElement("div");
  f.className = "irisfx"; f.style.cssText = `left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px`;
  document.body.appendChild(f); setTimeout(() => f.remove(), 800);
  q.classList.add("iris");
}
function startPractice() {
  if (waiting()) { if (!waitCue()) toast("רגע, מתעדכן…"); return; }
  const p = me(), set = practiceSet(p);
  if (!set.length) { toast("אין כרגע מה לתרגל. מחר יהיו שאלות חדשות."); return; }
  Q = newRound("practice", p, set.map(q => ({ q, rev: false })));
  renderQuestion();
}
/* The lesson's first screen: the idea and an example worked through. Its questions are a round of kind "fix". */
function startFix() {
  if (waiting()) { if (!waitCue()) toast("רגע, מתעדכן…"); return; }
  const p = me(), fx = fixOffer(p);
  if (!fx) { show("home"); return; }
  Q = newRound("fix", p, fx.set.map(q => ({ q, rev: false })));
  Q.topic = fx.st.topic;
  const ex = fx.example;
  auraMood({ calm: 1, energy: 0.2 });
  layer.innerHTML = quizShell(`
    <div class="row"><span class="eyebrow">Focus · ${SUBJ[subjOf(fx.st.pool)]}</span><button type="button" class="round" data-act="closeQuiz" aria-label="סגירה">${ICON.close}</button></div>
    <h2 class="display fixhead">${esc(fx.st.topic)}</h2>
    ${moveBox(fx.st.pool, fx.st.topic)}
    ${fx.idea ? `<section class="glass pad stack"><span class="eyebrow">The idea</span><ul class="idea">${fx.idea.map(t => `<li>${fmt(t)}</li>`).join("")}</ul></section>` : ""}
    ${ex ? `<section class="glass pad stack"><span class="eyebrow">Worked example</span>
      <p class="exq" ${ex.ltr ? 'dir="ltr"' : ""}>${fmt(ex.q)}</p>${figOf(ex, "any")}
      <p>התשובה: <b dir="${optDir(ex.options[0])}">${fmt(ex.options[0])}</b></p>
      <p class="muted" ${ex.ltr ? 'dir="ltr"' : ""}>${fmt(ex.explain)}</p></section>` : ""}
    <button type="button" class="btn btn-primary wide" data-act="fixGo">הבנתי, לשאלות</button>
    <p class="small faint" style="text-align:center">${fx.set.length === 1 ? "שאלה אחת" : `${fx.set.length} שאלות`}, מהקלה לקשה.${POINTS.lesson ? ` חיזוק שהושלם שווה ${POINTS.lesson} נקודות.` : ""}</p>`);
  $(".quiz-in", layer).classList.add("reveal"); movePlay(layer);
}
function keepProgress() {
  if (Q.kind !== "day") return;
  L.progress[Q.pid] = { date: TODAY, ids: idsOf(Q.items), queue: Q.queue, i: Q.i, res: Q.res, secs: Q.secs, fixed: Q.fixed,
                        fifty: Q.fifty, halfAt: Q.halfAt, combo: Q.combo, locked: Q.locked, flags: Q.flags, taps: Q.taps };
  save();
}
/* "We have not learned this yet" (Avsha, 2026-11-22: the twins' math is not yet limited to what their class has
 * reached, and a girl has no way to say so but to complain): a mark she can put on any question, before or after
 * answering. She answers it all the same and it counts as any other. The mark goes to the Sheet with her answer
 * (the question's text, so the evening email can quote it), and Dad's Today lists the last two weeks' marks. The
 * script keeps it from version 4 on, so the button waits for that. */
const FLAG = { days: 30 };
const canFlag = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 4;
const flagText = on => on ? "סימנת שעוד לא למדתן את זה. אבא יראה, ועדיין צריך לענות." : "עוד לא למדנו את זה";
/* How a question is asked (Avsha, 2026-11-14: four options are only recognised, and a tap at random is right a
 * quarter of the time).
 * Typed: a math question whose four options are plain numbers, with the same "x =" before them or unit after, is
 * answered on a number pad; "which of the following" questions and thousands written with a comma stay options,
 * and a question with "choice": true in its bank does too.
 * Match: a "What does “word” mean?" question becomes four words to pair with their meanings, hers and three more
 * of her own share; it is right only with no wrong pair.
 * 50:50 on a typed question shows it with two of its options. */
const NUM_OPT = /^\{?\s*((?:[a-zA-Z]\s*=\s*)?)([-−]?\d+(?:\.\d+)?)\s*([^\d{}]*?)\s*\}?$/;
function typedOf(q) {
  if (q.choice || subjOf(q.pool) !== "math" || /הבאים|הבאות|בקירוב/.test(q.q)) return null;
  const m = q.options.map(o => NUM_OPT.exec(o)), tidy = x => x.replace(/\s+/g, " ").trim();
  if (m.some(x => !x)) return null;
  const pre = tidy(m[0][1]), suf = m[0][3];
  if (m.some(x => tidy(x[1]) !== pre || x[3] !== suf)) return null;
  return { pre, suf, val: parseFloat(m[0][2].replace("−", "-")) };
}
const VOCAB = /^What does [“"](.+?)[”"] mean\??$/;
function matchOf(prof, q) {
  const m = VOCAB.exec(q.q);
  if (!m || optDir(q.options[0]) !== "rtl") return null;
  const pairs = [{ a: m[1], b: q.options[0] }];
  const cand = shuffle(shareOf(prof, q.pool).filter(x => x.id !== q.id && studied(prof, x)), rng(hash("match|" + q.id + "|" + prof.id + "|" + TODAY)));
  for (const x of cand) {
    const w = VOCAB.exec(x.q);
    if (!w || optDir(x.options[0]) !== "rtl" || pairs.some(y => y.a === w[1] || y.b === x.options[0])) continue;
    // A fifth meaning that belongs to none of the four words (Avsha, 2026-11-22: in their first eleven days all
    // three got every matching right, 20 of 20, since the last pair of four is given away by the other three).
    if (pairs.length === 4) { pairs.decoy = x.options[0]; break; }
    pairs.push({ a: w[1], b: x.options[0] });
  }
  return pairs.length === 4 ? pairs : null;
}
/* ---------- English by ear (2026-12-17) ----------
 * All their English was read: nothing was ever heard or spelled, and matching a word to its meaning was right nearly
 * every time. With the phone's own English voice (no file, no cost) some of the same questions are asked by ear:
 *  - a word she has answered before, she hears and spells, with its meaning before her, from its letters and two more
 *    ("spell"; every second time it comes, so that matching stays too);
 *  - one new word in three she hears and picks its meaning, the word itself shown only after ("hear");
 *  - one short text in three is read to her and the question asked, the text a tap away ("listen").
 * Which it is follows from the question, the girl and the day, so a round left and opened again asks it the same way.
 * Never with the app's sounds off, on a phone with no English voice, in a rehearsal of an exam, or on a day she said she
 * cannot listen now (the crossed speaker, L.earOff): the question is then asked as it always was. A voice that does not
 * begin within EAR.wait is taken for none that day. What the phone did goes with its report (tele). */
const EAR = { hear: 3, listen: 3, wait: 4000, min: 3, max: 10, extra: 2 };
const READ_Q = /^Read: [“"]([^”"]+)[”"]\s+([^“”"]+)$/;
const spellOf = q => { const m = VOCAB.exec(q.q), w = m && /^((?:to|an?) )?([a-z]+)$/.exec(m[1]); return w && w[2].length >= EAR.min && w[2].length <= EAR.max ? { pre: w[1] || "", w: w[2], all: m[1] } : null; };
const canHear = () => L.sound && L.earOff !== TODAY && enVoices().length > 0;
function earOf(prof, q) {
  if (subjOf(q.pool) !== "eng" || !canHear()) return null;
  const turn = hash(`ear|${q.id}|${prof.id}`);
  if (VOCAB.test(q.q) && optDir(q.options[0]) === "rtl") {
    const met = rows().filter(r => r.p === prof.id && r.q === q.id && r.d < TODAY).length;
    if (met) return spellOf(q) && (turn + met) % 2 === 0 ? "spell" : null;
    return turn % EAR.hear === 0 ? "hear" : null;
  }
  return READ_Q.test(q.q) && turn % EAR.listen === 0 ? "listen" : null;
}
const EAR_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
/* what is said aloud for a question asked by ear */
const earText = q => Q.ear === "listen" ? READ_Q.exec(q.q)[1] : VOCAB.exec(q.q)[1];
function earSay(slow) {
  const q = cur().q, b = $(".earb", layer), X = Q, at = Q.i, my = earSay.n = (earSay.n | 0) + 1; let begun = false;   // a second tap cancels the first asking, whose wait must then say nothing
  if (!b) return;
  try {
    const u = new SpeechSynthesisUtterance(plain(earText(q))); u.lang = "en-US"; u.rate = slow ? 0.6 : 0.88;
    u.onstart = () => { begun = true; b.classList.add("on"); const t = tele(); if (t.ear !== "ok") { t.ear = "ok"; t.due = true; save(); setTimeout(teleSend, 3000); } };
    u.onend = u.onerror = () => b.classList.remove("on");
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (err) { /* falls to the wait below */ }
  setTimeout(() => { if (begun || my !== earSay.n || Q !== X || Q.i !== at || Q.locked || !b.isConnected || document.hidden) return; tele().ear = "silent"; tele().due = true; earStop(); teleSend(); }, EAR.wait);
}
/* she cannot listen now, or nothing is heard: the same question in writing, and so for the rest of the day */
function earStop() { if (!Q || !Q.ear || Q.locked) return; L.earOff = TODAY; save(); try { speechSynthesis.cancel(); } catch (e) { /* none */ } renderQuestion(true); }
/* spelling: the letters go into the word's places in the order she taps them; a tap on a letter in place takes it back */
function spellTiles(q, n) {
  const w = spellOf(q).w, r = rng(hash(`spell|${q.id}|${Q.pid}|${TODAY}|${n}`)), more = [..."aeioulnrstdcmphgb"].filter(c => !w.includes(c));
  return shuffle([...w].concat(shuffle(more, r).slice(0, EAR.extra)), r);
}
function spellTap(b) {
  if (Q.locked || Q.form !== "spell" || b.disabled) return;
  const w = spellOf(cur().q).w, S = Q.sp; SFX.tap();
  if (b.dataset.slot != null) { const i = +b.dataset.slot; if (i >= S.length) return; const k = S.splice(i, 1)[0]; $(`.sptile[data-k="${k}"]`, layer).disabled = false; }
  else { if (S.length >= w.length) return; S.push(+b.dataset.k); b.disabled = true; }
  $$(".spslot", layer).forEach((s, i) => { s.textContent = S[i] == null ? "" : Q.tiles[S[i]]; s.classList.toggle("full", S[i] != null); });
  $("#spGo", layer).disabled = S.length < w.length;
}
function spellGo() {
  if (Q.locked || Q.form !== "spell") return;
  const s = spellOf(cur().q), said = Q.sp.map(k => Q.tiles[k]).join(""), ok = said === s.w, box = $(".spword", layer);
  if (said.length < s.w.length) return;
  keepTap(said); box.classList.add(ok ? "right" : "wrong");
  $$(".sptiles, .numrow", layer).forEach(x => x.remove()); $$(".spslot", layer).forEach(x => { x.disabled = true; });
  settle(ok, box, ok ? "" : s.all);
}
const orderOf = (q, n) => shuffle([0, 1, 2, 3], rng(hash(TODAY + "|" + Q.pid + "|" + q.id + (n > 1 ? "|" + n : ""))));
function quizShell(inner) { return `<div class="quiz" role="dialog" aria-modal="true" aria-label="המשימה של היום"><div class="aura calm" aria-hidden="true"><i></i><i></i><i></i></div><div class="quiz-in">${inner}</div></div>`; }
function segs() {
  const at = Q.queue[Q.i], redo = again();
  return `<div class="segs">${Q.items.map((it, k) => {
    const st = Q.res[k] == null ? (k === at ? "cur" : "") : Q.res[k] ? "done" : Q.fixed[k] ? "done fixed" : "done bad";
    return `<span class="seg ${it.rev ? "rev" : ""} ${st} ${redo && k === at ? "now" : ""}"><i></i></span>`;
  }).join("")}</div>`;
}
/* ---------- a sketch for a graph question (the eldest, 2026-12-16) ----------
 * Her words, by Dad: "in math questions that describes an x/y graph or will include the graph if appeared in a test or
 * worksheet, please add a sketch of the graph and lines to them (as we done with formulas)". A question's `fig`
 * (data/README.md) names what is in the picture: points, lines, segments, a shape, a parabola; figSVG draws it on a pair
 * of axes, under the question. It is a sketch as a teacher draws one on the board: true in its shape, with no grid and no
 * numbers on the axes, so nothing can be read off it, and a label says only what the question says ("(1, k)" stands
 * where k really is). The line she is asked for is not drawn (its lean alone rules out half the answers), and a
 * question whose picture alone would answer it (in how many points do they meet, are they perpendicular) has none. Each label is set where it touches the least (place); each line has a colour of its own,
 * four that stay apart for every eye, and the words stay in the text's ink.
 * A sketch with `grid` is the other kind (the twins, 2026-12-17: their class's coordinate system, where reading a
 * point's place off the grid is the skill asked for): a line and a number at every unit, and points named by a letter. */
function figSVG(f) {
  if (f.geo) return geoSVG(f.geo);
  if (f.table) return tableFig(f.table);
  if (f.bars) return barsSVG([].concat(f.bars));
  const W = 320, H = 204, PAD = 27, E = 7, FS = 12.5;   // low, so that the answers stay on a phone's first screen
  const r1 = v => Math.round(v * 10) / 10;
  const L = (f.lines || []).map(l => l.p ? l.p : l.x != null ? [l.x, 0, l.x, 1] : [0, l.b, 1, l.m + l.b]);
  const pars = f.par || [], pts = f.pts || [], segs = f.segs || [], poly = f.poly || [];
  const pv = (q, x) => q.a * x * x + q.b * x + q.c;
  let x0, x1, y0, y1;
  if (f.win) [x0, x1, y0, y1] = f.win;
  else {   // the window holds the origin and everything the picture names: points, where a line meets the axes and another line
    const P = [[0, 0]];
    pts.forEach(p => P.push([p[0], p[1]]));
    segs.forEach(s => P.push([s[0], s[1]], [s[2], s[3]]));
    poly.forEach(p => P.push(p));
    (f.lines || []).forEach(l => { if (l.p) P.push([l.p[0], l.p[1]], [l.p[2], l.p[3]]); else if (l.x != null) P.push([l.x, 0]); else { P.push([0, l.b]); if (l.m) P.push([-l.b / l.m, 0]); } });
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], rx = a[2] - a[0], ry = a[3] - a[1], sx = b[2] - b[0], sy = b[3] - b[1], den = rx * sy - ry * sx;
      if (Math.abs(den) > 1e-9) { const t = ((b[0] - a[0]) * sy - (b[1] - a[1]) * sx) / den; P.push([a[0] + t * rx, a[1] + t * ry]); }
    }
    pars.forEach(q => { const vx = -q.b / (2 * q.a), disc = q.b * q.b - 4 * q.a * q.c, half = disc > 0 ? Math.sqrt(disc) / Math.abs(2 * q.a) : 0;
      const d = Math.max(half * 1.45, Math.abs(vx) * 1.15, 1.5 / Math.sqrt(Math.abs(q.a)));
      P.push([vx, pv(q, vx)], [0, q.c], [vx - d, pv(q, vx - d)], [vx + d, pv(q, vx + d)]); });
    const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
    x0 = Math.min(...xs); x1 = Math.max(...xs); y0 = Math.min(...ys); y1 = Math.max(...ys);
    if (x1 - x0 < 1e-6) { x0 -= 1; x1 += 1; }
    if (y1 - y0 < 1e-6) { y0 -= 1; y1 += 1; }
    const mx = (x1 - x0) * 0.2, my = (y1 - y0) * 0.2;
    x0 -= mx; x1 += mx; y0 -= my; y1 += my;
  }
  const iw = W - 2 * PAD, ih = H - 2 * PAD;
  let sx = iw / (x1 - x0), sy = ih / (y1 - y0);
  if (!f.free && !pars.length) {   // one scale for both axes, so that a right angle looks like one
    const s = Math.min(sx, sy), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    x0 = cx - iw / s / 2; x1 = cx + iw / s / 2; y0 = cy - ih / s / 2; y1 = cy + ih / s / 2; sx = sy = s;
  }
  const X = x => PAD + (x - x0) * sx, Y = y => H - PAD - (y - y0) * sy;
  const mid = (v, a, b) => Math.max(a, Math.min(b, v));
  /* the part of a line that is inside a box: [x1, y1, x2, y2], or null */
  const within = (ax, ay, bx, by, l, t, r, b, whole) => {
    const dx = bx - ax, dy = by - ay; let t0 = whole ? -1e9 : 0, t1 = whole ? 1e9 : 1;
    const edge = (p, q) => { if (Math.abs(p) < 1e-9) return q >= 0; const k = q / p; if (p < 0) { if (k > t1) return false; if (k > t0) t0 = k; } else { if (k < t0) return false; if (k < t1) t1 = k; } return true; };
    return edge(-dx, ax - l) && edge(dx, r - ax) && edge(-dy, ay - t) && edge(dy, b - ay) && t1 - t0 > 1e-9 ? [ax + t0 * dx, ay + t0 * dy, ax + t1 * dx, ay + t1 * dy] : null;
  };
  const strokes = [], taken = [], out = [], words = [];
  const ox = mid(X(0), E + 4, W - E - 4), oy = mid(Y(0), E + 4, H - E - 4);
  strokes.push([E, oy, W - E, oy], [ox, E, ox, H - E]);
  out.push(`<path class="ax" d="M${E} ${r1(oy)}H${W - E - 2}M${r1(ox)} ${H - E}V${E + 2}"/><path class="axh" d="M${W - E + 1} ${r1(oy)}l-8 -3.6v7.2zM${r1(ox)} ${E - 1}l-3.6 8h7.2z"/>`);
  const xn = { x: W - E - 13, y: oy + 5 > H - 22 ? oy - 21 : oy + 5, w: 11, h: 16 }, yn = { x: ox + 7 > W - 20 ? ox - 18 : ox + 7, y: E - 1, w: 11, h: 16 };
  taken.push(xn, yn);
  words.push(`<text class="axn" x="${r1(xn.x + 5.5)}" y="${r1(xn.y + 12.5)}" text-anchor="middle">x</text><text class="axn" x="${r1(yn.x + 5.5)}" y="${r1(yn.y + 12.5)}" text-anchor="middle">y</text>`);
  if (poly.length) {
    out.unshift(`<polygon class="pl" points="${poly.map(p => r1(X(p[0])) + "," + r1(Y(p[1]))).join(" ")}"/>`);
    poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; strokes.push([X(p[0]), Y(p[1]), X(q[0]), Y(q[1])]); });
  }
  if (f.grid) {   // a grid to read from, a line and a number at every unit (the twins' coordinate system, 2026-12-17): here reading the picture is the question
    const far = PAD - E - 2, xa = Math.ceil(x0 - far / sx - 1e-6), xb = Math.floor(x1 + far / sx + 1e-6), ya = Math.ceil(y0 - far / sy - 1e-6), yb = Math.floor(y1 + far / sy + 1e-6);
    const g = [], step = sx < 15 ? 2 : 1, nm = v => (v < 0 ? "−" : "") + Math.abs(v), below = oy + 15 < H - 2, left = ox - 20 > 2;
    for (let x = xa; x <= xb; x++) { if (!x) continue; const px = X(x); g.push(`M${r1(px)} ${E}V${H - E}`);
      if (x % step || px > W - E - 20 || px < E + 6) continue;
      const ty = below ? oy + 12 : oy - 5; taken.push({ x: px - 7, y: ty - 10, w: 14, h: 12 });
      words.push(`<text class="tk" x="${r1(px)}" y="${r1(ty)}" text-anchor="middle">${nm(x)}</text>`); }
    for (let y = ya; y <= yb; y++) { if (!y) continue; const py = Y(y); g.push(`M${E} ${r1(py)}H${W - E}`);
      if (y % step || py < E + 16 || py > H - E - 4) continue;
      const tx = left ? ox - 5 : ox + 5; taken.push({ x: left ? tx - 14 : tx, y: py - 6, w: 14, h: 12 });
      words.push(`<text class="tk" x="${r1(tx)}" y="${r1(py + 3.4)}" text-anchor="${left ? "end" : "start"}">${nm(y)}</text>`); }
    out.unshift(`<path class="gr" d="${g.join("")}"/>`);
  }
  const drawn = L.map((l, i) => { const c = within(X(l[0]), Y(l[1]), X(l[2]), Y(l[3]), E, E, W - E, H - E, true);
    if (c) { strokes.push(c); out.push(`<path class="ln l${i % 4}${f.lines[i].dash ? " dash" : ""}" d="M${r1(c[0])} ${r1(c[1])}L${r1(c[2])} ${r1(c[3])}"/>`); }
    return c; });
  const curves = pars.map((q, i) => { const pp = [];
    for (let k = 0; k <= 56; k++) { const x = x0 + (x1 - x0) * (k / 56 * 1.1 - 0.05); pp.push([X(x), Y(pv(q, x))]); }
    const seen = pp.filter(p => p[0] > E && p[0] < W - E && p[1] > E && p[1] < H - E);
    pp.forEach((p, k) => { if (k) strokes.push([pp[k - 1][0], pp[k - 1][1], p[0], p[1]]); });
    out.push(`<path class="ln l${(L.length + i) % 4}" d="M${pp.map(p => r1(p[0]) + " " + r1(mid(p[1], -400, 800))).join("L")}"/>`);
    return seen; });
  segs.forEach(s => { const c = [X(s[0]), Y(s[1]), X(s[2]), Y(s[3])]; strokes.push(c); out.push(`<path class="sg${s[4] ? " dash" : ""}" d="M${r1(c[0])} ${r1(c[1])}L${r1(c[2])} ${r1(c[3])}"/>`); });
  pts.forEach(p => { const x = X(p[0]), y = Y(p[1]); taken.push({ x: x - 5, y: y - 5, w: 10, h: 10 }); out.push(`<circle class="pt" cx="${r1(x)}" cy="${r1(y)}" r="4.2"/>`); });
  /* a label goes where it is inside the picture, on no other label and across the fewest lines; earlier in the list wins a tie */
  const crossed = (b, s) => !!within(s[0], s[1], s[2], s[3], b.x, b.y, b.x + b.w, b.y + b.h);
  const place = (t, cands) => {
    const w = String(t).length * FS * 0.55 + 6, h = FS + 4; let best = null;
    cands(w, h).forEach((c, i) => { const b = { x: mid(c[0], 3, W - 3 - w), y: mid(c[1], 3, H - 3 - h), w, h };
      const k = (Math.abs(b.x - c[0]) + Math.abs(b.y - c[1])) * 1.5 + i * 0.7
        + taken.reduce((n, o) => n + (b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h ? 120 : 0), 0)
        + strokes.reduce((n, s) => n + (crossed(b, s) ? 14 : 0), 0);
      if (!best || k < best.k) best = { b, k }; });
    taken.push(best.b);
    words.push(`<text x="${r1(best.b.x + w / 2)}" y="${r1(best.b.y + h - 4.5)}" text-anchor="middle">${esc(t)}</text>`);
  };
  const named = pts.filter(p => p[2]), all = named.length ? named.map(p => [X(p[0]), Y(p[1])]).concat(poly.map(p => [X(p[0]), Y(p[1])])) : [];
  const cen = all.length > 1 ? [all.reduce((n, p) => n + p[0], 0) / all.length, all.reduce((n, p) => n + p[1], 0) / all.length] : [ox, oy];
  const DIRS = { ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1], n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  named.forEach(p => { const x = X(p[0]), y = Y(p[1]), vx = x - cen[0], vy = y - cen[1], vl = Math.hypot(vx, vy) || 1;
    const dirs = p[3] ? [DIRS[p[3]]] : Object.values(DIRS).map(d => [d, (d[0] * vx + d[1] * vy) / vl / Math.hypot(d[0], d[1])]).sort((a, b) => b[1] - a[1]).map(d => d[0]);
    place(p[2], (w, h) => [].concat(...[1, 2.3].map(k => dirs.map(d => [d[0] > 0 ? x + 7 * k : d[0] < 0 ? x - 7 * k - w : x - w / 2, d[1] < 0 ? y - 6 * k - h : d[1] > 0 ? y + 6 * k : y - h / 2])))); });   // near it, then a step further
  (f.lines || []).forEach((l, i) => { const c = drawn[i]; if (!l.t || !c) return;
    const dx = c[2] - c[0], dy = c[3] - c[1], len = Math.hypot(dx, dy) || 1; let nx = -dy / len, ny = dx / len;
    if (ny > 0 || (!ny && nx < 0)) { nx = -nx; ny = -ny; }   // first the side that looks up
    const up = c[1] < c[3] ? [0.86, 0.14, 0.68, 0.32] : [0.14, 0.86, 0.32, 0.68];   // first the end that is higher
    place(l.t, (w, h) => [].concat(...up.map(t => [1, -1].map(sd => { const off = Math.abs(nx) * w / 2 + Math.abs(ny) * h / 2 + 5;
      return [c[0] + dx * t + sd * nx * off - w / 2, c[1] + dy * t + sd * ny * off - h / 2]; })))); });
  pars.forEach((q, i) => { const s = curves[i]; if (!q.t || !s.length) return;
    const a = s[Math.floor(s.length * 0.12)], b = s[Math.floor(s.length * 0.88)], v = [X(-q.b / (2 * q.a)), Y(pv(q, -q.b / (2 * q.a)))], dn = q.a > 0 ? 1 : -1;
    place(q.t, (w, h) => [[b[0] + 8, b[1] - h / 2], [a[0] - 8 - w, a[1] - h / 2], [v[0] - w / 2, v[1] + (dn > 0 ? 9 : -9 - h)], [b[0] - 8 - w, b[1] - h / 2], [a[0] + 8, a[1] - h / 2], [v[0] - w / 2, v[1] - (dn > 0 ? 40 + h : -40)],
      [W - 10 - w, dn > 0 ? H - 10 - h : 10], [10, dn > 0 ? H - 10 - h : 10], [W - 10 - w, dn > 0 ? 10 : H - 10 - h], [10, dn > 0 ? 10 : H - 10 - h]]); });   // by an arm, by its vertex, then a corner
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="סקיצה של מערכת הצירים">${out.join("")}${words.join("")}</svg>`;
}
/* ---------- the data of a statistics question (the eldest's exam of 14.1.2027) ----------
 * A frequency table (each row a name and its values) or a bar chart to read: a line and a number at every step, a bar's
 * height a whole number. Two charts stand side by side, the first on the right, to be compared. */
const tableFig = rows => `<table class="qtab">${rows.map(r => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map(v => `<td class="num">${esc(v)}</td>`).join("")}</tr>`).join("")}</table>`;
function barsSVG(list) {
  const W = 320, H = list.length > 1 ? 150 : 188, w = W / list.length, out = [], most = Math.max(...list.flatMap(g => g.v.map(v => v[1])));   // one scale for both, or they cannot be compared
  list.forEach((g, k) => {
    const step = g.step || 1, top = Math.ceil(most / step) * step, x0 = (list.length - 1 - k) * w + 30, x1 = x0 + w - 42, y1 = 30, y0 = H - (g.x ? 42 : 24);
    const Y = v => y0 - (y0 - y1) * v / top, bw = (x1 - x0) / g.v.length, half = Math.min(17, bw * 0.34);
    let grid = "";
    for (let v = 0; v <= top; v += step) { grid += `M${x0} ${Y(v).toFixed(1)}H${x1}`; out.push(`<text class="tk" x="${x0 - 7}" y="${(Y(v) + 3.6).toFixed(1)}" text-anchor="end">${v}</text>`); }
    out.unshift(`<path class="gr" d="${grid}"/>`);
    g.v.forEach(([name, v], i) => { const c = x0 + bw * (i + 0.5), t = Y(v), r = Math.min(4, y0 - t);
      if (v) out.push(`<path class="bar" d="M${(c - half).toFixed(1)} ${y0}V${(t + r).toFixed(1)}q0 ${-r} ${r} ${-r}H${(c + half - r).toFixed(1)}q${r} 0 ${r} ${r}V${y0}Z"/>`);
      out.push(`<text class="tk val" x="${c.toFixed(1)}" y="${y0 + 15}" text-anchor="middle">${esc(name)}</text>`); });
    out.push(`<path class="ax" d="M${x0} ${y0}H${x1}"/>`);
    if (g.t) out.push(`<text x="${(x0 + x1) / 2}" y="19" text-anchor="middle">${esc(g.t)}</text>`);
    if (g.y) out.push(`<text class="tk" x="${x0 - 18}" y="17" text-anchor="start">${esc(g.y)}</text>`);
    if (g.x) out.push(`<text class="tk" x="${(x0 + x1) / 2}" y="${H - 9}" text-anchor="middle">${esc(g.x)}</text>`);
  });
  const said = list.map(g => `${g.t ? g.t + ": " : ""}${g.v.map(v => `${v[0]} (${v[1]})`).join(", ")}`).join("; ");
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="דיאגרמת עמודות. ${esc(said)}">${out.join("")}</svg>`;
}
/* ---------- a drawing of shapes and angles (the twins, 2026-12-17) ----------
 * Perimeter and area is one of their stuck topics and angles are half of their exam of 22.12, and every question of both
 * was words alone. A fig with `geo` is drawn with no axes: a shape, segments (the last item makes one dashed: a height),
 * a length beside a side, the arc of an angle (a square when it is right) with its size or its name, the marks of equal
 * sides, points named by a letter, a protractor. It is true in its shape, as the axes' sketches are, and carries no
 * number the question does not give; what is asked for is marked "?". The picture is only as high as it needs. */
function geoSVG(g) {
  const W = 320, r1 = v => Math.round(v * 10) / 10, FS = 13, rad = d => d * Math.PI / 180;
  const poly = g.poly || [], segs = g.segs || [], angs = g.angs || [], lens = g.lens || [], pts = g.pts || [], prot = g.prot;
  const P = [...poly, ...segs.flatMap(s => [[s[0], s[1]], [s[2], s[3]]]), ...pts.map(p => [p[0], p[1]]), ...(g.text || []).map(t => [t[0], t[1]])];
  if (prot) { for (const t of [0, 45, 90, 135, 180]) P.push([prot[0] + prot[2] * Math.cos(rad(t)), prot[1] + prot[2] * Math.sin(rad(t))]); P.push([prot[0], prot[1] - prot[2] * 0.08]); }
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const PX = prot ? 16 : 34, PY = prot ? 14 : 27, top = prot ? 190 : 178, s = Math.min((W - 2 * PX) / Math.max(x1 - x0, 1e-6), (top - 2 * PY) / Math.max(y1 - y0, 1e-6));
  const H = Math.round(Math.max(84, (y1 - y0) * s + 2 * PY)), ox = (W - (x1 - x0) * s) / 2, oy = (H - (y1 - y0) * s) / 2;
  const X = x => ox + (x - x0) * s, Y = y => H - oy - (y - y0) * s, out = [], words = [], boxes = [], lines = [];
  const edge = (a, b, c, d) => lines.push([X(a), Y(b), X(c), Y(d)]);
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]; edge(p[0], p[1], q[0], q[1]); });
  segs.forEach(q => edge(q[0], q[1], q[2], q[3]));
  const hits = (b, l) => { for (let k = 0; k <= 24; k++) { const x = l[0] + (l[2] - l[0]) * k / 24, y = l[1] + (l[3] - l[1]) * k / 24; if (x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h) return true; } return false; };
  /* a word goes to the first of the places offered that is inside, on no other word and across no line */
  const put = (t, at, cls) => {
    const w = String(t).length * FS * 0.56 + 4, h = FS + 3; let best = null;
    at.forEach((c, i) => { const b = { x: Math.max(3, Math.min(W - 3 - w, c[0] - w / 2)), y: Math.max(3, Math.min(H - 3 - h, c[1] - h / 2)), w, h };
      const k = i + (Math.abs(b.x + w / 2 - c[0]) + Math.abs(b.y + h / 2 - c[1])) * 1.5
        + boxes.reduce((n, o) => n + (b.x < o.x + o.w && o.x < b.x + b.w && b.y < o.y + o.h && o.y < b.y + b.h ? 90 : 0), 0) + lines.reduce((n, l) => n + (hits(b, l) ? 22 : 0), 0);
      if (!best || k < best.k) best = { b, k }; });
    boxes.push(best.b);
    words.push(`<text class="${cls || ""}" x="${r1(best.b.x + w / 2)}" y="${r1(best.b.y + h - 3.6)}" text-anchor="middle">${esc(t)}</text>`);
  };
  if (prot) {   // two scales, as on the one in her pencil case: the outer from the left, the inner from the right
    const cx = X(prot[0]), cy = Y(prot[1]), R = prot[2] * s, at = (t, r) => [cx + r * Math.cos(rad(t)), cy - r * Math.sin(rad(t))], d = [];
    out.push(`<path class="prot" d="M${r1(cx - R)} ${r1(cy)}A${r1(R)} ${r1(R)} 0 0 1 ${r1(cx + R)} ${r1(cy)}L${r1(cx + R)} ${r1(cy + R * 0.08)}H${r1(cx - R)}Z"/>`);
    for (let t = 0; t <= 180; t += 5) { const a = at(t, R), b = at(t, R - (t % 10 ? 5 : 9)); d.push(`M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`); }
    out.push(`<path class="protk" d="${d.join("")}"/>`);
    for (let t = 0; t <= 180; t += 10) { const a = at(t, R - 17), b = at(t, R - 32), up = t % 180 ? 3 : -2;
      words.push(`<text class="tk" x="${r1(a[0] + (t === 0 ? -3 : t === 180 ? 3 : 0))}" y="${r1(a[1] + up)}" text-anchor="middle">${180 - t}</text><text class="tk in" x="${r1(b[0] + (t === 0 ? -5 : t === 180 ? 5 : 0))}" y="${r1(b[1] + up)}" text-anchor="middle">${t}</text>`); }
  }
  if (poly.length) out.push(`<polygon class="pl" points="${poly.map(p => r1(X(p[0])) + "," + r1(Y(p[1]))).join(" ")}"/>`);
  segs.forEach(q => out.push(`<path class="sg${q[4] ? " dash" : ""}" d="M${r1(X(q[0]))} ${r1(Y(q[1]))}L${r1(X(q[2]))} ${r1(Y(q[3]))}"/>`));
  (g.ticks || []).forEach(q => { const ax = X(q[0]), ay = Y(q[1]), bx = X(q[2]), by = Y(q[3]), l = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / l, uy = (by - ay) / l, n = q[4] || 1;
    for (let i = 0; i < n; i++) { const c = l / 2 + (i - (n - 1) / 2) * 5, x = ax + ux * c, y = ay + uy * c; out.push(`<path class="tick" d="M${r1(x - uy * 5)} ${r1(y + ux * 5)}L${r1(x + uy * 5)} ${r1(y - ux * 5)}"/>`); } });
  angs.forEach((a, i) => {
    const cx = X(a[0]), cy = Y(a[1]), from = a[2], d = a[3] - a[2], col = "l" + ((a[5] || 0) % 4), at = (t, r) => [cx + r * Math.cos(rad(t)), cy - r * Math.sin(rad(t))];
    if (Math.abs(d - 90) < 0.01) { const p = at(from, 13), q = at(from + 45, 13 * Math.SQRT2), t = at(from + 90, 13); out.push(`<path class="ar ${col}" d="M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}L${r1(t[0])} ${r1(t[1])}"/>`); }
    else { const R = prot ? 30 : d < 40 ? 34 : d < 100 ? 24 : 18, p = at(from, R), q = at(from + d, R);
      out.push(`<path class="arf ${col}" d="M${r1(cx)} ${r1(cy)}L${r1(p[0])} ${r1(p[1])}A${R} ${R} 0 ${d > 180 ? 1 : 0} 0 ${r1(q[0])} ${r1(q[1])}Z"/><path class="ar ${col}" d="M${r1(p[0])} ${r1(p[1])}A${R} ${R} 0 ${d > 180 ? 1 : 0} 0 ${r1(q[0])} ${r1(q[1])}"/>`);
      if (a[4] != null && a[4] !== "") { const far = R + 13 + (d < 40 ? (40 - d) * 0.9 : 0); put(a[4], [far, far + 9, far + 18, far + 27].map(r => at(from + d / 2, r))); return; } }
    if (a[4] != null && a[4] !== "") put(a[4], [30, 38, 46].map(r => at(from + d / 2, r)));
  });
  const cen = poly.length ? [poly.reduce((n, p) => n + X(p[0]), 0) / poly.length, poly.reduce((n, p) => n + Y(p[1]), 0) / poly.length] : null;
  lens.forEach(q => { const ax = X(q[0]), ay = Y(q[1]), bx = X(q[2]), by = Y(q[3]), l = Math.hypot(bx - ax, by - ay) || 1; let nx = -(by - ay) / l, ny = (bx - ax) / l;
    const mx = (ax + bx) / 2, my = (ay + by) / 2; if (cen ? (mx - cen[0]) * nx + (my - cen[1]) * ny < -1e-6 : ny > 0) { nx = -nx; ny = -ny; }
    if (q[5]) { nx *= q[5]; ny *= q[5]; }   // 1 the side away from the shape (the usual), -1 the other: a height's length, inside
    const wd = String(q[4]).length * FS * 0.28 + 3, off = 5 + Math.abs(nx) * wd + Math.abs(ny) * 8;
    put(q[4], [0.5, 0.42, 0.58, 0.32, 0.68].map(k => [ax + (bx - ax) * k + nx * off, ay + (by - ay) * k + ny * off]), "len"); });
  (g.text || []).forEach(t => put(t[2], [[X(t[0]), Y(t[1])]]));
  const D = { ne: [1, -1], nw: [-1, -1], se: [1, 1], sw: [-1, 1], n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  pts.forEach(p => { const x = X(p[0]), y = Y(p[1]); if (!p[4]) out.push(`<circle class="pt" cx="${r1(x)}" cy="${r1(y)}" r="3.4"/>`);
    if (p[2]) { const dirs = p[3] ? [D[p[3]]] : Object.values(D); put(p[2], [].concat(...[12, 17].map(r => dirs.map(d => [x + d[0] * r / Math.hypot(d[0], d[1]), y + d[1] * r / Math.hypot(d[0], d[1])])))); } });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="סרטוט">${out.join("")}${words.join("")}</svg>`;
}
/* when: nothing, under the question (not a sketch marked `after`: its picture shows the answer itself among the four,
 * the side of the axes a point is on, the way a line leans); "after", under the explanation, for those; "any", a
 * worked example, which gives its answer anyway */
const figOf = (q, when) => q && q.fig && (when === "any" || !q.fig.after === (when !== "after")) ? `<figure class="qfig">${figSVG(q.fig)}</figure>` : "";
function renderQuestion(keepClock) {
  const k = Q.queue[Q.i], it = Q.items[k], q = it.q, ltr = !!q.ltr, redo = again(), n = tryNo(), half = Q.halfAt === Q.i;
  const T = half ? null : typedOf(q), ear = T ? null : earOf(profile(Q.pid), q), pairs = half || T || ear ? null : matchOf(profile(Q.pid), q);
  if (Q.ear) { try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
  Q.ear = ear; Q.form = T ? "typed" : ear === "spell" ? "spell" : pairs ? "match" : "choice"; Q.locked = false; Q.typed = ""; Q.m = null;
  if (!keepClock) Q.t0 = performance.now();
  auraMood({ calm: 1, energy: Math.min(1, Q.combo / 5) });
  const lv = [1, 2, 3].map(x => `<i class="${x <= q.level ? "on" : ""}"></i>`).join("");
  const canSpeak = ltr && !pairs && !ear && "speechSynthesis" in window;
  let body;
  if (T) {
    const he = optDir(T.suf) === "rtl";
    body = `<div class="typed" id="typed"><span class="tv" dir="ltr">${T.pre ? `<span>${esc(T.pre)}</span>` : ""}<b id="tval"></b><i class="caret"></i>${T.suf && !he ? `<span>${esc(T.suf)}</span>` : ""}</span>${he ? `<span class="unit">${esc(T.suf)}</span>` : ""}</div>
    <div class="numpad" dir="ltr">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "−", "0", "."].map(c => `<button type="button" data-act="num" data-k="${c}"${c === "−" ? ' aria-label="מינוס"' : ""}>${c}</button>`).join("")}</div>
    <div class="numrow"><button type="button" class="btn btn-ghost" data-act="num" data-k="del" aria-label="מחיקה">⌫</button><button type="button" class="btn btn-primary" data-act="numGo" id="numGo" disabled>בדיקה</button></div>`;
  } else if (ear === "spell") {
    const s = spellOf(q); Q.tiles = spellTiles(q, n); Q.sp = [];
    body = `<div class="spword" dir="ltr">${s.pre ? `<span class="sppre">${esc(s.pre)}</span>` : ""}${[...s.w].map((_, i) => `<button type="button" class="spslot" data-act="spell" data-slot="${i}" aria-label="אות ${i + 1}"></button>`).join("")}</div>
    <div class="sptiles" dir="ltr">${Q.tiles.map((c, i) => `<button type="button" class="sptile" data-act="spell" data-k="${i}">${c}</button>`).join("")}</div>
    <div class="numrow one"><button type="button" class="btn btn-primary" data-act="spellGo" id="spGo" disabled>בדיקה</button></div>`;
  } else if (pairs) {
    const r = rng(hash("sides|" + q.id + "|" + Q.pid + "|" + TODAY + "|" + n));
    Q.m = { sel: null, done: 0, miss: 0, said: [] };
    const col = (side, ord) => `<div class="mcol">${ord.map(i => `<button type="button" class="mbtn" data-act="pair" data-side="${side}" data-k="${i}" aria-pressed="false" dir="${side === "a" ? "ltr" : "rtl"}">${esc(i === "x" ? pairs.decoy : pairs[i][side])}</button>`).join("")}</div>`;
    body = `<div class="match" dir="ltr">${col("a", shuffle([0, 1, 2, 3], r))}${col("b", shuffle(pairs.decoy ? [0, 1, 2, 3, "x"] : [0, 1, 2, 3], r))}</div>`;
  } else {
    const ord = Q.ord = orderOf(q, n), keys = ltr ? ["A", "B", "C", "D"] : ["א", "ב", "ג", "ד"], right = ord.indexOf(0);
    const gone = new Set(half ? shuffle([0, 1, 2, 3].filter(x => x !== right), rng(hash(TODAY + Q.pid + q.id + "half"))).slice(0, 2) : []);
    body = `<div class="opts" ${ltr ? 'dir="ltr"' : ""}>${ord.map((oi, j) => `<button type="button" class="opt ${gone.has(j) ? "gone" : ""}" data-act="answer" data-j="${j}" ${gone.has(j) ? "disabled" : ""}><span class="k">${keys[j]}</span><span dir="${optDir(q.options[oi])}">${fmt(q.options[oi])}</span></button>`).join("")}</div>`;
  }
  const tag = redo ? `<span class="revtag again">${ICON.revenge.replace("<svg", '<svg width="16" height="16"')} שוב, עד שזה נכון</span>`
    : it.rev ? `<span class="revtag">${ICON.revenge.replace("<svg", '<svg width="16" height="16"')} סיבוב נקמה${POINTS.revenge ? ` · <bdi dir="ltr">+${POINTS.revenge}</bdi>` : ""}</span>`
    : Q.kind === "practice" ? `<span class="revtag again">תרגול · בלי נקודות</span>` : Q.kind === "fix" ? `<span class="revtag again">חיזוק</span>` : "";
  layer.innerHTML = quizShell(`
    ${segs()}
    <div class="qhead"><button type="button" class="round" data-act="quit" aria-label="${Q.kind === "day" ? "יציאה, ההתקדמות נשמרת" : Q.kind === "fix" ? "סיום החיזוק" : "סיום התרגול"}">${ICON.close}</button>
      <span class="combo" id="combo" ${Q.combo >= 2 ? "" : "hidden"}>${ICON.flame.replace("<svg", '<svg width="20" height="20"')}<span dir="ltr">×${Q.combo}</span></span></div>
    <div class="qsubj"><span class="chip emchip">${emb(subjOf(q.pool))}${SUBJ[subjOf(q.pool)]} · ${esc(q.topic)}</span>${fromHer(q) ? `<span class="fromher" role="img" aria-label="מהצילום ששלחת" title="מהצילום ששלחת">${ICON.cam}</span>` : ""}<span class="lvl-dots" aria-label="רמה ${q.level} מתוך 3">${lv}</span>${tag}</div>
    ${pairs ? `<h2 class="q">חברי כל מילה לפירוש שלה</h2>${pairs.decoy ? `<p class="small muted" style="margin-top:-10px">יש פירוש אחד מיותר.</p>` : ""}`
      : ear ? `<div class="earbox"><button type="button" class="earb" data-act="ear" aria-label="להשמיע שוב, לאט יותר">${ICON.listen}</button>${ear === "spell" ? `<h2 class="q">${fmt(q.options[0])}</h2>` : ear === "listen" ? `<button type="button" class="tool eartext" data-act="earText" aria-label="להראות את הטקסט">Aa</button>` : `<span class="earword" id="earword" dir="ltr" hidden>${esc(VOCAB.exec(q.q)[1])}</span>`}</div>${ear === "listen" ? `<p class="exq earread" id="earread" dir="ltr" hidden>${esc(READ_Q.exec(q.q)[1])}</p><h2 class="q" dir="ltr">${fmt(READ_Q.exec(q.q)[2])}</h2>` : ""}`
      : `<h2 class="q" ${ltr ? 'dir="ltr"' : ""}>${fmt(q.q)}</h2>`}
    ${pairs ? "" : figOf(q)}
    ${SANDBOX && !pairs ? `<p class="small faint sandhint">ניסיון · התשובה הנכונה: <b dir="${optDir(q.options[0])}">${fmt(q.options[0])}</b></p>` : ""}
    ${body}
    <div class="qtools">${pairs || ear === "spell" ? "<span></span>" : `<button type="button" class="tool" data-act="fifty" ${Q.fifty ? "disabled" : ""}>${ICON.half} 50:50${Q.fifty ? " · נוצל" : ""}</button>`}
      ${FORMULAS[q.pool] ? `<button type="button" class="tool" data-act="formulas" data-pool="${q.pool}"><b class="fsign" dir="ltr">ƒ</b> נוסחאות</button>` : ""}
      ${canSpeak ? `<button type="button" class="tool" data-act="listen">${ICON.listen} Listen</button>` : ""}${ear ? `<button type="button" class="tool" data-act="earStop" aria-label="אי אפשר לשמוע עכשיו: לשאול בכתב" title="אי אפשר לשמוע עכשיו">${EAR_OFF}</button>` : ""}
      <span class="small faint num">${redo ? `תיקון · נשארו ${Q.queue.length - Q.i}` : `<bdi dir="ltr">${k + 1} / ${Q.items.length}</bdi>`}</span></div>
    ${canFlag() ? `<button type="button" class="flag" data-act="flag" aria-pressed="${!!Q.flags[k]}">${ICON.flag}<span>${flagText(Q.flags[k])}</span></button>` : ""}
    <div id="explain"></div>`);
  if (ear) earSay(false);   // within the tap that brought the question: an iPhone speaks only from inside one
}
/* her first answer to a question, as it was given: an option's number, what she typed, the wrong pairs of a matching */
function keepTap(v) { if (!again()) Q.taps[Q.queue[Q.i]] = v; }
function answer(j, btn) {
  if (Q.locked || Q.form !== "choice" || btn.disabled) return;
  const right = Q.ord.indexOf(0);
  keepTap(Q.ord[j]);
  $$(".opt", layer).forEach((b, x) => { b.disabled = true; b.classList.add(x === right ? "right" : x === j ? "wrong" : "dim"); });
  settle(j === right, btn);
}
function typeNum(t, c) {
  if (c === "del") return t.slice(0, -1);
  if (c === "−") return t.startsWith("−") ? t.slice(1) : "−" + t;
  if (c === ".") return t.includes(".") ? t : t + (/\d$/.test(t) ? "." : "0.");
  return t.replace(/\D/g, "").length < 8 ? t + c : t;
}
/* What she answered, as text, kept with a row she got wrong (the column "answer", api 16): the option as the bank writes
 * it, or what she typed. A right answer is the bank's own and is not kept. */
const tapText = (q, a, ok) => ok ? "" : typeof a === "number" ? String(q.options[a] || "") : String(a == null ? "" : a);
const HELPED = "50:50";   // a right answer she had two of the four options taken away for
/* What a wrong answer of hers in math looks like beside the right one, where the two numbers say it: the sign turned, the
 * other measure (perimeter for area), the angle that completes it, twice or half of it, off by one. That tells a slip
 * from a gap, which right and wrong alone never did. "" when they say nothing. */
const numOf = t => { const m = /^\{?\s*(?:[a-zA-Z]\s*=\s*)?([-−]?\d+(?:\.\d+)?)\s*[^\d{}/:]*\}?$/.exec(String(t || "").trim()); return m ? parseFloat(m[1].replace("−", "-")) : NaN; };
function slipOf(q, a) {
  if (!q || !a || subjOf(q.pool) !== "math") return "";
  const right = numOf(q.options[0]), hers = numOf(a), deg = /°/.test(q.options[0]), other = /המספר (\d+(?:\.\d+)?) הוא ה(היקף|שטח)/.exec(q.explain || "");
  if (isNaN(right) || isNaN(hers) || right === hers) return "";
  if (other && +other[1] === hers) return other[2] === "שטח" ? "שטח במקום היקף" : "היקף במקום שטח";
  if (right && hers === -right) return "סימן הפוך";
  if (deg && hers + right === 180) return "המשלימה ל־180°";
  if (deg && hers + right === 90) return "המשלימה ל־90°";
  if (right && hers === 2 * right) return "פי 2";
  if (hers && right === 2 * hers) return "חצי";
  if (Math.abs(hers - right) === 1) return "הפרש של 1";
  return "";
}
/* under a question she got wrong, on Dad's screen: what she answered, and what kind of mistake it looks like */
function herAns(r) {
  if (!r.a || r.a === NO_ANS) return "";
  if (r.ok) return r.a === HELPED ? ` <span class="chip">50:50</span>` : "";
  const slip = slipOf(QIDX[r.q], r.a);
  return `<br><span class="bad-t">✗ <span dir="${optDir(r.a)}">${fmt(r.a)}</span></span>${slip ? ` <span class="chip">${slip}</span>` : ""}`;
}
/* the mistake that repeats in her misses of a topic, when one does: [what, how many, of how many whose answer is kept] */
function slipsIn(pid, pool, topic) {
  const n = {}, miss = rows().filter(r => r.p === pid && !r.ok && r.a && r.a !== NO_ANS && r.pool === pool && QIDX[r.q] && QIDX[r.q].topic === topic && daysBetween(r.d, TODAY) <= FIX.days);
  miss.forEach(r => { const s = slipOf(QIDX[r.q], r.a); if (s) n[s] = (n[s] || 0) + 1; });
  const top = Object.entries(n).sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 2 ? [top[0], top[1], miss.length] : null;
}
function numKey(c) {
  if (Q.locked || Q.form !== "typed") return;
  const t = Q.typed = typeNum(Q.typed, c); SFX.tap();
  $("#tval", layer).textContent = t;
  $("#numGo", layer).disabled = !/\d/.test(t);
}
function numGo() {
  if (Q.locked || Q.form !== "typed" || !/\d/.test(Q.typed)) return;
  const q = cur().q, ok = Math.abs(parseFloat(Q.typed.replace("−", "-")) - typedOf(q).val) < 1e-9, box = $("#typed", layer);
  box.classList.add(ok ? "right" : "wrong"); keepTap(Q.typed);
  $$(".numpad, .numrow", layer).forEach(x => x.remove());
  settle(ok, box, ok ? "" : q.options[0]);
}
function pairTap(b) {
  if (Q.locked || Q.form !== "match" || b.disabled) return;
  const m = Q.m, sel = m.sel;
  if (!sel || sel.dataset.side === b.dataset.side) {
    if (sel) sel.setAttribute("aria-pressed", "false");
    m.sel = sel === b ? null : b;
    if (m.sel) b.setAttribute("aria-pressed", "true");
    SFX.tap(); return;
  }
  sel.setAttribute("aria-pressed", "false"); m.sel = null;
  if (sel.dataset.k === b.dataset.k) {
    [sel, b].forEach(x => { x.disabled = true; x.classList.add("right"); });
    m.done++; buzz(10);
    if (m.done === 4) { $$(".mbtn:not(.right)", layer).forEach(x => { x.disabled = true; x.classList.add("dim"); }); keepTap(m.said.join("; ")); settle(m.miss === 0, b); } else SFX.tap();
  } else {
    m.miss++; if (m.said.length < 4) m.said.push([sel, b].sort((x, y) => x.dataset.side < y.dataset.side ? -1 : 1).map(x => x.textContent.trim()).join(" = ")); SFX.bad(); buzz([30, 40, 30]);
    [sel, b].forEach(x => { x.classList.remove("wrong"); void x.offsetWidth; x.classList.add("wrong"); setTimeout(() => x.classList.remove("wrong"), 450); });
  }
}
/* An answer is in: `shown` is the right answer, when her own does not show it (a typed one). */
function settle(ok, el, shown) {
  Q.locked = true;
  const k = Q.queue[Q.i], it = Q.items[k], q = it.q, redo = again(), day = Q.kind === "day";
  if (Q.ear) { ["earword", "earread"].forEach(id => { const x = document.getElementById(id); if (x) x.hidden = false; }); $$("[data-act=earStop], [data-act=earText]", layer).forEach(x => x.remove()); }   // now it may be read
  if (!redo) { Q.res[k] = ok; Q.secs[k] = Math.max(0.1, Math.min(999, Math.round((performance.now() - Q.t0) / 100) / 10)); }
  else if (ok) Q.fixed[k] = true;
  if (!ok) Q.queue.push(k);
  const sg = $(".segs", layer); if (sg) sg.outerHTML = segs();
  const rect = el.getBoundingClientRect(), a = AURAS[auraOf(me())].c, c = $("#combo", layer);
  if (ok) {
    SFX.good(); buzz(15);
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2, bar = $$(".seg", layer)[k];
    sparks(cx, cy, [a[0], a[1], "#ffffff", "#3EE6A4"], redo ? 10 : 22, redo ? 3 : 5);
    ring(cx, cy, redo ? "#ffffff" : a[0], redo ? 60 : 120); auraPulse(cx, cy);
    if (!redo) {
      Q.combo++;
      if (bar) { const br = bar.getBoundingClientRect(); streamTo(cx, cy, br.left + br.width / 2, br.top + 2, [a[0], a[1], "#ffffff"], 10); }
      auraMood({ energy: Math.min(1, Q.combo / 5) });
      if (Q.combo === 3 || Q.combo === 5) comet(a);
      if (day && (!it.rev || POINTS.revenge)) {
        const f = document.createElement("div"); f.className = "fly"; f.dir = "ltr"; f.textContent = "+" + (it.rev ? POINTS.revenge : POINTS.right);
        f.style.left = (rect.left + rect.width / 2) + "px"; f.style.top = (rect.top - 10) + "px"; document.body.appendChild(f); setTimeout(() => f.remove(), 1100);
      }
      if (Q.combo >= 2 && c) { c.hidden = false; $("span", c).textContent = "×" + Q.combo; c.classList.remove("pop"); void c.offsetWidth; c.classList.add("pop"); }
    }
  } else { Q.combo = 0; if (c) c.hidden = true; SFX.bad(); buzz([30, 40, 30]); auraMood({ dim: 1, energy: 0 }); }
  keepProgress();
  const last = Q.i === Q.queue.length - 1, toRedo = !last && Q.i === Q.items.length - 1;
  const head = ok ? (redo ? "עכשיו כן." : ["בול.", "נכון.", "יש.", "מדויק.", "בדיוק ככה."][(Q.i + Q.combo) % 5])
    : redo ? "עוד לא. היא תחזור שוב." : "כמעט. היא תחזור בסוף.";
  $("#explain", layer).innerHTML = `<section class="glass explain ${ok ? "ok" : "no"}"><h3>${head}</h3>
    ${shown ? `<p>התשובה: <b dir="${optDir(shown)}">${fmt(shown)}</b></p>` : ""}<p ${q.ltr ? 'dir="ltr"' : ""}>${fmt(q.explain)}</p>${figOf(q, "after")}
    ${!ok && moveOf(q.pool, q.topic) ? `<button type="button" class="tool ideab" data-act="idea" data-pool="${esc(q.pool)}" data-t="${esc(q.topic)}">${PLAY_ICON} לראות את הרעיון</button>` : ""}
    <button type="button" class="btn btn-primary wide" data-act="next">${last ? (day ? "לתוצאה" : "לסיכום") : toRedo ? "לתיקונים" : "הבאה"}</button></section>`;
  const nb = $("[data-act=next]", layer);
  nb.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "nearest" });
  nb.focus({ preventScroll: true });
}
function useFifty() {
  if (Q.fifty || Q.locked || Q.form === "match" || Q.form === "spell") return;
  Q.fifty = true; Q.halfAt = Q.i; SFX.tap(); keepProgress();
  renderQuestion(true);
}
async function finishQuest() {
  if (Q.ear) { try { speechSynthesis.cancel(); } catch (e) { /* none */ } }
  const p = me(), day = Q.kind === "day", before = stats(p.id, Y, M), kb = knowOf(p), wb = weeksOf(p.id), add = [];
  const fadedOf = () => knowMap(p).flatMap(x => x.topics.filter(t => t.fade).map(t => t.t)), fb = fadedOf(), sb = SANDBOX ? null : sisOf();
  Q.items.forEach((it, k) => {
    if (Q.res[k] != null) add.push({ d: TODAY, p: p.id, q: it.q.id, pool: it.q.pool, t: it.q.topic, l: it.q.level, ok: Q.res[k] ? 1 : 0,
                                    r: day ? (it.rev ? 1 : 0) : Q.kind === "fix" ? 3 : 2, s: Q.secs[k] || 0, f: Q.flags[k] ? it.q.q.slice(0, 300) : "", a: Q.res[k] ? (Q.halfAt === k ? HELPED : "") : tapText(it.q, Q.taps[k]).slice(0, 120) });
  });
  if (!add.length) { Q = null; layer.innerHTML = ""; show("home"); return; }
  if (SANDBOX) L.sand.rows.push(...add); else if (LIVE) L.outbox.push({ p: p.id, d: TODAY, rows: add }); else L.rows.push(...add);
  if (day) delete L.progress[p.id];
  save();
  const after = stats(p.id, Y, M), ka = knowOf(p), wa = weeksOf(p.id), lvl = n => Math.min(KNOW, n || 0);
  const grew = Object.keys(ka).filter(k => lvl(ka[k]) > lvl(kb[k])).map(k => ({ t: k.slice(k.indexOf("|") + 1), n: lvl(ka[k]) }));
  const fa = new Set(fadedOf()), relit = fb.filter(t => !fa.has(t)), sa = SANDBOX ? null : sisOf();
  relit.forEach(t => { if (!grew.some(g => g.t === t)) grew.push({ t, n: KNOW }); });
  if (day) {
    const tier = renderResult(p, after.points - before.points, after.fullWeeks > before.fullWeeks, after, { grew, wb, wa, relit, sis: sb && sa && !sb.done && sa.done ? sa : null }), a = AURAS[auraOf(p)].c;
    if (tier) { SFX.done(); buzz([20, 60, 20]); } else buzz(20);
    auraMood({ calm: 0.35, energy: [0.12, 0.45, 0.75, 1][tier], gold: tier === 3 ? 1.3 : 0 });
    if (tier >= 2) setTimeout(() => sparks(innerWidth / 2, innerHeight * 0.28, [a[0], a[1], a[2], "#F2C56B", "#ffffff"], tier === 3 ? 170 : 80, tier === 3 ? 10 : 7), 250);
  } else if (Q.kind === "fix") { renderFixDone(p, grew); SFX.done(); auraMood({ calm: 0.35, energy: 0.6 }); }
  else { renderPractice(p, grew); SFX.done(); auraMood({ calm: 0.35, energy: 0.5 }); }
  if (day && wa.full > wb.full) weeksMade(p.id, wa.full);
  if (LIVE && !SANDBOX) flush(true).then(okd => { if (okd === "fresh") fetchPhotos(); else if (okd) refresh().then(fetchPhotos).catch(() => {}); });   // from api 12 the Sheet's reading comes back with her answers
}
function flavorBlock(p, items, res, st) {
  const ok = res.filter(Boolean).length, total = res.length, reg = items.filter(it => !it.rev).length;
  const regOk = items.reduce((s, it, k) => s + (!it.rev && res[k] ? 1 : 0), 0);
  if (p.flavor === "routine") {
    let dsc = 0; items.forEach((it, k) => { if (res[k]) dsc += 1 + 0.5 * it.q.level; });
    const e = Math.max(0, 10 - 1.3 * (total - ok));
    return `<section class="glass routine"><div class="row"><span class="eyebrow">Routine · ${APPARATUS[mod(dayIndex(TODAY), 5)]}</span><span class="eyebrow num">${D}.${M}</span></div>
      <canvas class="appar" data-appar="${mod(dayIndex(TODAY), 5)}" data-e="${e.toFixed(2)}" data-gold="${ok === total ? 1 : 0}" aria-hidden="true"></canvas>
      <div class="scores num" dir="ltr"><div><small>D</small><b data-count="${dsc.toFixed(2)}">${dsc.toFixed(2)}</b></div><div><small>E</small><b data-count="${e.toFixed(2)}">${e.toFixed(2)}</b></div><div class="tot"><small>TOTAL</small><b class="grad-text" data-count="${(dsc + e).toFixed(2)}">${(dsc + e).toFixed(2)}</b></div></div>
      <p class="small muted">D: כל תשובה נכונה לפי הקושי שלה. E: עשר, פחות 1.30 על כל טעות.</p></section>`;
  }
  if (p.flavor === "stage") {
    const lit = 6 + regOk * 3;
    const head = regOk === reg ? "Encore" : regOk >= reg - 1 ? "Standing ovation" : regOk >= 3 ? "Great set" : "Soundcheck";
    const sub = regOk === reg ? "הקהל לא מוכן ללכת הביתה." : regOk >= 3 ? "הקהל איתך." : "חזרה גנרלית. מחר על הבמה.";
    return `<section class="glass stage"><span class="eyebrow">Live · track ${st.played} · ${MONTHS[M - 1]}</span><canvas class="stagecv" data-lit="${Math.min(26, lit + 2)}" data-tier="${regOk === reg ? 3 : regOk >= reg - 1 ? 2 : regOk >= 3 ? 1 : 0}" aria-hidden="true"></canvas>
      <span class="display grad-text" style="font-size:48px">${head}</span><p class="muted">${sub}</p>
      <div class="stars" aria-label="${regOk} מתוך ${reg}">${Array.from({ length: reg }, (_, i) => `<span class="${i < regOk ? "on" : ""}" style="animation-delay:${0.2 + i * 0.12}s">★</span>`).join("")}</div></section>`;
  }
  const names = ["Study", "Composition", "Fragment", "Étude", "Nocturne"], aura = auraOf(p);
  return `<figure class="glass piece" style="margin:0"><canvas width="640" height="800" data-art="${p.id}|${TODAY}~${aura}~${regOk}"></canvas>
    <figcaption><b dir="ltr">${names[mod(dayIndex(TODAY), 5)]} in ${AURAS[aura].name}</b><span class="small muted" dir="ltr">Nº ${st.played} · ${regOk}/${reg}</span></figcaption></figure>`;
}
/* pool: on her map, where a topic with an idea to show has a small play button */
const ktRow = (t, n, fade, pool) => `<div class="kt ${fade ? "fade" : n >= KNOW ? "known" : n ? "" : "new"}"><bdi>${esc(t)}</bdi><span class="ktend">${pool && hasIdea(pool, t) ? `<button type="button" class="ktplay" data-act="idea" data-pool="${esc(pool)}" data-t="${esc(t)}" aria-label="הרעיון של ${esc(t)}">${moveOf(pool, t) ? PLAY_ICON : BULB_ICON}</button>` : ""}${fade ? `<span class="small faint">דוהה</span>` : ""}<span class="pips" role="img" aria-label="${fade ? "דוהה" : `${n} מתוך ${KNOW}`}">${[1, 2, 3].map(i => `<i class="${i <= n ? "on" : ""}"></i>`).join("")}</span></span></div>`;
const reviewList = () => Q.items.map((it, k) => Q.res[k] == null ? "" : `<div class="rv"><span class="mk ${Q.res[k] ? "ok" : "no"}">${Q.res[k] ? "✓" : "✗"}</span>
    <span class="t"><b>${SUBJ[subjOf(it.q.pool)]} · ${esc(it.q.topic)}${it.rev ? " · נקמה" : ""}</b>${!Q.res[k] && Q.fixed[k] ? ` <span class="small faint">תיקנת</span>` : ""}<br><span class="muted" ${it.q.ltr ? 'dir="ltr"' : ""}>${fmt(it.q.q)}</span></span></div>`).join("");
/* The screen after the five follows the score (Avsha, 2026-11-14: one right of six got the same big gradient number
 * and artwork as a perfect day): a perfect day is named and showered, four of five gets sparks, three is plain, and
 * below that the number is small and grey, what she missed comes first and her artwork after it. Returns the tier. */
function renderResult(p, gained, weekBonus, st, x) {
  const reg = Q.items.filter(it => !it.rev).length, regOk = Q.items.reduce((n, it, k) => n + (!it.rev && Q.res[k] ? 1 : 0), 0);
  const ok = Q.res.filter(Boolean).length, tier = regOk >= reg ? 3 : regOk === reg - 1 ? 2 : regOk >= 3 ? 1 : 0;
  const fast = Q.secs.filter((t, k) => Q.items[k] && !Q.items[k].rev && t > 0 && t < RUSH.secs).length, notes = [];
  if (tier === 3 && POINTS.perfect) notes.push(`יום מושלם: עוד ${POINTS.perfect} נקודות.`);
  if (tier === 0) notes.push("יום קשה. את מה שפספסת כבר תיקנת, וזה יחזור שוב בסיבוב נקמה.");
  if (x.wa.full > x.wb.full) notes.push(`שבוע מלא${x.wa.streak > 1 ? `, ${x.wa.streak} ברצף` : ""}. ${x.wa.full % PATH.every ? `עוד ${x.wa.left} לאסימון.` : "ארבעה שבועות מלאים: אסימון חדש בכספת."}`);
  if (x.sis) notes.push(`<b>שבוע של שלושתכן.</b> היום שלך השלים אותו${x.sis.streak > 1 ? `: רצף האחיות עומד על ${x.sis.streak} שבועות` : ""}.`);
  const got = x.grew.filter(g => g.n >= KNOW && !(x.relit || []).includes(g.t));
  if (got.length) notes.push(`במפה שלך, עכשיו את יודעת: ${got.map(g => esc(g.t)).join(", ")}.`);
  if ((x.relit || []).length) notes.push(`הדלקת מחדש במפה: ${x.relit.map(esc).join(", ")}.`);
  if (fast >= RUSH.n) notes.push(`${fast} תשובות בפחות מ־${RUSH.secs} שניות. שווה לקרוא עד הסוף.`);
  const review = `<section class="glass pad review"><span class="eyebrow">Today</span>${reviewList()}
      ${Q.res.some(r => r === false) ? `<p class="small faint">מה שפספסת חוזר בעוד יומיים, בסיבוב נקמה.</p>` : ""}</section>`;
  const art = flavorBlock(p, Q.items, Q.res, st), more = canPractice() && practiceLeft(p.id) > 0;
  layer.innerHTML = quizShell(`
    <div class="row"><span class="eyebrow">${["Done", "Done", "Well done", "Perfect"][tier]}</span><button type="button" class="round" data-act="closeQuiz" aria-label="סגירה">${ICON.close}</button></div>
    <div class="res-top ${tier ? "" : "low"}">${tier ? `<div class="pieceglow ${tier === 3 ? "gold" : ""}">${pieceCv(p, tier === 3 ? "lg" : "md", `data-in="${tier === 3 ? 2 : 1}" data-hold="0.35" data-turn="0.1" ${tier === 3 ? 'data-drag="1"' : ""}`)}</div>` : ""}
      <span class="display num ${tier ? "grad-text" : "muted"}" id="gain" data-to="${gained}" dir="ltr">+0</span>
      <p class="muted"><bdi dir="ltr">${ok}/${Q.items.length}</bdi> נכונות · נקודות לטבלה${weekBonus ? ", כולל 15 על שבוע מלא" : ""}</p>
      ${notes.map(t => `<p class="small">${t}</p>`).join("")}</div>
    ${tier ? art + review : review + art}
    <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-aura wide" data-act="closeQuiz" data-to="board">לטבלה</button>
      <button type="button" class="btn btn-ghost wide" data-act="closeQuiz">סיום</button></div>
    ${petOf(p.id) && petCare(p.id).left ? `<button type="button" class="btn btn-ghost wide petgo" data-act="petOpen">${petPic(petOf(p.id).k, petWorn(petOf(p.id)))}${esc(petOf(p.id).n)}: ${petCare(p.id).left === 1 ? "טיפול אחד מחכה" : `${petCare(p.id).left} טיפולים מחכים`}</button>` : ""}
    ${more ? `<button type="button" class="btn btn-ghost wide" data-act="practice">עוד תרגול, בלי נקודות (לא חובה)</button>` : ""}`);
  $(".quiz-in", layer).classList.add("reveal");
  paintArt(layer);
  const el = $("#gain", layer), to = +el.dataset.to;
  if (REDUCED) { el.textContent = "+" + to; return tier; }
  const t0 = performance.now();
  (function step(t) { const k = Math.min(1, (t - t0) / 1000); el.textContent = "+" + Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
  return tier;
}
function renderFixDone(p, grew) {
  const n = Q.res.filter(r => r != null).length, ok = Q.res.filter(Boolean).length, done = fixToday(p.id) >= FIX.n, played = playedOn(p.id, TODAY);
  // From December 2026 a lesson is no points on the board (POINTS_BY): the large number is what she got right, and
  // the line under it says what the lesson did give, growth for her creature when she has one.
  const pts = POINTS.lesson, pet = !pts && petOn() && petOf(p.id);
  layer.innerHTML = quizShell(`
    <div class="row"><span class="eyebrow">Focus</span><button type="button" class="round" data-act="closeQuiz" aria-label="סגירה">${ICON.close}</button></div>
    <div class="res-top"><span class="display num ${done ? "grad-text" : "muted"}" dir="ltr" style="font-size:72px">${done && pts ? "+" + pts : `${ok}/${n}`}</span>
      <p class="muted">חיזוק: ${esc(Q.topic || "")} · <bdi dir="ltr">${ok}/${n}</bdi> נכונות בפעם הראשונה</p>
      ${done ? `<p class="small">${!pts ? `החיזוק הושלם${pet ? `, ול${esc(pet.n)} זה <bdi dir="ltr">+${PET.lesson}</bdi>` : ""}.` : played ? `החיזוק הושלם: ${pts} נקודות לטבלה.` : `החיזוק הושלם. ${pts} הנקודות נספרות עם חמש השאלות של היום.`}</p>`
        : `<p class="small">עוד ${FIX.n - fixToday(p.id)} שאלות והחיזוק של היום הושלם. אפשר לחזור אליו ממסך הבית.</p>`}</div>
    ${grew.length ? `<section class="glass pad"><span class="eyebrow">On your map</span>${grew.map(g => ktRow(g.t, g.n)).join("")}</section>` : ""}
    <section class="glass pad review"><span class="eyebrow">This round</span>${reviewList()}</section>
    <div class="row" style="flex-wrap:nowrap">${played ? "" : `<button type="button" class="btn btn-aura wide" data-act="start">לשאלות של היום</button>`}
      <button type="button" class="btn btn-ghost wide" data-act="closeQuiz">סיום</button></div>`);
  $(".quiz-in", layer).classList.add("reveal");
}
function renderPractice(p, grew) {
  const n = Q.res.filter(r => r != null).length, ok = Q.res.filter(Boolean).length, left = practiceLeft(p.id);
  layer.innerHTML = quizShell(`
    <div class="row"><span class="eyebrow">Practice</span><button type="button" class="round" data-act="closeQuiz" data-to="know" aria-label="סגירה">${ICON.close}</button></div>
    <div class="res-top"><span class="display num" dir="ltr" style="font-size:72px">${ok}/${n}</span>
      <p class="muted">תרגול, בלי נקודות לטבלה.${ok ? ` ${ok} תשובות נכונות נוספו ליעד המשפחתי.` : ""}</p></div>
    ${grew.length ? `<section class="glass pad"><span class="eyebrow">On your map</span>${grew.map(g => ktRow(g.t, g.n)).join("")}</section>` : ""}
    <section class="glass pad review"><span class="eyebrow">This round</span>${reviewList()}</section>
    <div class="row" style="flex-wrap:nowrap">${left ? `<button type="button" class="btn btn-aura wide" data-act="practice">עוד סבב</button>` : ""}
      <button type="button" class="btn btn-ghost wide" data-act="closeQuiz" data-to="know">למפה</button></div>
    ${left ? "" : `<p class="small faint" style="text-align:center">זה מספיק תרגול להיום. מחר יש עוד.</p>`}`);
  $(".quiz-in", layer).classList.add("reveal");
}

/* ---------- a rehearsal of an exam (2026-12-17) ----------
 * One of the ideas Avsha took up: in the week of an exam, once a day for each exam, a whole test of its topics as the test
 * itself is: sixteen questions, a clock, any order she likes, an answer can be changed, and nothing says right or
 * wrong until she hands it in. Then a mark out of a hundred, what she has and has not got by topic, and every mistake
 * with her answer, the right one and why. The questions are those of the exam's topics (examTopics; with one or two
 * topics on the list, six of the sixteen are from the rest of what her class has reached), as many of each topic, hers
 * of the pool she shares, the ones she has not met first, the day's own five left out.
 * Its rows are kind 4 (api 16): no points on the board, as with practice; they count for the map and the family goal.
 * One she left empty is a row with NO_ANS. "The rehearsal exam should reward growth points or accessories for the
 * creatures. they need an incentive, otherwise they might dismiss it" (Avsha, the same day): handed in with ten answers
 * or more it is growth for her creature, PET.mock and PET.mockOk for every two right (sixteen right is 21, more than any
 * other thing of a day), and the first one, and the fourth, are milestones: a choice of something to wear.
 * The clock stops when she leaves or the phone sleeps, and what she did is kept until midnight (L.mock). */
const MOCK = { n: 16, min: 10, rest: 6, secs: { math: 90 }, each: 50 };
const canMock = () => !LIVE || !!SANDBOX || (FAM.api | 0) >= 16;
/* the rehearsals among some rows of one girl: by day and subject, the mark (an empty answer is a wrong one) */
function mockDays(rs) {
  const by = {};
  rs.filter(r => r.r === 4).forEach(r => { const s = subjOf(r.pool), k = r.d + "|" + s, e = by[k] || (by[k] = { d: r.d, s, n: 0, ok: 0, done: 0, t: {} });
    e.n++; if (r.ok) e.ok++; if (r.a !== NO_ANS) e.done++; const x = e.t[r.t] = e.t[r.t] || [0, 0]; x[1]++; if (r.ok) x[0]++; });
  return Object.values(by).filter(e => e.done >= MOCK.min).map(e => { const low = Object.entries(e.t).filter(([, v]) => v[0] < v[1]).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1])[0];
    return { d: e.d, s: e.s, n: e.n, ok: e.ok, pct: Math.round(e.ok / e.n * 100), weak: low ? low[0] : "" }; }).sort((a, b) => a.d < b.d ? -1 : 1);
}
const mockPast = t => mockDays(rows().filter(r => r.p === t.p && r.r === 4 && subjOf(r.pool) === t.subj && r.d <= t.date && daysBetween(r.d, t.date) <= TEST_LEAD));
function mockSet(prof, t, pool) {
  const today = new Set(dailySet(prof, TODAY).map(q => q.id)), last = {}, theirs = new Set(), mates = new Set(sharers(prof, pool).map(x => x.id).filter(id => id !== prof.id));
  rows().forEach(r => { if (r.pool !== pool) return; if (r.p === prof.id) { if (r.d === TODAY) today.add(r.q); if (!(last[r.q] >= r.d)) last[r.q] = r.d; } else if (mates.has(r.p)) theirs.add(r.q); });
  const rand = rng(hash(`mock|${prof.id}|${t.subj}|${TODAY}`)), focus = examTopics(prof, t), out = [], used = new Set();
  const all = shuffle(shareOf(prof, pool).filter(q => studied(prof, q) && !today.has(q.id) && (last[q.id] || !theirs.has(q.id))), rand);
  /* from each topic in turn, two of the middle level for one easy and one hard, what she has not met before what she has */
  const deal = (topics, want) => {
    const when = q => last[q.id] || "", by = topics.map(tp => ({ n: 0, qs: all.filter(q => q.topic === tp && !used.has(q.id)).sort((a, b) => when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0) })).filter(x => x.qs.length);
    for (let got = 0, i = 0; got < want && by.some(x => x.qs.length); i++) {
      const x = by[i % by.length]; if (!x.qs.length) continue;
      const lv = [2, 1, 3, 2][x.n++ % 4], q = x.qs.find(y => !last[y.id] && y.level === lv) || x.qs.find(y => !last[y.id]) || x.qs.find(y => y.level === lv) || x.qs[0];
      x.qs.splice(x.qs.indexOf(q), 1); used.add(q.id); out.push(q); got++;
    }
  };
  const topics = topicsOf(prof, pool), first = focus ? topics.filter(x => focus.includes(x)) : topics, rest = topics.filter(x => !first.includes(x));
  const parts = examParts(prof, t);
  if (parts) parts.forEach((x, i) => deal(shuffle(x.filter(y => first.includes(y)), rand), Math.floor((MOCK.n + i) / parts.length)));   // as many of each part of the exam
  if (out.length < MOCK.n) deal(shuffle(first, rand), (first.length < 3 && rest.length ? MOCK.n - MOCK.rest : MOCK.n) - out.length);
  if (out.length < MOCK.n && rest.length && (first.length < 3 || out.length < MOCK.min)) deal(shuffle(rest, rand), MOCK.n - out.length);
  return out.map((q, i) => [q, i]).sort((a, b) => a[0].level - b[0].level || a[1] - b[1]).map(x => x[0]);   // the easier first, as a test is
}
const mockKey = (pid, subj) => pid + "|" + subj;   // two exams of one week: each keeps its own unfinished rehearsal
/* Her exams of the coming week that can be rehearsed today, the nearest first: what is under way, or the questions. */
function mockOffers(prof) {
  if (!canMock()) return [];
  const held = new Set(mockDays(rows().filter(r => r.p === prof.id && r.d === TODAY)).map(x => x.s));
  return tests().filter(t => t.p === prof.id && t.date >= TODAY && daysBetween(TODAY, t.date) <= TEST_LEAD && !held.has(t.subj)).sort((a, b) => a.date < b.date ? -1 : 1).map(t => {
    const pool = poolFor(prof, t.subj);
    if (!pool || !asks(prof, pool)) return null;
    const on = (L.mock || {})[mockKey(prof.id, t.subj)], open = on && on.d === TODAY && on.ids.every(id => QIDX[id]) ? on : null, set = open ? open.ids.map(id => QIDX[id]) : mockSet(prof, t, pool);
    return set.length >= MOCK.min ? { t, pool, set, open, secs: set.length * (MOCK.secs[t.subj] || MOCK.each) } : null;
  }).filter(Boolean);
}
const clockSVG = k => `<svg class="mkring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="on" cx="22" cy="22" r="19" pathLength="100" stroke-dasharray="100" stroke-dashoffset="${(100 - 100 * Math.max(0, Math.min(1, k))).toFixed(1)}" transform="rotate(-90 22 22)"/></svg>`;
const clockText = s => s >= 60 ? `${Math.ceil(s / 60)}′` : `${Math.max(0, Math.ceil(s))}″`;
const GIFT_ICON = I('<path d="M4 11h16v9H4z"/><path d="M3 7.5h18V11H3z"/><path d="M12 7.5V20"/><path d="M12 7.5c-1.5-3-5-3.5-5-1.2 0 1.4 2.5 1.2 5 1.2zM12 7.5c1.5-3 5-3.5 5-1.2 0 1.4-2.5 1.2-5 1.2z"/>');
/* what a rehearsal of n questions can give: her creature with the growth beside it, and the gift its next milestone is,
 * with a dot for each rehearsal that takes */
const mockMost = n => PET.mock + PET.mockOk * Math.floor(n / PET.mockPer);
function mockGain(p, n) {
  const pet = petOn() ? petOf(p.id) : null;
  if (!pet) return "";
  const m = petMiles(pet).find(y => y.mock && !(pet.m || {})[y.k]), [have, need] = m ? m.of(petTally(pet)) : [0, 0];
  return `<div class="mkgain"><span class="mkgrow" role="img" aria-label="עד ${mockMost(n)} נקודות גדילה ל${esc(pet.n)}">${petPic(pet.k, petWorn(pet))}<bdi class="num" dir="ltr">+${mockMost(n)}</bdi></span>
    ${m ? `<span class="mkprize" role="img" aria-label="אביזר לבחירה: ${have} מתוך ${need} חזרות">${GIFT_ICON}<span class="path">${Array.from({ length: need }, (_, i) => `<i class="${i < have ? "on" : ""}"></i>`).join("")}</span></span>` : ""}</div>`;
}
function mockCard(p) {
  const x = mockOffers(p)[0];
  if (!x) return "";
  const left = x.open ? x.open.left : x.secs;
  return `<section class="glass pad stack mockcard"><div class="row" style="flex-wrap:nowrap"><span class="mkname">${emb(x.t.subj)}<span class="stack"><b class="fixname">חזרה גנרלית ב${esc(SUBJ[x.t.subj] || x.t.subj)}</b><span class="small muted">המבחן ${inDays(daysBetween(TODAY, x.t.date))} · ${x.set.length} שאלות</span></span></span>
      <span class="mkclock" role="img" aria-label="${Math.ceil(left / 60)} דקות">${clockSVG(left / x.secs)}<b class="num">${clockText(left)}</b></span></div>
    ${mockGain(p, x.set.length)}
    <button type="button" class="btn btn-aura wide" data-act="mock" data-subj="${esc(x.t.subj)}" data-date="${esc(x.t.date)}" ${waitAttr()}>${waiting() ? WAIT_TEXT : x.open ? "להמשיך" : "להתחיל"}</button></section>`;
}
/* beside an exam in her class tab: the marks of its rehearsals so far, and the way into today's */
const mockPips = list => list.length ? `<span class="mkpast num" dir="ltr" role="img" aria-label="חזרות גנרליות: ${list.map(y => y.pct).join(", ")}">${list.map(y => `<i>${y.pct}</i>`).join("")}</span>` : "";
function mockMarks(t) {
  const x = daysBetween(TODAY, t.date) <= TEST_LEAD && mockOffers(me()).find(o => o.t.subj === t.subj && o.t.date === t.date);
  return mockPips(mockPast(t).slice(-3)) + (x ? `<button type="button" class="btn btn-ghost btn-sm" data-act="mock" data-subj="${esc(t.subj)}" data-date="${esc(t.date)}" ${waitAttr()}>חזרה</button>` : "");
}
let MK = null;
function startMock(subj, date) {
  if (waiting()) { if (!waitCue()) toast("רגע, מתעדכן…"); return; }
  const p = me(), x = mockOffers(p).find(o => o.t.subj === subj && o.t.date === date);
  if (!x) { show(view); return; }
  const o = x.open || { d: TODAY, subj, date, ids: x.set.map(q => q.id), ans: [], secs: [], i: 0, left: x.secs, all: x.secs };
  L.mock = L.mock || {}; Object.keys(L.mock).forEach(k => { if (L.mock[k].d !== TODAY) delete L.mock[k]; }); L.mock[mockKey(p.id, subj)] = o; save();
  MK = { pid: p.id, o, set: x.set, since: 0, sure: false };
  renderMock(); mockRun();
}
const mockLeft = () => MK.since ? MK.o.left - (performance.now() - MK.since) / 1000 : MK.o.left;
/* the seconds since the clock last started go off what is left and onto the question on screen */
function mockTime() { const o = MK.o, now = performance.now(); if (MK.since) { const s = (now - MK.since) / 1000; o.left -= s; o.secs[o.i] = (o.secs[o.i] || 0) + s; } MK.since = now; save(); }
function mockPause() { if (!MK || !MK.since) return; mockTime(); MK.since = 0; }
function mockRun() {
  MK.since = performance.now();
  const X = MK, h = setInterval(() => {
    if (MK !== X || !$(".mkscr", layer)) return clearInterval(h);
    if (!MK.since) return;
    const s = mockLeft(), c = $(".mkclock", layer);
    if (s <= 0) { clearInterval(h); buzz([30, 60, 30]); finishMock(); return; }
    if (c) { $(".on", c).setAttribute("stroke-dashoffset", (100 - 100 * s / X.o.all).toFixed(1)); $("b", c).textContent = clockText(s); c.classList.toggle("low", s < X.o.all * 0.15); }
  }, 500);
}
document.addEventListener("visibilitychange", () => { if (!MK || !$(".mkscr", layer)) return; if (document.hidden) mockPause(); else if (!MK.since) MK.since = performance.now(); });
const mockHas = i => { const a = MK.o.ans[i]; return typeof a === "number" || /\d/.test(a || ""); };
const mockFull = () => MK.set.every((_, k) => mockHas(k));
const mockOrd = q => shuffle([0, 1, 2, 3], rng(hash(`mock|${TODAY}|${MK.pid}|${q.id}`)));
const mockDots = () => `<div class="mkdots" style="grid-template-columns:repeat(${MK.set.length},minmax(0,1fr))">${MK.set.map((_, i) => `<button type="button" class="${mockHas(i) ? "on" : ""} ${i === MK.o.i ? "cur" : ""}" data-act="mkGo" data-i="${i}" aria-label="שאלה ${i + 1}${mockHas(i) ? ", יש תשובה" : ""}"><i></i></button>`).join("")}</div>`;
function renderMock() {
  const o = MK.o, i = o.i, q = MK.set[i], ltr = !!q.ltr, T = typedOf(q), a = o.ans[i], n = MK.set.length, last = i === n - 1, full = mockFull();
  let body;
  if (T) { const he = optDir(T.suf) === "rtl";
    body = `<div class="typed" id="typed"><span class="tv" dir="ltr">${T.pre ? `<span>${esc(T.pre)}</span>` : ""}<b id="tval">${esc(a || "")}</b><i class="caret"></i>${T.suf && !he ? `<span>${esc(T.suf)}</span>` : ""}</span>${he ? `<span class="unit">${esc(T.suf)}</span>` : ""}</div>
      <div class="numpad" dir="ltr">${["1", "2", "3", "4", "5", "6", "7", "8", "9", "−", "0", "."].map(c => `<button type="button" data-act="mkNum" data-k="${c}"${c === "−" ? ' aria-label="מינוס"' : ""}>${c}</button>`).join("")}</div>`; }
  else { const keys = ltr ? ["A", "B", "C", "D"] : ["א", "ב", "ג", "ד"];
    body = `<div class="opts" ${ltr ? 'dir="ltr"' : ""}>${mockOrd(q).map((oi, j) => `<button type="button" class="opt ${a === oi ? "sel" : ""}" data-act="mkPick" data-j="${oi}" aria-pressed="${a === oi}"><span class="k">${keys[j]}</span><span dir="${optDir(q.options[oi])}">${fmt(q.options[oi])}</span></button>`).join("")}</div>`; }
  auraMood({ calm: 1, energy: 0.12 });
  layer.innerHTML = quizShell(`${mockDots()}
    <div class="qhead"><button type="button" class="round" data-act="mkQuit" aria-label="יציאה, ההתקדמות נשמרת והשעון נעצר">${ICON.close}</button>
      <span class="mkn num" dir="ltr">${i + 1}<span class="faint"> / ${n}</span></span>
      <span class="mkclock ${mockLeft() < o.all * 0.15 ? "low" : ""}" role="timer" aria-label="הזמן שנשאר">${clockSVG(mockLeft() / o.all)}<b class="num">${clockText(mockLeft())}</b></span></div>
    <h2 class="q" ${ltr ? 'dir="ltr"' : ""}>${fmt(q.q)}</h2>${figOf(q)}
    ${body}
    ${FORMULAS[q.pool] ? `<div class="qtools"><button type="button" class="tool" data-act="formulas" data-pool="${q.pool}"><b class="fsign" dir="ltr">ƒ</b> נוסחאות</button></div>` : ""}
    <div class="mknav"><button type="button" class="btn btn-ghost" data-act="mkGo" data-i="${i - 1}" aria-label="השאלה הקודמת" ${i ? "" : "disabled"}>${DICON.prev}</button>
      ${T ? `<button type="button" class="btn btn-ghost" data-act="mkNum" data-k="del" aria-label="מחיקה">⌫</button>` : ""}
      ${last || full ? `<button type="button" class="btn btn-primary" data-act="mkHand" id="mkHand">להגיש</button>` : ""}${last ? "" : `<button type="button" class="btn ${full ? "btn-ghost" : "btn-primary"}" data-act="mkGo" data-i="${i + 1}" aria-label="השאלה הבאה">${DICON.next}</button>`}</div>`);
  const scr = $(".quiz", layer); scr.classList.add("mkscr"); scr.setAttribute("aria-label", "חזרה גנרלית"); scr.scrollTop = 0;
}
function mockGo(i) { if (!MK || !(i >= 0 && i < MK.set.length) || i === MK.o.i) return; mockTime(); MK.o.i = i; MK.sure = false; SFX.tap(); renderMock(); }
/* an answer in or changed: the strip is drawn again, and when it filled the last empty one, the way to hand it in */
function mockPut(v) {
  const was = mockFull(); MK.o.ans[MK.o.i] = v; MK.sure = false; save();
  if (!was && mockFull() && MK.o.i < MK.set.length - 1) { mockTime(); renderMock(); return; }
  const d = $(".mkdots", layer), b = $("#mkHand", layer); if (d) d.outerHTML = mockDots(); if (b) b.textContent = "להגיש";
}
function mockPick(oi, b) {
  if (!MK) return;
  SFX.tap(); buzz(8);
  $$(".opt", layer).forEach(x => { const on = x === b; x.classList.toggle("sel", on); x.setAttribute("aria-pressed", String(on)); });
  mockPut(oi);
}
function mockNum(c) {
  if (!MK) return;
  const v = typeNum(String(MK.o.ans[MK.o.i] || ""), c); SFX.tap();
  $("#tval", layer).textContent = v; mockPut(v);
}
/* the empty ones shake once and the button says how many; a second tap hands it in as it is */
function mockHand() {
  if (!MK) return;
  const open = MK.set.map((_, k) => k).filter(k => !mockHas(k));
  if (open.length && !MK.sure) { const d = $$(".mkdots button", layer), b = $("#mkHand", layer); open.forEach(k => nope(d[k])); MK.sure = true; if (b) b.textContent = open.length === 1 ? "להגיש עם אחת ריקה" : `להגיש עם ${open.length} ריקות`; return; }
  finishMock();
}
const mockRight = (q, a) => { const T = typedOf(q); return T ? /\d/.test(a || "") && Math.abs(parseFloat(String(a).replace("−", "-")) - T.val) < 1e-9 : a === 0; };
function finishMock() {
  mockPause();
  const X = MK, p = profile(X.pid), o = X.o, pet = petOn() ? petOf(p.id) : null, was = pet ? petLevel(petGrowth(pet)) : null;
  const done = X.set.map((q, i) => ({ q, a: o.ans[i], has: mockHas(i), ok: mockRight(q, o.ans[i]) ? 1 : 0, s: Math.max(0, Math.min(999, Math.round((o.secs[i] || 0) * 10) / 10)) }));
  const before = mockPast({ p: p.id, subj: o.subj, date: o.date }).slice(-1)[0];
  MK = null; delete L.mock[mockKey(p.id, o.subj)]; save();
  if (!done.some(x => x.has)) { layer.innerHTML = ""; show(view); return; }   // an empty paper is none
  // fewer answers than MOCK.min is no rehearsal: what she did answer is practice, and today's can still be held
  const held = done.filter(x => x.has).length >= MOCK.min;
  const add = done.filter(x => held || x.has).map(x => ({ d: TODAY, p: p.id, q: x.q.id, pool: x.q.pool, t: x.q.topic, l: x.q.level, ok: x.ok, r: held ? 4 : 2, s: x.s, f: "", a: x.has ? tapText(x.q, x.a, x.ok).slice(0, 120) : NO_ANS }));
  if (SANDBOX) L.sand.rows.push(...add); else if (LIVE) L.outbox.push({ p: p.id, d: TODAY, rows: add }); else L.rows.push(...add);
  save();
  if (pet) petCredit(p);
  const n = done.length, ok = done.filter(x => x.ok).length;
  mockResult(p, done, { subj: o.subj, n, ok, pct: Math.round(ok / n * 100), before, was, grew: pet && held ? mockMost(ok) : 0 });
  if (LIVE && !SANDBOX) flush(true).then(okd => { if (okd === "fresh") fetchPhotos(); else if (okd) refresh().then(fetchPhotos).catch(() => {}); });
}
function mockResult(p, done, x) {
  const by = {}, a = AURAS[auraOf(p)].c, pet = x.was ? petOf(p.id) : null, g = pet ? petLevel(petGrowth(pet)) : null, gift = pet && petPending(pet).find(m => m.mock);
  done.forEach(y => { const e = by[y.q.topic] = by[y.q.topic] || [0, 0]; e[1]++; if (y.ok) e[0]++; });
  const bars = Object.entries(by).sort((m, k) => m[1][0] / m[1][1] - k[1][0] / k[1][1]).map(([t, v]) => `<div class="mkbar"><bdi>${esc(t)}</bdi><span class="bar"><i style="width:${v[0] / v[1] * 100}%"></i></span><b class="num" dir="ltr">${v[0]}/${v[1]}</b></div>`).join("");
  const wrong = done.map((y, i) => [y, i]).filter(([y]) => !y.ok), tier = x.pct >= 90 ? 3 : x.pct >= 75 ? 2 : x.pct >= 55 ? 1 : 0;
  const row = ([y, i]) => { const hers = y.has ? tapText(y.q, y.a) : ""; return `<details class="pmore mkrv"><summary><span class="mk">${i + 1}</span><span class="t"><b>${esc(y.q.topic)}</b><br><span class="muted" ${y.q.ltr ? 'dir="ltr"' : ""}>${fmt(y.q.q)}</span></span><span class="pchev">${PCHEV}</span></summary>
    <div class="stack">${figOf(y.q, "any")}<p class="small">${hers ? `<span class="bad-t">✗ <span dir="${optDir(hers)}">${fmt(hers)}</span></span><br>` : ""}<span class="good-t">✓ <span dir="${optDir(y.q.options[0])}">${fmt(y.q.options[0])}</span></span></p><p class="small muted" ${y.q.ltr ? 'dir="ltr"' : ""}>${fmt(y.q.explain)}</p></div></details>`; };
  layer.innerHTML = quizShell(`<div class="row"><span class="nm">${emb(x.subj)}<b>חזרה גנרלית ב${esc(SUBJ[x.subj] || x.subj)}</b></span><button type="button" class="round" data-act="closeQuiz" aria-label="סגירה">${ICON.close}</button></div>
    <div class="res-top ${tier ? "" : "low"}"><span class="display num ${tier ? "grad-text" : "muted"}" id="mkpct" dir="ltr">${x.pct}</span>
      <p class="muted"><bdi class="num" dir="ltr">${x.ok}/${x.n}</bdi>${x.before ? ` &nbsp;<span class="mkpast num" dir="ltr" role="img" aria-label="בחזרה הקודמת ${x.before.pct}, עכשיו ${x.pct}"><i>${x.before.pct}</i><i class="${x.pct > x.before.pct ? "up" : ""}">${x.pct}</i></span>` : ""}</p></div>
    ${pet && x.grew ? `<section class="glass pad mkpet"><button type="button" class="mkpetb" data-act="closeQuiz" data-to="pet" aria-label="${esc(pet.n)}">${petPic(pet.k, petWorn(pet))}</button><span class="stack"><span class="row"><b>${esc(pet.n)}</b><b class="num good-t" dir="ltr">+${x.grew}</b></span><span class="bar"><i id="mkpetbar" style="width:${g.lv === x.was.lv ? x.was.have / x.was.need * 100 : 0}%"></i></span><span class="small muted">רמה <b class="num" style="color:var(--text)">${g.lv}</b></span></span></section>` : ""}
    ${gift ? `<button type="button" class="glass petgift" data-act="mkChoose" data-m="${gift.k}">${GIFT_ICON}<span class="stack"><b>בחירה חדשה ל${esc(pet.n)}</b><span class="small">${gift.how}</span></span><span class="chev" aria-hidden="true">‹</span></button>` : ""}
    <section class="glass pad stack">${bars}</section>
    ${wrong.length ? `<section class="glass pad mkwrong">${wrong.map(row).join("")}</section>` : ""}
    <div class="row" style="flex-wrap:nowrap">${wrong.length && canPractice() && practiceLeft(p.id) > 0 ? `<button type="button" class="btn btn-aura wide" data-act="practice">לתרגל את מה שחסר</button>` : ""}<button type="button" class="btn btn-ghost wide" data-act="closeQuiz">סיום</button></div>`);
  $(".quiz-in", layer).classList.add("reveal");
  auraMood({ calm: 0.35, energy: [0.12, 0.4, 0.7, 1][tier], gold: tier === 3 ? 1.3 : 0 });
  if (tier) { SFX.done(); buzz([20, 60, 20]); } else buzz(20);
  if (tier >= 2) setTimeout(() => sparks(innerWidth / 2, innerHeight * 0.25, [a[0], a[1], a[2], "#F2C56B", "#ffffff"], tier === 3 ? 150 : 70, 8), 250);
  if (g) setTimeout(() => { const el = $("#mkpetbar", layer); if (el) el.style.width = Math.min(100, g.have / g.need * 100) + "%"; }, 600);
}

/* ---------- the monthly recap, as stories ---------- */
let STORY = null;
/* then: what follows its closing, when it opened as one of an opening's popups. */
function openRecap(pid, then) {
  const [py, pm] = prevMonth(Y, M), st = stats(pid, py, pm);
  if (!st.played) { toast("עוד אין סיכום לחודש שעבר"); if (then) then(); return; }
  const rk = ranking(py, pm), place = placeOf(rk, pid);
  const best = Object.entries(st.bySubj).filter(([, v]) => v[1] >= 5).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1])[0];
  const perfect = st.days.filter(e => e.ok === 5).length;
  STORY = { i: 0, timer: null, then: then || null, slides: [
    `<span class="eyebrow">Your month</span><span class="display" style="font-size:84px">${MONTHS[pm - 1]}</span><p class="muted">הסיכום שלך. הקישי כדי להמשיך.</p>`,
    `<span class="huge num grad-text">${st.played}</span><span class="display">ימים עם משימה</span><p class="muted">מתוך ${daysIn(py, pm)}. ${st.fullWeeks ? `${st.fullWeeks} שבועות מלאים.` : ""}</p>`,
    `<span class="huge num grad-text" dir="ltr">${st.acc}%</span><span class="display">דיוק</span><p class="muted">${st.ok} תשובות נכונות מתוך ${st.reg}${perfect ? `, ו־${perfect} ימים מושלמים` : ""}.</p>`,
    best ? `<span class="eyebrow">Your strongest</span><span class="display" style="font-size:80px">${SUBJ[best[0]]}</span><p class="muted">${Math.round(best[1][0] / best[1][1] * 100)}% נכון.</p>` : null,
    `<span class="huge num grad-text">#${place}</span><span class="display">${place === 1 ? "האלופה של החודש" : "בטבלה"}</span><p class="muted">${place === 1 ? "אסימון חדש מחכה בכספת." : `${st.points} נקודות. החודש הזה מתחיל מאפס.`}</p>`
  ].filter(Boolean) };
  renderStory();
}
function closeStory() { const S = STORY; if (!S) return; clearTimeout(S.timer); STORY = null; layer.innerHTML = ""; if (S.then) S.then(); }
function renderStory() {
  clearTimeout(STORY.timer);
  const n = STORY.slides.length;
  layer.innerHTML = `<div class="story" role="dialog" aria-modal="true" aria-label="הסיכום החודשי" data-act="storyNext"><div class="aura" aria-hidden="true"><i></i><i></i><i></i></div><div class="story-in">
    <div class="segs">${STORY.slides.map((_, k) => `<span class="seg ${k < STORY.i ? "done" : k === STORY.i ? "cur" : ""}"><i></i></span>`).join("")}</div>
    <div class="row" style="margin-top:12px"><span class="eyebrow">Recap</span><button type="button" class="round" data-act="storyClose" aria-label="סגירה">${ICON.close}</button></div>
    <div class="slide">${STORY.slides[STORY.i]}</div></div></div>`;
  if (!REDUCED) STORY.timer = setTimeout(() => { if (STORY && STORY.i < n - 1) { STORY.i++; renderStory(); } }, 5000);
}

/* ---------- sheets and toasts ---------- */
function sheet(html) { layer.innerHTML = `<div class="sheet-bg" data-act="closeSheet"><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`; }
/* Cues in place of banners (Avsha, 2026-11-27: "if text can be avoided by clear visual cues, that's the route we
 * should take in all aspects of this project"). What is missing or wrong shakes and glows (nope); what was just
 * saved or given arrives in a glow and is brought into view (arrived); a button that still waits for the Sheet
 * pulses (waitCue). Each says whether it found its element: where it did not, the caller still says it in words, so
 * nothing ever passes in silence. */
function cue(el, cls, ms) { if (!el) return false; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); setTimeout(() => el.classList.remove(cls), ms); return true; }
const nope = el => { if (el) buzz(20); return cue(el, "nope", 1700); };
function arrived(el) { for (let d = el && el.closest && el.closest("details:not([open])"); d; d = d.parentElement && d.parentElement.closest("details:not([open])")) d.open = true;
  if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", behavior: REDUCED ? "auto" : "smooth" }); return cue(el, "arrived", 2400); }
const waitCue = () => { const els = $$("[data-wait]"); els.forEach(el => cue(el, "waitcue", 1300)); return els.length > 0; };
/* an exam's row on the screen now, found by a button that carries it (its grade, its delete) */
const examEl = (p, date, subj) => { const b = $$(`[data-date="${date}"][data-subj="${subj}"]`, app).find(x => x.dataset.p === p); return b ? (b.closest("tr, .trow, .markrow, .exrow") || b) : null; };
function toast(msg) {
  const t = document.createElement("div"); t.className = "toast" + ($(".petscr", layer) ? " high" : ""); t.setAttribute("role", "status"); t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2800);
}
let TS = null;
function testSheet(pid, keep, past) {   // past: an exam that came back and was never entered, hers to enter with its date
  const dad = view === "parent";
  const kept = TS && keep ? TS.files : [];   // another girl picked: the pictures stay
  TS = { p: pid || (dad ? FAM.profiles[0].id : me().id), past: !!past && !dad, files: kept || [] };
  const p = profile(TS.p), subs = subjectsOf(p);
  // An exam one twin enters is her sister's too (2026-11-26: one twin had entered the English exam of 6.12 and the
  // other, in the same class, had none). Hers to switch off, when they sit different exams.
  const mates = SANDBOX || !p.pair ? [] : FAM.profiles.filter(q => q.id !== p.id && q.pair === p.pair);
  sheet(`<h3>${TS.past ? "מבחן שחזר" : "מבחן בקרוב"}</h3><p class="small muted">${TS.past ? "מתי היה המבחן, ובאיזה מקצוע? מיד אחר כך מזינים את הציון." : `שבוע לפני המבחן, רוב השאלות ${dad ? "שלה " : ""}יהיו מהמקצוע הזה.`}</p>
    ${dad ? `<div class="field"><label>של מי?</label><div class="seg-pick">${FAM.profiles.map(q => `<button type="button" data-act="pickGirl" data-id="${q.id}" aria-pressed="${q.id === TS.p}">${esc(q.name)}</button>`).join("")}</div></div>` : ""}
    <div class="field"><label>מקצוע</label><div class="seg-pick" id="tsub">${subs.map((s, i) => `<button type="button" data-act="pickSub" data-k="${s}" aria-pressed="${i === 0}">${SUBJ[s]}</button>`).join("")}</div></div>
    ${mates.length ? `<div class="field"><div class="seg-pick" id="tmates">${mates.map(q => `<button type="button" data-act="pickMate" data-id="${q.id}" aria-pressed="true">גם ל${esc(q.name)}</button>`).join("")}</div>
      <span class="small faint">אותה כיתה, אותו מבחן: הוא נשמר לשתיהן. אם הוא רק של אחת, מכבים.</span></div>` : ""}
    <div class="field"><label for="tdate">תאריך</label><input id="tdate" type="date" ${TS.past ? `min="${addDays(TODAY, -2 * GRADE.days)}" max="${addDays(TODAY, -1)}" value="${addDays(TODAY, -7)}"` : `min="${TODAY}" value="${addDays(TODAY, TEST_LEAD)}"`}></div>
    <div class="field"><label for="tnote">על מה? (לא חובה)</label><input id="tnote" maxlength="40" placeholder="למשל: משוואות"></div>
    ${canPage() && !TS.past ? `<button type="button" class="btn btn-ghost wide" data-act="testPic">${ICON.cam.replace("<svg", '<svg width="18" height="18"')} רשימת הנושאים</button><div class="pthumbs" id="tthumbs"></div>` : ""}
    <button type="button" class="btn btn-primary wide" data-act="saveTest">שמירה</button>`);
  if (keep) { $("#tdate").value = keep.date; $("#tnote").value = keep.note; }
  testThumbs();
}
function testThumbs() { const box = $("#tthumbs"); if (box && TS) box.innerHTML = thumbsHTML(TS.files, false).replace(/pageDrop/g, "testDrop"); }
function readPhoto(file) {
  const url = URL.createObjectURL(file);
  fitPhoto(url).then(d => {
    URL.revokeObjectURL(url);
    L.avatars[me().id] = d; save(); show("me");
    if (canShare()) { toast("נשמר. גם האחיות שלך רואות את התמונה."); sharePhoto(); } else toast("נשמר בטלפון שלך בלבד");
  }).catch(() => toast("לא הצלחתי לקרוא את התמונה"));
}

/* ---------- one handler for every tap ---------- */
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]");
  if (!b) return;
  const act = b.dataset.act;
  if ((act === "closeSheet" || act === "closeFormulas") && e.target !== b) return;
  if (act === "storyNext" && e.target.closest("[data-act=storyClose]")) return;
  switch (act) {
    case "tab": SFX.tap(); show(b.dataset.to); break;
    case "petOpen": SFX.tap(); show("pet"); break;
    case "petWorlds": { const p = me(), pet = p && petOf(p.id); if (pet) { SFX.tap(); renderWorlds(worldDue(pet) ? "first" : "move"); } break; }
    case "worldTry": worldTry(b.dataset.k); break;
    case "worldTake": worldTake(); break;
    case "petPick": SFX.tap(); renderPetPick(b.dataset.k); break;
    case "petAdopt": petAdopt(b.dataset.k); break;
    case "petAct": petAct(b.dataset.k); break;
    case "petWardrobe": SFX.tap(); renderWardrobe(); break;
    case "petMusic": L.petMusic = L.petMusic === false; save(); b.classList.toggle("off", L.petMusic === false); b.setAttribute("aria-pressed", String(L.petMusic !== false)); petTheme(); break;   // off: themeOn turns false and it fades out
    case "petWear": petWear(b.dataset.k); break;
    case "petVisit": SFX.tap(); renderVisit(b.dataset.id, !!b.dataset.dad); break;
    case "petHeart": petHeart(b.dataset.id, b.dataset.g); break;
    case "petChoose": SFX.tap(); renderChoose(b.dataset.m); break;
    case "petTryOn": petTryOn(b.dataset.k); break;
    case "petTake": petTakeTap(b.dataset.m); break;
    case "petTry": {   // his review, in the test profile only: growth, every outfit, or another creature
      const p = me(), pet = p && petOf(p.id);
      if (!SANDBOX || !pet) break;
      if (b.dataset.k === "new") { delete L.pet[p.id]; if (L.petSleep) delete L.petSleep[p.id]; save(); renderPetPick("fox"); break; }
      if (b.dataset.k === "grow") { pet.g0 = (+pet.g0 || 0) + 100; petEarn(pet); petSave(p.id, pet); openPet(); break; }
      if (b.dataset.k === "pick") {   // the next milestone, as if reached: its choice
        petEarn(pet); const next = petMiles().find(m => !pet.m[m.k]);
        if (next) { pet.m[next.k] = TODAY; petSave(p.id, pet); }
        if (petPending(pet).length) renderChoose(); else toast("כל הבחירות כבר נבחרו");
        break;
      }
      if (b.dataset.k === "worlds") { pet.bo = pet.bo || {}; worldKeys().forEach(k => { pet.bo[k] = pet.bo[k] || TODAY; }); if (!worldOf(pet) && worldKeys().length) { pet.b = worldKeys()[0]; pet.bv = Date.now(); } petSave(p.id, pet); renderWorlds("move"); break; }
      petEarn(pet); petItems().forEach(k => { if (!pet.o[k]) pet.o[k] = TODAY; }); let nth = 0; petMiles().forEach(m => { pet.m[m.k] = pet.m[m.k] || TODAY; if (!m.bg) pet.pm[m.k] = pet.pm[m.k] || petItems()[nth++]; });
      petSave(p.id, pet); renderWardrobe(); break;
    }
    case "petBack": { const p = me(); SFX.tap(); if (p && petOf(p.id)) renderPet(); else { layer.innerHTML = ""; show("home"); } break; }
    case "petRename": { const r = $("#petrename", layer); if (r) { r.hidden = !r.hidden; if (!r.hidden) $("#petname", layer).focus(); } break; }
    case "petRenameSave": { const p = me(), pet = p && petOf(p.id), v = String(($("#petname", layer) || {}).value || "").trim().slice(0, PET.name); if (pet && v) { pet.n = v; petSave(p.id, pet); renderPet(); } break; }
    case "toSubj": { const el = document.getElementById("subj-" + b.dataset.k), fold = el && $("details", el);   // its fold opens, and glows where it lands
      if (el) { SFX.tap(); if (fold) fold.open = true; el.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }); cue(fold || el, "arrived", 2400); } break; }
    case "start": { const r = b.getBoundingClientRect(); startQuest(); if (Q) iris(r); break; }
    case "practice": { const r = b.getBoundingClientRect(); startPractice(); if (Q) iris(r); break; }
    case "fix": { const r = b.getBoundingClientRect(); startFix(); if (Q) iris(r); break; }
    case "mock": { const r = b.getBoundingClientRect(); startMock(b.dataset.subj, b.dataset.date); if (MK) iris(r); break; }
    case "mkPick": mockPick(+b.dataset.j, b); break;
    case "mkNum": mockNum(b.dataset.k); break;
    case "mkGo": mockGo(+b.dataset.i); break;
    case "mkHand": mockHand(); break;
    case "mkChoose": SFX.tap(); show("pet"); renderChoose(b.dataset.m); break;
    case "mkQuit": mockPause(); MK = null; layer.innerHTML = ""; show(view); break;
    case "idea": SFX.tap(); ideaOpen(b.dataset.pool, b.dataset.t); break;
    case "moveNext": if (b.mv) { SFX.tap(); b.mv.next(); } break;
    case "fixGo": if (Q && Q.kind === "fix") renderQuestion(); break;
    case "answer": answer(+b.dataset.j, b); break;
    case "num": numKey(b.dataset.k); break;
    case "numGo": numGo(); break;
    case "ear": earSay(true); break;
    case "earStop": earStop(); break;
    case "earText": { const x = $("#earread", layer); if (x) x.hidden = !x.hidden; SFX.tap(); break; }
    case "spell": spellTap(b); break;
    case "spellGo": spellGo(); break;
    case "pair": pairTap(b); break;
    case "fifty": useFifty(); break;
    case "flag": { const k = Q.queue[Q.i]; Q.flags[k] = !Q.flags[k]; keepProgress(); b.setAttribute("aria-pressed", String(!!Q.flags[k])); $("span", b).textContent = flagText(Q.flags[k]); SFX.tap(); break; }
    case "formulas": openFormulas(b.dataset.pool); break;
    case "closeFormulas": case "formulasDone": { const f = $(".formbg"); if (f) f.remove(); break; }
    case "listen": speak(cur().q.q); break;
    case "next": if (Q.i < Q.queue.length - 1) { Q.locked = false; Q.i++; keepProgress(); renderQuestion(); } else finishQuest(); break;
    // leaving the five keeps them for later; leaving a practice round ends it with what she answered
    case "quit": if (Q.ear) { try { speechSynthesis.cancel(); } catch (err) { /* none */ } }
      if (Q.kind === "day") { keepProgress(); Q = null; layer.innerHTML = ""; show(view === "pet" ? "pet" : "home"); } else finishQuest(); break;
    // a round begun in her creature's world ends back in it
    case "closeQuiz": Q = null; layer.innerHTML = ""; show(b.dataset.to || (view === "pet" ? "pet" : "home"));
      if (b.dataset.pops && me() && !L.parent) popupsFrom(POP_GOT, me());   // pops: a new token's ceremony, one of the opening's popups
      else if (me() && !L.parent) weeksCheck(me());   // the day just closed made her fourth full week: its popup now
      break;
    case "recap": openRecap(me().id); break;
    case "storyNext": if (STORY.i < STORY.slides.length - 1) { STORY.i++; renderStory(); } else closeStory(); break;
    case "storyClose": closeStory(); break;
    case "aura": {
      const p = me(); L.auras[p.id] = b.dataset.k; save(); applyAura(b.dataset.k); SFX.tap();
      $$("[data-act=aura]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      if (LIVE && !SANDBOX) api("profile", { p: p.id, aura: b.dataset.k }).catch(() => {});
      break;
    }
    case "photo": $("#photoFile").click(); break;
    case "photoOff": delete L.avatars[me().id]; save(); show("me"); sharePhoto(); toast("התמונה הוסרה"); break;
    case "toggle": L[b.dataset.k] = !L[b.dataset.k]; save(); b.setAttribute("aria-checked", String(L[b.dataset.k])); if (b.dataset.k === "sound") soundSwitched(); else SFX.tap(); break;
    case "soundTest": soundTest(); break;
    case "install": if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; if (DESK) repaint(); } break;
    case "become": L.me = b.dataset.id; save(); applyAura(auraOf(me())); show("home"); break;
    case "parent": parentOK = false; pin = ""; dropUnlock(); applyAura("chrome"); show("parent"); break;
    case "leaveParent": parentOK = false; pin = ""; dropUnlock(); if (me()) { applyAura(auraOf(me())); show("home"); } else if (LIVE && L.parent) show("parent"); else show("home"); break;
    case "pin": {
      SFX.tap();
      if (b.dataset.k === "del") pin = pin.slice(0, -1); else if (pin.length < 4) pin += b.dataset.k;
      if (pin.length === 4) {
        let good = false;
        const tried = pin;
        if (LIVE) {
          /* On his own phone a PIN the Sheet took once is known here (2026-12-07: "the loading time between entering my
           * code to when the app loads ... can be optimized"): his screen opens at once and the Sheet is asked after;
           * if it was changed meanwhile, the screen locks again. Kept as a digest with the family code, never as typed,
           * and only on the phone he made his (L.parent), not on a girl's where he looks in. Elsewhere, or a PIN this
           * phone has not seen, waits for the Sheet as before, the dots pulsing meanwhile. */
          const h = await pinDigest(tried);
          if (L.parent && L.pinH && h === L.pinH) {
            good = true;
            api("pin", { pin: tried }).catch(err => { if (!err.refused) return; delete L.pinH; save(); if (parentPin !== tried) return;
              parentOK = false; parentPin = ""; dropUnlock(); layer.innerHTML = ""; show("parent"); toast("הקוד השתנה: צריך להקיש אותו שוב"); });
          } else {
            show("parent"); const dots = $("#pinDots"); if (dots) dots.classList.add("busy");   // four dots, breathing while the Sheet is asked
            try { await api("pin", { pin: tried }); good = true; if (L.parent) { L.pinH = h; save(); } } catch (err) { good = false; }
          }
        }
        else good = pin === String(FAM.settings.parentPin || "1234");
        if (good) { parentOK = true; parentPin = tried; pin = ""; keepUnlock(); show("parent"); dadPopups(); if (LIVE && pendWaiting()) pushPend(); return; }   // his changes that waited for his unlock go now
        pin = ""; show("parent"); $("#pinDots").classList.add("err"); buzz(80); return;
      }
      show("parent"); break;
    }
    case "grant":
      sheet(`<h3>אסימון ל${esc(profile(b.dataset.id).name)}?</h3><p class="muted">מעבר לאסימון של אלופת החודש. היא תראה אותו בכספת.</p>
        <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-primary wide" data-act="grantYes" data-id="${b.dataset.id}">להעניק</button><button type="button" class="btn btn-ghost wide" data-act="closeSheet">ביטול</button></div>`);
      break;
    case "grantYes": {
      const id = b.dataset.id;
      if (LIVE) { try { await sendNow("grant", { p: id, pin: parentPin }, F => { F.tokens[id] = (+F.tokens[id] || 0) + 1; F.tokenLog = (F.tokenLog || []).concat({ d: TODAY, p: id, change: 1, reason: "gift from parent" }); }, b); } catch (err) { toast("לא נשמר. נסה שוב."); break; } }
      else { FAM.tokens[id] = (+FAM.tokens[id] || 0) + 1; L.demoTokens = FAM.tokens; L.demoLog = (L.demoLog || []).concat({ d: TODAY, p: id, change: 1, reason: "gift from parent" }); save(); }
      SFX.coin(); show("parent");
      { const chip = $(`[data-act=grant][data-id="${id}"]`, app), r = chip && chip.getBoundingClientRect();   // given: a coin's burst of gold on her name
        if (arrived(chip)) { if (!REDUCED) sparks(r.left + r.width / 2, r.top + r.height / 2, ["#F2C56B", "#FFE08A", "#FFFFFF"], 18); } else toast("ניתן"); }
      break;
    }
    case "pickPause": {
      const w = b.dataset.w, list = new Set(pauseWeeks());
      if (list.has(w)) list.delete(w); else list.add(w);
      const pause = [...list].sort().slice(-30);   // the script keeps 30 at most
      if (LIVE) write("settings", { pause }, true);
      else { L.demoSettings = Object.assign(L.demoSettings || {}, { pause }); Object.assign(FAM.settings, L.demoSettings); save(); }
      show("parent");
      { const nb = $(`[data-act=pickPause][data-w="${w}"]`, app); if (!arrived(nb)) toast(list.has(w) ? "השבוע עצור" : "העצירה בוטלה"); }
      break;
    }
    case "pickBonus": b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); break;
    case "pickDays": $$("#bdays button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); break;
    case "saveBonus": case "cancelBonus": {
      const ids = act === "cancelBonus" ? [] : $$("#bids [aria-pressed=true]").map(x => x.dataset.id), days = +(($("#bdays [aria-pressed=true]") || {}).dataset || {}).k || 0;
      const note = $("#bnote").value.trim() || BONUS_NOTE, week = lastFullWeek(Y, M);
      if (LIVE) write("settings", { bonus: ids.length ? `${THIS_MONTH}|${ids.join(",")}|${days}|${week}` : "", bonusNote: note }, true);
      else { L.demoSettings = Object.assign(L.demoSettings || {}, { bonus: ids.length ? { month: THIS_MONTH, ids, days, week, note } : null }); Object.assign(FAM.settings, L.demoSettings); save(); }
      show("parent"); toast(ids.length ? "המתנה מתוזמנת ל־1 בחודש" : "המתנה בוטלה"); break;
    }
    case "popPreview": {
      const rk = ranking(Y, M), lead = rk.find(r => r.points > 0);
      if (!lead || !openPops(Y, M, profile(lead.id), true, ($("#bnote") || {}).value || BONUS_NOTE)) toast("עוד אין נקודות החודש");
      break;
    }
    case "popToken": popToken(); break;
    case "popNext": if (POP.i < POP.steps.length - 1) { POP.i++; renderPop(); } else closePops(); break;
    case "popRecap": closePops("recap"); break;
    case "luckNext": if (LUCK && LUCK.i < LUCK.steps.length - 1) { LUCK.i++; renderLuck(); } else closeLuck(); break;
    case "factOpen": { const f = factOf(TODAY); if (f && !layer.innerHTML) openFact(f, view === "parent" ? null : me()); break; }
    case "factClose": closeFact(); break;
    case "factShare": factShare(); break;
    case "starToken": starToken(); break;
    case "weeksToken": weeksToken(); break;
    case "weeksNext": if (WEEKS && WEEKS.i < WEEKS.steps.length - 1) { WEEKS.i++; renderWeeks(); } else closeWeeks(); break;
    case "weeksPreview": {
      const ids = FAM.profiles.slice(0, Math.min(3, +b.dataset.n || 1)).map(p => p.id);
      const all = ids.map(id => ({ p: id, d: TODAY, change: 1, reason: "weeks " + PATH.every }));
      WEEKS = { steps: [{ week: weekStart(TODAY), all, fresh: all }], i: 0, viewer: null, who: "dad", preview: true, back: "parent" };
      renderWeeks(); break;
    }
    case "starNext": if (STAR && STAR.i < STAR.steps.length - 1) { STAR.i++; renderStar(); } else closeStar(); break;
    case "starPreview": {
      const p = FAM.profiles[0];
      STAR = { steps: [{ p: p.id, d: TODAY, change: 1, reason: "exams 3" }], i: 0, viewer: null, who: "dad", preview: true, back: "parent",
               fake: [{ grade: 92, subj: "eng" }, { grade: 88, subj: "math" }, { grade: 95, subj: subjectsOf(p)[2] || "heb" }] };
      renderStar(); break;
    }
    case "luckPreview": {
      const up = tests().filter(t => t.date >= TODAY && profile(t.p)).sort((a, b) => a.date < b.date ? -1 : 1)[0];
      const same = up ? tests().filter(t => t.date === up.date && t.subj === up.subj && profile(t.p)) : [];
      const g = up ? { date: up.date, subj: up.subj, who: [...new Set(same.map(t => t.p))], notes: [...new Set(same.map(t => t.note).filter(Boolean))] }
        : { date: addDays(TODAY, 1), subj: "math", who: [FAM.profiles[0].id], notes: [] };
      LUCK = { steps: [g], i: 0, viewer: null, who: "dad", preview: true, back: "parent" };
      renderLuck(); break;
    }
    case "savePrizes": {
      const v = { prize5: $("#p5").value.trim(), prize10: $("#p10").value.trim(), goalReward: $("#pg").value.trim() }, gEl = $("#pgn");
      if (gEl) {   // the goal's number: a whole number in range, or its field shakes and nothing is saved
        const g = Math.round(+gEl.value);
        if (!(g >= GOAL.min && g <= GOAL.max)) { if (!nope(gEl)) toast(`היעד הוא מספר בין ${GOAL.min} ל־${GOAL.max}.`); break; }
        v.goal = g;
      }
      if (LIVE) write("settings", v, true);
      else { L.demoSettings = Object.assign(L.demoSettings || {}, v); Object.assign(FAM.settings, v); save(); }
      toast("נשמר. הבנות יראו את זה בכספת."); break;
    }
    case "redeem": {
      const n = +FAM.tokens[me().id] || 0, val = +FAM.settings.tokenValue || 100;
      sheet(`<h3>לפדות אסימון?</h3><p class="muted">${val} ₪. יישארו לך ${n - 1}.${n < 5 ? ` עוד ${5 - n} ומגיעים לפרס הגדול.` : ""}</p>
        <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-aura wide" data-act="redeemYes">כן, לפדות</button><button type="button" class="btn btn-ghost wide" data-act="closeSheet">לשמור</button></div>`);
      break;
    }
    case "redeemYes": {
      const id = me().id;
      // A cashing that got no answer may still have reached the Sheet: a second tap then took a second token (100 ₪ of
      // his). The tap carries a number of its own, the same one for ten minutes after a try that got no answer, and the
      // script of api 14 cashes a number once. An older script takes no notice of it.
      const kept = L.cashing && L.cashing.p === id && Date.now() - L.cashing.at < 600000 ? L.cashing : null;
      const rid = kept ? kept.rid : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
      if (LIVE) { L.cashing = { p: id, rid, at: kept ? kept.at : Date.now() }; save(); }
      if (LIVE) { try { await sendNow("redeem", { p: id, rid }, F => { F.tokens[id] = Math.max(0, (+F.tokens[id] || 0) - 1); F.tokenLog = (F.tokenLog || []).concat({ d: TODAY, p: id, change: -1, reason: "redeemed for " + (+FAM.settings.tokenValue || 100) }); }, b); } catch (err) { toast("לא עבר. נסי שוב כשיש אינטרנט."); layer.innerHTML = ""; break; } delete L.cashing; save(); toast("נשלח לאבא"); }
      else { FAM.tokens[id] = Math.max(0, (+FAM.tokens[id] || 0) - 1); L.demoTokens = FAM.tokens; L.demoLog = (L.demoLog || []).concat({ d: TODAY, p: id, change: -1, reason: "redeemed for " + (+FAM.settings.tokenValue || 100) }); save(); toast("בגרסה האמיתית אבא מקבל על זה מייל"); }
      SFX.coin(); show("vault"); break;
    }
    case "closeSheet": layer.innerHTML = ""; break;
    case "dday": DDAY = b.dataset.d; { const y = window.scrollY; show("parent", true); window.scrollTo(0, y); } break;
    case "dstep": DDAY = addDays(DDAY || TODAY, +b.dataset.n); { const y = window.scrollY; show("parent", true); window.scrollTo(0, y); } break;
    case "dsync": deskSync(true); break;
    case "ptab": ptab = b.dataset.k; if (parentOK) keepUnlock(); SFX.tap(); show("parent"); break;
    case "pjump": { const el = document.getElementById(b.dataset.to); if (el) el.scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" }); break; }
    case "sandbox": {
      const g = profile(b.dataset.id);
      L.sand = L.sand || { rows: [], tests: [] };
      SANDBOX = { p: { id: "test", name: "ניסיון", track: g.track, pair: "", slot: 0, flavor: g.flavor, aura: g.aura } };
      save(); applyAura(auraOf(SANDBOX.p)); show("home"); break;
    }
    case "sandExit": SANDBOX = null; Q = null; applyAura("chrome"); show("parent"); break;
    case "sandReset":
      L.sand = { rows: [], tests: [] }; delete L.progress.test; if (L.sky) delete L.sky.test; Object.keys(L.mock || {}).forEach(k => { if (/^test\|/.test(k)) delete L.mock[k]; }); if (L.seenTok) delete L.seenTok.test;
      save(); show("home"); toast("הפרופיל אופס: אפשר לשחק את היום מחדש"); break;
    case "addTest": testSheet(null, null, !!b.dataset.past); break;
    case "pickGirl": if (TS && TS.busy) break; testSheet(b.dataset.id, { date: $("#tdate").value, note: $("#tnote").value }); break;
    case "delTest": {
      const d = b.dataset;
      sheet(`<h3>למחוק את המבחן?</h3><p class="muted">${esc(SUBJ[d.subj] || d.subj)} · ${dateHe(d.date)}</p>
        <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-primary wide" data-act="delTestYes" data-p="${esc(d.p)}" data-date="${esc(d.date)}" data-subj="${esc(d.subj)}">למחוק</button><button type="button" class="btn btn-ghost wide" data-act="closeSheet">ביטול</button></div>`);
      break;
    }
    case "delTestYes": {
      const d = b.dataset;
      const mine = SANDBOX ? L.sand.tests : L.tests;
      if (LIVE && !SANDBOX) write("untest", { p: d.p, date: d.date, subj: d.subj });
      else { const i = mine.findIndex(t => t.p === d.p && t.date === d.date && t.subj === d.subj); if (i >= 0) mine.splice(i, 1); save(); }
      show(view); toast("המבחן נמחק"); break;
    }
    case "pickSub": $$("#tsub button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); break;
    case "unflag": case "block": case "unblock": {
      // a decision on a mark, from his Today tab or from the sheet of what waits (which is then drawn again)
      const d = b.dataset, inNews = !!NEWS && !!b.closest(".news"), topic = d.kind === "t";
      const q = QIDX[d.q], text = q ? q.q.slice(0, 300) : "";
      const gone = r => r.f && (act === "unflag" ? r.p === d.p && r.d === d.d && r.q === d.q
        : profile(r.p) && profile(d.p) && scopeOf(profile(r.p)) === scopeOf(profile(d.p)) && r.pool === d.pool && (topic ? (QIDX[r.q] ? QIDX[r.q].topic : r.t) === d.t : r.q === d.q));
      if (LIVE) {   // made here at once and sent after (write): it used to wait for two answers of the Sheet's
        if (act === "unflag") write("unflag", { p: d.p, d: d.d, q: d.q }, true);
        else if (act === "block") write("block", Object.assign({ p: d.p, pool: d.pool, t: d.t, text, mark: d.q }, topic ? {} : { q: d.q }), true);
        else write("unblock", { s: d.s, pool: d.pool, t: d.t, q: d.q || "" }, true);
      } else {
        let list = (FAM.settings.blocked || []).slice();
        if (act === "block") list.push(Object.assign({ s: scopeOf(profile(d.p)), pool: d.pool, t: d.t, d: TODAY, by: d.p, text }, topic ? {} : { q: d.q }));
        if (act === "unblock") list = list.filter(x => !(x.s === d.s && x.pool === d.pool && (x.q || "") === (d.q || "") && (x.q ? true : x.t === d.t)));
        if (act !== "unblock") [L.rows, EXAMPLE].forEach(rs => rs.forEach(r => { if (gone(r)) r.f = ""; }));
        L.demoSettings = Object.assign(L.demoSettings || {}, { blocked: list }); FAM.settings.blocked = list; save();
      }
      toast(act === "unflag" ? "הסימון הוסר" : act === "unblock" ? "נפתח מחדש" : topic ? "הנושא נעצר" : "השאלה נעצרה");
      if (inNews) { renderNews(); if (!NEWS) { show("parent"); popupsFrom(POP_TOKEN, null); } else STALE = true; } else show("parent");   // the last of what waited was settled: the sheet is gone, and what is still due follows
      break;
    }
    case "closeNews": NEWS = null; layer.innerHTML = ""; if (!starCheck(null)) popupsFrom(POP_TOKEN, null); break;
    case "snap": pickPhotos(list => snapSheet({}, list)); break;
    case "pageMore": pickPhotos(pageAdd); break;
    case "passPick": { const id = b.dataset.id; pickPhotos(list => snapSheet({ dad: true, p: id }, list)); break; }
    case "passWho": if (PG && !PG.busy) { PG.p = b.dataset.id; $$("#pwho button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); } break;
    case "examShot": { const t = tests().find(x => x.p === b.dataset.p && x.date === b.dataset.date && x.subj === b.dataset.subj); if (t) pickPhotos(list => snapSheet({ exam: t }, list)); break; }
    case "testPic": if (TS && !TS.busy) pickPhotos(list => { if (!TS || TS.busy) return; TS.files.push(...asFiles(list, PAGE.send - TS.files.length)); testThumbs(); }); break;
    case "testDrop": if (TS && !TS.busy) { const f = TS.files.splice(+b.dataset.i, 1)[0]; if (f) URL.revokeObjectURL(f.url); testThumbs(); } break;
    case "gotClose": closeGot(false); break;
    case "gotAgain": { const p = me(); pickPhotos(list => snapSheet({}, list), () => popupsFrom(POP_GOT, p)); closeGot(true); break; }
    case "gotPreview": { const p = FAM.profiles[0]; applyAura(auraOf(p)); renderGot(p, [{ p: p.id, f: "", st: "done", n: 24, subj: "math", note: PAGE_KINDS.ex.tag, d: TODAY, done: TODAY }], true); break; }
    case "examBack": examBackSheet(); break;
    case "pagePickSub": $$("#psub button").forEach(x => x.setAttribute("aria-pressed", String(x === b))); break;
    case "pageDrop": if (PG && !PG.busy) { const f = PG.files.splice(+b.dataset.i, 1)[0]; if (f) URL.revokeObjectURL(f.url); pageThumbs(); } break;
    case "pageSend": pageSend(); break;
    case "pickMate": b.setAttribute("aria-pressed", String(b.getAttribute("aria-pressed") !== "true")); break;
    case "gradeOpen": gradeSheet(b.dataset.p, b.dataset.date, b.dataset.subj); break;
    case "gradeLater": L.gradeLater = L.gradeLater || {}; L.gradeLater[b.dataset.k] = addDays(TODAY, GRADE.later); save(); show(view); break;
    case "gradePick": $("#gradeFile").click(); break;
    case "gradeSave": {
      const d = b.dataset, dad = view === "parent", clear = !!d.clear, raw = clear ? "" : $("#gval").value.trim(), g = raw === "" ? "" : Math.round(+raw);
      if (!clear && (raw === "" || isNaN(g) || g < 0 || g > 100)) { if (!nope($("#gval"))) toast("ציון בין 0 ל־100"); break; }   // not a grade: its field shakes
      const go = $("#gradeSave"), file = !clear && GR && GR.file;
      if (go) { go.disabled = true; go.textContent = file ? "שולחת את הצילום…" : "שומר…"; }
      let photo = "";
      if (file) { try { photo = await fitPage(file); } catch (err) { toast("לא הצלחתי לקרוא את התמונה"); if (go) { go.disabled = false; go.textContent = "שמירה"; } break; } }
      if (LIVE && !SANDBOX) {
        const body = { p: d.p, date: d.date, subj: d.subj, grade: g }, his = dad && canProve();
        if (!photo) write("grade", body, his);
        else {
          try { await sendNow("grade", Object.assign({ data: photo }, body, his ? { pin: parentPin } : {}), F => mirror({ a: "grade", b: body, pin: his, at: Date.now() }, F), go, 90000);
            [FAM.exams || [], FAM.tests || []].forEach(list => list.forEach(x => { if (x.p === d.p && x.date === d.date && x.subj === d.subj && !x.f) x.f = "local"; })); }   // its photo is in his Drive now; its id comes with the next reading
          catch (err) { toast("לא נשמר. נסו שוב."); if (go) { go.disabled = false; go.textContent = "שמירה"; } break; }
        }
      } else {
        const x = (SANDBOX ? L.sand.tests : L.tests).find(z => z.p === d.p && z.date === d.date && z.subj === d.subj);
        if (x) { if (g === "") { delete x.grade; x.f = ""; x.yes = ""; } else { x.grade = g; if (photo) x.f = "local"; x.yes = dad ? "yes" : ""; } }
        save(); if (!SANDBOX) demoExamTokens(d.p);
      }
      if (GR && GR.url) URL.revokeObjectURL(GR.url);
      GR = null;
      if (dad && g !== "") dadSaw([`grade|${d.p}|${d.date}|${d.subj}|${g}`]);
      const grew = !dad && g !== "" && me() ? petGive(me(), "G") : 0;   // a grade she entered is growth for her creature, once a day
      show(view);
      // saved: its row arrives in a glow (the chip by the grade says where it stands); in words if no row of it is on this screen, or to say what it gave her creature
      const lit = arrived(examEl(d.p, d.date, d.subj)), said = g === "" ? "הציון נמחק" : dad ? "הציון נשמר" : photo ? "נשמר. אבא יאשר והמבחן ייספר." : "הציון נשמר.";
      if (grew) sharedToast(me(), said, grew); else if (!lit) toast(said);
      if (dad && g !== "") starCheck(null);   // a third exam above 85: the token's popup, at once
      break;
    }
    case "gradeOk": {
      const d = b.dataset, yes = !!d.yes, inNews = !!NEWS && !!b.closest(".news");
      if (LIVE) write("gradeok", { p: d.p, date: d.date, subj: d.subj, yes }, true);   // at once; the token for a third exam follows when the Sheet has granted it (pushPend)
      else { const x = L.tests.find(z => z.p === d.p && z.date === d.date && z.subj === d.subj); if (x) x.yes = yes ? "yes" : "no"; save(); demoExamTokens(d.p); }
      toast(yes ? "אושר: המבחן נספר" : "לא אושר");
      if (inNews) { renderNews(); if (NEWS) { STALE = true; break; } }
      show("parent"); if (!starCheck(null) && inNews) popupsFrom(POP_TOKEN, null);   // a third exam above 85: the token's popup, at once; else, the news sheet having closed, what is still due
      break;
    }
    case "saveTest": {
      if (!TS || TS.busy) break;
      const sb = $("#tsub [aria-pressed=true]"), date = $("#tdate").value, note = $("#tnote").value.trim(), past = !!(TS && TS.past);
      const badDate = !date || (past ? date >= TODAY || daysBetween(date, TODAY) > 2 * GRADE.days : date < TODAY);   // one that came back: a day behind us, not long ago
      if (!sb || badDate) { const a = !sb && nope($("#tsub")), b2 = badDate && nope($("#tdate")); if (!a && !b2) toast("צריך מקצוע ותאריך"); break; }   // what is missing shakes
      const t = { p: TS ? TS.p : me().id, date, subj: sb.dataset.k, note };
      // her twin too, if she studies the subject and does not have this exam already
      const also = $$("#tmates [aria-pressed=true]").map(x => profile(x.dataset.id)).filter(q => q && subjectsOf(q).includes(t.subj) && !tests().some(z => z.p === q.id && z.date === date && z.subj === t.subj));
      const all = [t].concat(also.map(q => Object.assign({}, t, { p: q.id })));
      if (SANDBOX) { L.sand.tests.push(t); save(); }
      else if (LIVE) all.forEach(x => write("test", x));
      else { L.tests.push(...all); save(); }
      if (view === "parent") dadSaw(newsItems().filter(x => x.k.startsWith(`test|${date}|${t.subj}|`)).map(x => x.k));
      const girl = view === "parent" ? null : me(), shots = TS && TS.files || [];
      let away = false;
      if (shots.length) {   // the exam is saved; its picture goes now, and if it does not, her exam's row still offers the camera
        const X = TS; X.busy = true; busy(b, true);
        const r = await sendPhotos(shots, { p: t.p, subj: t.subj, note: examTag(t), dad: !girl });
        X.busy = false; busy(b, false); away = !b.isConnected;
        if (r.left.length) toast(`המבחן נשמר, ${r.left.length > 1 ? "התמונות" : "התמונה"} לא. ${girl ? "המצלמה שליד המבחן תשלח שוב." : "אפשר להעביר אותה מ״תמונה שקיבלת מהן״."}`);
        if (TS === X) TS = null;
      }
      if (girl && past) { show(view); gradeSheet(t.p, t.date, t.subj); break; }   // one that came back: straight on to its grade
      const grew = girl ? petGive(girl, "X") + (shots.length ? petCredit(girl) : 0) : 0;   // an exam she entered is growth for her creature, once a day, and its picture as any other
      if (away) { repaint(); break; }   // the form was closed meanwhile: what is on the screen now stays
      show(view === "parent" ? "parent" : GIRL_VIEWS.includes(view) && view !== "pet" ? view : "home");
      // saved: its row arrives in a glow (her sister's too, where both are on the screen); in words where no row shows, or to say what it gave her creature
      const lit = all.map(x => arrived(examEl(x.p, x.date, x.subj))).some(Boolean), said = also.length && !SANDBOX ? `המבחן נשמר, גם ל${joinHe(also.map(q => q.name))}.` : "המבחן נשמר.";
      if (grew) sharedToast(girl, said, grew); else if (!lit) toast(said);
      break;
    }
    case "joinCode": {
      const v = $("#code").value.trim();
      if (!v) break;
      L.code = v; save(); $("#codeMsg").textContent = "מתחברת...";
      try { await refresh(); await loadBanks(allPools()); show("who"); } catch (err) { $("#codeMsg").textContent = "הקוד לא נכון, או שאין אינטרנט."; }
      break;
    }
    // (her creature of the Sheet is taken here too: petSync ran once an opening, before anyone had said who she is, so
    // on a new phone her creature's tab asked her to choose one, and a creature chosen there took the place of hers
    // in the Sheet, its level, its things and its worlds with it. Found 2026-12-08 on a copy of the family's rows.)
    case "claim": L.me = b.dataset.id; L.parent = false; save(); dropUnlock(); petSync(); applyAura(auraOf(me())); show(L.auras[L.me] ? "home" : "aura"); break;
    case "claimParent": L.parent = true; L.me = null; save(); applyAura("chrome"); show("parent"); break;
    case "forget":
      sheet(`<h3>להתנתק?</h3><p class="muted">הטלפון ישכח מי את (ההתקדמות שלך שמורה בגיליון של המשפחה).</p>
        <div class="row" style="flex-wrap:nowrap"><button type="button" class="btn btn-primary wide" data-act="forgetYes">להתנתק</button><button type="button" class="btn btn-ghost wide" data-act="closeSheet">ביטול</button></div>`);
      break;
    case "forgetYes": L.me = null; L.parent = false; save(); dropUnlock(); show("who"); break;
    case "retry": boot(); break;
    case "resetCode": L.code = ""; save(); show("code"); break;
  }
});
document.addEventListener("change", e => {
  if (e.target.id === "photoFile" && e.target.files[0]) readPhoto(e.target.files[0]);
  if (e.target.id === "gradeFile" && GR && e.target.files[0]) {
    if (GR.url) URL.revokeObjectURL(GR.url);
    GR.file = e.target.files[0]; GR.url = URL.createObjectURL(GR.file); e.target.value = "";
    const box = $("#gthumb"); if (box) box.innerHTML = `<span class="pthumb"><img src="${GR.url}" alt=""></span>`;
  }
  if (e.target.id === "snapFile" && PICK && e.target.files.length) { const { then } = PICK; PICK = null; then([...e.target.files]); }
});
/* A picture pasted or dropped into the window (Dad's, on the PC: copied from the message she sent him). */
function handed(list) {
  const files = [...(list || [])].filter(f => f && f.type && isPhoto(f));
  if (!files.length || !BOOTED || SANDBOX || !canPage() || !(L.parent || view === "parent" || me())) return false;
  if (PG && $("#pthumbs")) { pageAdd(files); return true; }
  if (layer.innerHTML) return false;
  snapSheet({ dad: L.parent || view === "parent" }, files);
  return true;
}
document.addEventListener("paste", e => { if (e.clipboardData && handed(e.clipboardData.files)) e.preventDefault(); });
document.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) e.preventDefault(); });
document.addEventListener("drop", e => { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); handed(e.dataTransfer.files); } });
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredInstall = e; if (DESK) repaint(); });   // on the PC the rail offers it
window.addEventListener("online", () => { if (LIVE) flush().then(() => { if (pendWaiting()) pushPend(); }); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && LIVE && BOOTED && pendWaiting()) pushPend(); });
document.addEventListener("visibilitychange", () => { if (!document.hidden && LIVE && BOOTED && L.outbox && L.outbox.length) flush(); });
// (her creature's screen is no round: left open on its tab overnight, the app must still start the new day)
document.addEventListener("visibilitychange", () => { if (!document.hidden && ymd(new Date()) !== TODAY && !$(".quiz:not(.petscr)", layer)) location.reload(); });

/* ---------- start ---------- */
function allPools() { return [...new Set(FAM.profiles.flatMap(p => trackPools(p.track)))]; }
new MutationObserver(() => {
  document.body.classList.toggle("deep", !!$(".quiz, .story, .ceremony", layer));
  const inw = view === "pet" && !!$(".petscr", layer);
  document.body.classList.toggle("inworld", inw);   // her creature's tab: the tab bar stays over its screens
  tabsEl.style.zIndex = inw ? "45" : ""; tabsEl.style.visibility = inw ? "visible" : "";   // (said here too: with an older app.css, for one opening, the bar is her only way out)
  GLA.off = !!$(".petscr.inw", layer);   // a world's screen covers the aura: it is not drawn under it
  if (STALE && !layer.innerHTML) repaint();
}).observe(layer, { childList: true });
/* ---------- opening (Avsha, 2026-11-26: "I see the purple screen and about 30 seconds later the app loads") ----------
 * The app drew nothing until the Sheet had answered and every bank had come from the site, one after the other,
 * and the Sheet's answer alone took most of that half minute (Code.gs, "reading the tabs"). Now a phone that has
 * opened the app before opens it from what it holds: its last copy of the Sheet (L.cache) and its own copies of the
 * banks. The Sheet and the site are asked meanwhile (sync), and the screen is drawn again when they answer.
 * Until then SYNC is "wait" and a round cannot be started: the day's five are picked from her sisters' rows too
 * (a twin never gets a question her sister has answered) and from the exams entered, which the last copy may lack.
 * The popups (the month's winner, an exam tomorrow) wait for the answer as well. With no connection the wait ends
 * as it always did, on the last copy, and so it does when the Sheet has not answered in SYNC_WAIT. */
let SYNC = "ok", STALE = false, SHOWN = 0;
const SYNC_WAIT = 12000;   // the Sheet's script of before 2026-11-26 took 20 seconds and more
const T0 = performance.now();
const waiting = () => SYNC === "wait";
function repaint() {
  if (!BOOTED) return;
  // a sheet or a round is open, or Dad is typing his settings: drawn again when that is done
  if (layer.innerHTML || (view === "parent" && parentOK && ptab === "settings" && !!$("input", app))) { STALE = true; return; }
  STALE = false;
  const y = window.scrollY;
  show(view, true);
  window.scrollTo(0, y);
}
async function sync() {
  const was = JSON.stringify(FAM);
  let ok = true, ms = 0, banks = false;
  const b = freshBanks(allPools()).then(ch => { banks = ch; }).catch(() => {});
  try { await flush(); await pushPend(true); const t = performance.now(); await refresh(); ms = performance.now() - t; } catch (err) { ok = false; }
  await b;
  if (ok) await loadBanks(allPools());   // a track the last copy did not have
  L.load = { at: TODAY, ok, ms: Math.round(ms), shown: Math.round(SHOWN - T0) }; save();
  return banks || (ok && JSON.stringify(FAM) !== was);
}
function firstScreen() {
  if (LIVE && L.parent) { takeUnlock(); applyAura("chrome"); show("parent"); }
  else if (LIVE && !me()) show("who");
  else { applyAura(auraOf(me())); show("home"); }
  BOOTED = true; SHOWN = performance.now();
  sharedIn();
}
/* After the first screen, once the Sheet has answered (or cannot): the photos, and whatever popup is due. */
function greet() {
  petSync(); markPages();
  setTimeout(teleSend, TELE.wait);
  if ($(".petscr [data-wait]", layer)) openPet();
  FACTS_READY.then(factLate);
  if (LIVE) (me() && !L.parent ? sharePhoto() : Promise.resolve()).then(fetchPhotos);
  PAGES_READY.then(syncPages);
  openPopups();
}
function openPopups() {
  HELD = !!PICK;
  if (layer.innerHTML || SANDBOX || HELD) return;
  if (L.parent || view === "parent") { if (parentOK && view === "parent") dadPopups(); return; }
  const p = me();
  if (!p || !GIRL_VIEWS.includes(view)) return;
  artWarm(p);
  if (monthCheck(p)) { L.seenRecap = THIS_MONTH; save(); return; }   // her recap is the popup's last button
  if (LIVE && L.seenRecap !== THIS_MONTH && D <= 7) {
    const [py, pm] = prevMonth(Y, M);
    if (stats(p.id, py, pm).played) { L.seenRecap = THIS_MONTH; save(); openRecap(p.id, () => popupsFrom(1, p)); return; }
  }
  popupsFrom(1, p);
}
async function boot() {
  auraStart();
  FACTS_READY = loadFacts(); PAGES_READY = loadPagesDone();
  if (LIVE) {
    const k = new URLSearchParams(location.search).get("k");
    /* The code stays in the address: on an iPhone the home-screen copy keeps its own storage, and the address it is saved from carries the code into it. */
    if (k) { L.code = k; save(); }
    if (!L.code) { FAM = { profiles: [], settings: {}, tokens: {}, rows: [], tests: [] }; show("code"); return; }
    if (L.cache && Array.isArray(L.cache.profiles) && L.cache.profiles.length) {
      FAM = L.cache;
      await loadBanks(allPools(), true);
      // A copy read from the Sheet today already holds every row before today, which is all the day's five read: the
      // round can start at once (2026-12-07, on the waits). The first opening of a day still waits for the Sheet.
      SYNC = L.cacheAt === TODAY && !L.outbox.length ? "ok" : "wait";
      firstScreen();
      // She is never left waiting on the Sheet: after SYNC_WAIT the round can start from the last copy, as it does
      // with no connection, and the answer is taken when it comes (a round in progress keeps its questions).
      // Whatever goes wrong in sync, the wait ends.
      setTimeout(() => { if (waiting()) { SYNC = "ok"; repaint(); } }, SYNC_WAIT);
      sync().catch(() => false).then(changed => { SYNC = "ok"; if (changed || $("[data-wait]", app)) repaint(); greet(); });
      return;
    }
    // a phone's first opening: nothing to show yet but that it is on its way
    app.innerHTML = `<div class="onb"><span class="wordmark" dir="ltr">Aura</span><p class="muted">טוענת…</p></div>`;
    try { await flush(); const t = performance.now(); await refresh(); L.load = { at: TODAY, ok: true, ms: Math.round(performance.now() - t), shown: 0 }; save(); }
    catch (err) { show("error"); return; }
    await loadBanks(allPools());
  } else {
    FAM = demoFamily();
    await loadBanks(allPools());
    EXAMPLE = makeExample();
    if (!me()) L.me = FAM.profiles[0].id;
  }
  firstScreen();
  greet();
}
/* For tools/simulate_days.js: the page's own pick and scoring, driven from a test (never set in the app). */
if (window.FQ_TEST) window.FQ_TEST.api = { stockOf, hasIdea, examTopics, today: () => TODAY, setTests: t => { L.tests = t; }, figSVG, geoSVG, MOVES, ideaOpen, herAns, slipOf, mockOffers, mockDays, mockNow: () => MK, flush, outbox: v => v ? (L.outbox = v) : L.outbox, markRead, marksWaiting, dailySet, revengeFor, stats, ranking, pointsOf, placeOf, profile, setRows: r => { EXAMPLE = r; },
  round: () => Q, ask: ids => { Q = newRound("practice", me(), ids.map(id => ({ q: QIDX[id], rev: false }))); renderQuestion(); }, typedOf, matchOf, earOf, spellOf, weeksOf, knowOf, knowMap, practiceSet, pointsOf, rows, paint: paintArt, mood: auraMood, aura: applyAura, weakTopic,
  shareOf, stuckOf, fixOffer, bandOf, take, pastExams, trendOf, gradeDue, sisOf, versusSelf, pages, pagesCounted, newsItems, blocks, studied, examCount, factOf, otherPool, me, family: () => FAM, bank: p => BANKS[p],
  petOf, petAny, petGrowth, petLevel, petCare, petWish, petCredit, petTally, petWorn, petItems, petEarn, petSave, petMiles, petPending, petOptions, petTake, PET_WEAR, PET_WORLDS, PET_MILES, PET, PET_RIDE, rideTrick, rideWalk, petSceneRun, petAct, worldOf, worldDue, pageKind, view: () => view, pet: () => PETUI, sndLive: () => SND.live.map(x => x.name), themePos: () => THEME.pos };
if (!PREVIEW && "serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}
boot().catch(err => { console.error(err); app.innerHTML = `<p class="muted">משהו השתבש: ${esc(err.message)}</p>`; });
})();
