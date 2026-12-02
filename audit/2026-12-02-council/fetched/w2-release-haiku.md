# w2-release-haiku · release, setup, docs-vs-code · audit run 2026-12-02-council

Scope: read-only static audit. No tracked file edited. Nothing run except `git`, `rg` and reads. Runtime claims come from `w1-exec/REPORT.md` and are marked **(w1-exec, not re-run)**. HEAD checked: `82185471c92ea1f53f9057bdf0f4b59c9d9041bd` = origin/main. Working tree: only `?? audit/ reports/ research_notes/`.

Legend: **V** verified by reading the cited lines. **U** unverified (needs a runtime or an artifact not in the repo). **X** contradicted.

## 0. Headline findings (ordered by submission risk)

1. **Repo is private.** `git remote -v` gives `https://github.com/manyakaistha/amber-computer.git`; user states PRIVATE. Judges cannot open the link. Blocking, human action.
2. **No demo video, no exported deck, no team names.** `docs/deck/slides.md:232` has `{{TBD: team names and affiliations}}`. No video or PDF/PPTX is tracked (`git ls-files`). `docs/deck/README.md:22` says exports are not committed.
3. **Deck renders 11 slides, not 10.** Separators at `docs/deck/slides.md:25,55,75,92,109,130,162,195,220,241`: 10 content slides plus the "Placeholders to fill" appendix (`slides.md:243–250`). Devpost allows 8–10.
4. **`make serve` is not a procurement agent with the shipped config.** All 10 endpoints are `enabled: false` (`config/servers.yaml:4–13`). `procure_package` is dropped at boot (`apps/amberd/src/amberd/cli.py:60–61`). The chase job calls `mcp-erp`, and `_call` raises `INVALID_INPUT` when the endpoint is absent (`packages/amber_harness/src/amber_harness/outbound.py:143–145`; `submittal_nodes.py:54`). `list_capabilities` reports `SPECIALISTS_OFFLINE` (`apps/amberd/src/amberd/server.py:198`; w1-exec §4). README line 14 presents `make serve` as the agent.
5. **PROGRESS.md:56 says the default demo "finished both jobs".** Job #1 stays `WAITING_HUMAN` without `--finish` (`scripts/demo.py:267,271`; `scripts/seed_alpha.py:133–136`). w1-exec §3 saw this in the DB (**w1-exec, not re-run**).
6. **Deck slide 8 says the only model in code is `claude-sonnet-5-5`.** X: `packages/amber_harness/src/amber_harness/llm.py:100` defaults OpenAI to `gpt-5.4-mini`; `servers/specialist_common/src/amber_specialist_common/llm.py:195` defaults Groq to `openai/gpt-oss-120b`; `evals/report_economics.py:55` repeats it.
7. **Tesseract is not in the README,** but the V-C scan needs it. Without it OCR returns a warning and no text (`servers/mcp_doc_parser/src/mcp_doc_parser/pdfparse.py:338–347`). The only install hints are `docs/demo_script.md:32` and the doctor script.
8. **No LICENSE.** `ls LICENSE*` is empty and no license is tracked. Not on the Devpost list, but a gap for a public repo.
9. **No secrets in tracked files or history** (§5). The local `.env` holds a GROQ key; it is untracked and ignored (`.gitignore:14`).

## 1. Setup path (README.md, step by step)

