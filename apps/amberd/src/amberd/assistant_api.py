"""Read-only conversational projection. Models can select links, never execute effects."""

from __future__ import annotations

import asyncio
import contextlib
import json
import re
from datetime import datetime, timezone
from typing import Any

from amber_harness.actor_context import ActorScope, STATE_KEY
from amber_harness.core import EngineError
from starlette.requests import Request
from starlette.responses import JSONResponse
from amberd.assistant_providers import (
    AssistantUnavailable,
    MAX_AUDIO,
    assistant_status,
    generate_reply,
    transcribe_audio,
)


def safe_ticket(ticket: dict) -> dict:
    return {
        k: ticket.get(k)
        for k in (
            "hitl_id",
            "job_id",
            "node_id",
            "trigger_type",
            "severity",
            "status",
            "title",
            "question",
            "proposed_diff",
            "citation_ids",
            "created_at",
        )
    }


class ClientDisconnected(Exception):
    pass


async def until_disconnect(request: Request, work):
    task = asyncio.create_task(work)

    async def disconnected():
        while True:
            if (await request.receive())["type"] == "http.disconnect":
                return

    connection = asyncio.create_task(disconnected())
    try:
        done, _ = await asyncio.wait(
            (task, connection), return_when=asyncio.FIRST_COMPLETED
        )
        if task in done:
            return await task
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task
        raise ClientDisconnected
    finally:
        connection.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await connection
        if not task.done():
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task


