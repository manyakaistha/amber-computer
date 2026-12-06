// Capture real Mission Control (Tern) screenshots at 1600x1000 from a running connected demo.
// Start the demo first, e.g.:
//   uv run --all-packages python scripts/demo.py --fresh --dir <tmp> --token pitchdeck \
//     --amberd-port 18700 --demo-port 18710 --ui-port 15173
// Then: node build/capture-screens.mjs [--ui http://127.0.0.1:15173] [--api http://127.0.0.1:18700] [--token pitchdeck]
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "assets", "screens");
mkdirSync(OUT, { recursive: true });

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : dflt;
};
const UI = arg("ui", "http://127.0.0.1:15173");
const API = arg("api", "http://127.0.0.1:18700");
const TOKEN = arg("token", "pitchdeck");
const ONLY = arg("only", "");

const jobs = await (await fetch(`${API}/api/jobs`, { headers: { Authorization: `Bearer ${TOKEN}` } })).json();
const list = Array.isArray(jobs) ? jobs : jobs.jobs;
const proc = list.find((j) => j.job_type === "procure_package");
if (!proc) throw new Error("no procurement job; is the demo running?");

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"],
});
const ctx = await browser.newContext({
  viewport: { width: 1600, height: 1000 },
  deviceScaleFactor: 2,
  permissions: ["microphone"],
  reducedMotion: "no-preference",
});
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

const settle = async (ms = 1800) => {
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(ms);
};
const shot = async (name, url, prep) => {
  if (ONLY && !ONLY.split(",").includes(name)) return;
  if (url) await page.goto(`${UI}/${url}`);
  await settle();
  if (prep) await prep(page);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
  console.log("captured", name);
};

const J = proc.job_id;
await shot("home", "?view=chat", async (p) => { await p.waitForTimeout(4000); });
await shot("inbox", "?view=actions");
await shot("job-overview", `?view=detail&job=${J}&tab=summary`);
await shot("job-workflow", `?view=detail&job=${J}&tab=dag`, async (p) => {
  const phases = p.locator("details.phase > summary");
  for (let i = 0; i < Math.min(await phases.count(), 4); i++) await phases.nth(i).click().catch(() => {});
  await p.waitForTimeout(800);
});
await shot("job-graph", `?view=detail&job=${J}&tab=dag`, async (p) => {
  await p.locator("details.graph-details > summary").click().catch(() => {});
  await p.waitForTimeout(2500);
  await p.locator("details.graph-details").scrollIntoViewIfNeeded().catch(() => {});
  await p.waitForTimeout(800);
});
await shot("job-evidence", `?view=detail&job=${J}&tab=citations`);
await shot("job-decisions", `?view=detail&job=${J}&tab=hitl`);
await shot("job-ledger", `?view=detail&job=${J}&tab=ledger`);
await shot("job-timeline", `?view=detail&job=${J}&tab=timeline`);

console.log(errors.length ? `page errors: ${errors.join(" | ")}` : "no page errors");
await browser.close();