| Step | README says | Code / evidence | Status |
|---|---|---|---|
| Prereqs | uv + Python 3.13, 3.12 ok (`README.md:9`) | `pyproject.toml:6` `>=3.12,<3.14`; `.python-version` 3.13; `scripts/verify.sh:13` defaults to 3.13. uv auto-fetches Python (U on a clean host). | V, partial |
| Node | "Node 20+ and npm" (`README.md:19`) | `apps/mission_control/package.json:1–26` has **no `engines`**; `vite 8.3.8`, `typescript 7.0.2`. Minimum Node is U. | X/U |
| Tesseract | not mentioned | required for V-C OCR: `servers/mcp_doc_parser/README.md:32–33`; `pdfparse.py:40–41,338–347`; `evals/test_t04_docs_vc_ocr.py:22` skips without it; `doctor.py:76–77` FAILs. Ghostscript not needed (`decisions.tsv:71`, Windows only). | **Missing** |
| Make and verify | `make verify`, `sync`, `serve`, `demo` (`README.md:11–24`) | `Makefile:1–27`; `verify` runs `./scripts/verify.sh` (`Makefile:9`, mode `100755`). Needs bash and make; no Windows path documented. | V, partial |
| Verify contents | blueprint, codegen drift, lint, non-live tests (`README.md:12`) | `scripts/verify.sh:15–30` matches. OCR tests skip without Tesseract, so a green gate there is weaker (`test_t04_docs_vc_ocr.py:22`). | V |
| Demo | `make demo ARGS="--fresh"` or `uv run --all-packages python scripts/demo.py --fresh` (`README.md:21–23`) | `scripts/demo.py:221`; default `--ui dev` needs node and runs `npm ci` on first use (`demo.py:174–183`). | V |
| Demo flags | six flags (`README.md:31–38`) | `demo.py:210–220` also has `--dir`, `--amberd-port`, `--demo-port`, `--ui-port`, `--no-hold`: **undocumented**. | Partial |
| `--finish` | "also approve the Rev B award ticket" (`README.md:35`) | Accurate, but only with `--finish`: `seed_alpha.py:133–136`. PROGRESS:56 is wrong (D1). | V |
| Serve | `make serve` gives MCP on `:8700/mcp` (`README.md:14`) | `Makefile:26–27`; config defaults to `config/` (`cli.py:107`). Specialists are not started (§2). | X |
| Env vars | none listed | `AMBER_TOKEN` (`cli.py:87`, `auth.py:39`, `demo.py:212`); `AMBER_LLM_PROVIDERS` (`server.py:54`, `amber_harness/llm.py:92`); `AMBER_ANTHROPIC_MODEL`, `AMBER_OPENAI_MODEL`, `AMBER_OPENAI_BASE_URL` (`packages/amber_harness/src/amber_harness/llm.py:97,100–101`); `AMBER_CONFIG_DIR` (`servers/specialist_common/src/amber_specialist_common/llm.py:69–75`); `AMBER_QUOTE_EXTRACTOR`, `AMBER_SPEC_EXTRACTOR`, `AMBER_PARAM_MAPPER` (`architecture.md:224–226`); `AMBER_LLM_RECORD`, `AMBER_LLM_REPLAY_DIR`, `AMBER_LLM_MODEL` (`architecture.md:232–233`); `AMBER_BLOB_DIR` (`servers/mcp_doc_parser/README.md:8`); `AMBER_CHAOS_KILL` (`architecture.md:117`); `AMBER_E2E_LIVE` (`demo.py:235`). Keys: `ANTHROPIC_API_KEY` (`specialist_common/llm.py:151`), `OPENAI_API_KEY`, `GROQ_API_KEY` (`evals/report_economics.py:50`). Frontend: `VITE_AMBERD_URL`, `VITE_DEMO_URL`, `VITE_AMBER_TOKEN` (`apps/mission_control/.env.example:2–4`). | **Missing from README** |
| `.env.example` | none at root | only `apps/mission_control/.env.example`. No dotenv loader in the Python code (`rg dotenv` empty). | Missing (root) |
| Time to first result | none in README | `docs/demo_script.md:9` "about a minute" to first frame; PROGRESS:56 "72.5s" (contradicted by D1). | Missing; U |

