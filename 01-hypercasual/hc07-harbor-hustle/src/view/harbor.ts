// The harbour view (DESIGN.md §2): water (Koi Out's shader), the stone quay with the passenger queue,
// berth slips, the channel, and the pier lanes with their ferries. Animations follow the rules' events.
// World units: the water's top edge (the quay) is y = 0; everything in the water is below it.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { Board, GameEvent } from "../logic/rules.ts";
import { COLORS } from "../data/colors.ts";
import { createFerryMaterial, createPierMaterial, createWaterMaterial } from "./materials.ts";

const LW = 1.25;
const PAD = 0.3;
const BW = 1.05;
const FW = 0.8;
const GAP = 0.1;
const BERTH_Y = -0.1;
const CHANNEL_Y = -2.05;
const LANE_TOP = -2.55;
const PAX_R = 0.2;

interface FerryV {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  len: number;
  lock: THREE.Sprite | null;
  sym: THREE.Sprite | null;
  q: THREE.Sprite | null;
}

export interface HarborStyle {
  deep: string;
  shallow: string;
  stone: string;
  grass: string;
  wood: string;
}

function emojiTexture(text: string, opts: { bg?: string; fg?: string; size?: number } = {}): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  const s = opts.size ?? 96;
  c.width = c.height = s;
  const g = c.getContext("2d")!;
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
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A passenger seen from above: shoulders in their colour, a head. */
function paxTexture(hex: string, fam: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const one = (x: number, r: number) => {
    g.fillStyle = hex;
    g.beginPath();
    g.ellipse(x, 36, r, r * 0.8, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "rgba(0,0,0,0.25)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#f2c9a0";
    g.beginPath();
    g.arc(x, 31, r * 0.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a3a22";
    g.beginPath();
    g.arc(x, 29, r * 0.42, Math.PI * 1.05, Math.PI * 1.95);
    g.fill();
  };
  if (fam) {
    one(20, 15);
    one(44, 15);
  } else one(32, 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class HarborView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  readonly tweens = new Tweens();
  private board: Board | null = null;
  private water: THREE.Mesh;
  private waterMat: THREE.ShaderMaterial;
  private pierMat = createPierMaterial();
  private props = new THREE.Group();
  private fx = new THREE.Group();
  private ferries: FerryV[] = [];
  private pax: THREE.Sprite[] = [];
  private paxBase = 0;
  private more: THREE.Sprite | null = null;
  private berthMarks: THREE.Object3D[] = [];
  private safe = { top: 100, bottom: 110 };
  private viewW = 400;
  private viewH = 700;
  private time = 0;
  private W = 5;
  private H = 8;
  private texCache = new Map<string, THREE.CanvasTexture>();
  private glowUntil = 0;
  private glowSet = new Set<number>();
  private ripples: THREE.Vector3[] = [];
  private rippleNext = 0;
  /** Press art: extra room around the harbour (world units). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Colour-blind symbols on ferries and passengers. */
  symbols = false;
  /** Ferry paint from the shop: 0 classic, 1 stripes, 2 dots, 3 wood. */
  paint = 0;
  /** Wake left by a full ferry sailing away (an emoji from the shop). */
  wake = "💧";
  /** Queue layout: passengers per row. */
  private perRow = 10;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 0, 10);
    this.waterMat = createWaterMaterial();
    this.ripples = this.waterMat.uniforms.uRipples.value as THREE.Vector3[];
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.waterMat);
    this.water.renderOrder = -10;
    this.scene.add(this.water, this.props, this.fx);
  }

  private tex(key: string, make: () => THREE.CanvasTexture): THREE.CanvasTexture {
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

  /** How many queue rows show above the quay. */
  private get queueRows(): number {
    return 2;
  }

  private fit(): void {
    const fp = this.framePad;
    const top = 0.35 + this.queueRows * (PAX_R * 2.3) + 0.25;
    const [x0, y0, x1, y1] = [-0.35 - fp.left, -this.H - 0.35 - fp.bottom, this.W + 0.35 + fp.right, top + fp.top];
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
    this.water.scale.set(halfW * 2 + 2, halfH * 2 + 2, 1);
    this.water.position.set(cx, cy, -5);
  }

  applyStyle(s: HarborStyle): void {
    const u = this.waterMat.uniforms;
    (u.uDeep.value as THREE.Color).set(s.deep);
    (u.uShallow.value as THREE.Color).set(s.shallow);
    (u.uStone.value as THREE.Color).set(s.stone);
    (u.uGrass.value as THREE.Color).set(s.grass);
    (this.pierMat.uniforms.uWood.value as THREE.Color).set(s.wood);
  }

  // ---------------------------------------------------------------- geometry

  /** Piers are centred in the harbour. */
  private get laneOff(): number {
    const P = this.board?.def.piers.length ?? 1;
    return (this.W - (P * LW + 0.3)) / 2;
  }

  private laneX(p: number): number {
    return this.laneOff + 0.15 + p * LW + LW / 2;
  }

  private berthX(i: number): number {
    const n = this.board!.berth.length;
    const span = n * BW;
    return this.W / 2 - span / 2 + BW * (i + 0.5);
  }

  private ferryLen(id: number): number {
    return this.board!.ferries[id].size === 6 ? 1.6 : 1.05;
  }

  /** Where each moored ferry sits (centre), by pier order from the top end. */
  private mooredPos(b: Board, pier: number, k: number): THREE.Vector2 {
    let y = LANE_TOP;
    const q = b.piers[pier];
    for (let j = 0; j < k; j++) y -= this.ferryLen(q[j]) + GAP;
    return new THREE.Vector2(this.laneX(pier), y - this.ferryLen(q[k]) / 2);
  }

  private berthPos(i: number, id: number): THREE.Vector2 {
    return new THREE.Vector2(this.berthX(i), BERTH_Y - this.ferryLen(id) / 2);
  }

  private queueSlot(k: number): THREE.Vector2 {
    const row = Math.floor(k / this.perRow);
    const col = k % this.perRow;
    const step = Math.min(0.5, (this.W - 0.2) / this.perRow);
    const x = row % 2 === 0 ? 0.25 + col * step : 0.25 + (this.perRow - 1 - col) * step;
    return new THREE.Vector2(x, 0.35 + row * PAX_R * 2.3 + PAX_R);
  }

  // ---------------------------------------------------------------- build

  build(b: Board): void {
    this.board = b;
    this.tweens.finishAll();
    for (const f of this.ferries) {
      f.mesh.removeFromParent();
      f.mat.dispose();
    }
    this.ferries = [];
    for (const s of this.pax) s.removeFromParent();
    this.pax = [];
    this.props.clear();
    this.fx.clear();
    const def = b.def;
    const P = def.piers.length;
    const maxLen = Math.max(...def.piers.map((p) => p.f.reduce((a, f) => a + (f.size === 6 ? 1.6 : 1.05) + GAP, 0)));
    this.W = Math.max(P * LW + PAD * 2 - 0.3, (def.berths + 1) * BW + 0.4, 4.2);
    this.H = -LANE_TOP + maxLen + 0.35;
    this.perRow = Math.max(6, Math.floor((this.W - 0.3) / 0.5));
    this.waterMat.uniforms.uSize.value.set(this.W, this.H);
    const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat);
    blank.needsUpdate = true;
    this.waterMat.uniforms.uReeds.value = blank;
    // Pier boardwalks between lanes (and on the outer sides), from just below the channel down.
    for (let p = 0; p <= P; p++) {
      const x = this.laneOff + 0.15 + p * LW;
      const len = this.H + LANE_TOP + 0.25;
      const walk = new THREE.Mesh(new THREE.PlaneGeometry(0.3, len), this.pierMat);
      walk.position.set(x, LANE_TOP + 0.2 - len / 2, -1);
      this.props.add(walk);
      // Double piers: a gap at the bottom of their lane shows the back end is open.
      if (p < P && def.piers[p].both) {
        const arrow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("dbl", () => emojiTexture("⇅", { fg: "#e8fbff" })), transparent: true, opacity: 0.85 }));
        arrow.scale.set(0.45, 0.45, 1);
        arrow.position.set(this.laneX(p), -this.H + 0.25, 1);
        this.props.add(arrow);
      }
    }
    for (let i = 0; i < b.ferries.length; i++) this.ferries.push(this.makeFerry(i));
    this.layoutBerths();
    this.syncPax(b, true);
    this.fit();
    this.sync(b);
  }

  private layoutBerths(): void {
    const b = this.board!;
    for (const m of this.berthMarks) m.removeFromParent();
    this.berthMarks = [];
    for (let i = 0; i < b.berth.length; i++) {
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(BW - 0.12, 1.75), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1 }));
      slot.position.set(this.berthX(i), BERTH_Y - 0.88, -2);
      const bollard = new THREE.Mesh(new THREE.CircleGeometry(0.08, 12), new THREE.MeshBasicMaterial({ color: 0x3a3a40 }));
      bollard.position.set(this.berthX(i) - BW / 2 + 0.02, 0.1, -0.5);
      const num = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`b${i}`, () => emojiTexture(String(i + 1), { fg: "#ffffff" })), transparent: true, opacity: 0.55 }));
      num.scale.set(0.3, 0.3, 1);
      num.position.set(this.berthX(i), BERTH_Y - 1.95, -1.5);
      this.scene.add(slot, bollard, num);
      this.berthMarks.push(slot, bollard, num);
    }
  }

  private makeFerry(id: number): FerryV {
    const f = this.board!.ferries[id];
    const len = f.size === 6 ? 1.6 : 1.05;
    const mat = createFerryMaterial();
    mat.uniforms.uColor.value.set(COLORS[f.c].hex);
    mat.uniforms.uSeats.value = f.size;
    mat.uniforms.uLen.value = len / FW;
    mat.uniforms.uPaint.value = this.paint;
    const geo = new THREE.PlaneGeometry(FW, len);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    const fv: FerryV = { mesh, mat, len, lock: null, sym: null, q: null };
    if (f.chain !== undefined) {
      fv.lock = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`lock${f.chain}`, () => emojiTexture("🔒", { bg: COLORS[f.chain!].hex })), transparent: true, depthTest: false }));
      fv.lock.scale.set(0.42, 0.42, 1);
      fv.lock.renderOrder = 6;
      mesh.add(fv.lock);
    }
    if (f.mys) {
      fv.q = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex("q", () => emojiTexture("?", { fg: "#ffffff" })), transparent: true, depthTest: false }));
      fv.q.scale.set(0.45, 0.45, 1);
      fv.q.renderOrder = 6;
      mesh.add(fv.q);
    }
    fv.sym = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`sym${f.c}`, () => emojiTexture(COLORS[f.c].symbol, { fg: "#ffffff" })), transparent: true, depthTest: false }));
    fv.sym.scale.set(0.28, 0.28, 1);
    fv.sym.position.set(0, -len / 2 + 0.62, 0.1);
    fv.sym.renderOrder = 7;
    mesh.add(fv.sym);
    if (f.tug !== undefined) {
      const rope = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.3), new THREE.MeshBasicMaterial({ color: 0xe8d8b0 }));
      rope.position.set(0, -len / 2 - 0.05, -0.1);
      mesh.add(rope);
    }
    return fv;
  }

  /** Put every ferry where the board says (moored, docked, or gone). */
  sync(b: Board): void {
    this.board = b;
    this.tweens.finishAll();
    const where = new Map<number, THREE.Vector2>();
    b.piers.forEach((q, p) => q.forEach((id, k) => where.set(id, this.mooredPos(b, p, k))));
    b.berth.forEach((d, i) => d && where.set(d.id, this.berthPos(i, d.id)));
    this.ferries.forEach((fv, id) => {
      const pos = where.get(id);
      fv.mesh.visible = !!pos;
      if (pos) fv.mesh.position.set(pos.x, pos.y, 0);
      fv.mesh.rotation.z = 0;
      fv.mesh.scale.setScalar(1);
      fv.mat.uniforms.uAlpha.value = 1;
      const docked = b.berth.find((d) => d?.id === id);
      fv.mat.uniforms.uFilled.value = docked ? docked.filled : 0;
      this.dress(b, id);
    });
    if (this.berthMarks.length !== b.berth.length * 3) this.layoutBerths();
    this.syncPax(b, true);
  }

  /** Mystery covers come off at a pier's open end; padlocks show while chained. */
  private dress(b: Board, id: number): void {
    const fv = this.ferries[id];
    const f = b.ferries[id];
    const atEnd = b.piers.some((q, p) => q[0] === id || (b.def.piers[p].both && q[q.length - 1] === id));
    // Once a ferry leaves its pier (docked or sailing away) it stays uncovered.
    const moored = b.piers.some((q) => q.includes(id));
    const hidden = !!f.mys && moored && !atEnd;
    fv.mat.uniforms.uMys.value = hidden ? 1 : 0;
    if (fv.q) fv.q.visible = hidden;
    if (fv.sym) fv.sym.visible = this.symbols && !hidden;
    if (fv.lock) fv.lock.visible = f.chain !== undefined && b.departedByColor[f.chain] === 0;
  }

  private syncPax(b: Board, instant: boolean): void {
    const visible = Math.min(b.queue.length - b.qpos, this.perRow * this.queueRows);
    // Rebuild the visible tokens from the front of the queue.
    for (const s of this.pax) s.removeFromParent();
    this.pax = [];
    this.paxBase = b.qpos;
    for (let k = 0; k < visible; k++) {
      const p = b.queue[b.qpos + k];
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`p${p.c}${p.fam ? "f" : ""}`, () => paxTexture(COLORS[p.c].hex, !!p.fam)), transparent: true }));
      const size = p.fam ? 0.5 : PAX_R * 2.3;
      s.scale.set(size, size, 1);
      const slot = this.queueSlot(k);
      s.position.set(slot.x, slot.y, 1);
      this.scene.add(s);
      this.pax.push(s);
    }
    if (this.more) this.more.removeFromParent();
    const extra = b.queue.length - b.qpos - visible;
    this.more = null;
    if (extra > 0) {
      this.more = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`more${extra}`, () => emojiTexture(`+${extra}`, { bg: "#26324a", fg: "#fff" })), transparent: true }));
      this.more.scale.set(0.42, 0.42, 1);
      const slot = this.queueSlot(this.perRow * this.queueRows - 1);
      this.more.position.set(slot.x, slot.y + 0.32, 2);
      this.scene.add(this.more);
    }
    void instant;
  }

  // ---------------------------------------------------------------- picking

  /** Which pier end a client point taps: pier * 2 + end, or -1. */
  pick(clientX: number, clientY: number): number {
    const b = this.board;
    if (!b) return -1;
    const r = this.renderer.domElement.getBoundingClientRect();
    const x = this.camera.left + ((clientX - r.left) / r.width) * (this.camera.right - this.camera.left);
    const y = this.camera.top - ((clientY - r.top) / r.height) * (this.camera.top - this.camera.bottom);
    if (y > CHANNEL_Y + 0.6 || y < -this.H - 0.4) return -1;
    const p = Math.floor((x - this.laneOff - 0.15) / LW);
    if (p < 0 || p >= b.piers.length) return -1;
    // A double pier: taps in its lower half mean the back end.
    if (b.def.piers[p].both && b.piers[p].length > 1) {
      const q = b.piers[p];
      const mid = this.mooredPos(b, p, Math.floor((q.length - 1) / 2));
      if (y < mid.y - 0.2) return p * 2 + 1;
    }
    return p * 2;
  }

  /** The moored ferry under a client point (for the Crane), or -1. */
  pickFerry(clientX: number, clientY: number): number {
    const b = this.board;
    if (!b) return -1;
    const r = this.renderer.domElement.getBoundingClientRect();
    const x = this.camera.left + ((clientX - r.left) / r.width) * (this.camera.right - this.camera.left);
    const y = this.camera.top - ((clientY - r.top) / r.height) * (this.camera.top - this.camera.bottom);
    for (let p = 0; p < b.piers.length; p++) {
      for (let k = 0; k < b.piers[p].length; k++) {
        const id = b.piers[p][k];
        const pos = this.mooredPos(b, p, k);
        if (Math.abs(x - pos.x) < FW / 2 + 0.1 && Math.abs(y - pos.y) < this.ferryLen(id) / 2 + 0.05) return id;
      }
    }
    return -1;
  }

  ferryClient(id: number): { x: number; y: number } | null {
    const fv = this.ferries[id];
    return fv && fv.mesh.visible ? this.toClient(new THREE.Vector2(fv.mesh.position.x, fv.mesh.position.y)) : null;
  }

  pierClient(m: number): { x: number; y: number } | null {
    const b = this.board;
    if (!b) return null;
    const p = Math.floor(m / 2);
    const q = b.piers[p];
    if (!q || !q.length) return this.toClient(new THREE.Vector2(this.laneX(p), LANE_TOP - 0.5));
    const k = m % 2 ? q.length - 1 : 0;
    return this.toClient(this.mooredPos(b, p, k));
  }

  queueClient(): { x: number; y: number } {
    return this.toClient(this.queueSlot(0));
  }

  berthClient(i: number): { x: number; y: number } {
    return this.toClient(new THREE.Vector2(this.berthX(i), BERTH_Y - 0.6));
  }

  private toClient(p: THREE.Vector2): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    return {
      x: r.left + ((p.x - this.camera.left) / (this.camera.right - this.camera.left)) * r.width,
      y: r.top + ((this.camera.top - p.y) / (this.camera.top - this.camera.bottom)) * r.height,
    };
  }

  // ---------------------------------------------------------------- animation

  private ripple(p: THREE.Vector2): void {
    this.ripples[this.rippleNext].set(p.x, -p.y, this.time);
    this.rippleNext = (this.rippleNext + 1) % this.ripples.length;
  }

  /** The wake: little puffs (the shop's wake) left behind the stern as a ferry sails away. */
  private trail(fv: FerryV, dur: number): void {
    const map = this.tex(`wake${this.wake}`, () => emojiTexture(this.wake));
    let next = 0.08;
    void this.tweens.to(dur, (t) => {
      if (t < next) return;
      next += 0.14;
      const rz = fv.mesh.rotation.z;
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthTest: false }));
      s.position.set(fv.mesh.position.x + Math.sin(rz) * fv.len * 0.5, fv.mesh.position.y - Math.cos(rz) * fv.len * 0.5, 0);
      s.scale.setScalar(0.3);
      s.renderOrder = 1;
      this.fx.add(s);
      void this.tweens
        .to(0.8, (u) => {
          s.material.opacity = 1 - u;
          s.scale.setScalar(0.3 + u * 0.25);
        })
        .then(() => {
          s.removeFromParent();
          s.material.dispose();
        });
    });
  }

  /** Move a mesh along a polyline (world points) over `dur` seconds. */
  private sail(mesh: THREE.Object3D, pts: THREE.Vector2[], dur: number, e = ease.inOutQuad): Promise<void> {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    const total = lens[lens.length - 1] || 1;
    let nextRipple = 0;
    return this.tweens.to(
      dur,
      (t) => {
        const d = t * total;
        let i = 1;
        while (i < lens.length - 1 && lens[i] < d) i++;
        const f = (d - lens[i - 1]) / (lens[i] - lens[i - 1] || 1);
        const p = pts[i - 1].clone().lerp(pts[i], Math.min(1, f));
        mesh.position.set(p.x, p.y, mesh.position.z);
        const dir = pts[i].clone().sub(pts[i - 1]);
        if (dir.lengthSq() > 1e-6) mesh.rotation.z = Math.atan2(dir.y, dir.x) - Math.PI / 2;
        if (d > nextRipple) {
          nextRipple += 0.9;
          this.ripple(p);
        }
      },
      { ease: e },
    );
  }

  /** Play a move's events, then settle on the board. */
  async play(events: GameEvent[], after: Board, onEvent?: (ev: GameEvent) => void): Promise<void> {
    const b = after;
    const pending: Promise<void>[] = [];
    let boardDelay = 0;
    for (const ev of events) {
      onEvent?.(ev);
      if (ev.t === "cast" || ev.t === "lift") {
        const fv = this.ferries[ev.id];
        const from = new THREE.Vector2(fv.mesh.position.x, fv.mesh.position.y);
        const to = this.berthPos(ev.berth, ev.id);
        let pts: THREE.Vector2[];
        if (ev.t === "lift") {
          // The crane: up, across, down.
          pts = [from, to];
          await this.tweens.to(0.5, (t) => {
            fv.mesh.position.set(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, 3);
            fv.mesh.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.25);
          });
          fv.mesh.position.z = 0;
          continue;
        }
        if (ev.end === 1) {
          // Out of the back of a double pier, round the outside, up to the channel.
          const side = this.W + 0.2;
          pts = [from, new THREE.Vector2(from.x, -this.H - 0.25), new THREE.Vector2(side, -this.H - 0.25), new THREE.Vector2(side, CHANNEL_Y), new THREE.Vector2(to.x, CHANNEL_Y), to];
        } else pts = [from, new THREE.Vector2(from.x, CHANNEL_Y), new THREE.Vector2(to.x, CHANNEL_Y), to];
        await this.sail(fv.mesh, pts, ev.end === 1 ? 0.75 : 0.42);
        fv.mesh.rotation.z = 0;
        this.dress(b, ev.id);
        // The rest of the pier closes up.
        b.piers[ev.pier].forEach((id, k) => {
          const m = this.ferries[id].mesh;
          const target = this.mooredPos(b, ev.pier, k);
          const y0 = m.position.y;
          pending.push(this.tweens.to(0.22, (t) => (m.position.y = y0 + (target.y - y0) * t), { ease: ease.outQuad }));
          this.dress(b, id);
        });
      } else if (ev.t === "board") {
        const fv = this.ferries[ev.id];
        const token = this.pax[ev.pax - this.paxBase];
        const target = this.berthPos(ev.berth, ev.id).add(new THREE.Vector2(0, 0.3));
        const filledTo = (fv.mat.uniforms.uFilled.value as number) + ev.seats;
        const delay = boardDelay;
        boardDelay += 0.07;
        pending.push(
          this.tweens.wait(delay).then(async () => {
            if (token) {
              const p0 = token.position.clone();
              await this.tweens.to(0.16, (t) => {
                token.position.set(p0.x + (target.x - p0.x) * t, p0.y + (target.y - p0.y) * t, 2);
                token.scale.setScalar((token.scale.x || 0.3) * (1 - t * 0.04));
              });
              token.visible = false;
            }
            fv.mat.uniforms.uFilled.value = filledTo;
          }),
        );
      } else if (ev.t === "depart") {
        const fv = this.ferries[ev.id];
        const delay = boardDelay + 0.18;
        boardDelay += 0.05;
        pending.push(
          this.tweens.wait(delay).then(async () => {
            const from = new THREE.Vector2(fv.mesh.position.x, fv.mesh.position.y);
            const out = this.W + 1.5;
            this.trail(fv, 0.6);
            await this.sail(fv.mesh, [from, new THREE.Vector2(from.x, CHANNEL_Y + 0.5), new THREE.Vector2(out, CHANNEL_Y + 0.5)], 0.6, ease.inQuad);
            fv.mesh.visible = false;
          }),
        );
      }
    }
    await Promise.all(pending);
    this.sync(b);
  }

  /** An extra berth appears. */
  addBerth(b: Board): void {
    this.board = b;
    this.layoutBerths();
    this.sync(b);
  }

  /** The Compass / Hint: a pier end glows. */
  glowPier(m: number, seconds = 3): void {
    const b = this.board;
    if (!b || m < 0) return;
    const q = b.piers[Math.floor(m / 2)];
    const id = m % 2 ? q[q.length - 1] : q[0];
    this.glowSet = new Set([id]);
    this.glowUntil = this.time + seconds;
  }

  /** The harbour is clear: ripples and a gull or two. */
  celebrate(): void {
    for (let k = 0; k < this.ripples.length; k++) {
      const p = new THREE.Vector2(Math.random() * this.W, -Math.random() * this.H);
      setTimeout(() => this.ripple(p), k * 90);
    }
  }

  // ---------------------------------------------------------------- frame

  render(dt: number): void {
    this.time += dt;
    this.tweens.update(dt);
    this.waterMat.uniforms.uTime.value = this.time;
    const glowing = this.time < this.glowUntil;
    this.ferries.forEach((fv, id) => {
      fv.mat.uniforms.uGlow.value = glowing && this.glowSet.has(id) ? 0.5 + 0.5 * Math.sin(this.time * 8) : 0;
      // A gentle bob on the water.
      if (fv.mesh.visible) fv.mesh.position.z = Math.sin(this.time * 1.5 + id) * 0.001;
    });
    this.renderer.render(this.scene, this.camera);
  }
}
