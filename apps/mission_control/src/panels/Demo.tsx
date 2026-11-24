import { Fragment, useCallback, useEffect, useState } from "react";
import { demo } from "../api";
import type { DemoStatus } from "../api";

/** Talks to the demo-control service (issue #16). Renders nothing while GET /demo/status is unreachable. */
export function DemoControls({ onActed }: { onActed: () => void }) {
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{ action: string; ok: boolean; body: unknown } | null>(null);

  const poll = useCallback(() => { void demo.status().then(setStatus); }, []);
  useEffect(() => {
    poll();
    const t = window.setInterval(poll, 4000);
    return () => window.clearInterval(t);
  }, [poll]);

  if (status === null) return null;
  const act = async (action: "inject-rev-b" | "crash" | "resume") => {
    setBusy(action);
    const r = await demo.act(action);
    setLast({ action, ...r });
    setBusy(null);
    poll();
    onActed();
  };
  return (
    <div className="demo">
      <button className="btn" aria-expanded={open} onClick={() => setOpen(!open)}>Demo controls</button>
      {open && (
        <div className="demo-pop glass-surface" role="dialog" aria-label="Demo controls">
          <div className="row wrap">
            <button className="btn primary" disabled={busy !== null} onClick={() => void act("inject-rev-b")}>Inject Rev B</button>
            <button className="btn danger" disabled={busy !== null} onClick={() => void act("crash")}>Simulate crash</button>
            <button className="btn" disabled={busy !== null} onClick={() => void act("resume")}>Resume</button>
          </div>
          <dl className="kv">{Object.entries(status).map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd className="mono">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd></Fragment>)}</dl>
          {last && <p className={last.ok ? "ok" : "error"}>{last.action}: {last.ok ? "accepted" : "failed"} {JSON.stringify(last.body)?.slice(0, 200)}</p>}
        </div>
      )}
    </div>
  );
}
