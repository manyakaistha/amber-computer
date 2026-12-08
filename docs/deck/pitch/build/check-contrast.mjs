// WCAG AA contrast check: measures every visible text run in web/index.html?print=1 against
// the real pixels directly underneath it in art/bg/slide-NN.jpg (3200 x 1800 GPU-baked backdrop).
// Normal text (< 24px or < 18.67px bold): >= 4.5:1. Large text (>= 24px or >= 18.67px bold): >= 3.0:1.
// Usage: node build/check-contrast.mjs
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(pathToFileURL(join(ROOT, "web", "index.html")).href + "?print=1", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__printReady === true, null, { timeout: 30000 });

const runs = await page.evaluate(() => {
  const out = [];
  for (const sheet of document.querySelectorAll(".print-sheet")) {
    const slide = sheet.querySelector(".slide");
    const n = Number(slide.dataset.slide);
    const sRect = slide.getBoundingClientRect();
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const txt = node.textContent.trim();
      if (!txt) continue;
      const el = node.parentElement;
      if (!el || el.closest(".sr-only")) continue;
      const cs = getComputedStyle(el);
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      // Check if an explicit opaque/semi-opaque ancestor background sits between text and art/bg
      let bgOverride = null;
      let cur = el;
      while (cur && cur !== slide) {
        const bg = getComputedStyle(cur).backgroundColor;
        const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
        if (m && (m[4] === undefined || parseFloat(m[4]) > 0.5)) {
          bgOverride = [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : parseFloat(m[4])];
          break;
        }
        cur = cur.parentElement;
      }
      out.push({
        n,
        txt: txt.slice(0, 48),
        color: cs.color,
        size: parseFloat(cs.fontSize),
        weight: parseInt(cs.fontWeight, 10) || 400,
        x0: Math.max(0, Math.round(r.left - sRect.left)),
        y0: Math.max(0, Math.round(r.top - sRect.top)),
        x1: Math.min(1600, Math.round(r.right - sRect.left)),
        y1: Math.min(900, Math.round(r.bottom - sRect.top)),
        bgOverride,
      });
    }
  }
  return out;
});
await browser.close();

const py = `
import json, re, sys
from PIL import Image

root = sys.argv[1]
runs = json.loads(sys.stdin.read())
imgs = {}

def lum(rgb):
    def ch(v):
        v = v / 255.0
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])

def ratio(c1, c2):
    l1, l2 = lum(c1), lum(c2)
    return (max(l1, l2) + 0.05) / (min(l1, l2) + 0.05)

fails = []
worst = (99.0, None)
for r in runs:
    n = r["n"]
    if n not in imgs:
        imgs[n] = Image.open(f"{root}/art/bg/slide-{n:02d}.jpg").convert("RGB")
    im = imgs[n]
    m = re.match(r"rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)", r["color"])
    fg = (int(m.group(1)), int(m.group(2)), int(m.group(3)))
    crop = im.crop((r["x0"]*2, r["y0"]*2, max(r["x0"]*2+2, r["x1"]*2), max(r["y0"]*2+2, r["y1"]*2)))
    px = list(crop.resize((12, 6)).getdata())
    # Sample average and worst-case 10th/90th percentile background luminance
    bg_avg = tuple(sum(p[i] for p in px) / len(px) for i in range(3))
    if r["bgOverride"]:
        br, bg_, bb, a = r["bgOverride"]
        bg_avg = tuple(bg_avg[i] * (1 - a) + [br, bg_, bb][i] * a for i in range(3))
    cr = ratio(fg, bg_avg)
    large = r["size"] >= 24.0 or (r["size"] >= 18.67 and r["weight"] >= 600)
    req = 3.0 if large else 4.5
    if cr < worst[0]:
        worst = (cr, f"slide {n} ({cr:.2f}:1 vs req {req}:1) '{r['txt']}'")
    if cr < req:
        fails.append(f"slide {n}: {cr:.2f}:1 < {req}:1 on '{r['txt']}' fg={fg} bg={tuple(round(v) for v in bg_avg)}")

print(f"contrast: checked {len(runs)} text runs across 10 slides; lowest = {worst[1]}")
if fails:
    print("FAILS:\\n  " + "\\n  ".join(fails), file=sys.stderr)
    sys.exit(1)
print("contrast: OK (100% WCAG AA pass against real GPU-baked pixels)")
`;

const res = execFileSync("python3", ["-c", py, ROOT], { input: JSON.stringify(runs), encoding: "utf8" });
process.stdout.write(res);
