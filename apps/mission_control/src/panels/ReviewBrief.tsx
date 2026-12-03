import type { Citation, Ticket } from "../types";
import type { ApprovalPacket } from "../workspaceTypes";
import { money } from "../ui";
import { Icon } from "../shell/Icon";
import { EffectPackets } from "./JobExtras";

export function isDraftRequest(packet?: ApprovalPacket) {
  return packet?.effects.length === 1 &&
    packet.effects[0].action === "create_po_draft" &&
    packet.effects[0].mode === "DRAFT";
}

export function ReviewBrief({ ticket, packet, citations, onOpenCitation, compact = false }: {
  ticket: Ticket;
  packet?: ApprovalPacket;
  citations: Citation[];
  onOpenCitation: (c: Citation) => void;
  compact?: boolean;
}) {
  const draft = isDraftRequest(packet);
  const effect = draft ? packet?.effects[0] : undefined;
  const vendor = effect?.vendor_id ?? effect?.args?.vendor_id;
  const amount = effect?.amount_usd ?? effect?.args?.amount_usd;
  const sources = citations.filter(c => ticket.citation_ids.includes(c.citation_id));
  const title = draft ? "Should Amber prepare this purchase order draft?" :
    ticket.trigger_type === "VENDOR_ARITHMETIC_DISCREPANCY" ? "Review a discrepancy in a supplier’s quote" : ticket.title;

  return (
    <div className="review-brief manager-brief">
      <h3>{title}</h3>
      {draft ? (
        <>
          <p className="review-summary">Amber reviewed the supplier quotes and is asking for your approval to prepare a draft.</p>
          <dl className="review-properties manager-facts">
            {typeof vendor === "string" && <div><dt>Recommended supplier</dt><dd>{vendor}</dd></div>}
            {typeof amount === "number" && <div><dt>Draft order amount</dt><dd className="review-amount num">{money(amount)}</dd></div>}
          </dl>
        </>
      ) : <p className="review-summary">{ticket.question}</p>}
      {packet && (
        <div className="review-impact">
          <h4>What happens if you approve</h4>
          <p>{draft ? "Amber prepares a draft for this job. The order stays unissued and the supplier receives nothing." :
            packet.effects.length ? "Amber can proceed with the actions listed below. Check every recipient, amount, and message before approving." :
            "Amber records your decision. This request does not authorize an external action."}</p>
        </div>
      )}
      {packet && !draft && packet.effects.length > 0 && <EffectPackets packet={packet} />}
      {!compact && sources.length > 0 && (
        <details className="review-original review-evidence">
          <summary>Check the supporting evidence <span>{sources.length} excerpts</span></summary>
          <div className="review-sources">
            <div>{sources.map(c => (
              <button key={c.citation_id} onClick={() => onOpenCitation(c)}>
                <Icon name="file" />
                <span>{c.artifact?.logical_name ?? c.source_label?.replace(/^output of /i, "") ?? "Source document"}
                  <small>{c.quoted_text || (c.page == null ? "Open excerpt" : `Page ${c.page}`)}</small>
                </span>
                <Icon name="chevron" />
              </button>
            ))}</div>
          </div>
        </details>
      )}
      {draft && !compact && (
        <details className="review-original"><summary>Order details and terms</summary><p>{ticket.question}</p><EffectPackets packet={packet} /></details>
      )}
    </div>
  );
}
