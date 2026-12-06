// Build pitch.pptx: scene art (art/png) as each slide's background, native editable text on top, real
// screenshots placed natively, speaker notes on every slide. Coordinates are scene units (120 = 1 inch).
// Usage: node build/build-deck.mjs   (run build/render-art.mjs and build/crop-screens.py first)
import pptxgen from "pptxgenjs";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { C, FONT, TITLE, inch } from "./layout.mjs";
import { DASH, ACT_SHOT, STOP_PANEL, BUBBLE, PROOF, VOICE_SHOT } from "./geometry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ART = (n) => join(ROOT, "art", "png", `slide-${n}.png`);
const SHOT = (n) => join(ROOT, "assets", "screens", "crops", `${n}.png`);

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE";
pres.author = "Tern team";
pres.company = "Tern";
pres.title = "Tern: the crew Amber calls when the job takes weeks";
pres.theme = { headFontFace: FONT.head, bodyFontFace: FONT.body };

const num = (dark) => ({ x: inch(1480), y: inch(858), w: inch(60), h: inch(28), fontFace: FONT.mono, fontSize: 11, color: dark ? C.SEAFOAM : C.MUTED, align: "right" });
const titlePh = (dark) => ({
  placeholder: {
    options: { name: "title", type: "title", x: inch(TITLE.x), y: inch(TITLE.y), w: inch(TITLE.w), h: inch(TITLE.h), fontFace: FONT.head, fontSize: 38, bold: true, color: dark ? C.PAPER : C.INK, valign: "middle", margin: 0 },
    text: "",
  },
});
pres.defineSlideMaster({ title: "Content light", background: { color: C.SAGE }, objects: [titlePh(false)], slideNumber: num(false) });
pres.defineSlideMaster({ title: "Content dark", background: { color: C.NIGHT }, objects: [titlePh(true)], slideNumber: num(true) });
pres.defineSlideMaster({ title: "Cover", background: { color: C.NIGHT }, objects: [] });

// ---------- helpers ----------
let slide;
const box = (x, y, w, h) => ({ x: inch(x), y: inch(y), w: inch(w), h: inch(h) });
function T(content, x, y, w, h, o = {}) {
  const runs = typeof content === "string" ? content : content;
  slide.addText(runs, {
    ...box(x, y, w, h),
    fontFace: o.font ?? FONT.body,
    fontSize: o.size ?? 16,
    color: o.color ?? C.INK,
    bold: o.bold ?? false,
    italic: o.italic ?? false,
    align: o.align ?? "left",
    valign: o.valign ?? "top",
    margin: 0,
    paraSpaceAfter: o.paraAfter ?? 0,
    lineSpacingMultiple: o.line ?? 1.05,
    charSpacing: o.charSpacing,
    fit: "none",
    isTextBox: true,
    objectName: o.name,
  });
}
const run = (text, o = {}) => ({ text, options: o });
const br = (text, o = {}) => ({ text, options: { ...o, breakLine: true } });
function start(n, { dark = false, cover = false, title } = {}) {
  slide = pres.addSlide({ masterName: cover ? "Cover" : dark ? "Content dark" : "Content light" });
  slide.background = { path: ART(n) };
  if (title) slide.addText(title, { placeholder: "title" });
}
function image(path, x, y, w, h, name) {
  slide.addImage({ path, ...box(x, y, w, h), altText: name, objectName: name });
}
// Heading + body pair used across cards.
function headBody(head, body, x, y, w, h, o = {}) {
  T(
    [br(head, { fontFace: FONT.head, fontSize: o.headSize ?? 22, bold: true, color: o.headColor ?? C.INK, paraSpaceAfter: 6 }), run(body, { fontFace: FONT.body, fontSize: o.size ?? 16, color: o.color ?? C.INK })],
    x, y, w, h, { line: 1.08 },
  );
}

