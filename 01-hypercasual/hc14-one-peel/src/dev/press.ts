// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc14-one-peel/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot is the design's thumbnail: a fruit part-peeled on a chopping board, its peel hanging off
// the knife and coiling in front, plus a card with the kept peel sculpture.

import { PeelView } from "../view/peel.ts";
import { drawFruit, drawSculpture } from "../view/draw.ts";
import { STALLS, fruitById } from "../logic/fruits.ts";
import type { LevelDef } from "../logic/generator.ts";
import { rulesOf } from "../logic/generator.ts";
import { DT, PeelSim } from "../logic/peel.ts";
import { DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";
import { EN } from "../data/strings.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  fruit?: string;
  peeled?: number;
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
  { name: "icon-1024-notext", w: 1024, h: 1024, title: false, peeled: 0.55 },
  { name: "screenshot-1080x1920", w: 1080, h: 1920, title: false },
  { name: "screenshot-orange-1080x1920", w: 1080, h: 1920, title: false, fruit: "orange", peeled: 0.7 },
  { name: "screenshot-dragon-1080x1920", w: 1080, h: 1920, title: false, fruit: "dragonfruit", peeled: 0.5 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "One Peel";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

function level(shot: Shot): LevelDef {
  const fruit = shot.fruit ?? "redapple";
  const stall = Math.max(0, STALLS.findIndex((s) => s.fruits.some((f) => f.id === fruit)));
  return { n: 0, tag: "custom", fruit, stall, band: 0.11, spin: 1, wobble: 0, slip: 0, blemishes: [], cap: 99, D: 0, seed: 1 };
}

/** The sculpture card: the kept peel, the fruit and its name. */
function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, fruit: string): void {
  const h = w * 0.62;
  const fr = fruitById(fruit);
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(-0.04);
  g.translate(-w / 2, -h / 2);
  g.shadowColor = "rgba(40,60,20,0.3)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fffdf6";
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.07);
  g.fill();
  g.shadowColor = "transparent";
  drawSculpture(g, fr, w * 0.3, h * 0.5, h * 0.85, 0.98);
  drawFruit(g, fr, w * 0.72, h * 0.42, h * 0.42, { peeled: 1 });
  g.fillStyle = "#34502a";
  g.textAlign = "center";
  g.font = `800 ${Math.round(h * 0.12)}px "Baloo 2", sans-serif`;
  g.fillText(EN[`fruit_${fruit}`], w * 0.72, h * 0.82);
  g.font = `800 ${Math.round(h * 0.12)}px sans-serif`;
  g.fillStyle = "#e8a83a";
  g.fillText("★★★", w * 0.72, h * 0.95);
  g.restore();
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
  g.strokeStyle = "#3a6a2a";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#e0f2c0");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new PeelView(glCanvas);
  view.renderer.setPixelRatio(1);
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
    view.applyStyle({ board: STALLS[def.stall].board, knife: cosmetic(DEFAULT_EQUIPPED.knife).knife!, light: cosmetic(DEFAULT_EQUIPPED.light).light! });
    view.zoom = icon ? 1.35 : 1;
    view.framePad = icon
      ? { left: 0, right: 0, top: 0, bottom: 0 }
      : wide
        ? { left: 2.4 * (aspect > 1.6 ? 1.3 : 1.05), right: 0.1, top: 0.1, bottom: 0.1 }
        : tall && shot.title
          ? { left: 0.1, right: 0.1, top: 1.0, bottom: 1.4 }
          : tall
            ? { left: 0.1, right: 0.1, top: 0.2, bottom: 1.4 }
            : { left: 0, right: 0, top: shot.title ? 0.7 : 0, bottom: 0 };
    view.resize(shot.w, shot.h);
    view.setSafeArea(0, 0);
    const sim = new PeelSim(rulesOf(def));
    view.build(def, sim);
    // Peel a steady spiral down to the shot's point.
    let target = sim.blade;
    const stop = shot.peeled ?? 0.62;
    for (let i = 0; i < 60 * 60 && target < stop; i++) {
      target += sim.idealSpeed(target) * DT * 0.97;
      sim.update(DT, { target, spinScale: 1, strainScale: 1 });
    }
    for (let k = 0; k < 6; k++) view.render(1 / 60, true);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    if (!icon && (wide || tall)) {
      const cw = wide ? shot.w * 0.3 : shot.w * 0.62;
      const cx = wide ? shot.w * (aspect > 1.6 ? 0.07 : 0.05) : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.46 : 0.32) : shot.h - cw * 0.62 - shot.h * 0.04;
      drawCard(g, cx, cy, cw, def.fruit);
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
