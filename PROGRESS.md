# PROGRESS

Coordinator-only file: updated once per slice, after that slice's `make verify` is green.

| Slice | Branch | Status | Verify evidence |
|---|---|---|---|
| W1.1 Bootstrap, contracts, codegen | `slice/1-bootstrap` | DONE (2026-11-24) | `make verify`: blueprint 8/8 PASS; codegen drift OK; lint OK; pytest 15 passed |
| W1.2 Durable engine + invalidator | `slice/2-engine` | DONE (2026-11-24) | `make verify`: pytest 27 passed. Gate T-01 real SIGKILL x2 windows: 1 mail/vendor, resume reconciles; gate T-03 Rev B: 8 re-run / 3 satisfied / 3 pending / 20 untouched == oracle, stale nonce -> STALE_NONCE, seq unchanged. Gates 10/10 repeat runs green. **DBOS fallback NOT triggered.** |
| W1.3 Inbound amber-computer MCP | `slice/3-inbound-mcp` | DONE (2026-11-24) | `make verify`: blueprint 8/8 PASS, codegen OK, lint OK, pytest 32 passed. e2e: real `mcp` Client over Streamable HTTP vs `amberd` subprocess (SIGKILL + restart between duplicate creates); 9 tools advertise exact contract in/out schemas; every OK+ERROR response passes `validate_boundary` with 0 unexpected nulls. |
| W1.4 Hardening (advisor review) | `slice/w1-hardening`, `slice/w1-freeze-surfaces` | DONE (2026-11-24) | Fixed a race in which a node invalidated mid-run committed its stale result (commit-time read validation plus claim-attempt checks); the regression test fails on the old code and passes now. `register_tool` proven on all 46 tools; shared `BlobStore` frozen; `servers/` collected. |
| W2 three worktrees | see `docs/wave2/` | ready to launch | base tag `wave1-done` |

## Wave 1 known gaps (deliberate, typed, tested)

- No LLM goal parser/planner yet: unknown job types stay `PLANNING` with `unresolved_fields=["job_type"]`; one deterministic template (`config/templates/rfq_round.yaml`).
- `steer_job` -> `UPSTREAM_ERROR` (needs the Sonnet steering parser, Wave 3); `get_verified_report` -> `NOT_FOUND` (report builders, Wave 3).
- `submit_external_event.artifact_refs` need mcp-vault (Wave 2); inline `payload.artifacts` work.
- No outbound MCP client pool yet (contract pinning, breaker): `list_capabilities` reports every specialist/connector `healthy=false`.
- Static bearer auth on the inbound server is not wired yet.
- **"Never invent vendors" is unenforced in Wave 1:** `rfq_round` mails any `vendor_pool` id at a sandbox `.invalid` address. It is the acceptance test of Wave 2 brief 3 (recipients must resolve to ERP rows).
- `IRREVERSIBLE_ACTION` tickets from invalidation are record-only: nothing waits on them, compensation is not run, and a job can read SUCCEEDED while one is open.
- `artifact.collect` records no read for a missing artifact, so the first late arrival does not dirty it (only a revision does).
- Claim scope:
  - `state_hash` covers nodes, edges, tickets and waits, not the ledger, `node_reads` or artifacts;
  - T-03 proves the invalidation split, not the V-C → V-B recommendation flip (that needs Wave 2 specialists);
  - "completed nodes not repeated" in T-01 is exercised on the 2 nodes completed before the RFQ fan-out.
