# Adversarial Judge Audit — Amber Computer (Worker `hydrogen-fit`)

Verified `git rev-parse HEAD` = `82185471c92ea1f53f9057bdf0f4b59c9d9041bd`. Today: 2026-12-02; Round 1 closes Sun Dec 6 2026, 23:45 IST (`p_details_dates.html.txt:90`).

---

## 1. Official Requirements (Quoted)

### (a) Mandatory submission requirements (Round 1)
- Track, challenge, division: `"Your track and challenge (for Track 02, the problem your team chose), and your division (Student or Professional)"` (`p_home.html.txt:223`).
- Repo & README: `"Code repository link, with a README explaining setup and how to run the agent"` (`p_home.html.txt:224`).
- Demo video: `"Demo video of up to 5 minutes showing the agent solving a realistic example from start to finish"` (`p_home.html.txt:225`).
- Pitch deck: `"Pitch deck of 8 to 10 slides"` (`p_home.html.txt:226`).
- Team & eligibility: `"Names and affiliations (college or company) of all team members"` (`p_home.html.txt:227`); `"Teams of 2 to 4 members; solo submissions will not be accepted"` (`p_rules.html.txt:92`); `"One entry per team, in one challenge"` (`p_rules.html.txt:97`).
- Hard ineligibility gate: `"Round 1 submissions without a working repo and a demo video will be considered ineligible."` (`p_rules.html.txt:102`).
- Models, cost, originality, data: `"Any AI model, framework or language is allowed, as long as you name the models and report cost per run"` (`p_rules.html.txt:99`); `"All submissions must be original work created during the hackathon period"` (`p_rules.html.txt:98`); `"Public data is allowed and must be cited. Don't use confidential client data"` (`p_rules.html.txt:100`); `"A fabricated source, vendor, product or model number is heavily penalized"` (`p_rules.html.txt:101`).

### (b) Single-challenge requirements ("Each team picks any one challenge", `p_rules.html.txt:91`)
- **1.1 Any job, end to end** (`p_home.html.txt:143-145`): Input `"a job in plain English, such as 'Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk', plus access to the project's mailbox, files, schedule and tools."` Output `"the job done: emails sent (with approval where needed), records updated, and a short report back, plus a log of every step."` Good `"an agent you could hand a new kind of job without rebuilding it. It works out the steps itself, asks before anything that can't be undone, and shows where every decision came from."`
- **1.2 The conductor** (`p_home.html.txt:148-150`): Input `"a big goal, such as 'Get the 480 V switchgear package for Project Alpha ordered by 2027-03-15 within budget X', and a set of specialist agents it can call (your own, mock ones, or Track 03 style agents), each described by what it takes in and what it returns."` Output `"the plan, which specialist handled each step, how their outputs were checked and combined, and the final result."` Good `"the right work goes to the right specialist, disagreements between specialists are caught instead of passed on, and a person can follow how the final result was reached."`
- **1.3 Work that takes days, not minutes** (`p_home.html.txt:153-155`): Input `"a multi-step job and a stream of events over simulated days: replies arriving late, dates slipping, documents missing, tool calls failing, and the agent being stopped and restarted."` Output `"the updated plan and the actions taken at each point, plus the agent's saved state."` Good `"it recovers from setbacks on its own where it can, never does the same thing twice (two emails to the same vendor, two orders), picks up correctly after a restart, and leaves a trail a project manager can follow."`

### (c) Broader Track 01 ambitions (`p_home.html.txt:127-140`)
- Generalist framing: `"build Amber Computer, a general-purpose agent for construction. Think Devin, but for construction... It isn't built for one task: the same agent should take on jobs it was never built for."` (`:127`); `"an agent that handles more than one kind of job, grounded in real construction work, with good judgment and a clear trail a project manager can follow."` (`:136`).
- Extra rules (`:138-140`): `"Asks a human before anything that can't be undone"`, `"Logs every action it takes and every specialist it calls"`, `"Keeps its own record of where each job stands, so it can pick up again after a restart"`.

