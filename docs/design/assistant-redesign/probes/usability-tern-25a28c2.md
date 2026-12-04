# Usability probe of Tern at 25a28c2 (manager walkthrough)

Branch `design/assistant-redesign--probe-tern`, head `25a28c2` (Tern rename and swept-wing icon). Findings only; no app code was changed.

## Method

- Demo: `scripts/demo.py` in deterministic replay mode, `AMBER_ASSISTANT_PROVIDER=codex`, `AMBER_TRANSCRIPTION_PROVIDER=local`, `--manual-rev-b`. UI on `localhost:5763`, amberd on `9280`.
- Browser: Playwright 1.57 with Chromium 143 and `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream`. Each pass used a fresh demo data directory, because approving the Cobalt decision removes it from the home screen.
- Viewports: 1440×1000 and 390×844. Every screenshot cited below was opened and read. Some mobile screenshots were reviewed as side-by-side contact sheets.
- Persona: a non-technical operations manager. Probe scripts were written before app source was read. Source was searched only for the string "amber" (15 files contain it) to check for leftover naming; I did not check which of those strings reach the UI beyond the screens probed.
- Automated checks: small-target scan on the home screen, approximate text contrast from computed colours against the nearest opaque ancestor, focus-ring computed styles, and hit-testing and scroll geometry for the Confirm button and the chat thread.
- Limits: one replay dataset, a fake microphone, no live LLM. Judgements come from screenshots, text dumps and geometry, not from user testing. "Listening…" and disclosure labels were not contrast-measured. Visual checks of hover states were not done.

## Task results

| # | Task | Result |
|---|------|--------|
| 1 | Find what needs attention from home | Pass. "1 request to review" and the "Needs your decision" card are clear within seconds. The "Synthetic" tag on the card is unexplained (P1-5). |
| 2 | "Brief me on what needs attention" | Pass. Clear summary and next-step chips. The "Review Cobalt quote" chip duplicates the "Review request" button (P2-1). |
| 3 | Explain Cobalt, stage it, type "confirm" | Partial. The explanation repeats the headline and hides its reasons in a closed "Details" (P1-6). Staging in chat shows facts and the consequence line "Approval creates an unissued draft. No supplier notification.", plus a Confirm button. The reply that carries it can be hidden under the composer until scrolled (P1-4). Typing "confirm" approves and a receipt appears, but the receipt is collapsed and developer-facing (P1-2). On the Jobs page, the confirm sheet's footer is below the fold until scrolled (P1-1). |
| 4 | Activity, search, Jobs and a job, Connections, history rail | Pass with notes. Search finds the job. The Jobs list is clear at both widths. The job page repeats one status three times (P2-6). Connections is mostly empty-state copy with jargon, and at 390 its content sits under the floating pills (P1-4). The history entry is titled by the first message and subtitled by the last ("confirm") (P2-3). |
| 5 | Voice pill | Partial. Listening starts with the fake device, but the signal is a small grey caption and the home content disappears (P1-3). |

## Findings

Ratings: P0 blocks a task with no workaround, P1 causes a wrong or stalled action or a confusion a manager would hit, P2 polish. Screenshot paths are relative to this file, under `usability-tern-25a28c2/`.

### P1

**P1-1. The confirm sheet's footer is below the fold on open, at 1440×1000.** Opened from the Jobs page via "Approve draft". Before any scrolling, "Cancel" and "Confirm approval" measure y≈931–971 in a 1000 px viewport, and `elementFromPoint` at their centre is not the button, so a click lands elsewhere. After one mouse-wheel scroll over the sheet they move to y≈860–900 and become hittable. Nothing signals that the sheet scrolls. Reachable, so not P0, but a manager who does not scroll cannot see how to confirm. Shots: `usability-tern-25a28c2/d-05a-confirm-sheet-before-scroll.png`, `usability-tern-25a28c2/d-05b-confirm-sheet-after-scroll.png`, `usability-tern-25a28c2/d-05-confirm-sheet-clipped.png`.

