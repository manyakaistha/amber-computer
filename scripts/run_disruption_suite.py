#!/usr/bin/env python
"""Run neutral procurement disruption scenarios against a sandbox adapter."""
from __future__ import annotations

import argparse
import asyncio
import json
import os
import secrets
import socket
import sys
import tempfile
import time
import traceback
from contextlib import ExitStack
from pathlib import Path
from typing import Protocol

import yaml
from amber_harness.clock import advance_clock_file

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / 'scripts'), str(ROOT / 'evals')]
from demo import amberd_client  # noqa: E402
from seed_alpha import FixedPortServerProc, SeedWorld, approve, receive, start_job, submit_context, ticket, until_state  # noqa: E402
from reliability_demo import rows  # noqa: E402
from test_wave2_procurement_e2e import AMBERD, call  # noqa: E402


class Adapter(Protocol):
    async def start(self) -> None: ...
    async def inject_event(self, event: dict) -> None: ...
    async def advance_clock(self, days: float) -> None: ...
    async def approve(self, title: str, option: str | None = None) -> None: ...
    async def observe(self) -> dict: ...


def free_port() -> int:
    for port in range(19600, 19700):
        with socket.socket() as sock:
            try:
                sock.bind(('127.0.0.1', port))
                return port
            except OSError:
                continue
    raise RuntimeError('No available port in 19600–19699')


class RestrictedWorld(SeedWorld):
    def start(self, proc):
        # The specialist and connector launchers have different command lines.
        if hasattr(proc, 'extra_env'):
            proc.port = free_port()
            proc.url = f'http://127.0.0.1:{proc.port}/mcp'
        elif not isinstance(proc, FixedPortServerProc):
            proc = FixedPortServerProc(proc.module, proc.tmp, proc.args, proc.env, port=free_port())
        return super().start(proc)


class AmberAdapter:
    def __init__(self, path: Path, cleanup: ExitStack):
        self.path, self.cleanup = path, cleanup
        self.token = secrets.token_urlsafe(24)
        self.world = RestrictedWorld(path, cleanup, self.token, amberd_port=None, economics_dir=path / 'economics')
        self.world.clock_file = path / 'clock.json'
        self.world.clock_file.write_text('{"offset_seconds": 0}')
        self.client = None
        self.job = None
        self.duplicate = None

    async def start(self):
        self.world.start_specialists()
        self.world.amberd_port = free_port()
        url = self.world.start_amberd()
        self.client = await self.cleanup.enter_async_context(amberd_client(url, self.token))
        self.job = await start_job(self.client, request_id='disruption-suite')
        await submit_context(self.client, self.job)
        await self.approve('Approve RFQs')
        await until_state(self.client, self.job, lambda s: s['node_counts'].get('WAITING', 0) >= 4, world=self.world)

    async def inject_event(self, event):
        result = await receive(self.client, self.job, event['vendor'], event['fixture'],
                               rev=event.get('revision', 'A'), **event.get('meta', {}))
        self.duplicate = result.get('duplicate', False)

    async def advance_clock(self, days):
        advance_clock_file(self.world.clock_file, days=days)

    async def approve(self, title, option=None):
        t = await ticket(self.client, self.world, self.job, title)
        if option:
            await call(self.client, AMBERD, 'resolve_hitl_approval', {'hitl_id': t['hitl_id'],
                'decision_nonce': t['decision_nonce'], 'decision': 'approve', 'option_id': option,
                'resolved_by': 'script:disruption-suite'})
        else:
            await approve(self.client, t)

    async def observe(self):
        w = self.world
        state = (await call(self.client, AMBERD, 'get_job_state', {'job_id': self.job}))['result']
        messages = rows(w.mail, "SELECT idempotency_key FROM mail_messages WHERE direction='OUTBOUND'")
        tickets = rows(w.harness, 'SELECT title,status FROM hitl_requests WHERE job_id=?', self.job)
        ledger = rows(w.harness, 'SELECT node_id,status FROM idempotency_ledger WHERE job_id=?', self.job)
        po = rows(w.erp, 'SELECT vendor_id,amount_usd,status FROM purchase_orders')
        return {'outbound_count': len(messages), 'distinct_outbound_keys': len({r[0] for r in messages if r[0]}),
                'approval_tickets': [list(r) for r in tickets], 'ledger': [list(r) for r in ledger],
                'purchase_orders': [list(r) for r in po], 'job_status': state['status'],
                'duplicate': self.duplicate}


