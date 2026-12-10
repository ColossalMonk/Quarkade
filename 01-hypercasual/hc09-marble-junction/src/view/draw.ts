// Canvas drawings for the HUD and modals (DESIGN.md §2): the map of the six marble machines, and one
// machine as a zig-zag of pieces with a marble track running through the ones already built.

import { MACHINES } from "../data/machines.ts";

function sizeCanvas(c: HTMLCanvasElement): { g: CanvasRenderingContext2D; w: number; h: number } {
  const r = c.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(20, Math.round((r.width || c.width) * dpr));
  const h = Math.max(10, Math.round((r.height || c.height) * dpr));
  c.width = w;
  c.height = h;
  return { g: c.getContext("2d")!, w, h };
}

const SPOTS: Array<[number, number]> = [
  [0.22, 0.84],
  [0.72, 0.7],
  [0.3, 0.54],
  [0.74, 0.38],
  [0.3, 0.22],
  [0.72, 0.09],
];

/** The machines map: a wooden track winding past the six machines; `reached` are built or open. */
export function drawMachineMap(c: HTMLCanvasElement, reached: number, progress: number, labels: string[]): void {
  const { g, w, h } = sizeCanvas(c);
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#f6e6c8");
  bg.addColorStop(1, "#e2c597");
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  // Pegboard holes.
  g.fillStyle = "rgba(120,80,40,0.15)";
  for (let y = w * 0.04; y < h; y += w * 0.06) for (let x = w * 0.04; x < w; x += w * 0.06) {
    g.beginPath();
    g.arc(x, y, w * 0.006, 0, Math.PI * 2);
    g.fill();
  }
  const pts = SPOTS.map(([x, y]) => ({ x: x * w, y: y * h }));
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    g.strokeStyle = "#b9824f";
    g.lineWidth = w * 0.022;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    // Marbles along the built part.
    const share = i < reached ? 1 : i === reached ? progress : 0;
    for (let k = 1; k < 8; k++) {
      const t = k / 8;
      if (t > share) break;
      g.fillStyle = ["#e8403a", "#3a7fe0", "#f5c42e", "#3fae55", "#9257d8"][(i + k) % 5];
      g.beginPath();
      g.arc(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - w * 0.018, w * 0.014, 0, Math.PI * 2);
      g.fill();
    }
  }
  pts.forEach((p, i) => {
    const lit = i <= reached;
    // A solid disc (so the track doesn't show through), with the icon and name faded until reached.
    g.fillStyle = lit ? "#fff8ea" : "#eadcc4";
    g.beginPath();
    g.arc(p.x, p.y, w * 0.07, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = lit ? "#8a5f3a" : "#bfa98a";
    g.lineWidth = w * 0.008;
    g.stroke();
    g.globalAlpha = lit ? 1 : 0.45;
    g.font = `${Math.round(w * 0.075)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(MACHINES[i].icon, p.x, p.y + w * 0.004);
    g.font = `800 ${Math.round(w * 0.038)}px "Baloo 2", sans-serif`;
    g.fillStyle = "#4a3020";
    g.fillText(labels[i], p.x, p.y + w * 0.105);
    g.globalAlpha = 1;
  });
}

/**
 * One machine: its 8 pieces in a zig-zag, joined by a track; built pieces in colour, the next
 * half-drawn. `at` is where a marble is rolling (in pieces, 0 = the first), or -1 for none.
 */
export function drawMachine(c: HTMLCanvasElement, machine: number, built: number, filledShare: number, at = -1): void {
  const { g, w, h } = sizeCanvas(c);
  const mc = MACHINES[machine];
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, mc.wallTop);
  bg.addColorStop(1, mc.wallBottom);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = mc.table;
  g.fillRect(0, h * 0.86, w, h * 0.14);
  const n = mc.pieces.length;
  const pos = (i: number) => ({ x: (w * (i + 0.5)) / n, y: h * (i % 2 ? 0.58 : 0.36) });
  // The track through the pieces.
  for (let i = 0; i < n - 1; i++) {
    const a = pos(i);
    const b = pos(i + 1);
    const on = i < built - 1 || (i === built - 1 && filledShare > 0);
    g.strokeStyle = on ? mc.wood : "rgba(120,90,60,0.25)";
    g.lineWidth = w * 0.012;
    g.beginPath();
    g.moveTo(a.x, a.y + h * 0.12);
    g.lineTo(b.x, b.y + h * 0.12);
    g.stroke();
  }
  mc.pieces.forEach((pc, i) => {
    const p = pos(i);
    // A piece bounces as the marble rolls through it.
    const bounce = at >= 0 && i < built ? Math.max(0, 1 - Math.abs(at - i) * 2.5) : 0;
    const size = Math.min(w / n, h * 0.4) * 0.8 * (1 + 0.22 * bounce);
    g.font = `${Math.round(size)}px sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.globalAlpha = i < built ? 1 : i === built ? 0.25 + 0.6 * filledShare : 0.15;
    g.fillText(pc.icon, p.x, p.y);
    g.globalAlpha = 1;
  });
  // The marble: rolling along the built pieces, or resting on the last one.
  if (built > 0) {
    const last = Math.min(built, n) - 1;
    const where = at >= 0 ? Math.min(at, last) : last;
    const i0 = Math.floor(where);
    const a = pos(i0);
    const b = pos(Math.min(last, i0 + 1));
    const f = where - i0;
    const x = a.x + (b.x - a.x) * f;
    const y = a.y + (b.y - a.y) * f + h * 0.12 - w * 0.016;
    const grad = g.createRadialGradient(x - w * 0.006, y - w * 0.006, 0, x, y, w * 0.02);
    grad.addColorStop(0, "#ffd0c8");
    grad.addColorStop(1, "#c8302a");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(x, y, w * 0.018, 0, Math.PI * 2);
    g.fill();
  }
}

/** The machine screen: a marble keeps rolling through every built piece while the canvas is shown. */
export function runMachine(c: HTMLCanvasElement, machine: number, built: number, filledShare: number): void {
  if (built < 2) return drawMachine(c, machine, built, filledShare);
  const span = Math.min(built, MACHINES[machine].pieces.length) - 1;
  const start = performance.now();
  const frame = (now: number) => {
    if (!c.isConnected) return;
    const loop = ((now - start) / 1000) * 1.4 % (span + 1);
    drawMachine(c, machine, built, filledShare, Math.min(loop, span));
    requestAnimationFrame(frame);
  };
  drawMachine(c, machine, built, filledShare, 0);
  requestAnimationFrame(frame);
}