// ================= 1. Cover =================
start("01-cover", { cover: true });
T("KAYA AI GRAND CHALLENGE  ·  TRACK 01", 72, 84, 640, 30, { font: FONT.mono, size: 14, bold: true, color: C.SEAFOAM, charSpacing: 1 });
T("Tern", 64, 118, 600, 190, { font: FONT.head, size: 112, bold: true, color: C.PAPER, name: "Title" });
T([run("The crew ", {}), run("Amber", { color: C.AMBER }), run(" calls", { breakLine: true }), run("when the job takes weeks.", {})], 72, 322, 780, 120, { font: FONT.head, size: 30, bold: true, color: C.PAPER, line: 1.0 });
T("A durable MCP harness of AI agents. One plain-English goal in, a cited award packet out, and every email and ERP write happens exactly once.", 72, 476, 520, 150, { size: 18, color: C.SEAFOAM, line: 1.15 });
T("MCP-compatible, independent implementation. Not affiliated with or endorsed by Kaya or its Amber product. All project data is synthetic.", 72, 828, 760, 40, { size: 11, color: "8FB3AC" });
slide.addNotes(`Hook (20 s). Amber is an AI agent that delegates. Long-lead procurement is the job it should not babysit: weeks of email, PDFs, an ERP, a schedule. Tern is the crew it calls over MCP. Amber hands one plain-English goal; the crew plans it, works it for days, asks a person before anything irreversible, and hands back a packet where every number is cited.

Say "Tern" (the product name in the UI; internal identifiers keep the amber-computer name). Say the disclaimer once: independent, MCP-compatible, not endorsed by Kaya.

Sources: README.md (fixture disclosure and naming); kaya-track01-blueprint/README.md (Track 01, Professional division); apps/mission_control/src/brand.ts (PRODUCT_NAME = "Tern").
Art: all characters are hand-authored SVG in docs/deck/pitch/art/characters/.`);

// ================= 2. Problem =================
start("02-problem", { title: "One switchgear package. Months of mess." });
headBody("Weeks of waiting", "RFQs to 4 vendors, reminders, late replies and a revised quote mid-flight. Order by 2027-03-15. Needed on site 2027-12-01.", 880, 188, 620, 160);
headBody("Evidence hides in the details", "Exclusions in footnotes. A $54,000 error in a printed total. A data sheet offering 65 kAIC where the spec needs 100 kA.", 880, 412, 620, 160);
headBody("Some mistakes can’t be undone", "An agent that keeps state in memory re-sends after a crash and forgets after a restart. A second RFQ email or a wrong PO can’t be taken back.", 880, 636, 620, 160);
slide.addNotes(`Problem (40 s). One 480 V switchgear package for a data-center phase. Four vendors, five kinds of document, one date that cannot slip.

- Goal, dates and budget: kaya-track01-blueprint/IMPLEMENTATION_BLUEPRINT.md section 2.1 (order by 2027-03-15, within $1.45M, Spec 26 23 00, on site 2027-12-01).
- 4 RFQ vendors plus one unsolicited bidder: fixtures/scenario_alpha.json.
- $54,000 printed-total error (Northline, V-A): fixtures/ground_truth.json; evals/test_t05_leveling_oracle.py.
- 65 kAIC offered vs 100 kA required, and the "per plans and specs" conflict (Meridian, V-B, Rev A): fixtures/ground_truth.json; evals/test_t06_compliance_oracle.py.
- Everything is synthetic. Do not claim a dollar cost of a slip; no repo source has one.`);

