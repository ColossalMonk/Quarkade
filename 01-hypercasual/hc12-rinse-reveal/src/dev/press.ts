// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc12-rinse-reveal/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot is the design's split view: an object caked in grime on the left, freshly washed and
// wet on the right with its bright pattern showing, spray running along the line between; plus a
// gallery card and the title.

import { WashView } from "../view/wash.ts";
import type { GrimeType, LevelDef } from "../logic/level.ts";
import { WashGrid, noise2 } from "../logic/wash.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";
import { SETS } from "../logic/objects.ts";
import { EN } from "../data/strings.ts";
import { drawObject } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  /** Yard cosmetic id (default: the driveway). */
  yard?: string;
  object?: string;
  family?: string;
  palette?: number;
  grime?: GrimeType[];
  /** Gallery set on the card. */
  set?: number;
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
  { name: "screenshot-rocket-1080x1920", w: 1080, h: 1920, title: false, yard: "yard_night", object: "rocket", family: "sunburst", palette: 6, grime: ["paint", "rust"], set: 5 },
  { name: "screenshot-kettle-1080x1920", w: 1080, h: 1920, title: false, yard: "yard_patio", object: "kettle", family: "terrazzo", palette: 2, grime: ["moss", "mud"], set: 2 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Rinse Reveal";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

function level(shot: Shot): LevelDef {
  const grime = shot.grime ?? ["mud", "moss"];
  return {
    n: 0, tag: "custom", object: shot.object ?? "kettle", grid: { w: 120, h: 150 }, size: 0.9, drips: false, tank: 0, nozzles: ["fan", "jet", "soap"], d: 0,
    pattern: { family: shot.family ?? "mandala", palette: shot.palette ?? 0, seed: 321 },
    layers: grime.map((type, i) => ({ type, cover: i === 0 ? 1 : 0.6, seed: 11 + i })),
    gum: [], stickers: [], sparkles: [],
  };
}

/** Wash the right half (with a ragged edge), wet it, and leave a few drips on the line. */
function stage(grid: WashGrid): number {
  const nz = noise2(77);
  const { w, h } = grid;
  let edgeX = 0;
  for (let j = 0; j < h; j++) {
    const ex = w * 0.5 + (nz(0.5, j / 14) - 0.5) * 10;
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (!grid.inside[k] || i < ex) continue;
      for (const l of grid.layers) l[k] = 0;
      grid.wet[k] = i < ex + 18 ? 1 : 0.6;
    }
    edgeX += ex;
  }
  grid.version++;
  return edgeX / h;
}

/** The gallery card: a set's name and four of its objects in their patterns. */
function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, set: number): void {
  const h = w * 0.5;
  const st = SETS[set];
  g.save();
  g.shadowColor = "rgba(20,50,80,0.3)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#f6fbff";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#22405a";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${st.icon} ${EN[`set_${st.id}`]}`, x + w * 0.07, y + w * 0.1);
  const size = w * 0.21;
  const looks: Array<[string, number]> = [["mandala", 0], ["dots", 3], ["plaid", 1], ["confetti", 6]];
  for (let k = 0; k < 4; k++) drawObject(g, st.objects[[0, 2, 3, 1][k]].id, x + w * 0.05 + k * size * 1.05, y + h * 0.36, size, looks[k][0], looks[k][1]);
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
  g.strokeStyle = "#1d5a8c";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#bfe9ff");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new WashView(glCanvas);
  view.renderer.setPixelRatio(1);
  view.applyNozzleSkin(cosmetic(DEFAULT_EQUIPPED.nozzle).nozzle!);
  view.applyWater(cosmetic(DEFAULT_EQUIPPED.water).water!);
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    const icon = shot.name.startsWith("icon");
    const def = level(shot);
    const aspect = shot.w / shot.h;
    const wide = aspect >= 1.2;
    const tall = aspect <= 0.83;
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.applyYard(cosmetic(shot.yard ?? DEFAULT_EQUIPPED.yard).yard!);
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = icon
      ? { left: -4, right: -4, top: -6, bottom: -6 }
      : wide
        ? { left: 120 * (aspect > 1.6 ? 1.35 : 1.1), right: 4, top: 4, bottom: 4 }
        : tall && shot.title
          ? { left: 4, right: 4, top: 50, bottom: 70 }
          : tall
            ? { left: 4, right: 4, top: 10, bottom: 70 }
            : { left: 0, right: 0, top: shot.title ? 34 : 0, bottom: 0 };
    view.resize(shot.w, shot.h);
    view.setSafeArea(0, 0);
    const grid = new WashGrid(def);
    view.build(grid, def, def, def.pattern.family);
    const edge = stage(grid);
    // Spray along the line between dirty and clean, part-way down.
    view.setAim({ x: edge + 2, y: grid.h * 0.46 }, true, "fan", false);
    for (let k = 0; k < 24; k++) view.render(1 / 60);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    view.tweens.finishAll();
    if (!icon && (wide || tall)) {
      const cw = wide ? shot.w * 0.3 : shot.w * 0.66;
      const cx = wide ? shot.w * (aspect > 1.6 ? 0.07 : 0.05) : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.48 : 0.34) : shot.h - cw * 0.5 - shot.h * 0.035;
      drawCard(g, cx, cy, cw, shot.set ?? 1);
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
