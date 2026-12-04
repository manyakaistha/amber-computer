import sys, json, time
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1])
JOB="job_01M90YG42WQCZKXV23JB50BC9T"
with sync_playwright() as p:
    b=p.chromium.launch()
    # reduced motion: no bounce
    ctx=b.new_context(viewport={"width":1440,"height":900}, reduced_motion="reduce"); pg=ctx.new_page()
    pg.goto("http://127.0.0.1:6010"); pg.wait_for_timeout(2000)
    g=pg.locator(".voice-gem-button").bounding_box(); pg.mouse.move(g["x"]+24,g["y"]+24)
    sc=[]
    for _ in range(10): sc.append(pg.evaluate("getComputedStyle(document.querySelector('.voice-pill')).scale")); pg.wait_for_timeout(60)
    s2=pg.evaluate("getComputedStyle(document.querySelector('.chat-send')).scale")
    print("reduced-motion gem hover scales:", sorted(set(sc)))
    ctx.close()
    # inbox explain
    ctx=b.new_context(viewport={"width":1440,"height":900}); pg=ctx.new_page(); reqs=[]
    pg.on("request", lambda r: reqs.append(json.loads(r.post_data or "{}")) if r.url.endswith("/api/assistant/chat") and r.method=="POST" else None)
    pg.route("**/api/assistant/chat", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps({"summary":"ok"})))
    pg.goto(f"http://127.0.0.1:6010/?view=actions&job={JOB}"); pg.wait_for_timeout(2500)
    pg.get_by_role("button", name="Explain it to me").first.click(); pg.wait_for_timeout(1500)
    print("inbox explain:", [(r.get("message"), r.get("page_context")) for r in reqs])
    print("user turn text:", pg.locator(".user-message").all_inner_texts())
    ctx.close()
    # busy Stop circle (slow chat)
    ctx=b.new_context(viewport={"width":1440,"height":900}); pg=ctx.new_page()
    pg.route("**/api/assistant/chat", lambda r: None)
    pg.goto("http://127.0.0.1:6010/"); pg.wait_for_timeout(2000)
    tb=pg.get_by_role("textbox", name="Message Tern"); tb.fill("hello"); tb.press("Enter"); pg.wait_for_timeout(600)
    print("stop button:", pg.locator(".chat-stop").count(), pg.locator(".chat-stop").get_attribute("aria-label"))
    pg.screenshot(path=str(out/"after-busy-stop-1440.png"), clip={"x":320,"y":600,"width":800,"height":200})
    ctx.close(); b.close()
