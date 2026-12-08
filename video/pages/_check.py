"""Drive every explainer page through its full JS contract and screenshot each state.

Run from the repo root:
    uv run --no-project --with "playwright==1.57.0" python -I video/pages/_check.py

Asserts: no console errors / page errors, no non-file network requests, flow-diagram boxes stay
inside the frame without overlapping, chips do not clip their text, overlays keep a transparent
background. Screenshots land in var/video/pages-check/.
"""

from __future__ import annotations

import base64
import sys
from pathlib import Path

from playwright.sync_api import Page, sync_playwright

PAGES = Path(__file__).resolve().parent
REPO = PAGES.parent.parent
OUT = REPO / "var" / "video" / "pages-check"

HEADERS = {
    "Authorization": "Bearer sk-live-should-never-show",
    "amber-mcp-protocol": "amber.mcp.v1",
    "x-amber-trace-id": "7f3c9a2e41d84b0c9e1f6a7b8c9d0e1f",
}

failures: list[str] = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        failures.append(msg)
        print(f"  FAIL {msg}")


def watch(page: Page, name: str) -> None:
    def on_console(msg):
        if msg.type == "error":
            failures.append(f"{name}: console error: {msg.text}")
            print(f"  FAIL {name}: console error: {msg.text}")

    page.on("console", on_console)
    page.on("pageerror", lambda e: check(False, f"{name}: page error: {e}"))
    page.on("request", lambda r: check(r.url.startswith(("file://", "data:")), f"{name}: network request {r.url}"))


def shot(page: Page, name: str, **kw) -> Path:
    path = OUT / f"{name}.png"
    page.screenshot(path=str(path), **kw)
    print(f"  saved {path.relative_to(REPO)}")
    return path


FLOW_LINT = """() => {
  const sc = document.querySelector('.sc-flow');
  const sel = '.head, .node, .spec, .grp, .fx';
  const els = [...sc.querySelectorAll(sel)];
  const boxes = els.map(e => ({e, r: e.getBoundingClientRect(), n: e.className + ' ' + e.textContent.trim().slice(0, 24)}));
  const out = [];
  for (const b of boxes) {
    if (b.r.left < 40 || b.r.top < 30 || b.r.right > 1880 || b.r.bottom > 1050) out.push('out of frame: ' + b.n);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], c = boxes[j];
    if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
    const ox = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left);
    const oy = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
    if (ox > 0 && oy > 0) out.push('overlap: [' + a.n + '] x [' + c.n + ']');
  }
  for (const e of sc.querySelectorAll('.spec, .chip, .hdr, .tt, .cap, .wm')) {
    if (e.scrollWidth > e.clientWidth + 1) out.push('text clipped: ' + e.textContent.trim());
  }
  return out;
}"""

TITLE_LINT = """() => {
  const L = document.querySelector('.sc-title .left h1'), R = document.querySelector('.sc-title .right h1');
  if (!L || !R) return ['title: diptych not rendered'];
  const out = [];
  const lr = L.getBoundingClientRect(), rr = R.getBoundingClientRect();
  // Width of the rendered text, not the block.
  const span = (el) => { const rg = document.createRange(); rg.selectNodeContents(el); const b = rg.getBoundingClientRect(); return b; };
  const lt = span(L), rt = span(R);
  if (lt.right > 880) out.push('title: left text crosses the seam (right=' + Math.round(lt.right) + ')');
  if (rt.left < 1080) out.push('title: right text crosses the seam (left=' + Math.round(rt.left) + ')');
  if (rt.right > 1820) out.push('title: right text too close to edge (right=' + Math.round(rt.right) + ')');
  return out;
}"""


