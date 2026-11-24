"""erp.db DDL = the erp.db block of ``contracts/connectors.sql`` (verbatim) + connector-private side tables.

The side tables carry facts the frozen block has no column for: a request fingerprint per idempotency key (so the
same key with different arguments is a CONFLICT, never a silent replay), the HITL approval that authorised a PO draft,
VOID audit, and DRAFT submittal patches that are not yet COMMITted.
"""
from __future__ import annotations

from amber_schemas.validate import contract_text

SIDE_TABLES = """
CREATE TABLE IF NOT EXISTS erp_idempotency (
  idempotency_key TEXT PRIMARY KEY,
  action          TEXT NOT NULL,
  request_hash    TEXT NOT NULL,
  result          TEXT NOT NULL CHECK (json_valid(result)),
  created_at      TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS po_approvals (
  po_number        TEXT PRIMARY KEY REFERENCES purchase_orders(po_number),
  hitl_approval_id TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS po_voids (
  po_number        TEXT PRIMARY KEY REFERENCES purchase_orders(po_number),
  idempotency_key  TEXT NOT NULL,
  reason           TEXT NOT NULL,
  voided_at        TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS submittal_drafts (
  idempotency_key TEXT PRIMARY KEY,
  submittal_id    TEXT NOT NULL REFERENCES submittals(submittal_id),
  patch           TEXT NOT NULL CHECK (json_valid(patch)),
  created_at      TEXT NOT NULL
);
-- Project directory: the non-vendor parties a submittal's ball can sit with (role -> sandbox address).
CREATE TABLE IF NOT EXISTS project_parties (
  role         TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  email        TEXT NOT NULL UNIQUE,
  status       TEXT NOT NULL CHECK (status IN ('ACTIVE','INACTIVE'))
);
CREATE TABLE IF NOT EXISTS erp_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""


def erp_block() -> str:
    sql = contract_text("connectors.sql")
    return sql[sql.index("-- ---------------- erp.db"):sql.index("-- ---------------- mail.db")]


def erp_ddl() -> str:
    return erp_block() + SIDE_TABLES
