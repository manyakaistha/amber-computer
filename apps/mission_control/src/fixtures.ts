// FIXTURES: typed sample data for panels whose backend has not landed. Everything here is rendered with a
// "Sample fixture, not live" badge and must never be presented as live status.
import type { QuarantineItem } from "./workspaceTypes";

/** Quarantine inbox sample. Replace with `GET /api/workspace/quarantine` rows when the Gmail adapter (#36) lands. */
export const QUARANTINE_FIXTURE: QuarantineItem[] = [
  { message_id: "fixture-q-1", received_at: "2026-01-12T14:03:00Z", from: "unknown-sender@example.invalid", subject: "RE: Quote (sample)", reason: "UNMATCHED_THREAD" },
  { message_id: "fixture-q-2", received_at: "2026-01-12T15:41:00Z", from: "vendor@example.invalid", subject: "Revised pricing (sample)", reason: "PARSE_FAILED" },
];
