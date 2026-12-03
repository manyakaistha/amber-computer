"""E7 (#41): adaptive planning, typed waits / bounded loops, structural replanning, safe cancel, context discovery and the
frozen held-out suite. All model answers come from committed replay fixtures (``evals/held_out/replay``); no model or CLI
is ever called and every provider key is cleared.

Real code under test: the engine, ledger, receipts, SQLite stores, a real ``SandboxMail`` provider and the real E1
``Authorizer`` (mandates). Only the read tools' DATA is a fixture (``held_out.support.FixtureEndpoint``, served through the
real ``McpCall`` handler). Assertions are on provider rows, ledger rows, receipt rows and event-log rows.

What this does NOT show: that a live model produces the replayed answers (owner gate: ``test_live_held_out_run``), nor that
any job can be planned: eight scenarios and a fixed catalog.
"""
from __future__ import annotations

import asyncio
import json
import sqlite3
import sys
from pathlib import Path

import pytest
from amber_connectors_sdk.protocols import CAPABILITY_CATALOG, PERMISSION_BY_SIDE_EFFECT
from amber_harness import core, receipts
from amber_harness.clock import iso
from amber_harness.core import EngineError
from amber_harness.planner import ir as ir_mod
from amber_harness.planner import revision
from amber_harness.planner.adaptive import deferred_intake_planner, finalize, plan_adaptive
from amber_harness.planner.capabilities import CapabilityCatalog
from amber_harness.planner.catalog_planner import Catalog
from amber_harness.planner.discovery import ArtifactContextSource, Scope, ToolContextSource, discover_context
from amber_harness.planner.plan_validator import ADAPTIVE_TYPES, validate_composed_plan

sys.path.insert(0, str(Path(__file__).resolve().parent))
from held_out import harness, scenarios  # noqa: E402
from held_out.support import SERVERS, Identity, World, default_data, replay_router  # noqa: E402

pytestmark = pytest.mark.anyio


# ------------------------------------------------------------------------------------------------- helpers
def rows(db: Path, sql: str, *a):
    c = sqlite3.connect(db)
    try:
        return c.execute(sql, a).fetchall()
    finally:
        c.close()


def statuses(w: World, job: str) -> dict[str, str]:
    return dict(rows(w.tmp / "harness.db", "SELECT node_id, status FROM dag_nodes WHERE job_id=?", job))


async def open_tickets(eng, job):
    return (await eng.job_state(job))["open_hitl"]


async def approve_open(eng, job, *, who="pm"):
    n = 0
    for t in await open_tickets(eng, job):
        await eng.resolve_hitl(hitl_id=t["hitl_id"], decision_nonce=t["decision_nonce"], decision="approve",
                               option_id="approve", resolved_by=who)
        n += 1
    return n


async def start(w: World, name: str, router, ident: Identity | None = None, *, spec_extra=None):
    """Plan the named scenario through the REAL adaptive pipeline (replay model), then open the job exactly the way
    admission does: tickets (if any) on ``create_job``, the plan on ``submit_plan``."""
    goal, spec, profile, evidence, _ = scenarios.SCENARIOS[name]
    ident = ident or Identity()
    res = await plan_adaptive(goal, {**spec, **(spec_extra or {})}, router, catalog=harness.catalog_for(profile, ident),
                              gate=ident.gate("auditor" if profile == "auditor" else "pm"), endpoints=w.endpoints,
                              available_servers=SERVERS, evidence_text=evidence)
    gs = {**spec, **(spec_extra or {})}
    if res.unresolved_fields:
        gs["unresolved_fields"] = res.unresolved_fields
    job, _ = await w.engine.create_job(goal_text=goal, client_request_id=f"req-{name}-0001", goal_spec=gs,
                                       intake_tickets=res.tickets or None)
    if res.plan is not None:
        await w.engine.submit_plan(job, res.plan)
    return job, res


@pytest.fixture
def router(monkeypatch):
    return replay_router(monkeypatch)


@pytest.fixture
async def world(tmp_path):
    w = World(tmp_path)
    await w.engine.start()
    yield w
    await w.close()


