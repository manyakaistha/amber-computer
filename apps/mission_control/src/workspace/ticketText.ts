// Plain-language text for a decision ticket (issue #56): a whole-word title, the one-line request, action-named button
// labels, and the consequence of each as short badges. Shared by the next-action brief, the decision detail, the confirm dialog and the result note.
import type { Ticket } from "../types";
import { humanize, money } from "../ui";
import type { ApprovalPacket, EffectPacket } from "../workspaceTypes";

const ASK = /\s*Acknowledge to continue(?: to)? (.+?), or stop (.+?)\.?\s*$/i;

/** Clip to at most `max` characters on a word boundary, never mid-word. */
export function clipWords(text: string, max: number): string {
  const s = text.trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.5 ? cut.slice(0, at) : s.slice(0, max)).replace(/[\s,;:·(–-]+$/, "")}…`;
}

export const isEscalation = (t: Pick<Ticket, "title" | "question">) => /^Escalation:/i.test(t.title) || ASK.test(t.question);

/**
 * The ticket's full title. Escalation titles arrive cut mid-word by the backend ("… leveled on t"); their full text is
 * the finding at the start of `question`, so rebuild it from there.
 */
export function fullTitle(t: Pick<Ticket, "title" | "question">): string {
  if (!isEscalation(t)) return t.title.trim();
  const finding = t.question.replace(ASK, "").trim();
  const head = t.title.replace(/^Escalation:\s*/i, "").trim();
  return finding && finding.startsWith(head) ? `Escalation: ${finding}` : t.title.trim();
}

/** Short, whole-word title for headings and rows; `clipped` says whether a full-text disclosure is needed. */
export function shortTitle(t: Pick<Ticket, "title" | "question">, max = 96): { text: string; full: string; clipped: boolean } {
  const full = fullTitle(t);
  const text = clipWords(full, max);
  return { text, full, clipped: text !== full };
}

const firstSentence = (q: string) => (q.match(/^.*?[.?!](?=\s|$)/)?.[0] ?? q).trim();

/** A short state or consequence shown as a badge (never a sentence). */
export interface Badge { text: string; tone?: "attention" | "neutral" }

export interface Consequence {
  escalation: boolean;
  /** Button labels name the action when the ticket or packet data supports it; otherwise Approve / Reject. */
  approveLabel: string;
  rejectLabel: string;
  /** One-line request shown under the title (empty for escalations: the title is the finding). */
  ask: string;
  /** What approving does, as badges (draft only, no external action, effect unavailable...). */
  approveBadges: Badge[];
  /** What rejecting does, as badges. */
  rejectBadges: Badge[];
}

const isPoDraft = (e: EffectPacket) => e.connector === "erp" && e.action === "create_po_draft";

/** Approve-button label from the packet: named only when every effect is a PO draft; otherwise the generic verb. */
function approveVerb(effects: EffectPacket[] | undefined): string {
  if (!effects || effects.length === 0 || !effects.every(isPoDraft)) return "Approve";
  return effects.length === 1 ? "Create PO draft" : `Create ${effects.length} PO drafts`;
}

/** Badge for one effect's mode. */
export function modeBadge(e: EffectPacket): Badge | null {
  if (e.mode === "DRAFT") return { text: isPoDraft(e) ? "Draft only · not sent to vendor" : "Draft only · not sent" };
  if (e.mode === "COMMIT") return { text: "Runs on approval", tone: "attention" };
  return e.mode ? { text: e.mode.toLowerCase() } : null;
}

function effectBadges(packet: ApprovalPacket | undefined, packets: "loaded" | "loading" | "error"): Badge[] {
  if (!packet) {
    if (packets === "error") return [{ text: "Effect unavailable", tone: "attention" }];
    if (packets === "loaded") return [{ text: "Effect not recorded", tone: "attention" }];
    return [{ text: "Loading effect…" }];
  }
  if (packet.effects.length === 0) return [{ text: "No external action" }];
  const seen = new Set<string>();
  return packet.effects.map(modeBadge).filter((b): b is Badge => b !== null && !seen.has(b.text) && Boolean(seen.add(b.text)));
}

export function consequence(t: Ticket, packet: ApprovalPacket | undefined, packets: "loaded" | "loading" | "error"): Consequence {
  const m = t.question.match(ASK);
  const approveBadges = effectBadges(packet, packets);
  if (isEscalation(t)) {
    const toWhat = m?.[1]?.trim();
    const stopWhat = m?.[2]?.trim();
    return {
      escalation: true,
      approveLabel: toWhat ? `Continue to ${toWhat}` : "Acknowledge and continue",
      rejectLabel: stopWhat ? `Stop ${stopWhat}` : "Stop",
      ask: m ? "" : clipWords(firstSentence(t.question), 140),
      approveBadges,
      rejectBadges: stopWhat ? [] : [{ text: "Action not run" }],
    };
  }
  return {
    escalation: false, approveLabel: approveVerb(packet?.effects), rejectLabel: "Reject",
    ask: clipWords(firstSentence(t.question), 140),
    approveBadges,
    rejectBadges: [{ text: "Action not run" }],
  };
}

/** "Create PO draft · Cobalt Switchgear Co. · V-C · $1,329,000 · [Draft only · not sent to vendor]" parts for each effect. */
export function effectParts(e: EffectPacket, vendorNames: Record<string, string>) {
  const args = (e.args ?? {}) as Record<string, unknown>;
  const vendor = e.vendor_id ?? (typeof args.vendor_id === "string" ? args.vendor_id : undefined);
  const amount = typeof e.amount_usd === "number" ? e.amount_usd : typeof args.amount_usd === "number" ? (args.amount_usd as number) : undefined;
  const to = e.to_addrs ?? (Array.isArray(args.to_addrs) ? (args.to_addrs as string[]) : undefined);
  const action = isPoDraft(e) ? "Create PO draft" : e.action === "send_email" ? (e.mode === "DRAFT" ? "Email draft" : "Send email") : humanize(e.action ?? "action");
  return {
    action, vendorName: vendor ? vendorNames[vendor] : undefined, vendor, amount: amount !== undefined ? money(amount) : undefined,
    to: to?.join(", "), mode: modeBadge(e),
  };
}
