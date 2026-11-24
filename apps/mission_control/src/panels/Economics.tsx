import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api";
import { humanNodeType } from "../summary";
import type { Economics, EconomicsReport } from "../types";
import { Panel, TechnicalDetails, usd } from "../ui";

const AXIS = { stroke: "#9696a0", fontSize: 11 } as const;
const tip = {
  contentStyle: { background: "#141414", border: "1px solid rgba(255,255,255,.14)", borderRadius: 10, color: "#ececee" },
  cursor: { fill: "rgba(255,255,255,.04)" },
};

export function EconomicsPanel({ jobId, jobEconomics }: { jobId: string; jobEconomics: Economics | null }) {
  const [scope, setScope] = useState<"job" | "all">("job");
  const [all, setAll] = useState<Economics | null>(null);
  const [report, setReport] = useState<EconomicsReport | null>(null);
  useEffect(() => { api.report().then(setReport).catch(() => setReport({ present: false })); }, []);
  useEffect(() => { if (scope === "all") api.economics().then((r) => setAll(r.economics)).catch(() => setAll(null)); }, [scope, jobEconomics]);

  const econ = scope === "job" ? jobEconomics : all;
  const verdict = report?.present ? report.report?.verdict : undefined;
  const measured = verdict === "MEASURED";

  const latency = useMemo(
    () => Object.entries(econ?.latency_ms_by_node_type ?? {}).map(([type, s]) => ({
      type,
      label: humanNodeType(type),
      p50: s.p50,
      p95: s.p95,
      n: s.n,
    })),
    [econ],
  );
  const tokens = useMemo(
    () => Object.entries(econ?.tokens_by_model ?? {}).map(([model, m]) => ({
      model,
      input: m.input_tokens,
      output: m.output_tokens,
      cache: m.cache_read_tokens,
      usd: m.cost_usd,
    })),
    [econ],
  );
  const runs = useMemo(
    () => (econ?.cost_per_run.runs ?? []).map((r) => ({
      run: r.job_id.slice(-6),
      amberd: r.amberd_cost_usd,
      specialist: r.specialist_cost_usd,
      total: r.total_cost_usd,
    })),
    [econ],
  );

  const deterministicOnly = (runs.length === 0 || runs.every((r) => r.total === 0)) && tokens.length === 0;

  return (
    <Panel
      title="Economics"
      aside={
        <>
          <span className={measured ? "pill st-SUCCEEDED" : "pill st-STALE"} title={report?.report?.verdict_reasons?.join("\n")}>
            {measured ? "MEASURED" : "ESTIMATE"}
          </span>
          <div className="seg" role="group" aria-label="Scope">
            <button type="button" className={`btn small${scope === "job" ? " on" : ""}`} onClick={() => setScope("job")}>This job</button>
            <button type="button" className={`btn small${scope === "all" ? " on" : ""}`} onClick={() => setScope("all")}>All jobs</button>
          </div>
        </>
      }
    >
      <div className="note">
        {report === null
          ? "Checking benchmark report status…"
          : !report.present
            ? "Figures below come live from recorded execution spans. No production T-17 benchmark report is present, so all cost figures are marked ESTIMATE."
            : (
              <>
                T-17 benchmark report <span className="mono">{report.run_dir}</span>: verdict <b>{verdict}</b>
                {report.report?.provider ? ` · provider ${report.report.provider}` : ""}
                {report.report?.mode ? ` · ${report.report.mode}` : ""}.
                {!measured && <> Figures remain marked ESTIMATE. {report.report?.verdict_reasons?.[0] ?? ""}</>}
                {report.report?.non_production_warning && <div className="warn">{report.report.non_production_warning}</div>}
              </>
            )}
      </div>

      {!econ ? (
        <p className="muted">Loading telemetry…</p>
      ) : (
        <div className="charts">
          <div className="stat-row">
            <div className="stat"><span>Mean cost per run</span><b className="num">{usd(econ.cost_per_run.mean_usd, 4)}</b></div>
            <div className="stat"><span>Total LLM spend</span><b className="num">{usd(econ.cost_per_run.total_usd, 4)}</b></div>
            <div className="stat"><span>Runs tracked</span><b className="num">{econ.cost_per_run.runs.length}</b></div>
            <div className="stat"><span>Telemetry spans</span><b className="num">{econ.span_count}</b></div>
          </div>

          {deterministicOnly ? (
            <div className="note wide" style={{ gridColumn: "1 / -1", marginBottom: 0 }}>
              <strong>Deterministic replay run ($0.00 LLM spend)</strong>
              <p className="muted small-text" style={{ margin: "4px 0 0" }}>
                No priced model tokens were spent in this run across {econ.span_count} recorded spans. Cost and token breakdown charts populate automatically on live LLM runs.
              </p>
            </div>
          ) : (
            <>
              <figure>
                <figcaption>Spend per run (engine + specialists)</figcaption>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={runs}>
                    <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                    <XAxis dataKey="run" {...AXIS} />
                    <YAxis {...AXIS} tickFormatter={(v: number) => `$${v}`} />
                    <Tooltip {...tip} />
                    <Legend />
                    <Bar dataKey="amberd" stackId="a" fill="#7fd1e8" name="Engine LLM" />
                    <Bar dataKey="specialist" stackId="a" fill="#d7b46a" name="Specialists" />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
              <figure>
                <figcaption>Tokens by model</figcaption>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={tokens}>
                    <CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false} />
                    <XAxis dataKey="model" {...AXIS} />
                    <YAxis {...AXIS} />
                    <Tooltip {...tip} />
                    <Legend />
                    <Bar dataKey="input" stackId="t" fill="#7fd1e8" name="Input" />
                    <Bar dataKey="output" stackId="t" fill="#8fd19e" name="Output" />
                    <Bar dataKey="cache" stackId="t" fill="#b9b9c4" name="Cache read" />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </>
          )}

          <figure className="wide">
            <figcaption>Step latency (p50 vs p95, milliseconds)</figcaption>
            {latency.length === 0 ? (
              <p className="empty">No completed step attempts yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(180, latency.length * 36)}>
                <BarChart data={latency} layout="vertical" margin={{ left: 32 }}>
                  <CartesianGrid stroke="rgba(255,255,255,.07)" horizontal={false} />
                  <XAxis type="number" {...AXIS} />
                  <YAxis type="category" dataKey="label" width={150} {...AXIS} />
                  <Tooltip {...tip} />
                  <Legend />
                  <Bar dataKey="p50" fill="#7fd1e8" name="p50 (ms)" />
                  <Bar dataKey="p95" fill="#d7b46a" name="p95 (ms)" />
                </BarChart>
              </ResponsiveContainer>
            )}
            <table className="grid">
              <thead>
                <tr>
                  <th>Step kind</th>
                  <th className="r">Runs</th>
                  <th className="r">p50 ms</th>
                  <th className="r">p95 ms</th>
                </tr>
              </thead>
              <tbody>
                {latency.map((l) => (
                  <tr key={l.type}>
                    <td>
                      <div>{l.label}</div>
                      <div className="mono muted small-text">{l.type}</div>
                    </td>
                    <td className="r num">{l.n}</td>
                    <td className="r num">{l.p50}</td>
                    <td className="r num">{l.p95}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TechnicalDetails summary="Percentile methodology">
              <p className="mono small-text" style={{ margin: 0 }}>{econ.percentile_method}</p>
            </TechnicalDetails>
          </figure>
        </div>
      )}
      <span hidden>{jobId}</span>
    </Panel>
  );
}
