// The museum page: a hall with finds on plinths at the back and thawed animals wandering in front.

import { READY } from "../logic/halls.ts";
import { drawItem } from "./items.ts";

/** Draw one item on a canvas sized by its CSS box. */
export function paintItem(c: HTMLCanvasElement, id: string, awake: boolean): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = Math.round(c.clientWidth * dpr);
  c.height = Math.round(c.clientHeight * dpr);
  drawItem(c.getContext("2d")!, id, c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.46, awake);
}

export function drawHall(c: HTMLCanvasElement, hall: number, have: Record<string, number>, time = 0, next?: string): void {
  const h = READY[hall], g = c.getContext("2d")!;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = c.clientWidth || 340, H = c.clientHeight || 230;
  if (c.width !== Math.round(W * dpr)) (c.width = Math.round(W * dpr)), (c.height = Math.round(H * dpr));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = h.wall;
  g.fillRect(0, 0, W, H);
  // Panelled wall with spotlights.
  g.fillStyle = "rgba(255,255,255,0.09)";
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.roundRect((W * (i + 0.08)) / 5, 10, W * 0.168, H * 0.5, 10);
    g.fill();
  }
  g.fillStyle = h.floor;
  g.fillRect(0, H * 0.6, W, H * 0.4);
  g.fillStyle = "rgba(20,30,70,0.18)";
  g.fillRect(0, H * 0.6, W, 5);
  /** Not freed yet: still in a small block of ice. */
  const block = (x: number, y: number, r: number, id: string) => {
    g.fillStyle = "rgba(190,232,255,0.55)";
    g.strokeStyle = id === next ? "#ffd34d" : "rgba(255,255,255,0.9)";
    g.lineWidth = id === next ? 4 : 2;
    g.beginPath();
    g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.3);
    g.fill();
    g.stroke();
    g.fillStyle = "rgba(20,60,130,0.75)";
    g.font = `800 ${r}px "Baloo 2", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", x, y + 1);
  };
  h.items.filter((i) => !i.animal).forEach((it, k) => {
    const x = (W * (k + 0.5)) / 5, y = H * 0.36, r = Math.min(W / 13, H * 0.14);
    g.fillStyle = "#ffffff";
    g.beginPath();
    g.roundRect(x - r * 0.95, y + r + 3, r * 1.9, H * 0.66 - y - r, 5);
    g.fill();
    g.fillStyle = "rgba(40,60,120,0.15)";
    g.fillRect(x + r * 0.45, y + r + 3, r * 0.5, H * 0.66 - y - r);
    if (have[it.id]) drawItem(g, it.id, x, y, r);
    else block(x, y, r * 0.8, it.id);
  });
  h.items.filter((i) => i.animal).forEach((it, k) => {
    const r = Math.min(W / 9, H * 0.17), base = (W * (k * 2 + 1)) / 6, y = H * 0.8;
    if (!have[it.id]) return block(base, y, r * 0.8, it.id);
    // Wander, pause, nap: each on its own clock.
    const t = time * 0.35 + k * 2.1, nap = Math.sin(t * 0.7) < -0.75;
    const x = base + (nap ? 0 : Math.sin(t) * W * 0.06), hop = nap ? 0 : Math.abs(Math.sin(t * 9)) * 4 * Math.abs(Math.cos(t));
    g.fillStyle = "rgba(20,30,70,0.18)";
    g.beginPath();
    g.ellipse(x, y + r * 0.86, r * 0.7, r * 0.14, 0, 0, 7);
    g.fill();
    g.save();
    g.translate(x, y - hop);
    if (!nap && Math.cos(t) > 0) g.scale(-1, 1);
    drawItem(g, it.id, 0, 0, r, !nap);
    g.restore();
  });
}

/** Keep a hall moving for as long as its canvas is on the page. */
export function animateHall(c: HTMLCanvasElement, hall: number, have: Record<string, number>, next?: string): void {
  const t0 = performance.now();
  const frame = () => {
    if (!c.isConnected) return;
    drawHall(c, hall, have, (performance.now() - t0) / 1000, next);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