# ================================================================================ F37: capability catalog (from E3)
def test_catalog_is_built_from_the_e3_catalog_and_matches_the_27_planner_reads():
    cat = CapabilityCatalog(SERVERS)
    assert cat.plannable(), "the catalog offers nothing"
    for cap in cat.plannable():
        e3 = CAPABILITY_CATALOG[(cap.server, cap.tool)]
        assert e3.side_effect == cap.side_effect == "read_only"  # only reads are plannable tools
        assert cap.required_permission == e3.required_permission == PERMISSION_BY_SIDE_EFFECT["read_only"]
        assert cap.input_schema is not None and cap.output_def
    old = {f"{s}.{t}" for (s, t) in Catalog(SERVERS)._tools}  # the #27 planner's hand-built view
    assert {c.name for c in cat.plannable()} == old, "the E3-derived catalog must not drift from the #27 read allowlist"
    # an effect is never a planned tool: external_send tools carry the limitation and are not plannable
    send = cat.capability("mcp-email", "send_email")
    assert send and send.side_effect == "external_send" and not send.plannable
    assert any("approval-gated effect node" in x for x in send.limitations)
    manifest = {(m["server"], m["tool"]): m for m in cat.manifest()}
    assert manifest[("mcp-erp", "void_po")]["side_effect"] == "commit" and not manifest[("mcp-erp", "void_po")]["plannable"]


def test_catalog_reports_unavailable_and_unauthorized_capabilities_separately():
    only_erp = CapabilityCatalog({"mcp-erp"})
    assert only_erp.status("mcp-vendor-intel", "vendor_history") == "unavailable_server"
    assert only_erp.status("mcp-erp", "list_vendors") == "available"
    assert only_erp.status("mcp-erp", "list_purchase_orders") == "unknown"
    assert only_erp.status("mcp-erp", "void_po") == "not_plannable"

    class NoRead:
        def permits(self, side_effect):
            return side_effect != "read_only"

    locked = CapabilityCatalog(SERVERS, gate=NoRead())
    assert locked.plannable() == [] and locked.status("mcp-erp", "list_vendors") == "unauthorized"
    gaps = locked.gaps(["mcp-erp.list_vendors", "mcp-erp.list_invoices"])
    assert gaps == {"missing": ["mcp-erp.list_invoices"], "unauthorized": ["mcp-erp.list_vendors"]}
    assert locked.sha256 != CapabilityCatalog(SERVERS).sha256  # the prompt (and replay key) tracks authority


# ================================================================================ F38/F39: IR, validator, bounds
def ok_catalog():
    return CapabilityCatalog(SERVERS)


def ir(*nodes):
    return {"nodes": [{"after": [], **n} for n in nodes]}


def read(i, after=()):
    return {"id": i, "type": "mcp.call", "params": {"server": "mcp-erp", "tool": "list_project_parties", "args": {}},
            "after": list(after)}


def done(*after):
    return {"id": "done", "type": "complete.check", "params": {}, "after": list(after)}


def fin(nodes, goal="Check things for V-A and V-B on 2026-12-20.", spec=None):
    return finalize(ir(*nodes), goal_text=goal, goal_spec=spec or {}, catalog=ok_catalog())


def test_unfamiliar_plan_with_fanout_wait_and_bounded_loop_validates_and_stays_within_every_cap():
    goal, spec, *_ , answer = scenarios.SCENARIOS["a_unfamiliar_job_waits_and_loop"]
    parsed, why = ir_mod.normalize_ir(answer)
    assert parsed is not None, why
    plan, errs = finalize(parsed, goal_text=goal, goal_spec=spec, catalog=ok_catalog())
    assert errs == [] and plan is not None
    types = [n["type"] for n in plan["nodes"]]
    assert types.count("wait.timer") == 2 and types.count("effect.email") == 3 and types.count("hitl.approval") == 3
    ids = {n["id"] for n in plan["nodes"]}
    assert {"hist__v_a", "flags__v_b", "gap__i1", "gap__i2", "nudge_mail__i2"} <= ids
    assert len(plan["nodes"]) <= 60
    # each reminder iteration waits for the previous one: bounded sequential loop, not a parallel blast
    assert ["nudge_mail__i1", "gap__i2"] in plan["edges"] and ["email_pm", "gap__i1"] in plan["edges"]


