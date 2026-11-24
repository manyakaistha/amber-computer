"""ERP system of record (``erp.db``): every operation of ``mcp-erp`` as a plain async method.

The MCP tools (``server.py``) and the ``LedgeredConnector`` adapter (``connector.py``) are thin wrappers over this
class, so the engine-side adapter and the HTTP tool exercise exactly the same code and the same DB file.

Invariants (each has a test on the real DB file):
* purchase orders are DRAFT only: nothing in this package can issue one (``purchase_orders.status`` never becomes
  ISSUED), and ``create_po_draft`` needs a ``hitl_approval_id``;
* every write is idempotent on ``idempotency_key``; the same key with different arguments is ``CONFLICT``;
* a vendor id that is not an ERP ``vendors`` row is ``NOT_FOUND``: nothing is created for, or ordered from, it.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from amber_connectors_sdk.blobs import BlobStore
from amber_connectors_sdk.sqlite_actor import SqliteActor
from amber_connectors_sdk.tools import ToolFailure

from mcp_erp.ddl import erp_ddl

SUBMITTAL_STATUSES = frozenset({"NOT_SUBMITTED", "SUBMITTED", "IN_REVIEW", "APPROVED", "APPROVED_AS_NOTED",
                                "REVISE_RESUBMIT", "REJECTED"})
BALL_IN_COURT = frozenset({"VENDOR", "GC", "ARCHITECT", "ENGINEER", "OWNER"})
PATCHABLE_COLUMNS = frozenset({"status", "ball_in_court", "last_activity_at"})
PO_SEQ_START = 123


def now_iso() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def request_hash(action: str, args: dict[str, Any]) -> str:
    body = {k: v for k, v in args.items() if k != "idempotency_key"}
    return hashlib.sha256(json.dumps([action, body], sort_keys=True, separators=(",", ":")).encode()).hexdigest()


class ErpStore:
    name = "erp"

    def __init__(self, path: str | Path, *, blob_dir: str | Path | None = None) -> None:
        self.path = str(path)
        self.db = SqliteActor(path, init_sql=erp_ddl(), name="erp")
        self.blobs = BlobStore(blob_dir)

    def close(self) -> None:
        self.db.close()

    # ---------------------------------------------------------------- idempotency log helpers
    @staticmethod
    def _replay(c: sqlite3.Connection, key: str, action: str, rh: str) -> dict[str, Any] | None:
        row = c.execute("SELECT action, request_hash, result FROM erp_idempotency WHERE idempotency_key=?",
                        (key,)).fetchone()
        if row is None:
            return None
        if row["action"] != action or row["request_hash"] != rh:
            raise ToolFailure("CONFLICT", f"idempotency_key {key[:12]}... was already used for a different request "
                                          f"({row['action']}); refusing to replay or re-run")
        return json.loads(row["result"])

    @staticmethod
    def _remember(c: sqlite3.Connection, key: str, action: str, rh: str, result: dict[str, Any]) -> None:
        c.execute("INSERT INTO erp_idempotency(idempotency_key, action, request_hash, result, created_at)"
                  " VALUES (?,?,?,?,?)", (key, action, rh, json.dumps(result, sort_keys=True), now_iso()))

    async def _tx(self, fn: Callable[[sqlite3.Connection], Any]) -> Any:
        try:
            return await self.db.tx(fn)
        except sqlite3.IntegrityError as e:  # a constraint the checks above did not foresee: typed, never INTERNAL
            raise ToolFailure("CONFLICT", f"constraint violated: {e}") from e

    # ---------------------------------------------------------------- reads
    async def list_vendors(self, spec_section: str | None = None, prequalified_only: bool = False) -> dict[str, Any]:
        def _r(c: sqlite3.Connection) -> dict[str, Any]:
            out = []
            for r in c.execute("SELECT * FROM vendors ORDER BY vendor_id"):
                scope = json.loads(r["prequal_scope"])
                if spec_section and spec_section not in scope:
                    continue
                if prequalified_only and not r["prequalified"]:
                    continue
                out.append({"vendor_id": r["vendor_id"], "legal_name": r["legal_name"],
                            "prequalified": bool(r["prequalified"]), "prequal_scope": scope,
                            "rfq_email": r["rfq_email"], "status": r["status"], "db_ref": f"vendors:{r['vendor_id']}"})
            return {"vendors": out}
        return await self.db.read(_r)

    async def get_budget(self, budget_code: str) -> dict[str, Any]:
        def _r(c: sqlite3.Connection) -> dict[str, Any]:
            r = c.execute("SELECT * FROM budget_lines WHERE budget_code=?", (budget_code,)).fetchone()
            if r is None:
                raise ToolFailure("NOT_FOUND", f"budget_code {budget_code!r} is not an ERP budget line")
            return {"budget_code": r["budget_code"], "description": r["description"], "budget_usd": r["budget_usd"],
                    "committed_usd": r["committed_usd"], "available_usd": r["budget_usd"] - r["committed_usd"],
                    "db_ref": f"budget_lines:{r['budget_code']}"}
        return await self.db.read(_r)

    async def list_submittals(self, status_not_in: list[str] | None = None, due_before: str | None = None,
                              spec_section: str | None = None) -> dict[str, Any]:
        def _r(c: sqlite3.Connection) -> dict[str, Any]:
            rows = c.execute("SELECT * FROM submittals ORDER BY due_date, submittal_id").fetchall()
            out = []
            for r in rows:
                if status_not_in and r["status"] in status_not_in:
                    continue
                if due_before and not r["due_date"] < due_before:
                    continue
                if spec_section and r["spec_section"] != spec_section:
                    continue
                out.append({"submittal_id": r["submittal_id"], "spec_section": r["spec_section"], "title": r["title"],
                            "responsible_vendor_id": r["responsible_vendor_id"], "ball_in_court": r["ball_in_court"],
                            "due_date": r["due_date"], "status": r["status"], "last_activity_at": r["last_activity_at"],
                            "db_ref": f"submittals:{r['submittal_id']}"})
            return {"submittals": out}
        return await self.db.read(_r)

    async def list_project_parties(self) -> dict[str, Any]:
        def _r(c: sqlite3.Connection) -> dict[str, Any]:
            return {"parties": [{"role": r["role"], "display_name": r["display_name"], "email": r["email"],
                                 "status": r["status"], "db_ref": f"project_parties:{r['role']}"}
                                for r in c.execute("SELECT * FROM project_parties ORDER BY role")]}
        return await self.db.read(_r)

    # ---------------------------------------------------------------- vendor guard (shared with create_*)
    @staticmethod
    def _require_vendor(c: sqlite3.Connection, vendor_id: str, spec_section: str | None = None) -> sqlite3.Row:
        v = c.execute("SELECT * FROM vendors WHERE vendor_id=?", (vendor_id,)).fetchone()
        if v is None:
            raise ToolFailure("NOT_FOUND", f"vendor {vendor_id!r} is not an ERP vendors row; refusing (never invent "
                                           "or contact vendors outside the ERP master)")
        if v["status"] != "ACTIVE":
            raise ToolFailure("INVALID_INPUT", f"vendor {vendor_id} has status {v['status']}")
        if not v["prequalified"]:
            raise ToolFailure("INVALID_INPUT", f"vendor {vendor_id} is not prequalified")
        if spec_section and spec_section not in json.loads(v["prequal_scope"]):
            raise ToolFailure("INVALID_INPUT", f"vendor {vendor_id} is not prequalified for {spec_section}")
        return v

    # ---------------------------------------------------------------- create_rfq
    async def create_rfq(self, *, idempotency_key: str, erp_item_id: str, bid_due_at: str,
                         vendor_ids: list[str]) -> dict[str, Any]:
        if not vendor_ids:
            raise ToolFailure("INVALID_INPUT", "vendor_ids must name at least one vendor")
        rh = request_hash("create_rfq", {"erp_item_id": erp_item_id, "bid_due_at": bid_due_at, "vendor_ids": vendor_ids})

        def _tx(c: sqlite3.Connection) -> dict[str, Any]:
            prior = self._replay(c, idempotency_key, "create_rfq", rh)
            if prior is not None:
                return {**prior, "created": False}
            item = c.execute("SELECT * FROM equipment_items WHERE erp_item_id=?", (erp_item_id,)).fetchone()
            if item is None:
                raise ToolFailure("NOT_FOUND", f"erp_item_id {erp_item_id!r} is not an ERP equipment item")
            for vid in dict.fromkeys(vendor_ids):
                self._require_vendor(c, vid, item["spec_section"])
            n = c.execute("SELECT COUNT(*) FROM rfq_packages").fetchone()[0]
            rfq_id = f"RFQ-{item['package_id'].rsplit('-', 1)[-1]}-{2601 + n}"
            c.execute("INSERT INTO rfq_packages(rfq_id, erp_item_id, issued_at, bid_due_at, status) VALUES (?,?,?,?,?)",
                      (rfq_id, erp_item_id, now_iso(), bid_due_at, "ISSUED"))
            for vid in dict.fromkeys(vendor_ids):
                c.execute("INSERT INTO rfq_invitations(rfq_id, vendor_id) VALUES (?,?)", (rfq_id, vid))
            res = {"rfq_id": rfq_id, "status": "ISSUED", "created": True}
            self._remember(c, idempotency_key, "create_rfq", rh, res)
            return res
        return await self._tx(_tx)

    # ---------------------------------------------------------------- record_quote
    async def record_quote(self, *, idempotency_key: str, rfq_id: str, vendor_id: str, rev: str, artifact_id: str,
                           leveled_total_usd: int | None = None,
                           supersedes_quote_id: str | None = None) -> dict[str, Any]:
        rh = request_hash("record_quote", {"rfq_id": rfq_id, "vendor_id": vendor_id, "rev": rev, "artifact_id": artifact_id,
                                           "leveled_total_usd": leveled_total_usd,
                                           "supersedes_quote_id": supersedes_quote_id})

        def _tx(c: sqlite3.Connection) -> dict[str, Any]:
            prior = self._replay(c, idempotency_key, "record_quote", rh)
            if prior is not None:
                return {**prior, "created": False}
            if not c.execute("SELECT 1 FROM rfq_packages WHERE rfq_id=?", (rfq_id,)).fetchone():
                raise ToolFailure("NOT_FOUND", f"rfq_id {rfq_id!r} does not exist")
            self._require_vendor(c, vendor_id)
            if not c.execute("SELECT 1 FROM rfq_invitations WHERE rfq_id=? AND vendor_id=?", (rfq_id, vendor_id)).fetchone():
                raise ToolFailure("CONFLICT", f"vendor {vendor_id} was not invited to {rfq_id}; an unsolicited quote is "
                                              "not recorded against the RFQ")
            if not self.blobs.exists(artifact_id):
                raise ToolFailure("NOT_FOUND", f"artifact {artifact_id} is not in the vault blob store")
            quote_id = f"Q-{vendor_id}-{rev}"
            existing = c.execute("SELECT * FROM quotes WHERE rfq_id=? AND vendor_id=? AND rev=?",
                                 (rfq_id, vendor_id, rev)).fetchone()
            if existing is not None:
                if existing["artifact_id"] != artifact_id:
                    raise ToolFailure("CONFLICT", f"{vendor_id} rev {rev} is already recorded with a different artifact")
                res = {"quote_id": existing["quote_id"], "created": False}
                self._remember(c, idempotency_key, "record_quote", rh, {"quote_id": existing["quote_id"], "created": True})
                return res
            if supersedes_quote_id is not None:
                old = c.execute("SELECT * FROM quotes WHERE quote_id=?", (supersedes_quote_id,)).fetchone()
                if old is None or old["rfq_id"] != rfq_id or old["vendor_id"] != vendor_id:
                    raise ToolFailure("NOT_FOUND", f"supersedes_quote_id {supersedes_quote_id!r} is not a quote of "
                                                   f"{vendor_id} on {rfq_id}")
                if old["superseded_by"] is not None:
                    raise ToolFailure("CONFLICT", f"{supersedes_quote_id} is already superseded by {old['superseded_by']}")
            c.execute("INSERT INTO quotes(quote_id, rfq_id, vendor_id, rev, artifact_id, leveled_total_usd, received_at)"
                      " VALUES (?,?,?,?,?,?,?)", (quote_id, rfq_id, vendor_id, rev, artifact_id, leveled_total_usd, now_iso()))
            if supersedes_quote_id is not None:
                c.execute("UPDATE quotes SET superseded_by=? WHERE quote_id=?", (quote_id, supersedes_quote_id))
            c.execute("UPDATE rfq_invitations SET response='QUOTED' WHERE rfq_id=? AND vendor_id=?", (rfq_id, vendor_id))
            res = {"quote_id": quote_id, "created": True}
            self._remember(c, idempotency_key, "record_quote", rh, res)
            return res
        return await self._tx(_tx)

    # ---------------------------------------------------------------- create_po_draft (DRAFT ONLY)
    async def create_po_draft(self, *, idempotency_key: str, vendor_id: str, erp_item_id: str, budget_code: str,
                              amount_usd: int, terms: dict[str, Any], hitl_approval_id: str) -> dict[str, Any]:
        if not hitl_approval_id.strip():
            raise ToolFailure("INVALID_INPUT", "hitl_approval_id is required: a PO draft needs the award approval")
        if amount_usd <= 0:
            raise ToolFailure("INVALID_INPUT", "amount_usd must be positive")
        terms_json = json.dumps(terms, sort_keys=True)

        def _tx(c: sqlite3.Connection) -> dict[str, Any]:
            prior = c.execute("SELECT * FROM purchase_orders WHERE idempotency_key=?", (idempotency_key,)).fetchone()
            if prior is not None:
                same = (prior["vendor_id"], prior["erp_item_id"], prior["budget_code"], prior["amount_usd"],
                        prior["terms"]) == (vendor_id, erp_item_id, budget_code, amount_usd, terms_json)
                if not same:
                    raise ToolFailure("CONFLICT", f"idempotency_key {idempotency_key[:12]}... already created "
                                                  f"{prior['po_number']} with different arguments")
                return {"po_number": prior["po_number"], "status": "DRAFT", "created": False}
            item = c.execute("SELECT * FROM equipment_items WHERE erp_item_id=?", (erp_item_id,)).fetchone()
            if item is None:
                raise ToolFailure("NOT_FOUND", f"erp_item_id {erp_item_id!r} is not an ERP equipment item")
            self._require_vendor(c, vendor_id, item["spec_section"])
            if item["budget_code"] != budget_code:
                raise ToolFailure("INVALID_INPUT", f"{erp_item_id} is budgeted under {item['budget_code']}, not {budget_code}")
            bl = c.execute("SELECT * FROM budget_lines WHERE budget_code=?", (budget_code,)).fetchone()
            if bl is None:
                raise ToolFailure("NOT_FOUND", f"budget_code {budget_code!r} is not an ERP budget line")
            if amount_usd > bl["budget_usd"] - bl["committed_usd"]:
                raise ToolFailure("BUDGET_EXCEEDED", f"amount_usd {amount_usd} exceeds available "
                                                     f"{bl['budget_usd'] - bl['committed_usd']} on {budget_code}")
            seq = PO_SEQ_START + c.execute("SELECT COUNT(*) FROM purchase_orders").fetchone()[0]
            po = f"PO-{item['package_id'].rsplit('-', 1)[-1]}-{seq:06d}"
            c.execute("INSERT INTO purchase_orders(po_number, idempotency_key, vendor_id, erp_item_id, budget_code,"
                      " amount_usd, status, terms, created_at) VALUES (?,?,?,?,?,?,'DRAFT',?,?)",
                      (po, idempotency_key, vendor_id, erp_item_id, budget_code, amount_usd, terms_json, now_iso()))
            c.execute("INSERT INTO po_approvals(po_number, hitl_approval_id) VALUES (?,?)", (po, hitl_approval_id))
            return {"po_number": po, "status": "DRAFT", "created": True}
        return await self._tx(_tx)

    # ---------------------------------------------------------------- void_po (compensation)
    async def void_po(self, *, idempotency_key: str, po_number: str, reason: str) -> dict[str, Any]:
        rh = request_hash("void_po", {"po_number": po_number, "reason": reason})

        def _tx(c: sqlite3.Connection) -> dict[str, Any]:
            prior = self._replay(c, idempotency_key, "void_po", rh)
            if prior is not None:
                return prior
            po = c.execute("SELECT * FROM purchase_orders WHERE po_number=?", (po_number,)).fetchone()
            if po is None:
                raise ToolFailure("NOT_FOUND", f"po_number {po_number!r} does not exist")
            if po["status"] == "ISSUED":
                raise ToolFailure("CONFLICT", f"{po_number} is ISSUED in the ERP and cannot be voided by this connector")
            if po["status"] != "VOID":
                c.execute("UPDATE purchase_orders SET status='VOID' WHERE po_number=?", (po_number,))
                c.execute("INSERT INTO po_voids(po_number, idempotency_key, reason, voided_at) VALUES (?,?,?,?)",
                          (po_number, idempotency_key, reason, now_iso()))
            res = {"po_number": po_number, "status": "VOID"}
            self._remember(c, idempotency_key, "void_po", rh, res)
            return res
        return await self._tx(_tx)

    # ---------------------------------------------------------------- update_submittal (DRAFT | COMMIT)
    async def update_submittal(self, *, idempotency_key: str, submittal_id: str, patch: dict[str, Any],
                               mode: str) -> dict[str, Any]:
        if not patch:
            raise ToolFailure("INVALID_INPUT", "patch is empty")
        if set(patch) - PATCHABLE_COLUMNS:  # the SQL below interpolates column names: only these three may ever reach it
            raise ToolFailure("INVALID_INPUT", f"patch may only set {sorted(PATCHABLE_COLUMNS)}, got {sorted(set(patch) - PATCHABLE_COLUMNS)}")
        if "last_activity_at" in patch and not isinstance(patch["last_activity_at"], str):
            raise ToolFailure("INVALID_INPUT", "last_activity_at must be a string timestamp")
        if "status" in patch and patch["status"] not in SUBMITTAL_STATUSES:
            raise ToolFailure("INVALID_INPUT", f"unknown submittal status {patch['status']!r}")
        if "ball_in_court" in patch and patch["ball_in_court"] not in BALL_IN_COURT:
            raise ToolFailure("INVALID_INPUT", f"unknown ball_in_court {patch['ball_in_court']!r}")
        rh = request_hash("update_submittal", {"submittal_id": submittal_id, "patch": patch, "mode": mode})

        def _tx(c: sqlite3.Connection) -> dict[str, Any]:
            prior = self._replay(c, idempotency_key, "update_submittal", rh)
            if prior is not None:
                return prior
            if not c.execute("SELECT 1 FROM submittals WHERE submittal_id=?", (submittal_id,)).fetchone():
                raise ToolFailure("NOT_FOUND", f"submittal {submittal_id!r} does not exist")
            if mode == "COMMIT":
                sets = ", ".join(f"{k}=?" for k in patch)  # keys are schema-restricted to 3 known columns
                c.execute(f"UPDATE submittals SET {sets} WHERE submittal_id=?", (*patch.values(), submittal_id))  # noqa: S608
            else:
                c.execute("INSERT INTO submittal_drafts(idempotency_key, submittal_id, patch, created_at) VALUES (?,?,?,?)",
                          (idempotency_key, submittal_id, json.dumps(patch, sort_keys=True), now_iso()))
            res = {"submittal_id": submittal_id, "applied": mode == "COMMIT", "mode": mode}
            self._remember(c, idempotency_key, "update_submittal", rh, res)
            return res
        return await self._tx(_tx)

    # ---------------------------------------------------------------- reconcile lookup (LedgeredConnector)
    async def lookup_by_key(self, action: str, idempotency_key: str) -> dict[str, Any] | None:
        def _r(c: sqlite3.Connection) -> dict[str, Any] | None:
            if action == "create_po_draft":
                po = c.execute("SELECT po_number, status FROM purchase_orders WHERE idempotency_key=?",
                               (idempotency_key,)).fetchone()
                return None if po is None else {"po_number": po["po_number"], "status": po["status"], "created": False}
            row = c.execute("SELECT action, result FROM erp_idempotency WHERE idempotency_key=?",
                            (idempotency_key,)).fetchone()
            if row is None or row["action"] != action:
                return None
            res = json.loads(row["result"])
            if "created" in res:
                res["created"] = False
            return res
        return await self.db.read(_r)
