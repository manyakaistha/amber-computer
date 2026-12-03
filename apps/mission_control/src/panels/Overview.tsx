import { useEffect, useState } from "react";
import { api } from "../api";
import type { Job } from "../types";
import type { JobData } from "../useJob";
import { humanize, money, StatusPill } from "../ui";
import { Icon } from "../shell/Icon";

type Recommendation = {
  recommended_vendor?: string | null;
  recommended_total_usd?: number | null;
  recommended_rev?: string | null;
  recommended_price_usd?: number | null;
  owner_adders_usd?: number | null;
  dates?: {
    need_date?: string;
    forecast_basis?: string;
    order_by_sensitivity?: Record<
      string,
      { p80_at_planned_award?: string | null }
    >;
  };
};
export function Overview({
  job,
  data,
  offline,
  onReview,
}: {
  job: Job;
  data: JobData;
  offline: boolean;
  onReview: () => void;
}) {
  const recommendation = data.dag?.nodes.find(
    (n) => n.node_type === "decide.recommend",
  );
  const ref =
    recommendation?.status === "SUCCEEDED" ? recommendation.output_ref : null;
  const [output, setOutput] = useState<{
    ref: string;
    value: Recommendation;
  } | null>(null);
  useEffect(() => {
    if (!recommendation || !ref) return;
    let active = true;
    api
      .node(job.job_id, recommendation.node_id)
      .then((detail) => {
        if (active && detail.node.output_ref === ref)
          setOutput({ ref, value: detail.output as Recommendation });
      })
      .catch(() => {
        if (active) setOutput(null);
      });
    return () => {
      active = false;
    };
  }, [job.job_id, recommendation?.node_id, ref]);
  const current = output?.ref === ref ? output.value : null;
  const vendor = current?.recommended_vendor;
  const forecast = data.dag?.nodes.find(
    (n) =>
      n.node_type === "procurement.forecast" &&
      n.node_id.endsWith(`:${vendor}`),
  );
  const forecastKey =
    forecast?.status === "SUCCEEDED" && forecast.output_ref && vendor
      ? `${job.job_id}:${vendor}:${forecast.output_ref}`
      : null;
  const [forecastValue, setForecastValue] = useState<{
    key: string;
    p80: string;
  } | null>(null);
  useEffect(() => {
    if (!forecastKey || !forecast || !vendor) return;
    let active = true;
    api
      .node(job.job_id, forecast.node_id)
      .then((detail) => {
        const value = detail.output as {
          vendor_id?: string;
          schedule?: { dates?: { P80?: string } };
        };
        if (
          active &&
          detail.node.output_ref === forecast.output_ref &&
          value.vendor_id === vendor &&
          value.schedule?.dates?.P80
        )
          setForecastValue({ key: forecastKey, p80: value.schedule.dates.P80 });
      })
      .catch(() => {
        if (active) setForecastValue(null);
      });
    return () => {
      active = false;
    };
  }, [
    job.job_id,
    forecastKey,
    forecast?.node_id,
    forecast?.output_ref,
    vendor,
  ]);
  const p80 =
    (vendor
      ? current?.dates?.order_by_sensitivity?.[vendor]?.p80_at_planned_award
      : null) ??
    (forecastValue?.key === forecastKey ? forecastValue?.p80 : null);
  const need = current?.dates?.need_date;
  const dateText = (value: string) =>
    new Date(value + "T00:00:00Z").toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    });
  const validDate = (value: string | null | undefined): value is string =>
    Boolean(
      value &&
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(Date.parse(value)),
    );
  const hasForecast = validDate(p80) && validDate(need);
  const active = data.tickets.filter(
    (t) => t.actionable && t.status === "OPEN",
  );
  const stale = Boolean(data.dag?.nodes.some((n) => n.status === "STALE"));
  const revision = data.events
    .filter((ev) => ev.event_type === "ARTIFACT_SUPERSEDED")
    .at(-1);
  const procurement = job.job_type === "procure_package";
  return (
    <section className="job-overview" aria-label="Job summary">
      <dl className="property-list">
        <div>
          <dt>Status</dt>
          <dd>
            <StatusPill status={job.status} />
            {offline && <span className="muted">Live updates unavailable</span>}
          </dd>
        </div>
        <div>
          <dt>Workflow</dt>
          <dd>{humanize(job.job_type ?? "general")}</dd>
        </div>
        {procurement && (
          <>
            <div>
              <dt>Recommended vendor</dt>
              <dd>
                {vendor ??
                  (current
                    ? "No eligible vendor"
                    : stale
                      ? "Rechecking evidence…"
                      : "Pending recommendation")}
                {current?.recommended_rev && (
                  <span className="property-tag">
                    Revision {current.recommended_rev}
                  </span>
                )}
              </dd>
            </div>
            <div>
              <dt>Vendor quoted price</dt>
              <dd className="num">{money(current?.recommended_price_usd)}</dd>
            </div>
            <div>
              <dt>Owner adders</dt>
              <dd className="num">{money(current?.owner_adders_usd)}</dd>
            </div>
            <div>
              <dt>Leveled comparison</dt>
              <dd className="num">
                {money(current?.recommended_total_usd)}
                <span className="muted">
                  Includes owner adders; not the PO amount
                </span>
              </dd>
            </div>
            <div>
              <dt>Delivery forecast · P80</dt>
              <dd>
                {hasForecast ? (
                  <>
                    <span className={p80! <= need! ? "ok" : "error"}>
                      {dateText(p80!)}
                      {p80! <= need!
                        ? " · Within need date"
                        : " · After need date"}
                    </span>
                    <span className="muted">
                      Needed {dateText(need!)} · Basis:{" "}
                      {humanize(
                        current?.dates?.forecast_basis ?? "planned award date",
                      )}
                    </span>
                  </>
                ) : (
                  <span className="muted">
                    {current
                      ? "Forecast unavailable in the current evidence"
                      : "Waiting for verified forecast"}
                  </span>
                )}
              </dd>
            </div>
          </>
        )}
        <div>
          <dt>Last updated</dt>
          <dd>{new Date(job.updated_at).toLocaleString()}</dd>
        </div>
      </dl>
      {revision && (
        <div className="revision-notice" role="status">
          <Icon name="clock" />
          <span>
            Updated evidence received.{" "}
            {stale
              ? "Amber is rechecking affected steps."
              : "The current recommendation reflects the latest processed evidence."}{" "}
            Superseded approvals cannot be reused.
          </span>
        </div>
      )}
      <section className="next-decision">
        <div className="decision-symbol">
          <Icon name={active.length ? "inbox" : "check"} />
        </div>
        <div>
          <h2>
            {active.length
              ? "Your decision is the next step"
              : stale
                ? "Checking new evidence"
                : "No decision waiting"}
          </h2>
          <p>
            {offline
              ? "Showing the last received state. Reconnect before making a decision."
              : active.length
                ? active[0].question
                : stale
                  ? "Affected steps will update before a new approval is requested."
                  : "Amber will surface the next request here when it needs your input."}
          </p>
          {active.length > 0 && (
            <span className="decision-context">
              {active.length} {active.length === 1 ? "request" : "requests"} ·
              Review the exact proposed effects before approving
            </span>
          )}
        </div>
        {active.length > 0 && (
          <button className="btn primary" onClick={onReview}>
            Review decision
            <Icon name="arrow" />
          </button>
        )}
      </section>
    </section>
  );
}
