// GPU step: render the shader layers to stills with headless Chrome, from the same page as the web deck.
//   art/gradients/<family>.png   raw ShaderGradient frames, 3200 x 1800 (one per slide family)
//   art/bg/slide-NN.jpg          each slide's background: gradient + liquid glass + liquid metal + characters
//                                + hairlines, without native text or screenshots (pptx and web add those)
// Every still is checked: not blank (pixel variance), right size, and the WebGL renderer is logged so a
// software fallback is visible. Not part of `npm run build` (the stills are committed); run it after
// changing deck-spec.mjs geometry, a gradient, the glass or the metal.
// Usage: node build/bake-shaders.mjs [--only=3,4] [--no-gradients]
import { chromium } from "playwright-core";
import { mkdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SLIDES, GRADIENTS } from "./deck-spec.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",").map(Number);
const W = 3200, H = 1800;

execFileSync("node", [join(ROOT, "build", "bundle-web.mjs")], { stdio: "inherit" });
const page0 = pathToFileURL(join(ROOT, "web", "index.html")).href;
mkdirSync(join(ROOT, "art", "gradients"), { recursive: true });
mkdirSync(join(ROOT, "art", "bg"), { recursive: true });

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=metal", "--enable-unsafe-swiftshader"] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];

async function shoot(query, out) {
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${query}: ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`${query}: ${e.message}`));
  await page.goto(`${page0}?${query}`);
  await page.waitForFunction(() => window.__deckReady === true, null, { timeout: 120000 });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out, type: out.endsWith(".jpg") ? "jpeg" : "png", quality: out.endsWith(".jpg") ? 92 : undefined });
  await page.close();
  // Blank-frame guard: a software or empty canvas must not become a background unnoticed.
  const stats = execFileSync("python3", ["-c", `
import sys
from PIL import Image, ImageStat
im = Image.open(sys.argv[1]).convert("RGB")
st = ImageStat.Stat(im.resize((320, 180)))
print(im.size[0], im.size[1], round(sum(st.stddev) / 3, 2), [round(m) for m in st.mean])`, out]).toString().trim();
  const [w, h, sd] = stats.split(" ");
  if (Number(w) !== W || Number(h) !== H || Number(sd) < 1.2) throw new Error(`bad still ${out}: ${stats}`);
  console.log(`${out.replace(ROOT + "/", "")}  ${stats}`);
}

// Which GPU is drawing?
{
  const p = await ctx.newPage();
  await p.goto("about:blank");
  const r = await p.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : "no webgl";
  });
  console.log("WebGL renderer:", r);
  await p.close();
}

if (!args.includes("--no-gradients") && !only) {
  for (const name of Object.keys(GRADIENTS)) await shoot(`gradient=${name}`, join(ROOT, "art", "gradients", `${name}.png`));
}
for (const s of SLIDES) {
  if (only && !only.includes(s.n)) continue;
  await shoot(`bake=${s.n}`, join(ROOT, "art", "bg", `slide-${String(s.n).padStart(2, "0")}.jpg`));
}
await browser.close();
if (errors.length) {
  console.error("console errors:\n" + errors.join("\n"));
  process.exit(1);
}
