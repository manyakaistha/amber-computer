"""Bind assistant decisions to the exact packet and recheck inside the HITL write."""

import json
import re
from contextvars import ContextVar

from amber_harness import core, receipts
from amber_harness.clock import iso
from amber_harness.engine import _deferred_plan
from amber_harness.events import canonical, sha256_hex
from amber_harness.planner.adaptive import deferred_intake_planner

from amberd import assistant_store as state

CONFIRM = re.compile(r"(?:confirm|yes,? approve|approve it)[.!]?", re.IGNORECASE)
_DELEGATE = re.compile(
    r"(?:please\s+)?(?:(?:handle it|do it end to end)(?:\s*(?::|,)\s*|\s+and\s+)|go ahead(?:\s+and\s+|,\s*))(?P<instruction>.+)",
    re.IGNORECASE | re.DOTALL,
)
_NEGATION = re.compile(
    r"\?|\b(?:not|never|wait|hold|unless|no|without|stop|cancel)\b|\b\w+n['’]t\b",
    re.IGNORECASE,
)


def delegated_instruction(message):
    message = message.strip()
    match = _DELEGATE.fullmatch(message)
    return match["instruction"] if match and not _NEGATION.search(message) else ""


def delegates_start(instruction, binding):
    match = re.fullmatch(r"start(?: a job)?\s*:\s*(.+)", instruction, re.IGNORECASE | re.DOTALL)
    # A start-job card can carry planner overrides. Keep auto-start limited to
    # the literal goal so parsed or defaulted overrides require a deliberate tap.
    return bool(match and match[1].strip() == binding["goal"] and not binding["goal_overrides"])


def delegates_answer(instruction, patch):
    field, value = next(iter(patch.items()))
    match = re.fullmatch(
        rf"(?:(?:answer|submit)\s+)?{re.escape(field)}\s*:\s*(.+)",
        instruction, re.IGNORECASE | re.DOTALL,
    )
    if not match or answer_patch(instruction, field) != patch:
        return False
    values = value if isinstance(value, list) else [value]
    return all(str(item) in match[1] for item in values)


APPROVE = re.compile(r"(?:please\s+)?(?:(?:stage|prepare)\b.*\b(?:approv\w*|award)\b|approve\b)", re.IGNORECASE)
ACTION_BODY_LIMIT = 16_000
RESOLUTION_GUARD = ContextVar("assistant_resolution_guard", default=None)


def stale():
    return core.EngineError("STALE", "The review changed. Request a fresh review before confirming.")


def ticket_binding(c, ticket):
    node = c.execute(
        "SELECT status FROM dag_nodes WHERE job_id=? AND node_id=?", (ticket["job_id"], ticket["node_id"])
    ).fetchone()
    job = core.job_row(c, ticket["job_id"])
    if (ticket["status"] != "OPEN" or job["status"] == "CANCELLED"
            or (node and node["status"] in ("STALE", "CANCELLED"))
            or not core.reads_current(c, ticket["job_id"], ticket["node_id"])):
        return None
    evidence = [
        ticket[key] for key in ("title", "question", "options", "proposed_diff", "citation_ids", "context_ref")
    ]
    evidence.extend([
        job["plan_version"], job["goal_spec"],
        receipts.evidence_revision(c, ticket["job_id"], ticket["node_id"]),
    ])
    return {
        "request_id": ticket["hitl_id"], "job_id": ticket["job_id"],
        "nonce": ticket["decision_nonce"], "evidence_hash": sha256_hex(canonical(evidence)),
    }


def checked_ticket(c, binding):
    row = c.execute("SELECT * FROM hitl_requests WHERE hitl_id=?", (binding["request_id"],)).fetchone()
    if row is None or ticket_binding(c, row) != {key: binding[key] for key in (
        "request_id", "job_id", "nonce", "evidence_hash",
    )}:
        raise stale()
    return row


