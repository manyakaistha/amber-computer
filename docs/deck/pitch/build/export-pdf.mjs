// Export web/index.html?print=1 directly to 16:9 vector pitch.pdf via Chrome, then rasterize every
// page of pitch.pdf to renders/slide-NN.png (1600 x 900) so visual QA inspects the exact exported PDF.
// Also audits zero console errors, zero network fetches, zero broken images, zero overflow, and >= 14pt type.
import { chromium } from "playwright-core";
import { mkdirSync, readdirSync, unlinkSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PDF_PATH = join(ROOT, "pitch.pdf");
const RENDERS = join(ROOT, "renders");
mkdirSync(RENDERS, { recursive: true });

execFileSync("node", [join(ROOT, "build", "bundle-web.mjs")], { stdio: "inherit" });
const url = pathToFileURL(join(ROOT, "web", "index.html")).href + "?print=1";

const browser = await chromium.launch({ channel: "chrome" });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();

const problems = [];
page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`console ${m.type()}: ${m.text()}`); });
page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push(`network request: ${r.url()}`); });

await page.goto(url, { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__printReady === true, null, { timeout: 30000 });
await page.evaluate(() => document.fonts.ready);

// Layout, font-size (>= 14pt = 18.67px CSS at 1600x900), broken-image & overflow audit on actual DOM
const audit = await page.evaluate(() => {
  const issues = [];
  const sheets = [...document.querySelectorAll(".print-sheet")];
  if (sheets.length !== 10) issues.push(`expected 10 slides, found ${sheets.length}`);
  const slideTexts = [];

  for (const sheet of sheets) {
    const slide = sheet.querySelector(".slide");
    const n = Number(slide?.dataset.slide);
    const sRect = slide.getBoundingClientRect();
    slideTexts.push({ n, text: slide.innerText });

    // Check images loaded
    for (const img of slide.querySelectorAll("img")) {
      if (!img.complete || img.naturalWidth === 0) issues.push(`slide ${n}: broken image ${img.src}`);
    }

    // Check every visible text node's font-size & bounds
    const walker = document.createTreeWalker(slide, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (!node.textContent.trim()) continue;
      const el = node.parentElement;
      if (!el || el.closest(".sr-only")) continue;
      const cs = getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      if (fs < 18.5) issues.push(`slide ${n}: font-size ${fs.toFixed(1)}px (< 14pt) on "${node.textContent.trim().slice(0, 40)}"`);
      const range = document.createRange();
      range.selectNodeContents(node);
      const r = range.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.left < sRect.left + 24 || r.right > sRect.right - 24 || r.top < sRect.top + 20 || r.bottom > sRect.bottom - 20) {
        issues.push(`slide ${n}: text near/outside edge (${Math.round(r.left - sRect.left)},${Math.round(r.top - sRect.top)}..${Math.round(r.right - sRect.left)},${Math.round(r.bottom - sRect.top)}) "${node.textContent.trim().slice(0, 36)}"`);
      }
    }
  }
  const fonts = [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family} (${f.weight})`);
  return { issues, slideTexts, fonts: [...new Set(fonts)] };
});

await page.pdf({
  path: PDF_PATH,
  width: "1600px",
  height: "900px",
  printBackground: true,
  preferCSSPageSize: true,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
});
await browser.close();

// Rasterize the exported pitch.pdf pages to renders/slide-01.png .. slide-10.png at 1600x900
for (const f of readdirSync(RENDERS)) {
  if (/^slide-\d+\.png$/.test(f)) unlinkSync(join(RENDERS, f));
}
execFileSync("pdftoppm", ["-png", "-scale-to-x", "1600", "-scale-to-y", "900", PDF_PATH, join(RENDERS, "slide")]);
// Normalize pdftoppm numbering (slide-01.png or slide-1.png)
for (const f of readdirSync(RENDERS)) {
  const m = f.match(/^slide-(\d+)\.png$/);
  if (m && m[1].length === 1) renameSync(join(RENDERS, f), join(RENDERS, `slide-0${m[1]}.png`));
}

console.log("Loaded fonts:", audit.fonts.join(", "));
console.log("Exported pitch.pdf and rendered 10 pages to renders/slide-NN.png");

if (problems.length || audit.issues.length) {
  console.error("Export audit issues:\n  " + [...problems, ...audit.issues].join("\n  "));
  process.exit(1);
}
console.log("export-pdf audit: OK (10 slides, >=14pt everywhere, zero overflow, zero network/console errors)");
