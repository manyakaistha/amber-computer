"""Capture and verify the redesigned Amber assistant UI at 1440x1000, 820x960, and 390x844."""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

SIZES = [(1440, 1000), (820, 960), (390, 844)]
BRIEF_PROMPT = "What needs my review? Show the current supplier decision and suggest next steps."
MONEY_PROMPT = "Stage the Cobalt Switchgear approval. Show the current evidence and tell me what confirming will do."


def ensure_audio_fixture(audio_path: Path) -> Path:
    if audio_path.exists():
        return audio_path
    audio_path.parent.mkdir(parents=True, exist_ok=True)
    raw_aiff = audio_path.with_suffix(".raw.aiff")
    if shutil.which("say") and shutil.which("ffmpeg"):
        subprocess.run(
            [
                "say",
                "-v",
                "Samantha",
                "-o",
                str(raw_aiff),
                "Brief me on what needs attention.",
            ],
            check=True,
        )
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_aiff),
                "-af",
                "adelay=300|300,apad=pad_dur=2.2",
                "-ar",
                "48000",
                "-ac",
                "1",
                "-c:a",
                "pcm_s16le",
                str(audio_path),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        raw_aiff.unlink(missing_ok=True)
        return audio_path
    raise FileNotFoundError(
        f"Audio fixture not found at {audio_path} and say/ffmpeg unavailable to generate one."
    )


