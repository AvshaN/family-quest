"""A new thing to wear, drawn by following one the creatures already wear (2026-12-07).

    python3 tools/spin/follow.py look  NEW VIEWS_DIR OUT.jpg [kind,kind] [motion,motion]
    python3 tools/spin/follow.py draw  NEW VIEWS_DIR [kind,kind|all]
    FOLLOW_HOLD=places.json python3 tools/spin/follow.py draw ...   # the sheets now, PET_BOX left alone
    python3 tools/spin/follow.py boxes - places.json                # ... and its places into app.js after

Why: the creatures' own 3D models (Meshy's rigged and animated GLBs, from which wear.py draws a thing worn in every
frame of every motion) were made through Meshy's API from cloud sessions, and are no longer to be had: the API answers
"not found" for them and his website never showed them (2026-12-07). What is left of them is the app's sheets: the
creatures' frames and, for each thing they wear, its own layer frame for frame. A new thing is drawn here by following
the layer of a thing worn in the same place (the cap follows the wool hat, the sunglasses the glasses, the torch the
wand): in each frame the old thing's layer is matched to its picture at rest (an affine fit, OpenCV's ECC, started
from the frame before), and the new thing, placed once at rest by hand (FOLLOW), is moved the same way. Where the old
thing is hidden by the creature (a hand round the wand, the head turned) the new one is hidden too: the part of the
old one that the fit says should be there and is not. The new thing itself is a Meshy model drawn from every side by
spin.js (VIEWS_DIR/<new>/fNNN.png, 36 views, 10 degrees apart); a motion seen from three quarters (the walk) or the
side (lying in bed) takes the view at that angle.
"look" puts creatures wearing it in each motion's frames side by side, to judge; "draw" writes the app's sheets and
their place in PET_BOX, as wear.py does. Keep every new Meshy model on the `models` branch (CLAUDE.md): this tool is
what is left when the models are lost.
"""
import json, os, re, sys
import numpy as np, cv2
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
ART = os.path.join(ROOT, "art", "pet")
L, FR = 340, 272                     # a layer's frame, the creature's frame (its bottom middle: x 34, y 68)
QUALITY, ALPHA = 64, 70
KINDS = ["fox", "dragon", "axolotl", "bunny", "cat", "spirit"]
MOTIONS = ["rest", "look", "hop", "eat", "play", "wash", "sit", "asleep", "stroll", "flip", "abed"]
# the view of the new thing a motion is drawn from: the walk is seen from three quarters, facing to the left (its
# turn of -58 degrees in wear.py's CLIPS); every other motion is fitted to the front view at rest, lying in bed too
VIEW = {"stroll": 30}
# What each new thing follows, and how it sits on that thing at rest, in shares of the old thing's box there:
#   w: its width; cx, by: where the middle of its width and its foot fall (0 left / top, 1 right / foot);
#   for a thing held in the hand, along: it lies along the old one's long axis, from its grip end (held(), not follow()).
#   key: its name in the app (PET_WEAR) and its folder of sheets.
FOLLOW = {
    "cap":    dict(src="beanie", view=0, w=1.06, cx=0.5, by=1.02, key="firecap"),
    "shades": dict(src="glasses", view=0, w=1.32, cx=0.5, by=1.08, key="fireshades"),
    "torch":  dict(src="wandy", view=0, along=1.0, key="torch"),
    # the streak's eighth week: wings of flame follow the wings. `behind`: worn on its back, so the creature hides it
    # wherever the old wings do not show over it; `flat`: a wide flat thing, which a turn squashes (the fit may)
    "wings":  dict(src="wings", view=0, w=1.3, cx=0.5, by=1.02, key="firewings", behind=True, flat=True),
}
FLAT = False   # set for the thing in hand: a flat thing's fit may squash it

js = open(os.path.join(ROOT, "app.js"), encoding="utf-8").read()
A, B = "/* PET_BOX:begin */\n", "/* PET_BOX:end */"
BOX = json.loads(js[js.index(A) + len(A):js.index(B)].strip()[len("const PET_BOX = "):].rstrip(";"))
CLIPS = json.loads(re.sub(r"(\w+):", r'"\1":', re.search(r"const PET_CLIPS = (\{[^}]*\})", js).group(1)))

