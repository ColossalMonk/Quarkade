// Hidden patterns (DESIGN.md §4): 12 families drawn by the pattern shader, each in 8 palettes. Three
// families are owned from the start; gallery sets give the rest, and the shop sells them too.

export interface PatternFamily {
  id: string;
  /** Shader pattern index (view/materials.ts). */
  index: number;
  price: number;
  /** Gallery set whose completion gives this family. */
  set?: string;
}

export const FAMILIES: PatternFamily[] = [
  { id: "stripes", index: 0, price: 0 },
  { id: "dots", index: 1, price: 0 },
  { id: "checks", index: 2, price: 0 },
  { id: "mandala", index: 3, price: 500, set: "garage" },
  { id: "waves", index: 4, price: 500, set: "garage" },
  { id: "terrazzo", index: 5, price: 600, set: "garden" },
  { id: "scales", index: 6, price: 600, set: "garden" },
  { id: "plaid", index: 7, price: 650, set: "kitchen" },
  { id: "hex", index: 8, price: 650, set: "kitchen" },
  { id: "confetti", index: 9, price: 700, set: "playground" },
  { id: "truchet", index: 10, price: 750, set: "street" },
  { id: "sunburst", index: 11, price: 900, set: "space" },
];

export function family(id: string): PatternFamily {
  return FAMILIES.find((f) => f.id === id) ?? FAMILIES[0];
}

/** Five colours each: background, main, accent, highlight, deep. */
export const PALETTES: Array<[string, string, string, string, string]> = [
  ["#fff4e6", "#ff7a8a", "#ffc94d", "#5fd3c4", "#3d3a6b"], // sorbet
  ["#e8f7ff", "#2f8fd8", "#5fd3c4", "#ffd166", "#1d3a6b"], // ocean
  ["#fffbe6", "#ffb703", "#fb8500", "#8ecae6", "#5a3a1a"], // citrus
  ["#fdf0f6", "#c2185b", "#ff8fab", "#7b5cff", "#3a1030"], // berry
  ["#effbf4", "#2bb673", "#a3e635", "#ffd6e0", "#1f4d3a"], // mint
  ["#fff1e6", "#ff5e3a", "#ff9e1b", "#ffd23f", "#5b1a3a"], // sunset
  ["#f7f0ff", "#9d6bff", "#ff6fb5", "#6be3ff", "#2e1f5e"], // candy
  ["#f3f7e8", "#4c8c4a", "#d9a441", "#f2e8cf", "#2d3a1f"], // forest
];

/** CSS swatch for a family in a palette (shop, gallery). */
export function patternSwatch(f: PatternFamily, pal = 0): string {
  const [bg, a, b, c] = PALETTES[pal];
  switch (f.index) {
    case 0:
      return `repeating-linear-gradient(45deg,${a} 0 6px,${bg} 6px 12px,${b} 12px 18px,${bg} 18px 24px)`;
    case 1:
      return `radial-gradient(circle,${a} 0 3px,transparent 4px) 0 0/12px 12px,${bg}`;
    case 2:
      return `conic-gradient(${a} 25%,${bg} 0 50%,${a} 0 75%,${bg} 0) 0 0/16px 16px`;
    case 3:
      return `repeating-radial-gradient(circle,${a} 0 3px,${b} 3px 6px,${c} 6px 9px,${bg} 9px 12px)`;
    case 4:
      return `repeating-radial-gradient(circle at 50% 120%,${a} 0 4px,${bg} 4px 8px,${c} 8px 12px)`;
    case 5:
      return `radial-gradient(circle at 30% 30%,${a} 0 3px,transparent 4px),radial-gradient(circle at 70% 60%,${b} 0 4px,transparent 5px),radial-gradient(circle at 45% 80%,${c} 0 2px,transparent 3px),${bg}`;
    case 6:
      return `radial-gradient(circle at 50% 0,${bg} 0 6px,${a} 6px 8px,transparent 8px) 0 0/16px 10px,${b}`;
    case 7:
      return `repeating-linear-gradient(0deg,${a}88 0 6px,transparent 6px 14px),repeating-linear-gradient(90deg,${b}88 0 6px,transparent 6px 14px),${bg}`;
    case 8:
      return `radial-gradient(circle,${bg} 0 5px,${a} 5px 7px,${bg} 7px) 0 0/14px 14px`;
    case 9:
      return `linear-gradient(30deg,${a} 0 8%,transparent 8% 40%,${b} 40% 46%,transparent 46% 70%,${c} 70% 76%,transparent 76%) 0 0/18px 18px,${bg}`;
    case 10:
      return `radial-gradient(circle at 0 0,transparent 0 6px,${a} 6px 9px,transparent 9px) 0 0/16px 16px,${bg}`;
    default:
      return `repeating-conic-gradient(${a} 0 10deg,${b} 10deg 20deg)`;
  }
}
