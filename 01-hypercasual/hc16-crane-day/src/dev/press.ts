// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc16-crane-day/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot is the design's thumbnail: a silly, crooked tower with a cow on it and one more load
// swinging in from the crane. Wide shots add finished buildings with their residents.

import { CraneView } from "../view/crane.ts";
import { drawBuilding } from "../view/city.ts";
import { parseLoad } from "../logic/generator.ts";
import { Tower, sweetSpot } from "../logic/tower.ts";
import type { Load } from "../logic/tower.ts";
import { READY } from "../logic/districts.ts";
import { cosmetic } from "../data/cosmetics.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  /** District, loads already up, the one on the hook, crane and buildings; default = Harbour. */
  scene?: "candy" | "moon" | "snowtown";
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
  { name: "screenshot-candy-1080x1920", w: 1080, h: 1920, title: false, scene: "candy" },
  { name: "screenshot-moon-1080x1920", w: 1080, h: 1920, title: false, scene: "moon" },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Crane Day";

const SCENES = {
  harbour: { up: ["tank", "-bed", "sofa", "cow"], hang: "piano", x: -0.75, crane: "crane_classic", homes: ["cafe", "aquarium", "hotel"] },
  candy: { up: ["cake", "-wafer", "doughnutload", "jelly"], hang: "gummy", x: 0.6, crane: "crane_pink", homes: [] },
  moon: { up: ["oxygen", "-rover", "cheese", "robodog"], hang: "dish", x: -0.6, crane: "crane_robot", homes: [] },
  snowtown: { up: ["stove", "sled", "snowman"], hang: "penguinload", x: 0.6, crane: "crane_snowtown", homes: [] },
};

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
}

function drawTitle(g: CanvasRenderingContext2D, tx: number, ty: number, maxW: number, start: number, lines: string[]): void {
  let size = start;
  const widest = () => Math.max(...lines.map((l) => g.measureText(l).width));
  g.font = `800 ${size}px "Baloo 2", sans-serif`;
  while (widest() > maxW && size > 10) g.font = `800 ${(size -= 2)}px "Baloo 2", sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  lines.forEach((l, i) => {
    const y = ty + (i - (lines.length - 1) / 2) * size * 0.95;
    g.lineWidth = size * 0.22;
    g.strokeStyle = "#1e2f63";
    g.strokeText(l, tx, y);
    const grad = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    grad.addColorStop(0.25, "#ffffff");
    grad.addColorStop(0.85, "#ffd34d");
    g.fillStyle = grad;
    g.fillText(l, tx, y);
  });
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const saved: string[] = [];
  for (const shot of SHOTS) {
    const key = shot.scene ?? "harbour", sc = SCENES[key], district = READY.findIndex((d) => d.id === key);
    const icon = shot.name.startsWith("icon"), wide = shot.w / shot.h >= 1.2, square = shot.w === shot.h;
    // Draw in a phone-sized space and scale up, so clouds and strokes keep their proportions.
    const k = Math.min(shot.w, shot.h) / (icon ? 420 : wide ? 540 : 480), W = shot.w / k, H = shot.h / k;
    const up = icon ? ["sofa", "cow"] : wide || square ? sc.up.slice(1) : sc.up;
    const canvas = document.createElement("canvas"), view = new CraneView(canvas), g = canvas.getContext("2d")!;
    const tower = new Tower(2.5), loads = new Map<number, Load>();
    up.forEach((id, i) => {
      const load = parseLoad(id), at = sweetSpot(tower, i, load).x + (i % 2 ? 0.16 : -0.14) * (i ? 1 : 0);
      loads.set(i, load);
      tower.drop(i, load, at, tower.top() + 0.3, -3);
      for (let f = 0; f < 600 && tower.busy; f++) tower.step();
    });
    const gap = icon ? 0.45 : 0.85, arm = tower.top() + gap + 2.35;
    const room = H * (icon ? 0.94 : wide ? 0.88 : square ? 0.68 : shot.title ? 0.66 : 0.8);
    const u = Math.min(room / (arm + 1.4), icon ? 200 : wide ? 90 : W / 6.4);
    const cx = icon ? W * 0.47 : wide ? W * 0.68 : W * 0.46;
    view.applyStyle({ crane: cosmetic(sc.crane).colours, craneFace: cosmetic(sc.crane).face, hook: "#ff4d5e", sky: [] });
    view.scene = { tower, loads, hang: parseLoad(sc.hang), x: icon ? -0.35 : sc.x, queue: [], wind: 0, laser: null, balance: 0, district, building: READY[district].items[0].id, slow: false, ropes: false };
    view.art = { cx, u, arm };
    view.resize(W, H, k);
    view.setSafeArea(H * 0.05, H * (icon ? 0.02 : 0.07));
    view.reset();
    view.time = 7;
    view.render(1 / 60);
    g.setTransform(k, 0, 0, k, 0, 0);
    const ground = view.px(0, -0.35)[1];
    if (wide) sc.homes.forEach((b, i) => drawBuilding(g, b, W * (0.075 + i * 0.135), ground + H * 0.03, H * 0.17, { time: 1, resident: true, wave: true }));
    if (shot.title) {
      if (wide) drawTitle(g, W * 0.215, H * 0.27, W * 0.36, H * 0.25, TITLE.split(" "));
      else drawTitle(g, W / 2, H * (square ? 0.13 : 0.11), W * 0.9, W * 0.22, [TITLE]);
    }
    await save(shot.name, canvas);
    saved.push(shot.name);
  }
  return saved;
}
