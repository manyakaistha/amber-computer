# Proof export: job_01M9A636FY09CAXX1JHD3JR1MW

- goal: Procure the Alpha 480V main switchgear package
- status: SUCCEEDED   outcome: COMPLETED_WITH_HANDOFF
- recorded_at is wall time; engine-clock (simulated) instants are in waits.wake_at, NODE_WOKEN.payload.at, receipts.minted_at/expires_at

## Outcomes

- met: email/send_email by rfq_send:V-A (<ab748ce3bd9e8f0b459a9c8c9574aeca7d2e4ea633066093c97d92854af4bc98@amber.local>)
- met: email/send_email by rfq_send:V-B (<e4c97ae428abc5fc03ff133045c599b672a8d606f22d180b0e87ed4f6367bebd@amber.local>)
- met: email/send_email by rfq_send:V-C (<7d82dd79df1a0187841b4fd27415dfc2bc616d51f37e367feb86e3d2f5c8f39e@amber.local>)
- met: email/send_email by rfq_send:V-D (<f0df34a8126d5e6014e9f11e1a8fab32b298106844a8427365bbf928d083b1da@amber.local>)
- met: email/send_email by remind:V-B (<ea020c4e9bf3d3615d78493a968d77c26df4cdb93fcf98e204eddbaede33a41c@amber.local>)
- handed off: erp/create_po_draft by po_draft (PO-DC02-000123): draft, issue handed off

## Logical sends (connector / action / vendor / phase)

- email/send_email vendor=V-A phase=rfq: 1
- email/send_email vendor=V-B phase=reminder: 1
- email/send_email vendor=V-B phase=rfq: 1
- email/send_email vendor=V-C phase=rfq: 1
- email/send_email vendor=V-D phase=rfq: 1
- erp/create_po_draft vendor=None phase=po_draft: 1

## Logical actions (connector / action / party / phase / target)

- email/send_email party=rfq@cobalt-switchgear-co.sandbox.invalid phase=rfq target=V-C: 1
- email/send_email party=rfq@meridian-power-systems.sandbox.invalid phase=reminder target=V-B: 1
- email/send_email party=rfq@meridian-power-systems.sandbox.invalid phase=rfq target=V-B: 1
- email/send_email party=rfq@northline-electrical-supply.sandbox.invalid phase=rfq target=V-A: 1
- email/send_email party=rfq@ridgeway-electric-mfg.sandbox.invalid phase=rfq target=V-D: 1
- erp/create_po_draft party=V-B phase=po_draft target=V-B: 1

## Provider row ownership

- owned_by_target_job: 6
- owned_by_other_job: 0
- unledgered_orphan: 0

## Cost

- status: UNAVAILABLE  cost_usd: None  runs: 0  pricing: None  reason: no LLM usage recorded for this job

## Trace

- trace_id job_01M9A636FY09CAXX1JHD3JR1MW: {'events': 300, 'spans': 111, 'tickets': 10, 'receipts': 6, 'effects': 6, 'committed_effects': 6, 'incomplete_committed_effects': 0}

## Evidence -> approval -> receipt -> effect

### rfq_send:V-A (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_9QRZG98WJTNJM1TR744YRHPNG6 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_d5ffd90eacca9e0f41a06663 minted 2026-12-08T06:40:12.942851Z expires 2026-12-09T06:40:12.942851Z
- effect: committed 2026-12-08T06:40:13.172Z ref <ab748ce3bd9e8f0b459a9c8c9574aeca7d2e4ea633066093c97d92854af4bc98@amber.local>; provider row: yes
### rfq_send:V-B (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_9QRZG98WJTNJM1TR744YRHPNG6 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_3e60c775d3b9b9075e59fec7 minted 2026-12-08T06:40:12.942851Z expires 2026-12-09T06:40:12.942851Z
- effect: committed 2026-12-08T06:40:13.182Z ref <e4c97ae428abc5fc03ff133045c599b672a8d606f22d180b0e87ed4f6367bebd@amber.local>; provider row: yes
### rfq_send:V-C (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_9QRZG98WJTNJM1TR744YRHPNG6 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_32d3cae71cb70b0a5390d159 minted 2026-12-08T06:40:12.942851Z expires 2026-12-09T06:40:12.942851Z
- effect: committed 2026-12-08T06:40:13.195Z ref <7d82dd79df1a0187841b4fd27415dfc2bc616d51f37e367feb86e3d2f5c8f39e@amber.local>; provider row: yes
### rfq_send:V-D (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_9QRZG98WJTNJM1TR744YRHPNG6 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_37b306bb7da47e5fb13e5a9a minted 2026-12-08T06:40:12.942851Z expires 2026-12-09T06:40:12.942851Z
- effect: committed 2026-12-08T06:40:13.444Z ref <f0df34a8126d5e6014e9f11e1a8fab32b298106844a8427365bbf928d083b1da@amber.local>; provider row: yes
### remind:V-B (send_email, COMMIT, COMMITTED)
- evidence: node remind_gate:V-B read 2 inputs, revision 417ec8924028
- approval: hitl_XB5H3RATG3TH0FFCVA4QTWP63W Approve reminder to V-B resolved_by=script:alpha-reviewer
- receipt: rcpt_e2bcaef253ae64aaef51442e minted 2026-12-11T06:40:14.389350Z expires 2026-12-12T06:40:14.389350Z
- effect: committed 2026-12-08T06:40:16.397Z ref <ea020c4e9bf3d3615d78493a968d77c26df4cdb93fcf98e204eddbaede33a41c@amber.local>; provider row: yes
### po_draft (create_po_draft, DRAFT, COMMITTED)
- evidence: node hitl_award read 2 inputs, revision 3df41f982056
- approval: hitl_QVPAH0S1M35RFJ52JQ81KRYKDV Approve V-B Rev B resolved_by=script:alpha-reviewer
- receipt: rcpt_3381768c83469f47e24329b5 minted 2026-12-14T06:40:55.788005Z expires 2026-12-15T06:40:55.788005Z
- effect: committed 2026-12-08T06:41:01.085Z ref PO-DC02-000123; provider row: yes