// ================= 3. Amber -> Tern =================
start("03-harness", { title: "Amber delegates. Tern does the weeks." });
T([br("AMBER, OVER MCP", { fontFace: FONT.mono, fontSize: 13, bold: true, color: C.AMBER_TEXT, paraSpaceAfter: 6 }), run("“Get the 480V main switchgear package for Project Alpha ordered by 2027-03-15, within $1.45M … level the bids, check the spec, forecast delivery risk … and prepare the award packet and a draft PO.”", { fontFace: FONT.body, fontSize: 16, color: C.INK })], 100, 188, 530, 230, { line: 1.1 });
T([br("Amber’s 9 MCP tools", { fontFace: FONT.head, fontSize: 18, bold: true, color: C.TEAL, paraSpaceAfter: 4 }), run("create_procurement_job\nget_job_state\nsteer_job\nresolve_hitl_approval\ncancel_job  + 4 more", { fontFace: FONT.mono, fontSize: 14, bold: true, color: C.INK })], 864, 254, 420, 170, { line: 1.12 });
const needs = [
  ["Remembers", "durable event log"],
  ["Sends once", "idempotency ledger"],
  ["Shows its work", "file, page and box"],
  ["Asks first", "human approval"],
];
needs.forEach(([h, b], i) => {
  const x = 452 + i * 274;
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { ...box(x, 744, 262, 100), rectRadius: 0.18, fill: { color: C.PAPER }, line: { color: C.TEAL, width: 1.5 }, objectName: `need-${i + 1}` });
  headBody(h, b, x + 18, 758, 230, 80, { headSize: 18, size: 15, headColor: C.TEAL });
});
slide.addNotes(`What Amber needs, and what Tern is (45 s). Amber is the caller. It should not hold weeks of state, chase vendors, or risk a double send. It calls one MCP tool with the goal and gets back a job handle; it can poll state, steer, answer approvals or cancel.

- The inbound amber-computer MCP server exposes exactly 9 tools: create_procurement_job, get_job_state, submit_external_event, resolve_hitl_approval, steer_job, get_verified_report, replay_audit_trace, cancel_job, list_capabilities. Sources: packages/amber_schemas/src/amber_schemas/contracts/tools.schema.json (x-tool-registry); evals/test_inbound_mcp_e2e.py (asserts 9).
- The bubble abridges the official goal in blueprint section 2.1.
- Honest scope: the demo seeds goal_overrides from shipped YAML templates; it does not compile arbitrary free text (README "Honest scope"). Both official goal sentences plan or open per-field tickets (evals/test_r1_intake.py).
- The dashboard is optional; everything here works over MCP alone.`);

// ================= 4. How it works =================
start("04-how", { title: "How it works: one goal in, a cited packet out" });
T([br("Revision B lands mid-flight.", { fontFace: FONT.head, fontSize: 24, bold: true, color: C.AMBER_TEXT, paraSpaceAfter: 8 }), run("Tern re-runs only what the revision touches. Gate T-03: 8 steps re-run, 3 satisfied, 3 pending, 20 untouched, matching the oracle. The pre-revision approval is refused (STALE_NONCE).", { fontSize: 17, color: C.INK })], 110, 610, 720, 210, { line: 1.12 });
slide.addNotes(`How it works (50 s). Walk left to right.
1. Goal arrives over MCP.
2. A shipped YAML template compiles into a durable DAG of typed steps. In the recorded demo run the procurement job has 43 steps (Mission Control showed "41 of 43 done" in docs/deck/pitch/assets/screens/job-workflow.png).
3. Specialists are separate MCP servers: mcp-doc-parser (PDF, OCR, XLSX, email), mcp-bid-leveler, mcp-spec-compliance, mcp-schedule-risk (seeded Monte Carlo).
4. Every external effect (email, ERP, vault) goes through the idempotency ledger and needs a single-use receipt from an approved ticket (evals/test_r1_dispatch_gate.py).
5. The award packet and a DRAFT purchase order. The agent never issues a PO.

Rev B: PROGRESS.md row W1.2, gate T-03 "8 re-run / 3 satisfied / 3 pending / 20 untouched == oracle, stale nonce -> STALE_NONCE". These are gate numbers, not the live demo; the Mission Control demo recorded 5 re-run and 21 reused (PROGRESS.md #20). Do not mix them.`);

