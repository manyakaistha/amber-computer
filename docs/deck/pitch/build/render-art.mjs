// Compose per-slide scene art (1600 x 900 SVG) from the hand-drawn character files, then rasterize to PNG.
// Native slide text is added later by build-deck.mjs; scenes hold only drawings and diagram labels.
// Usage: node build/render-art.mjs
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { renderSvgs } from "./render-svg.mjs";
import { C, W, H } from "./layout.mjs";
import { DASH, ACT_SHOT, STOP_PANEL, BUBBLE, PROOF, VOICE_SHOT } from "./geometry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CHAR_DIR = join(ROOT, "art", "characters");
const SCENE_DIR = join(ROOT, "art", "scenes");
const PNG_DIR = join(ROOT, "art", "png");
mkdirSync(SCENE_DIR, { recursive: true });
mkdirSync(PNG_DIR, { recursive: true });

const hex = (k) => `#${C[k] ?? k}`;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// ---------- character placement ----------
const cache = new Map();
function load(name, dir = CHAR_DIR) {
  const key = `${dir}/${name}`;
  if (!cache.has(key)) {
    const svg = readFileSync(join(dir, `${name}.svg`), "utf8");
    const m = svg.match(/viewBox="\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"/);
    const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    cache.set(key, { vb: m.slice(1).map(Number), inner });
  }
  return cache.get(key);
}
// Place a character with its viewBox height mapped to h; (x, y) is the top-left of the viewBox box.
function char(name, x, y, h, { flip = false, sticker = false, dir, opacity = 1 } = {}) {
  const { vb, inner: raw } = load(name, dir);
  const w = (h * vb[2]) / vb[3];
  // On dark slides the die-cut sticker rim replaces the soft contact shadow, which would otherwise grow a white halo.
  const inner = sticker ? raw.replace(/<ellipse[^>]*fill="#10282B"[^>]*opacity="\.1\d"[^>]*\/>/g, "") : raw;
  let el = `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${vb.join(" ")}" overflow="visible">${inner}</svg>`;
  if (flip) el = `<g transform="translate(${2 * x + w} 0) scale(-1 1)">${el}</g>`;
  if (sticker) el = `<g filter="url(#sticker)">${el}</g>`;
  if (opacity !== 1) el = `<g opacity="${opacity}">${el}</g>`;
  return el;
}

// ---------- drawing helpers ----------
const text = (x, y, s, { size = 22, fill = "INK", font = "Arial", weight = 400, anchor = "start", ls = 0 } = {}) =>
  `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="${weight}" fill="${hex(fill)}" text-anchor="${anchor}"${ls ? ` letter-spacing="${ls}"` : ""}>${esc(s)}</text>`;

function stamp(label, cx, cy, { rot = -5, color = "MINT", size = 26, fill = "PAPER" } = {}) {
  const w = label.length * size * 0.62 + size * 1.4;
  const h = size * 1.9;
  return `<g transform="translate(${cx} ${cy}) rotate(${rot})">
    <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="${h * 0.28}" fill="${hex(fill)}" stroke="${hex(color)}" stroke-width="4.5"/>
    <rect x="${-w / 2 + 7}" y="${-h / 2 + 7}" width="${w - 14}" height="${h - 14}" rx="${h * 0.2}" fill="none" stroke="${hex(color)}" stroke-width="2"/>
    <text x="0" y="${size * 0.36}" font-family="Courier New" font-weight="700" font-size="${size}" fill="${hex(color)}" text-anchor="middle" letter-spacing="1.5">${esc(label)}</text>
  </g>`;
}

const arrow = (d, { color = "INK", width = 5, dash = false, head = true } = {}) =>
  `<path d="${d}" fill="none" stroke="${hex(color)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${dash ? ' stroke-dasharray="2 13"' : ""}${head ? ` marker-end="url(#head-${color})"` : ""}/>`;

