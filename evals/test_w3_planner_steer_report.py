"""T-10 through the real flagship service and a controlled HTTP planner provider."""
from __future__ import annotations

import json
import sqlite3
import sys
import threading
from contextlib import ExitStack
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
from mcp import Client

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_wave2_procurement_e2e import AMBERD, World, approve, call, receive, rows, submit_context, ticket  # noqa: E402

pytestmark = [pytest.mark.e2e, pytest.mark.anyio]


async def test_w3_goal_steering_and_verified_reports(tmp_path):
    calls = []

    class PlannerProvider(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            calls.append(body["response_format"]["json_schema"]["strict"])
            fields = {"job_type": "procure_package", "package_id": "SWG-480V-DC02", "spec_section": "26 23 00",
                      "budget_cap_usd": 1_450_000, "vendor_pool": ["V-A", "V-B", "V-C", "V-D"],
                      "required_on_site_date": None, "order_by_date": "2027-01-01"}
            response = json.dumps({"choices": [{"finish_reason": "stop", "message": {"content": json.dumps(fields)}}],
                                   "usage": {"prompt_tokens": 40, "completion_tokens": 60}}).encode()
            self.send_response(200)
            self.send_header("Content-Length", str(len(response)))
            self.end_headers()
            self.wfile.write(response)

    with ExitStack() as cleanup:
        provider = cleanup.enter_context(ThreadingHTTPServer(("127.0.0.1", 0), PlannerProvider))
        worker = threading.Thread(target=provider.serve_forever)
        worker.start()
        cleanup.callback(worker.join)
        cleanup.callback(provider.shutdown)

        class PlannerWorld(World):
            def start(self, proc):
                if proc.module == "amberd.cli":
                    proc.env.update(
                        AMBER_LLM_PROVIDERS="openai",
                        AMBER_OPENAI_BASE_URL=f"http://127.0.0.1:{provider.server_port}/v1",
                        OPENAI_API_KEY="synthetic-local",
                        AMBER_LLM_REPLAY_DIR=str(tmp_path / "replay"),
                    )
                return super().start(proc)

        world = PlannerWorld(tmp_path, cleanup)
        world.start_specialists()
        async with Client(world.start_amberd()) as c:
            creation = (await call(c, AMBERD, "create_procurement_job", {
                "goal_text": "Procure package SWG-480V-DC02, spec 26 23 00, budget $1,450,000, vendors V-A, V-B, V-C, V-D.",
                "client_request_id": "t10-alpha-job",
            }))["result"]
            job = creation["job_id"]
            assert calls == [True]
            assert creation["goal_spec"]["budget_cap_usd"] == 1_450_000
            assert "order_by_date" not in creation["goal_spec"]
            await submit_context(c, job)
            await approve(c, await ticket(c, world, job, "Approve RFQs"))
            for vendor, filename in (
                ("V-A", "email_VA_quote.eml"), ("V-B", "email_VB_quote.eml"), ("V-C", "email_VC_quote.eml"),
            ):
                await receive(c, job, vendor, filename)
            await receive(c, job, "V-D", "email_VD_nobid.eml", disposition="NO_BID")
            old_award = await ticket(c, world, job, "Approve V-C Rev A")

            args = {"job_id": job, "requested_by": "alpha-reviewer", "instruction": "need date moves to 2027-11-15"}
            preview = (await call(c, AMBERD, "steer_job", args))["result"]
            assert not preview["applied"]
            affected = set(preview["invalidated_nodes"])
            assert affected == {"schedule_risk:V-A", "schedule_risk:V-B", "schedule_risk:V-C", "recommend", "hitl_award"}
            assert rows(world.harness, "SELECT COUNT(*) FROM event_log WHERE job_id=? AND event_type='CONSTRAINT_CHANGED'",
                        job) == [(0,)]
            contradiction = (await call(c, AMBERD, "steer_job", {
                **args, "instruction": "Hold V-A and negotiate with V-A", "confirm": True,
            }))["result"]
            assert not contradiction["applied"] and contradiction["parsed_actions"][0]["args"]["question"]
            applied = (await call(c, AMBERD, "steer_job", {**args, "confirm": True}))["result"]
            assert applied["applied"] and set(applied["invalidated_nodes"]) == affected
            new_award = await ticket(c, world, job, "Approve V-C Rev A")
            assert new_award["decision_nonce"] != old_award["decision_nonce"]
            assert world.node_output(job, "schedule_risk:V-A")["need_date"] == "2027-11-15"
            for report_kind in ("bid_tab", "compliance_matrix", "risk_register", "award_packet"):
                report = (await call(c, AMBERD, "get_verified_report", {
                    "job_id": job, "report_kind": report_kind, "format": "markdown",
                }))["result"]
                assert report["is_final"] and report["unverified_claims"] == 0, report_kind
                assert report["body"]["markdown"].startswith("# ")
            assert rows(world.mail, "SELECT COUNT(*) FROM mail_messages") == [(4,)]

            # Change the persisted roll-up without changing the cited quote.
            # A valid-looking report must not launder the unsupported total.
            from amber_connectors_sdk.blobs import BlobStore

            aggregate = world.node_output(job, "level_bids")
            aggregate["result"]["bid_tab"][0]["leveled_total"] += 1
            changed, _ = BlobStore(world.blobs).put_bytes(json.dumps(aggregate).encode())
            with sqlite3.connect(world.harness) as db:
                db.execute("UPDATE dag_nodes SET output_ref=? WHERE job_id=? AND node_id='level_bids'", (changed, job))
            report = (await call(c, AMBERD, "get_verified_report", {"job_id": job, "report_kind": "bid_tab"}))["result"]
            assert not report["is_final"] and report["unverified_claims"] >= 1
