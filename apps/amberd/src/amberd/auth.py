"""Static bearer authentication for the entire amberd HTTP application."""
from __future__ import annotations

from collections.abc import Mapping
from secrets import compare_digest

from starlette.responses import JSONResponse
from starlette.types import ASGIApp, Receive, Scope, Send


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
