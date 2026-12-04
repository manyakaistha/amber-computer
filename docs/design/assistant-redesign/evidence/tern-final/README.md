# Tern final verification (4 Dec 2026)

Code under test: commit `87a1b70` (base `25a28c2` plus the rename finish, one voice fix and a 390px pill capture script). Everything ran on a Mac against `scripts/demo.py --manual-rev-b --ui dev` with `AMBER_ASSISTANT_PROVIDER=codex` and `AMBER_TRANSCRIPTION_PROVIDER=local`. Every live check used a fresh demo (the demo ports 9260/9270/5743). Browser: Playwright 1.57 Chromium 143, except `verify_independent_ui.py`, which used Google Chrome 158 (see the note on PDF citations).

## Per-check results

| # | Check | Command (abbreviated) | Result |
|---|---|---|---|
| 1 | Build | `npm run build --prefix apps/mission_control` | PASS (re-run after the Conversation fix) |
| 2 | Focused backend evals | `pytest -q evals/test_assistant_providers.py …disconnect.py …e1_enterprise_auth.py …agentic.py …claim_guard.py` | PASS, 106 passed (104 at base; +2 Tern claim-guard cases); re-run on HEAD after the last code change |
| 3 | Changed evals | `pytest -q evals/test_54_planner_budgets.py evals/test_assistant_claim_guard.py` | PASS, 83 passed |
| 4 | Full suite | `pytest -q evals` (run before the `Conversation.tsx` fix; no Python has changed since) | 727 passed, 6 skipped, 1 failed: the known baseline `test_inbound_mcp_end_to_end`. `test_54_quote_amend` passed. See [checks/full-suite.txt](checks/full-suite.txt) |
| 5 | Capture UI | `capture_assistant_ui.py --audio var/voice_sample.wav` | PASS. **Live 503s: 0. Simulated 503s: 1** (the intended error-state capture). Live chat 200, typed confirm and receipt after reload OK. Not a transcription test: local ASR heard "Breathe me on what needs attention." |
| 6 | Conversation | `verify_conversation.py --audio var/confirm.wav` | **FAIL at the base head (3 runs at the auto-send step, plus 1 probable pkill casualty), PASS after the fix in `87a1b70`**. See below |
| 7 | Agentic HTTP | `verify_assistant_agentic.py --base http://127.0.0.1:9260 --demo-log … --out … --expect-expiry --expect-outcome` | PASS, 9/9 |
| 8 | Navigation | `verify_navigation.py` | PASS |
| 9 | Brand | `verify_brand.py` | PASS (Ask Tern, Inbox, Jobs, Connections, chat avatar) |
| 10 | Voice pill motion | `verify_voice_pill_motion.py` | PASS (needed the "Talk to Tern" assertion updated; see below) |
| 11 | Voice session | `verify_voice_session.py --audio var/voice_sample.wav` | PASS, 11 checks |
| 12 | Independent UI | `verify_independent_ui.py` | PASS on Chrome 158. On Playwright's Chromium 143 it fails at the PDF citation highlight; see below |
| 13 | Independent UI stale | `verify_independent_ui.py --stale-only` (same demo, after a completed run) | PASS (`STALE_NONCE`, ledger unchanged) |
| 14 | Manager requests | `verify_manager_requests.py --db var/<demo>/harness.db` | PASS (0 job external effects) |

No check was INCONCLUSIVE for Codex quota: a `codex exec` probe returned in 8 s and live chat succeeded throughout.

## Things found and what was done

- **`verify_conversation` failure (fixed).** After the spoken "Confirm" the pending message sat on "Sending… Confirm." and never sent. Tracing `clearTimeout` showed the pending-send timer was paused from `Conversation.tsx` by a hover latch (`pendingHovered`) that was never released. Cancel or Edit had been clicked with the mouse, the button under the pointer unmounted, and no `pointerleave` fired, so the next spoken turn started paused. Real users who click Cancel/Edit and then speak again would hit it. The fix clears the latch in `cancelVoice` and in Edit; `verify_conversation` then passed (voice confirm left 0 effects, one draft after the typed confirm, stale replay 409).
- **Stale assertion.** `verify_voice_pill_motion.py` still asserted the aria-label `Talk to Amber`; it now reads `PRODUCT_NAME` from `scripts/brand.py`.
- **PDF citations need a recent browser.** pdf.js calls `Map.prototype.getOrInsertComputed`, which Chromium 143 lacks. With it, the citation panel shows "this[#methodPromises].getOrInsertComputed is not a function" and no highlight is drawn. Chrome 158 has it. This is a browser-version requirement, not a Tern change; older browsers would see a broken PDF viewer. It is not fixed here.
- **Checks rerun for infrastructure reasons:** probably one. The second `verify_conversation` run timed out at the first briefing reply (120 s, no chat response). Its demo (`var/tv.CTt1`) started at 19:16:40, just when the parent warned that a parallel probe had run a broad `pkill` on demo processes, so I treat it as a probable pkill casualty. I cannot prove it: the amberd log has only start-up lines. A direct chat call and a `codex exec` probe on a later demo answered in 8-12 s. The run was repeated on fresh demos, and those runs reached the real auto-send failure above. No other check ended in a connection error.
- **Capture rerun:** `build` and `capture_assistant_ui` were re-run after the `Conversation.tsx` fix so these screenshots show the final UI.

