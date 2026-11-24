#!/usr/bin/env python
"""Seed a live amberd for Mission Control: the real Alpha flow (Job #1) and the late-submittals chase (Job #2).

    uv run --all-packages python scripts/seed_alpha.py --dir var/mission_control_seed [--token SECRET] [--finish]

It reuses the e2e harness (``evals/test_wave2_procurement_e2e.py``, ``evals/test_job2_late_submittals_e2e.py``): seven
real MCP server subprocesses plus amberd (which now also serves ``/api``), the rendered Alpha fixtures, real PDFs in the
blob store. Job #1 stops with the Rev B award ticket OPEN (the provisional Rev A ticket is SUPERSEDED, the old nonce
is STALE) so the UI can approve it live; ``--finish`` approves it. Job #2 runs to SUCCEEDED (5 emails in the ledger).
The script then prints the amberd URL and stays up until Ctrl+C.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import sys
from contextlib import ExitStack
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "evals"))

from mcp import Client  # noqa: E402
from test_connectors_harness import ServerProc, call  # noqa: E402
from test_job2_late_submittals_e2e import start_job as start_job2, submit_window  # noqa: E402
from test_wave2_procurement_e2e import (  # noqa: E402
    AMBERD, World, approve, receive, start_job, submit_context, ticket, until_state,
)


class SeedWorld(World):
    """World whose amberd config is a real copy (no symlinks: Windows needs privileges for those) and which serves /api."""

    def __init__(self, path, cleanup, token: str | None):
        super().__init__(path, cleanup)
        self.token = token

    def start_amberd(self):
        config = self.path / "config"
        if config.exists():
            shutil.rmtree(config)
        (config / "templates").mkdir(parents=True)
        for f in (ROOT / "config/templates").iterdir():
            shutil.copy(f, config / "templates" / f.name)
        shutil.copy(ROOT / "config/pricing.yaml", config / "pricing.yaml")
        servers = yaml.safe_load((ROOT / "config/servers.yaml").read_text())
        for row in servers["servers"]:
            if row["server"] in self.urls:
                row.update(url=self.urls[row["server"]], enabled=True)
        (config / "servers.yaml").write_text(yaml.safe_dump(servers))
        env = {"AMBER_TOKEN": self.token} if self.token else {}
        proc = ServerProc("amberd.cli", self.path, [
            "--db", str(self.harness), "--blob-dir", str(self.blobs), "--config", str(config),
            "--economics-dir", str(ROOT / "var/economics"), "--retry-base-seconds", "0.02"], env=env)
        self.amberd_proc = proc
        return self.start(proc)


async def seed(world: SeedWorld, finish: bool) -> dict[str, str]:
    amberd = world.start_amberd()
    jobs: dict[str, str] = {}
    async with Client(amberd) as c:
        # ---- Job #1: procurement with the Rev B award flip
        job = await start_job(c)
        jobs["job1"] = job
        await submit_context(c, job)
        await approve(c, await ticket(c, world, job, "Approve RFQs"))
        for vendor, name in (("V-A", "email_VA_quote.eml"), ("V-B", "email_VB_quote.eml"), ("V-C", "email_VC_quote.eml")):
            await receive(c, job, vendor, name)
        await receive(c, job, "V-X", "email_VX_unsolicited.eml")
        await receive(c, job, "V-D", "email_VD_nobid.eml", disposition="NO_BID")
        await ticket(c, world, job, "Approve V-C Rev A")
        await receive(c, job, "V-B", "email_VB_revB.eml", rev="B")
        updated = await ticket(c, world, job, "Approve V-B Rev B")
        if finish:
            await approve(c, updated)
            await until_state(c, job, lambda x: x["status"] == "SUCCEEDED", world=world)

        # ---- Job #2: chase every submittal more than a week late
        created = await start_job2(c, request_id="mission-control-job2")
        job2 = created["job_id"]
        jobs["job2"] = job2
        await submit_window(c, job2)
        await approve(c, await ticket(c, world, job2, "Approve 5 submittal follow-up"))
        await until_state(c, job2, lambda s: s["status"] == "SUCCEEDED", world=world)
    return {**jobs, "amberd": amberd.removesuffix("/mcp")}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=str(ROOT / "var/mission_control_seed"))
    ap.add_argument("--token", default=os.environ.get("AMBER_TOKEN"), help="require this bearer token (default: $AMBER_TOKEN or open)")
    ap.add_argument("--finish", action="store_true", help="also approve the Rev B award ticket")
    ap.add_argument("--no-hold", action="store_true", help="exit (stopping every server) right after seeding")
    a = ap.parse_args()
    path = Path(a.dir).resolve()  # servers run with cwd=<dir>: relative paths would resolve inside it
    if path.exists():
        shutil.rmtree(path)
    path.mkdir(parents=True)
    with ExitStack() as cleanup:
        world = SeedWorld(path, cleanup, a.token)
        world.start_specialists()
        info = asyncio.run(seed(world, a.finish))
        print(json.dumps(info, indent=2), flush=True)
        print(f"VITE_AMBERD_URL={info['amberd']}", flush=True)
        if not a.no_hold:
            print("amberd is up; Ctrl+C to stop.", flush=True)
            try:
                asyncio.run(asyncio.sleep(10**9))
            except KeyboardInterrupt:
                pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
