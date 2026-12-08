import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path(sys.argv[1])
JS="""()=>{const q=s=>document.querySelector(s);const r=e=>{const c=getComputedStyle(e);const b=e.getBoundingClientRect();return [Math.round(b.height*10)/10, c.borderTopLeftRadius]};
return {pill:r(q('.voice-pill')),bezel:r(q('.voice-pill-bezel')),bead:r(q('.voice-pill-bead')),canvas:r(q('.voice-pill canvas')),composer:r(q('.chat-composer')),send:r(q('.chat-send'))}}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"])
    for w in (1440,390):
        ctx=b.new_context(viewport={"width":w,"height":900 if w>500 else 844},permissions=["microphone"]); pg=ctx.new_page()
        pg.goto("http://127.0.0.1:6010"); pg.wait_for_timeout(2500)
        print(w,"idle",pg.evaluate(JS))
        pg.evaluate("""()=>{const s=document.querySelector('.voice-status');s.dataset.active='true';s.innerHTML='<span class="voice-status-text">Sending… Brief me on what needs attention today and next steps</span><button class="btn small">Cancel</button><button class="btn small">Edit</button>';document.querySelector('.chat-composer').dataset.pending='true'}""")
        pg.wait_for_timeout(300); pg.screenshot(path=str(out/f"pending-sim-{w}.png"),clip={"x":0,"y":330 if w>500 else 340,"width":w,"height":170})
        ctx.close()
        ctx=b.new_context(viewport={"width":w,"height":900 if w>500 else 844},permissions=["microphone"]); pg=ctx.new_page()
        pg.goto("http://127.0.0.1:6010"); pg.wait_for_timeout(2500)
        pg.locator(".voice-gem-button").click(); pg.wait_for_timeout(1500)
        print(w,"covered",pg.evaluate(JS.replace(".chat-send","button")))
        ctx.close()
    b.close()