// ================= 5. Trust =================
start("05-trust", { title: "Four promises, each backed by a test" });
const trust = { size: 16, headSize: 22 };
headBody("Sends once", "Every email, ERP and vault write passes an idempotency ledger. After a kill -9 mid-send: 1 email per vendor, 10 of 10 runs.", 384, 204, 372, 260, trust);
headBody("Always cited", "Each figure carries file, page and box; click it to open the PDF right there. Totals and dates come from Python, not a model.", 1136, 204, 372, 260, trust);
headBody("You approve", "An approval covers only the packet it showed; a stale one is refused (STALE_NONCE). Tern drafts the PO, a person issues it.", 384, 558, 372, 260, trust);
headBody("One-click stop", "Stop cancels running agent and tool calls at once. Nothing is sent after it, and Amber is told over MCP.", 1136, 558, 372, 260, trust);
slide.addNotes(`Trust (50 s). Four characters, four guarantees.
- Ledger owl: evals/test_t01_kill9_resume.py; PROGRESS.md row W1.2 ("Gate T-01 real SIGKILL x2 windows: 1 mail/vendor, resume reconciles ... Gates 10/10 repeat runs green").
- Citations: evals/test_t04_docs_anchors.py (boxes vs the generator's oracle); apps/mission_control/README.md (bbox, text-layer check). Arithmetic in Python: docs/architecture.md.
- Approvals: evals/test_r1_dispatch_gate.py; STALE_NONCE in evals/test_t03_rev_b_invalidation.py. The PO is a DRAFT: README "What the demo proves".
- Never invents vendors: the unsolicited bidder is never contacted (evals/test_t08_vendors_never_invented.py).
- One-click stop: shipped on feat/kaya-live (POST /api/jobs/{id}/kill). In-flight effects finish, never raced; nothing is sent after. See slide 7 notes. cancel_job is also one of the 9 inbound MCP tools.`);

// ================= 6. Dashboard =================
start("06-dashboard", { title: "Mission Control: watch, check, decide" });
// Window-chrome label for a framed screenshot (sits right of the three window dots).
const shotLabel = (t, s, color = C.INK) => T(t, s.x + 76, s.y - 36, s.w - 64, 28, { size: 15, bold: true, color, valign: "middle" });
const shot = (s, alt, color) => {
  image(SHOT(s.key), s.x, s.y, s.w, s.h, alt);
  shotLabel(s.label, s, color);
};
shot(DASH.hero, "Mission Control decision: purchase order draft for Meridian Power Systems, $1,294,350, compared with the other quotes");
shot(DASH.side[0], "Mission Control workflow: 41 of 43 steps done, Decide and act waiting");
shot(DASH.side[1], "Mission Control evidence excerpt: supplier quote, Meridian Power Systems, page 1, verified source excerpt");
shot(DASH.ledger, "Mission Control ledger: send quote request, committed");
T([br("Optional, for people.", { fontFace: FONT.head, fontSize: 22, bold: true, color: C.TEAL, paraSpaceAfter: 6 }), run("Amber drives Tern over MCP alone. Mission Control is where people watch the work, check the evidence and decide.", { fontSize: 16, color: C.INK })], 548, 650, 470, 200, { line: 1.1 });
slide.addNotes(`Mission Control, named Tern in the UI (40 s). Real screenshots captured for this deck at 1600 x 1000 from the connected demo (scripts/demo.py --fresh, deterministic replay) with docs/deck/pitch/build/capture-screens.mjs, then zoomed to one region each by build/crop-screens.py (boxes in build/crops.json).

Point at, in order:
- Decide (large): the purchase order draft. Recommended supplier Meridian Power Systems (synthetic), Revision B, draft order amount $1,294,350 (the supplier's quoted price). It is $10,650 below the next-best eligible quote (Cobalt Switchgear Co., $1,329,000), $131,650 under the $1,450,000 budget cap, and $13,650 above Northline's lower quote, which was not eligible.
- Watch: the workflow shows 41 of 43 steps done; the Decide and act phase (18 steps) is waiting on the person.
- Check: every figure links to a verified source excerpt (here, page 1 of Meridian's quote).
- Sent once: the ledger lists each quote request as Committed.

The award figures match evals/test_r1_dates_award.py and README "What the demo proves" (vendor $1,294,350, owner's adders $24,000, leveled $1,318,350). The comparison deltas are derived from the leveled totals in fixtures/ground_truth.json (V-C $1,329,000 - V-B Rev B $1,318,350 = $10,650; $1,450,000 - $1,318,350 = $131,650; $1,318,350 - V-A $1,304,700 = $13,650). All vendor names carry a Sample tag in the UI.`);

