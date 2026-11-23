"""Load the Monte Carlo model: the packaged scenario fixture, or a ``sha256:`` blob holding a scenario-shaped subset
(``{"schedule_model": {...}, "vendors": [{"vendor_id", "history": {"mean_slip_weeks"}}]}``) from the shared BlobStore."""
from __future__ import annotations

import json
from pathlib import Path

from amber_connectors_sdk.blobs import BlobStore
from amber_connectors_sdk.tools import ToolFailure

from mcp_schedule_risk.fixture import load_scenario
from mcp_schedule_risk.montecarlo import ScheduleModel

DEFAULT_MODEL = "scenario_alpha"


def load_model(model_ref: str | None, *, fixture: str | Path | None, blobs: BlobStore) -> ScheduleModel:
    if model_ref in (None, DEFAULT_MODEL):
        return ScheduleModel.from_scenario(load_scenario(fixture))
    if model_ref.startswith("sha256:"):
        try:
            doc = json.loads(blobs.get(model_ref))
            return ScheduleModel.from_scenario(doc)
        except FileNotFoundError as e:
            raise ToolFailure("NOT_FOUND", f"model_ref {model_ref} is not in the blob store") from e
        except (ValueError, KeyError, TypeError) as e:
            raise ToolFailure("INVALID_INPUT", f"model_ref {model_ref} is not a scenario-shaped schedule model: {e!r}") from e
    raise ToolFailure("INVALID_INPUT", f"unknown model_ref {model_ref!r}: use 'scenario_alpha' or a sha256: artifact id")