### (d) Universal "What Every Entry Must Do" rules (`p_home.html.txt:206-212`)
- `"Return structured output (for example JSON), not only free text, so another agent can use it"` (`:206`)
- `"Be callable by another agent: run as an MCP server, so Amber can connect to it directly"` (`:207`)
- `"Show its sources for every answer: the document, page, row, photo, recording or website it came from"` (`:208`)
- `"Give a confidence score with each answer, and hand off to a human when it isn't sure instead of guessing"` (`:209`)
- `"Never make things up. Invented vendors, products, model numbers or sources are heavily penalized"` (`:210`)
- `"Be easy to run, with a README and simple setup steps"` (`:211`)
- `"Name the AI models used, with a rough cost and response time per run"` (`:212`)

---

## 2. Challenge Recommendation: Declare **1.3 (Work that takes days, not minutes)**

| Option | Strongest Claim (Code Evidence) | Weakest Claim (Code Evidence) |
|---|---|---|
| **1.1** (Avoid) | Two real job templates share one engine (`config/templates/procure_package.yaml:1`, `chase_late_submittals.yaml:5`, `rfq_round.yaml:6`; `apps/amberd/src/amberd/cli.py:54-62`). | **Cannot run unseen jobs:** `parse_goal` (`packages/amber_harness/src/amber_harness/planner/goals.py:45-51`) falls back to `job_type="generic"`, and `apps/amberd/src/amberd/server.py:73-75` leaves `plan=None` (`unresolved_fields` adds `"job_type"`). Job #2 stops at sending follow-ups (`config/templates/chase_late_submittals.yaml:43-50`); it does not parse replies or update the log (`PROGRESS.md:46`). |
| **1.2** (Runner-up) | Matches the 480 V switchgear example (`config/templates/procure_package.yaml:1-106`), orchestrates 4 specialist + 5 connector MCP servers (`outbound.py:435-445`) with schema pinning (`mcp_pool.py:79-93`), catches `EVIDENCE_CONFLICT` (`servers/mcp_spec_compliance/src/mcp_spec_compliance/check.py:174-192`) and `AMBIGUOUS` scope (`servers/mcp_bid_leveler/src/mcp_bid_leveler/extract.py:34-45,153-168`), and ranks deterministically (`outbound.py:344-390`). | **Static DAG, not dynamic conductor:** `compile_template` (`templates.py:74-104`) only expands fixed YAML; `cli.py:60-61` deletes `procure_package` unless all 7 hardcoded `PROCUREMENT_SERVERS` are enabled. It cannot dispatch arbitrary runtime-described specialists (`p_home.html.txt:148`). Also `EvaluateQuote.run` (`outbound.py:282-291`) and `McpCall.run` (`outbound.py:209-212`) silently ignore specialist `hitl` blocks (`docs/architecture.md:175`). |
| **1.3 (PICK)** | Directly implements durable multi-day waits (`waits`, `core.suspend_on_wait` `core.py:319-362`, `wake_matching_waits` `:365-382`, `expire_timers` `:385-395`), single-owner crash/restart recovery (`store.py:51-69`, `reclaim_running` `core.py:139-149`, `verify_resume` `:670-676`, `engine.py:67-77`), idempotency ledger reconciliation (`ledger.py:33-109`), selective `node_reads` invalidation + `early_cutoff` (`core.py:233-254,522-597`), `STALE_NONCE` (`core.py:417-436`), webhook `dedupe_key` (`core.py:615-621`), SAVEPOINT steering (`steering.py:53-67`), and breaker outage parking (`mcp_pool.py:101-131`, `outbound.py:121-138`). | `lease_expires_at` is written (`core.py:129-130`) but never checked while `amberd` is running (`docs/architecture.md:104`); `plan_version` stays `1` (`core.py:80`) with no structural replanning (`docs/architecture.md:80,142`); `procure_package.yaml:56-61` uses per-vendor `wait.event` rather than quorum/timer; `config/policy.yaml` is unread and `max_usd` is unenforced (`docs/architecture.md:177`). |

`[Inferred]` Picking **1.3** aligns judging directly with the repo's strongest engineering (SQLite WAL event sourcing, ledger reconciliation, Rev B invalidation, `STALE_NONCE`) while still showcasing multi-template generality (`procure_package` + `chase_late_submittals`) and specialist MCP calls.

