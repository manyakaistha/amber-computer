# Reliability demonstration

synthetic fixtures, sandbox services, deterministic replay, scripted approvals

- Day 0: four sandbox RFQs sent after scripted approval; quotes awaited.
- Day 3: vendor silence produced a reminder approval ticket; nothing was sent before approval.
- Crash 1 (in flight): the daemon was SIGKILLed after the mail provider accepted the reminder and before the ledger commit.
- Restart 1: reconciliation found the delivered reminder by its idempotency key and committed it; still exactly one reminder.
- Day 5: vendor silence opened an escalation; no extra email was sent.
- Day 6: revision superseded the prior award; the stopped bid-leveler opened an outage ticket and parked work.
- Replaying the superseded Rev A approval was refused (STALE_NONCE); no PO was created.
- A late redelivery of the original V-B quote email was absorbed as a duplicate; the event log did not change.
- Daemon killed at the parked outage boundary; persisted files retained.
- After restart, scripted acknowledgement of the recovered specialist led to a fresh Rev B award ticket.
- Restart: scripted award approval produced one V-B draft PO; proof checks show no duplicate logical sends or receipt/provider mismatches.

Status: PASSED
