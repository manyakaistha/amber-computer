"""Exercise the assistant over the real REST/auth/engine stack with a deterministic model boundary."""

import asyncio
import json
import socket

import httpx2
import pytest
import uvicorn

from amberd import assistant_api
from amberd.auth import IdentityAuth
from amberd.rest import build_api, mount_api
from amberd.server import build_server
from evals.test_e1_enterprise_auth import hdr, ids, open_ticket, stack  # noqa: F401

pytestmark = pytest.mark.anyio
CHAT = "/api/assistant/chat"


@pytest.fixture
async def live(stack, monkeypatch):
    monkeypatch.setenv("AMBER_ASSISTANT_ROUTINE_SCHEDULER", "0")
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
        server = uvicorn.Server(uvicorn.Config(stack.app, log_level="warning", ws="none"))
        task = asyncio.create_task(server.serve(sockets=[listener]))
        try:
            async with asyncio.timeout(5):
                while not server.started:
                    if task.done():
                        await task
                        pytest.fail("Amberd exited before serving HTTP")
                    await asyncio.sleep(0.01)
            async with httpx2.AsyncClient(base_url=f"http://127.0.0.1:{port}", timeout=10) as http:
                original, stack.http = stack.http, http
                try:
                    yield stack
                finally:
                    stack.http = original
        finally:
            server.should_exit = True
            await task


@pytest.fixture(autouse=True)
def provider(monkeypatch):
    seen = []

    async def generate(message, history, snapshot):
        seen.append((message, history, snapshot))
        assert "decision_nonce" not in json.dumps(snapshot)
        return {
            "text": "Here is the current review.",
            "sections": [],
            "action_ids": [a["id"] for a in snapshot["actions"] if a["kind"] == "approve"],
            "spoken_summary": "Here is the current review.",
            "suggestions": [
                {"label": "Review", "prompt": "What needs review?"},
                {"label": "Evidence", "prompt": "What evidence is available?"},
            ],
            "intents": [],
        }

    monkeypatch.setattr(assistant_api, "generate_reply", generate)
    return seen


async def chat(stack, message, *, user=None, input_mode="text", **body):
    return await stack.http.post(
        CHAT, headers=hdr((user or stack.ids.amy)[1]),
        json={"message": message, "input_mode": input_mode, **body},
    )


async def stage(stack, *, by_chat=False, user=None):
    who = user or stack.ids.amy
    r = await chat(
        stack, "Stage the approval" if by_chat else "Explain the approval", user=who,
        page_context={"job_id": stack.jobs["A1"]},
    )
    assert r.status_code == 200, r.text
    reply = r.json()
    action = next(a for a in reply["actions"] if a["kind"] == "approve")
    path = f"/api/assistant/actions/{action['id']}"
    if not by_chat:
        assert action["state"] == "available"
        r = await stack.http.post(path + "/stage", headers=hdr(who[1]), json={"thread_id": reply["thread_id"]})
        if who != stack.ids.amy:
            return r
        assert r.status_code == 200, r.text
        staged = r.json()
    else:
        staged = {"action": action, "review": reply["review"]}
    assert staged["action"]["state"] == "staged"
    assert staged["action"]["money"] is True
    assert staged["review"]["facts"]
    assert "decision_nonce" not in json.dumps(staged)
    return reply["thread_id"], path


async def writes(stack):
    def read(c):
        return tuple(c.execute(f"SELECT count(*) FROM {table}").fetchone()[0] for table in (
            "idempotency_ledger", "dispatch_receipts",
            "(SELECT 1 FROM event_log WHERE event_type='HITL_RESOLVED')",
        ))
    return await stack.engine.store.read(read)


