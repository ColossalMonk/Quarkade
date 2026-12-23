// 2D drawings (DESIGN.md §2): the order card's latte (from the level's card picture), the regulars'
// faces (drawn from their look), and the album page of a café's regulars.

import { GRID } from "../logic/foam.ts";
import type { LevelDef } from "../logic/level.ts";
import { MILKS } from "../logic/level.ts";
import { decodeCard } from "../logic/generator.ts";
import type { Look, Regular } from "../logic/cafes.ts";
import { CAFES, usual } from "../logic/cafes.ts";
import { design } from "../logic/designs.ts";

const SKIN = ["#f6d7c3", "#eac0a0", "#d39e78", "#a8714f", "#7a4b33"];
const HAIR = ["#2b2220", "#6b4a2e", "#c98b4b", "#e8c27a"];

const hexRgb = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const cardCache = new Map<string, HTMLCanvasElement>();

/** The card's latte as a GRID × GRID picture (crema + foam), cached per card. */
function lattePicture(def: Pick<LevelDef, "card" | "r" | "milk">): HTMLCanvasElement {
  let h = 2166136261;
  for (let i = 0; i < def.card.length; i++) h = Math.imul(h ^ def.card.charCodeAt(i), 16777619);
  const key = `${h >>> 0}|${def.milk}|${def.r}`;
  const hit = cardCache.get(key);
  if (hit) return hit;
  const bytes = decodeCard(def.card);
  const c = document.createElement("canvas");
  c.width = c.height = GRID;
  const g = c.getContext("2d")!;
  const img = g.createImageData(GRID, GRID);
  const milk = hexRgb(MILKS[def.milk].colour);
  const R = def.r;
  for (let py = 0; py < GRID; py++)
    for (let px = 0; px < GRID; px++) {
      const gy = GRID - 1 - py;
      const dx = px + 0.5 - GRID / 2, dy = gy + 0.5 - GRID / 2;
      const r = Math.hypot(dx, dy);
      const o = (py * GRID + px) * 4;
      if (r > R + 0.5) continue;
      const k = gy * GRID + px;
      const v = smooth(0.38, 0.62, bytes[k * 2] / 255);
      const tv = smooth(0.25, 0.7, bytes[k * 2 + 1] / 255);
      const t = r / R;
      const crema = [168 - t * 50, 104 - t * 40, 50 - t * 20];
      const m = [255 + (milk[0] - 255) * tv, 250 + (milk[1] - 250) * tv, 242 + (milk[2] - 242) * tv];
      for (let ch = 0; ch < 3; ch++) img.data[o + ch] = Math.round((crema[ch] + (m[ch] - crema[ch]) * v) * (1 - 0.25 * smooth(0.88, 1, t)));
      img.data[o + 3] = Math.round(255 * Math.min(1, R + 0.5 - r));
    }
  g.putImageData(img, 0, 0);
  cardCache.set(key, c);
  if (cardCache.size > 40) cardCache.delete(cardCache.keys().next().value!);
  return c;
}