async def run_case(case, path, adapter_factory=AmberAdapter):
    started = time.monotonic()
    result = {'scenario': case['id'], 'result': 'NOT SUPPORTED', 'reason': case.get('unsupported', ''),
              'criteria': [{'criterion': c['description'], 'observed': None, 'pass': None} for c in case['criteria']],
              'model_calls': 0, 'tokens': 0}
    if case.get('unsupported'):
        result['runtime_seconds'] = round(time.monotonic() - started, 3)
        return result
    from contextlib import AsyncExitStack
    try:
        with ExitStack() as cleanup:
            async with AsyncExitStack() as async_cleanup:
                adapter = adapter_factory(path, cleanup)
                # Async contexts must close before the subprocesses do.
                adapter.cleanup = async_cleanup
                await adapter.start()
                for step in case['timeline']:
                    if step['action'] == 'event':
                        await adapter.inject_event(step)
                    elif step['action'] == 'advance':
                        await adapter.advance_clock(step['days'])
                    elif step['action'] == 'approve':
                        await adapter.approve(step['title'], step.get('option'))
                    elif step['action'] == 'wait_ticket':
                        await ticket(adapter.client, adapter.world, adapter.job, step['title'])
                    elif step['action'] == 'wait_reminder':
                        await until_state(adapter.client, adapter.job, lambda s: bool(rows(adapter.world.harness, "SELECT 1 FROM waits WHERE job_id=? AND node_id='await_quote_2:V-B' AND status='OPEN'", adapter.job)), world=adapter.world)
                observed = await adapter.observe()
                result['observations'] = observed
                for criterion, scored in zip(case['criteria'], result['criteria'], strict=True):
                    value = observed[criterion['field']]
                    scored['observed'] = value
                    if 'equals' in criterion:
                        scored['pass'] = value == criterion['equals']
                    elif 'ticket_prefix' in criterion:
                        scored['pass'] = any(t[0].startswith(criterion['ticket_prefix']) for t in value)
                    elif 'ticket_status' in criterion:
                        scored['pass'] = any(t[0].startswith(criterion['ticket_status'][0]) and t[1] == criterion['ticket_status'][1] for t in value)
                    elif 'ledger_node' in criterion:
                        scored['pass'] = value.count([criterion['ledger_node'], 'COMMITTED']) == 1
                failed = [c['criterion'] for c in result['criteria'] if not c['pass']]
                result.update(result='FAIL' if failed else 'PASS', reason='; '.join(failed) if failed else 'All criteria met')
    except Exception as exc:
        (path / 'error.log').write_text(traceback.format_exc())
        result.update(result='FAIL', reason=f'{type(exc).__name__}: {exc}')
    result['runtime_seconds'] = round(time.monotonic() - started, 3)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, help='new or empty output directory')
    parser.add_argument('--scenario', action='append', help='scenario id; repeat to select multiple')
    args = parser.parse_args()
    path = args.output.resolve() if args.output else Path(tempfile.mkdtemp(prefix='amber-disruptions-'))
    if path.exists() and any(path.iterdir()):
        parser.error('output directory must be empty')
    path.mkdir(parents=True, exist_ok=True)
    for key in list(os.environ):
        if key.startswith('AMBER_') or key in ('ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GROQ_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY'):
            os.environ.pop(key)
    cases = [yaml.safe_load(p.read_text()) for p in sorted((ROOT / 'evals/disruptions/scenarios').glob('*.yaml'))]
    if args.scenario:
        missing = set(args.scenario) - {c['id'] for c in cases}
        if missing:
            parser.error(f'unknown scenarios: {sorted(missing)}')
        cases = [c for c in cases if c['id'] in args.scenario]
    started = time.monotonic()
    results = []
    for case in cases:
        case_dir = path / case['id']
        case_dir.mkdir()
        result = asyncio.run(run_case(case, case_dir))
        results.append(result)
        print(f"{result['scenario']}: {result['result']} — {result['reason']}", flush=True)
    report = {'mode': 'synthetic fixtures; deterministic extraction; scripted approvals; zero model calls and tokens',
              'runtime_seconds': round(time.monotonic() - started, 3), 'scenarios': results}
    (path / 'scorecard.json').write_text(json.dumps(report, indent=2) + '\n')
    lines = ['# Disruption suite', '', report['mode'], '', '| Scenario | Result | Reason |', '|---|---|---|']
    lines += [f"| {r['scenario']} | {r['result']} | {r['reason'].replace('|', '/')} |" for r in results]
    lines += ['', f"Total runtime: {report['runtime_seconds']} seconds", '', '## Criterion observations', '']
    for r in results:
        lines += [f"### {r['scenario']}", '', f"Runtime: {r['runtime_seconds']} seconds; model calls: {r['model_calls']}; tokens: {r['tokens']}", '']
        lines += [f"- {c['criterion']}: {json.dumps(c['observed'])} ({c['pass']})" for c in r['criteria']]
        lines.append('')
    (path / 'scorecard.md').write_text('\n'.join(lines))
    print(f'Scorecard: {path}')
    return 0 if all(r['result'] == 'PASS' for r in results) else 1


if __name__ == '__main__':
    raise SystemExit(main())
