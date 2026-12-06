"""Before/after contact sheets: each slide's render at a baseline commit (left) next to the current
render (right), five slides per sheet.

Usage: python3 build/before-after.py [BASE_COMMIT]     (default c14e151, the deck before the redesign)
Writes review/before-after-01-05.png and review/before-after-06-10.png. Run after npm run build.
"""
import io
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent.parent
BASE = sys.argv[1] if len(sys.argv) > 1 else "c14e151"
W, H, GAP, LABEL = 960, 540, 24, 44
FONT = ImageFont.truetype(str(HERE / "assets" / "fonts" / "IBMPlexMono-Medium.ttf"), 22)
REPO_PATH = HERE.relative_to(Path(subprocess.check_output(["git", "rev-parse", "--show-toplevel"], cwd=HERE, text=True).strip()))


def before(n: int) -> Image.Image:
    blob = subprocess.check_output(["git", "show", f"{BASE}:{REPO_PATH}/renders/slide-{n:02d}.png"], cwd=HERE)
    return Image.open(io.BytesIO(blob)).convert("RGB")


def after(n: int) -> Image.Image:
    return Image.open(HERE / "renders" / f"slide-{n:02d}.png").convert("RGB")


(HERE / "review").mkdir(exist_ok=True)
for first in (1, 6):
    rows = range(first, first + 5)
    sheet = Image.new("RGB", (GAP + 2 * (W + GAP), GAP + len(rows) * (LABEL + H + GAP)), (14, 18, 20))
    d = ImageDraw.Draw(sheet)
    for r, n in enumerate(rows):
        y = GAP + r * (LABEL + H + GAP)
        for c, (tag, img) in enumerate((("BEFORE", before(n)), ("AFTER", after(n)))):
            x = GAP + c * (W + GAP)
            d.text((x, y + 8), f"{n:02d}  {tag}" + (f"  ({BASE})" if c == 0 else ""), font=FONT, fill=(200, 210, 206))
            sheet.paste(img.resize((W, H), Image.LANCZOS), (x, y + LABEL))
    out = HERE / "review" / f"before-after-{first:02d}-{first + 4:02d}.png"
    sheet.save(out, optimize=True)
    print("wrote", out.relative_to(HERE), sheet.size)
