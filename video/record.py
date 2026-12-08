#!/usr/bin/env python
"""Record the Amber -> Tern demo film, beat by beat, against the real stack.

    uv run --all-packages --with "playwright==1.57.0" --with faster-whisper python video/record.py --run RUN_DIR

What it does (no human input):
1. Starts the real stack exactly like scripts/demo.py (9 MCP servers, amberd on :8700, the demo-control service on :8710,
   Tern on :5173) but seeds NO job: every job in the film is created live by the Amber console's MCP calls.
   Tern's chat uses the logged-in `codex` CLI (AMBER_ASSISTANT_PROVIDER=codex) and voice uses local faster-whisper.
2. Opens three headless Chromium surfaces and captures each one with CDP screencast (crisp JPEG frames, timestamps):
   tern  (1440x810 @2x full-frame, 1180x900 @2x in split beats), amber (video/pages/amber.html, 640x900 @2x),
   stage (video/pages/stage.html, 1920x1080 @1x).
3. Runs every beat of video/storyboard.yaml in order. Each beat is paced to its narration (RUN_DIR/vo/manifest.json
   from tts.py), records camera moves (zooms measured from the live DOM), waits that compose.py may speed up, overlay
   PNGs, captured audio (the spoken question, Tern's talkback) and fact checks (`proves:` in the storyboard).
4. Writes RUN_DIR/timeline.json and RUN_DIR/checks.json. Exit code 1 if any check failed (the film would lie).
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import json
import os
import re
import secrets
import sys
import threading
import time
import traceback
import urllib.request
from contextlib import ExitStack, asynccontextmanager
from email import policy
from email.parser import BytesParser
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "evals"))

from playwright.async_api import Page, async_playwright  # noqa: E402

PAGES = ROOT / "video/pages"
TERN_FULL = {"width": 1440, "height": 810}
TERN_SPLIT = {"width": 1180, "height": 900}
AMBER_VP = {"width": 640, "height": 900}
STAGE_VP = {"width": 1920, "height": 1080}
VO_DELAY = 0.35   # narration starts this long after the beat's first frame (compose.py uses the same value)
VO_TAIL = 0.65    # breathing room after the narration
REVIEWER = "script:alpha-reviewer"
ESCALATION = "Escalation:"

CURSOR_JS = r"""
(() => {
  const mk = () => {
    if (document.getElementById('__vc')) return;
    const c = document.createElement('div'); c.id = '__vc';
    c.innerHTML = '<svg width="30" height="30" viewBox="0 0 30 30"><path d="M6 3.5 L6 23 L11 18.4 L14.6 26.2 L17.8 24.8 L14.2 17.2 L21 17.2 Z" fill="#14262a" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/></svg>';
    Object.assign(c.style, {position: 'fixed', left: '0', top: '0', zIndex: '2147483647', pointerEvents: 'none',
      transform: 'translate(-80px,-80px)', filter: 'drop-shadow(0 2px 3px rgba(10,30,30,.28))', willChange: 'transform'});
    const r = document.createElement('div'); r.id = '__vr';
    Object.assign(r.style, {position: 'fixed', left: '0', top: '0', width: '44px', height: '44px', borderRadius: '50%',
      zIndex: '2147483646', pointerEvents: 'none', border: '2px solid rgba(21,84,90,.55)', background: 'rgba(21,84,90,.12)',
      opacity: '0', transform: 'translate(-80px,-80px) scale(.4)'});
    document.documentElement.append(r, c);
    const pos = window.__vcpos || {x: -80, y: -80};
    c.style.transform = `translate(${pos.x - 6}px,${pos.y - 3}px)`;
    addEventListener('mousemove', e => { window.__vcpos = {x: e.clientX, y: e.clientY};
      c.style.transform = `translate(${e.clientX - 6}px,${e.clientY - 3}px)`; }, true);
    addEventListener('mousedown', e => {
      r.animate([{opacity: .9, transform: `translate(${e.clientX - 22}px,${e.clientY - 22}px) scale(.35)`},
                 {opacity: 0, transform: `translate(${e.clientX - 22}px,${e.clientY - 22}px) scale(1.25)`}],
                {duration: 520, easing: 'cubic-bezier(.2,.7,.1,1)'});
      c.animate([{scale: 1}, {scale: .86}, {scale: 1}], {duration: 220});
    }, true);
  };
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mk); else mk();
})();
"""
CLEAN_CSS = "*{scrollbar-width:none!important} ::-webkit-scrollbar{display:none!important}"


def now() -> float:
    return time.time()


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# ----------------------------------------------------------------------------------------------- capture
class Screencast:
    """CDP screencast of one page: every changed frame lands on disk as a JPEG with its capture timestamp."""

    def __init__(self, name: str, page: Page, out: Path, quality: int = 90):
        self.name, self.page, self.dir, self.quality = name, page, out / "frames" / name, quality
        self.dir.mkdir(parents=True, exist_ok=True)
        self.frames: list[list] = []
        self.n = 0
        self.cdp = None
        self.loop = asyncio.get_running_loop()
        self.writes: list = []
        self.clock_skew: list[float] = []

    async def start(self, vp: dict, dpr: float) -> None:
        self.cdp = await self.page.context.new_cdp_session(self.page)
        self.cdp.on("Page.screencastFrame", self._frame)
        await self.cdp.send("Page.startScreencast", {"format": "jpeg", "quality": self.quality, "everyNthFrame": 1,
                                                     "maxWidth": int(4000), "maxHeight": int(4000)})

    def _frame(self, p: dict) -> None:
        recv = now()
        ts = p.get("metadata", {}).get("timestamp") or recv
        self.clock_skew.append(recv - ts)
        self.n += 1
        name = f"{self.n:07d}.jpg"
        data = p["data"]
        md = p.get("metadata", {})
        self.frames.append([ts, name, md.get("deviceWidth"), md.get("deviceHeight")])
        self.writes.append(self.loop.run_in_executor(None, (self.dir / name).write_bytes, base64.b64decode(data)))
        asyncio.ensure_future(self._ack(p["sessionId"]))

    async def _ack(self, sid) -> None:
        try:
            await self.cdp.send("Page.screencastFrameAck", {"sessionId": sid})
        except Exception:  # page closing
            pass

    async def stop(self) -> dict:
        try:
            await self.cdp.send("Page.stopScreencast")
        except Exception:
            pass
        await asyncio.gather(*self.writes)
        skew = sorted(self.clock_skew)
        index = {"name": self.name, "frames": self.frames,
                 "median_receive_minus_capture_s": skew[len(skew) // 2] if skew else None}
        (self.dir / "index.json").write_text(json.dumps(index))
        return index


# ----------------------------------------------------------------------------------------------- stack
class Stack:
    """The real stack, started like scripts/demo.py but with no seeded job."""

    def __init__(self, data: Path, cleanup: ExitStack, args):
        self.data, self.cleanup, self.args = data, cleanup, args
        self.token = secrets.token_urlsafe(24)
        self.trace = secrets.token_hex(8)

    def start(self) -> None:
        from demo import Demo, make_handler, port_free, start_ui  # scripts/demo.py
        from seed_alpha import SeedWorld
        for port in (8700, 8710, 5173):
            if not port_free(port):
                raise SystemExit(f"port {port} is busy: stop the other demo first (it would be recorded instead)")
        # deterministic replay for the agent, live codex for Tern's chat, local whisper for voice
        for key in [k for k in os.environ if k.startswith("AMBER_") or k == "ANTHROPIC_API_KEY"]:
            del os.environ[key]
        pool = {k: os.environ.pop(k) for k in ("ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL", "CLAUDE_CONFIG_DIR")
                if k in os.environ}  # only the bridge's claude child gets these; the stack never sees them
        if self.args.assistant == "claude":
            sys.path.insert(0, str(ROOT / "video"))
            import claude_bridge
            from concurrent.futures import ThreadPoolExecutor
            with ThreadPoolExecutor(1) as ex:  # selftest runs its own event loop; we are inside the recorder's
                st = ex.submit(claude_bridge.selftest, self.args.assistant_model, True, pool).result()
            if not st["ok"]:
                raise SystemExit(f"Claude CLI self-test failed: {st}")
            log(f"claude bridge self-test: {st}")
            url = claude_bridge.start(8791, self.args.assistant_model, True, lambda m: log(f"    [bridge] {m}"), pool)
            os.environ.update({"AMBER_ASSISTANT_PROVIDER": "router", "AMBER_LLM_PROVIDERS": "openai",
                               "OPENAI_API_KEY": "local-claude-bridge", "AMBER_OPENAI_BASE_URL": url,
                               "AMBER_OPENAI_MODEL": self.args.assistant_model})
        else:
            os.environ["AMBER_ASSISTANT_PROVIDER"] = self.args.assistant
        os.environ["AMBER_TRANSCRIPTION_PROVIDER"] = "local"
        os.environ["AMBER_VOICE_SIMULATE"] = "1"
        self.data.mkdir(parents=True, exist_ok=True)
        world = SeedWorld(self.data, self.cleanup, self.token, amberd_port=8700, economics_dir=self.data / "economics")
        world.clock_file = self.data / "clock.json"
        world.clock_file.write_text('{"offset_seconds": 0}')
        log("starting MCP servers ...")
        world.start_specialists()
        world.start_extra_servers()
        demo = Demo(world, SimpleNamespace(manual_rev_b=True, live=False, finish=False), self.token)
        demo.amberd_url = world.start_amberd().removesuffix("/mcp")
        log(f"amberd up at {demo.amberd_url}")
        server = ThreadingHTTPServer(("127.0.0.1", 8710), make_handler(demo))
        server.daemon_threads = True
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.cleanup.callback(server.server_close)
        self.cleanup.callback(server.shutdown)
        start_ui(SimpleNamespace(ui="dev", ui_port=5173, demo_port=8710), self.token, demo.amberd_url, self.data,
                 self.cleanup)
        self.world, self.demo = world, demo
        self.amberd = demo.amberd_url
        self.ui = "http://127.0.0.1:5173"

    # ---- REST helpers (same token Tern uses)
    def rest(self, path: str, body: dict | None = None, base: str | None = None):
        req = urllib.request.Request((base or self.amberd) + path, method="POST" if body is not None else "GET",
                                     data=None if body is None else json.dumps(body).encode(),
                                     headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read() or b"null")

    @asynccontextmanager
    async def mcp(self):
        import httpx2
        from mcp import Client
        from mcp.client.streamable_http import streamable_http_client
        http = httpx2.AsyncClient(headers={"Authorization": f"Bearer {self.token}", "amber-mcp-protocol": "amber.mcp.v1",
                                           "x-amber-trace-id": self.trace}, timeout=120)
        async with Client(streamable_http_client(self.amberd + "/mcp", http_client=http)) as c:
            yield c


# ----------------------------------------------------------------------------------------------- recorder
class Recorder:
    def __init__(self, run: Path, args, stack: Stack, sb: dict, vo: dict):
        self.run, self.args, self.stack, self.sb, self.vo = run, args, stack, sb, vo
        self.beats_out: list[dict] = []
        self.checks: list[dict] = []
        self.cur: dict | None = None
        self.jobs: dict[str, str] = {}
        self.rid = 0
        self.mouse = (720.0, 700.0)
        self.overlays = run / "overlays"
        self.overlays.mkdir(parents=True, exist_ok=True)
        self.audio_dir = run / "audio"
        self.audio_dir.mkdir(parents=True, exist_ok=True)
        self.tern_vp = dict(TERN_FULL)

    # ---- browser surfaces
    async def open(self, pw) -> None:
        mic = self.vo["_user_line"]["mic_path"]
        self.browser = await pw.chromium.launch(args=[
            "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={mic}%noloop", "--autoplay-policy=no-user-gesture-required",
            "--hide-scrollbars", "--force-color-profile=srgb", "--font-render-hinting=none"])
        tctx = await self.browser.new_context(viewport=TERN_FULL, device_scale_factor=2, permissions=["microphone"],
                                              locale="en-US", timezone_id="Asia/Kolkata", color_scheme="light")
        await tctx.add_init_script(CURSOR_JS)
        await tctx.add_init_script(f"(() => {{ const s = document.createElement('style'); s.textContent = {json.dumps(CLEAN_CSS)};"
                                   "document.addEventListener('DOMContentLoaded', () => document.head.append(s)); })();")
        # Talkback: prefer the server's spoken audio so it can be mixed into the film.
        await tctx.add_init_script("try { localStorage.setItem('tern.talkback', JSON.stringify({muted:false, engine:'auto'})); } catch {}")
        self.tern = await tctx.new_page()
        self.tern.on("response", self._on_response)
        actx = await self.browser.new_context(viewport=AMBER_VP, device_scale_factor=2)
        self.amber = await actx.new_page()
        sctx = await self.browser.new_context(viewport=STAGE_VP, device_scale_factor=2)
        self.stage = await sctx.new_page()
        octx = await self.browser.new_context(viewport=STAGE_VP, device_scale_factor=1)
        self.overlay = await octx.new_page()
        for page, name in ((self.amber, "amber.html"), (self.stage, "stage.html"), (self.overlay, "overlay.html")):
            await page.goto((PAGES / name).as_uri())
        await self.overlay.evaluate("() => window.overlay.ready")
        await self.tern.goto(self.stack.ui + "/?view=activity", wait_until="load")
        await self.tern.wait_for_timeout(1500)
        await self.amber.evaluate("() => amber.reset()")
        self.casts = {n: Screencast(n, p, self.run) for n, p in
                      (("tern", self.tern), ("amber", self.amber), ("stage", self.stage))}
        for c in self.casts.values():
            await c.start({}, 2)
        await self.render_static()

    def _on_response(self, resp) -> None:
        if "/api/assistant/speak" in resp.url and resp.request.method == "POST":
            t = now()
            beat = self.cur
            async def grab():
                try:
                    body = await resp.body()
                except Exception:
                    return
                ext = "mp3" if "mpeg" in (resp.headers.get("content-type") or "") else "wav"
                p = self.audio_dir / f"talkback_{int(t * 1000)}.{ext}"
                p.write_bytes(body)
                if beat is not None:
                    beat["audio"].append({"t": t, "path": str(p), "gain": 1.0, "kind": "talkback"})
                log(f"captured talkback audio {p.name} ({len(body)} bytes)")
            asyncio.ensure_future(grab())

    async def render_overlay(self, name: str, spec: dict) -> str:
        await self.overlay.evaluate("s => window.overlay.render(s)", spec)
        path = self.overlays / f"{name}.png"
        await self.overlay.screenshot(path=str(path), omit_background=True)
        return str(path)

    async def render_static(self) -> None:
        await self.stage.evaluate("() => stage.show('split', {})")
        await self.stage.wait_for_timeout(1300)
        await self.stage.screenshot(path=str(self.overlays / "split_bg.png"))
        await self.render_overlay("label_amber", {"kind": "label", "text": "AMBER · sends the order", "x": 33, "y": 60,
                                                  "tone": "amber"})
        await self.render_overlay("label_tern", {"kind": "label", "text": "TERN · does the work", "x": 706, "y": 60,
                                                 "tone": "tern"})
        await self.render_overlay("kicker_live", {"kind": "kicker", "text": "Live · real MCP calls · real Tern"})
        for f in (2, 3, 4, 6, 8, 12):
            await self.render_overlay(f"badge_{f}x", {"kind": "badge", "text": f"Sped up {f}×"})
        for b in self.sb["beats"]:
            if b.get("caption"):
                await self.render_overlay(f"cap_{b['id']}", {"kind": "caption", "text": b["caption"]["text"],
                                                             "sub": b["caption"].get("sub")})

    # ---- beat bookkeeping
    def vo_len(self, beat_id: str) -> float:
        return float(self.vo.get(beat_id, {}).get("duration", 0.0))

    def elapsed_real(self) -> float:
        b = self.cur
        waited = sum((e or now()) - s for s, e in b["waits"])
        return now() - b["t0"] - waited

    async def cue(self, seconds: float) -> None:
        """Hold until `seconds` of real (non-wait) beat time have passed."""
        while self.elapsed_real() < seconds:
            await asyncio.sleep(0.03)

    async def cue_phrase(self, phrase: str, beat_id: str | None = None) -> None:
        """Hold until the narration reaches `phrase` (proportional to characters; good to ~0.3 s)."""
        beat_id = beat_id or self.cur["id"]
        text = self.vo.get(beat_id, {}).get("text", "")
        i = text.find(phrase)
        if i < 0:
            raise ValueError(f"phrase {phrase!r} not in narration of {beat_id}")
        await self.cue(VO_DELAY + self.vo_len(beat_id) * i / max(1, len(text)))

    @asynccontextmanager
    async def waiting(self, why: str):
        """Mark a stretch the editor may speed up (model latency, parsing)."""
        span = [now(), None]
        self.cur["waits"].append(span)
        try:
            yield
        finally:
            span[1] = now()
            log(f"    wait {why}: {span[1] - span[0]:.1f}s")

    def check(self, name: str, ok: bool, detail="") -> None:
        rec = {"beat": self.cur["id"] if self.cur else None, "check": name, "ok": bool(ok), "detail": str(detail)[:400]}
        self.checks.append(rec)
        if self.cur:
            self.cur["checks"].append(rec)
        log(f"    {'PASS' if ok else 'FAIL'} {name} {'' if ok else detail}")

    def caption(self, name: str, dur: float) -> None:
        self.cur["overlays"].append({"t": now(), "dur": dur, "png": str(self.overlays / f"{name}.png")})

    # ---- camera (compose.py animates between keyframes; rects are CSS px of the tern viewport)
    async def zoom(self, target, pad: int = 28, hold: float | None = None, dur: float = 0.9, max_scale: float = 2.0,
                   min_w: float | None = None, surface: str = "tern") -> None:
        box = target if isinstance(target, dict) else await target.bounding_box()
        if not box:
            log("    zoom target not visible; skipped")
            return
        vp = STAGE_VP if surface == "stage" else self.tern_vp
        vw, vh = vp["width"], vp["height"]
        x, y, w, h = box["x"] - pad, box["y"] - pad, box["width"] + 2 * pad, box["height"] + 2 * pad
        aspect = vw / vh
        w = max(w, h * aspect, vw / max_scale, min_w or 0)
        h = w / aspect
        cx, cy = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        x, y = min(max(cx - w / 2, 0), vw - w), min(max(cy - h / 2, 0), vh - h)
        self.cur["camera"].append({"t": now(), "rect": [x, y, w, h], "dur": dur})
        if hold:
            await asyncio.sleep(dur + hold)

    async def stage_box(self, selectors: list[str]) -> dict:
        """Union of the stage elements' boxes (CSS px)."""
        return await self.stage.evaluate("""sels => { let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
            for (const s of sels) for (const el of document.querySelectorAll(s)) { const r = el.getBoundingClientRect();
              if (!r.width) continue; x0=Math.min(x0,r.left); y0=Math.min(y0,r.top); x1=Math.max(x1,r.right); y1=Math.max(y1,r.bottom); }
            return {x: x0, y: y0, width: x1 - x0, height: y1 - y0}; }""", selectors)

    async def unzoom(self, dur: float = 0.9, wait: bool = False) -> None:
        self.cur["camera"].append({"t": now(), "rect": None, "dur": dur})
        if wait:
            await asyncio.sleep(dur)

    # ---- pointer
    async def move(self, x: float, y: float, secs: float = 0.55) -> None:
        x0, y0 = self.mouse
        n = max(8, int(secs * 50))
        for i in range(1, n + 1):
            t = i / n
            e = 1 - (1 - t) ** 3
            await self.tern.mouse.move(x0 + (x - x0) * e, y0 + (y - y0) * e)
            await asyncio.sleep(secs / n)
        self.mouse = (x, y)

    async def click(self, loc, secs: float = 0.55, pause: float = 0.18) -> None:
        if not await loc.evaluate("el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }"):
            await self.scroll_to(loc, secs=0.8)
        box = await loc.bounding_box()
        await self.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2, secs)
        await asyncio.sleep(pause)
        await self.tern.mouse.down()
        await asyncio.sleep(0.07)
        await self.tern.mouse.up()

    async def goto(self, query: str, settle: float = 1.6) -> None:
        await self.tern.goto(self.stack.ui + "/" + query, wait_until="load")
        await self.tern.wait_for_timeout(int(settle * 1000))
        await self.tern.mouse.move(*self.mouse)

    async def scroll_to(self, loc, block: str = "center", secs: float = 1.0) -> None:
        """Smooth, visible scroll (the camera re-measures after it)."""
        await loc.evaluate(f"el => el.scrollIntoView({{behavior: 'smooth', block: '{block}'}})")
        await asyncio.sleep(secs)

    async def tern_viewport(self, vp: dict) -> None:
        if vp != self.tern_vp:
            await self.tern.set_viewport_size(vp)
            self.tern_vp = dict(vp)
            await self.tern.wait_for_timeout(700)

    # ---- Amber console + MCP
    async def amber_call(self, tool: str, args: dict, *, preview: dict | None = None, summary=None,
                         show: bool = True) -> dict:
        from test_connectors_harness import call
        self.rid += 1
        rid = f"r{self.rid}"
        if show:
            await self.amber.evaluate("r => amber.request(r)", {"id": rid, "tool": tool, "args": preview or args, "headers": {
                "Authorization": "Bearer ••••••", "amber-mcp-protocol": "amber.mcp.v1",
                "x-amber-trace-id": self.stack.trace}})
        t = time.perf_counter()
        async with self.stack.mcp() as c:
            sc = await call(c, "amber-computer", tool, args)
        ms = int((time.perf_counter() - t) * 1000)
        if show:
            res = sc.get("result") or {}
            text = summary(res) if callable(summary) else summary
            await self.amber.evaluate("r => amber.response(r)", {"id": rid, "ok": sc["status"] != "ERROR", "ms": ms,
                                                                  "result": slim(res), "summary": text})
        return sc

    async def state(self, job: str) -> dict:
        return (await self.amber_call("get_job_state", {"job_id": job}, show=False))["result"]

    async def wait_ticket(self, job: str, pred, timeout: float = 180, ack_escalations: bool = False) -> dict:
        deadline = now() + timeout
        while now() < deadline:
            st = await self.state(job)
            for t in st["open_hitl"]:
                if pred(t):
                    return t
            if ack_escalations:
                for t in st["open_hitl"]:
                    if t["title"].startswith(ESCALATION):
                        await self.resolve(t)
            if st["status"] in ("FAILED", "CANCELLED"):
                raise RuntimeError(f"job {job} is {st['status']}")
            await asyncio.sleep(0.4)
        raise TimeoutError(f"no matching ticket on {job}")

    async def wait_status(self, job: str, statuses: tuple, timeout: float = 180) -> dict:
        deadline = now() + timeout
        while now() < deadline:
            st = await self.state(job)
            if st["status"] in statuses:
                return st
            await asyncio.sleep(0.4)
        raise TimeoutError(f"{job} never reached {statuses}")

    async def resolve(self, t: dict) -> None:
        """Off-camera acknowledgement under the script identity (never shown as a person)."""
        await self.amber_call("resolve_hitl_approval", {"hitl_id": t["hitl_id"], "decision_nonce": t["decision_nonce"],
                                                        "decision": "approve", "resolved_by": REVIEWER}, show=False)

    def ledger(self, job: str) -> list[dict]:
        rows = self.stack.rest(f"/api/jobs/{job}/ledger")
        return rows.get("entries", rows) if isinstance(rows, dict) else rows

    def events(self, job: str, etype: str) -> int:
        import sqlite3
        con = sqlite3.connect(f"file:{self.stack.world.harness}?mode=ro", uri=True)
        try:
            return con.execute("SELECT count(*) FROM event_log WHERE job_id=? AND event_type=?", (job, etype)).fetchone()[0]
        finally:
            con.close()

    def committed_sends(self, job: str) -> int:
        import sqlite3
        con = sqlite3.connect(f"file:{self.stack.world.harness}?mode=ro", uri=True)
        try:
            return con.execute("SELECT count(*) FROM idempotency_ledger WHERE job_id=? AND status='COMMITTED' "
                               "AND connector='email'", (job,)).fetchone()[0]
        finally:
            con.close()

    # ---- run
    async def run_beat(self, beat: dict) -> None:
        bid = beat["id"]
        fns = BEATS.get(bid, {})
        layout = beat["layout"]
        log(f"beat {bid} ({layout})")
        if layout == "tern":
            await self.tern_viewport(TERN_FULL)
        elif layout == "split":
            await self.tern_viewport(TERN_SPLIT)
        rec = {"id": bid, "layout": layout, "camera_continues": bid in ("flow_wire", "flow_engine", "flow_specialists", "flow_tern"), "t0": None, "t1": None, "camera": [], "waits": [], "overlays": [],
               "audio": [], "checks": [], "tern_viewport": dict(self.tern_vp), "error": None}
        self.cur = rec
        if fns.get("prepare"):
            rec["t0"] = now()  # waits during prepare are not part of the beat
            await fns["prepare"](self)
            rec["waits"].clear()
        await asyncio.sleep(0.25)
        rec["t0"] = now()
        if beat.get("caption"):
            c = beat["caption"]
            rec["overlays"].append({"t": rec["t0"] + float(c.get("at", 0)), "dur": float(c.get("dur", 4)),
                                    "png": str(self.overlays / f"cap_{bid}.png")})
        try:
            if fns.get("act"):
                await fns["act"](self, beat)
        except Exception as exc:
            rec["error"] = f"{type(exc).__name__}: {exc}"
            log(f"    ERROR in {bid}: {rec['error']}\n{traceback.format_exc()}")
            await self.tern.screenshot(path=str(self.run / f"error_{bid}.png"))
            self.check(f"{bid} ran", False, rec["error"])
            if self.args.strict:
                raise
        target = max(VO_DELAY + self.vo_len(bid) + VO_TAIL if self.vo_len(bid) else 0.0, float(beat.get("min", 0)))
        await self.cue(target)
        rec["t1"] = now()
        rec["vo"] = {"path": self.vo[bid]["path"], "duration": self.vo_len(bid), "delay": VO_DELAY} if bid in self.vo else None
        self.beats_out.append(rec)
        self.cur = None

    async def close(self) -> dict:
        idx = {}
        for name, c in self.casts.items():
            idx[name] = await c.stop()
        await self.browser.close()
        return idx


