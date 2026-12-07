# Connectors and Unrestricted mode — design contract (2026-12-07)

Branch: `feat/connectors-unrestricted`. This file is the shared contract between the backend and frontend work.
Field names here are binding; change them only by editing this file and telling every owner.

## Goals

1. **Connectors** (Settings → Connectors): one card per app (Gmail, Outlook / Microsoft 365, Slack, Jira, Linear,
   Custom MCP server). A **Connect** button opens a dialog. The user connects either with OAuth (when the operator set a
   client id for that app) or by pasting an access token / API key. The endpoint URL is prefilled and editable under
   "Advanced". After connecting, Tern checks the server and lists the tools it found. Cards show status, tool count, **Check again** and **Disconnect**.
2. **The agent uses connectors.** The Ask Tern assistant sees connected connectors and their tools. It can call **read**
   tools on its own (results go back to the model for a second pass). A **write** tool call becomes an action card that
   needs approval, unless Unrestricted mode is on.
3. **Unrestricted mode** (Settings → Unrestricted mode): a server-side workspace flag. When ON:
   - the assistant executes the actions it selects (approvals, start job, answers, connector writes) without staging or
     typed confirmation;
   - a background auto-resolver approves OPEN approval tickets of trigger types `IRREVERSIBLE_ACTION`,
     `EVIDENCE_CONFLICT`, `SCHEDULE_RISK`. It never answers `MISSING_DATA` tickets, which need a real value;
   - the assistant and the planner use the larger model (more API usage);
   - every automatic decision is attributed to `script:unrestricted-mode` with a comment naming who enabled it, so the
     audit trail separates it from human approvals;
   - the kill switch still works: cancelled jobs are never auto-approved.
   Turning it ON requires `acknowledge: true` in the request (the UI shows a confirmation dialog). Turning it OFF is
   immediate.

## Ownership (disjoint files)

| Owner | Files |
|---|---|
| Backend A: connectors | `apps/amberd/src/amberd/connectors.py` (new), the MCP section + MCP/connector routes of `apps/amberd/src/amberd/rest.py`, `apps/amberd/src/amberd/auth.py` (OAuth callback exemption only), `apps/amberd/src/amberd/cli.py` (wiring), `evals/test_connectors_api.py` (new) |
| Backend B: autonomy + assistant | `apps/amberd/src/amberd/autonomy.py` (new), `assistant_api.py`, `assistant_actions.py`, `assistant_providers.py`, `assistant_store.py`, `apps/amberd/src/amberd/server.py`, the single route block for `/assistant/autonomy` in `rest.py`, `evals/test_unrestricted_mode.py` (new) |
| Frontend | everything under `apps/mission_control/src/` |
| Mock servers | `scripts/mock_connector_mcp.py` (new) |

`rest.py` is shared: Backend B only adds its route lines and the `AssistantApi` wiring it needs. Use small `Edit`s and re-read the file
if an edit fails because the file changed.

## Backend A — `ConnectorService` (apps/amberd/src/amberd/connectors.py)

```python
CATALOG: tuple[dict, ...]   # see "Catalog entry" below; MCP_PRESETS in rest.py becomes a view of this

class ConnectorService:
    def __init__(self, *, identity_store=None, vault=None, local_dir: Path | None = None): ...
    # Persistence: identity_store.conn (existing workspace_mcp_connections table) when an identity store is present,
    # otherwise a local SQLite file <local_dir>/connectors.db with the same table. Secrets: Vault when (identity store,
    # vault, tenant) exist; otherwise sealed locally with Fernet, key in <local_dir>/connectors.key (mode 0600,
    # generated on first use). Credentials are never returned by any method or route.
    def catalog(self) -> list[dict]
    def list(self, project: str | None = None) -> list[dict]          # public connection dicts
    def get(self, connection_id: str) -> dict | None                   # public connection dict
    def connect(self, *, preset_id: str, url: str | None, credential: str | None, project: str, by: str) -> dict
    async def check(self, connection_id: str) -> dict                  # initialize + tools/list, stores tool schemas
    def disconnect(self, connection_id: str) -> bool                   # deletes row, revokes/destroys sealed secret
    async def agent_tools(self, project: str | None = None) -> list[dict]
        # CONNECTED connections only: [{connection_id, connector: preset_id, label, tool, description, read_only: bool,
        #   input_schema: dict}] (read_only = connectors.is_safe_read: server readOnlyHint is True AND the tool name is read-verb-led with no write verb; the raw hint is `server_read_only`, untrusted. Unknown -> False, i.e. write)
    async def call(self, connection_id: str, tool: str, arguments: dict, *, actor: str, auto: bool = False) -> dict
        # validates the tool exists on that connection and arguments against input_schema (jsonschema), then
        # RemoteMCPClient.call_tool. Returns {ok: bool, is_error: bool, text: str (<= 4000 chars), structured: dict|None,
        #   outcome_unknown: bool, connection_id, tool, called_at}. Never retries after send (RemoteMCPOutcomeUnknown ->
        #   ok False, outcome_unknown True). Raises ConnectorError(code, message) for unknown connection/tool/bad args.
    async def oauth_start(self, *, preset_id: str, project: str, redirect_uri: str) -> dict   # {url}; ConnectorError("OAUTH_NOT_CONFIGURED") if no client id env
    async def oauth_callback(self, *, state: str, code: str) -> dict                           # creates the connection, seals tokens, runs check
```

