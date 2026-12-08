"""The things a creature rides (the sisters' streak, its eighth week, 2026-12-08): a hoverboard and a scooter.

    python3 tools/spin/rides.py MODELS            # writes art/ride/*.webp, and PET_RIDE in app.js (never by hand)
    python3 tools/spin/rides.py MODELS look OUT.jpg [kind,kind]   # creatures on each, to judge sizes and places

MODELS/<hover|scooter>.glb are Meshy's models (kept on the `models` branch). THREE_DIR points at the three package,
as for the other tools here. A ride is a picture or two that the app moves with the creature (PET_RIDE, .petride):

  hover          the board from its side, a little from above; the creature stands on it, seen from the front
  scooter-aft    the scooter seen from three quarters, as the walk is (the creature's turn of -58 degrees): its
  scooter-fore   deck and rear wheel, and its column, handlebar and front wheel, both cut to one box. Parked beside
                 the creature they are one scooter; ridden, the first is behind the creature and the second before
                 it. (Seen from the front and set before the creature, as first tried, its handlebar lay across the
                 creature's eyes.)

Meshy bakes a glowing orange as a pale cream (the rim of the board, its thrusters, the scooter's grips and wheel
rims, the flames painted on both): fire() turns what is cream back to fire, hotter where it is lighter, and lays a
soft glow round it. Each picture's size is said by the model's own height in it, so that the two views of the
scooter are one size in the app.
"""
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "..", "art", "ride")
SCOOT = 0.37                       # the scooter's height, as a share of the creature's frame
DECK = dict(up=0.29, x=0.115)      # its deck in the view it is drawn from: over its foot, and from its middle (shares of its height)
GAP = 0.045                        # the board hovers this far over the floor
PARK = dict(x=0.30, y=-0.035)      # where the scooter waits: to the creature's right, and a little nearer to us than it stands
POSE = 8                           # the frame of its walk (seen from three quarters) that it rides the scooter in
PX = 3.2   # picture pixels for each of the creature's frame's 272 at the size a ride is shown: sharp on a phone of 3x


def draw(model, shots, **opt):
    out = tempfile.mkdtemp(prefix="ride_")
    cmd = ["node", os.path.join(HERE, "prop.js"), model, out, "--shots=" + ",".join(shots)] + [f"--{k}={v}" for k, v in opt.items()]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        sys.exit("prop.js failed: " + (r.stdout + r.stderr)[-600:])
    return {s: Image.open(os.path.join(out, s + ".png")).convert("RGBA") for s in shots}


def fire(img, glow=7.0):
    """What Meshy baked as cream is fire again, and glows."""
    px = np.asarray(img).astype(np.float32) / 255
    rgb, a = px[..., :3], px[..., 3]
    mx, mn = rgb.max(2), rgb.min(2)
    sat = (mx - mn) / np.maximum(mx, 1e-4)
    warm = (rgb[..., 0] >= rgb[..., 1] - 0.02) & (rgb[..., 1] >= rgb[..., 2])   # red over green over blue: cream, tan, peach
    m = (warm & (sat > 0.14) & (mx > 0.42) & (a > 0.3)).astype(np.float32)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    heat = np.clip((mx - 0.42) / 0.5, 0, 1)   # lighter is hotter: deep orange, then gold, then near white
    stops = np.array([[0.90, 0.24, 0.04], [1.0, 0.42, 0.05], [1.0, 0.60, 0.10], [1.0, 0.80, 0.26]], np.float32)   # (not on to white: cream is what it was)
    t = heat * (len(stops) - 1); i = np.clip(t.astype(int), 0, len(stops) - 2); f = (t - i)[..., None]
    hot = stops[i] * (1 - f) + stops[i + 1] * f
    out = rgb * (1 - m[..., None]) + hot * m[..., None]
    res = Image.fromarray((np.dstack([out, a]) * 255).clip(0, 255).astype(np.uint8))
    if not glow:
        return res
    # the glow: what burns, blurred wide, laid under the picture
    halo = np.dstack([hot * m[..., None], m * a])
    h = Image.fromarray((halo * 255).clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(glow))
    hp = np.asarray(h).astype(np.float32) / 255
    ha = np.clip(hp[..., 3] * 1.9, 0, 0.8); hc = np.array([1.0, 0.5, 0.1], np.float32)
    under = Image.fromarray((np.dstack([np.broadcast_to(hc, hp[..., :3].shape), ha]) * 255).astype(np.uint8))
    return Image.alpha_composite(under, res)