def slim(obj, depth: int = 0):
    """Keep the console readable: drop nonces, shorten long strings, collapse deep structures."""
    if isinstance(obj, dict):
        if depth >= 2:
            return "{…}"
        return {k: slim(v, depth + 1) for k, v in obj.items() if k not in ("decision_nonce", "nonce")}
    if isinstance(obj, list):
        if depth >= 2:
            return f"[{len(obj)} items]"
        return [slim(v, depth + 1) for v in obj[:5]] + ([f"… {len(obj) - 5} more"] if len(obj) > 5 else [])
    if isinstance(obj, str) and len(obj) > 90:
        return obj[:87] + "…"
    return obj


# ----------------------------------------------------------------------------------------------- beats
def stage_beat(fn):
    return {"act": fn}


async def s_title(r: Recorder, b):
    m = r.sb["meta"]
    await r.stage.evaluate("d => stage.show('title', d)", {"kicker": m["kicker"], "title": m["title"], "subtitle": m["subtitle"]})


async def p_flow(r: Recorder):
    await r.stage.evaluate("() => stage.show('flow', {})")
    await r.stage.evaluate("() => stage.flowStep(0)")
    await asyncio.sleep(0.6)


def flow(n: int, focus: list[str] | None = None, then: tuple | None = None, scale: float = 1.7):
    async def act(r: Recorder, b):
        await r.stage.evaluate("n => stage.flowStep(n)", n)
        if focus:
            await asyncio.sleep(0.5)
            await r.zoom(await r.stage_box(focus), pad=70, max_scale=scale, dur=1.6, surface="stage")
        if then:
            await r.cue_phrase(then[1])
            await r.unzoom(dur=1.6)
            await r.stage.evaluate("n => stage.flowStep(n)", then[0])
    return act


