import type { Citation, Ticket } from "../types";
import type { ApprovalPacket } from "../workspaceTypes";
import { humanize, money } from "../ui";
import { Icon } from "../shell/Icon";
import { EffectPackets } from "./JobExtras";

const actionLabel = (name: string) => ({ create_po_draft: "Prepare purchase order draft", send_email: "Send email", issue_po: "Issue purchase order", amend_po: "Amend purchase order" })[name] ?? humanize(name);

export function ReviewBrief({
  ticket,
  packet,
  citations,
  onOpenCitation,
}: {
  ticket: Ticket;
  packet?: ApprovalPacket;
  citations: Citation[];
  onOpenCitation: (c: Citation) => void;
}) {
  const effect = packet?.effects[0];
  const args = effect?.args ?? {};
  const vendor =
    effect?.vendor_id ??
    (typeof args.vendor_id === "string" ? args.vendor_id : undefined);
  const amount =
    effect?.amount_usd ??
    (typeof args.amount_usd === "number" ? args.amount_usd : undefined);
  const recipients =
    effect?.to_addrs ??
    (Array.isArray(args.to_addrs)
      ? args.to_addrs.filter((v): v is string => typeof v === "string")
      : []);
  const sourceCitations = citations.filter((c) =>
    ticket.citation_ids.includes(c.citation_id),
  );
  const sources = sourceCitations.filter(
    (c, i, all) =>
      all.findIndex(
        (other) =>
          other.artifact_id === c.artifact_id &&
          other.page === c.page &&
          other.artifact?.revision === c.artifact?.revision,
      ) === i,
  );
  const draft = effect?.mode === "DRAFT";
  const hasEffects = Boolean(packet?.effects.length);
  return (
    <div className="review-brief">
      <div className="review-type">
        <span className="review-stamp">
          <Icon name={draft ? "file" : hasEffects ? "arrow" : "search"} />
        </span>
        <span>
          {!packet
            ? "Request details loading"
            : draft
              ? "Draft preparation"
              : hasEffects
                ? "External action"
                : "Human judgement"}
        </span>
        <span className="review-boundary">
          {!packet
            ? "Verify before deciding"
            : draft
              ? "Draft only"
              : hasEffects
                ? "Approval required"
                : "No external effect"}
        </span>
      </div>
      <h3>
        {draft
          ? "Prepare this purchase order draft?"
          : ticket.trigger_type === "VENDOR_ARITHMETIC_DISCREPANCY"
            ? "A quote discrepancy needs your judgement."
            : ticket.title}
      </h3>
      {hasEffects && (
        <dl className="review-properties">
          <div>
            <dt>What changes</dt>
            <dd>
              {packet!.effects.map((e, i) => (
                <span key={i}>
                  {actionLabel(e.action ?? "Proposed action")}
                  {e.mode === "DRAFT" ? " · draft only" : ""}
                </span>
              ))}
            </dd>
          </div>
          {vendor && (
            <div>
              <dt>For supplier</dt>
              <dd>{vendor}</dd>
            </div>
          )}
          {amount != null && (
            <div>
              <dt>Proposed amount</dt>
              <dd className="review-amount num">{money(amount)}</dd>
            </div>
          )}
          {recipients.length > 0 && (
            <div>
              <dt>Recipient{recipients.length > 1 ? "s" : ""}</dt>
              <dd>{recipients.join(", ")}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="review-consequence">
        <Icon name="check" />
        <p>
          {!packet
            ? "Exact effects are still loading or unavailable. Inspect the original request before approving."
            : draft
              ? "Approving releases preparation of a draft. It does not issue a purchase order or send it to the supplier."
              : hasEffects
                ? "Approving may release the exact actions below. Review recipients, content, amounts, and terms before confirming."
                : "This is a review checkpoint. The request itself does not authorize an external effect."}
        </p>
      </div>
      <details className="review-original" open={!hasEffects}>
        <summary>Full request and constraints</summary>
        <p>{ticket.question}</p>
      </details>
      {sources.length > 0 && (
        <div className="review-sources">
          <span>Supporting evidence · {sourceCitations.length} citations</span>
          <div>
            {sources.slice(0, 3).map((c) => (
              <button key={c.citation_id} onClick={() => onOpenCitation(c)}>
                <Icon name="file" />
                <span>
                  {c.artifact?.logical_name ??
                    (c.source_label
                      ? humanize(c.source_label.replace(/^output of /i, ""))
                      : "Source document")}
                  <small>
                    {c.page != null ? `Page ${c.page}` : c.anchor_type}
                    {c.artifact?.revision
                      ? ` · Rev ${c.artifact.revision}`
                      : ""}
                    {c.verified ? " · Verified excerpt" : ""}
                  </small>
                </span>
                <Icon name="chevron" />
              </button>
            ))}
          </div>
        </div>
      )}
      <details className="review-original">
        <summary>Exact action, terms, and technical record</summary>
        <EffectPackets packet={packet} />
      </details>
    </div>
  );
}