@pytest.mark.parametrize("nodes,needle", [
    # fan-out wider than the hard cap / its own max_width / over an unquoted id / nested composite
    ([read("p"), {"id": "f", "type": "fanout", "params": {"over": [f"V-{c}" for c in "ABCDEFGHI"], "max_width": 8,
                                                         "body": [{"id": "h", "type": "mcp.call", "params": {
                                                             "server": "mcp-vendor-intel", "tool": "vendor_history",
                                                             "args": {"vendor_id": "$item"}}}]}, "after": ["p"]}, done("f")],
     "exceeds max_width"),
    ([read("p"), {"id": "f", "type": "fanout", "params": {"over": ["V-Z"], "max_width": 2, "body": [
        {"id": "h", "type": "mcp.call", "params": {"server": "mcp-vendor-intel", "tool": "vendor_history",
                                                   "args": {"vendor_id": "$item"}}}]}, "after": ["p"]}, done("f")],
     "not quoted from the goal"),
    ([read("p"), {"id": "f", "type": "fanout", "params": {"over": ["V-A"], "max_width": 1, "body": [
        {"id": "inner", "type": "loop", "params": {"max_iterations": 2, "body": []}}]}, "after": ["p"]}, done("f")],
     "cannot be nested"),
    # loops: bounded iterations only
    ([read("p"), {"id": "l", "type": "loop", "params": {"max_iterations": 6, "body": [
        {"id": "g", "type": "wait.timer", "params": {"purpose": "reminder", "after": {"hours": 1}}}]}, "after": ["p"]}, done("l")],
     "max_iterations must be an integer 1..5"),
    # waits: bounded
    ([read("p"), {"id": "w", "type": "wait.event", "params": {"where": {"kind": "vendor_quote"}}, "after": ["p"]}, done("w")],
     "bounded timeout_after"),
    ([read("p"), {"id": "w", "type": "wait.timer", "params": {"purpose": "deadline", "after": {"days": 91}}, "after": ["p"]},
      done("w")], "at most 90 days"),
    ([read("p"), {"id": "w", "type": "wait.timer", "params": {"purpose": "deadline", "after": {"days": 1},
                                                              "until": "2026-12-20"}, "after": ["p"]}, done("w")],
     "exactly one of after / until"),
    ([read("p"), {"id": "w", "type": "wait.timer", "params": {"purpose": "deadline", "until": "2031-01-01"}, "after": ["p"]},
      done("w")], "not in the goal text"),  # a date the goal never gave is an invented entity
    ([read("p"), {"id": "w", "type": "wait.timer", "params": {"purpose": "nap", "after": {"days": 1}}, "after": ["p"]}, done("w")],
     "purpose must be one of"),
])
def test_validator_enforces_bounds_on_waits_loops_and_fanout(nodes, needle):
    plan, errs = fin(nodes, goal="Check V-A and V-B for Project Alpha on 2026-12-20.")
    assert plan is None and any(needle in e for e in errs), errs


def test_an_effect_unrolled_from_a_loop_body_still_needs_its_own_approval():
    body = [{"id": "m", "type": "effect.email", "params": {"directory": "p", "party_roles": ["Project Manager"],
                                                          "subject": "Reminder", "body_text": "x"}}]
    plan, errs = fin([read("p"), {"id": "l", "type": "loop", "params": {"max_iterations": 2, "body": body}, "after": ["p"]},
                      done("l")], goal="Remind the Project Manager twice.")
    assert plan is None and any(e.startswith("V4") and "not dominated" in e for e in errs), errs
    body.insert(0, {"id": "a", "type": "hitl.approval", "params": {"title": "ok?", "question": "send?"}, "after": ["p"]})
    body[1]["after"] = ["a"]
    plan, errs = fin([read("p"), {"id": "l", "type": "loop", "params": {"max_iterations": 2, "body": body}, "after": ["p"]},
                      done("l")], goal="Remind the Project Manager twice.")
    assert errs == [] and plan is not None


