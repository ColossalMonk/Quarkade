// Canvas drawings for the HUD and modals (DESIGN.md §2): the sea chart with its islands and ferry
// routes, and an island's town as a little skyline of buildings.

import { ISLANDS } from "../data/islands.ts";

function sizeCanvas(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(20, Math.round((r.width || c.width) * dpr));
  const h = Math.max(10, Math.round((r.height || c.height) * dpr));
  c.width = w;
  c.height = h;
  return { g: c.getContext("2d")!, w, h };
}

/** Island positions on the chart (0-1). */
const SPOTS: Array<[number, number]> = [
  [0.22, 0.82],
  [0.7, 0.7],
  [0.3, 0.52],
  [0.75, 0.38],
  [0.28, 0.22],
  [0.72, 0.1],
];

/** The sea chart: parchment sea, islands, dotted routes; `reached` islands are lit, `progress` (0-1) is the current town. */
export function drawChart(c: HTMLCanvasElement, reached: number, progress: number, labels: string[]): void {
  const { g, w, h } = sizeCanvas(c);
  const sea = g.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, "#e9dcb8");
  sea.addColorStop(1, "#d8c79a");
  g.fillStyle = sea;
  g.fillRect(0, 0, w, h);
  // Chart lines.
  g.strokeStyle = "rgba(90,70,40,0.12)";
  g.lineWidth = 1;
  for (let k = 1; k < 8; k++) {
    g.beginPath();
    g.moveTo((w * k) / 8, 0);
    g.lineTo((w * k) / 8, h);
    g.moveTo(0, (h * k) / 8);
    g.lineTo(w, (h * k) / 8);
    g.stroke();
  }
  const pts = SPOTS.map(([x, y]) => ({ x: x * w, y: y * h }));
  // Routes.
  g.setLineDash([w * 0.015, w * 0.015]);
  for (let i = 0; i < pts.length - 1; i++) {
    g.strokeStyle = i < reached ? "rgba(140,40,30,0.85)" : "rgba(90,70,40,0.35)";
    g.lineWidth = w * 0.008;
    g.beginPath();
    g.moveTo(pts[i].x, pts[i].y);
    g.quadraticCurveTo((pts[i].x + pts[i + 1].x) / 2 + w * 0.08, (pts[i].y + pts[i + 1].y) / 2, pts[i + 1].x, pts[i + 1].y);
    g.stroke();
  }
  g.setLineDash([]);
  // Islands.
  pts.forEach((p, i) => {
    const lit = i <= reached;
    g.globalAlpha = lit ? 1 : 0.45;
    g.fillStyle = "#c8b27a";
    g.beginPath();
    g.ellipse(p.x, p.y, w * 0.1, w * 0.065, 0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = lit ? "#7aa05a" : "#a8a088";
    g.beginPath();
    g.ellipse(p.x, p.y - w * 0.008, w * 0.075, w * 0.045, 0.2, 0, Math.PI * 2);
    g.fill();
    g.font = `${Math.round(w * 0.06)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(ISLANDS[i].icon, p.x, p.y - w * 0.01);
    g.font = `800 ${Math.round(w * 0.04)}px "Baloo 2", sans-serif`;
    g.fillStyle = "#4a3520";
    g.fillText(labels[i], p.x, p.y + w * 0.075);
    g.globalAlpha = 1;
  });
  // The ferry on its way along the current route.
  const a = pts[Math.min(reached, pts.length - 1)];
  const b = pts[Math.min(reached + 1, pts.length - 1)];
  const t = reached >= pts.length - 1 ? 0 : progress;
  g.font = `${Math.round(w * 0.07)}px sans-serif`;
  g.fillText("⛴️", a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - w * 0.05);
}

/** An island's town: built buildings in colour, the one going up half-drawn, the rest as outlines. */
export function drawTown(c: HTMLCanvasElement, island: number, built: number, filledShare: number): void {
  const { g, w, h } = sizeCanvas(c);
  const is = ISLANDS[island];
  const sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#cfe8f4");
  sky.addColorStop(1, "#f4ead0");
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  g.fillStyle = is.shallow;
  g.fillRect(0, h * 0.8, w, h * 0.2);
  g.fillStyle = is.grass;
  g.fillRect(0, h * 0.72, w, h * 0.1);
  const n = is.buildings.length;
  is.buildings.forEach((bd, i) => {
    const x = (w * (i + 0.5)) / n;
    const y = h * 0.62;
    g.font = `${Math.round(Math.min(w / n, h * 0.5) * 0.8)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (i < built) g.globalAlpha = 1;
    else if (i === built) g.globalAlpha = 0.25 + 0.6 * filledShare;
    else g.globalAlpha = 0.12;
    g.fillText(bd.icon, x, y);
    g.globalAlpha = 1;
  });
}