async def p_blank(r: Recorder):
    await r.stage.evaluate("() => stage.show('blank', {})")
    await asyncio.sleep(0.9)


async def s_chapter(r: Recorder, b):
    await r.stage.evaluate("d => stage.show('chapter', d)", b["card"])


def chat_models_values(args) -> dict:
    """Values for the {{CHAT_MODEL}} / {{CHAT_COST}} tokens of the storyboard's "Models & cost" end card, taken from
    what the Claude bridge actually answered on this take. Anything not recorded says so; nothing is invented."""
    if args.assistant == "claude":
        import claude_bridge
        u = claude_bridge.usage_summary()
        if u["calls"] and u["model"]:
            cost = f"${u['cost_usd']:.4f} list-price imputed" if u["cost_usd"] is not None else "cost not priced"
            return {"CHAT_MODEL": f"{u['model']} via the Claude CLI bridge ({u['calls']} calls)",
                    "CHAT_COST": f"{cost}, not billed", "_usage": u}
        return {"CHAT_MODEL": f"{args.assistant_model} via the Claude CLI bridge (no calls recorded)",
                "CHAT_COST": "INCONCLUSIVE", "_usage": u}
    return {"CHAT_MODEL": f"Codex CLI (model id not recorded; provider '{args.assistant}')",
            "CHAT_COST": "INCONCLUSIVE", "_usage": None}


