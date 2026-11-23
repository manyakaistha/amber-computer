"""NodeContext: the only way a node handler touches the world (blueprint 4.2 handler contract).

Every read is recorded in ``node_reads`` (that is what makes invalidation graph-derived), every
side effect goes through the ledger, and waiting/asking a human raises ``Suspend`` (node -> WAITING;
it is re-run from the start when woken, which is safe because reads are pure and effects ledgered).
"""
from __future__ import annotations

import json
from dataclasses import dataclass
from typing import TYPE_CHECKING, Any, Protocol

from amber_harness import core, ledger
from amber_harness.events import canonical, sha256_hex
from amber_harness.ids import hitl_id_for, wait_id_for

if TYPE_CHECKING:
    from amber_harness.engine import Engine
    from amber_harness.telemetry import Span


class Suspend(Exception):
    _amber_ok = True  # a normal outcome for spans

    def __init__(self, *, wait_id: str, kind: str, spec: dict[str, Any], quorum_n: int | None = None,
                 wake_at: str | None = None, ticket: dict[str, Any] | None = None):
        super().__init__(f"suspend on {kind} {wait_id}")
        self.wait_id, self.kind, self.spec, self.quorum_n, self.wake_at, self.ticket = (
            wait_id, kind, spec, quorum_n, wake_at, ticket)


class NodeRejected(Exception):
    """A human rejected the step: the node FAILS without retry."""


class NodeHandler(Protocol):
    node_type: str
    version: str
    side_effecting: bool

    async def run(self, ctx: NodeContext, params: dict[str, Any]) -> dict[str, Any]: ...


@dataclass
class ArtifactView:
    artifact_id: str
    logical_name: str
    revision: str
    kind: str
    meta: dict[str, Any]
    data: bytes


class NodeContext:
    def __init__(self, engine: Engine, *, job_id: str, node_id: str, node_type: str, params: dict[str, Any],
                 attempt: int, span: Span) -> None:
        self.engine, self.job_id, self.node_id, self.node_type = engine, job_id, node_id, node_type
        self.params, self.attempt, self.span = params, attempt, span
        self.reads: dict[tuple[str, str], str] = {}

    def _record(self, kind: str, key: str, version: str) -> None:
        self.reads[(kind, key)] = version

    def reads_list(self) -> list[dict[str, str]]:
        return [{"kind": k, "key": key, "version": v} for (k, key), v in sorted(self.reads.items())]

    # ---- reads ------------------------------------------------------------------------
    async def read_artifact(self, logical_name: str) -> ArtifactView:
        row = await self.engine.store.read(lambda c: core.latest_artifact(c, self.job_id, logical_name))
        if row is None:
            raise core.EngineError("NOT_FOUND", f"artifact {logical_name!r} not available to {self.node_id}")
        self._record("ARTIFACT", logical_name, row["artifact_id"])
        return ArtifactView(row["artifact_id"], logical_name, row["revision"], row["kind"], json.loads(row["meta"]),
                            self.engine.store.blobs.get(row["artifact_id"]))

    async def predecessor_id(self, artifact: ArtifactView) -> str | None:
        """The predecessor of this recorded artifact is immutable."""
        return await self.engine.store.read(lambda c: c.execute(
            "SELECT supersedes FROM artifacts WHERE artifact_id=? AND job_id=?",
            (artifact.artifact_id, self.job_id)).fetchone()[0])

    async def constraint(self, key: str) -> Any:
        gs = await self.engine.store.read(lambda c: json.loads(core.job_row(c, self.job_id)["goal_spec"]))
        val = gs.get(key)
        self._record("CONSTRAINT", key, sha256_hex(canonical(val)))
        return val

    async def upstream(self, node_id: str) -> dict[str, Any]:
        ref = await self.engine.store.read(
            lambda c: c.execute("SELECT output_ref FROM dag_nodes WHERE job_id=? AND node_id=?",
                                (self.job_id, node_id)).fetchone())
        if ref is None or ref[0] is None:
            raise core.EngineError("NOT_FOUND", f"{node_id} has no output yet")
        self._record("NODE_OUTPUT", node_id, ref[0])
        return json.loads(self.engine.store.blobs.get(ref[0]))

    async def inputs(self) -> dict[str, dict[str, Any]]:
        """Outputs of every parent that has one (records a NODE_OUTPUT read per parent)."""
        parents = await self.engine.store.read(
            lambda c: [r[0] for r in c.execute("SELECT from_node FROM dag_edges WHERE job_id=? AND to_node=? ORDER BY 1",
                                               (self.job_id, self.node_id))])
        out = {}
        for p in parents:
            try:
                out[p] = await self.upstream(p)
            except core.EngineError:
                continue
        return out

    # ---- effects ----------------------------------------------------------------------
    async def side_effect(self, connector: str, action: str, args: dict[str, Any], *, mode: str = "COMMIT",
                          compensation: dict[str, Any] | None = None) -> dict[str, Any]:
        return await ledger.side_effect(self.engine, job_id=self.job_id, node_id=self.node_id, connector=connector,
                                        action=action, args=args, mode=mode, compensation=compensation,
                                        parent_span_id=self.span.span_id)

    # ---- suspension -------------------------------------------------------------------
    async def _generation(self) -> int:
        return await self.engine.store.read(lambda c: core.node_generation(c, self.job_id, self.node_id))

    async def wait_for(self, *, where: dict[str, Any], kind: str = "EVENT", key: str | None = None,
                       quorum: int | None = None, distinct: str | None = None,
                       timeout_at: str | None = None) -> dict[str, Any]:
        """Return the satisfying events (or ``status=TIMED_OUT``) once available; otherwise suspend."""
        if kind not in ("EVENT", "QUORUM", "TIMER"):
            raise ValueError(kind)
        spec: dict[str, Any] = {"event_type": "EXTERNAL_EVENT_RECEIVED", "where": where, "kind": kind}
        if distinct:
            spec["distinct"] = distinct
        gen = await self._generation()
        wid = wait_id_for(self.job_id, self.node_id, gen, key or canonical(spec))
        res = await self.engine.store.read(lambda c: core.wait_result(c, self.job_id, wid))
        if res is not None:
            return res
        raise Suspend(wait_id=wid, kind=kind, spec=spec, quorum_n=quorum, wake_at=timeout_at)

    async def ask_human(self, *, trigger_type: str, severity: str, title: str, question: str,
                        options: list[dict[str, Any]], citation_ids: list[str] | None = None,
                        proposed_diff: Any = None, key: str = "") -> dict[str, Any]:
        gen = await self._generation()
        hid = hitl_id_for(self.job_id, self.node_id, gen, key)
        row = await self.engine.store.read(
            lambda c: c.execute("SELECT status, resolution FROM hitl_requests WHERE hitl_id=?", (hid,)).fetchone())
        if row is not None and row["status"] in ("APPROVED", "REJECTED", "EDITED"):
            return {"hitl_id": hid, "status": row["status"], **json.loads(row["resolution"])}
        ticket = None if row is not None else core.new_ticket(
            self.job_id, self.node_id, gen, trigger_type=trigger_type, severity=severity, title=title,
            question=question, options=options, citation_ids=citation_ids, proposed_diff=proposed_diff, key=key)
        wid = core.ticket_wait_id(self.job_id, self.node_id, gen, hid)
        raise Suspend(wait_id=wid, kind="HITL", spec={"event_type": "HITL_RESOLVED", "hitl_id": hid}, ticket=ticket)
