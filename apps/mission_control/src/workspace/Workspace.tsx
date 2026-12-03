// Amber workspace shell (issue #56): a narrow sidebar, hash routes, the command menu and global shortcuts. The job
// summary is the redesigned screen; every other view keeps its existing panel inside a labelled ".legacy" frame.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, demo, ws, type DemoStatus } from "../api";
import { CitationsPanel } from "../panels/Citations";
import { Composer, PlanReviewView } from "../panels/Composer";
import { DagPanel } from "../panels/Dag";
import { EconomicsPanel } from "../panels/Economics";
import { HitlPanel } from "../panels/Hitl";
import { ConnectionsPanel, NextActionsPanel } from "../panels/Inboxes";
import { CompletionPanel, EvidenceSearchPanel, TimelinePanel } from "../panels/JobExtras";
import { LedgerPanel } from "../panels/Ledger";
import { Onboarding } from "../panels/Onboarding";
import { jobStatus, relativeTime, sortJobs } from "../shell/jobs";
import { useHashRoute, type JobView, type Page } from "../shell/route";
import type { Citation, Job } from "../types";
import { Panel } from "../ui";
import { useJob } from "../useJob";
import type { WorkspaceProjects } from "../workspaceTypes";
import { CommandMenu, type Command } from "./CommandMenu";
import { jobKeys, staleAward } from "./derive";
import { Icon } from "./icons";
import { JobScreen } from "./JobScreen";
import { MenuButton, type MenuItem } from "./Menu";
import { Modal } from "./Modal";
import { SHORTCUTS, useShortcuts } from "./shortcuts";

const VIEW_LABEL: Record<JobView, string> = {
  summary: "Summary", workflow: "Workflow graph", evidence: "Evidence and verified reports", search: "Search evidence",
  decisions: "Decisions and instructions", plan: "Plan", timeline: "Timeline", history: "Ledger and event log",
  costs: "Costs", completion: "Completion and audit export",
};
const PAGE_LABEL: Record<Page, string> = {
  home: "Jobs", jobs: "Jobs", decisions: "Decisions", connections: "Connections", new: "New job", start: "Project setup", settings: "Settings",
};

