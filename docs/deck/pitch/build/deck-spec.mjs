// The one slide spec. build/build-deck.mjs turns it into pitch.pptx (native text over a baked background);
// web/src/main.jsx turns it into the live web deck and, in bake mode, into those backgrounds. Change copy,
// geometry or colour here and both outputs follow. Stage units: 1600 x 900 (120 per inch); sizes in pt.
// Facts: FACTS.md is ground truth. Speaker notes (with sources) live in build/notes.mjs.
import CROPS from "./crops.json" with { type: "json" };
import { NOTES } from "./notes.mjs";

export const STAGE = { w: 1600, h: 900 };
export const PT = 1600 / 960; // stage units per point (13.333 in = 960 pt = 1600 units)

// "Dusk lookout": deep sea-teal night, one low amber light, smoked glass instruments, chrome mark.
export const C = {
  NIGHT: "06161A", // stage fill behind everything
  PAPER: "F5F0E6", // primary text: warm white
  MUTED: "D2DDD9", // secondary text on dark
  SEA: "8FE3D5", // Tern: labels and accents
  AMBER: "FFB547", // Amber: numbers and the caller
  AMBER_SOFT: "FFD597",
  CORAL: "FF9C8F", // stop and critical, on dark
  MINT: "8BE6B8",
  HAIR: "F5F0E6", // hairlines (drawn at low opacity)
};

// Font roles -> face names in the pptx (static OFL TTFs in assets/fonts, also loaded by the web deck).
export const FONTS = {
  serif: { face: "Instrument Serif" },
  serifItalic: { face: "Instrument Serif", italic: true },
  sans: { face: "IBM Plex Sans" },
  sansMedium: { face: "IBM Plex Sans Medium" },
  sansSemi: { face: "IBM Plex Sans SemiBold" },
  sansBold: { face: "IBM Plex Sans", bold: true },
  mono: { face: "IBM Plex Mono" },
  monoMedium: { face: "IBM Plex Mono Medium" },
  monoSemi: { face: "IBM Plex Mono SemiBold" },
};
// Natural line height (hhea ascent + descent over UPM) of every family used: 1.3 for all three.
export const NATURAL_LINE = 1.3;

// ShaderGradient (ruucm/shadergradient) settings per slide family. lightType '3d' keeps it offline
// (the 'env' light loads HDRs from a CDN). Stills are rendered with animate 'off' at the given uTime.
const BASE = {
  type: "plane", animate: "on", uSpeed: 0.12, uStrength: 2.4, uDensity: 1.2, uFrequency: 5.5, uAmplitude: 1,
  brightness: 1.0, reflection: 0.1, grain: "off", lightType: "3d", cAzimuthAngle: 180, cPolarAngle: 90,
  cDistance: 3.6, cameraZoom: 1, positionX: 0, positionY: 0, positionZ: 0, rotationX: 0, rotationY: 10, rotationZ: 50,
  uTime: 0.8,
};
// Amber and teal are complements: blended directly they turn olive. ShaderGradient blends color1 into
// color2 across the light's edge, so color1 is always a near-black teal (DUSK): the light falls off
// through dusk brown, never through mud, and the brighter teal (color3) lives away from the light.
// Grain is off (its post pass adds coarse colour noise and shifts the palette red).
const NIGHT_TEAL = "#0F4A4C", EMBER = "#FF9A2E", DUSK = "#0A2C2F";
export const GRADIENTS = {
  // Cover and close: deep water on the left where the type sits, the low amber light on the right.
  horizon: { ...BASE, color1: DUSK, color2: EMBER, color3: NIGHT_TEAL, positionX: -1.6, positionY: 0.6, rotationZ: 40, rotationY: 180 },
  // Content: mostly night, a dimmer ember light in the top-right (luminance low enough for body text).
  deep: { ...BASE, color1: DUSK, color2: "#A8521A", color3: "#0C3D40", positionX: -1.4, positionY: 1.0, rotationZ: 30, rotationY: 180, uStrength: 2.0, brightness: 0.85, uTime: 2.0 },
  // Amber hands to Tern: warm low on the left (behind Amber), teal on the right (Tern).
  handoff: { ...BASE, color1: DUSK, color2: EMBER, color3: NIGHT_TEAL, positionX: 1.2, positionY: -1.0, rotationZ: -30, rotationY: 0, brightness: 0.9, uTime: 1.6 },
  // Screens: the calmest field, so the light UI reads first.
  bench: { ...BASE, color1: "#145A5A", color2: "#041416", color3: "#02090A", positionX: 0.5, rotationZ: 70, uStrength: 1.6, brightness: 0.75, uTime: 3.0 },
  // Voice: the gradient becomes the orb (shadergradient's sphere): amber light falling into dusk, like a terminator.
  orb: { ...BASE, type: "sphere", color1: "#FFB547", color2: DUSK, color3: "#1C8C86", uStrength: 0.3, uDensity: 0.8, cDistance: 3.6, cameraZoom: 3.2, positionX: 1.7, positionY: 0.2, rotationZ: 0, rotationY: 0, brightness: 1.1, uSpeed: 0.2, uTime: 1.5 },
};
// Stage fill per family, visible only where the orb leaves the frame empty.
export const FILL = { horizon: "06161A", deep: "06161A", handoff: "06161A", bench: "06161A", orb: "041214" };