---

## 3. Potential Eligibility Blockers

1. **Private GitHub repo (CRITICAL):** `docs/deck/slides.md:224` points to `https://github.com/manyakaistha/amber-computer` (reported PRIVATE). Under `p_home.html.txt:224` and `p_rules.html.txt:102`, if judges cannot clone/run the repo on Dec 6, the entry is **ineligible**. (Also clean up stray `Week7_Neural_Decoding_and_Encoding_Report.pdf` at repo root.)
2. **Team size 2–4 (HUMAN CHECK):** `p_rules.html.txt:92` rejects solo entries; `p_home.html.txt:227` requires names and affiliations. `docs/deck/slides.md:232` still says `Team: {{TBD: team names and affiliations}}.`.
3. **Demo video <= 5 min (MISSING — CRITICAL):** No video file (`.mp4`/`.mov`/`.webm`/`.mkv`) exists anywhere in the repo. `docs/demo_script.md:3,62` states `"No take has been timed yet"` and `{{TBD: stopwatch time of the final take}}`; `PROGRESS.md:58` says `Done (video needs a human)`. Without a video, the entry is **ineligible** (`p_rules.html.txt:102`).
4. **Deck 8–10 slides (INCOMPLETE + SLIDE-COUNT BUG):** Only `docs/deck/slides.md` exists (no exported PDF/PPTX). Lines `241-250` have a `---` separator before `## Placeholders to fill`, which Marp renders as an **11th slide** (violating `p_home.html.txt:226`), plus 4 unresolved `{{TBD: ...}}` placeholders (`slides.md:66,146,178,232`).
5. **Models & cost per run (`p_rules.html.txt:99`, `p_home.html.txt:212`) vs INCONCLUSIVE T-17:**
   - **Honest report:** Default runs (`scripts/demo.py`, `evals/report_economics.py` without `--live`) use deterministic extractors (`table`, `clause`, `regex`) and invoke **0 LLM calls ($0.00 LLM cost)** (`report_economics.py:103-107`, `docs/architecture.md:222-227`), with replay wall-clock p50 72.4 s recorded in `docs/deck/slides.md:177` (note: no `var/economics/` output exists in git). Opt-in live LLM code configures `claude-sonnet-5-5` (`servers/specialist_common/src/amber_specialist_common/llm.py:24`), `gpt-5.4-mini` (`packages/amber_harness/src/amber_harness/llm.py:100`), or `openai/gpt-oss-120b` (`llm.py:195`), priced via `config/pricing.yaml:4-11` (`anthropic-2026-11-03`). Live T-17 is **INCONCLUSIVE** (no `ANTHROPIC_API_KEY`/`OPENAI_API_KEY`; Groq free tier hit HTTP 413 on ~17K-token quotes over its 8,000 TPM cap, `PROGRESS.md:36`, `slides.md:175`). Blueprint `$1.09/run` must be labeled **ESTIMATE**, never measured. Also note specialist LLM usage (`MCP_CALL` `attrs.specialist_usage`, `outbound.py:150`) is **not** added to `jobs.spent_usd` (`telemetry.py:130-132`, `report_economics.py:399`).

---

## 4. Kaya's Commercial "Amber" vs Competition vs Our Implementation