const card = (x, y, w, h, { fill = "PAPER", stroke = "EDGE", sw = 3, r = 26, shadow = true } = {}) =>
  `${shadow ? `<rect x="${x + 6}" y="${y + 9}" width="${w}" height="${h}" rx="${r}" fill="#${C.INK}" opacity=".10"/>` : ""}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${hex(fill)}" stroke="${hex(stroke)}" stroke-width="${sw}"/>`;

// Screen frame: a raised "window" with three dots; the screenshot itself is placed natively on the slide.
const frame = (x, y, w, h, { dark = false } = {}) => `
  <rect x="${x - 12 + 8}" y="${y - 40 + 12}" width="${w + 24}" height="${h + 52}" rx="22" fill="#${C.INK}" opacity="${dark ? 0.5 : 0.14}"/>
  <rect x="${x - 12}" y="${y - 40}" width="${w + 24}" height="${h + 52}" rx="22" fill="${dark ? "#1C3B3E" : "#FFFFFF"}" stroke="${dark ? "#2F5559" : hex("INK")}" stroke-width="${dark ? 2 : 4}"/>
  <circle cx="${x + 14}" cy="${y - 20}" r="7" fill="${hex("CORAL")}"/><circle cx="${x + 36}" cy="${y - 20}" r="7" fill="${hex("AMBER")}"/><circle cx="${x + 58}" cy="${y - 20}" r="7" fill="${hex("MINT")}"/>
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${hex("SAGE")}"/>`;

const DEFS = `<defs>
  <filter id="sticker" x="-20%" y="-20%" width="140%" height="140%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="7" result="grow"/>
    <feFlood flood-color="#${C.PAPER}"/><feComposite in2="grow" operator="in" result="rim"/>
    <feOffset in="rim" dx="5" dy="7" result="drop0"/><feFlood flood-color="#000" flood-opacity=".35"/><feComposite in2="drop0" operator="in" result="drop"/>
    <feMerge><feMergeNode in="drop"/><feMergeNode in="rim"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
  <pattern id="dots" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.8" fill="#${C.INK}" opacity=".07"/></pattern>
  <pattern id="dots-dark" width="40" height="40" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.8" fill="#${C.SEAFOAM}" opacity=".08"/></pattern>
  ${["INK", "TEAL", "AMBER_DEEP", "CORAL", "MINT", "SEAFOAM", "PAPER", "AMBER"].map((k) => `<marker id="head-${k}" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse"><path d="M0.5 0.8 L9 5 L0.5 9.2 Z" fill="${hex(k)}" stroke="${hex(k)}" stroke-width="1" stroke-linejoin="round"/></marker>`).join("")}
</defs>`;

const bg = (dark) =>
  dark
    ? `<rect width="${W}" height="${H}" fill="${hex("NIGHT")}"/><rect width="${W}" height="${H}" fill="url(#dots-dark)"/>`
    : `<rect width="${W}" height="${H}" fill="${hex("SAGE")}"/><rect width="${W}" height="${H}" fill="url(#dots)"/>`;

const scene = (dark, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${DEFS}${bg(dark)}${body}</svg>`;

// Tiny drawn icons used in rows (all INK-outlined, 64-unit box at x,y).
const icon = {
  clock: (x, y, c = "AMBER") => `<g transform="translate(${x} ${y})"><circle cx="32" cy="32" r="28" fill="${hex(c)}" stroke="${hex("INK")}" stroke-width="5"/><path d="M32 16 V33 L44 40" fill="none" stroke="${hex("INK")}" stroke-width="5" stroke-linecap="round"/></g>`,
  lens: (x, y, c = "SEAFOAM") => `<g transform="translate(${x} ${y})"><circle cx="27" cy="27" r="19" fill="${hex(c)}" stroke="${hex("INK")}" stroke-width="5"/><path d="M41 41 L58 58" stroke="${hex("INK")}" stroke-width="8" stroke-linecap="round"/></g>`,
  envelopes: (x, y, c = "CORAL") => `<g transform="translate(${x} ${y})"><rect x="14" y="4" width="46" height="32" rx="5" fill="${hex("PAPER")}" stroke="${hex("INK")}" stroke-width="4"/><rect x="4" y="22" width="46" height="32" rx="5" fill="${hex("PAPER")}" stroke="${hex("INK")}" stroke-width="4.5"/><path d="M6 25 L27 41 L48 25" fill="none" stroke="${hex("INK")}" stroke-width="4" stroke-linejoin="round"/><circle cx="52" cy="50" r="11" fill="${hex(c)}" stroke="${hex("INK")}" stroke-width="3.5"/><path d="M52 44 V51 M52 55 V56" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/></g>`,
  check: (x, y, c = "MINT") => `<g transform="translate(${x} ${y})"><circle cx="32" cy="32" r="28" fill="${hex(c)}" stroke="${hex("INK")}" stroke-width="5"/><path d="M19 33 L28 42 L46 22" fill="none" stroke="${hex("INK")}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>`,
};

