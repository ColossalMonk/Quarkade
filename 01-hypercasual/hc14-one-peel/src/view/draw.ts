// 2D drawings (DESIGN.md §2): a fruit's silhouette from its profile, the kept peel as a sculpture (a
// coiled ribbon in the fruit's colours on a little plinth), and a stall's page of 8 fruits.

import type { Fruit } from "../logic/fruits.ts";
import { STALLS, profile } from "../logic/fruits.ts";

/** A fruit standing, centre (cx, cy), height `size` px. */
export function drawFruit(g: CanvasRenderingContext2D, fr: Fruit, cx: number, cy: number, size: number, opts: { locked?: boolean; peeled?: number } = {}): void {
  const p = profile(fr, 48);
  const sc = size / (2 * p.half);
  g.save();
  g.beginPath();
  for (let j = 0; j <= 48; j++) g.lineTo(cx + p.r[j] * sc, cy - p.y[j] * sc);
  for (let j = 48; j >= 0; j--) g.lineTo(cx - p.r[j] * sc, cy - p.y[j] * sc);
  g.closePath();
  if (opts.locked) {
    g.fillStyle = "#d9cfc1";
    g.fill();
    g.fillStyle = "#a99c8c";
    g.font = `bold ${size * 0.4}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", cx, cy);
    g.restore();
    return;
  }
  const gr = g.createRadialGradient(cx - size * 0.18, cy - size * 0.2, size * 0.05, cx, cy, size * 0.6);
  gr.addColorStop(0, fr.skin[1]);
  gr.addColorStop(0.6, fr.skin[0]);
  gr.addColorStop(1, shade(fr.skin[0], -0.35));
  g.fillStyle = gr;
  g.fill();
  g.clip();
  if (opts.peeled) {
    g.fillStyle = fr.flesh;
    g.fillRect(cx - size, cy - size / 2, size * 2, size * opts.peeled);
  }
  g.fillStyle = "rgba(255,255,255,0.35)";
  g.beginPath();
  g.ellipse(cx - size * 0.15, cy - size * 0.22, size * 0.12, size * 0.06, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
  // Stalk.
  g.strokeStyle = "#6a4a2a";
  g.lineWidth = Math.max(1.5, size * 0.04);
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx, cy - size / 2 + size * 0.04);
  g.lineTo(cx + size * 0.04, cy - size / 2 - size * 0.08);
  g.stroke();
}

/** The kept peel: a coiled ribbon on a plinth; `quality` (coverage 0-1) makes it longer and neater. */
export function drawSculpture(g: CanvasRenderingContext2D, fr: Fruit, cx: number, cy: number, size: number, quality: number): void {
  g.save();
  // Plinth.
  g.fillStyle = "#efe6d6";
  g.beginPath();
  g.roundRect(cx - size * 0.42, cy + size * 0.28, size * 0.84, size * 0.14, size * 0.04);
  g.fill();
  g.fillStyle = "rgba(0,0,0,0.08)";
  g.fillRect(cx - size * 0.42, cy + size * 0.38, size * 0.84, size * 0.04);
  // A rising coil: an ellipse spiral, back half darker (the pith side).
  const turns = 2.5 + quality * 2.5;
  const steps = 120;
  const w = size * 0.07;
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const a0 = t0 * turns * Math.PI * 2, a1 = t1 * turns * Math.PI * 2;
      const back = Math.sin(a0) < 0;
      if ((pass === 0) !== back) continue;
      const r0 = size * (0.34 - 0.18 * t0), r1 = size * (0.34 - 0.18 * t1);
      const y0 = cy + size * 0.24 - t0 * size * 0.55, y1 = cy + size * 0.24 - t1 * size * 0.55;
      g.strokeStyle = back ? shade(fr.flesh, -0.1) : i % 9 < 5 ? fr.skin[0] : fr.skin[1];
      g.lineWidth = w;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx + Math.cos(a0) * r0, y0 + Math.sin(a0) * r0 * 0.3);
      g.lineTo(cx + Math.cos(a1) * r1, y1 + Math.sin(a1) * r1 * 0.3);
      g.stroke();
    }
  g.restore();
}

/** One stall's page: 8 fruits; collected ones show their sculpture, others a grey silhouette. */
export function drawMarket(canvas: HTMLCanvasElement, stall: number, filled: Record<string, { s: number; c: number }>, opts: { highlight?: number } = {}): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 300, h = canvas.clientHeight || 300;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext("2d")!;
  g.scale(dpr, dpr);
  const cols = 4, cw = w / cols, ch = h / 2;
  STALLS[stall].fruits.forEach((fr, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const spot = filled[fr.id];
    if (opts.highlight === i) {
      g.fillStyle = "rgba(120,200,120,0.22)";
      g.beginPath();
      g.roundRect(x + 3, y + 3, cw - 6, ch - 6, 10);
      g.fill();
    }
    const size = Math.min(cw, ch) * 0.62;
    if (spot) {
      drawSculpture(g, fr, x + cw / 2, y + ch * 0.42, size, spot.c);
      drawFruit(g, fr, x + cw * 0.78, y + ch * 0.62, size * 0.32, { peeled: 1 });
    } else drawFruit(g, fr, x + cw / 2, y + ch * 0.42, size * 0.8, { locked: true });
    g.fillStyle = "#3d5a2a";
    g.font = `${Math.max(10, ch * 0.1)}px sans-serif`;
    g.textAlign = "center";
    g.fillText(spot ? "★".repeat(spot.s) : fr.icon, x + cw / 2, y + ch * 0.9);
  });
}

function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${ch((n >> 16) & 255)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
}
