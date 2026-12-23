// The fruits (DESIGN.md §4 Progression): six market stalls × 8 fruits. Each fruit is a lathe shape
// (a radius profile from top to bottom) with a skin look and flesh colour. Profiles are resampled
// evenly by arc length down the side, so the peel grid's rows are evenly spaced on the skin.

export type SkinPattern = "plain" | "speckle" | "dimple" | "stripe" | "scale" | "fuzz" | "net";

export interface Fruit {
  id: string;
  icon: string;
  /** Shape: height / width, how pointed the ends are (1 round, <1 flatter, >1 pointier), bottom bias (+ = wider bottom). */
  aspect: number;
  point: number;
  bias: number;
  /** A dimple at the stalk (apples). */
  dimple: number;
  skin: [string, string];
  flesh: string;
  pattern: SkinPattern;
  gloss: number;
  /** Size class: 1 normal, 1.4 big, 2 giant. */
  size: number;
}

export interface Stall {
  id: string;
  icon: string;
  board: [string, string];
  fruits: Fruit[];
}

const f = (id: string, icon: string, aspect: number, point: number, bias: number, dimple: number, skin: [string, string], flesh: string, pattern: SkinPattern, gloss: number, size = 1): Fruit => ({ id, icon, aspect, point, bias, dimple, skin, flesh, pattern, gloss, size });