**P1-2. The receipt and the confirmation are developer-facing.** After "confirm" in chat, the reply is only "Approval recorded." with no PO number and no next step. Expanding "Action receipt" shows `hitl id`, `resumed nodes`, `invalidated nodes`, `effect_node_id`, `request_hash` and a raw JSON "dispatch receipts" blob. The card also says "job status RUNNING", while the Jobs list later shows "Workflow finished". That is probably a snapshot taken at approval time, but a manager will read it as a contradiction. The job page's "Purchase order record PO-DC02-000123 · Drafted · Unissued · Supplier not notified" is the version a manager can read, and the chat should show it. Shots: `usability-tern-25a28c2/d-06a-confirm-reply.png`, `usability-tern-25a28c2/d-06b-receipt-expanded.png`, `usability-tern-25a28c2/m-17-receipt-expanded.png` (receipt JSON breaks mid-word at 390: "effect_nod / e_id").

**P1-3. Voice listening is not obvious, and the home content disappears.** On a pending home screen, starting the voice pill removes the "How can I help?" heading and the "Needs your decision" card (checked: both not visible after the click). What remains is a small grey "Listening…" caption under the composer, a thin ring around the orb, and a blank page. The gradient pill itself has no microphone glyph. The same happens at 390. Shots: `usability-tern-25a28c2/d-13a-voice-pending-home.png`, `usability-tern-25a28c2/m-09-voice-listening.png`.

**P1-4. The thread does not follow the newest reply, and on mobile the next action is hidden.** After sending, the thread stays at its prior scroll position and the new reply starts below the thread viewport, where the composer covers it until the user scrolls.
- Desktop, three-message thread (brief, explain, stage): scroll position 574 of a 1069 maximum, new reply below the viewport, Confirm at y≈1029 in a 1000 px viewport. After a wheel scroll it is at y≈534 and hittable. Shot: `usability-tern-25a28c2/d-15-three-message-thread.png`. Single-reply staging is the case that works (`usability-tern-25a28c2/d-04-staged-review-card.png`). Earlier desktop staging runs showed the reply body blank (`usability-tern-25a28c2/d-04a-stage-reply-thread-hidden.png`).
- Mobile, three-message thread: scroll position 972 of 2092 at a 451 px viewport, Confirm at y≈994 in 844 px. Screenshots show "Tern" with an empty body under the composer (`usability-tern-25a28c2/m-11-three-message-thread.png`, `usability-tern-25a28c2/m-16-stage-reply-hidden.png`). After a wheel scroll, Confirm is at y≈325 and works, and the receipt reads "Action receipt · Approved" (`usability-tern-25a28c2/m-12-three-message-scrolled.png`, `usability-tern-25a28c2/m-06-after-confirm.png`).
- On mobile the confirm sheet opens scrolled to the note field, so the title, supplier and amount sit above the fold (`usability-tern-25a28c2/m-04-confirm-sheet-overlap.png`). The floating Activity pill draws over the bottom edge of that sheet, and the header's Search and New job peek out above it.
- Connections at 390: "Sample messages. Work mail is disconnected." is cut by the bottom band that carries the Activity and Sandbox pills (`usability-tern-25a28c2/m-13-connections-under-pills.png`).

**P1-5. Unexplained jargon and failure-sounding copy.**
- "Synthetic" is a grey pill beside almost every supplier name: home card, brief, explanation, review card, modal, evidence excerpts. A manager cannot tell whether the supplier is real.
- "Voice can't confirm" appears on the staged card with no explanation.
- Connections: "No services are reporting" under "Connection health", and "Sample messages. Work mail is disconnected." read as failures in a demo.
- Job and receipt language: "Send follow-ups · committed", "Handoff record (1)", "Issuance handed off".
- A data inconsistency shows up in the explanation's Details: "The submittal follow-up snapshot is dated Mar 1, 2027, later than the Dec 4, 2026 snapshot date. Confirm the dates before relying on its overdue counts." Shot: `usability-tern-25a28c2/d-03-explain-details.png`.
Shots: `usability-tern-25a28c2/d-02-brief.png`, `usability-tern-25a28c2/d-11-connections.png`.

**P1-6. The explanation hides its reasons.** "Explain the pending Cobalt decision" returns the same sentence as the brief. The reasons (why Cobalt is the only eligible bid, why Meridian and Northline are excluded, the Mar 5 submittal dependency for the Oct 15 ship date) sit inside "Details", which is closed by default. Shots: `usability-tern-25a28c2/d-03-explain-details.png`, `usability-tern-25a28c2/m-15-explain-details.png`.

### P2