// Mini DAG drawing; dirty = indexes of nodes that re-run.
function miniDag(x, y, w, h, { dirty = [] } = {}) {
  const rows = [2, 3, 3, 2, 1];
  const cols = rows.length;
  const pts = [];
  rows.forEach((n, c) => {
    for (let r = 0; r < n; r++) pts.push({ c, r, n, x: x + (c * w) / (cols - 1), y: y + ((r + 0.5) * h) / n });
  });
  let edges = "";
  for (const a of pts)
    for (const b of pts) {
      if (b.c !== a.c + 1) continue;
      if (Math.abs((a.r + 0.5) / a.n - (b.r + 0.5) / b.n) > 0.4) continue;
      const di = dirty.includes(pts.indexOf(a)) && dirty.includes(pts.indexOf(b));
      edges += `<path d="M${a.x} ${a.y} C${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y} ${b.x} ${b.y}" fill="none" stroke="${hex(di ? "AMBER_DEEP" : "INK")}" stroke-width="${di ? 6 : 3.5}" opacity="${di ? 1 : 0.5}"/>`;
    }
  const nodes = pts
    .map((p, i) => {
      const d = dirty.includes(i);
      return `<rect x="${p.x - 26}" y="${p.y - 15}" width="52" height="30" rx="12" fill="${hex(d ? "AMBER" : "PAPER")}" stroke="${hex("INK")}" stroke-width="4"/>${d ? `<path d="M${p.x - 8} ${p.y - 5} a9 9 0 1 1 -1 10" fill="none" stroke="${hex("INK")}" stroke-width="3.5" stroke-linecap="round"/>` : `<path d="M${p.x - 9} ${p.y} l6 6 l12 -12" fill="none" stroke="${hex("MINT")}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`}`;
    })
    .join("");
  return edges + nodes;
}

// ---------- scenes ----------
const S = {};

// 1. Cover (dark): the cast on stage. Text sits at left (x 72..700).
S["01-cover"] = () =>
  scene(
    true,
    `
  <ellipse cx="1130" cy="520" rx="470" ry="380" fill="#${C.TEAL}" opacity=".55" filter="url(#soft)"/>
  <ellipse cx="1110" cy="842" rx="470" ry="34" fill="#000" opacity=".25"/>
  ${char("tern-fly", 1150, 40, 210, { sticker: true })}
  ${char("crew-checkers", 1040, 372, 270, { sticker: true })}
  ${char("crew-scout", 1290, 384, 258, { sticker: true, flip: true })}
  ${char("crew-tally", 1000, 540, 290, { sticker: true })}
  ${char("crew-forecast", 1250, 540, 290, { sticker: true })}
  ${char("amber-handoff", 610, 430, 400, { sticker: true })}
  ${stamp("SENT ONCE", 1440, 318, { rot: 8, color: "MINT", size: 24 })}
  `,
  );

