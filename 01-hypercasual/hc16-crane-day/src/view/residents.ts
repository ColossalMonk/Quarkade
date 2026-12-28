// The people and animals who move in (DESIGN.md §6), one per building: head and shoulders from a small
// kit of hair, hats and faces. Drawn y down, head about 1 unit across, centred on (0, 0).

import { INK, box, el, path, poly, ring } from "./kit.ts";
import type { G } from "./kit.ts";

interface Look {
  /** Key of the resident's name string: res_<id>. */
  id: string;
  skin: string;
  top: string;
  hair?: string;
  style?: "short" | "long" | "bun" | "curly" | "beard";
  hat?: "sailor" | "chef" | "cap" | "bell" | "scarf" | "wrap" | "star" | "towel" | "hard" | "keeper" | "beanie" | "goggles" | "explorer" | "bubble" | "top" | "phones" | "flower" | "captain";
  hatCol?: string;
  animal?: "octopus" | "camel" | "cat" | "penguin" | "husky" | "sloth" | "frog" | "bear" | "ginger" | "mouse" | "alien" | "robot";
}

export const RESIDENTS: Record<string, Look> = {
  boatshed: { id: "sailor", skin: "#f2b48c", top: "#2b5fb8", hair: "#ffffff", style: "beard", hat: "sailor", hatCol: "#ffffff" },
  cafe: { id: "baker", skin: "#8d5a3b", top: "#ffffff", hair: "#2b1a14", style: "bun", hat: "chef", hatCol: "#ffffff" },
  fishmarket: { id: "cat", skin: "#ff9d3c", top: "#2fb8c4", animal: "cat" },
  clocktower: { id: "clockmaker", skin: "#f6caa4", top: "#7a3fd0", hair: "#b8bccc", style: "curly" },
  hotel: { id: "bellhop", skin: "#c98a5c", top: "#e8384f", hair: "#3a2418", style: "short", hat: "bell", hatCol: "#e8384f" },
  sailloft: { id: "sailmaker", skin: "#f2b48c", top: "#ffc93c", hair: "#e8553f", style: "long" },
  aquarium: { id: "octopus", skin: "#b36bff", top: "#b36bff", animal: "octopus" },
  lighthouse: { id: "keeper", skin: "#a96e48", top: "#ffd21f", hair: "#4a3324", style: "beard", hat: "keeper", hatCol: "#ffd21f" },
  bazaar: { id: "tailor", skin: "#8d5a3b", top: "#d6336c", hair: "#1f1512", style: "long", hat: "scarf", hatCol: "#22a6b3" },
  datestore: { id: "grocer", skin: "#c98a5c", top: "#3cc13b", hair: "#1f1512", style: "beard" },
  tilehouse: { id: "tilepainter", skin: "#f2b48c", top: "#22a6b3", hair: "#5a3320", style: "bun" },
  caravaninn: { id: "camel", skin: "#f0aa4b", top: "#8e44ad", animal: "camel" },
  bathhouse: { id: "bather", skin: "#6d4430", top: "#ffffff", hair: "#1f1512", style: "short", hat: "towel", hatCol: "#ff9ecb" },
  watertower: { id: "plumber", skin: "#f6caa4", top: "#ff8a2a", hair: "#a5522a", style: "short", hat: "hard", hatCol: "#ffd21f" },
  windtower: { id: "kiteflyer", skin: "#a96e48", top: "#4f7cff", hair: "#1f1512", style: "curly" },
  observatory: { id: "stargazer", skin: "#8d5a3b", top: "#3b2f9c", hair: "#e6e2ff", style: "long", hat: "star", hatCol: "#3b2f9c" },
  skilodge: { id: "skier", skin: "#f2b48c", top: "#ff4d5e", hair: "#8a4b2a", style: "long", hat: "goggles", hatCol: "#35a8ff" },
  bakery: { id: "snowbaker", skin: "#f6caa4", top: "#ffffff", hair: "#e8e2d6", style: "beard", hat: "chef", hatCol: "#ffffff" },
  toboggan: { id: "sledder", skin: "#8d5a3b", top: "#35a8ff", hair: "#1f1512", style: "curly", hat: "beanie", hatCol: "#ffd21f" },
  sauna: { id: "saunakeeper", skin: "#f2a08c", top: "#ffffff", hair: "#ffd98a", style: "bun", hat: "towel", hatCol: "#8fd3ff" },
  cablecar: { id: "cabledriver", skin: "#c98a5c", top: "#2b3f8c", hair: "#3a2418", style: "short", hat: "captain", hatCol: "#2b3f8c" },
  toyshop: { id: "toymaker", skin: "#a96e48", top: "#3cc13b", hair: "#ffffff", style: "curly" },
  igloo: { id: "penguin", skin: "#2b3a77", top: "#2b3a77", animal: "penguin" },
  postoffice: { id: "husky", skin: "#7d93b8", top: "#3b7de8", animal: "husky", hat: "captain", hatCol: "#3b7de8" },
  treehouse: { id: "explorer", skin: "#c98a5c", top: "#d9a35a", hair: "#3a2418", style: "long", hat: "explorer", hatCol: "#f2d9a0" },
  orchid: { id: "botanist", skin: "#6d4430", top: "#3fbf4a", hair: "#1f1512", style: "bun", hat: "flower", hatCol: "#ff5ab0" },
  ropeinn: { id: "sloth", skin: "#b08a64", top: "#b08a64", animal: "sloth" },
  drumhall: { id: "drummer", skin: "#8d5a3b", top: "#ff5a3c", hair: "#1f1512", style: "curly", hat: "phones", hatCol: "#ffd34d" },
  fruitbar: { id: "juicer", skin: "#f2b48c", top: "#ff5a7a", hair: "#ff8a2a", style: "bun" },
  frogspa: { id: "frog", skin: "#5fd04a", top: "#5fd04a", animal: "frog" },
  ziptower: { id: "zipguide", skin: "#a96e48", top: "#7d5fff", hair: "#1f1512", style: "short", hat: "hard", hatCol: "#ff4d5e" },
  riverschool: { id: "teacher", skin: "#f6caa4", top: "#2f8fe8", hair: "#8d93a8", style: "beard" },
  gingerbread: { id: "gingerkid", skin: "#c9803a", top: "#c9803a", animal: "ginger" },
  jellytower: { id: "gummybear", skin: "#ffb52e", top: "#ffb52e", animal: "bear" },
  doughnut: { id: "doughnutchef", skin: "#8d5a3b", top: "#ff6fae", hair: "#1f1512", style: "short", hat: "chef", hatCol: "#ffe0ef" },
  lollymill: { id: "lollymaker", skin: "#f2b48c", top: "#7be6f2", hair: "#ff4d8d", style: "curly" },
  cakehall: { id: "cakemaker", skin: "#c98a5c", top: "#8a5fe8", hair: "#3a2418", style: "bun", hat: "flower", hatCol: "#ffd21f" },
  cocoa: { id: "chocolatier", skin: "#f6caa4", top: "#8a4b2a", hair: "#3a2418", style: "beard", hat: "top", hatCol: "#5a2a18" },
  macaron: { id: "mouse", skin: "#b9bfd6", top: "#ff9ecb", animal: "mouse" },
  icecream: { id: "icecreamer", skin: "#6d4430", top: "#ffffff", hair: "#1f1512", style: "long", hat: "sailor", hatCol: "#ffd3e6" },
  moondome: { id: "astronaut", skin: "#a96e48", top: "#ffffff", hair: "#1f1512", style: "short", hat: "bubble", hatCol: "#ffffff" },
  rocketgarage: { id: "mechanic", skin: "#f2b48c", top: "#ff7a1a", hair: "#e8553f", style: "long", hat: "goggles", hatCol: "#ffd21f" },
  greenhouse: { id: "moongardener", skin: "#8d5a3b", top: "#5fe08a", hair: "#e6e2ff", style: "curly", hat: "bubble", hatCol: "#c8ffe0" },
  cratercafe: { id: "alien", skin: "#7be04a", top: "#8a5fe8", animal: "alien" },
  radar: { id: "radarop", skin: "#f6caa4", top: "#35c8d8", hair: "#2b3a77", style: "short", hat: "phones", hatCol: "#ff4d8d" },
  robotschool: { id: "robot", skin: "#dfe6fb", top: "#b9c7e6", animal: "robot" },
  starhotel: { id: "captain", skin: "#c98a5c", top: "#3b2f9c", hair: "#ffffff", style: "beard", hat: "captain", hatCol: "#3b2f9c" },
  cinema: { id: "projectionist", skin: "#6d4430", top: "#ff4d8d", hair: "#1f1512", style: "curly", hat: "bell", hatCol: "#8a5fe8" },
};

