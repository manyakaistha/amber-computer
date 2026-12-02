"""Small socketless probes of the pinned planner, MCP handlers, and engine."""
import asyncio
import json
import os
import tempfile
from pathlib import Path

from mcp import Client

from amber_connectors_sdk.sandbox_mail import SandboxMail
from amber_harness.engine import Engine
from amber_harness.llm import MODEL, ReplayCache, request_key
from amber_harness.nodes import BUILTIN_HANDLERS
from amber_harness.planner.goals import _FIELD_TYPES, parse_goal
from amber_harness.store import HarnessStore
from amber_harness.templates import Template, TemplateError, compile_template, load_templates
from amberd.server import build_server


DELIVERY = ("For Project Alpha, collect delivery confirmations for every open purchase order due in the next 30 days, "
            "flag any without a confirmed ship date, and draft a status summary for the PM.")
CHASE = "Chase every submittal more than a week late, update the log as vendors reply, and tell me which ones put the schedule at risk"
CASES = [
    ("procure_package", "Procure package SWGR for the data hall under $450,000."),
    ("procure_package", "Purchase AHU-7 by 2027-03-15."),
    ("procure_package", "Buy the 2 MW standby generator for Plant 4."),
    ("procure_package", "Place an order for twenty isolation valves for the chilled-water skid."),
    ("procure_package", "Source and award the rooftop air-handler package to a compliant supplier."),
    ("chase_late_submittals", CHASE),
    ("chase_late_submittals", "Find overdue steel shop drawing submittals and follow up with the fabricator."),
    ("chase_late_submittals", "Follow up with the engineer on submittals stuck in review for 12 days."),
    ("chase_late_submittals", "Nudge the architect about outstanding firestop mockup approvals."),
    ("rfq_round", "Request competitive bids for precast panels from V-A and V-B."),
    ("generic", DELIVERY),
    ("generic", "Draft an RFI for the slab opening shown on S-212 but omitted on M-103."),
    ("generic", "Chase the overdue RFI on the submittal routing procedure without changing the submittal log."),
    ("generic", "Track inbound generator shipments and flag trucks that miss their booked delivery slots."),
    ("generic", "Compile the O&M manuals and warranties for the building handover package."),
    ("generic", "Reconcile change order CO-017 with the existing purchase order and quantify the delta."),
    ("generic", "Verify completion photos for open punch-list items on Level 2."),
    ("generic", "Review the electrical subcontractor's pay application against stored-material invoices."),
    ("generic", "Do not purchase anything. Reconcile the warehouse count for conduit."),
    ("generic", "Calculate submittal review slates for next week's owner meeting."),
]


def show(label, value):
    print(label, json.dumps(value, sort_keys=True))


async def rpc(client, tool, **args):
    return (await client.call_tool(tool, args)).structured_content


async def create(client, key, text, overrides=None):
    return await rpc(client, "create_procurement_job", goal_text=text,
                     client_request_id="w2-audit-" + key, **({"goal_overrides": overrides} if overrides else {}))


async def snapshot(client, label, env):
    if env["status"] == "ERROR":
        show(label, [env["status"], env["error"]["code"], env["error"]["message"]])
        return
    res = env["result"]
    out = await rpc(client, "get_job_state", job_id=res["job_id"])
    state = out["result"]
    show(label, [env["status"], res["created"], res["goal_spec"]["job_type"],
                 res["goal_spec"].get("unresolved_fields", []), state["status"],
                 state["plan_version"], state["node_counts"], state["waiting_on"], state["open_hitl"]])


def record(cache, templates, text, **reply):
    fields = {name: {"type": [kind, "null"]} for name, kind in _FIELD_TYPES.items()}
    fields["vendor_pool"]["items"] = {"type": "string"}
    schema = {"type": "object", "properties": {
        "job_type": {"type": "string", "enum": sorted(set(templates) | {"generic"})}, **fields},
        "required": ["job_type", *fields], "additionalProperties": False}
    key = request_key(MODEL, "Classify the user's request. Copy only grounded goal fields. Use null for missing values.",
                      [{"role": "user", "content": text}], schema)
    cache.put(key, {"response": {**dict.fromkeys(fields), **reply}})


