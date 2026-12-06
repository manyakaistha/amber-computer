# Amber redesign — independent UX and accessibility review

Reviewed `67adf0b` in two fresh local demos with Playwright at 1440×1000, 820×960 and 390×844. Screenshots: `/Users/manyakaistha/.t3/worktrees/KayaAI-Amber Hackathon/t3-7fa87d80-0e56f23bc233891a/var/ux-review/screenshots`.

## Blocker

- **EXECUTED — Voice keyboard focus is lost.** On home, focus the named “Talk to Amber” button and press Enter: the hero is removed and focus becomes `BODY`, including when the pending-send window appears. The two-second Cancel/Edit controls therefore cannot be reliably reached from the activation point by keyboard. Evidence: `voice-keyboard.png`, `probe.log`. In `Conversation.tsx`, transfer focus from the hero to the compact pill when it is replaced; provide an immediately reachable, focus-managed way to cancel or edit without making the timer inaccessible.

## Important

- **EXECUTED — Receipt disappears after reload.** Tapping Confirm returned HTTP 200 with an APPROVED receipt, and the card displayed it. After reload and reopening that conversation, the same card showed only “Completed.” without a receipt. Evidence: `tap-receipt.png`, `tap-reloaded.png`, `tap.log`. Persist and restore the receipt with the completed action; in `ActionCard.tsx` do not assert completion without an actual receipt, and surface a recoverable status when it is unavailable.
- **READ — New answers are not announced.** `Conversation.tsx` renders `.amber-message` into `.chat-transcript` without a live region or focus move. The temporary “Reading your workspace…” status is removed when the answer arrives, so its content has no announcement mechanism. Add a persistent polite live region that announces the new answer summary and completion without rereading the entire transcript; test with a screen reader. The pending voice state has `role="status"`, but its actual announcement was not tested with assistive technology.
- **EXECUTED — Small touch targets.** At 390px with touch emulation, Send and history buttons measured 40×44px; New job and Search 36×44px; Activity 143×36px; Jobs 38×44px. Evidence: `probe.log`, `mobile-independent.png`. In `design.css` `.btn.icon-only`, `shell/shell.css` and the topbar rules, give interactive hit areas at least 44×44px without crowding adjacent controls.
- **READ — The chat opens on microphone activation, before speech.** `Conversation.tsx` sets `voiceThread` as soon as `voice.state === "listening"`; the owner asked for the transition when the user starts speaking. Expose the hook’s speech-onset signal and trigger the shared transition then, while retaining an accessible listening/cancel state on home.

## Polish

- **EXECUTED — Transcription needs an easy correction path.** The fake-mic recording “Brief me on what needs attention” was transcribed as “Breathe me on what needs attention.” Edit worked, but the short two-second automatic-send window compounds recognition errors. Evidence: `voice-pending-1440.png`, `capture-summary.json`. Preserve a prominent correction path and consider allowing the user to pause or extend the pending window accessibly.
- **EXECUTED — A review card includes navigation instruction instead of useful consequence.** The answer card says “Open the current review or job details” immediately above “Review request.” Evidence: `thread-1440.png`. In the server-provided review action consequence rendered by `ActionCard.tsx`, replace this navigation instruction with the decision or omit it when it adds no information.

## Verified behavior and limits

- Typed chat produced a structured answer, contextual action and suggested tasks; history reopened across reload. Staging, typed confirmation, a single receipt, voice confirmation rejection (403), and stale replay (409, no additional ledger write) ran against the demo. A separate fresh demo confirmed the card by tapping. The draft language in the exercised views described an unissued draft; no claim is made about every possible response.
- Real local transcription reached the pending window; Edit populated the composer and Cancel prevented a send. A tracked microphone stream was `ended` when native `speechSynthesis.speak` was called. Headless Chromium did not emit an observable speech-end event during the 10-second observation, so audible output and automatic listening resumption remain unverified.
- At reduced motion, the observed activation had no active animations. The pill, composer, navigation and action controls had accessible names in the tested paths; focus loss above prevented a complete keyboard-only voice-flow sign-off. Screen-reader announcements and exhaustive focus order remain unverified.
- Computed WCAG contrast from the design colors: primary text on canvas 13.17:1; secondary text on canvas 6.66:1; secondary text on surface 7.17:1; white on primary teal 8.58:1; muted text on surface 5.50:1; focus color on surface 5.00:1. These are sampled opaque color pairs, not a full visual audit.
- Inbox, Jobs, job detail and Connections share the redesigned card and button language in the captures. The demo processes were stopped. No tracked files were edited.
