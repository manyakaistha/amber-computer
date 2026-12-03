// Headless-Chrome evidence driver over raw CDP for Mission Control (#56). No dependencies; uses installed Chrome.
// Usage: node apps/mission_control/scripts/ui_shot.mjs <plan.json>   (CHROME env overrides the browser path)
// plan: { url, outDir, shots: [{ name, width, height, url?, settle?, fullPage?, reducedMotion?, steps? }] }
// per-shot "block": ["*/telemetry*"] blocks requests (partial-failure states). steps: {pointer:"Label"} hit-tested mouse | {key:"Tab"|"k", modifiers?, repeat?} | {text} | {probe:"return ..."} | {click} | {wait:ms}
// Each shot starts from about:blank, so no page state leaks between shots. Writes <name>.png and shots.json (notes + console errors).
// Each shot: fresh navigation to url, viewport set, steps run in order (JS evaluated in page, awaited), then PNG captured.
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const plan = JSON.parse(readFileSync(process.argv[2], "utf8"));
plan.outDir = plan.outDir.replace(/^\/([a-zA-Z])\//, "$1:/"); // Git-Bash /c/... paths would land in C:\c\... otherwise
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9300 + Math.floor(Math.random() * 500);
const profile = mkdtempSync(join(tmpdir(), "amber-shot-"));
const chrome = spawn(CHROME, [`--headless=new`, `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
  "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function target() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error("chrome did not start");
}

const ws = new WebSocket(await target());
await new Promise((r) => ws.addEventListener("open", r, { once: true }));
let id = 0; const pending = new Map(); const events = [];
ws.addEventListener("message", (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { const { res, rej } = pending.get(msg.id); pending.delete(msg.id); msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result); }
  else if (msg.method) events.push(msg);
});
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`step failed: ${expr}\n${JSON.stringify(r.exceptionDetails).slice(0, 400)}`);
  return r.result?.value;
};
await send("Page.enable"); await send("Runtime.enable");
mkdirSync(plan.outDir, { recursive: true });
const report = [];
for (const s of plan.shots) {
  const scale = s.scale ?? 1;
  await send("Emulation.setDeviceMetricsOverride", { width: s.width, height: s.height, deviceScaleFactor: scale, mobile: s.width < 600 });
  if (s.reducedMotion) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  // Optional per-shot request blocking (e.g. ["*/telemetry*"]) to exercise partial-failure states without touching the backend.
  await send("Network.enable"); await send("Network.setBlockedURLs", { urls: s.block ?? [] });
  // Same-URL/hash-only navigations do not reload; start each shot from a blank page so no state (open dialogs) leaks.
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Page.navigate", { url: s.url ?? plan.url });
  await sleep(s.settle ?? 3500);
  const notes = [];
  for (const step of s.steps ?? []) {
    if (typeof step === "object" && step.wait) { await sleep(step.wait); continue; }
    if (typeof step === "object" && step.click) {
      const sel = JSON.stringify(step.selector ?? "button, a, [role=tab], [role=menuitem], summary");
      notes.push(await evaluate(`const want=${JSON.stringify(step.click)}; const els=[...document.querySelectorAll(${sel})].filter(e=>e.offsetParent!==null);
        const el=els.find(e=>(e.getAttribute("aria-label")||"").trim()===want)||els.find(e=>e.textContent.trim()===want)||els.find(e=>e.textContent.trim().startsWith(want));
        if(!el) throw new Error("no clickable "+want+" among "+els.map(e=>e.textContent.trim().slice(0,20)).join("|")); el.click(); return "clicked "+want;`));
      await sleep(step.after ?? 900); continue;
    }
    if (typeof step === "object" && step.pointer) {
      // Real pointer: hit-tested mouse events at the element's center (proves it is visible and on top).
      const sel = JSON.stringify(step.selector ?? "button, a, [role=tab], [role=menuitem], [role=option], summary, [role=row], [role=link]");
      // Re-find, scroll and measure until the element's position is stable (late-loading content shifts layout).
      const measure = () => evaluate(`const want=${JSON.stringify(step.pointer)}; const els=[...document.querySelectorAll(${sel})].filter(e=>e.offsetParent!==null);
        const el=els.find(e=>(e.getAttribute("aria-label")||"").trim()===want)||els.find(e=>e.textContent.trim()===want)||els.find(e=>e.textContent.trim().startsWith(want));
        if(!el) throw new Error("no pointer target "+want); el.scrollIntoView({block:"center", behavior:"instant"}); await new Promise(r=>setTimeout(r,250)); const r=el.getBoundingClientRect();
        const x=r.left+r.width/2, y=r.top+r.height/2; const top=document.elementFromPoint(x,y);
        return {x,y,hit: el===top||el.contains(top), cover: top ? (top.tagName+"."+top.className+" "+(top.textContent||"").trim().slice(0,40)) : "none", count: els.filter(e=>e.textContent.trim()===want).length};`);
      let box = await measure();
      for (let i = 0; i < 6; i++) {
        await sleep(400); const again = await measure();
        const stable = Math.abs(again.x - box.x) < 1 && Math.abs(again.y - box.y) < 1;
        box = again; if (stable && box.hit) break;
      }
      if (!box.hit) throw new Error(`pointer target ${step.pointer} is covered at its center by ${box.cover} (matches ${box.count})`);
      for (const type of ["mouseMoved", "mousePressed", "mouseReleased"])
        await send("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1 });
      notes.push(`pointer ${step.pointer} @${Math.round(box.x)},${Math.round(box.y)}`); await sleep(step.after ?? 900); continue;
    }
    if (typeof step === "object" && step.key) {
      // Real keyboard: e.g. {"key":"Tab"}, {"key":"k","modifiers":2} (2=Ctrl, 4=Meta, 8=Shift), {"key":"Escape"}, {"text":"abc"}.
      const named = { Tab: [9, "Tab"], Enter: [13, "Enter"], Escape: [27, "Escape"], ArrowDown: [40, "ArrowDown"], ArrowUp: [38, "ArrowUp"],
        ArrowLeft: [37, "ArrowLeft"], ArrowRight: [39, "ArrowRight"], " ": [32, "Space"], Backspace: [8, "Backspace"] };
      const [code, codeName] = named[step.key] ?? [step.key.toUpperCase().charCodeAt(0), `Key${step.key.toUpperCase()}`];
      const text = step.key.length === 1 && !(step.modifiers & 6) ? step.key : (step.key === "Enter" ? "\r" : undefined);
      for (let i = 0; i < (step.repeat ?? 1); i++) {
        await send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", key: step.key, code: codeName, windowsVirtualKeyCode: code, modifiers: step.modifiers ?? 0, text });
        await send("Input.dispatchKeyEvent", { type: "keyUp", key: step.key, code: codeName, windowsVirtualKeyCode: code, modifiers: step.modifiers ?? 0 });
        await sleep(120);
      }
      notes.push(`key ${step.modifiers ? step.modifiers + "+" : ""}${step.key}x${step.repeat ?? 1}`); await sleep(step.after ?? 500); continue;
    }
    if (typeof step === "object" && step.text) { await send("Input.insertText", { text: step.text }); notes.push("typed"); await sleep(400); continue; }
    if (typeof step === "object" && step.probe) {
      // Record an observation, e.g. which element has focus: {"probe":"return document.activeElement.textContent"}
      notes.push({ probe: step.label ?? step.probe.slice(0, 40), value: await evaluate(step.probe) }); continue;
    }
    if (typeof step === "object" && step.post) { await fetch(step.post, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(step.body ?? {}) }); await sleep(step.after ?? 4000); notes.push("posted " + step.post); continue; }
    const v = await evaluate(step); if (v !== undefined) notes.push(v);
    await sleep(700);
  }
  let clip;
  if (s.fullPage) {
    const m = await send("Page.getLayoutMetrics");
    clip = { x: 0, y: 0, width: s.width, height: Math.min(Math.ceil(m.cssContentSize.height), 6000), scale: 1 };
  }
  const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: Boolean(clip), ...(clip ? { clip } : {}) });
  const file = join(plan.outDir, `${s.name}.png`);
  writeFileSync(file, Buffer.from(shot.data, "base64"));
  const loc = await evaluate("return location.href");
  report.push({ name: s.name, file, viewport: `${s.width}x${s.height}@${scale}`, url: loc, notes });
}
const errs = events.filter((e) => e.method === "Runtime.exceptionThrown" || (e.method === "Runtime.consoleAPICalled" && e.params.type === "error"))
  .map((e) => JSON.stringify(e.params).slice(0, 300));
writeFileSync(join(plan.outDir, "shots.json"), JSON.stringify({ report, consoleErrors: errs }, null, 2));
console.log(JSON.stringify({ report, consoleErrors: errs.length }, null, 2));
ws.close(); chrome.kill();
process.exit(0);