// ================= 7. Activity + stop =================
start("07-activity", { title: "Watch it work. Stop it in one tap." });
image(SHOT(ACT_SHOT.key), ACT_SHOT.x, ACT_SHOT.y, ACT_SHOT.w, ACT_SHOT.h, "Activity page: Waiting on you: approve the award to Cobalt Switchgear Co. Review and decide, Stop, and a six-phase stepper");
shotLabel(ACT_SHOT.label, ACT_SHOT);
headBody("One sentence. One ask.", "Tern says what it is doing in plain words, shows which of six phases the job is in and what needs you. Tool calls and timings stay one toggle away.", 72, 506, 488, 210, { size: 16, headSize: 22 });
T("Amber is told too: CANCELLED and KILLED_BY_USER over MCP.", 214, 752, 346, 90, { size: 15, color: C.INK, line: 1.08 });
const sp = STOP_PANEL;
T("Stop means stop.", sp.x + 336, sp.y + 20, 420, 40, { font: FONT.head, size: 22, bold: true, color: C.CORAL_DEEP, valign: "middle" });
T([
  br("TERN", { fontFace: FONT.mono, fontSize: 13, bold: true, color: C.TEAL, paraSpaceAfter: 4, charSpacing: 1 }),
  run("Okay, this was killed by the user. I stopped “Procure the Alpha 480V main switchgear package”. Nothing further will run or be sent for it. Reason given: Wrong supplier list.", { fontSize: 15, color: C.INK }),
], BUBBLE.x + 22, BUBBLE.y + 16, BUBBLE.w - 44, BUBBLE.h - 28, { line: 1.08 });
T("Calls cancel at once; nothing is sent after.", sp.x + 336, BUBBLE.y + BUBBLE.h + 22, sp.w - 352, 36, { size: 15, color: C.INK, line: 1.05 });
slide.addNotes(`New this round (45 s): the Activity page and the one-tap Stop. Both shipped on feat/kaya-live.

The top strip is a real capture of the redesigned Activity page (feat/kaya-live, docs/deck/assets/screens/activity/02-waiting-on-you.png, 1600 x 1000), zoomed to the job's sentence, its buttons and the six-phase stepper. Below the strip, the page groups what has been done by phase; the technical view (steps, tool calls, model calls, timings) is behind "Show technical details".

Why it says Cobalt: this capture is at the Revision A decision point. Before Meridian's Revision B arrives, the provisional recommendation is Cobalt Switchgear Co. (V-C) (fixtures/ground_truth.json, provisional_recommendation_before_rev_b). After Revision B, the recommendation moves to Meridian (slide 6). Same job, earlier moment.

What to say:
- Tern tells you in one sentence what it is doing, which phase the job is in, and what needs you; "Review and decide" opens the decision, Stop is next to it. Everything is derived from persisted events; no simulated progress.
- Stop: POST /api/jobs/{id}/kill. Running LLM and MCP calls are cancelled immediately. An email or PO already in flight is allowed to finish (never raced) and nothing is sent after the kill. A second kill returns 409 already_terminal.
- The chat bubble is typeset from Tern's deterministic kill message on feat/kaya-live, built from receipts, not written by the LLM: "Okay, this was killed by the user. I stopped “Procure the Alpha 480V main switchgear package”. Nothing further will run or be sent for it. Reason given: …". The reason shown, "Wrong supplier list.", is the one recorded in the 05-stopped-by-you capture ("Stopped by you at 5:51 PM: Wrong supplier list.").
- Amber sees CANCELLED plus a KILLED_BY_USER warning in get_job_state. The frozen tools contract is unchanged.
Sources: var/wt-kaya-live docs/deck/assets/screens/integrated/E2E_REPORT.md, section 2 (kill checks a to f, all PASS: POST /kill 200 with killed_by "user"; JOB_CANCELLED event; chat message; get_job_state CANCELLED + KILLED_BY_USER; second kill 409). Chat wording updated by commit 514b440 (no raw job ids).`);

