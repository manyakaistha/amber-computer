# Proof export: job_01M9A948BRQ2Y76KXG3E0P5B2E

- goal: Procure the Alpha 480V main switchgear package
- status: SUCCEEDED   outcome: COMPLETED_WITH_HANDOFF
- recorded_at is wall time; engine-clock (simulated) instants are in waits.wake_at, NODE_WOKEN.payload.at, receipts.minted_at/expires_at

## Outcomes

- met: email/send_email by rfq_send:V-A (<04091bd9653c8d787536bcd3fdd94dc65699e25760cd3d98736b85d8390ffc5f@amber.local>)
- met: email/send_email by rfq_send:V-B (<26f887cfee44c805d059813af7ca6a9189bf03fc8f68deaadc915c192ceaf210@amber.local>)
- met: email/send_email by rfq_send:V-C (<a76fb158aa626b0d3cf0e8cc8e3d83e70d8f65a2c0e5050b3aad65ba7c83d71c@amber.local>)
- met: email/send_email by rfq_send:V-D (<1486a9f98fa922538e4e6842a47adbabd8b71cd068d56597d493aaef4dec5d42@amber.local>)
- met: email/send_email by remind:V-B (<1bc304adbf6747f607471e1e4b1a3dc22dedabd5962dadfc12e9815813036c47@amber.local>)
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

- trace_id job_01M9A948BRQ2Y76KXG3E0P5B2E: {'events': 297, 'spans': 111, 'tickets': 10, 'receipts': 6, 'effects': 6, 'committed_effects': 6, 'incomplete_committed_effects': 0}

## Evidence -> approval -> receipt -> effect

### rfq_send:V-A (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_CEGGRCGK34K96BJZK19N5X65P5 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_cbf5cb79b3d9ebd7647b6d4b minted 2026-12-08T07:33:13.790661Z expires 2026-12-09T07:33:13.790661Z
- effect: committed 2026-12-08T07:33:14.530Z ref <04091bd9653c8d787536bcd3fdd94dc65699e25760cd3d98736b85d8390ffc5f@amber.local>; provider row: yes
### rfq_send:V-B (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_CEGGRCGK34K96BJZK19N5X65P5 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_e2161facf0ca760ea613efa9 minted 2026-12-08T07:33:13.790661Z expires 2026-12-09T07:33:13.790661Z
- effect: committed 2026-12-08T07:33:14.599Z ref <26f887cfee44c805d059813af7ca6a9189bf03fc8f68deaadc915c192ceaf210@amber.local>; provider row: yes
### rfq_send:V-C (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_CEGGRCGK34K96BJZK19N5X65P5 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_d6112fc8a48f3c852edce430 minted 2026-12-08T07:33:13.790661Z expires 2026-12-09T07:33:13.790661Z
- effect: committed 2026-12-08T07:33:14.607Z ref <a76fb158aa626b0d3cf0e8cc8e3d83e70d8f65a2c0e5050b3aad65ba7c83d71c@amber.local>; provider row: yes
### rfq_send:V-D (send_email, COMMIT, COMMITTED)
- evidence: node hitl_plan read 1 inputs, revision 3d1331c2205c
- approval: hitl_CEGGRCGK34K96BJZK19N5X65P5 Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- receipt: rcpt_bdf16f319b849d5733f5d62b minted 2026-12-08T07:33:13.790661Z expires 2026-12-09T07:33:13.790661Z
- effect: committed 2026-12-08T07:33:15.288Z ref <1486a9f98fa922538e4e6842a47adbabd8b71cd068d56597d493aaef4dec5d42@amber.local>; provider row: yes
### remind:V-B (send_email, COMMIT, COMMITTED)
- evidence: node remind_gate:V-B read 2 inputs, revision 417ec8924028
- approval: hitl_4AYY3FDAHY43ZDQB5N71TRHPFG Approve reminder to V-B resolved_by=script:alpha-reviewer
- receipt: rcpt_fc3097caa8ee939b09eeaf1c minted 2026-12-11T07:33:18.365769Z expires 2026-12-12T07:33:18.365769Z
- effect: committed 2026-12-08T07:33:20.899Z ref <1bc304adbf6747f607471e1e4b1a3dc22dedabd5962dadfc12e9815813036c47@amber.local>; provider row: yes
### po_draft (create_po_draft, DRAFT, COMMITTED)
- evidence: node hitl_award read 2 inputs, revision 710360aad407
- approval: hitl_A1A87B33VAJ99JX8C61QY1EC92 Approve V-B Rev B resolved_by=script:alpha-reviewer
- receipt: rcpt_1fbec84a63974112d3612a99 minted 2026-12-14T07:33:41.123062Z expires 2026-12-15T07:33:41.123062Z
- effect: committed 2026-12-08T07:33:41.339Z ref PO-DC02-000123; provider row: yes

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

