"""Exercise the suite through sandbox processes and inspect its saved observations."""
import json
import os
import subprocess
import sys
from pathlib import Path


def test_silence_and_unsupported_scenario(tmp_path):
    root = Path(__file__).resolve().parents[1]
    output = tmp_path / 'result'
    env = {k: v for k, v in os.environ.items() if not k.startswith('AMBER_')}
    completed = subprocess.run([sys.executable, str(root / 'scripts/run_disruption_suite.py'),
        '--output', str(output), '--scenario', 'no_reply', '--scenario', 'late_reply', '--scenario', 'absent_approver'],
        cwd=root, env=env, capture_output=True, text=True, timeout=120, check=False)
    assert completed.returncode == 1, completed.stdout + completed.stderr
    report = json.loads((output / 'scorecard.json').read_text())
    cases = {case['scenario']: case for case in report['scenarios']}
    assert cases['absent_approver']['result'] == 'NOT SUPPORTED'
    assert cases['late_reply']['result'] == 'PASS', cases['late_reply']
    silence = cases['no_reply']
    assert silence['result'] in ('PASS', 'FAIL')
    assert silence['observations']['outbound_count'] == 5
    assert silence['observations']['distinct_outbound_keys'] == 5
    assert any(t[0].startswith('Vendor silent: V-B') for t in silence['observations']['approval_tickets'])
    assert silence['observations']['purchase_orders'] == []
    assert (output / 'scorecard.md').is_file()
