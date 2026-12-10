// Marble and cup colours (DESIGN.md §2), each with a colour-blind pattern symbol. Index 8 is a clear
// marble (it takes a colour at a paint gate).

export interface Hue {
  id: string;
  hex: string;
  symbol: string;
}

export const COLORS: Hue[] = [
  { id: "red", hex: "#e8403a", symbol: "●" },
  { id: "blue", hex: "#3a7fe0", symbol: "■" },
  { id: "yellow", hex: "#f5c42e", symbol: "▲" },
  { id: "green", hex: "#3fae55", symbol: "★" },
  { id: "purple", hex: "#9257d8", symbol: "◆" },
  { id: "orange", hex: "#f28a2e", symbol: "♥" },
  { id: "pink", hex: "#ef6fb0", symbol: "☾" },
  { id: "teal", hex: "#2db7b3", symbol: "✚" },
  { id: "clear", hex: "#e9f2f6", symbol: "○" },
];