// 2. Problem: Amber juggling the paperwork. Text cards on the right (x 760..1528).
S["02-problem"] = () =>
  scene(
    false,
    `
  <circle cx="370" cy="520" r="300" fill="#${C.WASH}"/>
  ${char("prop-docs", 300, 520, 300)}
  ${char("amber-juggle", 70, 200, 560)}
  ${stamp("ON SITE BY 2027-12-01", 360, 820, { rot: -4, color: "CORAL", size: 26 })}
  ${card(760, 168, 768, 196)}
  ${card(760, 392, 768, 196)}
  ${card(760, 616, 768, 196)}
  ${icon.clock(792, 202)}
  ${icon.lens(792, 426)}
  ${icon.envelopes(792, 650)}
  `,
  );

// 3. Amber -> MCP -> Tern harness.
S["03-harness"] = () =>
  scene(
    false,
    `
  <path d="M98 168 h534 a26 26 0 0 1 26 26 v214 a26 26 0 0 1 -26 26 h-330 l-58 54 l8 -54 h-152 a26 26 0 0 1 -26 -26 v-214 a26 26 0 0 1 26 -26 z" fill="#${C.PAPER}" stroke="#${C.INK}" stroke-width="5" stroke-linejoin="round"/>
  ${char("amber-talk", 70, 488, 330)}
  ${arrow("M420 560 C560 560 620 420 812 420", { color: "AMBER_DEEP", width: 10 })}
  ${arrow("M812 600 C700 600 640 660 440 660", { color: "TEAL", width: 6, dash: true })}
  <rect x="545" y="452" width="150" height="46" rx="23" fill="#${C.AMBER}" stroke="#${C.INK}" stroke-width="4"/>
  <rect x="530" y="616" width="250" height="40" rx="20" fill="#${C.PAPER}" stroke="#${C.TEAL}" stroke-width="3"/>
  ${text(655, 643, "status + packet", { size: 19, font: "Courier New", weight: 700, anchor: "middle", fill: "TEAL" })}
  ${text(620, 483, "MCP", { size: 24, font: "Courier New", weight: 700, anchor: "middle" })}
  ${card(830, 168, 698, 512, { fill: "WASH", stroke: "TEAL", sw: 5, r: 34 })}
  <rect x="860" y="190" width="250" height="44" rx="22" fill="#${C.TEAL}"/>
  ${text(985, 220, "TERN HARNESS", { size: 22, font: "Courier New", weight: 700, anchor: "middle", fill: "PAPER", ls: 2 })}
  ${char("owl-ledger", 1316, 190, 230)}
  ${char("crew-scout", 846, 436, 236, { flip: true })}
  ${char("crew-tally", 1000, 436, 236)}
  ${char("crew-checkers", 1150, 420, 252)}
  ${char("crew-forecast", 1300, 436, 236)}
  `,
  );

