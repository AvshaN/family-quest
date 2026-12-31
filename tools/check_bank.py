"""Check the question banks in data/bank/ before the app reads them.

Run from the repo root:  python3 tools/check_bank.py [data/bank/g7-math.json ...]
With no arguments it checks every bank. Exit code 0 means every file passed.

The format (data/README.md has it in full): each file is a JSON list of questions,
    {"id": "g7-math-001", "topic": "משוואות", "level": 2,
     "q": "פתרי: {3x − 7 = 14}", "options": ["{x = 7}", "{x = 3}", "{x = 21}", "{x = 7/3}"],
     "explain": "...", "ltr": false}
options[0] is always the right answer (the app shuffles them).
{...} marks a left-to-right run (math) inside Hebrew text.
"""
import json
import os
import re
import sys
from collections import Counter

BANK_DIR = os.path.join(os.path.dirname(__file__), "..", "data", "bank")
POOLS = {
    "g7-math", "g7-eng", "g7-sci", "g7-heb", "g7-hist", "g7-bible", "g7-geo", "g7-art", "g7-midrash",
    "g10-math", "g10-eng", "g10-bio", "g10-hist", "g10-lit", "g10-heb", "g10-bible", "g10-civ", "g10-comm", "g10-sci",
}
HEBREW = re.compile(r"[֐-׿]")



def check_geo(g, it):
    """A drawing of shapes and angles (app.js geoSVG): its parts, and that a label holds no answer."""
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    if not isinstance(g, dict) or not any(g.get(k) for k in ("poly", "segs", "prot")):
        return ["geo: nothing to draw"]
    errs = [f"geo: unknown key {k!r}" for k in g if k not in ("poly", "segs", "lens", "angs", "ticks", "pts", "text", "prot")]
    # each part: how many numbers it starts with, how many items it may have
    shape = {"poly": (2, 2), "segs": (4, 5), "lens": (4, 6), "angs": (4, 7), "ticks": (4, 5), "pts": (2, 5), "text": (2, 3)}
    labels = []
    for key, (n, most) in shape.items():
        for x in g.get(key, []):
            if not (isinstance(x, list) and n <= len(x) <= most and all(map(num, x[:n]))):
                errs.append(f"geo: {key}: {x!r}")
            elif key in ("lens", "angs", "text") and len(x) > n and x[n]:
                labels.append(x[n])
            elif key == "pts" and len(x) > 2 and x[2]:
                labels.append(x[2])
            if key == "angs" and len(x) >= 4 and not 0 < x[3] - x[2] < 360:
                errs.append(f"geo: an angle opens from its third number to its fourth: {x!r}")
    if "prot" in g and not (isinstance(g["prot"], list) and len(g["prot"]) == 3 and all(map(num, g["prot"]))):
        errs.append("geo: prot is [x, y, radius]")
    plain = lambda t: str(t).replace("{", "").replace("}", "").replace(" ", "")
    answer = re.sub(r"[א-ת״׳]+$", "", plain((it.get("options") or [""])[0]))
    after = isinstance(it.get("fig"), dict) and it["fig"].get("after")
    for t in labels:
        if not isinstance(t, str) or HEBREW.search(t):
            errs.append(f"geo: a label is math, with no Hebrew: {t!r}")
        elif not after and re.fullmatch(r"[\d.]+°?", answer) and plain(t) == answer and answer not in plain(it.get("q", "")):
            errs.append(f"geo: the label {t!r} gives the answer away")
    return errs


def check_data(fig):
    """A frequency table or a bar chart (app.js tableFig, barsSVG): their parts."""
    errs = [f"a table or a chart stands alone: {k!r}" for k in fig if k not in ("table", "bars", "after")]
    if "table" in fig:
        t = fig["table"]
        if not (isinstance(t, list) and len(t) >= 2 and all(isinstance(r, list) and 3 <= len(r) <= 7 and len(r) == len(t[0]) and all(isinstance(c, str) and c.strip() for c in r) for r in t)):
            errs.append("table: two rows or more of one length, each a name and two to six values, all text")
    if "bars" in fig:
        for g in fig["bars"] if isinstance(fig["bars"], list) else [fig["bars"]]:
            whole = lambda v: isinstance(v, int) and not isinstance(v, bool) and v >= 0
            if not (isinstance(g, dict) and not set(g) - {"v", "x", "y", "t", "step"} and isinstance(g.get("v"), list) and len(g["v"]) >= 2
                    and all(isinstance(b, list) and len(b) == 2 and isinstance(b[0], str) and whole(b[1]) for b in g["v"]) and whole(g.get("step", 1)) and g.get("step", 1) > 0):
                errs.append(f"bars: v is [name, whole number] pairs, with x, y, t and step if wanted: {g!r}")
    return errs