// liquid-glass-js parameters per panel style. Distances are per stage unit (glass.js scales them).
export const GLASS = {
  smoke: { blurRadius: 12, tintOpacity: 0.62, tintTop: [0.06, 0.15, 0.16], tintBottom: [0.02, 0.07, 0.08], rimIntensity: 0.05, edgeIntensity: 0.01, cornerBoost: 0.02, rippleEffect: 0.1 },
  ember: { blurRadius: 12, tintOpacity: 0.6, tintTop: [0.16, 0.09, 0.05], tintBottom: [0.05, 0.04, 0.04], rimIntensity: 0.05, edgeIntensity: 0.01, cornerBoost: 0.02, rippleEffect: 0.1 },
  frame: { blurRadius: 8, tintOpacity: 0.45, tintTop: [0.5, 0.6, 0.6], tintBottom: [0.12, 0.2, 0.21], rimIntensity: 0.06, edgeIntensity: 0.012, cornerBoost: 0.02, rippleEffect: 0.08 },
  bead: { blurRadius: 6, tintOpacity: 0.35, tintTop: [0.75, 0.85, 0.83], tintBottom: [0.2, 0.3, 0.3], rimIntensity: 0.08, edgeIntensity: 0.02, cornerBoost: 0.03, rippleEffect: 0.1 },
};

// liquid-logo parameters for the chrome Tern mark.
export const METAL = { refraction: 0.015, edge: 0.4, patternBlur: 0.005, liquid: 0.07, speed: 0.3, patternScale: 2, color1: "#FBF7EE", color2: "#0B2326", time: 5200 };

// ---------- helpers ----------
const shot = (key, x, y, w, alt, caption) => {
  const [x0, y0, x1, y1] = CROPS[key].box;
  const [l, t, r, b] = CROPS[key].pad ?? [0, 0, 0, 0];
  return { key, x, y, w, h: Math.round(((y1 - y0 + t + b) * w) / (x1 - x0 + l + r)), alt, caption };
};
// A glass frame around a screenshot: 12 units of glass on every side.
const frameOf = (s, pad = 12, r = 22) => ({ x: s.x - pad, y: s.y - pad, w: s.w + 2 * pad, h: s.h + 2 * pad, r, style: "frame" });
// Text block: paras is an array of paragraphs; a paragraph is a string or an array of runs; a run is a
// string or { t, ...style }. Block style: font, size (pt), color, align, valign, line, gap (pt after a para), track.
const T = (id, x, y, w, h, paras, style = {}) => ({ id, x, y, w, h, paras, ...style });
const kicker = (text, x = 96, y = 78, color = "SEA") => T("kicker", x, y, 1000, 30, [text], { font: "monoMedium", size: 14, color, track: 2 });
const num = (n) => T("num", 1424, 848, 80, 30, [String(n).padStart(2, "0")], { font: "mono", size: 14, color: "MUTED", align: "right" });
const hair = (x1, y1, x2, y2, o = 0.22) => ({ type: "line", x1, y1, x2, y2, color: "HAIR", opacity: o, width: 1.5 });

