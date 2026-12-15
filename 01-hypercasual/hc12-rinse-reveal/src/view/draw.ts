// Canvas drawings for the menus (DESIGN.md §2 Gallery): object silhouettes rasterised from the
// object library, filled with a canvas version of their pattern, and the gallery wall of eight.

import { evalOps } from "../logic/prims.ts";
import { objectById, SETS } from "../logic/objects.ts";
import { PALETTES, family } from "../data/patterns.ts";

const maskCache = new Map<string, HTMLCanvasElement>();

/** White silhouette (alpha) of an object with its detail lines in the green channel, cached. */
function objectMask(id: string, size: number): HTMLCanvasElement {
  const key = `${id}|${size}`;
  let c = maskCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const img = g.createImageData(size, size);
  const ob = objectById(id);
  let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
  for (let a = 0; a <= 60; a++)
    for (let b = 0; b <= 60; b++) {
      const u = -1.2 + (2.4 * a) / 60, v = -1.2 + (2.4 * b) / 60;
      if (evalOps(ob.ops, u, v) <= 0) {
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
      const a = Math.max(0, Math.min(1, 0.5 - evalOps(ob.ops, u, v) / px));
      let line = 0;
      if (a > 0 && ob.lines) for (const grp of ob.lines) line = Math.max(line, Math.max(0, Math.min(1, 0.5 - evalOps(grp, u, v) / (px * 1.5))));
      const k = (j * size + i) * 4;
      img.data[k] = 255;
      img.data[k + 1] = Math.round(255 * (1 - line * 0.6));
      img.data[k + 2] = 255;
      img.data[k + 3] = Math.round(a * 255);
    }
  g.putImageData(img, 0, 0);
  maskCache.set(key, c);
  return c;
}

/** A canvas approximation of a pattern family in a palette, filling a square. */
function fillPattern(t: CanvasRenderingContext2D, fam: string, pal: number, s: number): void {
  const [bg, a, b, c, d] = PALETTES[pal % PALETTES.length];
  const idx = family(fam).index;
  t.fillStyle = bg;
  t.fillRect(0, 0, s, s);
  const u = s / 8;
  if (idx === 0) {
    for (let k = -8; k < 16; k++) {
      t.fillStyle = k % 2 ? a : b;
      t.beginPath();
      t.moveTo(k * u, 0);
      t.lineTo(k * u + u * 0.5, 0);
      t.lineTo(k * u + u * 0.5 - s, s);
      t.lineTo(k * u - s, s);
      t.fill();
    }
  } else if (idx === 1 || idx === 5 || idx === 9) {
    for (let y = 0; y < 9; y++)
      for (let x = 0; x < 9; x++) {
        t.fillStyle = [a, b, c][(x + y * 2) % 3];
        t.beginPath();
        t.arc((x + (y % 2) * 0.5) * u, y * u, u * (idx === 1 ? 0.28 : 0.18), 0, Math.PI * 2);
        t.fill();
      }
  } else if (idx === 2 || idx === 7) {
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if ((x + y) % 2 === 0 || idx === 7) {
      t.fillStyle = idx === 7 ? (x % 2 ? `${a}66` : `${b}66`) : a;
      t.fillRect(x * u, y * u, u, idx === 7 ? u * 0.4 : u);
    }
  } else if (idx === 3 || idx === 11) {
    for (let r = 8; r > 0; r--) {
      t.fillStyle = [a, b, c, bg][r % 4];
      t.beginPath();
      t.arc(s / 2, s / 2, (r * s) / 14, 0, Math.PI * 2);
      t.fill();
    }
    if (idx === 11) {
      t.fillStyle = `${d}55`;
      for (let k = 0; k < 16; k += 2) {
        t.beginPath();
        t.moveTo(s / 2, s / 2);
        t.arc(s / 2, s / 2, s, (k * Math.PI) / 8, ((k + 1) * Math.PI) / 8);
        t.fill();
      }
    }
  } else {
    for (let y = 0; y < 9; y++) {
      t.strokeStyle = [a, c, b][y % 3];
      t.lineWidth = u * 0.4;
      t.beginPath();
      for (let x = 0; x <= s; x += 4) t.lineTo(x, y * u + Math.sin(x / u + y) * u * 0.3);
      t.stroke();
    }
    void d;
  }
}

/** An object wearing its pattern, with a soft shadow. `ghost` draws a faint outline instead. */
export function drawObject(g: CanvasRenderingContext2D, id: string, x: number, y: number, size: number, fam: string, pal: number, opts: { ghost?: boolean; gold?: boolean } = {}): void {
  const px = Math.max(16, Math.round(size));
  const mask = objectMask(id, px);
  const tmp = document.createElement("canvas");
  tmp.width = tmp.height = px;
  const t = tmp.getContext("2d")!;
  if (opts.ghost) {
    t.drawImage(mask, 0, 0);
    t.globalCompositeOperation = "source-in";
    t.fillStyle = "rgba(60,90,110,0.18)";
    t.fillRect(0, 0, px, px);
    g.drawImage(tmp, x, y, size, size);
    return;
  }
  fillPattern(t, fam, pal, px);
  if (opts.gold) {
    t.strokeStyle = "#f2cf5b";
    t.lineWidth = px * 0.06;
    t.strokeRect(0, 0, px, px);
  }
  // Detail lines: multiply by the mask's green channel.
  t.globalCompositeOperation = "multiply";
  t.drawImage(mask, 0, 0);
  t.globalCompositeOperation = "destination-in";
  t.drawImage(mask, 0, 0);
  g.save();
  g.shadowColor = "rgba(30,50,70,0.3)";
  g.shadowBlur = size * 0.06;
  g.shadowOffsetY = size * 0.03;
  g.drawImage(tmp, x, y, size, size);
  g.restore();
}

function fitCanvas(c: HTMLCanvasElement, aspect: number): { g: CanvasRenderingContext2D; w: number; h: number } {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round((c.getBoundingClientRect().width || 300) * dpr);
  const h = Math.round(w * aspect);
  c.width = w;
  c.height = h;
  return { g: c.getContext("2d")!, w, h };
}

const WALLS = ["#e8f4ff", "#e9f7e4", "#fff3e6", "#fdeef6", "#eef0f3", "#e6e8ff"];

/** A gallery set: two rows of four frames; washed objects in their patterns, the rest as outlines. */
export function drawGallery(c: HTMLCanvasElement, set: number, filled: Record<string, { s: number; f: string; p: number }>, opts: { gold?: boolean; highlight?: string } = {}): void {
  const { g, w, h } = fitCanvas(c, 0.72);
  const st = SETS[set];
  g.fillStyle = WALLS[set % WALLS.length];
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.04);
  g.fill();
  const cw = w / 4, ch = h / 2;
  st.objects.forEach((ob, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const fx = col * cw + cw * 0.08, fy = row * ch + ch * 0.06, fw = cw * 0.84, fh = ch * 0.74;
    g.fillStyle = "#ffffff";
    g.strokeStyle = opts.gold ? "#e8b93c" : "#c9b08a";
    g.lineWidth = Math.max(2, w * 0.008);
    g.beginPath();
    g.roundRect(fx, fy, fw, fh, w * 0.015);
    g.fill();
    g.stroke();
    const size = Math.min(fw, fh) * 0.84;
    const ox = fx + (fw - size) / 2, oy = fy + (fh - size) / 2;
    const spot = filled[ob.id];
    if (spot) drawObject(g, ob.id, ox, oy, size, spot.f, spot.p, { gold: opts.gold });
    else drawObject(g, ob.id, ox, oy, size, "stripes", 0, { ghost: true });
    if (spot) {
      g.fillStyle = "#e8a92a";
      g.font = `${Math.round(ch * 0.13)}px "Baloo 2", system-ui, sans-serif`;
      g.textAlign = "center";
      g.fillText("★".repeat(spot.s) + "☆".repeat(3 - spot.s), fx + fw / 2, row * ch + ch * 0.95);
    }
    if (opts.highlight === ob.id) {
      g.strokeStyle = "#2f9fd8";
      g.setLineDash([6, 5]);
      g.beginPath();
      g.roundRect(fx - 3, fy - 3, fw + 6, fh + 6, w * 0.02);
      g.stroke();
      g.setLineDash([]);
    }
  });
}
