"""Authentication for the entire amberd HTTP application.

``BearerAuth`` is the legacy static token (Round 1 demo / local dev). ``IdentityAuth`` (below) is the enterprise path:
verified principals (API key or OIDC JWT, or the static token only when explicitly allowed), tenant/project
isolation on job/HITL/artifact access, RBAC per route and per MCP tool, and actor attribution derived from the
credential. It is opt-in: ``cli`` only uses it when ``AMBER_IDENTITY_DB`` is set.
"""
from __future__ import annotations

import inspect
import json
import re
from collections.abc import Awaitable, Callable, Mapping
from secrets import compare_digest
from typing import Any

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from amberd.identity.budgets import Budgets, RateLimited
from amberd.identity.mandates import Authorizer
from amberd.identity.models import (
    ActionSpec, AuthError, AuthorizationError, Permission, Principal, WILDCARD_PROJECT,
)
from amberd.identity.sso import OidcVerifier, principal_for
from amberd.identity.store import IdentityStore


class BearerAuth:
    def __init__(self, app: ASGIApp, token: str) -> None:
        if not token or token != token.strip():
            # compare_digest(b"", b"") is True: an empty token would admit a bare "Bearer" header.
            raise ValueError("AMBER_TOKEN must be a non-empty token without surrounding whitespace")
        self.app = app
        self.token = token.encode("utf-8")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "lifespan":
            await self.app(scope, receive, send)
            return
        if scope["type"] != "http":  # amberd serves no websockets; refuse rather than pass through
            await send({"type": "websocket.close", "code": 1008})
            return
        authorizations = [
            value for name, value in scope["headers"] if name.lower() == b"authorization"
        ]
        authorization = authorizations[0] if len(authorizations) == 1 else b""
        scheme, _, credential = authorization.partition(b" ")
        if scheme.lower() != b"bearer" or not compare_digest(credential, self.token):
            response = JSONResponse({"error": "Unauthorized"}, status_code=401,
                                    headers={"WWW-Authenticate": "Bearer"})
            await response(scope, receive, send)
            return
        await self.app(scope, receive, send)


def token_from_env(environ: Mapping[str, str]) -> str | None:
    """Return the configured token, None when auth is explicitly unset, or raise on an empty value."""
    if "AMBER_TOKEN" not in environ:
        return None
    token = environ["AMBER_TOKEN"]
    if not token.strip():
        raise SystemExit("AMBER_TOKEN is set but empty; unset it for local open mode or set a real token")
    return token


# ================================================================================================ enterprise path
LEGACY = Principal(actor="legacy_static", tenant_id="legacy", user_id=None, auth_method="legacy_static", legacy=True)
MAX_BODY = 1_000_000
ScopeResolver = Callable[[str, str], "Awaitable[tuple[str, str] | None] | tuple[str, str] | None"]
_JOB_ID_IN_RESPONSE = re.compile(r'\\?"job_id\\?"\s*:\s*\\?"([A-Za-z0-9_.:\-]+)')

# MCP tool -> (permission, resource kind, argument naming the resource)
MCP_TOOLS: dict[str, tuple[Permission, str | None, str | None]] = {
    "create_procurement_job": (Permission.UPDATE_RECORD, "project", None),
    "get_job_state": (Permission.READ, "job", "job_id"),
    "get_verified_report": (Permission.READ, "job", "job_id"),
    "replay_audit_trace": (Permission.READ, "job", "job_id"),
    "list_capabilities": (Permission.READ, None, None),
    "submit_external_event": (Permission.UPDATE_RECORD, "job", "job_id"),
    "steer_job": (Permission.UPDATE_RECORD, "job", "job_id"),
    "cancel_job": (Permission.UPDATE_RECORD, "job", "job_id"),
    "resolve_hitl_approval": (Permission.APPROVE_ACTION, "hitl", "hitl_id"),
}
ACTOR_FIELDS = ("resolved_by", "requested_by", "approved_by", "actor")  # client-supplied attribution is overwritten


