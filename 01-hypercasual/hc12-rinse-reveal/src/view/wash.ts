// The wash view (DESIGN.md §2): a 2D orthographic scene. One quad shows the object: its silhouette
// and detail lines come from a high-res mask, the grime and the rest from the wash grid's textures
// (re-uploaded whenever the grid changes). Spray droplets, splashes and the nozzle are drawn on top.
// World units are grid cells, the grid centred on the origin, y up.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { WashGrid } from "../logic/wash.ts";
import { FOAM_TIME } from "../logic/wash.ts";
import type { GrimeType, LevelDef, NozzleId, SideDef } from "../logic/level.ts";
import { nozzle } from "../logic/level.ts";
import { evalOps } from "../logic/prims.ts";
import { objectById } from "../logic/objects.ts";
import { PALETTES, family } from "../data/patterns.ts";
import { createObjectMaterial, createYardMaterial } from "./materials.ts";

const GRIME_INDEX: Record<GrimeType, number> = { dust: 0, mud: 1, moss: 2, rust: 3, paint: 4 };
const MAX_DROPS = 420;
/** Where the nozzle tip sits from the aim point (cells): up and to the right. */
const TIP = { x: 12, y: 16 };
/** Mask resolution per cell. */
const MASK_RES = 3;

export interface YardStyle {
  skyTop: string;
  skyBottom: string;
  ground: string;
  groundDark: string;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  splash: boolean;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class WashView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room around the object (cells). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  private objMat = createObjectMaterial();
  private yardMat = createYardMaterial();
  private obj: THREE.Mesh;
  private shadow: THREE.Mesh;
  /** The object's soft shadow on the paving (reads the mask's red channel). */
  private shadowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uMask: { value: null } },
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D uMask; varying vec2 vUv; void main() { gl_FragColor = vec4(0.16, 0.16, 0.24, texture2D(uMask, vUv).r * 0.22); }",
  });
  private yard: THREE.Mesh;
  private objGroup = new THREE.Group();
  private maskTex: THREE.DataTexture | null = null;
  private grimeTex: THREE.DataTexture | null = null;
  private miscTex: THREE.DataTexture | null = null;
  private grid: WashGrid | null = null;
  private seen = -1;
  private viewW = 400;
  private viewH = 700;
  private safe = { top: 100, bottom: 110 };
  private time = 0;
  private drops: Drop[] = [];
  private dropMesh: THREE.InstancedMesh;
  private dropMat = new THREE.MeshBasicMaterial({ color: 0xd8f0ff, transparent: true, opacity: 0.75, depthWrite: false });
  private dummy = new THREE.Object3D();
  private nozzleSprite: THREE.Sprite;
  private ring: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false });
  private sparkleSprites: THREE.Sprite[] = [];
  private sparkleTex = canvasTexture(64, 64, (g) => {
    g.font = `48px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("✨", 32, 36);
  });
  private aim: { x: number; y: number } | null = null;
  private spraying = false;
  private nozzleId: NozzleId = "fan";
  private rainbow = 0;
  private waterColor = new THREE.Color("#d8f0ff");

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.yard = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), this.yardMat);
    this.yard.position.z = -10;
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.objMat);
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.shadowMat);
    this.shadow.position.z = -1;
    this.objGroup.add(this.shadow, this.obj);
    this.dropMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 10), this.dropMat, MAX_DROPS);
    this.dropMesh.count = 0;
    this.dropMesh.frustumCulled = false;
    this.dropMesh.position.z = 2;
    this.nozzleSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.nozzleTexture(["#e0b04a", "#7a5a1a"]), transparent: true, depthTest: false }));
    this.nozzleSprite.center.set(0.06, 0.06);
    this.nozzleSprite.visible = false;
    this.nozzleSprite.renderOrder = 10;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 40), this.ringMat);
    this.ring.position.z = 3;
    this.ring.visible = false;
    this.scene.add(this.yard, this.objGroup, this.dropMesh, this.ring, this.nozzleSprite);
  }

  /** A pressure-washer wand: the nozzle tip at the bottom-left corner, the lance rising up-right. */
  private nozzleTexture(colors: [string, string]): THREE.CanvasTexture {
    return canvasTexture(128, 128, (g) => {
      g.translate(8, 120);
      g.rotate(-Math.PI / 4);
      g.lineCap = "round";
      // Nozzle tip, lance, then the grip.
      g.fillStyle = "#3d3a4a";
      g.fillRect(0, -7, 14, 14);
      g.fillStyle = colors[0];
      g.fillRect(12, -5, 80, 10);
      g.fillStyle = "rgba(255,255,255,0.5)";
      g.fillRect(14, -4, 76, 3);
      g.fillStyle = colors[1];
      g.beginPath();
      g.roundRect(88, -10, 52, 20, 8);
      g.fill();
    });
  }

  // ---------------------------------------------------------------- style

  applyYard(s: YardStyle): void {
    (this.yardMat.uniforms.uSkyTop.value as THREE.Color).set(s.skyTop);
    (this.yardMat.uniforms.uSkyBottom.value as THREE.Color).set(s.skyBottom);
    (this.yardMat.uniforms.uGround.value as THREE.Color).set(s.ground);
    (this.yardMat.uniforms.uGroundDark.value as THREE.Color).set(s.groundDark);
  }

  applyNozzleSkin(colors: [string, string]): void {
    const m = this.nozzleSprite.material as THREE.SpriteMaterial;
    m.map?.dispose();
    m.map = this.nozzleTexture(colors);
    m.needsUpdate = true;
  }

  applyWater(w: { color: string; rainbow: number; bubbles: boolean }): void {
    this.waterColor.set(w.color);
    this.dropMat.color.copy(this.waterColor);
    this.rainbow = w.rainbow;
    (this.objMat.uniforms.uFoamCol.value as THREE.Color).set(w.bubbles ? "#eaf8ff" : "#ffffff");
  }

  set symbols(on: boolean) {
    this.objMat.uniforms.uSymbols.value = on ? 1 : 0;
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

  /** The object's box in world units (cells, origin at the grid centre). */
  private box = { x0: -60, x1: 60, y0: -75, y1: 75 };

  private fit(): void {
    const fp = this.framePad;
    const b = this.box;
    const w = b.x1 - b.x0 + 16 + fp.left + fp.right, h = b.y1 - b.y0 + 22 + fp.top + fp.bottom;
    const usableH = Math.max(80, this.viewH - this.safe.top - this.safe.bottom);
    const scale = Math.max(w / this.viewW, h / usableH);
    const halfW = (this.viewW * scale) / 2, halfH = (this.viewH * scale) / 2;
    const cx = (b.x0 + b.x1) / 2 + (fp.right - fp.left) / 2;
    const cy = (b.y0 + b.y1) / 2 + (fp.top - fp.bottom) / 2 + ((this.safe.top - this.safe.bottom) / 2) * scale;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = cy + halfH;
    this.camera.bottom = cy - halfH;
    this.camera.updateProjectionMatrix();
    // The horizon sits behind the object's upper half; it stands on the paving.
    this.yardMat.uniforms.uHorizon.value = b.y0 + (b.y1 - b.y0) * 0.62;
  }

  // ---------------------------------------------------------------- build

  /** Show a level's side: the object's mask, pattern and grime. */
  build(grid: WashGrid, def: LevelDef, side: SideDef = def, patternFamily?: string): void {
    this.grid = grid;
    this.seen = -1;
    const { w, h } = grid;
    // High-res silhouette and detail lines.
    this.maskTex?.dispose();
    const mw = w * MASK_RES, mh = h * MASK_RES;
    const data = new Uint8Array(mw * mh * 4);
    const ob = objectById(def.object);
    const pl = grid.placement;
    const px = 1 / (pl.scale * MASK_RES);
    for (let j = 0; j < mh; j++)
      for (let i = 0; i < mw; i++) {
        const u = ((i + 0.5) / MASK_RES - pl.cx) / pl.scale, v = ((j + 0.5) / MASK_RES - pl.cy) / pl.scale;
        const d = evalOps(ob.ops, u, v);
        const a = Math.max(0, Math.min(1, 0.5 - d / px));
        let line = 0;
        if (a > 0 && ob.lines) for (const grp of ob.lines) line = Math.max(line, Math.max(0, Math.min(1, 0.5 - evalOps(grp, u, v) / px)));
        const k = (j * mw + i) * 4;
        data[k] = Math.round(a * 255);
        data[k + 1] = Math.round(line * a * 255);
        data[k + 3] = 255;
      }
    this.maskTex = new THREE.DataTexture(data, mw, mh, THREE.RGBAFormat);
    this.maskTex.magFilter = this.maskTex.minFilter = THREE.LinearFilter;
    this.maskTex.needsUpdate = true;
    this.grimeTex?.dispose();
    this.miscTex?.dispose();
    const mk = () => {
      const t = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
      t.magFilter = t.minFilter = THREE.LinearFilter;
      t.needsUpdate = true;
      return t;
    };
    this.grimeTex = mk();
    this.miscTex = mk();
    const u = this.objMat.uniforms;
    u.uMask.value = this.maskTex;
    u.uGrime.value = this.grimeTex;
    u.uMisc.value = this.miscTex;
    (u.uGrid.value as THREE.Vector2).set(w, h);
    (u.uPlace.value as THREE.Vector3).set(pl.cx, pl.cy, pl.scale);
    u.uFamily.value = family(patternFamily ?? side.pattern.family).index;
    const pal = PALETTES[side.pattern.palette % PALETTES.length];
    (u.uPal.value as THREE.Vector3[]).forEach((vec, i) => {
      const c = new THREE.Color(pal[i]);
      vec.set(c.r, c.g, c.b);
    });
    u.uPatSeed.value = (side.pattern.seed % 1000) / 1000;
    const types = side.layers.map((l) => GRIME_INDEX[l.type]);
    (u.uLayerType.value as THREE.Vector3).set(types[0] ?? -1, types[1] ?? -1, types[2] ?? -1);
    u.uPulse.value = 0;
    u.uShine.value = -1;
    this.obj.geometry.dispose();
    this.obj.geometry = new THREE.PlaneGeometry(w, h);
    this.shadow.geometry.dispose();
    this.shadow.geometry = new THREE.PlaneGeometry(w, h);
    this.shadowMat.uniforms.uMask.value = this.maskTex;
    this.shadow.position.set(3, -3, -1);
    this.objGroup.scale.set(1, 1, 1);
    for (const sp of this.sparkleSprites) this.scene.remove(sp);
    this.sparkleSprites = grid.sparkles.map((s) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.sparkleTex, transparent: true, depthTest: false }));
      sp.position.set(s.x - w / 2, s.y - h / 2, 4);
      sp.scale.set(10, 10, 1);
      sp.visible = false;
      this.scene.add(sp);
      return sp;
    });
    this.drops = [];
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let k = 0; k < grid.inside.length; k++)
      if (grid.inside[k]) {
        const i = k % w, j = Math.floor(k / w);
        x0 = Math.min(x0, i);
        x1 = Math.max(x1, i + 1);
        y0 = Math.min(y0, j);
        y1 = Math.max(y1, j + 1);
      }
    this.box = { x0: x0 - w / 2, x1: x1 - w / 2, y0: y0 - h / 2, y1: y1 - h / 2 };
    this.sync();
    this.fit();
  }

  /** Re-read the grid into the textures if it changed. */
  sync(): void {
    const g = this.grid;
    if (!g || !this.grimeTex || !this.miscTex || g.version === this.seen) return;
    this.seen = g.version;
    const gd = this.grimeTex.image.data as Uint8Array;
    const md = this.miscTex.image.data as Uint8Array;
    const L = g.layers;
    for (let k = 0; k < g.inside.length; k++) {
      const o = k * 4;
      gd[o] = L[0] ? Math.min(255, L[0][k] * 255) : 0;
      gd[o + 1] = L[1] ? Math.min(255, L[1][k] * 255) : 0;
      gd[o + 2] = L[2] ? Math.min(255, L[2][k] * 255) : 0;
      gd[o + 3] = Math.min(255, g.gum[k] * 255);
      md[o] = g.foam[k] > 0 ? Math.min(255, (g.foam[k] / FOAM_TIME) * 400) : 0;
      md[o + 1] = g.wet[k] * 255;
      md[o + 2] = Math.min(255, g.streak[k] * 400);
      md[o + 3] = g.sticker[k] === 1 ? 128 : g.sticker[k] === 2 ? 255 : 0;
    }
    this.grimeTex.needsUpdate = true;
    this.miscTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- picking

  private origin(): { x: number; y: number } {
    return this.grid ? { x: -this.grid.w / 2, y: -this.grid.h / 2 } : { x: 0, y: 0 };
  }

  clientToGrid(cx: number, cy: number): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const nx = (cx - r.left) / r.width, ny = (cy - r.top) / r.height;
    const wx = this.camera.left + nx * (this.camera.right - this.camera.left);
    const wy = this.camera.top - ny * (this.camera.top - this.camera.bottom);
    const o = this.origin();
    return { x: wx - o.x, y: wy - o.y };
  }

  gridToClient(x: number, y: number): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const o = this.origin();
    const wx = x + o.x, wy = y + o.y;
    return {
      x: r.left + ((wx - this.camera.left) / (this.camera.right - this.camera.left)) * r.width,
      y: r.top + ((this.camera.top - wy) / (this.camera.top - this.camera.bottom)) * r.height,
    };
  }

  // ---------------------------------------------------------------- spray and effects

  /** Where the nozzle is aiming (grid cells), and whether it's spraying. */
  setAim(at: { x: number; y: number } | null, spraying: boolean, id: NozzleId, turbo: boolean): void {
    this.aim = at;
    this.spraying = spraying && !!at;
    this.nozzleId = id;
    const o = this.origin();
    if (!at) {
      this.nozzleSprite.visible = false;
      this.ring.visible = false;
      return;
    }
    const r = nozzle(id).radius;
    this.ring.visible = true;
    this.ring.position.set(at.x + o.x, at.y + o.y, 3);
    this.ring.scale.setScalar(r);
    this.ringMat.color.set(turbo ? 0xffb43c : id === "soap" ? 0xffffff : id === "jet" ? 0x7fd0ff : 0xffffff);
    this.nozzleSprite.visible = true;
    this.nozzleSprite.position.set(at.x + o.x + TIP.x, at.y + o.y + TIP.y, 5);
    this.nozzleSprite.scale.set(46, 46, 1);
  }

  /** Spray droplets from the tip to the aim, and splashes where grime comes off. */
  private emit(dt: number): void {
    if (!this.spraying || !this.aim) return;
    const o = this.origin();
    const z = nozzle(this.nozzleId);
    const tipX = this.aim.x + o.x + TIP.x, tipY = this.aim.y + o.y + TIP.y;
    const n = Math.min(14, Math.round(dt * 420));
    for (let i = 0; i < n && this.drops.length < MAX_DROPS; i++) {
      const ang = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * z.radius;
      const hx = this.aim.x + o.x + Math.cos(ang) * rr, hy = this.aim.y + o.y + Math.sin(ang) * rr;
      const life = 0.09 + Math.random() * 0.05;
      this.drops.push({ x: tipX, y: tipY, vx: (hx - tipX) / life, vy: (hy - tipY) / life, life: 0, max: life, size: this.nozzleId === "soap" ? 1.6 : 0.9, splash: false });
    }
  }

  /** Splashes and a few flecks of grime where it's washing off. */
  splash(at: { x: number; y: number }, amount: number): void {
    const o = this.origin();
    const n = Math.min(6, 1 + Math.round(amount / 6));
    for (let i = 0; i < n && this.drops.length < MAX_DROPS; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 40;
      this.drops.push({ x: at.x + o.x, y: at.y + o.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 20, life: 0, max: 0.35 + Math.random() * 0.2, size: 0.8 + Math.random() * 0.8, splash: true });
    }
  }

  sparkleFound(i: number): void {
    const sp = this.sparkleSprites[i];
    if (!sp) return;
    sp.visible = true;
    void this.tweens.to(0.5, (t) => sp.scale.setScalar(10 + 8 * Math.sin(t * Math.PI)), { ease: ease.outCubic });
  }

  sparkleClient(i: number): { x: number; y: number } | null {
    const g = this.grid;
    const s = g?.sparkles[i];
    return s ? this.gridToClient(s.x, s.y) : null;
  }

  set pulse(on: boolean) {
    this.objMat.uniforms.uPulse.value = on ? 1 : 0;
  }

  /** The reveal: a shine sweeps over the clean pattern and the object does a little hop. */
  reveal(): Promise<void> {
    this.setAim(null, false, this.nozzleId, false);
    const u = this.objMat.uniforms;
    u.uPulse.value = 0;
    void this.tweens.to(0.5, (t) => this.objGroup.position.set(0, Math.sin(t * Math.PI) * 6, 0));
    return this.tweens.to(0.9, (t) => (u.uShine.value = -1.4 + t * 2.8), { ease: ease.inOutQuad }).then(() => {
      u.uShine.value = -1;
    });
  }

  /** Two sides: the object flips over (squash to nothing, swap, grow back). */
  async flip(swap: () => void): Promise<void> {
    this.setAim(null, false, this.nozzleId, false);
    await this.tweens.to(0.3, (t) => this.objGroup.scale.set(1 - t, 1, 1), { ease: ease.inOutQuad });
    swap();
    this.objGroup.scale.set(0.001, 1, 1);
    await this.tweens.to(0.3, (t) => this.objGroup.scale.set(t, 1, 1), { ease: ease.inOutQuad });
  }

  // ---------------------------------------------------------------- frame

  render(dt: number): void {
    this.time += dt;
    this.tweens.update(dt);
    this.sync();
    this.objMat.uniforms.uTime.value = this.time;
    this.yardMat.uniforms.uTime.value = this.time;
    this.emit(dt);
    let n = 0;
    this.drops = this.drops.filter((d) => {
      d.life += dt;
      if (d.life >= d.max) return false;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.splash) d.vy -= 160 * dt;
      const t = d.life / d.max;
      this.dummy.position.set(d.x, d.y, 2);
      this.dummy.scale.setScalar(d.size * (d.splash ? 1 - t : 0.6 + t * 0.6));
      this.dummy.updateMatrix();
      this.dropMesh.setMatrixAt(n, this.dummy.matrix);
      if (this.rainbow > 0) this.dropMesh.setColorAt(n, new THREE.Color().setHSL((this.time * 0.5 + n * 0.013) % 1, 0.8, 0.75));
      n++;
      return true;
    });
    this.dropMesh.count = n;
    this.dropMesh.instanceMatrix.needsUpdate = true;
    if (this.dropMesh.instanceColor) this.dropMesh.instanceColor.needsUpdate = true;
    for (const sp of this.sparkleSprites) if (sp.visible) (sp.material as THREE.SpriteMaterial).rotation = Math.sin(this.time * 3) * 0.3;
    this.renderer.render(this.scene, this.camera);
  }
}