async def main(root):
    for name in ("AMBER_LLM_PROVIDERS", "AMBER_ANTHROPIC_MODEL", "AMBER_LLM_RECORD",
                 "ANTHROPIC_API_KEY", "OPENAI_API_KEY"):
        os.environ.pop(name, None)
    os.environ["AMBER_LLM_REPLAY_DIR"] = str(root / "replay")
    templates = load_templates("config/templates")
    print("case | human intent | parsed type | template compile | request")
    for i, (expected, request) in enumerate(CASES, 1):
        goal, _ = await parse_goal(request, {}, templates, router=None)
        actual = goal["job_type"]
        try:
            compiled = f"{len(compile_template(templates[actual], goal)['nodes'])} nodes" if actual in templates else "no template"
        except TemplateError as e:
            compiled = "missing " + ", ".join(e.missing)
        print(f"{i:02} | {expected} | {actual} | {compiled} | {request}")

    for kind, template in (
        ("empty_probe", Template("empty_probe", "empty audit fixture", [], {}, [])),
        ("no_handler_probe", Template("no_handler_probe", "unknown handler fixture", [], {},
                                      [{"id": "n", "type": "audit.unregistered"}])),
        ("bad_derived_probe", Template("bad_derived_probe", "unsupported rule fixture", [], {"x": {"no_rule": 1}},
                                       [{"id": "n", "type": "derive"}])),
        ("cycle_probe", Template("cycle_probe", "cyclic audit fixture", [], {},
                                 [{"id": "n", "type": "derive", "after": ["n"]}])),
    ):
        templates[kind] = template
    # These tests supply no outbound endpoints. The RFQ check only uses local SandboxMail.
    store = HarnessStore(root / "h.db", take_lock=False)
    mail = SandboxMail(root / "mail.db")
    engine = Engine(store, handlers=BUILTIN_HANDLERS, connectors={"email": mail})
    async with Client(build_server(engine, templates=templates, servers_cfg=[])) as client:
        await snapshot(client, "offline_unknown", await create(client, "unknown", CASES[11][1]))
        await snapshot(client, "offline_literal_chase", await create(client, "chase", CHASE))
        await snapshot(client, "explicit_unknown_override", await create(
            client, "unknown-override", DELIVERY, {"job_type": "expedite_delivery", "objective": DELIVERY}))
        for name in ("empty_probe", "no_handler_probe", "bad_derived_probe", "cycle_probe"):
            await snapshot(client, name, await create(client, name, name, {"job_type": name, "objective": name}))
        show("durable_fixture_rows", await store.read(lambda c: [
            list(r) for r in c.execute("SELECT client_request_id,status,plan_version FROM jobs WHERE client_request_id LIKE '%probe' ORDER BY 1")
        ]))
        await engine.start()
        await engine.run_until_quiescent()
        await snapshot(client, "literal_after_boot_and_tick", await create(client, "chase", CHASE))

        retry = await create(client, "unknown", "Request an RFQ round for V-A and V-B.",
                             {"job_type": "rfq_round", "objective": "Request an RFQ round.", "vendor_pool": ["V-A", "V-B"]})
        await snapshot(client, "same_id_changed_payload", retry)
        job_id = retry["result"]["job_id"]
        try:
            await engine.submit_plan(job_id, {"nodes": [{"id": "new", "type": "derive"}]})
        except Exception as exc:
            show("resubmit_running", [getattr(exc, "code", None), str(exc)])
        show("resubmit_if_absent", await engine.submit_plan(job_id, {"nodes": [{"id": "new", "type": "derive"}]},
                                                           if_absent=True))
        await engine.run_until_quiescent()
        state = (await rpc(client, "get_job_state", job_id=job_id))["result"]
        gate = state["open_hitl"][0]
        result = await rpc(client, "resolve_hitl_approval", hitl_id=gate["hitl_id"],
                           decision_nonce=gate["decision_nonce"], decision="edit", resolved_by="audit-fixture",
                           constraint_patch={"vendor_pool": ["V-A", "V-B", "V-C", "V-D"]})
        show("patch_result", [result["status"], result["result"]["status"], result["result"]["invalidated_nodes"]])
        await engine.run_until_quiescent()
        show("patched_goal_vs_dag", await store.read(lambda c: [
            json.loads(c.execute("SELECT goal_spec FROM jobs WHERE job_id=?", (job_id,)).fetchone()[0])["vendor_pool"],
            [list(r) for r in c.execute("SELECT node_id,status,output_ref IS NOT NULL FROM dag_nodes WHERE job_id=? ORDER BY 1", (job_id,))],
            [list(r) for r in c.execute("SELECT wait_kind,status,quorum_n,wake_at FROM waits WHERE job_id=? ORDER BY wait_kind", (job_id,))],
        ]))
        sender_ref = await store.read(lambda c: c.execute(
            "SELECT external_ref FROM idempotency_ledger WHERE job_id=? AND node_id='rfq_send:V-A'",
            (job_id,)).fetchone()[0])
        for rev in (1, 2):
            result = await rpc(client, "submit_external_event", event_kind="vendor_email", job_id=job_id,
                               dedupe_key=f"non-quote-{rev}", payload={
                                   "kind": "status_only", "vendor_id": "V-A", "in_reply_to": sender_ref,
                                   "artifacts": [{"logical_name": "status-only", "revision": str(rev),
                                                  "content": f"Status-only acknowledgment, revision {rev}."}],
                               })
            await engine.run_until_quiescent()
            state = (await rpc(client, "get_job_state", job_id=job_id))["result"]
            show(f"non_quote_revision_{rev}", [result["status"], state["status"], state["plan_version"],
                                                state["node_counts"], state["waiting_on"]])
        show("causal_outputs", await store.read(lambda c: [list(r) for r in c.execute(
            "SELECT node_id,status,output_ref IS NOT NULL FROM dag_nodes WHERE job_id=? ORDER BY 1", (job_id,))]))

    os.environ["AMBER_LLM_PROVIDERS"] = "anthropic"
    cache = ReplayCache()
    record(cache, templates, DELIVERY, job_type="generic")
    record(cache, templates, CASES[11][1], job_type="expedite_delivery")
    rfq = "Request competitive bids for precast panels from V-A and V-B."
    record(cache, templates, rfq, job_type="rfq_round", vendor_pool=["V-A", "V-B"], order_by_date="2027-03-15")
    async with Client(build_server(engine, templates=templates, servers_cfg=[])) as client:
        await snapshot(client, "router_valid_generic_cannot_override_local", await create(client, "router-local", DELIVERY))
        await snapshot(client, "router_out_of_enum", await create(client, "router-out", CASES[11][1]))
        await snapshot(client, "router_known_with_dropped_date", await create(client, "router-known", rfq))
        await snapshot(client, "router_cache_miss", await create(client, "router-miss", CASES[15][1]))
    # Shape and handler-name validation only. Never tick this isolated validation job.
    sample = Template("generated_probe", "model-shaped template fixture", [], {}, [
        {"id": "mail", "type": "email.send", "params": {"to_addrs": "wrong-type"}},
    ])
    sample_spec = {"job_type": sample.job_type, "objective": sample.description}
    sample_plan = compile_template(sample, sample_spec)
    sample_job_id, _ = await engine.create_job(goal_text=sample.description, goal_spec=sample_spec,
                                               client_request_id="w2-audit-validation-only")
    show("compiler_and_submit_accept_missing_gate_and_invalid_arguments",
         [sample_plan, await engine.submit_plan(sample_job_id, sample_plan)])
    await engine.close()
    mail.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="amber-w2-audit-") as path:
        asyncio.run(main(Path(path)))