export const residentOf = (building: string): string => RESIDENTS[building]?.id ?? "sailor";

function drawAnimal(g: G, l: Look): void {
  const c = l.skin;
  if (l.animal === "octopus") {
    for (const x of [-0.42, -0.14, 0.14, 0.42]) el(g, x, 0.55, 0.13, 0.28, c);
    el(g, 0, -0.02, 0.52, 0.55, c);
    for (const [x, y] of [[-0.28, -0.34], [0.3, -0.28], [0.05, -0.42]]) el(g, x, y, 0.07, 0.06, "#8a45d8");
  } else if (l.animal === "camel") {
    box(g, -0.16, 0.2, 0.32, 0.6, 0.1, "#d99036");
    for (const s of [-1, 1]) el(g, s * 0.42, -0.36, 0.11, 0.16, "#d99036");
    el(g, 0, -0.1, 0.42, 0.46, c);
    el(g, 0, 0.24, 0.34, 0.24, "#ffd08a");
    for (const s of [-1, 1]) el(g, s * 0.11, 0.18, 0.035, 0.045, "#8a5518");
    path(g, "M-0.3 -0.45 Q0 -0.78 0.3 -0.45 Q0 -0.55 -0.3 -0.45", "#a8641c");
  } else if (l.animal === "penguin") {
    box(g, -0.5, -0.5, 1, 1.5, 0.45, c);
    for (const s of [-1, 1]) el(g, s * 0.18, 0.02, 0.24, 0.27, "#ffffff");
    box(g, -0.3, 0.3, 0.6, 0.7, 0.2, "#ffffff");
    poly(g, [-0.11, 0.1, 0.11, 0.1, 0, 0.25], "#ff9a2a");
    box(g, -0.5, 0.36, 1, 0.16, 0.07, "#ff4d5e");
  } else if (l.animal === "husky") {
    el(g, 0, 0.7, 0.42, 0.34, l.top);
    for (const s of [-1, 1]) poly(g, [s * 0.44, -0.72, s * 0.5, -0.08, s * 0.08, -0.36], c);
    el(g, 0, 0, 0.5, 0.47, c);
    path(g, "M0 -0.2 Q-0.44 -0.3 -0.42 0.1 Q-0.3 0.48 0 0.48 Q0.3 0.48 0.42 0.1 Q0.44 -0.3 0 -0.2", "#ffffff");
    el(g, 0, 0.14, 0.09, 0.065, INK);
    path(g, "M0 0.2 L0 0.28", null, INK, 0.035);
  } else if (l.animal === "sloth") {
    el(g, 0, 0.75, 0.46, 0.36, c);
    el(g, 0, 0, 0.5, 0.47, c);
    el(g, 0, 0.05, 0.4, 0.35, "#f2ddbd");
    for (const s of [-1, 1]) el(g, s * 0.22, 0.02, 0.17, 0.1, "#7a5838", s * 0.5);
    el(g, 0, 0.16, 0.09, 0.06, INK);
  } else if (l.animal === "frog") {
    el(g, 0, 0.75, 0.48, 0.36, c);
    for (const s of [-1, 1]) el(g, s * 0.26, -0.36, 0.2, 0.2, c), el(g, s * 0.26, -0.36, 0.13, 0.13, "#ffffff"), el(g, s * 0.25, -0.35, 0.065, 0.08, INK);
    el(g, 0, 0.05, 0.56, 0.42, c);
    path(g, "M-0.34 0.12 Q0 0.4 0.34 0.12", null, "#1f7a2a", 0.05);
    box(g, -0.15, -0.5, 0.3, 0.14, 0.05, "#ffffff");
  } else if (l.animal === "bear" || l.animal === "mouse") {
    const r = l.animal === "mouse" ? 0.27 : 0.17;
    el(g, 0, 0.75, 0.44, 0.34, l.top);
    for (const s of [-1, 1]) el(g, s * 0.38, -0.4, r, r, c), el(g, s * 0.38, -0.4, r * 0.55, r * 0.55, l.animal === "mouse" ? "#ffb3cc" : "#ffd98a");
    el(g, 0, 0, 0.48, 0.45, c);
    el(g, 0, 0.17, 0.2, 0.15, l.animal === "mouse" ? "#e6e9f5" : "#ffd98a");
    el(g, 0, 0.1, 0.07, 0.05, l.animal === "mouse" ? "#ff6f91" : "#a85f00");
  } else if (l.animal === "ginger") {
    box(g, -0.42, 0.4, 0.84, 0.6, 0.2, c);
    el(g, 0, 0, 0.48, 0.47, c);
    path(g, "M-0.36 -0.26 Q-0.24 -0.4 -0.12 -0.32 Q0 -0.46 0.12 -0.32 Q0.24 -0.4 0.36 -0.26", null, "#ffffff", 0.07);
    for (const y of [0.58, 0.78]) el(g, 0, y, 0.06, 0.06, "#ff4d5e");
    path(g, "M-0.18 0.14 Q0 0.32 0.18 0.14", null, "#ffffff", 0.05);
  } else if (l.animal === "alien") {
    el(g, 0, 0.75, 0.36, 0.34, l.top);
    for (const s of [-1, 1]) path(g, `M${s * 0.18} -0.4 L${s * 0.3} -0.72`, null, c, 0.05), el(g, s * 0.3, -0.75, 0.08, 0.08, "#ffe45c");
    path(g, "M-0.52 -0.12 Q-0.5 -0.52 0 -0.52 Q0.5 -0.52 0.52 -0.12 Q0.42 0.42 0 0.46 Q-0.42 0.42 -0.52 -0.12", c);
    for (const s of [-1, 1]) el(g, s * 0.2, -0.03, 0.15, 0.18, "#ffffff");
    path(g, "M-0.12 0.24 Q0 0.34 0.12 0.24", null, "#2f7a1a", 0.04);
  } else if (l.animal === "robot") {
    box(g, -0.4, 0.48, 0.8, 0.5, 0.1, l.top);
    box(g, -0.03, -0.72, 0.06, 0.26, 0, "#8b93b8");
    el(g, 0, -0.74, 0.09, 0.09, "#ff4d5e");
    box(g, -0.5, -0.5, 1, 0.94, 0.2, c);
    box(g, -0.38, -0.26, 0.76, 0.42, 0.14, "#8dfbe4");
    for (const s of [-1, 1]) box(g, s * 0.52 - 0.06, -0.16, 0.12, 0.28, 0.04, "#ff7a1a");
    box(g, -0.18, 0.25, 0.36, 0.06, 0.03, "#5a6aa0");
  } else {
    el(g, 0, 0.66, 0.4, 0.3, l.top);
    for (const s of [-1, 1]) poly(g, [s * 0.46, -0.62, s * 0.5, -0.05, s * 0.1, -0.38], c);
    el(g, 0, 0, 0.5, 0.46, c);
    el(g, 0, 0.18, 0.24, 0.18, "#ffe2bd");
    poly(g, [-0.06, 0.08, 0.06, 0.08, 0, 0.15], "#e0567a");
    for (const s of [-1, 1]) for (const y of [0.12, 0.22]) path(g, `M${s * 0.24} ${y} L${s * 0.58} ${y - 0.02}`, null, "#c96f2b", 0.03);
  }
}

