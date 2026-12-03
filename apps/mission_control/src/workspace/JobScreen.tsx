// Live container for the job document: every fetch for job detail lives here (JobDocument stays presentational).
import { useCallback, useEffect, useState } from "react";
import { api, ws } from "../api";
import { CitationView } from "../panels/Citations";
import { useAsync } from "../resilience";
import type { RecommendOutput, ScheduleOutput } from "../truth/delivery";
import type { Citation, Dag, Job, Ticket } from "../types";
import { useJob } from "../useJob";
import { resolveTicket, type Decision } from "./decide";
import { Icon } from "./icons";
import { citationSource, citationWhere, JobDocument } from "./JobDocument";
import { Modal } from "./Modal";
import type { ReconcileProps } from "./Reconcile";
import type { ReconcileRequest, ReconciliationItem } from "../workspaceTypes";

/** Output of one SUCCEEDED node, refetched only when its output_ref changes (same guard as panels/Overview.tsx). */
function useNodeOutput<T>(jobId: string, dag: Dag | null, match: (n: Dag["nodes"][number]) => boolean): T | null {
  const node = dag?.nodes.find((n) => match(n) && n.status === "SUCCEEDED");
  const ref = node?.output_ref ?? null;
  const nodeId = node?.node_id ?? null;
  const [out, setOut] = useState<{ ref: string; value: T } | null>(null);
  useEffect(() => {
    if (!nodeId || !ref) return;
    let active = true;
    api.node(jobId, nodeId).then((d) => { if (active && d.node.output_ref === ref) setOut({ ref, value: d.output as T }); }).catch(() => {});
    return () => { active = false; };
  }, [jobId, nodeId, ref]);
  return out && out.ref === ref ? out.value : null;
}

export function JobScreen({ job, onJobsChanged, viewHref }: { job: Job; onJobsChanged: () => void; viewHref: (view: string) => string }) {
  const jobId = job.job_id;
  const data = useJob(jobId, onJobsChanged);
  const rec = useNodeOutput<RecommendOutput>(jobId, data.dag, (n) => n.node_type === "decide.recommend");
  const vendor = rec?.recommended_vendor ?? null;
  const schedule = useNodeOutput<ScheduleOutput>(jobId, data.dag, (n) => vendor !== null && n.node_id === `schedule_risk:${vendor}`);
  const directory = useNodeOutput<{ result?: { vendors?: { vendor_id: string; legal_name?: string }[] } }>(jobId, data.dag, (n) => n.node_id === "directory");
  const vendorNames = Object.fromEntries((directory?.result?.vendors ?? []).filter((v) => v.legal_name).map((v) => [v.vendor_id, v.legal_name!]));
  const openCount = data.tickets.filter((t) => t.status === "OPEN").length;
  const packets = useAsync(() => ws.packets(jobId), [jobId, data.tickets.length, openCount], 0);
  const offline = Boolean(data.error || (data.dag && !data.live));
  // "Add document" is offered only when amberd reports the attachments route as live (#54); main's amberd does not.
  const sources = useAsync(() => ws.sources(), [], 0);
  const attachLive = sources.data?.attachments === "live";
  // Per-request attribution (#56): only a verified principal is stamped by amberd. client_label, 404 (main's amberd), errors,
  // loading or a malformed body all keep the editable label input.
  const me = useAsync(() => ws.me(), [], 0);
  const verifiedActor = me.data?.attribution === "verified" && typeof me.data.actor === "string" && me.data.actor.trim() ? me.data.actor : null;

  // "Needs reconciliation" (#54 reconcile endpoint) only when amberd reports it live; otherwise nothing new is shown.
  const reconcileLive = sources.data?.reconcile_action === "live";
  const recon = useAsync(() => (reconcileLive ? ws.reconciliation() : Promise.resolve(null)), [reconcileLive], reconcileLive ? 8000 : 0);
  const reloadRecon = recon.reload;
  const reconRows = (recon.data?.items ?? []).filter((r) => r.job_id === jobId && r.status === "UNKNOWN_OUTCOME");
  const onReconcile = useCallback(async (row: ReconciliationItem, body: ReconcileRequest) => {
    try { return await ws.reconcile(jobId, row.idem_key, body); } finally { reloadRecon(); data.refresh(); onJobsChanged(); }
  }, [jobId, reloadRecon, data, onJobsChanged]);
  const reconcile: ReconcileProps | undefined = reconcileLive ? { rows: reconRows, error: recon.error, loading: recon.loading, onReconcile } : undefined;

  const [citation, setCitation] = useState<Citation | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const openCitation = useCallback((c: Citation) => { setSelected(c.citation_id); setCitation(c); }, []);

  const onDecide = useCallback(async (t: Ticket, decision: Decision, who: string) => {
    try { return await resolveTicket(t, decision, who); } finally { data.refresh(); onJobsChanged(); }
  }, [data, onJobsChanged]);

  const addDocument = useCallback(async (file: File) => {
    const r = await ws.attachDocument(jobId, file);
    data.refresh();
    onJobsChanged();
    return r;
  }, [jobId, data, onJobsChanged]);

  return (
    <>
      <JobDocument job={job} data={data} recommendation={rec} schedule={schedule} vendorNames={vendorNames}
        packets={{ data: packets.data, error: packets.error }} offline={offline} onRetry={data.refresh} onDecide={onDecide}
        onOpenCitation={openCitation} selectedCitation={selected} viewHref={viewHref}
        addDocument={attachLive ? addDocument : undefined} verifiedActor={verifiedActor} reconcile={reconcile} />
      <CitationSheet citation={citation} onClose={() => setCitation(null)} />
    </>
  );
}

/** Right-side sheet with the existing PDF viewer (authenticated blob + page/bbox highlight). Escape or Back closes it
 *  and focus returns to the citation row, which stays selected. */
export function CitationSheet({ citation, onClose }: { citation: Citation | null; onClose: () => void }) {
  return (
    <Modal open={citation !== null} onClose={onClose} label="Citation source" className="w-sheet">
      {citation && (
        <div className="w-sheet-inner">
          <header className="w-sheet-head">
            <button type="button" className="w-btn w-btn-quiet" onClick={onClose} aria-label="Back to job"><Icon name="back" /> Back</button>
            <div className="w-sheet-title">
              <strong>{citationSource(citation)}</strong>
              <span className="w-muted w-num">{citationWhere(citation)}</span>
            </div>
            <span className={citation.verified ? "w-tone-ok" : "w-tone-attention"}>{citation.verified ? "Verified" : "Unverified"}</span>
          </header>
          <div className="w-sheet-body"><CitationView citation={citation} /></div>
        </div>
      )}
    </Modal>
  );
}
