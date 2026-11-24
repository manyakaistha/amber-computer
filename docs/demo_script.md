# Demo script (5:00 maximum)

This script follows blueprint section 14.1. Every beat below was checked against a live run of `scripts/demo.py --fresh --manual-rev-b --ui dev` on `main` (2026-11-24, Windows 11, Tesseract 5.4, deterministic replay, no API key). The planned running time is 4:55. No take has been timed yet; if you run long, cut narration from the 1:05 and 2:45 beats first.

Abbreviations: RFQ is request for quotation, PO is purchase order, ERP is enterprise resource planning system, HITL is human in the loop, P80 is the 80th percentile delivery date, and kAIC is kilo-amperes interrupting capacity.

## What the runner does before the first frame

`make demo` (or `uv run --all-packages python scripts/demo.py --manual-rev-b`) does all of this before it prints the Mission Control URL, in about a minute:

- starts 9 MCP servers, amberd on 8700 and the demo-control service on 8710, then Mission Control on 5173;
- creates Job #1 (procurement) and approves its plan ticket as `alpha-reviewer`;
- sends the four RFQs (4 COMMITTED rows in the ledger) and ingests every vendor reply, including the V-C scan through OCR;
- creates and finishes Job #2 (late-submittal chase);
- with `--manual-rev-b`, stops with Job #1 at `WAITING_HUMAN` on the V-C award ticket and Rev B not yet injected.

So the recording opens on a job whose mail has already arrived. Do not narrate the RFQ send or the vendor replies as if they happen on camera. Show them as history in the ledger and timeline.

## Screen layout

| Region | Content |
|---|---|
| Left two thirds | Mission Control at `http://127.0.0.1:5173`: tabs Live DAG, Citations, HITL inbox, Economics, Ledger & timeline, plus the Demo controls button at the top right |
| Right third | Terminal in the repo root running the runner, font size 16 or larger |

Use 1920x1080, browser zoom 100%, notifications off. Below about 1000 px wide the Demo controls popover is clipped at the left edge, so keep the browser wide.

## Pre-flight checklist

Run this 15 minutes before recording.

- [ ] `uv run --all-packages python .claude/skills/verify-amber/scripts/doctor.py` prints `DOCTOR: OK`. It checks load, Tesseract on PATH, stray processes, a clean tree and line-ending drift. A shell opened before Tesseract was installed does not have it on PATH: open a new shell.
- [ ] Ports 8700, 8710 and 5173 are free: `Get-NetTCPConnection -LocalPort 8700,8710,5173 -ErrorAction SilentlyContinue` prints nothing.
- [ ] Nothing heavy is running. The V-C OCR step times out when the CPU is busy. Do not run the test suite during a take.
- [ ] No API key is exported. Leave `ANTHROPIC_API_KEY` and `GROQ_API_KEY` unset, so the Economics panel shows ESTIMATE.
- [ ] Start the runner with `--fresh --manual-rev-b`, wait for `Ctrl+C to stop.`, open the printed Mission Control URL and confirm the header reads `WAITING_HUMAN` and `Live`.
- [ ] Recorder: microphone on, system audio off, 30 fps. Keep one spare take.

## Script

Times are cumulative from the first frame. Narration is written for about 150 words per minute.

