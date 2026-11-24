# Demo script (5:00 maximum)

This script follows blueprint section 14.1 and is adapted to what exists on the Wave 4 branches. The planned running time is 4:58, which leaves 2 seconds of slack. No take has been timed yet. If you run long, cut narration from the 1:15 and 3:05 beats first. Abbreviations: RFQ is request for quotation, PO is purchase order, ERP is enterprise resource planning system, PM is project manager, HITL is human in the loop, P80 is the 80th percentile delivery date, and kAIC is kilo-amperes interrupting capacity.

Beats marked `[VERIFY]` depend on a feature that nobody has confirmed against a running build. The coordinator should check each one before recording, then confirm it or cut the beat. The fallback for each is in the recovery plan.

## Screen layout

| Region | Content |
|---|---|
| Left half | MCP Inspector (or Claude Desktop) connected to `http://127.0.0.1:8700/mcp` |
| Right half | Mission Control at `http://localhost:5173` with the tabs Live DAG, Citations, HITL inbox, Economics and Ledger & timeline, plus the Demo controls popover |
| Bottom strip | Terminal in the repo root, font size 16 or larger |

Use 1920x1080, browser zoom 100%, notifications off.

## Pre-flight checklist

Run this 15 minutes before recording.

- [ ] Clean data directory. Delete `var/demo` (or the directory the runner reports) and `var/mission_control_seed`. A stale `harness.db` from an earlier take shows old jobs in the job switcher.
- [ ] Tesseract is on PATH. `tesseract --version` prints 5.x. Without it the V-C scan cannot be read and the V-C beat fails. On Windows run `winget install UB-Mannheim.TesseractOCR`, then open a new shell.
- [ ] Ports 8700, 8710 and 5173 are free. In PowerShell run `Get-NetTCPConnection -LocalPort 8700,8710,5173 -ErrorAction SilentlyContinue`. No output means the ports are free. `config/servers.yaml` lists 10 endpoints, 7 of them procurement servers. Check the ports of those 7.
- [ ] Dependencies are synced. `uv sync --all-packages` reports no changes, and `npm ci` has run once in `apps/mission_control`.
- [ ] Nothing heavy is running. The V-C OCR node times out when the CPU is busy (PROGRESS.md, "Known Wave 3 limits"). Do not run the test suite during a take.
- [ ] No API key is exported. All specialists use their deterministic extractors, and the Economics panel shows the ESTIMATE badge. Leave `ANTHROPIC_API_KEY` and `GROQ_API_KEY` unset.
- [ ] Dry run. Run the one-command runner once end to end and confirm the Live DAG tab loads. `[VERIFY]` The runner lands on branch `w4/demo-runner`. It was not on `main` when this script was written.
- [ ] Layout. Arrange the three regions, hide bookmark bars, close unrelated tabs, and set the terminal to the repo root.
- [ ] Recorder. Microphone on, system audio off, 30 fps. Keep one spare take, and a second laptop on a clean clone if you have one.
- [ ] Pre-record the terminal evidence for the 4:20 beat so you can play it back instead of waiting for `make verify`.

## Commands used on screen

| Purpose | Command |
|---|---|
| One-command runner | `uv run --all-packages python scripts/demo.py` or `make demo` `[VERIFY]` |
| Seeded data and UI, as a fallback | `uv run --all-packages python scripts/seed_alpha.py --dir var/mission_control_seed`, then `cd apps/mission_control && npm run dev`. Both exist only on branch `w4/mission-control`, not on `main`. |
| Bare daemon, as a fallback | `uv run --all-packages amberd serve --db var/harness.db --config config --port 8700` |
| Crash evidence, as a fallback | `uv run --all-packages python -m pytest -q evals/test_t01_kill9_resume.py` |

## Script

Times are cumulative from the first frame. Narration is written for about 150 words per minute.

