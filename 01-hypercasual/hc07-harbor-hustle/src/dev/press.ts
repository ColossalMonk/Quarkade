// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc07-harbor-hustle/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot shows the same staged moment: a busy harbour part-way through its plan, with ferries
// docked and filling up at the berths, passengers queuing on the quay and one ferry casting off
// up the channel, plus the island town card and the title.

import { HarborView } from "../view/harbor.ts";
import type { Board, GameEvent, LevelDef } from "../logic/rules.ts";
import { applyMove, cloneBoard, freeBerths, newBoard } from "../logic/rules.ts";
import { generateLevel } from "../logic/generator.ts";
import { ISLANDS } from "../data/islands.ts";
import { EN } from "../data/strings.ts";
import { drawTown } from "../view/draw.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  island?: number;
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
  { name: "screenshot-festival-1080x1920", w: 1080, h: 1920, title: false, island: 4 },
  { name: "screenshot-sunset-1080x1920", w: 1080, h: 1920, title: false, island: 5 },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Harbor Hustle";

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

/** A harbour with 4–5 piers and plenty of ferries. */
function pickLevel(): LevelDef {
  for (let n = 150; n < 400; n++) {
    const def = generateLevel(n, { candidates: 2 }).def;
    const ferries = def.piers.reduce((a, p) => a + p.f.length, 0);
    if (def.piers.length >= 4 && def.piers.length <= 5 && ferries >= 16) return def;
  }
  return generateLevel(150).def;
}

/** Play the plan until two or more ferries are docked with passengers aboard and a berth is free. */
function stage(def: LevelDef): { before: Board; after: Board; events: GameEvent[] } {
  const b = newBoard(def);
  for (let i = 0; i < def.sol.length - 1; i++) {
    const docked = b.berth.filter(Boolean).length;
    if (i >= 3 && docked >= 2 && freeBerths(b) >= 1 && b.berth.some((d) => d && d.filled > 0)) {
      const after = cloneBoard(b);
      const events: GameEvent[] = [];
      applyMove(after, def.sol[i], events);
      if (events[0]?.t === "cast") return { before: b, after, events };
    }
    applyMove(b, def.sol[i]);
  }
  const after = cloneBoard(b);
  return { before: b, after, events: [] };
}

function drawCard(g: CanvasRenderingContext2D, x: number, y: number, w: number, island: number): void {
  const h = w * 0.62;
  const is = ISLANDS[island];
  g.save();
  g.shadowColor = "rgba(10,30,50,0.35)";
  g.shadowBlur = w * 0.06;
  g.shadowOffsetY = w * 0.02;
  g.fillStyle = "#fdf8ee";
  g.beginPath();
  g.roundRect(x, y, w, h, w * 0.07);
  g.fill();
  g.restore();
  g.fillStyle = "#1f3a52";
  g.textBaseline = "middle";
  g.textAlign = "left";
  g.font = `800 ${Math.round(w * 0.085)}px "Baloo 2", sans-serif`;
  g.fillText(`${is.icon} ${EN[`island_${is.id}`]}`, x + w * 0.07, y + w * 0.1);
  const town = document.createElement("canvas");
  town.width = Math.round(w * 0.86);
  town.height = Math.round(w * 0.36);
  drawTown(town, island, 5, 0.55);
  g.save();
  g.beginPath();
  g.roundRect(x + w * 0.07, y + w * 0.19, w * 0.86, w * 0.36, w * 0.04);
  g.clip();
  g.drawImage(town, x + w * 0.07, y + w * 0.19, w * 0.86, w * 0.36);
  g.restore();
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const glCanvas = document.createElement("canvas");
  glCanvas.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  document.body.append(glCanvas);
  const view = new HarborView(glCanvas);
  view.renderer.setPixelRatio(1);
  const def = pickLevel();
  const st = stage(def);
  const harbourW = def.piers.length * 1.25 + 0.3;
  const saved: string[] = [];

  for (const shot of SHOTS) {
    const comp = document.createElement("canvas");
    comp.width = shot.w;
    comp.height = shot.h;
    const g = comp.getContext("2d")!;
    const aspect = shot.w / shot.h;
    const icon = shot.name.startsWith("icon");
    // The harbour is tall, so square shots use the landscape layout (title and card on the left).
    const wide = aspect >= 0.95 && !icon;
    const tall = aspect <= 0.83;
    const is = ISLANDS[shot.island ?? 0];
    glCanvas.style.width = `${shot.w}px`;
    glCanvas.style.height = `${shot.h}px`;
    view.resize(shot.w, shot.h);
    view.applyStyle({ deep: is.deep, shallow: is.shallow, stone: is.stone, grass: is.grass, wood: is.wood });
    // Room for the title and card: on the left in landscape, above and below in portrait.
    view.framePad = wide
      ? { left: harbourW * 1.05, right: 0.2, top: 0, bottom: 0 }
      : tall && shot.title
        ? { left: 0.3, right: 0.3, top: 2.2, bottom: 4.4 }
        : tall
          ? { left: 0.3, right: 0.3, top: 0.4, bottom: 4.2 }
          : shot.title && !icon
            ? { left: 0, right: 0, top: 2.2, bottom: 0 }
            : { left: 0, right: 0, top: 0, bottom: 0 };
    view.setSafeArea(0, 0);
    view.build(cloneBoard(st.before));
    if (icon) {
      // The icon is a square close-up of the quay, the berths and the top of the piers.
      const size = view as unknown as { W: number; H: number };
      view.framePad = { left: 0, right: 0, top: 0.15, bottom: -Math.max(0, size.H - size.W + 0.65) };
      view.setSafeArea(0, 0);
    }
    for (let k = 0; k < 8; k++) view.render(0.1);
    // The next ferry part-way up the channel towards its berth.
    const playing = view.play(st.events, cloneBoard(st.after));
    for (let k = 0; k < 4; k++) view.render(0.05);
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
      const cx = wide ? shot.w * 0.05 : tall ? (shot.w - cw) / 2 : shot.w * 0.6;
      const cy = wide ? shot.h * (shot.title ? 0.42 : 0.3) : tall ? shot.h - cw * 0.62 - shot.h * 0.035 : shot.h * 0.04;
      if (wide || tall || shot.title) drawCard(g, cx, cy, cw, shot.island ?? 0);
    }

    if (shot.title) {
      const tx = wide ? shot.w * 0.2 : tall ? shot.w / 2 : shot.w * 0.29;
      const ty = wide ? shot.h * 0.24 : shot.h * (tall ? 0.085 : 0.11);
      const maxW = wide ? shot.w * 0.37 : tall ? shot.w * 0.86 : shot.w * 0.52;
      let size = Math.round(Math.min(shot.w, shot.h) * 0.17);
      g.font = `800 ${size}px "Baloo 2", sans-serif`;
      while (g.measureText(TITLE).width > maxW && size > 10) {
        size -= 2;
        g.font = `800 ${size}px "Baloo 2", sans-serif`;
      }
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = size * 0.16;
      g.strokeStyle = "#123a5a";
      g.strokeText(TITLE, tx, ty);
      const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(1, "#ffd36e");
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
