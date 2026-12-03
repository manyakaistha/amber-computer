"""SANDBOX-ONLY fault injection: make the next outbound send(s) end in UNKNOWN_OUTCOME.

Purpose: prove the Mission Control reconcile UI reproducibly in the local demo. The stock sandbox cannot produce an
UNKNOWN_OUTCOME (``McpLedgeredConnector`` never raises ``outcome_unknown`` and has no probe), so this wraps
``engine.connectors["email"]`` and, while armed, simulates the realistic "provider committed, answer lost" case.

Opt-in only: ``install_sandbox_faults`` does nothing unless ``AMBER_SANDBOX_FAULTS=<path to a JSON control file>`` is set,
and only ``scripts/demo.py --sandbox-faults`` sets it. It REFUSES (raises ``SandboxFaultsRefused``) when any real-mail or
enterprise configuration is present: ``AMBER_IDENTITY_DB`` or ``AMBER_GMAIL_DB`` set, a non-loopback ``mcp-email``
endpoint, or an email connector that is not the sandbox one. The sandbox provider cannot be detected more reliably than
that, so the check is deliberately strict.

Control file (written by ``demo.py`` and by this module, always under a lock and via atomic rename)::

    {"unknown_sends": N, "parked": [...keys], "released": [...keys], "attempts": {key: sends}}

Each COMMIT send atomically consumes one arm (N > 0), then calls the REAL sandbox mcp-email (the mail IS delivered) and
raises an exception carrying ``outcome_unknown = True``: exactly the contract ``ledger.side_effect`` parks as
UNKNOWN_OUTCOME (the engine then opens the "Reconcile uncertain send" ticket and never re-sends on its own).
"""
from __future__ import annotations

import json
import logging
import os
import time
from collections.abc import Mapping
from contextlib import contextmanager
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

log = logging.getLogger("amberd.sandbox_faults")
ENV = "AMBER_SANDBOX_FAULTS"
SEND_ACTIONS = ("send_email", "send_rfq", "send_clarification", "send_reminder")
_LOOPBACK = {"127.0.0.1", "localhost", "::1"}


class SandboxFaultsRefused(RuntimeError):
    """The fault wrapper was requested in a configuration that is not the local sandbox."""


class SandboxOutcomeUnknown(Exception):
    """The send left and (simulated) the answer was lost. ``outcome_unknown`` is the ledger's contract: never re-send."""

    outcome_unknown = True


# ------------------------------------------------------------------------------------------------- control file
@contextmanager
def _locked(path: Path, *, timeout: float = 10.0, stale: float = 30.0):
    """Cross-process mutex: an exclusive-create lock file next to the control file (works on Windows and POSIX)."""
    lock = path.with_name(path.name + ".lock")
    deadline = time.monotonic() + timeout
    while True:
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.close(fd)
            break
        except (FileExistsError, PermissionError):
            # Windows: creating a file whose previous holder is mid-unlink (delete pending) raises PermissionError,
            # not FileExistsError. Both mean "held by someone else": wait, never fail the send.
            try:
                if time.time() - lock.stat().st_mtime > stale:
                    lock.unlink()
                    continue
            except OSError:
                pass
            if time.monotonic() > deadline:
                raise TimeoutError(f"sandbox fault control file is locked: {lock}")
            time.sleep(0.01)
    try:
        yield
    finally:
        try:
            lock.unlink()
        except OSError:
            pass


def _read(path: Path) -> dict[str, Any]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):  # absent or unreadable JSON = nothing armed. Any other OSError propagates:
        # treating a transiently locked file as empty would let the next write erase outstanding arms.
        return {"unknown_sends": 0, "parked": [], "released": [], "attempts": {}}
    n = data.get("unknown_sends", 0)
    att = data.get("attempts", {})
    return {"unknown_sends": n if isinstance(n, int) and n > 0 else 0,
            "parked": [k for k in data.get("parked", []) if isinstance(k, str)],
            "released": [k for k in data.get("released", []) if isinstance(k, str)],
            "attempts": {k: v for k, v in att.items() if isinstance(k, str) and isinstance(v, int)}}


def _write(path: Path, state: dict[str, Any]) -> None:
    tmp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    tmp.write_text(json.dumps(state), encoding="utf-8")
    os.replace(tmp, path)  # atomic rename: a reader never sees a half-written file


def arm(path: str | Path, n: int) -> int:
    """Add ``n`` arms (n >= 1) and return the armed count now outstanding."""
    path = Path(path)
    if n < 1:
        raise ValueError("n must be >= 1")
    with _locked(path):
        state = _read(path)
        state["unknown_sends"] += n
        _write(path, state)
        return state["unknown_sends"]


def armed(path: str | Path) -> int:
    path = Path(path)
    with _locked(path):
        return _read(path)["unknown_sends"]


def init_control_file(path: str | Path) -> None:
    path = Path(path)
    with _locked(path):
        _write(path, {"unknown_sends": 0, "parked": [], "released": [], "attempts": {}})


def consume(path: str | Path, key: str) -> bool:
    """Atomically take one arm and remember ``key`` as parked. True iff this caller got the arm.

    ``attempts`` counts the sends of every key that was ever armed (the armed send is 1; the single operator-approved
    re-send after "not delivered" is 2), so a test or operator can see that nothing re-sent on its own."""
    path = Path(path)
    with _locked(path):
        state = _read(path)
        if key in state["attempts"]:  # a send of an already-armed key: never armed twice, only counted
            state["attempts"][key] += 1
            _write(path, state)
            return False
        if state["unknown_sends"] < 1:
            return False
        state["unknown_sends"] -= 1
        state["parked"].append(key)
        state["attempts"][key] = 1
        _write(path, state)
        return True


