// Plain-language text for a decision ticket (issue #56): a whole-word title, the one-line question, and what Approve
// and Reject do. Shared by the next-action brief, the decision detail, the confirm dialog and the result note.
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

export interface Consequence {
  escalation: boolean;
  approveLabel: string;
  rejectLabel: string;
  /** One-line question shown in the brief. */
  ask: string;
  approveText: string;
  rejectText: string;
}

const isPoDraft = (e: EffectPacket) => e.connector === "erp" && e.action === "create_po_draft";

function effectText(effects: EffectPacket[]): string {
  if (effects.length === 0) return "Records your approval in Amber. Nothing is sent outside Amber.";
  const po = effects.filter(isPoDraft);
  if (po.length === effects.length) {
    const draft = po.every((e) => e.mode === "DRAFT");
    return `Creates ${po.length === 1 ? "a purchase order draft" : `${po.length} purchase order drafts`} in ERP${draft ? " · draft only, nothing is sent to the vendor" : ""}.`;
  }
  const mail = effects.filter((e) => e.action === "send_email");
  if (mail.length === effects.length) return `Sends ${mail.length === 1 ? "an email" : `${mail.length} emails`}${mail.every((e) => e.mode === "DRAFT") ? " as drafts" : ""}.`;
  return `Runs ${effects.map((e) => `${e.connector ?? "?"}/${e.action ?? "?"}${e.mode === "DRAFT" ? " (draft)" : ""}`).join(", ")}.`;
}

export function consequence(t: Ticket, packet: ApprovalPacket | undefined, packets: "loaded" | "loading" | "error"): Consequence {
  const m = t.question.match(ASK);
  if (isEscalation(t)) {
    const toWhat = m?.[1]?.trim();
    const stopWhat = m?.[2]?.trim();
    return {
      escalation: true, approveLabel: "Acknowledge and continue", rejectLabel: "Stop",
      ask: m ? `Acknowledge to continue to ${toWhat}, or stop ${stopWhat}.` : clipWords(firstSentence(t.question), 140),
      approveText: toWhat ? `Records your acknowledgement; Amber continues to ${toWhat}.` : "Records your acknowledgement; Amber continues.",
      rejectText: stopWhat ? `Records a stop; per this request, that stops ${stopWhat}.` : "Rejects this request; Amber records the rejection and does not run this action.",
    };
  }
  return {
    escalation: false, approveLabel: "Approve", rejectLabel: "Reject",
    ask: clipWords(firstSentence(t.question), 140),
    approveText: packet ? effectText(packet.effects) : packets === "loaded" ? "Exact effect details were not recorded for this request."
      : packets === "error" ? "Exact effect details are unavailable right now; review the full request before approving." : "Loading the exact effect…",
    rejectText: "Rejects this request; Amber records the rejection and does not run this action.",
  };
}

/** "Create PO draft · Cobalt Switchgear Co. · V-C · $1,329,000 · draft only" parts for each effect. */
export function effectParts(e: EffectPacket, vendorNames: Record<string, string>) {
  const args = (e.args ?? {}) as Record<string, unknown>;
  const vendor = e.vendor_id ?? (typeof args.vendor_id === "string" ? args.vendor_id : undefined);
  const amount = typeof e.amount_usd === "number" ? e.amount_usd : typeof args.amount_usd === "number" ? (args.amount_usd as number) : undefined;
  const to = e.to_addrs ?? (Array.isArray(args.to_addrs) ? (args.to_addrs as string[]) : undefined);
  const action = isPoDraft(e) ? "Create PO draft" : e.action === "send_email" ? "Send email" : humanize(e.action ?? "action");
  return {
    action, vendorName: vendor ? vendorNames[vendor] : undefined, vendor, amount: amount !== undefined ? money(amount) : undefined,
    to: to?.join(", "), mode: e.mode === "DRAFT" ? "draft only" : e.mode === "COMMIT" ? "runs on approval" : e.mode ? e.mode.toLowerCase() : undefined,
  };
}
