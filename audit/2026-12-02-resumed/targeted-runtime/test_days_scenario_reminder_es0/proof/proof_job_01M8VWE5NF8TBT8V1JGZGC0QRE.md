# Proof export: job_01M8VWE5NF8TBT8V1JGZGC0QRE

- goal: Procure the Alpha switchgear package (days scenario)
- status: SUCCEEDED   outcome: COMPLETED_WITH_HANDOFF
- recorded_at is wall time; engine-clock (simulated) instants are in waits.wake_at, NODE_WOKEN.payload.at, receipts.minted_at/expires_at

## Outcomes

- met: email/send_email by rfq_send:V-A (<a2c03ce48639ed78924696a85ececd04ccfe3cc3f7c287be7cb3f4c59cbe87dc@amber.local>)
- met: email/send_email by rfq_send:V-B (<0338797357d534cad687bc16d4902d7322ec97b130c64469b49fb19c94959d5a@amber.local>)
- met: email/send_email by remind:V-B (<f579a8f9d9fe746b75d453c6cbd6128373f3a51dfcd4fd37975d6892899fb453@amber.local>)
- handed off: erp/create_po_draft by po_draft (PO-DC02-ebb583): draft, issue handed off

## Logical sends (connector / action / vendor / phase)

- email/send_email vendor=V-A phase=rfq: 1
- email/send_email vendor=V-B phase=reminder: 1
- email/send_email vendor=V-B phase=rfq: 1
- erp/create_po_draft vendor=None phase=po_draft: 1

## Evidence -> approval -> receipt -> effect

### rfq_send:V-A (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision db64bcea4575
- approval: hitl_YE1N9P3P255353B4RDTKD5NH41 Approve RFQs for Alpha 480V main switchgear package resolved_by=script:days-driver
- receipt: rcpt_71ce3fe3b12df95d4acc9414 minted 2026-12-01T09:00:00.000000Z expires 2026-12-02T09:00:00.000000Z
- effect: committed 2026-12-02T17:22:04.109Z ref <a2c03ce48639ed78924696a85ececd04ccfe3cc3f7c287be7cb3f4c59cbe87dc@amber.local>; provider row: yes
### rfq_send:V-B (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision db64bcea4575
- approval: hitl_YE1N9P3P255353B4RDTKD5NH41 Approve RFQs for Alpha 480V main switchgear package resolved_by=script:days-driver
- receipt: rcpt_4b00aa53ba5fe992f442b896 minted 2026-12-01T09:00:00.000000Z expires 2026-12-02T09:00:00.000000Z
- effect: committed 2026-12-02T17:22:04.109Z ref <0338797357d534cad687bc16d4902d7322ec97b130c64469b49fb19c94959d5a@amber.local>; provider row: yes
### remind:V-B (send_email, COMMIT, COMMITTED)
- evidence: node remind_gate:V-B read 2 inputs, revision 27967016065a
- approval: hitl_3MQRDNQA21WB0TGJ9TDFS5X930 Approve reminder to V-B resolved_by=script:days-driver
- receipt: rcpt_43accbfc316192febd1efd8b minted 2026-12-04T09:00:00.000000Z expires 2026-12-05T09:00:00.000000Z
- effect: committed 2026-12-02T17:22:06.383Z ref <f579a8f9d9fe746b75d453c6cbd6128373f3a51dfcd4fd37975d6892899fb453@amber.local>; provider row: yes
### po_draft (create_po_draft, DRAFT, COMMITTED)
- evidence: node hitl_award read 2 inputs, revision c60d4bd2949c
- approval: hitl_BCBGK7724D8A0Z6Q6ATE81NG4N Approve V-A Rev B resolved_by=script:days-driver
- receipt: rcpt_19ec9abb79277ed254940a4d minted 2026-12-07T09:00:00.000000Z expires 2026-12-08T09:00:00.000000Z
- effect: committed 2026-12-02T17:22:09.191Z ref PO-DC02-ebb583; provider row: yes

## Provider row deltas

- mail_messages: +3 (3 outbound)
- purchase_orders: +1
  - PO-DC02-ebb583 V-A 90000 DRAFT

