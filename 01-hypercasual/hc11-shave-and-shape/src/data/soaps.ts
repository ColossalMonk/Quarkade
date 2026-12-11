// Soap types ("scents", DESIGN.md §4): what's hidden inside each bar. The soap shader draws the
// pattern from the bar-local 3D position, so the walls of every cut show it. Charms hide in the
// extra soap from level 25.

export interface SoapType {
  id: string;
  /** Shader pattern: 0 plain, 1 layers, 2 swirl, 3 confetti, 4 ombre, 5 citrus, 6 petals, 7 core, 8 rainbow, 9 honeycomb, 10 galaxy, 11 glycerin. */
  pattern: number;
  /** Up to four colours the pattern uses. */
  colors: [string, string, string, string];
  /** Coins in the shop (0 = owned from the start). */
  price: number;
  /** Shelf whose completion gives this soap (it can also be bought). */
  shelf?: string;
}

export const SOAPS: SoapType[] = [
  { id: "milk", pattern: 0, colors: ["#fbf1df", "#f3e2c4", "#fff8ec", "#e9d3ac"], price: 0 },
  { id: "lavender", pattern: 1, colors: ["#cdb8ee", "#f6d4e8", "#b49be0", "#fff3fa"], price: 0 },
  { id: "mint", pattern: 2, colors: ["#bfeedd", "#ffffff", "#86d6bd", "#e6fbf3"], price: 0 },
  { id: "strawberry", pattern: 3, colors: ["#ffc9d4", "#ff5c7a", "#ffe08a", "#7fd3ff"], price: 0 },
  { id: "ocean", pattern: 4, colors: ["#2f8fd8", "#bdf0ff", "#5fc7e8", "#ffffff"], price: 500, shelf: "garden" },
  { id: "citrus", pattern: 5, colors: ["#ffe27a", "#ff9f3d", "#fff6c9", "#8fd14f"], price: 500, shelf: "garden" },
  { id: "rose", pattern: 6, colors: ["#ffe3ea", "#e8507a", "#ffb3c6", "#9b2f52"], price: 600, shelf: "seaside" },
  { id: "charcoal", pattern: 7, colors: ["#f1ede6", "#2d2b30", "#cfc7bb", "#55515a"], price: 600, shelf: "seaside" },
  { id: "rainbow", pattern: 8, colors: ["#ff6b6b", "#ffd93d", "#6bcB77", "#4d96ff"], price: 700, shelf: "pets" },
  { id: "honey", pattern: 9, colors: ["#ffcf5c", "#e89a1c", "#fff0b8", "#b86b0a"], price: 700, shelf: "sweets" },
  { id: "galaxy", pattern: 10, colors: ["#1d1640", "#7a3fd1", "#2fb7e8", "#ffffff"], price: 900, shelf: "sky" },
  { id: "glycerin", pattern: 11, colors: ["#bde8ff", "#ffffff", "#8fd0f5", "#e8f7ff"], price: 900, shelf: "legends" },
];

export function soapType(id: string): SoapType {
  return SOAPS.find((s) => s.id === id) ?? SOAPS[0];
}

/** CSS swatch for a soap type (shop, win card). */
export function soapSwatch(s: SoapType): string {
  const [a, b, c, d] = s.colors;
  switch (s.pattern) {
    case 1:
      return `repeating-linear-gradient(0deg,${a} 0 8px,${b} 8px 14px,${c} 14px 22px,${d} 22px 26px)`;
    case 2:
      return `linear-gradient(135deg,${a},${b} 30%,${a} 45%,${c} 70%,${a})`;
    case 3:
      return `radial-gradient(circle at 30% 30%,${b} 0 3px,transparent 4px),radial-gradient(circle at 70% 60%,${c} 0 3px,transparent 4px),radial-gradient(circle at 45% 80%,${d} 0 3px,transparent 4px),${a}`;
    case 4:
      return `linear-gradient(0deg,${a},${c} 55%,${b})`;
    case 5:
      return `repeating-radial-gradient(circle,${a} 0 5px,${b} 5px 7px)`;
    case 6:
      return `radial-gradient(ellipse 6px 3px at 30% 40%,${b} 90%,transparent),radial-gradient(ellipse 6px 3px at 65% 70%,${c} 90%,transparent),${a}`;
    case 7:
      return `radial-gradient(circle,${b} 0 35%,${d} 40%,${a} 45%)`;
    case 8:
      return `linear-gradient(0deg,#ff6b6b,#ffa94d,#ffd93d,#6bcb77,#4d96ff,#9b5de5)`;
    case 9:
      return `radial-gradient(circle at 50% 50%,${a} 0 40%,${b} 45%),${a}`;
    case 10:
      return `radial-gradient(circle at 30% 30%,#fff 0 1px,transparent 2px),radial-gradient(circle at 70% 50%,${c} 0 20%,transparent 50%),radial-gradient(circle at 40% 70%,${b} 0 25%,transparent 60%),${a}`;
    case 11:
      return `linear-gradient(135deg,${d},${a} 50%,${c})`;
    default:
      return `linear-gradient(135deg,${c},${a} 50%,${b})`;
  }
}

/** Charms hidden in the extra soap (DESIGN.md §4 Specials). */
export const CHARMS = [
  { id: "duck", icon: "🦆" },
  { id: "gem", icon: "💎" },
  { id: "shell", icon: "🐚" },
  { id: "star", icon: "⭐" },
  { id: "heart", icon: "💖" },
  { id: "clover", icon: "🍀" },
];