async def resolve_hitl(engine, **args):
    """Registered HITL tool implementation, including the optional assistant transaction guard."""
    guard = RESOLUTION_GUARD.get()
    if guard is None:
        return await engine.resolve_hitl(**args)

    owner, thread_id, action_id, binding, typed = guard
    deferred = await engine.store.read(lambda c: _deferred_plan(c, args["hitl_id"]))
    planner = engine.intake_planner
    if deferred is not None:
        planner = deferred_intake_planner(
            deferred, engine.authority_gate(job_id=binding["job_id"], actor=args["resolved_by"])
        )

    def resolve(c):
        row = state.action_row(c, owner, thread_id, action_id)
        action = json.loads(row["action"])
        expected = "confirming" if typed else "staged"
        if row["state"] == "done" or (action["money"] and row["state"] != expected):
            raise core.EngineError("STALE_NONCE", "Confirmation is no longer pending")
        if typed and state.pending_money(c, owner, thread_id):
            raise core.EngineError("STALE_NONCE", "There must be exactly one pending confirmation")
        try:
            checked_ticket(c, binding)
        except core.EngineError as exc:
            if exc.code != "STALE":
                raise
            raise core.EngineError("STALE_NONCE", str(exc)) from exc
        result = core.resolve_hitl(
            c, **args, now=iso(engine.clock.now()), intake_planner=planner,
            known_types=set(engine.handlers), side_effecting_types=engine.side_effecting_types(),
        )
        dispatch = [dict(r) for r in c.execute(
            """SELECT receipt_id, effect_node_id, request_hash FROM dispatch_receipts
               WHERE hitl_id=? ORDER BY receipt_id""", (args["hitl_id"],)
        )]
        receipt = {
            **result, "receipt_id": action_id, "action_id": action_id,
            "kind": action["kind"], "dispatch_receipts": dispatch,
        }
        c.execute("UPDATE assistant_actions SET state='done', receipt=? WHERE id=?",
                  (json.dumps(receipt), action_id))
        return result

    return await engine._tx(resolve)


_ANSWER_FIELDS = frozenset({
    "package_id", "spec_section", "budget_cap_usd", "order_by_date",
    "required_on_site_date", "vendor_pool",
})


def answer_patch(message, field):
    if field not in _ANSWER_FIELDS:
        return None
    match = re.search(rf"\b{re.escape(field)}\s*:\s*([^\r\n;]+)", message, re.IGNORECASE)
    if not match:
        return None
    raw = match[1].strip()
    try:
        value = json.loads(raw)
    except ValueError:
        value = raw
    if field == "budget_cap_usd":
        if type(value) is not int or value <= 0:
            return None
    elif field == "vendor_pool":
        if value == "PREQUALIFIED":
            return {field: value}
        if not isinstance(value, list) or not value or len(value) > 32:
            return None
        if any(not isinstance(item, str) or not 0 < len(item) <= 200 for item in value):
            return None
    elif not isinstance(value, str) or not 0 < len(value) <= 300:
        return None
    return {field: value}


def plain_summary(text):
    text = re.sub(r"[#*`_\[\]<>]", "", " ".join(text.split()))
    sentences = re.split(r"(?<=[.!?])\s+", text, maxsplit=2)
    return " ".join(state.short(sentence, 140) for sentence in sentences[:2]).strip()


def review(ticket, action):
    facts = list(dict.fromkeys(value for value in (ticket["title"], ticket["question"]) if value))
    packet = json.loads(ticket["proposed_diff"] or "null")
    effects = packet.get("effects", []) if isinstance(packet, dict) else []
    for effect in effects:
        if isinstance(effect, dict) and effect.get("action") == "create_po_draft":
            facts.append("The approval releases a purchase order draft.")
            break
    citations = json.loads(ticket["citation_ids"] or "[]")
    return {"facts": facts, "consequence": action["consequence"], "citation_ids": citations}
