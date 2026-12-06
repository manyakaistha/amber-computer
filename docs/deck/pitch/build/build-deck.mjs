// Build pitch.pptx from build/deck-spec.mjs: each slide's baked shader background (art/bg, made by
// build/bake-shaders.mjs), real screenshots as images, every word as native editable text, speaker notes.
// Also writes build/out/text-boxes.json for build/check-contrast.py. Usage: node build/build-deck.mjs
import pptxgen from "pptxgenjs";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SLIDES, C, FONTS, DECK_TITLE } from "./deck-spec.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BG = (s) => join(ROOT, "art", "bg", `slide-${String(s.n).padStart(2, "0")}.jpg`);
const SHOT = (k) => join(ROOT, "assets", "screens", "crops", `${k}.png`);
const inch = (v) => v / 120;
const col = (k) => C[k] ?? k;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in = 1600 x 900 stage units
pres.author = "Tern team";
pres.company = "Tern";
pres.title = DECK_TITLE;
pres.theme = { headFontFace: FONTS.serif.face, bodyFontFace: FONTS.sans.face };

const manifest = [];
for (const s of SLIDES) {
  const bg = BG(s);
  if (!existsSync(bg)) throw new Error(`missing ${bg}: run node build/bake-shaders.mjs`);
  const slide = pres.addSlide();
  slide.background = { path: bg };

  for (const sh of s.shots) {
    slide.addImage({ path: SHOT(sh.key), x: inch(sh.x), y: inch(sh.y), w: inch(sh.w), h: inch(sh.h), altText: sh.alt, objectName: `Screenshot ${sh.key}` });
  }

  for (const b of s.text) {
    const runs = [];
    b.paras.forEach((p, pi) => {
      const list = typeof p === "string" ? [p] : p;
      list.forEach((r, ri) => {
        const run = typeof r === "string" ? { t: r } : r;
        const f = FONTS[run.font ?? b.font ?? "sans"];
        const last = ri === list.length - 1 && pi < b.paras.length - 1;
        runs.push({
          text: run.t,
          options: {
            fontFace: f.face, bold: !!f.bold, italic: !!f.italic, fontSize: run.size ?? b.size ?? 18,
            color: col(run.color ?? b.color ?? "PAPER"), charSpacing: run.track ?? b.track, breakLine: last,
          },
        });
      });
    });
    slide.addText(runs, {
      x: inch(b.x), y: inch(b.y), w: inch(b.w), h: inch(b.h), margin: 0, align: b.align ?? "left", valign: b.valign ?? "top",
      lineSpacingMultiple: b.line ?? 1, paraSpaceAfter: b.gap ?? 0, fit: "none", isTextBox: true, objectName: b.id === "title" ? "Title" : b.id,
    });
    manifest.push({
      slide: s.n, id: b.id, x: b.x, y: b.y, w: b.w, h: b.h,
      runs: runs.map((r) => ({ text: r.options && r.text, color: r.options.color, size: r.options.fontSize, bold: r.options.bold || /SemiBold|Medium/.test(r.options.fontFace) })),
    });
  }
  slide.addNotes(s.notes);
}

mkdirSync(join(ROOT, "build", "out"), { recursive: true });
writeFileSync(join(ROOT, "build", "out", "text-boxes.json"), JSON.stringify(manifest, null, 1));
const out = join(ROOT, "pitch.pptx");
await pres.writeFile({ fileName: out });
console.log("wrote", out);
