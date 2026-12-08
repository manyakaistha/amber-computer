"""Exercise the suite through sandbox processes and inspect its saved observations."""
import json
import subprocess
import sys
from pathlib import Path


def run_scenarios(tmp_path, *scenarios):
    root = Path(__file__).resolve().parents[1]
    output = tmp_path / "result"
    args = [arg for scenario in scenarios for arg in ("--scenario", scenario)]
    completed = subprocess.run(
        [sys.executable, str(root / "scripts/run_disruption_suite.py"), "--output", str(output), *args],
        cwd=root, capture_output=True, text=True, timeout=120, check=False,
    )
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert (output / "scorecard.md").is_file()
    report = json.loads((output / "scorecard.json").read_text())
    return {case["scenario"]: case for case in report["scenarios"]}


def test_vendor_silence_and_late_reply(tmp_path):
    cases = run_scenarios(tmp_path, "no_reply", "late_reply")
    assert cases["late_reply"]["result"] == "PASS", cases["late_reply"]
    silence = cases["no_reply"]["observations"]
    assert silence["job_status"] == "WAITING_HUMAN"
    assert silence["outbound_count"] == silence["distinct_outbound_keys"] == 5
    assert any(title.startswith("Vendor silent: V-B") and status == "OPEN"
               for title, status in silence["approval_tickets"])
    assert silence["purchase_orders"] == []


def test_crash_during_send_reconciles_provider_acceptance(tmp_path):
    case = run_scenarios(tmp_path, "crash_during_send")["crash_during_send"]
    observed = case["observations"]
    assert observed["crash"] == {"hard_kill": True, "outbound_count": 5, "reminder_ledger": ["PREPARED"]}
    assert observed["outbound_count"] == observed["distinct_outbound_keys"] == 5
    assert observed["ledger"].count(["remind:V-B", "COMMITTED"]) == 1
    assert observed["reminder_commit_path"] == ["reconcile"]
    assert observed["purchase_orders"] == []


def test_erp_outage_parks_approved_award_then_recovers(tmp_path):
    case = run_scenarios(tmp_path, "erp_outage")["erp_outage"]
    parked = case["checkpoints"]["outage"]
    assert ["Approve V-C Rev A", "APPROVED"] in parked["approval_tickets"]
    assert ["Specialist unavailable: mcp-erp", "OPEN"] in parked["approval_tickets"]
    assert parked["job_status"] == "WAITING_HUMAN"
    assert parked["purchase_orders"] == []
    assert ["po_draft", "COMMITTED"] not in parked["ledger"]
    observed = case["observations"]
    assert observed["job_status"] == "SUCCEEDED"
    assert observed["purchase_orders"] == [["V-C", 1_329_000, "DRAFT"]]
    assert observed["ledger"].count(["po_draft", "COMMITTED"]) == 1
