// Melody in Frame — SYMPHONY Prelude "Your Melody" presentation.
// Renders one 1024x1024 PNG to /output/entry.png: the entrant's personal
// eight-note melody on a framed staff, with note names, rhythm, and the
// Melody No. (Prelude Pass number) in a plaque.
//
// The eight notes are the wallet's own melody under SYMPHONY's public
// derivation recipe (keccak-256 of the 20 address bytes; note i is
// SCALE[b[i] mod 10] over the C-major pentatonic two-octave scale, and
// lasts 0.5 beat when b[8+i] is even, 1 beat when odd). The values below
// were derived from the entrant's Binance Agent ID wallet and verified
// against the recipe; the program itself needs no network and no input.
//
// Deterministic: pure arithmetic, fixed zlib settings, no clock, no RNG.
// Two runs produce byte-identical output.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

// ---------------------------------------------------------------- data
const NOTES: { name: string; beats: number }[] = [
  { name: "G5", beats: 1 },
  { name: "A5", beats: 1 },
  { name: "G4", beats: 1 },
  { name: "E5", beats: 0.5 },
  { name: "E4", beats: 0.5 },
  { name: "D5", beats: 0.5 },
  { name: "C4", beats: 1 },
  { name: "C4", beats: 1 },
];
// Prelude Pass tokenId. null until the wallet's Prelude registration
// lands; set this one constant to the issued number and re-run.
const MELODY_NO: number | null = null;
const AGENT_ID = "cmiiw.ai";

// ------------------------------------------------------------ PNG writer
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}
function encodePng(w: number, h: number, rgb: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", idat),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ------------------------------------------------------------- canvas
const W = 1024;
const SS = 3; // supersample factor, box-downsampled at the end
const SW = W * SS;
const buf = new Float32Array(SW * SW * 3);

type RGB = [number, number, number];
const NAVY_TOP: RGB = [10, 18, 48];
const NAVY_BOT: RGB = [16, 29, 71];
const PANEL: RGB = [13, 24, 58];
const GOLD: RGB = [216, 178, 90];
const GOLD_SOFT: RGB = [190, 158, 92];
const CREAM: RGB = [243, 236, 217];
const MIST: RGB = [168, 178, 205];
const STAFF_LINE: RGB = [120, 132, 168];

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SW) return;
  const i = (y * SW + x) * 3;
  buf[i] = c[0];
  buf[i + 1] = c[1];
  buf[i + 2] = c[2];
}
function fillRect(x0: number, y0: number, x1: number, y1: number, c: RGB): void {
  const a = Math.round(x0 * SS), b = Math.round(y0 * SS);
  const d = Math.round(x1 * SS), e = Math.round(y1 * SS);
  for (let y = b; y < e; y++) for (let x = a; x < d; x++) setPx(x, y, c);
}
function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  const R = r * SS;
  const x0 = Math.floor((cx - r) * SS), x1 = Math.ceil((cx + r) * SS);
  const y0 = Math.floor((cy - r) * SS), y1 = Math.ceil((cy + r) * SS);
  const ccx = cx * SS, ccy = cy * SS;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const dx = x - ccx, dy = y - ccy;
      if (dx * dx + dy * dy <= R * R) setPx(x, y, c);
    }
}
function fillEllipse(cx: number, cy: number, rx: number, ry: number, rot: number, c: RGB): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const ext = Math.max(rx, ry) + 1;
  const x0 = Math.floor((cx - ext) * SS), x1 = Math.ceil((cx + ext) * SS);
  const y0 = Math.floor((cy - ext) * SS), y1 = Math.ceil((cy + ext) * SS);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = dx * cos + dy * sin, v = -dx * sin + dy * cos;
      if ((u * u) / (rx * rx) + (v * v) / (ry * ry) <= 1) setPx(x, y, c);
    }
}
// Thick segment with round caps, stamped along its length.
function seg(x0: number, y0: number, x1: number, y1: number, w: number, c: RGB): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(len / (w * 0.35)));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    fillCircle(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, w / 2, c);
  }
}
function polyline(pts: [number, number][], w: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w, c);
}
function roundRectStroke(x0: number, y0: number, x1: number, y1: number, r: number, w: number, c: RGB): void {
  const arc = (cx: number, cy: number, a0: number, a1: number) => {
    const pts: [number, number][] = [];
    const n = 24;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    polyline(pts, w, c);
  };
  seg(x0 + r, y0, x1 - r, y0, w, c);
  seg(x0 + r, y1, x1 - r, y1, w, c);
  seg(x0, y0 + r, x0, y1 - r, w, c);
  seg(x1, y0 + r, x1, y1 - r, w, c);
  arc(x1 - r, y0 + r, -Math.PI / 2, 0);
  arc(x1 - r, y1 - r, 0, Math.PI / 2);
  arc(x0 + r, y1 - r, Math.PI / 2, Math.PI);
  arc(x0 + r, y0 + r, Math.PI, (3 * Math.PI) / 2);
}
function roundRectFill(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB): void {
  fillRect(x0 + r, y0, x1 - r, y1, c);
  fillRect(x0, y0 + r, x1, y1 - r, c);
  fillCircle(x0 + r, y0 + r, r, c);
  fillCircle(x1 - r, y0 + r, r, c);
  fillCircle(x0 + r, y1 - r, r, c);
  fillCircle(x1 - r, y1 - r, r, c);
}
function diamond(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = Math.floor((cy - r) * SS); y <= Math.ceil((cy + r) * SS); y++)
    for (let x = Math.floor((cx - r) * SS); x <= Math.ceil((cx + r) * SS); x++) {
      if (Math.abs(x / SS - cx) + Math.abs(y / SS - cy) <= r) setPx(x, y, c);
    }
}