- **P2-1.** Duplicate next actions: "Review Cobalt quote" chip and "Review request" button on the same card. (`usability-tern-25a28c2/d-02-brief.png`)
- **P2-2.** Three places say something needs attention: the Inbox badge, the Activity badge with its "Needs attention 0" panel, and the home "Needs your decision" card. The counts agree, but nothing explains how they relate. (`usability-tern-25a28c2/d-01-home-first-paint.png`, `usability-tern-25a28c2/d-07-activity-panel.png`)
- **P2-3.** History rail entries use the first message as the title and the last message as the subtitle, so the approval chat appears as "Brief me on what needs attention / confirm". On 390 the title and subtitle can be identical. (`usability-tern-25a28c2/d-12-history-rail.png`, `usability-tern-25a28c2/m-07-history.png`)
- **P2-4.** Icon-only controls with no visible label: the clock and plus rail, the speaker toggle, and the orb in the composer. They have aria-labels, so this is a visual-label gap, not an accessibility gap. (`usability-tern-25a28c2/d-04-staged-review-card.png`)
- **P2-5.** Voice pill first paint: a blank pill with a broken-image glyph appeared on the first load only, before the gradient rendered. Seen once; not reproduced. (`usability-tern-25a28c2/d-01-home-first-paint.png`)
- **P2-6.** Job page repeats status: "This workflow has finished", "Workflow finished" and "Workflow complete." all say the same thing. (`usability-tern-25a28c2/d-10-job.png`)
- **P2-7.** Leftover naming: the lowercase "amberd" appears in "no specialist registry is wired into this amberd", inside a closed "Details" on Connections. It is the only "Amber" string in the screens probed. The "Sandbox demo" pill also reads like a developer tool. (`usability-tern-25a28c2/m-14-connections-details-amberd.png`, `usability-tern-25a28c2/d-11-connections.png`)
- **P2-8.** Target sizes at 1440: "Brief me" and "What has Tern done?" are 36 px tall, and Send is 40 px. No home-screen targets are under 44 px at 390. Desktop history icons were not measured.
- **P2-9.** Spacing and wrapping: the receipt JSON breaks mid-word at 390; the "Send follow-ups recorded" date wraps; job page content runs under the bottom pill band. (`usability-tern-25a28c2/m-06-after-confirm.png`, `usability-tern-25a28c2/m-08-job.png`)
- **P2-10.** Overlap with the Activity pill on desktop: the open Activity panel covers the left part of the chat and the composer. (`usability-tern-25a28c2/d-07-activity-panel.png`)
- **P2-11.** Shape language mixes full pills (nav, voice, Activity, Sandbox), small-radius rectangles (chips, buttons, the history rail cluster) and larger-radius cards. The square history cluster looks like a different system from the rest. (`usability-tern-25a28c2/d-12-history-rail.png`)
- **P2-12.** Mobile header uses three rows (logo with History and search, the nav pill, then the composer), leaving the thread about 430 px tall. The Search palette's "Esc" key chip has no meaning on a phone. (`usability-tern-25a28c2/m-01-home.png`, `usability-tern-25a28c2/m-10-search.png`)

## What works

- The brief answer has a summary and next-step chips, and reads clearly.
- The staged review card shows the facts (supplier, amount, budget cap, need date, award date) and the consequence line in plain English.
- Focus is visible: a 2 px teal ring on the focused nav button (`usability-tern-25a28c2/d-14-focus-ring.png`).
- Text contrast on the home screen is at least about 5.5:1 by the computed-colour check.
- Mobile home fits on one screen; the decision card and chips sit below the composer (`usability-tern-25a28c2/m-01-home.png`).
- Search finds the job, and the Jobs list is easy to scan at both widths (`usability-tern-25a28c2/d-09-jobs.png`, `usability-tern-25a28c2/m-18-jobs.png`); its content does not reach the pills.

## Notes for the design pass

- Keep the consequence line ("No supplier notification") and carry it into the chat receipt.
- Put the receipt facts (PO number, status, what happens next) at the top of the receipt, and keep raw IDs behind a disclosure.
- Decide one meaning for "Synthetic", or remove it from manager-facing copy.
- Make the thread scroll to the newest reply after send.
- Pin the confirm sheet's footer inside the viewport.

## Cleanup

- The probe's demo instances were stopped with SIGTERM, and the Vite dev server was stopped with `pkill -f` on this worktree's `apps/mission_control/node_modules/vite`. Ports 5763 and 9280 were checked down before this report was finalised.
- An early cleanup `pkill` used a broad pattern, so it may also have stopped a `demo.py` process that this probe did not start (pids 62508 and 62512, not confirmed). If another session was using the same ports, it may have been affected.
- No merges, pull requests or GitHub comments were made.
