"""Crop the captured 1600x1000 screenshots into deck-ready, zoomed crops.

Usage: python3 build/crop-screens.py            (reads assets/screens/**.png, writes assets/screens/crops/)
Boxes are in CSS pixels of the 1600x1000 viewport (the scale factor handles DPR 1 and DPR 2 captures).
Each crop is zoomed to one meaningful region so its text reads at slide size; shot() in
build/deck-spec.mjs derives each image's height from these boxes (and any "pad"), so nothing is stretched.
"""
import json
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent.parent
SRC = HERE / "assets" / "screens"
OUT = SRC / "crops"
OUT.mkdir(parents=True, exist_ok=True)

# Single source of truth for crop boxes, shared with build/deck-spec.mjs.
CROPS = json.loads((HERE / "build" / "crops.json").read_text())

for name, spec in CROPS.items():
    path = SRC / f"{spec['src']}.png"
    if not path.exists():
        print("missing", path)
        continue
    im = Image.open(path)
    scale = im.width / 1600
    x0, y0, x1, y1 = (round(v * scale) for v in spec["box"])
    y1 = min(y1, im.height)
    crop = im.crop((x0, y0, x1, y1)).convert("RGB")
    # Optional matte: "pad": [left, top, right, bottom] in CSS px, filled with the crop's own corner
    # colour, so a crop that must start right at a heading still gets breathing room.
    l, t, r, b = (round(v * scale) for v in spec.get("pad", [0, 0, 0, 0]))
    if l or t or r or b:
        matte = Image.new("RGB", (crop.width + l + r, crop.height + t + b), crop.getpixel((2, 2)))
        matte.paste(crop, (l, t))
        crop = matte
    crop.save(OUT / f"{name}.png", optimize=True)
    print("cropped", name, crop.size)