def layer(kind, item, motion):
    """The frames of an old thing's layer in a motion, each a whole 340 x 340 RGBA frame."""
    b = BOX[kind][item][motion]; im = np.array(Image.open(os.path.join(ART, kind, item, motion + ".webp")).convert("RGBA"))
    out = []
    for k in range(CLIPS[motion]):
        c = np.zeros((L, L, 4), np.uint8); x, y = (k % 8) * b[2], (k // 8) * b[3]
        c[b[1]:b[1] + b[3], b[0]:b[0] + b[2]] = im[y:y + b[3], x:x + b[2]]; out.append(c)
    return out

def body(kind, motion):
    """The creature's own frames in a motion, laid in the layer's frame (for looking only)."""
    im = Image.open(os.path.join(ART, kind, motion + ".webp")).convert("RGBA"); n = CLIPS[motion]; F = im.width // min(8, n)
    out = []
    for k in range(n):
        c = Image.new("RGBA", (L, L)); c.paste(im.crop(((k % 8) * F, (k // 8) * F, (k % 8 + 1) * F, (k // 8 + 1) * F)).resize((FR, FR), Image.LANCZOS), (34, 68)); out.append(np.array(c))
    return out

def bbox(a, t=40):
    ys, xs = np.nonzero(a > t)
    return (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1) if len(xs) else None

def soft(c):
    """What the fit compares: the old thing's coverage and its shading, a little blurred."""
    a = c[..., 3].astype(np.float32) / 255; g = c[..., :3].astype(np.float32).mean(2) / 255 * a
    return cv2.GaussianBlur(np.dstack([a, g]).mean(2), (0, 0), 1.2)

def ecc(ref, cur, init, mode=cv2.MOTION_AFFINE):
    """OpenCV's fit of the old thing at rest to this frame, started from init: a 2 x 3 map from rest to the frame."""
    w = init.astype(np.float32).copy()
    try:
        _, w = cv2.findTransformECC(soft(ref), soft(cur), w, mode, (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 150, 1e-5), None, 5)
        return w
    except cv2.error:
        return None

def shape(a):
    """The middle of what shows, its long axis's angle and its size (the spread of its pixels)."""
    pts = np.argwhere(a > 40)[:, ::-1].astype(np.float64)
    if len(pts) < 12: return None
    m = pts.mean(0); cov = np.cov((pts - m).T); ev, evec = np.linalg.eigh(cov)
    return m, np.arctan2(evec[1, 1], evec[0, 1]), np.sqrt(max(ev[0], 1e-6) * max(ev[1], 1e-6)) ** 0.5, ev[1] / max(ev[0], 1e-6)

def sim(c, ang, s, ref_m):
    """The similarity that takes rest's middle to c, turned by ang and grown by s."""
    R = np.array([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]]) * s
    return np.float32(np.hstack([R, (c - R @ ref_m)[:, None]]))

K5 = np.ones((5, 5), np.uint8)
def iou(ref, cur, w):
    """How well rest, so moved, covers this frame: each a little widened, so that a thin thing (a wand's stick, a
    glasses' rim) a pixel off is not taken for a miss."""
    a = cv2.dilate((cv2.warpAffine(ref[..., 3], w, (L, L)) > 60).astype(np.uint8), K5) > 0; b = cv2.dilate((cur[..., 3] > 60).astype(np.uint8), K5) > 0
    u = (a | b).sum()
    return (a & b).sum() / u if u else 0

def sane(w):
    """A map that only moves, turns and grows the thing: no shear, no squash, no flip."""
    sv = np.linalg.svd(w[:, :2], compute_uv=False)
    if FLAT: return np.linalg.det(w[:, :2]) > 0 and 0.22 < sv.min() and sv.max() < 1.7 and sv.max() / sv.min() < 4.5
    return np.linalg.det(w[:, :2]) > 0 and 0.55 < sv.min() and sv.max() < 1.7 and sv.max() / sv.min() < 1.35

def fit(ref, cur, prev, prev_ang, wide=False):
    """The best of: the move by the shapes' middles, axes and sizes (its turn the one nearest the last frame's), and
    OpenCV's refinement of it and of the last frame's map. Judged by how well rest, so moved, covers this frame."""
    r, c = shape(ref[..., 3]), shape(cur[..., 3])
    cands = []
    if r and c:
        d = c[1] - r[1]
        if min(r[3], c[3]) < 1.4: d = prev_ang   # all but round: its axis says nothing, keep the last turn
        else: d = min((d + k * np.pi for k in range(-3, 4)), key=lambda x: abs(x - prev_ang))
        cands.append(sim(c[0], d, c[2] / r[2], r[0]))
        if FLAT and wide:   # a pose with no frame before it (lying in bed): the turn is not known, so each is tried, at two sizes
            for q in range(12):
                for g in (1.0, 0.8): cands.append(sim(c[0], q * np.pi / 6, g * c[2] / r[2], r[0]))
    cands.append(prev)
    for init in list(cands):
        for mode in (cv2.MOTION_AFFINE,):
            w = ecc(ref, cur, init, mode)
            if w is not None: cands.append(w)
    good = [w for w in cands if sane(w)] or [prev]
    best = max(good, key=lambda w: iou(ref, cur, w))
    return best, np.arctan2(best[1, 0], best[0, 0])

def view(views, new, k, size):
    """The new thing's picture from view k, cut to what shows of it."""
    im = Image.open(os.path.join(views, new, f"f{k:03d}.png")).convert("RGBA")
    return im.crop(im.getbbox())

def placed(views, new, spec, ref, k):
    """The new thing at the old one's place in the motion's first frame: a whole 340 x 340 RGBA frame."""
    box = bbox(ref[..., 3]); c = Image.new("RGBA", (L, L))
    if box is None: return np.array(c)
    x0, y0, x1, y1 = box; bw, bh = x1 - x0, y1 - y0
    im = view(views, new, k, 0)
    if "along" in spec:   # held: laid along the old thing's long axis, from its grip end
        pts = np.argwhere(ref[..., 3] > 40)[:, ::-1].astype(np.float32); m = pts.mean(0); u, s, vt = np.linalg.svd(pts - m, full_matrices=False); ax = vt[0]
        t = (pts - m) @ ax; ends = [m + ax * t.min(), m + ax * t.max()]
        # the star end is the heavier one: more of the old thing's coverage lies near it
        near = [(np.linalg.norm(pts - e, axis=1) < (t.max() - t.min()) * 0.3).sum() for e in ends]
        top, grip = (ends[0], ends[1]) if near[0] > near[1] else (ends[1], ends[0])
        length = np.linalg.norm(top - grip) * spec["along"]
        im = im.resize((max(1, round(im.width * length / im.height)), max(1, round(length))), Image.LANCZOS)
        ang = np.degrees(np.arctan2(top[0] - grip[0], -(top[1] - grip[1])))   # from upright, clockwise
        r = im.rotate(-ang, resample=Image.BICUBIC, expand=True)
        mid = (top + grip) / 2; c.paste(r, (round(mid[0] - r.width / 2), round(mid[1] - r.height / 2)), r)
        return np.array(c)
    w = bw * spec["w"]; h = im.height * w / im.width
    im = im.resize((max(1, round(w)), max(1, round(h))), Image.LANCZOS)
    c.paste(im, (round(x0 + bw * spec["cx"] - w / 2), round(y0 + bh * spec["by"] - h)), im)
    return np.array(c)

def follow(kind, new, views, motion):
    """The new thing's frames in a motion: each frame of the old thing fitted to the old thing at rest, and the new one,
    placed at rest, moved so. A motion seen from another side (the walk) is placed afresh on its first frame, in the
    new thing's view from that side, and fitted to that."""
    global FLAT
    spec = FOLLOW[new]; old = layer(kind, spec["src"], motion); FLAT = bool(spec.get("flat"))
    bod = body(kind, motion) if spec.get("behind") else None
    if motion in VIEW: ref = old[0]; base = placed(views, new, spec, ref, VIEW[motion])
    else: ref = layer(kind, spec["src"], "rest")[0]; base = placed(views, new, spec, ref, spec["view"])
    out, w, ang = [], np.float32([[1, 0, 0], [0, 1, 0]]), 0.0
    full = (ref[..., 3] > 40).sum(); qs = []
    for k, cur in enumerate(old):
        seen = (cur[..., 3] > 40).sum()
        if seen > 0.15 * full: w, ang = fit(ref, cur, w, ang, len(old) == 1 and motion != "rest")
        img = cv2.warpAffine(base, w, (L, L), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        if FLAT and len(old) == 1 and motion != "rest":   # lying in bed: a wide thing is drawn smaller, about the old one's middle, until it is all in the frame (cut flat by the frame's edge, it showed)
            c0 = shape(cur[..., 3]); g = 1.0
            while c0 and g > 0.55 and max(img[0, :, 3].max(), img[-1, :, 3].max(), img[:, 0, 3].max(), img[:, -1, 3].max()) > 40:
                g *= 0.93; w2 = w.copy(); w2[:, :2] *= g; w2[:, 2] = c0[0] + g * (w[:, 2] - c0[0])
                img = cv2.warpAffine(base, w2, (L, L), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        # where the fit says the old thing should show and it does not, the creature is in front: hide the new one there
        want = cv2.warpAffine(ref[..., 3], w, (L, L), flags=cv2.INTER_LINEAR)
        hid = ((want > 120) & (cv2.dilate((cur[..., 3] > 30).astype(np.uint8), K5) == 0)).astype(np.uint8)   # two pixels of slack
        hid = cv2.morphologyEx(hid, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        a = img[..., 3].astype(np.float32) * (1 - cv2.GaussianBlur(hid.astype(np.float32), (0, 0), 1.0))
        if bod is not None:   # on its back: the creature is before it, but where the old thing shows over the creature (seen from behind)
            front = ((bod[k][..., 3] > 110) & (cv2.dilate((cur[..., 3] > 30).astype(np.uint8), K5) == 0)).astype(np.float32)
            a *= 1 - cv2.GaussianBlur(front, (0, 0), 0.8)
        # a frame the fit cannot follow well (the head seen from behind in a flip) fades the new thing, rather than
        # showing it in a place it is not; and scraps left loose by the hiding are dropped
        q = iou(ref, cur, w); qs.append(0.0 if seen < 0.15 * full else q)
        if not FLAT:
            if seen < 0.15 * full: a *= seen / (0.15 * full)   # all but gone (turned away in a flip): so is the new one
            a *= np.clip((q - 0.25) / 0.25, 0, 1)
        n, lab, st, _ = cv2.connectedComponentsWithStats((a > 30).astype(np.uint8))
        if n > 2:
            big = st[1:, cv2.CC_STAT_AREA].max()
            for i in range(1, n):
                if st[i, cv2.CC_STAT_AREA] < 0.2 * big: a[cv2.dilate((lab == i).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 0
        img[..., 3] = np.clip(a, 0, 255).astype(np.uint8); out.append(img)
    if FLAT:
        # A wide flat thing half faded reads as a dark ghost of itself (wings of flame, seen on a dragon mid-flip and on
        # a bunny looking aside, where the fit's worth sat inside the fade for many frames). So it is there or it is
        # not: on above 0.44, off under 0.34, as it was between, and two frames to come or go. And where it reaches the
        # frame's edge it fades into it over a few pixels: cut flat by the edge, it showed as a straight line.
        on = qs[0] > 0.39 if qs else True; vis = 1.0 if on else 0.0
        ex = np.minimum(np.arange(L), np.arange(L)[::-1]).astype(np.float32); edge = np.minimum(ex[None, :], ex[:, None])
        ramp = np.clip(edge / 14.0, 0, 1)
        for k, img in enumerate(out):
            if qs[k] > 0.44: on = True
            elif qs[k] < 0.34: on = False
            vis = min(1.0, vis + 0.5) if on else max(0.0, vis - 0.5)
            img[..., 3] = (img[..., 3].astype(np.float32) * (1.0 if vis >= 1 else 0.0 if vis <= 0 else 0.6) * ramp).astype(np.uint8)
    return out

def axis(c, prev_dir=None):
    """A held thing's long axis in a frame: its grip end, its far end (where the star is, the heavier end), and how
    long it shows. None when hardly any of it shows."""
    pts = np.argwhere(c[..., 3] > 40)[:, ::-1].astype(np.float64)
    if len(pts) < 30: return None
    m = pts.mean(0); _, _, vt = np.linalg.svd(pts - m, full_matrices=False); ax = vt[0]; t = (pts - m) @ ax
    e = [m + ax * np.percentile(t, 2), m + ax * np.percentile(t, 98)]; span = t.max() - t.min()
    near = [(np.linalg.norm(pts - x, axis=1) < span * 0.3).sum() for x in e]
    far, grip = (e[0], e[1]) if near[0] > near[1] else (e[1], e[0])
    d = far - grip
    if prev_dir is not None and min(near) > 0.8 * max(near) and d @ prev_dir < 0: far, grip = grip, far   # too even to say: as before
    return grip, far, np.linalg.norm(far - grip)

def held(kind, new, views, motion):
    """A thing held in the hand, following the wand: in each frame laid from the wand's grip to its star, as long as
    the wand shows (pointing at us, it is shortened; its width stays), and gone when the wand all but is."""
    spec = FOLLOW[new]; old = layer(kind, spec["src"], motion); ref = layer(kind, spec["src"], "rest")[0]
    r = axis(ref); full = (ref[..., 3] > 40).sum(); out = []; prev = None
    im0 = view(views, new, VIEW.get(motion, spec["view"]), 0); H = r[2] * spec["along"]; Wd = im0.width * H / im0.height
    for cur in old:
        c = Image.new("RGBA", (L, L)); seen = (cur[..., 3] > 40).sum(); a = axis(cur, prev)
        if a is None or seen < 0.06 * full: out.append(np.array(c)); continue
        grip, far, ln = a; prev = far - grip
        h = H * min(1.05, max(0.45, ln / r[2]))
        im = im0.resize((max(1, round(Wd)), max(1, round(h))), Image.LANCZOS)
        ang = np.degrees(np.arctan2(far[0] - grip[0], -(far[1] - grip[1])))
        rot = im.rotate(-ang, resample=Image.BICUBIC, expand=True); mid = grip + (far - grip) / max(ln, 1e-6) * h / 2
        c.paste(rot, (round(mid[0] - rot.width / 2), round(mid[1] - rot.height / 2)), rot)
        arr = np.array(c)
        if seen < 0.15 * full: arr[..., 3] = (arr[..., 3] * (seen - 0.06 * full) / (0.09 * full)).astype(np.uint8)
        out.append(arr)
    return out

def over(a, b):
    """b laid over a (RGBA uint8)."""
    A_, B_ = a.astype(np.float32) / 255, b.astype(np.float32) / 255; ab = B_[..., 3:]
    o = A_[..., 3:] * (1 - ab) + ab; rgb = (A_[..., :3] * A_[..., 3:] * (1 - ab) + B_[..., :3] * ab) / np.maximum(o, 1e-6)
    return (np.dstack([rgb, o]) * 255).astype(np.uint8)

if __name__ == "__main__":
    if len(sys.argv) < 4: sys.exit(__doc__)
    mode, new, views = sys.argv[1], sys.argv[2], sys.argv[3]
    if mode == "boxes": new = "cap"   # (it names no thing: the file does)
    if mode == "look":
        out = sys.argv[4]; kinds = sys.argv[5].split(",") if len(sys.argv) > 5 else KINDS
        motions = sys.argv[6].split(",") if len(sys.argv) > 6 else MOTIONS; per, cell = 6, int(os.environ.get("CELL", 150))
        rows = []
        for kind in kinds:
            for m in motions:
                fs, bs = (held if "along" in FOLLOW[new] else follow)(kind, new, views, m), body(kind, m); n = len(fs); pick = sorted(set(round(i * (n - 1) / max(1, per - 1)) for i in range(per)))
                row = Image.new("RGB", (cell * per, cell), (38, 30, 60))
                for j, k in enumerate(pick):
                    im = Image.fromarray(over(bs[k], fs[k])).resize((cell, cell), Image.LANCZOS); row.paste(im, (j * cell, 0), im)
                rows.append(row)
        sheet = Image.new("RGB", (cell * per, cell * len(rows))); [sheet.paste(r, (0, i * cell)) for i, r in enumerate(rows)]
        sheet.save(out, quality=88); print(out, sheet.size)
    elif mode == "draw":
        kinds = sys.argv[4].split(",") if len(sys.argv) > 4 and sys.argv[4] != "all" else KINDS
        key = FOLLOW[new].get("key", new); got = {}
        for kind in kinds:
            total = 0
            for m in MOTIONS:
                fs = (held if "along" in FOLLOW[new] else follow)(kind, new, views, m)
                # as wear.py packs a sheet: only the part of the frame the thing ever touches in the motion, eight a row
                box = None
                for f in fs:
                    bb = bbox(f[..., 3], 6)
                    if bb: box = bb if box is None else (min(box[0], bb[0]), min(box[1], bb[1]), max(box[2], bb[2]), max(box[3], bb[3]))
                if box is None: box = (0, 0, 2, 2)   # hidden all through the motion
                x0, y0, x1, y1 = max(0, box[0] - 2), max(0, box[1] - 2), min(L, box[2] + 2), min(L, box[3] + 2)
                w, h = x1 - x0, y1 - y0; cols = min(8, len(fs)); rows = -(-len(fs) // cols)
                sheet = Image.new("RGBA", (cols * w, rows * h), (0, 0, 0, 0))
                for k, f in enumerate(fs): sheet.paste(Image.fromarray(f).crop((x0, y0, x1, y1)), ((k % cols) * w, (k // cols) * h))
                dest = os.path.join(ART, kind, key, m + ".webp"); os.makedirs(os.path.dirname(dest), exist_ok=True)
                sheet.save(dest, "WEBP", quality=QUALITY, alpha_quality=ALPHA, method=6); total += os.path.getsize(dest)
                got.setdefault(kind, {})[m] = [int(x0), int(y0), int(w), int(h)]
            print(f"{kind}/{key}: {total // 1024} KB", flush=True)
        hold = os.environ.get("FOLLOW_HOLD")
        if hold:   # app.js is in someone's hands: the places wait in a file, for "boxes"
            json.dump({"key": key, "got": got}, open(hold, "w")); print("the places wait in", hold); sys.exit(0)
        # their places into app.js (PET_BOX), joined with what is there, as wear.py writes them
        app = os.path.join(ROOT, "app.js"); src = open(app, encoding="utf-8").read()
        i, j = src.index(A) + len(A), src.index(B)
        table = json.loads(src[i:j].strip()[len("const PET_BOX = "):].rstrip(";") or "{}")
        for kind, by in got.items(): table.setdefault(kind, {}).setdefault(key, {}).update(by)
        rows = ",\n".join(f"  {json.dumps(k)}: " + json.dumps(table[k], separators=(",", ":")) for k in KINDS if k in table)
        open(app, "w", encoding="utf-8").write(src[:i] + "const PET_BOX = {\n" + rows + "\n};\n" + src[j:])
        print("PET_BOX in app.js:", sum(len(m) for k in table.values() for m in k.values()), "sheets")
    elif mode == "boxes":   # follow.py boxes - FILE: the places a held draw left, into app.js
        held_ = json.load(open(sys.argv[3])); key, got = held_["key"], held_["got"]
        app = os.path.join(ROOT, "app.js"); src = open(app, encoding="utf-8").read()
        i, j = src.index(A) + len(A), src.index(B)
        table = json.loads(src[i:j].strip()[len("const PET_BOX = "):].rstrip(";") or "{}")
        for kind, by in got.items(): table.setdefault(kind, {}).setdefault(key, {}).update(by)
        rows = ",\n".join(f"  {json.dumps(k)}: " + json.dumps(table[k], separators=(",", ":")) for k in KINDS if k in table)
        open(app, "w", encoding="utf-8").write(src[:i] + "const PET_BOX = {\n" + rows + "\n};\n" + src[j:])
        print("PET_BOX in app.js:", sum(len(m) for k in table.values() for m in k.values()), "sheets")
    else:
        sys.exit(__doc__)
