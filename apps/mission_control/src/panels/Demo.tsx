import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { demo } from "../api";
import type { DemoStatus } from "../api";
import { TechnicalDetails } from "../ui";

/** Talks to the demo-control service (issue #16). Renders nothing while GET /demo/status is unreachable. */
export function DemoControls({ onActed }: { onActed: () => void }) {
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{ action: string; ok: boolean; body: unknown } | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({ top: 56, left: 12, width: 340 });

  const btnRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const poll = useCallback(() => { void demo.status().then(setStatus); }, []);
  useEffect(() => {
    poll();
    const t = window.setInterval(poll, 4000);
    return () => window.clearInterval(t);
  }, [poll]);

  const reposition = useCallback(() => {
    const el = btnRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(378, vw - 24);
    const left = Math.max(12, Math.min(rect.right - width, vw - width - 12));
    const top = Math.max(8, Math.min(rect.bottom + 8, vh - 120));
    setPos({ top, left, width });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
    const onResize = () => reposition();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (popRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onDown);
    };
  }, [open, reposition]);

  if (status === null) return null;

  const act = async (action: "inject-rev-b" | "crash" | "resume") => {
    setBusy(action);
    const r = await demo.act(action);
    setLast({ action, ...r });
    setBusy(null);
    poll();
    onActed();
  };

  const amberdUp = status.amberd === "up";
  const revBInjected = Boolean(status.rev_b_injected);
  const crashes = typeof status.crashes === "number" ? status.crashes : 0;

  return (
    <div className="demo">
      <button
        ref={btnRef}
        type="button"
        className={`btn small${open ? " on" : ""}`}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Demo controls
      </button>
      {open && (
        <div
          ref={popRef}
          className="demo-pop glass-surface"
          role="dialog"
          aria-label="Demo controls"
          style={{ position: "fixed", top: pos.top, left: pos.left, width: pos.width, maxHeight: "calc(100vh - 24px)", overflow: "auto" }}
        >
          <div className="demo-pop-head">
            <strong>Live fault &amp; revision drill</strong>
            <button type="button" className="btn ghost small" onClick={() => setOpen(false)}>Close</button>
          </div>
          <div className="demo-actions">
            <button
              type="button"
              className="btn primary"
              disabled={busy !== null || !amberdUp}
              onClick={() => void act("inject-rev-b")}
            >
              {busy === "inject-rev-b" ? "Injecting…" : "Inject Rev B"}
            </button>
            <button
              type="button"
              className="btn danger"
              disabled={busy !== null || !amberdUp}
              onClick={() => void act("crash")}
            >
              {busy === "crash" ? "Stopping…" : "Simulate crash"}
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy !== null || amberdUp}
              onClick={() => void act("resume")}
            >
              {busy === "resume" ? "Starting…" : "Resume engine"}
            </button>
          </div>
          <dl className="kv compact">
            <dt>Engine</dt><dd className={amberdUp ? "ok" : "error"}>{amberdUp ? "Running" : "Stopped"}</dd>
            <dt>Phase</dt><dd>{String(status.phase ?? "-")}</dd>
            <dt>Rev B</dt><dd>{revBInjected ? "Delivered" : "Waiting"}</dd>
            <dt>Crashes</dt><dd className="num">{crashes}</dd>
            <dt>Mode</dt><dd>{status.live_llm ? "Live LLM" : "Deterministic replay"}</dd>
          </dl>
          {last && (
            <p className={`small-text ${last.ok ? "ok" : "error"}`} style={{ margin: 0 }}>
              {last.action}: {last.ok ? "accepted" : "failed"}
              {typeof last.body === "object" && last.body !== null && "error" in last.body
                ? ` (${String((last.body as { error?: unknown }).error)})`
                : ""}
            </p>
          )}
          <TechnicalDetails summary="Technical status & IDs">
            <dl className="kv compact">
              {Object.entries(status).map(([k, v]) => (
                <div className="kv-pair" key={k}>
                  <dt>{k}</dt>
                  <dd className="mono">{typeof v === "object" ? JSON.stringify(v) : String(v)}</dd>
                </div>
              ))}
            </dl>
            {last && <pre className="mono small-text">{JSON.stringify(last.body, null, 2)?.slice(0, 400)}</pre>}
          </TechnicalDetails>
        </div>
      )}
    </div>
  );
}