**Judge outcome by OS (static):**
- **Linux:** w1-exec ran `uv sync`, `make verify` (317 passed, 5 deselected), and both demos with Tesseract 5.5.3 (**w1-exec §1–3, not re-run**). Credible.
- **Windows 11:** PROGRESS.md:53,59 record gate and demo runs with Tesseract 5.4. README gives no Windows `make verify` path, so a judge needs Git Bash or WSL.
- **macOS:** no gate or demo run recorded (`decisions.tsv:7` is a library-probe trace only). README has no macOS section (`README.md:1–56`). Tesseract and make install paths are undocumented. **Unverified; likely to need manual OCR install.**

## 2. Configuration traps

| Question | Answer | Evidence |
|---|---|---|
| Endpoints `enabled: false` by default? | **Yes, all ten.** | `config/servers.yaml:4–13` |
| Does `make serve` give a usable agent? | **No, not for procurement.** Empty endpoint map: `procure_package` popped (`cli.py:60–61`); mail is in-process `SandboxMail` (`cli.py:48`); ERP and schedule connectors not created (`cli.py:50–53`). `rfq_round` and `chase_late_submittals` are advertised, but chase needs `mcp-erp` (`submittal_nodes.py:54`) and `mcp-email` (`:131`); `_call` raises when missing (`outbound.py:143–145`). | V static. Runtime: w1-exec §4 saw `SPECIALISTS_OFFLINE` and chase created with unresolved fields. Failing node run: **U**. |
| How are endpoints turned on? | Edit `config/servers.yaml` and start 7 servers by hand (per-server commands in `servers/*/README.md`, e.g. `servers/mcp_erp/README.md:7–8`). The demo and seed scripts rewrite a **copy** under `var/` (`seed_alpha.py:104–109`). No documented one-command path. | V. PROGRESS.md:20 omits the steps. |
| Is `config/policy.yaml` read? | **No.** Only docs mention it. `policy.yaml:1` says "Read by amber_harness at boot": false. `architecture.md:177,290` and deck `slides.md:98` admit it. | V |
| Is `config/pricing.yaml` read? | **Yes** (`specialist_common/llm.py:69–83`; `cli.py:55`). | V |
| Is `mcp-notify` runnable? | **No.** Entry at `servers.yaml:12`, contract at `tools.schema.json:3860`, no `servers/mcp_notify`. | V; `architecture.md:200` "contract only" |
| Defaults that bite | `AMBER_TOKEN` unset means open mode with a warning (`cli.py:91–92`). `max_usd` is stored, never enforced (`architecture.md:177`). Bind is `127.0.0.1` (`cli.py:108`). | V |

## 3. Submission artifacts

### 3a. `docs/deck/slides.md`
- **Rendered slides: 11.** Lines 1 and 6 are YAML front matter. Slide 11 is "Placeholders to fill" (`slides.md:243–250`).
- **Visible `{{TBD}}` (4):** `slides.md:66` (slide 3 stills), `:146` (slide 7 variant command), `:178` (slide 8 timings), `:232` (slide 10 team). The table repeats them at `:247–250`. Fifth copy: `docs/demo_script.md:62`. `slides.md:8` and `docs/deck/README.md:23` are comments.
- **Team names:** missing.

**Claim check (slide → code):**