// 4. How it works: goal -> plan -> crew -> ledger + approval -> packet. Rev B inset at bottom.
S["04-how"] = () => {
  const lab = (x, y, s) => text(x, y, s, { size: 25, weight: 700, anchor: "middle" });
  const sub = (x, y, s) => text(x, y, s, { size: 20, anchor: "middle", fill: "MUTED" });
  return scene(
    false,
    `
  ${card(72, 196, 220, 330, { r: 24 })}
  ${char("amber-handoff", 86, 226, 200)}
  ${lab(182, 448, "1  Goal")}
  ${sub(182, 478, "plain English,")}${sub(182, 504, "over MCP")}
  ${arrow("M300 360 L338 360")}
  ${card(350, 196, 270, 330, { r: 24 })}
  ${miniDag(388, 250, 194, 170)}
  ${lab(485, 448, "2  Plan")}
  ${sub(485, 478, "a durable DAG")}${sub(485, 504, "of typed steps")}
  ${arrow("M628 360 L666 360")}
  ${card(678, 196, 430, 330, { r: 24, fill: "WASH", stroke: "TEAL", sw: 4 })}
  ${char("crew-scout", 676, 196, 150, { flip: true })}
  ${char("crew-tally", 776, 196, 150)}
  ${char("crew-checkers", 876, 190, 156)}
  ${char("crew-forecast", 976, 196, 150)}
  ${text(751, 368, "parse", { size: 20, anchor: "middle", weight: 700, fill: "TEAL" })}
  ${text(851, 368, "level", { size: 20, anchor: "middle", weight: 700, fill: "TEAL" })}
  ${text(951, 368, "comply", { size: 20, anchor: "middle", weight: 700, fill: "TEAL" })}
  ${text(1051, 368, "forecast", { size: 20, anchor: "middle", weight: 700, fill: "TEAL" })}
  ${text(893, 410, "quotes · bids · spec · delivery risk", { size: 20, anchor: "middle", fill: "MUTED" })}
  ${lab(893, 448, "3  Specialist crew")}
  ${sub(893, 478, "each one an MCP server")}
  ${arrow("M1116 360 L1154 360")}
  ${card(1166, 196, 196, 330, { r: 24 })}
  ${char("owl-ledger", 1150, 206, 118)}
  ${char("pm-approve", 1252, 206, 118)}
  ${stamp("ONCE", 1214, 352, { rot: -6, color: "MINT", size: 18 })}
  ${stamp("OK?", 1312, 352, { rot: 6, color: "AMBER_DEEP", size: 18 })}
  ${lab(1264, 448, "4  Ledger + you")}
  ${sub(1264, 478, "sent once,")}${sub(1264, 504, "approved")}
  ${arrow("M1370 360 L1408 360")}
  ${card(1420, 196, 108, 330, { r: 24 })}
  <g transform="translate(1436 240) rotate(-4)">
    <rect width="74" height="96" rx="8" fill="#fff" stroke="#${C.INK}" stroke-width="4"/>
    <path d="M14 22 h46 M14 38 h46 M14 54 h30" stroke="#${C.INK}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="54" cy="76" r="11" fill="#${C.MINT}" stroke="#${C.INK}" stroke-width="3"/>
  </g>
  ${lab(1474, 448, "5")}${lab(1474, 478, "Packet")}
  ${sub(1474, 504, "draft PO")}
  ${card(72, 580, 1456, 260, { r: 28, fill: "PAPER", stroke: "AMBER_DEEP", sw: 4 })}
  ${miniDag(940, 640, 520, 150, { dirty: [3, 4, 7, 10] })}
  ${stamp("REV B", 860, 612, { rot: -8, color: "AMBER_DEEP", size: 22 })}
  `,
  );
};

// 5. Trust: four promises, each with its character. Text native at right of each card.
S["05-trust"] = () =>
  scene(
    false,
    `
  ${card(72, 166, 704, 318)}
  ${card(824, 166, 704, 318)}
  ${card(72, 520, 704, 318)}
  ${card(824, 520, 704, 318)}
  ${char("owl-ledger", 84, 182, 290)}
  ${char("crew-scout", 836, 196, 276, { flip: true })}
  ${char("pm-approve", 84, 536, 290)}
  ${char("prop-stop-button", 836, 560, 250)}
  ${stamp("SENT ONCE", 660, 168, { rot: -5, color: "MINT", size: 20 })}
  ${stamp("CITED", 1452, 168, { rot: 4, color: "TEAL", size: 20 })}
  ${stamp("APPROVED", 666, 522, { rot: 4, color: "AMBER_DEEP", size: 20 })}
  ${stamp("STOPPED BY YOU", 1388, 522, { rot: -4, color: "CORAL", size: 20 })}
  `,
  );

// 6. Mission Control: one hero crop, three supporting crops; screenshots placed natively. Tern points at them.
S["06-dashboard"] = () =>
  scene(
    false,
    `
  ${[DASH.hero, ...DASH.side, DASH.ledger].map((t) => frame(t.x, t.y, t.w, t.h)).join("")}
  ${char("tern-point", 1318, 718, 150, { flip: true })}
  `,
  );