## Checks

- repeated_logical_sends: 0
- committed_effects_without_consumed_receipt: 0
- committed_effects_without_provider_row: 0
- provider_rows_without_ledger_row: 0
- receipts_minted: 4
- receipts_consumed: 4
- approvals_reopened_after_receipt_expiry: 0

## Tickets

- hitl_YE1N9P3P255353B4RDTKD5NH41 [APPROVED] Approve RFQs for Alpha 480V main switchgear package resolved_by=script:days-driver
- hitl_3MQRDNQA21WB0TGJ9TDFS5X930 [APPROVED] Approve reminder to V-B resolved_by=script:days-driver
- hitl_3BQER370MXB0Q7YTVNDN6RR4B2 [APPROVED] Vendor silent: V-B has not quoted after a reminder resolved_by=script:days-driver
- hitl_DC8X4W4XF816J80DV7GZ83DR4A [SUPERSEDED] Approve V-A Rev A resolved_by=system:invalidator
- hitl_BCBGK7724D8A0Z6Q6ATE81NG4N [APPROVED] Approve V-A Rev B resolved_by=script:days-driver
- hitl_6FT4FZN0WMQBTP2QGGE13BZS18 [APPROVED] Specialist unavailable: mcp-erp resolved_by=script:days-driver

## Waits

- await_context: SATISFIED wake_at=None
- await_quote:V-A: SATISFIED wake_at=2026-12-04T09:00:00.000000Z
- await_quote:V-B: TIMED_OUT wake_at=2026-12-04T09:00:00.000000Z
- await_quote_2:V-A: SATISFIED wake_at=2026-12-04T09:00:00.000000Z
- await_quote_2:V-B: TIMED_OUT wake_at=2026-12-06T09:00:00.000000Z
- await_quote_final:V-A: SATISFIED wake_at=None
- await_quote_final:V-B: SATISFIED wake_at=None
- await_quote_final:V-B: SATISFIED wake_at=None
- hitl_award: CANCELLED wake_at=None
- hitl_award: SATISFIED wake_at=None
- hitl_plan: SATISFIED wake_at=None
- po_draft: SATISFIED wake_at=None
- remind_gate:V-B: SATISFIED wake_at=None

## Timeline

