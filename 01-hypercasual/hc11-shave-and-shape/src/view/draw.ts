// Canvas drawings for the menus (DESIGN.md §2 Shop shelves): soap silhouettes rasterised from the
// shape library, wrapped soaps, and the shelf with its eight spots.

import { evalOps, resolveShape } from "../logic/shapes.ts";
import type { SoapType } from "../data/soaps.ts";
import { SHELVES } from "../data/shelves.ts";

const maskCache = new Map<string, HTMLCanvasElement>();

/** A white silhouette of a shape (alpha mask), `size` px square, cached. */
export function shapeMask(id: string, size: number, holes = false): HTMLCanvasElement {
  const key = `${id}|${size}|${holes}`;
  let c = maskCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const s = resolveShape(id);
  const ops = holes && s.holes ? [...s.ops, ...s.holes] : s.ops;
  // Fit the shape's box into the square.
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
  for (let a = 0; a <= 60; a++)
    for (let b = 0; b <= 60; b++) {
      const u = -1.2 + (2.4 * a) / 60, v = -1.2 + (2.4 * b) / 60;
      if (evalOps(s.ops, u, v) <= 0) {
        x0 = Math.min(x0, u);
        x1 = Math.max(x1, u);
        y0 = Math.min(y0, v);
        y1 = Math.max(y1, v);
      }
    }
  const span = Math.max(x1 - x0, y1 - y0) * 1.08 || 2;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const px = span / size;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = cx + (i + 0.5 - size / 2) * px, v = cy - (j + 0.5 - size / 2) * px;
      const d = evalOps(ops, u, v);
      const a = Math.max(0, Math.min(1, 0.5 - d / px));
      const k = (j * size + i) * 4;
      img.data[k] = img.data[k + 1] = img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  maskCache.set(key, c);
  return c;
}