## Screenshots

Checked by eye: "Tern" appears in the mark, nav, composer placeholder, voice label, chat avatar, "Why Tern recommends…" and "What has Tern done?". The shell has an even edge margin with squircle corners, the Activity control floats bottom-left over content (opened as a floating card at 1440 and a bottom sheet at 390), and the pill is clean and static at rest and flowing mid-speech.

| View | 1440 | 390 |
|---|---|---|
| Home | [home-1440](home-1440.png) | [home-390](home-390.png) |
| Mid-speech pill | [mid-speech-1440](mid-speech-1440.png) | [mid-speech-390](mid-speech-390.png) |
| Thread | [thread-1440](thread-1440.png) | [thread-390](thread-390.png) |
| Money review | [money-review-1440](money-review-1440.png) | [money-review-390](money-review-390.png) |
| Receipt | [receipt-1440](receipt-1440.png) | [receipt-390](receipt-390.png) |
| Inbox | [inbox-1440](inbox-1440.png) | [inbox-390](inbox-390.png) |
| Job | [job-1440](job-1440.png) | [job-390](job-390.png) |
| Activity open | [activity-open-1440](activity-open-1440.png) | [activity-open-390](activity-open-390.png) |

Observations: at 390 the Suggested-next chip row scrolls horizontally, so the second chip is clipped at the edge (thread-390). In the scrolled thread views the Suggested-next chips are cut by the composer's top edge (content scrolling under the composer, not overflow). Mid-speech 390 comes from `scripts/capture_pill_mobile.py`; the 1440 frame comes from `verify_voice_pill_motion.py`. The Activity 1440 frame is from `verify_navigation.py`, the rest from `capture_assistant_ui.py`.

## Remaining "Amber" text

Command: `git grep -n "Amber" -- apps/amberd/src apps/mission_control/src` (13 hits, all internal):

| Hit | Why it stays |
|---|---|
| `amberd/__init__.py:1`, `server.py:1,3` docstrings, `rest.py:14`, `api.ts:61` comments | Docstrings and comments naming the `amberd` package, the frozen `amber-computer` server and `AmberEnvelope` |
| `server.py:43` (`INSTRUCTIONS`) | Names `AmberEnvelope`, a frozen contract type |
| `server.py:40` (`INSTRUCTIONS`, "Amber Computer runs…") | MCP-client-facing description of the frozen `amber-computer` server; not shown in the Tern UI. A candidate for a later rename |
| `auth.py:127,282,384`, `rest.py:1194`, `api.ts:69,71` | The `X-Amber-Project` header, a wire contract |
| `rest.py:876` | Operator error text naming the `AMBER_IDENTITY_DB` and `AMBER_VAULT_KEYS` variables |

Outside those two folders (full-repo `git grep` excluding docs, evals, audit and the blueprint copy): the user-visible HITL strings are fixed (`budget_guard.py`, `context.py`, `planner/adaptive.py`, `planner/steering.py`, all via `PRODUCT_NAME` in `amber_harness/brand.py`). Left on purpose:

- `Amber reference:` in outbound mail (`mcp_gmail/sender.py`) and `Amber transition:` in tracker notes (`mcp_enterprise_adapters/trackers.py`): reconcile searches Sent mail for these markers, so changing them is a separate migration.
- `fixtures/generate_docs.py` and the rendered fixture PDFs, emails and workbook (`(Amber Alpha pack)`, PDF author "Amber fixture generator"): synthetic frozen fixtures. The PDF text and citation boxes are hashed and anchored, so editing them would break evals. A source PDF page in the citation viewer can still show "Amber Alpha pack" in its small footer.
- Docstrings, `pyproject` descriptions, READMEs, the `verify-amber` skill, the `amber_schemas` contract titles (`AmberEnvelope`, "Amber Computer tool contracts") and the root `README.md`: internal or frozen contract names.
- Test fixtures: `servers/specialist_common/tests/test_cli_providers.py` ("You are the Amber quote extractor.") and the `evals/` claim-guard cases that keep `Amber has sent…` alongside the new Tern ones (the guard accepts both names).
- `scripts/verify_voice_pill_motion.py` speaks "Amber please summarize…" as a test utterance; `scripts/verify_brand.py` uses `Amber` as the regex that must not appear in the UI.
