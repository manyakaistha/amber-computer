// Shared design tokens and slide geometry. Scene SVGs use a 1600 x 900 canvas: 120 units = 1 inch.
export const U = 120;
export const W = 1600;
export const H = 900;
export const inch = (v) => v / U;

export const C = {
  INK: "10282B",
  NIGHT: "0E2629",
  TEAL: "15545A",
  TEAL_MID: "2A8C88",
  SEAFOAM: "A6DDD0",
  WASH: "DBECE6",
  SAGE: "EDF3EF",
  PAPER: "FBFCFA",
  AMBER: "F4A533",
  AMBER_DEEP: "C9761A",
  AMBER_TEXT: "8A4E0C",
  AMBER_GLOW: "FFD889",
  CORAL: "E5534B",
  CORAL_DEEP: "A8322C",
  MINT: "3FBF8A",
  MINT_TEXT: "1F7A54",
  MUTED: "456061",
  EDGE: "CDDBD5",
  VIOLET: "7C5CFF",
  CYAN: "2FD0F5",
};

export const FONT = {
  head: "Rockwell",
  body: "Arial",
  mono: "Courier New",
};

// Title zone shared by every content slide (same position, font, size).
export const TITLE = { x: 72, y: 44, w: 1456, h: 92 };
