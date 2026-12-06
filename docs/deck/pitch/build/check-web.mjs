// Web deck check, in real Chrome on the GPU (web/index.html straight from disk, no server):
//  1) live: open slide 1, walk every slide with the keyboard (ArrowRight), wait until each is ready and
//     still live (data-mode="live", not fallen back to a still), screenshot it to review/web/slide-NN.png,
//     and sample the frame rate over 2 s; then walk back to slide 1 to exercise teardown;
//  2) reduced motion: with prefers-reduced-motion: reduce the deck must start in still mode;
//  3) no WebGL: with getContext("webgl"/"webgl2") returning null the deck must show the stills;
//  4) Retina: 1440 x 900 at device scale 2, live, slides 1, 3, 4 and 7 screenshotted for glass alignment.
// Any console error or warning, page error, or network request (the deck must be self-contained) fails the check.
// Usage: node build/check-web.mjs        (writes review/web/slide-NN.png)
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SLIDES } from "./deck-spec.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
execFileSync("node", [join(ROOT, "build", "bundle-web.mjs")], { stdio: "ignore" });
const url = pathToFileURL(join(ROOT, "web", "index.html")).href;
const OUT = join(ROOT, "review", "web");
mkdirSync(OUT, { recursive: true });
const problems = [];

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal"] });
async function open(ctxOpts, label, init) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, ...ctxOpts });
  const page = await ctx.newPage();
  if (init) await page.addInitScript(init);
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${label}: console ${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`${label}: page error: ${e.message}`));
  // Self-contained: nothing may be fetched from the network (no CDN, no fonts, no telemetry).
  page.on("request", (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push(`${label}: network request ${r.url()}`); });
  return { ctx, page };
}
const mode = (page) => page.$eval("main.viewport", (el) => el.dataset.mode);
const readyOn = (page, n) => page.waitForFunction((n) => window.__slideReady === n, n, { timeout: 60000 });

// 1) live walk
{
  const { ctx, page } = await open({}, "live");
  await page.goto(url);
  const renderer = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  console.log("WebGL renderer:", renderer);
  const fps = [];
  for (const s of SLIDES) {
    if (s.n > 1) await page.keyboard.press("ArrowRight");
    await readyOn(page, s.n);
    await page.evaluate(() => document.fonts.ready);
    if ((await mode(page)) !== "live") problems.push(`live: slide ${s.n} fell back to its still`);
    const f = await page.evaluate(() => new Promise((res) => {
      let k = 0; const t0 = performance.now();
      const tick = () => { k++; performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : res(k / ((performance.now() - t0) / 1000)); };
      requestAnimationFrame(tick);
    }));
    fps.push(`${s.n}:${f.toFixed(0)}`);
    await page.screenshot({ path: join(OUT, `slide-${String(s.n).padStart(2, "0")}.png`) });
  }
  for (let n = SLIDES.length - 1; n >= 1; n--) { await page.keyboard.press("ArrowLeft"); await readyOn(page, n); }
  if ((await mode(page)) !== "live") problems.push("live: fell back to stills after walking back");
  console.log(`live: ${SLIDES.length} slides walked forward and back; frames/s per slide over 2 s (headless): ${fps.join(" ")}`);
  await ctx.close();
}

// 2) reduced motion
{
  const { ctx, page } = await open({ reducedMotion: "reduce" }, "reduced-motion");
  await page.goto(url + "#4");
  await readyOn(page, 4);
  const m = await mode(page);
  if (m !== "still") problems.push(`reduced-motion: expected still mode, got ${m}`);
  if (!(await page.$("img.still"))) problems.push("reduced-motion: no still image on slide 4");
  console.log(`reduced motion: ${m} mode, slide 4 shown`);
  await ctx.close();
}

// 3) no WebGL
{
  const init = () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : orig.call(this, type, ...a); };
  };
  const { ctx, page } = await open({}, "no-webgl", init);
  await page.goto(url + "#8");
  await readyOn(page, 8);
  const m = await mode(page);
  const ok = await page.$eval("img.still", (im) => im.complete && im.naturalWidth > 0).catch(() => false);
  if (m !== "still" || !ok) problems.push(`no-webgl: expected a loaded still, got mode ${m}, image ${ok}`);
  console.log(`no WebGL: ${m} mode, still image loaded: ${ok}`);
  await ctx.close();
}

// 4) Retina at a non-native size: the stage is CSS-scaled and glass samples the gradient in device px,
//    so alignment is checked where it differs most (1440 x 900, DPR 2, live). Screenshots: review/web/retina-NN.png.
{
  const { ctx, page } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }, "retina");
  const fps = [];
  for (const n of [1, 3, 4, 7]) {
    await page.goto(`${url}#${n}`);
    await page.reload();
    await readyOn(page, n);
    await page.evaluate(() => document.fonts.ready);
    if ((await mode(page)) !== "live") problems.push(`retina: slide ${n} fell back to its still`);
    const f = await page.evaluate(() => new Promise((res) => {
      let k = 0; const t0 = performance.now();
      const tick = () => { k++; performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : res(k / ((performance.now() - t0) / 1000)); };
      requestAnimationFrame(tick);
    }));
    fps.push(`${n}:${f.toFixed(0)}`);
    await page.screenshot({ path: join(OUT, `retina-${String(n).padStart(2, "0")}.png`) });
  }
  console.log(`retina 1440 x 900 at 2x: live; frames/s over 2 s (headless): ${fps.join(" ")}`);
  await ctx.close();
}

await browser.close();
if (problems.length) {
  console.error(`web: ${problems.length} problem(s)\n  ` + problems.join("\n  "));
  process.exit(1);
}
console.log(`web: OK (live, reduced motion and no-WebGL paths; screenshots in review/web)`);
