# PROGRESS

Coordinator-only file: updated once per slice, after that slice's `make verify` is green.

| Slice | Branch | Status | Verify evidence |
|---|---|---|---|
| W1.1 Bootstrap, contracts, codegen | `slice/1-bootstrap` | DONE (2026-11-24) | `make verify`: blueprint 8/8 PASS; codegen drift OK; lint OK; pytest 15 passed |
| W1.2 Durable engine + invalidator | `slice/2-engine` | DONE (2026-11-24) | `make verify`: pytest 27 passed. Gate T-01 real SIGKILL x2 windows: 1 mail/vendor, resume reconciles; gate T-03 Rev B: 8 re-run / 3 satisfied / 3 pending / 20 untouched == oracle, stale nonce -> STALE_NONCE, seq unchanged. Gates 10/10 repeat runs green. **DBOS fallback NOT triggered.** |
| W1.3 Inbound amber-computer MCP | `slice/3-inbound-mcp` | pending | |
