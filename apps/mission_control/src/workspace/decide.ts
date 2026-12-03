// One place for the decision write. Semantics are exactly those of panels/Hitl.tsx: the ticket's own decision_nonce
// goes to api.resolve, a thrown request becomes a REQUEST_FAILED envelope, and the server's envelope (including
// STALE_NONCE on HTTP 409) is returned unchanged as the authoritative result.
import { api } from "../api";
import type { Envelope, Ticket } from "../types";

export type Decision = "approve" | "reject";

export async function resolveTicket(t: Pick<Ticket, "hitl_id" | "decision_nonce">, decision: Decision, resolvedBy: string): Promise<Envelope> {
  try {
    return await api.resolve(t.hitl_id, { decision_nonce: t.decision_nonce, decision, resolved_by: resolvedBy });
  } catch (error) {
    return { status: "ERROR", error: { code: "REQUEST_FAILED", message: String(error) } };
  }
}

export type OutcomeKind = "recorded" | "stale_refused" | "failed";
export const outcomeKind = (env: Envelope): OutcomeKind =>
  env.error?.code === "STALE_NONCE" ? "stale_refused" : env.status === "ERROR" ? "failed" : "recorded";