| Time | Screen action | Narration |
|---|---|---|
| 0:00 to 0:15 | Title card: "Amber Computer: durable, long-horizon procurement". Hold 3 s, then cut to the split layout with Mission Control empty. | "Long-lead procurement runs for weeks across email, PDFs, an ERP and a schedule. Amber Computer does that work. It survives crashes and shows its sources." |
| 0:15 to 0:22 | Terminal: type `make demo` and press Enter. `[VERIFY]` `scripts/demo.py` is still being built on branch `w4/demo-runner`. If it works as planned, the runner starts amberd on 8700, the demo-control service on 8710 and the seven procurement MCP servers, and Mission Control loads on 5173. | "One command starts the engine, the seven specialist and connector servers, and the demo controls." |
| 0:22 to 0:30 | Left pane: in MCP Inspector open the Tools tab, select `create_procurement_job`, paste the goal from blueprint section 2.1 (480V switchgear SWG-480V-DC02, order by 2027-03-15, budget $1.45M, spec 26 23 00, on site 2027-12-01), and click Run Tool. `[VERIFY]` The runner may create this job itself, in which case skip the paste and narrate over the DAG. | "A plain-English goal goes in through the inbound MCP server." |
| 0:30 to 0:40 | Right pane: click Live DAG and let the nodes appear. Click HITL inbox (badge shows 1), open the plan ticket, point at the envelope (four vendors, in-thread follow-ups only), click Approve. | "It returns a typed plan. Nothing leaves the building until a person approves the communication envelope." |
| 0:40 to 0:50 | Click Ledger & timeline. Four RFQ rows move from PREPARED to committed. `[VERIFY]` One row shows a retry after a 503 (T-11). No T-11 eval exists on `main`, so confirm the runner injects it. | "Four RFQs go out through an idempotency ledger. Each send is recorded before and after it happens." |
| 0:50 to 1:05 | Click Demo controls, then Simulate crash. `[VERIFY]` The terminal shows amberd killed with a hard kill, and the header badge turns from Live to Offline. | "Now a hard kill in the middle of a send. No handler runs and no cleanup happens." |
| 1:05 to 1:15 | Click Resume. `[VERIFY]` amberd restarts and the badge returns to Live. In Ledger & timeline point at the reconciled row and the count of four RFQ sends. | "On restart the engine reconciles the ledger before it sends anything. Still four emails, zero duplicates." |
| 1:15 to 1:55 | Stay on Ledger & timeline. The simulated clock advances. `[VERIFY]` The runner drives the vendor bot, or the timeline needs a trigger from Demo controls. Events scroll: V-D no-bid, V-A PDF, V-B email and workbook, a duplicate delivery of V-B's message ignored, V-X flagged as not prequalified. Switch to Live DAG: node `compliance:V-C` shows WAITING, then turns green when the V-C data sheet arrives. | "Days of vendor mail in a few seconds of simulated time (the planned pace is about forty seconds, not yet measured). One vendor declines. One message arrives twice and is ignored. One unsolicited bidder is flagged and excluded. The V-C data sheet is missing, so that node waits instead of guessing." |
| 1:55 to 2:35 | Open Citations. Select the V-A freight adder. The pdf.js viewer opens page 14 with the bounding box highlighted. Click the allowances sheet cell, then the line-item sum. Point at the banner: the printed total is off by $54,000. | "The lowest printed bid is not the cheapest. V-A hides four exclusions across three footnotes on page 14 and printed a total $54,000 too low. Every number opens its source with the box drawn on the page." |
| 2:35 to 3:05 | Citations tab (or the compliance node drawer in Live DAG). `[VERIFY]` Which panel lists the compliance matrix row. Open the V-B Rev A row for requirement R-02 with its critical finding. The citation viewer shows two sources: spec clause 2.2.B (100 kA) and the V-B data sheet (65 kAIC). Show the evidence conflict with the cover email that says "per plans and specs". Then open the recommendation node and show that V-B Rev A is excluded from the ranking. | "The spec asks for 100 kA. V-B's cover email says it complies, and its own data sheet says 65. The compliance matrix records a critical finding with both citations, and the recommendation keeps V-B out while it stands. A ticket that asks the project manager to request a requote is planned, not built yet." |
| 3:05 to 3:15 | Live DAG. The HITL badge shows the provisional V-C award ticket open. Click Demo controls, then Inject Rev B. `[VERIFY]` | "While that award ticket is open, V-B sends Revision B." |
| 3:15 to 3:40 | Live DAG: only the V-B branch and its downstream nodes pulse STALE. The V-B requote request shows SATISFIED. `[VERIFY]` The UI shows the counts 8 re-run, 3 satisfied, 3 pending and 20 untouched. If it does not, read them off the stale badge on the tab and the node colors. The old award ticket shows SUPERSEDED. | "It re-ran only what depended on the revision. Twenty nodes stayed green." |
| 3:40 to 3:50 | HITL inbox: open the superseded V-C ticket and click Approve. The UI shows the STALE_NONCE refusal banner (the API returns HTTP 409). Then show the new recommendation, V-B Rev B. | "An approval of the old ticket is refused. The recommendation moves to V-B at a leveled $1,318,350, against $1,329,000 for V-C. V-A is cheaper still at $1,304,700, but the engine excludes it because its P80 delivery is late." |
| 3:50 to 4:05 | Live DAG: click node `schedule_risk:V-A` to open the node drawer, or open the `risk_register` report. `[VERIFY]` Which of the two shows P80 more clearly. Mission Control has no fan chart. Point at V-A's P80 of 2027-12-13, 12 days past the need date of 2027-12-01. | "V-A is the cheapest after leveling at $1,304,700, but its 80th percentile delivery lands twelve days after the need date, so it is not recommended." |
| 4:05 to 4:20 | HITL inbox: open the award ticket (90.9% of the cap) and click Approve. Show the ERP purchase order in DRAFT with no issue event. `[VERIFY]` Open the award packet and point at "0 unverified claims". `[VERIFY]` | "The award is a human decision. The agent drafts a purchase order and a packet. A person issues it in the ERP." |
| 4:20 to 4:35 | Economics tab. Point at the badge that reads ESTIMATE. Terminal: play the pre-recorded `make verify` output ending in the pass count `{{TBD: final test count}}`. | "These costs are an ESTIMATE, not a measurement. The live cost run is inconclusive. The free Groq tier caps requests at 8,000 tokens per minute, our quote requests are about 17,000 tokens, and we have no production key. This is the evidence we do have." |
| 4:35 to 4:40 | Job switcher: choose "Job #2 Chase late submittals". Ledger & timeline shows 5 emails and 0 duplicates. | "Same engine, a different job: chase every late submittal. Five emails, none to anyone with nothing overdue." |
| 4:40 to 4:50 | Cut to the architecture slide (deck slide 4). | "Two job types run on one engine with no code change between them. Other products would need new templates and connectors. That mapping is a design, not something we built." |
| 4:50 to 4:58 | End card with the repo URL and the run command. | "The README has the setup, the run command and the eval commands. Thank you." |

