import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { CitationsPanel } from "./panels/Citations";
import { DagPanel } from "./panels/Dag";
import { DemoControls } from "./panels/Demo";
import { EconomicsPanel } from "./panels/Economics";
import { HitlPanel } from "./panels/Hitl";
import { LedgerPanel } from "./panels/Ledger";
import type { Citation, Job } from "./types";
import { StatusPill, usd } from "./ui";
import { useJob } from "./useJob";

type Tab = "dag" | "citations" | "hitl" | "economics" | "ledger";

const TITLES: Record<string, string> = { procure_package: "Procurement", chase_late_submittals: "Chase late submittals" };

function jobLabels(jobs: Job[]): Map<string, string> {
  const seen = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const j of jobs) {
    const kind = j.job_type ?? "job";
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    const num = kind === "procure_package" ? 1 : kind === "chase_late_submittals" ? 2 : null;
    labels.set(j.job_id, `${num ? `Job #${num}` : "Job"} · ${TITLES[kind] ?? kind}${n > 1 ? ` (${n})` : ""}`);
  }
  return labels;
}

export function App() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("dag");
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
  const stale = data.dag?.nodes.filter((n) => n.status === "STALE").length ?? 0;

  const openCitation = (c: Citation) => { setCitation(c); setTab("citations"); };
  const changed = () => { data.refresh(); loadJobs(); };
  const tabs: [Tab, string, number | null][] = [
    ["dag", "Live DAG", stale || null], ["citations", "Citations", data.citations.length || null], ["hitl", "HITL inbox", open || null],
    ["economics", "Economics", null], ["ledger", "Ledger & timeline", null],
  ];

  return (
    <div className="black-glass app">
      <header className="appbar">
        <div className="brand"><span className="brand-mark" aria-hidden />Amber <span className="muted">Mission Control</span></div>
        <label className="field inline job-switch">
          <span className="sr">Job</span>
          <select className="glass-field" value={jobId ?? ""} onChange={(e) => { setJobId(e.target.value); setCitation(null); }} aria-label="Job switcher">
            {jobs.length === 0 && <option value="">No jobs</option>}
            {jobs.map((j) => <option key={j.job_id} value={j.job_id}>{labels.get(j.job_id)} · {j.status} · {j.job_id.slice(-6)}</option>)}
          </select>
        </label>
        {job && (
          <div className="jobline">
            <StatusPill status={job.status} />
            <span className="num muted">plan v{job.plan_version} · seq {data.dag?.last_event_seq ?? job.last_event_seq} · {usd(job.spent_usd, 4)} / {usd(job.max_usd, 2)}</span>
          </div>
        )}
        <div className="grow" />
        <span className={`live ${data.live ? "on" : ""}`} title={data.live ? "SSE stream connected" : "SSE stream disconnected; retrying"}>{data.live ? "Live" : "Offline"}</span>
        <DemoControls onActed={changed} />
      </header>
      <nav className="tabs glass-capsule" role="tablist" aria-label="Panels">
        {tabs.map(([id, label, badge]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab${tab === id ? " on" : ""}`} onClick={() => setTab(id)}>
            {label}{badge ? <span className={`badge${id === "dag" ? " amber" : ""}`}>{badge}</span> : null}
          </button>
        ))}
      </nav>
      {(listError || data.error) && <div className="banner banner-err" role="alert">amberd unreachable or refused the request: {listError ?? data.error}. Check VITE_AMBERD_URL and VITE_AMBER_TOKEN.</div>}
      <main className="work">
        {!jobId ? <p className="empty big">No jobs yet. Seed one with <span className="mono">scripts/seed_alpha.py</span> or create it from an MCP client.</p> : (
          <>
            {tab === "dag" && <DagPanel jobId={jobId} dag={data.dag} onOpenCitation={openCitation} />}
            {tab === "citations" && <CitationsPanel jobId={jobId} citations={data.citations} selected={citation} onSelect={setCitation} />}
            {tab === "hitl" && <HitlPanel jobId={jobId} tickets={data.tickets} onChanged={changed} />}
            {tab === "economics" && <EconomicsPanel jobId={jobId} jobEconomics={data.economics} />}
            {tab === "ledger" && <LedgerPanel ledger={data.ledger} events={data.events} />}
          </>
        )}
      </main>
    </div>
  );
}
