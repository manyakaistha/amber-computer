# Proof export: job_01M8VWBTXG2QKMVDG93TX4HTZZ

- goal: Chase every submittal more than a week late
- status: SUCCEEDED   outcome: COMPLETED
- recorded_at is wall time; engine-clock (simulated) instants are in waits.wake_at, NODE_WOKEN.payload.at, receipts.minted_at/expires_at

## Outcomes

- met: email/send_email by chase (<7ebf6127bfaa43ebc388c871608171e980fa58c05ba6897201b4645658d2a8c3@amber.local>)
- met: email/send_email by chase (<0cdbfff31c447117ab1074eed0400c80d5fe35e2e0785d7e4650e902f123f06e@amber.local>)
- met: email/send_email by chase (<618ca5634356808602a46bb5872480e670173e8e5de8a78a465ff1a184c53589@amber.local>)
- met: email/send_email by chase (<f582d2bf43b26fabf3588dca99247b7ff534d5f4b474979510a5111e6c0b335a@amber.local>)
- met: email/send_email by chase (<48de1b4f8d0779e4ed5de9ff5a90a9ffb7e4b4ef83894d81c3af371a1ddc930d@amber.local>)

## Logical sends (connector / action / vendor / phase)

- email/send_email vendor=None phase=chase: 5

## Evidence -> approval -> receipt -> effect

### chase (send_email, COMMIT, COMMITTED)
- evidence: node hitl_followups read 4 inputs, revision 38b56197d90a
- approval: hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer
- receipt: rcpt_ce79033ecc6a0be3bbde24f7 minted 2026-12-02T17:20:47.676463Z expires 2026-12-03T17:20:47.676463Z
- effect: committed 2026-12-02T17:20:47.687Z ref <7ebf6127bfaa43ebc388c871608171e980fa58c05ba6897201b4645658d2a8c3@amber.local>; provider row: yes
### chase (send_email, COMMIT, COMMITTED)
- evidence: node hitl_followups read 4 inputs, revision 38b56197d90a
- approval: hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer
- receipt: rcpt_be471171fe78ef0039697d94 minted 2026-12-02T17:20:47.676463Z expires 2026-12-03T17:20:47.676463Z
- effect: committed 2026-12-02T17:20:47.691Z ref <0cdbfff31c447117ab1074eed0400c80d5fe35e2e0785d7e4650e902f123f06e@amber.local>; provider row: yes
### chase (send_email, COMMIT, COMMITTED)
- evidence: node hitl_followups read 4 inputs, revision 38b56197d90a
- approval: hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer
- receipt: rcpt_f3e547e681f65b06c765b751 minted 2026-12-02T17:20:47.676463Z expires 2026-12-03T17:20:47.676463Z
- effect: committed 2026-12-02T17:20:47.694Z ref <618ca5634356808602a46bb5872480e670173e8e5de8a78a465ff1a184c53589@amber.local>; provider row: yes
### chase (send_email, COMMIT, COMMITTED)
- evidence: node hitl_followups read 4 inputs, revision 38b56197d90a
- approval: hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer
- receipt: rcpt_239c3dc7226cc748c34e2d9e minted 2026-12-02T17:20:47.676463Z expires 2026-12-03T17:20:47.676463Z
- effect: committed 2026-12-02T17:20:47.697Z ref <f582d2bf43b26fabf3588dca99247b7ff534d5f4b474979510a5111e6c0b335a@amber.local>; provider row: yes
### chase (send_email, COMMIT, COMMITTED)
- evidence: node hitl_followups read 4 inputs, revision 38b56197d90a
- approval: hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer
- receipt: rcpt_c8d68ecac97aa82f430568a2 minted 2026-12-02T17:20:47.676463Z expires 2026-12-03T17:20:47.676463Z
- effect: committed 2026-12-02T17:20:47.700Z ref <48de1b4f8d0779e4ed5de9ff5a90a9ffb7e4b4ef83894d81c3af371a1ddc930d@amber.local>; provider row: yes

## Provider row deltas

