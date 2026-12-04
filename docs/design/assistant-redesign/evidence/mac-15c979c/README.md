# Mac live re-verification at `15c979c`

This run used the merged head `15c979c`, which combines the deeper depth pass (`neo2`) with the Codex timeout retry (`final-503`). It ran on the Mac Mini on 4 Dec 2026, with a fresh demo for each run: `scripts/demo.py --manual-rev-b --ui dev` with `AMBER_ASSISTANT_PROVIDER=codex` (gpt-6.1-terra) and `AMBER_TRANSCRIPTION_PROVIDER=local` (faster-whisper tiny.en), on ports 9120/9130/5583.

| Check | Command | Result |
| --- | --- | --- |
| Build | `npm run build --prefix apps/mission_control` | PASS |
| Focused backend tests | `uv run --all-packages pytest -q evals/test_assistant_providers.py evals/test_assistant_disconnect.py evals/test_e1_enterprise_auth.py evals/test_assistant_agentic.py evals/test_assistant_claim_guard.py` | PASS (98 passed) |
| Live UI capture at 1440, 820 and 390 | `scripts/capture_assistant_ui.py --audio var/voice_sample.wav` | PASS. 0 live chat 503s; 1 deliberate simulated 503 ([capture-summary.json](capture-summary.json)) |
| Voice dictation, voice confirm and typed confirm | `scripts/verify_conversation.py --audio <"Confirm." clip>` | PASS on a fresh demo ([conversation-verification.json](conversation-verification.json)). Voice-confirm effects: 0. Drafts after typed confirm and stale replay: 1. Stale replay: 409. Browser errors: none. |

This closes the `verify_conversation.py` check that omarchy left INCONCLUSIVE because of Codex quota (see [final-503](../final-503/README.md)).

Getting there took two failed attempts, both caused by the setup rather than by Amber:

1. The first attempt reused the demo the capture had already run against. The capture's typed confirm had already approved the only pending Cobalt request, so the script found no request to work with. Each verifier needs a fresh demo.
2. The macOS `say` default voice was transcribed as "Confern.", and the Daniel voice as "Concern." The script correctly rejected that text as a confirmation. The Samantha voice at 140 wpm transcribed as "Confirm" and was used for the passing run.

Screenshots: [home](home-1440.png), [mobile home](home-390.png), [thread](thread-1440.png), [money review](money-review-1440.png), [mobile money review](money-review-390.png), [receipt](receipt-1440.png), [inbox](inbox-1440.png) and [job](job-1440.png).

Sample size: one capture run and one conversation run on the Mac. That adds 1 more run with 0 live 503s to omarchy's 3 runs after the fix, which is still a small sample for an intermittent fault.
