<p align="center">
  <img src="docs/readme/hero.jpg" alt="Tern: the crew Amber calls when the job takes weeks" width="100%">
</p>

<h1 align="center">Tern</h1>

<p align="center">
  <b>The crew Amber calls when the job takes weeks.</b><br>
  A durable MCP harness of AI agents. One plain-English goal in, a cited award packet and a draft PO out.<br>
  Every email and ERP write happens exactly once.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#four-promises-each-backed-by-a-test">Promises</a> ·
  <a href="#watch-check-decide">The app</a> ·
  <a href="#be-amber-call-tern-over-mcp">Call it over MCP</a> ·
  <a href="#the-receipts">Receipts</a> ·
  <a href="docs/deck/pitch/pitch.pdf">Pitch deck (PDF)</a>
</p>

<p align="center">
  <code>Kaya AI Grand Challenge · Track 01</code> &nbsp;
  <code>Python 3.12 or 3.13 · uv</code> &nbsp;
  <code>Node 20+</code> &nbsp;
  <code>MCP · Streamable HTTP</code> &nbsp;
  <code>SQLite WAL</code>
</p>

> [!NOTE]
> MCP-compatible, independent implementation. Not affiliated with or endorsed by Kaya or its Amber product. No Kaya API,
> SDK or credentials were used. All project data is synthetic. All vendors, people, projects, prices and quotes in this demo are fictional. Any resemblance to real companies is coincidental.

