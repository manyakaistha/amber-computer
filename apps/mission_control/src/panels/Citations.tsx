import * as pdfjs from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, PageViewport, RenderTask } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { humanAnchorLabel, humanSourceLabel, vendorNameMap } from "../summary";
import type { Citation, Envelope, NodeDetail } from "../types";
import { TechnicalDetails } from "../ui";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const REPORT_KINDS = [
  ["bid_tab", "Bid tab"],
  ["compliance_matrix", "Compliance matrix"],
  ["risk_register", "Risk register"],
  ["award_packet", "Award packet"],
] as const;

export type ReportKind = (typeof REPORT_KINDS)[number][0] | "";

export const isPdfAnchor = (c: Citation) => (c.anchor_type === "PDF_SPAN" || c.anchor_type === "PDF_TABLE_CELL") && !!c.page;
export const blobUrlFor = (c: Citation) => `/api/artifacts/${c.artifact_id}/blob`;

// ---------------------------------------------------------------------------------------------------------------
// Coordinate handling. Citation bboxes are [x0,y0,x1,y1] in PDF points with a TOP-LEFT origin (pdfplumber's frame,
// envelope.schema.json). pdf.js viewports are also top-left in CSS pixels, but the page's user space has a
// BOTTOM-LEFT origin and may be rotated / have a non-zero crop box. So: lift the top-left box into user space
// (y' = view.top - y), then let the viewport transform (scale + rotation) place it. Never hand-flip pixels.
export function bboxToViewport(page: PDFPageProxy, viewport: PageViewport, bbox: number[]): { left: number; top: number; width: number; height: number } {
  const [vx0, , , vy1] = page.view; // [xMin, yMin, xMax, yMax] of the crop box in user space
  const [x0, y0, x1, y1] = bbox;
  const [a, b] = viewport.convertToViewportPoint(vx0 + x0, vy1 - y1) as [number, number];
  const [c, d] = viewport.convertToViewportPoint(vx0 + x1, vy1 - y0) as [number, number];
  return { left: Math.min(a, c), top: Math.min(b, d), width: Math.abs(c - a), height: Math.abs(d - b) };
}

async function textUnderBox(page: PDFPageProxy, viewport: PageViewport, box: { left: number; top: number; width: number; height: number }): Promise<string> {
  const content = await page.getTextContent();
  const hits: { x: number; y: number; s: string }[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const [x, y] = viewport.convertToViewportPoint(item.transform[4], item.transform[5]) as [number, number]; // baseline origin
    const cy = y - (item.height || 0) / 2 * viewport.scale;
    const cx = x + (item.width || 0) / 2 * viewport.scale;
    const tol = 2;
    if (cx >= box.left - tol && cx <= box.left + box.width + tol && cy >= box.top - tol && cy <= box.top + box.height + tol) hits.push({ x, y, s: item.str });
  }
  hits.sort((p, q) => Math.round(p.y) - Math.round(q.y) || p.x - q.x);
  return hits.map((h) => h.s).join(" ").replace(/\s+/g, " ").trim();
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9$.,%]+/g, " ").trim();

const docCache = new Map<string, Promise<PDFDocumentProxy>>();
function loadDoc(c: Citation): Promise<PDFDocumentProxy> {
  let p = docCache.get(c.artifact_id);
  if (!p) {
    p = api.blob(c.blob_url ?? blobUrlFor(c)).then((buf) => pdfjs.getDocument({ data: new Uint8Array(buf) }).promise);
    p.catch(() => docCache.delete(c.artifact_id));
    docCache.set(c.artifact_id, p);
  }
  return p;
}

type Check = { state: "pending" | "match" | "mismatch" | "none"; text?: string };

