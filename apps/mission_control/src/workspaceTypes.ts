// E8 operator workspace (issue #42). These types mirror the amberd `/api/workspace/*` routes and the per-job
// workspace routes in apps/amberd/src/amberd/rest.py. `source` says where the data comes from; "unavailable" and
// "stub" are never live status.
import type { DagEdge, Envelope, LedgerEntry, NodeStatus } from "./types";

export interface WorkspaceSources { sources: Record<string, string> }

/** GET /api/me (issue #54 endpoint doc, "GET /api/me"): who this request is. Only `attribution: "verified"` means amberd
 *  stamps resolved_by with `actor`; main's amberd has no route (404). */
export interface Me {
  identity: boolean;
  kind: "user" | "legacy_token" | "unverified";
  auth_method: string | null;
  actor: string | null;
  tenant_id: string | null;
  attribution: "verified" | "client_label";
}

/** 201 body of POST /api/jobs/{id}/attachments (issue #54 endpoint doc, "Attachments"). */
export interface AttachmentResult {
  artifact_id: string; sha256: string; filename: string; content_type: string; bytes: number; job_id: string; kind: string;
  duplicate: boolean; blob_url: string;
}

export interface NextAction {
  kind: "decision" | "missing_info" | "conflict" | "failed_step";
  job_id: string; ref: string; node_id: string; severity: string; title: string; detail: string; created_at: string;
}
export interface NextActions { items: NextAction[]; counts: Record<string, number>; total: number }

export interface WorkspaceProjects {
  source: "identity_store" | "jobs_only";
  tenants: { tenant_id: string; name: string }[];
  projects: { tenant_id: string; project_id: string; name: string }[];
  roles: Record<string, string[]>;
  note?: string;
}

export interface CapabilityManifest {
  source: string; protocol: string; protocol_header: string; compatibility_rules: string[];
  servers: Record<string, Record<string, unknown>[]>; undeclared: string[];
}

export interface SpecialistHealth {
  live: boolean; ready: boolean; breaker: "closed" | "open" | "half_open"; consecutive_failures: number;
  routable: boolean; last_error: string | null;
}
export interface ConnectionHealth { source: "registry" | "unavailable"; specialists: Record<string, SpecialistHealth>; reason?: string }

/** GET /api/workspace/reconciliation item (issue #54 endpoint doc, "Reconciliation"). `interruption` is why the send was
 *  parked; `reconcile` is the engine's IRREVERSIBLE_ACTION ticket for an UNKNOWN_OUTCOME row (null if none was opened yet). */
export interface ReconciliationItem extends LedgerEntry {
  job_id: string; request_hash?: string; provider_evidence: unknown | null; project_id?: string;
  interruption?: { reason: string | null; at: string } | null;
  reconcile?: { hitl_id: string; status: string; decision_nonce: string | null } | null;
}
export interface Reconciliation { source: "ledger"; items: ReconciliationItem[]; note: string }

/** POST /api/jobs/{job_id}/ledger/{idempotency_key}/reconcile body. `delivered` requires `external_ref`; `resolved_by` is a
 *  label that amberd overwrites with the verified actor under IdentityAuth. */
export interface ReconcileRequest { outcome: "delivered" | "not_delivered"; external_ref?: string; comment?: string; resolved_by?: string }
export interface ReconcileResult {
  row: ReconciliationItem; outcome: "delivered" | "not_delivered"; path: "hitl" | "ledger"; settled: boolean; resolved_by: string;
  hitl: { hitl_id: string; status: string } | null;
}

export interface QuarantineItem {
  quarantine_id: number; project_id?: string; received_at: string; from: string; subject: string; reason: string;
  reasons?: string[]; candidates?: string[]; status?: string;
}
export interface Quarantine { source: "unavailable" | "live"; items: QuarantineItem[]; reason?: string }

// Remote MCP onboarding. STUB until #37 lands remote_mcp.py. `credential` is write-only: responses never carry it.
export interface McpPreset { preset_id: string; label: string; url: string | null; auth: "oauth" | "bearer" }
export interface McpToolset { name: string; tools: string[]; scopes: string[] }
export interface McpConnection {
  connection_id: string; project_id?: string; preset_id: string; url: string; credential_present: boolean; status: string;
  stub: boolean;
  // RemoteMCPClient health states (amber_connectors_sdk.remote_mcp); DISCONNECTED = configured but never checked.
  health: { state: "DISCONNECTED" | "CONNECTED" | "AUTH_EXPIRED" | "SYNC_ERROR" | "ERROR" | "PAUSED"; detail: string; checked_at?: number | null };
  toolsets: McpToolset[];
}
export interface McpConnectRequest { preset_id?: string; url?: string; credential?: string }

export interface PlanStep { node_id: string; node_type: string; status: NodeStatus; side_effecting: boolean; needs_approval: boolean }
export interface PlanReview {
  job_id: string; goal_text: string; status: string; plan_version: number; max_usd: number;
  deadlines: { order_by_date?: string | null; required_on_site_date?: string | null }; approvers: string[];
  steps: PlanStep[]; edges: DagEdge[];
  approval_gates: { node_id: string; node_type: string; status: string; kind: "approval_node" | "side_effect" }[];
  missing_info: { hitl_id: string; title: string; question: string }[]; ready_to_execute: boolean;
}

export interface EffectPacket {
  node_id?: string; connector?: string; action?: string; mode?: string; to_addrs?: string[]; subject?: string;
  body?: string; args?: Record<string, unknown>; amount_usd?: number; leveled_total_usd?: number; terms?: unknown; attachments?: unknown[]; vendor_id?: string; request_hash?: string; [k: string]: unknown;
}
export interface ApprovalPacket {
  hitl_id: string; status: string; title: string; question: string; trigger_type: string; severity: string;
  actionable: boolean; decision_nonce: string; citation_ids: string[]; source: "approval" | "elicitation"; effects: EffectPacket[];
}

export interface TimelineEntry {
  seq: number; at: string; event_type: string; text: string; actor: string; node_id: string | null; reason: string | null;
  category: "action" | "decision" | "delay" | "revision" | "problem";
}

export interface EvidenceHit {
  citation_id: string; anchor_type: string | null; quoted_text: string | null; source_label: string | null;
  artifact_id: string | null; page: number | null; bbox: number[] | null; coordinate_space: string | null;
  blob_url: string | null; node_ids: string[] | null; verified: boolean | null; span: unknown | null;
}
export interface EvidenceSearch { query: string; total: number; hits: EvidenceHit[] }

export interface CompletionState { count: number | null; source: "ledger" | "unavailable"; reason?: string }
export interface Completion {
  job_id: string; outcome: string | null;
  states: Record<"drafted" | "issued" | "accepted" | "delivered" | "handed_off", CompletionState>;
  met: string[]; handed_off: string[];
}

export interface JobCreateRequest {
  goal_text: string; client_request_id: string; project_ref?: string; max_usd?: number;
  goal_overrides?: Record<string, unknown>;
}
export type JobCreateResponse = Envelope & { result?: { job_id: string; created: boolean; status: string } };
