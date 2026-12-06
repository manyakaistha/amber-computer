// Every number rendered on every slide of web/index.html?print=1 must appear in FACTS.md
// or the sourced speaker notes (build/notes.mjs). Catches any invented or rounded figure.
// Usage: node build/check-facts.mjs
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { NOTES } from "./notes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const norm = (t) => t.replace(/\u2060/g, "").replace(/\u00a0/g, " ").replace(/[–—]/g, "-");
const nums = (t) => [...(norm(t).match(/\d{4}-\d{2}-\d{2}/g) ?? []), ...nums1(t)];
const nums1 = (t) =>
  [...norm(t).matchAll(/(?<![v\w-])(\$?)(\d[\d,.]*\d|\d)(k?)(?![\w-]*\d)/gi)].map(([, cur, n, k]) =>
    k ? cur + (Number(n.replace(/,/g, "")) * 1000).toLocaleString("en-US") : cur + n.replace(/[.,]$/, ""));

const source = norm(readFileSync(join(ROOT, "FACTS.md"), "utf8") + "\n" + NOTES.join("\n"));
const allowed = new Set(nums(source));
// Slide indices (01..10) and step ordinals (1..5) are structural markers, not factual claims.
const ORDINALS = new Set(["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "1", "2", "3", "4", "5", "6"]);

const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(pathToFileURL(join(ROOT, "web", "index.html")).href + "?print=1", { waitUntil: "networkidle" });
await page.waitForFunction(() => window.__printReady === true, null, { timeout: 30000 });
const slides = await page.evaluate(() =>
  [...document.querySelectorAll(".slide")].map((el) => ({ n: Number(el.dataset.slide), text: el.innerText }))
);
await browser.close();

const bad = [];
let count = 0;
for (const s of slides) {
  for (const line of s.text.split(/\n+/)) {
    for (const n of nums(line)) {
      count++;
      if (ORDINALS.has(n) || allowed.has(n) || allowed.has(n.replace(/^\$/, ""))) continue;
      bad.push(`slide ${s.n}: "${n}" not in FACTS.md or sourced notes  (${line.trim().slice(0, 72)})`);
    }
  }
}

if (bad.length) {
  console.error(`facts: ${bad.length} unsourced number(s)\n  ` + bad.join("\n  "));
  process.exit(1);
}
console.log(`facts: OK (${count} rendered numbers across ${slides.length} slides, all in FACTS.md or sourced notes)`);
