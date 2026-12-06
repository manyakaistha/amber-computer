// Rasterize hand-authored SVG files to transparent PNG with headless Chrome (no image generation).
// Usage: node build/render-svg.mjs <out-dir> <scale> <file.svg> [more.svg ...]
//   e.g. node build/render-svg.mjs /tmp/preview 3 art/characters/crew-scout.svg
import { chromium } from "playwright-core";
import { readFileSync, mkdirSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export async function renderSvgs(files, outDir, scale = 3, browser) {
  mkdirSync(outDir, { recursive: true });
  const own = !browser;
  browser = browser ?? (await chromium.launch({ channel: "chrome" }));
  const outputs = [];
  for (const f of files) {
    const svg = readFileSync(f, "utf8");
    const m = svg.match(/viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/);
    if (!m) throw new Error(`${f}: no viewBox`);
    const w = Math.round(Number(m[3])), h = Math.round(Number(m[4]));
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    const html = `<!doctype html><html><head><style>html,body{margin:0;background:transparent}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${svg}</body></html>`;
    await page.setContent(html, { waitUntil: "load" });
    const out = join(outDir, basename(f).replace(/\.svg$/, ".png"));
    await page.screenshot({ path: out, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    await page.close();
    outputs.push(out);
  }
  if (own) await browser.close();
  return outputs;
}

if (fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const [outDir, scale, ...files] = process.argv.slice(2);
  if (!outDir || !files.length) {
    console.error("usage: node build/render-svg.mjs <out-dir> <scale> <file.svg>...");
    process.exit(2);
  }
  const outs = await renderSvgs(files, outDir, Number(scale) || 3);
  outs.forEach((o) => console.log(o));
}