/** A soap in its colours: the silhouette filled with a gradient, a soft shadow and a shine. */
export function drawSoap(g: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, soap: SoapType, opts: { holes?: boolean; gold?: boolean; ghost?: boolean } = {}): void {
  const px = Math.max(16, Math.round(size));
  const mask = shapeMask(id, px, opts.holes);
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = px;
  const t = tmp.getContext("2d")!;
  if (opts.ghost) {
    t.drawImage(mask, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = "rgba(120,90,60,0.16)";
    t.fillRect(0, 0, px, px);
    g.drawImage(tmp, x, y, size, size);
    return;
  }
  const [a, b, c] = soap.colors;
  const grad = t.createLinearGradient(0, 0, px, px);
  grad.addColorStop(0, opts.gold ? "#fff3b0" : c);
  grad.addColorStop(0.5, opts.gold ? "#f2cf5b" : a);
  grad.addColorStop(1, opts.gold ? "#c99a2e" : b);
  t.fillStyle = grad;
  t.fillRect(0, 0, px, px);
  if (soap.pattern === 1 || soap.pattern === 8) {
    for (let k = 0; k < 6; k++) {
      t.fillStyle = soap.pattern === 8 ? `hsl(${k * 60},80%,68%)` : soap.colors[k % 4];
      t.globalAlpha = 0.55;
      t.fillRect(0, (k * px) / 6, px, px / 12);
    }
    t.globalAlpha = 1;
  }
  t.fillStyle = "rgba(255,255,255,0.35)";
  t.beginPath();
  t.ellipse(px * 0.35, px * 0.3, px * 0.22, px * 0.1, -0.5, 0, Math.PI * 2);
  t.fill();
  t.globalCompositeOperation = "destination-in";
  t.drawImage(mask, 0, 0);
  g.save();
  g.shadowColor = "rgba(60,40,30,0.25)";
  g.shadowBlur = size * 0.06;
  g.shadowOffsetY = size * 0.03;
  g.drawImage(tmp, x, y, size, size);
  g.restore();
}

/** A soap wrapped in a paper band with a ribbon (the win card and the shelf). */
export function drawWrapped(g: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, soap: SoapType, wrap: [string, string, string], gold = false): void {
  drawSoap(g, id, x, y, size, soap, { gold });
  const bandH = size * 0.26;
  const by = y + size * 0.52 - bandH / 2;
  const mask = shapeMask(id, Math.max(16, Math.round(size)));
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = mask.width;
  const t = tmp.getContext("2d")!;
  const s = mask.width / size;
  t.fillStyle = wrap[0];
  t.fillRect(0, (by - y) * s, mask.width, bandH * s);
  t.fillStyle = wrap[1];
  for (let k = 0; k < 8; k++) t.fillRect(((k + 0.3) * mask.width) / 8, (by - y) * s + 2, 2, bandH * s - 4);
  t.fillStyle = wrap[2];
  t.fillRect(mask.width * 0.47, (by - y) * s, mask.width * 0.06, bandH * s);
  t.globalCompositeOperation = "destination-in";
  t.drawImage(mask, 0, 0);
  g.drawImage(tmp, x, y, size, size);
  // The bow.
  g.fillStyle = wrap[2];
  const bx = x + size * 0.5, bcy = by + bandH / 2;
  for (const dir of [-1, 1]) {
    g.beginPath();
    g.ellipse(bx + dir * size * 0.07, bcy, size * 0.07, size * 0.045, dir * 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.arc(bx, bcy, size * 0.03, 0, Math.PI * 2);
  g.fill();
}

function fitCanvas(c: HTMLCanvasElement, aspect: number): { g: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round((c.getBoundingClientRect().width || 300) * dpr);
  const h = Math.round(w * aspect);
  c.width = w;
  c.height = h;
  return { g: c.getContext("2d")!, w, h };
}

/** A shelf: two rows of four spots; carved soaps sit wrapped, the rest are faint outlines. */
export function drawShelf(c: HTMLCanvasElement, shelf: number, filled: Record<string, number>, soapOf: (id: string) => SoapType, wrap: [string, string, string], opts: { gold?: boolean; highlight?: string } = {}): void {
  const { g, w, h } = fitCanvas(c, 0.72);
  const sh = SHELVES[shelf];
  g.fillStyle = sh.wall;
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.04);
  g.fill();
  const rowH = h / 2;
  for (let row = 0; row < 2; row++) {
    const y = row * rowH;
    // The board.
    g.fillStyle = sh.wood;
    g.fillRect(w * 0.03, y + rowH * 0.82, w * 0.94, rowH * 0.1);
    g.fillStyle = "rgba(0,0,0,0.12)";
    g.fillRect(w * 0.03, y + rowH * 0.92, w * 0.94, rowH * 0.03);
    for (let col = 0; col < 4; col++) {
      const i = row * 4 + col;
      const soap = sh.soaps[i];
      if (!soap) continue;
      const size = Math.min(w / 4.6, rowH * 0.7);
      const x = w * 0.06 + col * (w * 0.88) / 4 + (w * 0.88) / 8 - size / 2;
      const sy = y + rowH * 0.82 - size;
      const stars = filled[soap.id];
      if (stars === undefined) {
        drawSoap(g, soap.id, x, sy, size, soapOf(soap.id), { ghost: true });
      } else {
        drawWrapped(g, soap.id, x, sy, size, soapOf(soap.id), wrap, opts.gold);
        g.fillStyle = "#e8a92a";
        g.font = `${Math.round(size * 0.18)}px "Baloo 2", system-ui, sans-serif`;
        g.textAlign = "center";
        g.fillText("★".repeat(stars) + "☆".repeat(3 - stars), x + size / 2, y + rowH * 0.99);
      }
      if (opts.highlight === soap.id) {
        g.strokeStyle = "#f2a33a";
        g.lineWidth = Math.max(2, w * 0.006);
        g.setLineDash([6, 5]);
        g.beginPath();
        g.roundRect(x - 4, sy - 4, size + 8, size + 8, 10);
        g.stroke();
        g.setLineDash([]);
      }
    }
  }
}
