import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "./api";
import { CitationsPanel } from "./panels/Citations";
import type { ReportKind } from "./panels/Citations";
import { DagPanel } from "./panels/Dag";
import { DemoControls } from "./panels/Demo";
import { EconomicsPanel } from "./panels/Economics";
import { HitlPanel } from "./panels/Hitl";
import { LedgerPanel } from "./panels/Ledger";
import {
  analyzeReplan,
  buildExecutiveSummary,
  formatDateShort,
  formatUsdWhole,
} from "./summary";
import type { Citation, Job } from "./types";
import { StatusPill, usd } from "./ui";
import { useJob } from "./useJob";

type Tab = "overview" | "citations" | "approvals" | "ledger" | "economics";

const TITLES: Record<string, string> = {
  procure_package: "Procurement",
  chase_late_submittals: "Chase late submittals",
};

function jobLabels(jobs: Job[]): Map<string, string> {
  const seen = new Map<string, number>();
  const labels = new Map<string, string>();
  for (const j of jobs) {
    const kind = j.job_type ?? "job";
    const n = (seen.get(kind) ?? 0) + 1;
    seen.set(kind, n);
    const num = kind === "procure_package" ? 1 : kind === "chase_late_submittals" ? 2 : null;
    const pkg = typeof j.goal_spec?.package_id === "string" ? ` · ${j.goal_spec.package_id}` : "";
    labels.set(
      j.job_id,
      `${num ? `Job #${num}` : "Job"} · ${TITLES[kind] ?? kind}${pkg}${n > 1 ? ` (${n})` : ""}`,
    );
  }
  return labels;
}