def check_fig(fig, it):
    """A question's sketch (data/README.md, app.js figSVG): its shape, and that no label gives the answer away."""
    num = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)
    if not isinstance(fig, dict) or not fig:
        return ["must be an object with something in it"]
    if "table" in fig or "bars" in fig:
        return check_data(fig)
    if "geo" in fig:
        extra = [k for k in fig if k not in ("geo", "after")]
        return check_geo(fig["geo"], it) + ([f"a drawing with geo has only geo and after: {extra}"] if extra else [])
    errs = [f"unknown key {k!r}" for k in fig if k not in ("pts", "lines", "segs", "poly", "par", "win", "free", "after", "grid")]
    if not any(fig.get(k) for k in ("pts", "lines", "segs", "poly", "par")):
        errs.append("nothing to draw")
    if "after" in fig and fig["after"] != 1:
        errs.append('"after" is 1: the sketch is shown with the explanation')
    if "grid" in fig and (fig["grid"] != 1 or not isinstance(fig.get("win"), list) or not all(isinstance(v, int) and not isinstance(v, bool) for v in fig["win"])):
        errs.append('"grid" is 1 and needs a "win" of whole numbers: a line and a number at every unit')
    labels = []
    for p in fig.get("pts", []):
        if not (isinstance(p, list) and 2 <= len(p) <= 4 and num(p[0]) and num(p[1])):
            errs.append(f"a point is [x, y] or [x, y, label] or [x, y, label, side]: {p!r}")
            continue
        if len(p) > 2:
            labels.append(p[2])
        if len(p) > 3 and p[3] not in ("n", "s", "e", "w", "ne", "nw", "se", "sw"):
            errs.append(f"a label's side is one of n s e w ne nw se sw: {p!r}")
    for l in fig.get("lines", []):
        ok = isinstance(l, dict) and (
            (isinstance(l.get("p"), list) and len(l["p"]) == 4 and all(map(num, l["p"])) and l["p"][:2] != l["p"][2:])
            or num(l.get("x")) or (num(l.get("m")) and num(l.get("b"))))
        if not ok or set(l) - {"p", "x", "m", "b", "t", "dash"}:
            errs.append(f"a line is {{m, b}}, {{x}} or {{p: [x1, y1, x2, y2]}}, with t and dash if wanted: {l!r}")
        elif "t" in l:
            labels.append(l["t"])
    for s in fig.get("segs", []):
        if not (isinstance(s, list) and len(s) in (4, 5) and all(map(num, s[:4]))):
            errs.append(f"a segment is [x1, y1, x2, y2] (a fifth item makes it dashed): {s!r}")
    poly = fig.get("poly", [])
    if poly and not (isinstance(poly, list) and len(poly) >= 3 and all(isinstance(p, list) and len(p) == 2 and all(map(num, p)) for p in poly)):
        errs.append("poly is three or more [x, y]")
    for q in fig.get("par", []):
        if not (isinstance(q, dict) and num(q.get("a")) and q.get("a") and num(q.get("b")) and num(q.get("c")) and not set(q) - {"a", "b", "c", "t"}):
            errs.append(f"a parabola is {{a, b, c}} with a not 0, and t if wanted: {q!r}")
        elif "t" in q:
            labels.append(q["t"])
    win = fig.get("win")
    if win is not None and not (isinstance(win, list) and len(win) == 4 and all(map(num, win)) and win[0] < win[1] and win[2] < win[3]):
        errs.append("win is [x0, x1, y0, y1]")
    plain = lambda t: str(t).replace("{", "").replace("}", "").replace(" ", "")
    answer = plain((it.get("options") or [""])[0])
    for t in labels:
        if not isinstance(t, str) or not t.strip():
            errs.append(f"a label is text: {t!r}")
        elif HEBREW.search(t):
            errs.append(f"a label is math, left to right, with no Hebrew: {t!r}")
        elif len(answer) >= 4 and answer in plain(t):
            errs.append(f"the label {t!r} gives the answer away")
    return errs