- hitl_CEGGRCGK34K96BJZK19N5X65P5 [APPROVED] Approve RFQs for 480V, 5000A main service switchgear lineup, UL 1558 metal-enclosed drawout LV power circuit breaker switchgear resolved_by=script:alpha-reviewer
- hitl_4AYY3FDAHY43ZDQB5N71TRHPFG [APPROVED] Approve reminder to V-B resolved_by=script:alpha-reviewer
- hitl_D7SN08ER7AY81GHDMGN3PZT1SN [APPROVED] Vendor silent: V-B has not quoted after a reminder resolved_by=script:reliability-demo
- hitl_GMDGMZ2XQYK5PR4C3SWZRA8DQK [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_HW60YFVSSAKRPJ35KPQKHZNJEK [APPROVED] Escalation: R-02 2.2.B interrupting_rating_kA_480V: offered 65 vs required >= 100 resolved_by=script:alpha-reviewer
- hitl_MMGTC2ZXZANWBEHAZWA4B7VJRD [APPROVED] Escalation: R-02 interrupting_rating_kA_480V: conflicting cited evidence (EVIDENCE_CONFLICT: distinct cited valu resolved_by=script:alpha-reviewer
- hitl_7FWBDA0QV407BXB3CYBPYT9WE6 [SUPERSEDED] Approve V-C Rev A resolved_by=system:invalidator
- hitl_5Z52GQNHK63W7A763APVBTR3BS [APPROVED] Specialist unavailable: mcp-bid-leveler resolved_by=script:alpha-reviewer
- hitl_NXT1CAS7YXMBNJWGYSQJYZ5D9Q [APPROVED] Escalation: V-A: line items sum to $1,182,400 but the printed total is $1,128,400 (delta $+54,000); leveled on t resolved_by=script:alpha-reviewer
- hitl_A1A87B33VAJ99JX8C61QY1EC92 [APPROVED] Approve V-B Rev B resolved_by=script:alpha-reviewer

## Waits

- await_context: SATISFIED wake_at=None
- await_quote:V-A: SATISFIED wake_at=2026-12-11T07:33:15.151116Z
- await_quote:V-B: TIMED_OUT wake_at=2026-12-11T07:33:15.151492Z
- await_quote:V-C: SATISFIED wake_at=2026-12-11T07:33:15.563585Z
- await_quote:V-D: SATISFIED wake_at=2026-12-11T07:33:15.564133Z
- await_quote_2:V-A: SATISFIED wake_at=2026-12-13T07:33:17.181946Z
- await_quote_2:V-B: TIMED_OUT wake_at=2026-12-13T07:33:21.428968Z
- await_quote_2:V-C: SATISFIED wake_at=2026-12-13T07:33:17.963097Z
- await_quote_2:V-D: SATISFIED wake_at=2026-12-13T07:33:18.109962Z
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
| 1 | 2026-12-08T07:33:12.696Z | JOB_CREATED |  | caller |
| 2 | 2026-12-08T07:33:12.706Z | PLAN_COMPILED |  | system |
| 3 | 2026-12-08T07:33:12.709Z | NODE_READY | await_context | system |
| 4 | 2026-12-08T07:33:12.709Z | NODE_READY | directory | system |
| 5 | 2026-12-08T07:33:12.709Z | NODE_READY | need_date | system |
| 6 | 2026-12-08T07:33:12.717Z | NODE_STARTED | await_context | system |
| 7 | 2026-12-08T07:33:12.718Z | NODE_STARTED | directory | system |
| 8 | 2026-12-08T07:33:12.718Z | NODE_STARTED | need_date | system |
| 9 | 2026-12-08T07:33:12.828Z | MCP_CALL_STARTED | directory | system |
| 10 | 2026-12-08T07:33:12.838Z | MCP_CALL_STARTED | need_date | system |
| 11 | 2026-12-08T07:33:13.046Z | NODE_SUCCEEDED | directory | system |
| 12 | 2026-12-08T07:33:13.046Z | NODE_READY | hitl_plan | system |
| 13 | 2026-12-08T07:33:13.055Z | NODE_WAITING | await_context | system |
| 14 | 2026-12-08T07:33:13.203Z | NODE_SUCCEEDED | need_date | system |
| 15 | 2026-12-08T07:33:13.213Z | NODE_STARTED | hitl_plan | system |
| 16 | 2026-12-08T07:33:13.353Z | EXTERNAL_EVENT_RECEIVED |  | external:document_uploaded |
| 17 | 2026-12-08T07:33:13.353Z | ARTIFACT_INGESTED |  | system |
| 18 | 2026-12-08T07:33:13.353Z | ARTIFACT_INGESTED |  | system |
| 19 | 2026-12-08T07:33:13.353Z | ARTIFACT_INGESTED |  | system |
| 20 | 2026-12-08T07:33:13.354Z | NODE_WOKEN | await_context | system |
| 21 | 2026-12-08T07:33:13.366Z | NODE_STARTED | await_context | system |
| 22 | 2026-12-08T07:33:13.489Z | NODE_SUCCEEDED | await_context | system |
| 23 | 2026-12-08T07:33:13.489Z | NODE_READY | allowances | system |
| 24 | 2026-12-08T07:33:13.489Z | NODE_READY | project_context | system |
| 25 | 2026-12-08T07:33:13.490Z | NODE_READY | spec | system |
| 26 | 2026-12-08T07:33:13.506Z | NODE_STARTED | allowances | system |
| 27 | 2026-12-08T07:33:13.506Z | NODE_STARTED | project_context | system |
| 28 | 2026-12-08T07:33:13.515Z | HITL_OPENED | hitl_plan | system |
| 29 | 2026-12-08T07:33:13.515Z | NODE_WAITING | hitl_plan | system |
| 30 | 2026-12-08T07:33:13.635Z | MCP_CALL_STARTED | allowances | system |
| 31 | 2026-12-08T07:33:13.645Z | NODE_SUCCEEDED | project_context | system |
| 32 | 2026-12-08T07:33:13.767Z | NODE_STARTED | spec | system |
| 33 | 2026-12-08T07:33:13.909Z | NODE_SUCCEEDED | allowances | system |
| 34 | 2026-12-08T07:33:13.918Z | MCP_CALL_STARTED | spec | system |
| 35 | 2026-12-08T07:33:13.928Z | HITL_RESOLVED | hitl_plan | script:alpha-reviewer |
| 36 | 2026-12-08T07:33:13.929Z | NODE_WOKEN | hitl_plan | system |
| 37 | 2026-12-08T07:33:14.047Z | NODE_STARTED | hitl_plan | system |
| 38 | 2026-12-08T07:33:14.182Z | NODE_SUCCEEDED | hitl_plan | system |
| 39 | 2026-12-08T07:33:14.183Z | NODE_READY | rfq_send:V-A | system |
| 40 | 2026-12-08T07:33:14.183Z | NODE_READY | rfq_send:V-B | system |
| 41 | 2026-12-08T07:33:14.183Z | NODE_READY | rfq_send:V-C | system |
| 42 | 2026-12-08T07:33:14.183Z | NODE_READY | rfq_send:V-D | system |
| 43 | 2026-12-08T07:33:14.201Z | NODE_STARTED | rfq_send:V-A | system |
| 44 | 2026-12-08T07:33:14.201Z | NODE_STARTED | rfq_send:V-B | system |
| 45 | 2026-12-08T07:33:14.210Z | SIDE_EFFECT_PREPARED | rfq_send:V-A | system |
| 46 | 2026-12-08T07:33:14.321Z | SIDE_EFFECT_PREPARED | rfq_send:V-B | system |
| 47 | 2026-12-08T07:33:14.329Z | NODE_STARTED | rfq_send:V-C | system |
| 48 | 2026-12-08T07:33:14.346Z | SIDE_EFFECT_PREPARED | rfq_send:V-C | system |
| 49 | 2026-12-08T07:33:14.530Z | SIDE_EFFECT_COMMITTED | rfq_send:V-A | system |
| 50 | 2026-12-08T07:33:14.600Z | SIDE_EFFECT_COMMITTED | rfq_send:V-B | system |
| 51 | 2026-12-08T07:33:14.607Z | SIDE_EFFECT_COMMITTED | rfq_send:V-C | system |
| 52 | 2026-12-08T07:33:14.860Z | NODE_SUCCEEDED | rfq_send:V-A | system |
| 53 | 2026-12-08T07:33:14.860Z | NODE_READY | await_quote:V-A | system |
| 54 | 2026-12-08T07:33:14.874Z | NODE_SUCCEEDED | rfq_send:V-B | system |
| 55 | 2026-12-08T07:33:14.875Z | NODE_READY | await_quote:V-B | system |
| 56 | 2026-12-08T07:33:14.885Z | NODE_SUCCEEDED | rfq_send:V-C | system |
| 57 | 2026-12-08T07:33:14.886Z | NODE_READY | await_quote:V-C | system |
| 58 | 2026-12-08T07:33:15.130Z | NODE_STARTED | rfq_send:V-D | system |
| 59 | 2026-12-08T07:33:15.130Z | NODE_STARTED | await_quote:V-A | system |
| 60 | 2026-12-08T07:33:15.131Z | NODE_STARTED | await_quote:V-B | system |
| 61 | 2026-12-08T07:33:15.141Z | SIDE_EFFECT_PREPARED | rfq_send:V-D | system |
| 62 | 2026-12-08T07:33:15.153Z | NODE_WAITING | await_quote:V-A | system |
| 63 | 2026-12-08T07:33:15.164Z | NODE_WAITING | await_quote:V-B | system |
| 64 | 2026-12-08T07:33:15.288Z | SIDE_EFFECT_COMMITTED | rfq_send:V-D | system |
| 65 | 2026-12-08T07:33:15.426Z | NODE_SUCCEEDED | rfq_send:V-D | system |
| 66 | 2026-12-08T07:33:15.427Z | NODE_READY | await_quote:V-D | system |
| 67 | 2026-12-08T07:33:15.542Z | NODE_STARTED | await_quote:V-C | system |
| 68 | 2026-12-08T07:33:15.543Z | NODE_STARTED | await_quote:V-D | system |
| 69 | 2026-12-08T07:33:15.565Z | NODE_WAITING | await_quote:V-C | system |
| 70 | 2026-12-08T07:33:15.576Z | NODE_WAITING | await_quote:V-D | system |
| 71 | 2026-12-08T07:33:15.827Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 72 | 2026-12-08T07:33:15.827Z | ARTIFACT_INGESTED |  | system |
| 73 | 2026-12-08T07:33:15.827Z | NODE_WOKEN | await_quote:V-A | system |
| 74 | 2026-12-08T07:33:15.839Z | NODE_STARTED | await_quote:V-A | system |
| 75 | 2026-12-08T07:33:15.860Z | NODE_SUCCEEDED | await_quote:V-A | system |
| 76 | 2026-12-08T07:33:15.861Z | NODE_READY | remind_gate:V-A | system |
| 77 | 2026-12-08T07:33:16.202Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 78 | 2026-12-08T07:33:16.202Z | ARTIFACT_INGESTED |  | system |
| 79 | 2026-12-08T07:33:16.202Z | NODE_WOKEN | await_quote:V-C | system |
| 80 | 2026-12-08T07:33:16.220Z | NODE_STARTED | remind_gate:V-A | system |
| 81 | 2026-12-08T07:33:16.221Z | NODE_STARTED | await_quote:V-C | system |
| 82 | 2026-12-08T07:33:16.239Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 83 | 2026-12-08T07:33:16.239Z | ARTIFACT_INGESTED |  | system |
| 84 | 2026-12-08T07:33:16.239Z | NODE_WOKEN | await_quote:V-D | system |
| 85 | 2026-12-08T07:33:16.359Z | NODE_SUCCEEDED | remind_gate:V-A | system |
| 86 | 2026-12-08T07:33:16.360Z | NODE_READY | remind:V-A | system |
| 87 | 2026-12-08T07:33:16.378Z | NODE_STARTED | await_quote:V-D | system |
| 88 | 2026-12-08T07:33:16.502Z | NODE_SUCCEEDED | await_quote:V-C | system |
| 89 | 2026-12-08T07:33:16.503Z | NODE_READY | remind_gate:V-C | system |
| 90 | 2026-12-08T07:33:16.517Z | NODE_WOKEN | await_quote:V-B | system |
| 91 | 2026-12-08T07:33:16.633Z | NODE_STARTED | remind:V-A | system |
| 92 | 2026-12-08T07:33:16.662Z | NODE_SUCCEEDED | await_quote:V-D | system |
| 93 | 2026-12-08T07:33:16.662Z | NODE_READY | remind_gate:V-D | system |
| 94 | 2026-12-08T07:33:16.771Z | NODE_SUCCEEDED | remind:V-A | system |
| 95 | 2026-12-08T07:33:16.772Z | NODE_READY | await_quote_2:V-A | system |
| 96 | 2026-12-08T07:33:16.899Z | NODE_STARTED | remind_gate:V-C | system |
| 97 | 2026-12-08T07:33:16.910Z | NODE_SUCCEEDED | remind_gate:V-C | system |
| 98 | 2026-12-08T07:33:16.910Z | NODE_READY | remind:V-C | system |
| 99 | 2026-12-08T07:33:16.932Z | NODE_STARTED | await_quote:V-B | system |
| 100 | 2026-12-08T07:33:16.932Z | NODE_STARTED | remind_gate:V-D | system |
| 101 | 2026-12-08T07:33:17.047Z | NODE_SUCCEEDED | remind_gate:V-D | system |
| 102 | 2026-12-08T07:33:17.049Z | NODE_READY | remind:V-D | system |
| 103 | 2026-12-08T07:33:17.057Z | NODE_STARTED | await_quote_2:V-A | system |
| 104 | 2026-12-08T07:33:17.182Z | NODE_SUCCEEDED | await_quote:V-B | system |
| 105 | 2026-12-08T07:33:17.182Z | NODE_READY | remind_gate:V-B | system |
| 106 | 2026-12-08T07:33:17.193Z | NODE_STARTED | remind:V-C | system |
| 107 | 2026-12-08T07:33:17.310Z | NODE_SUCCEEDED | remind:V-C | system |
| 108 | 2026-12-08T07:33:17.311Z | NODE_READY | await_quote_2:V-C | system |
| 109 | 2026-12-08T07:33:17.323Z | NODE_WOKEN | await_quote_2:V-A | system |
| 110 | 2026-12-08T07:33:17.475Z | NODE_STARTED | remind:V-D | system |
| 111 | 2026-12-08T07:33:17.721Z | NODE_SUCCEEDED | spec | system |
| 112 | 2026-12-08T07:33:17.828Z | NODE_SUCCEEDED | remind:V-D | system |
| 113 | 2026-12-08T07:33:17.829Z | NODE_READY | await_quote_2:V-D | system |
| 114 | 2026-12-08T07:33:17.950Z | NODE_STARTED | remind_gate:V-B | system |
| 115 | 2026-12-08T07:33:17.950Z | NODE_STARTED | await_quote_2:V-C | system |
| 116 | 2026-12-08T07:33:17.963Z | NODE_STARTED | await_quote_2:V-A | system |
| 117 | 2026-12-08T07:33:17.963Z | NODE_STARTED | await_quote_2:V-D | system |
| 118 | 2026-12-08T07:33:18.092Z | NODE_WOKEN | await_quote_2:V-C | system |
| 119 | 2026-12-08T07:33:18.118Z | NODE_SUCCEEDED | await_quote_2:V-A | system |
| 120 | 2026-12-08T07:33:18.119Z | NODE_READY | await_quote_final:V-A | system |
| 121 | 2026-12-08T07:33:18.225Z | NODE_WOKEN | await_quote_2:V-D | system |
| 122 | 2026-12-08T07:33:18.232Z | NODE_STARTED | await_quote_2:V-C | system |
| 123 | 2026-12-08T07:33:18.350Z | HITL_OPENED | remind_gate:V-B | system |
| 124 | 2026-12-08T07:33:18.351Z | NODE_WAITING | remind_gate:V-B | system |
| 125 | 2026-12-08T07:33:18.371Z | NODE_STARTED | await_quote_final:V-A | system |
| 126 | 2026-12-08T07:33:18.371Z | NODE_STARTED | await_quote_2:V-D | system |
| 127 | 2026-12-08T07:33:18.380Z | HITL_RESOLVED | remind_gate:V-B | script:alpha-reviewer |
| 128 | 2026-12-08T07:33:18.380Z | NODE_WOKEN | remind_gate:V-B | system |
| 129 | 2026-12-08T07:33:18.490Z | NODE_SUCCEEDED | await_quote_2:V-C | system |
| 130 | 2026-12-08T07:33:18.491Z | NODE_READY | await_quote_final:V-C | system |
| 131 | 2026-12-08T07:33:18.503Z | NODE_STARTED | remind_gate:V-B | system |
| 132 | 2026-12-08T07:33:18.520Z | NODE_WOKEN | await_quote_final:V-A | system |
| 133 | 2026-12-08T07:33:18.634Z | NODE_SUCCEEDED | await_quote_2:V-D | system |
| 134 | 2026-12-08T07:33:18.635Z | NODE_READY | await_quote_final:V-D | system |
| 135 | 2026-12-08T07:33:18.643Z | NODE_STARTED | await_quote_final:V-C | system |
| 136 | 2026-12-08T07:33:18.746Z | NODE_STARTED | await_quote_final:V-A | system |
| 137 | 2026-12-08T07:33:18.746Z | NODE_STARTED | await_quote_final:V-D | system |
| 138 | 2026-12-08T07:33:18.756Z | NODE_WOKEN | await_quote_final:V-C | system |
| 139 | 2026-12-08T07:33:18.868Z | NODE_SUCCEEDED | remind_gate:V-B | system |
| 140 | 2026-12-08T07:33:18.869Z | NODE_READY | remind:V-B | system |
| 141 | 2026-12-08T07:33:18.882Z | NODE_SUCCEEDED | await_quote_final:V-A | system |
| 142 | 2026-12-08T07:33:18.882Z | NODE_READY | quote:V-A | system |
| 143 | 2026-12-08T07:33:18.897Z | NODE_WOKEN | await_quote_final:V-D | system |
| 144 | 2026-12-08T07:33:18.993Z | NODE_STARTED | await_quote_final:V-C | system |
| 145 | 2026-12-08T07:33:19.115Z | NODE_STARTED | remind:V-B | system |
| 146 | 2026-12-08T07:33:19.115Z | NODE_STARTED | quote:V-A | system |
| 147 | 2026-12-08T07:33:19.115Z | NODE_STARTED | await_quote_final:V-D | system |
| 148 | 2026-12-08T07:33:19.139Z | NODE_SUCCEEDED | await_quote_final:V-C | system |
| 149 | 2026-12-08T07:33:19.151Z | NODE_READY | quote:V-C | system |
| 150 | 2026-12-08T07:33:19.273Z | MCP_CALL_STARTED | quote:V-A | system |
| 151 | 2026-12-08T07:33:19.285Z | SIDE_EFFECT_PREPARED | remind:V-B | system |
| 152 | 2026-12-08T07:33:19.302Z | NODE_SUCCEEDED | await_quote_final:V-D | system |
| 153 | 2026-12-08T07:33:19.303Z | NODE_READY | quote:V-D | system |
| 154 | 2026-12-08T07:33:20.553Z | NODE_READY | remind:V-B | system |
| 155 | 2026-12-08T07:33:20.553Z | NODE_READY | quote:V-A | system |
| 156 | 2026-12-08T07:33:20.711Z | NODE_STARTED | quote:V-C | system |
| 157 | 2026-12-08T07:33:20.711Z | NODE_STARTED | quote:V-D | system |
| 158 | 2026-12-08T07:33:20.711Z | NODE_STARTED | quote:V-A | system |
| 159 | 2026-12-08T07:33:20.712Z | NODE_STARTED | remind:V-B | system |
| 160 | 2026-12-08T07:33:20.825Z | MCP_CALL_STARTED | quote:V-C | system |
| 161 | 2026-12-08T07:33:20.840Z | MCP_CALL_STARTED | quote:V-D | system |
| 162 | 2026-12-08T07:33:20.854Z | MCP_CALL_STARTED | quote:V-A | system |
| 163 | 2026-12-08T07:33:20.899Z | SIDE_EFFECT_COMMITTED | remind:V-B | system |
| 164 | 2026-12-08T07:33:21.237Z | NODE_SUCCEEDED | remind:V-B | system |
| 165 | 2026-12-08T07:33:21.238Z | NODE_READY | await_quote_2:V-B | system |
| 166 | 2026-12-08T07:33:21.246Z | MCP_CALL_STARTED | quote:V-C | system |
| 167 | 2026-12-08T07:33:21.339Z | NODE_SUCCEEDED | quote:V-D | system |
| 168 | 2026-12-08T07:33:21.340Z | NODE_READY | schedule_risk:V-D | system |
| 169 | 2026-12-08T07:33:21.393Z | MCP_CALL_STARTED | quote:V-A | system |
| 170 | 2026-12-08T07:33:21.420Z | NODE_STARTED | await_quote_2:V-B | system |
| 171 | 2026-12-08T07:33:21.428Z | NODE_STARTED | schedule_risk:V-D | system |
| 172 | 2026-12-08T07:33:21.489Z | NODE_SUCCEEDED | schedule_risk:V-D | system |
| 173 | 2026-12-08T07:33:21.498Z | NODE_WAITING | await_quote_2:V-B | system |
| 174 | 2026-12-08T07:33:22.076Z | NODE_WOKEN | await_quote_2:V-B | system |
| 175 | 2026-12-08T07:33:22.085Z | NODE_STARTED | await_quote_2:V-B | system |
| 176 | 2026-12-08T07:33:22.147Z | NODE_SUCCEEDED | await_quote_2:V-B | system |
| 177 | 2026-12-08T07:33:22.148Z | NODE_READY | await_quote_final:V-B | system |
| 178 | 2026-12-08T07:33:22.165Z | NODE_STARTED | await_quote_final:V-B | system |
| 179 | 2026-12-08T07:33:22.174Z | HITL_OPENED | await_quote_final:V-B | system |
| 180 | 2026-12-08T07:33:22.174Z | NODE_WAITING | await_quote_final:V-B | system |
| 181 | 2026-12-08T07:33:22.264Z | HITL_RESOLVED | await_quote_final:V-B | script:reliability-demo |
| 182 | 2026-12-08T07:33:22.265Z | NODE_WOKEN | await_quote_final:V-B | system |
| 183 | 2026-12-08T07:33:22.278Z | NODE_STARTED | await_quote_final:V-B | system |
| 184 | 2026-12-08T07:33:22.290Z | NODE_WAITING | await_quote_final:V-B | system |
| 185 | 2026-12-08T07:33:22.357Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 186 | 2026-12-08T07:33:22.357Z | ARTIFACT_INGESTED |  | system |
| 187 | 2026-12-08T07:33:22.357Z | NODE_WOKEN | await_quote_final:V-B | system |
| 188 | 2026-12-08T07:33:22.369Z | NODE_STARTED | await_quote_final:V-B | system |
| 189 | 2026-12-08T07:33:22.430Z | NODE_SUCCEEDED | await_quote_final:V-B | system |
| 190 | 2026-12-08T07:33:22.431Z | NODE_READY | quote:V-B | system |
| 191 | 2026-12-08T07:33:22.456Z | NODE_STARTED | quote:V-B | system |
| 192 | 2026-12-08T07:33:22.464Z | MCP_CALL_STARTED | quote:V-B | system |
| 193 | 2026-12-08T07:33:22.869Z | MCP_CALL_STARTED | quote:V-B | system |
| 194 | 2026-12-08T07:33:23.339Z | MCP_CALL_STARTED | quote:V-B | system |
| 195 | 2026-12-08T07:33:23.851Z | MCP_CALL_STARTED | quote:V-B | system |
| 196 | 2026-12-08T07:33:23.919Z | MCP_CALL_STARTED | quote:V-A | system |
| 197 | 2026-12-08T07:33:23.994Z | NODE_SUCCEEDED | quote:V-B | system |
| 198 | 2026-12-08T07:33:23.995Z | NODE_READY | schedule_risk:V-B | system |
| 199 | 2026-12-08T07:33:24.082Z | NODE_STARTED | schedule_risk:V-B | system |
| 200 | 2026-12-08T07:33:25.021Z | MCP_CALL_STARTED | quote:V-A | system |
| 201 | 2026-12-08T07:33:25.072Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 202 | 2026-12-08T07:33:25.199Z | NODE_SUCCEEDED | quote:V-A | system |
| 203 | 2026-12-08T07:33:25.200Z | NODE_READY | schedule_risk:V-A | system |
| 204 | 2026-12-08T07:33:25.220Z | NODE_STARTED | schedule_risk:V-A | system |
| 205 | 2026-12-08T07:33:25.273Z | MCP_CALL_STARTED | schedule_risk:V-A | system |
| 206 | 2026-12-08T07:33:25.337Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 207 | 2026-12-08T07:33:25.487Z | NODE_SUCCEEDED | schedule_risk:V-A | system |
| 208 | 2026-12-08T07:33:31.610Z | MCP_CALL_STARTED | quote:V-C | system |
| 209 | 2026-12-08T07:33:31.805Z | MCP_CALL_STARTED | quote:V-C | system |
| 210 | 2026-12-08T07:33:31.884Z | NODE_SUCCEEDED | quote:V-C | system |
| 211 | 2026-12-08T07:33:31.885Z | NODE_READY | level_bids | system |
| 212 | 2026-12-08T07:33:31.885Z | NODE_READY | schedule_risk:V-C | system |
| 213 | 2026-12-08T07:33:32.021Z | NODE_STARTED | level_bids | system |
| 214 | 2026-12-08T07:33:32.021Z | NODE_STARTED | schedule_risk:V-C | system |
| 215 | 2026-12-08T07:33:32.037Z | MCP_CALL_STARTED | schedule_risk:V-C | system |
| 216 | 2026-12-08T07:33:32.170Z | MCP_CALL_STARTED | level_bids | system |
| 217 | 2026-12-08T07:33:32.391Z | NODE_SUCCEEDED | level_bids | system |
| 218 | 2026-12-08T07:33:32.547Z | NODE_SUCCEEDED | schedule_risk:V-C | system |
| 219 | 2026-12-08T07:33:32.547Z | NODE_READY | recommend | system |
| 220 | 2026-12-08T07:33:32.570Z | NODE_STARTED | recommend | system |
| 221 | 2026-12-08T07:33:32.583Z | HITL_OPENED | recommend | system |
| 222 | 2026-12-08T07:33:32.583Z | NODE_WAITING | recommend | system |
| 223 | 2026-12-08T07:33:32.727Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 224 | 2026-12-08T07:33:32.727Z | NODE_WOKEN | recommend | system |
| 225 | 2026-12-08T07:33:32.738Z | NODE_STARTED | recommend | system |
| 226 | 2026-12-08T07:33:32.865Z | HITL_OPENED | recommend | system |
| 227 | 2026-12-08T07:33:32.865Z | NODE_WAITING | recommend | system |
| 228 | 2026-12-08T07:33:32.971Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 229 | 2026-12-08T07:33:32.971Z | NODE_WOKEN | recommend | system |
| 230 | 2026-12-08T07:33:32.981Z | NODE_STARTED | recommend | system |
| 231 | 2026-12-08T07:33:33.098Z | HITL_OPENED | recommend | system |
| 232 | 2026-12-08T07:33:33.098Z | NODE_WAITING | recommend | system |
| 233 | 2026-12-08T07:33:33.204Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 234 | 2026-12-08T07:33:33.204Z | NODE_WOKEN | recommend | system |
| 235 | 2026-12-08T07:33:33.320Z | NODE_STARTED | recommend | system |
| 236 | 2026-12-08T07:33:33.342Z | NODE_SUCCEEDED | recommend | system |
| 237 | 2026-12-08T07:33:33.343Z | NODE_READY | hitl_award | system |
| 238 | 2026-12-08T07:33:33.460Z | NODE_STARTED | hitl_award | system |
| 239 | 2026-12-08T07:33:33.473Z | HITL_OPENED | hitl_award | system |
| 240 | 2026-12-08T07:33:33.473Z | NODE_WAITING | hitl_award | system |
| 241 | 2026-12-08T07:33:33.617Z | EXTERNAL_EVENT_RECEIVED |  | external:vendor_email |
| 242 | 2026-12-08T07:33:33.617Z | ARTIFACT_SUPERSEDED |  | system |
| 243 | 2026-12-08T07:33:33.618Z | NODE_INVALIDATED | quote:V-B | system |
| 244 | 2026-12-08T07:33:33.618Z | NODE_INVALIDATED | level_bids | system |
| 245 | 2026-12-08T07:33:33.618Z | NODE_INVALIDATED | schedule_risk:V-B | system |
| 246 | 2026-12-08T07:33:33.618Z | NODE_INVALIDATED | recommend | system |
| 247 | 2026-12-08T07:33:33.618Z | HITL_RESOLVED | hitl_award | system |
| 248 | 2026-12-08T07:33:33.618Z | NODE_INVALIDATED | hitl_award | system |
| 249 | 2026-12-08T07:33:33.619Z | NODE_READY | quote:V-B | system |
| 250 | 2026-12-08T07:33:33.629Z | NODE_STARTED | quote:V-B | system |
| 251 | 2026-12-08T07:33:33.639Z | MCP_CALL_STARTED | quote:V-B | system |
| 252 | 2026-12-08T07:33:33.786Z | MCP_CALL_STARTED | quote:V-B | system |
| 253 | 2026-12-08T07:33:33.971Z | MCP_CALL_STARTED | quote:V-B | system |
| 254 | 2026-12-08T07:33:34.096Z | MCP_CALL_STARTED | quote:V-B | system |
| 255 | 2026-12-08T07:33:34.147Z | MCP_CALL_STARTED | quote:V-B | system |
| 256 | 2026-12-08T07:33:34.276Z | HITL_OPENED | quote:V-B | system |
| 257 | 2026-12-08T07:33:34.276Z | NODE_WAITING | quote:V-B | system |
| 258 | 2026-12-08T07:33:39.611Z | HITL_RESOLVED | quote:V-B | script:alpha-reviewer |
| 259 | 2026-12-08T07:33:39.611Z | NODE_WOKEN | quote:V-B | system |
| 260 | 2026-12-08T07:33:39.738Z | NODE_STARTED | quote:V-B | system |
| 261 | 2026-12-08T07:33:39.746Z | MCP_CALL_STARTED | quote:V-B | system |
| 262 | 2026-12-08T07:33:39.810Z | MCP_CALL_STARTED | quote:V-B | system |
| 263 | 2026-12-08T07:33:39.871Z | MCP_CALL_STARTED | quote:V-B | system |
| 264 | 2026-12-08T07:33:40.022Z | MCP_CALL_STARTED | quote:V-B | system |
| 265 | 2026-12-08T07:33:40.094Z | MCP_CALL_STARTED | quote:V-B | system |
| 266 | 2026-12-08T07:33:40.307Z | MCP_CALL_STARTED | quote:V-B | system |
| 267 | 2026-12-08T07:33:40.486Z | NODE_SUCCEEDED | quote:V-B | system |
| 268 | 2026-12-08T07:33:40.487Z | NODE_READY | level_bids | system |
| 269 | 2026-12-08T07:33:40.487Z | NODE_READY | schedule_risk:V-B | system |
| 270 | 2026-12-08T07:33:40.581Z | NODE_STARTED | level_bids | system |
| 271 | 2026-12-08T07:33:40.581Z | NODE_STARTED | schedule_risk:V-B | system |
| 272 | 2026-12-08T07:33:40.592Z | MCP_CALL_STARTED | schedule_risk:V-B | system |
| 273 | 2026-12-08T07:33:40.602Z | MCP_CALL_STARTED | level_bids | system |
| 274 | 2026-12-08T07:33:40.698Z | NODE_SUCCEEDED | level_bids | system |
| 275 | 2026-12-08T07:33:40.815Z | NODE_SUCCEEDED | schedule_risk:V-B | system |
| 276 | 2026-12-08T07:33:40.816Z | NODE_READY | recommend | system |
| 277 | 2026-12-08T07:33:40.831Z | NODE_STARTED | recommend | system |
| 278 | 2026-12-08T07:33:40.843Z | HITL_OPENED | recommend | system |
| 279 | 2026-12-08T07:33:40.844Z | NODE_WAITING | recommend | system |
| 280 | 2026-12-08T07:33:40.991Z | HITL_RESOLVED | recommend | script:alpha-reviewer |
| 281 | 2026-12-08T07:33:40.991Z | NODE_WOKEN | recommend | system |
| 282 | 2026-12-08T07:33:41.001Z | NODE_STARTED | recommend | system |
| 283 | 2026-12-08T07:33:41.022Z | NODE_SUCCEEDED | recommend | system |
| 284 | 2026-12-08T07:33:41.022Z | NODE_READY | hitl_award | system |
| 285 | 2026-12-08T07:33:41.037Z | NODE_STARTED | hitl_award | system |
| 286 | 2026-12-08T07:33:41.100Z | HITL_OPENED | hitl_award | system |
| 287 | 2026-12-08T07:33:41.101Z | NODE_WAITING | hitl_award | system |
| 288 | 2026-12-08T07:33:41.123Z | HITL_RESOLVED | hitl_award | script:alpha-reviewer |
| 289 | 2026-12-08T07:33:41.123Z | NODE_WOKEN | hitl_award | system |
| 290 | 2026-12-08T07:33:41.134Z | NODE_STARTED | hitl_award | system |
| 291 | 2026-12-08T07:33:41.151Z | NODE_SUCCEEDED | hitl_award | system |
| 292 | 2026-12-08T07:33:41.152Z | NODE_READY | po_draft | system |
| 293 | 2026-12-08T07:33:41.272Z | NODE_STARTED | po_draft | system |
| 294 | 2026-12-08T07:33:41.283Z | SIDE_EFFECT_PREPARED | po_draft | system |
| 295 | 2026-12-08T07:33:41.340Z | SIDE_EFFECT_COMMITTED | po_draft | system |
| 296 | 2026-12-08T07:33:41.452Z | NODE_SUCCEEDED | po_draft | system |
| 297 | 2026-12-08T07:33:41.453Z | JOB_SUCCEEDED |  | system |