class _Deny(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        self.status, self.code, self.message = status, code, message


def _rest_route(method: str, path: str) -> tuple[Permission | None, str | None, str | None]:
    """(permission, kind, id) for a /api path; kind 'LIST' = scoped listing, 'GLOBAL' = cross-tenant data (legacy only)."""
    parts = [p for p in path.split("/") if p][1:]  # drop "api"
    if parts == ["health"]:
        return None, None, None
    if parts == ["jobs"] and method == "GET":
        return Permission.READ, "LIST", None
    if len(parts) >= 2 and parts[0] == "jobs":
        if method == "GET":
            return Permission.READ, "job", parts[1]
        if method == "POST" and parts[2:] in (["steer"], ["external-events"]):
            return Permission.UPDATE_RECORD, "job", parts[1]
    if len(parts) == 3 and parts[0] == "hitl" and parts[2] == "resolve" and method == "POST":
        return Permission.APPROVE_ACTION, "hitl", parts[1]
    if len(parts) == 3 and parts[0] == "artifacts" and parts[2] == "blob" and method == "GET":
        return Permission.READ, "artifact", parts[1]
    if parts[:1] == ["economics"]:
        return Permission.READ, "GLOBAL", None
    raise _Deny(403, "ROUTE_NOT_ALLOWED", "route is not available to tenant-scoped principals")


class IdentityAuth:
    def __init__(self, app: ASGIApp, *, store: IdentityStore, authorizer: Authorizer | None = None,
                 budgets: Budgets | None = None, oidc: OidcVerifier | None = None, static_token: str | None = None,
                 allow_static_token: bool = False, scope_resolver: ScopeResolver | None = None,
                 rate_limit_per_minute: int | None = None) -> None:
        if static_token is not None and (not static_token or static_token != static_token.strip()):
            raise ValueError("static token must be non-empty without surrounding whitespace")
        self.app, self.store, self.oidc = app, store, oidc
        self.authorizer = authorizer or Authorizer(store)
        self.budgets, self.rate_limit = budgets, rate_limit_per_minute
        self.static = static_token.encode() if (static_token and allow_static_token) else None
        self.scope_resolver = scope_resolver or self._store_scope

    async def _store_scope(self, kind: str, rid: str) -> tuple[str, str] | None:
        row = self.store.resource_scope(kind, rid)
        return (row["tenant_id"], row["project_id"]) if row else None

    # ---- authentication ---------------------------------------------------------------------------------------
    def _authenticate(self, scope: Scope) -> Principal:
        values = [v for n, v in scope["headers"] if n.lower() == b"authorization"]
        scheme, _, credential = (values[0] if len(values) == 1 else b"").partition(b" ")
        if scheme.lower() != b"bearer" or not credential:
            raise AuthError("missing bearer credential")
        if self.static is not None and compare_digest(credential, self.static):
            return LEGACY
        token = credential.decode("utf-8", "replace")
        if token.startswith("ak_"):
            return self.store.authenticate_api_key(token)
        if self.oidc is not None and token.count(".") == 2:
            claims = self.oidc.verify(token)
            return principal_for(self.store, self.oidc.config.tenant_id, claims, "oidc")
        raise AuthError("unrecognised credential")

    async def _scope_of(self, p: Principal, kind: str, rid: str) -> str:
        """Project of a resource the principal's tenant owns; anything else is a uniform 404 (no existence oracle)."""
        found = self.scope_resolver(kind, rid)
        found = await found if inspect.isawaitable(found) else found
        if found is None or found[0] != p.tenant_id:
            raise _Deny(404, "NOT_FOUND", f"{kind} {rid} not found")
        return found[1]

    def _authorize(self, p: Principal, project: str, perm: Permission) -> None:
        try:
            self.authorizer.authorize_action(p, project, ActionSpec(perm))
        except AuthorizationError as exc:
            raise _Deny(403, exc.code, exc.message) from None

    # ---- request handling -------------------------------------------------------------------------------------
    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] == "lifespan":
            await self.app(scope, receive, send)
            return
        if scope["type"] != "http":
            await send({"type": "websocket.close", "code": 1008})
            return
        try:
            p = self._authenticate(scope)
        except AuthError:
            await self._reply(scope, receive, send, 401, "UNAUTHORIZED", "Unauthorized", {"WWW-Authenticate": "Bearer"})
            return
        try:
            if p.legacy:
                await self.app(scope, receive, send)
                return
            if self.budgets and self.rate_limit:
                try:
                    self.budgets.check_rate(p.tenant_id, WILDCARD_PROJECT, limit=self.rate_limit)
                except RateLimited as exc:
                    raise _Deny(429, "RATE_LIMITED", str(exc)) from None
            await self._scoped(p, scope, receive, send)
        except _Deny as d:
            self.store.audit(p.actor, "http.denied", str(d.status), tenant_id=p.tenant_id,
                             detail={"path": scope["path"], "method": scope["method"], "code": d.code})
            await self._reply(scope, receive, send, d.status, d.code, d.message)

    async def _scoped(self, p: Principal, scope: Scope, receive: Receive, send: Send) -> None:
        method, path = scope["method"], scope["path"]
        body = b""
        if method in ("POST", "PUT", "PATCH", "DELETE"):
            body = await self._read_body(receive)
        wrap_send, new_body, register_project, list_filter = send, body, None, None
        if path.startswith("/api/") or path == "/api":
            perm, kind, rid = _rest_route(method, path)
            if kind == "GLOBAL":
                raise _Deny(403, "ROUTE_NOT_ALLOWED", "cross-tenant aggregate; tenant-scoped principals cannot read it")
            if kind == "LIST":
                assert p.user_id
                allowed = set(self.store.list_resources("job", p.tenant_id, self.store.visible_projects(p.tenant_id, p.user_id)))
                list_filter = allowed
            elif kind:
                self._authorize(p, await self._scope_of(p, kind, rid or ""), perm)  # type: ignore[arg-type]
            if kind in ("hitl", "job") and body:
                new_body = self._stamp(p, body, ("resolved_by",) if kind == "hitl" else
                                       ("requested_by",) if path.endswith("/steer") else ())
        else:  # MCP JSON-RPC
            new_body, register_project = await self._check_mcp(p, scope, method, body)
        if list_filter is not None:
            wrap_send = self._filter_jobs(send, list_filter)
        elif register_project:
            wrap_send = self._register_jobs(send, p, register_project)
        replay = [new_body]

        async def replay_receive() -> Message:
            if replay:
                return {"type": "http.request", "body": replay.pop(), "more_body": False}
            return await receive()

        await self.app(scope, replay_receive if method in ("POST", "PUT", "PATCH", "DELETE") else receive, wrap_send)

    async def _check_mcp(self, p: Principal, scope: Scope, method: str, body: bytes) -> tuple[bytes, str | None]:
        if method != "POST" or not body:
            return body, None  # session GET/DELETE carry no tool call
        try:
            msg = json.loads(body)
        except ValueError:
            raise _Deny(400, "INVALID_INPUT", "JSON-RPC body must be JSON") from None
        batch = msg if isinstance(msg, list) else [msg]
        create_project: str | None = None
        for m in batch:
            if not isinstance(m, dict):
                raise _Deny(400, "INVALID_INPUT", "malformed JSON-RPC message")
            rpc = m.get("method", "")
            if rpc == "tools/call":
                params = m.get("params") or {}
                name, args = params.get("name"), params.get("arguments")
                if name not in MCP_TOOLS or not isinstance(args, dict):
                    raise _Deny(403, "TOOL_NOT_ALLOWED", f"tool {name!r} is not available to tenant-scoped principals")
                perm, kind, arg = MCP_TOOLS[name]
                if kind == "project":
                    hdr = [v for n, v in scope["headers"] if n.lower() == b"x-amber-project"]
                    project = hdr[0].decode() if len(hdr) == 1 else ""
                    if not self.store.project_in_tenant(p.tenant_id, project):
                        raise _Deny(404, "NOT_FOUND", "project not found")
                    self._authorize(p, project, perm)
                    create_project = project
                elif kind:
                    self._authorize(p, await self._scope_of(p, kind, str(args.get(arg or "", ""))), perm)
                else:
                    self._authorize(p, self._any_project(p), perm)
                if "resolved_by" in args or name == "resolve_hitl_approval":
                    args["resolved_by"] = p.actor
                if name == "steer_job":
                    args["requested_by"] = p.actor
            elif rpc == "resources/read":
                uri = str((m.get("params") or {}).get("uri", ""))
                mt = re.fullmatch(r"amber://jobs/([^/]+)", uri)
                if not mt:
                    raise _Deny(403, "TOOL_NOT_ALLOWED", "resource not available")
                self._authorize(p, await self._scope_of(p, "job", mt.group(1)), Permission.READ)
            elif rpc.startswith(("resources/", "prompts/", "completion/", "sampling/", "logging/")):
                raise _Deny(403, "TOOL_NOT_ALLOWED", f"{rpc} is not available to tenant-scoped principals")
        return json.dumps(msg).encode(), create_project

    def _any_project(self, p: Principal) -> str:
        projects = self.store.visible_projects(p.tenant_id, p.user_id or "")
        if not projects:
            raise _Deny(403, "PERMISSION_DENIED", "principal has no project membership")
        return projects[0]

    def _stamp(self, p: Principal, body: bytes, force: tuple[str, ...]) -> bytes:
        """Overwrite client-supplied actor fields with the verified actor (REST writes)."""
        try:
            obj = json.loads(body)
        except ValueError:
            return body
        if isinstance(obj, dict):
            for f in ACTOR_FIELDS:
                if f in obj or f in force:
                    obj[f] = p.actor
            return json.dumps(obj).encode()
        return body

    async def _read_body(self, receive: Receive) -> bytes:
        chunks, size = [], 0
        while True:
            msg = await receive()
            if msg["type"] != "http.request":
                break
            chunks.append(msg.get("body", b""))
            size += len(chunks[-1])
            if size > MAX_BODY:
                raise _Deny(413, "PAYLOAD_TOO_LARGE", "request body too large")
            if not msg.get("more_body"):
                break
        return b"".join(chunks)

    # ---- response wrappers ------------------------------------------------------------------------------------
    def _filter_jobs(self, send: Send, allowed: set[str]) -> Send:
        start: Message | None = None
        buf: list[bytes] = []

        async def _send(msg: Message) -> None:
            nonlocal start
            if msg["type"] == "http.response.start":
                start = msg
                return
            buf.append(msg.get("body", b""))
            if msg.get("more_body"):
                return
            data = b"".join(buf)
            try:
                obj = json.loads(data)
                obj["jobs"] = [j for j in obj.get("jobs", []) if j.get("job_id") in allowed]
                data = json.dumps(obj).encode()
            except (ValueError, AttributeError):
                data = b'{"jobs": []}'  # fail closed on anything unparseable
            headers = [(k, v) for k, v in start["headers"] if k.lower() != b"content-length"]  # type: ignore[index]
            await send({**start, "headers": [*headers, (b"content-length", str(len(data)).encode())]})  # type: ignore[arg-type]
            await send({"type": "http.response.body", "body": data})

        return _send

    def _register_jobs(self, send: Send, p: Principal, project: str) -> Send:
        seen: list[bytes] = []

        async def _send(msg: Message) -> None:
            if msg["type"] == "http.response.body" and sum(map(len, seen)) < 262_144:
                seen.append(msg.get("body", b""))
                if not msg.get("more_body"):
                    m = _JOB_ID_IN_RESPONSE.search(b"".join(seen).decode("utf-8", "replace"))
                    if m:
                        self.store.register_resource("job", m.group(1), p.tenant_id, project)
            await send(msg)

        return _send

    async def _reply(self, scope: Scope, receive: Receive, send: Send, status: int, code: str, message: str,
                     headers: dict[str, str] | None = None) -> None:
        await JSONResponse({"error": {"code": code, "message": message}}, status_code=status, headers=headers)(scope, receive, send)


