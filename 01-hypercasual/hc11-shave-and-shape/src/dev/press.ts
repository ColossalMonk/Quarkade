// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc11-shave-and-shape/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot shows a bar part-way through carving: corners tumbling off, curls on the bench, the
// stripes inside showing on the cut walls, the knife at work; plus a shelf card and the title.

import { SoapView, CELL } from "../view/soap.ts";
import type { LevelDef } from "../logic/level.ts";
import { Grid } from "../logic/grid.ts";
import { tutorialLevel } from "../logic/generator.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";
import { SHELVES } from "../data/shelves.ts";
import { SOAPS, soapType } from "../data/soaps.ts";
import { EN } from "../data/strings.ts";
import { drawSoap, drawWrapped } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  /** Bench cosmetic id (default: the bathroom counter). */
  bench?: string;
  /** Shape and soap type to carve. */
  shape?: string;
  soap?: string;
  /** Shelf on the card (default 0). */
  shelf?: number;
}

/** Sizes cover the common portal and store ratios (16:9, 9:16, 2:3, 1:1, 4:3). */
export const SHOTS: Shot[] = [
  { name: "cover-1920x1080", w: 1920, h: 1080, title: true },
  { name: "cover-1920x1080-notext", w: 1920, h: 1080, title: false },
  { name: "cover-1280x720", w: 1280, h: 720, title: true },
  { name: "portrait-1080x1920", w: 1080, h: 1920, title: true },
  { name: "portrait-800x1200", w: 800, h: 1200, title: true },
  { name: "square-1024", w: 1024, h: 1024, title: true },
  { name: "square-512", w: 512, h: 512, title: true },
  { name: "landscape-512x384", w: 512, h: 384, title: true },
  { name: "icon-1024-notext", w: 1024, h: 1024, title: false },
  { name: "screenshot-1080x1920", w: 1080, h: 1920, title: false },
  { name: "screenshot-galaxy-1080x1920", w: 1080, h: 1920, title: false, bench: "bench_spa", shape: "whale", soap: "galaxy", shelf: 1 },
  { name: "screenshot-rainbow-1080x1920", w: 1080, h: 1920, title: false, bench: "bench_market", shape: "cupcake", soap: "rainbow", shelf: 3 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Shave & Shape";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

/** A bar to carve: a roomy level so the corners make big chunks. */
function level(shape: string, soap: string): LevelDef {
  const base = tutorialLevel(13)!;
  return { ...base, n: 0, tag: "custom", shape, soap, bar: { w: 132, h: 150 }, fill: 0.7, blade: 5, band: 3, depth: 40 };
}

/**
 * Carve part of the bar: three corners cut off (they're left mid-tumble), one side shaved close to
 * the line (curls on the bench), the knife at work on the last side.
 */
function stage(view: SoapView, grid: Grid): { x: number; y: number } {
  const { w, h, pad } = grid;
  const line = (ax: number, ay: number, bx: number, by: number) => {
    const out: Array<[number, number]> = [];
    for (let t = 0; t <= 1.0001; t += 0.02) out.push([ax + (bx - ax) * t, ay + (by - ay) * t]);
    return out;
  };
  const carve = (pts: Array<[number, number]>, curls: boolean) => {
    for (let i = 1; i < pts.length; i++) {
      const res = grid.stamp(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], true);
      if (res.chunks.length) view.dropChunks(res.chunks);
      if (curls && res.removed > 10 && i % 3 === 0) view.spawnCurls(pts[i][0], pts[i][1], 2, pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    }
  };
  // The left side, shaved close: everything more than a blade from the line, left of centre.
  const keep = grid.blade + 1.5;
  const cut: number[] = [];
  for (let k = 0; k < grid.cells.length; k++) if (grid.cells[k] && !grid.target[k] && grid.distOut[k] > keep && k % w < w * 0.42) cut.push(k);
  for (const k of cut) grid.cells[k] = 0;
  grid.version++;
  const loose = grid.dropLoose();
  void loose;
  for (let j = pad + 10; j < h - pad - 10; j += 9) view.spawnCurls(w * 0.3, j, 1, -1, 0.2);
  carve(line(w - 2, pad + 44, w - pad - 46, 2), true);
  carve(line(w - 2, h - pad - 36, w - pad - 40, h - 2), true);
  carve(line(2, h - pad - 30, pad + 32, h - 2), false);
  return { x: w * 0.72, y: h * 0.5 };
}

/** The shelf card: a shelf's name and four of its soaps, wrapped. */
function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, shelf: number): void {
  const h = w * 0.5;
  const sh = SHELVES[shelf];
  g.save();
  g.shadowColor = "rgba(80,40,70,0.3)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fff8fa";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#3d3350";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${sh.icon} ${EN[`shelf_${sh.id}`]}`, x + w * 0.07, y + w * 0.1);
  g.fillStyle = sh.wood;
  g.fillRect(x + w * 0.05, y + h * 0.86, w * 0.9, h * 0.05);
  const size = w * 0.21;
  const soaps = [SOAPS[1], SOAPS[3], SOAPS[2], SOAPS[5]];
  for (let k = 0; k < 4; k++) drawWrapped(g, sh.soaps[[0, 2, 3, 1][k]].id, x + w * 0.06 + k * size * 1.04, y + h * 0.86 - size, size, soaps[k], ["#c9a274", "#b88f5f", "#e8403a"]);
}

/** App icon: a layered soap heart with a carving knife at its edge and curls peeling off. */
function drawIcon(g: CanvasRenderingContext2D, s: number): void {
  const bg = g.createRadialGradient(s / 2, s * 0.42, s * 0.1, s / 2, s / 2, s * 0.75);
  bg.addColorStop(0, "#ffc2d1");
  bg.addColorStop(1, "#e0607a");
  g.fillStyle = bg;
  g.fillRect(0, 0, s, s);
  drawSoap(g, "heart", s * 0.08, s * 0.16, s * 0.74, soapType("lavender"));
  // Curls: thin spirals tumbling off to the right.
  const curl = (cx: number, cy: number, r: number, turns: number, col: string) => {
    g.strokeStyle = col;
    g.lineWidth = r * 0.32;
    g.lineCap = "round";
    g.beginPath();
    for (let t = 0; t <= 1; t += 0.01) {
      const a = t * Math.PI * 2 * turns;
      const rr = r * (1 - t * 0.75);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
      if (t === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.stroke();
  };
  curl(s * 0.83, s * 0.56, s * 0.065, 2.2, "#cdb8ee");
  curl(s * 0.9, s * 0.72, s * 0.045, 2, "#f6d4e8");
  curl(s * 0.76, s * 0.8, s * 0.035, 2, "#b49be0");
  // The knife: a steel blade touching the heart's right lobe, a coral handle up to the corner.
  g.save();
  g.translate(s * 0.74, s * 0.44);
  g.rotate(-0.75);
  g.fillStyle = "#e8edf2";
  g.strokeStyle = "#8a93a0";
  g.lineWidth = s * 0.008;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(s * 0.26, -s * 0.045);
  g.lineTo(s * 0.26, s * 0.035);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#e0705a";
  g.beginPath();
  g.roundRect(s * 0.25, -s * 0.05, s * 0.24, s * 0.095, s * 0.045);
  g.fill();
  g.restore();
  // Sparkles.
  g.fillStyle = "#ffffff";
  for (const [sx, sy, ss] of [[0.16, 0.2, 0.04], [0.62, 0.12, 0.028], [0.2, 0.84, 0.024]]) {
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 ? ss * 0.35 : ss;
      g.lineTo(s * sx + Math.cos(a) * s * r, s * sy + Math.sin(a) * s * r);
    }
    g.fill();
  }
}

function drawTitle(g: CanvasRenderingContext2D, tx: number, ty: number, maxW: number, start: number): void {
  let size = start;
  g.font = `800 ${size}px "Baloo 2", sans-serif`;
  while (g.measureText(TITLE).width > maxW && size > 10) {
    size -= 2;
    g.font = `800 ${size}px "Baloo 2", sans-serif`;
  }
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = size * 0.16;
  g.strokeStyle = "#8a2f52";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#ffd1dc");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new SoapView(glCanvas);
  view.renderer.setPixelRatio(1);
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    if (shot.name.startsWith("icon")) {
      drawIcon(g, shot.w);
      await save(shot.name, comp);
      saved.push(shot.name);
      continue;
    }
    const def = level(shot.shape ?? "fish", shot.soap ?? "lavender");
    const aspect = shot.w / shot.h;
    const wide = aspect >= 1.2;
    const tall = aspect <= 0.83;
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.applyBench(cosmetic(shot.bench ?? DEFAULT_EQUIPPED.bench).bench!);
    view.applySoap(soapType(def.soap));
    const barW = def.bar.w * CELL;
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = wide
      ? { left: barW * (aspect > 1.6 ? 1.25 : 1.0), right: 0.2, top: 0.2, bottom: 0.2 }
      : tall && shot.title
        ? { left: 0.15, right: 0.15, top: 1.6, bottom: 2.2 }
        : tall
          ? { left: 0.15, right: 0.15, top: 0.4, bottom: 2.1 }
          : { left: 0, right: 0, top: shot.title ? 1.0 : 0, bottom: 0 };
    view.resize(shot.w, shot.h);
    view.setSafeArea(0, 0);
    const grid = new Grid(def);
    view.build(grid, def);
    const knife = stage(view, grid);
    // Let the curls land and the chunks get going.
    for (let k = 0; k < 14; k++) view.render(1 / 30);
    view.showBlade(knife.x, knife.y, "free");
    view.render(1 / 60);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    view.tweens.finishAll();

    if (wide || tall) {
      const cw = wide ? shot.w * 0.3 : shot.w * 0.66;
      const cx = wide ? shot.w * (aspect > 1.6 ? 0.07 : 0.05) : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.48 : 0.34) : shot.h - cw * 0.5 - shot.h * 0.035;
      drawCard(g, cx, cy, cw, shot.shelf ?? 0);
    }
    if (shot.title) {
      const tx = wide ? shot.w * (aspect > 1.6 ? 0.22 : 0.2) : shot.w / 2;
      const ty = wide ? shot.h * 0.28 : tall ? shot.h * 0.075 : shot.h * 0.085;
      const maxW = wide ? shot.w * 0.38 : shot.w * 0.86;
      drawTitle(g, tx, ty, maxW, Math.round(Math.min(shot.w, shot.h) * (wide || tall ? 0.15 : 0.12)));
    }
    await save(shot.name, comp);
    saved.push(shot.name);
  }
  glCanvas.remove();
  return saved;
}
