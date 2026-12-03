import type { Citation, Job, Ticket } from "../types";
import type { ApprovalPacket } from "../workspaceTypes";
import { money } from "../ui";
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
}: {
  ticket: Ticket;
  packet?: ApprovalPacket;
  citations: Citation[];
  onOpenCitation: (c: Citation) => void;
  compact?: boolean;
  context?: ReturnType<typeof useDecisionContext>;
  job?: Job;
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
  const supplier = (id: string) => context?.names[id] ?? `Supplier ${id}`;
  const missingField = ticket.node_id.startsWith("intake:")
    ? ticket.node_id.slice(7).replaceAll("_", " ")
    : null;
  const title = draft
    ? "Prepare this purchase order draft?"
    : missingField
      ? `Provide the ${missingField}`
      : ticket.trigger_type === "VENDOR_ARITHMETIC_DISCREPANCY"
        ? "Acknowledge a difference in the supplier’s quote"
        : ticket.title;

  return (
    <div
      className={`review-brief decision-brief ${compact ? "compact-brief" : ""}`}
    >
      <div className="decision-kicker">
        <span className="review-dot" />
        {draft
          ? "Your approval is needed · Draft only"
          : "Your decision is needed"}
      </div>
      <h3>{title}</h3>
      {draft ? (
        <p className="review-summary">
          Review the supplier, the comparison, and the delivery conditions.
          Amber is waiting for permission to create the draft.
        </p>
      ) : (
        <p className="review-summary">
          {missingField
            ? "Amber needs this information before it can plan the job. Enter it below to recheck the same job. No purchase or message is authorized by this update."
            : ticket.question}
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
                      {vendor}
                      {facts?.recommended_rev
                        ? ` · Quote revision ${facts.recommended_rev}`
                        : ""}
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
          {facts && (
            <section
              className="decision-section"
              aria-labelledby={`why-${ticket.hitl_id}`}
            >
              <h4 id={`why-${ticket.hitl_id}`}>
                Why Amber recommends this supplier
              </h4>
              <p className="recommendation-reason">
                {selected?.eligible
                  ? eligible.length === 1
                    ? "The only eligible supplier in the current comparison."
                    : "The lowest comparison cost among the eligible suppliers."
                  : "The saved request proposes this supplier. A supporting eligibility result is not attached."}
              </p>
              {!compact && (
                <p>
                  Eligibility checks cover the specification, delivery date, and
                  any configured budget cap. See why each alternative was
                  included or ruled out below.
                </p>
              )}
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
                    Total used to compare suppliers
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
              <h4>Delivery conditions to check</h4>
              {sameBasis && !compact && (
                <dl className="delivery-facts">
                  <div>
                    <dt>
                      Planning delivery date{" "}
                      <abbr title="Delivery date at the 80th percentile of the schedule model. This is a forecast, not a supplier commitment.">
                        (P80)
                      </abbr>
                    </dt>
                    <dd>{dateLabel(forecast.date)}</dd>
                  </div>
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
                  Forecast assumes an award on{" "}
                  {dateLabel(facts.dates.planned_award_date)}. Shipping and
                  arrival on site are different dates. This request was
                  evaluated as of {dateLabel(facts.dates.as_of)}.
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
          {packet && (
            <section className="review-impact decision-section">
              <h4>What your decision does</h4>
              <p>
                <b>If you approve:</b> {labels.consequence}
              </p>
              {!compact && (
                <p>
                  <b>If you decline:</b> {labels.reject}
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
            <details className="supplier-comparison" open>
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
                          <strong>{supplier(v.vendor_id)}</strong>
                          <small>
                            {v.vendor_id}
                            {v.rev ? ` · Rev ${v.rev}` : ""}
                          </small>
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
                            <small key={reason}>{reasonLabel(reason)}</small>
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
            <p>
              Excerpts attached to this request. Open one to check the original.
            </p>
            <div className="review-sources">
              {sources.map((c) => (
                <button key={c.citation_id} onClick={() => onOpenCitation(c)}>
                  <span className="source-file">
                    <Icon name="file" />
                    <span>
                      {(
                        c.artifact?.logical_name ??
                        c.source_label ??
                        "Source document"
                      )
                        .replace(/^output of /i, "")
                        .replace(/^quote:(.+)$/, "Supplier quote · $1")}
                      <small>
                        {c.page == null
                          ? c.anchor_type.replaceAll("_", " ").toLowerCase()
                          : `Page ${c.page}`}
                        {c.artifact?.revision
                          ? ` · Rev ${c.artifact.revision}`
                          : ""}
                      </small>
                    </span>
                    <Icon name="arrow" />
                  </span>
                  {c.quoted_text && <q>{c.quoted_text}</q>}
                  <small className="source-check">
                    {c.verified
                      ? "Verified source excerpt"
                      : "Source verification not confirmed"}
                  </small>
                </button>
              ))}
            </div>
            {!sources.length && (
              <p className="source-empty">
                No source excerpts are attached to this request. Check the full
                job evidence before deciding.
              </p>
            )}
          </aside>
        )}
      </div>
      {draft && !compact && (
        <details className="review-original">
          <summary>Exact order terms and action record</summary>
          <p>{ticket.question}</p>
          <EffectPackets packet={packet} />
        </details>
      )}
    </div>
  );
}
