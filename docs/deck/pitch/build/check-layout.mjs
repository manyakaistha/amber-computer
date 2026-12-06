// Layout check, measured in a real browser render of the web deck (still mode, same spec as the pptx):
//  - overflow: a text block whose set lines are taller or wider than its box;
//  - collision: two text blocks whose set lines overlap; crowding: under 24 px apart on one line band;
//  - off-stage: text outside the 1600 x 900 slide, or within 28 px of its bottom or right edge;
//  - layers: text touching a hairline, crossing or hugging a glass edge, or sitting on a screenshot;
//  - size: any run under 14 pt.
// Exits 1 on any finding. Usage: node build/check-layout.mjs
import { chromium } from "playwright-core";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { SLIDES } from "./deck-spec.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// The web deck reads the spec through its bundle; rebuild it so the check never measures a stale deck.
execFileSync("node", [join(ROOT, "build", "bundle-web.mjs")], { stdio: "ignore" });
const url = pathToFileURL(join(ROOT, "web", "index.html")).href;
const MIN_PT = 14;
const SAFE = 28; // px of the 1600 x 900 stage kept clear of text at the bottom and right edges
const problems = [];

// Size floor, straight from the spec.
for (const s of SLIDES)
  for (const b of s.text)
    for (const p of b.paras)
      for (const r of typeof p === "string" ? [p] : p) {
        const size = (typeof r === "string" ? undefined : r.size) ?? b.size ?? 18;
        if (size < MIN_PT) problems.push(`slide ${s.n} ${b.id}: ${size} pt < ${MIN_PT} pt`);
      }

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
for (const s of SLIDES) {
  await page.goto(`${url}?still=1#${s.n}`);
  await page.waitForFunction((n) => window.__slideReady === n, s.n, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  const found = await page.evaluate((SAFE) => {
    const out = [];
    const blocks = [...document.querySelectorAll(".tb")].map((el) => {
      const box = el.getBoundingClientRect();
      const lines = [];
      // Inline rects span the font's whole content area (1.3 em here), which overstates tight display
      // leading. Narrow each to the real glyph ink of that span's text (canvas measureText with the same
      // font): baseline = rect top + hhea ascent (0.99 em serif, 1.025 em Plex), ink = baseline minus the
      // text's actual ascent to baseline plus its actual descent. "Tern" has no descender; "Typing" does.
      const ctx = document.createElement("canvas").getContext("2d");
      for (const span of el.querySelectorAll("span")) {
        const cs = getComputedStyle(span), fs = parseFloat(cs.fontSize);
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const m = ctx.measureText(span.textContent);
        const asc = cs.fontFamily.includes("Instrument") ? 0.99 : 1.025;
        for (const r of span.getClientRects()) {
          const base = r.top + asc * fs;
          lines.push({ left: r.left, right: r.right, top: base - m.actualBoundingBoxAscent, bottom: base + m.actualBoundingBoxDescent });
        }
      }
      return { id: el.dataset.id, box, lines };
    });
    for (const b of blocks) {
      const bottom = Math.max(...b.lines.map((r) => r.bottom));
      const right = Math.max(...b.lines.map((r) => r.right));
      if (bottom > b.box.bottom + 2) out.push(`${b.id}: overflows its box by ${Math.round(bottom - b.box.bottom)} px`);
      if (right > b.box.right + 2) out.push(`${b.id}: wider than its box by ${Math.round(right - b.box.right)} px`);
      if (bottom > 900 || right > 1600) out.push(`${b.id}: runs off the slide`);
      else if (bottom > 900 - SAFE || right > 1600 - SAFE) out.push(`${b.id}: ink within ${SAFE} px of the slide edge`);
    }
    for (let i = 0; i < blocks.length; i++)
      for (let j = i + 1; j < blocks.length; j++) {
        const hit = blocks[i].lines.some((a) => blocks[j].lines.some((c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 3 && c.top < a.bottom - 3));
        if (hit) out.push(`${blocks[i].id} collides with ${blocks[j].id}`);
        // Crowding: two blocks on the same line band whose ink is under 24 px apart read as one line.
        const near = !hit && blocks[i].lines.some((a) => blocks[j].lines.some((c) => {
          const vOverlap = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
          const gap = Math.max(c.left - a.right, a.left - c.right);
          return vOverlap > 3 && gap >= 0 && gap < 24;
        }));
        if (near) out.push(`${blocks[i].id} crowds ${blocks[j].id} (under 24 px apart on one line)`);
      }
    return { out, ink: blocks.map((b) => ({ id: b.id, lines: b.lines })) };
  }, SAFE);
  for (const f of found.out) problems.push(`slide ${s.n} ${f}`);
  // Text against the slide's other layers (from the spec, in stage px):
  //  - hairlines: no ink within 8 px of a hairline (LibreOffice sets text a few px lower than Chrome);
  //  - glass: ink is either clear of a panel or inside it with 12 px to spare (never across its edge);
  //  - screenshots: no ink on a screenshot.
  const hit = (a, b, m = 0) => a.left < b.right + m && b.left < a.right + m && a.top < b.bottom + m && b.top < a.bottom + m;
  const rect = (x, y, w, h) => ({ left: x, top: y, right: x + w, bottom: y + h });
  const hairs = s.deco.filter((d) => d.type === "line").map((d) => rect(Math.min(d.x1, d.x2), Math.min(d.y1, d.y2), Math.abs(d.x2 - d.x1), Math.abs(d.y2 - d.y1)));
  const panes = s.glass.map((g) => rect(g.x, g.y, g.w, g.h));
  const shots = s.shots.map((h) => rect(h.x, h.y, h.w, h.h));
  for (const b of found.ink) {
    const flag = new Set();
    for (const l of b.lines) {
      if (hairs.some((h) => hit(l, h, 8))) flag.add("touches a hairline");
      for (const g of panes) {
        const inside = l.left >= g.left + 12 && l.right <= g.right - 12 && l.top >= g.top + 12 && l.bottom <= g.bottom - 12;
        if (hit(l, g) && !inside) flag.add("crosses or hugs a glass edge (keep 12 px inside)");
      }
      if (shots.some((h) => hit(l, h))) flag.add("sits on a screenshot");
    }
    for (const f of flag) problems.push(`slide ${s.n} ${b.id}: ${f}`);
  }
}
await browser.close();
if (problems.length) {
  console.error(`layout: ${problems.length} problem(s)\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log("layout: OK (no overflow, collisions, crowding or edge hugging; text clear of hairlines, glass edges and screenshots; nothing under 14 pt)");
