import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
JOB = "job_01M90YG42WQCZKXV23JB50BC9T"
URL = f"http://127.0.0.1:6010/?view=detail&job={JOB}&tab=summary"
body = " ".join(["This is a longer paragraph of explanation so that the thread scrolls and the jump control appears."]*6)
reply = {"thread_id":"t1","summary":"Here is what is going on with this job.","sections":[{"title":f"Point {i}","body":body} for i in range(1,7)],"page_context":{"view":"summary","job_id":JOB}}
with sync_playwright() as p:
    b = p.chromium.launch()
    for w,h in [(1440,900),(390,844)]:
        ctx = b.new_context(viewport={"width":w,"height":h}, has_touch=(w==390))
        pg = ctx.new_page()
        reqs=[]
        def on_req(r):
            if r.url.endswith("/api/assistant/chat") and r.method=="POST": reqs.append(json.loads(r.post_data or "{}"))
        pg.on("request", on_req)
        pg.route("**/api/assistant/chat", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(reply)))
        pg.route("**/api/assistant/threads?limit=4", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps([{"id":"a","title":"Switchgear quote","preview":"Brief me"},{"id":"b","title":"Late submittals","preview":"What changed"}])))
        pg.goto(URL); pg.wait_for_timeout(2500)
        pg.screenshot(path=str(out/f"detail-{w}.png"))
        pg.get_by_role("button", name="Explain it to me").first.click()
        pg.wait_for_timeout(2000)
        print(w, "requests", [(r.get("message"), r.get("page_context")) for r in reqs])
        pg.screenshot(path=str(out/f"explain-{w}.png"))
        ctx.close()
    # full-page chat view with thread, jump button, rail
    for w,h in [(1440,900),(390,844)]:
        ctx = b.new_context(viewport={"width":w,"height":h}, has_touch=(w==390))
        pg = ctx.new_page()
        pg.route("**/api/assistant/chat", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(reply)))
        pg.route("**/api/assistant/threads?limit=4", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps([{"id":"a","title":"Switchgear quote","preview":"Brief me"},{"id":"b","title":"Late submittals","preview":"What changed"}])))
        pg.goto("http://127.0.0.1:6010/"); pg.wait_for_timeout(2000)
        pg.screenshot(path=str(out/f"rail-home-{w}.png"))
        tb = pg.get_by_role("textbox", name="Message Tern")
        tb.fill("Brief me please"); tb.press("Enter"); pg.wait_for_timeout(1500)
        pg.locator(".chat-scroll").evaluate("e=>e.scrollTo(0,0)"); pg.wait_for_timeout(600)
        pg.screenshot(path=str(out/f"thread-jump-{w}.png"))
        print(w, "jump", pg.get_by_role("button", name="Jump to latest message").count(), "composer h", pg.evaluate("document.querySelector('.chat-composer').getBoundingClientRect().height"))
        tb.fill("line one\nline two\nline three\nline four"); pg.wait_for_timeout(300)
        pg.screenshot(path=str(out/f"thread-multiline-{w}.png"))
        if w==1440:
            pg.locator(".history-rail-toggle").click(); pg.wait_for_timeout(300)
            pg.screenshot(path=str(out/f"rail-open-{w}.png"))
        ctx.close()
    b.close()