def test_expansion_is_capped_by_the_node_limit():
    def loop(i):
        return {"id": f"l{i}", "type": "loop", "params": {"max_iterations": 5, "body": [
            {"id": f"a{i}", "type": "wait.timer", "params": {"purpose": "reminder", "after": {"hours": 1}}},
            {"id": f"b{i}", "type": "wait.timer", "params": {"purpose": "reminder", "after": {"hours": 1}}, "after": [f"a{i}"]}]},
            "after": ["p"]}
    nodes = [read("p")] + [loop(i) for i in range(7)] + [done(*[f"l{i}" for i in range(7)])]
    plan, errs = fin(nodes, goal="Wait a lot.")
    assert plan is None and any("exceeds the limit of 60" in e for e in errs), errs
    clash = [read("p"), {**loop(1), "id": "x"}, {**loop(1), "id": "y"}, done("x", "y")]
    plan, errs = fin(clash, goal="Wait a lot.")
    assert plan is None and any("duplicate node id after expansion" in e for e in errs), errs


# ================================================================================ planning outcomes (replay model)
def templates_state():
    import hashlib
    from amber_harness.templates import load_templates
    d = Path(__file__).resolve().parents[1] / "config" / "templates"
    files = {p.name: hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest() for p in sorted(d.glob("*"))}
    return sorted(load_templates(d)), files


async def test_replayed_unfamiliar_job_plans_without_template_edits(router, world):
    before = templates_state()
    assert "generic" not in before[0]  # no template exists for this job type
    job, res = await start(world, "a_unfamiliar_job_waits_and_loop", router)
    assert res.outcome == "PLANNED" and res.plan and not res.tickets
    assert (await world.engine.job_state(job))["plan_version"] == 1
    assert templates_state() == before  # ...and none was added or edited to make it plan


async def test_missing_capability_is_a_structured_capability_gap_handoff_not_a_silent_failure(router, world):
    job, res = await start(world, "b_missing_capability", router)
    assert res.outcome == "CAPABILITY_GAP" and res.plan is None
    assert res.missing_capabilities == ["mcp-erp.list_invoices", "mcp-erp.list_purchase_orders"] or \
        sorted(res.missing_capabilities) == ["mcp-erp.list_invoices", "mcp-erp.list_purchase_orders"]
    [t] = res.tickets
    assert t["detail"]["kind"] == "CAPABILITY_GAP" and t["detail"]["missing_capabilities"]
    st = await world.engine.job_state(job)
    assert st["node_counts"] == {} and [h["trigger_type"] for h in st["open_hitl"]] == ["MISSING_DATA"]
    assert "CAPABILITY_GAP" in st["open_hitl"][0]["title"]
    assert world.mail_count() == 0 and rows(world.tmp / "harness.db", "SELECT COUNT(*) FROM idempotency_ledger") == [(0,)]


async def test_an_actor_without_send_permission_gets_an_unauthorized_capability_gap_never_a_plan(router, world):
    job, res = await start(world, "b_unauthorized_effect", router)
    assert res.outcome == "CAPABILITY_GAP" and res.plan is None
    assert res.unauthorized_capabilities == ["mcp-email.send_email"]
    assert any(e.startswith("V9") for e in res.errors)
    assert (await world.engine.job_state(job))["node_counts"] == {}


async def test_planner_unavailable_and_garbage_answers_fall_back_to_the_gap_ticket(world, monkeypatch):
    res = await plan_adaptive("do something", {"job_type": "generic", "objective": "x"}, None, available_servers=SERVERS)
    assert res.outcome == "PLANNER_UNAVAILABLE" and res.tickets[0]["detail"]["kind"] == "CAPABILITY_GAP"

    class Junk:
        async def complete(self, **kw):
            from amber_specialist_common.llm import LlmResult, LlmUsage
            return LlmResult({"outcome": "PLAN", "nodes": "x"}, LlmUsage())
    res = await plan_adaptive("do something", {"job_type": "generic", "objective": "x"}, Junk(), available_servers=SERVERS)
    assert res.outcome == "INVALID_OUTPUT" and res.plan is None and res.tickets


async def test_unguarded_contradictory_specialists_are_rejected_by_the_validator(router, world):
    job, res = await start(world, "c_contradiction_unguarded", router)
    assert res.outcome == "REJECTED" and res.plan is None
    assert any(e.startswith("V11") and "check.evidence" in e for e in res.errors), res.errors
    assert (await world.engine.job_state(job))["node_counts"] == {}


