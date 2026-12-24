// Dev-only press mode (?press=1): renders store art and portal thumbnails to PNG files in
// hc15-thaw-out/press/ through the dev server's /__save endpoint. Never part of a production build.
//
// Every shot is the design's thumbnail: a glassy block with an animal inside, white cracks racing out
// from the ice pick, and a big chunk already flying off. Animals that are free stand beside the title.

import { IceView } from "../view/ice.ts";
import { drawItem } from "../view/items.ts";
import { HALF_H, generateLevel, iceOf } from "../logic/generator.ts";
import { READY } from "../logic/halls.ts";
import { cosmetic } from "../data/cosmetics.ts";

interface Shot {
  name: string;
  w: number;
  h: number;
  title: boolean;
  /** Item id, level whose block to use, and how many strikes are already in. */
  item?: string;
  level?: number;
  strikes?: number;
  ice?: string;
  bench?: string;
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
  { name: "screenshot-octopus-1080x1920", w: 1080, h: 1920, title: false, item: "octopus", level: 74, ice: "ice_mint", bench: "bench_morning" },
  { name: "screenshot-crown-1080x1920", w: 1080, h: 1920, title: false, item: "crown", level: 53, ice: "ice_rose", bench: "bench_sunset" },
];

/** The game title on the art. Change it here if the game is renamed. */
const TITLE = "Thaw Out";
const FRIENDS = ["fox", "puppy", "seal"];

async function save(name: string, canvas: HTMLCanvasElement): Promise<void> {
  const base64 = canvas.toDataURL("image/png").split(",")[1];
  const res = await fetch(`/__save?path=press/${name}.png`, { method: "POST", body: JSON.stringify({ base64 }) });
  console.log(await res.text());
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
  g.lineWidth = size * 0.2;
  g.strokeStyle = "#1a2f86";
  g.strokeText(TITLE, tx, ty);
  const grad = g.createLinearGradient(0, ty - size / 2, 0, ty + size / 2);
  grad.addColorStop(0.25, "#ffffff");
  grad.addColorStop(0.8, "#8fdcff");
  g.fillStyle = grad;
  g.fillText(TITLE, tx, ty);
  g.textAlign = "left";
}

export async function runPress(): Promise<string[]> {
  await document.fonts.load('800 120px "Baloo 2"');
  const canvas = document.createElement("canvas");
  const view = new IceView(canvas);
  const g = canvas.getContext("2d")!;
  const saved: string[] = [];
  for (const shot of SHOTS) {
    const { w, h } = shot;
    const id = shot.item ?? "penguin";
    const hall = READY.findIndex((x) => x.items.some((i) => i.id === id));
    const base = generateLevel(shot.level ?? 33, { hall, item: READY[hall].items.findIndex((i) => i.id === id) });
    // A bigger item than in play, so it reads at thumbnail size.
    const icon = shot.name.startsWith("icon");
    const wide = w / h >= 1.2, square = w === h;
    view.applyStyle({ ice: cosmetic(shot.ice ?? "ice_glacier").colours, bench: cosmetic(shot.bench ?? "bench_dusk").colours, pick: ["#e6edf5", "#ff5a6e"] });
    view.resize(w, h, 1);
    const def = { ...base, tag: "custom" as const };
    const ice = iceOf(def);
    view.build(def, ice);
    if (icon) view.place(w * 0.5, h * 0.52, w * 0.47);
    else if (wide) view.place(w * 0.7, h * 0.5, Math.min(w * 0.25, (h * 0.4) / HALF_H));
    else if (square) view.place(w * 0.5, h * 0.6, w * 0.315);
    else view.place(w * 0.5, h * (shot.title ? 0.52 : 0.47), w * 0.44);
    // Play the plan up to its biggest calve, catch that chunk in the air, then strike again.
    let best = 0, big = -1;
    let s = ice.state;
    const states = [s];
    def.plan.slice(0, -1).forEach((j, k) => {
      const x = ice.strike(j, s);
      s = x.s;
      states.push(s);
      const size = x.r.chunks.reduce((a, c) => a + c.length, 0);
      if (size > best) (best = size), (big = k);
    });
    const at = Math.max(0, big);
    ice.state = states[at];
    view.reset();
    const x = ice.strike(def.plan[at]);
    ice.state = x.s;
    view.drop(x.r.chunks, x.s);
    for (let k = 0; k < 13; k++) view.render(1 / 60);
    const next = ice.strike(def.plan[at + 1]);
    void view.strike(def.plan[at + 1], next.r, next.s);
    for (let k = 0; k < 6; k++) view.render(1 / 60);
    if (wide) {
      const r = h * 0.15;
      FRIENDS.forEach((f, k) => drawItem(g, f, w * (0.09 + k * 0.125), h * (shot.title ? 0.72 : 0.7) - (k === 1 ? h * 0.06 : 0), r, true));
    } else if (!square && shot.title) FRIENDS.forEach((f, k) => drawItem(g, f, w * (0.2 + k * 0.3), h * 0.9, w * 0.13, true));
    if (shot.title) {
      if (wide) drawTitle(g, w * 0.215, h * 0.32, w * 0.37, Math.round(h * 0.24));
      else drawTitle(g, w / 2, h * (square ? 0.12 : 0.11), w * 0.86, Math.round(w * 0.2));
    }
    await save(shot.name, canvas);
    saved.push(shot.name);
    view.drain();
  }
  return saved;
}