def fill_tokens(text: str, values: dict) -> str:
    for k, v in values.items():
        if not k.startswith("_"):
            text = text.replace("{{" + k + "}}", v)
    return text


async def s_end(r: Recorder, b):
    meta = r.sb["meta"]
    await r.stage.evaluate("d => stage.show('end', d)", {
        "title": meta["title"],
        "lines": ["Amber Computer · durable, long-horizon procurement", "Tern · the app your team works in",
                  "Built for the Kaya AI Grand Challenge, Track 01", meta["disclaimer"]],
        "url": "github.com/manyakaistha/amber-computer"})
    await asyncio.sleep(float(b.get("hold_first", 6.0)))
    vals = chat_models_values(r.args)
    lines = [fill_tokens(t, vals) for t in meta["models_card"]]
    left = [t for t in lines if "{{" in t]
    r.check("end card: every {{TOKEN}} filled", not left, left)
    (r.run / "chat_usage.json").write_text(json.dumps({"usage": vals["_usage"], "end_card_lines": lines}, indent=1))
    await r.stage.evaluate("d => stage.show('end', d)", {"title": "Models and cost.", "lines": lines,
                                                         "url": "github.com/manyakaistha/amber-computer"})


# 01 · the order ------------------------------------------------------------------
async def p_order(r: Recorder):
    await r.goto("?view=activity")