export function Workspace() {
  const { route, pageHref, jobHref, go, setProject } = useHashRoute();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [demoStatus, setDemoStatus] = useState<DemoStatus | null>(null);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const project = route.project;

  const loadJobs = useCallback(() => {
    api.jobs().then((j) => { setJobs(j); setListError(null); }).catch((e: Error) => setListError(e.message)).finally(() => setLoadedOnce(true));
  }, []);
  useEffect(() => { loadJobs(); const t = window.setInterval(loadJobs, 6000); return () => window.clearInterval(t); }, [loadJobs]);
  const pollDemo = useCallback(() => { void demo.status().then(setDemoStatus); }, []);
  useEffect(() => { pollDemo(); const t = window.setInterval(pollDemo, 5000); return () => window.clearInterval(t); }, [pollDemo]);

  const ordered = useMemo(() => sortJobs(jobs), [jobs]);
  const keys = useMemo(() => jobKeys(jobs), [jobs]);
  const decisionsCount = jobs.reduce((n, j) => n + (j.open_hitl || 0), 0);
  const currentJobId = route.kind === "job" ? route.jobId : null;
  const index = currentJobId ? ordered.findIndex((j) => j.job_id === currentJobId) : -1;
  const step = (d: number) => {
    if (index < 0 || !ordered.length) return;
    const next = ordered[(index + d + ordered.length) % ordered.length];
    go(jobHref(next.job_id, route.kind === "job" ? route.view : "summary"));
  };

  // Close the drawer on navigation, and move focus to the new page's heading.
  const routeKey = route.kind === "job" ? `${route.jobId}/${route.view}` : route.page;
  const firstRoute = useRef(true);
  useEffect(() => {
    setDrawer(false);
    if (firstRoute.current) { firstRoute.current = false; return; }
    requestAnimationFrame(() => document.querySelector<HTMLElement>("main h1")?.focus({ preventScroll: true }));
  }, [routeKey]);

  useShortcuts({
    palette: () => setPalette((v) => !v),
    help: () => setHelp(true),
    goDecisions: () => go(pageHref("decisions")),
    goJobs: () => go(pageHref("jobs")),
    nextJob: route.kind === "job" ? () => step(1) : undefined,
    prevJob: route.kind === "job" ? () => step(-1) : undefined,
  });

  const commands: Command[] = useMemo(() => {
    const list: Command[] = ordered.map((j) => ({
      id: `job-${j.job_id}`, group: "Jobs", label: `${keys.get(j.job_id)} ${j.goal_text}`, keywords: `${jobStatus(j).text} ${j.job_type ?? ""}`,
      run: () => go(jobHref(j.job_id)),
    }));
    list.push(
      { id: "go-decisions", group: "Go to", label: "Decisions", hint: "G D", keywords: "inbox next actions", run: () => go(pageHref("decisions")) },
      { id: "go-jobs", group: "Go to", label: "Jobs", hint: "G J", run: () => go(pageHref("jobs")) },
      { id: "go-connections", group: "Go to", label: "Connections", keywords: "mcp health integrations", run: () => go(pageHref("connections")) },
      { id: "go-new", group: "Go to", label: "New job", keywords: "create compose", run: () => go(pageHref("new")) },
      { id: "go-start", group: "Go to", label: "Project setup", keywords: "onboarding start", run: () => go(pageHref("start")) },
      { id: "go-settings", group: "Go to", label: "Settings", run: () => go(pageHref("settings")) },
    );
    if (currentJobId) {
      const key = keys.get(currentJobId) ?? "Job";
      (Object.keys(VIEW_LABEL) as JobView[]).forEach((v) => list.push({
        id: `view-${v}`, group: "This job", label: `${key}: ${VIEW_LABEL[v]}`, keywords: v, run: () => go(jobHref(currentJobId, v)),
      }));
      list.push({
        id: "act-review", group: "Actions", label: "Review the open decision", keywords: "approve reject award", run: () => {
          const show = () => { const h = document.getElementById("w-next-heading") ?? document.getElementById("w-sec-decision"); h?.scrollIntoView({ block: "start" }); h?.focus({ preventScroll: true }); };
          if (route.kind === "job" && route.view === "summary") show(); else { go(jobHref(currentJobId)); window.setTimeout(show, 300); }
        },
      });
    }
    list.push(
      { id: "act-shortcuts", group: "Actions", label: "Show keyboard shortcuts", hint: "?", run: () => setHelp(true) },
      { id: "act-copy", group: "Actions", label: "Copy link to this page", keywords: "url share", run: () => { void navigator.clipboard?.writeText(window.location.href).catch(() => {}); } },
    );
    if (demoStatus) list.push({ id: "act-demo", group: "Actions", label: "Open demo controls", keywords: "rev b crash resume sample", run: () => setDemoOpen(true) });
    return list;
  }, [ordered, keys, currentJobId, route, go, jobHref, pageHref, demoStatus]);

  const shell = { openDrawer: () => setDrawer(true), demoStatus, listError, loadedOnce };
  const sidebar = (
    <Sidebar route={route} jobs={ordered} keys={keys} decisions={decisionsCount} pageHref={pageHref} jobHref={jobHref}
      project={project} setProject={setProject} onPalette={() => { setDrawer(false); setPalette(true); }}
      onHelp={() => { setDrawer(false); setHelp(true); }} onDemo={demoStatus ? () => { setDrawer(false); setDemoOpen(true); } : null} />
  );

  let content: ReactNode;
  if (route.kind === "job") {
    const job = jobs.find((j) => j.job_id === route.jobId) ?? null;
    const header = (
      <PageHeader shell={shell} crumbs={<>
        <a className="w-crumb" href={pageHref("jobs")}>Jobs</a><Icon name="right" size={12} />
        {route.view !== "summary" && <><a className="w-crumb" href={jobHref(route.jobId)}><span className="w-crumb-key">{keys.get(route.jobId) ?? "Job"}</span></a><Icon name="right" size={12} /></>}
        <span className="w-crumb-current">
          {route.view === "summary" ? <><span className="w-crumb-key">{keys.get(route.jobId) ?? "Job"}</span> <span className="w-crumb-title">{job?.goal_text ?? ""}</span></> : VIEW_LABEL[route.view]}
        </span>
      </>} actions={<>
        <MenuButton label="Job views and actions" items={jobMenu(route.jobId, route.view, jobHref, go)} />
        <span className="w-grow" />
        {index >= 0 && (
          <div className="w-stepper" role="group" aria-label="Step through jobs">
            <span className="w-num w-muted">{index + 1} / {ordered.length}</span>
            <button type="button" className="w-iconbtn" aria-label="Previous job" title="Previous job (K)" onClick={() => step(-1)}><Icon name="up" /></button>
            <button type="button" className="w-iconbtn" aria-label="Next job" title="Next job (J)" onClick={() => step(1)}><Icon name="down" /></button>
          </div>
        )}
      </>} />
    );
    content = <>{header}{!job ? <JobMissing loadedOnce={loadedOnce} listError={listError} jobsHref={pageHref("jobs")} /> : route.view === "summary"
      ? <div className="w-scroll"><JobScreen key={job.job_id} job={job} onJobsChanged={loadJobs} viewHref={(v) => jobHref(job.job_id, v as JobView)} /></div>
      : <LegacyJobView job={job} view={route.view} onJobsChanged={loadJobs} />}</>;
  } else {
    const page = route.page;
    const header = <PageHeader shell={shell} crumbs={<span className="w-crumb-current">{PAGE_LABEL[page]}</span>} actions={
      (page === "jobs" || page === "home") ? <><span className="w-grow" /><a className="w-btn" href={pageHref("new")}><Icon name="plus" /> New job</a></> : <span className="w-grow" />} />;
    const openJob = (id: string) => { loadJobs(); go(jobHref(id)); };
    content = <>{header}<div className="w-scroll">{
      page === "jobs" || page === "home" ? <JobsPage jobs={ordered} keys={keys} jobHref={jobHref} loadedOnce={loadedOnce} listError={listError} />
        : page === "decisions" ? <Legacy title="Decisions"><NextActionsPanel onOpenJob={openJob} /></Legacy>
        : page === "connections" ? <Legacy title="Connections"><ConnectionsPanel /></Legacy>
        : page === "new" ? <Legacy title="New job"><Composer onCreated={openJob} project={project} /></Legacy>
        : page === "start" ? <Legacy title="Project setup"><Onboarding onJobCreated={openJob} project={project} setProject={setProject} /></Legacy>
        : <SettingsPage project={project} setProject={setProject} startHref={pageHref("start")} />
    }</div></>;
  }

  return (
    <div className="w-app">
      <aside className="w-sidebar" aria-label="Workspace">{sidebar}</aside>
      <Modal open={drawer} onClose={() => setDrawer(false)} label="Navigation" className="w-drawer">
        <div className="w-drawer-inner">
          <div className="w-drawer-top"><button type="button" className="w-iconbtn" aria-label="Close menu" onClick={() => setDrawer(false)}><Icon name="close" /></button></div>
          {sidebar}
        </div>
      </Modal>
      <main className="w-main">{content}</main>
      <CommandMenu open={palette} onClose={() => setPalette(false)} commands={commands} />
      <Modal open={help} onClose={() => setHelp(false)} label="Keyboard shortcuts">
        <div className="w-dialog-body">
          <h2 className="w-dialog-title">Keyboard shortcuts</h2>
          <dl className="w-shortcuts">
            {SHORTCUTS.map(([k, d]) => <div key={d}><dt>{k.map((x) => <kbd key={x} className="w-kbd">{x}</kbd>)}</dt><dd>{d}</dd></div>)}
          </dl>
          <p className="w-muted">Letter shortcuts are ignored while you type in a field.</p>
          <div className="w-actions w-dialog-actions"><button type="button" className="w-btn" onClick={() => setHelp(false)}>Close</button></div>
        </div>
      </Modal>
      {demoStatus && <DemoDialog open={demoOpen} onClose={() => setDemoOpen(false)} status={demoStatus} onActed={() => { pollDemo(); loadJobs(); }} />}
    </div>
  );
}

