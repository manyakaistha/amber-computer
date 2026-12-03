import type { Job } from "../types";
import type { JobData } from "../useJob";
import { humanize } from "../ui";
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
    (t) => t.actionable && t.status === "OPEN",
  ).length;
  const complete =
    data.dag?.nodes.filter(
      (n) => n.status === "SUCCEEDED" || n.status === "SATISFIED",
    ).length ?? 0;
  const running =
    data.dag?.nodes.filter((n) => n.status === "RUNNING").length ?? 0;
  const effects = data.ledger.filter((e) => e.status === "COMMITTED").length;
  const lastEffect = data.events.filter(event => event.event_type === "SIDE_EFFECT_COMMITTED").at(-1);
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
    offline:
      "The last received state stays visible. Decisions need a fresh connection.",
    unknown:
      "Delivery is uncertain. Verify the action history before attempting anything again.",
    review:
      "The proposed action is ready. Review its evidence and consequences before it can proceed.",
    working: `${running} ${running === 1 ? "step is" : "steps are"} running. Changes appear here as they are recorded.`,
    finished:
      "Check the action history for the business outcome. Workflow completion does not mean delivery.",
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
      <div className="agent-handoff" aria-label="Recorded workflow state">
        <div>
          <span className="handoff-icon">
            <Icon name="check" />
          </span>
          <span>
            Agent work<small>{complete} steps completed</small>
          </span>
        </div>
        <span className="handoff-line" />
        <div className={waiting ? "handoff-current" : ""}>
          <span className="handoff-icon">
            <Icon name="inbox" />
          </span>
          <span>
            Human review
            <small>
              {waiting
                ? `${waiting} ${waiting === 1 ? "decision" : "decisions"} waiting`
                : "No open decision"}
            </small>
          </span>
        </div>
        <span className="handoff-line" />
        <div>
          <span className="handoff-icon">
            <Icon name="file" />
          </span>
          <span>
            Action history
            <small>
              {unknown ? "Outcome uncertain" : `${effects} effects committed`}
            </small>
          </span>
        </div>
      </div>
      {lastEffect && <div className="last-effect" key={lastEffect.seq}><span className="effect-seal"><Icon name="check" /></span><span>{lastEffect.node_id ? humanize(lastEffect.node_id) : "External action"} recorded</span><time dateTime={lastEffect.created_at}>{new Date(lastEffect.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time></div>}
    </section>
  );
}
