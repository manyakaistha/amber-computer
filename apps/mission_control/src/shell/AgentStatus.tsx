import type { Job } from "../types";
import type { JobData } from "../useJob";
import { stepLabel } from "../ui";
import { Icon } from "./Icon";

/** A readable projection of persisted work, approval, and effect state. No simulated progress. */
export function AgentStatus({
  job,
  data,
  onReview,
}: {
  job: Job;
  data: JobData;
  onReview: () => void;
}) {
  const waiting = data.tickets.filter(
    (t) =>
      t.actionable &&
      t.status === "OPEN" &&
      !(
        t.node_id === "hitl_award" &&
        data.dag?.nodes.some(
          (n) =>
            n.node_type === "procurement.award_approval" &&
            n.status === "STALE",
        )
      ),
  ).length;
  const running =
    data.dag?.nodes.filter((n) => n.status === "RUNNING").length ?? 0;
  const lastEffect = data.events
    .filter((event) => event.event_type === "SIDE_EFFECT_COMMITTED")
    .at(-1);
  const unknown = data.ledger.some((e) => e.status === "UNKNOWN_OUTCOME");
  const state = !data.live
    ? "offline"
    : unknown
      ? "unknown"
      : waiting
        ? "review"
        : running
          ? "working"
          : job.status === "SUCCEEDED"
            ? "finished"
            : "waiting";
  const title = {
    offline: "Reconnecting to your agent",
    unknown: "An action needs reconciliation",
    review: "Ready for your review",
    working: "Amber is working on it.",
    finished: "This workflow has finished.",
    waiting: "Waiting for the next update.",
  }[state];
  const description = {
    offline: "Connection unavailable · Showing last recorded state.",
    unknown: "Action outcome unconfirmed.",
    review: `${waiting} ${waiting === 1 ? "request" : "requests"} awaiting a decision.`,
    working: `${running} ${running === 1 ? "step is" : "steps are"} running.`,
    finished: "Recorded outcomes below.",
    waiting: "Amber will continue when the required response or event arrives.",
  }[state];
  return (
    <section
      key={state}
      className={`agent-status agent-${state}`}
      aria-label="Agent and review status"
    >
      <div className="agent-status-heading">
        <span className="agent-emblem" aria-hidden="true">
          <span className="agent-orbit" />
          <span className="agent-letter">a</span>
        </span>
        <div>
          <span className="agent-caption">Workflow status</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {waiting > 0 && (
          <button className="btn primary agent-review" onClick={onReview}>
            Review decision
            <Icon name="arrow" />
          </button>
        )}
      </div>
      {lastEffect && (
        <div className="last-effect" key={lastEffect.seq}>
          <span className="effect-seal">
            <Icon name="check" />
          </span>
          <span>
            {lastEffect.node_id
              ? stepLabel(lastEffect.node_id)
              : "External action"}{" "}
            recorded
          </span>
          <time dateTime={lastEffect.created_at}>
            {new Date(lastEffect.created_at).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
      )}
    </section>
  );
}
