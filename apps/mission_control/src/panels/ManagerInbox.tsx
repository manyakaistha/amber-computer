import { useEffect, useState } from "react";
import { ws } from "../api";
import type { Job } from "../types";
import type { NextAction } from "../workspaceTypes";
import { Resource, useAsync } from "../resilience";
import { useJob } from "../useJob";
import { Icon } from "../shell/Icon";
import { HitlPanel } from "./Hitl";
import { WorkMilestones } from "./WorkStory";
const localTime = (at: string) =>
  new Date(at).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

export function ManagerInbox({
  jobs,
  selectedRef,
  onSelect,
  onOpenJob,
  onJobsChanged,
}: {
  jobs: Job[];
  selectedRef: string | null;
  onSelect: (item: NextAction) => void;
  onOpenJob: (id: string, workflow?: boolean) => void;
  onJobsChanged: () => void;
}) {
  const requests = useAsync(() => ws.nextActions(), [], 5000);
  const [held, setHeld] = useState<NextAction | null>(null);
  const [query, setQuery] = useState("");
  const items = [...(requests.data?.items ?? [])].sort((a, b) => {
    const rank = (s: string) =>
      ({ CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 })[s] ?? 4;
    return (
      rank(a.severity) - rank(b.severity) ||
      a.created_at.localeCompare(b.created_at)
    );
  });
  useEffect(() => {
    const requested = items.find((i) => i.ref === selectedRef);
    if (requested && requested.ref !== held?.ref) setHeld(requested);
    else if (!held && items[0]) setHeld(items[0]);
    // Keep a resolved request open for its receipt instead of unexpectedly replacing the user's page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRef, requests.data]);
  const selected = held ?? items[0] ?? null;
  const data = useJob(selected?.job_id ?? null, onJobsChanged);
  const job = jobs.find((j) => j.job_id === selected?.job_id);
  const selectedTicket = data.tickets.find((t) => t.hitl_id === selected?.ref);
  const requestState = selectedTicket?.superseded
    ? "Replaced by updated evidence"
    : selectedTicket && selectedTicket.status !== "OPEN"
      ? `Decision ${selectedTicket.status.toLowerCase()}`
      : "Waiting for a reviewer";
  const offline = Boolean(data.error || !data.live || requests.stale);
  const staleAward = Boolean(
    data.dag?.nodes.some(
      (n) =>
        n.node_type === "procurement.award_approval" && n.status === "STALE",
    ),
  );
  const filtered = items.filter((item) =>
    `${item.title} ${jobs.find((j) => j.job_id === item.job_id)?.goal_text ?? ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const changed = () => {
    data.refresh();
    requests.reload();
    onJobsChanged();
  };
  const choose = (item: NextAction) => {
    setHeld(item);
    onSelect(item);
    requestAnimationFrame(() => {
      const heading = document.getElementById("inbox-request-heading");
      heading?.focus({ preventScroll: true });
      if (window.matchMedia("(max-width: 850px)").matches)
        heading?.scrollIntoView({ block: "start" });
    });
  };
  return (
    <div className="manager-inbox">
      <aside className="request-queue" aria-label="Requests queue">
        <div className="queue-heading">
          <h2>For review</h2>
          <span>{items.length}</span>
        </div>
        <label className="queue-search">
          <Icon name="search" />
          <input
            aria-label="Find a request"
            placeholder="Find a request…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <Resource res={requests} rows={3}>
          {() => (
            <>
              <ul>
                {filtered.map((item) => (
                  <li key={`${item.job_id}:${item.ref}`}>
                    <button
                      className={`queue-item ${selected?.ref === item.ref ? "selected" : ""}`}
                      aria-current={
                        selected?.ref === item.ref ? "true" : undefined
                      }
                      onClick={() => choose(item)}
                    >
                      <span className="queue-item-meta">
                        <span>
                          {item.kind === "failed_step"
                            ? "Work interrupted"
                            : item.kind === "missing_info"
                              ? "Information needed"
                              : item.kind === "conflict"
                                ? "Conflicting evidence"
                                : "Decision needed"}
                        </span>
                        <time
                          dateTime={item.created_at}
                          title={new Date(item.created_at).toLocaleString()}
                        >
                          Requested {localTime(item.created_at)}
                        </time>
                      </span>
                      <strong>
                        {jobs.find((j) => j.job_id === item.job_id)
                          ?.goal_text ?? "Job context unavailable"}
                      </strong>
                      <span className="queue-request-title">{item.title}</span>
                      <span className="queue-open">
                        Review request
                        <Icon name="arrow" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {!filtered.length && (
                <div className="queue-empty">
                  <Icon name="check" />
                  <strong>
                    {query
                      ? "No matching requests"
                      : "Nothing waiting for review"}
                  </strong>
                  <p>
                    {query
                      ? "Try another job or request name."
                      : "New decisions will appear here when Amber needs a person."}
                  </p>
                </div>
              )}
            </>
          )}
        </Resource>
        <details className="inbox-help">
          <summary>How this workspace works</summary>
          <ol>
            <li>Amber prepares work and checks the available information.</li>
            <li>Review the reason, terms, and source documents.</li>
            <li>
              Confirm a decision. The resulting action appears in the job
              record.
            </li>
          </ol>
          <p>
            This queue is workspace-wide. It does not mean every item is
            assigned to you.
          </p>
        </details>
      </aside>
      <div className="inbox-detail" key={selected?.ref ?? "empty"}>
        {selected && job ? (
          <>
            <header className="inbox-context">
              <div>
                <span className="overline">
                  {job.job_type === "procure_package"
                    ? "Purchase request"
                    : "Job request"}
                  {job.goal_spec?.package_id
                    ? ` · ${job.goal_spec.package_id}`
                    : ""}
                </span>
                <h2 tabIndex={-1} id="inbox-request-heading">
                  {job.goal_text}
                </h2>
                <p>
                  Requested{" "}
                  {new Date(selected.created_at).toLocaleString(undefined, {
                    month: "short",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit",
                  })}{" "}
                  · {requestState}
                </p>
              </div>
              <button
                className="text-button"
                onClick={() => onOpenJob(job.job_id)}
              >
                Job details
                <Icon name="arrow" />
              </button>
            </header>
            {job.job_type === "procure_package" && (
              <WorkMilestones data={data} />
            )}
            {data.error && (
              <div role="alert" className="banner banner-err">
                Current request data could not be refreshed.{" "}
                <button className="btn" onClick={data.refresh}>
                  Retry
                </button>
              </div>
            )}
            {selectedTicket?.superseded && (
              <p className="banner banner-stale" role="status">
                Updated evidence replaced this request. Use “Review next
                request” below to inspect the current decision.
              </p>
            )}
            {data.warnings.length > 0 && (
              <p className="banner banner-stale">
                Some supporting data is unavailable: {data.warnings.join(", ")}.
              </p>
            )}
            {selected.kind === "failed_step" ? (
              <section className="interrupted-work">
                <h3>{selected.title}</h3>
                <p>{selected.detail}</p>
                <button
                  className="btn primary"
                  onClick={() => onOpenJob(job.job_id, true)}
                >
                  See what stopped
                  <Icon name="arrow" />
                </button>
              </section>
            ) : (
              <HitlPanel
                key={job.job_id}
                jobId={job.job_id}
                job={job}
                data={data}
                selectedRequest={selected.ref}
                tickets={data.tickets}
                citations={data.citations}
                offline={offline}
                staleAward={staleAward}
                onChanged={changed}
                embedded
              />
            )}
            {!items.some((i) => i.ref === selected.ref) && items.length > 0 && (
              <button
                className="btn primary next-request"
                onClick={() => choose(items[0])}
              >
                Review next request
                <Icon name="arrow" />
              </button>
            )}
          </>
        ) : (
          <div className="inbox-welcome">
            <span className="receipt-icon">
              <Icon name="inbox" />
            </span>
            <h2>Your decisions, with the context you need</h2>
            <p>
              Select a request to see what Amber found, check its sources, and
              decide what happens next.
            </p>
            <button
              className="btn"
              onClick={() => onOpenJob(jobs[0]?.job_id ?? "")}
            >
              See your jobs
              <Icon name="arrow" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