`Api.__init__` builds `self.connectors = ConnectorService(identity_store=..., vault=..., local_dir=<dir of the harness db or economics dir>)`
(cli.py passes the directory). `AssistantApi` reaches it as `self.api.connectors`.

### Catalog entry

```json
{ "preset_id": "gmail", "label": "Gmail", "category": "Email", "description": "Read and send work email.",
  "url": "https://gmailmcp.googleapis.com/mcp/v1", "auth": "oauth", "oauth_available": false,
  "credential_label": "Google OAuth access token", "credential_help": "…where to get one…",
  "capabilities": ["Search threads", "Read messages", "Send email"] }
```

Entries: `gmail`, `m365` (label "Outlook / Microsoft 365"), `slack`, `jira`, `linear`, `custom`.
`oauth_available` is true only when that app's client id env var is set:
`AMBER_OAUTH_<PRESET>_CLIENT_ID` / `AMBER_OAUTH_<PRESET>_CLIENT_SECRET` (for example `AMBER_OAUTH_GMAIL_CLIENT_ID`).

### Public connection dict (extends the existing shape; keep every existing field)

```json
{ "connection_id": "mcp_…", "project_id": "", "preset_id": "slack", "label": "Slack", "url": "http://127.0.0.1:9101/mcp",
  "credential_present": true, "status": "CHECKED", "stub": false,
  "health": {"state": "CONNECTED", "detail": "…", "checked_at": 1765000000.0},
  "toolsets": [{"name": "tools", "tools": ["list_channels", "post_message"], "scopes": []}],
  "tools": [{"name": "post_message", "description": "…", "read_only": false}],
  "connected_by": "…", "created_at": 1765000000.0 }
```

### Routes (all under `/api`)

| Method | Path | Body / result |
|---|---|---|
| GET | `/workspace/connectors` | `{catalog: [CatalogEntry], connections: [Connection]}` |
| GET | `/workspace/mcp/presets` | unchanged shape, derived from the catalog |
| GET | `/workspace/mcp/connections` | unchanged `{connections, stub}` |
| POST | `/workspace/mcp/connections` | `{preset_id, url?, credential?, connected_by?}` → 201 Connection. Now works with a credential and no identity store (local sealed store). The UI then calls check. |
| POST | `/workspace/mcp/connections/{id}/check` | → Connection |
| DELETE | `/workspace/mcp/connections/{id}` | → `{deleted: true, connection_id}` (404 if unknown) |
| GET | `/workspace/mcp/tools` | `{tools: [agent tool dicts]}` |
| POST | `/workspace/mcp/connections/{id}/call` | `{tool, arguments}` → call result. Write tools (read_only false) are refused with 403 `APPROVAL_REQUIRED` (enforced in `ConnectorService.call`, `allow_write`; unknown tools 404) unless Unrestricted mode is on (`await api.assistant.autonomy_enabled()`), so this route cannot bypass approvals. |
| POST | `/workspace/connectors/{preset_id}/oauth/start` | `{redirect_uri?}` → `{url}`; 409 `OAUTH_NOT_CONFIGURED` |
| GET | `/workspace/connectors/oauth/callback?state=&code=` | small HTML page: "Connected. You can close this window." plus `window.opener.postMessage({type:"tern-connector-connected"})`. Exempt from bearer auth (the single-use state is the credential). |

Errors use the existing `{"error": {"code", "message"}}` envelope.

## Backend B — autonomy + assistant

### Setting storage and API

Table `assistant_settings(tenant TEXT, key TEXT, value TEXT, updated_by TEXT, updated_at REAL, PRIMARY KEY(tenant,key))`
in the assistant store. Key `unrestricted` holds `"1"` or `"0"`. Tenant is `""` in local mode.

| Method | Path | Body / result |
|---|---|---|
| GET | `/api/assistant/autonomy` | `{unrestricted: bool, updated_by: str\|null, updated_at: float\|null, models: {standard: str\|null, unrestricted: str\|null}, provider: str\|null}` |
| PUT | `/api/assistant/autonomy` | `{unrestricted: bool, acknowledge?: bool, updated_by?: str}` → same shape. Enabling without `acknowledge: true` → 422 `ACKNOWLEDGE_REQUIRED`. Every change goes into the audit trail. |

`AssistantApi.autonomy_enabled() -> bool` (async) is the single source of truth, used by the connector call route.
`/api/assistant/brief` `status` gains `unrestricted: bool`. Every reply gains `unrestricted: bool`.

### Models

