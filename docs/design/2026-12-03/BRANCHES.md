# Branch and dependency baseline

The planning branch is `design/mission-control-hackathon-plan`, created after `git pull --ff-only` moved local main forward by 73 commits to `c883175fb71a800d268272bf7e524e694a42018c`. Existing untracked audit, report, and research files were left untouched and excluded from the delivery.

## Reuse the matched enterprise delivery

| Ref | Audited tip | Relationship to main | Reuse |
| --- | --- | --- | --- |
| `origin/main` | `c883175` | Planning baseline | Existing five-view Mission Control, summary, citations, decisions, ledger, economics, and demo |
| `origin/merge/enterprise-to-main` | `beb1bbf` | 53 ahead, 0 behind | [Draft PR #55](https://github.com/manyakaistha/amber-computer/pull/55), the rollup of E0 through E9 and roadmap #33 |
| `origin/integration/enterprise-wave-a` | `d1d9cce` | 47 ahead, 1 behind | Earlier integrated enterprise candidate, already contained by #55 |
| `origin/feat/e8-mission-control-ux` | `c99579c` | 24 ahead, 1 behind | Existing workspace, onboarding, composer, inboxes, plan/timeline/search/completion reads, and paired REST routes |

The full E0 through E9 inventory and contract analysis is in [Sol's report](council/sol-integration.md). E8 and #55 have identical audited Mission Control, REST, auth, and CLI files. E8 is delivered work to improve, not an unimplemented feature list.

Reproduce the inventory without switching checkouts:

```bash
git fetch origin
git rev-parse origin/main origin/merge/enterprise-to-main origin/feat/e8-mission-control-ux
git rev-list --left-right --count origin/main...origin/merge/enterprise-to-main
git log --oneline origin/main..origin/merge/enterprise-to-main
git diff origin/main...origin/feat/e8-mission-control-ux -- apps/mission_control apps/amberd
git diff origin/feat/e8-mission-control-ux origin/merge/enterprise-to-main -- apps/mission_control apps/amberd/src/amberd/rest.py apps/amberd/src/amberd/auth.py apps/amberd/src/amberd/cli.py
git for-each-ref --merged origin/merge/enterprise-to-main --format='%(refname:short) %(objectname:short)'
```

These SHAs are a snapshot, not a command to reset anyone's branch. Refresh remote state before implementation and record any movement.

## Release order

1. Read the latest full bodies and discussion on [#32](https://github.com/manyakaistha/amber-computer/issues/32), [#42](https://github.com/manyakaistha/amber-computer/issues/42), [#54](https://github.com/manyakaistha/amber-computer/issues/54), and [#55](https://github.com/manyakaistha/amber-computer/pull/55).
2. Keep #55 qualification and merge with its current coordinator. This task did not run its gate, change it, or merge it.
3. Base implementation on the published post-rollup main once that delivery is merged. Bring in this documentation commit without replaying enterprise feature branches. A dedicated planning branch contains only the dossier, so it is safe to inspect before that point.
4. Keep #54's dependency work held until its coordinator/owner releases it. Draft layout and token exploration can be prepared independently. Do not wire around the hold, change shared backend files, or claim pending services work.
5. If the rollup is still pending, finish a bounded design proposal or isolated visual prototype and publish it as a prototype. Do not deploy an E8 frontend against the old main backend.
6. Open implementation draft PRs with file ownership and source SHA. Do not merge, deploy, or alter production integrations from this handoff alone.

No previous test result qualifies a moving candidate. Runtime verification belongs to the implementation/release phase, with one heavy suite at a time. Existing source and test reports are context, not results executed by this design council.