# ================================================================================ run a planned unfamiliar job end to end
async def test_unfamiliar_job_runs_waits_days_and_sends_each_effect_once_only_after_its_approval(router, world):
    eng = world.engine
    job, res = await start(world, "a_unfamiliar_job_waits_and_loop", router)
    await eng.run_until_quiescent()
    assert world.mail_count() == 0, "nothing may be sent before the first approval"
    assert [t["title"] for t in await open_tickets(eng, job)] == ["Approve go/no-go request to the Project Manager"]
    await approve_open(eng, job)
    await eng.run_until_quiescent()
    assert world.mail_count() == 1 and json.loads(world.mail_rows()[0][0]) == ["pat@owner.example"]
    st = statuses(world, job)
    assert st["gap__i1"] == "WAITING" and st["email_pm"] == "SUCCEEDED"
    [(wake,)] = rows(world.tmp / "harness.db", "SELECT wake_at FROM waits WHERE node_id='gap__i1' AND status='OPEN'")
    assert wake > iso(world.clock.now())  # a durable timer, not a poll
    world.clock.advance(days=2)
    await eng.run_until_quiescent()
    assert statuses(world, job)["gap__i1"] == "WAITING" and world.mail_count() == 1
    world.clock.advance(days=1, minutes=1)
    for expected_mail in (2, 3):
        await eng.run_until_quiescent()
        [t] = await open_tickets(eng, job)
        assert "reminder" in t["title"].lower() and world.mail_count() == expected_mail - 1  # approval gates each reminder
        await approve_open(eng, job)
        await eng.run_until_quiescent()
        assert world.mail_count() == expected_mail
        world.clock.advance(days=3, minutes=1)
    await eng.run_until_quiescent()
    st = await eng.job_state(job)
    assert st["status"] == "SUCCEEDED", st["summary"]
    to = [json.loads(r[0]) for r in world.mail_rows()]
    assert to == [["pat@owner.example"], ["sam@gc.example"], ["sam@gc.example"]]  # 1 PM email + exactly 2 bounded reminders
    assert rows(world.tmp / "harness.db", "SELECT COUNT(*) FROM idempotency_ledger WHERE status='COMMITTED'") == [(3,)]
    assert (await eng.store.read(lambda c: core.verify_resume(c, job)))  # fold(events) == projections


async def test_contradictory_specialists_open_an_evidence_conflict_ticket_and_a_rejection_sends_nothing(router, world):
    eng = world.engine
    job, res = await start(world, "c_contradiction_guarded", router)
    assert res.outcome == "PLANNED"
    await eng.run_until_quiescent()
    st = await eng.job_state(job)
    assert [t["trigger_type"] for t in st["open_hitl"]] == ["EVIDENCE_CONFLICT"], st["summary"]
    assert "need date" in st["open_hitl"][0]["question"] and "2026-12-20" in st["open_hitl"][0]["question"]
    assert statuses(world, job)["ask"] == "PENDING"  # the approval is not even reachable yet
    t = st["open_hitl"][0]
    await eng.resolve_hitl(hitl_id=t["hitl_id"], decision_nonce=t["decision_nonce"], decision="reject", resolved_by="pm")
    await eng.run_until_quiescent()
    st = await eng.job_state(job)
    assert st["status"] == "FAILED" and world.mail_count() == 0
    assert statuses(world, job)["agree"] == "FAILED" and statuses(world, job)["send"] == "PENDING"
    assert rows(world.tmp / "harness.db", "SELECT COUNT(*) FROM dispatch_receipts") == [(0,)]


async def test_agreeing_specialists_pass_the_check_silently(router, tmp_path):
    w = World(tmp_path, data=default_data(vendor_need_date="2026-12-20"))  # the vendor agrees with the schedule
    await w.engine.start()
    try:
        job, _ = await start(w, "c_contradiction_guarded", router)
        await w.engine.run_until_quiescent()
        assert [t["title"] for t in await open_tickets(w.engine, job)] == ["Approve need-date email"]
        await approve_open(w.engine, job)
        await w.engine.run_until_quiescent()
        assert (await w.engine.job_state(job))["status"] == "SUCCEEDED" and w.mail_count() == 1
        assert rows(tmp_path / "harness.db", "SELECT COUNT(*) FROM hitl_requests WHERE trigger_type='EVIDENCE_CONFLICT'") == [(0,)]
    finally:
        await w.close()
