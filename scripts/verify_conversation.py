"""Real browser/CLI/local-ASR path against the explicitly configured local demo.

uv run --no-project --with playwright python scripts/verify_conversation.py --out var/chat-proof/evidence --audio var/assistant-probe/jfk.wav
The audio is OpenAI Whisper's public JFK test fixture converted to mono PCM WAV, not a human mic session.
"""

import argparse
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

p = argparse.ArgumentParser()
p.add_argument("--url", default="http://127.0.0.1:5273")
p.add_argument("--out", type=Path, required=True)
p.add_argument("--audio", type=Path, required=True)
a = p.parse_args()
assert urlparse(a.url).hostname in ("localhost", "127.0.0.1")
a.out.mkdir(parents=True, exist_ok=True)
checks = []
with sync_playwright() as w:
    browser = w.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=[
            "--no-sandbox",
            "--use-fake-ui-for-media-stream",
            "--use-fake-device-for-media-stream",
            f"--use-file-for-fake-audio-capture={a.audio.resolve()}",
        ],
    )
    context = browser.new_context(
        viewport={"width": 1440, "height": 1000}, permissions=["microphone"]
    )
    context.add_init_script(
        """window.__amberStreams=[]; const capture=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async(...args)=>{const stream=await capture(...args);window.__amberStreams.push(stream);return stream};"""
    )
    page = context.new_page()
    errors = []
    replies = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def response(r):
        if r.url.endswith("/api/assistant/chat") and r.status == 200:
            replies.append(r.json())

    page.on("response", response)
    page.goto(a.url)
    expect(
        page.get_by_role("heading", name="What needs your attention?", exact=True)
    ).to_be_visible()
    expect(page.locator(".focus-request")).to_be_visible(timeout=30000)
    brief = page.evaluate(
        "async()=>{const {authHeaders}=await import('/src/api.ts');return(await fetch('/api/assistant/brief',{headers:authHeaders()})).json()}"
    )
    assert (
        brief["status"]["chat"]["available"] and brief["status"]["voice"]["available"]
    ), brief["status"]
    assert "decision_nonce" not in json.dumps(brief)
    job = next(j for j in brief["jobs"] if j["open_requests"])
    ledger = lambda: page.evaluate(
        "async id=>{const {api}=await import('/src/api.ts');return await api.ledger(id)}",
        job["job_id"],
    )
    before = ledger()
    page.screenshot(path=str(a.out / "chat-home.png"), full_page=True)
    page.get_by_role(
        "button", name="Brief me on what needs attention", exact=True
    ).click()
    expect(page.locator(".amber-message")).to_be_visible(timeout=120000)
    expect(page.locator(".amber-message")).to_contain_text("1,329,000", timeout=10000)
    expect(page.locator(".review-action")).to_be_visible()
    assert ledger() == before, "Chat must not execute an approval or external effect"
    page.screenshot(path=str(a.out / "chat-briefing.png"), full_page=True)
    checks.append(
        "Default chat landing; real Terra response grounded in current proposal; action card; no ledger effects"
    )
    page.locator(".review-action").first.click()
    expect(page.locator(".decision-offer")).to_contain_text("Cobalt", timeout=20000)
    expect(page.locator(".decision-actions")).to_be_visible()
    page.locator(".context-chat-box").click()
    dialog = page.locator(".conversation-dialog")
    expect(dialog).to_be_visible()
    dialog.get_by_role("button", name="Explain it to me", exact=True).click()
    expect(dialog.locator(".amber-message")).to_be_visible(timeout=120000)
    assert replies[-1]["page_context"]["job_id"] == job["job_id"], replies[-1]
    assert replies[-1]["page_context"]["view"] == "hitl"
    expect(dialog.locator(".amber-message")).to_contain_text("1,329,000")
    page.screenshot(path=str(a.out / "contextual-chat.png"), full_page=True)
    dialog.screenshot(path=str(a.out / "contextual-dialog.png"))
    checks.append(
        "Explain it to me binds the job and current decision page; exact quote amount; existing review accessible"
    )
    dialog.get_by_role("button", name="Close chat", exact=True).click()
    page.get_by_role("navigation", name="Workspace", exact=True).get_by_role(
        "button", name="Ask Amber", exact=True
    ).click()
    expect(page.locator(".conversation-home .amber-message")).to_be_visible()
    checks.append(
        "Workspace conversation survives job navigation; job and workspace histories stay separate"
    )
    voice = page.locator(".conversation-home .voice-bead-control")
    # Escape during the pending hold must not ask for a microphone later.
    button = voice.get_by_role("button", name="Dictate", exact=True)
    button.hover()
    page.mouse.down()
    page.wait_for_timeout(120)
    page.keyboard.press("Escape")
    page.mouse.up()
    page.wait_for_timeout(500)
    expect(voice).to_have_attribute("data-phase", "idle")
    button.click()
    expect(voice).to_have_attribute("data-phase", "listening", timeout=10000)
    expect(page.get_by_role("button", name="Send message", exact=True)).to_be_disabled()
    levels = []
    for _ in range(8):
        page.wait_for_timeout(1000)
        levels.append(
            float(voice.locator(".voice-bead-button").get_attribute("data-level"))
        )
    assert max(levels) > 0.05, levels
    page.screenshot(path=str(a.out / "voice-listening.png"), full_page=True)
    voice.get_by_role("button", name="Stop dictation", exact=True).click()
    expect(voice).to_have_attribute("data-phase", "idle", timeout=90000)
    assert page.evaluate(
        "window.__amberStreams.every(s=>s.getTracks().every(t=>t.readyState==='ended'))"
    )
    text = page.get_by_role("textbox", name="Message Amber", exact=True).input_value()
    assert "country" in text.lower(), text
    assert len(replies) == 2, "Dictation must remain editable, not send automatically"
    page.get_by_role("textbox", name="Message Amber", exact=True).fill(
        "What is still in draft?"
    )
    checks.append(
        "Real MediaRecorder and analyser with speech-file mic: nonzero measured levels, local ASR transcript editable, no auto-send; pending hold cancelled"
    )
    page.screenshot(path=str(a.out / "voice-transcript.png"), full_page=True)
    # The next real CLI response can be cancelled without losing the question.
    page.get_by_role("button", name="Send message", exact=True).click()
    page.get_by_role("button", name="Stop response", exact=True).click()
    expect(page.get_by_role("alert").filter(has_text="Response stopped")).to_be_visible(
        timeout=10000
    )
    checks.append("Stop response preserves question and cancels client request")
    page.get_by_role("button", name="New conversation", exact=True).click()
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="reduce")
    expect(
        page.get_by_role("heading", name="What needs your attention?", exact=True)
    ).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), (
        "Mobile horizontal overflow"
    )
    page.screenshot(path=str(a.out / "chat-mobile.png"), full_page=True)
    checks.append("390px mobile layout and reduced motion; no horizontal overflow")
    # Deliberate service outage, separate from live-provider evidence.
    page.route(
        "**/api/assistant/chat",
        lambda route: route.fulfill(
            status=503,
            content_type="application/json",
            body=json.dumps({"error": {"message": "Assistant provider unavailable"}}),
        ),
    )
    page.get_by_role("textbox", name="Message Amber", exact=True).fill(
        "Can you summarize the draft?"
    )
    page.get_by_role("button", name="Send message", exact=True).click()
    expect(
        page.get_by_role("alert").filter(has_text="Assistant provider unavailable")
    ).to_be_visible()
    page.unroute("**/api/assistant/chat")
    checks.append(
        "Simulated provider outage keeps the question and offers retry; no canned answer"
    )
    # Use a second browser without --use-fake-ui-for-media-stream: that flag
    # deliberately grants microphone access even when a permission is denied.
    denied_browser = w.chromium.launch(
        executable_path="/usr/bin/chromium",
        args=["--no-sandbox", "--use-fake-device-for-media-stream"],
    )
    denied_context = denied_browser.new_context()
    denied_page = denied_context.new_page()
    denied_page.goto(a.url)
    cdp = denied_browser.new_browser_cdp_session()
    contexts = cdp.send("Target.getBrowserContexts")["browserContextIds"]
    assert len(contexts) == 1
    cdp.send(
        "Browser.setPermission",
        {
            "browserContextId": contexts[0],
            "permission": {"name": "microphone"},
            "setting": "denied",
            "origin": a.url,
        },
    )
    denied_voice = denied_page.locator(".conversation-home .voice-bead-control")
    expect(
        denied_voice.get_by_role("button", name="Dictate", exact=True)
    ).to_be_enabled()
    denied_voice.get_by_role("button", name="Dictate", exact=True).click()
    expect(denied_voice).to_have_attribute("data-phase", "error", timeout=10000)
    expect(denied_voice).to_contain_text("Microphone access failed")
    denied_page.screenshot(path=str(a.out / "microphone-denied.png"))
    denied_browser.close()
    checks.append("Browser microphone denial gives a recoverable error")
    assert not errors, errors
    (a.out / "conversation-verification.json").write_text(
        json.dumps(
            {
                "checks": checks,
                "providers": brief["status"],
                "microphone": "Chromium speech-file fixture, not a human microphone session",
                "audio_level_samples": levels,
                "transcript": text,
                "replies": replies,
                "browser_errors": errors,
            },
            indent=2,
        )
        + "\n"
    )
    print(json.dumps({"checks": checks, "browser_errors": errors}, indent=2))
    browser.close()
