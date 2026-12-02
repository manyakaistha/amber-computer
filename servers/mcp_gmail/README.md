# mcp-gmail (E2, issue #36)

Gmail OAuth adapter + durable history sync + MIME ingestion + correlation + quarantine. Read-only scope
(`gmail.readonly`) first; this package has no code path that sends, modifies or deletes mail.

| module | role |
|---|---|
| `oauth.py` | PKCE/state authorization URL, code exchange, refresh, revoke; Fernet-encrypted tokens; health states |
| `sync.py` | initial listing, `history.list` incremental sync, 404 bounded resync, push wake-up, early-reply buffer, quarantine resolution, event outbox |
| `mime_parser.py` | RFC822 -> sanitized text + attachments (sha256), `EMAIL_SPAN` citations verified against the raw blob |
| `correlate.py` | deterministic In-Reply-To / References / threadId / signed-header correlation; sender auth + vendor directory |
| `store.py` | SQLite (WAL); message + blob + disposition commit in one transaction before the cursor moves |
| `server.py` | six MCP tools via `register_tool` |
| `transport.py`, `mock_gmail.py` | injectable HTTP seam; deterministic in-process Gmail/OAuth peer for tests |
| `contract.py` | PROPOSED `tools.schema.json` additions (the six tools are not in the frozen registry yet) |

Not done here (owner gate): live Google consent, two real dummy mailboxes, Pub/Sub OIDC verification of the push
endpoint, `gmail.send`.

Tests: `uv run --all-packages python -m pytest evals/test_e2_gmail_ingest.py -m "not live" -p no:cacheprovider`