function jobMenu(jobId: string, view: JobView, jobHref: (id: string, v?: JobView) => string, go: (h: string) => void): MenuItem[] {
  const to = (v: JobView) => () => go(jobHref(jobId, v));
  const items: MenuItem[] = [
    { id: "summary", group: "Views", label: "Summary", onSelect: to("summary") },
    { id: "plan", group: "Views", label: "Plan", onSelect: to("plan") },
    { id: "timeline", group: "Views", label: "Timeline", onSelect: to("timeline") },
    { id: "costs", group: "Views", label: "Costs", onSelect: to("costs") },
    { id: "decisions", group: "Views", label: "Decisions and instructions", onSelect: to("decisions") },
    { id: "evidence", group: "Views", label: "Evidence and verified reports", onSelect: to("evidence") },
    { id: "search", group: "Views", label: "Search evidence", onSelect: to("search") },
    { id: "completion", group: "Export", label: "Audit export", onSelect: to("completion") },
    { id: "workflow", group: "Technical details", label: "Workflow graph", onSelect: to("workflow") },
    { id: "history", group: "Technical details", label: "Ledger and event log", onSelect: to("history") },
    { id: "reconcile", group: "Technical details", label: "Reconcile with ERP", disabled: true, note: "Not connected yet", tip: "Waiting on backend endpoint; tracked in #54" },
  ];
  return items.filter((i) => i.id !== view);
}