/** Draw a latte in a cup: centre (cx, cy), cup radius `size` px. */
export function drawLatte(g: CanvasRenderingContext2D, def: Pick<LevelDef, "card" | "r" | "milk" | "cardRot">, cx: number, cy: number, size: number, cupColour = "#f6f1e8"): void {
  g.save();
  g.fillStyle = "rgba(60,30,10,0.18)";
  g.beginPath();
  g.arc(cx + size * 0.04, cy + size * 0.06, size * 1.13, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = cupColour;
  g.beginPath();
  g.arc(cx, cy, size * 1.13, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = "rgba(0,0,0,0.08)";
  g.lineWidth = Math.max(1, size * 0.03);
  g.stroke();
  g.translate(cx, cy);
  g.rotate(-(def.cardRot ?? 0));
  const pic = lattePicture(def);
  const span = (size * GRID) / def.r;
  g.imageSmoothingEnabled = true;
  g.drawImage(pic, -span / 2, -span / 2, span, span);
  g.restore();
}

/** A regular's face in a circle: centre (cx, cy), radius r. */
export function drawFace(g: CanvasRenderingContext2D, look: Look, cx: number, cy: number, r: number, opts: { locked?: boolean } = {}): void {
  g.save();
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = opts.locked ? "#e6ddd0" : "#fff3e0";
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  const skin = opts.locked ? "#cfc4b6" : SKIN[look.skin % SKIN.length];
  const hair = opts.locked ? "#bfb3a4" : HAIR[look.hairColour % HAIR.length];
  const top = opts.locked ? "#c9bdae" : look.top;
  const s = r / 50;
  // Shoulders.
  g.fillStyle = top;
  g.beginPath();
  g.ellipse(cx, cy + 58 * s, 44 * s, 26 * s, 0, 0, Math.PI * 2);
  g.fill();
  // Hair behind (long styles).
  g.fillStyle = hair;
  if (look.hair === 2 || look.hair === 6) {
    g.beginPath();
    g.roundRect(cx - 27 * s, cy - 18 * s, 54 * s, look.hair === 2 ? 52 * s : 30 * s, 16 * s);
    g.fill();
  }
  if (look.hair === 3) {
    g.beginPath();
    g.arc(cx, cy - 6 * s, 33 * s, 0, Math.PI * 2);
    g.fill();
  }
  // Neck and head.
  g.fillStyle = skin;
  g.fillRect(cx - 8 * s, cy + 14 * s, 16 * s, 16 * s);
  g.beginPath();
  g.ellipse(cx, cy - 2 * s, 22 * s, 25 * s, 0, 0, Math.PI * 2);
  g.fill();
  // Hair on top.
  g.fillStyle = hair;
  g.beginPath();
  if (look.hair === 0) g.ellipse(cx, cy - 14 * s, 25 * s, 16 * s, 0, Math.PI, Math.PI * 2);
  else if (look.hair === 1) g.ellipse(cx, cy - 16 * s, 23 * s, 12 * s, 0, Math.PI, Math.PI * 2);
  else if (look.hair === 4) {
    g.ellipse(cx, cy - 15 * s, 23 * s, 13 * s, 0, Math.PI, Math.PI * 2);
    g.moveTo(cx + 9 * s, cy - 32 * s);
    g.arc(cx, cy - 32 * s, 9 * s, 0, Math.PI * 2);
  } else if (look.hair === 5) {
    g.moveTo(cx - 24 * s, cy - 8 * s);
    g.quadraticCurveTo(cx - 20 * s, cy - 34 * s, cx + 4 * s, cy - 28 * s);
    g.quadraticCurveTo(cx + 26 * s, cy - 26 * s, cx + 23 * s, cy - 6 * s);
    g.quadraticCurveTo(cx + 2 * s, cy - 24 * s, cx - 24 * s, cy - 8 * s);
  } else if (look.hair !== 3) g.ellipse(cx, cy - 14 * s, 24 * s, 15 * s, 0, Math.PI, Math.PI * 2);
  g.fill();
  if (opts.locked) {
    g.fillStyle = "#a99c8c";
    g.font = `bold ${26 * s}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", cx, cy);
    g.restore();
    return;
  }
  // Beard.
  if (look.beard) {
    g.fillStyle = hair;
    g.beginPath();
    g.ellipse(cx, cy + 12 * s, 17 * s, 12 * s, 0, 0, Math.PI);
    g.fill();
  }
  // Eyes and mouth.
  g.fillStyle = "#2b2220";
  for (const ex of [-8, 8]) {
    g.beginPath();
    if (look.mood === 2) g.ellipse(cx + ex * s, cy - 2 * s, 3 * s, 1.2 * s, 0, 0, Math.PI * 2);
    else g.arc(cx + ex * s, cy - 2 * s, 2.6 * s, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = "#7a3b2e";
  g.lineWidth = 2.2 * s;
  g.lineCap = "round";
  g.beginPath();
  if (look.mood === 3) g.arc(cx, cy + 9 * s, 3.5 * s, 0, Math.PI * 2);
  else if (look.mood === 1) {
    g.fillStyle = "#7a3b2e";
    g.moveTo(cx - 8 * s, cy + 7 * s);
    g.quadraticCurveTo(cx, cy + 16 * s, cx + 8 * s, cy + 7 * s);
    g.closePath();
    g.fill();
  } else g.arc(cx, cy + 5 * s, 7 * s, 0.2 * Math.PI, 0.8 * Math.PI);
  g.stroke();
  // Cheeks.
  g.fillStyle = "rgba(255,120,120,0.25)";
  for (const ex of [-13, 13]) {
    g.beginPath();
    g.arc(cx + ex * s, cy + 5 * s, 4 * s, 0, Math.PI * 2);
    g.fill();
  }
  // Glasses.
  if (look.glasses) {
    g.strokeStyle = look.glasses === 3 ? "#1d1d1d" : "#3b3b3b";
    g.fillStyle = look.glasses === 3 ? "rgba(20,20,20,0.85)" : "rgba(255,255,255,0.15)";
    g.lineWidth = 2 * s;
    for (const ex of [-9, 9]) {
      g.beginPath();
      if (look.glasses === 2) g.rect(cx + ex * s - 6.5 * s, cy - 7 * s, 13 * s, 10 * s);
      else g.arc(cx + ex * s, cy - 2 * s, 6.5 * s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - 2.5 * s, cy - 2 * s);
    g.lineTo(cx + 2.5 * s, cy - 2 * s);
    g.stroke();
  }
  // Hats.
  const hatCol = look.top;
  if (look.hat === 1) {
    g.fillStyle = hatCol;
    g.beginPath();
    g.ellipse(cx, cy - 18 * s, 25 * s, 18 * s, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(cx - 25 * s, cy - 20 * s, 50 * s, 5 * s);
  } else if (look.hat === 2) {
    g.fillStyle = hatCol;
    g.beginPath();
    g.ellipse(cx, cy - 20 * s, 23 * s, 13 * s, 0, Math.PI, Math.PI * 2);
    g.fill();
    g.fillRect(cx - 2 * s, cy - 22 * s, 30 * s, 5 * s);
  } else if (look.hat === 3) {
    g.fillStyle = "#3b3b4f";
    g.beginPath();
    g.ellipse(cx - 4 * s, cy - 24 * s, 24 * s, 9 * s, -0.2, 0, Math.PI * 2);
    g.fill();
  } else if (look.hat === 4) {
    g.fillStyle = "#ff6f91";
    g.beginPath();
    g.moveTo(cx + 14 * s, cy - 24 * s);
    g.lineTo(cx + 4 * s, cy - 31 * s);
    g.lineTo(cx + 4 * s, cy - 17 * s);
    g.lineTo(cx + 24 * s, cy - 31 * s);
    g.lineTo(cx + 24 * s, cy - 17 * s);
    g.closePath();
    g.fill();
  } else if (look.hat === 5) {
    g.strokeStyle = "#3b3b4f";
    g.lineWidth = 4 * s;
    g.beginPath();
    g.arc(cx, cy - 4 * s, 26 * s, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();
    g.fillStyle = hatCol;
    for (const ex of [-25, 25]) {
      g.beginPath();
      g.roundRect(cx + ex * s - 5 * s, cy - 10 * s, 10 * s, 16 * s, 4 * s);
      g.fill();
    }
  }
  g.restore();
}

/** One café's album page: its 8 regulars (face, name, their usual, stars). Locked ones are "?". */
export function drawAlbum(canvas: HTMLCanvasElement, cafeIndex: number, filled: Record<string, { s: number }>, opts: { highlight?: number } = {}): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d")!;
  g.scale(dpr, dpr);
  const cafe = CAFES[cafeIndex];
  const cols = 4, rows = 2;
  const cw = w / cols, ch = h / rows;
  cafe.regulars.forEach((reg: Regular, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const spot = filled[reg.id];
    const r = Math.min(cw, ch) * 0.28;
    if (opts.highlight === i) {
      g.fillStyle = "rgba(255,190,90,0.25)";
      g.beginPath();
      g.roundRect(x + 3, y + 3, cw - 6, ch - 6, 10);
      g.fill();
    }
    drawFace(g, reg.look, x + cw / 2, y + ch * 0.36, r, { locked: !spot });
    g.fillStyle = "#4a3426";
    g.font = `600 ${Math.max(10, ch * 0.1)}px "Baloo 2", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(spot ? reg.name : "?", x + cw / 2, y + ch * 0.72);
    const dr = usual(cafeIndex, i);
    g.font = `${Math.max(10, ch * 0.1)}px sans-serif`;
    g.fillText(`${design(dr.design).icon}${spot ? " " + "★".repeat(spot.s) : ""}`, x + cw / 2, y + ch * 0.88);
  });
}
