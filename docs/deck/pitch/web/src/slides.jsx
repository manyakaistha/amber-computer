// 10 bespoke, investor-grade slide layouts for Tern ("Mineral & Abyss" v3 — Round 2 Final Polish).
// Every number matches FACTS.md and build/notes.mjs. All text >= 19px (>= 14.25pt at 1600x900).
import React, { useEffect, useRef } from "react";

const ROOT = "..";
const charSrc = (name) => `${ROOT}/art/characters/${name}.svg`;
const shotSrc = (key) => `${ROOT}/assets/screens/crops/${key}.png`;

// Precision 29-bar dual-crest acoustic speech waveform + concentric rings for Slide 8.
// Centered at (404, 344) to match GRADIENT.acoustic sphere centroid; tether lands dead-center on voice button (bx=648).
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
  // Exact 45 deg point on r=208 ring: (551, 491)
  const ox = 551;
  const oy = 491;
  // Exact center of the glowing cyan voice button inside 602x48 concentric composer pill at left=111
  const bx = 646;

  return (
    <svg
      width="800"
      height="720"
      viewBox="0 0 800 720"
      style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
      aria-hidden="true"
    >
      {/* Concentric acoustic pulse rings */}
      <circle cx={cx} cy={cy} r="244" fill="none" stroke="#5EEAD4" strokeOpacity="0.16" strokeWidth="1.2" />
      <circle
        cx={cx}
        cy={cy}
        r="208"
        fill="none"
        stroke="#FFB03A"
        strokeOpacity="0.44"
        strokeWidth="1.4"
        strokeDasharray="96 22 170 28"
        strokeLinecap="round"
      />
      <circle
        cx={cx}
        cy={cy}
        r="174"
        fill="none"
        stroke="#5EEAD4"
        strokeOpacity="0.66"
        strokeWidth="1.6"
        strokeDasharray="136 16 68 14 204 20"
        strokeLinecap="round"
      />
      {/* Crisp inner equatorial reticle */}
      <circle cx={cx} cy={cy} r="144" fill="none" stroke="#F2EFE9" strokeOpacity="0.26" strokeWidth="1" />
      <line x1={cx - 156} y1={cy} x2={cx - 144} y2={cy} stroke="#5EEAD4" strokeOpacity="0.76" strokeWidth="1.6" />
      <line x1={cx + 144} y1={cy} x2={cx + 156} y2={cy} stroke="#5EEAD4" strokeOpacity="0.76" strokeWidth="1.6" />

      {/* 29-bar dual-crest voice equalizer (pure warm-white bars with subtle edge taper) */}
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
            fill="#F2EFE9"
            fillOpacity={(0.96 - dist * 0.42).toFixed(2)}
          />
        );
      })}

      {/* Exact geometric signal tether from r=208 ring (551, 491) dead-center into voice button (x=648) */}
      <path
        d={`M${ox} ${oy} L${bx} ${oy + 36} L${bx} 690`}
        fill="none"
        stroke="#5EEAD4"
        strokeOpacity="0.58"
        strokeWidth="1.6"
        strokeDasharray="5 6"
      />
      <circle cx={ox} cy={oy} r="4.5" fill="#FFB03A" />
      <circle cx={bx} cy="690" r="4.5" fill="#5EEAD4" />
    </svg>
  );
}

