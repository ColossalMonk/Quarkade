// Ferry and passenger colours (DESIGN.md §2), each with a colour-blind symbol.

export interface Hue {
  id: string;
  hex: string;
  symbol: string;
}

export const COLORS: Hue[] = [
  { id: "red", hex: "#e0402e", symbol: "●" },
  { id: "blue", hex: "#3a7fd5", symbol: "■" },
  { id: "yellow", hex: "#f2c230", symbol: "▲" },
  { id: "green", hex: "#3fa65a", symbol: "★" },
  { id: "purple", hex: "#8e5bd6", symbol: "◆" },
  { id: "orange", hex: "#f2862e", symbol: "♥" },
  { id: "pink", hex: "#ec6fa8", symbol: "☾" },
  { id: "teal", hex: "#2fb0b0", symbol: "✚" },
];
