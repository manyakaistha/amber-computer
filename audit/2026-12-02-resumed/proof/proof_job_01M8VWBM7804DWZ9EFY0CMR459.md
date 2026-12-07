# Proof export: job_01M8VWBM7804DWZ9EFY0CMR459

- goal: Procure the Alpha 480V main switchgear package
- status: SUCCEEDED   outcome: COMPLETED_WITH_HANDOFF
- recorded_at is wall time; engine-clock (simulated) instants are in waits.wake_at, NODE_WOKEN.payload.at, receipts.minted_at/expires_at

## Outcomes

- met: email/send_email by rfq_send:V-A (<89f8421e0733fc61e626998e115129808279e2a046ec07b4fdd59716210bbe90@amber.local>)
- met: email/send_email by rfq_send:V-B (<630524c08a7e6f237a5caa61e3dee24d6c76702b4965c8fb9c7418c34da020d9@amber.local>)
- met: email/send_email by rfq_send:V-C (<0d24691612f203c6f9e65a84615ca279de41a8656302f3115ced9fe3857e2bd8@amber.local>)
- met: email/send_email by rfq_send:V-D (<e6f02625e2d2ebe95c4518715337e0e4dfa2a9209dcc19a2f60d91e272d973eb@amber.local>)
- handed off: erp/create_po_draft by po_draft (PO-DC02-000123): draft, issue handed off

## Logical sends (connector / action / vendor / phase)

- email/send_email vendor=V-A phase=rfq: 1
- email/send_email vendor=V-B phase=rfq: 1
- email/send_email vendor=V-C phase=rfq: 1
- email/send_email vendor=V-D phase=rfq: 1
- erp/create_po_draft vendor=None phase=po_draft: 1

## Evidence -> approval -> receipt -> effect

### rfq_send:V-A (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_95YHN8V68HWF7EMFXAERY5M5EP Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_cefd99d6f4bc9ae726ef5fea minted 2026-12-02T17:20:40.760405Z expires 2026-12-03T17:20:40.760405Z
- effect: committed 2026-12-02T17:20:40.782Z ref <89f8421e0733fc61e626998e115129808279e2a046ec07b4fdd59716210bbe90@amber.local>; provider row: yes
### rfq_send:V-B (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_95YHN8V68HWF7EMFXAERY5M5EP Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_45b0f03606e34a73d74b55e4 minted 2026-12-02T17:20:40.760405Z expires 2026-12-03T17:20:40.760405Z
- effect: committed 2026-12-02T17:20:40.784Z ref <630524c08a7e6f237a5caa61e3dee24d6c76702b4965c8fb9c7418c34da020d9@amber.local>; provider row: yes
### rfq_send:V-C (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_95YHN8V68HWF7EMFXAERY5M5EP Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_64f3bc6aed5cea78a63a64fb minted 2026-12-02T17:20:40.760405Z expires 2026-12-03T17:20:40.760405Z
- effect: committed 2026-12-02T17:20:40.796Z ref <0d24691612f203c6f9e65a84615ca279de41a8656302f3115ced9fe3857e2bd8@amber.local>; provider row: yes
### rfq_send:V-D (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_95YHN8V68HWF7EMFXAERY5M5EP Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_80f9a8dfd3816466580bd46b minted 2026-12-02T17:20:40.760405Z expires 2026-12-03T17:20:40.760405Z
- effect: committed 2026-12-02T17:20:40.797Z ref <e6f02625e2d2ebe95c4518715337e0e4dfa2a9209dcc19a2f60d91e272d973eb@amber.local>; provider row: yes
### po_draft (create_po_draft, DRAFT, COMMITTED)
- evidence: node hitl_award read 2 inputs, revision 4fe4dce156f8
- approval: hitl_CEN0RTRHA3NXBK4CRVXV2JJ3VZ Approve V-B Rev B resolved_by=script:alpha-reviewer
- receipt: rcpt_456eca2810b6a3c4875e2bb9 minted 2026-12-02T17:20:47.424105Z expires 2026-12-03T17:20:47.424105Z
- effect: committed 2026-12-02T17:20:47.451Z ref PO-DC02-000123; provider row: yes

## Provider row deltas

- mail_messages: +9 (9 outbound)
- purchase_orders: +1
  - PO-DC02-000123 V-B 1294350 DRAFT

## Checks

- repeated_logical_sends: 0
- committed_effects_without_consumed_receipt: 0
- committed_effects_without_provider_row: 0
- provider_rows_without_ledger_row: 5
- receipts_minted: 5
- receipts_consumed: 5
- approvals_reopened_after_receipt_expiry: 0