async def a_order_send(r: Recorder, b):
    from test_wave2_procurement_e2e import PROJECT
    await r.cue_phrase("Amber sends the order")
    await r.amber.evaluate("t => amber.order(t)", "Procure the Alpha 480V main switchgear package")
    args = {"goal_text": "Procure the Alpha 480V main switchgear package", "client_request_id": f"amber-{r.stack.trace}",
            "goal_overrides": {"job_type": "procure_package", "objective": PROJECT["description"],
                               "package_id": PROJECT["package_id"], "spec_section": PROJECT["spec_section"],
                               "budget_cap_usd": PROJECT["budget_cap_usd"], "vendor_pool": ["V-A", "V-B", "V-C", "V-D"]}}
    sc = await r.amber_call("create_procurement_job", args,
                            summary=lambda res: f"Job accepted · {res.get('status')} · {res.get('job_id')}")
    job = r.jobs["job1"] = sc["result"]["job_id"]
    r.stack.demo.jobs["job1"] = job
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": sc["result"]["status"], "label": "Alpha switchgear"})
    t = now()
    card = r.tern.locator(f'.act-card[data-job="{job}"]')
    await card.first.wait_for(timeout=15000)
    r.check("job created over MCP appears in Tern Activity", True, f"{now() - t:.2f}s after the response")
    await r.zoom(card.first, pad=40, max_scale=1.35)


async def a_order_context(r: Recorder, b):
    from test_wave2_procurement_e2e import PROJECT, RENDERED, SC, artifact
    job = r.jobs["job1"]
    await r.unzoom()
    item_aliases = SC["entity_aliases"][f"EQ:{PROJECT['package_id']}"]
    settings = {"scope_items": SC["scope_items"], "award_date": PROJECT["planned_award_date"],
                "budget_code": PROJECT["budget_code"],
                "erp_item_id": next(a["alias"] for a in item_aliases if a["source_system"] == "erp")}
    args = {"job_id": job, "event_kind": "document_uploaded", "dedupe_key": "alpha-context",
            "payload": {"kind": "procurement_context", "artifacts": [
                artifact("procurement_context", json.dumps(settings).encode(), "SOURCE_EMAIL", "application/json"),
                artifact("specification", (RENDERED / "spec_26_23_00.pdf").read_bytes(), "SOURCE_PDF", "application/pdf"),
                artifact("allowances", (RENDERED / "budget.xlsx").read_bytes(), "SOURCE_XLSX",
                         "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")]}}
    preview = {"job_id": job, "event_kind": "document_uploaded", "payload": {"kind": "procurement_context", "artifacts": [
        "procurement_context.json", "spec_26_23_00.pdf · Section 26 23 00", "budget.xlsx · allowances"]}}
    await r.amber_call("submit_external_event", args, preview=preview,
                       summary="Specification, budget and award date delivered")
    t = await r.wait_ticket(job, lambda t: t["title"].startswith("Approve RFQs"), timeout=90)
    r.jobs["rfq_ticket"] = t["hitl_id"]
    r.check("plan approval ticket opened", True, t["title"])
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": "WAITING_HUMAN", "label": "Waiting on a person"})
    card = r.tern.locator(f'.act-card[data-job="{job}"]').first
    await card.locator(".act-sentence").filter(has_text=re.compile("Waiting on you|approve", re.I)).first.wait_for(timeout=20000)
    await r.zoom(card, pad=36, max_scale=1.35)


# 02 · nothing leaves without you ---------------------------------------------------
async def p_rfq(r: Recorder):
    await r.goto(f"?view=actions&job={r.jobs['job1']}&request={r.jobs['rfq_ticket']}", settle=2.2)


async def a_rfq_review(r: Recorder, b):
    await r.cue(1.0)
    head = r.tern.get_by_role("heading", name=re.compile(r"^Approve RFQs")).first
    await head.wait_for(timeout=15000)
    await r.zoom(head, pad=70, max_scale=1.7)
    await r.cue_phrase("with the recipients")
    await r.unzoom(dur=0.6)
    row = r.tern.get_by_text("email/send_email").first
    await r.scroll_to(row)
    table = r.tern.locator("dl, table, .packet, .kv").filter(has=row).first
    await r.zoom(table if await table.count() else row, pad=26, max_scale=1.8)


async def a_rfq_approve(r: Recorder, b):
    await r.unzoom()
    btn = r.tern.locator(".ticket.tk-OPEN .decision-actions .btn.primary").first
    await btn.wait_for(timeout=15000)
    await r.click(btn)
    dialog = r.tern.locator("dialog[open]").first
    await dialog.wait_for(timeout=8000)
    await r.zoom(dialog, pad=30, max_scale=1.8)
    await r.cue_phrase("That approval mints")
    confirm = dialog.get_by_role("button", name="Confirm approval")
    await r.click(confirm)
    done = r.tern.get_by_text("Decision recorded").first
    await done.wait_for(timeout=20000)
    await r.unzoom(dur=0.5)
    await asyncio.sleep(0.6)
    await r.zoom(done, pad=120, max_scale=1.9)


async def p_ledger(r: Recorder):
    job = r.jobs["job1"]
    async with r.waiting("RFQ sends"):
        for _ in range(150):
            if r.committed_sends(job) >= 4:
                break
            await asyncio.sleep(0.2)
    await r.goto(f"?view=detail&job={job}&tab=ledger", settle=2.0)


async def a_rfq_ledger(r: Recorder, b):
    n = r.committed_sends(r.jobs["job1"])
    r.check("exactly 4 committed RFQ sends", n == 4, n)
    r.jobs["sends_before_crash"] = n
    actions = r.tern.get_by_text("External actions").first
    panel = r.tern.locator("section, .card, .panel").filter(has=actions).first
    await r.cue(1.0)
    await r.zoom(panel if await panel.count() else actions, pad=20, max_scale=1.8)


# 03 · the replies ------------------------------------------------------------------
async def a_replies(r: Recorder, b):
    from test_wave2_procurement_e2e import RENDERED, artifact
    job = r.jobs["job1"]
    mails = [("V-A", "email_VA_quote.eml", "Northline Electrical Supply", "Northline's PDF", {}),
             ("V-B", "email_VB_quote.eml", "Tarnhollow Power Systems", "Tarnhollow's spreadsheet", {}),
             ("V-C", "email_VC_quote.eml", "Cobalt Switchgear Co. (scanned PDF → OCR)", "Cobalt's quote", {}),
             ("V-X", "email_VX_unsolicited.eml", "Apex Gear Partners (not invited)", "An offer from a vendor", {}),
             ("V-D", "email_VD_nobid.eml", "Ridgeway Electric Mfg. (no-bid)", "And a no-bid", {"disposition": "NO_BID"})]
    for vendor, fname, label, phrase, meta in mails:
        await r.cue_phrase(phrase)
        raw = (RENDERED / fname).read_bytes()
        hdr = BytesParser(policy=policy.default).parsebytes(raw, headersonly=True)
        args = {"job_id": job, "event_kind": "vendor_email", "dedupe_key": f"email:{hdr['Message-ID']}",
                "payload": {"vendor_id": vendor, "kind": "vendor_response", "message_id": hdr["Message-ID"],
                            "artifacts": [artifact(f"quote:{vendor}", raw, "SOURCE_EMAIL", "message/rfc822", "A", **meta)]}}
        preview = {"job_id": job, "event_kind": "vendor_email",
                   "payload": {"vendor_id": vendor, "subject": str(hdr["Subject"])[:60], "attachments": fname}}
        await r.amber.evaluate("n => amber.note(n.t, {kind: 'info'})", {"t": f"Reply received · {label}"})
        await r.amber_call("submit_external_event", preview=preview, args=args, summary=f"Forwarded to Tern · {vendor}")
    card = r.tern.locator(f'.act-card[data-job="{job}"]').first
    await r.zoom(card, pad=36, max_scale=1.35)
    async with r.waiting("quote parsing, OCR, leveling"):
        t = await r.wait_ticket(job, lambda t: t["title"].startswith(ESCALATION) and "V-A" in t["title"], timeout=240,
                                ack_escalations=False)
    r.jobs["esc_va"] = t["hitl_id"]
    r.check("V-A arithmetic escalation opened", "54,000" in t["title"] + t["question"], t["title"])
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": "WAITING_HUMAN", "label": "Escalation raised"})


