COMMON RULES. Every worker in audit run 2026-12-02-council follows these.

CONTEXT
- Amber Computer is our entry in the Kaya AI Grand Challenge, Track 01 (Amber General Intelligence).
- Round 1 submission deadline: Sun Dec 6 2026, 23:45 IST. It was verified on Devpost today, Dec 2.
- This phase is audit and planning ONLY. Do not implement product features.
- Repo on omarchyhost: /home/manya/amber-computer (main checkout, SHARED with other read-only auditors). Audited revision: 82185471c92ea1f53f9057bdf0f4b59c9d9041bd (origin/main). Verify with `git rev-parse HEAD` first and report a mismatch.

AUTHORIZED
- Read any file in the repo.
- Research public web pages.
- Run scoped local checks only where your brief says so, in your own scratch dirs.
- Write ONLY under `audit/2026-12-02-council/workers/<your-id>/` (an untracked path; nobody else writes there).

FORBIDDEN
- Editing tracked files. That includes source, docs, PROGRESS.md, README and `kaya-track01-blueprint/`, which is frozen.
- `git checkout`, switch, stash, reset, commit on the working branch, merge, or pushing main.
- Real vendor emails, real POs, deploys, publishing, paid services, or unrelated private data.
- Killing processes you did not start.
- Spawning subagents.

HANDBACK (git plumbing; it never touches the shared working tree, index or branch)
    export GIT_INDEX_FILE="$(mktemp -d)/index"
    git read-tree 82185471c92ea1f53f9057bdf0f4b59c9d9041bd
    git add -f audit/2026-12-02-council/workers/<your-id>
    T=$(git write-tree); C=$(git commit-tree "$T" -p 82185471c92ea1f53f9057bdf0f4b59c9d9041bd -m "audit: <your-id> artifacts")
    git push origin "$C:refs/heads/audit/2026-12-02/<your-id>"; unset GIT_INDEX_FILE
Report the pushed SHA.

EVIDENCE STANDARD for each material finding:
- requirement or user outcome
- current implementation
- status: implemented / partial / absent / broken / unverified
- exact file:line references
- reproduction or observed behavior (exact command and output)
- consequence
- recommended remedy
- acceptance test
- dependencies and uncertainty

Classify each finding as: CONFIRMED DEFECT, MISSING FEATURE, DESIGN RISK or UNTESTED HYPOTHESIS.

"No code found" is invalid without the exact search commands and the paths covered.

A unit test passing is not proof of behavior.

Prior docs (README, PROGRESS, docs/architecture.md, prior gap review) are starting evidence. They are not truth.

Numbers (cost, latency) must name the command, dataset, run count and limiter. Otherwise write INCONCLUSIVE.

FINAL MESSAGE: at most 60 lines. List the top findings with severity and file:line, the experiments you ran with their outcomes, the experiments you propose but did not run, the pushed SHA, and the REPORT path. Keep raw logs in files, not in the message.
