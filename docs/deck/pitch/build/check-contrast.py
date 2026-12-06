"""WCAG contrast of every native text box against the baked background under it.

Reads build/out/text-boxes.json (written by build/build-deck.mjs) and art/bg/slide-NN.jpg. For each box it
takes the background pixels under the box, uses the 95th-percentile luminance (the brightest background a
glyph can land on, ignoring a few outliers) and compares it with each run's colour. Requirement: 4.5:1, or
3:1 for large text (>= 18 pt, or >= 14 pt bold), per WCAG 2.1 AA. Exits 1 on any failure.
Usage: python3 build/check-contrast.py
"""
import json, sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
boxes = json.loads((ROOT / "build" / "out" / "text-boxes.json").read_text())

def lum(rgb):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)

cache, fails, worst = {}, [], []
for b in boxes:
    n = b["slide"]
    if n not in cache:
        cache[n] = Image.open(ROOT / "art" / "bg" / f"slide-{n:02d}.jpg").convert("RGB")
    im = cache[n]
    k = im.size[0] / 1600
    crop = im.crop((int(b["x"] * k), int(b["y"] * k), int((b["x"] + b["w"]) * k), int((b["y"] + b["h"]) * k))).resize((64, 32))
    ls = sorted(lum(p) for p in crop.getdata())
    bg = ls[int(len(ls) * 0.95) - 1]
    for r in b["runs"]:
        c = r["color"]
        fg = lum((int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)))
        hi, lo = max(fg, bg), min(fg, bg)
        ratio = (hi + 0.05) / (lo + 0.05)
        large = r["size"] >= 18 or (r["size"] >= 14 and r["bold"])
        need = 3.0 if large else 4.5
        worst.append((ratio, n, b["id"], r["text"][:28]))
        if ratio < need:
            fails.append(f"slide {n} {b['id']}: {ratio:.2f}:1 < {need}:1 ({r['size']} pt #{c} on bg L={bg:.3f}) “{r['text'][:40]}”")

worst.sort()
print("lowest contrast runs:", "; ".join(f"s{n} {i} {r:.1f}:1" for r, n, i, _ in worst[:5]))
if fails:
    print(f"contrast: {len(fails)} failure(s)\n  " + "\n  ".join(dict.fromkeys(fails)))
    sys.exit(1)
print(f"contrast: OK ({len(worst)} runs, all WCAG AA)")
