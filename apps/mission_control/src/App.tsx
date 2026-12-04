import { PRODUCT_NAME } from "./brand";
import { TernMark } from "./brand/TernMark";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import { CitationsPanel } from "./panels/Citations";
import { DagPanel } from "./panels/Dag";
import { DemoControls } from "./panels/Demo";
import { EconomicsPanel } from "./panels/Economics";
import { HitlPanel } from "./panels/Hitl";
import { Overview } from "./panels/Overview";
import { LedgerPanel } from "./panels/Ledger";
import { Composer, PlanReviewView } from "./panels/Composer";
import { ConnectionsPanel } from "./panels/Inboxes";
import {
  CompletionPanel,
  EvidenceSearchPanel,
  TimelinePanel,
} from "./panels/JobExtras";
import { Onboarding } from "./panels/Onboarding";
import type { Citation, Job } from "./types";
import { humanize, Panel, StatusPill, workspaceTime } from "./ui";
import { useJob } from "./useJob";
import { UploadEvidence } from "./panels/UploadEvidence";
import { JobFiles } from "./panels/JobFiles";
import { ManagerInbox } from "./panels/ManagerInbox";
import { WorkActivity, WorkMilestones, WorkResult } from "./panels/WorkStory";
import { AgentStatus } from "./shell/AgentStatus";
import { Icon } from "./shell/Icon";
import { ActivityDock } from "./shell/ActivityDock";
import { Conversation } from "./conversation/Conversation";
import { isReview } from "./conversation/assistant";

type Tab =
  | "summary"
  | "dag"
  | "citations"
  | "hitl"
  | "economics"
  | "ledger"
  | "plan"
  | "timeline"
  | "search"
  | "audit";
type Area =
  | "chat"
  | "jobs"
  | "detail"
  | "actions"
  | "connections"
  | "new"
  | "setup";
const AREAS: Area[] = [
  "chat",
  "jobs",
  "detail",
  "actions",
  "connections",
  "new",
  "setup",
];
const TABS: Tab[] = [
  "summary",
  "dag",
  "citations",
  "hitl",
  "economics",
  "ledger",
  "plan",
  "timeline",
  "search",
  "audit",
];
function readRoute() {
  const q = new URLSearchParams(window.location.search);
  const area = q.get("view") as Area,
    tab = q.get("tab") as Tab;
  return {
    area: AREAS.includes(area) ? area : ("chat" as Area),
    tab: TABS.includes(tab) ? tab : ("summary" as Tab),
    job: q.get("job"),
    request: q.get("request"),
  };
}
const jobTitle = (j: Job) =>
  j.goal_text || humanize(j.job_type ?? "Untitled job");
const kind = (j: Job) =>
  j.job_type === "procure_package"
    ? "Procurement"
    : j.job_type === "chase_late_submittals"
      ? "Submittals"
      : "General";

