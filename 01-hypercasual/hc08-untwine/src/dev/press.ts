// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc08-untwine/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot shows the same staged moment: a tangled board of festival lights part-way through its
// plan, with strings lighting up and floating away after a move, plus the place card and the title.

import { BoardView } from "../view/board.ts";
import type { Board, GameEvent, LevelDef } from "../logic/rules.ts";
import { applyMove, cloneBoard, newBoard, tangles } from "../logic/rules.ts";
import { generateLevel, makeLevel, paramsFor } from "../logic/generator.ts";
import { Rng } from "../../../../forge/src/core/rng.ts";
import { PLACES } from "../data/places.ts";
import { EN } from "../data/strings.ts";
import { drawPlace } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  place?: number;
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
  { name: "screenshot-canal-1080x1920", w: 1080, h: 1920, title: false, place: 2 },
  { name: "screenshot-fair-1080x1920", w: 1080, h: 1920, title: false, place: 5 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Untwine";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

/** A colourful board: many strings and colours, no lamp posts, nails or padlocks (cleaner art). */
function pickLevel(): LevelDef {
  const rng = new Rng(2024);
  for (let i = 0; i < 200; i++) {
    const p = paramsFor(150, rng);
    Object.assign(p, { w: 6, h: 7, strings: 10, colors: 7, posts: 0, nails: 0, locks: 0, shared: 0, garlands: 0.15, need: undefined });
    const built = makeLevel(150, "normal", p, rng, { rate: false });
    if (built && built.def.sol.length >= 4) return built.def;
  }
  return generateLevel(150).def;
}

/** Play the plan until a move that lights two or more strings is next (or the last move). */
function stage(def: LevelDef): { before: Board; after: Board; events: GameEvent[] } {
  const b = newBoard(def);
  for (let i = 0; i < def.sol.length; i++) {
    const after = cloneBoard(b);
    const events: GameEvent[] = [];
    applyMove(after, def.sol[i], events);
    const lit = events.filter((e) => e.t === "light").length;
    if ((lit >= 2 && b.lit.filter((l) => !l).length >= 6) || i === def.sol.length - 1) return { before: b, after, events };
    applyMove(b, def.sol[i]);
  }
  return { before: b, after: cloneBoard(b), events: [] };
}

function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, place: number): void {
  const h = w * 0.62;
  const pl = PLACES[place];
  g.save();
  g.shadowColor = "rgba(0,0,0,0.45)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fdf8ee";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#2a2040";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${pl.icon} ${EN[`place_${pl.id}`]}`, x + w * 0.07, y + w * 0.1);
  const strip = document.createElement("canvas");
  strip.width = Math.round(w * 0.86);
  strip.height = Math.round(w * 0.36);
  drawPlace(strip, place, 5, 0.55);
  g.save();
  g.beginPath();
  g.roundRect(x + w * 0.07, y + w * 0.19, w * 0.86, w * 0.36, w * 0.04);
  g.clip();
  g.drawImage(strip, x + w * 0.07, y + w * 0.19, w * 0.86, w * 0.36);
  g.restore();
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new BoardView(glCanvas);
  view.renderer.setPixelRatio(1);
  const def = pickLevel();
  const st = stage(def);
  const boardW = def.w + 0.5;
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    const aspect = shot.w / shot.h;
    const icon = shot.name.startsWith("icon");
    const wide = aspect >= 0.95 && !icon;
    const tall = aspect <= 0.83;
    const pl = PLACES[shot.place ?? 0];
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.resize(shot.w, shot.h);
    view.applyStyle(pl);
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = wide
      ? { left: boardW * 1.1, right: 0.3, top: 0.2, bottom: 0.2 }
      : tall && shot.title
        ? { left: 0.3, right: 0.3, top: 2.4, bottom: 4.2 }
        : tall
          ? { left: 0.3, right: 0.3, top: 0.6, bottom: 4.0 }
          : { left: -0.35, right: -0.35, top: -0.35, bottom: -0.35 };
    view.setSafeArea(0, 0);
    view.build(cloneBoard(st.before));
    view.showSparks(tangles(st.before, true).points);
    for (let k = 0; k < 6; k++) view.render(0.1);
    // The move lands, strings light up and start to float away.
    const playing = view.play(st.events, cloneBoard(st.after));
    // Yield between frames: each step of the animation starts when the previous one resolves.
    for (let k = 0; k < 18; k++) {
      view.render(0.05);
      await new Promise((r) => setTimeout(r, 0));
    }
    view.showSparks(tangles(st.after, true).points);
    view.render(0.016);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    // Let the move finish (its later steps start new tweens) before the next shot rebuilds the view.
    let done = false;
    void playing.then(() => (done = true));
    for (let k = 0; k < 300 && !done; k++) {
      view.tweens.finishAll();
      view.render(0.1);
      await new Promise((r) => setTimeout(r, 0));
    }

    if (!icon) {
      const cw = wide ? shot.w * 0.3 : tall ? shot.w * 0.62 : shot.w * 0.36;
      const cx = wide ? shot.w * 0.05 : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.42 : 0.3) : shot.h - cw * 0.62 - shot.h * 0.035;
      if (wide || tall) drawCard(g, cx, cy, cw, shot.place ?? 0);
    }

    if (shot.title) {
      const tx = wide ? shot.w * 0.2 : shot.w / 2;
      const ty = wide ? shot.h * 0.24 : shot.h * 0.085;
      const maxW = wide ? shot.w * 0.37 : shot.w * 0.86;
      let size = Math.round(Math.min(shot.w, shot.h) * 0.2);
      g.font = `800 ${size}px "Baloo 2", sans-serif`;
      while (g.measureText(TITLE).width > maxW && size > 10) {
        size -= 2;
        g.font = `800 ${size}px "Baloo 2", sans-serif`;
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.save();
      g.shadowColor = "rgba(255,190,90,0.8)";
      g.shadowBlur = size * 0.35;
      g.lineWidth = size * 0.16;
      g.strokeStyle = "#2a1640";
      g.strokeText(TITLE, tx, ty);
      g.restore();
      const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
      grad.addColorStop(0, "#fff8e0");
      grad.addColorStop(1, "#ffc53d");
      g.fillStyle = grad;
      g.fillText(TITLE, tx, ty);
      g.textAlign = "left";
    }
    await save(shot.name, comp);
    saved.push(shot.name);
  }
  glCanvas.remove();
  return saved;
}
