// Canvas drawings for the HUD and modals (DESIGN.md §2): the festival town map with its six places,
// and one place as a night skyline whose decorations light up.

import { PLACES } from "../data/places.ts";

function sizeCanvas(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(20, Math.round((r.width || c.width) * dpr));
  const h = Math.max(10, Math.round((r.height || c.height) * dpr));
  c.width = w;
  c.height = h;
  return { g: c.getContext("2d")!, w, h };
}

/** Place positions on the town map (0-1), from the lane at the bottom up to the fair on the hill. */
const SPOTS: Array<[number, number]> = [
  [0.25, 0.85],
  [0.7, 0.72],
  [0.3, 0.55],
  [0.72, 0.4],
  [0.28, 0.24],
  [0.7, 0.1],
];

function stars(g: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 60; i++) {
    g.globalAlpha = 0.25 + rnd() * 0.6;
    g.fillStyle = "#fff";
    g.beginPath();
    g.arc(rnd() * w, rnd() * h * 0.7, (0.4 + rnd() * 1.1) * (w / 400), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

function glowDot(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string): void {
  const grad = g.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** The town map: places joined by a winding path of lights; `reached` places glow; `progress` (0-1) is the current place. */
export function drawTownMap(c: HTMLCanvasElement, reached: number, progress: number, labels: string[]): void {
  const { g, w, h } = sizeCanvas(c);
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#10173a");
  sky.addColorStop(1, "#3a2a5a");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  stars(g, w, h, 7);
  const pts = SPOTS.map(([x, y]) => ({ x: x * w, y: y * h }));
  // The path, with a bulb every so often; lit up to the current place.
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const cx = (a.x + b.x) / 2 + w * 0.12 * (i % 2 ? -1 : 1);
    const cy = (a.y + b.y) / 2;
    g.strokeStyle = "rgba(255,255,255,0.18)";
    g.lineWidth = w * 0.006;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.quadraticCurveTo(cx, cy, b.x, b.y);
    g.stroke();
    const share = i < reached ? 1 : i === reached ? progress : 0;
    for (let k = 1; k < 10; k++) {
      const t = k / 10;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * cx + t * t * b.x;
      const y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * cy + t * t * b.y;
      const on = t <= share;
      if (on) glowDot(g, x, y, w * 0.02, PLACES[i].glow);
      g.fillStyle = on ? "#fff4c8" : "rgba(255,255,255,0.25)";
      g.beginPath();
      g.arc(x, y, w * 0.006, 0, Math.PI * 2);
      g.fill();
    }
  }
  pts.forEach((p, i) => {
    const lit = i <= reached;
    if (lit) glowDot(g, p.x, p.y, w * 0.12, PLACES[i].glow + "88");
    g.globalAlpha = lit ? 1 : 0.4;
    g.font = `${Math.round(w * 0.085)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(PLACES[i].icon, p.x, p.y);
    g.font = `800 ${Math.round(w * 0.04)}px "Baloo 2", sans-serif`;
    g.fillStyle = lit ? "#fff4dc" : "#a8a0c0";
    g.fillText(labels[i], p.x, p.y + w * 0.075);
    g.globalAlpha = 1;
  });
}

/** One place at night: lit decorations glow, the one lighting now is half-lit, the rest are dark. */
export function drawPlace(c: HTMLCanvasElement, place: number, lit: number, filledShare: number): void {
  const { g, w, h } = sizeCanvas(c);
  const pl = PLACES[place];
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, pl.top);
  sky.addColorStop(1, pl.bottom);
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  stars(g, w, h, 3 + place);
  g.fillStyle = "rgba(10,8,20,0.55)";
  g.fillRect(0, h * 0.8, w, h * 0.2);
  const n = pl.decorations.length;
  // A string of lights across the top, lit along with the decorations.
  for (let k = 0; k < 24; k++) {
    const x = (w * (k + 0.5)) / 24;
    const y = h * 0.14 + Math.sin((k / 23) * Math.PI) * h * 0.08;
    const on = k / 24 < (lit + filledShare) / n;
    if (on) glowDot(g, x, y, w * 0.018, pl.glow);
    g.fillStyle = on ? "#fff4c8" : "rgba(255,255,255,0.2)";
    g.beginPath();
    g.arc(x, y, w * 0.005, 0, Math.PI * 2);
    g.fill();
  }
  pl.decorations.forEach((dc, i) => {
    const x = (w * (i + 0.5)) / n;
    const y = h * 0.6;
    const size = Math.min(w / n, h * 0.5) * 0.8;
    if (i < lit) glowDot(g, x, y, size * 0.9, pl.glow + "66");
    g.font = `${Math.round(size)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.globalAlpha = i < lit ? 1 : i === lit ? 0.25 + 0.6 * filledShare : 0.15;
    g.fillText(dc.icon, x, y);
    g.globalAlpha = 1;
  });
}
