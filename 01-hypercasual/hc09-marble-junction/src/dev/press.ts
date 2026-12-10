// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc09-marble-junction/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot shows the same staged moment: a busy run part-way through its tap plan, with several
// marbles rolling and one just landing in its cup, plus the machine card and the title.

import { RunView } from "../view/run.ts";
import type { LevelDef, Run, SimEvent } from "../logic/sim.ts";
import { cloneRun, newRun, rolling, step, tap } from "../logic/sim.ts";
import { generateLevel, makeLevel, paramsFor } from "../logic/generator.ts";
import { Rng } from "../../../../forge/src/core/rng.ts";
import { MACHINES } from "../data/machines.ts";
import { EN } from "../data/strings.ts";
import { drawMachine } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  machine?: number;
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
  { name: "screenshot-garden-1080x1920", w: 1080, h: 1920, title: false, machine: 2 },
  { name: "screenshot-funfair-1080x1920", w: 1080, h: 1920, title: false, machine: 4 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Marble Junction";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

/** A colourful run: five cups, one hopper, no lift or paint (cleaner art), marbles close together. */
function pickLevel(): LevelDef {
  const rng = new Rng(909);
  for (let i = 0; i < 300; i++) {
    const p = paramsFor(120, rng);
    Object.assign(p, { leaves: 5, colors: 5, marbles: 30, interval: 0.9, hoppers: 1, paint: 0, lifts: 0, turntables: 0, flipflops: 0, need: undefined });
    const built = makeLevel(120, "normal", p, rng);
    if (built && built.metrics.onTrack >= 3) return built.def;
  }
  return generateLevel(120).def;
}

/** Play the plan and keep the moment a marble lands with the most others still rolling. */
function stage(def: LevelDef): { run: Run; recent: SimEvent[] } {
  const run = newRun(def);
  let at = 0;
  let best: { run: Run; recent: SimEvent[]; score: number } | null = null;
  let recent: SimEvent[] = [];
  let landedAt = -9;
  for (let s = 0; s < 60 * 120 && run.marbles.some((m) => m.edge !== -2); s++) {
    const ev: SimEvent[] = [];
    while (at < def.plan.length && def.plan[at][0] <= run.t) tap(run, def.plan[at++][1], ev);
    step(run, ev);
    recent = [...recent, ...ev.filter((e) => e.t === "land")].slice(-2);
    if (run.right < 3) continue;
    // The most marbles rolling, with one having just landed (its sparkle shows).
    const justLanded = recent.length && run.t - landedAt <= 0.35;
    if (ev.some((e) => e.t === "land")) landedAt = run.t;
    const queued = run.marbles.filter((m) => m.edge === -1).length;
    const score = rolling(run) * 10 + Math.min(4, queued) + (justLanded ? 5 : 0);
    if (!best || score > best.score) best = { run: cloneRun(run), recent: justLanded ? recent.slice() : [], score };
  }
  return best ?? { run, recent: [] };
}

function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, machine: number): void {
  const h = w * 0.62;
  const mc = MACHINES[machine];
  g.save();
  g.shadowColor = "rgba(60,30,10,0.35)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fffaf0";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#4a2a18";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${mc.icon} ${EN[`machine_${mc.id}`]}`, x + w * 0.07, y + w * 0.1);
  const strip = document.createElement("canvas");
  strip.width = Math.round(w * 0.86);
  strip.height = Math.round(w * 0.36);
  drawMachine(strip, machine, 5, 0.55, 3.4);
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
  const view = new RunView(glCanvas);
  view.renderer.setPixelRatio(1);
  const def = pickLevel();
  const xs = def.nodes.map((n) => n.x);
  const runW = Math.max(...xs) - Math.min(...xs) + 1.2;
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
    const mc = MACHINES[shot.machine ?? 0];
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.resize(shot.w, shot.h);
    view.applyStyle({ wallTop: mc.wallTop, wallBottom: mc.wallBottom, table: mc.table, wood: mc.wood, trim: "pine" });
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = wide
      ? { left: runW * 1.1, right: 0.2, top: 0.2, bottom: 0.2 }
      : tall && shot.title
        ? { left: 0.2, right: 0.2, top: 2.6, bottom: 3.6 }
        : tall
          ? { left: 0.2, right: 0.2, top: 0.6, bottom: 3.4 }
          : { left: -0.2, right: -0.2, top: -0.2, bottom: -0.2 };
    view.setSafeArea(0, 0);
    const st = stage(def);
    view.build(st.run);
    for (const ev of st.recent) view.onEvent(st.run, ev);
    for (let k = 0; k < 8; k++) view.render(0.03, st.run);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    view.tweens.finishAll();

    if (!icon) {
      const cw = wide ? shot.w * 0.3 : tall ? shot.w * 0.62 : shot.w * 0.36;
      const cx = wide ? shot.w * 0.05 : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.42 : 0.3) : shot.h - cw * 0.62 - shot.h * 0.035;
      if (wide || tall) drawCard(g, cx, cy, cw, shot.machine ?? 0);
    }

    if (shot.title) {
      const tx = wide ? shot.w * 0.2 : shot.w / 2;
      const ty = wide ? shot.h * 0.24 : shot.h * 0.085;
      const maxW = wide ? shot.w * 0.37 : shot.w * 0.86;
      let size = Math.round(Math.min(shot.w, shot.h) * 0.16);
      g.font = `800 ${size}px "Baloo 2", sans-serif`;
      while (g.measureText(TITLE).width > maxW && size > 10) {
        size -= 2;
        g.font = `800 ${size}px "Baloo 2", sans-serif`;
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = size * 0.16;
      g.strokeStyle = "#6a2a14";
      g.strokeText(TITLE, tx, ty);
      const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(1, "#ffcf5a");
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