| Slide | Claim | Verdict | Evidence |
|---|---|---|---|
| 1 | Lead time "30 to 80 weeks"; fixture bids "28 to 38" | V; 30–80 is labelled Inferred in notes (`slides.md:20`) | `fixtures/scenario_alpha.json:232–233,320–321,337–338` (34–38, 28–32, 30–34); required date `:16` |
| 2 | Inbound MCP exposes 9 tools; agent never issues a PO | V | `apps/amberd/src/amberd/server.py:66,100,107,155,163,169,174,181,187`; `architecture.md:73,258` |
| 3 | T-01 SIGKILL in two windows; T-03 8/3/3/20 | U (PROGRESS:8 gate record). Scope differs from the demo (D12). | `PROGRESS.md:8`; `architecture.md:117,138` |
| 4 | "Seven endpoints are enabled for the procurement job" | **X as shipped** | `config/servers.yaml:4–13`; `architecture.md:55` |
| 4 | "49 tools across 11 servers" | partial: true of the registry. The 3 `mcp-notify` tools and that server are unserved, so **46 are served**. | `architecture.md:191–201` (notify "contract only"); `demo.py:7–8` |
| 5 | "Every extracted number carries a citation" | partial. Quote fields are enforced: `PackageAlias`, `LineItem` and `PrintedTotal` require `citation_id` (`packages/amber_schemas/src/amber_schemas/models/tools.py:526,536,541`), and a failed validation fails the call (`servers/mcp_bid_leveler/src/mcp_bid_leveler/extract.py:185–188`). Elsewhere, unlocatable claims are dropped (`servers/specialist_common/src/amber_specialist_common/sources.py:148–160` returns None) and the report counts unverified claims without blocking (`packages/amber_harness/src/amber_harness/reports.py:206`). Other specialists: U. | `architecture.md:149,165` |
| 5 | "A guard rejects any vendor, product or model string absent from the sources" | **X narrow**: only bid-leveler `extract_quote` calls the guard (`servers/mcp_bid_leveler/src/mcp_bid_leveler/extract.py:181–184`). No other production caller. | `rg unseen_entities`, non-test |
| 5 | "Irreversible actions always wait for a human" | V for mechanism (`outbound.py:395–413`; `submittal_nodes.py:85–123`). In the runner, tickets are approved by script as `alpha-reviewer` (`seed_alpha.py:118,144`; `:134` with `--finish`). Disclosed only in `demo_script.md:12`. | partial |
| 5 | Policy bands repeated, no code reads them | V | `config/policy.yaml:2`; `architecture.md:171,177` |
| 6 | Pins tool contracts; tampered schema parks work; breaker, T-12 | V design (`architecture.md:209–213`: a failed pin leaves the server unpinned until a retry, then fails or parks; softer than "refuses"). Eval files exist; runs U. | `evals/test_t12_outage_recovery.py`; `test_wave2_procurement_e2e.py` |
| 7 | Accuracy table | Test files exist; values U here. Job #2 "9 late, 5 emails, 0 duplicates" matches asserts (`evals/test_job2_late_submittals_e2e.py:128–132`). Totals `fixtures/ground_truth.json:55,69–70,106`. Variant suite honestly absent (`slides.md:146`). | V/U |
| 8 | "One model named in code: claude-sonnet-5-5" | **X**: `amber_harness/llm.py:100` (`gpt-5.4-mini`); `specialist_common/llm.py:195` (`openai/gpt-oss-120b`); `evals/report_economics.py:55` | |
| 8 | Groq "HTTP 413 on the quote requests" | **X partial**: `var/economics/groq-live/20261124T074516Z/run-1.pytest.log:87` shows V-A **413** and V-B **429**. Report: "errored 1" (`report.md` header). | |
| 8 | "$1.09 per run; ~2.5 min demo" | V as ESTIMATE, from the blueprint | `IMPLEMENTATION_BLUEPRINT.md:829,833` |
| 8 | Replay p50 72.4 s; `mcp-doc-parser` 91.5% | **U**: the replay report is not in the repo. `var/economics/` holds only `groq-live/`. | `var/economics/` |
| 8 | Verdict INCONCLUSIVE | V | `var/economics/groq-live/20261124T074516Z/report.json:7` |
| 9 | "Each number links to its source" | partial, same as slide 5 | §3a slide 5 |
| 10 | Repo link; `make demo` | Works only if the repo is public (**blocking**) | `git remote -v` |
| 10 | "317 passed, 5 deselected" | U here (w1-exec §2 saw the same count on Linux; PROGRESS:59 on Windows) | |
| 10 | Team | **missing** | `slides.md:232` |