Job #2 is on screen for 5 s (the 4:35 to 4:40 row).

Timing check: `{{TBD: stopwatch time of the final take}}`.

## Beat dependencies for the coordinator

| Beat | Needs | Evidence that exists |
|---|---|---|
| 0:15 | `scripts/demo.py` and a `demo` Makefile target | Still being built on branch `w4/demo-runner`. Not on `main`. `[VERIFY]` |
| 0:40 | A visible 503 retry (T-11) | None on `main`. |
| 0:50 to 1:15 | Demo controls for crash and resume | `apps/mission_control/src/panels/Demo.tsx` (branch `w4/mission-control`) posts to `/demo/crash` and `/demo/resume`, served by the runner on 8710. Engine behavior: `evals/test_t01_kill9_resume.py`. |
| 1:15 | The runner drives the vendor bot on the simulated clock | `sim/vendor_bot.py` exists. The wiring is unverified. |
| 3:05 | Inject Rev B | `POST /demo/inject-rev-b`. The engine behavior is proven in `evals/test_t03_rev_b_invalidation.py` and `evals/test_wave2_procurement_e2e.py`. |
| 3:40 | Stale approval shown in the UI | Confirmed in the Mission Control browser check. The API refusal (STALE_NONCE) is proven in `evals/test_wave2_procurement_e2e.py`. |
| 3:50 | Schedule-risk values on screen | The numbers are proven in `evals/test_t09_schedule_forecast.py`. The node drawer or `risk_register` report shows P80. No chart exists. |
| 2:35 | Compliance matrix row with two citations | `evals/test_t06_compliance_oracle.py`. No separate ticket exists: `Recommend` in `packages/amber_harness/src/amber_harness/outbound.py` excludes the vendor, and specialist `hitl` blocks do not become tickets. |
| 4:05 | PO DRAFT and award packet with 0 unverified claims | `evals/test_wave2_procurement_e2e.py` and `evals/test_w3_planner_steer_report.py`. |

## Recovery plan if a beat fails live

Keep recording. Restart the take only if the failure happens in the first 60 seconds.

| Failure | Action |
|---|---|
| `make demo` does not start, or a port is taken | Stop, run the port check from the pre-flight list, and restart. If it still fails, use the fallback commands: `seed_alpha.py` plus `npm run dev`. The seeded data stops at the Rev B award ticket, so play recorded clips for the crash and Rev B beats. |
| Mission Control shows "amberd unreachable" | Compare `VITE_AMBERD_URL` in `apps/mission_control/.env.local` with the URL the runner printed, then reload the page. |
| Simulate crash or Resume does nothing | Run `uv run --all-packages python -m pytest -q evals/test_t01_kill9_resume.py` off camera. It kills the engine inside both ledger windows and asserts one email per vendor. Play the output back under the same narration. |
| V-C stays WAITING or the OCR step times out | Confirm tesseract is on PATH and the CPU is idle. Wait 30 s. If it does not clear, move to Citations and narrate that the node waits instead of guessing. |
| Inject Rev B does nothing | In MCP Inspector call `submit_external_event` with the V-B Rev B email from `fixtures/rendered`. `evals/test_wave2_procurement_e2e.py` shows the arguments. |
| Citation viewer shows a blank page | Click the next citation. A scanned page has no text layer, and the viewer reports that instead of failing. |
| A beat runs long | Cut the 4:05 narration to one sentence and the 1:15 beat to 30 s. |
| Economics panel shows MEASURED | Do not say "measured". T-17 is INCONCLUSIVE and the report under `var/economics` says so. Say ESTIMATE. |
