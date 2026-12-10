// The room view (DESIGN.md §2): a cosy living room from above. A wooden floor with a rug under the
// grid, furniture, cushions, sleeping cats (one shader quad each), Zzz bubbles, the mice and their holes
// in the skirting, and the robot vacuum. Animations follow the rules' events.
//
// World units: one tile is 1. Grid x runs right, grid y runs down; tile (x, y) covers world
// [x, x + 1] × [-(y + 1), -y].

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { Board, GameEvent } from "../logic/rules.ts";
import { DX, DY, limitOf, slidesLeft } from "../logic/rules.ts";
import type { Breed } from "../data/breeds.ts";
import type { RoomTheme } from "../data/cosmetics.ts";
import { ZZZ_GLYPHS } from "../data/cosmetics.ts";
import { createCatMaterial, createFloorMaterial, createWallMaterial } from "./materials.ts";
import { cushionTexture, furnitureTexture, holeTexture, mouseTexture, vacuumTexture, basketTexture, pawTexture } from "./draw.ts";

const MARGIN = 0.75;

interface CatV {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  /** Visual top-left (tiles, may be fractional while sliding). */
  x: number;
  y: number;
  /** Head direction (0 up, 1 right, 2 down, 3 left). */
  head: number;
  awake: number;
  scale: number;
  lift: number;
  alpha: number;
  gone: boolean;
  zTimer: number;
  badge: THREE.Sprite;
  badgeKey: string;
  infoUntil: number;
  wobble: number;
}