// ---------- slides ----------
const s1 = {
  bg: "horizon",
  metal: [{ x: 880, y: 130, size: 600, mark: "tile" }],
  text: [
    kicker("KAYA AI GRAND CHALLENGE  ·  TRACK 01", 96, 92),
    T("title", 84, 112, 760, 300, ["Tern"], { font: "serif", size: 200, line: 0.86 }),
    T("subtitle", 96, 432, 800, 180, [["The crew ", { t: "Amber", color: "AMBER" }, " calls"], "when the job takes weeks."], { font: "serifItalic", size: 42, line: 0.98 }),
    T("lead", 96, 630, 740, 150, ["A durable MCP harness of AI agents. One plain-English goal in, a cited award packet out, and every email and ERP write happens exactly once."], { size: 19, color: "MUTED", line: 1.08 }),
    T("disclaimer", 96, 796, 720, 60, ["MCP-compatible, independent implementation. Not affiliated with or endorsed by Kaya or its Amber product. All project data is synthetic."], { size: 14, color: "MUTED", line: 1.04 }),
  ],
};

const problemCol = (n, head, body) => [
  [{ t: n + "  ", font: "monoMedium", color: "AMBER", size: 15 }, { t: head, font: "sansSemi", size: 22 }],
  [{ t: body, color: "MUTED" }],
];
const s2 = {
  bg: "deep",
  glass: [{ x: 96, y: 440, w: 1408, h: 420, r: 32, style: "smoke" }],
  art: [{ char: "amber-juggle", x: 1100, y: 48, h: 400 }],
  deco: [hair(564, 484, 564, 816, 0.18), hair(1036, 484, 1036, 816, 0.18)],
  text: [
    kicker("THE PROBLEM"),
    T("title", 96, 112, 960, 280, ["One switchgear package.", "Months of mess."], { font: "serif", size: 66, line: 0.95 }),
    T("p1", 136, 484, 392, 340, problemCol("01", "Weeks of waiting", "RFQs to 4 vendors, reminders, late replies and a revised quote mid-flight. Order by 2027-03-15. Needed on site 2027-12-01."), { size: 17, gap: 10, line: 1.08 }),
    T("p2", 604, 484, 396, 340, problemCol("02", "Evidence hides in the details", "Exclusions in footnotes. A $54,000 error in a printed total. A data sheet offering 65 kAIC where the spec needs 100 kA."), { size: 17, gap: 10, line: 1.08 }),
    T("p3", 1076, 484, 392, 340, problemCol("03", "Some mistakes can’t be undone", "An agent that keeps state in memory re-sends after a crash and forgets after a restart. A second RFQ email or a wrong PO can’t be taken back."), { size: 17, gap: 10, line: 1.08 }),
  ],
};

const need = (h, b) => [[{ t: h, font: "sansSemi", size: 19 }], [{ t: b, color: "MUTED", font: "mono", size: 15 }]];
const s3 = {
  bg: "handoff",
  glass: [{ x: 300, y: 396, w: 720, h: 352, r: 30, style: "ember" }, { x: 96, y: 776, w: 1408, h: 96, r: 26, style: "smoke" }],
  art: [{ char: "amber-talk", x: 40, y: 462, h: 290 }],
  metal: [{ x: 1384, y: 70, size: 120, mark: "tile" }],
  deco: [hair(464, 796, 464, 852, 0.2), hair(816, 796, 816, 852, 0.2), hair(1168, 796, 1168, 852, 0.2)],
  text: [
    kicker("AMBER, THE CALLER  ·  TERN, THE CREW"),
    T("title", 96, 112, 900, 260, ["Amber delegates.", "Tern does the weeks."], { font: "serif", size: 64, line: 0.95 }),
    T("quote", 340, 424, 640, 300, [[{ t: "AMBER, OVER MCP", font: "monoMedium", size: 14, color: "AMBER_SOFT", track: 2 }], [{ t: "“Get the 480V main switchgear package for Project Alpha ordered by 2027-03-15, within $1.45M … level the bids, check the spec, forecast delivery risk … and prepare the award packet and a draft PO.”" }]], { font: "serifItalic", size: 23, line: 1.0, gap: 10 }),
    T("nine", 1080, 150, 170, 250, ["9"], { font: "serif", size: 160, color: "SEA", line: 0.86 }),
    T("nine-label", 1230, 214, 270, 160, ["MCP tools: everything Amber needs to run a job that takes weeks."], { size: 17, line: 1.08 }),
    T("tools", 1084, 420, 420, 300, [[{ t: "create_procurement_job" }], [{ t: "get_job_state" }], [{ t: "steer_job" }], [{ t: "resolve_hitl_approval" }], [{ t: "cancel_job" }], [{ t: "+ 4 more", color: "MUTED", font: "mono" }]], { font: "monoMedium", size: 16, color: "SEA", gap: 5 }),
    T("n1", 136, 792, 310, 76, need("Remembers", "durable event log"), { gap: 1 }),
    T("n2", 496, 792, 310, 76, need("Sends once", "idempotency ledger"), { gap: 1 }),
    T("n3", 848, 792, 310, 76, need("Shows its work", "file, page and box"), { gap: 1 }),
    T("n4", 1200, 792, 290, 76, need("Asks first", "human approval"), { gap: 1 }),
  ],
};