async def test_conversation_reloads_from_sqlite_and_is_scoped(live, provider):
    stack = live
    first = await chat(stack, "What is waiting for review?")
    assert first.status_code == 200, first.text
    thread_id = first.json()["thread_id"]
    path = f"/api/assistant/threads/{thread_id}"
    server = build_server(stack.engine, templates={}, servers_cfg=[], router=None)
    app = IdentityAuth(
        mount_api(server.streamable_http_app(host="127.0.0.1"), build_api(stack.engine, server)),
        store=stack.ids.store, authorizer=stack.ids.az, scope_resolver=stack.app.scope_resolver,
    )
    async with httpx2.AsyncClient(transport=httpx2.ASGITransport(app=app), base_url="http://t") as http:
        mine = hdr(stack.ids.amy[1])
        listing = await http.get("/api/assistant/threads?limit=4", headers=mine)
        assert [row["id"] for row in listing.json()] == [thread_id]
        messages = (await http.get(path, headers=mine)).json()["messages"]
        assert [m["role"] for m in messages] == ["user", "assistant"]
        assert messages[-1]["id"] == first.json()["message_id"]
        replay = await http.post(CHAT, headers=mine, json={
            "thread_id": thread_id, "input_mode": "voice", "message": "Show me the evidence",
            "history": [{"role": "user", "content": "discard this client history"}],
        })
        assert replay.status_code == 200, replay.text
        assert provider[-1][1] == [{k: m[k] for k in ("role", "content")} for m in messages]
        for other in (stack.ids.bob, stack.ids.pm):
            headers = hdr(other[1])
            assert (await http.get(path, headers=headers)).status_code == 404
            assert (await http.delete(path, headers=headers)).status_code == 404
            assert (await http.get("/api/assistant/threads", headers=headers)).json() == []
        assert (await http.delete(path, headers=mine)).status_code == 204
        assert (await http.get(path, headers=mine)).status_code == 404


async def test_voice_cannot_confirm_and_typed_confirmation_executes_once(live, provider):
    stack = live
    thread_id, path = await stage(stack, by_chat=True)
    before = await writes(stack)
    seen = len(provider)
    voice = await chat(stack, "yes, approve", thread_id=thread_id, input_mode="voice")
    assert voice.status_code == 200 and "executed" not in voice.json()
    denied = await stack.http.post(path + "/execute", headers=hdr(stack.ids.amy[1]), json={
        "thread_id": thread_id, "confirm": True, "input_mode": "voice",
    })
    assert denied.status_code == 403
    assert await writes(stack) == before

    replies = await asyncio.gather(*(chat(stack, "confirm", thread_id=thread_id) for _ in range(2)))
    assert all(r.status_code in (200, 409) for r in replies)
    receipts = [receipt for r in replies for receipt in r.json().get("executed", [])]
    assert len(receipts) == 1 and receipts[0]["status"] == "APPROVED"
    assert len(provider) == seen
    assert (await writes(stack))[-1] == before[-1] + 1
    replay = await stack.http.post(path + "/execute", headers=hdr(stack.ids.amy[1]), json={
        "thread_id": thread_id, "confirm": True, "input_mode": "text",
    })
    assert replay.status_code == 409 and replay.json()["error"]["code"] == "STALE"
    assert (await writes(stack))[-1] == before[-1] + 1


@pytest.mark.parametrize("field", ["decision_nonce", "proposed_diff"])
async def test_stale_confirmation_writes_no_ledger_or_resolution(live, field):
    stack = live
    thread_id, _ = await stage(stack)
    ticket = await open_ticket(stack, "A1", stack.ids.amy)
    value = "stale-test-rotated" if field == "decision_nonce" else '{"review_revision":"changed"}'
    # Rotate a field in the real store; only the incoming change is simulated.
    await stack.engine.store.tx(lambda c: c.execute(
        f"UPDATE hitl_requests SET {field}=? WHERE hitl_id=?", (value, ticket["hitl_id"]),
    ))
    before = await writes(stack)
    reply = await chat(stack, "approve it", thread_id=thread_id)
    assert reply.status_code == 409 and reply.json()["error"]["code"] == "STALE"
    assert await writes(stack) == before


async def test_action_access_and_execute_require_authorization(live):
    stack = live
    thread_id, path = await stage(stack)
    body = {"thread_id": thread_id, "input_mode": "text", "confirm": True}
    for prefix, who in ((path, stack.ids.bob), ("/api/assistant/actions/unknown", stack.ids.amy)):
        for suffix in ("/stage", "/execute"):
            r = await stack.http.post(prefix + suffix, headers=hdr(who[1]), json=body)
            assert r.status_code in (403, 404), r.text
    assert (await stage(stack, user=stack.ids.alice)).status_code == 403

    tap = await stack.http.post(path + "/execute", headers=hdr(stack.ids.amy[1]), json=body)
    assert tap.status_code == 200 and tap.json()["receipt"]["status"] == "APPROVED"