export const STALLS: Stall[] = [
  {
    id: "orchard",
    icon: "🍎",
    board: ["#d9a66b", "#b07c45"],
    fruits: [
      f("redapple", "🍎", 0.92, 1, 0.05, 0.12, ["#d7263d", "#ff8a5c"], "#fff4d6", "speckle", 0.8),
      f("greenapple", "🍏", 0.92, 1, 0.05, 0.12, ["#7cc242", "#d7ef7a"], "#fbf7dc", "speckle", 0.8),
      f("goldapple", "🍎", 0.95, 1, 0.06, 0.1, ["#f2c14e", "#ffe28a"], "#fff6dc", "speckle", 0.7),
      f("pear", "🍐", 1.35, 1.1, 0.45, 0.02, ["#b9d14a", "#e8ec8e"], "#fbf6dc", "speckle", 0.5),
      f("nashi", "🍐", 0.86, 1, 0.02, 0.05, ["#d9a74a", "#f2d08a"], "#fdf8e6", "speckle", 0.3),
      f("quince", "🍐", 1.15, 1.05, 0.25, 0.04, ["#e8c53a", "#fff08a"], "#fff3c8", "fuzz", 0.3),
      f("pinklady", "🍎", 1.0, 1, 0.08, 0.12, ["#e8506a", "#ffd0a0"], "#fff4dc", "speckle", 0.85),
      f("crabapple", "🍎", 0.9, 1, 0.04, 0.1, ["#b8163a", "#f0606a"], "#fff0d0", "speckle", 0.8),
    ],
  },
  {
    id: "citrus",
    icon: "🍊",
    board: ["#f1eee8", "#c7c1b7"],
    fruits: [
      f("orange", "🍊", 0.97, 1, 0, 0.03, ["#f7931e", "#ffb347"], "#ffb347", "dimple", 0.55),
      f("lemon", "🍋", 1.3, 1.6, 0, 0.0, ["#f9e23c", "#fff38a"], "#fff8b0", "dimple", 0.6),
      f("lime", "🍋", 1.12, 1.3, 0, 0.0, ["#5fae32", "#a6d85a"], "#d8f0a0", "dimple", 0.6),
      f("grapefruit", "🍊", 0.95, 1, 0, 0.02, ["#f6a35b", "#ffd08a"], "#ff8a7a", "dimple", 0.5, 1.3),
      f("mandarin", "🍊", 0.8, 0.9, 0, 0.04, ["#ff8c1a", "#ffb04a"], "#ffb04a", "dimple", 0.55),
      f("bloodorange", "🍊", 0.97, 1, 0, 0.03, ["#e8602a", "#c83a2a"], "#c0283a", "dimple", 0.55),
      f("yuzu", "🍋", 0.9, 1.05, 0, 0.02, ["#f2d43a", "#e0e85a"], "#fff3a8", "dimple", 0.45),
      f("kumquat", "🍊", 1.25, 1.2, 0, 0.0, ["#ff9a1a", "#ffc04a"], "#ffc86a", "dimple", 0.6),
    ],
  },
  {
    id: "tropical",
    icon: "🥭",
    board: ["#c98a4b", "#8a5a2a"],
    fruits: [
      f("mango", "🥭", 1.3, 1.15, 0.2, 0.0, ["#f2a72a", "#e85a3a"], "#ffc23a", "plain", 0.5),
      f("papaya", "🥭", 1.6, 1.2, 0.3, 0.0, ["#9ac43a", "#f2b23a"], "#ff8a4a", "plain", 0.4, 1.3),
      f("guava", "🍐", 1.05, 1, 0.12, 0.02, ["#a6cf4a", "#e8f08a"], "#ff8a9a", "speckle", 0.3),
      f("passion", "🟣", 1.0, 1, 0, 0.0, ["#5a2a5a", "#8a4a7a"], "#ffd23a", "speckle", 0.2),
      f("persimmon", "🍅", 0.75, 0.85, -0.05, 0.05, ["#f2711c", "#ff9a3a"], "#ffa84a", "plain", 0.7),
      f("lychee", "🔴", 1.1, 1.05, 0.05, 0.0, ["#d8364a", "#f27a6a"], "#fff8f2", "scale", 0.2),
      f("mangosteen", "🟣", 0.9, 1, 0, 0.06, ["#4a1a3a", "#7a2a5a"], "#fffaf2", "plain", 0.4),
      f("kiwano", "🟠", 1.5, 1.25, 0, 0.0, ["#f2a62a", "#ffd04a"], "#8ad04a", "scale", 0.4),
    ],
  },
  {
    id: "berry",
    icon: "🍑",
    board: ["#e3d3b8", "#c7b394"],
    fruits: [
      f("peach", "🍑", 0.98, 1, 0.02, 0.06, ["#ffb07a", "#ff6a5a"], "#ffd08a", "fuzz", 0.15),
      f("nectarine", "🍑", 0.98, 1, 0.02, 0.05, ["#ff8a4a", "#d8303a"], "#ffd06a", "speckle", 0.6),
      f("plum", "🟣", 1.1, 1.05, 0, 0.04, ["#5a1a5a", "#9a3a7a"], "#e8c04a", "plain", 0.5),
      f("apricot", "🍑", 0.95, 1, 0, 0.05, ["#ffa83a", "#ffcf6a"], "#ffb84a", "fuzz", 0.2),
      f("kiwi", "🥝", 1.25, 1.05, 0, 0.0, ["#8a6a3a", "#a88a5a"], "#7ac23a", "fuzz", 0.05),
      f("goldkiwi", "🥝", 1.2, 1.15, 0, 0.0, ["#b08a4a", "#c8a86a"], "#f2d23a", "fuzz", 0.1),
      f("fig", "🟣", 1.2, 1.2, 0.35, 0.0, ["#5a3a5a", "#8a5a6a"], "#d8506a", "speckle", 0.3),
      f("pomegranate", "🔴", 0.92, 1, 0, 0.05, ["#c8203a", "#e8604a"], "#e8203a", "plain", 0.5),
    ],
  },
  {
    id: "exotic",
    icon: "🐉",
    board: ["#7ec8c8", "#5aa9a9"],
    fruits: [
      f("dragonfruit", "🐉", 1.3, 1.1, 0, 0.0, ["#e8307a", "#9ad04a"], "#fffaf8", "scale", 0.5),
      f("pitaya", "🐉", 1.35, 1.15, 0, 0.0, ["#f2d23a", "#b8d04a"], "#fffaf8", "scale", 0.5),
      f("rambutan", "🔴", 1.05, 1, 0, 0.0, ["#d82a3a", "#f2a03a"], "#fffaf2", "fuzz", 0.2),
      f("feijoa", "🥒", 1.4, 1.2, 0.1, 0.0, ["#5a8a3a", "#7aa84a"], "#f8f4dc", "speckle", 0.3),
      f("tamarillo", "🍅", 1.35, 1.25, 0.15, 0.0, ["#b8203a", "#e8503a"], "#f28a4a", "plain", 0.8),
      f("sapodilla", "🥔", 1.05, 1, 0.05, 0.0, ["#8a6a4a", "#a8885a"], "#c8884a", "fuzz", 0.1),
      f("cherimoya", "🍈", 1.2, 1.05, 0.2, 0.0, ["#8ab84a", "#b8d86a"], "#fffaf0", "scale", 0.2),
      f("starapple", "🟣", 1.0, 1, 0, 0.04, ["#6a2a6a", "#a85a8a"], "#f2e8f8", "plain", 0.7),
    ],
  },
  {
    id: "giant",
    icon: "🍉",
    board: ["#d9cfc1", "#b5a894"],
    fruits: [
      f("watermelon", "🍉", 1.15, 1, 0, 0.0, ["#2f7a3a", "#7ac25a"], "#f2405a", "stripe", 0.5, 2),
      f("cantaloupe", "🍈", 1.0, 1, 0, 0.02, ["#c8b06a", "#e8d8a0"], "#ffa25a", "net", 0.2, 1.6),
      f("honeydew", "🍈", 1.05, 1, 0, 0.0, ["#d8e8a0", "#f2f8c8"], "#b8e86a", "plain", 0.4, 1.6),
      f("pomelo", "🍈", 1.05, 1.1, 0.1, 0.03, ["#c8e05a", "#f2f08a"], "#ffb0a8", "dimple", 0.45, 1.7),
      f("galia", "🍈", 1.0, 1, 0, 0.0, ["#d8c05a", "#f0e08a"], "#c8e88a", "net", 0.25, 1.6),
      f("jackfruit", "🟢", 1.5, 1.05, 0.05, 0.0, ["#8ab83a", "#c8d86a"], "#f2c23a", "scale", 0.2, 2),
      f("pumpkin", "🎃", 0.7, 0.8, 0, 0.12, ["#f27a1a", "#ffa84a"], "#ffa83a", "stripe", 0.4, 1.8),
      f("crenshaw", "🍈", 1.25, 1.15, 0.15, 0.0, ["#e8d05a", "#b8c85a"], "#ffb88a", "plain", 0.35, 1.7),
    ],
  },
];

