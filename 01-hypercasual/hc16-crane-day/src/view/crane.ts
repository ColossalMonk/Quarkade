// The building site: sky that climbs with the tower, a toy crane with its swinging load, the tower,
// the spirit level, the queue and the finished building. 2D canvas.

import { DROP_H, PAD_H, REACH, sizeOf } from "../logic/tower.ts";
import type { Load, Tower } from "../logic/tower.ts";
import { READY } from "../logic/districts.ts";
import { box, el, poly } from "./kit.ts";
import type { G } from "./kit.ts";
import { drawHeavy, drawLoad } from "./loads.ts";
import { bodyHeight, drawBackdrop, drawBuilding } from "./city.ts";
import { buildingById } from "../logic/districts.ts";

/** Height of the crane's arm above the bottom of the hanging load. */
const ARM = 2.35;
/** World units visible across, at least. */
const WIDE = 6.7;

export interface Style {
  crane: [string, string];
  craneFace?: "giraffe" | "robot";
  hook: string;
  /** Morning, noon, sunset, night: [top, bottom]. Empty = the district's own. */
  sky: Array<[string, string]>;
}

/** What the controller wants on screen. */
export interface Scene {
  tower: Tower | null;
  loads: Map<number, Load>;
  hang: Load | null;
  x: number;
  queue: Load[];
  wind: number;
  /** Laser Guide: where it would land, and the sweet spot (null = still measuring). */
  laser: { at: number; sweet: number | null; window: number } | null;
  balance: number;
  district: number;
  building: string;
  slow: boolean;
  ropes: boolean;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  col: string;
  size: number;
}