def attempts(path: str | Path, key: str) -> int:
    path = Path(path)
    with _locked(path):
        return _read(path)["attempts"].get(key, 0)


def is_parked(path: str | Path, key: str) -> bool:
    path = Path(path)
    with _locked(path):
        return key in _read(path)["parked"]


def is_released(path: str | Path, key: str) -> bool:
    path = Path(path)
    with _locked(path):
        return key in _read(path)["released"]


def release(path: str | Path, key: str) -> None:
    """The operator attested NOT delivered: stop withholding evidence, and let the one re-send go through."""
    path = Path(path)
    with _locked(path):
        state = _read(path)
        if key in state["parked"]:
            state["parked"].remove(key)
        if key not in state["released"]:
            state["released"].append(key)
        _write(path, state)


# ------------------------------------------------------------------------------------------------- the wrapper
class FaultyMailConnector:
    """Wraps the sandbox email connector. Un-armed it is a transparent pass-through (same ``act``/``lookup`` answers)."""

    def __init__(self, inner: Any, engine: Any, control: Path) -> None:
        self.inner, self.engine, self.control = inner, engine, control

    def __getattr__(self, name: str) -> Any:
        return getattr(self.inner, name)

    async def act(self, action: str, args: dict[str, Any], *, idempotency_key: str, mode: str) -> dict[str, Any]:
        if mode != "COMMIT" or action not in SEND_ACTIONS or not consume(self.control, idempotency_key):
            return await self.inner.act(action, args, idempotency_key=idempotency_key, mode=mode)
        res = await self.inner.act(action, args, idempotency_key=idempotency_key, mode=mode)  # the mail IS delivered
        log.warning("SANDBOX FAULT: %s delivered (%s) but the answer is dropped; key %s parks as UNKNOWN_OUTCOME",
                    action, res.get("external_ref") or res.get("message_id"), idempotency_key[:12])
        raise SandboxOutcomeUnknown(f"sandbox fault: {action} was delivered but the provider's answer was lost")

    async def lookup(self, action: str, *, idempotency_key: str) -> dict[str, Any] | None:
        return await self.inner.lookup(action, idempotency_key=idempotency_key)

    async def probe(self, action: str, *, idempotency_key: str) -> dict[str, Any]:
        """The ledger's evidence check. A parked key stays UNKNOWN (evidence is withheld: only the operator resolves it).
        Every other key answers exactly like the ledger's own lookup fallback for a connector without a probe."""
        if is_parked(self.control, idempotency_key):
            return {"state": "UNKNOWN"}
        if is_released(self.control, idempotency_key):  # the operator attested NOT delivered (a sandbox "provider" that
            return {"state": "NEVER_SENT"}  # really did deliver would otherwise answer DELIVERED and skip the re-send)
        inner_probe = getattr(self.inner, "probe", None)
        if inner_probe is not None:
            return await inner_probe(action, idempotency_key=idempotency_key)
        found = await self.inner.lookup(action, idempotency_key=idempotency_key)
        if found is not None:
            return {"state": "DELIVERED", "response": found}
        status = await self.engine.store.read(lambda c: (c.execute(
            "SELECT status FROM idempotency_ledger WHERE idem_key=?", (idempotency_key,)).fetchone() or [None])[0])
        return {"state": "UNKNOWN" if status == "UNKNOWN_OUTCOME" else "NEVER_SENT"}

    async def operator_release(self, action: str, *, idempotency_key: str, operator: str, note: str = "") -> None:
        """The operator confirmed NOT delivered: the single re-send under the same key may now go through."""
        release(self.control, idempotency_key)
        inner_release = getattr(self.inner, "operator_release", None)
        if inner_release is not None:
            await inner_release(action, idempotency_key=idempotency_key, operator=operator, note=note)


def check_sandbox_only(engine: Any, environ: Mapping[str, str], endpoints: Mapping[str, Any] | None) -> None:
    for var in ("AMBER_IDENTITY_DB", "AMBER_GMAIL_DB"):
        if environ.get(var):
            raise SandboxFaultsRefused(f"{ENV} is refused while {var} is set: fault injection is local-sandbox only")
    ep = (endpoints or {}).get("mcp-email")
    if ep is not None:
        host = urlparse(str(getattr(ep, "url", ""))).hostname
        if host not in _LOOPBACK:
            raise SandboxFaultsRefused(f"{ENV} is refused: the mcp-email endpoint is not loopback ({host!r})")
    inner = engine.connectors.get("email")
    if inner is None:
        raise SandboxFaultsRefused(f"{ENV} is refused: the engine has no email connector")
    from amber_harness.outbound import McpLedgeredConnector

    if ep is not None and not isinstance(inner, McpLedgeredConnector):
        raise SandboxFaultsRefused(f"{ENV} is refused: the email connector is not the plain sandbox connector")


def install_sandbox_faults(engine: Any, environ: Mapping[str, str] | None = None,
                           endpoints: Mapping[str, Any] | None = None) -> FaultyMailConnector | None:
    """With ``AMBER_SANDBOX_FAULTS`` set (and a sandbox-only configuration) wrap the email connector. None when unset."""
    env = os.environ if environ is None else environ
    path = env.get(ENV)
    if not path:
        return None
    check_sandbox_only(engine, env, endpoints)
    control = Path(path)
    if not control.exists():
        init_control_file(control)
    wrapper = FaultyMailConnector(engine.connectors["email"], engine, control)
    engine.connectors["email"] = wrapper
    log.warning("SANDBOX FAULT INJECTION ENABLED (%s=%s): outbound sends can be made to end in UNKNOWN_OUTCOME. "
                "Local demo only; never use with real mail.", ENV, control)
    return wrapper