export const ALL_FRUITS: Fruit[] = STALLS.flatMap((s) => s.fruits);

export function fruitById(id: string): Fruit {
  return ALL_FRUITS.find((x) => x.id === id) ?? ALL_FRUITS[0];
}

/** Total stars needed to open each stall. */
export const STALL_STARS = [0, 25, 50, 80, 105, 130];

/** Rows of the peel grid (evenly spaced down the side). */
export const ROWS = 96;

export interface Profile {
  /** Radius (0-1 of the widest point) and height (y, top = +h/2) for each row centre, top to bottom. */
  r: Float32Array;
  y: Float32Array;
  /** Half height (units of the widest radius). */
  half: number;
}

/** A fruit's side profile, resampled to ROWS + 1 points evenly by arc length (top first). */
export function profile(fr: Fruit, rows = ROWS): Profile {
  const N = 400;
  const half = fr.aspect;
  const raw: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N; // 0 top … 1 bottom
    const yy = 1 - 2 * t; // +1 top … -1 bottom
    let r = Math.pow(Math.max(0, 1 - yy * yy), 0.5 * fr.point);
    r *= 1 - fr.bias * yy * 0.5;
    // Fruit much wider at the bottom (pears, figs) get a waist below the stalk.
    const neck = Math.max(0, fr.bias - 0.2) * 1.1;
    if (neck > 0) r *= 1 - neck * Math.exp(-(((t - 0.3) / 0.16) ** 2));
    // The stalk dimple: pull the top in a little.
    if (fr.dimple > 0) r *= 1 - fr.dimple * Math.exp(-((t / 0.08) ** 2)) * 0.6;
    raw.push([r, yy * half]);
  }
  const maxR = Math.max(...raw.map((p) => p[0]));
  for (const p of raw) p[0] /= maxR;
  // Arc length along the side.
  const L: number[] = [0];
  for (let i = 1; i <= N; i++) L.push(L[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const total = L[N];
  const r = new Float32Array(rows + 1), y = new Float32Array(rows + 1);
  let k = 0;
  for (let j = 0; j <= rows; j++) {
    const target = (j / rows) * total;
    while (k < N - 1 && L[k + 1] < target) k++;
    const u = (target - L[k]) / Math.max(1e-9, L[k + 1] - L[k]);
    r[j] = raw[k][0] + (raw[k + 1][0] - raw[k][0]) * u;
    y[j] = raw[k][1] + (raw[k + 1][1] - raw[k][1]) * u;
  }
  return { r, y, half };
}
