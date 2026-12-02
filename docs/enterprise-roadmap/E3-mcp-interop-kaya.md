# E3: Versioned MCP interoperability, specialist registry, health checks, and Kaya readiness pack

Wave: **A (Start immediately)**
Dependencies: **None**
Features covered: **56, 57, 58, 62**

## Owned files

- `servers/specialist_common/`
- `packages/amber_connectors_sdk/src/amber_connectors_sdk/protocols.py`
- `packages/amber_connectors_sdk/src/amber_connectors_sdk/registry.py` (new)
- `docs/mcp_interoperability.md` (new)
- `evals/test_e3_mcp_interop.py` (new)

## Problem statement

To work seamlessly inside Kaya's agent ecosystem and with customer-hosted specialists, Amber needs a versioned MCP interface with capability discovery, authenticated service-to-service access, dynamic specialist registration with schema validation and health checks, trace propagation, and an honest Kaya integration readiness contract.

## Implementation plan

1. **Versioned MCP capability discovery (`protocols.py`, `docs/mcp_interoperability.md`):**
   - Publish explicit protocol version (`amber.mcp.v1`), tool capability metadata (side-effect class: `read_only`, `draft`, `external_send`, `commit`; required permission; idempotency semantics; reconciliation support), and backward-compatibility rules.
2. **Authenticated service access & compatibility suite (`evals/test_e3_mcp_interop.py`):**
   - Enforce scoped bearer/service tokens on inbound and outbound MCP calls with scope verification and negative-auth contract tests.
3. **Specialist registration, schema validation, health checks, and trace propagation (`registry.py`, `servers/specialist_common/`):**
   - Build a specialist registry supporting registration manifests, strict JSON Schema input/output validation, liveness/readiness health probes, circuit-breaker state reporting, and `trace_id`/`span_id` header propagation across every specialist invocation.
4. **Kaya interface readiness pack (`docs/mcp_interoperability.md`):**
   - Document the exact MCP tool schemas, event webhooks, auth handshake, and compatibility test runner so an actual Kaya connection (Feature 62) can be enabled once Kaya confirms its production interface and credentials. Make zero fabricated claims about private Kaya endpoints.

## Acceptance criteria

- Capability discovery returns versioned metadata for all registered tools and specialists.
- Unauthenticated or under-scoped MCP calls fail closed with structured error codes.
- Registering a specialist with an invalid output schema or failing health check prevents routing to it and surfaces a health degradation event.
- `trace_id` propagates end-to-end from inbound MCP request through specialist calls and back into structured logs.
- **Owner/Kaya gate:** Feature 62 live connection awaits Kaya interface confirmation.

## Verification command

```bash
uv run --all-packages python -m pytest evals/test_e3_mcp_interop.py -m "not live" -p no:cacheprovider
uv run --all-packages python scripts/lint_invariants.py
```
