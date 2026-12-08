"""Exercise the actual connected demo and its persisted proof, in a fresh output directory."""
from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path


def test_reliability_demo_end_to_end(tmp_path):
    root = Path(__file__).resolve().parents[1]
    output = tmp_path / "run"
    proc = subprocess.run([sys.executable, str(root / "scripts/reliability_demo.py"), "--dir", str(output)],
                          cwd=root, capture_output=True, text=True, timeout=300)
    assert proc.returncode == 0, proc.stdout + proc.stderr
    scenario = json.loads((output / "scenario.json").read_text())
    proof = json.loads((output / "proof" / f"proof_{scenario['job_id']}.json").read_text())
    assert scenario["status"] == "PASSED" and len(scenario["steps"]) == 11
    assert proof["job_id"] == scenario["job_id"]
    assert proof["outcome"] == "COMPLETED_WITH_HANDOFF"
    assert proof["checks"]["repeated_logical_sends"] == 0
    assert (output / "proof" / f"proof_{scenario['job_id']}.md").exists()