export function PdfCitation({ citation }: { citation: Citation }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [width, setWidth] = useState(0);
  const [pages, setPages] = useState(0);
  const [page, setPage] = useState(citation.page ?? 1);
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [check, setCheck] = useState<Check>({ state: "pending" });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => setPage(citation.page ?? 1), [citation]);
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const rendering = useRef<{ task: RenderTask | null; settled: Promise<unknown> }>({ task: null, settled: Promise.resolve() });
  useEffect(() => {
    if (width <= 0) return;
    let cancelled = false;
    setErr(null);
    setCheck({ state: "pending" });
    (async () => {
      try {
        const doc = await loadDoc(citation);
        if (cancelled) return;
        setPages(doc.numPages);
        const pg = await doc.getPage(Math.min(Math.max(page, 1), doc.numPages));
        const base = pg.getViewport({ scale: 1 });
        const scale = zoom === "fit" ? Math.max(0.3, (width - 28) / base.width) : zoom;
        const viewport = pg.getViewport({ scale }); // CSS-pixel geometry: the highlight is laid out with this
        const dpr = window.devicePixelRatio || 1;
        const renderViewport = pg.getViewport({ scale: scale * dpr }); // device pixels: what the canvas bitmap holds
        // A canvas can host one render() at a time: wait for the previous task to settle (it was cancelled by cleanup).
        await rendering.current.settled;
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        setSize({ w: viewport.width, h: viewport.height });
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("2D canvas unavailable");
        const task = pg.render({ canvas, canvasContext: ctx, viewport: renderViewport });
        rendering.current = { task, settled: task.promise.catch(() => undefined) };
        await task.promise;
        if (cancelled) return;
        const cell = citation.bbox;
        if (cell && page === citation.page) {
          const b = bboxToViewport(pg, viewport, cell);
          setBox(b);
          const under = await textUnderBox(pg, viewport, b);
          if (cancelled) return;
          if (!under) setCheck({ state: "none" });
          else {
            const q = norm(citation.quoted_text), u = norm(under);
            setCheck({ state: u.includes(q) || q.includes(u) ? "match" : "mismatch", text: under });
          }
        } else {
          setBox(null);
          setCheck({ state: "none" });
        }
      } catch (e) {
        if (cancelled || (e as { name?: string })?.name === "RenderingCancelledException") return;
        setErr(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => { cancelled = true; rendering.current.task?.cancel(); };
  }, [citation, page, zoom, width]);

  useEffect(() => {
    if (box && hostRef.current) hostRef.current.scrollTo({ top: Math.max(0, box.top - 120), left: Math.max(0, box.left - 60), behavior: "smooth" });
  }, [box]);

  const onCitedPage = page === citation.page;
  return (
    <div className="pdf">
      <div className="pdf-bar">
        <div className="seg" role="group" aria-label="Page">
          <button type="button" className="btn small" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">‹</button>
          <span className="num pdf-page">p {page} / {pages || "…"}</span>
          <button type="button" className="btn small" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Next page">›</button>
        </div>
        {!onCitedPage && (
          <button type="button" className="btn small" onClick={() => setPage(citation.page ?? 1)}>
            Back to cited page {citation.page}
          </button>
        )}
        <div className="seg" role="group" aria-label="Zoom">
          <button type="button" className={`btn small${zoom === "fit" ? " on" : ""}`} onClick={() => setZoom("fit")}>Fit</button>
          <button type="button" className={`btn small${zoom === 1 ? " on" : ""}`} onClick={() => setZoom(1)}>100%</button>
          <button type="button" className="btn small" onClick={() => setZoom(typeof zoom === "number" ? zoom * 1.25 : 1.25)} aria-label="Zoom in">+</button>
        </div>
        <span className={`check ck-${check.state}`} title={check.text}>
          {check.state === "match" && "Text under box matches quote"}
          {check.state === "mismatch" && `Text under box differs: "${(check.text ?? "").slice(0, 60)}"`}
          {check.state === "none" && (!citation.bbox ? (citation.anchor_type === "PDF_TABLE_CELL" ? "Table cell: no bbox in anchor" : "No bbox in anchor") : onCitedPage ? "No text layer under box (scanned page)" : "Highlight is on the cited page")}
          {check.state === "pending" && "Checking highlight…"}
        </span>
      </div>
      <div className="pdf-host" ref={hostRef}>
        {err && <p className="error">{err}</p>}
        <div className="pdf-sheet" style={{ width: size.w, height: size.h }}>
          <canvas ref={canvasRef} />
          {box && onCitedPage && (
            <div
              className="pdf-hl"
              style={{ left: box.left - 3, top: box.top - 2, width: box.width + 6, height: box.height + 4 }}
              aria-label="Cited region"
            >
              <span className="pdf-hl-tag">Cited</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function CitationView({ citation, vendors }: { citation: Citation | null; vendors: Map<string, string> }) {
  if (!citation) {
    return <p className="empty">Select a citation from the list to inspect the grounded source page.</p>;
  }
  const sourceTitle = humanSourceLabel(citation, vendors);
  const anchorTitle = humanAnchorLabel(citation);

  return (
    <div className="cite-view">
      <header className="cite-head">
        <div>
          <h3 className="cite-source-title">{sourceTitle}</h3>
          <div className="muted small-text">{anchorTitle}</div>
        </div>
        <span className={citation.verified ? "pill st-SUCCEEDED" : "pill st-FAILED"}>
          {citation.verified ? `Verified${citation.verifier ? ` · ${citation.verifier}` : ""}` : "Unverified"}
        </span>
      </header>
      <blockquote className="quote">{citation.quoted_text}</blockquote>
      <TechnicalDetails summary="Anchor & coordinate details">
        <dl className="kv compact">
          <dt>Artifact ID</dt><dd className="mono">{citation.artifact_id}</dd>
          <dt>Anchor type</dt><dd className="mono">{citation.anchor_type}</dd>
          {citation.page && <><dt>Page</dt><dd className="num">{citation.page}</dd></>}
          {citation.bbox && (
            <>
              <dt>Bounding box</dt>
              <dd className="mono">
                [{citation.bbox.map((n) => n.toFixed(1)).join(", ")}]
                {citation.coordinate_space || isPdfAnchor(citation) ? " · PDF points, top-left origin" : ""}
              </dd>
            </>
          )}
          {citation.bbox_source && <><dt>Box source</dt><dd className="mono">{citation.bbox_source}</dd></>}
          {citation.node_ids && citation.node_ids.length > 0 && (
            <><dt>Used by steps</dt><dd className="mono">{citation.node_ids.join(", ")}</dd></>
          )}
        </dl>
      </TechnicalDetails>
      {isPdfAnchor(citation)
        ? <PdfCitation citation={citation} />
        : (
          <p className="muted">
            This anchor ({citation.anchor_type}{citation.sheet_cell ? ` ${citation.sheet_cell}` : ""}) comes from a non-PDF record, so no PDF page preview applies.
          </p>
        )}
    </div>
  );
}

export function CitationsPanel({
  jobId,
  citations,
  selected,
  onSelect,
  reportKind,
  onReportKindChange,
  nodeDetails = {},
}: {
  jobId: string;
  citations: Citation[];
  selected: Citation | null;
  onSelect: (c: Citation | null) => void;
  reportKind?: ReportKind;
  onReportKindChange?: (k: ReportKind) => void;
  nodeDetails?: Record<string, NodeDetail>;
}) {
  const [localKind, setLocalKind] = useState<ReportKind>("");
  const kind = reportKind !== undefined ? reportKind : localKind;
  const setKind = onReportKindChange ?? setLocalKind;

  const [report, setReport] = useState<Envelope | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");

  const vendors = useMemo(() => vendorNameMap(nodeDetails), [nodeDetails]);

  useEffect(() => {
    setReport(null);
    setSourceFilter("ALL");
    setQuery("");
  }, [jobId]);

  useEffect(() => {
    if (!kind) {
      setReport(null);
      return;
    }
    let alive = true;
    setLoading(true);
    setReport(null);
    api.verifiedReport(jobId, kind)
      .then((res) => { if (alive) setReport(res); })
      .catch((e: Error) => {
        if (alive) setReport({ status: "ERROR", error: { code: "REQUEST_FAILED", message: e.message } });
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [jobId, kind]);

  const reportCites = useMemo(
    () => (report?.citations ?? []).map((c) => ({ ...c, ...(report?.ui_citations?.[c.citation_id] ?? {}) } as Citation)),
    [report],
  );

  const activeList = kind ? reportCites : citations;

  const sourceNames = useMemo(() => {
    const names = new Set<string>();
    for (const c of activeList) names.add(humanSourceLabel(c, vendors));
    return [...names];
  }, [activeList, vendors]);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeList.filter((c) => {
      const src = humanSourceLabel(c, vendors);
      if (sourceFilter !== "ALL" && src !== sourceFilter) return false;
      if (!q) return true;
      return c.quoted_text.toLowerCase().includes(q) || src.toLowerCase().includes(q) || humanAnchorLabel(c).toLowerCase().includes(q);
    });
  }, [activeList, query, sourceFilter, vendors]);

  useEffect(() => {
    if (filteredList.length === 0) return;
    if (selected && filteredList.some((c) => c.citation_id === selected.citation_id)) return;
    const preferred = filteredList.find((c) => isPdfAnchor(c) && Boolean(c.bbox)) ?? filteredList[0];
    onSelect(preferred);
  }, [filteredList, selected, onSelect]);

  const groups = useMemo(() => {
    const g = new Map<string, Citation[]>();
    for (const c of filteredList) {
      const key = humanSourceLabel(c, vendors);
      g.set(key, [...(g.get(key) ?? []), c]);
    }
    return [...g.entries()];
  }, [filteredList, vendors]);

  const result = report?.result as { is_final?: boolean; unverified_claims?: number } | undefined;

  return (
    <section className="panel">
      <div className="panel-body">
        <div className="split">
          <div className="split-list">
            <label className="field">
              <span>Verified report scope</span>
              <select
                className="glass-field"
                value={kind}
                onChange={(e) => {
                  setSourceFilter("ALL");
                  setKind(e.target.value as ReportKind);
                }}
              >
                <option value="">All extracted citations ({citations.length})</option>
                {REPORT_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </label>

            {kind && (
              <div className="report-box">
                {loading && <p className="muted small-text" style={{ margin: 0 }}>Checking verified report…</p>}
                {report?.status === "ERROR" && <p className="error small-text" style={{ margin: 0 }}>{report.error?.code}: {report.error?.message}</p>}
                {report && report.status !== "ERROR" && (
                  <p className="row wrap" style={{ margin: 0 }}>
                    <span className={result?.is_final ? "pill st-SUCCEEDED" : "pill st-STALE"}>
                      {result?.is_final ? "Final · verified" : "Draft · not final"}
                    </span>
                    <span className="muted num small-text">
                      {result?.unverified_claims ?? 0} unverified claims · {reportCites.length} citations
                    </span>
                  </p>
                )}
                {report?.warnings?.map((w, i) => (
                  <p key={i} className="warn small-text" style={{ margin: "6px 0 0" }}>
                    <strong>{w.code}:</strong> {w.message}
                  </p>
                ))}
              </div>
            )}

            <input
              type="search"
              className="glass-field"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter quotes or sources…"
              aria-label="Filter citations"
            />

            {sourceNames.length > 1 && (
              <div className="source-chips" role="group" aria-label="Filter by source document">
                <button
                  type="button"
                  className={`chip-btn${sourceFilter === "ALL" ? " on" : ""}`}
                  onClick={() => setSourceFilter("ALL")}
                >
                  All
                </button>
                {sourceNames.slice(0, 6).map((name) => (
                  <button
                    type="button"
                    key={name}
                    className={`chip-btn${sourceFilter === name ? " on" : ""}`}
                    onClick={() => setSourceFilter(sourceFilter === name ? "ALL" : name)}
                    title={name}
                  >
                    {name.replace(/\s*\(SYNTHETIC\)/gi, "").split(" · ")[0]}
                  </button>
                ))}
              </div>
            )}

            <ul className="cite-list scroll">
              {groups.map(([name, list]) => (
                <li key={name}>
                  <div className="group-label">{name} <span className="num muted">({list.length})</span></div>
                  <ul className="cite-list">
                    {list.map((c) => (
                      <CiteRow
                        key={c.citation_id}
                        c={c}
                        active={selected?.citation_id === c.citation_id}
                        onSelect={onSelect}
                      />
                    ))}
                  </ul>
                </li>
              ))}
              {filteredList.length === 0 && (
                <li className="empty">
                  {citations.length === 0
                    ? "No citations yet. They appear as document checks complete."
                    : "No citations match this filter."}
                </li>
              )}
            </ul>
          </div>

          <div className="split-main">
            <CitationView citation={selected} vendors={vendors} />
          </div>
        </div>
      </div>
    </section>
  );
}

function CiteRow({ c, active, onSelect }: { c: Citation; active: boolean; onSelect: (c: Citation) => void }) {
  return (
    <li>
      <button type="button" className={`cite-btn${active ? " active" : ""}`} onClick={() => onSelect(c)}>
        <div className="cite-btn-head">
          <span className="cite-loc num">{humanAnchorLabel(c)}</span>
          {c.verified
            ? <span className="ok small-text" aria-label="Verified">✓</span>
            : <span className="warn small-text">Unverified</span>}
        </div>
        <span className="cite-quote">{c.quoted_text}</span>
      </button>
    </li>
  );
}
