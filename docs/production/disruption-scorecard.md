# Disruption suite scorecard

Ran on 2026-12-08 IST against changes based on `77b014b6`. Both runs scored 10 PASS and 2 FAIL across the same 12 synthetic scenarios. Criterion observations matched across runs.

```sh
suite_root=$(mktemp -d "${TMPDIR%/}/amber-disruption-final.XXXXXX")
uv run --all-packages python scripts/run_disruption_suite.py --output "$suite_root/run-1"
uv run --all-packages python scripts/run_disruption_suite.py --output "$suite_root/run-2"
```

The command ran scenarios serially against local amberd and sandbox MCP servers on ports 20100–20199. Wall time includes process startup, document parsing, polling, and cleanup. Both commands exited with status 1 after saving their scorecards.

| Scenario | Result in both runs | Observed reason | Run 1 (seconds) | Run 2 (seconds) |
|---|---|---|---:|---:|
| `absent_approver` | PASS | The primary ticket expired and the backup received an open ticket. Neither minted a dispatch receipt. | 13.671 | 13.935 |
| `ambiguous_reply` | PASS | The conflicting prices opened a clarification ticket and no award was proposed. | 12.902 | 12.384 |
| `crash_during_send` | PASS | The provider accepted the reminder before the crash. Restart committed it through reconciliation with five distinct outbound messages in total. | 16.514 | 16.871 |
| `delivery_date_change` | PASS | V-B's P80 forecast moved to 2028-02-14 against a 2027-12-01 need date. The award switched to V-C Rev A. | 11.950 | 13.022 |
| `duplicate_email` | PASS | The repeated Message-ID was recognized as a duplicate. The outbound count stayed at five. | 12.889 | 13.146 |
| `erp_outage` | PASS | The approved award parked with an outage ticket and zero purchase orders. Recovery produced one V-C draft for USD 1,329,000. | 16.688 | 16.909 |
| `late_reply` | PASS | The reply arrived after the approved reminder. The V-C Rev A award opened for approval. | 12.393 | 12.714 |
| `missing_certificate` | PASS | The compliance check marked R-07 `UNVERIFIABLE` and opened a missing-evidence escalation before award. | 12.006 | 11.871 |
| `no_reply` | PASS | Silence after the approved reminder opened an escalation. The settled job reported `WAITING_HUMAN`. | 12.749 | 13.938 |
| `out_of_order_revision` | FAIL | Late Rev A replaced Rev B as the current V-B quote. The open award switched to V-C Rev A. | 12.584 | 14.088 |
| `price_after_approval` | FAIL | The job reported `RUNNING` while Rev C approval was open. The new ticket showed USD 1,294,350 and USD 1,300,850. A draft appeared only after fresh approval. | 16.626 | 17.306 |
| `price_before_award` | PASS | The V-C Rev A award was superseded and the V-B Rev B award opened. ERP had no draft. | 13.311 | 13.110 |

Total wall time was 164.297 seconds in run 1 and 169.307 seconds in run 2.

## Status observations

For `no_reply`, the silence escalation had already parked when the spec parser was still running. `get_job_state` changed to `WAITING_HUMAN` when parsing finished. The adapter now waits for ready and running nodes to settle before scoring.

For `price_after_approval`, the draft node stayed `STALE` while the revised award waited for approval. Job status treats stale nodes as active. ERP had no draft at that checkpoint. After Rev C approval, ERP held one draft for the revised price. The Rev B receipt stayed active, and the Rev C receipt was consumed.
