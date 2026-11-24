"""Parse steering conservatively and apply a core invalidation in one transaction."""
from __future__ import annotations

import json
import re
from datetime import date

from amber_connectors_sdk.tools import ToolFailure

from amber_harness import core

_DATE = re.compile(r"\b(?:need(?:-by)? date|required on[- ]site date)\b", re.I)
_ISO_DATE = re.compile(r"\b\d{4}-\d{2}-\d{2}\b")
TERMINAL_STATUSES = frozenset({"SUCCEEDED", "FAILED", "CANCELLED"})
_HOLD = re.compile(r"\bhold\s+(?:vendor\s+)?([\w-]+)", re.I)
_NEGOTIATE = re.compile(r"\bnegotiat\w*\s+(?:with\s+)?(?:vendor\s+)?([\w-]+)", re.I)


def parse_instruction(text: str) -> dict:
    holds = {item.upper() for item in _HOLD.findall(text)}
    negotiate = {item.upper() for item in _NEGOTIATE.findall(text)}
    if shared := sorted(holds & negotiate):
        return {"parsed_actions": [{"action": "ADD_NOTE", "args": {
            "question": f"Should Amber hold {shared[0]} or negotiate with that vendor?",
        }}], "applied": False}
    candidates = set(_ISO_DATE.findall(text))
    if _DATE.search(text) and len(candidates) == 1 and not holds and not negotiate:
        try:
            value = date.fromisoformat(next(iter(candidates))).isoformat()
        except ValueError as exc:
            raise ToolFailure("INVALID_INPUT", "The requested need date is invalid") from exc
        return {"parsed_actions": [{"action": "PATCH_CONSTRAINT", "args": {"required_on_site_date": value}}],
                "applied": False}
    return {"parsed_actions": [{"action": "ADD_NOTE", "args": {
        "question": "Specify one need date in YYYY-MM-DD form or clarify the requested action.",
    }}], "applied": False}


async def steer(engine, job_id: str, instruction: str, confirm: bool, requested_by: str) -> dict:
    result = parse_instruction(instruction)
    if result["parsed_actions"][0]["action"] != "PATCH_CONSTRAINT":
        return result
    patch = result["parsed_actions"][0]["args"]

    def transaction(connection):
        row = core.job_row(connection, job_id)
        if row["status"] in TERMINAL_STATUSES:
            raise ToolFailure("CONFLICT", f"Job is {row['status']}; steering cannot apply to a finished job",
                              job_id=job_id)
        current = json.loads(row["goal_spec"])
        if all(current.get(key) == value for key, value in patch.items()):
            return {"stale": [], "irreversible": [], "superseded_tickets": []}
        if confirm:
            invalidation = core.apply_constraint_patch(connection, job_id, patch, cause_seq=None, actor=requested_by)
            core.promote_ready(connection, job_id)
            core.refresh_job_status(connection, job_id)
            return invalidation
        connection.execute("SAVEPOINT steer_preview")
        try:
            return core.apply_constraint_patch(connection, job_id, patch, cause_seq=None, actor=requested_by)
        finally:
            connection.execute("ROLLBACK TO steer_preview")
            connection.execute("RELEASE steer_preview")

    state = await engine._tx(transaction)
    return {**result, "applied": confirm, "invalidated_nodes": state["stale"],
            "new_side_effects_requiring_approval": sorted(set(state["irreversible"]) | set(state["superseded_tickets"]))}
