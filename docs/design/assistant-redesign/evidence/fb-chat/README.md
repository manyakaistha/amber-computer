# fb-chat: composer, voice gem and chat controls

Branch `design/assistant-redesign--fb-chat` (base e7a5c76). All shots are after-state; no before set was captured.
Chat replies in `after-thread-jump-*` and `after-explain-drawer-*` are mocked (`page.route`) because Codex chat quota is exhausted; the screenshots show layout only.

| Feedback | Result |
|---|---|
| Gem hover | `scale` spring: peak 1.139, settles 1.085 (sampled), eases to 1.0 on leave. Same spring on focus-visible and on every circle button. No scale under reduced motion. See `hover.gif`. |
| Composer | 60px single-line pill (radius 30, round corners, recessed well kept). Grows to 6 lines, radius stays 30. Gem (48) and send (42/44) sit inside the right end. |
| Covered pill | Exactly the composer's size (60px). Layers measured at rest: gem 48/24 > bezel 36/18 > bead/canvas 36/18; covered 60/30 > 48/24 > 48/24. Spring grow is subtler (zeta .85, <=1.2% overshoot). |
| Text capsules | Listening/Transcribing/Stop/Esc capsules removed. Click or tap on the pill stops (`.voice-cover-hit`), Esc stops, sr-only live region kept. Pending-send shows transcript + Cancel/Edit inside the pill. |
| Colours/motion | Idle teal-green, listening/transcribing blue-indigo, speaking cyan-sky. Standing vertical waves driven by the smoothed mic level. Measured on `listening.gif` frames: global Lucas-Kanade \|v\|=0.29 vs \|u\|=0.11 px/frame; row-profile change 3.8x column-profile change. |
| Mute button | Removed. Tapping the gem while speaking stops speech. |
| Jump to latest | 40px circle, down arrow, aria-label "Jump to latest message", above composer centre. |
| New conversation | 40px circular + in the left floating cluster beside History, with tooltip and aria-label. On <=920px it floats alone while in a thread (top bar owns History). |
| Explain it to me | App.tsx bumps `explainNonce`; Conversation opens and sends `Explain <job title>` at once with `page_context` (job_id, view, request_id). Verified on both buttons: the POST body carried the message and context. |
| Consistency | `CircleButton` (`src/conversation/CircleButton.tsx`) + `.circle-btn` CSS: one recess, one focus ring, one hover spring. Sizes: gem 48, send 42 (44 touch), jump 40, rail 40. |

Not run (per owner direction): pytest, `verify_*` scripts and `capture_assistant_ui.py`; they still reference removed UI (`.voice-cover-stop`, `.voice-cover-status`, Mute voice, "Jump to latest" button name, `.thread-tools`) and need updating before they run.
`tools/` holds the throwaway Playwright scripts used for these shots (run with playwright 1.57).