def identity_auth_from_env(app: ASGIApp, environ: Mapping[str, str], engine: Any = None) -> ASGIApp | None:
    """Wrap ``app`` in ``IdentityAuth`` when ``AMBER_IDENTITY_DB`` is set, else return None (legacy path unchanged).

    The static ``AMBER_TOKEN`` is honoured only with ``AMBER_ALLOW_STATIC_TOKEN=1``. OIDC (optional) needs
    ``AMBER_OIDC_ISSUER``, ``AMBER_OIDC_AUDIENCE``, ``AMBER_OIDC_TENANT`` and ``AMBER_OIDC_JWKS_FILE`` (a local
    JWKS document; no network fetch is performed here).
    """
    from pathlib import Path

    from amberd.identity.sso import IssuerConfig

    db = environ.get("AMBER_IDENTITY_DB")
    if not db:
        return None
    store = IdentityStore(db)
    oidc = None
    if environ.get("AMBER_OIDC_ISSUER"):
        jwks = Path(environ["AMBER_OIDC_JWKS_FILE"])
        oidc = OidcVerifier(IssuerConfig(environ["AMBER_OIDC_ISSUER"], environ["AMBER_OIDC_AUDIENCE"], environ["AMBER_OIDC_TENANT"]),
                            lambda: json.loads(jwks.read_text(encoding="utf-8")))
    return IdentityAuth(app, store=store, budgets=Budgets(store), oidc=oidc, static_token=token_from_env(environ),
                        allow_static_token=environ.get("AMBER_ALLOW_STATIC_TOKEN") == "1",
                        scope_resolver=engine_scope_resolver(store, engine) if engine is not None else None,
                        rate_limit_per_minute=int(environ.get("AMBER_RATE_LIMIT_PER_MINUTE", "0")) or None)


def engine_scope_resolver(store: IdentityStore, engine: Any) -> ScopeResolver:
    """Scope resolver for a running engine: jobs come from the identity store; a HITL ticket / artifact inherits its
    job's scope (artifacts with no job are shared and therefore unscoped = invisible to tenant principals)."""
    async def resolve(kind: str, rid: str) -> tuple[str, str] | None:
        if kind == "hitl":
            row = await engine.store.read(lambda c: c.execute("SELECT job_id FROM hitl_requests WHERE hitl_id=?", (rid,)).fetchone())
        elif kind == "artifact":
            row = await engine.store.read(lambda c: c.execute("SELECT job_id FROM artifacts WHERE artifact_id=?", (rid,)).fetchone())
        else:
            row, kind = None, kind
        if kind != "job" and not row:
            return None
        job_id = rid if kind == "job" else row["job_id"]
        scope_row = store.resource_scope("job", job_id) if job_id else None
        return (scope_row["tenant_id"], scope_row["project_id"]) if scope_row else None
    return resolve