- **Kaya's commercial "Amber" (`usekaya.ai`):** Proprietary supply-chain/procurement product integrated with Procore, Autodesk ACC, Trimble, SAP, and PeopleSoft (`kaya-track01-blueprint/research/01-hackathon-kaya.md:189-214`). Public API, SDK, MCP tool names, and auth details: **`[Not publicly listed]`** (`research/01:215-218`; unrelated `amber.ai` / `ambersearch.de` domains are different companies).
- **Competition "Amber Computer" (Track 01):** The challenge specification (`p_home.html.txt:126-140`) for a general-purpose construction agent running as an MCP server so Amber can call it (`p_home.html.txt:111,207`).
- **Our independent implementation:** Standalone Python/TypeScript system (`apps/amberd`, `packages/amber_harness`, `servers/*`) using local SQLite WAL + `BlobStore` and 9 local sandbox MCP servers (`docs/architecture.md:269`), with zero Kaya code or data.
- **MCP compatibility:** `apps/amberd/src/amberd/server.py:32-37,216` exposes 9 standard Streamable HTTP/stdio MCP tools + `amber://jobs/{job_id}` using our custom `AmberEnvelope` schema. Any standard MCP client can connect, though Kaya's own Amber schema is `[Not publicly listed]` (`research/01:106-107`).
- **Authenticated connection to Kaya's private service:** **None.** `apps/amberd/src/amberd/auth.py` + `cli.py:87-96` only guard inbound HTTP to `amberd` with a local static `AMBER_TOKEN` (`docs/architecture.md:254-270`).
- **Overclaim audit in repo docs/deck:**
  - `docs/deck/slides.md:14` says `"an enterprise resource planning (ERP) system and a P6 schedule"` without stating on the slide that they are local SQLite sandboxes (`docs/architecture.md:269`).
  - `docs/deck/slides.md:83` claims `"Seven endpoints are enabled... 49 tools across 11 servers"`, whereas `config/servers.yaml:4-13` ships all 10 entries `enabled: false` and `mcp-notify` (3 tools) has no server (`docs/architecture.md:60,200`).
  - `config/policy.yaml:1` claims `# Read by amber_harness at boot` — **false** (`docs/architecture.md:177`).
  - `docs/deck/slides.md:170` calls `claude-sonnet-5-5` `"The one model named in code"`, omitting `gpt-5.4-mini` (`packages/amber_harness/src/amber_harness/llm.py:100`) and `openai/gpt-oss-120b` (`servers/specialist_common/src/amber_specialist_common/llm.py:195`); model strings like `claude-sonnet-5-5` should be verified against real provider IDs (`p_rules.html.txt:101`).

---

## 5. Five Changed-Input Judge Tests (5-Minute Session)

1. **Unseen plain-English job** (*"Review generator RFIs, draft replies citing Spec 26 32 13, send after approval"*): **FAILS.** `parse_goal` (`goals.py:45-51`) returns `job_type="generic"`; `server.py:73-75` adds `"job_type"` to `unresolved_fields` and compiles no plan.
2. **Altered quote format** (decimal cents `$1,234.50` or unmapped clause phrasing without `Clause:`/`Label: value`): **PARTIAL / FAILS (default deterministic mode).** `parse_money` (`table_extractor.py:93`, `docs/architecture.md:155`) rejects cents (`NOT_FOUND` in `extract.py:88,100`); `ClauseRequirementsExtractor` (`requirements.py:92-107`) drops non-matching spec lines into `unmapped`; `AMBER_QUOTE_EXTRACTOR=claude` without a key/cache hit fails with `ReplayCacheMiss` (`llm.py:147-153`).
3. **Non-date mid-flight steering** (`steer_job` with *"Hold V-A and ask V-C for 3% off"* or *"Lower budget cap to $1.2M"*): **FAILS to steer.** `parse_instruction` (`steering.py:19-36`) only emits `PATCH_CONSTRAINT` for a single ISO `required_on_site_date`; all other instructions return an unapplied `ADD_NOTE` question.
4. **Critical spec failure + stale ticket approval after a revision**: **PASSES (with 1 gap).** `check_compliance_impl` (`check.py:175-181,196-200`) records dual-cited `CRITICAL_NON_COMPLIANCE` + `EVIDENCE_CONFLICT`, `Recommend` (`outbound.py:371-382`) disqualifies the vendor, and `core.invalidate` (`core.py:589`) + `resolve_hitl` (`core.py:435-436`) return `STALE_NONCE`. Gap: no standalone `CRITICAL_NON_COMPLIANCE` HITL ticket opens (`outbound.py:282-291`).
5. **Hard `kill -9` during send + restart + duplicate webhook replay**: **PASSES.** `HarnessStore` (`store.py:54-69`) releases the OS lock on SIGKILL; `Engine.start` (`engine.py:67-77`) calls `reclaim_running` + `verify_resume`; `ledger.py:91-97` reconciles `PREPARED` via `lookup` before acting; `core.submit_external_event` (`core.py:615-621`) dedupes on `dedupe_key`.
