"""Crop the captured 1600x1000 screenshots into deck-ready, zoomed crops.

Usage: python3 build/crop-screens.py            (reads assets/screens/**.png, writes assets/screens/crops/)
Boxes are in CSS pixels of the 1600x1000 viewport (the scale factor handles DPR 1 and DPR 2 captures).
Each crop is zoomed to one meaningful region so its text reads at slide size; the slide geometry in
build/geometry.mjs derives each image's height from these boxes (CROP_BOXES there must match).
"""
import json
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent.parent
SRC = HERE / "assets" / "screens"
OUT = SRC / "crops"
OUT.mkdir(parents=True, exist_ok=True)

# Single source of truth for crop boxes, shared with build/geometry.mjs.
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
    im.crop((x0, y0, x1, y1)).save(OUT / f"{name}.png", optimize=True)
    print("cropped", name, (x1 - x0, y1 - y0))
