"""#54 follow-up: the SANDBOX-ONLY fault wrapper that makes the next outbound send end in UNKNOWN_OUTCOME (demo only).

Real path: the real ``scripts/demo.py`` ``DemoWorld`` (real mcp-email / specialist / amberd subprocesses with
``AMBER_SANDBOX_FAULTS`` as ``--sandbox-faults`` sets it), the real ``Demo`` control server over real HTTP, the real
``/api`` reconcile and reconciliation endpoints, real SQLite files (harness.db, mail.db). Nothing leaves 127.0.0.1.
"""
from __future__ import annotations

import argparse
import json
import sys
import threading
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from contextlib import ExitStack
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace

import httpx2
import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import demo as demo_mod  # noqa: E402
from amberd import sandbox_faults as sf  # noqa: E402
from test_connectors_harness import rows  # noqa: E402
from test_wave2_procurement_e2e import approve, start_job, submit_context, ticket, until_state  # noqa: E402

pytestmark = [pytest.mark.anyio]
TOKEN = "sandbox-faults-test-token"
AUTH = {"Authorization": f"Bearer {TOKEN}"}


def _consume(args: tuple[str, str]) -> bool:  # module level: picklable for the process pool
    return sf.consume(args[0], args[1])


def _world(tmp: Path, cleanup: ExitStack, *, faults: bool) -> demo_mod.DemoWorld:
    world = demo_mod.DemoWorld(tmp, cleanup, TOKEN)
    if faults:
        world.sandbox_faults = tmp / "sandbox_faults.json"
        sf.init_control_file(world.sandbox_faults)
    world.start_specialists()
    return world


def _demo_control(world, cleanup: ExitStack) -> tuple[demo_mod.Demo, str]:
    args = argparse.Namespace(manual_rev_b=False, live=False)
    demo = demo_mod.Demo(world, args, TOKEN)
    server = ThreadingHTTPServer(("127.0.0.1", 0), demo_mod.make_handler(demo))
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    cleanup.callback(server.server_close)
    cleanup.callback(server.shutdown)
    return demo, f"http://127.0.0.1:{server.server_address[1]}"


def _ledger(world, job):
    return rows(world.harness, "SELECT idem_key, status, external_ref FROM idempotency_ledger WHERE job_id=? AND connector='email'"
                " AND mode='COMMIT' ORDER BY rowid", job)


def _mail(world, key):
    return rows(world.mail, "SELECT message_id FROM mail_messages WHERE idempotency_key=? AND direction='OUTBOUND'", key)


async def _until(fn, what, timeout=40.0):
    import asyncio
    end = asyncio.get_running_loop().time() + timeout
    while asyncio.get_running_loop().time() < end:
        if v := fn():
            return v
        await asyncio.sleep(0.1)
    raise AssertionError(f"timed out waiting for {what}")


async def _drive_first_send(world, base: str, ctl: str) -> tuple[str, str]:
    """Arm one unknown send over the demo control HTTP, then drive job #1 to its RFQ sends. Returns (job, parked key)."""
    armed = httpx2.post(f"{ctl}/demo/arm-unknown-send?n=1", headers=AUTH, timeout=10)
    assert armed.status_code == 200 and armed.json()["armed_unknown_sends"] == 1, armed.text
    async with demo_mod.amberd_client(base + "/mcp", TOKEN) as c:
        job = await start_job(c)
        await submit_context(c, job)
        await approve(c, await ticket(c, world, job, "Approve RFQs"))
        row = await _until(lambda: next((r for r in _ledger(world, job) if r[1] == "UNKNOWN_OUTCOME"), None), "UNKNOWN_OUTCOME row")
    return job, row[0]


