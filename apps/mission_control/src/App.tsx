import { useCallback, useEffect, useMemo, useState } from "react";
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
import { CompletionPanel, EvidenceSearchPanel, TimelinePanel } from "./panels/JobExtras";
import { Onboarding } from "./panels/Onboarding";
import type { Citation, Job } from "./types";
import { humanize, Panel } from "./ui";
import { useJob } from "./useJob";

type Tab = "dag" | "citations" | "hitl" | "economics" | "ledger" | "plan" | "timeline" | "search" | "audit";
type Section = "jobs" | "workspace";
type WsTab = "actions" | "onboarding" | "new" | "connections";

const TITLES: Record<string, string> = { procure_package: "Procurement", chase_late_submittals: "Chase late submittals" };

function jobLabels(jobs: Job[]): Map<string, string> {
  const seen = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const j of jobs) {
    const kind = j.job_type ?? "job";
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    const num = kind === "procure_package" ? 1 : kind === "chase_late_submittals" ? 2 : null;
    labels.set(j.job_id, `${num ? `Job #${num}` : "Job"} · ${TITLES[kind] ?? humanize(kind)}${n > 1 ? ` (${n})` : ""}`);
  }
  return labels;
}

export function App() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("dag");
  const [section, setSection] = useState<Section>("jobs");
  const [wsTab, setWsTab] = useState<WsTab>("actions");
  const [waiting, setWaiting] = useState(0);
  const [project, setProject] = useState("");  // sent as X-Amber-Project on create/connect (tenant-scoped amberd)
  const [citation, setCitation] = useState<Citation | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const loadJobs = useCallback(() => {
    api.jobs().then((j) => { setJobs(j); setListError(null); setJobId((cur) => cur ?? j[0]?.job_id ?? null); })
      .catch((e: Error) => setListError(e.message));
  }, []);
  useEffect(() => {
    loadJobs();
    const t = window.setInterval(loadJobs, 6000);
    return () => window.clearInterval(t);
  }, [loadJobs]);

  const data = useJob(jobId, loadJobs);
  const labels = useMemo(() => jobLabels(jobs), [jobs]);
  const job = jobs.find((j) => j.job_id === jobId) ?? null;
  const open = data.tickets.filter((t) => t.status === "OPEN").length;
  const offline = Boolean(listError || data.error || (data.dag && !data.live));
  const staleAward = data.dag?.nodes.some((node) => node.node_type === "procurement.award_approval" && node.status === "STALE");

  const openCitation = (c: Citation) => { setCitation(c); setTab("citations"); };
  const changed = () => { data.refresh(); loadJobs(); };
  const tabs: [Tab, string, number | null][] = [
    ["dag", "Workflow", null], ["citations", "Evidence", null], ["hitl", "Decisions", open || null],
    ["ledger", "Ledger", null], ["economics", "Economics", null],
    ["plan", "Plan", null], ["timeline", "Timeline", null], ["search", "Search evidence", null], ["audit", "Audit", null],
  ];
  const wsTabs: [WsTab, string][] = [["actions", "Next actions"], ["onboarding", "Onboarding"], ["new", "New job"], ["connections", "Connections"]];
  const openJob = (id: string) => { setJobId(id); setCitation(null); setTab("dag"); setSection("jobs"); loadJobs(); };

  return (
    <div className="black-glass app">
      <header className="appbar">
        <div className="brand"><span className="brand-mark" aria-hidden />Amber <span className="muted">Mission Control</span></div>
        <label className="field inline job-switch">
          <span className="sr">Job</span>
          <select className="glass-field" value={jobId ?? ""} onChange={(e) => { setJobId(e.target.value); setCitation(null); setTab("dag"); }} aria-label="Job switcher">
            {jobs.length === 0 && <option value="">No jobs</option>}
            {jobs.map((j) => <option key={j.job_id} value={j.job_id}>{labels.get(j.job_id)}</option>)}
          </select>
        </label>
        <nav className="glass-capsule" aria-label="Sections">
          <button className={`tab${section === "jobs" ? " on" : ""}`} aria-pressed={section === "jobs"} onClick={() => setSection("jobs")}>Jobs</button>
          <button className={`tab${section === "workspace" ? " on" : ""}`} aria-pressed={section === "workspace"} onClick={() => setSection("workspace")}>Workspace{waiting ? <span className="badge amber">{waiting}</span> : null}</button>
        </nav>
        <div className="grow" />
        {offline && <span className="live off" role="status">Offline, reconnecting</span>}
        {data.live && <span className="live on">Live</span>}
        <DemoControls onActed={changed} />
      </header>
      <main className="work">
        {(listError || data.error) && <div className="banner banner-err" role="alert">
          <div>Amber is unavailable. Reconnecting automatically.
            <details><summary>Connection details</summary>{listError ?? data.error}</details>
          </div>
        </div>}
        {section === "workspace" ? (
          <div className="view">
            <nav className="tabs glass-capsule" aria-label="Workspace views">
              {wsTabs.map(([id, label]) => <button key={id} aria-pressed={wsTab === id} className={`tab${wsTab === id ? " on" : ""}`} onClick={() => setWsTab(id)}>{label}</button>)}
            </nav>
            {wsTab === "actions" && <NextActionsPanel onOpenJob={openJob} onCounts={setWaiting} />}
            {wsTab === "onboarding" && <Onboarding onJobCreated={openJob} project={project} setProject={setProject} />}
            {wsTab === "new" && <Composer onCreated={() => loadJobs()} project={project} />}
            {wsTab === "connections" && <ConnectionsPanel />}
          </div>
        ) : !jobId ? <p className="empty big">{listError ? "Jobs will appear when Amber reconnects." : "No jobs to show yet."}</p> : (
          <>
            {job && <Overview key={`summary-${jobId}`} job={job} data={data} offline={offline} onReview={() => {
              setTab("hitl");
              requestAnimationFrame(() => document.getElementById("review-heading")?.focus());
            }} />}
            <nav className="tabs glass-capsule" aria-label="Job views">
              {tabs.map(([id, label, badge]) => (
                <button key={id} aria-pressed={tab === id} className={`tab${tab === id ? " on" : ""}`} onClick={() => setTab(id)}>
                  {label}{badge ? <span className="badge">{badge}</span> : null}
                </button>
              ))}
            </nav>
            <div key={`view-${jobId}`} className="view">
              {tab === "dag" && <DagPanel jobId={jobId} dag={data.dag} onOpenCitation={openCitation} />}
              {tab === "citations" && <CitationsPanel jobId={jobId} citations={data.citations} selected={citation} onSelect={setCitation} />}
              {tab === "hitl" && <HitlPanel jobId={jobId} tickets={data.tickets} onChanged={changed} offline={offline} staleAward={Boolean(staleAward)} />}
              {tab === "economics" && <EconomicsPanel jobId={jobId} jobEconomics={data.economics} />}
              {tab === "ledger" && <LedgerPanel ledger={data.ledger} events={data.events} />}
              {tab === "plan" && <Panel title="Plan review"><PlanReviewView jobId={jobId} /></Panel>}
              {tab === "timeline" && <TimelinePanel jobId={jobId} />}
              {tab === "search" && <EvidenceSearchPanel jobId={jobId} citations={data.citations} onOpen={openCitation} />}
              {tab === "audit" && <CompletionPanel jobId={jobId} />}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
