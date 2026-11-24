import { useEffect, useState } from "react";
import { api } from "../api";
import type { Job, Ticket } from "../types";
import type { JobData } from "../useJob";
import { humanize, money } from "../ui";

type Recommendation = {
  recommended_vendor?: string | null;
  recommended_total_usd?: number | null;
};

export function Overview({ job, data, offline, onReview }: {
  job: Job; data: JobData; offline: boolean; onReview: () => void;
}) {
  const nodes = data.dag?.nodes ?? [];
  const recommendation = nodes.find((node) => node.node_type === "decide.recommend");
  const recommendationRef = recommendation?.status === "SUCCEEDED" ? recommendation.output_ref : null;
  const [output, setOutput] = useState<{ ref: string; value: Recommendation } | null>(null);
  useEffect(() => {
    if (!recommendation || !recommendationRef) return;
    let active = true;
    api.node(job.job_id, recommendation.node_id).then((detail) => {
      if (active && detail.node.output_ref === recommendationRef) {
        setOutput({ ref: recommendationRef, value: detail.output as Recommendation });
      }
    }).catch(() => {});
    return () => { active = false; };
  }, [job.job_id, recommendation?.node_id, recommendationRef]);

  const award = (ticket: Ticket) => nodes.some((node) => node.node_id === ticket.node_id && node.node_type === "procurement.award_approval");
  const previous = [...data.tickets].reverse().sort((a, b) => b.created_at.localeCompare(a.created_at))
    .find((ticket) => ticket.superseded && award(ticket));
  const active = data.tickets.filter((ticket) => ticket.actionable);
  const current = output?.ref === recommendationRef ? output?.value : null;
  const vendor = current?.recommended_vendor;
  const oldVendor = (previous?.proposed_diff as Recommendation | undefined)?.recommended_vendor;
  const stale = nodes.some((node) => node.status === "STALE");
  const revision = data.events.filter((event) => event.event_type === "ARTIFACT_SUPERSEDED").at(-1);
  const revisionCause = revision && data.events.findLast((event) =>
    event.event_type === "EXTERNAL_EVENT_RECEIVED" && event.seq < revision.seq &&
    Array.isArray(event.payload.artifact_ids) && event.payload.artifact_ids.includes(revision.payload.artifact_id));
  const affected = new Set(data.events.filter((event) => revisionCause && event.event_type === "NODE_INVALIDATED" && event.payload.cause_seq === revisionCause.seq).map((event) => event.node_id));
  const rerun = new Set(data.events.filter((event) => revisionCause && event.seq > revisionCause.seq && event.event_type === "NODE_STARTED" && affected.has(event.node_id)).map((event) => event.node_id)).size;
  const cached = new Set(data.events.filter((event) => revisionCause && event.seq < revisionCause.seq && event.node_id &&
    ["NODE_SUCCEEDED", "NODE_SATISFIED"].includes(event.event_type) && !affected.has(event.node_id)).map((event) => event.node_id)).size;
  const replanning = stale || Boolean(revision && affected.size && !current && recommendation && ["READY", "RUNNING"].includes(recommendation.status));
  const status = offline ? "Offline" : replanning ? "Re-planning" : active.length || job.status === "WAITING_HUMAN" ? "Needs approval" :
    job.status === "SUCCEEDED" ? "Complete" : ["RUNNING", "PLANNING", "CREATED"].includes(job.status) ? "Running" :
    job.status === "WAITING_EXTERNAL" ? "Waiting for replies" : humanize(job.status);
  const procurement = job.job_type === "procure_package";
  const submittals = job.job_type === "chase_late_submittals";
  const sent = data.ledger.filter((entry) => entry.status === "COMMITTED" && entry.action === "send_email").length;
  const revisionName = revision?.payload.revision;
  const logicalName = revision?.payload.logical_name;
  const revisionLabel = typeof revisionName === "string"
    ? `${typeof logicalName === "string" && logicalName.startsWith("quote:") ? `${logicalName.slice(6)} · ` : ""}Rev ${revisionName} received`
    : "Updated evidence received";

  return (
    <section className="overview glass-surface" aria-label="Job summary">
      <div className="overview-main">
        <div>
          <span className={`pill st-${offline ? "FAILED" : replanning || active.length ? "STALE" : job.status}`}>{status}</span>
          <h1>{procurement ? "Choose a supplier" : submittals ? "Chase late submittals" : "Job overview"}</h1>
          <p>{job.goal_text}</p>
        </div>
        <div className="overview-action">
          {active.length > 0 && !offline && !replanning
            ? <><span>{active.length === 1 ? active[0].question : `${active.length} decisions need your review.`}</span><button className="btn primary" onClick={onReview}>{active.some(award) ? "Review award" : "Review decision"}</button></>
            : <span className="muted">{offline ? "Showing the last available job data." : replanning ? "Amber is checking the new evidence." : data.dag ? "No decision needed right now." : "Loading job details…"}</span>}
        </div>
      </div>
      {procurement && <div className="overview-facts">
        <div><span>Recommended vendor</span><strong>{vendor ?? (current ? "No eligible vendor" : "Pending")}</strong></div>
        <div><span>Leveled total</span><strong className="num">{money(current?.recommended_total_usd)}</strong></div>
        <div><span>Delivery risk <abbr title="80th percentile delivery date">P80</abbr></span><strong>{vendor ? "Meets need date" : "Pending"}</strong></div>
      </div>}
      {submittals && data.dag && <div className="overview-facts"><div><span>Follow-up emails sent</span><strong className="num">{sent}</strong></div></div>}
      {revision && <div className={`change-line${stale ? " is-stale" : ""}`} aria-live="polite">
        <strong>{revisionLabel}</strong>
        {oldVendor && vendor && oldVendor !== vendor && <span>Award recommendation: <b>{oldVendor} → {vendor}</b> ({money(current?.recommended_total_usd)})</span>}
        {affected.size > 0 && <span className="revision-count">{replanning ? `${affected.size} steps to revisit` : `${rerun} re-run`} · {cached} cached</span>}
        {previous && <span>Previous approval can no longer be used.</span>}
      </div>}
    </section>
  );
}