def box(*imgs, pad=3):
    a = np.max([np.asarray(im.getchannel("A")) for im in imgs], axis=0) > 10
    ys, xs = np.where(a)
    return (max(xs.min() - pad, 0), max(ys.min() - pad, 0), min(xs.max() + 1 + pad, a.shape[1]), min(ys.max() + 1 + pad, a.shape[0]))


def solid(img):
    """The rows and columns the thing itself takes, without its glow."""
    a = np.asarray(img.getchannel("A")) > 200
    ys, xs = np.where(a)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def make(models):
    """Every picture, cut and sized; and for each what the app needs to place it: its width, and where its foot
    (the floor under it) and the place the creature stands on are, all in shares of the creature's frame."""
    hv, sc = os.path.join(models, "hover.glb"), os.path.join(models, "scooter.glb")
    out = {}
    # the board: 0.56 of the creature's frame long
    raw = draw(hv, ["full"], size=1100, yaw=0, tilt=11)["full"]
    s = solid(raw); long = s[2] - s[0]; k = 0.56 * 272 * PX / long
    im = fire(raw, 9.0); b = box(im); im = im.crop(b)
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    top = (s[1] - b[1]) * k
    out["hover"] = dict(img=im, w=im.width / (272 * PX), deck=(im.height - top - 0.045 * long * k) / (272 * PX), foot=(im.height - (s[3] - b[1]) * k) / (272 * PX))
    # the scooter: SCOOT of the frame tall, so that its handlebar comes to the hands of a creature standing on its deck
    tall = SCOOT * 272 * PX
    sh = draw(sc, ["full", "fore", "aft"], size=1100, yaw=60, tilt=6, cut=0.18)
    s = solid(sh["full"]); k = tall / (s[3] - s[1])
    fore, aft = fire(sh["fore"], 6.0), fire(sh["aft"], 6.0); b = box(fore, aft)
    for name, part in (("scooter-fore", fore), ("scooter-aft", aft)):
        im = part.crop(b); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        # the deck, read off the model in this view: where a creature's feet stand, in shares of the scooter's height
        # from the foot of its picture and from its middle (DECK)
        out[name] = dict(img=im, w=im.width / (272 * PX), foot=(im.height - (s[3] - b[1]) * k) / (272 * PX),
                         deckx=((s[0] + s[2]) / 2 - (b[0] + b[2]) / 2) * k / (272 * PX) + DECK["x"] * SCOOT, deck=(b[3] - s[3]) * k / (272 * PX) + DECK["up"] * SCOOT)
    for g in out.values(): g["h"] = g["img"].height / (272 * PX)
    return out