interface MouseV {
  sprite: THREE.Sprite;
  hole: THREE.Sprite;
  x: number;
  y: number;
  angle: number;
  out: boolean;
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void, w = size): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function textTexture(text: string, opts: { bg?: string; fg?: string; stroke?: string } = {}): THREE.CanvasTexture {
  return canvasTexture(96, (g, s) => {
    if (opts.bg) {
      g.fillStyle = opts.bg;
      g.beginPath();
      g.arc(s / 2, s / 2, s * 0.44, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "rgba(90,50,30,0.35)";
      g.lineWidth = s * 0.05;
      g.stroke();
    }
    g.font = `800 ${Math.round(s * 0.6)}px "Baloo 2", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (opts.stroke) {
      g.strokeStyle = opts.stroke;
      g.lineWidth = s * 0.1;
      g.lineJoin = "round";
      g.strokeText(text, s / 2, s / 2 + s * 0.04);
    }
    g.fillStyle = opts.fg ?? "#000";
    g.fillText(text, s / 2, s / 2 + s * 0.04);
  });
}

function softTexture(): THREE.CanvasTexture {
  return canvasTexture(64, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.35, "rgba(255,255,255,0.55)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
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

const CONFETTI = ["#ff6f9a", "#ffc53d", "#5fd3a0", "#4da3ff", "#a77bff", "#ff9a3d"];

export class RoomView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room around the board (world units). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Colour-blind setting: slides-left numbers on every cat. */
  numbers = false;
  /** Shop: Zzz style and mouse hat. */
  zzz = 0;
  hat = 0;
  /** Press art: no Zzz particles or badges. */
  quiet = false;
  private board: Board | null = null;
  private breeds: Breed[] = [];
  private wallMat = createWallMaterial();
  private wall: THREE.Mesh;
  private floorMat = createFloorMaterial();
  private floor: THREE.Mesh;
  private layer = new THREE.Group();
  private fx = new THREE.Group();
  private hint = new THREE.Group();
  private cats: CatV[] = [];
  private mice: MouseV[] = [];
  private vacuum: THREE.Sprite | null = null;
  private vacPos = new THREE.Vector2();
  private texCache = new Map<string, THREE.Texture>();
  private safe = { top: 100, bottom: 110 };
  private viewW = 400;
  private viewH = 700;
  private time = 0;
  private hintUntil = 0;
  private hintCat = -1;
  private selected = -1;
  private dragCat = -1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.camera.position.set(0, 0, 10);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.wallMat);
    this.wall.renderOrder = -10;
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.floorMat);
    this.floor.renderOrder = -5;
    this.hint.renderOrder = 7;
    this.scene.add(this.wall, this.floor, this.layer, this.hint, this.fx);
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
    return { w: this.board?.def.w ?? 6, h: this.board?.def.h ?? 6 };
  }

  private fit(): void {
    const fp = this.framePad;
    const { w, h } = this.size;
    const [x0, y0, x1, y1] = [-MARGIN - 0.1 - fp.left, -h - MARGIN - 0.1 - fp.bottom, w + MARGIN + 0.1 + fp.right, MARGIN + 0.1 + fp.top];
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
    this.wall.scale.set(halfW * 2 + 2, halfH * 2 + 2, 1);
    this.wall.position.set(cx, cy, -6);
  }

  applyStyle(th: RoomTheme): void {
    const wu = this.wallMat.uniforms;
    (wu.uTop.value as THREE.Color).set(th.top);
    (wu.uBottom.value as THREE.Color).set(th.bottom);
    const fu = this.floorMat.uniforms;
    (fu.uFloor.value as THREE.Color).set(th.floor);
    (fu.uRug.value as THREE.Color).set(th.rug);
    (fu.uRug2.value as THREE.Color).set(th.rug2);
    (fu.uWall.value as THREE.Color).set(th.wall);
  }

  /** The breed each cat shows (by cat index). */
  setBreeds(breeds: Breed[]): void {
    this.breeds = breeds;
  }

  cellCenter(cell: number): THREE.Vector2 {
    const w = this.size.w;
    return new THREE.Vector2((cell % w) + 0.5, -(Math.floor(cell / w) + 0.5));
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

  /** Footprint size of a cat in tiles: [width, height]. */
  private footprint(c: number): [number, number] {
    const cat = this.board!.def.cats[c];
    const wide = cat.wide ? 2 : 1;
    return cat.axis === 0 ? [cat.len, wide] : [wide, cat.len];
  }

  private catCenter(c: number): THREE.Vector2 {
    const v = this.cats[c];
    const [fw, fh] = this.footprint(c);
    return new THREE.Vector2(v.x + fw / 2, -(v.y + fh / 2));
  }

  private headPoint(c: number): THREE.Vector2 {
    const v = this.cats[c];
    const cat = this.board!.def.cats[c];
    const ctr = this.catCenter(c);
    const reach = cat.len / 2 - 0.42;
    return ctr.add(new THREE.Vector2(DX[v.head] * reach, -DY[v.head] * reach));
  }

  catClient(c: number): { x: number; y: number } | null {
    if (!this.cats[c]) return null;
    const p = this.catCenter(c);
    return this.worldToClient(p.x, p.y);
  }

  cellClient(cell: number): { x: number; y: number } {
    const p = this.cellCenter(cell);
    return this.worldToClient(p.x, p.y);
  }

  mouseClient(i: number): { x: number; y: number } | null {
    const m = this.mice[i];
    return m ? this.worldToClient(m.x, m.y) : null;
  }

  // ---------------------------------------------------------------- build

  build(b: Board): void {
    this.board = b;
    this.tweens.finishAll();
    for (const cv of this.cats) cv.mat.dispose();
    this.layer.clear();
    this.fx.clear();
    this.hint.clear();
    this.cats = [];
    this.mice = [];
    this.vacuum = null;
    this.hintCat = -1;
    const def = b.def;
    const { w, h } = this.size;
    this.floor.scale.set(w + MARGIN * 2, h + MARGIN * 2, 1);
    this.floor.position.set(w / 2, -h / 2, -4);
    (this.floorMat.uniforms.uGrid.value as THREE.Vector2).set(w, h);
    this.floorMat.uniforms.uMargin.value = MARGIN;
    // Cushions.
    for (const cell of def.cushions ?? []) {
      const s = new THREE.Sprite(spriteMat(this.tex("cushion", cushionTexture)));
      s.scale.setScalar(0.96);
      const p = this.cellCenter(cell);
      s.position.set(p.x, p.y, 0);
      s.renderOrder = 0;
      this.layer.add(s);
    }
    // The vacuum's track (dots) and the vacuum.
    if (def.vacuum) {
      for (const cell of def.vacuum.track) {
        const s = new THREE.Sprite(spriteMat(this.tex("soft", softTexture), { color: "#5a6a7a", opacity: 0.35 }));
        s.scale.setScalar(0.22);
        const p = this.cellCenter(cell);
        s.position.set(p.x, p.y, 0);
        s.renderOrder = 0;
        this.layer.add(s);
      }
      this.vacuum = new THREE.Sprite(spriteMat(this.tex("vacuum", vacuumTexture)));
      this.vacuum.scale.setScalar(0.92);
      this.vacuum.renderOrder = 2;
      this.layer.add(this.vacuum);
    }
    // Furniture.
    for (const cell of def.furniture) {
      const kind = (cell * 7 + def.n * 3) % 4;
      const s = new THREE.Sprite(spriteMat(this.tex(`furn${kind}`, () => furnitureTexture(kind))));
      s.scale.setScalar(1.08);
      const p = this.cellCenter(cell);
      s.position.set(p.x, p.y + 0.04, 0);
      s.renderOrder = 2;
      this.layer.add(s);
    }
    // Mice and their holes in the skirting.
    def.mice.forEach((m, i) => {
      const angle = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][m.dir];
      const holeMat = spriteMat(this.tex("hole", holeTexture));
      holeMat.rotation = angle - Math.PI / 2;
      const hole = new THREE.Sprite(holeMat);
      hole.scale.setScalar(0.62);
      const hp = this.holePos(i);
      hole.position.set(hp.x, hp.y, 0);
      hole.renderOrder = 1;
      const mat = spriteMat(this.tex(`mouse${this.hat}`, () => mouseTexture(this.hat)));
      mat.rotation = angle;
      const sprite = new THREE.Sprite(mat);
      sprite.scale.setScalar(0.95);
      sprite.renderOrder = 2;
      this.layer.add(hole, sprite);
      const p = this.cellCenter(m.cell);
      this.mice.push({ sprite, hole, x: p.x, y: p.y, angle, out: false });
    });
    // Cats.
    def.cats.forEach((cat, c) => {
      const mat = createCatMaterial();
      const br = this.breeds[c];
      if (br) {
        (mat.uniforms.uCoat.value as THREE.Color).set(br.coat);
        (mat.uniforms.uMark.value as THREE.Color).set(br.mark);
        (mat.uniforms.uBelly.value as THREE.Color).set(br.belly);
        mat.uniforms.uPattern.value = br.pattern;
      }
      mat.uniforms.uSeed.value = ((c * 37 + def.n * 11) % 97) / 9.7;
      (mat.uniforms.uSize.value as THREE.Vector2).set(cat.len, cat.wide ? 2 : 1);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      mesh.renderOrder = 3;
      const flip = (c + def.n) % 2 === 1;
      const head = cat.axis === 0 ? (flip ? 3 : 1) : flip ? 0 : 2;
      mesh.rotation.z = [Math.PI / 2, 0, -Math.PI / 2, Math.PI][head];
      const badge = new THREE.Sprite(spriteMat(this.tex("soft", softTexture)));
      badge.scale.setScalar(0.38);
      badge.renderOrder = 5;
      badge.visible = false;
      this.layer.add(mesh, badge);
      this.cats.push({ mesh, mat, x: cat.x, y: cat.y, head, awake: 0, scale: 1, lift: 0, alpha: 1, gone: false, zTimer: Math.random() * 1.5, badge, badgeKey: "", infoUntil: 0, wobble: 0 });
    });
    this.fit();
    this.sync(b);
  }

  private holePos(i: number): THREE.Vector2 {
    const def = this.board!.def;
    const m = def.mice[i];
    const { w, h } = this.size;
    const p = this.cellCenter(m.cell);
    const edge = MARGIN - 0.2;
    if (m.dir === 0) return new THREE.Vector2(p.x, edge);
    if (m.dir === 1) return new THREE.Vector2(w + edge, p.y);
    if (m.dir === 2) return new THREE.Vector2(p.x, -h - edge);
    return new THREE.Vector2(-edge, p.y);
  }

  /** Snap everything to the board's state (after undo, restart or a finished animation). */
  sync(b: Board): void {
    this.board = b;
    this.dragCat = -1;
    this.cats.forEach((cv, c) => {
      cv.x = b.x[c];
      cv.y = b.y[c];
      cv.gone = b.gone[c];
      cv.awake = b.woke === c ? 1 : 0;
      cv.scale = 1;
      cv.lift = 0;
      cv.alpha = 1;
      cv.wobble = 0;
    });
    this.mice.forEach((mv, i) => {
      const p = this.cellCenter(b.def.mice[i].cell);
      mv.x = p.x;
      mv.y = p.y;
      mv.out = b.out[i];
      mv.sprite.material.opacity = 1;
      mv.sprite.scale.setScalar(0.95);
    });
    if (this.vacuum && b.def.vacuum) this.vacPos.copy(this.cellCenter(b.def.vacuum.track[b.vac]));
  }

  // ---------------------------------------------------------------- picking and dragging

  /** The cat under the pointer (with a little slack), or -1. */
  pickCat(cx: number, cy: number): number {
    const b = this.board;
    if (!b) return -1;
    const wp = this.clientToWorld(cx, cy);
    const gx = wp.x;
    const gy = -wp.y;
    let best = -1;
    let bestD = 0.18;
    this.cats.forEach((cv, c) => {
      if (b.gone[c]) return;
      const [fw, fh] = this.footprint(c);
      const dx = Math.max(cv.x - gx, 0, gx - (cv.x + fw));
      const dy = Math.max(cv.y - gy, 0, gy - (cv.y + fh));
      const d = Math.hypot(dx, dy);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    });
    return best;
  }

  /** How far (in tiles, along the cat's axis) the pointer has moved since the drag started. */
  dragTiles(c: number, fromX: number, fromY: number, toX: number, toY: number): number {
    const a = this.clientToWorld(fromX, fromY);
    const b = this.clientToWorld(toX, toY);
    const cat = this.board!.def.cats[c];
    return cat.axis === 0 ? b.x - a.x : -(b.y - a.y);
  }

  /** While dragging: the cat follows the finger along its axis (offset in tiles, already clamped). */
  setDragOffset(c: number, off: number): void {
    const b = this.board;
    if (!b) return;
    this.dragCat = c;
    const cat = b.def.cats[c];
    this.cats[c].x = b.x[c] + (cat.axis === 0 ? off : 0);
    this.cats[c].y = b.y[c] + (cat.axis === 1 ? off : 0);
  }

  /** A drag that didn't move the cat: it springs back. */
  cancelDrag(c: number): void {
    const b = this.board;
    this.dragCat = -1;
    if (!b || !this.cats[c]) return;
    const cv = this.cats[c];
    const fx = cv.x;
    const fy = cv.y;
    void this.tweens.to(0.16, (t) => {
      cv.x = fx + (b.x[c] - fx) * t;
      cv.y = fy + (b.y[c] - fy) * t;
    }, { ease: ease.outQuad });
  }

  select(c: number): void {
    this.selected = c;
  }

  /** Tap on a cat: its sleep meter wobbles and shows the slides left. */
  showInfo(c: number): void {
    const cv = this.cats[c];
    if (!cv) return;
    cv.infoUntil = this.time + 1.8;
    void this.tweens.to(0.45, (t) => (cv.wobble = Math.sin(t * Math.PI * 4) * (1 - t)));
  }

  /** Whisker Hint: the cat glows, and a ghost shows where it should go. */
  showHint(c: number, dist: number, seconds = 4): void {
    const b = this.board;
    if (!b) return;
    this.clearHint();
    this.hintCat = c;
    const cat = b.def.cats[c];
    const cv = this.cats[c];
    const ghostMat = cv.mat.clone();
    ghostMat.uniforms.uAlpha.value = 0.4;
    ghostMat.uniforms.uSel.value = 0;
    ghostMat.uniforms.uGlow.value = 0;
    const ghost = new THREE.Mesh(cv.mesh.geometry, ghostMat);
    ghost.rotation.z = cv.mesh.rotation.z;
    ghost.scale.copy(cv.mesh.scale);
    const [fw, fh] = this.footprint(c);
    const gx = b.x[c] + (cat.axis === 0 ? dist : 0);
    const gy = b.y[c] + (cat.axis === 1 ? dist : 0);
    ghost.position.set(gx + fw / 2, -(gy + fh / 2), 0);
    ghost.renderOrder = 3;
    this.hint.add(ghost);
    // Arrow dots from the cat to the ghost.
    const from = this.catCenter(c);
    const to = new THREE.Vector2(gx + fw / 2, -(gy + fh / 2));
    const n = Math.max(2, Math.round(from.distanceTo(to) / 0.3));
    for (let i = 1; i < n; i++) {
      const s = new THREE.Sprite(spriteMat(this.tex("soft", softTexture), { color: "#fff6b0", opacity: 0.9, additive: true }));
      s.scale.setScalar(0.3);
      const p = from.clone().lerp(to, i / n);
      s.position.set(p.x, p.y, 0);
      s.renderOrder = 7;
      this.hint.add(s);
    }
    this.hintUntil = this.time + seconds;
  }

  clearHint(): void {
    for (const ch of this.hint.children) {
      const m = (ch as THREE.Mesh).material as THREE.Material;
      m.dispose();
    }
    this.hint.clear();
    this.hintCat = -1;
  }

  // ---------------------------------------------------------------- animation

  /** Play a slide's (or power-up's) events, then settle on the board. */
  async play(events: GameEvent[], after: Board, onEvent?: (ev: GameEvent) => void): Promise<void> {
    this.clearHint();
    for (const ev of events) {
      if (ev.t === "slide") {
        onEvent?.(ev);
        const cv = this.cats[ev.cat];
        const fx = cv.x;
        const fy = cv.y;
        const [tx, ty] = ev.to;
        const dist = Math.abs(tx - fx) + Math.abs(ty - fy);
        await this.tweens.to(Math.min(0.32, 0.09 + dist * 0.06), (t) => {
          cv.x = fx + (tx - fx) * t;
          cv.y = fy + (ty - fy) * t;
        }, { ease: ease.outQuad });
        this.dragCat = -1;
        this.puff(this.catCenter(ev.cat), "#ffffff", 6);
      } else if (ev.t === "cushion") {
        onEvent?.(ev);
        this.floatGlyph(this.headPoint(ev.cat), "♥", "#ff6f9a", 3);
      } else if (ev.t === "stir") {
        onEvent?.(ev);
        if (ev.left === 0) this.showInfo(ev.cat);
      } else if (ev.t === "wake") {
        onEvent?.(ev);
        const cv = this.cats[ev.cat];
        await this.tweens.to(0.5, (t) => {
          cv.awake = t;
          cv.scale = 1 + Math.sin(t * Math.PI) * 0.12;
        });
        this.floatGlyph(this.headPoint(ev.cat), "!", "#ff5a4a", 1, 0.7);
      } else if (ev.t === "vacuum") {
        onEvent?.(ev);
        const from = this.vacPos.clone();
        const to = this.cellCenter(ev.to);
        await this.tweens.to(0.18, (t) => this.vacPos.copy(from.clone().lerp(to, t)));
      } else if (ev.t === "run") {
        onEvent?.(ev);
        await this.runMouse(ev.mouse, ev.path);
      } else if (ev.t === "lift") {
        onEvent?.(ev);
        await this.liftCat(ev.cat);
      }
    }
    this.sync(after);
  }

  private async runMouse(i: number, path: number[]): Promise<void> {
    const mv = this.mice[i];
    const pts = path.map((cell) => this.cellCenter(cell));
    pts.push(this.holePos(i));
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      mv.sprite.material.rotation = ang;
      if (k % 2 === 0) this.puff(a, "#e8dcc8", 2, 0.12);
      await this.tweens.to(a.distanceTo(b) / 7.5, (t) => {
        mv.x = a.x + (b.x - a.x) * t;
        mv.y = a.y + (b.y - a.y) * t;
      });
    }
    await this.tweens.to(0.18, (t) => {
      mv.sprite.scale.setScalar(0.95 * (1 - t));
      mv.sprite.material.opacity = 1 - t;
    });
    mv.out = true;
    this.floatGlyph(this.holePos(i), "★", "#ffc53d", 3);
  }

  private async liftCat(c: number): Promise<void> {
    const cv = this.cats[c];
    const basket = new THREE.Sprite(spriteMat(this.tex("basket", basketTexture)));
    const p = this.catCenter(c);
    basket.position.set(p.x, p.y, 0);
    basket.renderOrder = 4;
    this.fx.add(basket);
    await this.tweens.to(0.25, (t) => basket.scale.setScalar(1.6 * t));
    await this.tweens.to(0.6, (t) => {
      cv.scale = 1 - t * 0.6;
      cv.lift = t * 3;
      cv.alpha = 1 - t;
      basket.position.y = p.y + t * 3;
      basket.material.opacity = 1 - t;
    }, { ease: ease.inQuad });
    basket.removeFromParent();
    basket.material.dispose();
    cv.gone = true;
  }

  private puff(at: THREE.Vector2, color: string, n: number, size = 0.18): void {
    const map = this.tex("soft", softTexture);
    for (let i = 0; i < n; i++) {
      const m = spriteMat(map, { color, opacity: 0.8 });
      const sp = new THREE.Sprite(m);
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.35;
      sp.position.set(at.x, at.y, 0);
      sp.renderOrder = 6;
      this.fx.add(sp);
      void this.tweens
        .to(0.45, (t) => {
          sp.position.set(at.x + Math.cos(a) * r * t, at.y + Math.sin(a) * r * t, 0);
          sp.scale.setScalar(size * (1 + t));
          m.opacity = 0.8 * (1 - t);
        })
        .then(() => {
          sp.removeFromParent();
          m.dispose();
        });
    }
  }

  private floatGlyph(at: THREE.Vector2, glyph: string, color: string, n: number, size = 0.42): void {
    const map = this.tex(`glyph${glyph}${color}`, () => textTexture(glyph, { fg: color, stroke: "#ffffff" }));
    for (let i = 0; i < n; i++) {
      const m = spriteMat(map);
      const sp = new THREE.Sprite(m);
      sp.renderOrder = 6;
      this.fx.add(sp);
      const dx = (Math.random() - 0.5) * 0.6 * (n > 1 ? 1 : 0);
      void this.tweens
        .to(
          0.9,
          (t) => {
            sp.position.set(at.x + dx * t, at.y + 0.3 + t * 0.7, 0);
            sp.scale.setScalar(size * (0.6 + 0.4 * Math.min(1, t * 4)));
            m.opacity = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
          },
          { delay: i * 0.12 },
        )
        .then(() => {
          sp.removeFromParent();
          m.dispose();
        });
    }
  }

  /** The mouse is home: confetti and paw prints across the room. */
  celebrate(): void {
    const { w, h } = this.size;
    const soft = this.tex("soft", softTexture);
    for (let i = 0; i < 36; i++) {
      const m = spriteMat(soft, { color: CONFETTI[i % CONFETTI.length] });
      const sp = new THREE.Sprite(m);
      const x = Math.random() * w;
      const y = -Math.random() * h * 0.4;
      sp.position.set(x, y, 0);
      sp.renderOrder = 6;
      this.fx.add(sp);
      const vx = (Math.random() - 0.5) * 1.5;
      void this.tweens
        .to(
          1.4,
          (t) => {
            sp.scale.setScalar(0.22 * (1 - t * 0.5));
            sp.position.set(x + vx * t, y + 1.2 * t - 3.2 * t * t, 0);
            m.opacity = 1 - t * t;
          },
          { delay: Math.random() * 0.3 },
        )
        .then(() => {
          sp.removeFromParent();
          m.dispose();
        });
    }
    const paw = this.tex("paw", pawTexture);
    for (let i = 0; i < 8; i++) {
      const m = spriteMat(paw, { opacity: 0 });
      m.rotation = -0.3;
      const sp = new THREE.Sprite(m);
      sp.scale.setScalar(0.4);
      sp.position.set(0.6 + (i * (w - 1.2)) / 7, -h / 2 + (i % 2 ? 0.25 : -0.25), 0);
      sp.renderOrder = 6;
      this.fx.add(sp);
      void this.tweens
        .to(1.3, (t) => (m.opacity = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7), { delay: i * 0.08 })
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
    this.wallMat.uniforms.uTime.value = this.time;
    const b = this.board;
    if (b) {
      this.cats.forEach((cv, c) => {
        const cat = b.def.cats[c];
        const [fw, fh] = this.footprint(c);
        cv.mesh.visible = !cv.gone;
        cv.mesh.position.set(cv.x + fw / 2, -(cv.y + fh / 2) + cv.lift, 0);
        const s = cv.scale * (1 + cv.wobble * 0.05);
        cv.mesh.scale.set(cat.len * s, (cat.wide ? 2 : 1) * s, 1);
        cv.mesh.renderOrder = c === this.dragCat || c === this.selected ? 4 : 3;
        const left = slidesLeft(b, c);
        const u = cv.mat.uniforms;
        u.uTime.value = this.time;
        u.uAwake.value = Math.max(cv.awake, b.woke < 0 && left === 0 ? 0.22 + 0.1 * Math.max(0, Math.sin(this.time * 3 + c)) : 0);
        u.uBreath.value = left >= limitOf(b, c) ? 1 : left > 0 ? 0.7 : 0.35;
        u.uSel.value = c === this.selected || c === this.dragCat ? 1 : 0;
        u.uGlow.value = c === this.hintCat ? 1 : 0;
        u.uAlpha.value = cv.alpha;
        // Badge: slides left (numbers setting, or on tap), or "!" on the last one.
        const head = this.headPoint(c);
        const showNum = !this.quiet && !cv.gone && b.woke < 0 && (this.numbers || this.time < cv.infoUntil);
        const showWarn = !this.quiet && !cv.gone && b.woke < 0 && left === 0;
        let key = "";
        if (showNum) key = `n${left}`;
        else if (showWarn) key = "warn";
        if (key !== cv.badgeKey) {
          cv.badgeKey = key;
          if (key) {
            const mapKey = key === "warn" ? "badge!" : `badge${left}`;
            cv.badge.material.map = this.tex(mapKey, () => (key === "warn" ? textTexture("!", { bg: "#ffe08a", fg: "#c4402a" }) : textTexture(String(left), { bg: left === 0 ? "#ffd0c4" : "#ffffff", fg: left === 0 ? "#c4402a" : "#5a3a2a" })));
            cv.badge.material.needsUpdate = true;
          }
        }
        cv.badge.visible = !!key;
        if (key) {
          cv.badge.position.set(head.x + 0.22, head.y + 0.3 + cv.lift, 0);
          cv.badge.scale.setScalar(0.36 * (key === "warn" ? 1 + 0.08 * Math.sin(this.time * 8) : 1));
        }
        // Zzz bubbles drift up from sleeping cats: big and slow when deep asleep.
        if (!this.quiet && !cv.gone && b.woke !== c && left > 0) {
          cv.zTimer -= dt;
          if (cv.zTimer <= 0) {
            const deep = left >= limitOf(b, c);
            cv.zTimer = deep ? 1.6 + Math.random() * 0.8 : 2.4 + Math.random();
            this.spawnZ(head, deep ? 0.5 : 0.36);
          }
        }
      });
      this.mice.forEach((mv) => {
        mv.sprite.visible = !mv.out;
        const bob = Math.sin(this.time * 9 + mv.x * 3) * 0.015;
        mv.sprite.position.set(mv.x, mv.y + bob, 0);
      });
      if (this.vacuum) {
        this.vacuum.position.set(this.vacPos.x, this.vacPos.y, 0);
        this.vacuum.material.rotation = Math.sin(this.time * 1.5) * 0.15;
      }
      if (this.hint.children.length) {
        const fade = Math.max(0, Math.min(1, this.hintUntil - this.time));
        this.hint.children.forEach((ch, i) => {
          if (ch instanceof THREE.Sprite) ch.material.opacity = fade * (0.55 + 0.45 * Math.sin(this.time * 6 - i * 0.6));
          else ((ch as THREE.Mesh).material as THREE.ShaderMaterial).uniforms.uAlpha.value = 0.4 * fade;
        });
        if (fade <= 0) this.clearHint();
      }
    }
    this.renderer.render(this.scene, this.camera);
  }

  private spawnZ(at: THREE.Vector2, size: number): void {
    const glyph = ZZZ_GLYPHS[this.zzz] ?? "z";
    const color = ["#4a6ab8", "#e0a020", "#8a5ad8", "#ff5f8a"][this.zzz] ?? "#4a6ab8";
    const map = this.tex(`z${glyph}`, () => textTexture(glyph, { fg: color, stroke: "#ffffff" }));
    const m = spriteMat(map, { opacity: 0 });
    const sp = new THREE.Sprite(m);
    sp.renderOrder = 5;
    this.fx.add(sp);
    const sx = at.x + 0.1;
    const sy = at.y + 0.15;
    void this.tweens
      .to(2.2, (t) => {
        sp.position.set(sx + Math.sin(t * 5) * 0.12 + t * 0.25, sy + t * 0.9, 0);
        sp.scale.setScalar(size * (0.6 + t * 0.6));
        m.opacity = t < 0.2 ? t * 4 : 0.8 * (1 - (t - 0.2) / 0.8);
      })
      .then(() => {
        sp.removeFromParent();
        m.dispose();
      });
  }
}