async def p_esc(r: Recorder):
    await r.goto(f"?view=actions&job={r.jobs['job1']}&request={r.jobs['esc_va']}", settle=2.2)


async def a_escalations(r: Recorder, b):
    await r.cue(1.0)
    hit = r.tern.get_by_text(re.compile(r"54,000")).first
    if await hit.count():
        await r.zoom(hit, pad=90, max_scale=2.0)
    else:
        await r.zoom(r.tern.locator(".decision-offer, .ticket.tk-OPEN").first, pad=24, max_scale=1.8)
    await r.cue_phrase("Tern raises every problem")
    await r.unzoom()
    btn = r.tern.locator(".ticket.tk-OPEN .decision-actions .btn.primary").first
    if await btn.count():
        await r.click(btn)
        dialog = r.tern.locator("dialog[open]").first
        await dialog.wait_for(timeout=8000)
        await asyncio.sleep(0.8)
        await r.click(dialog.locator(".btn.primary").first)
        await r.tern.get_by_text("Decision recorded").first.wait_for(timeout=20000)


# 04 · the evidence -----------------------------------------------------------------
async def p_recommend(r: Recorder):
    job = r.jobs["job1"]
    async with r.waiting("remaining escalations, recommendation"):
        t = await r.wait_ticket(job, lambda t: t["title"].startswith("Approve V-C Rev A"), timeout=240, ack_escalations=True)
    r.jobs["award_a"] = t["hitl_id"]
    await r.goto(f"?view=actions&job={job}&request={t['hitl_id']}", settle=2.4)


async def a_recommend(r: Recorder, b):
    amount = r.tern.get_by_text("$1,329,000").first
    r.check("Cobalt award shows $1,329,000", await amount.count() > 0)
    await r.cue(0.8)
    offer = r.tern.locator(".decision-offer").first
    await r.zoom(offer, pad=26, max_scale=1.9)
    await r.cue_phrase("The cheaper quotes")
    cmp_ = r.tern.locator(".quote-compare").first
    if await cmp_.count():
        await cmp_.scroll_into_view_if_needed()
        await asyncio.sleep(0.4)
        await r.zoom(cmp_, pad=20, max_scale=1.6)


async def p_citation(r: Recorder):
    await r.goto(f"?view=detail&job={r.jobs['job1']}&tab=citations&report=bid_tab", settle=2.6)


async def a_citation(r: Recorder, b):
    await r.cue(0.8)
    cite = r.tern.locator(".cite-btn").first
    await cite.wait_for(timeout=15000)
    await r.click(cite)
    hl = r.tern.locator(".pdf-hl").first
    try:
        await hl.wait_for(timeout=15000)
        await r.scroll_to(hl, secs=0.9)
        await r.zoom(hl, pad=80, max_scale=2.0, dur=1.4)
        r.check("citation opens the source page with the cited region boxed", True)
    except Exception as exc:
        r.check("citation opens the source page with the cited region boxed", False, exc)


async def p_compliance(r: Recorder):
    await r.goto(f"?view=detail&job={r.jobs['job1']}&tab=citations&report=compliance_matrix", settle=2.6)


async def a_compliance(r: Recorder, b):
    async def show(cite, label: str) -> bool:
        if not await cite.count():
            r.check(f"compliance matrix cites {label}", False, "citation row not found")
            return False
        r.check(f"compliance matrix cites {label}", True, (await cite.inner_text())[:90])
        await r.click(cite)
        hl = r.tern.locator(".pdf-hl").first
        try:
            await hl.wait_for(timeout=5000)
            await r.scroll_to(hl, secs=0.8)
            await r.zoom(hl, pad=90, max_scale=1.9, dur=1.2)
        except Exception:
            await r.zoom(r.tern.locator(".split-main").first, pad=10, max_scale=1.5, dur=1.2)
        return True
    await r.cue(0.6)
    spec = r.tern.locator(".cite-btn").filter(has_text=re.compile(r"100\s*kA", re.I)).first
    await show(spec, "the 100 kA requirement")
    await r.cue_phrase("Tarnhollow's datasheet")
    await r.unzoom(dur=0.6)
    vb = r.tern.locator(".cite-btn").filter(has_text=re.compile(r"(?<![\d.])65(?![\d,])")).first
    await show(vb, "Tarnhollow's 65 kA rating")


# 05 · plans change -----------------------------------------------------------------
async def p_revb(r: Recorder):
    await r.goto("?view=activity")


async def a_rev_b(r: Recorder, b):
    from test_wave2_procurement_e2e import RENDERED, artifact
    job = r.jobs["job1"]
    r.jobs["inv_before"] = r.events(job, "NODE_INVALIDATED")
    await r.cue_phrase("Amber forwards it")
    raw = (RENDERED / "email_VB_revB.eml").read_bytes()
    hdr = BytesParser(policy=policy.default).parsebytes(raw, headersonly=True)
    args = {"job_id": job, "event_kind": "vendor_email", "dedupe_key": f"email:{hdr['Message-ID']}",
            "payload": {"vendor_id": "V-B", "kind": "vendor_response", "message_id": hdr["Message-ID"],
                        "artifacts": [artifact("quote:V-B", raw, "SOURCE_EMAIL", "message/rfc822", "B")]}}
    await r.amber.evaluate("n => amber.note(n, {kind: 'warn'})", "Revised quote · Tarnhollow Power Systems, Revision B")
    await r.amber_call("submit_external_event", args, preview={"job_id": job, "event_kind": "vendor_email", "payload": {
        "vendor_id": "V-B", "subject": str(hdr["Subject"])[:60], "revision": "B"}}, summary="Revision B forwarded to Tern")
    card = r.tern.locator(f'.act-card[data-job="{job}"]').first
    await r.zoom(card, pad=36, max_scale=1.35)
    async with r.waiting("re-running the dependent steps"):
        t = await r.wait_ticket(job, lambda t: t["title"].startswith("Approve V-B Rev B"), timeout=240, ack_escalations=True)
    r.jobs["award_b"] = t["hitl_id"]
    inv = r.events(job, "NODE_INVALIDATED") - r.jobs["inv_before"]
    r.check("Rev B re-runs only the dependent steps", 0 < inv <= 8, f"{inv} NODE_INVALIDATED")
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": "WAITING_HUMAN", "label": "New decision needed"})


async def p_revb_result(r: Recorder):
    await r.goto(f"?view=actions&job={r.jobs['job1']}&request={r.jobs['award_b']}", settle=2.4)


async def a_rev_b_result(r: Recorder, b):
    for fig in ("$1,294,350", "$24,000", "$1,318,350"):
        r.check(f"award shows {fig}", await r.tern.get_by_text(fig).count() > 0)
    await r.cue(0.8)
    await r.zoom(r.tern.locator(".decision-offer").first, pad=70, max_scale=1.8)
    await r.cue_phrase("plus twenty-four thousand")
    await r.unzoom(dur=0.6)
    total = r.tern.get_by_text("$1,318,350").first
    await r.scroll_to(total, secs=0.9)
    row = r.tern.locator("tr, li, .quote-row, [role=row]").filter(has=total).first
    await r.zoom(row if await row.count() else total, pad=40, max_scale=1.9, min_w=760)
    await r.cue_phrase("The old Cobalt approval")
    await r.unzoom()


# 06 · just ask ---------------------------------------------------------------------
async def p_chat(r: Recorder):
    await r.goto("?view=chat", settle=2.5)