function drawHat(g: G, kind: string, c: string): void {
  switch (kind) {
    case "sailor":
      box(g, -0.4, -0.72, 0.8, 0.26, 0.12, c);
      box(g, -0.46, -0.5, 0.92, 0.14, 0.05, "#2b5fb8");
      break;
    case "chef":
      for (const [x, y, r] of [[-0.24, -0.76, 0.21], [0.24, -0.76, 0.21], [0, -0.86, 0.25]]) el(g, x, y, r, r, c);
      box(g, -0.36, -0.72, 0.72, 0.3, 0.05, c);
      box(g, -0.36, -0.5, 0.72, 0.08, 0.02, "#d8e2f0");
      break;
    case "bell":
      box(g, -0.32, -0.74, 0.64, 0.32, 0.06, c);
      box(g, -0.32, -0.52, 0.64, 0.08, 0, "#ffd34d");
      break;
    case "scarf":
      path(g, "M-0.5 -0.05 Q-0.56 -0.62 0 -0.64 Q0.56 -0.62 0.5 -0.05 Q0.4 -0.42 0 -0.42 Q-0.4 -0.42 -0.5 -0.05", c);
      for (const x of [-0.25, 0, 0.25]) el(g, x, -0.52, 0.04, 0.04, "#ffe08a");
      break;
    case "towel":
      el(g, 0, -0.52, 0.46, 0.22, c);
      el(g, 0.1, -0.74, 0.22, 0.17, c);
      path(g, "M-0.36 -0.5 Q0 -0.36 0.4 -0.54", null, "#ffffff", 0.05);
      break;
    case "hard":
      path(g, "M-0.44 -0.38 Q-0.42 -0.84 0 -0.84 Q0.42 -0.84 0.44 -0.38 Z", c);
      box(g, -0.54, -0.44, 1.08, 0.1, 0.05, "#f0b400");
      break;
    case "star":
      poly(g, [-0.42, -0.4, 0.42, -0.4, 0.06, -1.1], c);
      for (const [x, y] of [[-0.12, -0.55], [0.12, -0.68]]) el(g, x, y, 0.05, 0.05, "#ffe08a");
      break;
    case "beanie":
      path(g, "M-0.44 -0.3 Q-0.44 -0.78 0 -0.78 Q0.44 -0.78 0.44 -0.3 Z", c);
      box(g, -0.48, -0.42, 0.96, 0.16, 0.07, "#ffffff");
      el(g, 0, -0.82, 0.13, 0.13, "#ffffff");
      break;
    case "goggles":
      box(g, -0.46, -0.42, 0.92, 0.1, 0.03, "#22304f");
      box(g, -0.34, -0.5, 0.68, 0.25, 0.11, c);
      box(g, -0.26, -0.45, 0.24, 0.07, 0.03, "rgba(255,255,255,0.7)");
      break;
    case "explorer":
      path(g, "M-0.36 -0.36 Q-0.36 -0.8 0 -0.8 Q0.36 -0.8 0.36 -0.36 Z", c);
      el(g, 0, -0.36, 0.62, 0.1, c);
      box(g, -0.36, -0.48, 0.72, 0.09, 0, "#a5622c");
      break;
    case "top":
      box(g, -0.3, -0.94, 0.6, 0.56, 0.05, c);
      box(g, -0.5, -0.44, 1, 0.1, 0.05, c);
      box(g, -0.3, -0.56, 0.6, 0.1, 0, "#ff4d5e");
      break;
    case "phones":
      ring(g, 0, -0.04, 0.48, c, 0.09, Math.PI * 1.02, Math.PI * 1.98);
      for (const s of [-1, 1]) box(g, s * 0.47 - 0.09, -0.16, 0.18, 0.32, 0.07, c);
      break;
    case "flower":
      for (let k = 0; k < 5; k++) el(g, 0.28 + Math.cos(k * 1.257) * 0.13, -0.42 + Math.sin(k * 1.257) * 0.13, 0.1, 0.1, c);
      el(g, 0.28, -0.42, 0.08, 0.08, "#fff3b0");
      break;
    case "captain":
      path(g, "M-0.4 -0.44 Q-0.56 -0.76 0 -0.78 Q0.56 -0.76 0.4 -0.44 Z", c);
      box(g, -0.4, -0.5, 0.8, 0.1, 0, "#ffd34d");
      box(g, -0.34, -0.42, 0.68, 0.09, 0.04, "#22304f");
      break;
    case "bubble":
      box(g, -0.4, 0.38, 0.8, 0.16, 0.06, "#c8cfec");
      el(g, 0, -0.06, 0.6, 0.58, "rgba(200,235,255,0.35)");
      ring(g, 0, -0.06, 0.58, c, 0.06);
      path(g, "M-0.4 -0.28 Q-0.3 -0.48 -0.1 -0.52", null, "rgba(255,255,255,0.9)", 0.06);
      break;
    case "keeper":
      path(g, "M-0.42 -0.4 Q-0.36 -0.82 0 -0.82 Q0.36 -0.82 0.42 -0.4 Z", c);
      box(g, -0.6, -0.46, 1.2, 0.12, 0.06, "#e0ad00");
      break;
  }
}