// ---- chrome ---------------------------------------------------------------------------------------------------

interface Shell { openDrawer: () => void; demoStatus: DemoStatus | null; listError: string | null; loadedOnce: boolean }

function PageHeader({ shell, crumbs, actions }: { shell: Shell; crumbs: ReactNode; actions?: ReactNode }) {
  const live = shell.demoStatus;
  return (
    <header className="w-header">
      <button type="button" className="w-btn w-menu-btn" onClick={shell.openDrawer} aria-label="Menu"><Icon name="menu" /> Menu</button>
      <nav className="w-crumbs" aria-label="Breadcrumb">{crumbs}</nav>
      {actions}
      {shell.listError && <span className="w-status w-tone-attention" role="status">Reconnecting</span>}
      {live && <span className="w-sample" title={`Deterministic replay (${String(live.phase ?? "demo")}); providers are mocked${live.live_llm ? "" : ", no live model"}.`}>
        Sample data · {live.live_llm ? "live model" : "mock providers"}</span>}
    </header>
  );
}

function Sidebar({ route, jobs, keys, decisions, pageHref, jobHref, project, setProject, onPalette, onHelp, onDemo }: {
  route: ReturnType<typeof useHashRoute>["route"]; jobs: Job[]; keys: Map<string, string>; decisions: number;
  pageHref: (p: Page) => string; jobHref: (id: string, v?: JobView) => string; project: string; setProject: (p: string) => void;
  onPalette: () => void; onHelp: () => void; onDemo: (() => void) | null;
}) {
  const [projects, setProjects] = useState<WorkspaceProjects["projects"]>([]);
  useEffect(() => { ws.projects().then((p) => setProjects(p.projects)).catch(() => setProjects([])); }, []);
  const at = (p: Page) => route.kind === "page" && (route.page === p || (p === "jobs" && route.page === "home"));
  const projectName = projects.find((p) => p.project_id === project)?.name ?? (project || "All projects");
  const projectItems: MenuItem[] = [
    { id: "p-none", group: "Project for new jobs and connections", label: `${project ? "" : "✓ "}No project`, onSelect: () => setProject("") },
    ...projects.map((p) => ({ id: `p-${p.project_id}`, group: "Project for new jobs and connections", label: `${p.project_id === project ? "✓ " : ""}${p.name}`, onSelect: () => setProject(p.project_id) })),
    { id: "p-filter", group: "Filter", label: "Show only this project's jobs", disabled: true, note: "Not connected yet", tip: "Waiting on backend endpoint; tracked in #54" },
    { id: "p-setup", group: "Setup", label: "Set up a project…", onSelect: () => { window.location.hash = pageHref("start"); } },
  ];
  return (
    <div className="w-side">
      <div className="w-side-top">
        <MenuButton label="Switch project" items={projectItems} className="w-switcher">
          <span className="w-logo" aria-hidden="true">A</span>
          <span className="w-switcher-text"><span className="w-switcher-name">Amber</span><span className="w-switcher-project">{projectName}</span></span>
          <Icon name="chevron" size={14} />
        </MenuButton>
        <a className="w-iconbtn" href={pageHref("new")} aria-label="New job" title="New job"><Icon name="plus" /></a>
      </div>
      <button type="button" className="w-side-search" onClick={onPalette}>
        <Icon name="search" /><span>Search or jump to</span><kbd className="w-kbd">Ctrl K</kbd>
      </button>
      <nav className="w-nav" aria-label="Main">
        <a className="w-nav-row" href={pageHref("decisions")} aria-current={at("decisions") ? "page" : undefined}>
          <Icon name="inbox" /><span>Decisions</span>{decisions > 0 && <span className="w-nav-count w-num" aria-label={`${decisions} waiting`}>{decisions}</span>}
        </a>
        <a className="w-nav-row" href={pageHref("jobs")} aria-current={at("jobs") ? "page" : undefined}><Icon name="jobs" /><span>Jobs</span></a>
        <a className="w-nav-row" href={pageHref("connections")} aria-current={at("connections") ? "page" : undefined}><Icon name="plug" /><span>Connections</span></a>
      </nav>
      {jobs.length > 0 && (
        <nav className="w-nav" aria-label="Jobs">
          <div className="w-nav-heading">Jobs</div>
          {jobs.map((j) => (
            <a key={j.job_id} className="w-nav-row w-nav-job" href={jobHref(j.job_id)}
              aria-current={route.kind === "job" && route.jobId === j.job_id ? "page" : undefined} title={j.goal_text}>
              <span className="w-nav-key w-num">{keys.get(j.job_id)}</span><span className="w-nav-text">{j.goal_text}</span>
              {j.open_hitl > 0 && <span className="w-nav-dot" aria-label="Needs a decision" />}
            </a>
          ))}
        </nav>
      )}
      <div className="w-grow" />
      <nav className="w-nav w-nav-lower" aria-label="More">
        <a className="w-nav-row" href={pageHref("settings")} aria-current={at("settings") ? "page" : undefined}><Icon name="gear" /><span>Settings</span></a>
        <button type="button" className="w-nav-row" onClick={onHelp}><Icon name="help" /><span>Help and shortcuts</span></button>
        {onDemo && <button type="button" className="w-nav-row" onClick={onDemo}><Icon name="flask" /><span>Demo controls</span></button>}
      </nav>
    </div>
  );
}

