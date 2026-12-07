WAVE 3 ADVERSARIAL COUNCIL: common brief (audit run 2026-12-02-council)

Context
- Amber Computer is our entry in the Kaya AI Grand Challenge, Track 01 (Amber General Intelligence).
- Round 1 closes Sun Dec 6 2026, 23:45 IST. Today is Wed Dec 2. Roughly 4.5 calendar days remain for building AND for recording the mandatory video, the 8–10 slide deck and the README.
- Judging: Accuracy 40, Customer value 30, Trustworthiness 20, Build quality 10.
- Each team picks ONE challenge:
  - 1.1 "any job, end to end"
  - 1.2 "conductor of specialists"
  - 1.3 "work that takes days"
- Track 01 rules: ask a human before anything irreversible; log every action and specialist call; keep job state so the agent resumes after a restart.
- Mock specialists and sample data are allowed. No public Kaya Amber API or SDK exists.
- This phase is AUDIT and PLANNING. Do NOT implement anything.

Inputs
- The consolidated register `REGISTER_DRAFT.md`, with findings R-01..R-55, 4 open disagreements and the prior-claim verdicts.
- 12 worker reports:
  - w1-exec, w1-map
  - w2-generality-sol, w2-generality-opus
  - w2-durability-sol, w2-safety-sol, w2-second-opinion-sonnet
  - w2-domain-sonnet, w2-context-specialists-terra, w2-operator-ux-terra
  - w2-evals-luna, w2-release-haiku
  - also hydrogen-fit and web-haiku
- A runtime executor is currently re-running the key claims over HTTP: X1 invented vendor, X2 false RFQ success, X3 dry-run cancel emails, X4 connected-mode stalls, X5 order_by/infeasible award, X6 fresh clone. Treat those findings as pending where their evidence is IP/ST.

Your job, from YOUR ROLE's perspective:
1. CHALLENGE THE REGISTER.
   - Which findings are wrong, overstated, understated, duplicates, mis-severity, or missing?
   - Every objection MUST cite evidence: file:line, a DB row, or an experiment log.
   - "I think" is not evidence. Agreement among agents is not correctness.
   - You may read the code to verify.
2. Take a position on each open disagreement:
   - D1: which challenge to declare
   - D2: what to build first
   - D3: R-28 severity
   - D4: how to prove unfamiliar-job handling without a production LLM key
   For each, name the DISCRIMINATING observation or experiment that would settle it.
3. List the 5 things YOUR ROLE says must be built or fixed before the deadline. Give each an acceptance predicate that is checkable on DB records or real outputs. Also list 3 things that must NOT be built now, and why.
4. Where relevant to your role, critique the two planner designs:
   - w2-generality-sol §"Feasibility · Minimum catalog-based planner"
   - w2-generality-opus §3, "smallest DEFENSIBLE design"
5. Name the single biggest risk to the submission that nobody has raised yet.

Output
- Write `COUNCIL-<role>.md`, at most 160 lines, ONLY under your own worker dir.
- FINAL MESSAGE at most 50 lines: your top objections (with evidence), your positions on D1–D4, your top 5, and the new risk.

Rules
- Read-only. No servers, demo, pytest or npm.
- Do not edit tracked files.
- No git checkout, switch, stash, reset or commit on the working branch.
- Do not spawn subagents.