The standard model is unchanged. Unrestricted mode picks:
- codex provider: `AMBER_ASSISTANT_MODEL_UNRESTRICTED` (default: same as standard unless set);
- router/anthropic: `AMBER_ANTHROPIC_MODEL_UNRESTRICTED` (default `claude-opus-5-5`);
- router/openai: `AMBER_OPENAI_MODEL_UNRESTRICTED` (default `gpt-5.4`);
- planner (`server.py` router): the same env vars, through a wrapper that chooses per call from the flag; the budget guard
  still applies.

### Assistant: connector tools

- The snapshot gains `connectors: [{connection_id, connector, label, tools: [{tool, description, read_only, input_schema}]}]`
  (bounded: ≤ 40 tools, schemas truncated).
- `RESPONSE_SCHEMA` intents gain kind `connector_call` with `connection_id`, `tool`, `arguments_json` (a JSON string).
  The SYSTEM prompt explains: propose connector calls only from the supplied tools; read tools run immediately; write
  tools need approval unless unrestricted.
- Read calls (and, in unrestricted mode, write calls) run during the turn through `api.connectors.call`. Their results
  are fed back for at most 2 extra model passes. Then the reply is final.
- A write call outside unrestricted mode becomes a `ChatAction` with `kind: "connector_call"`, `money: true` (needs a
  typed/tapped confirm like other high-impact actions), `label` like "Post to Slack", `consequence` stating the tool and
  arguments, plus `connector`, `tool`, `arguments`. Stage shows a review of the exact call. Confirm executes it once and
  stores the receipt.
- Receipt for a connector call: `{kind: "connector_call", connection_id, connector, tool, ok, is_error, text,
  outcome_unknown, auto_approved: bool, called_at}`.

### Assistant: auto-execution

- In unrestricted mode, actions the model selects run in the same turn: money actions go `stage_action` then
  `execute_action(..., auto=True)`. `auto=True` bypasses the typed-confirm gate only when the flag is on, checked again
  inside the call. Receipts carry `auto_approved: true` and `resolved_by: "script:unrestricted-mode"`.
- Voice-mode turns follow the same rule when unrestricted is on (the user opted in for the workspace).

### Auto-resolver

A background task in `AssistantApi.lifespan()`, interval of about 2 s, only while the flag is on. It handles OPEN tickets with trigger types
`IRREVERSIBLE_ACTION`, `EVIDENCE_CONFLICT`, `SCHEDULE_RISK`. Jobs not `CANCELLED`, re-checked in the same transaction
(ticket_binding/checked_ticket). It approves with `resolved_by="script:unrestricted-mode"` and the comment
`"Approved automatically: Unrestricted mode (enabled by <user>)"`. When a ticket has options, it picks the recommended
option if one is marked, else the first. It never touches `MISSING_DATA`. Failures are logged and retried next tick, never raised.

## Frontend

- Settings sections: `connectors` (new, first, label "Connectors", icon `plug`), `connections` (relabel "Service health"),
  `autonomy` (new, label "Unrestricted mode", icon `bolt`), `voice`, `setup`. Default section is `connectors`. The
  duplicate MCP form in `Onboarding` is replaced by one line linking to Connectors.
- Connectors page: app cards (monogram tile in brand color, name, category, description, capability list, status pill).
  The card shows Connect, or Manage when connected. The dialog (`<dialog>`, StopDialog pattern) offers "Continue with
  <App>" (OAuth popup) when `oauth_available`, else a write-only token field with `credential_help`. "Advanced" holds
  the endpoint URL. Connect → `connectMcp` → `checkMcp` → shows discovered tools with Read / Write badges. Manage shows
  tools, Check again, Disconnect (with a confirm).
- Unrestricted mode page: a status row with a toggle switch. The explanation says the agent will not ask for approvals
  and will act on its own judgement, uses a larger model (show `models.standard` → `models.unrestricted`), and **this
  increases API usage**. What still needs a person: missing information. The kill switch still works. Enabling opens a
  confirmation dialog ("Turn on Unrestricted mode") with the warning, sending `acknowledge: true`. Amber/warm palette, not red.
- Global indicator: amber "Unrestricted" pill in the topbar when on (click → Settings → Unrestricted mode). The chat
  drawer header shows the same. Shared state via a small store hook so all three stay in sync.
- Chat: `ActionCard` renders `connector_call` actions and receipts. A done note "Approved automatically
  (Unrestricted mode)" appears when `receipt.auto_approved`.

## Enterprise (IdentityAuth) route policy

Tenant-scoped principals: GET autonomy = any member (READ); PUT autonomy = APPROVE_ACTION in at least one visible
project (approver, project manager, admin); GET connectors / mcp/tools = READ (project-filtered; tools need
X-Amber-Project); DELETE connection, OAuth start = ADMIN_CONNECTIONS; connection call = UPDATE_RECORD in the
connection's project (write tools still gated by Unrestricted mode). Only the exact `GET .../oauth/callback` skips auth.
