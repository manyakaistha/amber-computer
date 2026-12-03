import { useEffect, useRef, useState } from "react";
import { ws } from "../api";
import { Resource, useAsync } from "../resilience";
import type { Job } from "../types";
import type { NextAction } from "../workspaceTypes";
import { Icon } from "./Icon";

const time = (value: string) =>
  new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

export function ActivityDock({
  jobs,
  onOpenJob,
  onOpenRequest,
  onOpenInbox,
}: {
  jobs: Job[];
  onOpenJob: (id: string) => void;
  onOpenRequest: (request: NextAction) => void;
  onOpenInbox: () => void;
}) {
  const revision = jobs
    .map((job) => `${job.job_id}:${job.last_event_seq}`)
    .join("|");
  const requests = useAsync(() => ws.nextActions(), [revision], 10000);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);
  const restoringFocus = useRef(false);
  const pending = requests.data?.total;
  const finished = jobs
    .filter((job) => job.status === "SUCCEEDED")
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, 4);

  const clearClose = () => window.clearTimeout(closeTimer.current);
  const dismiss = (restoreFocus = false) => {
    clearClose();
    setOpen(false);
    setPinned(false);
    if (restoreFocus) {
      restoringFocus.current = true;
      trigger.current?.focus();
      requestAnimationFrame(() => {
        restoringFocus.current = false;
      });
    }
  };
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setOpen(false);
        setPinned(false);
      }
    };
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.clearTimeout(closeTimer.current);
    };
  }, []);

  return (
    <div
      ref={root}
      className={`activity-dock${open ? " is-open" : ""}`}
      onPointerEnter={(event) => {
        clearClose();
        if (
          event.pointerType !== "touch" &&
          window.matchMedia("(hover: hover)").matches
        )
          setOpen(true);
      }}
      onPointerLeave={() => {
        if (!pinned && !root.current?.contains(document.activeElement))
          closeTimer.current = window.setTimeout(() => setOpen(false), 180);
      }}
      onFocus={() => {
        clearClose();
        if (!restoringFocus.current) setOpen(true);
      }}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget as Node) && !pinned)
          setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          event.preventDefault();
          event.stopPropagation();
          dismiss(true);
        }
      }}
    >
      <button
        ref={trigger}
        className="activity-trigger"
        aria-label={`Recent activity${pending ? `, ${pending} pending requests` : ""}`}
        aria-expanded={open}
        aria-controls="recent-activity"
        onClick={() => {
          clearClose();
          if (pinned) dismiss();
          else {
            setPinned(true);
            setOpen(true);
          }
        }}
      >
        <span className="activity-orb">
          <Icon name="clock" />
        </span>
        <span>Activity</span>
        {Boolean(pending) && <span className="activity-count">{pending}</span>}
        <span className="activity-caret">
          <Icon name="chevron" />
        </span>
      </button>
      <section
        id="recent-activity"
        className="activity-popover"
        aria-label="Recent activity"
        aria-hidden={!open}
        inert={!open}
      >
        <header>
          <div>
            <span className="activity-caption">Workspace</span>
            <h2>Recent activity</h2>
          </div>
          <button
            className="activity-close"
            aria-label="Close recent activity"
            onClick={() => dismiss(true)}
          >
            <Icon name="close" />
          </button>
        </header>
        <div className="activity-body">
          <div className="activity-group-heading">
            <h3>Needs attention</h3>
            {pending !== undefined && <span>{pending}</span>}
          </div>
          <Resource res={requests} rows={2}>
            {(value) =>
              value.items.length ? (
                <ul className="activity-items">
                  {value.items.slice(0, 5).map((item) => (
                    <li key={item.ref}>
                      <button
                        onClick={() => {
                          dismiss();
                          onOpenRequest(item);
                        }}
                      >
                        <span className="activity-event-icon attention">
                          <Icon
                            name={
                              item.kind === "failed_step" ? "clock" : "inbox"
                            }
                          />
                        </span>
                        <span>
                          <strong>{item.title}</strong>
                          <small>
                            {jobs.find((job) => job.job_id === item.job_id)
                              ?.goal_text ?? "Job request"}
                          </small>
                          <time dateTime={item.created_at}>
                            {time(item.created_at)}
                          </time>
                        </span>
                        <Icon name="chevron" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="activity-empty">
                  <Icon name="check" />
                  No pending requests
                </p>
              )
            }
          </Resource>
          <div className="activity-group-heading">
            <h3>Finished workflows</h3>
          </div>
          <ul className="activity-items">
            {finished.map((job) => (
              <li key={job.job_id}>
                <button
                  onClick={() => {
                    dismiss();
                    onOpenJob(job.job_id);
                  }}
                >
                  <span className="activity-event-icon finished">
                    <Icon name="check" />
                  </span>
                  <span>
                    <strong>{job.goal_text}</strong>
                    <small>Workflow finished</small>
                    <time dateTime={job.updated_at}>
                      {time(job.updated_at)}
                    </time>
                  </span>
                  <Icon name="chevron" />
                </button>
              </li>
            ))}
          </ul>
          {!finished.length && (
            <p className="activity-empty">No finished workflows yet</p>
          )}
        </div>
        <footer>
          <button
            className="text-button"
            onClick={() => {
              dismiss();
              onOpenInbox();
            }}
          >
            Review inbox
            <Icon name="arrow" />
          </button>
        </footer>
      </section>
    </div>
  );
}