### 3b. `docs/demo_script.md`
- Pre-flight `doctor.py` (`demo_script.md:32`) exists and is tracked (`.claude/skills/verify-amber/scripts/doctor.py`). Its "DOCTOR: OK" result is U.
- Pre-flight "leave GROQ_API_KEY unset" (`:35`): the runner strips only `AMBER_*` and `ANTHROPIC_API_KEY` (`demo.py:237`). Low risk: no `AMBER_LLM_PROVIDERS` means no model call (`server.py:54`).
- Beat mismatches:
  - Tabs "Live DAG, Citations, HITL inbox, Economics, Ledger & timeline" (`:23`). **Actual:** "Workflow, Evidence, Decisions, Ledger, Economics" (`apps/mission_control/src/App.tsx:58–59`).
  - Beat 3:25 "Approve anyway" and banner "STALE_NONCE: refused by the engine" (`:55`). **Actual:** "Test previous approval" (`apps/mission_control/src/panels/Hitl.tsx:65`); banner "Previous approval safely rejected" (`Hitl.tsx:15`).
  - Beat 3:00 "the other twenty-two stayed" (`:54`) vs PROGRESS:61 "21 reused" (§4 D11).
  - Beat 2:20 "47 citations" and 4:05 "27 citations": **U**, no count in the repo.
  - Timing `{{TBD}}` at `:62`.

### 3c. Video, exported deck, team, model list
- **Video:** none. PROGRESS.md:58 "video needs a human"; `demo_script.md:3` "No take has been timed yet." **Missing.**
- **Exported deck:** none. Marp export not run (U).
- **Team names and affiliations:** missing (`slides.md:232`).
- **Models with cost and response time per run:** partial. Code names `claude-sonnet-5-5` (live Anthropic path), `openai/gpt-oss-120b` (Groq test), and `gpt-5.4-mini` (OpenAI default). Only the first is in the deck, and the deck calls it the only one (X). The default demo makes **no model call** (replay; `demo.py:237` strips `AMBER_*`), which the deck never says outright. Cost is an ESTIMATE ($1.09, blueprint; labelled honestly at `slides.md:174`). Response time: replay 72.4 s is U. No measured per-run number exists.

## 4. Docs vs code: contradictions (both sides cited)

