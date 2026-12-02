# E5: Approved outbound Gmail, uncertain-send reconciliation, multi-turn mail, and Slack/Teams notifications

Wave: **B (Starts after E1 + E2 land)**
Dependencies: **E1** (actor authority & mandates), **E2** (Gmail OAuth & inbound correlation)
Features covered: **17, 20, 21, 22, 23, 24, 64** (closes **C-10**, **C-11**)

## Owned files

- `servers/mcp_gmail/src/mcp_gmail/sender.py` (new)
- `servers/mcp_gmail/src/mcp_gmail/reconcile.py` (new)
- `servers/mcp_outlook/` (new scaffold + contract interface for Outlook/M365, Feature 17)
- `servers/mcp_notifications/` (new Slack + Teams notification & approval-link adapter, Feature 24)
- `packages/amber_harness/src/amber_harness/outbound.py`
- `evals/test_e5_outbound_reconcile.py` (new)

## Problem statement

Sandbox mail supports lookup-by-key, but real providers like Gmail do not provide provider-side idempotency on `messages.send`. A network timeout or process crash after provider acceptance can leave an outbound action in an unknown state. We also need exact pre-approval email previews, multi-turn clarification/reminder/escalation threading, Slack/Teams notifications on durable state transitions, and an Outlook/M365 adapter interface ready to enable after Gmail is proven.

## Implementation plan

1. **Exact packet preview & approved sending (`sender.py`, `outbound.py`):**
   - Render immutable send packets (exact `To`, `Cc`, `Subject`, `Body`, attachment SHA-256 + filenames, correlation headers) and hash them into the approval receipt.
   - Validate actor authority + project mandate before provider call; write `PREPARED` local effect record before calling `users.messages.send`; store returned `provider_message_id` and `thread_id`.
2. **Explicit uncertain-send handling (`reconcile.py`):**
   - On timeout, transport error, or crash between `PREPARED` and commit, transition effect to `UNKNOWN_OUTCOME` and open an operator reconciliation item.
   - Never blindly resend on timeout. Never treat an empty Sent-folder search as proof of non-delivery; only positive provider evidence (matching Message-ID / correlation header in Sent) or explicit operator resolution closes `UNKNOWN_OUTCOME`.
3. **Multi-turn clarification, quote revisions, reminders, and escalation (`outbound.py`):**
   - Preserve `In-Reply-To` / `References` / `thread_id` across multi-turn clarifications, quote revisions, scheduled reminders, and escalations, requiring fresh approval whenever packet content changes.
4. **Slack and Teams notifications (`servers/mcp_notifications/`):**
   - Emit idempotent notifications on durable job transitions (approval needed, escalation, reconciliation required, job completed) with deep links to Mission Control approval/reconciliation views.
5. **Outlook/Microsoft 365 adapter scaffold (`servers/mcp_outlook/`):**
   - Implement Graph API OAuth/delta-sync/send adapter behind the same mail connector contract and offline fixture tests, explicitly marked as ready for live enablement after Gmail is proven.
6. **Provider fault test suite (`evals/test_e5_outbound_reconcile.py`):**
   - Test crash-after-provider-accept, HTTP 504 timeout, duplicate inbound webhook/sync events, partial batch send failure, token revocation mid-send, and reconciliation resolution.

## Acceptance criteria

- Every outbound email matches its approved rendered packet byte-for-byte; mutating recipient, body, or attachment invalidates the receipt.
- A simulated send timeout enters `UNKNOWN_OUTCOME` with `0` blind resends; positive Sent-folder evidence resolves it cleanly without sending a second message.
- Durable transitions emit exactly one Slack/Teams notification per transition key.
- All crash/timeout/duplicate/partial-completion fault scenarios pass against deterministic provider fixtures.
- **Owner gate:** live two-mailbox Gmail send, live Slack workspace test, and live Outlook M365 verification.

## Verification command

```bash
uv run --all-packages python -m pytest evals/test_e5_outbound_reconcile.py -m "not live" -p no:cacheprovider
uv run --all-packages python scripts/lint_invariants.py
```