// 7. Activity + stop. Top: the real Activity page as a hero strip. Bottom right: the PM hits Stop, Tern replies.
// Speech bubble with its tail pointing left at the PM; the reply itself is native text on the slide.
const bubble = ({ x, y, w, h }) => `
  <path d="M${x + 24} ${y + 8} h${w - 48} a24 24 0 0 1 24 24 v${h - 56} a24 24 0 0 1 -24 24 h${-(w - 48)} a24 24 0 0 1 -24 -24 v-40 l-34 -10 l34 -22 v${-(h - 128)} a24 24 0 0 1 24 -24 z"
    transform="translate(6 9)" fill="#${C.INK}" opacity=".10"/>
  <path d="M${x + 24} ${y} h${w - 48} a24 24 0 0 1 24 24 v${h - 48} a24 24 0 0 1 -24 24 h${-(w - 48)} a24 24 0 0 1 -24 -24 v-40 l-34 -10 l34 -22 v${-(h - 120)} a24 24 0 0 1 24 -24 z"
    fill="#${C.PAPER}" stroke="#${C.INK}" stroke-width="4" stroke-linejoin="round"/>`;
S["07-activity"] = () =>
  scene(
    false,
    `
  ${stamp("NEW", 1462, 92, { rot: 6, color: "CORAL", size: 26 })}
  ${frame(ACT_SHOT.x, ACT_SHOT.y, ACT_SHOT.w, ACT_SHOT.h)}
  ${card(STOP_PANEL.x, STOP_PANEL.y, STOP_PANEL.w, STOP_PANEL.h, { r: 28, fill: "PAPER", stroke: "CORAL", sw: 4 })}
  ${char("pm-stop", 604, 540, 300)}
  ${bubble(BUBBLE)}
  ${stamp("STOPPED BY YOU", 1392, 512, { rot: 4, color: "CORAL", size: 18 })}
  ${char("amber-talk", 64, 720, 138)}
  `,
  );

// 8. Voice (dark): glowing orb with conversation.
S["08-voice"] = () =>
  scene(
    true,
    `
  <circle cx="360" cy="420" r="300" fill="#${C.VIOLET}" opacity=".20" filter="url(#soft)"/>
  ${char("prop-voice-orb", 90, 150, 540)}
  ${frame(VOICE_SHOT.x, VOICE_SHOT.y, VOICE_SHOT.w, VOICE_SHOT.h, { dark: true })}
  `,
  );

// 9. Proof: stat tiles at left (3 x 2), dark "models, cost, speed" card at right.
S["09-proof"] = () =>
  scene(
    false,
    `
  ${PROOF.tiles.map((t) => card(t.x, t.y, t.w, t.h, { r: 24 })).join("")}
  ${card(PROOF.side.x, PROOF.side.y, PROOF.side.w, PROOF.side.h, { fill: "NIGHT", stroke: "NIGHT", r: 28 })}
  ${char("crew-checkers", 1372, 706, 180)}
  `,
  );

// 10. Close (dark): why it wins, what shipped, team. Curtain call along the bottom right.
S["10-close"] = () =>
  scene(
    true,
    `
  <ellipse cx="1200" cy="880" rx="520" ry="60" fill="#${C.TEAL}" opacity=".55" filter="url(#soft)"/>
  ${char("amber-handoff", 860, 640, 200, { sticker: true })}
  ${char("crew-scout", 1010, 664, 176, { sticker: true, flip: true })}
  ${char("crew-tally", 1110, 664, 176, { sticker: true })}
  ${char("crew-checkers", 1210, 650, 190, { sticker: true })}
  ${char("crew-forecast", 1310, 664, 176, { sticker: true })}
  ${char("owl-ledger", 1410, 650, 190, { sticker: true })}
  `,
  );

// ---------- run ----------
const only = process.argv[2];
const files = [];
for (const [name, fn] of Object.entries(S)) {
  if (only && !name.startsWith(only)) continue;
  const f = join(SCENE_DIR, `slide-${name}.svg`);
  writeFileSync(f, fn());
  files.push(f);
}
const browser = await chromium.launch({ channel: "chrome" });
const outs = await renderSvgs(files, PNG_DIR, 2, browser);
await browser.close();
outs.forEach((o) => console.log(o));
