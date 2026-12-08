// Restyle the hand-drawn characters for the glass-and-gradient deck and rasterize them to transparent PNG.
// The drawings in art/characters/*.svg are unchanged; the restyle is a stylesheet injected at render time:
//  - the sticker outline (INK stroke on filled shapes) is removed, so each figure reads as a flat,
//    shaded vector form instead of a die-cut sticker;
//  - interior detail lines (INK strokes on unfilled paths: mouths, brows, folds) stay, a little finer;
//  - the soft contact-shadow ellipse is dropped (the deck casts a real shadow under each figure).
// Output: art/png/char-<name>.png at 3x the SVG viewBox. Usage: node build/render-art.mjs
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, readdirSync, renameSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderSvgs } from "./render-svg.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHAR_DIR = join(ROOT, "art", "characters");
const PNG_DIR = join(ROOT, "art", "png");
mkdirSync(PNG_DIR, { recursive: true });

const RESTYLE = `<style>
  [stroke="#10282B"] { stroke: none; }
  [stroke="#10282B"][fill="none"] { stroke: #10282B; stroke-width: 2.5px; }
  ellipse[fill="#10282B"][opacity] { display: none; }
</style>`;

const stage = mkdtempSync(join(tmpdir(), "tern-art-"));
const files = readdirSync(CHAR_DIR).filter((f) => f.endsWith(".svg")).map((f) => {
  const svg = readFileSync(join(CHAR_DIR, f), "utf8").replace(/(<svg[^>]*>)/, `$1${RESTYLE}`);
  const out = join(stage, `char-${f}`);
  writeFileSync(out, svg);
  return out;
});
const pngs = await renderSvgs(files, stage, 3);
for (const p of pngs) renameSync(p, join(PNG_DIR, p.split("/").pop()));
console.log(`restyled ${pngs.length} characters -> art/png/char-*.png`);
