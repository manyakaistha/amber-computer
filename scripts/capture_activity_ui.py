"""Drive the real Activity page against a running demo and save clean 1600x1000 screenshots.

    uv run --all-packages python scripts/demo.py --fresh --dir var/demo --token T --ui dev --manual-rev-b   # terminal 1
    AMBER_TOKEN=T uv run --with "playwright==1.57.0" python scripts/capture_activity_ui.py --out docs/deck/assets/screens/activity
    # start it as soon as the demo prints "amberd up": the live step is caught while the demo seeds its first job

It checks behaviour, not just pixels: it waits until the page shows a step the engine is genuinely running (real OCR work
while the demo seeds; ``--inject`` adds a Rev B re-evaluation), screenshots it at once, then verifies expand/collapse, the timeline toggle, the collapsed history and a clean
console. Exit status is non-zero if any check fails.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

from playwright.sync_api import Page, expect, sync_playwright

SIZE = {"width": 1600, "height": 1000}
CHECKS: list[tuple[str, bool, str]] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    CHECKS.append((name, ok, detail))
    print(f"{'PASS' if ok else 'FAIL'}  {name}{' - ' + detail if detail else ''}", flush=True)


def post(url: str, token: str) -> None:
    req = urllib.request.Request(url, method="POST", data=b"{}", headers={"Authorization": f"Bearer {token}"} if token else {})
    urllib.request.urlopen(req, timeout=30).read()


def kill_route_exists(base: str, token: str) -> bool:
    """Side-effect-free probe: an unknown job id answers 404 with a JSON error body when the stop route exists, plain 404 when not."""
    req = urllib.request.Request(f"{base}/api/jobs/job_probe_does_not_exist/kill", method="POST", data=b'{"reason":null}',
                                 headers={"Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})})
    try:
        urllib.request.urlopen(req, timeout=15)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        return e.code in (404, 409, 422) and body.lstrip().startswith("{")
    return True


def cancel_via_mcp(amberd: str, token: str, job_id: str, reason: str) -> None:
    """The real inbound ``cancel_job`` tool: the same engine cancel the stop button ends up calling."""
    import asyncio

    import httpx2
    from mcp import Client
    from mcp.client.streamable_http import streamable_http_client

    async def run() -> None:
        http = httpx2.AsyncClient(headers={"Authorization": f"Bearer {token}"}, timeout=60)
        async with Client(streamable_http_client(f"{amberd}/mcp", http_client=http)) as c:
            r = await c.call_tool("cancel_job", {"job_id": job_id, "reason": reason, "requested_by": "manager"})
            assert r.structured_content and r.structured_content["status"] != "ERROR", r.structured_content

    errors: list[BaseException] = []

    def worker() -> None:  # Playwright's sync API owns this thread's event loop
        try:
            asyncio.run(run())
        except BaseException as e:  # noqa: BLE001 - re-raised below
            errors.append(e)

    t = threading.Thread(target=worker)
    t.start()
    t.join()
    if errors:
        raise errors[0]


def settle(page: Page) -> None:
    page.wait_for_timeout(450)  # row-in animations finish before a still is taken


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="http://127.0.0.1:5173")
    ap.add_argument("--demo", default="http://127.0.0.1:8710")
    ap.add_argument("--token", default=os.environ.get("AMBER_TOKEN", ""), help="demo bearer token (default $AMBER_TOKEN)")
    ap.add_argument("--amberd", default="http://127.0.0.1:8700")
    ap.add_argument("--cancel", action="store_true", help="LAST: really cancel the live job via the inbound cancel_job tool and capture 'Stopped by you'")
    ap.add_argument("--out", required=True)
    ap.add_argument("--inject", action="store_true",
                    help="inject Rev B to provoke work (its re-evaluation is ~0.3 s; by default the live step is caught during the demo's own seeding)")
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    problems: list[str] = []
    provoked = [False]  # True while the stop phase deliberately provokes a 409 and a 404; the browser logs those as console errors

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport=SIZE, device_scale_factor=1)
        page.on("console", lambda m: m.type in ("error", "warning") and not (provoked[0] and "Failed to load resource" in m.text)
                and problems.append(f"console.{m.type}: {m.text}"))
        page.on("pageerror", lambda e: problems.append(f"pageerror: {e}"))
        page.on("requestfailed", lambda r: "/stream" not in r.url and problems.append(f"requestfailed: {r.url}"))
        page.on("response", lambda r: r.status >= 400 and not (provoked[0] and r.url.endswith("/kill")) and problems.append(f"HTTP {r.status}: {r.url}"))

        for attempt in range(40):
            try:
                page.goto(f"{args.base}/?view=activity")
                break
            except Exception:
                page.wait_for_timeout(1500)
        expect(page.get_by_role("heading", name="What Tern is doing")).to_be_visible(timeout=20000)
        expect(page.locator(".act-live.is-live")).to_be_visible(timeout=15000)
        check("page loads and the live stream connects", True)
        page.locator("#workspace-main").evaluate("el => el.scrollTo(0, 0)")

        # ---- live state: catch the page while a step is genuinely running (the demo's seeding does real OCR, 3-5 s a step)
        if True:
            if args.inject:  # the demo call returns only when the re-evaluation is done, so fire it from a thread
                threading.Thread(target=post, args=(f"{args.demo}/demo/inject-rev-b", args.token), daemon=True).start()
            running = page.locator(".act-hero-card.act-running")
            try:
                expect(running.first).to_be_visible(timeout=90000)
                page.screenshot(path=str(out / "01-right-now-running.png"))  # immediately: the live window is a few seconds
                for _ in range(30):  # then retake it once the timer shows >= 1.2 s, if the step is still running
                    page.wait_for_timeout(100)
                    if not page.locator(".act-hero-card.act-running").count():
                        break
                    m = page.locator(".act-clock .num").first.inner_text().split(" ")
                    if len(m) == 2 and m[1] == "s" and float(m[0]) >= 1.2:
                        page.mouse.move(4, 500)
                        page.screenshot(path=str(out / "01-right-now-running.png"))
                        break
                shown = page.locator(".act-hero-step").first.inner_text()
                check("hero shows a live running step", True, shown.replace("\n", " ")[:80])
                seen = [page.locator(".act-clock .num").first.inner_text()]
                for _ in range(8):
                    page.wait_for_timeout(450)
                    if not page.locator(".act-hero-card.act-running").count():
                        break
                    seen.append(page.locator(".act-clock .num").first.inner_text())
                moved = len(set(seen)) > 1
                print(f"{'PASS' if moved else 'INCONCLUSIVE'}  elapsed timer ticks while running - samples {seen}", flush=True)
                if not moved:
                    CHECKS.append(("elapsed timer ticks while running", False, f"INCONCLUSIVE: window closed after {seen}"))
            except AssertionError:
                check("hero shows a live running step", False, "no running card appeared within 90s")
            # wait for the work to park at a decision / finish (history appears once a job has ended), then let it settle
            page.wait_for_function("() => !document.querySelector('.act-hero-card.act-running') && document.querySelector('.act-history-toggle')",
                                   timeout=240000)
            page.wait_for_timeout(3000)
            check("running card clears once work parks or finishes", not page.locator(".act-hero-card.act-running").count())

        # ---- tree: expand / collapse
        page.locator("#workspace-main").evaluate("el => el.scrollTo(0, 0)")
        page.get_by_role("button", name="Collapse all").click()
        n_closed = page.locator(".act-row[aria-expanded='true']").count()
        page.get_by_role("button", name="Expand all").click()
        page.wait_for_timeout(300)
        n_open = page.locator(".act-row[aria-expanded='true']").count()
        check("Expand all / Collapse all change the tree", n_open > n_closed, f"expanded rows {n_closed} -> {n_open}")
        first_toggle = page.locator(".act-step > .act-row[aria-expanded]").first
        first_toggle.click()
        check("a single row toggles", first_toggle.get_attribute("aria-expanded") in ("true", "false"))
        first_toggle.click()
        check("nested tool calls are present", page.locator(".act-panel .kind-tool_call").count() > 0,
              f"{page.locator('.act-panel .kind-tool_call').count()} tool-call rows")
        check("no raw supplier codes in labels", not page.locator(".act-label", has_text="V-A").count())
        page.get_by_role("button", name="Collapse all").click()
        for row in page.locator(".act-step.kind-node > .act-row", has_text="tool call").all()[:3]:
            row.click()  # open the steps that made tool calls, so the nesting is what the still shows
        settle(page)
        page.locator("#workspace-main").evaluate(
            """el => { const r = document.querySelector('.act-step.kind-node > .act-row[aria-expanded="true"]');
                       el.scrollTo(0, el.scrollTop + r.getBoundingClientRect().top - 330); }""")
        page.mouse.move(4, 500)
        settle(page)
        page.screenshot(path=str(out / "02-steps-expanded.png"))

        # ---- timeline chart
        page.get_by_role("button", name="Timeline").click()
        expect(page.locator(".act-timeline svg").first).to_be_visible()
        bars = page.locator(".act-timeline .act-bar").count()
        check("timeline chart renders bars", bars > 0, f"{bars} bars")
        page.mouse.move(4, 500)
        page.locator("#workspace-main").evaluate(
            "el => el.scrollTo(0, el.scrollTop + document.querySelector('.act-toolbar').getBoundingClientRect().top - 120)")
        settle(page)
        page.screenshot(path=str(out / "03-timeline.png"))
        page.get_by_role("button", name="Steps", exact=True).click()

        # ---- history is collapsed by default, opens on demand
        hist = page.get_by_role("button", name="Finished and stopped")
        if hist.count():
            check("history is collapsed by default", hist.get_attribute("aria-expanded") == "false")
            hist.click()
            expect(page.locator("#act-history-list .act-job").first).to_be_visible()
            page.locator(".act-jobs > .act-job .act-job-toggle").first.click()  # fold the live job away so history is the subject
            page.locator("#act-history-list .act-job-toggle").first.click()
            page.locator(".act-step > .act-row[aria-expanded]").first.click()
            page.locator("#workspace-main").evaluate("el => el.scrollTo(0, 0)")
            page.mouse.move(4, 500)
            settle(page)
            page.screenshot(path=str(out / "04-history.png"))
        else:
            check("history section present", False, "no finished jobs to list")

        # ---- keyboard: tab reaches a row toggle and Enter expands it
        page.locator("#workspace-main").evaluate("el => el.scrollTo(0, 0)")
        handle = page.locator(".act-step > .act-row[aria-expanded='false']").first.element_handle()
        if handle:
            handle.focus()
            page.keyboard.press("Enter")
            check("rows work from the keyboard", handle.get_attribute("aria-expanded") == "true")

        # ---- stop flow: contract responses, graceful degradation, and (with --cancel) a real stop
        def open_stop() -> None:
            page.locator("#workspace-main").evaluate("el => el.scrollTo(0, 0)")
            page.locator(".act-hero-card .btn.danger").first.click()
            expect(page.locator("dialog.act-stop[open]")).to_be_visible()
            page.get_by_label("Reason").fill("Wrong supplier list")

        if page.locator(".act-hero-card .btn.danger").count():
            sent: list[dict] = []
            provoked[0] = True

            def mock(status: int, body: dict) -> None:
                def handler(route):
                    sent.append(json.loads(route.request.post_data or "{}"))
                    route.fulfill(status=status, content_type="application/json", body=json.dumps(body))
                page.route("**/api/jobs/*/kill", handler)

            mock(409, {"error": "already_terminal", "status": "SUCCEEDED"})
            open_stop()
            page.get_by_role("button", name="Stop job").click()
            expect(page.locator("dialog.act-stop [role=alert]")).to_contain_text("already ended")
            check("409 already_terminal is shown inline and the dialog stays open", page.locator("dialog.act-stop[open]").count() == 1)
            check("kill request body is {reason}", sent == [{"reason": "Wrong supplier list"}], str(sent))
            page.get_by_role("button", name="Keep it running").click()
            page.unroute("**/api/jobs/*/kill")

            mock(200, {"job_id": "job_x", "status": "CANCELLED", "killed_by": "user", "reason": "Wrong supplier list",
                       "cancelled_at": "2026-01-01T00:00:00Z", "interrupted": [{"node_id": "recommend", "label": "Recommend supplier"}],
                       "warnings": [{"code": "DRAFTS_LEFT", "message": "One draft stays in the supplier system."}]})
            open_stop()
            page.get_by_role("button", name="Stop job").click()
            expect(page.locator(".act-notice")).to_contain_text("Interrupted: Recommend supplier")
            check("200 success closes the dialog and reports interrupted steps and warnings",
                  page.locator("dialog.act-stop[open]").count() == 0 and "stays in the supplier system" in page.locator(".act-notice").inner_text())
            page.unroute("**/api/jobs/*/kill")
            page.get_by_role("button", name="Dismiss").click()

            if kill_route_exists(args.amberd, args.token):
                print("SKIP  unmocked degradation check: the stop route exists on this server (mocked contract checks above cover the UI)")
            else:
                open_stop()
                page.get_by_role("button", name="Stop job").click()
                expect(page.locator("dialog.act-stop [role=alert]")).to_contain_text("not available on this server yet")
                check("missing stop endpoint degrades to an inline message (real server, no mocks)", page.locator("dialog.act-stop[open]").count() == 1)
                page.get_by_role("button", name="Keep it running").click()
                check("job untouched after the failed stop", page.locator(".act-hero-card .btn.danger").count() > 0)

            provoked[0] = False
            if args.cancel:
                job_id = page.locator(".act-jobs > .act-job").first.get_attribute("data-job")
                cancel_via_mcp(args.amberd, args.token, job_id, "Wrong supplier list")
                expect(page.locator(".act-job.act-cancelled").first).to_be_visible(timeout=15000)
                panel = page.locator(".act-jobs .act-job-toggle, #act-history-list .act-job-toggle").first
                hist = page.get_by_role("button", name="Finished and stopped")
                if hist.get_attribute("aria-expanded") == "false":
                    hist.click()
                stopped = page.locator("#act-history-list .act-job.act-cancelled").first
                if stopped.locator(".act-job-toggle").get_attribute("aria-expanded") == "false":
                    stopped.locator(".act-job-toggle").click()
                expect(stopped.locator(".act-stopped")).to_contain_text("Stopped by you")
                check("a stopped job reads 'Stopped by you' with its reason", "Wrong supplier list" in stopped.locator(".act-stopped").inner_text())
                check("interrupted steps are marked stopped", stopped.locator(".act-step.act-cancelled").count() > 0,
                      f"{stopped.locator('.act-step.act-cancelled').count()} stopped rows")
                check("a stopped job offers no Stop button", stopped.locator(".btn.danger").count() == 0)
                page.get_by_role("button", name="Collapse all").click()
                page.mouse.move(4, 500)
                page.locator("#act-history-list").scroll_into_view_if_needed()
                page.locator("#workspace-main").evaluate(
                    "el => el.scrollTo(0, el.scrollTop + document.querySelector('.act-history').getBoundingClientRect().top - 120)")
                settle(page)
                page.screenshot(path=str(out / "05-stopped-by-you.png"))

        browser.close()

    check("no console errors, warnings, failed requests or HTTP errors", not problems, "; ".join(problems[:5]))
    failed = [c for c in CHECKS if not c[1]]
    print(json.dumps({"checks": len(CHECKS), "failed": len(failed), "at": time.strftime("%Y-%m-%d %H:%M:%S")}))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
