import sys, io, json
from pathlib import Path
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
def frames_gif(frames, path, ms):
    imgs=[Image.open(io.BytesIO(f)).convert("P", palette=Image.ADAPTIVE) for f in frames]
    imgs[0].save(path, save_all=True, append_images=imgs[1:], duration=ms, loop=0, optimize=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream"])
    ctx = b.new_context(viewport={"width":1440,"height":900}, permissions=["microphone"])
    pg = ctx.new_page()
    pg.goto("http://127.0.0.1:6010"); pg.wait_for_timeout(2500)
    clip={"x":380,"y":390,"width":680,"height":100}
    gem = pg.locator(".voice-gem-button")
    box = gem.bounding_box()
    pg.mouse.move(10,10); pg.wait_for_timeout(300)
    frames=[pg.screenshot(clip=clip)]
    scales=[]
    pg.mouse.move(box["x"]+24, box["y"]+24)
    for i in range(22):
        scales.append(float(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.voice-pill')).scale)")))
        frames.append(pg.screenshot(clip=clip)); 
    print("hover scales peak/final", max(scales), scales[-1])
    pg.mouse.move(10,10)
    for i in range(10): frames.append(pg.screenshot(clip=clip))
    print("after leave", pg.evaluate("getComputedStyle(document.querySelector('.voice-pill')).scale"))
    frames_gif(frames, out/"hover.gif", 60)
    # listening: grow
    pg.mouse.move(box["x"]+24, box["y"]+24)
    gem.click()
    lf=[]
    for i in range(14): lf.append(pg.screenshot(clip={"x":330,"y":672,"width":780,"height":110}))
    pg.wait_for_timeout(500)
    lf2=[pg.screenshot(clip={"x":330,"y":672,"width":780,"height":110}) for i in range(40)]
    frames_gif(lf+lf2, out/"listening.gif", 70)
    # vertical vs horizontal motion (global Lucas-Kanade on pill interior)
    arr=[np.asarray(Image.open(io.BytesIO(f)).convert("L"),dtype=np.float32) for f in lf2]
    U=V=0;n=0; ex=ey=0
    for a,c in zip(arr,arr[1:]):
        Iy,Ix=np.gradient((a+c)/2); It=c-a
        m=(slice(25,85),slice(60,720))
        ix,iy,it=Ix[m].ravel(),Iy[m].ravel(),It[m].ravel()
        A=np.array([[ (ix*ix).sum(),(ix*iy).sum()],[(ix*iy).sum(),(iy*iy).sum()]]); bb=-np.array([(ix*it).sum(),(iy*it).sum()])
        u,v=np.linalg.lstsq(A+1e-3*np.eye(2),bb,rcond=None)[0]
        U+=abs(u);V+=abs(v);n+=1
        # temporal-change energy projected: rows vs columns profile change
        ey+=np.abs(np.diff(a.mean(axis=1))-np.diff(c.mean(axis=1))).sum(); ex+=np.abs(np.diff(a.mean(axis=0))-np.diff(c.mean(axis=0))).sum()
    print(f"mean |u|={U/n:.4f} |v|={V/n:.4f} px/frame; row-profile change {ey:.1f} vs column-profile change {ex:.1f}")
    pg.screenshot(path=str(out/"listening-1440.png"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(800)
    ctx.close()
    ctx = b.new_context(viewport={"width":390,"height":844}, permissions=["microphone"], has_touch=True)
    pg = ctx.new_page(); pg.goto("http://127.0.0.1:6010"); pg.wait_for_timeout(2500)
    pg.locator(".voice-gem-button").click(); pg.wait_for_timeout(900)
    pg.screenshot(path=str(out/"listening-390.png"))
    # tap the pill to stop
    pg.locator(".voice-cover-hit").click(); pg.wait_for_timeout(1500)
    print("after tap state:", pg.evaluate("document.querySelector('.voice-pill').dataset.state"), pg.evaluate("document.querySelector('.voice-pill').dataset.covered"))
    pg.screenshot(path=str(out/"after-stop-390.png"))
    ctx.close(); b.close()