def run_stage(browser) -> None:
    print("stage.html")
    ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=2)
    page = ctx.new_page()
    watch(page, "stage")
    page.goto((PAGES / "stage.html").as_uri())
    page.wait_for_function("window.stage && typeof window.stage.show === 'function'")

    page.evaluate("stage.show('title', {kicker:'Kaya AI Grand Challenge · Track 01', title:'Amber gives the order. Tern does the work.', subtitle:'A live, end-to-end walkthrough'})")
    page.wait_for_timeout(200)
    for m in page.evaluate(TITLE_LINT):
        check(False, m)
    shot(page, "stage-title")

    page.evaluate("stage.show('flow', {})")
    for n in range(7):
        page.evaluate(f"stage.flowStep({n})")
        page.wait_for_timeout(150)
        shot(page, f"stage-flow-{n}")
    for m in page.evaluate(FLOW_LINT):
        check(False, "flow: " + m)
    # Going backwards must work too (cumulative state).
    page.evaluate("stage.flowStep(2)")
    lit = page.evaluate("[...document.querySelectorAll('.sc-flow .node.on')].map(e => e.dataset.node)")
    check(lit == ["amber"], f"flow: flowStep(2) after 6 should light only amber, got {lit}")
    page.evaluate("stage.flowStep(6)")

    page.evaluate("stage.show('chapter', {index:'01', title:'The order', subtitle:'Amber hands Tern a real job over MCP'})")
    shot(page, "stage-chapter")
    page.evaluate("stage.show('chapter', {index:'02', title:'The work', subtitle:'Specialists read, level and check every bid', tone:'amber'})")
    shot(page, "stage-chapter-amber")
    page.evaluate("""stage.show('end', {title:'Amber gives the order. Tern does the work.',
      lines:['Real MCP calls between Amber and amber-computer', 'Durable jobs, idempotent, gated by humans', 'Evidence behind every number', 'All project data is synthetic'],
      url:'github.com/team-terner/amber-computer'})""")
    shot(page, "stage-end")
    page.evaluate("stage.show('blank', {})")
    shot(page, "stage-blank")
    page.evaluate("stage.show('split', {})")
    shot(page, "stage-split")
    n_scenes = page.evaluate("new Promise(r => setTimeout(() => r(document.querySelectorAll('.scene').length), 900))")
    check(n_scenes == 1, f"stage: old scenes should be removed after crossfade, found {n_scenes}")
    ctx.close()


def run_amber(browser) -> None:
    print("amber.html")
    ctx = browser.new_context(viewport={"width": 800, "height": 960}, device_scale_factor=2)
    page = ctx.new_page()
    watch(page, "amber")
    page.goto((PAGES / "amber.html").as_uri())
    page.wait_for_function("window.amber && typeof window.amber.order === 'function'")
    page.evaluate("amber.reset()")
    shot(page, "amber-0-empty")
    page.evaluate("amber.order('Procure the Alpha 480V main switchgear package')")
    shot(page, "amber-1-order")

    args1 = {
        "project": "Project Alpha – Data Center Phase 2",
        "package_id": "SWG-480V-DC02",
        "description": "480V main switchgear lineup, 4000A, UL 1558, arc-resistant, with Type 2 coordination study and factory witness testing",
        "vendors": ["V-A", "V-B", "V-C", "V-D", "V-E", "V-F", "V-G", "V-H"],
        "constraints": {"need_by": "2027-03-15", "budget": {"ceiling_usd": 1850000, "currency": "USD"}},
        "idempotency_key": "alpha-swg-480v-2026-12-06",
    }
    page.evaluate("a => amber.request(a)", {"id": "1", "tool": "create_procurement_job", "args": args1, "headers": HEADERS})
    page.evaluate("amber.status({job_id:'job_8c21', status:'RUNNING'})")
    page.evaluate("""amber.response({id:'1', ok:true, ms:143,
      result:{job_id:'job_8c21', status:'RUNNING', plan:{steps:9, gates:['award_approval','po_release']}, trace_id:'7f3c9a2e41d84b0c'},
      summary:'Tern opened a durable job with a 9-step plan and two approval gates.'})""")
    shot(page, "amber-2-first-call")
    masked = page.evaluate("document.body.innerText.includes('sk-live-should-never-show')")
    check(not masked, "amber: bearer token leaked into the UI")
    trunc_ok = page.evaluate("document.body.innerText.includes('…')")
    check(trunc_ok, "amber: long strings/deep objects should be truncated with …")

    page.evaluate("amber.note('Day 5 · reply from Northline Electrical Supply', {kind:'time'})")
    page.evaluate("amber.note('Tarnhollow and Cobalt bids parsed; Ridgeway declined', {kind:'info'})")
    page.evaluate("a => amber.request(a)", {"id": "2", "tool": "get_job_status", "args": {"job_id": "job_8c21"}, "headers": HEADERS})
    page.evaluate("""amber.response({id:'2', ok:true, ms:61,
      result:{status:'WAITING_HUMAN', gate:'award_approval', recommended:{vendor:'V-A', name:'Northline'}},
      summary:'A buyer must approve the award in Tern before a PO is drafted.'})""")
    page.evaluate("amber.status({job_id:'job_8c21', status:'WAITING_HUMAN'})")
    page.evaluate("amber.note('Approval needed before any PO is drafted', {kind:'warn'})")
    shot(page, "amber-3-second-call")

    page.evaluate("a => amber.request(a)", {"id": "3", "tool": "submit_po_draft", "args": {"job_id": "job_8c21"}, "headers": HEADERS})
    page.evaluate("amber.response({id:'3', ok:false, ms:12, result:{error:{code:'GATE_PENDING', message:'award_approval receipt required'}}})")
    page.evaluate("amber.status({job_id:'job_8c21', status:'SUCCEEDED', label:'Succeeded · PO draft ready'})")
    page.evaluate("amber.note('PO draft ready for Northline', {kind:'success'})")
    shot(page, "amber-4-error-success")
    page.evaluate("amber.focus('1')")
    shot(page, "amber-5-focus")
    page.evaluate("amber.status({job_id:'job_8c21', status:'CANCELLED'})")
    shot(page, "amber-6-cancelled", clip={"x": 0, "y": 0, "width": 800, "height": 200})
    overflow = page.evaluate("[...document.querySelectorAll('.card, .note, .sent, header, .pill')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.className)")
    check(not overflow, f"amber: horizontal overflow in {overflow}")
    ctx.close()


