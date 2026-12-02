# E9: Customer business-system adapters (Procore/ACC/SAP/NetSuite/P6, Jira/Linear, controlled portal fallback)

Wave: **C (Starts after E1 + E3 land)**
Dependencies: **E1** (scoped credentials & mandates), **E3** (connector SDK & specialist registry)
Features covered: **59, 60, 61** (closes **C-11** trackers)

## Owned files

- `servers/mcp_enterprise_adapters/` (new package: `pyproject.toml`, `src/mcp_enterprise_adapters/base.py`, `construction.py`, `trackers.py`, `portal_fallback.py`, `server.py`)
- `evals/test_e9_enterprise_adapters.py` (new)

## Problem statement

Construction enterprises run heterogeneous systems of record (Procore, Autodesk ACC, SAP, NetSuite, Primavera P6), issue trackers (Jira, Linear), and occasional legacy vendor portals that lack APIs. Amber needs a clean, customer-selectable adapter layer that enforces evidence, authority, and reconciliation semantics rather than raw unguarded tool wrappers.

## Implementation plan

1. **Pluggable adapter contract (`base.py`):**
   - Define standard adapter interface carrying tenant/project scoping, encrypted credential lookup (E1), side-effect classification, idempotency/reconciliation hooks, and raw-source evidence capture.
2. **Construction system adapters (`construction.py`, Feature 59):**
   - Implement customer-selectable adapter modules and typed mapping contracts for Procore (submittals/RFIs/commitments), Autodesk ACC (submittals/issues), SAP/NetSuite (PO draft/issue/receipt), and Primavera P6 (activity dates/float).
   - Provide deterministic offline HTTP/fixture harnesses for every adapter so contracts, error handling, rate limits, and reconciliation paths are verified without live enterprise tenants.
3. **Jira and Linear workflow adapters (`trackers.py`, Feature 60):**
   - Implement scoped Jira and Linear adapters that create/update traceable tickets on durable job transitions (escalations, exceptions, capability gaps) without displacing the procurement system of record.
4. **Controlled browser-portal fallback (`portal_fallback.py`, Feature 61):**
   - Implement a strictly bounded portal automation harness for required vendor portals without APIs: explicit domain allowlist, logged-in session scope, screenshot/DOM evidence capture before any state-changing action, mandatory human approval before commit, and `UNKNOWN_OUTCOME` reconciliation on post-click timeout (never blind retry of a website click).

## Acceptance criteria

- Each adapter registers cleanly in the E3 registry, enforces E1 tenant/project scopes, and passes offline contract + fault-injection tests (429 rate limit, 503 outage, timeout -> `UNKNOWN_OUTCOME`, duplicate event).
- Jira/Linear adapter produces exactly one traceable ticket per durable transition key.
- Controlled portal fallback refuses unapproved domains, captures pre-commit evidence, blocks commit without an approval receipt, and never blindly retries an uncertain click.
- **Owner/Customer gate:** live tenant credentials for Procore/ACC/SAP/NetSuite/P6/Jira/Linear and live vendor portal testing.

## Verification command

```bash
uv run --all-packages python -m pytest evals/test_e9_enterprise_adapters.py -m "not live" -p no:cacheprovider
uv run --all-packages python scripts/lint_invariants.py
```