export function App() {
  const [route, setRoute] = useState(readRoute);
  const [chatOpen, setChatOpen] = useState(false);
  const [explainNonce, setExplainNonce] = useState(0);
  const explainIt = useCallback(() => {
    setChatOpen(true);
    setExplainNonce((n) => n + 1);
  }, []);
  const [historySlot, setHistorySlot] = useState<HTMLDivElement | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [project, setProject] = useState("");
  const [filter, setFilter] = useState("all");
  const [command, setCommand] = useState("");
  const palette = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLDetailsElement>(null);
  const first = useRef<HTMLHeadingElement>(null);
  const go = useCallback(
    (
      area: Area,
      job = route.job,
      tab: Tab = "summary",
      request: string | null = null,
    ) => {
      const next = { area, job, tab, request };
      const q = new URLSearchParams({ view: area });
      if (job && (area === "detail" || area === "actions")) {
        q.set("job", job);
        q.set("tab", tab);
        if (request) q.set("request", request);
      }
      window.history.pushState(null, "", `${window.location.pathname}?${q}`);
      setRoute(next);
      setChatOpen(false);
      setCitation(null);
      if (more.current) more.current.open = false;
      if (palette.current?.open) palette.current.close();
      requestAnimationFrame(() => {
        document.getElementById("workspace-main")?.scrollTo(0, 0);
        if (tab === "hitl" && area === "detail")
          document.getElementById("review-heading")?.focus();
        else first.current?.focus();
      });
    },
    [route.job],
  );
  useEffect(() => {
    const pop = () => {
      setRoute(readRoute());
      setChatOpen(false);
      setCitation(null);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const loadJobs = useCallback(() => {
    api
      .jobs()
      .then((j) => {
        setJobs(j);
        setLoaded(true);
        setListError(null);
      })
      .catch((e: Error) => {
        setListError(e.message);
        setLoaded(true);
      });
  }, []);
  useEffect(() => {
    loadJobs();
    const t = window.setInterval(loadJobs, 6000);
    return () => window.clearInterval(t);
  }, [loadJobs]);
  const jobId = route.job ?? jobs[0]?.job_id ?? null;
  const data = useJob(route.area === "detail" ? jobId : null, loadJobs);
  const job = jobs.find((j) => j.job_id === jobId);
  const pending = jobs.reduce((sum, j) => sum + j.open_hitl, 0);
  const open = data.tickets.filter(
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
  const offline = Boolean(listError || data.error || !data.live);
  const staleAward = Boolean(
    data.dag?.nodes.some(
      (n) =>
        n.node_type === "procurement.award_approval" && n.status === "STALE",
    ),
  );
  const [workspaceRevision, setWorkspaceRevision] = useState(0);
  const changed = useCallback(() => {
    data.refresh();
    loadJobs();
    setWorkspaceRevision((old) => old + 1);
  }, [data.refresh, loadJobs]);
  const selectTab = (tab: Tab) => go("detail", jobId, tab);
  const openJob = (id: string) => {
    go("detail", id);
    loadJobs();
  };
  const openCitation = (c: Citation) => {
    go("detail", jobId, "citations");
    setCitation(c);
  };
  const filtered = useMemo(
    () => jobs.filter((job) => filter === "all" ||
      (filter === "attention" ? job.open_hitl > 0 : job.status === "SUCCEEDED")),
    [jobs, filter],
  );
  const showPalette = useCallback(() => {
    setCommand("");
    palette.current?.showModal();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        showPalette();
      }
      if (e.key === "Escape" && more.current?.open) {
        more.current.open = false;
        more.current.querySelector("summary")?.focus();
      }
    };
    const outside = (e: PointerEvent) => {
      if (more.current && !more.current.contains(e.target as Node))
        more.current.open = false;
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", outside);
    };
  }, [showPalette]);
  const extra: [Tab, string][] = [
    ["plan", "Execution plan"],
    ["timeline", "Activity timeline"],
    ["ledger", "Action history"],
    ["economics", "Costs & usage"],
    ["search", "Search evidence"],
    ["audit", "Completion & export"],
  ];
  return (
    <div className={`workspace-app area-${route.area}`}>
      <a className="skip" href="#workspace-main">
        Skip to content
      </a>
      <div className="workspace-stage">
        <header className="topbar">
          <button
            className="btn ghost topbar-brand"
            aria-label={`${PRODUCT_NAME} home`}
            onClick={() => go("chat")}
          >
            <TernMark size={32} />
            <strong>{PRODUCT_NAME}</strong>
          </button>
          <nav aria-label="Workspace" className="topbar-nav">
            <button
              className="btn ghost"
              aria-current={route.area === "chat" ? "page" : undefined}
              onClick={() => go("chat")}
            >
              <Icon name="chat" />
              Ask {PRODUCT_NAME}
            </button>
            <button
              className="btn ghost"
              aria-current={route.area === "actions" ? "page" : undefined}
              onClick={() => go("actions")}
            >
              <Icon name="inbox" />
              Inbox{pending > 0 && <span className="nav-count">{pending}</span>}
            </button>
            <button
              className="btn ghost"
              aria-current={
                ["jobs", "detail"].includes(route.area) ? "page" : undefined
              }
              onClick={() => go("jobs")}
            >
              <Icon name="jobs" />
              Jobs
            </button>
            <button
              className="btn ghost"
              aria-current={route.area === "connections" ? "page" : undefined}
              onClick={() => go("connections")}
            >
              <Icon name="connect" />
              Connections
            </button>
          </nav>
          <div className="topbar-tools">
            <div ref={setHistorySlot} className="topbar-history-slot" />
            <button
              className="btn ghost topbar-search"
              onClick={showPalette}
              aria-label="Search jobs and navigate"
              title="Search jobs"
            >
              <Icon name="search" />
              <span className="search-label">Search jobs</span>
              <span className="search-label-compact">Search</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="btn ghost topbar-settings"
              onClick={() => go("setup")}
              aria-label="Workspace setup"
              title="Workspace setup"
              aria-current={route.area === "setup" ? "page" : undefined}
            >
              <Icon name="settings" />
              <span className="topbar-settings-label">Setup</span>
            </button>
            <button
              className="btn primary topbar-new"
              aria-label="New job"
              title="New job"
              onClick={() => go("new")}
            >
              <Icon name="plus" />
              <span className="new-job-label">New job</span>
            </button>
          </div>
        </header>
        <main
          id="workspace-main"
          className={`workspace-content${route.area === "detail" ? " detail-content" : ""}`}
        >
          <Conversation
            visible={route.area === "chat" || chatOpen}
            drawer={route.area !== "chat"}
            historySlot={historySlot}
            explainNonce={explainNonce}
            context={{
              job_id:
                route.area === "detail"
                  ? jobId
                  : route.area === "actions"
                    ? route.job
                    : null,
              view: route.area === "detail" ? route.tab : route.area,
              request_id: route.request ?? (route.area === "detail" && open === 1 ? data.tickets.find((ticket) => ticket.actionable && ticket.status === "OPEN" && !(staleAward && ticket.node_id === "hitl_award"))?.hitl_id : null),
            }}
            onClose={() => setChatOpen(false)}
            jobTitle={job && (route.area === "detail" || route.job) ? jobTitle(job) : undefined}
            onAction={(action) =>
              go(
                "detail",
                action.job_id ?? null,
                action.request_id && (action.money || isReview(action) || action.kind === "reject") ? "hitl" : "summary",
                action.request_id ?? null,
              )
            }
            onReopen={(action) => go("detail", action.job_id ?? null, "hitl")}
            onWorkspaceChanged={changed}
          />
          {listError && (
            <div className="banner banner-err" role="alert">
              Unable to refresh jobs. Existing data may be out of date.{" "}
              <button className="btn small" onClick={loadJobs}>
                Retry
              </button>
            </div>
          )}
          {route.area === "jobs" && (
            <>
              <div className="page-heading">
                <div>
                  <h1 ref={first} tabIndex={-1}>
                    Jobs
                  </h1>
                </div>
                <span className="record-count">
                  {jobs.length} {jobs.length === 1 ? "job" : "jobs"}
                </span>
              </div>
              <div className="list-toolbar">
                <div className="list-filters" aria-label="Job filters">
                  {[
                    ["all", "All jobs"],
                    ["attention", "Needs attention"],
                    ["complete", "Completed"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={filter === id}
                      className={`btn ghost${filter === id ? " on" : ""}`}
                      onClick={() => setFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="job-table">
                <div className="job-table-head">
                  <span>Job</span>
                  <span>Status</span>
                  <span>Next action</span>
                  <span>Updated</span>
                </div>
                {filtered.map((j) => (
                  <button
                    key={j.job_id}
                    className="job-record"
                    onClick={() => openJob(j.job_id)}
                  >
                    <span className="job-name">
                      <span className="record-icon">
                        <Icon
                          name={
                            j.job_type === "procure_package" ? "jobs" : "file"
                          }
                        />
                      </span>
                      <span>
                        <strong>{jobTitle(j)}</strong>
                        <small>{kind(j)}</small>
                      </span>
                    </span>
                    <StatusPill status={j.status} />
                    <span className={`job-next ${j.open_hitl ? "attention-text" : "muted"}`}>
                      {j.open_hitl ? <>Review {j.open_hitl} {j.open_hitl === 1 ? "request" : "requests"}</> : "No decision waiting"}
                    </span>
                    <time dateTime={j.updated_at}>
                      {workspaceTime(j.updated_at)}
                      <Icon name="chevron" />
                    </time>
                  </button>
                ))}
                {!filtered.length && (
                  <div className="empty-state">
                    <h3>
                      {!loaded
                        ? "Loading your jobs…"
                        : filter !== "all"
                          ? "No matching jobs"
                          : "Your first job starts here"}
                    </h3>
                    <p>
                      {filter !== "all"
                        ? "Try another search or filter."
                        : `Give ${PRODUCT_NAME} a goal, or explore a sample in Workspace setup.`}
                    </p>
                    {loaded && !jobs.length && (
                      <button className="btn primary" onClick={() => go("new")}>
                        Create a job
                      </button>
                    )}
                  </div>
                )}
              </div>
              <div className="workspace-caption">
                <Icon name="check" />
                External actions remain subject to their approval gates.
              </div>
            </>
          )}
          {route.area === "detail" &&
            (!job ? (
              <div className="empty-state">
                <h1 ref={first} tabIndex={-1}>
                  {loaded ? "Job not available" : "Loading job…"}
                </h1>
                <p>This job may not exist or may no longer be accessible.</p>
                <button className="btn" onClick={() => go("jobs")}>
                  Back to jobs
                </button>
              </div>
            ) : (
              <>
                <div className="document-heading">
                  <div className="document-meta">
                    <span>{kind(job)}</span>
                    <span>Plan</span>
                  </div>
                  <div className="document-title-row">
                    <h1 ref={first} tabIndex={-1}>{jobTitle(job)}</h1>
                    <button type="button" className="btn small assistant-action" onClick={explainIt}>
                      Explain it to me<Icon name="arrow" />
                    </button>
                  </div>
                </div>
                <div className="document-nav">
                  <nav aria-label="Job views">
                    {(
                      [
                        ["summary", "Overview", "jobs"],
                        ["dag", "Workflow", "connect"],
                        ["citations", "Evidence", "file"],
                        ["hitl", "Decisions", "inbox"],
                      ] as [Tab, string, string][]
                    ).map(([id, label, icon]) => (
                      <button
                        key={id}
                        aria-current={route.tab === id ? "page" : undefined}
                        onClick={() => selectTab(id)}
                      >
                        <Icon name={icon} />
                        {label}
                        {id === "hitl" && open > 0 && (
                          <span className="nav-count">{open}</span>
                        )}
                      </button>
                    ))}
                  </nav>
                  <details ref={more} className="more-menu">
                    <summary aria-label="More job views">···</summary>
                    <div>
                      {extra.map(([id, label]) => (
                        <button key={id} onClick={() => selectTab(id)}>
                          {label}
                        </button>
                      ))}
                    </div>
                  </details>
                </div>
                {data.error && (
                  <div className="banner banner-err" role="alert">
                    Job data is unavailable. Actions are disabled until it can
                    be refreshed.
                    <button className="btn small" onClick={data.refresh}>
                      Retry
                    </button>
                  </div>
                )}
                {data.warnings.length > 0 && (
                  <div className="banner banner-stale" role="status">
                    Some supporting information is unavailable.
                  </div>
                )}
                <div className="job-view" key={jobId}>
                  {route.tab === "summary" && (
                    <>
                      <AgentStatus
                        job={job}
                        data={data}
                        onReview={() => selectTab("hitl")}
                      />
                      <Overview job={job} data={data} offline={offline} />
                      {job.job_type === "procure_package" && (
                        <WorkMilestones data={data} />
                      )}
                      <WorkResult
                        job={job}
                        onHistory={() => selectTab("audit")}
                      />
                      <WorkActivity
                        data={data}
                        jobId={job.job_id}
                        onAll={() => selectTab("timeline")}
                      />
                      <p className="freshness">
                        {data.updatedAt
                          ? `Data refreshed ${workspaceTime(data.updatedAt)}`
                          : "Waiting for job data"}{" "}
                        ·{" "}
                        {data.live
                          ? "Receiving updates"
                          : "Stream reconnecting; showing last received data"}
                      </p>
                    </>
                  )}
                  {route.tab === "dag" && (
                    <DagPanel
                      jobId={jobId!}
                      dag={data.dag}
                      onOpenCitation={openCitation}
                    />
                  )}
                  {route.tab === "citations" && (
                    <>
                      <UploadEvidence
                        key={jobId}
                        jobId={jobId!}
                        onUploaded={changed}
                      />
                      <JobFiles jobId={jobId!} version={data.updatedAt} />
                      <CitationsPanel
                        jobId={jobId!}
                        dag={data.dag}
                        citations={data.citations}
                        selected={citation}
                        onSelect={setCitation}
                      />
                    </>
                  )}
                  {route.tab === "hitl" && (
                    <HitlPanel
                      selectedRequest={route.request}
                      citations={data.citations}
                      jobId={jobId!}
                      job={job}
                      data={data}
                      tickets={data.tickets}
                      onChanged={changed}
                      offline={offline}
                      staleAward={staleAward}
                    />
                  )}
                  {route.tab === "ledger" && (
                    <LedgerPanel ledger={data.ledger} events={data.events} />
                  )}
                  {route.tab === "economics" && (
                    <EconomicsPanel
                      jobId={jobId!}
                      jobEconomics={data.economics}
                    />
                  )}
                  {route.tab === "plan" && (
                    <Panel title="Execution plan">
                      <PlanReviewView jobId={jobId!} />
                    </Panel>
                  )}
                  {route.tab === "timeline" && <TimelinePanel jobId={jobId!} />}
                  {route.tab === "search" && (
                    <EvidenceSearchPanel
                      jobId={jobId!}
                      citations={data.citations}
                      onOpen={openCitation}
                    />
                  )}
                  {route.tab === "audit" && <CompletionPanel jobId={jobId!} />}
                </div>
              </>
            ))}
          {route.area === "actions" && (
            <>
              <div className="page-heading">
                <div>
                  <h1 ref={first} tabIndex={-1}>
                    Review inbox
                  </h1>
                </div>
                {route.job && <button type="button" className="btn small assistant-action" onClick={explainIt}>
                  Explain it to me<Icon name="arrow" />
                </button>}
              </div>
              <ManagerInbox
                jobs={jobs}
                selectedRef={route.request}
                onSelect={(item) =>
                  go("actions", item.job_id, "summary", item.ref)
                }
                onOpenJob={(id, workflow) =>
                  id
                    ? go("detail", id, workflow ? "dag" : "summary")
                    : go("jobs")
                }
                onJobsChanged={loadJobs}
              />
              {jobs.some((j) => j.status === "SUCCEEDED") && (
                <section
                  className="attention-completed"
                  aria-labelledby="finished-jobs"
                >
                  <h2 id="finished-jobs">Recently finished</h2>
                  <ul className="attention-list">
                    {jobs
                      .filter((j) => j.status === "SUCCEEDED")
                      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
                      .slice(0, 3)
                      .map((j) => (
                        <li key={j.job_id}>
                          <span className="attention-icon">
                            <Icon name="check" />
                          </span>
                          <div>
                            <h3>{jobTitle(j)}</h3>
                            <p>{workspaceTime(j.updated_at)}</p>
                          </div>
                          <button
                            className="btn"
                            onClick={() => openJob(j.job_id)}
                          >
                            View job
                            <Icon name="arrow" />
                          </button>
                        </li>
                      ))}
                  </ul>
                </section>
              )}
            </>
          )}
          {route.area === "connections" && (
            <>
              <div className="page-heading">
                <div>
                  <h1 ref={first} tabIndex={-1}>
                    Connections
                  </h1>
                </div>
              </div>
              <ConnectionsPanel />
            </>
          )}
          {route.area === "new" && (
            <>
              <div className="page-heading">
                <div>
                  <div className="overline">Delegate work</div>
                  <h1 ref={first} tabIndex={-1}>
                    Start with an outcome
                  </h1>
                  <p>
                    Describe the work. {PRODUCT_NAME} will report whether it can plan it.
                  </p>
                </div>
              </div>
              <Composer
                onCreated={(id) => {
                  go("detail", id, "hitl");
                  loadJobs();
                }}
                project={project}
              />
            </>
          )}
          {route.area === "setup" && (
            <>
              <div className="page-heading">
                <h1 ref={first} tabIndex={-1}>
                  Workspace setup
                </h1>
              </div>
              <Onboarding
                onJobCreated={openJob}
                project={project}
                setProject={setProject}
              />
            </>
          )}
        </main>
      </div>
      <div className="workspace-floats">
        <ActivityDock
          jobs={jobs}
          refreshRevision={workspaceRevision}
          onOpenJob={openJob}
          onOpenInbox={() => go("actions")}
          onOpenRequest={(item) =>
            item.kind === "failed_step"
              ? go("detail", item.job_id, "dag")
              : go("actions", item.job_id, "summary", item.ref)
          }
        />
        <div className="workspace-source"><DemoControls onActed={changed} /></div>
      </div>
      <dialog
        ref={palette}
        className="command-palette"
        aria-label="Search jobs and navigate"
      >
        <div className="command-input">
          <Icon name="search" />
          <input
            autoFocus
            aria-label="Search commands"
            placeholder="Find a job or go to…"
            value={command}
            onChange={(e) => setCommand(e.target.value)}
          />
          <button
            className="btn ghost small"
            onClick={() => palette.current?.close()}
          >
            Esc
          </button>
        </div>
        <div className="command-results">
          {(
            [
              ["jobs", "All jobs"],
              ["actions", "Inbox"],
              ["connections", "Connections"],
              ["new", "Create a job"],
              ["setup", "Workspace setup"],
            ] as [Area, string][]
          )
            .filter(([, name]) =>
              name.toLowerCase().includes(command.toLowerCase()),
            )
            .map(([id, name]) => (
              <button key={id} onClick={() => go(id)}>
                <Icon name={id === "new" ? "plus" : "jobs"} />
                {name}
                <Icon name="arrow" />
              </button>
            ))}
          {jobs
            .filter((j) =>
              jobTitle(j).toLowerCase().includes(command.toLowerCase()),
            )
            .map((j) => (
              <button key={j.job_id} onClick={() => openJob(j.job_id)}>
                <Icon name="file" />
                {jobTitle(j)}
                <span className="muted">Job</span>
              </button>
            ))}
        </div>
      </dialog>
    </div>
  );
}
