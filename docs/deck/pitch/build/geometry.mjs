// Geometry shared by the scene art and the native slide layer (1600 x 900 units, 120 per inch).
// Screenshot crops come from build/crops.json (boxes in CSS px of the 1600 x 1000 captures); each slot below
// fixes x, y and width, and the height follows the crop's aspect ratio so nothing is stretched.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PITCH = join(dirname(fileURLToPath(import.meta.url)), "..");
export const CROPS = JSON.parse(readFileSync(join(PITCH, "build", "crops.json"), "utf8"));

// A screenshot slot: { x, y, w, key, label } -> adds h from the crop box and the zoom (scene units per CSS px).
const slot = (s) => {
  const [x0, y0, x1, y1] = CROPS[s.key].box;
  const zoom = s.w / (x1 - x0);
  return { ...s, h: Math.round((y1 - y0) * zoom), zoom };
};

// Slide 6 (Mission Control): one large hero crop and three supporting crops, each zoomed to one region.
export const DASH = {
  hero: slot({ x: 84, y: 196, w: 860, key: "decide", label: "Decide: the award draft, every bid compared" }),
  side: [
    slot({ x: 1072, y: 196, w: 444, key: "watch", label: "Watch: 41 of 43 steps done" }),
    slot({ x: 1072, y: 462, w: 444, key: "cited", label: "Check: every figure cited" }),
  ],
  ledger: slot({ x: 84, y: 684, w: 412, key: "ledger", label: "Ledger: each RFQ sent once" }),
};

// Slide 7 (Activity + Stop): the real Activity page as a full-width hero strip, then the Stop story below.
export const ACT_SHOT = slot({ x: 84, y: 196, w: 1432, key: "activity", label: "Activity page, live: waiting on you" });
export const STOP_PANEL = { x: 600, y: 504, w: 928, h: 352 };
export const BUBBLE = { x: 936, y: 580, w: 572, h: 196 };

// Slide 8 (voice): the composer while Tern is speaking.
export const VOICE_SHOT = slot({ x: 120, y: 772, w: 480, key: "voice-speaking", label: "Ask Tern, speaking (live capture)" });

export const PROOF = {
  tiles: [0, 1, 2, 3, 4, 5].map((i) => ({ x: 72 + (i % 3) * 336, y: 168 + Math.floor(i / 3) * 300, w: 312, h: 276 })),
  side: { x: 1110, y: 168, w: 418, h: 576 },
};
