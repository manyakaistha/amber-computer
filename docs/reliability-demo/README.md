# Connected resilience demonstration

Run from the repository root:

```sh
uv run --all-packages python scripts/reliability_demo.py
```

The command creates and prints a new temporary output directory, starts the connected local MCP services and durable daemon, and stops its child services on exit. To retain output at a chosen location, pass `--dir PATH`; PATH must be new or empty. A failed predicate exits nonzero and leaves `scenario.json` and `scenario.md` with the completed steps and error. A successful run also exports `proof/proof_<job-id>.json` and `proof/proof_<job-id>.md`, including tickets, action-to-receipt chains and provider rows.

The clock moves through simulated days. A vendor stays silent: the demonstration checks the reminder has not been sent before scripted approval. The daemon is then killed **inside** the reminder send, after the mail provider accepted the message and before the ledger committed it. On restart, reconciliation finds the delivered message by its idempotency key, commits it as `via=reconcile`, and sends nothing again. Further silence leads to one escalation. A late quote and a revised quote supersede the prior award. Replaying the superseded award approval is refused with `STALE_NONCE` and creates nothing. A late redelivery of an already-received vendor email is absorbed as a duplicate without changing the event log. It stops a real bid-leveler process, waits for an outage ticket, kills the daemon at the parked outage boundary, restarts both processes against the same state, acknowledges the outage and approves the revised award. It checks the single resulting V-B purchase order is a **draft** and that proof-export duplicate and receipt/provider consistency checks are zero.

This is synthetic fixture data with sandbox connectors, deterministic extraction/replay, and approvals explicitly recorded as script actors. It does not send real mail or issue a purchase order. Both crashes use real processes and SIGKILL. The in-flight crash uses the deterministic `AMBER_CHAOS_KILL` point, which production startup refuses. The runner uses the existing development-world launcher and its evaluation helpers; it is not a production deployment. Default interactive demo approval behavior is unchanged. No live model or external account is required.