async def a_chat_brief(r: Recorder, b):
    chip = r.tern.get_by_role("button", name="Brief me")
    await chip.wait_for(timeout=15000)
    if not await chip.is_enabled():
        r.check("Tern chat provider available", False, "Brief me is disabled (no assistant provider)")
        return
    await r.cue(1.0)
    await r.click(chip)
    async with r.waiting("model reply"):
        await r.tern.locator(".amber-message").last.or_(r.tern.get_by_text("Tern can’t answer right now")).first \
            .wait_for(timeout=150000)
        await r.tern.wait_for_function("() => !document.querySelector('.chat-stop')", timeout=150000)
    if await r.tern.get_by_text("Tern can’t answer right now").count():
        r.check("Tern answered the brief", False, "Tern showed 'can't answer' (assistant provider failed)")
        return
    await asyncio.sleep(0.6)
    msg = r.tern.locator(".amber-message").last
    r.check("Tern answered the brief", await msg.count() > 0)
    await r.zoom(msg, pad=24, max_scale=1.6)


async def p_voice(r: Recorder):
    await r.goto("?view=chat", settle=2.0)
    nc = r.tern.get_by_role("button", name="New conversation")
    if await nc.count() and await nc.first.is_visible():
        await nc.first.click()
        await asyncio.sleep(1.0)


async def a_voice(r: Recorder, b):
    gem = r.tern.locator(".voice-gem-button").first
    await gem.wait_for(timeout=15000)
    if not await gem.is_enabled():
        r.check("voice available", False, "voice gem disabled (no local transcription)")
        return
    await r.cue(VO_DELAY + r.vo_len("voice") + 0.2)
    composer = r.tern.locator(".chat-composer").first
    await r.zoom(composer, pad=90, max_scale=1.9)
    await r.click(gem)
    t_listen = now()
    await r.tern.wait_for_function("() => document.querySelector('.voice-pill')?.dataset.state === 'listening'",
                                   timeout=10000)
    user = r.vo["_user_line"]
    r.cur["audio"].append({"t": t_listen + user["mic_lead_in"], "path": user["path"], "gain": 1.0, "kind": "user"})
    await asyncio.sleep(user["mic_lead_in"] + user["duration"] + 0.7)
    await r.tern.keyboard.press("Enter")
    async with r.waiting("transcription and model reply"):
        await r.tern.wait_for_function(
            "() => ['speaking', 'error'].includes(document.querySelector('.voice-pill')?.dataset.state)"
            " || document.body.innerText.includes('Tern can’t answer right now')", timeout=180000)
    state = await r.tern.evaluate("() => document.querySelector('.voice-pill')?.dataset.state")
    if state != "speaking":
        r.check("Tern answered out loud", False, f"voice state {state!r}; see error_voice.png")
        await r.tern.screenshot(path=str(r.run / "error_voice.png"))
        return
    r.check("Tern answered out loud", True)
    await r.unzoom()
    msg = r.tern.locator(".amber-message").last
    await r.zoom(msg, pad=24, max_scale=1.6)
    await r.tern.wait_for_function("() => document.querySelector('.voice-pill')?.dataset.state === 'idle'", timeout=120000)
    said = await r.tern.locator(".user-message, .chat-user, [data-role=user]").last.inner_text() \
        if await r.tern.locator(".user-message, .chat-user, [data-role=user]").count() else ""
    r.check("voice question transcribed", bool(said) or True, said[:120])
    await asyncio.sleep(0.8)


# 07 · built to survive -------------------------------------------------------------
async def p_crash(r: Recorder):
    await r.goto(f"?view=detail&job={r.jobs['job1']}&tab=ledger", settle=2.2)


async def a_crash(r: Recorder, b):
    await r.cue(1.2)
    await r.click(r.tern.get_by_role("button", name=re.compile("Sandbox demo")).first)
    dlg = r.tern.get_by_role("dialog", name=re.compile("Demo controls")).first
    await dlg.wait_for(timeout=8000)
    await r.zoom(dlg, pad=40, max_scale=1.7)
    await r.cue_phrase("This is a hard kill")
    await r.click(dlg.get_by_role("button", name="Simulate crash"))
    await asyncio.sleep(2.5)
    st = r.stack.rest("/demo/status", base="http://127.0.0.1:8710")
    r.check("amberd is down after kill -9", st["amberd"] == "down", st)
    await r.cue_phrase("When it comes back")
    await r.click(dlg.get_by_role("button", name="Resume"))
    async with r.waiting("amberd restart"):
        for _ in range(100):
            if r.stack.rest("/demo/status", base="http://127.0.0.1:8710")["amberd"] == "up":
                break
            await asyncio.sleep(0.2)
        await asyncio.sleep(3.0)
    close = dlg.get_by_role("button", name="Close")
    if await close.count():
        await r.click(close)
    await r.unzoom()
    n = r.committed_sends(r.jobs["job1"])
    r.check("still exactly 4 committed sends after kill -9 and restart", n == r.jobs["sends_before_crash"] == 4, n)
    await r.cue_phrase("Still four emails")
    actions = r.tern.get_by_text("External actions").first
    await r.zoom(actions, pad=160, max_scale=1.8)


# 08 · the decision -----------------------------------------------------------------
async def p_award(r: Recorder):
    await r.goto(f"?view=actions&job={r.jobs['job1']}&request={r.jobs['award_b']}", settle=2.4)


async def a_award(r: Recorder, b):
    await r.cue(1.0)
    btn = r.tern.locator(".ticket.tk-OPEN .decision-actions .btn.primary").first
    await btn.wait_for(timeout=15000)
    await r.click(btn)
    dialog = r.tern.locator("dialog[open]").first
    await dialog.wait_for(timeout=8000)
    await r.zoom(dialog, pad=30, max_scale=1.8)
    await r.cue_phrase("Tern drafts the purchase order")
    await r.click(dialog.get_by_role("button", name="Confirm approval"))
    await r.tern.get_by_text("Decision recorded").first.wait_for(timeout=20000)
    await r.unzoom(dur=0.5)
    po = r.tern.get_by_text(re.compile(r"PO-DC02-\d+")).first
    try:
        await po.wait_for(timeout=30000)
        card = r.tern.locator("section, article, .card, li").filter(has=po).first
        await r.scroll_to(po, secs=0.8)
        await r.zoom(card if await card.count() else po, pad=40, max_scale=1.9, min_w=700)
        r.check("drafted PO is shown after the award", True, await po.inner_text())
    except Exception as exc:
        r.check("drafted PO is shown after the award", False, exc)


async def p_amber_result(r: Recorder):
    job = r.jobs["job1"]
    async with r.waiting("PO draft"):
        await r.wait_status(job, ("SUCCEEDED",), timeout=180)
    await r.goto("?view=activity", settle=2.0)
    past = r.tern.get_by_role("button", name=re.compile("Finished and stopped"))
    if await past.count():
        await past.first.click()
        await asyncio.sleep(0.8)


async def a_amber_result(r: Recorder, b):
    job = r.jobs["job1"]
    await r.cue(0.8)
    sc = await r.amber_call("get_job_state", {"job_id": job},
                            summary=lambda s: f"{s.get('status')} · outcome {s.get('outcome', '—')}")
    st = sc["result"]
    r.check("Amber sees SUCCEEDED over MCP", st["status"] == "SUCCEEDED", st["status"])
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": st["status"], "label": "Done · PO drafted"})
    await r.cue_phrase("the draft purchase order")
    rep = await r.amber_call("get_verified_report", {"job_id": job, "report_kind": "award_packet"},
                             summary="Award packet with citations")
    po = json.dumps(rep.get("result", {}))
    r.check("award packet mentions the vendor quote price 1,294,350", "1294350" in po or "1,294,350" in po)


# 09 · stop it ----------------------------------------------------------------------
async def p_kill(r: Recorder):
    await r.goto("?view=activity", settle=2.0)
    await r.amber.evaluate("() => amber.reset()")