def run_overlay(browser) -> None:
    print("overlay.html")
    ctx = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
    page = ctx.new_page()
    watch(page, "overlay")
    page.goto((PAGES / "overlay.html").as_uri())
    page.wait_for_function("window.overlay && window.overlay.ready")
    page.evaluate("overlay.ready")
    specs = {
        "caption": {"kind": "caption", "text": "Amber sends a real MCP call. Tern turns it into a durable job.", "sub": "tools/call → create_procurement_job · amber.mcp.v1"},
        "kicker": {"kind": "kicker", "text": "LIVE · REAL MCP CALLS"},
        "label-amber": {"kind": "label", "text": "AMBER · sends the order", "x": 64, "y": 40, "tone": "amber"},
        "label-tern": {"kind": "label", "text": "TERN · does the work", "x": 900, "y": 40, "tone": "tern"},
        "callout-bottom": {"kind": "callout", "text": "Every number links to its evidence", "rect": {"x": 760, "y": 380, "w": 400, "h": 180}, "side": "bottom"},
        "callout-left": {"kind": "callout", "text": "Approval gate · single-use receipt", "rect": {"x": 1300, "y": 400, "w": 380, "h": 140}, "side": "left"},
        "callout-top": {"kind": "callout", "text": "Bid leveler output", "rect": {"x": 200, "y": 600, "w": 520, "h": 200}, "side": "top"},
        "callout-right": {"kind": "callout", "text": "Trace id ties it together", "rect": {"x": 120, "y": 120, "w": 300, "h": 90}, "side": "right"},
        "badge": {"kind": "badge", "text": "3× speed"},
    }
    comp = ctx.new_page()
    for name, spec in specs.items():
        page.evaluate("s => overlay.render(s)", spec)
        count = page.evaluate("document.getElementById('root').children.length")
        check(count >= 1, f"overlay {name}: nothing rendered")
        png = page.screenshot(omit_background=True)
        raw = OUT / f"overlay-{name}-alpha.png"
        raw.write_bytes(png)
        uri = "data:image/png;base64," + base64.b64encode(png).decode()
        comp.set_content(
            "<body style='margin:0;background:linear-gradient(90deg,#2b2e2e 0 50%,#d9dfdb 50% 100%)'>"
            f"<img id=i src='{uri}' style='display:block'></body>"
        )
        comp.set_viewport_size({"width": 1920, "height": 1080})
        comp.wait_for_function("document.getElementById('i').complete")
        alpha = comp.evaluate("""() => { const i = document.getElementById('i'); const c = document.createElement('canvas');
          c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
          const d = x.getImageData(0, 0, c.width, c.height).data; let opaque = 0;
          for (let k = 3; k < d.length; k += 4 * 97) if (d[k] > 200) opaque++;
          return {corner: d[3], opaque, w: c.width, h: c.height}; }""")
        check(alpha["w"] == 1920 and alpha["h"] == 1080, f"overlay {name}: size {alpha['w']}x{alpha['h']}")
        if name.startswith("callout"):
            check(alpha["corner"] < 80, f"overlay {name}: spotlight too dark, corner alpha {alpha['corner']}")
        else:
            check(alpha["corner"] == 0, f"overlay {name}: background not transparent (alpha {alpha['corner']})")
        check(alpha["opaque"] > 0, f"overlay {name}: no opaque pixels drawn")
        shot(comp, f"overlay-{name}")
    ctx.close()


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as p:
        browser = p.chromium.launch()
        try:
            run_stage(browser)
            run_amber(browser)
            run_overlay(browser)
        finally:
            browser.close()
    if failures:
        print(f"\n{len(failures)} failure(s)")
        return 1
    print("\nall checks passed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