- mail_messages: +9 (9 outbound)
- purchase_orders: +1
  - PO-DC02-000123 V-B 1294350 DRAFT

## Checks

- repeated_logical_sends: 1
- committed_effects_without_consumed_receipt: 0
- committed_effects_without_provider_row: 0
- provider_rows_without_ledger_row: 5
- receipts_minted: 5
- receipts_consumed: 5
- approvals_reopened_after_receipt_expiry: 0

## Tickets

- hitl_EBCSJ22SWXWQ2EGW7Z3S1SEARF [APPROVED] Approve 5 submittal follow-up email(s) resolved_by=script:alpha-reviewer

## Waits

- await_context: SATISFIED wake_at=None
- hitl_followups: SATISFIED wake_at=None

## Timeline

| seq | recorded_at | event | node | actor |
|---|---|---|---|---|
| 269 | 2026-12-02T17:20:47.536Z | JOB_CREATED |  | caller |
| 270 | 2026-12-02T17:20:47.537Z | PLAN_COMPILED |  | system |
| 271 | 2026-12-02T17:20:47.537Z | NODE_READY | await_context | system |
| 272 | 2026-12-02T17:20:47.538Z | NODE_READY | directory | system |
| 273 | 2026-12-02T17:20:47.538Z | NODE_READY | need_date | system |
| 274 | 2026-12-02T17:20:47.538Z | NODE_READY | parties | system |
| 275 | 2026-12-02T17:20:47.538Z | NODE_STARTED | await_context | system |
| 276 | 2026-12-02T17:20:47.538Z | NODE_STARTED | directory | system |
| 277 | 2026-12-02T17:20:47.538Z | NODE_STARTED | need_date | system |
| 278 | 2026-12-02T17:20:47.538Z | NODE_STARTED | parties | system |
| 279 | 2026-12-02T17:20:47.539Z | MCP_CALL_STARTED | directory | system |
| 280 | 2026-12-02T17:20:47.539Z | MCP_CALL_STARTED | need_date | system |
| 281 | 2026-12-02T17:20:47.540Z | MCP_CALL_STARTED | parties | system |
| 282 | 2026-12-02T17:20:47.543Z | NODE_WAITING | await_context | system |
| 283 | 2026-12-02T17:20:47.545Z | NODE_SUCCEEDED | directory | system |
| 284 | 2026-12-02T17:20:47.546Z | EXTERNAL_EVENT_RECEIVED |  | external:document_uploaded |
| 285 | 2026-12-02T17:20:47.546Z | ARTIFACT_INGESTED |  | system |
| 286 | 2026-12-02T17:20:47.546Z | NODE_WOKEN | await_context | system |
| 287 | 2026-12-02T17:20:47.565Z | NODE_STARTED | await_context | system |
| 288 | 2026-12-02T17:20:47.567Z | NODE_SUCCEEDED | parties | system |
| 289 | 2026-12-02T17:20:47.568Z | NODE_SUCCEEDED | need_date | system |
| 290 | 2026-12-02T17:20:47.569Z | NODE_SUCCEEDED | await_context | system |
| 291 | 2026-12-02T17:20:47.570Z | NODE_READY | window | system |
| 292 | 2026-12-02T17:20:47.570Z | NODE_STARTED | window | system |
| 293 | 2026-12-02T17:20:47.571Z | NODE_SUCCEEDED | window | system |
| 294 | 2026-12-02T17:20:47.571Z | NODE_READY | late | system |
| 295 | 2026-12-02T17:20:47.571Z | NODE_STARTED | late | system |
| 296 | 2026-12-02T17:20:47.572Z | MCP_CALL_STARTED | late | system |
| 297 | 2026-12-02T17:20:47.590Z | NODE_SUCCEEDED | late | system |
| 298 | 2026-12-02T17:20:47.590Z | NODE_READY | hitl_followups | system |
| 299 | 2026-12-02T17:20:47.591Z | NODE_STARTED | hitl_followups | system |
| 300 | 2026-12-02T17:20:47.592Z | HITL_OPENED | hitl_followups | system |
| 301 | 2026-12-02T17:20:47.592Z | NODE_WAITING | hitl_followups | system |
| 302 | 2026-12-02T17:20:47.676Z | HITL_RESOLVED | hitl_followups | script:alpha-reviewer |
| 303 | 2026-12-02T17:20:47.676Z | NODE_WOKEN | hitl_followups | system |
| 304 | 2026-12-02T17:20:47.678Z | NODE_STARTED | hitl_followups | system |
| 305 | 2026-12-02T17:20:47.681Z | NODE_SUCCEEDED | hitl_followups | system |
| 306 | 2026-12-02T17:20:47.681Z | NODE_READY | chase | system |
| 307 | 2026-12-02T17:20:47.682Z | NODE_STARTED | chase | system |
| 308 | 2026-12-02T17:20:47.683Z | SIDE_EFFECT_PREPARED | chase | system |
| 309 | 2026-12-02T17:20:47.687Z | SIDE_EFFECT_COMMITTED | chase | system |
| 310 | 2026-12-02T17:20:47.688Z | SIDE_EFFECT_PREPARED | chase | system |
| 311 | 2026-12-02T17:20:47.691Z | SIDE_EFFECT_COMMITTED | chase | system |
| 312 | 2026-12-02T17:20:47.691Z | SIDE_EFFECT_PREPARED | chase | system |
| 313 | 2026-12-02T17:20:47.694Z | SIDE_EFFECT_COMMITTED | chase | system |
| 314 | 2026-12-02T17:20:47.694Z | SIDE_EFFECT_PREPARED | chase | system |
| 315 | 2026-12-02T17:20:47.697Z | SIDE_EFFECT_COMMITTED | chase | system |
| 316 | 2026-12-02T17:20:47.697Z | SIDE_EFFECT_PREPARED | chase | system |
| 317 | 2026-12-02T17:20:47.700Z | SIDE_EFFECT_COMMITTED | chase | system |
| 318 | 2026-12-02T17:20:47.701Z | NODE_SUCCEEDED | chase | system |
| 319 | 2026-12-02T17:20:47.701Z | NODE_READY | replies | system |
| 320 | 2026-12-02T17:20:47.701Z | NODE_READY | report | system |
| 321 | 2026-12-02T17:20:47.702Z | NODE_STARTED | replies | system |
| 322 | 2026-12-02T17:20:47.702Z | NODE_STARTED | report | system |
| 323 | 2026-12-02T17:20:47.702Z | NODE_SUCCEEDED | replies | system |
| 324 | 2026-12-02T17:20:47.703Z | NODE_READY | exposure | system |
| 325 | 2026-12-02T17:20:47.703Z | NODE_STARTED | exposure | system |
| 326 | 2026-12-02T17:20:47.703Z | NODE_SUCCEEDED | report | system |
| 327 | 2026-12-02T17:20:47.704Z | NODE_SUCCEEDED | exposure | system |
| 328 | 2026-12-02T17:20:47.704Z | NODE_READY | hitl_log | system |
| 329 | 2026-12-02T17:20:47.705Z | NODE_STARTED | hitl_log | system |
| 330 | 2026-12-02T17:20:47.705Z | NODE_SUCCEEDED | hitl_log | system |
| 331 | 2026-12-02T17:20:47.705Z | NODE_READY | log_update | system |
| 332 | 2026-12-02T17:20:47.706Z | NODE_STARTED | log_update | system |
| 333 | 2026-12-02T17:20:47.707Z | NODE_SUCCEEDED | log_update | system |
| 334 | 2026-12-02T17:20:47.707Z | NODE_READY | reply_report | system |
| 335 | 2026-12-02T17:20:47.707Z | NODE_STARTED | reply_report | system |
| 336 | 2026-12-02T17:20:47.708Z | NODE_SUCCEEDED | reply_report | system |
| 337 | 2026-12-02T17:20:47.708Z | JOB_SUCCEEDED |  | system |