def assert_layout(page, name: str, width: int) -> None:
    metrics = page.evaluate(
        """() => {
            const doc = document.documentElement;
            const main = document.querySelector("main");
            const newJob = document.querySelector(".topbar-new");
            const activity = document.querySelector(".activity-trigger");
            const navButtons = [...document.querySelectorAll(".topbar-nav button")];
            const navTops = navButtons.map((b) => Math.round(b.getBoundingClientRect().top));
            const navWrap = navTops.length > 1 && (Math.max(...navTops) - Math.min(...navTops) > 4);
            const navOverflow = navButtons.some((b) => b.getBoundingClientRect().right > innerWidth + 1);
            return {
                docOverflow: doc.scrollWidth > innerWidth + 1,
                mainOverflow: main ? main.scrollWidth > main.clientWidth + 1 : false,
                newJobClipped: newJob ? newJob.getBoundingClientRect().right > innerWidth + 1 : false,
                activityOverlap: (activity && main) ? activity.getBoundingClientRect().top < main.getBoundingClientRect().bottom - 1 : false,
                navWrap,
                navOverflow,
                docScrollWidth: doc.scrollWidth,
                innerWidth,
            };
        }"""
    )
    assert not metrics["docOverflow"], (name, width, metrics)
    assert not metrics["mainOverflow"], (name, width, metrics)
    assert not metrics["newJobClipped"], (name, width, metrics)
    assert not metrics["activityOverlap"], (name, width, metrics)
    assert not metrics["navWrap"], (name, width, metrics)
    assert not metrics["navOverflow"], (name, width, metrics)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--audio", type=Path, default=Path("var/voice_sample.wav"))
    parser.add_argument("--url", default="http://127.0.0.1:5323")
    args = parser.parse_args()
    assert urlparse(args.url).hostname in ("localhost", "127.0.0.1")
    args.out.mkdir(parents=True, exist_ok=True)
    audio = ensure_audio_fixture(args.audio)

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(
            args=[
                "--use-fake-ui-for-media-stream",
                "--use-fake-device-for-media-stream",
                f"--use-file-for-fake-audio-capture={audio.resolve()}",
            ],
        )
        context = browser.new_context(
            viewport={"width": 1440, "height": 1000},
            permissions=["microphone"],
        )
        page = context.new_page()
        errors: list[str] = []
        page.on("pageerror", lambda error: errors.append(f"pageerror: {error}"))

        def shot(target, name: str, width: int) -> None:
            assert_layout(target, name, width)
            target.screenshot(path=str(args.out / f"{name}-{width}.png"))

        def capture(name: str, anchor: str | None = None) -> None:
            for width, height in SIZES:
                page.set_viewport_size({"width": width, "height": height})
                page.wait_for_timeout(100)
                if anchor:
                    page.locator(anchor).last.scroll_into_view_if_needed()
                shot(page, name, width)
            page.set_viewport_size({"width": 1440, "height": 1000})

        def ask(prompt: str) -> tuple[int, dict]:
            page.get_by_role("textbox", name="Message Amber").fill(prompt)
            with page.expect_response(
                lambda response: response.url.endswith("/api/assistant/chat"),
                timeout=120000,
            ) as event:
                page.get_by_role("button", name="Send message").click()
            status = event.value.status
            body = event.value.json()
            if status == 200:
                expect(page.locator(".amber-message").last).to_be_visible()
            page.wait_for_timeout(500)
            return status, body

        def ledger(job_id: str) -> list[dict]:
            return page.evaluate(
                "async job=>{const {api}=await import('/src/api.ts');return await api.ledger(job)}",
                job_id,
            )

        # 1. Home stage (only hero pill, no compact pill, no rail)
        page.goto(args.url)
        expect(page.locator(".home-request").first).to_be_visible(timeout=45000)
        expect(page.locator(".history-rail")).to_have_count(0)
        expect(page.locator(".voice-pill")).to_have_count(1)
        expect(page.locator(".compact-voice")).to_have_count(0)
        capture("home")

        # 2. Mid-transition (hero pill shrinking into composer)
        for width, height in SIZES:
            mctx = browser.new_context(
                viewport={"width": width, "height": height},
                permissions=["microphone"],
            )
            motion = mctx.new_page()
            motion.on("pageerror", lambda error: errors.append(f"transition pageerror: {error}"))
            motion.goto(args.url)
            expect(motion.locator(".hero-voice button")).to_be_visible(timeout=20000)
            motion.locator(".hero-voice button").click()
            expect(motion.locator(".voice-status")).to_contain_text("Listening", timeout=15000)
            motion.evaluate(
                """() => {
                    for (const animation of document.getAnimations()) {
                        if (animation.effect?.getTiming().duration === 420) {
                            animation.pause();
                            animation.currentTime = 90;
                        }
                    }
                }"""
            )
            shot(motion, "transition", width)
            mctx.close()

        # 3. Jobs, Job detail (+ contextual Stop/Retry), Inbox, Connections
        nav = page.get_by_role("navigation", name="Workspace", exact=True)
        nav.get_by_role("button", name="Jobs", exact=True).click()
        expect(page.locator(".job-record").filter(has_text="Procure")).to_contain_text("decision to review")
        capture("jobs")

        page.locator(".job-record").filter(has_text="Procure").click()
        expect(page.locator(".job-overview")).to_contain_text("1,329,000", timeout=30000)
        capture("job")

        page.get_by_role("button", name="Explain it to me", exact=True).click()
        dialog = page.get_by_role("dialog", name="Ask Amber in context")
        expect(dialog).to_be_visible()
        expect(dialog.locator(".context-chat-heading")).to_contain_text("Procure")
        with page.expect_request(lambda request: request.url.endswith("/api/assistant/chat")) as contextual:
            dialog.get_by_role("button", name="Explain it to me").click()
        ctx_body = contextual.value.post_data_json
        assert ctx_body["page_context"]["job_id"] and ctx_body["page_context"]["request_id"], ctx_body
        assert ctx_body["input_mode"] == "text", ctx_body
        dialog.get_by_role("button", name="Stop", exact=True).click()
        expect(dialog.get_by_role("alert")).to_contain_text("Response stopped.")
        expect(dialog.get_by_role("button", name="Retry")).to_be_visible()
        dialog.get_by_role("button", name="Close chat").click()

        nav.get_by_role("button", name="Inbox").click()
        expect(page.locator(".decision-offer")).to_contain_text("1,329,000", timeout=30000)
        capture("inbox")

        nav.get_by_role("button", name="Connections").click()
        expect(page.get_by_role("heading", name="Messages awaiting assignment")).to_be_visible()
        expect(page.get_by_text("No sends to reconcile")).to_be_visible()
        capture("connections")

        # 4. Simulated 503 unavailable state
        nav.get_by_role("button", name="Ask Amber").click()
        page.route(
            "**/api/assistant/chat",
            lambda route: route.fulfill(
                status=503,
                content_type="application/json",
                body=json.dumps({"error": {"message": "Assistant provider unavailable"}}),
            ),
        )
        status_503, _ = ask("What needs my review?")
        assert status_503 == 503
        expect(page.get_by_role("alert").filter(has_text="Amber can’t answer right now.")).to_be_visible()
        expect(page.get_by_role("button", name="Retry")).to_be_visible()
        shot(page, "unavailable", 1440)
        page.unroute("**/api/assistant/chat")
        page.goto(args.url)
        expect(page.locator(".home-request").first).to_be_visible(timeout=30000)

        # 4b. Voice pending-send window verification (real local faster-whisper transcription)
        vctx = browser.new_context(
            viewport={"width": 1440, "height": 1000},
            permissions=["microphone"],
        )
        vpage = vctx.new_page()
        vpage.on("pageerror", lambda error: errors.append(f"voice pageerror: {error}"))
        vpage.goto(args.url)
        expect(vpage.locator(".hero-voice button")).to_be_visible(timeout=20000)
        vpage.locator(".hero-voice button").click()
        expect(vpage.locator(".voice-status")).to_contain_text("Sending…", timeout=60000)
        expect(vpage.locator(".voice-status").get_by_role("button", name="Cancel")).to_be_visible()
        expect(vpage.locator(".voice-status").get_by_role("button", name="Edit")).to_be_visible()
        shot(vpage, "voice-pending", 1440)
        vpage.locator(".voice-status").get_by_role("button", name="Edit").click()
        expect(vpage.get_by_role("textbox", name="Message Amber")).not_to_be_empty()
        voice_transcribed_text = vpage.get_by_role("textbox", name="Message Amber").input_value()
        vctx.close()

        # 5. Live chat thread + action card + suggestions + money review + history + receipt + stale
        status_code, reply = ask(BRIEF_PROMPT)
        live_summary: dict[str, object] = {
            "chat_status": status_code,
            "voice_transcribed_text": voice_transcribed_text,
        }
        if status_code == 503:
            expect(page.get_by_role("alert").filter(has_text="Amber can’t answer right now.")).to_be_visible()
            capture("thread")
            live_summary["live_chat"] = "unavailable_503"
        else:
            assert status_code == 200, (status_code, reply)
            expect(page.locator(".answer-summary").last).to_contain_text("1,329,000")
            expect(page.locator(".assistant-card").first).to_be_visible()
            expect(page.locator(".chat-suggestions").last).to_be_visible()
            capture("thread", ".chat-suggestions")

            # Stage money action
            s1, first = ask(MONEY_PROMPT)
            assert s1 == 200 and first["thread_id"] == reply["thread_id"], (s1, first)
            first_card = page.locator(".money-card").last
            if first_card.get_by_role("button", name="Review", exact=True).is_visible():
                first_card.get_by_role("button", name="Review", exact=True).click()
            expect(first_card.get_by_role("button", name="Confirm", exact=True)).to_be_enabled()
            expect(first_card).to_contain_text("1,329,000")
            expect(first_card).to_contain_text("Voice can’t confirm")
            capture("money-review", ".money-card")

            # Start a second thread so the rail has 2+ threads
            page.get_by_role("button", name="New conversation").click()
            s2, second = ask(MONEY_PROMPT)
            assert s2 == 200 and second["thread_id"] != first["thread_id"], (s2, second)
            second_card = page.locator(".money-card").last
            if second_card.get_by_role("button", name="Review", exact=True).is_visible():
                second_card.get_by_role("button", name="Review", exact=True).click()
            expect(second_card.get_by_role("button", name="Confirm", exact=True)).to_be_enabled()

            # Reload -> history persists -> capture history rail at all 3 viewports
            page.reload()
            for width, height in SIZES:
                page.set_viewport_size({"width": width, "height": height})
                page.get_by_role("button", name="Recent chats").click()
                expect(page.locator(".history-items button")).to_have_count(2)
                shot(page, "history", width)
                page.keyboard.press("Escape")
            page.set_viewport_size({"width": 1440, "height": 1000})

            page.get_by_role("button", name="Recent chats").click()
            page.locator(".history-items button").filter(has_text=MONEY_PROMPT[:60]).first.click()
            expect(page.locator(".money-card").last.get_by_role("button", name="Confirm", exact=True)).to_be_enabled()

            # Verify voice never confirms money (POST /execute with input_mode: "voice" -> 403/400)
            money_action = next(action for action in second["actions"] if action["money"])
            voice_exec_status = page.evaluate(
                """async ({id, threadId}) => {
                    const {authHeaders} = await import('/src/api.ts');
                    const r = await fetch(`/api/assistant/actions/${encodeURIComponent(id)}/execute`, {
                        method: 'POST',
                        headers: authHeaders({'Content-Type': 'application/json'}),
                        body: JSON.stringify({thread_id: threadId, confirm: true, input_mode: 'voice'})
                    });
                    return r.status;
                }""",
                {"id": money_action["id"], "threadId": second["thread_id"]},
            )
            assert voice_exec_status in (400, 403), voice_exec_status

            # Typed confirm executes once and shows receipt
            job_id = money_action["job_id"]
            before = ledger(job_id)
            s_ok, approved = ask("confirm")
            assert s_ok == 200
            (receipt,) = approved["executed"]
            assert receipt["status"] == "APPROVED" and receipt["job_id"] == job_id, receipt
            expect(page.locator(".chat-receipt").last).to_contain_text("approved")
            capture("receipt", ".chat-receipt")
            expect(page.locator(".money-card").last.get_by_role("button", name="Confirm", exact=True)).to_have_count(0)
            _, repeated = ask("confirm")
            assert not repeated.get("executed"), repeated
            after = ledger(job_id)
            before_drafts = [entry for entry in before if entry["action"] == "create_po_draft"]
            after_drafts = [entry for entry in after if entry["action"] == "create_po_draft"]
            assert len(after_drafts) == len(before_drafts) + 1, after_drafts

            # Earlier thread's staged money action now hits 409 STALE
            page.get_by_role("button", name="Recent chats").click()
            page.locator(".history-items button").filter(has_text=BRIEF_PROMPT).click()
            original_card = page.locator(".money-card").last
            try_confirm = original_card.get_by_role("button", name="Confirm", exact=True)
            expect(try_confirm).to_be_enabled()
            with page.expect_response(lambda response: response.url.endswith("/execute")) as stale_resp:
                try_confirm.click()
            assert stale_resp.value.status == 409 and stale_resp.value.json()["error"]["code"] == "STALE"
            expect(original_card).to_contain_text("Superseded")
            capture("stale", ".money-card")
            assert ledger(job_id) == after
            original_card.get_by_role("button", name="Open current review").click()
            expect(page.get_by_role("heading", name="Review requests")).to_be_visible()
            live_summary["live_chat"] = "ok"
            live_summary["voice_confirm_rejected_status"] = voice_exec_status

        assert not errors, errors
        (args.out / "capture-summary.json").write_text(
            json.dumps(live_summary, indent=2) + "\n", encoding="utf-8"
        )
        print(json.dumps(live_summary, indent=2))
        browser.close()


if __name__ == "__main__":
    main()
