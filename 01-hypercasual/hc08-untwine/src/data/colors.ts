// Light-string colours (DESIGN.md §2), each with a colour-blind symbol.

export interface Hue {
  id: string;
  hex: string;
  symbol: string;
}

export const COLORS: Hue[] = [
  { id: "red", hex: "#ff4d5e", symbol: "●" },
  { id: "gold", hex: "#ffc53d", symbol: "▲" },
  { id: "teal", hex: "#2fd6c3", symbol: "■" },
  { id: "pink", hex: "#ff6fcf", symbol: "♥" },
  { id: "violet", hex: "#a77bff", symbol: "◆" },
  { id: "blue", hex: "#4da3ff", symbol: "☾" },
  { id: "green", hex: "#6ee06a", symbol: "★" },
  { id: "orange", hex: "#ff9a3d", symbol: "✚" },
];
