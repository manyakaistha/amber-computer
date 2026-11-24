"""Ground structured planner fields in the goal text before compiling."""
from __future__ import annotations

import re
from datetime import date
from time import perf_counter
from typing import Any

from amber_schemas.validate import _ref_closure
from jsonschema import Draft202012Validator

from amber_harness.llm import LlmUnavailable

_FIELD_TYPES = {
    "package_id": "string", "spec_section": "string", "budget_cap_usd": "integer",
    "order_by_date": "string", "required_on_site_date": "string", "vendor_pool": "array",
}


def goal_validator() -> Draft202012Validator:
    defs = _ref_closure("GoalSpec")
    return Draft202012Validator({**defs["GoalSpec"], "$defs": defs},
                                format_checker=Draft202012Validator.FORMAT_CHECKER)


_DATE_FIELDS = frozenset({"order_by_date", "required_on_site_date"})


def _grounded(name: str, value: Any, text: str) -> bool:
    if name == "budget_cap_usd":
        # Decimals are captured so "$250.50" can never ground a cap of 250.
        return any(float(n.replace(",", "")) == value for n in re.findall(r"\$\s*(\d[\d,]*(?:\.\d+)?)", text))
    if name in _DATE_FIELDS:
        # Only an ISO date copied from the request grounds a date field; "May 10" stays unresolved.
        try:
            return isinstance(value, str) and date.fromisoformat(value).isoformat() == value and value in text
        except ValueError:
            return False
    if name == "vendor_pool":
        return bool(value) and all(re.search(rf"(?<![\w-]){re.escape(v)}(?![\w-])", text, re.I) for v in value)
    return isinstance(value, str) and bool(value) and value.casefold() in text.casefold()


async def parse_goal(text: str, overrides: dict, templates: dict, router=None) -> tuple[dict, Any | None]:
    goal = {"job_type": "generic", "objective": text[:2000]}
    # Conservative local intent detection still permits an offline setup.
    lowered = text.casefold()
    if "submittal" in lowered and any(word in lowered for word in ("chase", "overdue", "late")):
        goal["job_type"] = "chase_late_submittals"
    elif re.search(r"\b(?:procure|purchase)\b", lowered):
        goal["job_type"] = "procure_package"

    usage = None
    if router is not None and "job_type" not in overrides:
        fields = {}
        for name, kind in _FIELD_TYPES.items():
            typed = {"type": [kind, "null"]}
            if kind == "array":
                typed["items"] = {"type": "string"}
            fields[name] = typed
        schema = {"type": "object", "properties": {
            "job_type": {"type": "string", "enum": sorted(set(templates) | {"generic"})}, **fields,
        }, "required": ["job_type", *fields], "additionalProperties": False}
        started = perf_counter()
        try:
            result = await router.complete(
                system="Classify the user's request. Copy only grounded goal fields. Use null for missing values.",
                messages=[{"role": "user", "content": text}], schema=schema,
            )
        except LlmUnavailable:
            result = None
        if result is not None:
            # The call was made and billed even when its reply is unusable, so its usage is always reported.
            usage = (result.usage, int((perf_counter() - started) * 1000))
        if result is not None and Draft202012Validator(schema).is_valid(result.data):
            candidate = result.data
            # A confident local classification wins over the model; the model only fills a generic intent.
            if goal["job_type"] == "generic":
                goal["job_type"] = candidate["job_type"]
            dropped = []
            for name in fields:
                value = candidate.get(name)
                if value is None:
                    continue
                if _grounded(name, value, text):
                    goal[name] = value
                else:
                    dropped.append(name)
            if dropped:
                goal["unresolved_fields"] = sorted(dropped)
    return {**goal, **overrides}, usage
