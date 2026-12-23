// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc13-latte-pour/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot is the design's thumbnail: a cup seen from above on a café counter, latte art nearly
// done with the jug's stream finishing the pull-through, and a regular's order card beside it.

import { LatteView } from "../view/latte.ts";
import { drawFace, drawLatte } from "../view/draw.ts";
import type { CupId, LevelDef, MilkId } from "../logic/level.ts";
import type { DesignId } from "../logic/designs.ts";
import { PourSim, strokeAt } from "../logic/pour.ts";
import { DT } from "../logic/foam.ts";
import { buildLevel } from "../logic/generator.ts";
import { CAFES } from "../logic/cafes.ts";
import { COSMETICS, DEFAULT_EQUIPPED, cosmetic } from "../data/cosmetics.ts";
import { EN } from "../data/strings.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  cafe?: number;
  design?: DesignId;
  knob?: number;
  milk?: MilkId;
  cup?: CupId;
  cupSkin?: string;
  regular?: number;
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
  { name: "icon-1024-notext", w: 1024, h: 1024, title: false, design: "heart", knob: 1, cupSkin: "cup_corner" },
  { name: "screenshot-1080x1920", w: 1080, h: 1920, title: false },
  { name: "screenshot-paris-1080x1920", w: 1080, h: 1920, title: false, cafe: 1, design: "tulip", knob: 4, milk: "golden", cupSkin: "cup_paris", regular: 0 },
  { name: "screenshot-tokyo-1080x1920", w: 1080, h: 1920, title: false, cafe: 2, design: "hearthearts", knob: 3, milk: "matcha", cupSkin: "cup_tokyo", regular: 2 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Latte Pour";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

function level(shot: Shot): LevelDef {
  return buildLevel(100, "custom", { design: shot.design ?? "tulip", knob: shot.knob ?? 4, milk: shot.milk ?? "plain", cup: shot.cup ?? "cup" }, { scale: 1, dx: 0, dy: -0.04, angle: 0, slack: 0.5, rim: 0.04, drift: 0 }, shot.cafe ?? 0, shot.regular ?? 6, 4242);
}

/** Pour the card's script, stopping part-way through the last pour stroke: returns where the jug is. */
function pourAlmost(def: LevelDef, sim: PourSim): { x: number; y: number; jug: number } {
  const lastPour = def.script.map((k, i) => (k.kind === "pour" ? i : -1)).filter((i) => i >= 0).pop()!;
  let at = { x: 0, y: 0, jug: 0 };
  def.script.forEach((k, i) => {
    const dur = i === lastPour ? k.dur * 0.86 : k.dur;
    const steps = Math.max(1, Math.round(dur / DT));
    for (let s = 0; s < steps; s++) {
      const [x, y] = strokeAt(k, (s + 0.5) * DT);
      const aim = k.kind === "lift" ? null : { x: x * def.r, y: y * def.r };
      sim.update(DT, { aim, etch: k.kind === "etch", jug: k.jug ?? 0, flow: 1 });
      if (aim) at = { ...aim, jug: k.jug ?? 0 };
    }
    if (i !== lastPour) sim.update(DT, { aim: null, etch: false, jug: 0, flow: 1 });
  });
  return { x: sim.jug.x, y: sim.jug.y, jug: at.jug };
}

/** The order card: the target latte and the regular who ordered it. */
function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, def: LevelDef, cupColour: string): void {
  const h = w * 0.58;
  const reg = CAFES[def.cafe].regulars[def.regular];
  g.save();
  g.translate(x + w / 2, y + h / 2);
  g.rotate(-0.04);
  g.translate(-w / 2, -h / 2);
  g.shadowColor = "rgba(60,30,10,0.35)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fff8ee";
  g.beginPath();
  g.roundRect(0, 0, w, h, w * 0.07);
  g.fill();
  g.shadowColor = "transparent";
  drawLatte(g, def, h * 0.5, h * 0.5, h * 0.36, cupColour);
  drawFace(g, reg.look, w * 0.74, h * 0.4, h * 0.24);
  g.fillStyle = "#4a2e1f";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `800 ${Math.round(h * 0.13)}px "Baloo 2", sans-serif`;
  g.fillText(reg.name, w * 0.74, h * 0.76);
  g.font = `600 ${Math.round(h * 0.09)}px "Baloo 2", sans-serif`;
  g.fillStyle = "#8a6a55";
  g.fillText(EN[`design_${def.design}`], w * 0.74, h * 0.9);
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
  g.strokeStyle = "#5a3220";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0, "#fffaf0");
  grad.addColorStop(1, "#f3d6b0");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new LatteView(glCanvas);
  view.renderer.setPixelRatio(1);
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    const icon = shot.name.startsWith("icon");
    const def = level(shot);
    const cafe = CAFES[def.cafe];
    const cupSkin = (COSMETICS.find((c) => c.id === shot.cupSkin) ?? cosmetic(DEFAULT_EQUIPPED.cup)).cup!;
    const aspect = shot.w / shot.h;
    const wide = aspect >= 1.2;
    const tall = aspect <= 0.83;
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.applyStyle({ counter: [cafe.counter[0], cafe.counter[1], cafe.surface], cup: cupSkin, jug: cosmetic(DEFAULT_EQUIPPED.jug).jug!, light: cosmetic(DEFAULT_EQUIPPED.light).light! });
    // Room for the title and the order card: on the left in landscape, above and below in portrait.
    view.zoom = icon ? 1.45 : 1;
    view.framePad = icon
      ? { left: 0, right: 0, top: 0, bottom: 0 }
      : wide
        ? { left: 120 * (aspect > 1.6 ? 1.35 : 1.1), right: 4, top: 4, bottom: 4 }
        : tall && shot.title
          ? { left: 4, right: 4, top: 50, bottom: 80 }
          : tall
            ? { left: 4, right: 4, top: 10, bottom: 80 }
            : { left: 0, right: 0, top: shot.title ? 36 : 0, bottom: 0 };
    view.resize(shot.w, shot.h);
    view.setSafeArea(0, 0);
    const sim = new PourSim({ r: def.r, rim: def.rim, capacity: 999, drift: 0, seed: 99 });
    view.build(def, sim);
    const at = pourAlmost(def, sim);
    view.setJug({ x: at.x, y: at.y }, true, 0, false, at.jug);
    view.stir(3);
    for (let k = 0; k < 20; k++) view.render(1 / 60);
    g.drawImage(view.renderer.domElement, 0, 0, shot.w, shot.h);
    if (!icon && (wide || tall)) {
      const cw = wide ? shot.w * 0.3 : shot.w * 0.62;
      const cx = wide ? shot.w * (aspect > 1.6 ? 0.07 : 0.05) : (shot.w - cw) / 2;
      const cy = wide ? shot.h * (shot.title ? 0.46 : 0.32) : shot.h - cw * 0.58 - shot.h * 0.04;
      drawCard(g, cx, cy, cw, def, cupSkin[0]);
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