const mix = (a: string, b: string, f: number): string => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * f)).join(",")})`;
};
const SUNSET: [string, string] = ["#7a4fd6", "#ff9d73"], NIGHT: [string, string] = ["#1b1f5e", "#6a56c9"];

export class CraneView {
  bolder = false;
  scene: Scene = { tower: null, loads: new Map(), hang: null, x: 0, queue: [], wind: 0, laser: null, balance: 0, district: 0, building: "boatshed", slow: false, ropes: false };
  time = 0;
  /** Press art: where the site stands and how big it is; hides the level, queue and wind. */
  art: { cx: number; u: number; arm: number } | null = null;
  /** After a drop that missed: a marker where the sweet spot was. */
  hintAt: { x: number; y: number; t: number } | null = null;
  private g: G;
  private c: HTMLCanvasElement;
  private W = 1;
  private H = 1;
  private dpr = 1;
  private safe = { top: 110, bottom: 80 };
  private style: Style = { crane: ["#ffc21a", "#e88a00"], hook: "#ff4d5e", sky: [] };
  private u = 50;
  private cam = 0;
  private armY = DROP_H + ARM;
  private bubble = 0;
  private shake = 0;
  private sparks: Spark[] = [];
  private words: Array<{ text: string; x: number; y: number; t: number; col: string }> = [];
  /** Finish animation: seconds since it began (-1 = not running). */
  private done = -1;
  private doneFn: (() => void) | null = null;
  private doneTop = 0;
  private party = false;

  constructor(canvas: HTMLCanvasElement) {
    this.c = canvas;
    this.g = canvas.getContext("2d")!;
  }

  get busy(): boolean {
    return this.done >= 0 && !!this.doneFn;
  }

  resize(w: number, h: number, dpr = Math.min(2, window.devicePixelRatio || 1)): void {
    this.dpr = dpr;
    this.W = Math.max(1, w);
    this.H = Math.max(1, h);
    this.c.width = Math.round(this.W * this.dpr);
    this.c.height = Math.round(this.H * this.dpr);
    this.fit();
  }

  setSafeArea(top: number, bottom: number): void {
    this.safe = { top, bottom };
    this.fit();
  }

  private fit(): void {
    const tall = this.H - this.safe.top - this.safe.bottom - 44;
    if (this.art) return void (this.u = this.art.u);
    this.u = Math.max(20, Math.min(86, this.W / WIDE, tall / (DROP_H + ARM + 2.4)));
  }

  applyStyle(s: Style): void {
    this.style = s;
  }

  /** A new level: forget the old one's camera and effects. */
  reset(): void {
    this.sparks = [];
    this.words = [];
    this.hintAt = null;
    this.done = -1;
    this.doneFn = null;
    this.cam = 0;
    this.shake = 0;
    this.bubble = 0;
    this.armY = this.wantArm();
  }

  private get cx(): number {
    return this.art?.cx ?? this.W / 2;
  }

  private wantArm(): number {
    if (this.art) return this.art.arm;
    return (this.scene.tower?.top() ?? 0) + DROP_H + ARM;
  }

  /** Bottom of the hanging load, in world units. */
  get hangY(): number {
    return this.armY - ARM;
  }

  /** World → canvas pixels. */
  px(x: number, y: number): [number, number] {
    return [this.cx + x * this.u, this.H - this.safe.bottom - (PAD_H + 0.35) * this.u - (y - this.cam) * this.u];
  }

  burst(x: number, y: number, n: number, cols: string[], speed = 200): void {
    const [px, py] = this.px(x, y);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = speed * (0.4 + Math.random() * 0.8);
      this.sparks.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.4, t: 0, life: 0.5 + Math.random() * 0.4, col: cols[i % cols.length], size: 5 + Math.random() * 5 });
    }
  }

  say(text: string, x: number, y: number, col: string): void {
    this.words.push({ text, x, y, t: 0, col });
  }

  jolt(k: number): void {
    this.shake = Math.max(this.shake, k);
  }

  /** The tower becomes the finished building. */
  finish(party: boolean): Promise<void> {
    this.doneTop = this.scene.tower?.top() ?? 5;
    this.party = party;
    this.done = 0;
    return new Promise((r) => (this.doneFn = r));
  }

  /** Dev and hidden-tab help: jump to the end of any animation. */
  drain(): void {
    if (this.done >= 0) this.done = 9;
    this.doneFn?.();
    this.doneFn = null;
    this.armY = this.wantArm();
  }

  private sky(): [string, string] {
    const own = this.style.sky, d = READY[this.scene.district];
    const day = own[0] ?? d.sky;
    const steps = own.length ? own : [day, d.noon, SUNSET, NIGHT];
    const f = Math.min(steps.length - 1.001, Math.max(0, (this.cam / 3.2)));
    const i = Math.floor(f);
    return [mix(steps[i][0], steps[i + 1][0], f - i), mix(steps[i][1], steps[i + 1][1], f - i)];
  }

  render(dt: number): void {
    const g = this.g, s = this.scene;
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const ease = 1 - Math.exp(-dt * 5);
    this.armY += (this.wantArm() - this.armY) * ease;
    // Keep the arm on screen; low towers stand on the ground at the bottom.
    const see = (this.H - this.safe.top - this.safe.bottom - 44) / this.u - PAD_H - 0.35;
    let cam = Math.max(0, this.armY + 0.45 - see);
    if (this.done >= 0) cam = Math.max(0, cam * (1 - Math.min(1, this.done / 0.7)));
    if (this.art) this.cam = 0;
    else this.cam = this.done >= 0 ? cam : this.cam + (cam - this.cam) * ease;
    if (this.done >= 0) this.done += dt;
    g.setTransform(this.dpr, 0, 0, this.dpr, Math.sin(this.time * 70) * this.shake * 10 * this.dpr, 0);
    this.paintSky(g);
    const u = this.u;
    const ground = this.px(0, -PAD_H)[1];
    if (ground < this.H + u * 3) {
      drawBackdrop(g, s.district, this.W, ground, u * 1.1, this.time);
      g.fillStyle = s.tower?.rock ? "#2a9bd1" : READY[s.district].front;
      g.fillRect(-20, ground, this.W + 40, this.H - ground + 20);
      box(g, -20, ground, this.W + 40, u * 0.1, 0, "rgba(255,255,255,0.4)");
    }
    if (this.done < 0.35) {
      this.paintCrane(g);
      this.paintTower(g);
      this.paintHang(g);
    }
    if (this.done >= 0) this.paintDone(g, ground);
    if (this.done < 0 && !this.art) {
      if (s.wind) this.paintSock(g);
      this.paintLevel(g, dt);
      this.paintQueue(g);
    }
    this.paintSparks(g, dt);
  }

  private paintSky(g: G): void {
    const [a, b] = this.sky(), grad = g.createLinearGradient(0, 0, 0, this.H);
    grad.addColorStop(0, a);
    grad.addColorStop(1, b);
    g.fillStyle = grad;
    g.fillRect(-20, 0, this.W + 40, this.H);
    const climb = this.cam / 3.2;
    const moon = READY[this.scene.district].id === "moon" && !this.style.sky.length;
    if (climb > 1.6 || moon)
      for (let i = 0; i < 40; i++) el(g, (i * 83) % this.W, (i * 47) % (this.H * 0.8), 1.6, 1.6, `rgba(255,255,255,${(moon ? 0.9 : Math.min(1, (climb - 1.6) * 1.5)) * (0.5 + 0.4 * Math.sin(this.time * 2 + i))})`);
    // Sun, sinking as the tower climbs.
    el(g, this.W * 0.72, this.safe.top + 110 + climb * 90, 26, 26, climb > 1.2 ? "rgba(255,220,150,0.9)" : "#ffe45c");
    if (READY[this.scene.district].id === "snowtown")
      for (let i = 0; i < 26; i++) el(g, (i * 67 + Math.sin(this.time + i) * 14) % this.W, (i * 91 + this.time * (26 + (i % 4) * 8)) % this.H, 2 + (i % 3), 2 + (i % 3), "rgba(255,255,255,0.85)");
    for (let i = 0; i < (moon ? 0 : 6); i++) {
      const k = 0.75 + (i % 3) * 0.3, r = 15 * k;
      const x = ((i * 173 + this.time * (5 + i)) % (this.W + 160)) - 80, y = (((i * 137) % 520) + this.cam * this.u * 0.5) % (this.H + 80) - 40;
      const col = `rgba(255,255,255,${climb > 2 ? 0.2 : 0.75})`;
      box(g, x - r * 2.2, y, r * 4.4, r * 1.2, r * 0.6, col);
      box(g, x - r * 1.1, y - r * 0.9, r * 2.2, r * 1.6, r * 0.8, col);
    }
  }

  private paintCrane(g: G): void {
    const u = this.u, [c, dark] = this.style.crane, armY = this.px(0, this.armY)[1];
    const mx = Math.min(this.W - u * 0.46, this.cx + 3.05 * u), foot = this.px(0, -PAD_H)[1];
    const mast = u * 0.36;
    box(g, mx - mast / 2, armY, mast, foot - armY, 0, dark);
    box(g, mx - mast / 2 + u * 0.06, armY, mast - u * 0.12, foot - armY, 0, c);
    g.strokeStyle = dark;
    g.lineWidth = u * 0.05;
    const phase = ((this.armY % 0.5) + 0.5) % 0.5;
    for (let y = armY - (0.5 - phase) * u; y < Math.min(foot, this.H); y += u * 0.5) {
      g.beginPath();
      g.moveTo(mx - mast / 2, y);
      g.lineTo(mx + mast / 2, y + u * 0.25);
      g.lineTo(mx - mast / 2, y + u * 0.5);
      g.stroke();
    }
    // Arm.
    const left = Math.max(-10, this.cx - 3.2 * u);
    box(g, left, armY - u * 0.13, mx - left + u * 0.5, u * 0.26, u * 0.08, c);
    box(g, left, armY + u * 0.04, mx - left + u * 0.5, u * 0.09, u * 0.04, dark);
    // Cab with a face that follows the load.
    const cx = mx - u * 0.02, cy = armY - u * 0.12;
    box(g, cx - u * 0.42, cy - u * 0.42, u * 0.84, u * 0.8, u * 0.16, c);
    const giraffe = this.style.craneFace === "giraffe", robot = this.style.craneFace === "robot";
    if (giraffe) {
      for (const [dx, dy] of [[-0.28, 0.2], [0.26, -0.26], [0.24, 0.22]]) el(g, cx + dx * u, cy + dy * u, u * 0.09, u * 0.07, dark);
      for (const k of [-0.18, 0.18]) box(g, cx + k * u - u * 0.03, cy - u * 0.66, u * 0.06, u * 0.28, 0, dark), el(g, cx + k * u, cy - u * 0.68, u * 0.07, u * 0.07, dark);
    }
    if (robot) box(g, cx - u * 0.02, cy - u * 0.62, u * 0.04, u * 0.22, 0, dark), el(g, cx, cy - u * 0.64, u * 0.07, u * 0.07, "#ff4d5e");
    box(g, cx - u * 0.33, cy - u * 0.3, u * 0.66, u * 0.4, u * 0.1, robot ? "#20305c" : "#eafaff");
    const look = Math.max(-1, Math.min(1, (this.scene.x - 2) / 3)) * u * 0.05;
    for (const k of [-0.14, 0.14]) el(g, cx + k * u + look, cy - u * 0.09, u * 0.06, u * 0.08, robot ? "#7bffdf" : "#22304f");
    box(g, cx - u * 0.1 + look, cy + u * 0.17, u * 0.2, u * 0.05, u * 0.02, dark);
  }

  /** Draw in world units, y up, with the origin at (x, y) turned by a. */
  private world(g: G, x: number, y: number, a: number, fn: () => void): void {
    const [px, py] = this.px(x, y);
    g.save();
    g.translate(px, py);
    g.scale(this.u, -this.u);
    g.rotate(a);
    fn();
    g.restore();
  }

  private paintTower(g: G): void {
    const t = this.scene.tower;
    if (!t) return;
    const pad = t.world.bodies[0];
    const w = t.padW;
    this.world(g, pad.x, pad.y, pad.a, () => {
      if (t.rock) {
        poly(g, [-w / 2 - 0.5, 0.12, w / 2 + 0.5, 0.12, w / 2 + 0.2, -0.6, -w / 2 - 0.2, -0.6], "#e8553f");
        box(g, -w / 2 - 0.5, -0.02, w + 1, 0.14, 0.05, "#ffffff");
      }
      box(g, -w / 2, -PAD_H / 2, w, PAD_H, 0.08, "#8b93b8");
      box(g, -w / 2, PAD_H / 2 - 0.13, w, 0.13, 0.05, "#c8cfec");
      const n = Math.max(4, Math.round(w / 0.3));
      for (let i = 0; i < n; i += 2) box(g, -w / 2 + (i * w) / n, -PAD_H / 2 + 0.04, w / n, 0.1, 0, "#ffd21f");
    });
    if (t.rock) {
      const y = this.px(0, -PAD_H - 0.1)[1];
      for (let i = -1; i < 9; i++) el(g, i * this.u * 0.9 + ((this.time * 14) % (this.u * 0.9)), y + this.u * 0.2, this.u * 0.55, this.u * 0.22, i % 2 ? "#38b6e8" : "#2a9bd1");
    }
    for (const p of t.pieces) {
      const at = t.where(p), load = this.scene.loads.get(p.k);
      if (!at || !load) continue;
      this.world(g, at.x, at.y, at.a, () => drawLoad(g, load.shape.id, load.flip, { time: this.time, sway: p.live && p.settled ? t.sway(p) * (load.flip ? -1 : 1) : 0, air: p.air > 0 || (!!p.lift && !p.settled) }));
      if (p.lost) {
        // Dizzy stars.
        const [x, y] = this.px(at.x, at.y + 0.6);
        for (let i = 0; i < 3; i++) el(g, x + Math.cos(this.time * 6 + i * 2.1) * this.u * 0.5, y - this.u * 0.4 + Math.sin(this.time * 6 + i * 2.1) * this.u * 0.14, 5, 5, "#ffe45c");
      }
    }
    if (this.scene.ropes && t.pieces.some((p) => p.settled)) {
      const top = this.px(0, t.top()), l = this.px(-w / 2 - 0.9, -PAD_H), r = this.px(w / 2 + 0.9, -PAD_H);
      g.strokeStyle = "#fff3c9";
      g.lineWidth = 3;
      for (const e of [l, r]) {
        g.beginPath();
        g.moveTo(top[0], top[1] + this.u * 0.3);
        g.lineTo(e[0], e[1]);
        g.stroke();
      }
    }
  }

  private paintHang(g: G): void {
    const s = this.scene, load = s.hang;
    if (!load) {
      // An empty hook on its way back.
      const [x, y] = this.px(s.x, this.armY);
      this.paintHook(g, x, y, y + this.u * 0.5);
      return;
    }
    const size = sizeOf(load.shape), y = this.hangY;
    if (s.laser) this.paintLaser(g, s.laser, y);
    const [x, armY] = this.px(s.x, this.armY), top = this.px(0, y + size.h)[1];
    const hook = Math.max(armY + this.u * 0.2, top - this.u * 0.34);
    g.strokeStyle = "#5a4a3a";
    g.lineWidth = 2.5;
    const half = Math.min(size.w * 0.38, 0.8) * this.u;
    g.beginPath();
    g.moveTo(x - half, top + 3);
    g.lineTo(x, hook);
    g.lineTo(x + half, top + 3);
    g.stroke();
    this.paintHook(g, x, armY, hook);
    this.world(g, s.x, y, 0, () => {
      drawLoad(g, load.shape.id, load.flip, { time: this.time, sway: 0, air: true });
      if (load.shape.heavy) drawHeavy(g, load.shape.heavy * (load.flip ? -1 : 1), size.h * 0.5);
    });
  }

  private paintHook(g: G, x: number, armY: number, hook: number): void {
    const u = this.u;
    box(g, x - u * 0.24, armY - u * 0.08, u * 0.48, u * 0.24, u * 0.07, this.style.crane[1]);
    g.strokeStyle = "#5a4a3a";
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(x, armY + u * 0.12);
    g.lineTo(x, hook);
    g.stroke();
    box(g, x - u * 0.13, hook - u * 0.12, u * 0.26, u * 0.2, u * 0.07, this.style.hook);
  }

  private paintLaser(g: G, l: { at: number; sweet: number | null; window: number }, y: number): void {
    const from = this.px(l.at, y)[1], to = this.px(0, 0)[1];
    if (l.sweet !== null) {
      const [x] = this.px(l.sweet, 0), w = l.window * this.u, near = Math.abs(l.at - l.sweet) <= l.window;
      g.fillStyle = near ? "rgba(80,255,150,0.5)" : "rgba(80,255,150,0.26)";
      g.fillRect(x - w, from, w * 2, to - from);
    }
    const [x] = this.px(l.at, 0);
    g.strokeStyle = "rgba(255,50,80,0.85)";
    g.lineWidth = 2.5;
    g.setLineDash([8, 6]);
    g.beginPath();
    g.moveTo(x, from);
    g.lineTo(x, to);
    g.stroke();
    g.setLineDash([]);
  }

  private paintSock(g: G): void {
    const w = this.scene.wind, f = Math.sign(w), k = Math.min(1, Math.abs(w) / 3), x = this.W / 2, y = this.safe.top + 58;
    // Streaks across the drop, and an arrow with the wind's strength.
    g.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 7; i++) {
      const sx = (((i * 131 + this.time * 160 * f * (0.5 + k)) % this.W) + this.W) % this.W;
      box(g, sx, this.safe.top + 90 + ((i * 67) % 210), 34 + 30 * k, 3, 1.5, "rgba(255,255,255,0.5)");
    }
    const n = k > 0.75 ? 3 : k > 0.5 ? 2 : 1;
    box(g, x - 46, y - 13, 92, 26, 13, "rgba(255,255,255,0.92)");
    for (let i = 0; i < n; i++) {
      const cx = x + (i - (n - 1) / 2) * 22 + Math.sin(this.time * 6) * 2 * f;
      poly(g, [cx - 8 * f, y - 8, cx + 8 * f, y, cx - 8 * f, y + 8], "#ff7a1a");
    }
  }

  private paintLevel(g: G, dt: number): void {
    const s = this.scene, x = this.W / 2, y = this.safe.top + 18, w = Math.min(190, this.W * 0.5), h = 26;
    this.bubble += (s.balance - this.bubble) * (1 - Math.exp(-dt * 6));
    const b = Math.max(-1, Math.min(1, this.bubble)), bad = Math.abs(b) > 0.7;
    box(g, x - w / 2 - 6, y - h / 2 - 5, w + 12, h + 10, 12, "#ffffff");
    box(g, x - w / 2, y - h / 2, w, h, h / 2, "#ff8f8f");
    box(g, x - w * 0.36, y - h / 2, w * 0.72, h, 0, "#ffd966");
    box(g, x - w * 0.18, y - h / 2, w * 0.36, h, 0, "#7be37b");
    box(g, x - w / 2 + 8, y - h / 2 + 3, w - 16, 5, 3, "rgba(255,255,255,0.6)");
    for (const k of [-0.18, 0.18]) box(g, x + k * w - (this.bolder ? 2 : 1), y - h / 2, this.bolder ? 4 : 2, h, 0, "#1e2f63");
    const bx = x + b * (w / 2 - 13) + (bad ? Math.sin(this.time * 30) * 1.5 : 0);
    el(g, bx, y, 13, 10.5, this.bolder ? "#1e2f63" : "#ffffff");
    el(g, bx, y, 10.5, 8, bad ? "#ff4d5e" : "#eafff0");
    el(g, bx - 4, y - 3, 3, 2, "#ffffff");
  }

  private paintQueue(g: G): void {
    this.scene.queue.slice(0, 2).forEach((load, i) => {
      const s = i ? 44 : 60, x = 10, y = this.safe.top + 4 + i * 65;
      box(g, x, y, s, s, 12, i ? "rgba(255,255,255,0.75)" : "rgba(255,255,255,0.95)");
      const z = sizeOf(load.shape), k = Math.min((s - 10) / z.w, (s - 12) / Math.max(z.h, load.shape.balloon ? 2.7 : 0));
      const flip = load.flip ? -1 : 1;
      g.save();
      g.translate(x + s / 2, y + s / 2 + ((load.shape.balloon ? 2.6 : z.h) * k) / 2);
      g.scale(k, -k);
      drawLoad(g, load.shape.id, load.flip, { time: this.time, sway: 0, air: true });
      if (load.shape.heavy) drawHeavy(g, load.shape.heavy * flip, z.h * 0.5, 4.5 / k);
      g.restore();
    });
  }

  private paintDone(g: G, ground: number): void {
    const t = this.done, b = buildingById(this.scene.building);
    const f = Math.min(1, Math.max(0, (t - 0.25) / 0.45));
    if (t > 0.25 && f < 1 && Math.random() < 0.6) this.burst((Math.random() - 0.5) * 2.4, Math.random() * Math.min(6, this.doneTop), 6, ["#ffffff", "#ffe45c", "#ff9ecb", "#8fe3ff"], 180);
    if (f > 0) {
      const back = 1 + Math.sin(f * Math.PI) * 0.18;
      const s = Math.min((ground - this.safe.top - 16) / (bodyHeight(b) + 0.85), (this.W * 0.56) / b.w, 150);
      g.save();
      g.translate(this.W / 2, ground);
      g.scale(f * (2 - back), f * back);
      drawBuilding(g, b.id, 0, 0, s, { time: this.time, resident: true, wave: true, party: this.party });
      g.restore();
    }
    if (t > 2.1 && this.doneFn) {
      const fn = this.doneFn;
      this.doneFn = null;
      fn();
    }
  }

  private paintSparks(g: G, dt: number): void {
    const h = this.hintAt;
    if (h && this.done < 0) {
      h.t += dt;
      const [x, y] = this.px(h.x, h.y), k = this.u * 0.16;
      g.globalAlpha = Math.max(0, Math.min(1, (1.3 - h.t) * 3));
      poly(g, [x - k, y - k * 2.2, x + k, y - k * 2.2, x, y - k * 0.4], "#39e06f");
      box(g, x - k * 0.35, y - k * 5, k * 0.7, k * 3, k * 0.3, "#39e06f");
      g.globalAlpha = 1;
      if (h.t > 1.3) this.hintAt = null;
    }
    this.sparks = this.sparks.filter((p) => {
      p.t += dt;
      if (p.t > p.life) return false;
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      g.globalAlpha = 1 - p.t / p.life;
      el(g, p.x, p.y, p.size / 2, p.size / 2, p.col);
      return true;
    });
    this.words = this.words.filter((w) => {
      w.t += dt;
      if (w.t > 1) return false;
      const [x, y] = this.px(w.x, w.y), k = Math.min(1, w.t * 7);
      g.globalAlpha = w.t > 0.7 ? (1 - w.t) / 0.3 : 1;
      g.font = `800 ${Math.round(28 * k)}px "Baloo 2", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      const half = g.measureText(w.text).width / 2 + 8, cx = Math.max(half, Math.min(this.W - half, x)), cy = y - w.t * 34;
      g.lineJoin = "round";
      g.lineWidth = 6;
      g.strokeStyle = "#1e2f63";
      g.strokeText(w.text, cx, cy);
      g.fillStyle = w.col;
      g.fillText(w.text, cx, cy);
      return true;
    });
    g.globalAlpha = 1;
  }

  /** For the coach's pointing hand: a client point in the middle of the drop. */
  dropPoint(): { x: number; y: number } {
    const r = this.c.getBoundingClientRect(), [x, y] = this.px(0, this.hangY - 1);
    return { x: r.left + x, y: r.top + y };
  }

  static readonly reach = REACH;
}