def check_file(path):
    errors, warnings = [], []
    pool = os.path.splitext(os.path.basename(path))[0]
    if pool not in POOLS:
        errors.append(f"file name {pool!r} is not a known pool ({', '.join(sorted(POOLS))})")
    try:
        with open(path, encoding="utf-8") as f:
            items = json.load(f)
    except Exception as e:  # noqa: BLE001 - report any parse failure plainly
        return [f"not valid JSON: {e}"], [], None
    if not isinstance(items, list):
        return ["the file must be a JSON list"], [], None
    ids, texts = set(), set()
    for n, it in enumerate(items):
        where = f"#{n} ({it.get('id', '?') if isinstance(it, dict) else '?'})"
        if not isinstance(it, dict):
            errors.append(f"{where}: not an object")
            continue
        for key in ("id", "topic", "level", "q", "options", "explain"):
            if key not in it:
                errors.append(f"{where}: missing {key!r}")
        extra = set(it) - {"id", "topic", "level", "q", "options", "explain", "ltr", "choice", "fig"}
        if extra:
            errors.append(f"{where}: unknown fields {sorted(extra)}")
        if "fig" in it:
            errors.extend(f"{where}: fig: {e}" for e in check_fig(it["fig"], it))
        qid = it.get("id", "")
        if not str(qid).startswith(pool + "-"):
            errors.append(f"{where}: id must start with '{pool}-'")
        if qid in ids:
            errors.append(f"{where}: duplicate id")
        ids.add(qid)
        if it.get("level") not in (1, 2, 3):
            errors.append(f"{where}: level must be 1, 2 or 3")
        opts = it.get("options", [])
        if not isinstance(opts, list) or len(opts) != 4:
            errors.append(f"{where}: exactly 4 options")
        elif len({o.strip() for o in opts}) != 4:
            errors.append(f"{where}: options repeat")
        for field in ["q", "explain"] + [f"options[{i}]" for i in range(len(opts) if isinstance(opts, list) else 0)]:
            text = it.get(field) if not field.startswith("options") else opts[int(field[8:-1])]
            if not isinstance(text, str) or not text.strip():
                errors.append(f"{where}: {field} is empty")
                continue
            if text.count("{") != text.count("}") or re.search(r"\{[^}]*\{", text):
                errors.append(f"{where}: unbalanced {{...}} in {field}")
            if len(text) > (260 if field != "explain" else 320):
                warnings.append(f"{where}: {field} is long ({len(text)} chars)")
        q = it.get("q", "")
        key = re.sub(r"\s+", " ", q).strip()
        if key in texts:
            errors.append(f"{where}: same question text as an earlier one")
        texts.add(key)
        if it.get("ltr") and HEBREW.search(q):
            warnings.append(f"{where}: ltr question contains Hebrew letters")
        if not it.get("ltr") and not HEBREW.search(q):
            warnings.append(f"{where}: question has no Hebrew; should it be ltr: true?")
    return errors, warnings, items


def main(paths):
    if not paths:
        paths = sorted(os.path.join(BANK_DIR, f) for f in os.listdir(BANK_DIR) if f.endswith(".json"))
    bad = 0
    for path in paths:
        errors, warnings, items = check_file(path)
        name = os.path.basename(path)
        if items is not None:
            levels = Counter(it.get("level") for it in items if isinstance(it, dict))
            topics = Counter(it.get("topic") for it in items if isinstance(it, dict))
            print(f"{name}: {len(items)} questions, levels {dict(sorted(levels.items()))}, {len(topics)} topics")
        for w in warnings:
            print(f"  warning {w}")
        for e in errors:
            print(f"  ERROR {e}")
        bad += bool(errors)
    print("all banks pass" if not bad else f"{bad} file(s) with errors")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
