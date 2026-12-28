// Drawing helpers: simple filled toy shapes. Loads are drawn y up in world units, everything else y down.

export type G = CanvasRenderingContext2D;

export const INK = "#22304f";
export const el = (g: G, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) => {
  g.fillStyle = fill;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
};
export const box = (g: G, x: number, y: number, w: number, h: number, r: number, fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
};
export const poly = (g: G, pts: number[], fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  g.fill();
};
export const path = (g: G, d: string, fill: string | null, stroke?: string, w = 0.06) => {
  const p = new Path2D(d);
  if (fill) (g.fillStyle = fill), g.fill(p);
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = "round";
    g.stroke(p);
  }
};
export const ring = (g: G, x: number, y: number, r: number, stroke: string, w: number, a = 0, b = Math.PI * 2) => {
  g.strokeStyle = stroke;
  g.lineWidth = w;
  g.lineCap = "round";
  g.beginPath();
  g.arc(x, y, r, a, b);
  g.stroke();
};
/** A pair of eyes: closed curves asleep, shiny dots awake; with rosy cheeks. */
export const eyes = (g: G, x: number, y: number, gap: number, awake: boolean, r = 0.07) => {
  for (const s of [-1, 1]) {
    if (awake) {
      el(g, x + s * gap, y, r, r * 1.15, INK);
      el(g, x + s * gap - r * 0.3, y - r * 0.4, r * 0.35, r * 0.35, "#fff");
    } else ring(g, x + s * gap, y - r * 0.3, r, INK, 0.035, 0.15 * Math.PI, 0.85 * Math.PI);
    el(g, x + s * gap * 1.5, y + r * 2, r * 0.9, r * 0.6, "rgba(255,110,130,0.5)");
  }
};

// For loads (y up).
/** A painted block: body, shaded foot, bright top edge. */
export const slab = (g: G, x: number, y: number, w: number, h: number, fill: string, r = 0.09) => {
  box(g, x, y, w, h, r, fill);
  box(g, x, y, w, Math.min(0.16, h * 0.3), r, "rgba(30,20,70,0.16)");
  box(g, x + 0.06, y + h - Math.min(0.14, h * 0.3), w - 0.12, Math.min(0.07, h * 0.14), 0.04, "rgba(255,255,255,0.5)");
};
export const line = (g: G, pts: number[], col: string, w: number) => {
  g.strokeStyle = col;
  g.lineWidth = w;
  g.lineCap = g.lineJoin = "round";
  g.beginPath();
  for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
};
export const face = (g: G, x: number, y: number, r: number) => {
  for (const s of [-1, 1]) {
    el(g, x + s * r * 1.7, y, r, r * 1.2, INK);
    el(g, x + s * r * 1.7 - r * 0.25, y + r * 0.4, r * 0.4, r * 0.4, "#fff");
  }
};