// ---- pages ----------------------------------------------------------------------------------------------------

function JobsPage({ jobs, keys, jobHref, loadedOnce, listError }: { jobs: Job[]; keys: Map<string, string>; jobHref: (id: string) => string; loadedOnce: boolean; listError: string | null }) {
  return (
    <div className="w-page">
      <h1 className="w-title w-title-page" tabIndex={-1}>Jobs</h1>
      {!loadedOnce ? <p className="w-muted">Loading jobs…</p> : listError && !jobs.length ? (
        <p className="w-error-line" role="alert">Amber is unreachable. Jobs will appear when it reconnects.</p>
      ) : jobs.length === 0 ? <p className="w-empty">No jobs yet.</p> : (
        <ul className="w-rows w-joblist">
          {jobs.map((j) => (
            <li key={j.job_id}>
              <a className="w-row w-jobrow" href={jobHref(j.job_id)}>
                <span className="w-nav-key w-num">{keys.get(j.job_id)}</span>
                <span className="w-row-main">{j.goal_text}</span>
                <span className={j.open_hitl > 0 ? "w-tone-attention" : "w-muted"}>{jobStatus(j).text}</span>
                <span className="w-muted w-num">{relativeTime(j.updated_at)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      <p className="w-unavailable">Filtering jobs by project: <span title="Waiting on backend endpoint; tracked in #54">Not connected yet</span></p>
    </div>
  );
}

function SettingsPage({ project, setProject, startHref }: { project: string; setProject: (p: string) => void; startHref: string }) {
  const [projects, setProjects] = useState<WorkspaceProjects | null>(null);
  useEffect(() => { ws.projects().then(setProjects).catch(() => setProjects(null)); }, []);
  return (
    <div className="w-page">
      <h1 className="w-title w-title-page" tabIndex={-1}>Settings</h1>
      <dl className="w-props">
        <div className="w-prop"><dt>Project</dt><dd>
          <select className="w-input" value={project} onChange={(e) => setProject(e.target.value)} aria-label="Project for new jobs and connections">
            <option value="">No project</option>
            {(projects?.projects ?? []).map((p) => <option key={p.project_id} value={p.project_id}>{p.name}</option>)}
          </select>
          <span className="w-sub w-block">Sent with new jobs and connections. <a className="w-link" href={startHref}>Project setup</a></span>
        </dd></div>
        <div className="w-prop"><dt>Upload documents</dt><dd className="w-muted" title="Waiting on backend endpoint; tracked in #54">Not connected yet</dd></div>
        <div className="w-prop"><dt>Filter by project</dt><dd className="w-muted" title="Waiting on backend endpoint; tracked in #54">Not connected yet</dd></div>
        <div className="w-prop"><dt>Reconcile with ERP</dt><dd className="w-muted" title="Waiting on backend endpoint; tracked in #54">Not connected yet</dd></div>
      </dl>
    </div>
  );
}

function JobMissing({ loadedOnce, listError, jobsHref }: { loadedOnce: boolean; listError: string | null; jobsHref: string }) {
  return (
    <div className="w-page">
      {!loadedOnce ? <p className="w-muted" role="status">Loading job…</p> : listError
        ? <p className="w-error-line" role="alert">Amber is unreachable, so this job cannot be shown. Reconnecting automatically.</p>
        : <><h1 className="w-title w-title-page" tabIndex={-1}>Job not found</h1><p><a className="w-link" href={jobsHref}>Back to Jobs</a></p></>}
    </div>
  );
}

/** A not-yet-redesigned view, kept working inside its original styling and labelled as such. */
function Legacy({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="w-page w-page-wide">
      <h1 className="w-title w-title-page" tabIndex={-1}>{title}</h1>
      <p className="w-legacy-note">This view has not been redesigned yet. It works as before.</p>
      <div className="legacy w-legacy">{children}</div>
    </div>
  );
}

function LegacyJobView({ job, view, onJobsChanged }: { job: Job; view: JobView; onJobsChanged: () => void }) {
  const data = useJob(job.job_id, onJobsChanged);
  const [citation, setCitation] = useState<Citation | null>(null);
  const offline = Boolean(data.error || (data.dag && !data.live));
  const changed = () => { data.refresh(); onJobsChanged(); };
  const openCitation = (c: Citation) => { setCitation(c); window.location.hash = window.location.hash.replace(/\/[a-z]+(\?|$)/, "/evidence$1"); };
  const id = job.job_id;
  return (
    <div className="w-scroll">
      <Legacy title={VIEW_LABEL[view]}>
        {view === "workflow" && <DagPanel jobId={id} dag={data.dag} onOpenCitation={openCitation} />}
        {view === "evidence" && <CitationsPanel jobId={id} citations={data.citations} selected={citation} onSelect={setCitation} />}
        {view === "search" && <EvidenceSearchPanel jobId={id} citations={data.citations} onOpen={openCitation} />}
        {view === "decisions" && <HitlPanel jobId={id} tickets={data.tickets} onChanged={changed} offline={offline} staleAward={staleAward(data.dag)} />}
        {view === "plan" && <Panel title="Plan review"><PlanReviewView jobId={id} /></Panel>}
        {view === "timeline" && <TimelinePanel jobId={id} />}
        {view === "history" && <LedgerPanel ledger={data.ledger} events={data.events} />}
        {view === "costs" && <EconomicsPanel jobId={id} jobEconomics={data.economics} />}
        {view === "completion" && <CompletionPanel jobId={id} />}
      </Legacy>
    </div>
  );
}

// ---- demo -----------------------------------------------------------------------------------------------------

function DemoDialog({ open, onClose, status, onActed }: { open: boolean; onClose: () => void; status: DemoStatus; onActed: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{ action: string; ok: boolean } | null>(null);
  const act = async (action: "inject-rev-b" | "crash" | "resume") => {
    setBusy(action);
    try { const r = await demo.act(action); setLast({ action, ok: r.ok }); } finally { setBusy(null); onActed(); }
  };
  return (
    <Modal open={open} onClose={onClose} label="Demo controls">
      <div className="w-dialog-body">
        <h2 className="w-dialog-title">Demo controls</h2>
        <p className="w-muted">Deterministic replay with mock providers. These change the sample run, not a real project.</p>
        <dl className="w-props w-props-compact">
          <div className="w-prop"><dt>Phase</dt><dd>{String(status.phase ?? "unknown")}</dd></div>
          <div className="w-prop"><dt>Rev B</dt><dd>{status.rev_b_injected ? "Added" : "Not added"}</dd></div>
          <div className="w-prop"><dt>Model</dt><dd>{status.live_llm ? "Live" : "Mock provider"}</dd></div>
        </dl>
        <div className="w-actions">
          <button type="button" className="w-btn" disabled={busy !== null || status.rev_b_injected === true} onClick={() => void act("inject-rev-b")}>Add Rev B</button>
          <button type="button" className="w-btn" disabled={busy !== null} onClick={() => void act("crash")}>Simulate crash</button>
          <button type="button" className="w-btn" disabled={busy !== null} onClick={() => void act("resume")}>Resume</button>
        </div>
        {last && <p role="status" className={last.ok ? "w-tone-ok" : "w-tone-bad"}>{last.ok ? `Demo action “${last.action}” accepted.` : `Demo action “${last.action}” failed.`}</p>}
        <div className="w-actions w-dialog-actions"><button type="button" className="w-btn" onClick={onClose}>Close</button></div>
      </div>
    </Modal>
  );
}