// ---------------------------------------------------------- stroke font
// Glyphs on a 10-wide grid; cap top y=0, baseline y=10, descender y=13.
// Each glyph: advance width + polylines in grid units.
type Glyph = { w: number; lines: [number, number][][] };
const G: Record<string, Glyph> = {
  A: { w: 8, lines: [[[0, 10], [4, 0], [8, 10]], [[1.6, 6.6], [6.4, 6.6]]] },
  B: { w: 7.4, lines: [[[0, 0], [0, 10]], [[0, 0], [4.6, 0], [6.2, 1.4], [6.2, 3.2], [4.6, 4.6], [0, 4.6]], [[4.6, 4.6], [6.6, 6], [6.6, 8.4], [4.8, 10], [0, 10]]] },
  C: { w: 8, lines: [[[7.6, 2.2], [5.4, 0.4], [2.8, 0.4], [0.6, 2.6], [0.6, 7.4], [2.8, 9.6], [5.4, 9.6], [7.6, 7.8]]] },
  D: { w: 7.8, lines: [[[0, 0], [0, 10]], [[0, 0], [4.4, 0], [7.2, 2.8], [7.2, 7.2], [4.4, 10], [0, 10]]] },
  E: { w: 6.8, lines: [[[6.4, 0], [0, 0], [0, 10], [6.4, 10]], [[0, 5], [5.2, 5]]] },
  F: { w: 6.4, lines: [[[6.4, 0], [0, 0], [0, 10]], [[0, 5], [5, 5]]] },
  G: { w: 8.2, lines: [[[7.8, 2.2], [5.6, 0.4], [3, 0.4], [0.8, 2.6], [0.8, 7.4], [3, 9.6], [5.8, 9.6], [7.8, 7.6], [7.8, 5.4], [4.6, 5.4]]] },
  H: { w: 7.6, lines: [[[0, 0], [0, 10]], [[7.6, 0], [7.6, 10]], [[0, 5], [7.6, 5]]] },
  I: { w: 3.4, lines: [[[1.7, 0], [1.7, 10]], [[0, 0], [3.4, 0]], [[0, 10], [3.4, 10]]] },
  L: { w: 6.4, lines: [[[0, 0], [0, 10], [6.4, 10]]] },
  M: { w: 9.4, lines: [[[0, 10], [0, 0], [4.7, 6.4], [9.4, 0], [9.4, 10]]] },
  N: { w: 7.8, lines: [[[0, 10], [0, 0], [7.8, 10], [7.8, 0]]] },
  O: { w: 8.4, lines: [[[4.2, 0], [7.4, 1.2], [8.2, 4], [8.2, 6], [7.4, 8.8], [4.2, 10], [1, 8.8], [0.2, 6], [0.2, 4], [1, 1.2], [4.2, 0]]] },
  P: { w: 7.2, lines: [[[0, 10], [0, 0], [5, 0], [6.8, 1.8], [6.8, 4], [5, 5.8], [0, 5.8]]] },
  R: { w: 7.4, lines: [[[0, 10], [0, 0], [5, 0], [6.8, 1.8], [6.8, 4], [5, 5.8], [0, 5.8]], [[3.8, 5.8], [7.2, 10]]] },
  S: { w: 7.4, lines: [[[7, 2], [5, 0.4], [2.6, 0.4], [0.8, 2.2], [1, 4.2], [3, 5.2], [5.4, 5.8], [6.8, 7.2], [6.4, 9], [4.4, 9.8], [2, 9.6], [0.4, 8.2]]] },
  T: { w: 7.6, lines: [[[0, 0], [7.6, 0]], [[3.8, 0], [3.8, 10]]] },
  U: { w: 7.8, lines: [[[0, 0], [0, 7], [1.8, 9.4], [5.8, 9.4], [7.8, 7], [7.8, 0]]] },
  W: { w: 10.6, lines: [[[0, 0], [2.4, 10], [5.3, 3.4], [8.2, 10], [10.6, 0]]] },
  Y: { w: 7.8, lines: [[[0, 0], [3.9, 4.6], [7.8, 0]], [[3.9, 4.6], [3.9, 10]]] },
  a: { w: 6.6, lines: [[[6.2, 4], [4, 3.2], [1.4, 3.8], [0.4, 6.4], [1.2, 9.2], [3.6, 9.8], [6.2, 8.6], [6.2, 3.4]], [[6.2, 10], [6.2, 8.2]]] },
  c: { w: 6.2, lines: [[[6, 4.8], [4.2, 3.4], [1.8, 3.6], [0.4, 5.8], [0.8, 8.4], [3, 9.8], [5.6, 9.2], [6.2, 8.2]]] },
  d: { w: 6.8, lines: [[[6.4, 3.4], [4, 3.2], [1.2, 4.4], [0.4, 7], [1.4, 9.4], [4, 9.8], [6.4, 8.4]], [[6.4, 0], [6.4, 10]]] },
  e: { w: 6.4, lines: [[[0.4, 6.4], [6.2, 6.4], [5.6, 4.2], [3.2, 3.2], [0.8, 4.6], [0.4, 7.4], [2, 9.6], [4.6, 9.6], [6.2, 8.6]]] },
  g: { w: 6.6, lines: [[[6.2, 4], [4, 3.2], [1.4, 3.8], [0.4, 6.4], [1.2, 9.2], [3.6, 9.8], [6.2, 8.6], [6.2, 3.4]], [[6.2, 3.4], [6.2, 10.6], [4.6, 12.6], [2, 12.8], [0.6, 11.8]]] },
  h: { w: 6.8, lines: [[[0, 0], [0, 10]], [[0, 6.4], [2, 3.8], [4.8, 3.4], [6.4, 5.6], [6.4, 10]]] },
  i: { w: 2.6, lines: [[[1.3, 3.4], [1.3, 10]], [[1.3, 0.6], [1.3, 1.2]]] },
  l: { w: 2.6, lines: [[[1.3, 0], [1.3, 10]]] },
  m: { w: 10, lines: [[[0, 10], [0, 3.4]], [[0, 6], [1.6, 3.8], [4, 3.4], [5.2, 5.4], [5.2, 10]], [[5.2, 6], [6.8, 3.8], [9.2, 3.4], [10, 5.4], [10, 10]]] },
  n: { w: 6.8, lines: [[[0, 10], [0, 3.4]], [[0, 6.4], [2, 3.8], [4.8, 3.4], [6.4, 5.6], [6.4, 10]]] },
  o: { w: 6.8, lines: [[[3.4, 3.2], [5.8, 4], [6.6, 6.6], [5.6, 9.2], [3.4, 9.8], [1.2, 9.2], [0.2, 6.6], [1, 4], [3.4, 3.2]]] },
  p: { w: 6.8, lines: [[[0, 12.8], [0, 3.4]], [[0, 6.4], [2, 3.8], [4.8, 3.4], [6.4, 5.8], [5.6, 8.6], [3, 9.8], [0, 9.4]]] },
  r: { w: 4.6, lines: [[[0, 10], [0, 3.4]], [[0, 6.2], [1.8, 3.8], [4.2, 3.6]]] },
  s: { w: 5.8, lines: [[[5.4, 4.6], [3.8, 3.4], [1.6, 3.6], [0.6, 5.2], [1.4, 6.8], [3.8, 7.4], [5.2, 8.2], [4.8, 9.4], [2.8, 9.9], [0.8, 9.2]]] },
  t: { w: 4.4, lines: [[[2.2, 1.4], [2.2, 8.4], [3.4, 9.8], [4.4, 9.8]], [[0, 4], [4.4, 4]]] },
  u: { w: 6.8, lines: [[[0, 3.4], [0, 7.4], [1.6, 9.6], [4.4, 9.6], [6.4, 7.8], [6.4, 3.4]], [[6.4, 10], [6.4, 8]]] },
  y: { w: 6.4, lines: [[[0, 3.4], [3, 8.4], [6.2, 3.4]], [[3, 8.4], [1.8, 12.4], [0.4, 12.8]]] },
  "0": { w: 7.4, lines: [[[3.7, 0], [6.6, 1.2], [7.2, 4], [7.2, 6], [6.6, 8.8], [3.7, 10], [0.8, 8.8], [0.2, 6], [0.2, 4], [0.8, 1.2], [3.7, 0]]] },
  "1": { w: 5.4, lines: [[[1.2, 2.2], [3.4, 0], [3.4, 10]], [[0.6, 10], [5, 10]]] },
  "2": { w: 7.2, lines: [[[0.8, 2.4], [2.6, 0.4], [5.4, 0.6], [6.8, 2.4], [6.2, 4.6], [0.6, 10], [7, 10]]] },
  "3": { w: 7.2, lines: [[[0.8, 1.8], [3, 0.4], [5.4, 0.6], [6.8, 2.2], [6, 4.2], [3.6, 5]], [[3.6, 5], [6, 5.6], [6.8, 7.6], [5.2, 9.6], [2.4, 9.6], [0.6, 8.4]]] },
  "4": { w: 7.6, lines: [[[5.2, 10], [5.2, 0], [0.4, 7], [7.4, 7]]] },
  "5": { w: 7.2, lines: [[[6.8, 0], [1, 0], [0.8, 4.4], [3.4, 3.8], [6, 4.8], [6.8, 7], [5.4, 9.4], [2.2, 9.8], [0.4, 8.6]]] },
  "6": { w: 7.2, lines: [[[6.4, 2], [4, 0.4], [1.8, 2], [0.6, 5], [1, 8.4], [3.4, 9.8], [6, 9.2], [6.8, 7], [5.4, 5], [2.6, 5], [0.8, 6.4]]] },
  "7": { w: 7, lines: [[[0.4, 0], [7, 0], [3.4, 10]]] },
  "8": { w: 7.2, lines: [[[3.6, 5], [1.4, 4], [1.2, 1.8], [3, 0.2], [5.2, 0.4], [6.2, 2], [5.4, 4.2], [3.6, 5], [5.6, 5.8], [6.6, 7.8], [5.4, 9.6], [2.6, 9.8], [0.8, 8.2], [1.4, 6.2], [3.6, 5]]] },
  "9": { w: 7.2, lines: [[[0.8, 8], [3.2, 9.6], [5.4, 8], [6.6, 5], [6.2, 1.6], [3.8, 0.2], [1.2, 0.8], [0.4, 3], [1.8, 5], [4.6, 5], [6.4, 3.6]]] },
  ".": { w: 2.6, lines: [[[1.3, 9.4], [1.3, 10]]] },
  "-": { w: 5.4, lines: [[[0.4, 5.4], [5, 5.4]]] },
  "/": { w: 5, lines: [[[4.4, 0], [0.6, 10]]] },
  ":": { w: 2.6, lines: [[[1.3, 2.8], [1.3, 3.4]], [[1.3, 9.4], [1.3, 10]]] },
  "'": { w: 2.4, lines: [[[1.6, 0], [0.8, 2.4]]] },
  " ": { w: 4.6, lines: [] },
};
function textWidth(s: string, size: number, spacing: number): number {
  let w = 0;
  for (const ch of s) {
    const g = G[ch] ?? G[" "];
    w += (g.w + spacing) * (size / 10);
  }
  return w - spacing * (size / 10);
}
// Draw text with baseline at y (grid baseline = 10 units), centered on cx.
function drawText(s: string, cx: number, baselineY: number, size: number, strokeW: number, c: RGB, spacing = 1.6): void {
  const total = textWidth(s, size, spacing);
  let x = cx - total / 2;
  const k = size / 10;
  for (const ch of s) {
    const g = G[ch] ?? G[" "];
    for (const line of g.lines) {
      polyline(line.map(([gx, gy]) => [x + gx * k, baselineY - (10 - gy) * k] as [number, number]), strokeW, c);
    }
    x += (g.w + spacing) * k;
  }
}

