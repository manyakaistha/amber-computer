import { PRODUCT_NAME } from "../brand";
import type { ReactNode } from "react";
import type { Citation, Job, Ticket } from "../types";
import type { ApprovalPacket } from "../workspaceTypes";
import { decisionNeeded, money, WorkspaceText } from "../ui";
import { Icon } from "../shell/Icon";
import { EffectPackets } from "./JobExtras";
import {
  awardFacts,
  dateLabel,
  decisionLabels,
  isDraftRequest,
  reasonLabel,
} from "./decisionModel";
import type { useDecisionContext } from "./useDecisionContext";

export { isDraftRequest } from "./decisionModel";

export function ReviewBrief({
  ticket,
  packet,
  citations,
  onOpenCitation,
  compact = false,
  context,
  job,
  controls,
}: {
  ticket: Ticket;
  packet?: ApprovalPacket;
  citations: Citation[];
  onOpenCitation: (c: Citation) => void;
  compact?: boolean;
  context?: ReturnType<typeof useDecisionContext>;
  job?: Job;
  controls?: ReactNode;
}) {
  const draft = isDraftRequest(packet);
  const facts = awardFacts(ticket, packet);
  const effect = draft ? packet?.effects[0] : undefined;
  const vendor = effect?.vendor_id ?? effect?.args?.vendor_id;
  const amount = effect?.amount_usd ?? effect?.args?.amount_usd;
  const sources = citations.filter((c) =>
    ticket.citation_ids.includes(c.citation_id),
  );
  const labels = decisionLabels(ticket, packet);
  const eligible = facts?.verdicts?.filter((v) => v.eligible) ?? [];
  const selected = facts?.verdicts?.find((v) => v.vendor_id === vendor);
  const forecast =
    typeof vendor === "string" ? context?.forecasts[vendor] : null;
  const sameBasis =
    forecast &&
    forecast.award === facts?.dates?.planned_award_date &&
    forecast.need === facts?.dates?.need_date;
  const terms = facts?.recommended_terms?.lead_time;
  const supplier = (id: string, showSampleTag = true) => (
    <WorkspaceText
      text={context?.names[id] ?? "Supplier name unavailable"}
      showSampleTag={showSampleTag}
    />
  );
  const missingField = ticket.node_id.startsWith("intake:")
    ? ticket.node_id.slice(7).replaceAll("_", " ")
    : null;
  const missingLabel = missingField
    ? ({
        "budget cap usd": "Project budget",
        "package id": "Package",
        "spec section": "Specification section",
        "vendor pool": "Suppliers",
        "planned award date": "Planned award date",
        "required on site date": "Required on-site date",
        "order by date": "Order-by date",
      }[missingField] ?? missingField)
    : null;
  const title = draft
    ? "Purchase order draft"
    : missingField
      ? missingLabel
      : ticket.trigger_type === "VENDOR_ARITHMETIC_DISCREPANCY"
        ? "Acknowledge a difference in the supplier’s quote"
        : ticket.title;

  const hasOfferVendor = draft && typeof vendor === "string";
  const titleHasSample = /\(SYNTHETIC\)/i.test(title ?? "");

  return (
    <div
      className={`review-brief decision-brief ${compact ? "compact-brief" : ""}`}
    >
      <div className="decision-kicker">
        <span className="review-dot" />
        {missingField ? "Information needed" : decisionNeeded}
      </div>
      <h3><WorkspaceText text={title ?? ""} suppliers={context?.names} showSampleTag={!hasOfferVendor} /></h3>
      {!draft && !missingField && (
        <p className="review-summary">
          <WorkspaceText
            text={ticket.question}
            suppliers={context?.names}
            showSampleTag={!hasOfferVendor && !titleHasSample}
          />
        </p>
      )}
      <div className="decision-columns">
        <div className="decision-main">
          {draft && (
            <dl className="decision-offer manager-facts">
              {typeof vendor === "string" && (
                <div>
                  <dt>Recommended supplier</dt>
                  <dd>
                    {supplier(vendor)}
                    <small>
                      {facts?.recommended_rev ? `Revision ${facts.recommended_rev}` : "Supplier quote"}
                    </small>
                  </dd>
                </div>
              )}
              {typeof amount === "number" && (
                <div>
                  <dt>Draft order amount</dt>
                  <dd className="review-amount num">
                    {money(amount)}
                    <small>Supplier’s quoted price</small>
                  </dd>
                </div>
              )}
            </dl>
          )}
          {controls}
          {facts && (
            <section
              className="decision-section"
              aria-labelledby={`why-${ticket.hitl_id}`}
            >
              <h4 id={`why-${ticket.hitl_id}`}>
                Why {PRODUCT_NAME} recommends this supplier
              </h4>
              <p className="recommendation-reason">
                {selected?.eligible
                  ? eligible.length === 1
                    ? "The only eligible supplier in the current comparison."
                    : "The lowest comparison cost among the eligible suppliers."
                  : "The saved request proposes this supplier. A supporting eligibility result is not attached."}
              </p>
              <dl className="cost-breakdown">
                <div>
                  <dt>Supplier quote</dt>
                  <dd>{money(facts.recommended_price_usd)}</dd>
                </div>
                <div>
                  <dt>
                    Extra project costs
                    {(facts.owner_adders?.length ?? 0) > 0 && (
                      <small>
                        {facts.owner_adders
                          ?.map((a) => a.scope_item.replaceAll("_", " "))
                          .join(", ")}
                      </small>
                    )}
                  </dt>
                  <dd>{money(facts.owner_adders_usd)}</dd>
                </div>
                <div className="cost-total">
                  <dt>
                    Quote plus extra project costs
                    <small>
                      Extra project costs are not added to this purchase order.
                    </small>
                  </dt>
                  <dd>{money(facts.recommended_total_usd)}</dd>
                </div>
                {typeof job?.goal_spec?.budget_cap_usd === "number" && (
                  <div>
                    <dt>Project budget cap</dt>
                    <dd>{money(job.goal_spec.budget_cap_usd)}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
          {draft && terms && (
            <section className="decision-section delivery-section">
              <h4>Delivery</h4>
              {sameBasis && !compact && (
                <dl className="delivery-facts">
                  <div>
                    <dt>
                      Planned delivery date
                    </dt>
                    <dd>{dateLabel(forecast.date)}</dd>
                  </div>
                  {terms.ship_date && (
                    <div>
                      <dt>Supplier ship date</dt>
                      <dd>{dateLabel(terms.ship_date)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Required on site</dt>
                    <dd>{dateLabel(facts?.dates?.need_date)}</dd>
                  </div>
                </dl>
              )}
              {terms.raw && (
                <div className="condition-note">
                  <Icon name="clock" />
                  <div>
                    <b>Supplier’s shipping commitment</b>
                    <p>{terms.raw}</p>
                  </div>
                </div>
              )}
              {facts?.dates && (
                <p className="decision-footnote">
                  Planned award {dateLabel(facts.dates.planned_award_date)} ·
                  Evaluated {dateLabel(facts.dates.as_of)}
                </p>
              )}
              {!!selected?.flags.length && (
                <ul className="decision-flags">
                  {selected.flags.map((flag) => (
                    <li key={flag}>{reasonLabel(flag)}</li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {packet && !controls && (
            <section className="review-impact decision-section">
              <h4>Approval scope</h4>
              <p>
                <b>Approve:</b> {labels.consequence}
              </p>
              {!compact && (
                <p>
                  <b>Decline:</b> {labels.reject}
                </p>
              )}
            </section>
          )}
          {packet &&
            !draft &&
            (packet.effects.length > 0 || packet.source === "elicitation") && (
              <EffectPackets packet={packet} />
            )}
          {facts && !compact && !!facts.verdicts?.length && (
            <details className="supplier-comparison">
              <summary>
                Supplier comparison{" "}
                <span>{facts.verdicts.length} reviewed</span>
              </summary>
              <div className="comparison-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Supplier</th>
                      <th>Comparison cost</th>
                      <th>Assessment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {facts.verdicts.map((v) => (
                      <tr
                        key={v.vendor_id}
                        className={
                          v.vendor_id === vendor ? "recommended-row" : ""
                        }
                      >
                        <td>
                          <strong>{supplier(v.vendor_id, false)}</strong>
                          {v.rev && <small>Revision {v.rev}</small>}
                        </td>
                        <td className="num">{money(v.leveled_total)}</td>
                        <td>
                          <span
                            className={`assessment ${v.eligible ? "eligible" : "ineligible"}`}
                          >
                            {v.vendor_id === vendor
                              ? "Recommended"
                              : v.eligible
                                ? "Eligible"
                                : "Not eligible"}
                          </span>
                          {[...v.reasons, ...v.flags].map((reason) => (
                            <small key={reason}><WorkspaceText text={reasonLabel(reason)} suppliers={context?.names} showSampleTag={false} /></small>
                          ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </div>
        {!compact && (
          <aside
            className="decision-sources"
            aria-label="Evidence for this request"
          >
            <h4>
              Evidence excerpts <span>{sources.length}</span>
            </h4>
            <div className="review-sources">
              {sources.map((c) => (
                <button key={c.citation_id} onClick={() => onOpenCitation(c)}>
                  <span className="source-file">
                    <Icon name="file" />
                    <span>
                      <WorkspaceText text={(
                        c.artifact?.logical_name ??
                        c.source_label ??
                        "Source document"
                      )
                        .replace(/^output of /i, "")
                        .replace(/^quote:(.+)$/, (_, id: string) => `Supplier quote · ${context?.names[id] ?? "Quote"}`)} suppliers={context?.names} showSampleTag={false} />
                      <small>
                        {c.page == null
                          ? c.anchor_type.replaceAll("_", " ").toLowerCase()
                          : `Page ${c.page}`}
                        {c.artifact?.revision
                          ? ` · Revision ${c.artifact.revision}`
                          : ""}
                      </small>
                    </span>
                    <Icon name="arrow" />
                  </span>
                  {c.quoted_text && <q><WorkspaceText text={c.quoted_text} suppliers={context?.names} showSampleTag={false} /></q>}
                  <small className="source-check">
                    {c.verified
                      ? "Verified source excerpt"
                      : "Source verification not confirmed"}
                  </small>
                </button>
              ))}
            </div>
            {!sources.length && (
              <p className="source-empty">No source excerpts attached.</p>
            )}
          </aside>
        )}
      </div>
      {draft && !compact && (
        <details className="review-original">
          <summary>Details</summary>
          <p>{ticket.question}</p>
          <EffectPackets packet={packet} />
        </details>
      )}
    </div>
  );
}