| ID | Document says | Code or other doc says | Sev |
|---|---|---|---|
| D1 | `PROGRESS.md:56` `demo.py --fresh --no-hold --ui none` "finished both jobs in 72.5s" | Job #1 is `WAITING_HUMAN` without `--finish`: `scripts/demo.py:267,271`; `seed_alpha.py:133–136`; w1-exec §3 DB (not re-run) | High |
| D2 | `PROGRESS.md:20` "Enable the seven endpoints named in servers.yaml" | `config/servers.yaml:4–13` all false; no documented one-command path | Med |
| D3 | `slides.md:83` "Seven endpoints are enabled for the procurement job" | `servers.yaml:4–13`; `architecture.md:55` "All ship with enabled: false" | Med |
| D4 | `slides.md:83` "49 tools across 11 servers" | `architecture.md:200` `mcp-notify` "contract only, no server"; `demo.py:7–8` | Med |
| D5 | `slides.md:170` "The one model named in code is claude-sonnet-5-5" | `amber_harness/llm.py:100`; `specialist_common/llm.py:195`; `report_economics.py:55`; `architecture.md:232` | High |
| D6 | `slides.md:175` "HTTP 413" on the quote requests | `run-1.pytest.log:87`: V-A 413, V-B **429** | Low |
| D7 | `architecture.md:60` "The code has no REST layer yet" | `architecture.md:49` and `apps/amberd/src/amberd/rest.py` (610 lines) describe REST; `apps/mission_control/README.md:41–58`. Line 60 is stale. | Med |
| D8 | `architecture.md:181` the guard "scans every string in a specialist output" | Only `mcp_bid_leveler/extract.py:181–184` calls it | Med |
| D9 | `demo_script.md:55` "Approve anyway" and banner text | `Hitl.tsx:65` "Test previous approval"; `Hitl.tsx:15` "Previous approval safely rejected" | Med |
| D10 | `demo_script.md:23` tab names | `App.tsx:58–59` "Workflow, Evidence, Decisions, Ledger, Economics" | Med |
| D11 | `demo_script.md:54` "the other twenty-two stayed" | `PROGRESS.md:61` "5 re-run and 21 reused" (26 ≠ 27 nodes, legend `demo_script.md:47`). One is wrong or the definitions differ. | Med, U |
| D12 | Deck slide 3 and `architecture.md:138`: T-03 "8 re-run / 3 / 3 / 20" | Demo and Mission Control show "5 re-run" (`demo_script.md:54`; `Overview.tsx:43,82`). Different scope; judges will see two numbers. | Med |
| D13 | `PROGRESS.md:58` "10-slide deck — Done" | 11 rendered slides (§3a) | Med |
| D14 | `README.md:14` `make serve` as the inbound agent | §2: no procurement without manual endpoints (`servers.yaml:4–13`; `cli.py:60–61`; `outbound.py:143–145`) | High |
| D15 | `README.md:19` "Node 20+" | `package.json:1–26` has no engines; minimum U | Low |
| D16 | `README.md:31–38` flag table | `demo.py:210–220` has five more | Low |
| D17 | `policy.yaml:1` "Read by amber_harness at boot" | No reader; `architecture.md:177` says so | Low |
| D18 | `PROGRESS.md:24` `.venv/bin/python -m pytest` | Windows path differs; no note | Low |
| D19 | `demo_script.md:35` leave `GROQ_API_KEY` unset | `demo.py:237` does not strip it; the root `.env` has one | Low |
| D20 | `README.md:34` "click **Inject Rev B**"; `demo.py:214,288`; `demo_script.md:53,91` | UI button is labelled **"Add Rev B"** (`apps/mission_control/src/panels/Demo.tsx:40`). A judge following the README cannot find it. | Med |

**Consistent (V):** `architecture.md:57` (procure_package removed unless seven servers) = `outbound.py:435–437` + `cli.py:60–61`. `architecture.md:227` (no model call unless `AMBER_LLM_PROVIDERS`) = `server.py:54`. `architecture.md:191` 9/9 inbound = `server.py`. `slides.md:225` 317 = PROGRESS:59.

## 5. Repo hygiene

| Item | Finding | Evidence |
|---|---|---|
| LICENSE | **Missing** | `ls LICENSE* COPYING*` empty |
| Size | 335 tracked files; `.git` 6.8 MB. Largest tracked: `fixtures/rendered/email_VC_quote.eml` 1.26 MB, `quote_VC_cobalt_scan.pdf` 0.92 MB, `uv.lock` 0.22 MB. Ignored and large: `.venv` 279 MB, `node_modules` 205 MB, `var/` 78 MB. | `git ls-files -z \| xargs du -b`; `.gitignore:1,8,17` |
| Untracked, not ignored | `audit/`, `reports/`, `research_notes/` (none ship in a clone) | `git status` at start |
| `.gitignore` | Covers `.venv/`, `__pycache__/`, `*.db*`, `var/`, `.env`, `.env.local`, `node_modules/`, `apps/mission_control/dist/` (`.gitignore:1–18`). **Gaps:** deck outputs `docs/deck/slides.pdf/.pptx` (`docs/deck/README.md:22`); `*.log`. | V |
| Dev-tool noise | 33 tracked `.claude/` files (e.g. `swarm`, `unslop`, `interrogate`), plus `AGENTS.md` and `CLAUDE.md`. Harmless; judges will see agent tooling. | `git ls-files .claude` |
| Local paths | `decisions.tsv:7,12` contain `/private/tmp/claude-501/...` (a macOS-style temp path). `decisions.tsv:11` names `~/.t3/userdata/secrets/files`. No `/home/manya` or `/Users/` path is tracked. The GitHub handle `manyakaistha` appears in `PROGRESS.md` (19 lines), `decisions.tsv` (6) and `slides.md` (1). No `@gmail`, `iitm` or `ds.study` string is tracked. | `git grep -c` per file |
| Author identities | 41 commits from a Gmail address, 35 from a GitHub noreply address, 19 from `Codex`. A public history exposes the Gmail address. **Human decision**; do not rewrite without asking. | `git log --format='%an <%ae>'` |
| Origin visibility | Private. Judges cannot clone; the README and deck repo links fail for them. | §0 item 1 |
| Fresh-clone reproducibility | `uv.lock` and `scripts/verify.sh` (`100755`) are tracked. `scripts/demo.py` is `100644` but runs via `uv run python`, so no issue. | `git ls-files -s` |

