// 10 bespoke Scandinavian-grid slides for Tern ("Obsidian, Vermilion & Travertine" — Ink-Trap + Mono Edition).
// Display: Bricolage Grotesque (sculpted ink traps). Body: IBM Plex Mono. Strict 12-col Nordic architectural grid.
// Every number matches FACTS.md and build/notes.mjs. All text >= 18.8px (>= 14.1pt at 1600x900).
import React, { useEffect, useRef } from "react";

const ROOT = "..";
const charSrc = (name) => `${ROOT}/art/characters/${name}.svg`;
const shotSrc = (key) => `${ROOT}/assets/screens/crops/${key}.png`;

// Precision 29-bar dual-crest acoustic speech waveform + concentric rings for Slide 8.
// Centered at (404, 344) matching GRADIENT.acoustic sphere centroid & Col 1-6 pill center (x=72, w=664 -> cx=404).
// Tether lands dead-center on glowing voice button inside 634x50 concentric composer capsule (bx=650).
const BASE_BARS = [
  10, 14, 22, 32, 26, 44, 62, 54, 72, 60, 42, 28, 36, 56, 78,
  68, 48, 32, 46, 66, 58, 42, 52, 36, 26, 30, 20, 14, 10,
];

function AcousticReticle({ live }) {
  const barRefs = useRef([]);
  useEffect(() => {
    if (!live) return;
    let raf;
    const t0 = performance.now();
    const tick = (now) => {
      const t = (now - t0) / 1000;
      for (let i = 0; i < BASE_BARS.length; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const wave = 0.78 + 0.28 * Math.sin(t * 4.2 + i * 0.55) * Math.cos(t * 1.9 - i * 0.25);
        const h = Math.max(8, BASE_BARS[i] * wave);
        el.setAttribute("y", (344 - h / 2).toFixed(1));
        el.setAttribute("height", h.toFixed(1));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [live]);

  const cx = 404;
  const cy = 344;
  const step = 8.8;
  const startX = cx - ((BASE_BARS.length - 1) * step) / 2;
  const ox = 551;
  const oy = 491;
  const bx = 653;

  return (
    <svg
      width="800"
      height="730"
      viewBox="0 0 800 730"
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      aria-hidden="true"
    >
      <circle cx={cx} cy={cy} r="244" fill="none" stroke="#EBDCB8" strokeOpacity="0.18" strokeWidth="1.2" />
      <circle
        cx={cx}
        cy={cy}
        r="208"
        fill="none"
        stroke="#F4CE8A"
        strokeOpacity="0.52"
        strokeWidth="1.4"
        strokeDasharray="96 22 170 28"
        strokeLinecap="round"
      />
      <circle
        cx={cx}
        cy={cy}
        r="174"
        fill="none"
        stroke="#F7F3EC"
        strokeOpacity="0.54"
        strokeWidth="1.5"
        strokeDasharray="136 16 68 14 204 20"
        strokeLinecap="round"
      />
      <circle cx={cx} cy={cy} r="144" fill="none" stroke="#F7F3EC" strokeOpacity="0.28" strokeWidth="1" />
      <line x1={cx - 158} y1={cy} x2={cx - 144} y2={cy} stroke="#F4CE8A" strokeOpacity="0.85" strokeWidth="1.6" />
      <line x1={cx + 144} y1={cy} x2={cx + 158} y2={cy} stroke="#F4CE8A" strokeOpacity="0.85" strokeWidth="1.6" />

      {BASE_BARS.map((h, i) => {
        const dist = Math.abs(i - (BASE_BARS.length - 1) / 2) / ((BASE_BARS.length - 1) / 2);
        return (
          <rect
            key={i}
            ref={(el) => (barRefs.current[i] = el)}
            x={(startX + i * step - 2).toFixed(1)}
            y={(cy - h / 2).toFixed(1)}
            width="4"
            height={h}
            rx="2"
            fill="#F7F3EC"
            fillOpacity={(0.96 - dist * 0.42).toFixed(2)}
          />
        );
      })}

      <path
        d={`M${ox} ${oy} L${bx} ${oy + 40} L${bx} 712`}
        fill="none"
        stroke="#EBDCB8"
        strokeOpacity="0.62"
        strokeWidth="1.6"
        strokeDasharray="5 6"
      />
      <circle cx={ox} cy={oy} r="4.5" fill="#F4CE8A" />
      <circle cx={bx} cy="712" r="4.5" fill="#F7F3EC" />
    </svg>
  );
}

/* Shared Scandinavian top architectural index rail (locked across Slides 2..10, guaranteed single-line) */
function NordicTopRail({ index, section, right, light = false, mb = 20 }) {
  return (
    <div className="nordic-rail" style={{ marginBottom: mb }}>
      <div className="kicker" style={{ gridColumn: "1 / span 2", fontWeight: 600, whiteSpace: "nowrap" }}>
        {index} / 10
      </div>
      <div className="kicker" style={{ gridColumn: "3 / span 3", color: light ? "var(--ink-muted)" : "var(--muted)", whiteSpace: "nowrap" }}>
        {section}
      </div>
      <div
        className="kicker"
        style={{
          gridColumn: "6 / span 7",
          textAlign: "right",
          color: light ? "var(--ink-brand)" : "var(--sand)",
          whiteSpace: "nowrap",
        }}
      >
        {right ?? ""}
      </div>
    </div>
  );
}

/* ==================== SLIDE 1: COVER ==================== */
function Slide01() {
  return (
    <div className="fg nordic-frame">
      {/* Top 12-col Scandinavian index rail */}
      <div className="nordic-rail">
        <div className="kicker" style={{ gridColumn: "1 / span 7" }}>
          KAYA AI GRAND CHALLENGE · TRACK 01
        </div>
        <div className="kicker" style={{ gridColumn: "8 / span 5", textAlign: "right", color: "var(--paper)" }}>
          TEAM TERNER.
        </div>
      </div>

      {/* Main monumental ink-trap title locked strictly to Col 1–7 (wings occupy Col 8–12) */}
      <div className="nordic-grid" style={{ alignItems: "center" }}>
        <div style={{ gridColumn: "1 / span 7" }}>
          <h1
            className="h1"
            style={{
              fontSize: 174,
              fontWeight: 800,
              letterSpacing: "-0.04em",
              lineHeight: 0.88,
              marginBottom: 28,
              color: "var(--paper)",
            }}
          >
            Tern
          </h1>
          <p
            className="h2"
            style={{
              fontSize: 44,
              fontWeight: 600,
              lineHeight: 1.12,
              letterSpacing: "-0.024em",
              margin: "0 0 36px",
              color: "var(--paper)",
            }}
          >
            The crew <span className="c-gilt">Amber</span> calls<br />when the job takes weeks.
          </p>

          <div style={{ borderTop: "1px solid var(--hair-dark-strong)", paddingTop: 24, maxWidth: 800 }}>
            <p className="body-mono" style={{ fontSize: 20, lineHeight: 1.5, color: "var(--muted)" }}>
              A durable MCP harness of AI agents.{" "}
              <strong style={{ color: "var(--paper)", fontWeight: 600 }}>One plain-English goal in</strong>, a{" "}
              <strong style={{ color: "var(--paper)", fontWeight: 600 }}>cited award packet &amp; draft PO out</strong> — every email and ERP write runs&nbsp;once.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom 12-col footer rail */}
      <div className="nordic-grid" style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 18, alignItems: "baseline" }}>
        <div className="body-mono" style={{ gridColumn: "1 / span 9", fontSize: 19, color: "var(--paper)", lineHeight: 1.38 }}>
          MCP-compatible, independent implementation. Not affiliated with or endorsed by Kaya or its Amber product. Synthetic data.
        </div>
        <div className="mono c-paper" style={{ gridColumn: "10 / span 3", textAlign: "right", fontSize: 19, fontWeight: 600 }}>
          Manya Kaistha · P J Vishal
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 2: THE PROBLEM ==================== */
function Slide02() {
  const rows = [
    {
      metric: "4 vendors",
      color: "c-gilt",
      dot: "gilt",
      head: "Weeks of waiting",
      body: "RFQs, reminders, late replies, and a revised quote mid\u2011flight. Unsolicited V\u2011X is never contacted.",
    },
    {
      metric: "$54,000",
      color: "c-gilt",
      dot: "gilt",
      head: "Evidence hides in the details",
      body: "A $54,000 arithmetic error in one vendor’s printed total; 65\u00A0kAIC offered where spec requires 100\u00A0kA.",
    },
    {
      metric: "0 undo",
      color: "c-signal",
      dot: "",
      head: "Some mistakes can’t be undone",
      body: "In\u2011memory agents forget across restarts and re\u2011send RFQs or commit duplicate POs after a crash.",
    },
  ];

  return (
    <div className="fg nordic-frame">
      <NordicTopRail index="02" section="THE PROBLEM" right="PACKAGE SWG-480V-DC02" />

      <div className="nordic-grid" style={{ flex: 1, alignItems: "stretch" }}>
        {/* Left Col 1–5: Ink-trap headline + mono lead + redesigned Amber & spec block */}
        <div style={{ gridColumn: "1 / span 5", display: "flex", flexDirection: "column", justifyContent: "space-between", paddingRight: 16 }}>
          <div>
            <h2 className="h1" style={{ fontSize: 54, lineHeight: 1.02, marginBottom: 22 }}>
              One switchgear package.<br />Months of mess.
            </h2>
            <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.5, maxWidth: 540 }}>
              Long-lead construction procurement spans weeks of PDFs, spreadsheets, emails, and non-negotiable deadlines.
            </p>
          </div>

          <div
            style={{
              borderTop: "1px solid var(--hair-dark)",
              paddingTop: 22,
              display: "grid",
              gridTemplateColumns: "236px 1fr",
              gap: 20,
              alignItems: "center",
            }}
          >
            <img className="spot" src={charSrc("amber-juggle")} alt="" style={{ width: 236, height: 236 }} />
            <div style={{ borderLeft: "2px solid var(--gilt)", paddingLeft: 18, display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600 }}>SWG-480V-DC02</div>
              <div className="body-mono" style={{ fontSize: 19, lineHeight: 1.48, color: "var(--paper)" }}>
                Spec 26 23 00<br />
                UL 1558 · $1.45M<br />
                Order 2027-03-15<br />
                On site 2027-12-01
              </div>
            </div>
          </div>
        </div>

        {/* Right Col 6–12: Strict Scandinavian horizontal-ruled index ledger */}
        <div style={{ gridColumn: "6 / span 7", display: "flex", flexDirection: "column", justifyContent: "center" }}>
          {rows.map((r, idx) => (
            <div
              key={r.head}
              style={{
                display: "grid",
                gridTemplateColumns: "248px 1fr",
                columnGap: 24,
                alignItems: "baseline",
                padding: "36px 0",
                borderTop: "1px solid var(--hair-dark-strong)",
                borderBottom: idx === rows.length - 1 ? "1px solid var(--hair-dark-strong)" : "none",
              }}
            >
              <div className={`kpi ${r.color}`} style={{ fontSize: 48, whiteSpace: "nowrap" }}>{r.metric}</div>
              <div>
                <div className="h2" style={{ fontSize: 26, fontWeight: 600, marginBottom: 10, color: "var(--paper)" }}>
                  <span className={`sig-sq ${r.dot}`} />
                  {r.head}
                </div>
                <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.48 }}>{r.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 3: AMBER DELEGATES OVER MCP ==================== */
function Slide03() {
  const tools = [
    "create_procurement_job",
    "get_job_state",
    "steer_job",
    "resolve_hitl_approval",
    "cancel_job",
    "submit_external_event",
    "get_verified_report",
    "replay_audit_trace",
    "list_capabilities",
  ];
  const needs = [
    ["01", "Remembers", "durable event log"],
    ["02", "Sends once", "idempotency ledger"],
    ["03", "Shows its work", "file, page and box"],
    ["04", "Asks first", "human approval"],
  ];

  return (
    <div className="fg">
      {/* Top 12-col Nordic index rail locked to y=44 */}
      <div style={{ position: "absolute", left: 72, right: 72, top: 44 }}>
        <NordicTopRail index="03" section="AMBER, THE CALLER · TERN, THE CREW" right="MCP PROTOCOL SURFACE" />
      </div>

      {/* Left Col 1–6 headline */}
      <div style={{ position: "absolute", left: 72, top: 108, width: 716 }}>
        <h2 className="h1" style={{ fontSize: 56, lineHeight: 1.01 }}>
          Amber delegates.<br />Tern does the weeks.
        </h2>
      </div>

      {/* Subtle warm halo behind redesigned Amber figure */}
      <div
        style={{
          position: "absolute",
          left: 36,
          top: 326,
          width: 260,
          height: 260,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(244,206,138,0.18) 0%, rgba(244,206,138,0) 70%)",
          pointerEvents: "none",
        }}
      />

      {/* Redesigned Amber figure aligned cleanly to Col 1–2 left edge (x=72) */}
      <img
        className="spot"
        src={charSrc("amber-talk")}
        alt=""
        style={{ position: "absolute", left: 56, top: 356, width: 220, height: 220 }}
      />

      {/* Ember glass MCP payload locked to x=284..788 (ends flush at Col 6 right edge!) */}
      <div
        style={{
          position: "absolute",
          left: 284,
          top: 312,
          width: 504,
          height: 312,
          padding: "26px 28px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 16,
        }}
      >
        <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>
          AMBER → OVER MCP
        </div>
        <p className="body-mono" style={{ fontSize: 19, letterSpacing: "-0.028em", lineHeight: 1.48, color: "var(--paper)" }}>
          “Get the 480V main switchgear package for Project Alpha ordered by{" "}
          <span className="c-gilt" style={{ fontWeight: 600 }}>2027-03-15</span>, within{" "}
          <span className="c-gilt" style={{ fontWeight: 600 }}>$1.45M</span> … level the bids, check the spec, forecast delivery risk … prepare the award packet and a draft&nbsp;PO.”
        </p>
      </div>

      {/* Right Col 7–12 (x=812..1528, w=716): Giant ink-trap 9 + strict 2-col tool index */}
      <div style={{ position: "absolute", left: 812, top: 108, width: 716 }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 28, marginBottom: 24 }}>
          <div className="kpi c-gilt" style={{ fontSize: 132, lineHeight: 0.82 }}>9</div>
          <div style={{ paddingBottom: 6 }}>
            <div className="mono c-sand" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>
              INBOUND MCP TOOLS
            </div>
            <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.4, marginTop: 8 }}>
              Everything Amber needs to drive a multi-week job — UI&nbsp;optional.
            </p>
          </div>
        </div>

        <div
          style={{
            borderTop: "1px solid var(--hair-dark-strong)",
            paddingTop: 24,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "18px 28px",
          }}
        >
          {tools.map((t) => (
            <div key={t} className="mono c-paper" style={{ fontSize: 19, letterSpacing: "-0.02em", lineHeight: 1.25 }}>
              {t}
            </div>
          ))}
        </div>
      </div>

      {/* Bottom 12-col Scandinavian 4-column rail (4 exact 3-col spans: Col 1, 4, 7, 10) */}
      <div
        className="nordic-grid"
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 702,
          borderTop: "1px solid var(--hair-dark-strong)",
          paddingTop: 24,
        }}
      >
        {needs.map(([num, title, sub], idx) => (
          <div
            key={title}
            style={{
              gridColumn: `${idx * 3 + 1} / span 3`,
              borderLeft: idx > 0 ? "1px solid var(--hair-dark)" : "none",
              paddingLeft: idx > 0 ? 22 : 0,
            }}
          >
            <div className="mono c-sand" style={{ fontSize: 19, marginBottom: 6 }}>{num}</div>
            <div className="h2" style={{ fontSize: 26, fontWeight: 600, color: "var(--paper)", marginBottom: 6 }}>{title}</div>
            <div className="body-mono" style={{ fontSize: 19, color: "var(--muted)" }}>{sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== SLIDE 4: HOW IT WORKS + REVISION B ==================== */
function Slide04() {
  const steps = [
    ["01", "Goal", "Plain English over MCP", false],
    ["02", "Plan", "Durable DAG of typed steps", false],
    ["03", "Specialist crew", "Four specialist MCP servers", true],
    ["04", "Ledger + you", "Sent once, human approved", false],
    ["05", "Packet", "Cited award + DRAFT PO", false],
  ];
  const crew = [
    ["crew-scout", "parse"],
    ["crew-tally", "level"],
    ["crew-checkers", "comply"],
    ["crew-forecast", "forecast"],
  ];

  return (
    <div className="fg nordic-frame">
      <div>
        <NordicTopRail index="04" section="HOW IT WORKS" right="DURABLE EXECUTION DAG" />
        <div className="nordic-grid" style={{ alignItems: "center" }}>
          <h2 className="h1" style={{ gridColumn: "1 / span 10", fontSize: 54, lineHeight: 1.02 }}>
            One goal in. A cited packet out.
          </h2>
          <div style={{ gridColumn: "11 / span 2", display: "flex", justifyContent: "flex-end" }}>
            <img className="spot" src={charSrc("tern-fly")} alt="" style={{ width: 132, height: 132, marginTop: -22, marginBottom: -28 }} />
          </div>
        </div>
      </div>

      {/* Middle: Redesigned 4-specialist architectural crew bracketed directly into Station 03 */}
      <div style={{ position: "relative", paddingTop: 172 }}>
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 0,
            transform: "translateX(-50%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
          }}
        >
          <div style={{ display: "flex", alignItems: "flex-end", gap: 28 }}>
            {crew.map(([file, label]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                <img className="spot" src={charSrc(file)} alt="" style={{ width: 118, height: 118 }} />
                <div className="mono c-sand" style={{ fontSize: 19, fontWeight: 500 }}>{label}</div>
              </div>
            ))}
          </div>
          <div style={{ width: 472, height: 10, borderBottom: "1px solid rgba(244,206,138,0.55)", borderLeft: "1px solid rgba(244,206,138,0.55)", borderRight: "1px solid rgba(244,206,138,0.55)", borderRadius: "0 0 6px 6px", marginTop: 6 }} />
          <div style={{ width: 1.5, height: 14, background: "rgba(244,206,138,0.72)" }} />
        </div>

        {/* Continuous horizontal DAG spine across all 5 stations */}
        <div
          style={{
            position: "absolute",
            left: "10%",
            right: "10%",
            top: 204,
            height: 2,
            background: "linear-gradient(90deg, rgba(235,220,184,0.34), rgba(244,206,138,0.92) 50%, rgba(235,220,184,0.45))",
          }}
        />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 20, position: "relative" }}>
          {steps.map(([num, head, desc, active]) => (
            <div key={num} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
              <div
                className="mono"
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 22,
                  fontWeight: 600,
                  background: active ? "#221614" : "#151214",
                  border: active ? "2px solid var(--gilt)" : "1.5px solid rgba(235,220,184,0.52)",
                  color: active ? "var(--gilt)" : "var(--paper)",
                  marginBottom: 16,
                }}
              >
                {num}
              </div>
              <div className="h2" style={{ fontSize: 25, fontWeight: 600, color: active ? "var(--gilt)" : "var(--paper)", marginBottom: 8 }}>
                {head}
              </div>
              <div className="body-mono" style={{ fontSize: 19, lineHeight: 1.38, maxWidth: 266 }}>
                {desc}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom 12-col Revision B rail locked strictly to Col 1–4 and Col 5–12 */}
      <div
        className="nordic-grid"
        style={{
          position: "relative",
          borderTop: "1px solid var(--hair-dark-strong)",
          paddingTop: 22,
          alignItems: "start",
        }}
      >
        <div style={{ gridColumn: "1 / span 4", borderLeft: "4px solid var(--gilt)", paddingLeft: 22 }}>
          <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 8 }}>
            GATE T-03 · ORACLE TEST
          </div>
          <div className="h2 c-paper" style={{ fontSize: 34, lineHeight: 1.08 }}>
            Revision B lands{" "}
            <span style={{ whiteSpace: "nowrap" }}>mid-flight.</span>
          </div>
        </div>
        <div style={{ gridColumn: "5 / span 8", paddingLeft: 16 }}>
          <div className="kpi" style={{ fontSize: 34, color: "var(--paper)", marginBottom: 10 }}>
            <span className="c-gilt">8</span> re-run
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-sand">3</span> satisfied
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-sand">3</span> pending
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-paper">20</span> untouched
          </div>
          <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.44 }}>
            Tern re-runs only what changed, matching the oracle. Pre-revision approval is refused&nbsp;(
            <span className="mono c-signal" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>STALE_NONCE</span>).
          </p>
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 5: FOUR PROMISES BACKED BY TESTS ==================== */
function Slide05() {
  const pillars = [
    {
      char: "owl-ledger",
      title: "Sends once",
      proof: "1 send / vendor",
      tag: "T-01 · 10/10 KILL -9",
      color: "c-gilt",
      dot: "gilt",
      body: "Every email, ERP, and vault write passes an idempotency ledger. Verified under real SIGKILL.",
    },
    {
      char: "crew-scout",
      title: "Always cited",
      proof: "File · Page · Box",
      tag: "T-04 · PYTHON MATH",
      color: "c-paper",
      dot: "paper",
      body: "Click any figure to open the source PDF right there. Totals and dates run in Python, never an LLM.",
    },
    {
      char: "pm-approve",
      title: "You approve",
      proof: "DRAFT PO",
      tag: "STALE_NONCE · T-08",
      color: "c-paper",
      dot: "paper",
      body: "Approvals bind to the shown packet; unsolicited V-X is refused. Tern drafts the PO, humans issue it.",
    },
    {
      char: "prop-stop-button",
      title: "One-click stop",
      proof: "0 sends after",
      tag: "POST /kill · MCP",
      color: "c-signal",
      dot: "",
      body: "Cancels running LLM and MCP calls at once. Nothing is sent after stop, and Amber is told over MCP.",
    },
  ];

  return (
    <div className="fg nordic-frame" style={{ justifyContent: "flex-start" }}>
      <NordicTopRail index="05" section="TRUST BY CONSTRUCTION" right="VERIFIED SAFETY INVARIANTS" />

      <h2 className="h1" style={{ fontSize: 54, marginBottom: 34 }}>
        Four promises, each backed by a test.
      </h2>

      {/* 4 exact 3-col Scandinavian pillars (Col 1–3, 4–6, 7–9, 10–12) locked to identical horizontal tracks */}
      <div className="nordic-grid" style={{ flex: 1, borderTop: "1px solid var(--hair-dark-strong)" }}>
        {pillars.map((p, idx) => (
          <div
            key={p.title}
            style={{
              gridColumn: `${idx * 3 + 1} / span 3`,
              padding: idx === 0 ? "28px 16px 12px 0" : idx === 3 ? "28px 0 12px 20px" : "28px 16px 12px 20px",
              borderLeft: idx > 0 ? "1px solid var(--hair-dark)" : "none",
              display: "flex",
              flexDirection: "column",
            }}
          >
            <img className="spot" src={charSrc(p.char)} alt="" style={{ width: 170, height: 170, marginBottom: 22 }} />
            <div className="h2" style={{ fontSize: 25, fontWeight: 600, color: "var(--paper)", marginBottom: 10 }}>
              <span className={`sig-sq ${p.dot}`} />
              {p.title}
            </div>
            <div className={`kpi ${p.color}`} style={{ fontSize: 36, marginBottom: 12, whiteSpace: "nowrap" }}>
              {p.proof}
            </div>
            <div
              className="mono c-sand"
              style={{
                fontSize: 19,
                letterSpacing: "-0.02em",
                paddingBottom: 18,
                borderBottom: "1px solid var(--hair-dark)",
                marginBottom: 18,
              }}
            >
              {p.tag}
            </div>
            <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.46 }}>{p.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== SLIDE 6: MISSION CONTROL (LIGHT TRAVERTINE) ==================== */
function Slide06() {
  return (
    <div className="fg light">
      {/* Top 12-col Nordic index rail locked cleanly above glass frame with generous travertine breathing */}
      <div style={{ position: "absolute", left: 72, right: 72, top: 38 }}>
        <NordicTopRail index="06" section="MISSION CONTROL" right="OPTIONAL UI · AMBER DRIVES TERN OVER MCP ALONE" light mb={12} />
        <h2 className="h1" style={{ fontSize: 46, color: "var(--ink)" }}>
          Watch, check, decide.
        </h2>
      </div>

      {/* Full 12-col concentric rounded container (r=16 inside r=28 glass at x=72, w=1456 with uniform 12px pad) */}
      <div
        style={{
          position: "absolute",
          left: 84,
          top: 164,
          width: 1432,
          height: 608,
          borderRadius: 16,
          clipPath: "inset(0 round 16px)",
          overflow: "hidden",
          background: "#FCFDFB",
          padding: "12px 24px",
          boxShadow: "0 1px 4px rgba(22,18,17,0.08)",
        }}
      >
        <img
          src={shotSrc("decide-hero")}
          alt="Mission Control purchase order draft for Tarnhollow Power Systems ($1,294,350), quote comparisons, and verified evidence excerpts"
          style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "top center", display: "block" }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 14,
            background: "linear-gradient(to bottom, rgba(252,253,251,0), rgba(252,253,251,0.92))",
            pointerEvents: "none",
          }}
        />
      </div>

      <div className="mono c-crimson" style={{ position: "absolute", left: 72, right: 72, top: 92, textAlign: "right", fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>
        SYNTHETIC SCENARIO: fictional vendors and prices
      </div>

      {/* Bottom 12-col Scandinavian 3-column bar with clean breathing around vertical dividers */}
      <div
        style={{
          position: "absolute",
          left: 72,
          right: 72,
          top: 806,
          borderTop: "1px solid var(--hair-light-strong)",
          paddingTop: 14,
          display: "grid",
          gridTemplateColumns: "1.14fr 0.96fr 0.90fr",
          columnGap: 20,
        }}
      >
        <div style={{ fontSize: 19, lineHeight: 1.35, letterSpacing: "-0.032em", whiteSpace: "nowrap" }}>
          <strong className="c-ink" style={{ fontWeight: 600 }}>DECIDE</strong>{" "}
          <span className="muted">$1,294,350 PO · $1,318,350 leveled</span>
        </div>
        <div
          style={{
            borderLeft: "1px solid var(--hair-light)",
            paddingLeft: 20,
            fontSize: 19,
            lineHeight: 1.35,
            letterSpacing: "-0.032em",
            whiteSpace: "nowrap",
          }}
        >
          <strong className="c-ink" style={{ fontWeight: 600 }}>WATCH</strong>{" "}
          <span className="muted">41 of 43 steps · waiting on you</span>
        </div>
        <div
          style={{
            borderLeft: "1px solid var(--hair-light)",
            paddingLeft: 20,
            fontSize: 19,
            lineHeight: 1.35,
            letterSpacing: "-0.032em",
            whiteSpace: "nowrap",
          }}
        >
          <strong className="c-ink" style={{ fontWeight: 600 }}>LEDGER</strong>{" "}
          <span className="muted">Every RFQ once · click any figure</span>
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 7: ACTIVITY + ONE-TAP STOP (LIGHT TRAVERTINE) ==================== */
function Slide07() {
  return (
    <div className="fg light">
      {/* Top 12-col Nordic index rail matching Slide 6 */}
      <div style={{ position: "absolute", left: 72, right: 72, top: 38 }}>
        <NordicTopRail index="07" section="LIVE ACTIVITY & STOP" right="REV A MOMENT · COBALT BEFORE TARNHOLLOW REV B" light mb={12} />
        <h2 className="h1" style={{ fontSize: 46, color: "var(--ink)" }}>
          Watch it work. Stop it in one tap.
        </h2>
      </div>

      {/* Full 12-col Activity screenshot inside concentric rounded container (r=16 inside r=28 glass) */}
      <div
        style={{
          position: "absolute",
          left: 84,
          top: 164,
          width: 1432,
          height: 280,
          borderRadius: 16,
          clipPath: "inset(0 round 16px)",
          overflow: "hidden",
          background: "linear-gradient(90deg, #F7F1E5 0%, #FBF9F4 50%, #FCFDFB 100%)",
          padding: "14px 26px",
          boxShadow: "0 1px 4px rgba(22,18,17,0.08)",
        }}
      >
        <img
          src={shotSrc("activity")}
          alt="Live Activity page showing Waiting on you: approve the award to Cobalt Switchgear Co., Review and decide, Stop, and six-phase stepper"
          style={{ width: "100%", height: "100%", objectFit: "contain", display: "block" }}
        />
      </div>

      <div className="mono c-crimson" style={{ position: "absolute", left: 72, right: 72, top: 92, textAlign: "right", fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>
        SYNTHETIC SCENARIO: fictional vendors and prices
      </div>

      {/* Bottom Col 1–4 (x=72..541, w=469): Scandinavian flush-left mechanics */}
      <div style={{ position: "absolute", left: 72, top: 500, width: 469, display: "flex", flexDirection: "column", gap: 16 }}>
        <div className="h2" style={{ fontSize: 36, color: "var(--ink)" }}>One sentence. One ask.</div>
        <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.48, color: "var(--ink-muted)" }}>
          Tern states its phase in plain English across 6 persisted stages. Raw tool calls and timings stay behind one toggle.
        </p>
        <div style={{ borderTop: "1px solid var(--hair-light-strong)", paddingTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="mono c-crimson" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "-0.02em" }}>
            POST /kill → 200 · 2nd kill → 409
          </div>
          <div className="mono c-brand" style={{ fontSize: 19, fontWeight: 500, letterSpacing: "-0.02em" }}>
            MCP: CANCELLED + KILLED_BY_USER
          </div>
        </div>
      </div>

      {/* Bottom Col 5–6 (x=554..794): Redesigned Nordic Ink-and-Risograph PM-Stop grounded cleanly */}
      <img
        className="spot"
        src={charSrc("pm-stop")}
        alt=""
        style={{ position: "absolute", left: 556, top: 584, width: 242, height: 242 }}
      />

      {/* Bottom Col 7–12 (x=812..1528, w=716, h=356): True Deep Obsidian glass deterministic Stop receipt */}
      <div
        style={{
          position: "absolute",
          left: 812,
          top: 496,
          width: 716,
          height: 356,
          padding: "30px 36px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          color: "var(--paper)",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 28, bottom: 28, width: 4, borderRadius: 2, background: "var(--vermilion)" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="mono c-signal" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>
            TERN · STOP RECEIPT
          </div>
          <div className="mono c-sand" style={{ fontSize: 19, fontWeight: 500 }}>0 SENDS AFTER KILL</div>
        </div>
        <p className="body-mono" style={{ fontSize: 20, lineHeight: 1.5, color: "var(--paper)" }}>
          “Okay, this was killed by the user. I stopped ‘Procure the Alpha 480V main switchgear package’. Nothing further will run or be sent for it. Reason given: Wrong supplier list.”
        </p>
        <div className="mono c-sand" style={{ fontSize: 19, letterSpacing: "-0.02em" }}>
          Built deterministically from receipts — never written by the LLM.
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 8: VOICE (DEAD-CENTERED ORB + SCANDINAVIAN RIGHT GRID) ==================== */
function Slide08({ live }) {
  const specs = [
    {
      kpi: "248–310 ms",
      color: "c-gilt",
      dot: "gilt",
      head: "First audio byte",
      body: "Streaming ElevenLabs Flash v2.5 (5\u00A0committed local Mac E2E runs). Falls back to macOS say, then browser.",
    },
    {
      kpi: "37 ms",
      color: "c-paper",
      dot: "paper",
      head: "Interrupt any time",
      body: "Tap, press Esc, or start typing to stop audio at once (committed local E2E timing).",
    },
    {
      kpi: "11 / 11",
      color: "c-paper",
      dot: "paper",
      head: "No hands needed",
      body: "Pause-to-send with a cancel/edit window; 11\u00A0voice session checks pass (faster-whisper, Groq, or xAI).",
    },
    {
      kpi: "0 spoken POs",
      color: "c-signal",
      dot: "",
      head: "Money stays deliberate",
      body: "A spoken “confirm” never approves spend. Tern requires a typed or tapped confirmation.",
    },
  ];

  return (
    <div className="fg">
      {/* Left acoustic stage: reticle centered at (404, 344) matching pill center (x=72, w=664 -> cx=404) */}
      <AcousticReticle live={live} />

      <div
        className="mono c-sand"
        style={{ position: "absolute", left: 72, top: 674, fontSize: 19, letterSpacing: "0.06em" }}
      >
        ASK TERN, SPEAKING · LIVE CAPTURE
      </div>

      {/* Exact concentric capsule (r=25 inside r=40 glass-pill at x=72, y=716, w=664, h=80 with uniform 15px pad) */}
      <div
        style={{
          position: "absolute",
          left: 87,
          top: 731,
          width: 634,
          height: 50,
          borderRadius: 999,
          clipPath: "inset(0 round 999px)",
          overflow: "hidden",
          background: "#E8EFEA",
        }}
      >
        <img
          src={shotSrc("voice-speaking")}
          alt="Live Ask Tern voice composer showing Message Tern placeholder and glowing active speaking button"
          style={{ width: "100%", height: "100%", display: "block", objectFit: "cover" }}
        />
      </div>

      {/* Right Col 7–12 (x=812..1528, w=716): locked strictly to master y=44 Scandinavian rail */}
      <div
        style={{
          position: "absolute",
          left: 812,
          top: 44,
          right: 72,
          bottom: 42,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        <div>
          <div
            style={{
              borderTop: "1px solid var(--hair-dark-strong)",
              paddingTop: 12,
              marginBottom: 18,
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <div className="kicker" style={{ fontWeight: 600 }}>08 / 10</div>
            <div className="kicker" style={{ color: "var(--muted)" }}>HANDS-FREE VOICE</div>
          </div>
          <h2 className="h1" style={{ fontSize: 58, lineHeight: 1.0 }}>
            Talk to Tern.<br />Hands-free.
          </h2>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            borderTop: "1px solid var(--hair-dark-strong)",
            borderBottom: "1px solid var(--hair-dark-strong)",
          }}
        >
          {specs.map((item, idx) => (
            <div
              key={item.head}
              style={{
                padding: idx % 2 === 0 ? "26px 24px 26px 0" : "26px 0 26px 24px",
                borderLeft: idx % 2 === 1 ? "1px solid var(--hair-dark)" : "none",
                borderBottom: idx < 2 ? "1px solid var(--hair-dark)" : "none",
              }}
            >
              <div className={`kpi ${item.color}`} style={{ fontSize: 42, marginBottom: 10, whiteSpace: "nowrap" }}>
                {item.kpi}
              </div>
              <div className="h2" style={{ fontSize: 22, fontWeight: 600, color: "var(--paper)", marginBottom: 8 }}>
                <span className={`sig-sq ${item.dot}`} />
                {item.head}
              </div>
              <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.44 }}>{item.body}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 9: THE RECEIPTS (UNIFIED 3-COLUMN NORDIC LEDGER) ==================== */
function Slide09() {
  const stats = [
    ["$54,000", "V-A arithmetic error caught in\u00A0printed\u00A0total", "eval T-05 · oracle", "c-gilt", true],
    ["$1", "Leveled totals exact to the dollar, all\u00A03\u00A0bids", "eval T-05 · oracle", "c-gilt", true],
    ["65 kA", "V-B offered vs. 100\u00A0kA required, both\u00A0citations", "eval T-06 · oracle", "c-signal", true],
    ["1 send", "Per vendor after real kill\u00A0-9 mid\u2011send, 10/10\u00A0runs", "eval T-01 · gate", "c-paper", false],
    [<>8<span style={{ margin: "0 10px", color: "var(--muted)" }}>/</span>20</>, "Steps re\u2011run / untouched when Revision\u00A0B\u00A0lands", "eval T-03 · gate", "c-paper", false],
    ["1058", "Non-live tests passed on the submission build, 8\u00A0deselected", "PROGRESS.md · gate", "c-paper", false],
  ];

  return (
    <div className="fg nordic-frame">
      <div>
        <NordicTopRail index="09" section="VERIFIED RECEIPTS" right="SYNTHETIC ALPHA FIXTURE & ORACLE" />
        <div className="nordic-grid" style={{ alignItems: "end" }}>
          <h2 className="h1" style={{ gridColumn: "1 / span 8", fontSize: 52 }}>
            The receipts: what the evals prove.
          </h2>
          <p className="body-mono" style={{ gridColumn: "9 / span 4", fontSize: 19, textAlign: "right", lineHeight: 1.38 }}>
            Exact commands &amp; sources in speaker notes.
          </p>
        </div>
      </div>

      {/* 3x2 proof ledger strictly on 3 exact 4-col spans (Col 1–4, 5–8, 9–12) */}
      <div className="nordic-grid" style={{ borderTop: "1px solid var(--hair-dark-strong)" }}>
        {stats.map(([val, desc, src, col, hero], idx) => {
          const colIdx = idx % 3;
          return (
            <div
              key={src + idx}
              style={{
                gridColumn: `${colIdx * 4 + 1} / span 4`,
                padding: colIdx === 0 ? "22px 20px 20px 0" : colIdx === 2 ? "22px 0 20px 22px" : "22px 20px 20px 22px",
                borderLeft: colIdx > 0 ? "1px solid var(--hair-dark)" : "none",
                borderBottom: idx < 3 ? "1px solid var(--hair-dark)" : "none",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                minHeight: 204,
              }}
            >
              <div>
                <div className={`kpi ${col}`} style={{ fontSize: hero ? 68 : 58, marginBottom: 10 }}>{val}</div>
                <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.4, color: "var(--paper)" }}>{desc}</p>
              </div>
              <div className="mono c-sand" style={{ fontSize: 19, marginTop: 12 }}>{src}</div>
            </div>
          );
        })}
      </div>

      {/* Bottom telemetry locked to the EXACT SAME 3 x 4-col vertical grid lines as the matrix above */}
      <div className="nordic-grid" style={{ borderTop: "1px solid var(--hair-dark-strong)", paddingTop: 20 }}>
        <div style={{ gridColumn: "1 / span 4", paddingRight: 16 }}>
          <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 8 }}>COST</div>
          <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.44, color: "var(--paper)" }}>
            Replay: <strong>$0.00</strong> (0 paid calls).<br />
            Live: <span className="c-gilt" style={{ fontWeight: 600 }}>ESTIMATE ~$1.09/flagship run</span> (list prices, not measured). Live measured: INCONCLUSIVE.
          </p>
        </div>
        <div style={{ gridColumn: "5 / span 4", borderLeft: "1px solid var(--hair-dark)", paddingLeft: 22, paddingRight: 16 }}>
          <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 8 }}>SPEED</div>
          <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.44, color: "var(--paper)" }}>
            Both demo jobs end to end:<br />
            <strong>72.5 s</strong> <span className="muted">(single replay run)</span>.
          </p>
        </div>
        <div style={{ gridColumn: "9 / span 4", borderLeft: "1px solid var(--hair-dark)", paddingLeft: 22 }}>
          <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 8 }}>MODELS</div>
          <p className="body-mono" style={{ fontSize: 19, letterSpacing: "-0.028em", lineHeight: 1.44, color: "var(--paper)" }}>
            claude-sonnet-5-5 · haiku-5-5 · opus-5-5<br />
            gpt-6.1-terra · gpt-5.4-mini<br />
            whisper tiny.en · ElevenLabs Flash v2.5
          </p>
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 10: WHY IT WINS + TEAM TERNER. ==================== */
function Slide10() {
  const weights = [
    [40, "Accuracy", "Oracle-exact $1 totals, $54k catch, V-B 65\u00A0kA critical\u00A0spec\u00A0miss."],
    [30, "Customer value", "PM sets goal & approves plan, reminder, award — not 4\u00A0bids\u00A0by\u00A0hand."],
    [20, "Trustworthiness", "Every figure cited, no invented vendors, human approval, one\u2011tap\u00A0stop."],
    [10, "Build quality", "One command: make demo. 1058 tests in the non-live\u00A0gate."],
  ];
  const shipped = [
    "Identity & RBAC",
    "Gmail MCP + quarantine",
    "Backup & restore",
    "Uncertain-send reconciliation",
    "PO lifecycle (61 tools / 12 servers)",
    "Adaptive planning",
    "Kaya MCP interop pack",
  ];

  return (
    <div className="fg nordic-frame">
      {/* Top 12-col Nordic index rail (leaves right Col 11–12 open for brushed titanium wings) */}
      <div>
        <div className="nordic-rail" style={{ marginBottom: 14, width: 1260 }}>
          <div className="kicker" style={{ gridColumn: "1 / span 2", fontWeight: 600 }}>10 / 10</div>
          <div className="kicker" style={{ gridColumn: "3 / span 10", color: "var(--muted)" }}>WHY TERN WINS</div>
        </div>
        <h2 className="h1" style={{ fontSize: 52, lineHeight: 1.02, maxWidth: 1240 }}>
          Built for the weeks Amber can’t babysit.
        </h2>
      </div>

      {/* Main 12-col split: Col 1–6 judging weights | Col 7–12 shipped chips, next & thesis */}
      <div className="nordic-grid" style={{ alignItems: "stretch", marginTop: 10 }}>
        <div style={{ gridColumn: "1 / span 6", paddingRight: 16 }}>
          <div className="mono c-sand" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 16 }}>
            KAYA’S JUDGING WEIGHTS
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {weights.map(([pct, label, desc]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                  <span className="kpi c-gilt" style={{ fontSize: 38, minWidth: 88 }}>{pct}%</span>
                  <span className="h2" style={{ fontSize: 24, fontWeight: 600, color: "var(--paper)" }}>{label}</span>
                </div>
                <div style={{ width: "100%", height: 5, background: "rgba(247,243,236,0.16)", borderRadius: 2, overflow: "hidden" }}>
                  <div style={{ width: `${(pct / 40) * 100}%`, height: "100%", background: "var(--gilt)", borderRadius: 2 }} />
                </div>
                <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.38, marginTop: 2 }}>{desc}</p>
              </div>
            ))}
          </div>
        </div>

        <div
          style={{
            gridColumn: "7 / span 6",
            borderLeft: "1px solid var(--hair-dark-strong)",
            paddingLeft: 32,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div className="mono c-gilt" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 12 }}>
              SHIPPED BEYOND ROUND 1
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {shipped.map((item) => (
                <span
                  key={item}
                  className="mono"
                  style={{
                    fontSize: 19,
                    letterSpacing: "-0.02em",
                    color: "var(--paper)",
                    background: "rgba(18, 14, 16, 0.56)",
                    border: "1px solid rgba(247, 243, 236, 0.28)",
                    borderRadius: 6,
                    padding: "5px 12px",
                    lineHeight: 1.25,
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 16 }}>
            <div className="mono c-sand" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em", marginBottom: 6 }}>
              NEXT
            </div>
            <p className="body-mono" style={{ fontSize: 19, lineHeight: 1.44, color: "var(--paper)" }}>
              Variant suite with a held-out split for accuracy benchmarks, and a live cost run with a production key.
            </p>
          </div>

          <div style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 16 }}>
            <div className="h2" style={{ fontSize: 32, color: "var(--paper)", lineHeight: 1.18 }}>
              One goal in. A cited packet out.<br />
              <span className="c-gilt">Nothing sent twice.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom 12-col Scandinavian footer with Team Terner. + members + repo + Kaya disclaimer */}
      <div style={{ borderTop: "1px solid var(--hair-dark-strong)", paddingTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="nordic-grid" style={{ alignItems: "baseline" }}>
          <div style={{ gridColumn: "1 / span 7", fontSize: 20, color: "var(--paper)", letterSpacing: "-0.015em" }}>
            <span className="h2 c-gilt" style={{ fontSize: 24, fontWeight: 700, marginRight: 10 }}>Terner.</span>
            <span className="mono c-sand" style={{ fontSize: 19, marginRight: 10 }}>—</span>
            <span className="mono" style={{ fontSize: 19, color: "var(--paper)", fontWeight: 500 }}>
              Manya Kaistha · P J Vishal
            </span>
          </div>
          <div className="mono c-sand" style={{ gridColumn: "8 / span 5", textAlign: "right", fontSize: 19 }}>
            github.com/manyakaistha/amber-computer
          </div>
        </div>
        <div className="body-mono" style={{ fontSize: 19, lineHeight: 1.32, color: "var(--muted)" }}>
          MCP-compatible, independent implementation; not affiliated with or endorsed by Kaya or its Amber product. Synthetic data.
        </div>
      </div>
    </div>
  );
}

const SLIDE_COMPONENTS = [
  Slide01,
  Slide02,
  Slide03,
  Slide04,
  Slide05,
  Slide06,
  Slide07,
  Slide08,
  Slide09,
  Slide10,
];

export function SlideContent({ n, live }) {
  const Comp = SLIDE_COMPONENTS[n - 1];
  return Comp ? <Comp live={live} /> : null;
}