class AssistantApi:
    def __init__(self, api: Any):
        self.api = api

    def _visible(self, request: Request) -> set[str] | None:
        """Filter before model input, rather than relying on the response-list middleware."""
        state = request.scope.get("state") or {}
        if "amber_assistant_jobs" in state:
            return set(state["amber_assistant_jobs"])
        store = self.api.identity_store
        if store is None:
            return None
        actor = (request.scope.get("state") or {}).get(STATE_KEY)
        if not isinstance(actor, ActorScope):
            raise EngineError("NOT_FOUND", "Workspace not available")
        if actor.actor == "legacy_static":
            return None
        if not actor.actor.startswith("user:"):
            raise EngineError("NOT_FOUND", "Workspace not available")
        with store.lock:
            projects = store.visible_projects(
                actor.tenant_id, actor.actor.removeprefix("user:")
            )
            return set(store.list_resources("job", actor.tenant_id, projects))

    async def snapshot(self, request: Request, page: dict, question: str = "") -> dict:
        from amberd.rest import _job_row, _hitl_row, _ledger_row
        from amber_harness.completion import completion

        visible = self._visible(request)
        job_id = page.get("job_id")
        if job_id is not None and (not isinstance(job_id, str) or len(job_id) > 200):
            raise EngineError("INVALID_INPUT", "Invalid job context")
        if job_id and visible is not None and job_id not in visible:
            raise EngineError("NOT_FOUND", "Job not available")

        def read(c: Any) -> dict:
            # Scope in SQL before selecting/counting anything supplied to the model.
            where, params = "", []
            if visible is not None:
                if not visible:
                    return {
                        "jobs": [],
                        "requests": [],
                        "details": {},
                        "total_jobs": 0,
                        "total_requests": 0,
                        "truncated": False,
                    }
                where = " WHERE job_id IN (" + ",".join("?" for _ in visible) + ")"
                params = sorted(visible)
            total = c.execute("SELECT COUNT(*) FROM jobs" + where, params).fetchone()[0]
            rows = c.execute(
                "SELECT * FROM jobs" + where + " ORDER BY updated_at DESC LIMIT 100",
                params,
            ).fetchall()
            if job_id:
                selected = c.execute(
                    "SELECT * FROM jobs WHERE job_id=?", (job_id,)
                ).fetchone()
                if selected is None:
                    raise EngineError("NOT_FOUND", "Job not available")
                rows = [selected] + [r for r in rows if r["job_id"] != job_id]
            count_requests = c.execute(
                "SELECT COUNT(*) FROM hitl_requests h WHERE h.status='OPEN' AND h.job_id IN (SELECT job_id FROM jobs"
                + where
                + ") AND NOT EXISTS (SELECT 1 FROM dag_nodes n WHERE n.job_id=h.job_id AND n.node_id=h.node_id AND n.status='STALE')",
                params,
            ).fetchone()[0]
            if job_id and not any(r["job_id"] == job_id for r in rows):
                raise EngineError("NOT_FOUND", "Job not available")
            jobs, requests, details = [], [], {}
            # All visible job identities are available for navigation; detailed context is bounded.
            for r in rows[:100]:
                j = _job_row(r)
                tickets = [
                    safe_ticket(_hitl_row(h))
                    for h in c.execute(
                        "SELECT * FROM hitl_requests WHERE job_id=? AND status='OPEN' ORDER BY created_at",
                        (j["job_id"],),
                    )
                ]
                stale_nodes = {
                    n[0]
                    for n in c.execute(
                        "SELECT node_id FROM dag_nodes WHERE job_id=? AND status='STALE'",
                        (j["job_id"],),
                    )
                }
                tickets = [t for t in tickets if t["node_id"] not in stale_nodes]
                jobs.append(
                    {
                        k: j.get(k)
                        for k in (
                            "job_id",
                            "goal_text",
                            "status",
                            "updated_at",
                            "job_type",
                        )
                    }
                    | {"open_requests": len(tickets)}
                )
                requests.extend(tickets if not job_id or j["job_id"] == job_id else [])
            rank = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3, "INFO": 4}
            requests.sort(key=lambda t: (rank.get(t["severity"], 5), t["created_at"]))
            chosen = (
                [job_id]
                if job_id
                else list(
                    dict.fromkeys(
                        [r["job_id"] for r in requests[:3]]
                        + [j["job_id"] for j in jobs[:2]]
                    )
                )[:4]
            )
            words = set(re.findall(r"[a-z0-9]+", question.casefold())) - {
                "what",
                "this",
                "that",
                "the",
                "about",
                "with",
                "have",
                "done",
                "been",
                "for",
                "and",
                "explain",
                "please",
                "amber",
                "needs",
                "attention",
                "job",
                "jobs",
                "work",
                "waiting",
            }
            matches = sorted(
                (
                    (
                        len(
                            words
                            & set(re.findall(r"[a-z0-9]+", j["goal_text"].casefold()))
                        ),
                        j["job_id"],
                    )
                    for j in jobs
                ),
                reverse=True,
            )
            matched = [jid for score, jid in matches if score >= 2][:2]
            chosen = list(
                dict.fromkeys(([job_id] if job_id else []) + matched + chosen)
            )[:4]
            for jid in chosen:
                row = next(r for r in rows if r["job_id"] == jid)
                details[jid] = {
                    "job": _job_row(row),
                    "completion": completion(c, jid),
                    "recent_actions": [
                        _ledger_row(r)
                        for r in c.execute(
                            "SELECT * FROM idempotency_ledger WHERE job_id=? ORDER BY prepared_at DESC LIMIT 8",
                            (jid,),
                        )
                    ],
                    "recent_reviews": [
                        safe_ticket(_hitl_row(r))
                        for r in c.execute(
                            "SELECT * FROM hitl_requests WHERE job_id=? ORDER BY created_at DESC LIMIT 6",
                            (jid,),
                        )
                    ],
                    "nodes": [
                        dict(r)
                        for r in c.execute(
                            "SELECT node_id,node_type,status,output_ref,last_error FROM dag_nodes WHERE job_id=? ORDER BY node_id",
                            (jid,),
                        )
                    ],
                }
            return {
                "jobs": jobs,
                "requests": requests[:12],
                "details": details,
                "total_jobs": total,
                "total_requests": len(requests) if job_id else count_requests,
                "truncated": total > 100 or len(requests) > 12,
            }

        snap = await self.api._read(read)
        # Only output blobs from selected, authorized jobs. Keep current reference alongside data.
        for detail in snap["details"].values():
            outputs = []
            for node in detail["nodes"]:
                if (
                    node["output_ref"]
                    and node["status"] == "SUCCEEDED"
                    and (
                        node["node_id"]
                        in {
                            "directory",
                            "level_bids",
                            "recommend",
                            "need_date",
                            "allowances",
                        }
                        or "forecast" in node["node_type"]
                    )
                ):
                    data = await self.api.blob_json(node["output_ref"])
                    if data is not None and len(json.dumps(data)) < 18000:
                        outputs.append(
                            {
                                "node_id": node["node_id"],
                                "ref": node["output_ref"],
                                "data": data,
                            }
                        )
            detail["current_outputs"] = outputs[:8]
        names = {}

        def vendor_names(value):
            if isinstance(value, dict):
                if isinstance(value.get("vendor_id"), str) and isinstance(
                    value.get("legal_name"), str
                ):
                    names[value["vendor_id"]] = value["legal_name"]
                for child in value.values():
                    vendor_names(child)
            elif isinstance(value, list):
                for child in value:
                    vendor_names(child)

        for detail in snap["details"].values():
            vendor_names(detail["current_outputs"])
        snap["supplier_names"] = names
        actions = []
        for t in snap["requests"]:
            proposal = t.get("proposed_diff") or {}
            vendor = (
                proposal.get("recommended_vendor")
                if isinstance(proposal, dict)
                else None
            )
            t["display_title"] = (
                (
                    "Review " + names[vendor] + " quote"
                    if vendor in names
                    else "Review supplier selection"
                )
                if vendor
                else t["title"]
            )
            if not job_id or t["job_id"] == job_id:
                actions.append(
                    {
                        "id": "review:" + t["hitl_id"],
                        "kind": "review_request",
                        "label": "Review request",
                        "title": t.get("display_title", t["title"]),
                        "job_id": t["job_id"],
                        "request_id": t["hitl_id"],
                    }
                )
        for j in snap["jobs"][:30]:
            actions.append(
                {
                    "id": "job:" + j["job_id"],
                    "kind": "open_job",
                    "label": "Open job",
                    "title": j["goal_text"],
                    "job_id": j["job_id"],
                }
            )
        snap.update(
            {
                "page_context": {
                    "job_id": job_id,
                    "view": str(page.get("view", "chat"))[:80],
                    "request_id": str(page.get("request_id") or "")[:200],
                },
                "actions": actions,
                "as_of": datetime.now(timezone.utc).isoformat(),
            }
        )
        return snap

    async def brief(self, request: Request):
        snap = await self.snapshot(
            request,
            {
                "job_id": request.query_params.get("job"),
                "view": request.query_params.get("view", "chat"),
            },
        )
        # No hidden LLM call on landing; these cards are a labelled live workspace projection.
        return JSONResponse(
            {
                k: snap[k]
                for k in (
                    "jobs",
                    "requests",
                    "actions",
                    "as_of",
                    "total_jobs",
                    "total_requests",
                    "truncated",
                )
                if k in snap
            }
            | {"status": assistant_status()}
        )

    async def chat(self, request: Request):
        try:
            chunks, size = [], 0
            async for chunk in request.stream():
                size += len(chunk)
                if size > 150000:
                    return JSONResponse(
                        {"error": {"message": "Conversation too large"}},
                        status_code=413,
                    )
                chunks.append(chunk)
            raw = b"".join(chunks)
            body = json.loads(raw)
            if not isinstance(body, dict) or not isinstance(
                body.get("page_context", {}), dict
            ):
                raise ValueError("Invalid conversation")
            if (
                not isinstance(body.get("message"), str)
                or not body["message"].strip()
                or len(body["message"]) > 8000
                or not isinstance(body.get("history", []), list)
            ):
                raise ValueError("Invalid message")
            snap = await self.snapshot(
                request, body.get("page_context", {}), body["message"]
            )
            reply = await until_disconnect(
                request,
                asyncio.wait_for(
                    generate_reply(body.get("message"), body.get("history", []), snap),
                    95,
                ),
            )
            # Re-read: an approval might have resolved or been superseded during generation.
            fresh = await self.snapshot(
                request, body.get("page_context", {}), body["message"]
            )
            allowed = {a["id"]: a for a in fresh["actions"]}
            reply["actions"] = [
                allowed[a] for a in reply.pop("action_ids") if a in allowed
            ]
            reply["as_of"] = snap["as_of"]
            reply["page_context"] = snap["page_context"]
            return JSONResponse(reply)
        except ClientDisconnected:
            return JSONResponse({}, status_code=499)
        except (ValueError, TypeError):
            return JSONResponse(
                {"error": {"message": "Enter a message of up to 8,000 characters."}},
                status_code=422,
            )
        except asyncio.TimeoutError:
            return JSONResponse(
                {"error": {"message": "Amber took too long to respond. Try again."}},
                status_code=503,
            )
        except AssistantUnavailable as exc:
            return JSONResponse({"error": {"message": str(exc)}}, status_code=503)

    async def transcribe(self, request: Request):
        try:
            # Bounded streaming read also protects local token mode without IdentityAuth.
            chunks, size = [], 0
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_AUDIO + 65536:
                    return JSONResponse(
                        {"error": {"message": "Recording exceeds 8 MB."}},
                        status_code=413,
                    )
                chunks.append(chunk)
            # Reuse Starlette's multipart parser only after the bounded body is cached.
            request._body = b"".join(chunks)
            async with request.form(
                max_files=1, max_fields=0, max_part_size=MAX_AUDIO
            ) as form:
                file = form.get("file")
                if not file or not hasattr(file, "read"):
                    raise ValueError("Missing audio")
                mime = (file.content_type or "").split(";")[0]
                if mime not in {
                    "audio/webm",
                    "audio/wav",
                    "audio/x-wav",
                    "audio/mpeg",
                    "audio/mp4",
                    "audio/ogg",
                }:
                    return JSONResponse(
                        {"error": {"message": "Audio format is not supported."}},
                        status_code=415,
                    )
                data = await file.read(MAX_AUDIO + 1)
                return JSONResponse(await transcribe_audio(data, "recording", mime))
        except ValueError as exc:
            return JSONResponse({"error": {"message": str(exc)}}, status_code=422)
        except AssistantUnavailable as exc:
            return JSONResponse({"error": {"message": str(exc)}}, status_code=503)