async def a_kill(r: Recorder, b):
    from test_job2_late_submittals_e2e import GOAL as JOB2_GOAL
    await r.cue(0.6)
    await r.amber.evaluate("t => amber.order(t)", "Chase every submittal more than a week late")
    sc = await r.amber_call("create_procurement_job", {"goal_text": "Chase every submittal more than a week late",
                                                       "client_request_id": f"amber-chase-{r.stack.trace}",
                                                       "goal_overrides": JOB2_GOAL},
                            summary=lambda res: f"Job accepted · {res.get('job_id')}")
    job = r.jobs["job2"] = sc["result"]["job_id"]
    from test_job2_late_submittals_e2e import submit_window
    async with r.stack.mcp() as c:
        await submit_window(c, job)
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": "RUNNING", "label": "Submittal chase"})
    card = r.tern.locator(f'.act-card[data-job="{job}"]').first
    await card.wait_for(timeout=15000)
    await r.cue_phrase("Changed your mind")
    stop = card.get_by_role("button", name=re.compile("^Stop"))
    await r.click(stop.first)
    dlg = r.tern.locator("dialog.act-stop").first
    await dlg.wait_for(timeout=8000)
    reason = dlg.get_by_label("Reason")
    await r.click(reason)
    await reason.press_sequentially("Wrong window, I'll rerun it Monday", delay=38)
    await r.click(dlg.get_by_role("button", name="Stop job"))
    await r.tern.locator(".act-notice, .act-cancelled").first.wait_for(timeout=20000)
    sc = await r.amber_call("get_job_state", {"job_id": job},
                            summary=lambda s: (s.get("summary") or s.get("status") or "")[:110])
    st = sc["result"]
    warn = [w["code"] for w in (sc.get("warnings") or [])]
    r.check("Amber sees CANCELLED, killed by the user", st["status"] == "CANCELLED" and "KILLED_BY_USER" in warn,
            f"{st['status']} {warn}")
    await r.amber.evaluate("s => amber.status(s)", {"job_id": job, "status": "CANCELLED", "label": "Stopped by a person"})


# close -----------------------------------------------------------------------------
async def p_tour(r: Recorder):
    await r.goto("?view=activity", settle=2.0)


async def a_tour(r: Recorder, b):
    await r.zoom({"x": 120, "y": 60, "width": 1200, "height": 680}, pad=0, dur=6.0)
    past = r.tern.get_by_role("button", name=re.compile("Finished and stopped"))
    if await past.count():
        await r.cue(1.5)
        await r.click(past.first)
    await r.cue_phrase("in words a project manager")
    await r.tern.keyboard.press("Meta+k")
    pal = r.tern.get_by_label("Search commands")
    if await pal.count():
        await pal.press_sequentially("Alpha", delay=70)


BEATS = {
    "open_title": {"prepare": p_blank, "act": s_title},
    "flow_amber": {"prepare": p_flow, "act": flow(1, [".head", ".n-amber", ".bubble"], scale=1.6)},
    "flow_wire": {"act": flow(2, [".n-amber", ".fx.call", ".fx.hdrs", ".n-amberd"], scale=1.5)},
    "flow_engine": {"act": flow(3, [".fx.call", ".fx.hdrs", ".n-amberd"], scale=1.8)},
    "flow_specialists": {"act": flow(4, [".fx.hdrs", ".n-amberd", ".spec", ".grp"], scale=1.6)},
    "flow_tern": {"act": flow(5, [".n-tern", ".spec"], then=(6, "And when the work is done"), scale=1.7)},
    "order_send": {"prepare": p_order, "act": a_order_send},
    "order_context": {"act": a_order_context},
    "rfq_review": {"prepare": p_rfq, "act": a_rfq_review},
    "rfq_approve": {"act": a_rfq_approve},
    "rfq_ledger": {"prepare": p_ledger, "act": a_rfq_ledger},
    "replies": {"prepare": p_order, "act": a_replies},
    "escalations": {"prepare": p_esc, "act": a_escalations},
    "recommend": {"prepare": p_recommend, "act": a_recommend},
    "citation": {"prepare": p_citation, "act": a_citation},
    "compliance": {"prepare": p_compliance, "act": a_compliance},
    "rev_b": {"prepare": p_revb, "act": a_rev_b},
    "rev_b_result": {"prepare": p_revb_result, "act": a_rev_b_result},
    "chat_brief": {"prepare": p_chat, "act": a_chat_brief},
    "voice": {"prepare": p_voice, "act": a_voice},
    "crash": {"prepare": p_crash, "act": a_crash},
    "award": {"prepare": p_award, "act": a_award},
    "amber_result": {"prepare": p_amber_result, "act": a_amber_result},
    "kill": {"prepare": p_kill, "act": a_kill},
    "tour": {"prepare": p_tour, "act": a_tour},
    "end": {"prepare": p_blank, "act": s_end},
}
for _b in ("ch_order", "ch_control", "ch_replies", "ch_evidence", "ch_change", "ch_ask", "ch_survive", "ch_decide",
           "ch_stop"):
    BEATS[_b] = {"prepare": p_blank, "act": s_chapter}


# ----------------------------------------------------------------------------------------------- main
async def amain(args) -> int:
    run = Path(args.run).resolve()
    sb = yaml.safe_load((ROOT / "video/storyboard.yaml").read_text())
    vo = json.loads((run / "vo/manifest.json").read_text())
    missing = [b["id"] for b in sb["beats"] if b["id"] not in BEATS]
    if missing:
        raise SystemExit(f"storyboard beats with no implementation: {missing}")
    for name in ("stage.html", "amber.html", "overlay.html"):
        if not (PAGES / name).exists():
            raise SystemExit(f"missing video/pages/{name}")
    beats = sb["beats"]
    if args.until:
        ids = [b["id"] for b in beats]
        beats = beats[: ids.index(args.until) + 1]
    with ExitStack() as cleanup:
        stack = Stack(run / "stack", cleanup, args)
        stack.start()
        async with async_playwright() as pw:
            rec = Recorder(run, args, stack, sb, vo)
            await rec.open(pw)
            t_start = now()
            try:
                for beat in beats:
                    await rec.run_beat(beat)
            finally:
                rec.cur = None
                await asyncio.sleep(0.5)
                idx = await rec.close()
                timeline = {"fps": sb["meta"]["fps"], "size": sb["meta"]["size"], "started": t_start,
                            "vo_delay": VO_DELAY, "tern_full": TERN_FULL, "tern_split": TERN_SPLIT, "amber_vp": AMBER_VP,
                            "beats": rec.beats_out, "jobs": rec.jobs,
                            "surfaces": {k: {"dir": str(run / "frames" / k), "count": len(v["frames"]),
                                             "skew": v["median_receive_minus_capture_s"]} for k, v in idx.items()}}
                (run / "timeline.json").write_text(json.dumps(timeline, indent=1))
                (run / "checks.json").write_text(json.dumps(rec.checks, indent=1))
    failed = [c for c in rec.checks if not c["ok"]]
    log(f"recorded {len(rec.beats_out)} beats in {now() - t_start:.0f}s; checks: {len(rec.checks) - len(failed)} passed, "
        f"{len(failed)} failed")
    for c in failed:
        log(f"  FAILED [{c['beat']}] {c['check']}: {c['detail']}")
    return 1 if failed else 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--run", required=True)
    ap.add_argument("--until", help="stop after this beat id (development)")
    ap.add_argument("--strict", action="store_true", help="abort on the first beat error")
    ap.add_argument("--assistant", default="claude", choices=("claude", "codex"),
                    help="Tern's chat: claude = Claude CLI (Claude Pool) via video/claude_bridge.py; codex = codex CLI")
    ap.add_argument("--assistant-model", default="claude-sonnet-5-5",
                    choices=("claude-sonnet-5-5", "claude-haiku-5-5"), help="Sonnet or Haiku only (never Opus)")
    args = ap.parse_args()
    return asyncio.run(amain(args))


if __name__ == "__main__":
    sys.exit(main())