## Provider row deltas

- mail_messages: +5 (5 outbound)
- purchase_orders: +1
  - PO-DC02-000123 V-B 1294350 DRAFT

## Checks

- repeated_logical_sends: 0
- committed_effects_without_consumed_receipt: 0
- committed_effects_without_provider_row: 0
- provider_rows_without_ledger_row: 0
- receipts_minted: 6
- receipts_consumed: 6
- approvals_reopened_after_receipt_expiry: 0

## Tickets

- hitl_9QRZG98WJTNJM1TR744YRHPNG6 [APPROVED] Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- hitl_XB5H3RATG3TH0FFCVA4QTWP63W [APPROVED] Approve reminder to V-B resolved_by=script:alpha-reviewer
- hitl_FM75CJ39M72G80WGDR122MBV61 [APPROVED] Vendor silent: V-B has not quoted after a reminder resolved_by=script:reliability-demo
- hitl_HHCCRRNBP72Z0MFS0RSK1DFRDF [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_H4999ZEXQ419MEJB06MPQ99V0J [APPROVED] Escalation: R-02 2.2.B interrupting_rating_kA_480V: offered 65 vs required >= 100 resolved_by=script:alpha-reviewer
- hitl_W1WAR6K49W71GQKA6HNR0C4N1P [APPROVED] Escalation: R-02 interrupting_rating_kA_480V: conflicting cited evidence (EVIDENCE_CONFLICT: distinct cited valu resolved_by=script:alpha-reviewer
- hitl_CEC4JZ5NTZC83569M4MPQ7WHTZ [SUPERSEDED] Approve V-C Rev A resolved_by=system:invalidator
- hitl_K1AW3J7D4B9Z8EK3A9S8S8DQ71 [APPROVED] Specialist unavailable: mcp-bid-leveler resolved_by=script:alpha-reviewer
- hitl_8MQE8ST607V6JWZDPACKWNKM6M [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_QVPAH0S1M35RFJ52JQ81KRYKDV [APPROVED] Approve V-B Rev B resolved_by=script:alpha-reviewer

## Waits

- await_context: SATISFIED wake_at=None
- await_quote:V-A: SATISFIED wake_at=2026-12-11T06:40:13.405576Z
- await_quote:V-B: TIMED_OUT wake_at=2026-12-11T06:40:13.405964Z
- await_quote:V-C: SATISFIED wake_at=2026-12-11T06:40:13.539393Z
- await_quote:V-D: SATISFIED wake_at=2026-12-11T06:40:13.539673Z
- await_quote_2:V-A: SATISFIED wake_at=2026-12-13T06:40:13.966875Z
- await_quote_2:V-B: TIMED_OUT wake_at=2026-12-13T06:40:16.727042Z
- await_quote_2:V-C: SATISFIED wake_at=2026-12-13T06:40:14.260863Z
- await_quote_2:V-D: SATISFIED wake_at=2026-12-13T06:40:14.380081Z
- await_quote_final:V-A: SATISFIED wake_at=None
- await_quote_final:V-B: SATISFIED wake_at=None
- await_quote_final:V-B: SATISFIED wake_at=None
- await_quote_final:V-C: SATISFIED wake_at=None
- await_quote_final:V-D: SATISFIED wake_at=None
- hitl_award: CANCELLED wake_at=None
- hitl_award: SATISFIED wake_at=None
- hitl_plan: SATISFIED wake_at=None
- quote:V-B: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- recommend: SATISFIED wake_at=None
- remind_gate:V-B: SATISFIED wake_at=None

## Timeline

| seq | recorded_at | event | node | actor |
|---|---|---|---|---|
| 1 | 2026-12-08T06:40:12.286Z | JOB_CREATED |  | caller |
| 2 | 2026-12-08T06:40:12.295Z | PLAN_COMPILED |  | system |
| 3 | 2026-12-08T06:40:12.297Z | NODE_READY | await_context | system |
| 4 | 2026-12-08T06:40:12.297Z | NODE_READY | directory | system |
| 5 | 2026-12-08T06:40:12.297Z | NODE_READY | need_date | system |
| 6 | 2026-12-08T06:40:12.305Z | NODE_STARTED | await_context | system |
| 7 | 2026-12-08T06:40:12.306Z | NODE_STARTED | directory | system |
| 8 | 2026-12-08T06:40:12.306Z | NODE_STARTED | need_date | system |
| 9 | 2026-12-08T06:40:12.319Z | MCP_CALL_STARTED | directory | system |
| 10 | 2026-12-08T06:40:12.330Z | MCP_CALL_STARTED | need_date | system |
| 11 | 2026-12-08T06:40:12.462Z | NODE_SUCCEEDED | directory | system |
| 12 | 2026-12-08T06:40:12.463Z | NODE_READY | hitl_plan | system |
| 13 | 2026-12-08T06:40:12.472Z | NODE_WAITING | await_context | system |
| 14 | 2026-12-08T06:40:12.559Z | NODE_SUCCEEDED | need_date | system |
| 15 | 2026-12-08T06:40:12.573Z | NODE_STARTED | hitl_plan | system |
| 16 | 2026-12-08T06:40:12.594Z | EXTERNAL_EVENT_RECEIVED |  | external:document_uploaded |
| 17 | 2026-12-08T06:40:12.594Z | ARTIFACT_INGESTED |  | system |
| 18 | 2026-12-08T06:40:12.594Z | ARTIFACT_INGESTED |  | system |
| 19 | 2026-12-08T06:40:12.594Z | ARTIFACT_INGESTED |  | system |
| 20 | 2026-12-08T06:40:12.594Z | NODE_WOKEN | await_context | system |
| 21 | 2026-12-08T06:40:12.614Z | NODE_STARTED | await_context | system |
| 22 | 2026-12-08T06:40:12.671Z | NODE_SUCCEEDED | await_context | system |
| 23 | 2026-12-08T06:40:12.672Z | NODE_READY | allowances | system |
| 24 | 2026-12-08T06:40:12.672Z | NODE_READY | project_context | system |
| 25 | 2026-12-08T06:40:12.672Z | NODE_READY | spec | system |
| 26 | 2026-12-08T06:40:12.690Z | NODE_STARTED | allowances | system |
| 27 | 2026-12-08T06:40:12.690Z | NODE_STARTED | project_context | system |
| 28 | 2026-12-08T06:40:12.705Z | HITL_OPENED | hitl_plan | system |
| 29 | 2026-12-08T06:40:12.706Z | NODE_WAITING | hitl_plan | system |
| 30 | 2026-12-08T06:40:12.720Z | MCP_CALL_STARTED | allowances | system |
| 31 | 2026-12-08T06:40:12.735Z | NODE_SUCCEEDED | project_context | system |
| 32 | 2026-12-08T06:40:12.845Z | NODE_STARTED | spec | system |
| 33 | 2026-12-08T06:40:12.890Z | NODE_SUCCEEDED | allowances | system |
| 34 | 2026-12-08T06:40:12.937Z | MCP_CALL_STARTED | spec | system |
| 35 | 2026-12-08T06:40:12.955Z | HITL_RESOLVED | hitl_plan | script:alpha-reviewer |
| 36 | 2026-12-08T06:40:12.955Z | NODE_WOKEN | hitl_plan | system |
| 37 | 2026-12-08T06:40:12.967Z | NODE_STARTED | hitl_plan | system |
| 38 | 2026-12-08T06:40:12.990Z | NODE_SUCCEEDED | hitl_plan | system |
| 39 | 2026-12-08T06:40:12.991Z | NODE_READY | rfq_send:V-A | system |
| 40 | 2026-12-08T06:40:12.991Z | NODE_READY | rfq_send:V-B | system |
| 41 | 2026-12-08T06:40:12.991Z | NODE_READY | rfq_send:V-C | system |
| 42 | 2026-12-08T06:40:12.991Z | NODE_READY | rfq_send:V-D | system |
| 43 | 2026-12-08T06:40:13.011Z | NODE_STARTED | rfq_send:V-A | system |
| 44 | 2026-12-08T06:40:13.011Z | NODE_STARTED | rfq_send:V-B | system |
| 45 | 2026-12-08T06:40:13.021Z | SIDE_EFFECT_PREPARED | rfq_send:V-A | system |
| 46 | 2026-12-08T06:40:13.030Z | SIDE_EFFECT_PREPARED | rfq_send:V-B | system |
| 47 | 2026-12-08T06:40:13.038Z | NODE_STARTED | rfq_send:V-C | system |
| 48 | 2026-12-08T06:40:13.050Z | SIDE_EFFECT_PREPARED | rfq_send:V-C | system |
| 49 | 2026-12-08T06:40:13.175Z | SIDE_EFFECT_COMMITTED | rfq_send:V-A | system |
| 50 | 2026-12-08T06:40:13.182Z | SIDE_EFFECT_COMMITTED | rfq_send:V-B | system |
| 51 | 2026-12-08T06:40:13.196Z | SIDE_EFFECT_COMMITTED | rfq_send:V-C | system |
| 52 | 2026-12-08T06:40:13.295Z | NODE_SUCCEEDED | rfq_send:V-A | system |
| 53 | 2026-12-08T06:40:13.295Z | NODE_READY | await_quote:V-A | system |
| 54 | 2026-12-08T06:40:13.308Z | NODE_SUCCEEDED | rfq_send:V-B | system |
| 55 | 2026-12-08T06:40:13.309Z | NODE_READY | await_quote:V-B | system |
| 56 | 2026-12-08T06:40:13.317Z | NODE_SUCCEEDED | rfq_send:V-C | system |
| 57 | 2026-12-08T06:40:13.317Z | NODE_READY | await_quote:V-C | system |
| 58 | 2026-12-08T06:40:13.387Z | NODE_STARTED | rfq_send:V-D | system |
| 59 | 2026-12-08T06:40:13.387Z | NODE_STARTED | await_quote:V-A | system |
| 60 | 2026-12-08T06:40:13.388Z | NODE_STARTED | await_quote:V-B | system |
| 61 | 2026-12-08T06:40:13.396Z | SIDE_EFFECT_PREPARED | rfq_send:V-D | system |
| 62 | 2026-12-08T06:40:13.408Z | NODE_WAITING | await_quote:V-A | system |
| 63 | 2026-12-08T06:40:13.423Z | NODE_WAITING | await_quote:V-B | system |
| 64 | 2026-12-08T06:40:13.444Z | SIDE_EFFECT_COMMITTED | rfq_send:V-D | system |
| 65 | 2026-12-08T06:40:13.477Z | NODE_SUCCEEDED | rfq_send:V-D | system |
| 66 | 2026-12-08T06:40:13.478Z | NODE_READY | await_quote:V-D | system |
| 67 | 2026-12-08T06:40:13.522Z | NODE_STARTED | await_quote:V-C | system |
| 68 | 2026-12-08T06:40:13.522Z | NODE_STARTED | await_quote:V-D | system |
| 69 | 2026-12-08T06:40:13.540Z | NODE_WAITING | await_quote:V-C | system |
| 70 | 2026-12-08T06:40:13.549Z | NODE_WAITING | await_quote:V-D | system |
| 71 | 2026-12-08T06:40:13.594Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 72 | 2026-12-08T06:40:13.594Z | ARTIFACT_INGESTED |  | system |
| 73 | 2026-12-08T06:40:13.594Z | NODE_WOKEN | await_quote:V-A | system |
| 74 | 2026-12-08T06:40:13.605Z | NODE_STARTED | await_quote:V-A | system |
| 75 | 2026-12-08T06:40:13.625Z | NODE_SUCCEEDED | await_quote:V-A | system |
| 76 | 2026-12-08T06:40:13.626Z | NODE_READY | remind_gate:V-A | system |
| 77 | 2026-12-08T06:40:13.681Z | NODE_STARTED | remind_gate:V-A | system |
| 78 | 2026-12-08T06:40:13.707Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 79 | 2026-12-08T06:40:13.707Z | ARTIFACT_INGESTED |  | system |
| 80 | 2026-12-08T06:40:13.707Z | NODE_WOKEN | await_quote:V-C | system |
| 81 | 2026-12-08T06:40:13.781Z | NODE_SUCCEEDED | remind_gate:V-A | system |
| 82 | 2026-12-08T06:40:13.782Z | NODE_READY | remind:V-A | system |
| 83 | 2026-12-08T06:40:13.800Z | NODE_STARTED | await_quote:V-C | system |
| 84 | 2026-12-08T06:40:13.800Z | NODE_STARTED | remind:V-A | system |
| 85 | 2026-12-08T06:40:13.815Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 86 | 2026-12-08T06:40:13.815Z | ARTIFACT_INGESTED |  | system |
| 87 | 2026-12-08T06:40:13.816Z | NODE_WOKEN | await_quote:V-D | system |
| 88 | 2026-12-08T06:40:13.830Z | NODE_SUCCEEDED | remind:V-A | system |
| 89 | 2026-12-08T06:40:13.832Z | NODE_READY | await_quote_2:V-A | system |
| 90 | 2026-12-08T06:40:13.852Z | NODE_STARTED | await_quote:V-D | system |
| 91 | 2026-12-08T06:40:13.870Z | NODE_SUCCEEDED | await_quote:V-C | system |
| 92 | 2026-12-08T06:40:13.871Z | NODE_READY | remind_gate:V-C | system |
| 93 | 2026-12-08T06:40:13.930Z | NODE_WOKEN | await_quote:V-B | system |
| 94 | 2026-12-08T06:40:13.939Z | NODE_STARTED | await_quote_2:V-A | system |
| 95 | 2026-12-08T06:40:13.956Z | NODE_SUCCEEDED | await_quote:V-D | system |
| 96 | 2026-12-08T06:40:13.957Z | NODE_READY | remind_gate:V-D | system |
| 97 | 2026-12-08T06:40:13.974Z | NODE_STARTED | remind_gate:V-C | system |
| 98 | 2026-12-08T06:40:13.985Z | NODE_WOKEN | await_quote_2:V-A | system |
| 99 | 2026-12-08T06:40:13.995Z | NODE_SUCCEEDED | remind_gate:V-C | system |
| 100 | 2026-12-08T06:40:13.997Z | NODE_READY | remind:V-C | system |
| 101 | 2026-12-08T06:40:14.014Z | NODE_STARTED | await_quote:V-B | system |
| 102 | 2026-12-08T06:40:14.073Z | NODE_STARTED | remind_gate:V-D | system |
| 103 | 2026-12-08T06:40:14.073Z | NODE_STARTED | await_quote_2:V-A | system |
| 104 | 2026-12-08T06:40:14.083Z | NODE_SUCCEEDED | remind_gate:V-D | system |
| 105 | 2026-12-08T06:40:14.084Z | NODE_READY | remind:V-D | system |
| 106 | 2026-12-08T06:40:14.098Z | NODE_SUCCEEDED | await_quote:V-B | system |
| 107 | 2026-12-08T06:40:14.099Z | NODE_READY | remind_gate:V-B | system |
| 108 | 2026-12-08T06:40:14.132Z | NODE_SUCCEEDED | await_quote_2:V-A | system |
| 109 | 2026-12-08T06:40:14.133Z | NODE_READY | await_quote_final:V-A | system |
| 110 | 2026-12-08T06:40:14.151Z | NODE_STARTED | remind:V-C | system |
| 111 | 2026-12-08T06:40:14.151Z | NODE_STARTED | remind:V-D | system |
| 112 | 2026-12-08T06:40:14.161Z | NODE_SUCCEEDED | remind:V-C | system |
| 113 | 2026-12-08T06:40:14.162Z | NODE_READY | await_quote_2:V-C | system |
| 114 | 2026-12-08T06:40:14.171Z | NODE_SUCCEEDED | remind:V-D | system |
| 115 | 2026-12-08T06:40:14.172Z | NODE_READY | await_quote_2:V-D | system |
| 116 | 2026-12-08T06:40:14.182Z | NODE_STARTED | remind_gate:V-B | system |
| 117 | 2026-12-08T06:40:14.249Z | NODE_STARTED | await_quote_final:V-A | system |
| 118 | 2026-12-08T06:40:14.250Z | NODE_STARTED | await_quote_2:V-C | system |
| 119 | 2026-12-08T06:40:14.262Z | NODE_WOKEN | await_quote_final:V-A | system |
| 120 | 2026-12-08T06:40:14.296Z | NODE_WOKEN | await_quote_2:V-C | system |
| 121 | 2026-12-08T06:40:14.313Z | HITL_OPENED | remind_gate:V-B | system |
| 122 | 2026-12-08T06:40:14.314Z | NODE_WAITING | remind_gate:V-B | system |
| 123 | 2026-12-08T06:40:14.323Z | NODE_STARTED | await_quote_2:V-D | system |
| 124 | 2026-12-08T06:40:14.382Z | NODE_STARTED | await_quote_final:V-A | system |
| 125 | 2026-12-08T06:40:14.383Z | NODE_STARTED | await_quote_2:V-C | system |
| 126 | 2026-12-08T06:40:14.392Z | HITL_RESOLVED | remind_gate:V-B | script:alpha-reviewer |
| 127 | 2026-12-08T06:40:14.393Z | NODE_WOKEN | remind_gate:V-B | system |
| 128 | 2026-12-08T06:40:14.406Z | NODE_WOKEN | await_quote_2:V-D | system |
| 129 | 2026-12-08T06:40:14.429Z | NODE_SUCCEEDED | await_quote_final:V-A | system |
| 130 | 2026-12-08T06:40:14.448Z | NODE_SUCCEEDED | await_quote_2:V-C | system |
| 131 | 2026-12-08T06:40:14.449Z | NODE_READY | await_quote_final:V-C | system |
| 132 | 2026-12-08T06:40:14.457Z | NODE_STARTED | remind_gate:V-B | system |
| 133 | 2026-12-08T06:40:14.475Z | NODE_STARTED | await_quote_2:V-D | system |
| 134 | 2026-12-08T06:40:14.475Z | NODE_STARTED | await_quote_final:V-C | system |
| 135 | 2026-12-08T06:40:14.487Z | NODE_WOKEN | await_quote_final:V-C | system |
| 136 | 2026-12-08T06:40:14.532Z | NODE_SUCCEEDED | await_quote_2:V-D | system |
| 137 | 2026-12-08T06:40:14.533Z | NODE_READY | await_quote_final:V-D | system |
| 138 | 2026-12-08T06:40:14.571Z | NODE_SUCCEEDED | remind_gate:V-B | system |
| 139 | 2026-12-08T06:40:14.572Z | NODE_READY | remind:V-B | system |
| 140 | 2026-12-08T06:40:14.581Z | NODE_STARTED | await_quote_final:V-C | system |
| 141 | 2026-12-08T06:40:14.581Z | NODE_STARTED | await_quote_final:V-D | system |
| 142 | 2026-12-08T06:40:14.600Z | NODE_STARTED | remind:V-B | system |
| 143 | 2026-12-08T06:40:14.617Z | NODE_SUCCEEDED | await_quote_final:V-C | system |
| 144 | 2026-12-08T06:40:14.631Z | NODE_WOKEN | await_quote_final:V-D | system |
| 145 | 2026-12-08T06:40:14.712Z | SIDE_EFFECT_PREPARED | remind:V-B | system |
| 146 | 2026-12-08T06:40:14.727Z | NODE_STARTED | await_quote_final:V-D | system |
| 147 | 2026-12-08T06:40:16.107Z | NODE_READY | spec | system |
| 148 | 2026-12-08T06:40:16.107Z | NODE_READY | remind:V-B | system |
| 149 | 2026-12-08T06:40:16.108Z | NODE_READY | await_quote_final:V-D | system |
| 150 | 2026-12-08T06:40:16.151Z | MCP_CALL_INTERRUPTED | spec | system |
| 151 | 2026-12-08T06:40:16.311Z | NODE_STARTED | remind:V-B | system |
| 152 | 2026-12-08T06:40:16.311Z | NODE_STARTED | spec | system |
| 153 | 2026-12-08T06:40:16.311Z | NODE_STARTED | await_quote_final:V-D | system |
| 154 | 2026-12-08T06:40:16.320Z | MCP_CALL_STARTED | spec | system |
| 155 | 2026-12-08T06:40:16.333Z | NODE_SUCCEEDED | await_quote_final:V-D | system |
| 156 | 2026-12-08T06:40:16.397Z | SIDE_EFFECT_COMMITTED | remind:V-B | system |
| 157 | 2026-12-08T06:40:16.678Z | NODE_SUCCEEDED | remind:V-B | system |
| 158 | 2026-12-08T06:40:16.680Z | NODE_READY | await_quote_2:V-B | system |
| 159 | 2026-12-08T06:40:16.711Z | NODE_STARTED | await_quote_2:V-B | system |
| 160 | 2026-12-08T06:40:16.727Z | NODE_WAITING | await_quote_2:V-B | system |
| 161 | 2026-12-08T06:40:17.443Z | NODE_WOKEN | await_quote_2:V-B | system |
| 162 | 2026-12-08T06:40:17.482Z | NODE_STARTED | await_quote_2:V-B | system |
| 163 | 2026-12-08T06:40:17.498Z | NODE_SUCCEEDED | await_quote_2:V-B | system |
| 164 | 2026-12-08T06:40:17.499Z | NODE_READY | await_quote_final:V-B | system |
| 165 | 2026-12-08T06:40:17.530Z | NODE_STARTED | await_quote_final:V-B | system |
| 166 | 2026-12-08T06:40:17.545Z | HITL_OPENED | await_quote_final:V-B | system |
| 167 | 2026-12-08T06:40:17.545Z | NODE_WAITING | await_quote_final:V-B | system |
| 168 | 2026-12-08T06:40:17.896Z | HITL_RESOLVED | await_quote_final:V-B | script:reliability-demo |
| 169 | 2026-12-08T06:40:17.896Z | NODE_WOKEN | await_quote_final:V-B | system |
| 170 | 2026-12-08T06:40:17.910Z | NODE_STARTED | await_quote_final:V-B | system |
| 171 | 2026-12-08T06:40:17.922Z | NODE_WAITING | await_quote_final:V-B | system |
| 172 | 2026-12-08T06:40:17.978Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 173 | 2026-12-08T06:40:17.978Z | ARTIFACT_INGESTED |  | system |
| 174 | 2026-12-08T06:40:17.978Z | NODE_WOKEN | await_quote_final:V-B | system |
| 175 | 2026-12-08T06:40:17.993Z | NODE_STARTED | await_quote_final:V-B | system |
| 176 | 2026-12-08T06:40:18.270Z | NODE_SUCCEEDED | await_quote_final:V-B | system |
| 177 | 2026-12-08T06:40:21.301Z | NODE_SUCCEEDED | spec | system |
| 178 | 2026-12-08T06:40:21.302Z | NODE_READY | quote:V-A | system |
| 179 | 2026-12-08T06:40:21.302Z | NODE_READY | quote:V-B | system |
| 180 | 2026-12-08T06:40:21.302Z | NODE_READY | quote:V-C | system |
| 181 | 2026-12-08T06:40:21.302Z | NODE_READY | quote:V-D | system |
| 182 | 2026-12-08T06:40:21.330Z | NODE_STARTED | quote:V-A | system |
| 183 | 2026-12-08T06:40:21.330Z | NODE_STARTED | quote:V-B | system |
| 184 | 2026-12-08T06:40:21.330Z | NODE_STARTED | quote:V-C | system |
| 185 | 2026-12-08T06:40:21.345Z | NODE_STARTED | quote:V-D | system |
| 186 | 2026-12-08T06:40:21.495Z | MCP_CALL_STARTED | quote:V-A | system |
| 187 | 2026-12-08T06:40:21.510Z | MCP_CALL_STARTED | quote:V-B | system |
| 188 | 2026-12-08T06:40:21.524Z | MCP_CALL_STARTED | quote:V-C | system |
| 189 | 2026-12-08T06:40:21.540Z | MCP_CALL_STARTED | quote:V-D | system |
| 190 | 2026-12-08T06:40:21.702Z | MCP_CALL_STARTED | quote:V-A | system |
| 191 | 2026-12-08T06:40:21.730Z | MCP_CALL_STARTED | quote:V-B | system |
| 192 | 2026-12-08T06:40:21.943Z | MCP_CALL_STARTED | quote:V-C | system |
| 193 | 2026-12-08T06:40:22.101Z | NODE_SUCCEEDED | quote:V-D | system |
| 194 | 2026-12-08T06:40:22.102Z | NODE_READY | schedule_risk:V-D | system |
| 195 | 2026-12-08T06:40:22.126Z | NODE_STARTED | schedule_risk:V-D | system |
| 196 | 2026-12-08T06:40:22.144Z | NODE_SUCCEEDED | schedule_risk:V-D | system |
| 197 | 2026-12-08T06:40:22.613Z | MCP_CALL_STARTED | quote:V-B | system |
| 198 | 2026-12-08T06:40:23.206Z | MCP_CALL_STARTED | quote:V-B | system |
| 199 | 2026-12-08T06:40:23.539Z | NODE_SUCCEEDED | quote:V-B | system |
| 200 | 2026-12-08T06:40:23.540Z | NODE_READY | schedule_risk:V-B | system |
| 201 | 2026-12-08T06:40:23.566Z | NODE_STARTED | schedule_risk:V-B | system |
| 202 | 2026-12-08T06:40:23.586Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 203 | 2026-12-08T06:40:24.002Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 204 | 2026-12-08T06:40:24.678Z | MCP_CALL_STARTED | quote:V-A | system |
| 205 | 2026-12-08T06:40:27.194Z | MCP_CALL_STARTED | quote:V-A | system |
| 206 | 2026-12-08T06:40:27.320Z | NODE_SUCCEEDED | quote:V-A | system |
| 207 | 2026-12-08T06:40:27.321Z | NODE_READY | schedule_risk:V-A | system |
| 208 | 2026-12-08T06:40:27.353Z | NODE_STARTED | schedule_risk:V-A | system |
| 209 | 2026-12-08T06:40:27.375Z | MCP_CALL_STARTED | schedule_risk:V-A | system |
| 210 | 2026-12-08T06:40:27.729Z | NODE_SUCCEEDED | schedule_risk:V-A | system |
| 211 | 2026-12-08T06:40:43.755Z | MCP_CALL_STARTED | quote:V-C | system |
| 212 | 2026-12-08T06:40:43.858Z | MCP_CALL_STARTED | quote:V-C | system |
| 213 | 2026-12-08T06:40:44.119Z | NODE_SUCCEEDED | quote:V-C | system |
| 214 | 2026-12-08T06:40:44.120Z | NODE_READY | level_bids | system |
| 215 | 2026-12-08T06:40:44.120Z | NODE_READY | schedule_risk:V-C | system |
| 216 | 2026-12-08T06:40:44.148Z | NODE_STARTED | level_bids | system |
| 217 | 2026-12-08T06:40:44.149Z | NODE_STARTED | schedule_risk:V-C | system |
| 218 | 2026-12-08T06:40:44.164Z | MCP_CALL_STARTED | schedule_risk:V-C | system |
| 219 | 2026-12-08T06:40:44.183Z | MCP_CALL_STARTED | level_bids | system |
| 220 | 2026-12-08T06:40:44.487Z | NODE_SUCCEEDED | level_bids | system |
| 221 | 2026-12-08T06:40:44.522Z | NODE_SUCCEEDED | schedule_risk:V-C | system |
| 222 | 2026-12-08T06:40:44.523Z | NODE_READY | recommend | system |
| 223 | 2026-12-08T06:40:44.538Z | NODE_STARTED | recommend | system |
| 224 | 2026-12-08T06:40:44.669Z | HITL_OPENED | recommend | system |
| 225 | 2026-12-08T06:40:44.669Z | NODE_WAITING | recommend | system |
| 226 | 2026-12-08T06:40:44.775Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 227 | 2026-12-08T06:40:44.775Z | NODE_WOKEN | recommend | system |
| 228 | 2026-12-08T06:40:44.842Z | NODE_STARTED | recommend | system |
| 229 | 2026-12-08T06:40:44.860Z | HITL_OPENED | recommend | system |
| 230 | 2026-12-08T06:40:44.860Z | NODE_WAITING | recommend | system |
| 231 | 2026-12-08T06:40:44.966Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 232 | 2026-12-08T06:40:44.967Z | NODE_WOKEN | recommend | system |
| 233 | 2026-12-08T06:40:45.051Z | NODE_STARTED | recommend | system |
| 234 | 2026-12-08T06:40:45.087Z | HITL_OPENED | recommend | system |
| 235 | 2026-12-08T06:40:45.087Z | NODE_WAITING | recommend | system |
| 236 | 2026-12-08T06:40:45.228Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 237 | 2026-12-08T06:40:45.228Z | NODE_WOKEN | recommend | system |
| 238 | 2026-12-08T06:40:45.245Z | NODE_STARTED | recommend | system |
| 239 | 2026-12-08T06:40:45.274Z | NODE_SUCCEEDED | recommend | system |
| 240 | 2026-12-08T06:40:45.275Z | NODE_READY | hitl_award | system |
| 241 | 2026-12-08T06:40:45.309Z | NODE_STARTED | hitl_award | system |
| 242 | 2026-12-08T06:40:45.464Z | HITL_OPENED | hitl_award | system |
| 243 | 2026-12-08T06:40:45.465Z | NODE_WAITING | hitl_award | system |
| 244 | 2026-12-08T06:40:45.693Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 245 | 2026-12-08T06:40:45.693Z | ARTIFACT_SUPERSEDED |  | system |
| 246 | 2026-12-08T06:40:45.693Z | NODE_INVALIDATED | quote:V-B | system |
| 247 | 2026-12-08T06:40:45.693Z | NODE_INVALIDATED | level_bids | system |
| 248 | 2026-12-08T06:40:45.693Z | NODE_INVALIDATED | schedule_risk:V-B | system |
| 249 | 2026-12-08T06:40:45.694Z | NODE_INVALIDATED | recommend | system |
| 250 | 2026-12-08T06:40:45.694Z | HITL_RESOLVED | hitl_award | system |
| 251 | 2026-12-08T06:40:45.694Z | NODE_INVALIDATED | hitl_award | system |
| 252 | 2026-12-08T06:40:45.694Z | NODE_READY | quote:V-B | system |
| 253 | 2026-12-08T06:40:45.709Z | NODE_STARTED | quote:V-B | system |
| 254 | 2026-12-08T06:40:45.725Z | MCP_CALL_STARTED | quote:V-B | system |
| 255 | 2026-12-08T06:40:45.825Z | MCP_CALL_STARTED | quote:V-B | system |
| 256 | 2026-12-08T06:40:45.952Z | MCP_CALL_STARTED | quote:V-B | system |
| 257 | 2026-12-08T06:40:45.979Z | MCP_CALL_STARTED | quote:V-B | system |
| 258 | 2026-12-08T06:40:46.088Z | MCP_CALL_STARTED | quote:V-B | system |
| 259 | 2026-12-08T06:40:46.118Z | HITL_OPENED | quote:V-B | system |
| 260 | 2026-12-08T06:40:46.119Z | NODE_WAITING | quote:V-B | system |
| 261 | 2026-12-08T06:40:51.598Z | HITL_RESOLVED | quote:V-B | script:alpha-reviewer |
| 262 | 2026-12-08T06:40:51.598Z | NODE_WOKEN | quote:V-B | system |
| 263 | 2026-12-08T06:40:51.627Z | NODE_STARTED | quote:V-B | system |
| 264 | 2026-12-08T06:40:51.641Z | MCP_CALL_STARTED | quote:V-B | system |
| 265 | 2026-12-08T06:40:51.711Z | MCP_CALL_STARTED | quote:V-B | system |
| 266 | 2026-12-08T06:40:51.776Z | MCP_CALL_STARTED | quote:V-B | system |
| 267 | 2026-12-08T06:40:51.803Z | MCP_CALL_STARTED | quote:V-B | system |
| 268 | 2026-12-08T06:40:51.900Z | MCP_CALL_STARTED | quote:V-B | system |
| 269 | 2026-12-08T06:40:52.134Z | MCP_CALL_STARTED | quote:V-B | system |
| 270 | 2026-12-08T06:40:53.599Z | NODE_SUCCEEDED | quote:V-B | system |
| 271 | 2026-12-08T06:40:53.600Z | NODE_READY | level_bids | system |
| 272 | 2026-12-08T06:40:53.600Z | NODE_READY | schedule_risk:V-B | system |
| 273 | 2026-12-08T06:40:53.735Z | NODE_STARTED | level_bids | system |
| 274 | 2026-12-08T06:40:53.735Z | NODE_STARTED | schedule_risk:V-B | system |
| 275 | 2026-12-08T06:40:53.853Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 276 | 2026-12-08T06:40:53.968Z | MCP_CALL_STARTED | level_bids | system |
| 277 | 2026-12-08T06:40:54.435Z | NODE_SUCCEEDED | level_bids | system |
| 278 | 2026-12-08T06:40:54.551Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 279 | 2026-12-08T06:40:54.552Z | NODE_READY | recommend | system |
| 280 | 2026-12-08T06:40:54.801Z | NODE_STARTED | recommend | system |
| 281 | 2026-12-08T06:40:54.921Z | HITL_OPENED | recommend | system |
| 282 | 2026-12-08T06:40:54.921Z | NODE_WAITING | recommend | system |
| 283 | 2026-12-08T06:40:55.062Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 284 | 2026-12-08T06:40:55.063Z | NODE_WOKEN | recommend | system |
| 285 | 2026-12-08T06:40:55.171Z | NODE_STARTED | recommend | system |
| 286 | 2026-12-08T06:40:55.402Z | NODE_SUCCEEDED | recommend | system |
| 287 | 2026-12-08T06:40:55.403Z | NODE_READY | hitl_award | system |
| 288 | 2026-12-08T06:40:55.532Z | NODE_STARTED | hitl_award | system |
| 289 | 2026-12-08T06:40:55.655Z | HITL_OPENED | hitl_award | system |
| 290 | 2026-12-08T06:40:55.656Z | NODE_WAITING | hitl_award | system |
| 291 | 2026-12-08T06:40:55.788Z | HITL_RESOLVED | hitl_award | script:alpha-reviewer |
| 292 | 2026-12-08T06:40:55.788Z | NODE_WOKEN | hitl_award | system |
| 293 | 2026-12-08T06:40:55.899Z | NODE_STARTED | hitl_award | system |
| 294 | 2026-12-08T06:40:56.026Z | NODE_SUCCEEDED | hitl_award | system |
| 295 | 2026-12-08T06:40:56.027Z | NODE_READY | po_draft | system |
| 296 | 2026-12-08T06:40:56.336Z | NODE_STARTED | po_draft | system |
| 297 | 2026-12-08T06:40:56.366Z | SIDE_EFFECT_PREPARED | po_draft | system |
| 298 | 2026-12-08T06:41:01.085Z | SIDE_EFFECT_COMMITTED | po_draft | system |
| 299 | 2026-12-08T06:41:01.244Z | NODE_SUCCEEDED | po_draft | system |
| 300 | 2026-12-08T06:41:01.245Z | JOB_SUCCEEDED |  | system |