async def test_routines_detect_after_three_similar_requests_and_run(live):
    stack = live
    path = "/api/assistant/routines"
    headers = hdr(stack.ids.amy[1])
    for count, message in enumerate((
        "Check open procurement requests", "Please check the open procurement requests",
        "Could you check open procurement requests?",
    ), 1):
        assert (await chat(stack, message)).status_code == 200
        detected = await stack.http.post(path + "/detect", headers=headers)
        assert detected.json()["created"] == (1 if count == 3 else 0)
    rows = (await stack.http.get(path, headers=headers)).json()
    assert len(rows) == 1 and rows[0]["uses"] == 3 and rows[0]["source"] == "detected"
    routine_id = rows[0]["id"]
    assert (await chat(stack, "Check the open procurement requests again")).json()["routine_id"] == routine_id
    r = await stack.http.post(f"{path}/{routine_id}/run", headers=headers)
    assert r.status_code == 200 and r.json()["thread_id"] and r.json()["suggestions"]
    assert (await stack.http.get(path, headers=headers)).json()[0]["uses"] == 4
    other = await stack.http.post(f"{path}/{routine_id}/run", headers=hdr(stack.ids.bob[1]))
    assert other.status_code == 404


async def test_multiple_staged_approvals_require_a_card(live):
    stack = live
    who = stack.ids.root_a
    first = await chat(stack, "Explain my approvals", user=who)
    thread_id = first.json()["thread_id"]
    actions = first.json()["actions"]
    assert len(actions) == 2
    for action in actions:
        r = await stack.http.post(f"/api/assistant/actions/{action['id']}/stage", headers=hdr(who[1]))
        assert r.status_code == 200 and r.json()["action"]["state"] == "staged"
    before = await writes(stack)
    r = await chat(stack, "confirm", thread_id=thread_id, user=who)
    assert r.status_code == 200 and not r.json().get("executed")
    assert await writes(stack) == before


async def test_explicit_delegation_starts_a_real_scoped_job(live, monkeypatch):
    stack = live
    goal = "Inspect the demo package"
    text = "Go ahead and start a job: " + goal

    async def generate(*_):
        return {
            "text": "I can start the job.",
            "sections": [],
            "action_ids": [],
            "intents": [{"kind": "start_job", "goal": goal, "constraints": []}],
        }

    monkeypatch.setattr(assistant_api, "generate_reply", generate)
    r = await stack.http.post(CHAT, headers={**hdr(stack.ids.alice[1]), "X-Amber-Project": "pA1"},
                              json={"message": text, "input_mode": "text"})
    assert r.status_code == 200, r.text
    receipt, = r.json()["executed"]
    assert receipt["kind"] == "start_job" and receipt["created"]
    path = "/api/jobs/" + receipt["job_id"]
    job = await stack.http.get(path, headers=hdr(stack.ids.alice[1]))
    assert job.status_code == 200 and goal in job.text
    assert (await stack.http.get(path, headers=hdr(stack.ids.bob[1]))).status_code == 404


async def test_delegated_intake_answer_edits_the_same_job(live, monkeypatch):
    stack = live
    job_id, _ = await stack.engine.create_job(
        goal_text="Prepare a demo package", client_request_id="intake-answer-test",
        goal_spec={"job_type": "generic", "objective": "Prepare a demo package", "unresolved_fields": ["package_id"]},
        intake_tickets=[{"field": "package_id", "title": "Package ID", "question": "What is the package ID?"}],
    )
    stack.ids.store.register_resource("job", job_id, "tA", "pA1")

    async def generate(message, history, snapshot):
        return {
            "text": "I can supply the package ID.",
            "sections": [],
            "action_ids": [a["id"] for a in snapshot["actions"] if a["kind"] == "answer_request"],
            "intents": [],
        }

    monkeypatch.setattr(assistant_api, "generate_reply", generate)
    r = await chat(stack, "Go ahead and answer package_id: BE-123", page_context={"job_id": job_id})
    assert r.status_code == 200, r.text
    receipt, = r.json()["executed"]
    assert receipt["kind"] == "answer_request" and receipt["status"] == "EDITED" and receipt["job_id"] == job_id
    job = await stack.http.get(f"/api/jobs/{job_id}", headers=hdr(stack.ids.amy[1]))
    assert job.status_code == 200 and "BE-123" in job.text