| Time | Screen action | Narration |
|---|---|---|
| 0:00 to 0:12 | Title card: "Amber Computer: durable, long-horizon procurement". Cut to Mission Control on Live DAG, terminal visible. | "Long-lead procurement runs for weeks across email, PDFs, an ERP and a schedule. Amber Computer does that work, survives crashes and shows its sources." |
| 0:12 to 0:25 | Point at the terminal: the runner's list of 9 MCP servers, amberd, the two job ids. | "One command started the engine, nine specialist and connector servers, and a job that already has its vendor replies in." |
| 0:25 to 0:45 | Live DAG: 27 nodes, legend `SUCCEEDED 25 · WAITING 1 · PENDING 1`. Open HITL inbox: the plan ticket shows APPROVED by `alpha-reviewer`. | "A plain-English goal became a typed plan. Nothing left the building until a person approved the communication envelope." |
| 0:45 to 1:05 | Ledger & timeline: four `email.send_email` rows, all COMMITTED. Scroll the timeline past `SIDE_EFFECT_PREPARED` and `SIDE_EFFECT_COMMITTED`. | "Each RFQ went through an idempotency ledger: recorded before the send, committed after it." |
| 1:05 to 1:25 | Demo controls, Simulate crash. The popover shows `returncode 9`; the header badge turns Offline within about 3 s. | "Now a hard kill of the engine. No handler runs, no cleanup happens." |
| 1:25 to 1:45 | Demo controls, Resume. The badge returns to Live in about 8 s. Ledger still shows 4 rows. | "On restart the engine reconciles the ledger before it does anything. Still four emails, zero duplicates." |
| 1:45 to 2:20 | Citations, Verified report: Bid tab. Point at the amber banner `ARITHMETIC_DELTA: vendor V-A printed total differs from its line-item sum by 54000`. Click a V-A citation; the viewer opens the page with the box drawn. | "The lowest printed bid is not the cheapest. V-A's printed total is fifty-four thousand dollars off its own line items, and its exclusions sit in footnotes. Every number opens its source with the box drawn on the page." |
| 2:20 to 2:45 | Verified report: Compliance matrix (47 citations). Open the R-02 row for V-B: spec 100 kA against the vendor's 65 kAIC data. | "The spec asks for 100 kA. V-B's data sheet says 65. The compliance matrix records it with both citations, and the recommendation keeps V-B Rev A out." |
| 2:45 to 3:00 | HITL inbox: the open award ticket "Approve V-C Rev A", USD 1,329,000. Demo controls, Inject Rev B. | "The award ticket for V-C is open. While it waits, V-B sends Revision B." |
| 3:00 to 3:25 | Ledger & timeline: five `NODE_INVALIDATED` events (quote:V-B, level_bids, schedule_risk:V-B, recommend, hitl_award), then the re-run. Switch to Live DAG: back to 25 succeeded, 1 waiting, 1 pending. | "It re-ran only what depended on the revision: five nodes. The other twenty-two stayed as they were." |
| 3:25 to 3:45 | HITL inbox: the V-C ticket now reads SUPERSEDED · STALE. Click "Approve anyway". The banner reads `STALE_NONCE: refused by the engine`. The new ticket reads "Approve V-B Rev B", USD 1,318,350. | "An approval of the old ticket is refused. The recommendation moves to V-B Rev B at a leveled $1,318,350, against $1,329,000 for V-C." |
| 3:45 to 4:05 | Live DAG: click `schedule_risk:V-A`. In the drawer point at `"P80": "2027-12-13"` and `"float_at_p80_days": -12`. Mission Control has no fan chart. | "V-A would be cheaper still, but its 80th percentile delivery lands twelve days after the need date, so it is not recommended." |
| 4:05 to 4:20 | HITL inbox: Approve the V-B Rev B ticket. Header turns SUCCEEDED. Live DAG: click `po_draft`; the drawer shows `"status": "DRAFT"`. Citations: Award packet reads `final · 0 unverified claims`. | "The award is a human decision. The agent drafts a purchase order and a packet with zero unverified claims. A person issues it in the ERP." |
| 4:20 to 4:35 | Economics tab: the ESTIMATE badge. Terminal or slide: `317 passed, 5 deselected` from the release gate. | "These costs are an ESTIMATE, not a measurement. The live cost run is inconclusive: the free Groq tier caps requests at 8,000 tokens per minute and our quote requests are about 17,000. This is the evidence we do have." |
| 4:35 to 4:45 | Job switcher: "Job #2 · Chase late submittals · SUCCEEDED". Ledger & timeline. | "Same engine, a different job: chase every late submittal. Five emails, none duplicated, none to anyone with nothing overdue." |
| 4:45 to 4:55 | End card with the repo URL and `make demo`. | "The README has the setup, the run command and the eval commands. Thank you." |

Timing check: `{{TBD: stopwatch time of the final take}}`.

## Evidence for each beat

| Beat | Observed in the live run | Also proven by |
|---|---|---|
| 0:12 runner | 9 servers, amberd, Job #1 at the award ticket, Job #2 SUCCEEDED | `docs/demo_transcript.txt` |
| 0:45 ledger | 4 COMMITTED `email.send_email` rows | `evals/test_t01_kill9_resume.py` |
| 1:05 crash/resume | `{"killed_pid": …, "returncode": 9}`; badge Offline after 2.5 s, Live 8 s after Resume; 4 rows after two crashes | `evals/test_t01_kill9_resume.py` |
| 1:45 V-A delta | Bid tab banner `ARITHMETIC_DELTA … 54000` | `packages/amber_harness/src/amber_harness/reports.py` |
| 2:20 R-02 | Compliance matrix, 47 citations, 100 kA spec text | `evals/test_t06_compliance_oracle.py` |
| 3:00 Rev B | 5 `NODE_INVALIDATED`, old ticket SUPERSEDED, new ticket opened | `evals/test_t03_rev_b_invalidation.py` |
| 3:25 stale approve | `STALE_NONCE: refused by the engine` | `evals/test_wave2_procurement_e2e.py` |
| 3:45 P80 | `schedule_risk:V-A` drawer: P80 2027-12-13, float −12 days | `evals/test_t09_schedule_forecast.py` |
| 4:05 award | Job SUCCEEDED, `po_draft` status DRAFT, award packet 0 unverified claims, 27 citations | `evals/test_w3_planner_steer_report.py` |
| 4:35 Job #2 | Job #2 SUCCEEDED | `evals/test_job2_late_submittals_e2e.py` (5 emails, 5 distinct keys) |

What the demo does not show, so do not narrate it: a 503 retry (no T-11 eval exists), a `compliance:*` DAG node (compliance runs inside the quote branch), a "STALE" pulse you can point at (the re-run converges in seconds), a fan chart, or a requote ticket for V-B.

## Recovery plan if a beat fails live

Keep recording. Restart the take only if the failure happens in the first 60 seconds.

| Failure | Action |
|---|---|
| The runner does not start, or a port is taken | Stop, run the port check, rerun with `--fresh`. |
| Mission Control shows Offline and no job | Wait 10 s: the page picks the job up once amberd answers. Otherwise reload. |
| Simulate crash or Resume does nothing | Run `uv run --all-packages python -m pytest -q evals/test_t01_kill9_resume.py` off camera and play the output under the same narration. |
| The OCR step times out during the runner | Confirm Tesseract is on PATH and the CPU is idle, then rerun with `--fresh`. |
| Inject Rev B does nothing | `POST http://127.0.0.1:8710/demo/inject-rev-b` with the bearer token the runner printed. |
| Citation viewer shows a blank page | Click the next citation. A scanned page has no text layer, and the viewer says so. |
| Economics panel shows MEASURED | Do not say "measured". T-17 is INCONCLUSIVE. Say ESTIMATE. |