export function App() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobId, setJobId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [citation, setCitation] = useState<Citation | null>(null);
  const [reportKind, setReportKind] = useState<ReportKind>("");
  const [highlightRerun, setHighlightRerun] = useState(false);
  const [actingAs, setActingAs] = useState("mission-control");
  const [listError, setListError] = useState<string | null>(null);

  const loadJobs = useCallback(() => {
    api.jobs()
      .then((j) => {
        setJobs(j);
        setListError(null);
        setJobId((cur) => cur ?? j[0]?.job_id ?? null);
      })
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

  const reachable = !listError && !data.error;
  const replan = useMemo(
    () => analyzeReplan(data.dag, data.events, data.tickets, data.nodeDetails),
    [data.dag, data.events, data.tickets, data.nodeDetails],
  );
  const summary = useMemo(
    () => buildExecutiveSummary(job, data.dag, data.tickets, data.ledger, data.nodeDetails, data.live, reachable),
    [job, data.dag, data.tickets, data.ledger, data.nodeDetails, data.live, reachable],
  );

  useEffect(() => {
    setHighlightRerun(false);
    setReportKind("");
  }, [jobId]);

  const openCitation = (c: Citation) => {
    setReportKind("");
    setCitation(c);
    setTab("citations");
  };

  const changed = () => {
    data.refresh();
    loadJobs();
  };

  const tabs: [Tab, string, number | null, "amber" | "violet" | null][] = [
    ["overview", "Overview", stale || null, stale ? "amber" : null],
    ["citations", "Citations", data.citations.length || null, null],
    ["approvals", "Approvals", open || null, open ? "violet" : null],
    ["ledger", "Ledger", data.ledger.length || null, null],
    ["economics", "Economics", null, null],
  ];

  const handlePrimaryCta = () => {
    if (!summary) return;
    if (summary.openTicket) {
      setTab("approvals");
    } else if (summary.kind === "procurement") {
      setReportKind("award_packet");
      setCitation(null);
      setTab("citations");
    } else if (summary.kind === "submittals") {
      setTab("ledger");
    }
  };

  return (
    <div className="black-glass app">
      <header className="appbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden />
          Amber <span className="muted">Mission Control</span>
        </div>

        <label className="field inline job-switch">
          <span className="sr">Job</span>
          <select
            className="glass-field"
            value={jobId ?? ""}
            onChange={(e) => {
              setJobId(e.target.value);
              setCitation(null);
            }}
            aria-label="Job switcher"
          >
            {jobs.length === 0 && <option value="">No jobs</option>}
            {jobs.map((j) => (
              <option key={j.job_id} value={j.job_id}>
                {labels.get(j.job_id)}
              </option>
            ))}
          </select>
        </label>

        <div className="appbar-tabs">
          <nav className="tabs glass-capsule" role="tablist" aria-label="Workspace views">
            {tabs.map(([id, label, badge, tone]) => (
              <button
                type="button"
                key={id}
                role="tab"
                aria-selected={tab === id}
                className={`tab${tab === id ? " on" : ""}`}
                onClick={() => setTab(id)}
              >
                {label}
                {badge ? <span className={`badge${tone ? ` ${tone}` : ""}`}>{badge}</span> : null}
              </button>
            ))}
          </nav>
        </div>

        <div className="appbar-right">
          {job && (
            <span className="meta-chip num muted" title={`Event sequence ${data.dag?.last_event_seq ?? job.last_event_seq}`}>
              v{job.plan_version} · {usd(job.spent_usd, 2)} / {usd(job.max_usd, 0)}
            </span>
          )}
          <span
            className={`live ${data.live ? "on" : ""}`}
            title={data.live ? "Live event stream connected" : "Event stream disconnected; retrying"}
          >
            {data.live ? "Live" : "Offline"}
          </span>
          <DemoControls onActed={changed} />
        </div>
      </header>

      {(listError || data.error) && (
        <div className="banner banner-err" role="alert">
          Engine offline or unreachable ({listError ?? data.error}). Check <span className="mono">VITE_AMBERD_URL</span> and{" "}
          <span className="mono">VITE_AMBER_TOKEN</span>, or click Resume in Demo controls.
        </div>
      )}

      {job && summary && (
        <section className="exec-strip glass-surface" aria-label="Job summary">
          <div className="exec-main">
            <div className="exec-identity">
              <div className="exec-title-row">
                <StatusPill status={summary.statusStyle} label={summary.statusLabel} />
                <h1 className="exec-title">{summary.title}</h1>
              </div>
              {summary.metadataChips.length > 0 && (
                <div className="exec-meta num">
                  {summary.metadataChips.join(" · ")}
                </div>
              )}
            </div>

            <div className="exec-kpis">
              {summary.kind === "procurement" ? (
                <>
                  <div className="kpi">
                    <span className="kpi-label">Recommended</span>
                    <strong className="kpi-val">
                      {summary.recommendation?.recommended_vendor
                        ? `${summary.recommendation.recommended_vendor}${summary.recommendation.recommended_rev ? ` Rev ${summary.recommendation.recommended_rev}` : ""}`
                        : "Evaluating"}
                    </strong>
                    <span className="kpi-sub">
                      {summary.recommendation?.recommended_vendor
                        ? summary.vendors.get(summary.recommendation.recommended_vendor) ?? "Eligible lowest total"
                        : `${summary.nodeProgress.done}/${summary.nodeProgress.total} steps`}
                    </span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-label">Leveled total</span>
                    <strong className="kpi-val num">
                      {summary.recommendation?.recommended_total_usd !== null && summary.recommendation?.recommended_total_usd !== undefined
                        ? formatUsdWhole(summary.recommendation.recommended_total_usd)
                        : "-"}
                    </strong>
                    <span className="kpi-sub num">
                      {summary.recommendation?.pct_of_budget_cap
                        ? `${(summary.recommendation.pct_of_budget_cap * 100).toFixed(1)}% of cap`
                        : "Leveled price"}
                    </span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-label">{summary.poDraft?.po_number ? "Purchase order" : "Schedule (P80)"}</span>
                    <strong className="kpi-val num">
                      {summary.poDraft?.po_number
                        ? summary.poDraft.po_number
                        : summary.recommendedSchedule?.schedule
                          ? formatDateShort(summary.recommendedSchedule.schedule.dates.P80)
                          : "-"}
                    </strong>
                    <span className="kpi-sub num">
                      {summary.poDraft?.po_number
                        ? `ERP ${summary.poDraft.status ?? "DRAFT"}`
                        : summary.recommendedSchedule?.schedule
                          ? `${summary.recommendedSchedule.schedule.float_at_p80_days >= 0 ? `+${summary.recommendedSchedule.schedule.float_at_p80_days}d` : `${summary.recommendedSchedule.schedule.float_at_p80_days}d`} vs need date`
                          : `${summary.nodeProgress.done}/${summary.nodeProgress.total} done`}
                    </span>
                  </div>
                </>
              ) : summary.kind === "submittals" ? (
                <>
                  <div className="kpi">
                    <span className="kpi-label">Overdue submittals</span>
                    <strong className="kpi-val num">{summary.submittals?.late_count ?? summary.submittalLate?.late_count ?? "-"}</strong>
                    <span className="kpi-sub">Past due cutoff</span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-label">Parties grouped</span>
                    <strong className="kpi-val num">{summary.submittalLate?.groups.length ?? summary.submittals?.parties.length ?? "-"}</strong>
                    <span className="kpi-sub">Ball-in-court</span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-label">Follow-up emails</span>
                    <strong className="kpi-val num">{summary.emailsSentCount} sent</strong>
                    <span className="kpi-sub">0 duplicates</span>
                  </div>
                </>
              ) : (
                <div className="kpi">
                  <span className="kpi-label">Progress</span>
                  <strong className="kpi-val num">{summary.nodeProgress.done} / {summary.nodeProgress.total}</strong>
                  <span className="kpi-sub">steps done</span>
                </div>
              )}
            </div>

            <div className="exec-cta">
              {summary.openTicket ? (
                <button type="button" className="btn primary" onClick={handlePrimaryCta}>
                  Review &amp; approve
                </button>
              ) : summary.kind === "procurement" && summary.recommendation?.recommended_vendor ? (
                <button type="button" className="btn" onClick={handlePrimaryCta}>
                  Inspect award packet
                </button>
              ) : summary.kind === "submittals" ? (
                <button type="button" className="btn" onClick={handlePrimaryCta}>
                  View sent emails
                </button>
              ) : null}
            </div>
          </div>

          {replan && (
            <div className="exec-delta" role="status">
              <div className="exec-delta-text">
                <span className="delta-badge">Update</span>
                <span>
                  <strong>{replan.triggerLabel}</strong>
                  {replan.awardFlipped && replan.prevVendor && replan.nextVendor && (
                    <>
                      {" · "}Award flipped:{" "}
                      <span className="num">
                        {replan.prevVendor} Rev {replan.prevRev} ({formatUsdWhole(replan.prevTotal)})
                      </span>
                      {" to "}
                      <strong className="num">
                        {replan.nextVendor} Rev {replan.nextRev} ({formatUsdWhole(replan.nextTotal)})
                      </strong>
                      {replan.savingsUsd && replan.savingsUsd > 0 ? `, saving ${formatUsdWhole(replan.savingsUsd)}` : ""}
                    </>
                  )}
                  {" · "}
                  <span className="num">
                    {replan.rerunCount} steps re-run, {replan.cachedCount} cached
                  </span>
                  {replan.supersededTicket && " · Prior approval safely invalidated"}
                </span>
              </div>
              <div className="exec-delta-actions">
                <button
                  type="button"
                  className={`btn small${highlightRerun && tab === "overview" ? " on" : ""}`}
                  onClick={() => {
                    if (tab !== "overview") {
                      setTab("overview");
                      setHighlightRerun(true);
                    } else {
                      setHighlightRerun((v) => !v);
                    }
                  }}
                >
                  {highlightRerun && tab === "overview" ? "Show all steps" : `Highlight ${replan.rerunCount} re-run steps`}
                </button>
                {replan.supersededTicket && (
                  <button type="button" className="btn small" onClick={() => setTab("approvals")}>
                    Test stale guard
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      <main className="work">
        {!jobId ? (
          <p className="empty big">
            No jobs yet. Seed one with <span className="mono">scripts/seed_alpha.py</span> or create it from an MCP client.
          </p>
        ) : (
          <>
            {tab === "overview" && (
              <DagPanel
                jobId={jobId}
                job={job}
                dag={data.dag}
                tickets={data.tickets}
                ledger={data.ledger}
                events={data.events}
                citations={data.citations}
                nodeDetails={data.nodeDetails}
                replan={replan}
                highlightRerun={highlightRerun}
                onToggleHighlightRerun={() => setHighlightRerun((v) => !v)}
                actingAs={actingAs}
                onActingAsChange={setActingAs}
                onChanged={changed}
                onOpenCitation={openCitation}
                onOpenTab={(nextTab) => setTab(nextTab)}
                live={data.live}
                reachable={reachable}
              />
            )}
            {tab === "citations" && (
              <CitationsPanel
                jobId={jobId}
                citations={data.citations}
                selected={citation}
                onSelect={setCitation}
                reportKind={reportKind}
                onReportKindChange={setReportKind}
                nodeDetails={data.nodeDetails}
              />
            )}
            {tab === "approvals" && (
              <HitlPanel
                jobId={jobId}
                tickets={data.tickets}
                nodeDetails={data.nodeDetails}
                actingAs={actingAs}
                onActingAsChange={setActingAs}
                onChanged={changed}
              />
            )}
            {tab === "ledger" && (
              <LedgerPanel
                ledger={data.ledger}
                events={data.events}
                nodeDetails={data.nodeDetails}
              />
            )}
            {tab === "economics" && <EconomicsPanel jobId={jobId} jobEconomics={data.economics} />}
          </>
        )}
      </main>
    </div>
  );
}