const stations = [
  ["Goal", "plain English, over MCP"],
  ["Plan", "a durable DAG of typed steps"],
  ["Specialist crew", "parse · level · comply · forecast, each an MCP server"],
  ["Ledger + you", "sent once, approved"],
  ["Packet", "draft PO"],
];
const SX = (i) => 176 + i * 312;
const s4 = {
  bg: "deep",
  glass: [
    ...stations.map((_, i) => ({ x: SX(i) - 44, y: 402, w: 88, h: 88, r: 44, style: "bead" })),
    { x: 96, y: 680, w: 1408, h: 180, r: 30, style: "smoke" },
  ],
  art: [
    { char: "crew-scout", x: 860, y: 88, h: 196 },
    { char: "crew-tally", x: 1018, y: 88, h: 196 },
    { char: "crew-checkers", x: 1176, y: 88, h: 196 },
    { char: "crew-forecast", x: 1334, y: 88, h: 196 },
  ],
  deco: [hair(SX(0) + 52, 446, SX(4) - 52, 446, 0.32)],
  text: [
    kicker("HOW IT WORKS"),
    T("title", 96, 112, 760, 262, ["One goal in.", "A cited packet out."], { font: "serif", size: 64, line: 0.95 }),
    ...stations.map(([h], i) => T(`n${i + 1}`, SX(i) - 44, 418, 88, 56, [String(i + 1)], { font: "serif", size: 34, align: "center", line: 0.9, color: i === 2 ? "AMBER" : "PAPER" })),
    ...stations.map(([h, b], i) => T(`s${i + 1}`, SX(i) - 144, 512, 288, 164, [[{ t: h, font: "sansSemi", size: 20 }], [{ t: b, color: "MUTED" }]], { size: 16, align: "center", gap: 4, line: 1.05 })),
    T("revb-h", 136, 712, 400, 150, ["Revision B lands mid-flight."], { font: "serif", size: 36, color: "AMBER", line: 0.95 }),
    T("revb", 580, 712, 890, 130, ["Tern re-runs only what the revision touches. Gate T-03: 8 steps re-run, 3 satisfied, 3 pending, 20 untouched, matching the oracle. The pre-revision approval is refused (STALE_NONCE)."], { size: 18, line: 1.08 }),
  ],
};

const promise = (h, b, color = "PAPER") => [[{ t: h, font: "serif", size: 34, color }], [{ t: b, color: "MUTED" }]];
const s5 = {
  bg: "deep",
  art: [
    { char: "owl-ledger", x: 86, y: 300, h: 220 },
    { char: "crew-scout", x: 818, y: 300, h: 220 },
    { char: "pm-approve", x: 86, y: 592, h: 220 },
    { char: "prop-stop-button", x: 818, y: 604, h: 200 },
  ],
  deco: [hair(96, 568, 1504, 568, 0.2), hair(800, 300, 800, 840, 0.2)],
  text: [
    kicker("TRUST"),
    T("title", 96, 112, 1408, 130, ["Four promises, each backed by a test"], { font: "serif", size: 56, line: 0.95 }),
    T("t1", 320, 312, 450, 240, promise("Sends once", "Every email, ERP and vault write passes an idempotency ledger. After a kill -9 mid-send: 1 email per vendor, 10 of 10 runs."), { size: 17, gap: 6, line: 1.05 }),
    T("t2", 1052, 312, 450, 240, promise("Always cited", "Each figure carries file, page and box; click it to open the PDF right there. Totals and dates come from Python, not a model."), { size: 17, gap: 6, line: 1.05 }),
    T("t3", 320, 596, 450, 240, promise("You approve", "An approval covers only the packet it showed; a stale one is refused (STALE_NONCE). Tern drafts the PO, a person issues it."), { size: 17, gap: 6, line: 1.05 }),
    T("t4", 1052, 596, 450, 240, promise("One-click stop", "Stop cancels running agent and tool calls at once. Nothing is sent after it, and Amber is told over MCP.", "CORAL"), { size: 17, gap: 6, line: 1.05 }),
  ],
};