def body(kind, motion, k):
    """A creature's frame in a motion, 272 * PX square (for looking only)."""
    js = open(os.path.join(HERE, "..", "..", "app.js"), encoding="utf-8").read()
    import re
    clips = json.loads(re.sub(r"(\w+):", r'"\1":', re.search(r"const PET_CLIPS = (\{[^}]*\})", js).group(1)))
    im = Image.open(os.path.join(HERE, "..", "..", "art", "pet", kind, motion + ".webp")).convert("RGBA"); n = clips[motion]; F = im.width // min(8, n)
    return im.crop(((k % 8) * F, (k // 8) * F, (k % 8 + 1) * F, (k // 8 + 1) * F)).resize((round(272 * PX), round(272 * PX)), Image.LANCZOS)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    got = make(sys.argv[1])
    if len(sys.argv) > 3 and sys.argv[2] == "look":
        # each creature standing on the board, behind its scooter, and riding it: as the app sets them (PLACE below is
        # the app's PET_RIDE, to try numbers here first)
        PLACE = json.loads(os.environ.get("PLACE", "{}"))
        kinds = sys.argv[4].split(",") if len(sys.argv) > 4 else ["fox", "dragon", "axolotl", "bunny", "cat", "spirit"]
        U = 272 * PX; W, H = round(U * 1.5), round(U * 1.4); fx, fy = W / 2, H - U * 0.16   # the floor point
        def put(sheet, im, x, y, ox):   # a ride's picture: its middle x, its bottom y over the floor point (shares of the frame)
            sheet.alpha_composite(im, (round(ox + fx + x * U - im.width / 2), round(fy - y * U - im.height)))
        def creature(sheet, kind, motion, k, lift, ox, dx=0):
            b = body(kind, motion, k); sheet.alpha_composite(b, (round(ox + fx + dx * U - U / 2), round(fy - lift * U - U * 0.88)))
        hv = PLACE.get("hover", dict(gap=GAP)); pk = PLACE.get("park", PARK); sr = PLACE.get("go", dict(frame=POSE))
        rows = []
        for kind in kinds:
            row = Image.new("RGBA", (W * 3, H), (38, 30, 60, 255))
            g = got["hover"]; put(row, g["img"], 0, hv["gap"] - g["foot"], 0); creature(row, kind, "rest", 0, hv["gap"] - g["foot"] + g["deck"], 0)
            a, f = got["scooter-aft"], got["scooter-fore"]
            creature(row, kind, "rest", 0, 0, W); put(row, a["img"], pk["x"], pk["y"] - a["foot"], W); put(row, f["img"], pk["x"], pk["y"] - f["foot"], W)
            put(row, a["img"], 0, -a["foot"], 2 * W); creature(row, kind, "stroll", sr["frame"], a["deck"] - a["foot"], 2 * W, a["deckx"]); put(row, f["img"], 0, -f["foot"], 2 * W)
            rows.append(row.crop((0, round(H * 0.18), W * 3, H)))
        H = rows[0].height
        sheet = Image.new("RGB", (W * 3, H * len(rows)))
        for i, r in enumerate(rows):
            sheet.paste(r.convert("RGB"), (0, i * H))
        sheet = sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS); sheet.save(sys.argv[3], quality=88); print(sys.argv[3], sheet.size)
    else:
        os.makedirs(ART, exist_ok=True); total = 0
        for name, g in got.items():
            path = os.path.join(ART, name + ".webp"); g["img"].save(path, "WEBP", quality=88, method=6); total += os.path.getsize(path)
            print(f"  ride/{name}.webp: {g['img'].size[0]} x {g['img'].size[1]}, {os.path.getsize(path) / 1024:.0f} KB")
        print(f"  {total / 1024:.0f} KB in all")
        # the app's table: x, y the picture's middle and foot from the point under the creature's feet when it is on
        # it; up how high it stands on it; a the picture's height for its width
        r4 = lambda v: round(v + 0.0, 4)
        h, f = got["hover"], got["scooter-fore"]; hy = GAP - h["foot"]
        lines = ['  hover:   { pics: ["ride/hover.webp"], w: %s, a: %s, x: 0, y: %s, up: %s, stand: 1 },' % (r4(h["w"]), r4(h["h"] / h["w"]), r4(hy), r4(hy + h["deck"])),
                 '  scooter: { pics: ["ride/scooter-aft.webp", "ride/scooter-fore.webp"], w: %s, a: %s, x: %s, y: %s, up: %s, park: [%s, %s], pose: %d }'
                 % (r4(f["w"]), r4(f["h"] / f["w"]), r4(-f["deckx"]), r4(-f["foot"]), r4(f["deck"] - f["foot"]), r4(PARK["x"] + f["deckx"]), PARK["y"], POSE)]
        import re
        ap = os.path.join(HERE, "..", "..", "app.js"); js = open(ap, encoding="utf-8").read()
        new, k = re.subn(r"(const PET_RIDE = \{\n).*?(\n\};)", lambda m: m.group(1) + "\n".join(lines) + m.group(2), js, count=1, flags=re.S)
        if k != 1:
            sys.exit("PET_RIDE not found in app.js")
        open(ap, "w", encoding="utf-8").write(new); print("  PET_RIDE written in app.js:"); print("\n".join(lines))
    print(json.dumps({n: {k: round(v, 4) for k, v in g.items() if k != "img"} for n, g in got.items()}))