**Secrets scan (tracked files at HEAD):** regex for `sk-ant-`, `sk-[A-Za-z0-9]{20,}`, `gsk_`, `AKIA`, `ghp_`, `xox*`, `PRIVATE KEY`: **no matches**. Assignment scan for `(API_KEY|TOKEN|SECRET|PASSWORD) = "…"`: only test fixtures `synthetic-local` (`evals/test_w3_planner_steer_report.py:51`) and `mission-control-test-token` (`evals/test_w4_mission_control_api.py:31`). History (`git log --all -G`): only a test assertion string (`f3d0232`). `.env` never committed (`git log --all -- .env` empty). The local `.env` holds a live GROQ key; it is untracked and ignored.

## 6. Proposed fresh-clone experiment (for the coordinator's executor; not run here)

Start with `T=$(mktemp -d "${TMPDIR:-/tmp}/amber-judge-XXXXXX")`. Stop at the first failed predicate and record the output.

- **E0 Visibility.** `GIT_TERMINAL_PROMPT=0 git clone --quiet https://github.com/manyakaistha/amber-computer.git "$T/origin"`. Predicate now: exit ≠ 0 (expected while private). After going public: exit 0 and `git -C "$T/origin" rev-parse HEAD` equals the release SHA.
- **E1 Clean tree.** `git clone --no-local --no-checkout /home/manya/amber-computer "$T/fresh" && git -C "$T/fresh" checkout --quiet 82185471c92ea1f53f9057bdf0f4b59c9d9041bd`. Predicate: `git -C "$T/fresh" status --porcelain` empty; `git -C "$T/fresh" ls-files | wc -l` = 335.
- **E2 Setup from README only.** `cd "$T/fresh" && uv sync --all-packages && uv run --all-packages amberd --help`. Predicate: both exit 0; help lists `serve`. Record wall time (no documented estimate exists).
- **E3 `make serve` as a judge uses it.** Run the `make serve` command (`Makefile:26–27`) with `--port 18700` and DB paths under `$T`, then `curl -sf http://127.0.0.1:18700/api/health`, then `list_capabilities` through a copy of `audit/2026-12-02-council/workers/w1-exec/run-probe.py` with its DB paths pointed at `$T`. Predicate for the README claim: HTTP 200 and the 9 inbound tools listed. **Expected to show the trap:** `SPECIALISTS_OFFLINE` (`server.py:198`) and no `procure_package`. Record the job type for a "purchase" goal and a "chase" goal. Stop by PID (`kill "$PID"`, no `-9`).
- **E4 Default demo.** `uv run --all-packages python scripts/demo.py --fresh --no-hold --ui none --dir "$T/demo" --amberd-port 18700 --demo-port 18710 --ui-port 15173`. Predicate: exit 0; stdout has `job #2 … SUCCEEDED`; `sqlite3 -readonly "$T/demo/harness.db" "select job_id, status from jobs"` shows Job #1 = `WAITING_HUMAN` (**expected to contradict PROGRESS:56**). Also `mail.db` has 9 OUTBOUND rows and 0 duplicate `idempotency_key`s; ports free after teardown.
- **E5 Tesseract absent.** Repeat E4 with `PATH="$T/bin"`, where `$T/bin` holds symlinks to only `uv`, `node` and `python3`. Check first: `PATH="$T/bin" command -v tesseract` must print nothing. Predicate: record whether V-C reaches its quote or fails with `OCR_UNAVAILABLE` (`pdfparse.py:344–347`). Decides whether Tesseract is a hard prerequisite.
- **E6 Gate.** `cd "$T/fresh" && make verify`. Predicate: `== verify: ALL GREEN` and `317 passed, 5 deselected`. About 7 min; needs an idle host (`PROGRESS.md:47`). Repeat under E5's PATH and record the skip count.
- **E7 macOS.** No macOS host is available. Propose a human run of E2, E4 and E6 on macOS, or a CI job. **UNVERIFIED.**