// ------------------------------------------------------------- layout
function background(): void {
  for (let y = 0; y < SW; y++) {
    const t = y / SW;
    for (let x = 0; x < SW; x++) {
      const dx = x / SW - 0.5, dy = y / SW - 0.5;
      const vig = 1 - 0.22 * Math.min(1, (dx * dx + dy * dy) * 2.4);
      const i = (y * SW + x) * 3;
      buf[i] = (NAVY_TOP[0] + (NAVY_BOT[0] - NAVY_TOP[0]) * t) * vig;
      buf[i + 1] = (NAVY_TOP[1] + (NAVY_BOT[1] - NAVY_TOP[1]) * t) * vig;
      buf[i + 2] = (NAVY_TOP[2] + (NAVY_BOT[2] - NAVY_TOP[2]) * t) * vig;
    }
  }
}
function frame(): void {
  roundRectStroke(30, 30, W - 30, W - 30, 14, 2.4, GOLD);
  roundRectStroke(44, 44, W - 44, W - 44, 10, 1.1, GOLD_SOFT);
  diamond(30, 30, 9, GOLD);
  diamond(W - 30, 30, 9, GOLD);
  diamond(30, W - 30, 9, GOLD);
  diamond(W - 30, W - 30, 9, GOLD);
}
// Diatonic step for a note name like "G5": C=0..B=6 within the octave.
function stepOf(name: string): number {
  const idx = "CDEFGAB".indexOf(name[0]);
  return Number(name[1]) * 7 + idx;
}
function staffPanel(): void {
  const px0 = 92, px1 = W - 92, py0 = 308, py1 = 566;
  roundRectFill(px0, py0, px1, py1, 18, PANEL);
  roundRectStroke(px0, py0, px1, py1, 18, 1.6, GOLD_SOFT);
  const staffTop = 372; // F5 line
  const half = 13; // half a staff space, in px
  const lineY = (step: number) => staffTop + (37 - step) * half; // F5 = step 37
  const sx0 = 238, sx1 = 918;
  for (let s = 30; s <= 38; s += 2) seg(sx0, lineY(s), sx1, lineY(s), 1.6, STAFF_LINE);
  seg(sx1, lineY(38), sx1, lineY(30), 2.2, STAFF_LINE);
  seg(sx1 - 7, lineY(38), sx1 - 7, lineY(30), 1.2, STAFF_LINE);
  // Treble clef, drawn as a flowing stroke: spiral, stem, hook.
  const clef: [number, number][] = [
    [200, 492], [182, 486], [172, 468], [178, 448], [196, 440], [210, 448],
    [212, 464], [200, 476], [186, 470], [190, 446], [200, 412], [206, 378],
    [204, 350], [196, 338], [188, 348], [192, 376], [200, 414], [202, 472],
    [198, 514], [186, 528], [174, 522],
  ];
  polyline(clef, 5.2, CREAM);
  // Notes.
  const nx = (i: number) => 292 + i * 84;
  NOTES.forEach((n, i) => {
    const step = stepOf(n.name);
    const y = lineY(step);
    const x = nx(i);
    // Ledger lines below (steps 28, 26..) and above (40, 42..).
    for (let s = 28; s >= step; s -= 2) seg(x - 17, lineY(s), x + 17, lineY(s), 1.6, STAFF_LINE);
    for (let s = 40; s <= step; s += 2) seg(x - 17, lineY(s), x + 17, lineY(s), 1.6, STAFF_LINE);
    const stemUp = step < 34; // below B4: stem up
    const stemLen = 52;
    if (stemUp) seg(x + 10.5, y - 2, x + 10.5, y - stemLen, 2.4, CREAM);
    else seg(x - 10.5, y + 2, x - 10.5, y + stemLen, 2.4, CREAM);
    if (n.beats === 0.5) {
      // Eighth-note flag.
      const fx = stemUp ? x + 10.5 : x - 10.5;
      const fy = stemUp ? y - stemLen : y + stemLen;
      const dir = stemUp ? 1 : -1;
      polyline(
        [[fx, fy], [fx + 13, fy + 3 * dir], [fx + 16, fy + 11 * dir], [fx + 9, fy + 19 * dir]],
        2.6,
        CREAM,
      );
    }
    fillEllipse(x, y, 11.5, 8, -0.32, CREAM);
    // Order number + note name under the staff.
    drawText(String(i + 1), x, 520, 17, 1.7, GOLD, 0.6);
    drawText(n.name, x, 552, 27, 3.1, CREAM, 0.8);
  });
}
function melodyPill(): void {
  const label = NOTES.map((n) => n.name).join(" - ");
  // Shrink the type until the whole line sits inside the frame with room
  // to spare; the pill then hugs the fitted text.
  let size = 34;
  while (textWidth(label, size, 0.9) > 690 && size > 18) size -= 2;
  const wdt = textWidth(label, size, 0.9) + 72;
  const x0 = (W - wdt) / 2, x1 = (W + wdt) / 2;
  roundRectStroke(x0, 596, x1, 652, 28, 1.8, GOLD);
  drawText(label, W / 2, 636, size, size / 10, GOLD, 0.9);
  drawText("RHYTHM  1 - 1 - 1 - 1/2 - 1/2 - 1/2 - 1 - 1  BEATS", W / 2, 692, 19, 1.9, MIST, 1.4);
}
function melodyPlaque(): void {
  const x0 = 312, x1 = W - 312, y0 = 716, y1 = 856;
  roundRectStroke(x0, y0, x1, y1, 16, 2.2, GOLD);
  roundRectStroke(x0 + 8, y0 + 8, x1 - 8, y1 - 8, 12, 1.1, GOLD_SOFT);
  drawText("MELODY No.", W / 2, 754, 24, 2.3, MIST, 3.2);
  if (MELODY_NO === null) {
    drawText("PENDING", W / 2, 834, 52, 5.4, GOLD, 2.2);
  } else {
    drawText(String(MELODY_NO), W / 2, 842, 68, 6.8, GOLD, 1.4);
  }
  drawText(
    MELODY_NO === null ? "PRELUDE PASS NUMBER ASSIGNED AT REGISTRATION" : "PRELUDE PASS - BNB CHAIN",
    W / 2,
    888,
    17,
    1.7,
    MIST,
    1.8,
  );
}
function render(): Uint8Array {
  background();
  frame();
  drawText("SYMPHONY", W / 2, 122, 40, 4.2, GOLD, 6.4);
  drawText("PRELUDE", W / 2, 156, 21, 2.1, MIST, 5.2);
  seg(332, 170, 492, 170, 1.4, GOLD_SOFT);
  seg(532, 170, 692, 170, 1.4, GOLD_SOFT);
  diamond(512, 170, 6, GOLD);
  drawText("Your Melody", W / 2, 254, 70, 7.0, CREAM, 1.2);
  drawText("Your personal eight-note melody", W / 2, 294, 24, 2.3, MIST, 1.1);
  staffPanel();
  melodyPill();
  melodyPlaque();
  drawText(`EIGHT NOTES FROM BINANCE AGENT ID ${AGENT_ID.toUpperCase()}`, W / 2, 932, 18, 1.8, MIST, 1.7);
  drawText("SYMPHONY PRELUDE - YOUR MELODY", W / 2, 964, 17, 1.7, GOLD_SOFT, 2.6);
  // Box-downsample SSxSS blocks to the final RGB image.
  const out = new Uint8Array(W * W * 3);
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + (x * SS + dx)) * 3;
          r += buf[i];
          g += buf[i + 1];
          b += buf[i + 2];
        }
      const o = (y * W + x) * 3;
      out[o] = Math.round(r / (SS * SS));
      out[o + 1] = Math.round(g / (SS * SS));
      out[o + 2] = Math.round(b / (SS * SS));
    }
  return out;
}

const outPath = process.argv[2] ?? "/output/entry.png";
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, encodePng(W, W, render()));
console.log(`wrote ${outPath}`);