// Screenshot caption: a short mono tag in sea, then a quiet sans line. "TAG  ·  text" in the shot spec.
const caption = (s, id, w = 640) => {
  const [tag, text] = s.caption.split("  ·  ");
  return T(id, s.x, s.y - 44, w, 28, [[{ t: tag, font: "monoMedium", color: "SEA", track: 1 }, { t: "\u2003" + text, color: "MUTED" }]], { size: 14 });
};
const D_HERO = shot("decide", 96, 212, 820, "Mission Control decision: purchase order draft for Meridian Power Systems, $1,294,350, compared with the other quotes", "DECIDE  ·  the award draft, every bid compared");
const D_WATCH = shot("watch", 1012, 212, 480, "Mission Control workflow: 41 of 43 steps done, Decide and act waiting", "WATCH  ·  41 of 43 steps done");
const D_CITED = shot("cited", 1012, 540, 480, "Mission Control evidence excerpt: supplier quote, Meridian Power Systems, page 1, verified source excerpt", "CHECK  ·  every figure cited");
const D_LEDGER = shot("ledger", 576, 716, 340, "Mission Control ledger: send quote request, committed", "LEDGER  ·  each RFQ sent once");
const s6 = {
  bg: "bench",
  shots: [D_HERO, D_WATCH, D_CITED, D_LEDGER],
  glass: [D_HERO, D_WATCH, D_CITED, D_LEDGER].map((s) => frameOf(s)),
  text: [
    T("title", 96, 52, 1408, 110, ["Mission Control: watch, check, decide"], { font: "serif", size: 54, line: 0.95 }),
    caption(D_HERO, "c-hero", 820), caption(D_WATCH, "c-watch", 492), caption(D_CITED, "c-cited", 492), caption(D_LEDGER, "c-ledger", 400),
    T("optional", 96, 652, 470, 220, [[{ t: "Optional, for people.", font: "serif", size: 30, color: "AMBER" }], ["Amber drives Tern over MCP alone. Mission Control is where people watch the work, check the evidence and decide."]], { size: 16, line: 1.06, gap: 4 }),
  ],
};

const A_SHOT = shot("activity", 96, 238, 1408, "Activity page: Waiting on you: approve the award to Cobalt Switchgear Co. Review and decide, Stop, and a six-phase stepper", "ACTIVITY PAGE, LIVE  ·  waiting on you");
const BUBBLE = { x: 876, y: 632, w: 628, h: 236, r: 26, style: "smoke" };
const s7 = {
  bg: "bench",
  shots: [A_SHOT],
  glass: [frameOf(A_SHOT), BUBBLE],
  art: [{ char: "pm-stop", x: 560, y: 560, h: 300 }],
  text: [
    T("title", 96, 64, 1408, 110, ["Watch it work. Stop it in one tap."], { font: "serif", size: 54, line: 0.95 }),
    caption(A_SHOT, "c-act"),
    T("ask", 96, 546, 470, 330, [[{ t: "One sentence. One ask.", font: "serif", size: 34 }], [{ t: "Tern says what it is doing in plain words, shows which of six phases the job is in and what needs you. Tool calls and timings stay one toggle away.", color: "MUTED" }], [{ t: "Amber is told too: CANCELLED and KILLED_BY_USER over MCP.", font: "monoMedium", size: 14, color: "SEA" }]], { size: 16, gap: 10, line: 1.05 }),
    T("stop", 876, 516, 628, 110, [[{ t: "Stop means stop.", font: "serif", size: 34, color: "CORAL" }], [{ t: "Calls cancel at once; nothing is sent after.", color: "MUTED" }]], { size: 16, gap: 0, line: 1.0 }),
    T("bubble", BUBBLE.x + 28, BUBBLE.y + 22, BUBBLE.w - 56, BUBBLE.h - 36, [[{ t: "TERN", font: "monoMedium", size: 14, color: "SEA", track: 2 }], ["Okay, this was killed by the user. I stopped “Procure the Alpha 480V main switchgear package”. Nothing further will run or be sent for it. Reason given: Wrong supplier list."]], { size: 16, gap: 4, line: 1.04 }),
  ],
};