// ================= 8. Voice =================
start("08-voice", { dark: true, title: "Talk to Tern. Hands-free." });
image(SHOT(VOICE_SHOT.key), VOICE_SHOT.x, VOICE_SHOT.y, VOICE_SHOT.w, VOICE_SHOT.h, "Ask Tern composer while Tern is speaking: the voice button glows");
shotLabel(VOICE_SHOT.label, VOICE_SHOT, C.SEAFOAM);
const voice = [
  ["It talks back, fast", "Streaming ElevenLabs Flash v2.5. First audio in about 0.25 s; a second live run measured 248\u2060–\u2060332 ms to first byte. Measured locally."],
  ["Interrupt any time", "Tap, press Esc or start typing: audio stops in about 40 ms (36\u2060–\u206056 ms, measured locally). Falls back to a local voice, then the browser."],
  ["No hands needed", "A pause sends what you said, with a moment to cancel or edit."],
  ["Money stays deliberate", "A spoken “confirm” never approves a purchase. Tern asks for a typed or tapped confirmation."],
];
voice.forEach(([h, b], i) => headBody(h, b, 770, 172 + i * 172, 758, 160, { headColor: C.SEAFOAM, color: C.PAPER, size: 16, headSize: 22 }));
slide.addNotes(`Voice (35 s). The glowing orb is the voice surface; the framed capture is the real Ask Tern composer while Tern is speaking (feat/kaya-live, docs/deck/assets/screens/integrated/voice-speaking.png).

Numbers (all measured locally, on a developer Mac, against the live ElevenLabs API; not production figures):
- Time to first audio about 0.25 s: 0.244 to 0.262 s over 5 warm runs, measured by the TTS feature worker (relayed by the orchestrator; no committed artifact).
- Second live run, 248 to 332 ms to first byte (relayed). The committed E2E report on feat/kaya-live records 248, 254 and 305 ms (scripts/voice_sim.py, 3 utterances) and 259.9 and 310.3 ms (scripts/verify_talkback.py, 2 runs): var/wt-kaya-live docs/deck/assets/screens/integrated/E2E_REPORT.md section 3.
- Stop in about 40 ms, 36 to 56 ms measured (relayed). The committed E2E report records tap_stops_instantly at 37 ms (verify_talkback.py, run 2).
- Fallback chain ElevenLabs, then a local voice (macOS say), then the browser: GET /api/assistant/speak/status in the E2E report ("engines": ["elevenlabs","say"], "fallback": "browser"); Settings > Voice offers Best available, This computer, Browser voice.
- Hands-free send after a pause with a cancel/edit window, Esc cancels, and "a spoken confirm never approves": docs/design/assistant-redesign/README.md ("Voice", "Agentic actions"); scripts/verify_voice_session.py passes 11 checks.
- Transcription: AMBER_TRANSCRIPTION_PROVIDER (local faster-whisper tiny.en, Groq whisper-large-v3-turbo or xAI): apps/amberd/src/amberd/assistant_providers.py.`);

