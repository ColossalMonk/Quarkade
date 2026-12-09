// The board view (DESIGN.md §2): a night sky, the wooden board with its holes, brass hooks, and the
// light strings between them. Animations follow the rules' events. World units: one lattice step is
// 1; x grows to the right and y grows upwards, so lattice row r sits at y = -r.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { Board, GameEvent, P } from "../logic/rules.ts";
import { hookActive, hookStrings, isLocked } from "../logic/rules.ts";
import { COLORS } from "../data/colors.ts";
import { createBoardMaterial, createSkyMaterial, createStringMaterial } from "./materials.ts";

const MARGIN = 0.75;
const LIFT = 0.55;

export interface BoardStyle {
  top: string;
  bottom: string;
  wood: string;
  glow: string;
}

interface SegV {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  ka: number;
  kb: number;
}

interface StringV {
  segs: SegV[];
  sym: THREE.Sprite | null;
  /** Offset while floating away. */
  lift: number;
  gone: boolean;
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textTexture(text: string, opts: { bg?: string; fg?: string } = {}): THREE.CanvasTexture {
  return canvasTexture(96, (g, s) => {
    if (opts.bg) {
      g.fillStyle = opts.bg;
      g.beginPath();
      g.arc(s / 2, s / 2, s * 0.46, 0, Math.PI * 2);
      g.fill();
    }
    g.font = `bold ${Math.round(s * 0.6)}px "Baloo 2", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = opts.fg ?? "#000";
    g.fillText(text, s / 2, s / 2 + s * 0.04);
  });
}

function glowTexture(): THREE.CanvasTexture {
  return canvasTexture(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.6)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  });
}

function holeTexture(): THREE.CanvasTexture {
  return canvasTexture(64, (g, s) => {
    g.fillStyle = "rgba(255,220,160,0.22)";
    g.beginPath();
    g.arc(s / 2, s / 2, s * 0.42, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#120c0a";
    g.beginPath();
    g.arc(s / 2, s / 2 + 1, s * 0.3, 0, Math.PI * 2);
    g.fill();
  });
}

function hookTexture(kind: "hook" | "nail" | "shared"): THREE.CanvasTexture {
  return canvasTexture(96, (g, s) => {
    const r = kind === "shared" ? s * 0.42 : s * 0.34;
    const grad = g.createRadialGradient(s * 0.4, s * 0.38, r * 0.1, s / 2, s / 2, r);
    grad.addColorStop(0, "#fff2c0");
    grad.addColorStop(0.45, kind === "nail" ? "#a8a8b0" : "#e0b050");
    grad.addColorStop(1, kind === "nail" ? "#55555e" : "#8a5a18");
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.arc(s / 2 + 3, s / 2 + 4, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = grad;
    g.beginPath();
    g.arc(s / 2, s / 2, r, 0, Math.PI * 2);
    g.fill();
    if (kind === "nail") {
      g.fillStyle = "#3a3a42";
      g.beginPath();
      g.arc(s / 2, s / 2, r * 0.35, 0, Math.PI * 2);
      g.fill();
    } else {
      g.strokeStyle = "rgba(70,40,10,0.7)";
      g.lineWidth = s * 0.05;
      g.beginPath();
      g.arc(s / 2, s / 2, r * 0.48, 0, Math.PI * 2);
      g.stroke();
    }
  });
}

function postTexture(): THREE.CanvasTexture {
  return canvasTexture(128, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s * 0.42, 0, s / 2, s * 0.42, s * 0.5);
    grad.addColorStop(0, "rgba(255,230,160,0.85)");
    grad.addColorStop(1, "rgba(255,200,120,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "#1c1c24";
    g.fillRect(s * 0.47, s * 0.45, s * 0.06, s * 0.45);
    g.beginPath();
    g.moveTo(s * 0.36, s * 0.32);
    g.lineTo(s * 0.64, s * 0.32);
    g.lineTo(s * 0.58, s * 0.5);
    g.lineTo(s * 0.42, s * 0.5);
    g.closePath();
    g.fill();
    g.fillStyle = "#ffe9a8";
    g.fillRect(s * 0.43, s * 0.35, s * 0.14, s * 0.12);
    g.fillStyle = "#1c1c24";
    g.beginPath();
    g.arc(s / 2, s * 0.3, s * 0.05, 0, Math.PI * 2);
    g.fill();
  });
}

const spriteMat = (map: THREE.Texture, opts: { color?: string; opacity?: number; additive?: boolean } = {}) =>
  new THREE.SpriteMaterial({
    map,
    color: opts.color ?? "#ffffff",
    opacity: opts.opacity ?? 1,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });

export class BoardView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room around the board (world units). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Colour-blind symbols on the strings. */
  symbols = false;
  /** Bulb style from the shop: 0 classic, 1 stars, 2 lanterns, 3 hearts. */
  bulb = 0;
  /** Trail left by a string floating away: "fireflies" or an emoji. */
  trail = "fireflies";
  private glowColor = new THREE.Color("#ffb35a");
  private board: Board | null = null;
  private skyMat = createSkyMaterial();
  private sky: THREE.Mesh;
  private boardMat = createBoardMaterial();
  private boardMesh: THREE.Mesh;
  private layer = new THREE.Group();
  private fx = new THREE.Group();
  private holes = new Map<number, THREE.Sprite>();
  private hooks: THREE.Sprite[] = [];
  private badges: Array<THREE.Sprite | null> = [];
  private strings: StringV[] = [];
  private sparks: THREE.Sprite[] = [];
  private hookPos: THREE.Vector2[] = [];
  private hookAlpha: number[] = [];
  /** How far a hook has floated up with its string. */
  private hookLift: number[] = [];
  private texCache = new Map<string, THREE.Texture>();
  private safe = { top: 100, bottom: 110 };
  private viewW = 400;
  private viewH = 700;
  private time = 0;
  private hover = -1;
  private hoverRing: THREE.Sprite;
  private hint: THREE.Group = new THREE.Group();
  private hintUntil = 0;
  private dragHook = -1;
  private selected = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 0, 10);
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.skyMat);
    this.sky.renderOrder = -10;
    this.boardMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.boardMat);
    this.boardMesh.renderOrder = -5;
    this.hoverRing = new THREE.Sprite(spriteMat(this.tex("glow", glowTexture), { color: "#fff0b0", opacity: 0, additive: true }));
    this.hoverRing.renderOrder = 1;
    this.hoverRing.scale.setScalar(0.9);
    this.hint.renderOrder = 6;
    this.scene.add(this.sky, this.boardMesh, this.layer, this.hoverRing, this.hint, this.fx);
  }

  private tex(key: string, make: () => THREE.Texture): THREE.Texture {
    let t = this.texCache.get(key);
    if (!t) {
      t = make();
      this.texCache.set(key, t);
    }
    return t;
  }

  // ---------------------------------------------------------------- layout

  resize(w: number, h: number): void {
    this.renderer.setSize(w, h, false);
    this.viewW = w;
    this.viewH = h;
    this.fit();
  }

  setSafeArea(top: number, bottom: number): void {
    this.safe = { top, bottom };
    this.fit();
  }

  private get size(): { w: number; h: number } {
    return { w: this.board?.def.w ?? 4, h: this.board?.def.h ?? 5 };
  }

  private fit(): void {
    const fp = this.framePad;
    const { w, h } = this.size;
    const [x0, y0, x1, y1] = [-MARGIN - 0.25 - fp.left, -(h - 1) - MARGIN - 0.25 - fp.bottom, w - 1 + MARGIN + 0.25 + fp.right, MARGIN + 0.25 + fp.top];
    const cw = this.viewW;
    const ch = this.viewH;
    const usableH = Math.max(80, ch - this.safe.top - this.safe.bottom);
    const scale = Math.max((x1 - x0) / cw, (y1 - y0) / usableH);
    const halfW = (cw * scale) / 2;
    const halfH = (ch * scale) / 2;
    const cx = (x0 + x1) / 2;
    const cyPx = this.safe.top + usableH / 2;
    const cy = (y0 + y1) / 2 + (cyPx - ch / 2) * scale;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = cy + halfH;
    this.camera.bottom = cy - halfH;
    this.camera.updateProjectionMatrix();
    this.sky.scale.set(halfW * 2 + 2, halfH * 2 + 2, 1);
    this.sky.position.set(cx, cy, -5);
  }

  applyStyle(s: BoardStyle): void {
    const u = this.skyMat.uniforms;
    (u.uTop.value as THREE.Color).set(s.top);
    (u.uBottom.value as THREE.Color).set(s.bottom);
    (u.uGlow.value as THREE.Color).set(s.glow);
    (this.boardMat.uniforms.uWood.value as THREE.Color).set(s.wood);
    this.glowColor.set(s.glow);
  }

  /** World position of a lattice point. */
  ptWorld(pt: number): THREE.Vector2 {
    const w = this.size.w;
    return new THREE.Vector2(pt % w, -Math.floor(pt / w));
  }

  worldToClient(x: number, y: number): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(x, y, 0).project(this.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  clientToWorld(cx: number, cy: number): THREE.Vector2 {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0).unproject(this.camera);
    return new THREE.Vector2(v.x, v.y);
  }

  hookClient(k: number): { x: number; y: number } | null {
    const p = this.hookPos[k];
    return p ? this.worldToClient(p.x, p.y) : null;
  }

  ptClient(pt: number): { x: number; y: number } {
    const p = this.ptWorld(pt);
    return this.worldToClient(p.x, p.y);
  }

  /** Midpoint of a string's first run (for tips). */
  stringClient(s: number): { x: number; y: number } | null {
    const b = this.board;
    if (!b) return null;
    const st = b.def.strings[s];
    const a = this.hookPos[st.k[0]];
    const c = this.hookPos[st.k[1]];
    return this.worldToClient((a.x + c.x) / 2, (a.y + c.y) / 2);
  }

  // ---------------------------------------------------------------- build

  build(b: Board): void {
    this.board = b;
    this.tweens.finishAll();
    for (const s of this.strings) for (const sg of s.segs) sg.mat.dispose();
    this.layer.clear();
    this.fx.clear();
    this.hint.clear();
    this.holes.clear();
    this.hooks = [];
    this.badges = [];
    this.strings = [];
    this.sparks = [];
    const { w, h } = this.size;
    const bw = w - 1 + MARGIN * 2;
    const bh = h - 1 + MARGIN * 2;
    this.boardMesh.scale.set(bw, bh, 1);
    this.boardMesh.position.set((w - 1) / 2, -(h - 1) / 2, -4);
    this.boardMat.uniforms.uSize.value.set(bw, bh);
    // Holes and lamp posts.
    for (const pt of b.def.holes) {
      const s = new THREE.Sprite(spriteMat(this.tex("hole", holeTexture)));
      s.scale.setScalar(0.38);
      const p = this.ptWorld(pt);
      s.position.set(p.x, p.y, 0);
      s.renderOrder = 0;
      this.holes.set(pt, s);
      this.layer.add(s);
    }
    for (const pt of b.def.posts ?? []) {
      const s = new THREE.Sprite(spriteMat(this.tex("post", postTexture)));
      s.scale.setScalar(1.05);
      const p = this.ptWorld(pt);
      s.position.set(p.x, p.y + 0.12, 0);
      s.renderOrder = 1;
      this.layer.add(s);
    }
    // Strings: one quad per run.
    const hs = hookStrings(b.def);
    b.def.strings.forEach((st, si) => {
      const segs: SegV[] = [];
      for (let i = 0; i + 1 < st.k.length; i++) {
        const mat = createStringMaterial();
        (mat.uniforms.uColor.value as THREE.Color).set(COLORS[st.c].hex);
        mat.uniforms.uBulb.value = this.bulb;
        mat.uniforms.uSpan.value.set(i / (st.k.length - 1), (i + 1) / (st.k.length - 1));
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
        mesh.renderOrder = 2;
        this.layer.add(mesh);
        segs.push({ mesh, mat, ka: st.k[i], kb: st.k[i + 1] });
      }
      let sym: THREE.Sprite | null = null;
      if (this.symbols) {
        sym = new THREE.Sprite(spriteMat(this.tex(`sym${st.c}`, () => textTexture(COLORS[st.c].symbol, { bg: COLORS[st.c].hex, fg: "#fff" }))));
        sym.scale.setScalar(0.28);
        sym.renderOrder = 5;
        this.layer.add(sym);
      }
      this.strings.push({ segs, sym, lift: 0, gone: false });
    });
    // Hooks and their badges.
    b.def.hooks.forEach((hk, k) => {
      const kind = hk.nail ? "nail" : hs[k].length > 1 ? "shared" : "hook";
      const s = new THREE.Sprite(spriteMat(this.tex(`hook-${kind}`, () => hookTexture(kind))));
      s.scale.setScalar(kind === "shared" ? 0.5 : 0.42);
      s.renderOrder = 4;
      this.layer.add(s);
      this.hooks.push(s);
      let badge: THREE.Sprite | null = null;
      if (hk.lock !== undefined) {
        badge = new THREE.Sprite(spriteMat(this.tex(`lock${hk.lock}`, () => textTexture("🔒", { bg: COLORS[hk.lock!].hex }))));
        badge.scale.setScalar(0.3);
        badge.renderOrder = 5;
        this.layer.add(badge);
      }
      this.badges.push(badge);
    });
    this.hookPos = b.at.map((pt) => this.ptWorld(pt));
    this.hookAlpha = b.def.hooks.map(() => 1);
    this.hookLift = b.def.hooks.map(() => 0);
    this.fit();
    this.sync(b);
  }

  /** Snap everything to the board's state (after undo, restart or a finished animation). */
  sync(b: Board): void {
    this.board = b;
    this.dragHook = -1;
    this.selected = -1;
    this.hoverRing.material.opacity = 0;
    b.at.forEach((pt, k) => {
      this.hookPos[k] = this.ptWorld(pt);
      this.hookAlpha[k] = hookActive(b, k) ? 1 : 0;
      this.hookLift[k] = 0;
    });
    this.strings.forEach((sv, i) => {
      sv.gone = b.lit[i];
      sv.lift = 0;
      for (const sg of sv.segs) {
        sg.mat.uniforms.uLit.value = 0;
        sg.mat.uniforms.uFade.value = b.lit[i] ? 0 : 1;
        sg.mat.uniforms.uHot.value = 0;
        sg.mesh.visible = !b.lit[i];
      }
    });
    this.showSparks([]);
  }

  /** Crossing sparks (lattice units); the controller passes tangles(board, true).points. */
  showSparks(points: P[]): void {
    for (const s of this.sparks) s.removeFromParent();
    this.sparks = [];
    for (const p of points) {
      const s = new THREE.Sprite(spriteMat(this.tex("glow", glowTexture), { color: "#ff3a4a", opacity: 0.75, additive: true }));
      s.scale.setScalar(0.42);
      s.position.set(p.x, -p.y, 0);
      s.renderOrder = 3;
      this.layer.add(s);
      this.sparks.push(s);
    }
  }

  /** Strings that would light if the drag ended here glow warmly. */
  setHot(strings: number[]): void {
    this.strings.forEach((sv, i) => {
      for (const sg of sv.segs) sg.mat.uniforms.uHot.value = strings.includes(i) ? 1 : 0;
    });
  }

  // ---------------------------------------------------------------- picking and dragging

  /** The active hook nearest the pointer, or -1. */
  pickHook(cx: number, cy: number): number {
    const b = this.board;
    if (!b) return -1;
    const w = this.clientToWorld(cx, cy);
    let best = -1;
    let bestD = 0.62;
    b.def.hooks.forEach((_, k) => {
      if (!hookActive(b, k)) return;
      const d = this.hookPos[k].distanceTo(w);
      if (d < bestD) {
        bestD = d;
        best = k;
      }
    });
    return best;
  }

  /** The unlit string whose cord passes nearest the pointer (for the Scissors), or -1. */
  pickString(cx: number, cy: number): number {
    const b = this.board;
    if (!b) return -1;
    const w = this.clientToWorld(cx, cy);
    let best = -1;
    let bestD = 0.35;
    b.def.strings.forEach((st, s) => {
      if (b.lit[s]) return;
      for (let i = 0; i + 1 < st.k.length; i++) {
        const a = this.hookPos[st.k[i]];
        const c = this.hookPos[st.k[i + 1]];
        const ab = c.clone().sub(a);
        const t = Math.max(0, Math.min(1, w.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq())));
        const d = a.clone().addScaledVector(ab, t).distanceTo(w);
        if (d < bestD) {
          bestD = d;
          best = s;
        }
      }
    });
    return best;
  }

  /** A selected hook (tap-to-move, or the Swap's first pick) glows. */
  select(k: number): void {
    this.selected = k;
  }

  /** The hole nearest a world point (within reach), or -1. */
  holeNear(w: THREE.Vector2, reach = 0.6): number {
    const b = this.board;
    if (!b) return -1;
    let best = -1;
    let bestD = reach;
    for (const pt of b.def.holes) {
      const d = this.ptWorld(pt).distanceTo(w);
      if (d < bestD) {
        bestD = d;
        best = pt;
      }
    }
    return best;
  }

  holeAtClient(cx: number, cy: number, reach = 0.6): number {
    return this.holeNear(this.clientToWorld(cx, cy), reach);
  }

  /** While dragging: the hook floats a little above the finger. Returns the world point under it. */
  dragTo(k: number, cx: number, cy: number, touch: boolean): THREE.Vector2 {
    this.dragHook = k;
    const w = this.clientToWorld(cx, cy);
    if (touch) w.y += LIFT;
    this.hookPos[k] = w;
    return w;
  }

  /** Highlight a hole (the drop target), or none with -1. */
  setHover(pt: number): void {
    this.hover = pt;
    if (pt < 0) {
      this.hoverRing.material.opacity = 0;
      return;
    }
    const p = this.ptWorld(pt);
    this.hoverRing.position.set(p.x, p.y, 0);
    this.hoverRing.material.opacity = 0.75;
  }

  /** A drag that didn't land: the hook springs back. */
  cancelDrag(k: number): void {
    const b = this.board;
    this.dragHook = -1;
    this.setHover(-1);
    if (!b) return;
    const from = this.hookPos[k].clone();
    const to = this.ptWorld(b.at[k]);
    void this.tweens.to(0.18, (t) => this.hookPos[k].copy(from.clone().lerp(to, t)), { ease: ease.outQuad });
  }

  /** The Spark: the hook pulses and a dotted trail leads to its hole. */
  showHint(k: number, pt: number, seconds = 3.5): void {
    this.hint.clear();
    const a = this.hookPos[k];
    const b = this.ptWorld(pt);
    const n = Math.max(3, Math.round(a.distanceTo(b) / 0.3));
    for (let i = 0; i <= n; i++) {
      const s = new THREE.Sprite(spriteMat(this.tex("glow", glowTexture), { color: "#fff2a0", opacity: 0.9, additive: true }));
      s.scale.setScalar(i === 0 || i === n ? 0.85 : 0.22);
      const p = a.clone().lerp(b, i / n);
      s.position.set(p.x, p.y, 0);
      this.hint.add(s);
    }
    this.hintUntil = this.time + seconds;
  }

  clearHint(): void {
    this.hint.clear();
  }

  // ---------------------------------------------------------------- animation

  /** Play a move's events, then settle on the board. */
  async play(events: GameEvent[], after: Board, onEvent?: (ev: GameEvent) => void): Promise<void> {
    this.setHover(-1);
    this.setHot([]);
    this.showSparks([]);
    this.clearHint();
    const moves = events.filter((e) => e.t === "move" || e.t === "swap");
    for (const ev of moves) {
      onEvent?.(ev);
      const pairs: Array<[number, number]> = ev.t === "move" ? [[ev.hook, ev.to]] : [[ev.a, after.at[ev.a]], [ev.b, after.at[ev.b]]];
      await Promise.all(
        pairs.map(([k, pt]) => {
          const from = this.hookPos[k].clone();
          const to = this.ptWorld(pt);
          const dur = Math.min(0.3, 0.08 + from.distanceTo(to) * 0.06);
          return this.tweens.to(dur, (t) => this.hookPos[k].copy(from.clone().lerp(to, t)), { ease: ease.outQuad });
        }),
      );
    }
    this.dragHook = -1;
    // Strings light up round by round (a cascade), then float away.
    const lights = events.filter((e): e is Extract<GameEvent, { t: "light" | "cut" }> => e.t === "light" || e.t === "cut");
    const rounds = new Map<number, number[]>();
    for (const e of lights) {
      const r = e.t === "light" ? e.round : 0;
      rounds.set(r, [...(rounds.get(r) ?? []), e.s]);
    }
    const pending: Promise<void>[] = [];
    let order = 0;
    for (const r of [...rounds.keys()].sort((a, b) => a - b)) {
      const group = rounds.get(r)!;
      await this.tweens.wait(r === 0 ? 0.05 : 0.22);
      for (const s of group) {
        const ev = lights.find((e) => e.s === s)!;
        onEvent?.({ ...ev, t: ev.t, round: order } as GameEvent);
        order++;
        pending.push(this.lightUp(s, after));
      }
    }
    await Promise.all(pending);
    this.sync(after);
  }

  private async lightUp(s: number, after: Board): Promise<void> {
    const sv = this.strings[s];
    const st = after.def.strings[s];
    await this.tweens.to(0.38, (t) => {
      for (const sg of sv.segs) sg.mat.uniforms.uLit.value = t * 1.15;
    });
    this.spawnTrail(s);
    // Hooks that held only lit strings float away with the string.
    const leaving = st.k.filter((k) => !hookActive(after, k));
    await this.tweens.to(
      0.85,
      (t) => {
        sv.lift = t * 2.4;
        for (const sg of sv.segs) sg.mat.uniforms.uFade.value = 1 - t;
        for (const k of leaving) {
          this.hookLift[k] = sv.lift;
          this.hookAlpha[k] = 1 - t;
        }
      },
      { ease: ease.inQuad },
    );
    sv.gone = true;
  }

  private spawnTrail(s: number): void {
    const sv = this.strings[s];
    const fire = this.trail === "fireflies";
    const map = fire ? this.tex("glow", glowTexture) : this.tex(`trail${this.trail}`, () => textTexture(this.trail));
    for (const sg of sv.segs) {
      const a = this.hookPos[sg.ka];
      const b = this.hookPos[sg.kb];
      const n = Math.max(2, Math.round(a.distanceTo(b) * 2));
      for (let i = 0; i < n; i++) {
        const p = a.clone().lerp(b, (i + Math.random()) / n);
        const m = spriteMat(map, { color: fire ? "#fff4a0" : "#ffffff", additive: fire });
        const sp = new THREE.Sprite(m);
        const size = fire ? 0.22 : 0.26;
        sp.scale.setScalar(size);
        sp.position.set(p.x, p.y, 0);
        sp.renderOrder = 6;
        this.fx.add(sp);
        const dx = (Math.random() - 0.5) * 0.8;
        const dy = 0.6 + Math.random() * 1.2;
        const delay = Math.random() * 0.25;
        void this.tweens
          .to(
            1.1,
            (t) => {
              sp.position.set(p.x + dx * t + Math.sin(t * 9 + i) * 0.05, p.y + dy * t, 0);
              m.opacity = t < 0.2 ? t * 5 : 1 - (t - 0.2) / 0.8;
            },
            { delay },
          )
          .then(() => {
            sp.removeFromParent();
            m.dispose();
          });
      }
    }
  }

  /** The board is clear: a burst of sparkles across it. */
  celebrate(): void {
    const { w, h } = this.size;
    const map = this.tex("glow", glowTexture);
    for (let i = 0; i < 40; i++) {
      const m = spriteMat(map, { color: COLORS[i % COLORS.length].hex, additive: true });
      const sp = new THREE.Sprite(m);
      const x = Math.random() * (w - 1);
      const y = -Math.random() * (h - 1);
      sp.position.set(x, y, 0);
      sp.renderOrder = 6;
      this.fx.add(sp);
      void this.tweens
        .to(
          1.2,
          (t) => {
            sp.scale.setScalar(0.2 + Math.sin(t * Math.PI) * 0.5);
            sp.position.y = y + t * 1.5;
            m.opacity = 1 - t;
          },
          { delay: Math.random() * 0.4 },
        )
        .then(() => {
          sp.removeFromParent();
          m.dispose();
        });
    }
  }

  // ---------------------------------------------------------------- frame

  render(dt: number): void {
    this.time += dt;
    this.tweens.update(dt);
    this.skyMat.uniforms.uTime.value = this.time;
    const b = this.board;
    if (b) {
      // Hooks (and their padlocks) where they are now; locks fade once open.
      this.hooks.forEach((s, k) => {
        const p = this.hookPos[k];
        const lifted = k === this.dragHook || k === this.selected;
        s.position.set(p.x, p.y + this.hookLift[k], 0);
        s.scale.setScalar((b.def.hooks[k].nail ? 0.42 : hookStrings(b.def)[k].length > 1 ? 0.5 : 0.42) * (lifted ? 1.25 : 1));
        s.material.opacity = this.hookAlpha[k];
        s.visible = this.hookAlpha[k] > 0.01;
        const badge = this.badges[k];
        if (badge) {
          badge.position.set(p.x + 0.17, p.y + 0.17 + this.hookLift[k], 0);
          badge.visible = s.visible && isLocked(b, k);
        }
      });
      // Strings follow their hooks.
      this.strings.forEach((sv, i) => {
        for (const sg of sv.segs) {
          sg.mesh.visible = !sv.gone;
          if (sv.gone) continue;
          const a = this.hookPos[sg.ka];
          const c = this.hookPos[sg.kb];
          const len = Math.max(0.01, a.distanceTo(c));
          sg.mesh.position.set((a.x + c.x) / 2, (a.y + c.y) / 2 + sv.lift, 0);
          sg.mesh.rotation.z = Math.atan2(c.y - a.y, c.x - a.x) - Math.PI / 2;
          sg.mesh.scale.set(sg.mat.uniforms.uWidth.value, len, 1);
          sg.mat.uniforms.uLen.value = len;
          sg.mat.uniforms.uTime.value = this.time;
        }
        if (sv.sym) {
          const st = b.def.strings[i];
          const a = this.hookPos[st.k[0]];
          const c = this.hookPos[st.k[1]];
          sv.sym.position.set((a.x + c.x) / 2, (a.y + c.y) / 2, 0);
          sv.sym.visible = !sv.gone && !b.lit[i];
        }
      });
      for (const s of this.sparks) s.scale.setScalar(0.38 + 0.08 * Math.sin(this.time * 6));
      this.hoverRing.scale.setScalar(0.85 + 0.08 * Math.sin(this.time * 7));
      if (this.hint.children.length) {
        const fade = Math.max(0, Math.min(1, this.hintUntil - this.time));
        this.hint.children.forEach((c, i) => ((c as THREE.Sprite).material.opacity = fade * (0.55 + 0.45 * Math.sin(this.time * 6 - i * 0.6))));
        if (fade <= 0) this.hint.clear();
      }
    }
    this.renderer.render(this.scene, this.camera);
  }
}