| seq | recorded_at | event | node | actor |
|---|---|---|---|---|
| 1 | 2026-12-02T17:22:04.079Z | JOB_CREATED |  | caller |
| 2 | 2026-12-02T17:22:04.091Z | PLAN_COMPILED |  | system |
| 3 | 2026-12-02T17:22:04.091Z | NODE_READY | await_context | system |
| 4 | 2026-12-02T17:22:04.091Z | NODE_READY | directory | system |
| 5 | 2026-12-02T17:22:04.091Z | NODE_READY | need_date | system |
| 6 | 2026-12-02T17:22:04.093Z | EXTERNAL_EVENT_RECEIVED |  | external |
| 7 | 2026-12-02T17:22:04.093Z | ARTIFACT_INGESTED |  | system |
| 8 | 2026-12-02T17:22:04.093Z | ARTIFACT_INGESTED |  | system |
| 9 | 2026-12-02T17:22:04.093Z | ARTIFACT_INGESTED |  | system |
| 10 | 2026-12-02T17:22:04.093Z | NODE_STARTED | await_context | system |
| 11 | 2026-12-02T17:22:04.093Z | NODE_STARTED | directory | system |
| 12 | 2026-12-02T17:22:04.093Z | NODE_STARTED | need_date | system |
| 13 | 2026-12-02T17:22:04.094Z | NODE_SUCCEEDED | directory | system |
| 14 | 2026-12-02T17:22:04.095Z | NODE_READY | hitl_plan | system |
| 15 | 2026-12-02T17:22:04.095Z | NODE_SUCCEEDED | need_date | system |
| 16 | 2026-12-02T17:22:04.096Z | NODE_WOKEN | await_context | system |
| 17 | 2026-12-02T17:22:04.096Z | NODE_STARTED | hitl_plan | system |
| 18 | 2026-12-02T17:22:04.097Z | NODE_STARTED | await_context | system |
| 19 | 2026-12-02T17:22:04.098Z | NODE_SUCCEEDED | await_context | system |
| 20 | 2026-12-02T17:22:04.099Z | NODE_READY | allowances | system |
| 21 | 2026-12-02T17:22:04.099Z | NODE_READY | project_context | system |
| 22 | 2026-12-02T17:22:04.099Z | NODE_READY | spec | system |
| 23 | 2026-12-02T17:22:04.099Z | HITL_OPENED | hitl_plan | system |
| 24 | 2026-12-02T17:22:04.099Z | NODE_WAITING | hitl_plan | system |
| 25 | 2026-12-02T17:22:04.100Z | NODE_STARTED | allowances | system |
| 26 | 2026-12-02T17:22:04.100Z | NODE_STARTED | project_context | system |
| 27 | 2026-12-02T17:22:04.100Z | NODE_STARTED | spec | system |
| 28 | 2026-12-02T17:22:04.101Z | NODE_SUCCEEDED | allowances | system |
| 29 | 2026-12-02T17:22:04.102Z | NODE_SUCCEEDED | project_context | system |
| 30 | 2026-12-02T17:22:04.102Z | NODE_SUCCEEDED | spec | system |
| 31 | 2026-12-02T17:22:04.104Z | HITL_RESOLVED | hitl_plan | script:days-driver |
| 32 | 2026-12-02T17:22:04.104Z | NODE_WOKEN | hitl_plan | system |
| 33 | 2026-12-02T17:22:04.104Z | NODE_STARTED | hitl_plan | system |
| 34 | 2026-12-02T17:22:04.106Z | NODE_SUCCEEDED | hitl_plan | system |
| 35 | 2026-12-02T17:22:04.106Z | NODE_READY | rfq_send:V-A | system |
| 36 | 2026-12-02T17:22:04.106Z | NODE_READY | rfq_send:V-B | system |
| 37 | 2026-12-02T17:22:04.107Z | NODE_STARTED | rfq_send:V-A | system |
| 38 | 2026-12-02T17:22:04.107Z | NODE_STARTED | rfq_send:V-B | system |
| 39 | 2026-12-02T17:22:04.108Z | SIDE_EFFECT_PREPARED | rfq_send:V-A | system |
| 40 | 2026-12-02T17:22:04.108Z | SIDE_EFFECT_PREPARED | rfq_send:V-B | system |
| 41 | 2026-12-02T17:22:04.109Z | SIDE_EFFECT_COMMITTED | rfq_send:V-A | system |
| 42 | 2026-12-02T17:22:04.109Z | SIDE_EFFECT_COMMITTED | rfq_send:V-B | system |
| 43 | 2026-12-02T17:22:04.110Z | NODE_SUCCEEDED | rfq_send:V-A | system |
| 44 | 2026-12-02T17:22:04.110Z | NODE_READY | await_quote:V-A | system |
| 45 | 2026-12-02T17:22:04.111Z | NODE_SUCCEEDED | rfq_send:V-B | system |
| 46 | 2026-12-02T17:22:04.111Z | NODE_READY | await_quote:V-B | system |
| 47 | 2026-12-02T17:22:04.112Z | NODE_STARTED | await_quote:V-A | system |
| 48 | 2026-12-02T17:22:04.112Z | NODE_STARTED | await_quote:V-B | system |
| 49 | 2026-12-02T17:22:04.113Z | NODE_WAITING | await_quote:V-A | system |
| 50 | 2026-12-02T17:22:04.113Z | NODE_WAITING | await_quote:V-B | system |
| 51 | 2026-12-02T17:22:04.640Z | EXTERNAL_EVENT_RECEIVED |  | external |
| 52 | 2026-12-02T17:22:04.640Z | ARTIFACT_INGESTED |  | system |
| 53 | 2026-12-02T17:22:04.640Z | NODE_WOKEN | await_quote:V-A | system |
| 54 | 2026-12-02T17:22:04.641Z | NODE_STARTED | await_quote:V-A | system |
| 55 | 2026-12-02T17:22:04.643Z | NODE_SUCCEEDED | await_quote:V-A | system |
| 56 | 2026-12-02T17:22:04.643Z | NODE_READY | remind_gate:V-A | system |
| 57 | 2026-12-02T17:22:04.644Z | NODE_STARTED | remind_gate:V-A | system |
| 58 | 2026-12-02T17:22:04.644Z | NODE_SUCCEEDED | remind_gate:V-A | system |
| 59 | 2026-12-02T17:22:04.645Z | NODE_READY | remind:V-A | system |
| 60 | 2026-12-02T17:22:04.645Z | NODE_STARTED | remind:V-A | system |
| 61 | 2026-12-02T17:22:04.646Z | NODE_SUCCEEDED | remind:V-A | system |
| 62 | 2026-12-02T17:22:04.646Z | NODE_READY | await_quote_2:V-A | system |
| 63 | 2026-12-02T17:22:04.647Z | NODE_STARTED | await_quote_2:V-A | system |
| 64 | 2026-12-02T17:22:04.648Z | NODE_WOKEN | await_quote_2:V-A | system |
| 65 | 2026-12-02T17:22:04.648Z | NODE_STARTED | await_quote_2:V-A | system |
| 66 | 2026-12-02T17:22:04.649Z | NODE_SUCCEEDED | await_quote_2:V-A | system |
| 67 | 2026-12-02T17:22:04.649Z | NODE_READY | await_quote_final:V-A | system |
| 68 | 2026-12-02T17:22:04.650Z | NODE_STARTED | await_quote_final:V-A | system |
| 69 | 2026-12-02T17:22:04.651Z | NODE_WOKEN | await_quote_final:V-A | system |
| 70 | 2026-12-02T17:22:04.651Z | NODE_STARTED | await_quote_final:V-A | system |
| 71 | 2026-12-02T17:22:04.652Z | NODE_SUCCEEDED | await_quote_final:V-A | system |
| 72 | 2026-12-02T17:22:04.652Z | NODE_READY | quote:V-A | system |
| 73 | 2026-12-02T17:22:04.653Z | NODE_STARTED | quote:V-A | system |
| 74 | 2026-12-02T17:22:04.654Z | NODE_SUCCEEDED | quote:V-A | system |
| 75 | 2026-12-02T17:22:04.654Z | NODE_READY | schedule_risk:V-A | system |
| 76 | 2026-12-02T17:22:04.654Z | NODE_STARTED | schedule_risk:V-A | system |
| 77 | 2026-12-02T17:22:04.655Z | NODE_SUCCEEDED | schedule_risk:V-A | system |
| 78 | 2026-12-02T17:22:05.206Z | NODE_WOKEN | await_quote:V-B | system |
| 79 | 2026-12-02T17:22:05.206Z | NODE_STARTED | await_quote:V-B | system |
| 80 | 2026-12-02T17:22:05.210Z | NODE_SUCCEEDED | await_quote:V-B | system |
| 81 | 2026-12-02T17:22:05.210Z | NODE_READY | remind_gate:V-B | system |
| 82 | 2026-12-02T17:22:05.211Z | NODE_STARTED | remind_gate:V-B | system |
| 83 | 2026-12-02T17:22:05.213Z | HITL_OPENED | remind_gate:V-B | system |
| 84 | 2026-12-02T17:22:05.213Z | NODE_WAITING | remind_gate:V-B | system |
| 85 | 2026-12-02T17:22:06.378Z | HITL_RESOLVED | remind_gate:V-B | script:days-driver |
| 86 | 2026-12-02T17:22:06.379Z | NODE_WOKEN | remind_gate:V-B | system |
| 87 | 2026-12-02T17:22:06.380Z | NODE_STARTED | remind_gate:V-B | system |
| 88 | 2026-12-02T17:22:06.381Z | NODE_SUCCEEDED | remind_gate:V-B | system |
| 89 | 2026-12-02T17:22:06.381Z | NODE_READY | remind:V-B | system |
| 90 | 2026-12-02T17:22:06.382Z | NODE_STARTED | remind:V-B | system |
| 91 | 2026-12-02T17:22:06.383Z | SIDE_EFFECT_PREPARED | remind:V-B | system |
| 92 | 2026-12-02T17:22:06.383Z | SIDE_EFFECT_COMMITTED | remind:V-B | system |
| 93 | 2026-12-02T17:22:06.384Z | NODE_SUCCEEDED | remind:V-B | system |
| 94 | 2026-12-02T17:22:06.384Z | NODE_READY | await_quote_2:V-B | system |
| 95 | 2026-12-02T17:22:06.385Z | NODE_STARTED | await_quote_2:V-B | system |
| 96 | 2026-12-02T17:22:06.386Z | NODE_WAITING | await_quote_2:V-B | system |
| 97 | 2026-12-02T17:22:06.844Z | NODE_WOKEN | await_quote_2:V-B | system |
| 98 | 2026-12-02T17:22:06.844Z | NODE_STARTED | await_quote_2:V-B | system |
| 99 | 2026-12-02T17:22:06.846Z | NODE_SUCCEEDED | await_quote_2:V-B | system |
| 100 | 2026-12-02T17:22:06.846Z | NODE_READY | await_quote_final:V-B | system |
| 101 | 2026-12-02T17:22:06.846Z | NODE_STARTED | await_quote_final:V-B | system |
| 102 | 2026-12-02T17:22:06.847Z | HITL_OPENED | await_quote_final:V-B | system |
| 103 | 2026-12-02T17:22:06.847Z | NODE_WAITING | await_quote_final:V-B | system |
| 104 | 2026-12-02T17:22:07.744Z | HITL_RESOLVED | await_quote_final:V-B | script:days-driver |
| 105 | 2026-12-02T17:22:07.744Z | NODE_WOKEN | await_quote_final:V-B | system |
| 106 | 2026-12-02T17:22:07.745Z | EXTERNAL_EVENT_RECEIVED |  | external |
| 107 | 2026-12-02T17:22:07.745Z | ARTIFACT_INGESTED |  | system |
| 108 | 2026-12-02T17:22:07.746Z | NODE_STARTED | await_quote_final:V-B | system |
| 109 | 2026-12-02T17:22:07.747Z | NODE_WOKEN | await_quote_final:V-B | system |
| 110 | 2026-12-02T17:22:07.748Z | NODE_STARTED | await_quote_final:V-B | system |
| 111 | 2026-12-02T17:22:07.749Z | NODE_SUCCEEDED | await_quote_final:V-B | system |
| 112 | 2026-12-02T17:22:07.749Z | NODE_READY | quote:V-B | system |
| 113 | 2026-12-02T17:22:07.749Z | NODE_STARTED | quote:V-B | system |
| 114 | 2026-12-02T17:22:07.750Z | NODE_SUCCEEDED | quote:V-B | system |
| 115 | 2026-12-02T17:22:07.751Z | NODE_READY | level_bids | system |
| 116 | 2026-12-02T17:22:07.751Z | NODE_READY | schedule_risk:V-B | system |
| 117 | 2026-12-02T17:22:07.751Z | NODE_STARTED | level_bids | system |
| 118 | 2026-12-02T17:22:07.751Z | NODE_STARTED | schedule_risk:V-B | system |
| 119 | 2026-12-02T17:22:07.752Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 120 | 2026-12-02T17:22:07.753Z | NODE_SUCCEEDED | level_bids | system |
| 121 | 2026-12-02T17:22:07.754Z | NODE_READY | recommend | system |
| 122 | 2026-12-02T17:22:07.754Z | NODE_STARTED | recommend | system |
| 123 | 2026-12-02T17:22:07.755Z | NODE_SUCCEEDED | recommend | system |
| 124 | 2026-12-02T17:22:07.756Z | NODE_READY | hitl_award | system |
| 125 | 2026-12-02T17:22:07.756Z | NODE_STARTED | hitl_award | system |
| 126 | 2026-12-02T17:22:07.757Z | HITL_OPENED | hitl_award | system |
| 127 | 2026-12-02T17:22:07.758Z | NODE_WAITING | hitl_award | system |
| 128 | 2026-12-02T17:22:08.221Z | EXTERNAL_EVENT_RECEIVED |  | external |
| 129 | 2026-12-02T17:22:08.221Z | ARTIFACT_SUPERSEDED |  | system |
| 130 | 2026-12-02T17:22:08.222Z | NODE_INVALIDATED | quote:V-A | system |
| 131 | 2026-12-02T17:22:08.222Z | NODE_INVALIDATED | level_bids | system |
| 132 | 2026-12-02T17:22:08.222Z | NODE_INVALIDATED | schedule_risk:V-A | system |
| 133 | 2026-12-02T17:22:08.222Z | NODE_INVALIDATED | recommend | system |
| 134 | 2026-12-02T17:22:08.222Z | HITL_RESOLVED | hitl_award | system |
| 135 | 2026-12-02T17:22:08.222Z | NODE_INVALIDATED | hitl_award | system |
| 136 | 2026-12-02T17:22:08.222Z | NODE_READY | quote:V-A | system |
| 137 | 2026-12-02T17:22:08.223Z | NODE_STARTED | quote:V-A | system |
| 138 | 2026-12-02T17:22:08.225Z | NODE_SUCCEEDED | quote:V-A | system |
| 139 | 2026-12-02T17:22:08.225Z | NODE_READY | level_bids | system |
| 140 | 2026-12-02T17:22:08.225Z | NODE_READY | schedule_risk:V-A | system |
| 141 | 2026-12-02T17:22:08.226Z | NODE_STARTED | level_bids | system |
| 142 | 2026-12-02T17:22:08.226Z | NODE_STARTED | schedule_risk:V-A | system |
| 143 | 2026-12-02T17:22:08.231Z | NODE_SUCCEEDED | schedule_risk:V-A | system |
| 144 | 2026-12-02T17:22:08.232Z | NODE_SUCCEEDED | level_bids | system |
| 145 | 2026-12-02T17:22:08.233Z | NODE_READY | recommend | system |
| 146 | 2026-12-02T17:22:08.233Z | NODE_STARTED | recommend | system |
| 147 | 2026-12-02T17:22:08.234Z | NODE_SUCCEEDED | recommend | system |
| 148 | 2026-12-02T17:22:08.235Z | NODE_READY | hitl_award | system |
| 149 | 2026-12-02T17:22:08.235Z | NODE_STARTED | hitl_award | system |
| 150 | 2026-12-02T17:22:08.236Z | HITL_OPENED | hitl_award | system |
| 151 | 2026-12-02T17:22:08.236Z | NODE_WAITING | hitl_award | system |
| 152 | 2026-12-02T17:22:08.748Z | HITL_RESOLVED | hitl_award | script:days-driver |
| 153 | 2026-12-02T17:22:08.748Z | NODE_WOKEN | hitl_award | system |
| 154 | 2026-12-02T17:22:08.749Z | NODE_STARTED | hitl_award | system |
| 155 | 2026-12-02T17:22:08.750Z | NODE_SUCCEEDED | hitl_award | system |
| 156 | 2026-12-02T17:22:08.751Z | NODE_READY | po_draft | system |
| 157 | 2026-12-02T17:22:08.751Z | NODE_STARTED | po_draft | system |
| 158 | 2026-12-02T17:22:08.752Z | SIDE_EFFECT_PREPARED | po_draft | system |
| 159 | 2026-12-02T17:22:08.753Z | HITL_OPENED | po_draft | system |
| 160 | 2026-12-02T17:22:08.753Z | NODE_WAITING | po_draft | system |
| 161 | 2026-12-02T17:22:09.187Z | HITL_RESOLVED | po_draft | script:days-driver |
| 162 | 2026-12-02T17:22:09.187Z | NODE_WOKEN | po_draft | system |
| 163 | 2026-12-02T17:22:09.188Z | NODE_STARTED | po_draft | system |
| 164 | 2026-12-02T17:22:09.191Z | SIDE_EFFECT_COMMITTED | po_draft | system |
| 165 | 2026-12-02T17:22:09.191Z | NODE_SUCCEEDED | po_draft | system |
| 166 | 2026-12-02T17:22:09.192Z | JOB_SUCCEEDED |  | system |