const V_SHOT = shot("voice-speaking", 116, 772, 520, "Ask Tern composer while Tern is speaking: the voice button glows", "ASK TERN, SPEAKING  ·  live capture");
const voice = (h, b) => [[{ t: h, font: "serif", size: 26, color: "SEA" }], [{ t: b }]];
const s8 = {
  bg: "orb",
  shots: [V_SHOT],
  glass: [frameOf(V_SHOT)],
  text: [
    kicker("VOICE", 760, 64),
    T("title", 760, 88, 760, 204, ["Talk to Tern.", "Hands-free."], { font: "serif", size: 56, line: 0.92 }),
    caption(V_SHOT, "c-voice"),
    T("v1", 760, 316, 356, 260, voice("It talks back, fast", "Streaming ElevenLabs Flash v2.5. First audio in about 0.25 s; a second live run measured 248⁠–⁠332 ms to first byte. Measured locally."), { size: 16, gap: 4, line: 1.05 }),
    T("v2", 1144, 316, 360, 260, voice("Interrupt any time", "Tap, press Esc or start typing: audio stops in about 40 ms (36⁠–⁠56 ms, measured locally). Falls back to a local voice, then the browser."), { size: 16, gap: 4, line: 1.05 }),
    T("v3", 760, 596, 356, 240, voice("No hands needed", "A pause sends what you said, with a moment to cancel or edit."), { size: 16, gap: 4, line: 1.05 }),
    T("v4", 1144, 596, 360, 240, voice("Money stays deliberate", "A spoken “confirm” never approves a purchase. Tern asks for a typed or tapped confirmation."), { size: 16, gap: 4, line: 1.05 }),
  ],
};

const stats = [
  ["$54,000", "arithmetic error caught in one vendor’s printed total", "eval T-05 · oracle", "AMBER"],
  ["$1", "leveled totals match the oracle to the dollar, all 3 bids", "eval T-05 · oracle", "AMBER"],
  ["65 kA", "offered vs 100 kA required, flagged with both citations", "eval T-06 · oracle", "CORAL"],
  ["1 send", "per vendor after a real kill -9 mid-send, 10 of 10 runs", "eval T-01 · gate", "PAPER"],
  ["8 · 20", "steps re-run · steps untouched when Revision B lands", "eval T-03 · gate", "PAPER"],
  ["850", "non-live tests passed on the integrated build, 8 deselected", "PROGRESS.md · gate", "PAPER"],
];
const GX = (i) => 96 + (i % 3) * 484, GY = (i) => 226 + Math.floor(i / 3) * 226;
const s9 = {
  bg: "deep",
  glass: [{ x: 96, y: 676, w: 1408, h: 200, r: 28, style: "smoke" }],
  deco: [hair(548, 238, 548, 652, 0.18), hair(1032, 238, 1032, 652, 0.18), hair(96, 444, 1504, 444, 0.18)],
  text: [
    T("title", 96, 44, 1408, 110, ["The receipts: what the evals prove"], { font: "serif", size: 54, line: 0.95 }),
    T("sub", 96, 164, 1408, 34, ["Every accuracy check runs on one synthetic fixture and its oracle. Sources and commands: speaker notes."], { size: 16, color: "MUTED" }),
    ...stats.map(([n, l, s, col], i) => T(`stat${i + 1}n`, GX(i), GY(i), 430, 108, [n], { font: "serif", size: 60, color: col, line: 0.85 })),
    ...stats.map(([n, l, s, col], i) => T(`stat${i + 1}l`, GX(i), GY(i) + 104, 420, 80, [l], { size: 17, line: 1.04 })),
    ...stats.map(([n, l, s, col], i) => T(`stat${i + 1}s`, GX(i), GY(i) + 184, 420, 28, [s], { font: "monoMedium", size: 14, color: "SEA" })),
    T("m-k", 136, 696, 600, 28, ["MODELS, COST, SPEED"], { font: "monoMedium", size: 14, color: "AMBER_SOFT", track: 2 }),
    T("m1", 136, 732, 270, 138, ["Default run: 0 paid model calls. The math is plain Python."], { size: 15, line: 1.05 }),
    T("m2", 436, 732, 540, 138, ["Models: claude-sonnet-5-5 and gpt-5.4-mini (opt-in), gpt-6.1-terra via Codex (chat), faster-whisper (local speech), ElevenLabs Flash v2.5 (voice)."], { size: 15, line: 1.05 }),
    T("m3", 1006, 732, 230, 138, ["Speed: both demo jobs end to end in 72.5 s (one replay run)."], { size: 15, line: 1.05 }),
    T("m4", 1266, 732, 220, 138, [[{ t: "Live cost per run: INCONCLUSIVE", font: "sansSemi", color: "AMBER" }, ", no production key yet."]], { size: 15, line: 1.05 }),
  ],
};

