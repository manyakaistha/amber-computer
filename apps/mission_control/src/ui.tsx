import { useState } from "react";
import type { ReactNode } from "react";

export function StatusPill({ status }: { status: string }) {
  return <span className={`pill st-${status}`}>{status}</span>;
}

export function Json({ value, collapsed = false }: { value: unknown; collapsed?: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  const text = JSON.stringify(value, null, 2) ?? "null";
  return (
    <div className="json">
      <button className="btn ghost small" onClick={() => setOpen(!open)} aria-expanded={open}>{open ? "Hide JSON" : "Show JSON"}</button>
      {open && <pre className="mono">{text.length > 12000 ? `${text.slice(0, 12000)}\n… (${text.length - 12000} more characters)` : text}</pre>}
    </div>
  );
}

export function Panel({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="panel">
      <header className="panel-head"><h2>{title}</h2><div className="row">{aside}</div></header>
      <div className="panel-body">{children}</div>
    </section>
  );
}

export const usd = (v: number | null | undefined, digits = 4) => (v === null || v === undefined ? "-" : `$${v.toFixed(digits)}`);
export const shortTime = (iso: string) => iso.replace("T", " ").replace(/\.\d+Z$/, "Z").slice(5);
export const shortId = (id: string, n = 10) => (id.length > n + 4 ? `${id.slice(0, n)}…${id.slice(-4)}` : id);