/* ==================== SLIDE 1: COVER ==================== */
function Slide01() {
  return (
    <div className="fg" style={{ padding: "52px 96px 52px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <div style={{ maxWidth: 810, paddingTop: 28 }}>
        <div className="kicker" style={{ marginBottom: 28 }}>KAYA AI GRAND CHALLENGE · TRACK 01</div>
        <h1 className="h1" style={{ fontSize: 164, fontWeight: 600, letterSpacing: "-0.012em", lineHeight: 0.9, marginBottom: 30 }}>
          Te<span style={{ marginRight: "0.025em" }}>r</span>n
        </h1>
        <p style={{ fontSize: 40, fontWeight: 500, lineHeight: 1.18, letterSpacing: "-0.015em", margin: "0 0 40px", color: "#F2EFE9" }}>
          The crew <span className="c-amber">Amber</span> calls<br />when the job takes weeks.
        </p>

        <div style={{ borderTop: "1px solid var(--hair-dark-strong)", paddingTop: 28, maxWidth: 790 }}>
          <div style={{ fontSize: 22, lineHeight: 1.44, color: "var(--muted)", textWrap: "balance" }}>
            A durable MCP harness of AI agents.{" "}
            <strong style={{ color: "#F2EFE9", fontWeight: 500 }}>One plain-English goal in</strong>, a{" "}
            <strong style={{ color: "#F2EFE9", fontWeight: 500 }}>cited award packet &amp; draft PO out</strong> — every email and ERP write runs once.
          </div>
        </div>
      </div>

      <div style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 20 }}>
        <div style={{ fontSize: 19, color: "var(--muted)", lineHeight: 1.35 }}>
          MCP-compatible, independent implementation. Not affiliated with or endorsed by Kaya or its Amber product. All project data is synthetic.
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 2: THE PROBLEM ==================== */
function Slide02() {
  const rows = [
    {
      metric: <>4 vendors</>,
      color: "c-amber",
      head: "Weeks of waiting",
      body: "RFQs, reminders, late replies, and a revised quote mid\u2011flight. Unsolicited V\u2011X is never contacted.",
    },
    {
      metric: <>$54,000</>,
      color: "c-amber",
      head: "Evidence hides in the details",
      body: "A $54,000 arithmetic error in one vendor’s printed total; 65\u00A0kAIC offered where the spec requires 100\u00A0kA.",
    },
    {
      metric: <><span className="z0">0</span> undo</>,
      color: "c-coral",
      head: "Some mistakes can’t be undone",
      body: "In\u2011memory agents forget across restarts and re\u2011send RFQs or commit duplicate POs after a crash.",
    },
  ];

  return (
    <div className="fg" style={{ padding: "52px 96px 52px", display: "grid", gridTemplateColumns: "612px 1fr", gap: 52, alignItems: "stretch" }}>
      {/* Left tension column: 2-line title + enlarged mascot/spec aligned cleanly */}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 14 }}>02 / THE PROBLEM</div>
          <h2 className="h1" style={{ fontSize: 49, lineHeight: 1.06, marginBottom: 22 }}>
            One switchgear package.<br />Months of mess.
          </h2>
          <p className="muted" style={{ fontSize: 21, lineHeight: 1.44, margin: 0, maxWidth: 530 }}>
            Long-lead construction procurement spans weeks of PDFs, spreadsheets, emails, and non-negotiable deadlines.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 24, paddingBottom: 14 }}>
          <img className="spot" src={charSrc("amber-juggle")} alt="" style={{ width: 256, height: 256, marginLeft: -12 }} />
          <div style={{ borderLeft: "2px solid var(--amber)", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 }}>
            <div className="mono c-amber" style={{ fontSize: 19, fontWeight: 600 }}>SWG-480V-DC02</div>
            <div className="mono" style={{ fontSize: 19, lineHeight: 1.52, color: "#D4E0DE" }}>
              Spec 26 23 00 (UL 1558)<br />
              Budget cap $1.45M<br />
              Order 2027-03-15<br />
              On site 2027-12-01
            </div>
          </div>
        </div>
      </div>

      {/* Right 3 unboxed open signal rows — crisp single-line metrics, zero kA. orphan */}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center" }}>
        {rows.map((r, idx) => (
          <div
            key={r.head}
            style={{
              display: "grid",
              gridTemplateColumns: "242px 1fr",
              gap: 24,
              alignItems: "baseline",
              padding: "40px 0",
              borderTop: "1px solid var(--hair-dark-strong)",
              borderBottom: idx === rows.length - 1 ? "1px solid var(--hair-dark-strong)" : "none",
            }}
          >
            <div className={`kpi ${r.color}`} style={{ fontSize: 46, whiteSpace: "nowrap" }}>{r.metric}</div>
            <div>
              <div style={{ fontSize: 24, fontWeight: 600, marginBottom: 10, color: "#F2EFE9" }}>{r.head}</div>
              <div className="muted" style={{ fontSize: 20, lineHeight: 1.44 }}>{r.body}</div>
            </div>
          </div>
        ))}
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
    ["Remembers", "durable event log"],
    ["Sends once", "idempotency ledger"],
    ["Shows its work", "file, page and box"],
    ["Asks first", "human approval"],
  ];

  return (
    <div className="fg">
      {/* Localized warm amber halo strictly behind Amber character */}
      <div
        style={{
          position: "absolute",
          left: 16,
          top: 320,
          width: 300,
          height: 300,
          borderRadius: "50%",
          background: "radial-gradient(circle, rgba(255,176,58,0.22) 0%, rgba(255,176,58,0) 70%)",
          pointerEvents: "none",
        }}
      />

      {/* Header locked to master y=52 baseline */}
      <div style={{ position: "absolute", left: 96, top: 52, width: 820 }}>
        <div className="kicker" style={{ marginBottom: 14 }}>03 / AMBER, THE CALLER · TERN, THE CREW</div>
        <h2 className="h1" style={{ fontSize: 54, lineHeight: 1.04 }}>
          Amber delegates.<br />Tern does the weeks.
        </h2>
      </div>

      {/* Amber spot art cleanly separated from ember glass card (x:296, y:312, w:604, h:296) */}
      <img
        className="spot"
        src={charSrc("amber-talk")}
        alt=""
        style={{ position: "absolute", left: 44, top: 348, width: 236, height: 236 }}
      />
      <div
        style={{
          position: "absolute",
          left: 296,
          top: 312,
          width: 604,
          height: 296,
          padding: "28px 34px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 20,
        }}
      >
        <div className="mono" style={{ fontSize: 19, color: "var(--amber-soft)", letterSpacing: "0.08em" }}>
          AMBER → OVER MCP
        </div>
        <div style={{ fontSize: 23, lineHeight: 1.44, fontWeight: 400, color: "#F2EFE9" }}>
          “Get the 480V main switchgear package for Project Alpha ordered by{" "}
          <span className="c-amber">2027-03-15</span>, within <span className="c-amber">$1.45M</span> … level the bids, check the spec, forecast delivery risk … prepare the award packet and a draft PO.”
        </div>
      </div>

      {/* Right protocol surface: giant 9 + crisp 2-col mono tool index */}
      <div style={{ position: "absolute", left: 956, top: 52, width: 548 }}>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 24, marginBottom: 28 }}>
          <div className="kpi c-sea" style={{ fontSize: 128, lineHeight: 0.84 }}>9</div>
          <div style={{ paddingBottom: 8 }}>
            <div className="mono c-sea" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.06em" }}>INBOUND MCP TOOLS</div>
            <div className="muted" style={{ fontSize: 20, lineHeight: 1.38, marginTop: 6 }}>
              Everything Amber needs to drive a multi-week job — UI&nbsp;optional.
            </div>
          </div>
        </div>

        <div
          style={{
            borderTop: "1px solid var(--hair-dark-strong)",
            paddingTop: 26,
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "16px 34px",
          }}
        >
          {tools.map((t) => (
            <div key={t} className="mono c-sea" style={{ fontSize: 19, lineHeight: 1.25 }}>{t}</div>
          ))}
        </div>
      </div>

      {/* Bottom 4 unboxed hairline columns */}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 686,
          borderTop: "1px solid var(--hair-dark-strong)",
          paddingTop: 30,
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 32,
        }}
      >
        {needs.map(([title, sub]) => (
          <div key={title}>
            <div style={{ fontSize: 24, fontWeight: 600, color: "#F2EFE9", marginBottom: 8 }}>{title}</div>
            <div className="mono" style={{ fontSize: 19, color: "#C9D6D4" }}>{sub}</div>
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
    <div className="fg" style={{ padding: "52px 96px 52px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      {/* Top header locked to y=52 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 14 }}>04 / HOW IT WORKS</div>
          <h2 className="h1" style={{ fontSize: 54, lineHeight: 1.02 }}>
            One goal in. A cited packet out.
          </h2>
        </div>
        <img className="spot" src={charSrc("tern-fly")} alt="" style={{ width: 152, height: 152, marginTop: -18 }} />
      </div>

      {/* Middle: 4 labeled specialist crew bracketed cleanly into Station 03 */}
      <div style={{ position: "relative", paddingTop: 174 }}>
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
          <div style={{ display: "flex", alignItems: "flex-end", gap: 30 }}>
            {crew.map(([file, label]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <img className="spot" src={charSrc(file)} alt="" style={{ width: 120, height: 120 }} />
                <div className="mono c-sea" style={{ fontSize: 19 }}>{label}</div>
              </div>
            ))}
          </div>
          {/* Subtle architectural bracket linking quartet directly into Node 03 */}
          <div style={{ width: 470, height: 10, borderBottom: "1px solid rgba(255,176,58,0.45)", borderLeft: "1px solid rgba(255,176,58,0.45)", borderRight: "1px solid rgba(255,176,58,0.45)", borderRadius: "0 0 6px 6px", marginTop: 6 }} />
          <div style={{ width: 1.5, height: 14, background: "rgba(255,176,58,0.65)" }} />
        </div>

        {/* Continuous horizontal DAG spine trimmed strictly from node 01 center (10%) to node 05 center (90%) */}
        <div
          style={{
            position: "absolute",
            left: "10%",
            right: "10%",
            top: 208,
            height: 2,
            background: "linear-gradient(90deg, rgba(94,234,212,0.34), rgba(255,176,58,0.8) 50%, rgba(94,234,212,0.48))",
          }}
        />

        <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 20, position: "relative" }}>
          {steps.map(([num, head, desc, active]) => (
            <div key={num} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
              <div
                className="mono"
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 23,
                  fontWeight: 600,
                  background: active ? "#1E1910" : "#0B1C20",
                  border: active ? "2px solid var(--amber)" : "1.5px solid rgba(94,234,212,0.55)",
                  color: active ? "var(--amber)" : "#F2EFE9",
                  marginBottom: 20,
                }}
              >
                {num}
              </div>
              <div style={{ fontSize: 24, fontWeight: 600, color: active ? "var(--amber)" : "#F2EFE9", marginBottom: 8 }}>{head}</div>
              <div className="muted" style={{ fontSize: 20, lineHeight: 1.36, maxWidth: 244, textWrap: "balance" }}>{desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom: Top-aligned Revision B rail with crisp un-mitered absolute amber bar */}
      <div
        style={{
          position: "relative",
          borderTop: "1px solid var(--hair-dark-strong)",
          padding: "24px 0 4px 32px",
          display: "grid",
          gridTemplateColumns: "420px 1fr",
          gap: 44,
          alignItems: "start",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 22, bottom: 4, width: 4, borderRadius: 2, background: "var(--amber)" }} />
        <div>
          <div className="mono c-amber" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 8 }}>GATE T-03 · ORACLE TEST</div>
          <div className="h2 c-amber" style={{ fontSize: 33, lineHeight: 1.12 }}>
            Revision B lands{" "}
            <span style={{ whiteSpace: "nowrap" }}>mid-flight.</span>
          </div>
        </div>
        <div>
          <div className="kpi" style={{ fontSize: 31, color: "#F2EFE9", marginBottom: 10, wordSpacing: "0.08em" }}>
            <span className="c-amber">8</span> re-run
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-sea">3</span> satisfied
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-sea">3</span> pending
            <span style={{ margin: "0 12px", color: "var(--muted)" }}>·</span>
            <span className="c-paper">20</span> untouched
          </div>
          <div className="muted" style={{ fontSize: 20, lineHeight: 1.4 }}>
            Tern re-runs only what changed, matching the oracle. Pre-revision approval is refused&nbsp;(
            <span className="mono c-coral" style={{ fontSize: 19, whiteSpace: "nowrap" }}>STALE_NONCE</span>).
          </div>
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
      proof: <>1 send / vendor</>,
      tag: "T-01 · 10/10 KILL -9",
      color: "c-amber",
      body: "Every email, ERP, and vault write passes an idempotency ledger. Verified under real SIGKILL.",
    },
    {
      char: "crew-scout",
      title: "Always cited",
      proof: <>File · Page · Box</>,
      tag: "T-04 · PYTHON MATH",
      color: "c-sea",
      body: "Click any figure to open the source PDF right there. Totals and dates run in Python, never an LLM.",
    },
    {
      char: "pm-approve",
      title: "You approve",
      proof: <>DRAFT PO</>,
      tag: "STALE_NONCE · T-08",
      color: "c-paper",
      body: "Approvals bind to the shown packet; unsolicited V-X is refused. Tern drafts the PO, humans issue it.",
    },
    {
      char: "prop-stop-button",
      title: "One-click stop",
      proof: <><span className="z0">0</span> sends after</>,
      tag: "POST /kill · MCP",
      color: "c-coral",
      body: "Cancels running LLM and MCP calls at once. Nothing is sent after stop, and Amber is told over MCP.",
    },
  ];

  return (
    <div className="fg" style={{ padding: "52px 96px 52px", display: "flex", flexDirection: "column" }}>
      <div>
        <div className="kicker" style={{ marginBottom: 14 }}>05 / TRUST BY CONSTRUCTION</div>
        <h2 className="h1" style={{ fontSize: 54 }}>Four promises, each backed by a test.</h2>
      </div>

      {/* Balanced 4 vertical pillars — generous top/bottom rhythm, aligned baselines */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", marginTop: 58, borderTop: "1px solid var(--hair-dark-strong)" }}>
        {pillars.map((p, idx) => (
          <div
            key={p.title}
            style={{
              padding: idx === 0 ? "36px 28px 28px 0" : idx === 3 ? "36px 14px 28px 28px" : "36px 28px 28px",
              borderLeft: idx > 0 ? "1px solid var(--hair-dark)" : "none",
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-start",
            }}
          >
            <img className="spot" src={charSrc(p.char)} alt="" style={{ width: 184, height: 184, marginBottom: 24, marginLeft: -6 }} />
            <div style={{ fontSize: 24, fontWeight: 600, color: p.color === "c-coral" ? "var(--coral)" : "#F2EFE9", marginBottom: 12 }}>
              {p.title}
            </div>
            <div className={`kpi ${p.color}`} style={{ fontSize: 36, marginBottom: 12 }}>{p.proof}</div>
            <div className="mono c-sea" style={{ fontSize: 19, paddingBottom: 22, borderBottom: "1px solid var(--hair-dark)", marginBottom: 22 }}>
              {p.tag}
            </div>
            <div className="muted" style={{ fontSize: 20, lineHeight: 1.46 }}>{p.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ==================== SLIDE 6: MISSION CONTROL (LIGHT MINERAL PORCELAIN) ==================== */
function Slide06() {
  return (
    <div className="fg light">
      {/* Top header locked to master y=52 */}
      <div style={{ position: "absolute", left: 96, right: 96, top: 44, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 8 }}>06 / MISSION CONTROL</div>
          <h2 className="h1" style={{ fontSize: 50, color: "var(--ink)" }}>Watch, check, decide.</h2>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 19,
            color: "var(--pine-brand)",
            border: "1px solid rgba(18,69,71,0.26)",
            background: "rgba(255,255,255,0.78)",
            borderRadius: 999,
            padding: "8px 18px",
            marginBottom: 4,
          }}
        >
          OPTIONAL UI · AMBER DRIVES TERN OVER MCP ALONE
        </div>
      </div>

      {/* Exact concentric rounded container (r=18 inside r=30 glass with 12px pad) with seamless #FCFDFB interior */}
      <div
        style={{
          position: "absolute",
          left: 125,
          top: 158,
          width: 1350,
          height: 620,
          borderRadius: 18,
          clipPath: "inset(0 round 18px)",
          overflow: "hidden",
          background: "#FCFDFB",
          padding: "14px 20px",
          boxShadow: "0 1px 4px rgba(11,31,33,0.08)",
        }}
      >
        <img
          src={shotSrc("decide-hero")}
          alt="Mission Control purchase order draft for Meridian Power Systems ($1,294,350), quote comparisons, and verified evidence excerpts"
          style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "top center", display: "block" }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 16,
            background: "linear-gradient(to bottom, rgba(252,253,251,0), rgba(252,253,251,0.9))",
            pointerEvents: "none",
          }}
        />
      </div>

      {/* Equal-rhythm single-line bottom 3-column inline telemetry bar */}
      <div
        style={{
          position: "absolute",
          left: 96,
          right: 96,
          top: 816,
          borderTop: "1px solid var(--hair-light)",
          paddingTop: 16,
          display: "grid",
          gridTemplateColumns: "1.12fr 0.94fr 0.94fr",
          gap: 28,
        }}
      >
        <div style={{ fontSize: 19, lineHeight: 1.3, whiteSpace: "nowrap" }}>
          <span className="mono c-pine" style={{ fontWeight: 600 }}>DECIDE</span>{" "}
          <span className="muted">$1,294,350 PO · $1,318,350 leveled</span>
        </div>
        <div style={{ fontSize: 19, lineHeight: 1.3, whiteSpace: "nowrap" }}>
          <span className="mono c-pine" style={{ fontWeight: 600 }}>WATCH</span>{" "}
          <span className="muted">41 of 43 steps · waiting on you</span>
        </div>
        <div style={{ fontSize: 19, lineHeight: 1.3, whiteSpace: "nowrap", textAlign: "right" }}>
          <span className="mono c-pine" style={{ fontWeight: 600 }}>LEDGER</span>{" "}
          <span className="muted">Every RFQ once · click any figure</span>
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 7: ACTIVITY + ONE-TAP STOP (LIGHT MINERAL PORCELAIN) ==================== */
function Slide07() {
  return (
    <div className="fg light">
      {/* Top header matching Slide 6 pill accessory style */}
      <div style={{ position: "absolute", left: 96, right: 96, top: 44, display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 8 }}>07 / LIVE ACTIVITY &amp; STOP</div>
          <h2 className="h1" style={{ fontSize: 50, color: "var(--ink)" }}>Watch it work. Stop it in one tap.</h2>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 19,
            color: "var(--pine-brand)",
            border: "1px solid rgba(18,69,71,0.26)",
            background: "rgba(255,255,255,0.78)",
            borderRadius: 999,
            padding: "8px 18px",
            marginBottom: 4,
          }}
        >
          REV A MOMENT · COBALT BEFORE MERIDIAN REV B
        </div>
      </div>

      {/* Wide Activity screenshot inside concentric rounded container (r=18 inside r=30 glass, seamless card gradient) */}
      <div
        style={{
          position: "absolute",
          left: 96,
          top: 160,
          width: 1408,
          height: 290,
          borderRadius: 18,
          clipPath: "inset(0 round 18px)",
          overflow: "hidden",
          background: "linear-gradient(90deg, #F7F1E5 0%, #FBF9F4 50%, #FCFDFB 100%)",
          padding: "16px 26px",
          boxShadow: "0 1px 4px rgba(11,31,33,0.08)",
        }}
      >
        <img
          src={shotSrc("activity")}
          alt="Live Activity page showing Waiting on you: approve the award to Cobalt Switchgear Co., Review and decide, Stop, and six-phase stepper"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block",
          }}
        />
      </div>

      {/* Bottom left: concise mechanics beside editorial PM-Stop spot art */}
      <div style={{ position: "absolute", left: 96, top: 512, width: 428, display: "flex", flexDirection: "column", gap: 18 }}>
        <div className="h2" style={{ fontSize: 34, color: "var(--ink)" }}>One sentence. One ask.</div>
        <div style={{ fontSize: 20, lineHeight: 1.44, color: "var(--ink-muted)" }}>
          Tern states its phase in plain English across 6 persisted stages. Raw tool calls and timings stay behind one toggle.
        </div>
        <div style={{ borderTop: "1px solid var(--hair-light)", paddingTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="mono c-crimson" style={{ fontSize: 19, fontWeight: 600 }}>POST /kill → 200 · 2nd kill → 409</div>
          <div className="mono c-pine" style={{ fontSize: 19, fontWeight: 500 }}>
            MCP: CANCELLED + KILLED_BY_USER
          </div>
        </div>
      </div>

      <img
        className="spot"
        src={charSrc("pm-stop")}
        alt=""
        style={{ position: "absolute", left: 548, top: 576, width: 244, height: 244 }}
      />

      {/* Bottom right: True Deep Obsidian glass deterministic Stop receipt */}
      <div
        style={{
          position: "absolute",
          left: 820,
          top: 506,
          width: 684,
          height: 334,
          padding: "30px 36px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          color: "#F2EFE9",
        }}
      >
        <div style={{ position: "absolute", left: 0, top: 28, bottom: 28, width: 4, borderRadius: 2, background: "var(--coral)" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div className="mono c-coral" style={{ fontSize: 19, fontWeight: 600, letterSpacing: "0.08em" }}>
            TERN · STOP RECEIPT
          </div>
          <div className="mono c-sea" style={{ fontSize: 19, fontWeight: 500 }}>0 SENDS AFTER KILL</div>
        </div>
        <div style={{ fontSize: 23, lineHeight: 1.44, color: "#F2EFE9" }}>
          “Okay, this was killed by the user. I stopped ‘Procure the Alpha 480V main switchgear package’. Nothing further will run or be sent for it. Reason given: Wrong supplier list.”
        </div>
        <div className="mono" style={{ fontSize: 19, color: "#C9D8D6" }}>
          Built deterministically from receipts — never written by the LLM.
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 8: VOICE (DEAD-CENTERED ORB + UNCLIPPED COMPOSER) ==================== */
function Slide08({ live }) {
  const specs = [
    {
      kpi: <>248–310 ms</>,
      color: "c-amber",
      head: "First audio byte",
      body: "Streaming ElevenLabs Flash v2.5 (5\u00A0committed local Mac E2E runs). Falls back to macOS say, then browser.",
    },
    {
      kpi: <>37 ms</>,
      color: "c-sea",
      head: "Interrupt any time",
      body: "Tap, press Esc, or start typing to stop audio at once (committed local E2E timing).",
    },
    {
      kpi: <>11 / 11</>,
      color: "c-paper",
      head: "No hands needed",
      body: "Pause-to-send with a cancel/edit window; 11\u00A0voice session checks pass (faster-whisper, Groq, or xAI).",
    },
    {
      kpi: <><span className="z0">0</span> spoken POs</>,
      color: "c-coral",
      head: "Money stays deliberate",
      body: "A spoken “confirm” never approves spend. Tern requires a typed or tapped confirmation.",
    },
  ];

  return (
    <div className="fg">
      {/* Left acoustic stage: concentric reticle + 29-bar waveform dead-centered over ShaderGradient sphere at (404, 344) */}
      <AcousticReticle live={live} />

      <div className="mono c-sea" style={{ position: "absolute", left: 96, top: 652, fontSize: 19, letterSpacing: "0.08em" }}>
        ASK TERN, SPEAKING · LIVE CAPTURE
      </div>

      {/* Exact concentric capsule (r=24 inside r=39 glass-pill with uniform 15px pad on all 4 sides) */}
      <div
        style={{
          position: "absolute",
          left: 111,
          top: 711,
          width: 602,
          height: 48,
          borderRadius: 999,
          clipPath: "inset(0 round 999px)",
          overflow: "hidden",
          background: "#E8EFEA",
        }}
      >
        <img
          src={shotSrc("voice-speaking")}
          alt="Live Ask Tern voice composer showing Message Tern placeholder and glowing active speaking button"
          style={{
            width: "100%",
            height: "100%",
            display: "block",
            objectFit: "cover",
          }}
        />
      </div>

      {/* Right column locked to master y=52 */}
      <div style={{ position: "absolute", left: 792, top: 52, right: 96, bottom: 52, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 14 }}>08 / HANDS-FREE VOICE</div>
          <h2 className="h1" style={{ fontSize: 54, lineHeight: 1.02 }}>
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
                padding: idx % 2 === 0 ? "28px 28px 28px 0" : "28px 0 28px 28px",
                borderLeft: idx % 2 === 1 ? "1px solid var(--hair-dark)" : "none",
                borderBottom: idx < 2 ? "1px solid var(--hair-dark)" : "none",
              }}
            >
              <div className={`kpi ${item.color}`} style={{ fontSize: 42, marginBottom: 10 }}>{item.kpi}</div>
              <div style={{ fontSize: 22, fontWeight: 600, color: "#F2EFE9", marginBottom: 8 }}>{item.head}</div>
              <div className="muted" style={{ fontSize: 19, lineHeight: 1.42 }}>{item.body}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 9: THE RECEIPTS (ZERO ORPHANS + SEMANTIC COLOR) ==================== */
function Slide09() {
  const stats = [
    ["$54,000", "V-A arithmetic error caught in printed total", "eval T-05 · oracle", "c-amber", true],
    ["$1", "Leveled totals exact to the dollar, all 3\u00A0bids", "eval T-05 · oracle", "c-amber", true],
    ["65 kA", "V-B offered vs. 100\u00A0kA required, both citations", "eval T-06 · oracle", "c-coral", true],
    ["1 send", "Per vendor after real kill\u00A0-9 mid\u2011send, 10/10 runs", "eval T-01 · gate", "c-sea", false],
    [<>8<span style={{ margin: "0 10px", color: "var(--muted)" }}>/</span>20</>, "Steps re\u2011run / untouched when Revision\u00A0B\u00A0lands", "eval T-03 · gate", "c-sea", false],
    ["850", "Non-live tests passed on integrated build, 8\u00A0deselected", "PROGRESS.md · gate", "c-sea", false],
  ];

  return (
    <div className="fg" style={{ padding: "52px 96px 52px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      {/* Header locked to y=52 */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <div className="kicker" style={{ marginBottom: 10 }}>09 / VERIFIED RECEIPTS</div>
          <h2 className="h1" style={{ fontSize: 52 }}>The receipts: what the evals prove.</h2>
        </div>
        <div className="muted" style={{ fontSize: 19, maxWidth: 460, textAlign: "right", lineHeight: 1.38 }}>
          One synthetic Alpha fixture &amp; oracle.<br />Exact commands &amp; sources in speaker notes.
        </div>
      </div>

      {/* Tiered 3x2 proof ledger — tags locked to identical bottom baseline, zero orphans */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", borderTop: "1px solid var(--hair-dark-strong)" }}>
        {stats.map(([val, desc, src, col, hero], idx) => (
          <div
            key={src + idx}
            style={{
              padding: idx % 3 === 0 ? "26px 28px 24px 0" : idx % 3 === 2 ? "26px 0 24px 28px" : "26px 28px 24px",
              borderLeft: idx % 3 !== 0 ? "1px solid var(--hair-dark)" : "none",
              borderBottom: idx < 3 ? "1px solid var(--hair-dark)" : "none",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              minHeight: 210,
            }}
          >
            <div>
              <div className={`kpi ${col}`} style={{ fontSize: hero ? 66 : 56, marginBottom: 12 }}>{val}</div>
              <div style={{ fontSize: 20, lineHeight: 1.38, color: "#F2EFE9", textWrap: "balance" }}>{desc}</div>
            </div>
            <div className="mono c-sea" style={{ fontSize: 19, marginTop: 14 }}>{src}</div>
          </div>
        ))}
      </div>

      {/* Un-crowded 3-column telemetry strip — widened COST prevents "yet." orphan */}
      <div
        style={{
          borderTop: "1px solid var(--hair-dark-strong)",
          paddingTop: 22,
          display: "grid",
          gridTemplateColumns: "1.16fr 0.60fr 1.28fr",
          gap: 24,
        }}
      >
        <div>
          <div className="mono c-amber" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 8 }}>COST</div>
          <div style={{ fontSize: 19, lineHeight: 1.45, color: "#F2EFE9" }}>
            Default replay: <strong>0 paid model calls</strong> (Python math).<br />
            <span className="c-amber" style={{ fontWeight: 600 }}>Live $/run: INCONCLUSIVE</span> — no production{" "}
            <span style={{ whiteSpace: "nowrap" }}>key yet.</span>
          </div>
        </div>
        <div style={{ borderLeft: "1px solid var(--hair-dark)", paddingLeft: 24 }}>
          <div className="mono c-amber" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 8 }}>SPEED</div>
          <div style={{ fontSize: 19, lineHeight: 1.45, color: "#F2EFE9" }}>
            Both demo jobs end to end:<br />
            <strong>72.5 s</strong> <span className="muted">(single replay run)</span>.
          </div>
        </div>
        <div style={{ borderLeft: "1px solid var(--hair-dark)", paddingLeft: 24 }}>
          <div className="mono c-amber" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 8 }}>MODELS</div>
          <div style={{ fontSize: 19, lineHeight: 1.45, color: "#F2EFE9" }}>
            Opt-in: <span className="mono" style={{ fontSize: 19 }}>claude-sonnet-5-5</span> ·{" "}
            <span className="mono" style={{ fontSize: 19 }}>gpt-5.4-mini</span><br />
            Chat &amp; voice: <span className="mono" style={{ fontSize: 19 }}>gpt-6.1-terra</span> · faster-whisper · ElevenLabs
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==================== SLIDE 10: WHY IT WINS (SCALED CLOSER + FULL-WIDTH BARS) ==================== */
function Slide10() {
  const weights = [
    [40, "Accuracy", "Oracle-exact $1 totals, $54k catch, V-B 65\u00A0kA critical spec miss."],
    [30, "Customer value", "PM sets goal & approves plan, reminder, award — not 4 bids by hand."],
    [20, "Trustworthiness", "Every figure cited, no invented vendors, human approval, one-tap stop."],
    [10, "Build quality", "One command: make demo. 850 tests in the integrated gate."],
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
    <div className="fg" style={{ padding: "52px 96px 46px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      {/* Top header locked to y=52 */}
      <div style={{ maxWidth: 1120 }}>
        <div className="kicker" style={{ marginBottom: 10 }}>10 / WHY TERN WINS</div>
        <h2 className="h1" style={{ fontSize: 52, lineHeight: 1.02 }}>
          Built for the weeks Amber can’t babysit.
        </h2>
      </div>

      {/* Main asymmetric split: full-width proportional 40/30/20/10 bars left + chip roadmap & hero closer right */}
      <div style={{ display: "grid", gridTemplateColumns: "1.12fr 0.88fr", gap: 56, alignItems: "stretch", marginTop: 12 }}>
        <div>
          <div className="mono c-sea" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 16 }}>
            KAYA’S JUDGING WEIGHTS
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {weights.map(([pct, label, desc]) => (
              <div key={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 16 }}>
                  <span className="kpi c-amber" style={{ fontSize: 36, minWidth: 88 }}>{pct}%</span>
                  <span style={{ fontSize: 22, fontWeight: 600, color: "#F2EFE9" }}>{label}</span>
                </div>
                <div style={{ width: "100%", height: 5, background: "rgba(242,239,233,0.12)", borderRadius: 3, overflow: "hidden" }}>
                  <div style={{ width: `${(pct / 40) * 100}%`, height: "100%", background: "var(--amber)", borderRadius: 3 }} />
                </div>
                <div className="muted" style={{ fontSize: 19, lineHeight: 1.35, marginTop: 2 }}>{desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Right open vertical-hairline column ending level with left column */}
        <div style={{ borderLeft: "1px solid var(--hair-dark-strong)", paddingLeft: 40, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div className="mono c-amber" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 12 }}>
              SHIPPED BEYOND ROUND 1
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 9 }}>
              {shipped.map((item) => (
                <span
                  key={item}
                  style={{
                    fontSize: 19,
                    color: "#F2EFE9",
                    background: "rgba(94,234,212,0.08)",
                    border: "1px solid rgba(94,234,212,0.24)",
                    borderRadius: 8,
                    padding: "5px 12px",
                    lineHeight: 1.25,
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 18 }}>
            <div className="mono c-sea" style={{ fontSize: 19, letterSpacing: "0.08em", marginBottom: 8 }}>
              NEXT
            </div>
            <div style={{ fontSize: 19, lineHeight: 1.44, color: "var(--muted)" }}>
              Variant suite with a held-out split for accuracy benchmarks, and a live cost run with a production key.
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--hair-dark)", paddingTop: 18 }}>
            <div className="h2" style={{ fontSize: 30, color: "#F2EFE9", lineHeight: 1.22 }}>
              One goal in. A cited packet out.<br />
              <span className="c-amber">Nothing sent twice.</span>
            </div>
          </div>
        </div>
      </div>

      {/* Open hairline footer preserving exact required team placeholder & Kaya disclaimer */}
      <div style={{ borderTop: "1px solid var(--hair-dark-strong)", paddingTop: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
          <div style={{ fontSize: 20, fontWeight: 600, color: "#F2EFE9" }}>
            Team: {"{{TBD: team names and affiliations}}"}
          </div>
          <div className="mono c-sea" style={{ fontSize: 19 }}>
            github.com/manyakaistha/amber-computer
          </div>
        </div>
        <div className="muted" style={{ fontSize: 19, lineHeight: 1.3 }}>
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
