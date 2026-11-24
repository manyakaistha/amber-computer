import { useState } from "react";
import type { ReactNode } from "react";
import type { NodeDetail, RecommendationOutput } from "./types";
import { buildVendorRows, formatDateShort, formatUsdWhole } from "./summary";

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return <span className={`pill st-${status}`}>{label ?? status}</span>;
}

export function Json({ value, collapsed = false }: { value: unknown; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  const text = JSON.stringify(value, null, 2) ?? "null";
  return (
    <div className="json">
      <button type="button" className="btn ghost small" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "Hide raw JSON" : "Show raw JSON"}
      </button>
      {open && (
        <pre className="mono">
          {text.length > 12000 ? `${text.slice(0, 12000)}\n… (${text.length - 12000} more characters)` : text}
        </pre>
      )}
    </div>
  );
}

export function TechnicalDetails({
  summary = "Technical proof",
  children,
  defaultOpen = false,
}: {
  summary?: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details className="tech-details" open={defaultOpen}>
      <summary>{summary}</summary>
      <div className="tech-body">{children}</div>
    </details>
  );
}

export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header className="panel-head">
        <h2>{title}</h2>
        <div className="row wrap">{aside}</div>
      </header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export function VendorComparisonTable({
  recommendation,
  nodeDetails,
  vendors,
  compact = false,
}: {
  recommendation: RecommendationOutput | null;
  nodeDetails: Record<string, NodeDetail>;
  vendors: Map<string, string>;
  compact?: boolean;
}) {
  const rows = buildVendorRows(recommendation, nodeDetails, vendors);
  if (rows.length === 0) return null;

  return (
    <div className={`vendor-table-wrap${compact ? " compact" : ""}`}>
      <table className="grid vendor-table">
        <thead>
          <tr>
            <th>Vendor</th>
            <th className="r">Leveled total</th>
            <th>P80 delivery</th>
            <th>Decision</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.vendorId} className={r.recommended ? "row-rec" : ""}>
              <td>
                <div className="vendor-cell" title={r.vendorName}>
                  <span className="vendor-name">{compact ? r.shortVendorName : r.vendorName}</span>
                  {r.rev !== "-" && <span className="rev-tag num">Rev {r.rev}</span>}
                </div>
              </td>
              <td className="r num nowrap">{r.leveledTotal !== null ? formatUsdWhole(r.leveledTotal) : "-"}</td>
              <td className="num nowrap" title={r.p80Date ? formatDateShort(r.p80Date, true) : undefined}>
                {r.p80Date ? (
                  <span className={r.floatDays !== null && r.floatDays < 0 ? "warn" : ""}>
                    {formatDateShort(r.p80Date, !compact)}
                    {r.floatDays !== null && (
                      <span className="muted"> ({r.floatDays >= 0 ? `+${r.floatDays}d` : `${r.floatDays}d`})</span>
                    )}
                  </span>
                ) : (
                  <span className="muted">-</span>
                )}
              </td>
              <td>
                <span className={`verdict-text ${r.tone}`} title={r.statusText}>
                  {compact ? r.compactStatusText : r.statusText}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const usd = (v: number | null | undefined, digits = 4) => (v === null || v === undefined ? "-" : `$${v.toFixed(digits)}`);
export const shortTime = (iso: string) => iso.replace("T", " ").replace(/\.\d+Z$/, "Z").slice(5);
export const shortId = (id: string, n = 10) => (id.length > n + 4 ? `${id.slice(0, n)}…${id.slice(-4)}` : id);
