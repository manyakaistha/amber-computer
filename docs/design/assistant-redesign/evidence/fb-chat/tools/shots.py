import sys, json
from pathlib import Path
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tag = sys.argv[2]
URL = "http://127.0.0.1:6010"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"])
    for w,h in [(1440,900),(390,844)]:
        ctx = b.new_context(viewport={"width":w,"height":h}, permissions=["microphone"], has_touch=(w==390))
        pg = ctx.new_page()
        errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)
        pg.goto(URL); pg.wait_for_timeout(2500)
        pg.screenshot(path=str(out/f"{tag}-home-{w}.png"))
        gem = pg.locator(".voice-gem-button")
        if w==1440:
            gem.hover(); pg.wait_for_timeout(180); pg.screenshot(path=str(out/f"{tag}-hover-peak-{w}.png"))
            pg.wait_for_timeout(900); pg.screenshot(path=str(out/f"{tag}-hover-settled-{w}.png"))
            print("hover scale", pg.evaluate("getComputedStyle(document.querySelector('.voice-pill')).scale"))
        print(w, "composer", pg.evaluate("(()=>{const r=document.querySelector('.chat-composer').getBoundingClientRect();return [r.width,r.height]})()"), errs[:3])
        gem.click(); pg.wait_for_timeout(900)
        pg.screenshot(path=str(out/f"{tag}-listening-{w}.png"))
        print("pill", pg.evaluate("(()=>{const r=document.querySelector('.voice-pill').getBoundingClientRect();return [r.width,r.height, getComputedStyle(document.querySelector('.voice-pill')).borderRadius]})()"))
        pg.keyboard.press("Escape"); pg.wait_for_timeout(700)
        ctx.close()
    b.close()
