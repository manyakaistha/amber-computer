import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_DISCLAIMER, Json } from "../ui";
import { demo } from "../api";
import type { DemoStatus } from "../api";

/** Talks to the demo-control service (issue #16). Renders nothing while GET /demo/status is unreachable. */
export function DemoControls({ onActed }: { onActed: () => void }) {
  const [status, setStatus] = useState<DemoStatus | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [last, setLast] = useState<{
    action: string;
    ok: boolean;
    body: unknown;
  } | null>(null);

  const poll = useCallback(() => {
    void demo.status().then(setStatus);
  }, []);
  useEffect(() => {
    poll();
    const t = window.setInterval(poll, 4000);
    return () => window.clearInterval(t);
  }, [poll]);

  if (status === null) return null;
  const act = async (action: "inject-rev-b" | "crash" | "resume") => {
    setBusy(action);
    try {
      const result = await demo.act(action);
      setLast({ action, ...result });
    } catch (error) {
      setLast({ action, ok: false, body: String(error) });
    } finally {
      setBusy(null);
      poll();
      onActed();
    }
  };
  return (
    <div className="demo">
      <button
        type="button"
        className="demo-source"
        aria-haspopup="dialog"
        title="Sandbox demo controls"
        onClick={() => dialog.current?.showModal()}
      >
        <span className="demo-source-dot" aria-hidden="true" />
        Sandbox demo
      </button>
      <dialog
        ref={dialog}
        className="demo-pop glass-surface"
        aria-label="Demo controls"
      >
        <header className="row demo-head">
          <h2>Demo controls</h2>
          <button
            autoFocus
            className="btn small"
            onClick={() => dialog.current?.close()}
          >
            Close
          </button>
        </header>
        <p className="muted">{DEMO_DISCLAIMER}</p>
        <div className="row wrap">
          <button
            className="btn primary"
            disabled={busy !== null || status.rev_b_injected === true}
            onClick={() => {
              void act("inject-rev-b");
              dialog.current?.close();
            }}
          >
            Add Revision B
          </button>
          <button
            className="btn danger"
            disabled={busy !== null}
            onClick={() => void act("crash")}
          >
            Simulate crash
          </button>
          <button
            className="btn"
            disabled={busy !== null}
            onClick={() => void act("resume")}
          >
            Resume
          </button>
        </div>
        {last && (
          <p role="status" className={last.ok ? "ok" : "error"}>
            {last.ok ? "Demo action accepted." : "Demo action failed."}
          </p>
        )}
        <details className="inspect">
          <summary>Details</summary>
          <Json value={{ status, last }} collapsed />
        </details>
      </dialog>
    </div>
  );
}
