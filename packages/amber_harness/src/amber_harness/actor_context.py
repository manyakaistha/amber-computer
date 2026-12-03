"""Who is making the current inbound request (tenant / project / verified actor), for admission-time authority and budgets.

The identity layer (``amberd.auth.IdentityAuth``) sets ``CURRENT_ACTOR`` around the tool call it has already authenticated
and authorized; amberd's tool functions read it. Unset means "no identity layer in front of this call": with identity
configured that is treated as no authority (fail closed), with identity absent it changes nothing.
"""
from __future__ import annotations

import contextlib
import contextvars
from collections.abc import Iterator
from dataclasses import dataclass


@dataclass(frozen=True)
class ActorScope:
    actor: str          # "user:<id>" or "legacy_static"
    tenant_id: str
    project_id: str | None


CURRENT_ACTOR: contextvars.ContextVar[ActorScope | None] = contextvars.ContextVar("amber_current_actor", default=None)


@contextlib.contextmanager
def acting_as(scope: ActorScope | None) -> Iterator[None]:
    tok = CURRENT_ACTOR.set(scope)
    try:
        yield
    finally:
        CURRENT_ACTOR.reset(tok)