/** `wave` 0-1 raises an arm; `party` adds a party hat and confetti-bright collar. */
export function drawResident(g: G, building: string, x: number, y: number, s: number, o: { time?: number; wave?: boolean; party?: boolean } = {}): void {
  const l = RESIDENTS[building];
  if (!l) return;
  const time = o.time ?? 0;
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  if (o.wave) {
    const a = -0.5 + Math.sin(time * 9) * 0.35;
    g.save();
    g.translate(0.5, 0.62);
    g.rotate(a);
    box(g, 0, -0.1, 0.55, 0.2, 0.1, l.top);
    el(g, 0.6, 0, 0.14, 0.14, l.skin);
    g.restore();
  }
  g.save();
  g.rotate(Math.sin(time * 2) * 0.05);
  if (l.animal) drawAnimal(g, l);
  else {
    if (l.style === "long") box(g, -0.52, -0.42, 1.04, 1, 0.3, l.hair!);
    if (l.style === "bun") el(g, 0, -0.62, 0.22, 0.22, l.hair!);
    if (l.style === "curly") for (let k = 0; k < 7; k++) el(g, Math.cos(Math.PI + (k * Math.PI) / 6) * 0.42, -0.12 + Math.sin(Math.PI + (k * Math.PI) / 6) * 0.42, 0.21, 0.21, l.hair!);
    box(g, -0.55, 0.42, 1.1, 0.55, 0.22, l.top);
    if (l.style === "beard") el(g, 0, 0.22, 0.45, 0.42, l.hair!);
    el(g, 0, 0, 0.43, 0.44, l.skin);
    if (l.style === "beard") path(g, "M-0.43 0.02 Q-0.36 0.62 0 0.62 Q0.36 0.62 0.43 0.02 Q0.24 0.26 0 0.24 Q-0.24 0.26 -0.43 0.02", l.hair!);
    if (l.style !== "beard") path(g, "M-0.44 -0.04 Q-0.46 -0.5 0 -0.5 Q0.46 -0.5 0.44 -0.04 Q0.3 -0.28 0 -0.27 Q-0.3 -0.28 -0.44 -0.04", l.hair!);
  }
  if (l.hat && !o.party) drawHat(g, l.hat, l.hatCol!);
  if (o.party) {
    poly(g, [-0.3, -0.42, 0.3, -0.42, 0, -1.12], "#ff4d8d");
    for (const [px, py] of [[-0.08, -0.55], [0.1, -0.62], [0, -0.82]]) el(g, px, py, 0.05, 0.05, "#fff");
    el(g, 0, -1.12, 0.11, 0.11, "#ffd21f");
  }
  const blink = (time * 0.4) % 1 > 0.95;
  for (const e of l.animal === "frog" ? [] : [-1, 1]) {
    el(g, e * 0.17, -0.02, 0.06, blink ? 0.012 : 0.075, INK);
    if (!blink) el(g, e * 0.17 - 0.02, -0.05, 0.022, 0.022, "#fff");
    el(g, e * 0.27, 0.13, 0.075, 0.05, "rgba(255,90,110,0.4)");
  }
  if (!l.animal || l.animal === "octopus") ring(g, 0, 0.1, 0.11, l.style === "beard" ? "#c65a5a" : INK, 0.035, 0.15 * Math.PI, 0.85 * Math.PI);
  g.restore();
  g.restore();
}