const judge = [
  ["40%", "Accuracy", "Oracle-exact totals, the $54k catch, the critical spec miss."],
  ["30%", "Customer value", "The PM sets a goal and approves plan, reminder and award, not four bids by hand."],
  ["20%", "Trustworthiness", "Every figure cited, no invented vendors, a person approves, one-tap stop."],
  ["10%", "Build quality", "One command: make demo. 850 tests in the gate."],
];
const JY = (i) => 340 + i * 110;
const s10 = {
  bg: "horizon",
  metal: [{ x: 1254, y: 36, size: 250, mark: "tile" }],
  glass: [{ x: 836, y: 306, w: 668, h: 468, r: 30, style: "smoke" }, { x: 96, y: 792, w: 1408, h: 84, r: 26, style: "smoke" }],
  text: [
    T("title", 96, 48, 1000, 262, ["Built for the weeks", "Amber can’t babysit"], { font: "serif", size: 62, line: 0.95 }),
    T("jk", 96, 306, 700, 28, ["KAYA’S JUDGING WEIGHTS"], { font: "monoMedium", size: 14, color: "SEA", track: 2 }),
    ...judge.map(([p], i) => T(`jp${i + 1}`, 96, JY(i), 140, 80, [p], { font: "serif", size: 44, color: "AMBER", line: 0.9 })),
    ...judge.map(([p, h, b], i) => T(`jt${i + 1}`, 240, JY(i) + 2, 570, 110, [[{ t: h, font: "sansSemi", size: 18 }], [{ t: b, color: "MUTED" }]], { size: 15, line: 1.02, gap: 1 })),
    T("shipped", 872, 334, 600, 432, [[{ t: "Shipped beyond Round 1", font: "serif", size: 30, color: "AMBER" }], ["Identity and roles · Gmail MCP intake with quarantine · backup and restore · uncertain-send reconciliation · PO lifecycle tools · adaptive planning · an MCP interop pack for Kaya"], [{ t: "Next", font: "serif", size: 30, color: "AMBER" }], ["A variant suite with a held-out split for accuracy numbers, and a live cost run with a production key."]], { size: 16, line: 1.04, gap: 8 }),
    T("team", 128, 806, 650, 30, ["Team: {{TBD: team names and affiliations}}"], { font: "sansSemi", size: 16 }),
    T("repo", 876, 808, 596, 30, ["github.com/manyakaistha/amber-computer"], { font: "monoMedium", size: 14, color: "SEA", align: "right" }),
    T("disclaimer", 128, 840, 1360, 28, ["MCP-compatible, independent implementation; not affiliated with or endorsed by Kaya or its Amber product. Synthetic data."], { size: 14, color: "MUTED" }),
  ],
};

export const SLIDES = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10].map((s, i) => ({
  n: i + 1,
  id: ["01-cover", "02-problem", "03-harness", "04-how", "05-trust", "06-dashboard", "07-activity", "08-voice", "09-proof", "10-close"][i],
  glass: [], art: [], metal: [], deco: [], shots: [],
  ...s,
  notes: NOTES[i],
}));

export const DECK_TITLE = "Tern: the crew Amber calls when the job takes weeks";
