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
import { ConnectionsPanel, NextActionsPanel } from "./panels/Inboxes";
import {
  CompletionPanel,
  EvidenceSearchPanel,
  TimelinePanel,
} from "./panels/JobExtras";
import { Onboarding } from "./panels/Onboarding";
import type { Citation, Job } from "./types";
import { humanize, Panel, StatusPill } from "./ui";
import { useJob } from "./useJob";
import { UploadEvidence } from "./panels/UploadEvidence";
import { AgentStatus } from "./shell/AgentStatus";
import { Icon } from "./shell/Icon";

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
type Area = "jobs" | "detail" | "actions" | "connections" | "new" | "setup";
const AREAS: Area[] = [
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
    area: AREAS.includes(area) ? area : ("actions" as Area),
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
const date = (s: string) =>
  new Date(s).toLocaleDateString(undefined, { month: "short", day: "numeric" });

export function App() {
  const [route, setRoute] = useState(readRoute);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [citation, setCitation] = useState<Citation | null>(null);
  const [project, setProject] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [mobile, setMobile] = useState(false);
  const [command, setCommand] = useState("");
  const palette = useRef<HTMLDialogElement>(null);
  const more = useRef<HTMLDetailsElement>(null);
  const first = useRef<HTMLHeadingElement>(null);
  const go = useCallback(
    (area: Area, job = route.job, tab: Tab = "summary", request: string | null = null) => {
      const next = { area, job, tab, request };
      const q = new URLSearchParams({ view: area });
      if (job && area === "detail") {
        q.set("job", job);
        q.set("tab", tab);
        if (request) q.set("request", request);
      }
      window.history.pushState(null, "", `${window.location.pathname}?${q}`);
      setRoute(next);
      setMobile(false);
      setCitation(null);
      if (more.current) more.current.open = false;
      if (palette.current?.open) palette.current.close();
      requestAnimationFrame(() => {
        if (tab === "hitl" && area === "detail") document.getElementById("review-heading")?.focus();
        else first.current?.focus();
      });
    },
    [route.job],
  );
  useEffect(() => {
    const pop = () => {
      setRoute(readRoute());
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
  const data = useJob(jobId, loadJobs);
  const job = jobs.find((j) => j.job_id === jobId);
  const pending = jobs.reduce((sum, j) => sum + j.open_hitl, 0);
  const open = data.tickets.filter(
    (t) => t.actionable && t.status === "OPEN",
  ).length;
  const offline = Boolean(listError || data.error || !data.live);
  const staleAward = Boolean(
    data.dag?.nodes.some(
      (n) =>
        n.node_type === "procurement.award_approval" && n.status === "STALE",
    ),
  );
  const changed = () => {
    data.refresh();
    loadJobs();
  };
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
    () =>
      jobs.filter(
        (j) =>
          `${jobTitle(j)} ${j.goal_text} ${kind(j)}`
            .toLowerCase()
            .includes(query.toLowerCase()) &&
          (filter === "all" ||
            (filter === "attention"
              ? j.open_hitl > 0
              : j.status === "SUCCEEDED")),
      ),
    [jobs, query, filter],
  );
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const closeNavigation = () => {
    setMobile(false);
    mobileToggle.current?.focus();
  };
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
      if (e.key === "Escape" && mobile && !palette.current?.open) closeNavigation();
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
  }, [showPalette, mobile]);
  const areaTitle = {
    jobs: "Jobs",
    detail: "Jobs",
    actions: "Needs your attention",
    connections: "Connections",
    new: "New job",
    setup: "Workspace setup",
  }[route.area];
  const extra: [Tab, string][] = [
    ["plan", "Execution plan"],
    ["timeline", "Activity timeline"],
    ["ledger", "Action history"],
    ["economics", "Costs & usage"],
    ["search", "Search evidence"],
    ["audit", "Completion & export"],
  ];
  return (
    <div className="workspace-app">
      <a className="skip" href="#workspace-main">
        Skip to content
      </a>
      <aside id="workspace-navigation" className={`sidebar${mobile ? " mobile-open" : ""}`}>
        <div className="workspace-brand">
          <span className="workspace-mark">a</span>
          <div>
            Amber<span>Operations workspace</span>
          </div>
          <button
            className="mobile-close btn ghost"
            onClick={closeNavigation}
            aria-label="Close navigation"
          >
            ×
          </button>
        </div>
        <button className="workspace-search" onClick={showPalette}>
          <Icon name="search" />
          Search anything<kbd>⌘ K</kbd>
        </button>
        <nav aria-label="Workspace" className="sidebar-nav">
          <p>Workspace</p>
          <button
            className={route.area === "actions" ? "selected" : ""}
            onClick={() => go("actions")}
          >
            <Icon name="inbox" />
            Attention{pending > 0 && <span className="nav-count">{pending}</span>}
          </button>
          <button
            className={
              ["jobs", "detail"].includes(route.area) ? "selected" : ""
            }
            onClick={() => go("jobs")}
          >
            <Icon name="jobs" />
            Jobs<span className="nav-count">{jobs.length}</span>
          </button>
          <button
            className={route.area === "connections" ? "selected" : ""}
            onClick={() => go("connections")}
          >
            <Icon name="connect" />
            Connections
          </button>
          <div className="sidebar-divider" />
          <p>Recent jobs</p>
          {jobs.slice(0, 5).map((j) => (
            <button
              key={j.job_id}
              className={`recent-job${route.area === "detail" && jobId === j.job_id ? " current" : ""}`}
              onClick={() => openJob(j.job_id)}
            >
              <span className={`tiny-dot st-${j.status}`} />
              <span>{jobTitle(j)}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button onClick={() => go("setup")}>
            <Icon name="settings" />
            Workspace setup
          </button>
          <div className="workspace-note">
            <span
              className={`connection-dot${data.live ? " connected" : ""}`}
            />
            <span>
              {data.live
                ? "Job stream connected"
                : listError
                  ? "Server unavailable"
                  : "Connecting to Amber"}
            </span>
          </div>
        </div>
      </aside>
      <div className="workspace-stage">
        <header className="workspace-bar">
          <button
            ref={mobileToggle}
            className="btn ghost mobile-toggle"
            aria-label="Open navigation"
            aria-expanded={mobile}
            aria-controls="workspace-navigation"
            onClick={() => setMobile(!mobile)}
          >
            <Icon name="menu" />
          </button>
          <button className="breadcrumb" onClick={() => go("jobs")}>
            <Icon name="jobs" />
            {areaTitle}
          </button>
          {route.area === "detail" && job && (
            <>
              <span className="crumb-separator">/</span>
              <span className="crumb-current">{kind(job)}</span>
            </>
          )}
          <div className="grow" />
          <DemoControls onActed={changed} />
          <button className="btn primary" onClick={() => go("new")}>
            <Icon name="plus" />
            New job
          </button>
        </header>
        <main
          id="workspace-main"
          className={`workspace-content${route.area === "detail" ? " detail-content" : ""}`}
        >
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
                  <div className="overline">Your workspace</div>
                  <h1 ref={first} tabIndex={-1}>
                    Jobs
                  </h1>
                  <p>Every moving part, in one place.</p>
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
                      className={filter === id ? "active" : ""}
                      onClick={() => setFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="list-search">
                  <Icon name="search" />
                  <input
                    aria-label="Search jobs"
                    placeholder="Search jobs…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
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
                        <small>
                          {kind(j)}
                          <span className="record-id">
                            {j.job_id.slice(-6)}
                          </span>
                        </small>
                      </span>
                    </span>
                    <StatusPill status={j.status} />
                    <span className={j.open_hitl ? "attention-text" : "muted"}>
                      {j.open_hitl
                        ? `${j.open_hitl} ${j.open_hitl === 1 ? "decision" : "decisions"} to review`
                        : "No decision waiting"}
                    </span>
                    <time dateTime={j.updated_at}>
                      {date(j.updated_at)}
                      <Icon name="chevron" />
                    </time>
                  </button>
                ))}
                {!filtered.length && (
                  <div className="empty-state">
                    <h3>
                      {!loaded
                        ? "Loading your jobs…"
                        : query || filter !== "all"
                          ? "No matching jobs"
                          : "Your first job starts here"}
                    </h3>
                    <p>
                      {query || filter !== "all"
                        ? "Try another search or filter."
                        : "Give Amber a goal, or explore a sample in Workspace setup."}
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
                    <span>Plan v{job.plan_version}</span>
                    <span className="mono">{job.job_id.slice(-6)}</span>
                  </div>
                  <h1 ref={first} tabIndex={-1}>
                    {jobTitle(job)}
                  </h1>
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
                    Some supporting data is unavailable:{" "}
                    {data.warnings.join(", ")}. Core job data remains visible.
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
                      <Overview
                        job={job}
                        data={data}
                        offline={offline}
                      />
                      <div className="summary-columns">
                        <section>
                          <h2>Recent activity</h2>
                          <ol className="activity-feed">
                            {data.events
                              .slice(-4)
                              .reverse()
                              .map((ev) => (
                                <li key={ev.seq}>
                                  <span className="activity-marker">
                                    <Icon
                                      name={
                                        ev.event_type.includes("FAILED")
                                          ? "clock"
                                          : "check"
                                      }
                                    />
                                  </span>
                                  <div>
                                    <span>{humanize(ev.event_type)}</span>
                                    <p>
                                      {ev.node_id
                                        ? humanize(ev.node_id)
                                        : "Job state updated"}
                                    </p>
                                  </div>
                                  <time>
                                    {new Date(ev.created_at).toLocaleTimeString(
                                      [],
                                      { hour: "2-digit", minute: "2-digit" },
                                    )}
                                  </time>
                                </li>
                              ))}
                          </ol>
                          {!data.events.length && (
                            <p className="muted">No activity received yet.</p>
                          )}
                          <button
                            className="text-button"
                            onClick={() => selectTab("timeline")}
                          >
                            View all activity <Icon name="arrow" />
                          </button>
                        </section>
                        <section className="evidence-preview">
                          <h2>
                            Source evidence <span>{data.citations.length}</span>
                          </h2>
                          <p>
                            Trace the recommendation back to the original
                            documents.
                          </p>
                          {data.citations.slice(0, 3).map((c) => (
                            <button
                              key={c.citation_id}
                              onClick={() => openCitation(c)}
                            >
                              <Icon name="file" />
                              <span>
                                {c.source_label ??
                                  c.artifact?.logical_name ??
                                  "Source document"}
                                <small>
                                  {c.artifact?.revision
                                    ? `Revision ${c.artifact.revision}`
                                    : c.anchor_type}
                                  {c.page != null ? ` · Page ${c.page}` : ""}
                                </small>
                              </span>
                              <Icon name="chevron" />
                            </button>
                          ))}
                          {!data.citations.length && (
                            <p className="muted">
                              Evidence will appear when source documents have
                              been processed.
                            </p>
                          )}
                        </section>
                      </div>
                      <p className="freshness">
                        {data.updatedAt
                          ? `Data refreshed ${new Date(data.updatedAt).toLocaleTimeString()}`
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
                      <CitationsPanel
                        jobId={jobId!}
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
                    Needs your attention
                  </h1>
                  <p>Start here to review Amber’s requests or see what is holding up a job.</p>
                </div>
                <button className="btn" onClick={() => go("jobs")}>Browse all jobs<Icon name="arrow" /></button>
              </div>
              <NextActionsPanel jobs={jobs} onOpen={(item) => {
                if (item.kind === "failed_step") go("detail", item.job_id, "dag");
                else go("detail", item.job_id, "hitl", item.ref);
              }} />
              {jobs.some(j => j.status === "SUCCEEDED") && (
                <section className="attention-completed" aria-labelledby="finished-jobs">
                  <h2 id="finished-jobs">Recently finished</h2>
                  <ul className="attention-list">
                    {jobs.filter(j => j.status === "SUCCEEDED")
                      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
                      .slice(0, 3).map(j => (
                        <li key={j.job_id}>
                          <span className="attention-icon"><Icon name="check" /></span>
                          <div><h3>{jobTitle(j)}</h3><p>{date(j.updated_at)}</p></div>
                          <button className="btn" onClick={() => openJob(j.job_id)}>View job<Icon name="arrow" /></button>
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
                  <div className="overline">Workspace</div>
                  <h1 ref={first} tabIndex={-1}>
                    Connections
                  </h1>
                  <p>Services, health, and messages that need a closer look.</p>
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
                    Describe the work. Amber will report whether it can plan it.
                  </p>
                </div>
              </div>
              <Composer onCreated={openJob} project={project} />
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
              ["actions", "Attention"],
              ["connections", "Connections"],
              ["new", "Create a job"],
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
