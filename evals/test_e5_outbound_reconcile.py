"""E5 (#39): approved outbound through the official remote MCP servers, UNKNOWN_OUTCOME reconciliation, multi-turn mail,
Slack/Teams notifications, the Outlook scaffold and the provider fault suite. ALL non-live.

Real engine + real SQLite files + REAL Streamable-HTTP MCP servers on 127.0.0.1 (``mcp_gmail.mock_gmail_mcp`` extended with
the documented send tools, and small mock Slack / Outlook servers defined in this file). Nothing here contacts any vendor
endpoint; the live two-mailbox / Slack workspace / M365 runs are owner-gated and are NOT performed.
"""
from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from amber_schemas.validate import contract_text  # noqa: E402
from ops import _common as C  # noqa: E402
from ops import migrate as M  # noqa: E402
from ops import rollback as RB  # noqa: E402

pytestmark = pytest.mark.anyio

NEW_CHECK = "'PREPARED','COMMITTED','FAILED','COMPENSATED','UNKNOWN_OUTCOME'"
OLD_CHECK = "'PREPARED','COMMITTED','FAILED','COMPENSATED'"


def q(db: Path, sql: str, *a) -> list[tuple]:
    c = sqlite3.connect(db)
    try:
        return c.execute(sql, a).fetchall()
    finally:
        c.close()


# ===================================================================== contract + migration
def _old_contract_db(path: Path) -> None:
    """A database created by the PREVIOUS frozen harness.sql (the only difference is the ledger status CHECK)."""
    old = contract_text("harness.sql").replace(NEW_CHECK, OLD_CHECK)
    assert old != contract_text("harness.sql")
    c = sqlite3.connect(path)
    c.executescript(old)
    c.execute("INSERT INTO jobs(job_id, client_request_id, goal_text, goal_spec) VALUES ('j','r','g','{}')")
    c.execute("INSERT INTO idempotency_ledger(idem_key,job_id,node_id,connector,action,request_hash,status)"
              " VALUES ('k1','j','n','email','send_email','h','PREPARED')")
    c.execute("INSERT INTO idempotency_ledger(idem_key,job_id,node_id,connector,action,request_hash,status,external_ref)"
              " VALUES ('k2','j','n2','email','send_email','h2','COMMITTED','<m@x>')")
    c.commit()
    c.close()


def test_contract_allows_unknown_outcome_and_both_copies_are_identical():
    a = (ROOT / "kaya-track01-blueprint/schemas/harness.sql").read_bytes()
    b = (ROOT / "packages/amber_schemas/src/amber_schemas/contracts/harness.sql").read_bytes()
    assert a == b and NEW_CHECK.encode() in a
    c = sqlite3.connect(":memory:")
    c.executescript(contract_text("harness.sql"))
    c.execute("INSERT INTO jobs(job_id, client_request_id, goal_text, goal_spec) VALUES ('j','r','g','{}')")
    c.execute("INSERT INTO idempotency_ledger(idem_key,job_id,node_id,connector,action,request_hash,status)"
              " VALUES ('k','j','n','gmail','send_email','h','UNKNOWN_OUTCOME')")
    with pytest.raises(sqlite3.IntegrityError):
        c.execute("INSERT INTO idempotency_ledger(idem_key,job_id,node_id,connector,action,request_hash,status)"
                  " VALUES ('k2','j','n','gmail','send_email','h','BOGUS')")


def test_forward_migration_rebuilds_an_old_ledger_keeps_rows_and_rolls_back(tmp_path):
    from importlib import util
    spec = util.spec_from_file_location("e5_harness_migrations", ROOT / "scripts/ops/migrations/harness.py")
    mod = util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    migs = M.validate_registry(list(mod.MIGRATIONS))
    db = tmp_path / "harness.db"
    _old_contract_db(db)
    pre = C.digest_file(db)
    conn = C.connect(db, ro=True, fk=False)
    try:
        assert M.contract_violations(conn), "an old database deviates from the new frozen contract"
    finally:
        conn.close()
    # without the migration's declared exemption the pre-check refuses (the guard still bites)
    bare = [M.Migration(1, "bare", migs[0].up, migs[0].down)]
    with pytest.raises(C.OpsError, match="already deviates"):
        M.migrate(db, bare, role="harness")
    dry = M.migrate(db, migs, role="harness")
    assert dry["dry_run"] and dry["dry_run_result_version"] == 1 and C.digest_file(db) == pre
    rep = M.migrate(db, migs, role="harness", apply=True, snapshot_dir=tmp_path / "snaps")
    assert rep["to_version"] == 1
    assert q(db, "SELECT idem_key,status,external_ref FROM idempotency_ledger ORDER BY 1") == [
        ("k1", "PREPARED", None), ("k2", "COMMITTED", "<m@x>")]
    c = C.connect(db, fk=True)
    try:
        assert M.contract_violations(c) == [] and c.execute("PRAGMA foreign_key_check").fetchall() == []
        c.execute("UPDATE idempotency_ledger SET status='UNKNOWN_OUTCOME' WHERE idem_key='k1'")  # now permitted
        # down refuses while a possibly-sent effect is unresolved
        with pytest.raises(C.OpsError, match="UNKNOWN_OUTCOME"):
            RB.rollback_down(db, migs, 0, role="harness", apply=True)
        c.execute("UPDATE idempotency_ledger SET status='PREPARED' WHERE idem_key='k1'")
    finally:
        c.close()
    out = RB.rollback_down(db, migs, 0, role="harness", apply=True)
    assert out["to_version"] == 0
    assert "UNKNOWN_OUTCOME" not in q(db, "SELECT sql FROM sqlite_master WHERE name='idempotency_ledger'")[0][0]
    assert q(db, "SELECT idem_key FROM idempotency_ledger ORDER BY 1") == [("k1",), ("k2",)]
    assert C.digest_file(db) == pre, "down-rollback reproduces the pre-migration logical digest"