def _reconcile(base: str, job: str, key: str, body: dict) -> dict:
    r = httpx2.post(f"{base}/api/jobs/{job}/ledger/{key}/reconcile", json=body, headers=AUTH, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()


# ---------------------------------------------------------------------------------------------------- (a), (f)
async def test_a_control_route_is_refused_without_the_flag_and_nothing_is_installed(tmp_path):
    with ExitStack() as cleanup:
        world = demo_mod.DemoWorld(tmp_path, cleanup, TOKEN)
        assert world.sandbox_faults is None
        demo, ctl = _demo_control(world, cleanup)
        r = httpx2.post(f"{ctl}/demo/arm-unknown-send?n=1", headers=AUTH, timeout=10)
        assert r.status_code == 409 and "--sandbox-faults" in r.json()["error"]
        assert httpx2.post(f"{ctl}/demo/arm-unknown-send?n=1", timeout=10).status_code == 401
        st = httpx2.get(f"{ctl}/demo/status", headers=AUTH, timeout=10).json()
        assert st["sandbox_faults"] is False and st["armed_unknown_sends"] is None
        assert not list(tmp_path.glob("sandbox_faults*"))
        # and without AMBER_SANDBOX_FAULTS amberd installs nothing
        engine = SimpleNamespace(connectors={"email": object()})
        before = engine.connectors["email"]
        assert sf.install_sandbox_faults(engine, {}, {}) is None and engine.connectors["email"] is before
        assert "AMBER_SANDBOX_FAULTS" not in world.make_amberd().env


def test_f_env_is_refused_alongside_identity_or_gmail_or_a_non_loopback_mail_endpoint(tmp_path):
    ctl = str(tmp_path / "f.json")
    engine = SimpleNamespace(connectors={"email": object()})
    for extra in ({"AMBER_IDENTITY_DB": "x.db"}, {"AMBER_GMAIL_DB": "g.db"}):
        with pytest.raises(sf.SandboxFaultsRefused):
            sf.install_sandbox_faults(engine, {"AMBER_SANDBOX_FAULTS": ctl, **extra}, {})
    remote = SimpleNamespace(url="https://mail.example.com/mcp")
    with pytest.raises(sf.SandboxFaultsRefused, match="not loopback"):
        sf.install_sandbox_faults(engine, {"AMBER_SANDBOX_FAULTS": ctl}, {"mcp-email": remote})
    assert engine.connectors["email"] is not None and not isinstance(engine.connectors["email"], sf.FaultyMailConnector)
    assert not (tmp_path / "f.json").exists(), "a refused install must not even create the control file"


def test_f_real_amberd_process_refuses_to_start_with_identity_db(tmp_path):
    import subprocess
    cfg = tmp_path / "config"
    (cfg / "templates").mkdir(parents=True)
    import shutil
    shutil.copy(ROOT / "config/pricing.yaml", cfg / "pricing.yaml")
    shutil.copy(ROOT / "config/servers.yaml", cfg / "servers.yaml")
    import os
    env = {**os.environ, "AMBER_SANDBOX_FAULTS": str(tmp_path / "c.json"), "AMBER_IDENTITY_DB": str(tmp_path / "id.db")}
    p = subprocess.run([sys.executable, "-m", "amberd.cli", "serve", "--db", str(tmp_path / "h.db"), "--blob-dir", str(tmp_path / "b"),
                        "--config", str(cfg), "--mail-db", str(tmp_path / "m.db"), "--port", "0"],
                       env=env, capture_output=True, text=True, timeout=90)
    assert p.returncode != 0 and "SandboxFaultsRefused" in p.stderr and "AMBER_IDENTITY_DB" in p.stderr, p.stderr[-800:]


# ---------------------------------------------------------------------------------------------------- (e)
def test_e_one_arm_is_consumed_exactly_once_by_concurrent_threads_and_processes(tmp_path):
    ctl = tmp_path / "e.json"
    sf.init_control_file(ctl)
    assert sf.arm(ctl, 1) == 1
    with ThreadPoolExecutor(16) as ex:  # 16 truly concurrent sends in one process
        won = list(ex.map(_consume, [(str(ctl), f"k{i}") for i in range(16)]))
    assert sum(won) == 1 and sf.armed(ctl) == 0
    sf.arm(ctl, 2)
    with ProcessPoolExecutor(6) as ex:  # and across processes (amberd vs the demo control server are separate processes)
        won = list(ex.map(_consume, [(str(ctl), f"p{i}") for i in range(12)]))
    assert sum(won) == 2 and sf.armed(ctl) == 0
    assert sf.arm(ctl, 3) == 3  # arming under the same lock composes with consumption


# ---------------------------------------------------------------------------------------------------- (b), (c), (d)
@pytest.mark.parametrize("outcome", ["delivered", "not_delivered"])
async def test_bcd_armed_send_parks_unknown_never_resends_then_reconcile_settles(tmp_path, outcome):
    with ExitStack() as cleanup:
        world = _world(tmp_path, cleanup, faults=True)
        base = world.start_amberd().removesuffix("/mcp")
        demo, ctl = _demo_control(world, cleanup)
        st = httpx2.get(f"{ctl}/demo/status", headers=AUTH, timeout=10).json()
        assert st["sandbox_faults"] is True and st["armed_unknown_sends"] == 0
        job, key = await _drive_first_send(world, base, ctl)

        # (b) parked UNKNOWN_OUTCOME; the mail WAS delivered exactly once; a reconcile ticket is open; the API lists it
        [(mid,)] = _mail(world, key)
        assert sf.attempts(world.sandbox_faults, key) == 1 and sf.armed(world.sandbox_faults) == 0
        async with demo_mod.amberd_client(base + "/mcp", TOKEN) as c:
            t = await ticket(c, world, job, "Reconcile uncertain send")
        assert t["title"].startswith("Reconcile uncertain send")
        listed = httpx2.get(f"{base}/api/workspace/reconciliation", headers=AUTH, timeout=30).json()
        items = listed.get("items") or listed.get("rows") or listed.get("reconciliation") or []
        assert any(r.get("idem_key") == key or r.get("idempotency_key") == key for r in items), listed
        # never blind-resent: give the engine time to (wrongly) retry, the row and mail stay put
        import asyncio
        await asyncio.sleep(2)
        assert dict((k, s) for k, s, _ in _ledger(world, job))[key] == "UNKNOWN_OUTCOME"
        assert len(_mail(world, key)) == 1 and sf.attempts(world.sandbox_faults, key) == 1
        assert httpx2.get(f"{ctl}/demo/status", headers=AUTH, timeout=10).json()["armed_unknown_sends"] == 0

        if outcome == "delivered":  # (c) operator confirms with the real Message-ID: COMMITTED, no second send
            res = _reconcile(base, job, key, {"outcome": "delivered", "external_ref": mid})
            assert res["settled"] is True and res["row"]["status"] == "COMMITTED", res
            await asyncio.sleep(1)
            assert dict((k, s) for k, s, _ in _ledger(world, job))[key] == "COMMITTED"
            assert [r[2] for r in _ledger(world, job) if r[0] == key] == [mid]
            assert len(_mail(world, key)) == 1 and sf.attempts(world.sandbox_faults, key) == 1
        else:  # (d) not delivered: exactly one re-send under the SAME key (the sandbox provider dedupes it on that key)
            res = _reconcile(base, job, key, {"outcome": "not_delivered"})
            await _until(lambda: dict((k, s) for k, s, _ in _ledger(world, job))[key] == "COMMITTED", "COMMITTED after re-send")
            assert sf.attempts(world.sandbox_faults, key) == 2, "exactly one extra send"
            assert len(_mail(world, key)) == 1, "same key: the provider dedupes, so still one stored message"
            assert [r[2] for r in _ledger(world, job) if r[0] == key] == [mid]
            await asyncio.sleep(1)
            assert sf.attempts(world.sandbox_faults, key) == 2
        # the other RFQs of the same job were not touched by the single arm
        others = [s for k, s, _ in _ledger(world, job) if k != key]
        assert others and all(s == "COMMITTED" for s in others), others
