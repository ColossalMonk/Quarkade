// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc10-catnap-shuffle/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot shows a busy room part-way through its solution (cats of many breeds dozing, Zzz
// drifting up, the mouse waiting by its hole), plus an album card and the title.

import { RoomView } from "../view/room.ts";
import type { Board, LevelDef } from "../logic/rules.ts";
import { newBoard, settle, slide, slidesLeft } from "../logic/rules.ts";
import { generateLevel } from "../logic/generator.ts";
import { BREEDS, PAGES } from "../data/breeds.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";
import { EN } from "../data/strings.ts";
import { drawCatPortrait } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  /** Room theme cosmetic id (default: the house). */
  theme?: string;
  /** Level to stage (default 60). */
  level?: number;
  /** Album page on the card (default 0). */
  page?: number;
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
  { name: "screenshot-moonlit-1080x1920", w: 1080, h: 1920, title: false, theme: "theme_moonlit", level: 95, page: 2 },
  { name: "screenshot-cabin-1080x1920", w: 1080, h: 1920, title: false, theme: "theme_cabin", level: 130, page: 5 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Catnap Shuffle";

/** A colourful spread of breeds from every album page, in cat order. */
const SHOW_BREEDS = [1, 2, 3, 9, 17, 0, 26, 12, 40, 6, 33, 20];

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

/** Replay part of the solution: the latest point before halfway where no cat is on its last slide. */
function stage(def: LevelDef): Board {
  const half = Math.max(1, Math.floor(def.sol.length / 2));
  let pick = 0;
  const probe = newBoard(def);
  settle(probe);
  for (let i = 0; i < half; i++) {
    slide(probe, def.sol[i][0], def.sol[i][1]);
    if (def.cats.every((_, c) => slidesLeft(probe, c) > 0)) pick = i + 1;
  }
  const b = newBoard(def);
  settle(b);
  for (let i = 0; i < pick; i++) slide(b, def.sol[i][0], def.sol[i][1]);
  return b;
}

/** The album card: a page's name and four of its breeds, curled up asleep. */
function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, page: number): void {
  const h = w * 0.5;
  const pg = PAGES[page];
  g.save();
  g.shadowColor = "rgba(80,40,20,0.35)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fff8ee";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#5a3424";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${pg.icon} ${EN[`page_${pg.id}`]}`, x + w * 0.07, y + w * 0.1);
  const size = w * 0.215;
  for (let k = 0; k < 4; k++) drawCatPortrait(g, x + w * 0.06 + k * size, y + w * 0.18, size, pg.breeds[[0, 2, 3, 1][k]], true);
}

/** App icon: one big ginger cat curled up on the rug, with a Zzz. */
function drawIcon(g: CanvasRenderingContext2D, s: number): void {
  const bg = g.createRadialGradient(s / 2, s * 0.45, s * 0.1, s / 2, s / 2, s * 0.75);
  bg.addColorStop(0, "#5bb8a8");
  bg.addColorStop(1, "#2f7f73");
  g.fillStyle = bg;
  g.fillRect(0, 0, s, s);
  g.strokeStyle = "rgba(255,217,138,0.5)";
  g.lineWidth = s * 0.025;
  g.beginPath();
  g.roundRect(s * 0.08, s * 0.08, s * 0.84, s * 0.84, s * 0.1);
  g.stroke();
  drawCatPortrait(g, s * 0.06, s * 0.12, s * 0.88, BREEDS[1], true);
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const [zx, zy, zs] of [[0.72, 0.24, 0.13], [0.82, 0.13, 0.09]]) {
    g.font = `800 ${Math.round(s * zs)}px "Baloo 2", sans-serif`;
    g.lineWidth = s * zs * 0.18;
    g.strokeStyle = "#2f6f64";
    g.strokeText("z", s * zx, s * zy);
    g.fillText("z", s * zx, s * zy);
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
  g.strokeStyle = "#7a3420";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#ffd27a");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new RoomView(glCanvas);
  view.renderer.setPixelRatio(1);
  view.quiet = false;
  view.numbers = false;
  const levels = new Map<number, LevelDef>();
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    const icon = shot.name.startsWith("icon");
    if (icon) {
      drawIcon(g, shot.w);
      await save(shot.name, comp);
      saved.push(shot.name);
      continue;
    }
    const n = shot.level ?? 60;
    if (!levels.has(n)) levels.set(n, generateLevel(n, { candidates: 1 }).def);
    const def = levels.get(n)!;
    const aspect = shot.w / shot.h;
    const wide = aspect >= 1.2;
    const tall = aspect <= 0.83;
    const th = cosmetic(shot.theme ?? DEFAULT_EQUIPPED.theme).theme ?? COSMETICS.find((c) => c.theme)!.theme!;
    // The wallpaper fills the whole frame behind the room.
    const bg = g.createLinearGradient(0, 0, 0, shot.h);
    bg.addColorStop(0, th.top);
    bg.addColorStop(1, th.bottom);
    g.fillStyle = bg;
    g.fillRect(0, 0, shot.w, shot.h);
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.resize(shot.w, shot.h);
    view.applyStyle(th);
    const roomW = def.w + 1.6;
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = wide
      ? { left: roomW * (aspect > 1.6 ? 1.05 : 0.9), right: 0.3, top: 0.3, bottom: 0.3 }
      : tall && shot.title
        ? { left: 0.2, right: 0.2, top: 2.4, bottom: 3.4 }
        : tall
          ? { left: 0.2, right: 0.2, top: 0.6, bottom: 3.2 }
          : { left: 0, right: 0, top: shot.title ? 1.8 : 0, bottom: 0 };
    view.setSafeArea(0, 0);
    const b = stage(def);
    view.setBreeds(def.cats.map((_, i) => BREEDS[SHOW_BREEDS[i % SHOW_BREEDS.length]]));
    view.build(b);
    // Let the Zzz drift up for a few seconds.
    for (let k = 0; k < 90; k++) view.render(1 / 30);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    view.tweens.finishAll();

    if (wide || tall) {
      const cw = wide ? shot.w * 0.3 : shot.w * 0.66;
      const cx = wide ? shot.w * (aspect > 1.6 ? 0.07 : 0.05) : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.46 : 0.34) : shot.h - cw * 0.5 - shot.h * 0.035;
      drawCard(g, cx, cy, cw, shot.page ?? 0);
    }
    if (shot.title) {
      const tx = wide ? shot.w * (aspect > 1.6 ? 0.22 : 0.2) : shot.w / 2;
      const ty = wide ? shot.h * 0.26 : tall ? shot.h * 0.075 : shot.h * 0.085;
      const maxW = wide ? shot.w * 0.38 : shot.w * 0.86;
      drawTitle(g, tx, ty, maxW, Math.round(Math.min(shot.w, shot.h) * (wide || tall ? 0.15 : 0.12)));
    }
    await save(shot.name, comp);
    saved.push(shot.name);
  }
  glCanvas.remove();
  return saved;
}