## 7. SUBMISSION CHECKLIST

Status: ready / partial / missing. Owner: human (a person or an external form) or code (repo change). Blocking: blocks a Round 1 submission.

| Item | Status | Owner | Blocking? | Evidence |
|---|---|---|---|---|
| Track, challenge, division | missing (Devpost form, not in repo) | human | yes | user brief |
| Repo link open to judges | **missing** (private) | human | **yes** | `git remote -v`; §6 E0 |
| README: setup and how to run the agent | partial | code | **yes** | `README.md:1–56`; no Tesseract, env vars, serve trap (§1, §2, D14) |
| Repo runs from a clean clone | partial (Linux and Windows evidence; macOS none) | code + human | **yes** | w1-exec §1–3 (not re-run); PROGRESS:53,59; §6 E2–E6 |
| Demo video ≤5 min | **missing** | human | **yes** | no video tracked; `PROGRESS.md:58`; `demo_script.md:3` |
| Pitch deck 8–10 slides | partial (11 rendered; no export) | code (drop appendix) + human (export) | **yes** | `slides.md:25–241`; `docs/deck/README.md:22` |
| Deck placeholders resolved | **missing** (4 + 1 TBD) | human (stills, timing, team); code (variant command) | **yes** | `slides.md:66,146,178,232`; `demo_script.md:62` |
| Team names and affiliations | **missing** | human | **yes** | `slides.md:232` |
| Models named | partial (wrong "only model" claim) | code (deck fix) | **yes** | `slides.md:170` vs `llm.py:100`; `specialist_common/llm.py:195` |
| Cost per run, labelled | partial: ESTIMATE only; default demo uses 0 models, not stated | code + human | **yes** | `slides.md:174–176`; `IMPLEMENTATION_BLUEPRINT.md:829` |
| Response time per run, labelled | partial: replay 72.4 s not in repo | code | **yes** | `slides.md:177` (U) |
| Deck claims match code | partial (overclaims: slides 4, 5, 8, 9) | code | no; high judge risk | §3a |
| Demo script matches UI | partial (button, tab, banner names) | code | no | §3b; D9, D10 |
| Demo story matches PROGRESS | **X** (default run leaves award open) | code (fix PROGRESS line) | no | D1 |
| Secrets not committed | ready | — | no | §5 scan |
| LICENSE | missing | human | no (recommended) | `ls LICENSE*` |
| `.gitignore` covers outputs | partial (deck PDF/PPTX not ignored) | code | no | §5 |
| Author email in public history | open decision | human | no | §5 |
| Time to first result documented | missing in README | code | no | `demo_script.md:9` only |
| macOS support | **unverified** | human | no (risk) | §1; §6 E7 |

**Limits.** Only reads and `git`/`rg` queries ran, plus a read of `var/economics/groq-live`. Every runtime claim is w1-exec's and is marked not re-run. The deck's replay figures (72.4 s, 91.5%) have no artifact in this checkout.
