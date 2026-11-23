"""Injectable clock (E-14). All persisted times are UTC ISO-8601 strings."""
from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Protocol


def iso(dt: datetime) -> str:
    return dt.astimezone(UTC).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


def parse_iso(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


class Clock(Protocol):
    def now(self) -> datetime: ...


class SystemClock:
    def now(self) -> datetime:
        return datetime.now(UTC)


class SimClock:
    """Manually advanced clock for evals ("days of vendor mail in seconds")."""

    def __init__(self, start: datetime | str = "2026-12-01T09:00:00Z") -> None:
        self._t = parse_iso(start) if isinstance(start, str) else start

    def now(self) -> datetime:
        return self._t

    def advance(self, **kw: float) -> datetime:
        self._t = self._t + timedelta(**kw)
        return self._t