// ================= 9. Proof =================
start("09-proof", { title: "The receipts: what the evals prove" });
const stats = [
  ["$54,000", "arithmetic error caught in one vendor’s printed total", "eval T-05 · oracle"],
  ["$1", "leveled totals match the oracle to the dollar, all 3 bids", "eval T-05 · oracle"],
  ["65 kA", "offered vs 100 kA required, flagged with both citations", "eval T-06 · oracle"],
  ["1 send", "per vendor after a real kill -9 mid-send, 10 of 10 runs", "eval T-01 · gate"],
  ["8 · 20", "steps re-run · steps untouched when Revision B lands", "eval T-03 · gate"],
  ["850", "non-live tests passed on the integrated build, 8 deselected", "PROGRESS.md · gate"],
];
stats.forEach(([n, l, s], i) => {
  const t = PROOF.tiles[i];
  T(n, t.x + 26, t.y + 24, t.w - 52, 64, { font: FONT.head, size: 34, bold: true, color: i === 2 ? C.CORAL_DEEP : C.TEAL });
  T(l, t.x + 26, t.y + 102, t.w - 52, 110, { size: 16, color: C.INK, line: 1.08 });
  T(s, t.x + 26, t.y + 230, t.w - 52, 26, { font: FONT.mono, size: 12, bold: true, color: C.MUTED });
});
const sx = PROOF.side.x + 30, sw = PROOF.side.w - 60;
T([
  br("Models, cost, speed", { fontFace: FONT.head, fontSize: 21, bold: true, color: C.AMBER, paraSpaceAfter: 10 }),
  br("Default run: 0 paid model calls. The math is plain Python.", { fontSize: 14, color: C.PAPER, paraSpaceAfter: 9 }),
  br("Models: claude-sonnet-5-5 and gpt-5.4-mini (opt-in), gpt-6.1-terra via Codex (chat), faster-whisper (local speech), ElevenLabs Flash v2.5 (voice).", { fontSize: 14, color: C.PAPER, paraSpaceAfter: 9 }),
  br("Speed: both demo jobs end to end in 72.5 s (one replay run).", { fontSize: 14, color: C.PAPER, paraSpaceAfter: 9 }),
  run("Live cost per run: INCONCLUSIVE, no production key yet.", { fontSize: 14, color: C.AMBER_GLOW, bold: true }),
], sx, PROOF.side.y + 28, sw, PROOF.side.h - 56, { line: 1.08 });
T("All accuracy checks run on one synthetic fixture and its oracle. Sources and commands for each number are in the speaker notes.", 72, 782, 1000, 50, { size: 13, color: C.MUTED, italic: true });
slide.addNotes(`Proof (45 s). Every number, with its source:
- $54,000 and "$1": evals/test_t05_leveling_oracle.py; fixtures/ground_truth.json (leveled totals V-A $1,304,700; V-B Rev B $1,318,350; V-C $1,329,000).
- 65 kA vs 100 kA, critical finding R-02 with two citations: evals/test_t06_compliance_oracle.py; fixtures/ground_truth.json.
- 1 email per vendor after SIGKILL, 10/10: evals/test_t01_kill9_resume.py; PROGRESS.md row W1.2.
- 8 re-run, 3 satisfied, 3 pending, 20 untouched: evals/test_t03_rev_b_invalidation.py; PROGRESS.md row W1.2.
- 850 passed, 8 deselected: PROGRESS.md enterprise integration gate on 1a9de5c, command uv run --all-packages python -m pytest -m "not live" -p no:cacheprovider -q, 1741.87 s, Windows 11, single run. (Earlier main gate #3 on 45e6409: 567 passed, 7 deselected.)
- 0 paid model calls by default: README "Models and cost per run".
- Models: servers/specialist_common/src/amber_specialist_common/llm.py:26 (claude-sonnet-5-5); packages/amber_harness/src/amber_harness/llm.py:115 (gpt-5.4-mini); apps/amberd/src/amberd/assistant_providers.py:26 (gpt-6.1-terra, Codex assistant) and :473 (faster-whisper tiny.en). openai/gpt-oss-120b is the test-only Groq default. Voice output on the new branch uses ElevenLabs.
- 72.5 s: PROGRESS.md #16, coordinator run of scripts/demo.py --fresh --no-hold --ui none, both jobs, one run, replay mode. Not a latency benchmark.
- Live $/run INCONCLUSIVE: PROGRESS.md #13 (no Anthropic or OpenAI key; one Groq call hit HTTP 413).
- Single fixture: docs/deck/slides.md slide 7; no variant suite exists yet.`);