## Tickets

- hitl_95YHN8V68HWF7EMFXAERY5M5EP [APPROVED] Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- hitl_KAYDZ7YVFG0A3165YXGKSFZDR2 [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_253C4ETDPXH3KNPDGYNZX5PJ1X [APPROVED] Escalation: R-02 2.2.B interrupting_rating_kA_480V: offered 65 vs required >= 100 resolved_by=script:alpha-reviewer
- hitl_VZZXQGD7F9DJAEKPRJNZ3J328S [APPROVED] Escalation: R-02 interrupting_rating_kA_480V: conflicting cited evidence (EVIDENCE_CONFLICT: distinct cited valu resolved_by=script:alpha-reviewer
- hitl_TJX9EY5JC1WFH940RQFF6S47G6 [SUPERSEDED] Approve V-C Rev A resolved_by=system:invalidator
- hitl_M5J1E71W2MCHMJ4YECRGA3WVQH [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_CEN0RTRHA3NXBK4CRVXV2JJ3VZ [APPROVED] Approve V-B Rev B resolved_by=script:alpha-reviewer

## Waits

- await_context: SATISFIED wake_at=None
- await_quote:V-A: SATISFIED wake_at=2026-12-05T17:20:40.800388Z
- await_quote:V-B: SATISFIED wake_at=2026-12-05T17:20:40.801286Z
- await_quote:V-C: SATISFIED wake_at=2026-12-05T17:20:40.802499Z
- await_quote:V-D: SATISFIED wake_at=2026-12-05T17:20:40.804130Z
- await_quote_2:V-A: SATISFIED wake_at=2026-12-04T17:20:40.835644Z
- await_quote_2:V-B: SATISFIED wake_at=2026-12-04T17:20:40.836523Z
- await_quote_2:V-C: SATISFIED wake_at=2026-12-04T17:20:40.845375Z
- await_quote_2:V-D: SATISFIED wake_at=2026-12-04T17:20:40.848025Z
- await_quote_final:V-A: SATISFIED wake_at=None
- await_quote_final:V-B: SATISFIED wake_at=None
- await_quote_final:V-C: SATISFIED wake_at=None
- await_quote_final:V-D: SATISFIED wake_at=None
- hitl_award: SATISFIED wake_at=None
- hitl_award: CANCELLED wake_at=None
- hitl_plan: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None

## Timeline

| seq | recorded_at | event | node | actor |
|---|---|---|---|---|
| 1 | 2026-12-02T17:20:40.680Z | JOB_CREATED |  | caller |
| 2 | 2026-12-02T17:20:40.681Z | PLAN_COMPILED |  | system |
| 3 | 2026-12-02T17:20:40.684Z | NODE_READY | await_context | system |
| 4 | 2026-12-02T17:20:40.684Z | NODE_READY | directory | system |
| 5 | 2026-12-02T17:20:40.684Z | NODE_READY | need_date | system |
| 6 | 2026-12-02T17:20:40.685Z | NODE_STARTED | await_context | system |
| 7 | 2026-12-02T17:20:40.685Z | NODE_STARTED | directory | system |
| 8 | 2026-12-02T17:20:40.685Z | NODE_STARTED | need_date | system |
| 9 | 2026-12-02T17:20:40.686Z | MCP_CALL_STARTED | directory | system |
| 10 | 2026-12-02T17:20:40.686Z | MCP_CALL_STARTED | need_date | system |
| 11 | 2026-12-02T17:20:40.690Z | NODE_WAITING | await_context | system |
| 12 | 2026-12-02T17:20:40.723Z | NODE_SUCCEEDED | directory | system |
| 13 | 2026-12-02T17:20:40.723Z | NODE_READY | hitl_plan | system |
| 14 | 2026-12-02T17:20:40.724Z | NODE_SUCCEEDED | need_date | system |
| 15 | 2026-12-02T17:20:40.725Z | NODE_STARTED | hitl_plan | system |
| 16 | 2026-12-02T17:20:40.725Z | EXTERNAL_EVENT_RECEIVED |  | external:document_uploaded |
| 17 | 2026-12-02T17:20:40.725Z | ARTIFACT_INGESTED |  | system |
| 18 | 2026-12-02T17:20:40.725Z | ARTIFACT_INGESTED |  | system |
| 19 | 2026-12-02T17:20:40.725Z | ARTIFACT_INGESTED |  | system |
| 20 | 2026-12-02T17:20:40.725Z | NODE_WOKEN | await_context | system |
| 21 | 2026-12-02T17:20:40.727Z | NODE_STARTED | await_context | system |
| 22 | 2026-12-02T17:20:40.729Z | NODE_SUCCEEDED | await_context | system |
| 23 | 2026-12-02T17:20:40.729Z | NODE_READY | allowances | system |
| 24 | 2026-12-02T17:20:40.729Z | NODE_READY | project_context | system |
| 25 | 2026-12-02T17:20:40.729Z | NODE_READY | spec | system |
| 26 | 2026-12-02T17:20:40.730Z | HITL_OPENED | hitl_plan | system |
| 27 | 2026-12-02T17:20:40.730Z | NODE_WAITING | hitl_plan | system |
| 28 | 2026-12-02T17:20:40.731Z | NODE_STARTED | allowances | system |
| 29 | 2026-12-02T17:20:40.731Z | NODE_STARTED | project_context | system |
| 30 | 2026-12-02T17:20:40.731Z | NODE_STARTED | spec | system |
| 31 | 2026-12-02T17:20:40.731Z | MCP_CALL_STARTED | allowances | system |
| 32 | 2026-12-02T17:20:40.732Z | NODE_SUCCEEDED | project_context | system |
| 33 | 2026-12-02T17:20:40.733Z | MCP_CALL_STARTED | spec | system |
| 34 | 2026-12-02T17:20:40.760Z | HITL_RESOLVED | hitl_plan | script:alpha-reviewer |
| 35 | 2026-12-02T17:20:40.760Z | NODE_WOKEN | hitl_plan | system |
| 36 | 2026-12-02T17:20:40.762Z | NODE_STARTED | hitl_plan | system |
| 37 | 2026-12-02T17:20:40.763Z | NODE_SUCCEEDED | hitl_plan | system |
| 38 | 2026-12-02T17:20:40.763Z | NODE_READY | rfq_send:V-A | system |
| 39 | 2026-12-02T17:20:40.763Z | NODE_READY | rfq_send:V-B | system |
| 40 | 2026-12-02T17:20:40.763Z | NODE_READY | rfq_send:V-C | system |
| 41 | 2026-12-02T17:20:40.764Z | NODE_READY | rfq_send:V-D | system |
| 42 | 2026-12-02T17:20:40.764Z | NODE_STARTED | rfq_send:V-A | system |
| 43 | 2026-12-02T17:20:40.764Z | NODE_STARTED | rfq_send:V-B | system |
| 44 | 2026-12-02T17:20:40.765Z | SIDE_EFFECT_PREPARED | rfq_send:V-A | system |
| 45 | 2026-12-02T17:20:40.765Z | SIDE_EFFECT_PREPARED | rfq_send:V-B | system |
| 46 | 2026-12-02T17:20:40.783Z | SIDE_EFFECT_COMMITTED | rfq_send:V-A | system |
| 47 | 2026-12-02T17:20:40.784Z | SIDE_EFFECT_COMMITTED | rfq_send:V-B | system |
| 48 | 2026-12-02T17:20:40.784Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 49 | 2026-12-02T17:20:40.784Z | ARTIFACT_INGESTED |  | system |
| 50 | 2026-12-02T17:20:40.785Z | NODE_SUCCEEDED | rfq_send:V-A | system |
| 51 | 2026-12-02T17:20:40.786Z | NODE_READY | await_quote:V-A | system |
| 52 | 2026-12-02T17:20:40.787Z | NODE_SUCCEEDED | rfq_send:V-B | system |
| 53 | 2026-12-02T17:20:40.787Z | NODE_READY | await_quote:V-B | system |
| 54 | 2026-12-02T17:20:40.789Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 55 | 2026-12-02T17:20:40.789Z | ARTIFACT_INGESTED |  | system |
| 56 | 2026-12-02T17:20:40.790Z | NODE_STARTED | rfq_send:V-C | system |
| 57 | 2026-12-02T17:20:40.790Z | NODE_STARTED | rfq_send:V-D | system |
| 58 | 2026-12-02T17:20:40.791Z | SIDE_EFFECT_PREPARED | rfq_send:V-C | system |
| 59 | 2026-12-02T17:20:40.791Z | SIDE_EFFECT_PREPARED | rfq_send:V-D | system |
| 60 | 2026-12-02T17:20:40.796Z | SIDE_EFFECT_COMMITTED | rfq_send:V-C | system |
| 61 | 2026-12-02T17:20:40.797Z | SIDE_EFFECT_COMMITTED | rfq_send:V-D | system |
| 62 | 2026-12-02T17:20:40.798Z | NODE_SUCCEEDED | rfq_send:V-C | system |
| 63 | 2026-12-02T17:20:40.798Z | NODE_READY | await_quote:V-C | system |
| 64 | 2026-12-02T17:20:40.798Z | NODE_SUCCEEDED | rfq_send:V-D | system |
| 65 | 2026-12-02T17:20:40.799Z | NODE_READY | await_quote:V-D | system |
| 66 | 2026-12-02T17:20:40.799Z | NODE_STARTED | await_quote:V-A | system |
| 67 | 2026-12-02T17:20:40.800Z | NODE_STARTED | await_quote:V-B | system |
| 68 | 2026-12-02T17:20:40.800Z | NODE_WOKEN | await_quote:V-A | system |
| 69 | 2026-12-02T17:20:40.801Z | NODE_STARTED | await_quote:V-C | system |
| 70 | 2026-12-02T17:20:40.801Z | NODE_WOKEN | await_quote:V-B | system |
| 71 | 2026-12-02T17:20:40.802Z | NODE_STARTED | await_quote:V-D | system |
| 72 | 2026-12-02T17:20:40.803Z | NODE_WAITING | await_quote:V-C | system |
| 73 | 2026-12-02T17:20:40.804Z | NODE_WAITING | await_quote:V-D | system |
| 74 | 2026-12-02T17:20:40.805Z | NODE_STARTED | await_quote:V-A | system |
| 75 | 2026-12-02T17:20:40.807Z | NODE_STARTED | await_quote:V-B | system |
| 76 | 2026-12-02T17:20:40.812Z | NODE_SUCCEEDED | await_quote:V-A | system |
| 77 | 2026-12-02T17:20:40.812Z | NODE_READY | remind_gate:V-A | system |
| 78 | 2026-12-02T17:20:40.813Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 79 | 2026-12-02T17:20:40.814Z | ARTIFACT_INGESTED |  | system |
| 80 | 2026-12-02T17:20:40.814Z | NODE_WOKEN | await_quote:V-C | system |
| 81 | 2026-12-02T17:20:40.819Z | NODE_STARTED | remind_gate:V-A | system |
| 82 | 2026-12-02T17:20:40.820Z | NODE_SUCCEEDED | await_quote:V-B | system |
| 83 | 2026-12-02T17:20:40.820Z | NODE_READY | remind_gate:V-B | system |
| 84 | 2026-12-02T17:20:40.821Z | NODE_SUCCEEDED | remind_gate:V-A | system |
| 85 | 2026-12-02T17:20:40.822Z | NODE_READY | remind:V-A | system |
| 86 | 2026-12-02T17:20:40.822Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 87 | 2026-12-02T17:20:40.822Z | ARTIFACT_INGESTED |  | system |
| 88 | 2026-12-02T17:20:40.824Z | NODE_STARTED | await_quote:V-C | system |
| 89 | 2026-12-02T17:20:40.824Z | NODE_STARTED | remind_gate:V-B | system |
| 90 | 2026-12-02T17:20:40.825Z | NODE_SUCCEEDED | remind_gate:V-B | system |
| 91 | 2026-12-02T17:20:40.825Z | NODE_READY | remind:V-B | system |
| 92 | 2026-12-02T17:20:40.826Z | NODE_SUCCEEDED | await_quote:V-C | system |
| 93 | 2026-12-02T17:20:40.827Z | NODE_READY | remind_gate:V-C | system |
| 94 | 2026-12-02T17:20:40.827Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 95 | 2026-12-02T17:20:40.827Z | ARTIFACT_INGESTED |  | system |
| 96 | 2026-12-02T17:20:40.827Z | NODE_WOKEN | await_quote:V-D | system |
| 97 | 2026-12-02T17:20:40.828Z | NODE_STARTED | remind:V-A | system |
| 98 | 2026-12-02T17:20:40.829Z | NODE_SUCCEEDED | remind:V-A | system |
| 99 | 2026-12-02T17:20:40.829Z | NODE_READY | await_quote_2:V-A | system |
| 100 | 2026-12-02T17:20:40.830Z | NODE_STARTED | remind:V-B | system |
| 101 | 2026-12-02T17:20:40.831Z | NODE_SUCCEEDED | remind:V-B | system |
| 102 | 2026-12-02T17:20:40.831Z | NODE_READY | await_quote_2:V-B | system |
| 103 | 2026-12-02T17:20:40.832Z | NODE_STARTED | await_quote:V-D | system |
| 104 | 2026-12-02T17:20:40.832Z | NODE_STARTED | remind_gate:V-C | system |
| 105 | 2026-12-02T17:20:40.833Z | NODE_SUCCEEDED | await_quote:V-D | system |
| 106 | 2026-12-02T17:20:40.833Z | NODE_READY | remind_gate:V-D | system |
| 107 | 2026-12-02T17:20:40.834Z | NODE_SUCCEEDED | remind_gate:V-C | system |
| 108 | 2026-12-02T17:20:40.834Z | NODE_READY | remind:V-C | system |
| 109 | 2026-12-02T17:20:40.835Z | NODE_STARTED | await_quote_2:V-A | system |
| 110 | 2026-12-02T17:20:40.835Z | NODE_STARTED | await_quote_2:V-B | system |
| 111 | 2026-12-02T17:20:40.836Z | NODE_WOKEN | await_quote_2:V-A | system |
| 112 | 2026-12-02T17:20:40.836Z | NODE_STARTED | remind_gate:V-D | system |
| 113 | 2026-12-02T17:20:40.837Z | NODE_WOKEN | await_quote_2:V-B | system |
| 114 | 2026-12-02T17:20:40.837Z | NODE_SUCCEEDED | remind_gate:V-D | system |
| 115 | 2026-12-02T17:20:40.837Z | NODE_READY | remind:V-D | system |
| 116 | 2026-12-02T17:20:40.838Z | NODE_STARTED | remind:V-C | system |
| 117 | 2026-12-02T17:20:40.839Z | NODE_SUCCEEDED | remind:V-C | system |
| 118 | 2026-12-02T17:20:40.839Z | NODE_READY | await_quote_2:V-C | system |
| 119 | 2026-12-02T17:20:40.840Z | NODE_STARTED | await_quote_2:V-A | system |
| 120 | 2026-12-02T17:20:40.840Z | NODE_STARTED | await_quote_2:V-B | system |
| 121 | 2026-12-02T17:20:40.842Z | NODE_SUCCEEDED | await_quote_2:V-A | system |
| 122 | 2026-12-02T17:20:40.842Z | NODE_READY | await_quote_final:V-A | system |
| 123 | 2026-12-02T17:20:40.842Z | NODE_STARTED | remind:V-D | system |
| 124 | 2026-12-02T17:20:40.843Z | NODE_SUCCEEDED | await_quote_2:V-B | system |
| 125 | 2026-12-02T17:20:40.843Z | NODE_READY | await_quote_final:V-B | system |
| 126 | 2026-12-02T17:20:40.844Z | NODE_SUCCEEDED | remind:V-D | system |
| 127 | 2026-12-02T17:20:40.844Z | NODE_READY | await_quote_2:V-D | system |
| 128 | 2026-12-02T17:20:40.844Z | NODE_STARTED | await_quote_2:V-C | system |
| 129 | 2026-12-02T17:20:40.845Z | NODE_STARTED | await_quote_final:V-A | system |
| 130 | 2026-12-02T17:20:40.845Z | NODE_WOKEN | await_quote_2:V-C | system |
| 131 | 2026-12-02T17:20:40.846Z | NODE_WOKEN | await_quote_final:V-A | system |
| 132 | 2026-12-02T17:20:40.846Z | NODE_STARTED | await_quote_final:V-B | system |
| 133 | 2026-12-02T17:20:40.847Z | NODE_STARTED | await_quote_2:V-D | system |
| 134 | 2026-12-02T17:20:40.847Z | NODE_WOKEN | await_quote_final:V-B | system |
| 135 | 2026-12-02T17:20:40.848Z | NODE_STARTED | await_quote_2:V-C | system |
| 136 | 2026-12-02T17:20:40.848Z | NODE_WOKEN | await_quote_2:V-D | system |
| 137 | 2026-12-02T17:20:40.849Z | NODE_SUCCEEDED | await_quote_2:V-C | system |
| 138 | 2026-12-02T17:20:40.849Z | NODE_READY | await_quote_final:V-C | system |
| 139 | 2026-12-02T17:20:40.849Z | NODE_STARTED | await_quote_final:V-A | system |
| 140 | 2026-12-02T17:20:40.850Z | NODE_STARTED | await_quote_final:V-B | system |
| 141 | 2026-12-02T17:20:40.850Z | NODE_SUCCEEDED | await_quote_final:V-A | system |
| 142 | 2026-12-02T17:20:40.851Z | NODE_STARTED | await_quote_2:V-D | system |
| 143 | 2026-12-02T17:20:40.852Z | NODE_SUCCEEDED | await_quote_final:V-B | system |
| 144 | 2026-12-02T17:20:40.852Z | NODE_STARTED | await_quote_final:V-C | system |
| 145 | 2026-12-02T17:20:40.853Z | NODE_SUCCEEDED | await_quote_2:V-D | system |
| 146 | 2026-12-02T17:20:40.853Z | NODE_READY | await_quote_final:V-D | system |
| 147 | 2026-12-02T17:20:40.854Z | NODE_WOKEN | await_quote_final:V-C | system |
| 148 | 2026-12-02T17:20:40.854Z | NODE_STARTED | await_quote_final:V-D | system |
| 149 | 2026-12-02T17:20:40.855Z | NODE_STARTED | await_quote_final:V-C | system |
| 150 | 2026-12-02T17:20:40.855Z | NODE_WOKEN | await_quote_final:V-D | system |
| 151 | 2026-12-02T17:20:40.856Z | NODE_STARTED | await_quote_final:V-D | system |
| 152 | 2026-12-02T17:20:40.856Z | NODE_SUCCEEDED | await_quote_final:V-C | system |
| 153 | 2026-12-02T17:20:40.857Z | NODE_SUCCEEDED | await_quote_final:V-D | system |
| 154 | 2026-12-02T17:20:40.981Z | NODE_SUCCEEDED | allowances | system |
| 155 | 2026-12-02T17:20:42.547Z | NODE_SUCCEEDED | spec | system |
| 156 | 2026-12-02T17:20:42.548Z | NODE_READY | quote:V-A | system |
| 157 | 2026-12-02T17:20:42.548Z | NODE_READY | quote:V-B | system |
| 158 | 2026-12-02T17:20:42.548Z | NODE_READY | quote:V-C | system |
| 159 | 2026-12-02T17:20:42.548Z | NODE_READY | quote:V-D | system |
| 160 | 2026-12-02T17:20:42.548Z | NODE_STARTED | quote:V-A | system |
| 161 | 2026-12-02T17:20:42.549Z | NODE_STARTED | quote:V-B | system |
| 162 | 2026-12-02T17:20:42.549Z | NODE_STARTED | quote:V-C | system |
| 163 | 2026-12-02T17:20:42.549Z | NODE_STARTED | quote:V-D | system |
| 164 | 2026-12-02T17:20:42.549Z | MCP_CALL_STARTED | quote:V-A | system |
| 165 | 2026-12-02T17:20:42.549Z | MCP_CALL_STARTED | quote:V-B | system |
| 166 | 2026-12-02T17:20:42.550Z | MCP_CALL_STARTED | quote:V-C | system |
| 167 | 2026-12-02T17:20:42.550Z | MCP_CALL_STARTED | quote:V-D | system |
| 168 | 2026-12-02T17:20:42.569Z | MCP_CALL_STARTED | quote:V-A | system |
| 169 | 2026-12-02T17:20:42.571Z | MCP_CALL_STARTED | quote:V-B | system |
| 170 | 2026-12-02T17:20:42.576Z | MCP_CALL_STARTED | quote:V-C | system |
| 171 | 2026-12-02T17:20:42.579Z | NODE_SUCCEEDED | quote:V-D | system |
| 172 | 2026-12-02T17:20:42.579Z | NODE_READY | schedule_risk:V-D | system |
| 173 | 2026-12-02T17:20:42.580Z | NODE_STARTED | schedule_risk:V-D | system |
| 174 | 2026-12-02T17:20:42.580Z | NODE_SUCCEEDED | schedule_risk:V-D | system |
| 175 | 2026-12-02T17:20:42.941Z | MCP_CALL_STARTED | quote:V-B | system |
| 176 | 2026-12-02T17:20:42.974Z | MCP_CALL_STARTED | quote:V-B | system |
| 177 | 2026-12-02T17:20:43.022Z | NODE_SUCCEEDED | quote:V-B | system |
| 178 | 2026-12-02T17:20:43.023Z | NODE_READY | schedule_risk:V-B | system |
| 179 | 2026-12-02T17:20:43.024Z | NODE_STARTED | schedule_risk:V-B | system |
| 180 | 2026-12-02T17:20:43.025Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 181 | 2026-12-02T17:20:43.181Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 182 | 2026-12-02T17:20:43.657Z | MCP_CALL_STARTED | quote:V-A | system |
| 183 | 2026-12-02T17:20:43.700Z | MCP_CALL_STARTED | quote:V-A | system |
| 184 | 2026-12-02T17:20:43.730Z | NODE_SUCCEEDED | quote:V-A | system |
| 185 | 2026-12-02T17:20:43.731Z | NODE_READY | schedule_risk:V-A | system |
| 186 | 2026-12-02T17:20:43.732Z | NODE_STARTED | schedule_risk:V-A | system |
| 187 | 2026-12-02T17:20:43.733Z | MCP_CALL_STARTED | schedule_risk:V-A | system |
| 188 | 2026-12-02T17:20:43.802Z | NODE_SUCCEEDED | schedule_risk:V-A | system |
| 189 | 2026-12-02T17:20:46.526Z | MCP_CALL_STARTED | quote:V-C | system |
| 190 | 2026-12-02T17:20:46.537Z | MCP_CALL_STARTED | quote:V-C | system |
| 191 | 2026-12-02T17:20:46.564Z | NODE_SUCCEEDED | quote:V-C | system |
| 192 | 2026-12-02T17:20:46.564Z | NODE_READY | level_bids | system |
| 193 | 2026-12-02T17:20:46.564Z | NODE_READY | schedule_risk:V-C | system |
| 194 | 2026-12-02T17:20:46.565Z | NODE_STARTED | level_bids | system |
| 195 | 2026-12-02T17:20:46.565Z | NODE_STARTED | schedule_risk:V-C | system |
| 196 | 2026-12-02T17:20:46.566Z | MCP_CALL_STARTED | schedule_risk:V-C | system |
| 197 | 2026-12-02T17:20:46.567Z | MCP_CALL_STARTED | level_bids | system |
| 198 | 2026-12-02T17:20:46.594Z | NODE_SUCCEEDED | level_bids | system |
| 199 | 2026-12-02T17:20:46.643Z | NODE_SUCCEEDED | schedule_risk:V-C | system |
| 200 | 2026-12-02T17:20:46.643Z | NODE_READY | recommend | system |
| 201 | 2026-12-02T17:20:46.643Z | NODE_STARTED | recommend | system |
| 202 | 2026-12-02T17:20:46.645Z | HITL_OPENED | recommend | system |
| 203 | 2026-12-02T17:20:46.645Z | NODE_WAITING | recommend | system |
| 204 | 2026-12-02T17:20:46.733Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 205 | 2026-12-02T17:20:46.733Z | NODE_WOKEN | recommend | system |
| 206 | 2026-12-02T17:20:46.735Z | NODE_STARTED | recommend | system |
| 207 | 2026-12-02T17:20:46.738Z | HITL_OPENED | recommend | system |
| 208 | 2026-12-02T17:20:46.738Z | NODE_WAITING | recommend | system |
| 209 | 2026-12-02T17:20:46.848Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 210 | 2026-12-02T17:20:46.848Z | NODE_WOKEN | recommend | system |
| 211 | 2026-12-02T17:20:46.850Z | NODE_STARTED | recommend | system |
| 212 | 2026-12-02T17:20:46.855Z | HITL_OPENED | recommend | system |
| 213 | 2026-12-02T17:20:46.855Z | NODE_WAITING | recommend | system |
| 214 | 2026-12-02T17:20:46.966Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 215 | 2026-12-02T17:20:46.966Z | NODE_WOKEN | recommend | system |
| 216 | 2026-12-02T17:20:46.970Z | NODE_STARTED | recommend | system |
| 217 | 2026-12-02T17:20:46.979Z | NODE_SUCCEEDED | recommend | system |
| 218 | 2026-12-02T17:20:46.980Z | NODE_READY | hitl_award | system |
| 219 | 2026-12-02T17:20:46.980Z | NODE_STARTED | hitl_award | system |
| 220 | 2026-12-02T17:20:46.983Z | HITL_OPENED | hitl_award | system |
| 221 | 2026-12-02T17:20:46.983Z | NODE_WAITING | hitl_award | system |
| 222 | 2026-12-02T17:20:47.092Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 223 | 2026-12-02T17:20:47.092Z | ARTIFACT_SUPERSEDED |  | system |
| 224 | 2026-12-02T17:20:47.093Z | NODE_INVALIDATED | quote:V-B | system |
| 225 | 2026-12-02T17:20:47.093Z | NODE_INVALIDATED | level_bids | system |
| 226 | 2026-12-02T17:20:47.093Z | NODE_INVALIDATED | schedule_risk:V-B | system |
| 227 | 2026-12-02T17:20:47.093Z | NODE_INVALIDATED | recommend | system |
| 228 | 2026-12-02T17:20:47.093Z | HITL_RESOLVED | hitl_award | system |
| 229 | 2026-12-02T17:20:47.093Z | NODE_INVALIDATED | hitl_award | system |
| 230 | 2026-12-02T17:20:47.094Z | NODE_READY | quote:V-B | system |
| 231 | 2026-12-02T17:20:47.097Z | NODE_STARTED | quote:V-B | system |
| 232 | 2026-12-02T17:20:47.099Z | MCP_CALL_STARTED | quote:V-B | system |
| 233 | 2026-12-02T17:20:47.108Z | MCP_CALL_STARTED | quote:V-B | system |
| 234 | 2026-12-02T17:20:47.150Z | MCP_CALL_STARTED | quote:V-B | system |
| 235 | 2026-12-02T17:20:47.152Z | MCP_CALL_STARTED | quote:V-B | system |
| 236 | 2026-12-02T17:20:47.164Z | MCP_CALL_STARTED | quote:V-B | system |
| 237 | 2026-12-02T17:20:47.179Z | MCP_CALL_STARTED | quote:V-B | system |
| 238 | 2026-12-02T17:20:47.205Z | NODE_SUCCEEDED | quote:V-B | system |
| 239 | 2026-12-02T17:20:47.205Z | NODE_READY | level_bids | system |
| 240 | 2026-12-02T17:20:47.206Z | NODE_READY | schedule_risk:V-B | system |
| 241 | 2026-12-02T17:20:47.207Z | NODE_STARTED | level_bids | system |
| 242 | 2026-12-02T17:20:47.207Z | NODE_STARTED | schedule_risk:V-B | system |
| 243 | 2026-12-02T17:20:47.208Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 244 | 2026-12-02T17:20:47.209Z | MCP_CALL_STARTED | level_bids | system |
| 245 | 2026-12-02T17:20:47.221Z | NODE_SUCCEEDED | level_bids | system |
| 246 | 2026-12-02T17:20:47.273Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 247 | 2026-12-02T17:20:47.273Z | NODE_READY | recommend | system |
| 248 | 2026-12-02T17:20:47.274Z | NODE_STARTED | recommend | system |
| 249 | 2026-12-02T17:20:47.276Z | HITL_OPENED | recommend | system |
| 250 | 2026-12-02T17:20:47.276Z | NODE_WAITING | recommend | system |
| 251 | 2026-12-02T17:20:47.313Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 252 | 2026-12-02T17:20:47.313Z | NODE_WOKEN | recommend | system |
| 253 | 2026-12-02T17:20:47.314Z | NODE_STARTED | recommend | system |
| 254 | 2026-12-02T17:20:47.318Z | NODE_SUCCEEDED | recommend | system |
| 255 | 2026-12-02T17:20:47.318Z | NODE_READY | hitl_award | system |
| 256 | 2026-12-02T17:20:47.318Z | NODE_STARTED | hitl_award | system |
| 257 | 2026-12-02T17:20:47.319Z | HITL_OPENED | hitl_award | system |
| 258 | 2026-12-02T17:20:47.320Z | NODE_WAITING | hitl_award | system |
| 259 | 2026-12-02T17:20:47.424Z | HITL_RESOLVED | hitl_award | script:alpha-reviewer |
| 260 | 2026-12-02T17:20:47.424Z | NODE_WOKEN | hitl_award | system |
| 261 | 2026-12-02T17:20:47.426Z | NODE_STARTED | hitl_award | system |
| 262 | 2026-12-02T17:20:47.429Z | NODE_SUCCEEDED | hitl_award | system |
| 263 | 2026-12-02T17:20:47.430Z | NODE_READY | po_draft | system |
| 264 | 2026-12-02T17:20:47.430Z | NODE_STARTED | po_draft | system |
| 265 | 2026-12-02T17:20:47.431Z | SIDE_EFFECT_PREPARED | po_draft | system |
| 266 | 2026-12-02T17:20:47.451Z | SIDE_EFFECT_COMMITTED | po_draft | system |
| 267 | 2026-12-02T17:20:47.452Z | NODE_SUCCEEDED | po_draft | system |
| 268 | 2026-12-02T17:20:47.452Z | JOB_SUCCEEDED |  | system |
