import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { PRODUCT_NAME } from "../brand";
import { Icon } from "../shell/Icon";
import { Segmented, WorkspaceText } from "../ui";
import { countsLine, elapsedOf, fmtDuration, jobStatusText, jobTone, label, reducedMotion } from "./format";
import { StatusIcon, StepTree, allExpandable, clockTime, rowKey, type TreeContext } from "./StepTree";
import { StopDialog } from "./StopDialog";
import { Timeline } from "./Timeline";
import type { ActivityJob, KillResult, Step } from "./types";
import { useActivity, useServerClock } from "./useActivity";

type View = "steps" | "timeline";
const INCOMING = new Set(["EXTERNAL_EVENT_RECEIVED", "ARTIFACT_INGESTED", "ARTIFACT_SUPERSEDED"]);
interface Notice { job: ActivityJob; result: KillResult }

function walk(steps: Step[], visit: (s: Step) => void) {
  for (const s of steps) {
    visit(s);
    walk(s.children, visit);
  }
}

export function ActivityPage({ onOpenJob }: { onOpenJob: (jobId: string) => void }) {
  const { jobs, loaded, error, live, reload, serverOffset } = useActivity();
  const active = useMemo(() => jobs.filter((j) => j.killable), [jobs]);
  const history = useMemo(() => jobs.filter((j) => !j.killable), [jobs]);
  const now = useServerClock(serverOffset, active.length > 0);

  const [view, setView] = useState<View>("steps");
  const [follow, setFollow] = useState(true);
  const [incoming, setIncoming] = useState(false); // received documents / outside updates are recorded but hidden by default
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [closedJobs, setClosedJobs] = useState<Set<string>>(new Set()); // active jobs open by default; history is shut
  const [openHistoryJobs, setOpenHistoryJobs] = useState<Set<string>>(new Set());
  const [showHistory, setShowHistory] = useState(false);
  const [stopTarget, setStopTarget] = useState<ActivityJob | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const seen = useRef<Set<string>>(new Set()); // step ids we have already decided whether to auto-open
  const initial = useRef<Set<string> | null>(null); // rows present on first paint do not animate in
  const root = useRef<HTMLDivElement>(null);
  const lastCurrent = useRef<string>("");

  // Fresh rows animate in; the first snapshot does not (it is the page arriving, not new work).
  useEffect(() => {
    if (!loaded || initial.current) return;
    const ids = new Set<string>();
    jobs.forEach((j) => walk(j.steps, (s) => ids.add(`${j.job_id}:${s.id}`)));
    initial.current = ids;
  }, [loaded, jobs]);

  // Steps that are running, waiting or failed open themselves the first time they appear (a person can then close them).
  useEffect(() => {
    const add: string[] = [];
    for (const j of jobs) {
      walk(j.steps, (s) => {
        const k = rowKey(j.job_id, s.id);
        if (seen.current.has(k)) return;
        seen.current.add(k);
        if (j.killable && s.children.length && (s.status === "running" || s.status === "waiting" || s.status === "failed")) add.push(k);
      });
    }
    if (add.length) setOpen((o) => new Set([...o, ...add]));
  }, [jobs]);

  // Follow the live step: scroll it into view when it changes (not on every tick, and never smoothly for reduced motion).
  useEffect(() => {
    if (!follow || view !== "steps") return;
    const target = active.map((j) => j.current?.step_id && `${j.job_id}:${j.current.step_id}`).find(Boolean) || "";
    if (!target || target === lastCurrent.current) return;
    lastCurrent.current = target;
    const [jobId, stepId] = [target.slice(0, target.indexOf(":")), target.slice(target.indexOf(":") + 1)];
    requestAnimationFrame(() => {
      const row = root.current?.querySelector<HTMLElement>(`[data-job="${CSS.escape(jobId)}"] [data-step-id="${CSS.escape(stepId)}"]`);
      row?.scrollIntoView({ block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    });
  }, [active, follow, view, open]);

  const toggle = useCallback((key: string) => setOpen((o) => {
    const next = new Set(o);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    return next;
  }), []);
  const expandAll = () => setOpen(new Set(jobs.flatMap((j) => allExpandable(j.job_id, j.steps))));
  const collapseAll = () => setOpen(new Set());
  const stopped = (job: ActivityJob, result: KillResult) => {
    setStopTarget(null);
    setNotice({ job, result });
    reload();
  };

  const ctxFor = (job: ActivityJob): TreeContext => ({
    jobId: job.job_id,
    now,
    open,
    toggle,
    isFresh: (id) => initial.current !== null && !initial.current.has(`${job.job_id}:${id}`),
  });
  const jobOpen = (job: ActivityJob) => (job.killable ? !closedJobs.has(job.job_id) : openHistoryJobs.has(job.job_id));
  const toggleJob = (job: ActivityJob) => {
    const flip = (s: Set<string>) => {
      const next = new Set(s);
      if (next.has(job.job_id)) next.delete(job.job_id);
      else next.add(job.job_id);
      return next;
    };
    if (job.killable) setClosedJobs(flip);
    else setOpenHistoryJobs(flip);
  };

  return (
    <div ref={root} className="act-page">
      <div className="page-heading">
        <div>
          <div className="overline">Live activity</div>
          <h1 tabIndex={-1}>What {PRODUCT_NAME} is doing</h1>
          <p>Every step {PRODUCT_NAME} takes is recorded as it happens, so you can see what is running, what is done, and stop anything you need to.</p>
        </div>
        <span className={`act-live${live ? " is-live" : ""}`} role="status">
          <i aria-hidden="true" />
          {live ? "Live" : loaded ? "Reconnecting…" : "Connecting…"}
        </span>
      </div>

      {error && (
        <div className="banner banner-err" role="alert">
          Couldn’t load activity: {error} <button type="button" className="btn small" onClick={reload}>Retry</button>
        </div>
      )}

      {notice && (
        <div className="banner act-notice" role="status">
          <div>
            <strong>Stopped “{notice.job.title}”.</strong>{" "}
            {notice.result.interrupted.length > 0
              ? <>Interrupted: {notice.result.interrupted.map((i) => label(i.label)).join(", ")}.</>
              : <>No step was in progress.</>}
            {notice.result.warnings.map((w) => <p key={w.code} className="act-warning">{w.message}</p>)}
          </div>
          <button type="button" className="btn ghost small" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      <section className="act-hero" aria-labelledby="act-now">
        <h2 id="act-now" className="act-section-title">Right now</h2>
        {!loaded ? (
          <div className="act-hero-empty" role="status">Loading…</div>
        ) : active.length === 0 ? (
          <div className="act-hero-empty">
            <span className="act-idle" aria-hidden="true"><Icon name="check" /></span>
            <div>
              <strong>Nothing is running right now</strong>
              <p>{PRODUCT_NAME} is idle. New work shows up here the moment it starts.</p>
            </div>
          </div>
        ) : (
          <ul className="act-hero-list">
            {active.map((j) => (
              <HeroCard key={j.job_id} job={j} now={now} onStop={() => setStopTarget(j)} onOpenJob={() => onOpenJob(j.job_id)} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="act-all">
        <div className="act-toolbar">
          <h2 id="act-all" className="act-section-title">Everything {PRODUCT_NAME} has done</h2>
          <div className="act-tools">
            <Segmented
              label="Activity view"
              value={view}
              onChange={(v) => setView(v as View)}
              options={[{ id: "steps", label: "Steps" }, { id: "timeline", label: "Timeline" }]}
            />
            {view === "steps" && (
              <>
                <button type="button" className="btn small" onClick={expandAll}>Expand all</button>
                <button type="button" className="btn small" onClick={collapseAll}>Collapse all</button>
                <button type="button" className="btn small" aria-pressed={incoming} onClick={() => setIncoming((v) => !v)} data-on={incoming ? "true" : undefined}>
                  Show incoming documents
                </button>
                <button type="button" className="btn small" aria-pressed={follow} onClick={() => setFollow((f) => !f)} data-on={follow ? "true" : undefined}>
                  Follow live step
                </button>
              </>
            )}
          </div>
        </div>

        {loaded && jobs.length === 0 && (
          <div className="empty-state">
            <h3>No activity yet</h3>
            <p>When you give {PRODUCT_NAME} a job, each step it takes will appear here.</p>
          </div>
        )}

        <ul className="act-jobs">
          {active.map((j) => (
            <JobPanel key={j.job_id} job={j} now={now} view={view} incoming={incoming} ctx={ctxFor(j)} open={jobOpen(j)} onToggle={() => toggleJob(j)}
              onStop={() => setStopTarget(j)} onOpenJob={() => onOpenJob(j.job_id)} />
          ))}
        </ul>

        {history.length > 0 && (
          <div className="act-history">
            <button type="button" className="act-history-toggle" aria-expanded={showHistory} aria-controls="act-history-list" onClick={() => setShowHistory((v) => !v)}>
              <span className="act-chev"><Icon name="chevron" /></span>
              Finished and stopped
              <span className="act-count">{history.length}</span>
            </button>
            {showHistory && (
              <ul className="act-jobs" id="act-history-list">
                {history.map((j) => (
                  <JobPanel key={j.job_id} job={j} now={now} view={view} incoming={incoming} ctx={ctxFor(j)} open={jobOpen(j)} onToggle={() => toggleJob(j)}
                    onStop={() => undefined} onOpenJob={() => onOpenJob(j.job_id)} />
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <StopDialog job={stopTarget} onClose={() => setStopTarget(null)} onStopped={stopped} onSettled={reload} />
    </div>
  );
}

function HeroCard({ job, now, onStop, onOpenJob }: { job: ActivityJob; now: number; onStop: () => void; onOpenJob: () => void }) {
  const cur = job.current;
  const tone = jobTone(job);
  const since = cur ? elapsedOf({ status: cur.status, duration_ms: null, started_at: cur.started_at, ended_at: null }, now) : null;
  const runFor = Math.max(now - Date.parse(job.started_at), 0);
  return (
    <li className={`act-hero-card act-${tone}`}>
      <div className="act-pulse" aria-hidden="true"><i /><StatusIcon status={cur?.status ?? tone} /></div>
      <div className="act-hero-main">
        <div className="act-hero-job">
          <button type="button" className="act-link" onClick={onOpenJob}><WorkspaceText text={job.title} /></button>
          <span className={`act-chip act-${tone}`}>{jobStatusText(job)}</span>
        </div>
        <p className="act-hero-step" aria-live="polite">
          {cur ? (
            <>
              {cur.kind === "approval" ? (
                <strong><WorkspaceText text={cur.label.replace(/^Your decision:\s*/, "Needs your decision: ")} /></strong>
              ) : (
                <>{cur.status === "waiting" ? "Waiting on " : ""}<strong><WorkspaceText text={cur.label} /></strong></>
              )}
            </>
          ) : job.status === "PLANNING" ? "Working out the plan" : "Getting the next step ready"}
        </p>
        <p className="act-hero-sub">
          {cur && cur.path.length > 0 && <>Inside {cur.path.map(label).join(" › ")} · </>}
          {countsLine(job)}
        </p>
      </div>
      <div className="act-hero-side">
        {since != null && (
          <div className="act-clock" title={cur?.status === "waiting" ? "Waiting for" : "On this step for"}>
            <span className="num">{fmtDuration(since)}</span>
            <small>{cur?.status === "waiting" ? "waiting" : "on this step"}</small>
          </div>
        )}
        <small className="act-muted num">Job running {fmtDuration(runFor)}</small>
        <button type="button" className="btn small danger" onClick={onStop} aria-label={`Stop ${job.title}`}>
          <Icon name="stop" />Stop
        </button>
      </div>
    </li>
  );
}

function JobPanel({
  job, now, view, incoming, ctx, open, onToggle, onStop, onOpenJob,
}: {
  job: ActivityJob; now: number; view: View; incoming: boolean; ctx: TreeContext; open: boolean;
  onToggle: () => void; onStop: () => void; onOpenJob: () => void;
}) {
  const tone = jobTone(job);
  const total = Math.max((job.ended_at ? Date.parse(job.ended_at) : now) - Date.parse(job.started_at), 0);
  const body = useId();
  const steps = incoming ? job.steps : job.steps.filter((x) => !(x.kind === "system" && INCOMING.has(String(x.meta.event_type))));
  const stoppedByUser = job.status === "CANCELLED" && job.cancellation?.killed_by === "user";
  return (
    <li className={`act-job act-${tone}`} data-job={job.job_id}>
      <div className="act-job-head">
        <button type="button" className="act-job-toggle" aria-expanded={open} aria-controls={body} onClick={onToggle}>
          <span className="act-chev"><Icon name="chevron" /></span>
          <StatusIcon status={tone} />
          <span className="act-main">
            <span className="act-label"><WorkspaceText text={job.title} /></span>
            <span className="act-sub">{jobStatusText(job)} · {countsLine(job)}</span>
          </span>
          <span className="act-time num">{fmtDuration(total)}</span>
        </button>
        <button type="button" className="btn ghost small act-open" onClick={onOpenJob}>Open job<Icon name="arrow" /></button>
        {job.killable && (
          <button type="button" className="btn small danger" onClick={onStop} aria-label={`Stop ${job.title}`}>
            <Icon name="stop" />Stop
          </button>
        )}
      </div>
      {open && (
        <div className="act-job-body" id={body}>
          {job.cancellation && (
            <div className="act-stopped" role="note">
              <strong>{stoppedByUser ? "Stopped by you" : "Cancelled"}</strong>
              <span className="num"> · {clockTime(job.cancellation.at)}</span>
              {job.cancellation.reason && <p>“{job.cancellation.reason}”</p>}
              {job.cancellation.interrupted.length > 0 && (
                <p className="act-muted">
                  Interrupted: {job.cancellation.interrupted.map((i) => label(i.label)).join(", ")}
                </p>
              )}
            </div>
          )}
          {view === "steps" ? (
            steps.length ? <StepTree steps={steps} ctx={ctx} label={`Steps for ${job.title}`} /> : <p className="act-muted">No steps recorded yet.</p>
          ) : (
            <Timeline job={job} now={now} />
          )}
        </div>
      )}
    </li>
  );
}