**Names used here:**
- **Amber** is the agent that delegates the work (in the Kaya setting, Kaya's agent).
- **Tern** is what this repo builds: the durable engine, its specialist crew, and the web app where people watch, check and decide.
- **Amber Computer** is the repository and the name of Tern's inbound MCP server (`amber-computer`, served by `amberd`).

---

## 01 · The problem

<img src="docs/deck/pitch/art/characters/amber-juggle.svg" alt="" width="120" align="right">

**One switchgear package. Months of mess.** A 480V low-voltage switchgear package (UL 1558, spec 26 23 00) for a data
center phase has to be ordered by **2027-03-15**, within **$1.45M**, on site by **2027-12-01**.

| | | |
|---|---|---|
| **4 vendors** | **Weeks of waiting** | RFQs, reminders, late replies, a revised quote mid-flight. An unsolicited fifth vendor (V-X) writes in and is never contacted. |
| **$54,000** | **Evidence hides in the details** | One vendor's printed total is off by $54,000. Another offers 65 kA where the spec requires 100 kA. |
| **0 undo** | **Some mistakes can't be undone** | An agent that keeps state in memory re-sends RFQs after a crash or commits a duplicate PO. |

The work spans email, scanned and native PDFs, spreadsheets, an ERP and a P6 schedule. It runs for weeks. A chat agent
that forgets on restart is the wrong tool.

## 02 · Amber delegates. Tern does the weeks.

<img src="docs/deck/pitch/art/characters/amber-talk.svg" alt="" width="120" align="right">

Amber sends one sentence over MCP:

> *"Get the 480V main switchgear package for Project Alpha ordered by 2027-03-15, within $1.45M … level the bids, check
> the spec, forecast delivery risk … and prepare the award packet and a draft PO."*

Tern turns it into a durable plan. It waits, reminds, re-plans when a revised quote lands, and comes back with a cited
packet. The web app is optional: Amber can drive everything through the **9 inbound MCP tools**.

| Tool | What Amber uses it for |
|---|---|
| `create_procurement_job` | Hand over a goal. Tern plans it and opens an approval ticket. |
| `get_job_state` | Status, open tickets (with their decision nonces), cost, summary. |
| `submit_external_event` | Feed in outside events, such as a vendor reply. Deduplicated by key. |
| `resolve_hitl_approval` | Approve, reject or edit a ticket. A stale nonce is refused. |
| `steer_job` | Change a constraint (for example the need date), with a dry-run preview. |
| `get_verified_report` | Bid tab, compliance matrix, risk register, award packet or status report. |
| `replay_audit_trace` | Paged events, and the state as of any sequence number. |
| `cancel_job` | Stop a job. Nothing further runs or gets sent. |
| `list_capabilities` | Servers, tools, health and contract hashes. |

## How it works

**One goal in. A cited packet out.**

```mermaid
flowchart LR
    A["Amber<br/>(any MCP client)"] -- "MCP + bearer token" --> D["amberd :8700<br/>amber-computer MCP<br/>REST + SSE"]
    D --> E["Durable engine<br/>event log · ledger · invalidator<br/>SQLite WAL"]
    E -- "MCP" --> S["Specialist crew<br/>doc parser · bid leveler<br/>spec compliance · schedule risk"]
    E -- "MCP, once, with a receipt" --> C["Connectors<br/>email · ERP · vault<br/>schedule · vendor intel"]
    E --> H{{"A person approves<br/>irreversible steps"}}
    D --> T["Tern web app :5173<br/>watch · check · decide · stop"]
    H --> T
```

| | Step | What happens |
|---|---|---|
| 01 | **Goal** | Plain English over MCP. Both official goal sentences plan; missing fields open per-field tickets; an unfamiliar goal with no template goes to the adaptive planner by default when a planner model is configured, or opens a typed capability-gap ticket ([`docs/production/UNFAMILIAR_GOALS.md`](docs/production/UNFAMILIAR_GOALS.md)). |
| 02 | **Plan** | A YAML template compiles into a durable DAG of typed steps. A person approves the plan before anything leaves the building. |
| 03 | **Specialist crew** | Four specialist MCP servers parse documents (with OCR), level bids, check compliance against the spec, and forecast delivery. |
| 04 | **Ledger + you** | Every external effect goes through an idempotency ledger, sent once, and only with a single-use receipt from an approved ticket. |
| 05 | **Packet** | A cited award packet and a DRAFT purchase order. Tern never issues a PO; a person does. |

When **Revision B lands mid-flight**, Tern re-runs only what the revision touches. In the oracle test (T-03), that is 8
steps re-run, 3 satisfied, 3 pending and 20 untouched, exactly the expected set. The approval shown before the revision
is refused (`STALE_NONCE`).

<details>
<summary><b>Architecture in one paragraph</b></summary>

`amberd` is one process. It owns a single-writer SQLite database in WAL mode and serves the inbound MCP server plus a
REST and SSE API for the web app. Specialists and connectors are separate MCP servers over Streamable HTTP; specialists
are stateless and each connector owns its own database file. The engine pins each server's tool contract on connect,
and a tampered schema parks the work and opens a blocking ticket. Three mechanisms carry the guarantees: the event log
(replay after a crash), the idempotency ledger (no duplicate effects) and the invalidator (selective re-run). Full
write-up: [`docs/architecture.md`](docs/architecture.md).

</details>

## Four promises, each backed by a test

<table>
<tr>
<td width="50%" valign="top" align="center">
<img src="docs/deck/pitch/art/characters/owl-ledger.svg" alt="" width="96"><br>
<b>Sends once</b><br><code>1 send / vendor</code>
<p align="left">Every email, ERP and vault write passes an idempotency ledger. Verified under a real <code>kill -9</code> mid-send, 10 of 10 runs.</p>
<code>evals/test_t01_kill9_resume.py</code>
</td>
<td width="50%" valign="top" align="center">
<img src="docs/deck/pitch/art/characters/crew-checkers.svg" alt="" width="96"><br>
<b>Always cited</b><br><code>file · page · box</code>
<p align="left">Click any figure to open the source PDF at that page with the box drawn on it. Totals and dates run in Python, never in a model.</p>
<code>evals/test_t04_docs_anchors.py</code>
</td>
</tr>
<tr>
<td width="50%" valign="top" align="center">
<img src="docs/deck/pitch/art/characters/pm-approve.svg" alt="" width="96"><br>
<b>You approve</b><br><code>DRAFT PO</code>
<p align="left">An approval covers only the packet it showed; an old one is refused. The unsolicited vendor is never mailed. Tern drafts the PO; a person issues it.</p>
<code>evals/test_r1_dispatch_gate.py</code>
</td>
<td width="50%" valign="top" align="center">
<img src="docs/deck/pitch/art/characters/prop-stop-button.svg" alt="" width="96"><br>
<b>One-click stop</b><br><code>0 sends after</code>
<p align="left">Stop cancels the running agent and its tool calls at once. Nothing is sent after it, and Amber is told over MCP: <code>CANCELLED</code>, <code>KILLED_BY_USER</code>.</p>
<code>evals/test_kaya_kill.py</code>
</td>
</tr>
</table>

## Watch, check, decide

The Tern web app (`apps/mission_control`, formerly "Mission Control") is where people follow the work. It is optional:
Amber can do everything over MCP.

<p align="center">
  <img src="docs/readme/tern-decide.jpg" alt="Tern Decisions tab: the purchase order draft for Tarnhollow Power Systems at $1,294,350, compared with the other quotes, with cited evidence excerpts" width="100%">
</p>
<p align="center"><em><b>Decide.</b> The award draft, every bid compared, every figure cited: $10,650 below the next eligible quote, $131,650 under the cap.</em></p>

<table>
<tr>
<td width="50%"><img src="docs/readme/tern-activity.jpg" alt="Activity page: what Tern is doing right now, with a Stop button"><br><em><b>Watch.</b> Activity shows the live step, everything done so far, and a Stop button on every running job.</em></td>
<td width="50%"><img src="docs/readme/tern-workflow.jpg" alt="Workflow tab: the live plan grouped into Prepare, Gather quotes, Compare bids, Decide and act"><br><em><b>Plan.</b> The live workflow: 43 steps in four phases, with the dependency graph one click away.</em></td>
</tr>
<tr>
<td width="50%"><img src="docs/readme/tern-evidence.jpg" alt="Evidence tab: job documents with download links"><br><em><b>Check.</b> Every document the job used, with the PDF viewer and its highlighted boxes.</em></td>
<td width="50%"><img src="docs/readme/tern-voice.jpg" alt="Ask Tern chat answering about pending reviews, with the voice composer"><br><em><b>Ask.</b> Ask Tern in plain English, typed or spoken. It answers from the job's facts and can read the answer aloud.</em></td>
</tr>
</table>

| Page | What it is for |
|---|---|
| **Ask Tern** | Chat and voice about your jobs ("Brief me", "Why did the recommendation change?"). Grounded in the current job state. Needs a chat model: connect one in **Settings → Model connections** (see [Talk to Tern](#optional-talk-to-tern)). |
| **Inbox** | Everything waiting on a person: plan, RFQ, reminder and award approvals, and escalations. Each shows the exact packet you approve. |
| **Jobs** | Each job with tabs **Overview**, **Workflow**, **Evidence**, **Decisions**, and **Story**. The **Story** tab shows the simulated-day timeline and exports a self-contained offline HTML page (`scripts/export_story.py`). The `···` menu adds the execution plan, activity timeline, action history (the ledger), costs and usage, evidence search, and completion and export. |
| **Activity** | What Tern is doing right now, and the history. Stop any job; the chat confirms "Okay, this was killed by the user." |
| **Settings** | Connections, **Usage & spend** (tokens and cost by provider and model, cache savings, 1-hour cache writes, and editable prices with automatic LiteLLM list prices; `/v1/usage` also breaks down by job), **Model connections** (the model chat uses), connectors, autonomy, voice and talkback (engine, mute), workspace setup. |
| **Demo panel** | In the demo only, from the **Sandbox demo** button (bottom right): Add Revision B, Simulate crash (a real `kill -9`), Resume. |

---

## Quick start

Tested on macOS (Apple silicon). The same commands work on Linux and Windows. Windows has no `make`; every `make`
target has a `uv` equivalent shown below.

### 1. Install the prerequisites

| Tool | Why | macOS | Debian / Ubuntu | Windows |
|---|---|---|---|---|
| [uv](https://docs.astral.sh/uv/) | Python environments (it fetches Python 3.13 for you) | `brew install uv` | `curl -LsSf https://astral.sh/uv/install.sh \| sh` | `winget install astral-sh.uv` |
| Node 20+ and npm | The Tern web app | `brew install node` | [nodejs.org](https://nodejs.org) or `nvm` | `winget install OpenJS.NodeJS.LTS` |
| Tesseract | OCR for the one scanned vendor quote | `brew install tesseract` | `sudo apt-get install tesseract-ocr` | `winget install UB-Mannheim.TesseractOCR`, then add `C:\Program Files\Tesseract-OCR` to `PATH` |
| git | Clone the repo | preinstalled | `sudo apt-get install git` | `winget install Git.Git` |

Check with `uv --version`, `node --version`, `tesseract --version`. Without Tesseract the scanned quote yields no text
and that vendor's quote fails with `OCR_UNAVAILABLE`.

### 2. Clone and install

```bash
git clone https://github.com/manyakaistha/amber-computer.git
cd amber-computer
uv sync --all-packages          # = make sync. Python deps for every workspace member, in .venv
```

The demo runs `npm ci` for the web app on first use. No API keys are needed.

### 3. Run the demo

```bash
uv run --all-packages python scripts/demo.py --fresh --token demo-token
# same thing where make exists: make demo ARGS="--fresh --token demo-token"
```

In roughly 70 s (one recorded run of 72.5 s, `scripts/demo.py --fresh --no-hold --ui none`, see `PROGRESS.md` issue #16; no other timing is recorded) it starts 9 MCP servers, `amberd` and the web app, then drives
two real jobs:

```text
amberd up at http://127.0.0.1:8700
job #1 job_…: plan approved, RFQs sent, vendor responses in
job #1: Rev B landed, recommendation flipped, award ticket OPEN for the presenter
job #2 job_…: late-submittal chase SUCCEEDED

Tern web app:    http://127.0.0.1:5173
amberd:          http://127.0.0.1:8700   (REST http://127.0.0.1:8700/api/jobs)
demo control:    http://127.0.0.1:8710/demo/status
Ctrl+C to stop.
```

Open **http://127.0.0.1:5173**. It stays up until Ctrl+C, which stops every child process. State lives in `var/demo`.

### 4. Things to try

1. **Inbox**: open "Approve V-B Rev B". You see the vendor price ($1,294,350), the owner's costs ($24,000) and the
   comparison total ($1,318,350), each cited. Approve it, and Tern drafts the PO.
2. **Jobs → Evidence / Decisions**: click a figure to open the vendor PDF at the highlighted box.
3. **Sandbox demo → Simulate crash**, then **Resume**: a real `kill -9` of `amberd`. The job picks up where it was, and
   the ledger shows each RFQ sent once.
4. **Activity → Stop** on a running job: it stops at once, and Amber sees `CANCELLED` / `KILLED_BY_USER`.
5. Run `uv run --all-packages python scripts/demo.py --fresh --manual-rev-b` and click **Sandbox demo → Add Revision B**
   yourself to watch the recommendation flip from Cobalt (Revision A) to Tarnhollow (Revision B).

| Flag (`scripts/demo.py`) | Effect |
|---|---|
| `--fresh` | Wipe the data dir first (required when it is not empty). |
| `--dir PATH` | Data dir for the database, blobs and logs (default `var/demo`). |
| `--token T` | Bearer token (default `$AMBER_TOKEN`, else random; the log prints it masked). |
| `--manual-rev-b` | Stop before Rev B; add it yourself with **Sandbox demo → Add Revision B**. |
| `--finish` | Also approve the Rev B award ticket. |
| `--ui dev\|preview\|none` | Vite dev server (default), `vite build` + preview, or no UI. |
| `--live` | Pass `AMBER_*` and provider keys through (default is deterministic replay). |
| `--amberd-port N`, `--demo-port N`, `--ui-port N` | Override 8700, 8710, 5173. |
| `--no-hold` | Tear down right after the scripted run. |

Demo control (bearer token required): `GET /demo/status`, `POST /demo/inject-rev-b | crash | resume | advance`
(`{"days": N}` moves the simulated clock), `GET /demo/proof.md?job=<id>` (proof export; also
`scripts/proof_export.py`).

### Be Amber: call Tern over MCP

With the demo running, play the caller from a second terminal:

```bash
uv run --all-packages python scripts/amber_client.py --token demo-token
```

```text
amber-computer MCP at http://127.0.0.1:8700/mcp: 9 tools
  cancel_job, create_procurement_job, get_job_state, get_verified_report, list_capabilities, ...
job templates: amend_po, chase_late_submittals, procure_package
job job_…  WAITING_HUMAN  Procure the Alpha 480V main switchgear package
job job_…  SUCCEEDED      Chase every submittal more than a week late
```

Add `--job <job_id> --report award_packet` to read the job state (including the open "Approve V-B Rev B" ticket and its
nonce) and the cited award packet. Any MCP client works the same way. Point it at `http://127.0.0.1:8700/mcp` with the
header `Authorization: Bearer <token>` (and optionally `amber-mcp-protocol: amber.mcp.v1`). The versioning, discovery
and auth rules are in [`docs/mcp_interoperability.md`](docs/mcp_interoperability.md).

### Optional: Talk to Tern

Ask Tern (chat), voice input and talkback are off unless you configure them. Everything else works without them.

**Model connections (no restart, no environment variables).** Open **Settings → Model connections**
(`?view=settings&section=models`). Each card has a model choice, **Test connection** (one tiny call: ok or the error,
latency, token usage, and the CLI login status, never the token itself) and **Use for chat**. The choice is stored in
the workspace database, audited, and applies to the next chat message. A saved choice wins over the environment
variables below; with nothing saved, the environment still works. Only an administrator can change it. Chat replies
record their tokens, so they appear on **Settings → Usage & spend** in the whole-workspace view (local mode or the
static token). Chat belongs to no job, so project- and tenant-scoped usage views do not include it yet.

| Connection | Needs | Models | Usage basis |
|---|---|---|---|
| Claude CLI (subscription) | The `claude` CLI installed on the server and logged in (`claude auth status`). Runs isolated: no tools, no MCP servers, no user settings, empty working directory, API-key variables removed. | `claude-sonnet-5-5` (default), `claude-opus-5-5`, `claude-haiku-5-5` | imputed (subscription, priced at list rates) |
| Claude API key | An Anthropic API key pasted on the card. It is stored in a `0600` file next to the database, never in the database, logs or API responses (the page shows only `••••last4`); replace or remove it there. | `claude-sonnet-5-5` (default), `claude-opus-5-5`, `claude-haiku-5-5` | billed |
| Codex CLI (subscription) | The `codex` CLI installed on the server and logged in (`codex login status`). | The configured Codex chat models (default `gpt-6.1-terra`; Sol is `gpt-6.1-sol`) | imputed (subscription, priced at list rates) |

The same can be set with environment variables when the daemon starts:

| Feature | Setting | Needs |
|---|---|---|
| Chat, local subscription | `AMBER_ASSISTANT_PROVIDER=codex` | The `codex` CLI installed and logged in (`codex login status`). Works with the default replay demo. |
| Chat, API key | `AMBER_ASSISTANT_PROVIDER=router` with `AMBER_LLM_PROVIDERS=anthropic` + `ANTHROPIC_API_KEY`, or `openai` + `OPENAI_API_KEY` | Run the demo with `--live` so the keys pass through. |
| Voice input, local | `AMBER_TRANSCRIPTION_PROVIDER=local` | `uv sync --all-packages --extra voice` (faster-whisper; the model downloads on first use). |
| Voice input, hosted | `AMBER_TRANSCRIPTION_PROVIDER=groq` or `xai` | `GROQ_API_KEY` or `XAI_API_KEY`. |
| Talkback (spoken replies) | automatic | ElevenLabs if `ELEVENLABS_API_KEY` is set, else macOS `say`, else the browser's voice. |

```bash
AMBER_ASSISTANT_PROVIDER=codex AMBER_TRANSCRIPTION_PROVIDER=local \
  uv run --all-packages --extra voice python scripts/demo.py --fresh --token demo-token
```

A spoken "confirm" never approves spend; Tern asks for a typed or tapped confirmation. Details:
[`docs/operations.md`](docs/operations.md) §7 and
[`docs/design/independent-workspace/CHAT-AND-VOICE.md`](docs/design/independent-workspace/CHAT-AND-VOICE.md).

### Verify

```bash
# all non-live tests (= make test)
uv run --all-packages python -m pytest -m "not live" -p no:cacheprovider -q
# runtime code never reads the oracle (= make lint)
uv run --all-packages python scripts/lint_invariants.py
# contracts and generated models agree: no output from git status means no drift (= make codegen)
uv run --all-packages python scripts/codegen.py && git status --short
# POSIX only: fresh venvs plus the full gate
make verify
```

Last recorded full non-live run: **1058 passed, 8 deselected in 425 s (`uv run --all-packages python -m pytest -m "not live" -p no:cacheprovider -q`, one run on 2026-12-08, Mac mini, macOS)**, prior to later 2026-12-08 additions (see [`docs/production/IMPLEMENTATION.md`](docs/production/IMPLEMENTATION.md) for subsequent targeted runs). The 8 deselected are `live` tests that spend real model credit; run them by hand with `-m live`.

---

## The receipts

Every number below runs against one synthetic fixture (`fixtures/scenario_alpha.json`) and its oracle
(`fixtures/ground_truth.json`). These are single-fixture oracle checks, not a variant-suite accuracy report.

| | Claim | Proof |
|---|---|---|
| **$54,000** | V-A's printed-total arithmetic error is caught and flagged. | `evals/test_t05_leveling_oracle.py` |
| **$1** | Leveled totals exact to the dollar for all three bids: V-A $1,304,700; V-B Rev B $1,318,350; V-C $1,329,000. | `evals/test_t05_leveling_oracle.py` |
| **65 kA** | V-B offers 65 kA against 100 kA required (R-02): a critical finding with both citations, the spec clause and the vendor data sheet. | `evals/test_t06_compliance_oracle.py` |
| **1 send** | One email per vendor after a real `kill -9` mid-send, 10 of 10 runs. | `evals/test_t01_kill9_resume.py` |
| **8 / 20** | Revision B re-runs 8 steps and leaves 20 untouched, equal to the oracle; a stale approval returns `STALE_NONCE`. | `evals/test_t03_rev_b_invalidation.py` |
| **3 figures** | The award ticket shows vendor price $1,294,350, owner's costs $24,000, leveled total $1,318,350. The DRAFT PO carries the vendor price. | `evals/test_r1_dates_award.py`, `evals/test_r1_dispatch_gate.py` |
| **0 rows** | An ungated plan sends 0 mail and writes 0 ledger rows: every effect needs a single-use receipt from an approved ticket bound to the rendered packet. | `evals/test_r1_dispatch_gate.py` |
| **Days** | On a simulated clock: day 0 RFQs, day 3 exactly one approved reminder, day 5 exactly one escalation, a late Rev B, an ERP outage, `kill -9`, restart. Ends `SUCCEEDED` / `COMPLETED_WITH_HANDOFF` with 1 PO and 0 repeated sends. | `evals/test_r1_days_scenario.py` |
| **9 / 5 / 0** | Job #2, the late-submittal chase: 9 late items, 5 emails, 0 duplicates. | `evals/test_job2_late_submittals_e2e.py` |
| **0 calls** | The default run makes 0 paid model calls. Arithmetic, dates, percentiles and citation checks are Python. | `scripts/demo.py` (replay mode) |

Before the award, specialist concerns reach a person as escalation tickets. Rev A opens three: the V-A $54,000
discrepancy, V-B's critical non-compliance and V-B's evidence conflict. Rev B re-opens the V-A discrepancy. The demo
acknowledges these as `script:alpha-reviewer`, a scripted identity, never presented as a person.

<details>
<summary><b>Honest scope: what this does not claim</b></summary>

- **Bounded planning, not "any job".** Shipped workflows come from YAML templates, and the demo seeds `goal_overrides`. A goal with no template goes to the adaptive planner by default when `AMBER_LLM_PROVIDERS` is set ([`docs/production/UNFAMILIAR_GOALS.md`](docs/production/UNFAMILIAR_GOALS.md)). Deterministic checks bound the plan (up to 60 nodes, fan-out 8, 5 loop iterations, 90-day waits, and 8 plan revisions per job). Without a planner model, or if a plan fails validation or replay lookup, it opens a typed `CAPABILITY_GAP` or `MISSING_INFO` ticket and sends nothing.
- **Live model cost.** Replay runs make 0 model calls. Live model runs use subscription CLIs (`scripts/live_model_runs.py`); see [`docs/production/LIVE_RUNS.md`](docs/production/LIVE_RUNS.md). Planner calls pass through `budget_guard.GuardedLLM` against the job cap (`$5` in `config/policy.yaml`), project budget, and pricing table.
- **The default demo shows no reminder.** Every Alpha quote arrives before the deadline. `POST /demo/advance` moves the clock and the proof export shows it; the reminder and escalation are proven by the days scenario test and `scripts/reliability_demo.py`.
- **Lead times are synthetic.** Fixture lead times (28 to 38 weeks after approved submittals) are synthetic. Our planning band of roughly 30 to 80 weeks for UL 1558 low-voltage switchgear is an assumption, not a cited public statistic.
- **Connectors and live mail.** Gmail, Outlook, Slack, Jira, Linear, Procore and SAP connectors are verified only against local mock servers and sandbox systems of record. `servers/mcp_email` supports implicit-TLS IMAP/SMTP (`--account-file`, ports 993 and 465), verified in dry run against a local TLS simulator (`scripts/verify_live_mail.py --dry-run`, [`docs/production/LIVE_MAIL.md`](docs/production/LIVE_MAIL.md)). Live Gmail passed 14/14 checks once in single-mailbox mode on 2026-12-08, including a crash after send with no resend (`docs/production/LIVE_MAIL.md`); the two-mailbox mode and other providers are NOT VERIFIED live. No production Procore or SAP adapter exists.
- **No variant-suite accuracy numbers.** The blueprint plans 30 generated variants; they do not exist yet.
- **Standalone `amberd serve` is not a full agent.** See [Reference](#reference).

</details>

---

## Repository map

| Path | What |
|---|---|
| [`apps/amberd`](apps/amberd) | `amberd`: the inbound `amber-computer` MCP server, REST/SSE API, chat, voice and talkback endpoints, the CLI |
| [`apps/mission_control`](apps/mission_control) | The Tern web app (React + Vite) |
| [`packages/amber_harness`](packages/amber_harness) | The durable engine: SQLite WAL store, scheduler, idempotency ledger, invalidation, approvals, telemetry |
| [`packages/amber_schemas`](packages/amber_schemas) | Frozen contracts (`contracts/`), generated Pydantic models, boundary validator |
| [`packages/amber_connectors_sdk`](packages/amber_connectors_sdk) | Connector protocols, sandbox systems of record, MCP tool registration, remote MCP client |
| [`servers/`](servers) | Specialist and connector MCP servers ([table](servers/README.md)) |
| [`fixtures/`](fixtures) | `scenario_alpha.json` (the synthetic world) and `ground_truth.json` (the oracle; evals only) |
| [`evals/`](evals), [`tests/`](tests) | Behavioural evals (chaos, invalidation, end-to-end MCP) and unit/contract tests |
| [`scripts/`](scripts) | `demo.py`, `amber_client.py`, `proof_export.py`, codegen, lint, ops (backup, restore, retention, migrations) |
| [`config/`](config) | Server endpoints, pricing, policy, workflow templates |
| [`docs/`](docs) | [Architecture](docs/architecture.md), [operations](docs/operations.md), [MCP interop](docs/mcp_interoperability.md), [demo script](docs/demo_script.md), [pitch deck](docs/deck/pitch) |
| [`kaya-track01-blueprint/`](kaya-track01-blueprint) | The original implementation blueprint (frozen reference, never edited) |
| [`PROGRESS.md`](PROGRESS.md), [`decisions.tsv`](decisions.tsv) | Build log and decision log |

Runtime code never reads the ground-truth oracle; `scripts/lint_invariants.py` enforces it.

## Reference

<details>
<summary><b>Environment variables</b></summary>

Copy `.env.example` to `.env` (git-ignored). The default demo needs none of them.

| Variable | Used by | Needed? |
|---|---|---|
| `AMBER_TOKEN` | amberd bearer auth; the demo passes it on | optional (unset = random token in the demo; local open mode for bare `amberd serve`, with a warning) |
| `AMBER_ASSISTANT_PROVIDER`, `AMBER_ASSISTANT_MODEL` | Ask Tern chat: `codex` or `router` | optional |
| `AMBER_TRANSCRIPTION_PROVIDER`, `AMBER_WHISPER_MODEL`, `XAI_API_KEY` | voice input: `local`, `groq` or `xai` | optional |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `AMBER_TTS_SAY_VOICE`, `AMBER_KOKORO_*` | talkback engines | optional |
| `ANTHROPIC_API_KEY` | specialist Claude extractor (`servers/specialist_common/.../llm.py`) | live runs only |
| `OPENAI_API_KEY`, `AMBER_OPENAI_BASE_URL`, `AMBER_OPENAI_MODEL` | harness OpenAI-compatible LLM (`packages/amber_harness/src/amber_harness/llm.py`) | live runs only |
| `GROQ_API_KEY`, `AMBER_<PROVIDER>_BASE_URL`, `AMBER_LLM_MODEL` | specialist OpenAI-compatible provider | test-only, optional |
| `AMBER_LLM_PROVIDERS`, `AMBER_ANTHROPIC_MODEL` | provider list; Claude model id | optional |
| `AMBER_QUOTE_EXTRACTOR`, `AMBER_SPEC_EXTRACTOR`, `AMBER_PARAM_MAPPER` | opt in to LLM extractors (`claude`, `openai`, `groq`, or local-only `claude_code`, `codex_cli`) | optional |
| `AMBER_CODEX_HOME`, `AMBER_CLAUDE_MODEL`, `AMBER_CODEX_MODEL`, `AMBER_CLI_LLM_CONCURRENCY`, `AMBER_CLI_LLM_TIMEOUT_S` | subscription CLI providers (below) | optional |
| `AMBER_LLM_RECORD`, `AMBER_LLM_REPLAY_DIR` | record/replay LLM responses (default dir `var/llm_replay`) | optional |
| `AMBER_ADAPTIVE_PLANNER`, `AMBER_CATALOG_PLANNER` | goals with no template go to the adaptive planner by default when `AMBER_LLM_PROVIDERS` is set (`0` opts out; `AMBER_CATALOG_PLANNER=1` selects the catalog planner) | optional |
| `AMBER_AUTO_PRICES` | set `0` to disable daily cached LiteLLM list-price loading in `amberd` | optional |
| `AMBER_MCP_ALLOWED_HOSTS` | comma-separated hostname allowlist required in production for remote MCP connections, checks, and calls | production |
| `AMBER_RECEIPT_TTL_HOURS` | lifetime of an approval's dispatch receipt on the engine clock (default `24`). An expired receipt re-opens a fresh approval; it never skips the send | optional |
| `AMBER_BLOB_DIR`, `AMBER_CONFIG_DIR`, `AMBER_FIXTURE` | blob root (`var/blobs`), config dir, scenario fixture | optional |
| `AMBER_MAIL_DB`, `AMBER_ERP_DB`, `AMBER_VAULT_DB`, `AMBER_SCHEDULE_DB` | connector SQLite files | optional |
| `AMBER_IDENTITY_DB`, `AMBER_OPS_KEY` | enterprise identity store; ops signing key | optional |
| `AMBER_EMAIL_CHAOS_FILE`, `AMBER_CHAOS_KILL`, `AMBER_E2E_LIVE`, `AMBER_REPO_ROOT` | chaos and eval harnesses | tests only |
| `VITE_AMBERD_URL`, `VITE_DEMO_URL` | web app build-time URLs (see `apps/mission_control/.env.example`) | optional |

</details>

<details id="models-and-cost-per-run">
<summary><b>Models and cost per run</b></summary>

- **Default (deterministic replay): $0.00, 0 paid model calls.** Totals, dates, percentiles, the exclusion sweep and
  citation checks are Python. Extractors are deterministic unless you opt in with `AMBER_*_EXTRACTOR`. `--live` only
  passes env through. Command: `scripts/demo.py` (replay mode).
- **Blueprint estimator (not a live measurement): ESTIMATE about $1.09 per flagship run.** Produced by
  `python3 kaya-track01-blueprint/tools/estimate_cost.py` (re-run 2026-12-08) at earlier list prices. The estimator routes Sonnet 5.5 to extraction, compliance and drafts, Haiku 5.5 to tickets and entity leftovers, and Opus 5.5 to the recommendation memo and award packet. That routing is the blueprint's plan; the code does not route that way today.
- **Usage & spend and pricing sources:** `config/pricing.yaml` (`pricing_version: vendor-2026-12-08`) stores vendor-verified Standard tier list prices for 11 OpenAI and Anthropic models, including 1-hour cache-write rates (`cache_write_1h`) for Anthropic models ([`docs/production/PRICING_SOURCES.md`](docs/production/PRICING_SOURCES.md)). `amberd` loads daily cached LiteLLM list prices automatically (`AMBER_AUTO_PRICES=0` disables; `scripts/sync_prices.py` syncs `config/pricing.yaml`), and admins can override prices in **Settings → Usage & spend** (`PUT /v1/usage/prices`). The Usage page shows tokens and cost by provider and model (and `/v1/usage` returns `by_job`), cache savings, cache-hit rate, and flags unpriced usage instead of showing `$0` ([`docs/production/USAGE_API.md`](docs/production/USAGE_API.md)).

### Live model cost

Live model cost table: see docs/production/LIVE_RUNS.md

| Role | Model id | Where configured | Cost basis (`config/pricing.yaml`, [`PRICING_SOURCES.md`](docs/production/PRICING_SOURCES.md)) |
|---|---|---|---|
| Specialist LLM router (opt-in extractors, planner) | `claude-sonnet-5-5` | `servers/specialist_common/src/amber_specialist_common/llm.py` `MODEL` | List $2.00 in / $0.10 cache read / $2.50 (5m) or $4.00 (1h) cache write / $10.00 out per MTok |
| Ask Tern, Codex CLI provider (default) | `gpt-6.1-terra` | `apps/amberd/src/amberd/assistant_providers.py` `MODEL`; env `AMBER_ASSISTANT_MODEL` | List $1.00 in / $0.05 cache read / $1.25 cache write / $5.00 out per MTok (subscription CLI; imputed) |
| Ask Tern, OpenAI provider (standard) | `gpt-5.4-mini` | env `AMBER_OPENAI_MODEL` | List $0.75 in / $0.075 cache read / $4.50 out per MTok (no separate cache-write fee) |
| Ask Tern, Anthropic provider (standard) | `claude-sonnet-5-5` (router model) | env `AMBER_ANTHROPIC_MODEL` | As above |
| Ask Tern, Unrestricted mode, Anthropic | `claude-opus-5-5` | `UNRESTRICTED_DEFAULTS`; env `AMBER_ANTHROPIC_MODEL_UNRESTRICTED` | List $4.00 in / $0.20 cache read / $5.00 (5m) or $8.00 (1h) cache write / $20.00 out per MTok |
| Ask Tern, Unrestricted mode, OpenAI | `gpt-5.4` | `UNRESTRICTED_DEFAULTS`; env `AMBER_OPENAI_MODEL_UNRESTRICTED` | Not in `config/pricing.yaml`: unpriced unless supplied via override or automatic list |
| Cost estimator only | `claude-haiku-5-5` | `config/pricing.yaml` | List $0.10 in / $0.01 cache read / $0.125 (5m) or $0.20 (1h) cache write / $0.50 out per MTok (<=100K) |
| Groq test provider (test-only, free tier) | `openai/gpt-oss-120b` | `AMBER_LLM_PROVIDERS=groq`, `AMBER_LLM_MODEL` | $0.15 in / $0.075 cache read / $0.60 out per MTok, marked unverified assumption in `config/pricing.yaml` |
| Speech-to-text (local) | faster-whisper `tiny.en` | env `AMBER_WHISPER_MODEL` | Runs locally, no API charge |
| Talkback | ElevenLabs Flash v2.5 (`eleven_flash_v2_5`) when keyed, else Kokoro if installed, else macOS `say` | `ELEVENLABS_API_KEY`, `ELEVENLABS_MODEL_ID` (`apps/amberd/src/amberd/assistant_tts.py`) | Billed by the ElevenLabs plan, not priced here. Fallbacks are local |

Unrestricted-mode Ask Tern is the only path that reaches `claude-opus-5-5` or `gpt-5.4`.

**Subscription-backed providers (`claude_code`, `codex_cli`): opt-in, local testing only.** These drive the official,
logged-in `claude` and `codex` CLIs so long local runs use subscription quota instead of API credit. They are never
selected unless you ask.

- Select with `AMBER_LLM_PROVIDERS=claude_code|codex_cli` (planner) and `AMBER_QUOTE_EXTRACTOR=` /
  `AMBER_SPEC_EXTRACTOR=` / `AMBER_PARAM_MAPPER=claude_code|codex_cli` (specialists). Models: `AMBER_CLAUDE_MODEL`
  (default `claude-sonnet-5-5`), `AMBER_CODEX_MODEL` (default `gpt-5.4-mini`), `AMBER_CODEX_EFFORT=low|medium`.
- `codex_cli` needs `AMBER_CODEX_HOME`: an isolated `CODEX_HOME` with no MCP servers or proxies, logged in once with
  `CODEX_HOME=<dir> codex login`. Amber never reads `auth.json`, keychains or OAuth tokens, and strips API-key
  variables from the child so a run never silently bills the API. `claude` is never run with `--bare`.
- Each call is a one-shot subprocess: prompt on stdin, empty temp cwd, a per-call timeout (`AMBER_CLI_LLM_TIMEOUT_S`,
  default 180) and a concurrency cap (`AMBER_CLI_LLM_CONCURRENCY`, default 2). A usage limit raises
  `LlmRateLimited(reset_at)` (retryable). Output is re-validated against the schema.
- **Exact token capture:** `claude_code` reads per-turn `modelUsage` (including `cacheCreationEphemeral1hInputTokens` and `thinkingTokens`) and `total_cost_usd`; `codex_cli` reads `turn.completed` and rollout transcripts, splitting `cached_input_tokens` and `cache_write_input_tokens` out of `input_tokens` (`evals/test_cli_usage_capture.py`, [`docs/production/USAGE_SOURCES.md`](docs/production/USAGE_SOURCES.md)). `scripts/live_model_runs.py` cross-checks spans, stdout usage, and CLI transcripts.
- Cost label: `imputed` (`TOKENS_MEASURED_COST_IMPUTED` in `evals/report_economics.py --live --provider claude_code|codex_cli`), never `billed` / `MEASURED`.

```bash
# owner smoke tests: spend subscription quota; run by hand, never in CI
uv run --all-packages python -m pytest evals/test_r1_cli_providers.py -m live -k claude_code -p no:cacheprovider -q
AMBER_CODEX_HOME=/path/to/clean/codex_home \
  uv run --all-packages python -m pytest evals/test_r1_cli_providers.py -m live -k codex_cli -p no:cacheprovider -q
```

</details>

<details>
<summary><b>Standalone <code>amberd serve</code> is not a full agent</b></summary>

`make serve` (`uv run --all-packages amberd serve --db var/harness.db --port 8700`) starts only the inbound
`amber-computer` MCP server on `http://127.0.0.1:8700/mcp`. With the shipped `config/servers.yaml` every endpoint is
`enabled: false`, so no specialist or connector is pinned, and `amberd` drops the `procure_package` template because its
servers are not all present. Use the connected demo for the working agent.

- `rfq_round` is eval-only: it is admitted only with `amberd serve --eval-fixtures`.
- Standalone mail needs `--erp-db PATH`. Without it the guard refuses every recipient.

</details>

<details>
<summary><b>Operations: backup, restore, retention, migrations</b></summary>

Online backup, restore into a fresh directory, retention and audit export (dry run unless `--execute`), schema
migrations and rollback all live in `scripts/ops/`. The runbook is [`docs/operations.md`](docs/operations.md).

</details>

## Production and reliability work

The [production roadmap](docs/production/ROADMAP.md) defines the release gates and the complete product backlog.
The [implementation record](docs/production/IMPLEMENTATION.md) distinguishes delivered changes from live acceptance.

- [Deploy the nonroot container](deploy/README.md), with persistent state, separate secrets, runtime identity, same-origin UI, required-service checks, and operator-approved remote MCP hosts (`AMBER_MCP_ALLOWED_HOSTS`).
- [Provision users and operate the service](docs/production/OPERATIONS.md), including credential rotation, diagnostics, readiness fault checks (`evals/test_readiness_faults.py`: scheduler stall, storage failure, low disk), and uncertain-action recovery.
- [Qualify a release and customer pilot](docs/production/ACCEPTANCE.md). Customer email, ERP, and schedule endpoints must implement the declared MCP contract and pass live acceptance. Live IMAP/SMTP mail (`servers/mcp_email`) is verified in dry run (`scripts/verify_live_mail.py --dry-run`, [`docs/production/LIVE_MAIL.md`](docs/production/LIVE_MAIL.md)). Live Gmail passed 14/14 checks once in single-mailbox mode on 2026-12-08, including a crash after send with no resend (`docs/production/LIVE_MAIL.md`); the two-mailbox mode and other providers are NOT VERIFIED live.

Run the connected, simulated-days reliability demonstration (14 steps):

```sh
uv run --all-packages python scripts/reliability_demo.py
```

It checks a delayed quote, an approved reminder, and a daemon SIGKILL inside that send (reconciled, never resent). It then exercises escalation, revision, a refused stale-approval replay, a duplicate email, a specialist outage, and a second daemon restart. Finally it verifies absent-approver delegation (48 h timeout to `script:backup-approver`), a post-approval Revision C price change (ERP outage and +USD 6,500 surcharge moving vendor price from USD 1,294,350 to 1,300,850), and one `DRAFT` purchase order handoff at USD 1,300,850.
Its output includes a step record, proof export, and a **Story** timeline view/offline HTML export (`scripts/export_story.py`). It uses synthetic data, sandbox effects, deterministic extraction, and scripted approvals.
It is separate from the production service. See the [scenario scope](docs/reliability-demo/README.md).

Run the 12-scenario disruption suite (`scripts/run_disruption_suite.py`; two consecutive runs both scored **12 PASS, 0 FAIL** in [`docs/production/disruption-scorecard.md`](docs/production/disruption-scorecard.md)):

```sh
uv run --all-packages python scripts/run_disruption_suite.py --output /tmp/disruption-run
```

Run the local release gates and retain evidence:

```sh
uv run --all-packages python scripts/qualify_release.py --out /absolute/new/evidence-directory --require-browser
```

## Team

**Team Terner.** Manya Kaistha · P J Vishal. Built for the Kaya AI Grand Challenge, Track 01. The pitch deck and its
claim-by-claim fact check are in [`docs/deck/pitch`](docs/deck/pitch) ([`FACTS.md`](docs/deck/pitch/FACTS.md)).

<p align="center"><img src="docs/deck/pitch/art/characters/tern-fly.svg" alt="" width="140"><br>
<b>One goal in. A cited packet out. Nothing sent twice.</b></p>
