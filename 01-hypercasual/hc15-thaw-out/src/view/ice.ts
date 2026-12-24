// The ice view (DESIGN.md §8), on a 2D canvas: a snowy bench at dusk, the item behind translucent ice
// (blurred where ice covers it, sharp where it's gone), the grain, cracks that race along it, chunks
// that tip and shatter, and the hold-to-preview light. Block units are the generator's (half width 1).

import { Ice } from "../logic/ice.ts";
import type { IceState, StrikeResult } from "../logic/ice.ts";
import { HALF_H } from "../logic/generator.ts";
import type { LevelDef } from "../logic/generator.ts";
import { drawItem } from "./items.ts";

export interface ViewStyle {
  /** Ice: light, deep. */
  ice: [string, string];
  /** Bench: top, bottom of the backdrop. */
  bench: [string, string];
  pick: [string, string];
}

const STEP = 0.055;

interface Falling {
  cells: number[];
  /** Where the piece's middle was in the block. */
  o: [number, number];
  c: [number, number];
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  t: number;
  delay: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  size: number;
  col: string;
}

export class IceView {
  readonly canvas: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private W = 400;
  private H = 700;
  private dpr = 1;
  private safe = { top: 130, bottom: 120 };
  /** Pixels per block unit, and the block's centre. */
  scale = 150;
  cx = 200;
  cy = 350;
  zoom = 1;
  private ice: Ice | null = null;
  private def: LevelDef | null = null;
  /** The state on screen (it trails the real one while cracks run). */
  private shown: IceState | null = null;
  private layer = document.createElement("canvas");
  private back = document.createElement("canvas");
  private blurs: HTMLCanvasElement[] = [];
  private dirty = true;
  private style: ViewStyle = { ice: ["#d9f4ff", "#3f9fe0"], bench: ["#2b3f8c", "#8fb8f0"], pick: ["#e6edf5", "#c7663a"] };
  private run: { r: StrikeResult; next: IceState; joint: number; t: number; steps: number; done: () => void } | null = null;
  /** Each item's drawing, fitted to the cells it sits in. */
  private spots: Array<{ id: string; x: number; y: number; r: number }> = [];
  private falling: Falling[] = [];
  private sparks: Spark[] = [];
  private preview: { joint: number; r: StrikeResult } | null = null;
  private hint = -1;
  private xray = false;
  private bold = false;
  private lamp = false;
  private time = 0;
  private shake = 0;
  private free = -1;
  private hover: { x: number; y: number } | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d")!;
  }

  // ---------------------------------------------------------------- layout

  resize(w: number, h: number, dpr = Math.min(2, window.devicePixelRatio || 1)): void {
    this.W = Math.max(1, w);
    this.H = Math.max(1, h);
    this.dpr = dpr;
    for (const c of [this.canvas, this.layer, this.back]) {
      c.width = Math.round(this.W * dpr);
      c.height = Math.round(this.H * dpr);
    }
    this.fit();
  }

  setSafeArea(top: number, bottom: number): void {
    this.safe = { top, bottom };
    this.fit();
  }

  /** Place the block by hand (press art): centre and pixels per unit. */
  place(cx: number, cy: number, scale: number): void {
    this.cx = cx;
    this.cy = cy;
    this.scale = scale;
    this.rebuild();
  }

  private fit(): void {
    const h = Math.max(80, this.H - this.safe.top - this.safe.bottom);
    this.scale = Math.min((this.W - 28) / 2, (h - 40) / (2 * HALF_H), 270) * this.zoom;
    this.cx = this.W / 2;
    this.cy = this.safe.top + (h - 18) / 2;
    this.rebuild();
  }

  applyStyle(s: ViewStyle): void {
    this.style = s;
    this.rebuild();
  }

  set bolder(on: boolean) {
    this.bold = on;
    this.dirty = true;
  }

  private rebuild(): void {
    this.dirty = true;
    this.paintBack();
    if (!this.def) return;
    // A blurred copy of each item, once: shrink, then grow.
    this.blurs = this.spots.map((it) => {
      const px = Math.max(8, Math.round(it.r * this.scale * 2.4 * this.dpr));
      const small = document.createElement("canvas");
      small.width = small.height = 22;
      const sg = small.getContext("2d")!;
      drawItem(sg, it.id, 11, 11, 22 / 2.4);
      const big = document.createElement("canvas");
      big.width = big.height = px;
      const bg = big.getContext("2d")!;
      bg.imageSmoothingQuality = "high";
      bg.drawImage(small, 0, 0, px, px);
      return big;
    });
  }

  private paintBack(): void {
    const g = this.back.getContext("2d")!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const { W, H } = this;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, this.style.bench[0]);
    sky.addColorStop(1, this.style.bench[1]);
    g.fillStyle = sky;
    g.fillRect(0, 0, W, H);
    // Warm lamplight from the upper left.
    const lamp = g.createRadialGradient(W * 0.1, H * 0.12, 0, W * 0.1, H * 0.12, Math.max(W, H) * 0.7);
    lamp.addColorStop(0, "rgba(255,120,90,0.42)");
    lamp.addColorStop(1, "rgba(255,90,140,0)");
    g.globalCompositeOperation = "lighter";
    g.fillStyle = lamp;
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over";
    // Snowflakes.
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    g.fillStyle = "rgba(255,255,255,0.5)";
    for (let i = 0; i < 46; i++) {
      g.beginPath();
      g.arc(rnd() * W, rnd() * H * 0.8, 1 + rnd() * 2.2, 0, 7);
      g.fill();
    }
    // The snowy bench.
    const y = this.cy + HALF_H * this.scale;
    g.fillStyle = "#f4fbff";
    g.beginPath();
    g.moveTo(0, y - 6);
    for (let k = 0; k <= 8; k++) g.quadraticCurveTo(((k - 0.5) * W) / 8, y - 16 - (k % 2) * 8, (k * W) / 8, y - 6);
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.fill();
    const sh = g.createLinearGradient(0, y, 0, H);
    sh.addColorStop(0, "rgba(120,170,230,0)");
    sh.addColorStop(1, "rgba(90,140,215,0.55)");
    g.fillStyle = sh;
    g.fillRect(0, y, W, H - y);
    g.fillStyle = "rgba(50,90,170,0.28)";
    g.beginPath();
    g.ellipse(this.cx, y + 4, this.scale * 1.06, 14, 0, 0, Math.PI * 2);
    g.fill();
  }

  build(def: LevelDef, ice: Ice): void {
    this.def = def;
    this.ice = ice;
    this.shown = ice.clone();
    this.spots = def.items.map((it, k) => {
      let a = 0, x = 0, y = 0;
      ice.g.cells.forEach((c, i) => {
        if (ice.rules.item[i] !== k) return;
        a += c.area;
        x += c.c[0] * c.area;
        y += c.c[1] * c.area;
      });
      return { id: it.id, x: x / a, y: y / a, r: Math.sqrt(a / Math.PI) * 1.08 };
    });
    this.run = null;
    this.falling = [];
    this.sparks = [];
    this.preview = null;
    this.hint = -1;
    this.xray = false;
    this.lamp = false;
    this.free = -1;
    this.rebuild();
  }

  /** Jump to the ice's current state (undo). */
  reset(): void {
    if (!this.ice) return;
    this.shown = this.ice.clone();
    this.falling = [];
    this.preview = null;
    this.hint = -1;
    this.free = -1;
    this.dirty = true;
  }

  // ---------------------------------------------------------------- coordinates

  px(x: number, y: number): [number, number] {
    return [this.cx + x * this.scale, this.cy + y * this.scale];
  }

  jointToClient(j: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const [x, y] = this.px(...this.ice!.g.joints[j]);
    return { x: r.left + x, y: r.top + y };
  }

  toBlock(clientX: number, clientY: number): [number, number] {
    const r = this.canvas.getBoundingClientRect();
    return [(clientX - r.left - this.cx) / this.scale, (clientY - r.top - this.cy) / this.scale];
  }

  /** The strikable joint nearest a client point, within a finger's reach; -1 off the block. */
  pick(clientX: number, clientY: number): number {
    if (!this.ice) return -1;
    const [x, y] = this.toBlock(clientX, clientY);
    const reach = Math.max(34 / this.scale, 0.2);
    let best = -1, bd = reach;
    for (const j of this.ice.strikable()) {
      const p = this.ice.g.joints[j];
      const d = Math.hypot(p[0] - x, p[1] - y);
      if (d < bd) (bd = d), (best = j);
    }
    return best;
  }

  /** The ice cell under a client point (Warm Lamp); -1 none. */
  pickCell(clientX: number, clientY: number): number {
    const [x, y] = this.toBlock(clientX, clientY);
    let best = -1, bd = 0.35;
    this.ice?.g.cells.forEach((c, i) => {
      const d = Math.hypot(c.c[0] - x, c.c[1] - y);
      if (this.ice!.isIce(i) && d < bd) (bd = d), (best = i);
    });
    return best;
  }

  // ---------------------------------------------------------------- moments

  setPreview(joint: number, r: StrikeResult | null, at?: { x: number; y: number }): void {
    this.preview = joint >= 0 && r ? { joint, r } : null;
    if (at) {
      const b = this.canvas.getBoundingClientRect();
      this.hover = { x: at.x - b.left, y: at.y - b.top };
    } else this.hover = null;
  }

  setHint(j: number): void {
    this.hint = j;
  }

  setXray(on: boolean): void {
    this.xray = on;
    this.dirty = true;
  }

  setLamp(on: boolean): void {
    this.lamp = on;
    this.dirty = true;
  }

  get busy(): boolean {
    return !!this.run;
  }

  /** Play a strike: cracks run, then the new state shows and the chunks fall. */
  strike(joint: number, r: StrikeResult, next: IceState): Promise<void> {
    this.setPreview(-1, null);
    this.hint = -1;
    const steps = Math.max(1, ...r.cracks.map((c) => c.step + 1));
    const [x, y] = this.px(...this.ice!.g.joints[joint]);
    this.burst(x, y, 8, "#ffffff", 120);
    return new Promise((done) => (this.run = { r, next, joint, t: 0, steps, done }));
  }

  /** Cells melted or dropped without a strike (Warm Lamp). */
  drop(chunks: number[][], next: IceState): void {
    this.shown = { crack: next.crack.slice(), gone: next.gone.slice(), popped: next.popped.slice(), strikes: next.strikes };
    this.dirty = true;
    this.dropChunks(chunks);
  }

  private dropChunks(chunks: number[][]): void {
    const cells = this.ice!.g.cells;
    chunks.forEach((ch, k) => {
      let x = 0, y = 0;
      for (const c of ch) (x += cells[c].c[0] / ch.length), (y += cells[c].c[1] / ch.length);
      this.falling.push({ cells: ch, o: [x, y], c: [x, y], vx: x * 0.9 + (Math.random() - 0.5) * 0.3, vy: -0.7 - Math.random() * 0.4, rot: 0, vr: (x > 0 ? 1 : -1) * (0.8 + Math.random()), t: 0, delay: k * 0.07 });
    });
  }

  private burst(x: number, y: number, n: number, col: string, sp: number): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.4 + Math.random() * 0.8);
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, t: 0, life: 0.4 + Math.random() * 0.4, size: 2 + Math.random() * 3.5, col });
    }
  }

  /** The item's free: it wakes or gleams, hops, and confetti flies. */
  finish(): Promise<void> {
    this.free = 0;
    this.dirty = true;
    for (const it of this.spots) {
      const [x, y] = this.px(it.x, it.y);
      for (const col of ["#ffd34d", "#ff6b8b", "#5ce0c0", "#ffffff"]) this.burst(x, y, 9, col, 260);
    }
    return new Promise((r) => setTimeout(r, 950));
  }

  /** Finish any running strike at once (dev hooks, hidden pane). */
  drain(): void {
    if (this.run) this.endRun();
    this.falling = [];
  }

  private endRun(): void {
    const run = this.run!;
    this.run = null;
    this.shown = { crack: run.next.crack.slice(), gone: run.next.gone.slice(), popped: run.next.popped.slice(), strikes: run.next.strikes };
    this.dirty = true;
    this.dropChunks(run.r.chunks);
    if (run.r.chunks.length) this.shake = 0.2;
    for (const j of run.r.hits) {
      const [x, y] = this.px(...this.ice!.g.joints[j]);
      this.burst(x, y, 14, "#ff4d6a", 180);
      this.shake = 0.35;
    }
    run.done();
  }

  // ---------------------------------------------------------------- drawing

  private trace(g: CanvasRenderingContext2D, poly: Array<[number, number]>): void {
    poly.forEach((p, i) => {
      const [x, y] = this.px(p[0], p[1]);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
  }

  private fillCell(g: CanvasRenderingContext2D, i: number): void {
    const c = this.ice!.g.cells[i];
    const [x, y] = this.px(c.c[0], c.c[1]);
    const r = Math.sqrt(c.area) * this.scale;
    const gr = g.createLinearGradient(x - r * 0.6, y - r * 0.7, x + r * 0.6, y + r * 0.7);
    gr.addColorStop(0, this.style.ice[0]);
    gr.addColorStop(1, this.style.ice[1]);
    g.fillStyle = gr;
    g.beginPath();
    this.trace(g, c.poly);
    g.fill();
    // Facets: each side slopes away from a flat middle and catches the light by its direction.
    const k = 0.62;
    const at = (p: [number, number]) => this.px(c.c[0] + (p[0] - c.c[0]) * k, c.c[1] + (p[1] - c.c[1]) * k);
    c.poly.forEach((p, n) => {
      const q = c.poly[(n + 1) % c.poly.length];
      const mx = (p[0] + q[0]) / 2 - c.c[0], my = (p[1] + q[1]) / 2 - c.c[1];
      const lit = -(mx * 0.6 + my * 0.8) / (Math.hypot(mx, my) || 1);
      g.fillStyle = lit > 0 ? `rgba(255,255,255,${lit * 0.42})` : `rgba(10,60,150,${-lit * 0.22})`;
      g.beginPath();
      g.moveTo(...this.px(p[0], p[1]));
      g.lineTo(...this.px(q[0], q[1]));
      g.lineTo(...at(q));
      g.lineTo(...at(p));
      g.fill();
    });
  }

  /** Cells still frosted over: none of their neighbours has fallen (none under X-ray). */
  private frostNow(): Set<number> {
    const ice = this.ice!, s = this.shown!;
    if (this.xray) return new Set();
    return new Set(this.def!.frosted.filter((i) => ice.isIce(i, s) && !ice.g.cells[i].lines.some((li) => {
      const l = ice.g.lines[li], o = l.l === i ? l.r : l.l;
      return o >= 0 && s.gone[o] > 0;
    })));
  }

  /** The block as it stands, cached until something changes. */
  private paintLayer(): void {
    const ice = this.ice!, s = this.shown!, def = this.def!;
    const g = this.layer.getContext("2d")!;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.clearRect(0, 0, this.W, this.H);
    const cells = ice.g.cells;
    const covered = cells.map((_, i) => i).filter((i) => ice.isIce(i, s));
    const itemCells = cells.map((_, i) => i).filter((i) => ice.isItem(i));
    const left = ice.leftShare(s);
    for (const i of covered) this.fillCell(g, i);
    // Warm Lamp: the pieces it can melt glow.
    if (this.lamp)
      for (const i of covered) {
        if (!ice.isOuter(i, s)) continue;
        g.fillStyle = "rgba(255,196,84,0.78)";
        g.beginPath();
        this.trace(g, cells[i].poly);
        g.fill();
      }
    if (this.free < 0) {
      const clip = (list: number[], draw: () => void) => {
        g.save();
        g.beginPath();
        for (const i of list) this.trace(g, cells[i].poly);
        g.clip();
        draw();
        g.restore();
      };
      const each = (fn: (k: number, x: number, y: number, r: number) => void) =>
        this.spots.forEach((it, k) => fn(k, ...this.px(it.x, it.y), it.r * this.scale));
      // Sharp where the ice has gone.
      clip(cells.map((_, i) => i).filter((i) => s.gone[i]), () => each((k, x, y, r) => drawItem(g, this.spots[k].id, x, y, r * 0.98)));
      // Its own cells: a thin sheet of ice that clears as the block shrinks.
      const haze = this.xray ? 0.15 : 0.25 + 0.6 * left;
      clip(itemCells, () => {
        g.globalAlpha = haze;
        g.fillStyle = this.style.ice[1];
        g.fillRect(0, 0, this.W, this.H);
        g.globalAlpha = 1;
        each((k, x, y, r) => {
          g.globalAlpha = 1 - haze;
          drawItem(g, this.spots[k].id, x, y, r * 0.98);
          g.globalAlpha = haze;
          g.drawImage(this.blurs[k], x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4);
        });
        g.globalAlpha = 0.16;
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, this.W, this.H);
      });
      // Under thick ice: only a blur.
      clip(covered, () => {
        g.globalAlpha = this.xray ? 0.75 : 0.55;
        each((k, x, y, r) => g.drawImage(this.blurs[k], x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4));
      });
    }
    const frosted = this.frostNow();
    for (const i of frosted) {
      g.fillStyle = "rgba(255,255,255,0.72)";
      g.beginPath();
      this.trace(g, cells[i].poly);
      g.fill();
    }
    // Grain, outline and cracks.
    const tough = new Set(def.tough);
    g.lineCap = "round";
    ice.g.lines.forEach((l, i) => {
      const A = this.px(...ice.g.joints[l.a]), B = this.px(...ice.g.joints[l.b]);
      const iL = ice.isIce(l.l, s), iR = ice.isIce(l.r, s);
      if (!iL && !iR) return;
      const stroke = (w: number, col: string) => {
        g.lineWidth = w;
        g.strokeStyle = col;
        g.beginPath();
        g.moveTo(...A);
        g.lineTo(...B);
        g.stroke();
      };
      if (iL && iR) {
        if (s.crack[i]) {
          // In deep freeze, cracks fade as they get close to healing.
          const age = def.heal ? s.strikes + 1 - s.crack[i] : 0;
          g.globalAlpha = 1 - age * 0.28;
          stroke(6, "rgba(255,255,255,0.45)");
          stroke(2.6, "#ffffff");
          g.globalAlpha = 1;
        } else if (frosted.has(l.l) && frosted.has(l.r)) return;
        else if (tough.has(i)) {
          stroke(this.bold ? 8 : 6, "#1d4fa8");
          stroke(this.bold ? 3 : 1.6, "#a9d4ff");
        } else stroke(this.bold ? 2.6 : 1.7, "rgba(20,70,140,0.55)");
      } else if (ice.isItem(l.l) || ice.isItem(l.r)) stroke(2.4, "rgba(255,255,255,0.75)");
      else stroke(3.4, "rgba(255,255,255,0.95)");
    });
    for (const j of def.bubbles)
      if (!s.popped[j] && ice.g.at[j].some((i) => ice.open(i, s))) {
        const [x, y] = this.px(...ice.g.joints[j]);
        g.fillStyle = "rgba(255,255,255,0.55)";
        g.strokeStyle = "#0f7fb8";
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(x, y, 11, 0, 7);
        g.fill();
        g.stroke();
        g.fillStyle = "#fff";
        g.beginPath();
        g.arc(x - 4, y - 4, 3, 0, 7);
        g.fill();
      }
    if (this.free >= 0) return;
    // Joints that can be struck.
    for (const j of ice.strikable(s)) {
      if (def.bubbles.includes(j) && !s.popped[j]) continue;
      if (ice.g.at[j].every((i) => frosted.has(ice.g.lines[i].l) && frosted.has(ice.g.lines[i].r))) continue;
      const [x, y] = this.px(...ice.g.joints[j]);
      g.fillStyle = "#ffffff";
      g.strokeStyle = "rgba(20,70,140,0.7)";
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x, y, 3.6, 0, 7);
      g.fill();
      g.stroke();
    }
  }

  private crackLine(g: CanvasRenderingContext2D, line: number, from: number, f: number): [number, number] {
    const l = this.ice!.g.lines[line];
    const A = this.px(...this.ice!.g.joints[from]), B = this.px(...this.ice!.g.joints[l.a === from ? l.b : l.a]);
    const x = A[0] + (B[0] - A[0]) * f, y = A[1] + (B[1] - A[1]) * f;
    g.beginPath();
    g.moveTo(...A);
    g.lineTo(x, y);
    g.stroke();
    return [x, y];
  }

  render(dt: number): void {
    this.time += dt;
    const g = this.g;
    if (this.run) {
      this.run.t += dt;
      if (this.run.t > this.run.steps * STEP + 0.05) this.endRun();
    }
    if (this.free >= 0) this.free += dt;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.back, 0, 0);
    if (!this.ice || !this.def || !this.shown) return;
    if (this.dirty) {
      this.dirty = false;
      this.paintLayer();
    }
    this.shake = Math.max(0, this.shake - dt);
    g.setTransform(this.dpr, 0, 0, this.dpr, Math.sin(this.time * 80) * this.shake * 14 * this.dpr, 0);
    // Free at last: the items hop, glow and wake.
    if (this.free >= 0)
      for (const it of this.spots) {
        const [x, y] = this.px(it.x, it.y), r = it.r * this.scale;
        const gl = g.createRadialGradient(x, y, 0, x, y, r * 2);
        gl.addColorStop(0, "rgba(255,240,170,0.85)");
        gl.addColorStop(1, "rgba(255,240,170,0)");
        g.fillStyle = gl;
        g.beginPath();
        g.arc(x, y, r * 2, 0, 7);
        g.fill();
        const hop = Math.abs(Math.sin(Math.min(1, this.free / 0.8) * Math.PI * 2)) * 26;
        drawItem(g, it.id, x, y - hop, r * 0.98 * (1 + Math.min(0.25, this.free * 0.5)), true);
      }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.layer, 0, 0);
    g.restore();
    g.lineCap = "round";
    if (this.preview) this.paintPreview(g);
    if (this.hint >= 0) {
      const [x, y] = this.px(...this.ice.g.joints[this.hint]);
      g.strokeStyle = "#ffd34d";
      g.lineWidth = 4;
      g.beginPath();
      g.arc(x, y, 14 + Math.sin(this.time * 6) * 4, 0, 7);
      g.stroke();
    }
    if (this.run) {
      const s = this.run.t / STEP;
      for (const c of this.run.r.cracks) {
        const f = Math.min(1, s - c.step);
        if (f <= 0) continue;
        g.strokeStyle = "rgba(150,235,255,0.8)";
        g.lineWidth = 9;
        this.crackLine(g, c.line, c.from, f);
        g.strokeStyle = "#ffffff";
        g.lineWidth = 3.5;
        const [x, y] = this.crackLine(g, c.line, c.from, f);
        if (f < 1) {
          g.fillStyle = "#fff";
          g.beginPath();
          g.arc(x, y, 6, 0, 7);
          g.fill();
        }
      }
      // The ice pick at the strike.
      const [x, y] = this.px(...this.ice.g.joints[this.run.joint]);
      this.paintPick(g, x, y, Math.min(1, this.run.t * 9));
    }
    this.paintFalling(g, dt);
    this.sparks = this.sparks.filter((p) => {
      p.t += dt;
      if (p.t > p.life) return false;
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.globalAlpha = 1 - p.t / p.life;
      g.fillStyle = p.col;
      g.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      return true;
    });
    g.globalAlpha = 1;
  }

  private paintPick(g: CanvasRenderingContext2D, x: number, y: number, f: number): void {
    g.save();
    g.translate(x, y);
    g.rotate(0.75 - (1 - f) * 0.5);
    g.fillStyle = this.style.pick[0];
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-6, -34);
    g.lineTo(6, -34);
    g.fill();
    g.fillStyle = this.style.pick[1];
    g.beginPath();
    g.roundRect(-8, -84, 16, 52, 7);
    g.fill();
    g.restore();
  }

  private paintPreview(g: CanvasRenderingContext2D): void {
    const { joint, r } = this.preview!;
    const cells = this.ice!.g.cells, lines = this.ice!.g.lines;
    // Frost hides what happens under it: only cracks outside show, with a "?" for the rest.
    const frost = this.frostNow();
    const hidden = (li: number) => frost.has(lines[li].l) && frost.has(lines[li].r);
    const seen = r.cracks.filter((c) => !hidden(c.line)), unsure = seen.length < r.cracks.length;
    const hits = r.hits.filter((j) => seen.some((c) => lines[c.line].a === j || lines[c.line].b === j));
    const draw = () => {
      if (!unsure) for (const ch of r.chunks) {
        g.fillStyle = `rgba(255,214,90,${0.42 + Math.sin(this.time * 7) * 0.08})`;
        for (const c of ch) {
          g.beginPath();
          this.trace(g, cells[c].poly);
          g.fill();
        }
      }
      g.setLineDash([2, 8]);
      g.lineDashOffset = -this.time * 40;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 5;
      for (const c of seen) this.crackLine(g, c.line, c.from, 1);
      g.setLineDash([]);
      for (const j of hits) {
        const [x, y] = this.px(...this.ice!.g.joints[j]);
        const k = 11 + Math.sin(this.time * 12) * 3;
        g.strokeStyle = "#ff2f55";
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(x - k, y - k);
        g.lineTo(x + k, y + k);
        g.moveTo(x + k, y - k);
        g.lineTo(x - k, y + k);
        g.stroke();
      }
      const [x, y] = this.px(...this.ice!.g.joints[joint]);
      g.fillStyle = hits.length ? "#ff2f55" : "#ffd34d";
      g.strokeStyle = "#fff";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(x, y, 9, 0, 7);
      g.fill();
      g.stroke();
      if (unsure) {
        g.font = '800 26px "Baloo 2", sans-serif';
        g.textAlign = "center";
        g.lineWidth = 5;
        g.strokeStyle = "#17386f";
        g.strokeText("?", x, y - 16);
        g.fillStyle = "#ffffff";
        g.fillText("?", x, y - 16);
      }
    };
    draw();
    // A magnifier above the finger, which covers the joint.
    if (!this.hover) return;
    const [jx, jy] = this.px(...this.ice!.g.joints[joint]);
    const R = 50, mx = Math.max(R + 6, Math.min(this.W - R - 6, jx)), my = Math.max(this.safe.top + R, jy - 118);
    g.save();
    g.beginPath();
    g.arc(mx, my, R, 0, 7);
    g.clip();
    g.fillStyle = this.style.bench[1];
    g.fillRect(mx - R, my - R, R * 2, R * 2);
    g.translate(mx, my);
    g.scale(1.35, 1.35);
    g.translate(-jx, -jy);
    g.drawImage(this.layer, 0, 0, this.W, this.H);
    draw();
    g.restore();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 4;
    g.beginPath();
    g.arc(mx, my, R, 0, 7);
    g.stroke();
  }

  private paintFalling(g: CanvasRenderingContext2D, dt: number): void {
    const floor = HALF_H + 0.02;
    this.falling = this.falling.filter((f) => {
      if (f.delay > 0) f.delay -= dt;
      else {
        f.t += dt;
        f.vy += 7.5 * dt;
        f.c[0] += f.vx * dt;
        f.c[1] += f.vy * dt;
        f.rot += f.vr * dt;
      }
      if (f.c[1] > floor) {
        const [x, y] = this.px(f.c[0], floor);
        this.burst(x, y, 12, this.style.ice[0], 190);
        this.burst(x, y, 6, "#ffffff", 150);
        return false;
      }
      const [ox, oy] = this.px(...f.o), [x, y] = this.px(f.c[0], f.c[1]);
      g.save();
      g.translate(x, y);
      g.rotate(f.rot);
      g.translate(-ox, -oy);
      g.strokeStyle = "rgba(255,255,255,0.85)";
      g.lineWidth = 2;
      for (const i of f.cells) {
        this.fillCell(g, i);
        g.beginPath();
        this.trace(g, this.ice!.g.cells[i].poly);
        g.stroke();
      }
      g.restore();
      return true;
    });
    g.globalAlpha = 1;
  }
}