// ================= 10. Close =================
start("10-close", { dark: true, title: "Built for the weeks Amber can’t babysit" });
const judge = [
  ["40%", "Accuracy", "Oracle-exact totals, the $54k catch, the critical spec miss."],
  ["30%", "Customer value", "The PM sets a goal and approves plan, reminder and award, not four bids by hand."],
  ["20%", "Trustworthiness", "Every figure cited, no invented vendors, a person approves, one-tap stop."],
  ["10%", "Build quality", "One command: make demo. 850 tests in the gate."],
];
T("KAYA’S JUDGING WEIGHTS", 72, 160, 600, 24, { font: FONT.mono, size: 14, bold: true, color: C.SEAFOAM, charSpacing: 1 });
judge.forEach(([p, h, b], i) => {
  const y = 198 + i * 106;
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { ...box(72, y, 92, 50), rectRadius: 0.2, fill: { color: C.AMBER }, line: { color: C.AMBER } });
  T(p, 72, y + 10, 92, 32, { font: FONT.head, size: 18, bold: true, color: C.INK, align: "center" });
  T([br(h, { fontFace: FONT.head, fontSize: 19, bold: true, color: C.SEAFOAM }), run(b, { fontSize: 15, color: C.PAPER })], 186, y, 560, 100, { line: 1.05 });
});
T([
  br("Shipped beyond Round 1", { fontFace: FONT.head, fontSize: 20, bold: true, color: C.AMBER, paraSpaceAfter: 6 }),
  br("Identity and roles · Gmail MCP intake with quarantine · backup and restore · uncertain-send reconciliation · PO lifecycle tools · adaptive planning · an MCP interop pack for Kaya", { fontSize: 15, color: C.PAPER, paraSpaceAfter: 14 }),
  br("Next", { fontFace: FONT.head, fontSize: 20, bold: true, color: C.AMBER, paraSpaceAfter: 6 }),
  run("A variant suite with a held-out split for accuracy numbers, and a live cost run with a production key.", { fontSize: 15, color: C.PAPER }),
], 820, 178, 708, 400, { line: 1.08 });
T([
  br("Team: {{TBD: team names and affiliations}}", { fontSize: 16, bold: true, color: C.PAPER, paraSpaceAfter: 6 }),
  br("github.com/manyakaistha/amber-computer", { fontFace: FONT.mono, fontSize: 15, bold: true, color: C.SEAFOAM }),
  br("make demo", { fontFace: FONT.mono, fontSize: 15, bold: true, color: C.SEAFOAM, paraSpaceAfter: 6 }),
  run("MCP-compatible, independent implementation; not affiliated with or endorsed by Kaya or its Amber product. Synthetic data.", { fontSize: 11, color: "8FB3AC" }),
], 72, 640, 760, 200, { line: 1.1 });
slide.addNotes(`Close (30 s). Map to the official judging weights: Accuracy 40%, Customer value 30%, Trustworthiness 20%, Build quality 10%. Source: the Devpost Resources page, "A Note on Judging" (https://kaya-ai-grand-challenge.devpost.com/resources), as recorded in kaya-track01-blueprint/research/01-hackathon-kaya.md section 4 (lines 176-182) and IMPLEMENTATION_BLUEPRINT.md:43. Round 2 adds extra weight for improvement during Round 2; its size is not published.
- The PM approves the plan, the reminder and the award: docs/deck/slides.md slide 9 and blueprint section 2.2. This is the workflow, not a measured time saving; do not quote hours saved.
- Shipped beyond Round 1: enterprise modules E0 to E9 (docs/enterprise-roadmap/, PROGRESS.md "Enterprise queue"), merged to main in PR #55 (commit 34f80cc), integration gate 850 passed.
- Next: variant suite and accuracy report (blueprint section 13), live T-17 economics (PROGRESS.md #13).
- Team names are a placeholder: {{TBD: team names and affiliations}}.
- Repo and run command: README "Quick start".`);

const out = join(ROOT, "pitch.pptx");
await pres.writeFile({ fileName: out });
console.log("wrote", out, existsSync(out));
