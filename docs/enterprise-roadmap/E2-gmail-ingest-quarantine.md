# E2: Gmail OAuth adapter, durable inbox sync, MIME ingestion, correlation, and quarantine

Wave: **A (Start immediately)**
Dependencies: **None**
Features covered: **16, 18, 19, 25** (closes **C-01**)

## Owned files

- `servers/mcp_gmail/` (new package: `pyproject.toml`, `src/mcp_gmail/__init__.py`, `oauth.py`, `sync.py`, `mime_parser.py`, `correlate.py`, `store.py`, `server.py`)
- `evals/test_e2_gmail_ingest.py` (new)

## Problem statement

Amber currently has no real Gmail adapter or durable inbox ingestion worker. Customers must manually inject sandbox events. We need an authenticated Gmail OAuth connection lifecycle, cursor-safe history synchronization, MIME/attachment normalization with raw-source preservation, reliable reply correlation, quarantine for ambiguous messages, and project/job communication history.

## Implementation plan

1. **OAuth 2.0 connection lifecycle (`oauth.py`):**
   - Support authorization URL generation, PKCE/state validation, token exchange, refresh, and revocation using least-privilege scopes (`gmail.readonly` first; `gmail.send` requested only when sending is enabled).
   - Store encrypted connection records keyed by `(tenant_id, project_id, mailbox_address)` with health status (`CONNECTED`, `TOKEN_REVOKED`, `SYNC_ERROR`, `PAUSED`).
2. **Initial + incremental history sync (`sync.py`, `store.py`):**
   - Implement initial thread/message sync followed by `history.list` incremental sync.
   - **Durability invariant:** persist normalized message + raw RFC822/payload blob and deduplicate by `(mailbox_id, provider_message_id)` BEFORE advancing `history_id`.
   - Handle `404` expired history cursor via controlled bounded resynchronization without duplicating already-ingested messages.
   - Support Pub/Sub push webhook as a wake-up trigger only (never treating push payload as evidence).
3. **MIME & attachment ingestion (`mime_parser.py`):**
   - Parse multipart text/plain, text/html (sanitized plain text + offsets), and PDF/XLSX/CSV/image attachments.
   - Store immutable raw source blobs with SHA-256 hashes and exact `EMAIL_SPAN` byte/character offsets so downstream citations point to the original message.
   - Separate untrusted email text from system/policy instructions (no prompt-injection surface).
4. **Correlation, early-reply buffering, and quarantine (`correlate.py`):**
   - Correlate by `In-Reply-To`, `References`, `threadId`, project/job correlation headers, and authorized vendor directory (not just a spoofable `From` header).
   - Buffer unmatched early replies durably; route unrelated or ambiguous messages to a `quarantine` queue with explicit reason codes (`UNKNOWN_SENDER`, `AMBIGUOUS_JOB`, `CROSS_PROJECT_MISMATCH`).
5. **Communication history MCP/API surface (`server.py`):**
   - Expose read-only MCP tools (`gmail_sync_status`, `gmail_list_messages`, `gmail_get_message`, `gmail_list_quarantine`, `gmail_assign_quarantine`, `gmail_project_history`) registered via `amber_connectors_sdk.tools.register_tool`.

## Acceptance criteria

- Against deterministic mock Gmail HTTP fixtures: duplicate delivery, cursor expiry, and restart mid-sync produce exactly one ingested message per `(mailbox_id, provider_message_id)`.
- Citations resolve back to raw message text and preserved attachments.
- Unrelated threads, spoofed senders, and ambiguous matches land in quarantine without mutating any job.
- Revoked token pauses only that mailbox connection and records a health alert.
- **Owner gate (separate from code completion):** live Google OAuth consent and two-dummy-Gmail live test run by the owner.

## Verification command

```bash
uv run --all-packages python -m pytest evals/test_e2_gmail_ingest.py -m "not live" -p no:cacheprovider
uv run --all-packages python scripts/lint_invariants.py
```
