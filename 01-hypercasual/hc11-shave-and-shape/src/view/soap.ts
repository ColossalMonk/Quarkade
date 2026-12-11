// The soap view (DESIGN.md §2): a perspective look down at a bathroom bench. The bar's top face is a
// plane whose shader reads the carving grid as a texture; the walls of the cuts are rebuilt from
// marching squares whenever the grid changes. Loose pieces become their own small meshes and tumble
// away; shavings are instanced curls. World units: x right, y away from the camera, z up.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { Chunk, Grid } from "../logic/grid.ts";
import { CHARM, EMPTY, PUMICE } from "../logic/grid.ts";
import type { LevelDef } from "../logic/level.ts";
import type { SoapType } from "../data/soaps.ts";
import { CHARMS } from "../data/soaps.ts";
import { createBackdropMaterial, createBenchMaterial, createTopMaterial, createWallMaterial, soapPatternUniforms } from "./materials.ts";
import type { SoapUniforms } from "./materials.ts";

/** World size of one grid cell. */
export const CELL = 0.025;
const FOV = 32;
const TILT = THREE.MathUtils.degToRad(34);
const MAX_CURLS = 160;

export interface BenchStyle {
  wallTop: string;
  wallBottom: string;
  tile: string;
  grout: string;
}

// ---------------------------------------------------------------- field helpers

/** Box blur (separable, running sums) of a w x h float field with radius r. */
function boxBlur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(w * h);
  const out = new Float32Array(w * h);
  const n = 2 * r + 1;
  for (let j = 0; j < h; j++) {
    let s = 0;
    for (let i = -r; i <= r; i++) s += src[j * w + Math.min(w - 1, Math.max(0, i))];
    for (let i = 0; i < w; i++) {
      tmp[j * w + i] = s / n;
      s += src[j * w + Math.min(w - 1, i + r + 1)] - src[j * w + Math.max(0, i - r)];
    }
  }
  for (let i = 0; i < w; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += tmp[Math.min(h - 1, Math.max(0, j)) * w + i];
    for (let j = 0; j < h; j++) {
      out[j * w + i] = s / n;
      s += tmp[Math.min(h - 1, j + r + 1) * w + i] - tmp[Math.max(0, j - r) * w + i];
    }
  }
  return out;
}

/**
 * Marching squares on a field sampled at cell centres: vertical wall quads (6 vertices each) from
 * z = 0 to `top`, world positions relative to `origin` (world of grid coordinate 0,0).
 */
class WallBuilder {
  pos = new Float32Array(6 * 3 * 2048);
  nrm = new Float32Array(6 * 3 * 2048);
  count = 0;

  private grow(): void {
    const p = new Float32Array(this.pos.length * 2);
    p.set(this.pos);
    this.pos = p;
    const q = new Float32Array(this.nrm.length * 2);
    q.set(this.nrm);
    this.nrm = q;
  }

  /** `topAt(x)` (field cells) gives a varying wall height (a turned bar); otherwise walls are `top` tall. */
  build(f: Float32Array, w: number, h: number, ox: number, oy: number, top: number, topAt?: (x: number) => number): void {
    this.count = 0;
    this.topAt = topAt ?? null;
    const iso = 0.5;
    for (let j = 0; j < h - 1; j++)
      for (let i = 0; i < w - 1; i++) {
        const v00 = f[j * w + i], v10 = f[j * w + i + 1], v11 = f[(j + 1) * w + i + 1], v01 = f[(j + 1) * w + i];
        const c = (v00 >= iso ? 1 : 0) | (v10 >= iso ? 2 : 0) | (v11 >= iso ? 4 : 0) | (v01 >= iso ? 8 : 0);
        if (c === 0 || c === 15) continue;
        const x = i + 0.5, y = j + 0.5;
        const t = (a: number, b: number) => (iso - a) / (b - a || 1e-6);
        const e = [
          [x + t(v00, v10), y],
          [x + 1, y + t(v10, v11)],
          [x + t(v01, v11), y + 1],
          [x, y + t(v00, v01)],
        ];
        const gx = (v10 + v11 - v00 - v01) / 2, gy = (v01 + v11 - v00 - v10) / 2;
        const gl = Math.hypot(gx, gy) || 1;
        const nx = -gx / gl, ny = -gy / gl;
        const centre = (v00 + v10 + v11 + v01) / 4 >= iso;
        const seg = (a: number, b: number) => this.quad(e[a][0], e[a][1], e[b][0], e[b][1], nx, ny, ox, oy, top);
        switch (c) {
          case 1: case 14: seg(3, 0); break;
          case 2: case 13: seg(0, 1); break;
          case 3: case 12: seg(3, 1); break;
          case 4: case 11: seg(1, 2); break;
          case 6: case 9: seg(0, 2); break;
          case 7: case 8: seg(3, 2); break;
          case 5:
            if (centre) (seg(0, 1), seg(2, 3));
            else (seg(3, 0), seg(1, 2));
            break;
          case 10:
            if (centre) (seg(3, 0), seg(1, 2));
            else (seg(0, 1), seg(2, 3));
            break;
        }
      }
  }

  private topAt: ((x: number) => number) | null = null;

  private quad(x0: number, y0: number, x1: number, y1: number, nx: number, ny: number, ox: number, oy: number, top: number): void {
    if ((this.count + 6) * 3 > this.pos.length) this.grow();
    const ax = ox + x0 * CELL, ay = oy + y0 * CELL, bx = ox + x1 * CELL, by = oy + y1 * CELL;
    const ta = this.topAt ? this.topAt(x0) : top, tb = this.topAt ? this.topAt(x1) : top;
    const v = [ax, ay, 0, bx, by, 0, bx, by, tb, ax, ay, 0, bx, by, tb, ax, ay, ta];
    this.pos.set(v, this.count * 3);
    for (let k = 0; k < 6; k++) this.nrm.set([nx, ny, 0], (this.count + k) * 3);
    this.count += 6;
  }

  geometry(geo?: THREE.BufferGeometry): THREE.BufferGeometry {
    const g = geo ?? new THREE.BufferGeometry();
    const pa = g.getAttribute("position") as THREE.BufferAttribute | undefined;
    if (!pa || pa.array.length < this.count * 3) {
      const cap = Math.max(this.count * 3, 6 * 3 * 512) * 2;
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(cap), 3));
      g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(cap), 3));
    }
    const P = g.getAttribute("position") as THREE.BufferAttribute;
    const N = g.getAttribute("normal") as THREE.BufferAttribute;
    (P.array as Float32Array).set(this.pos.subarray(0, this.count * 3));
    (N.array as Float32Array).set(this.nrm.subarray(0, this.count * 3));
    P.needsUpdate = true;
    N.needsUpdate = true;
    g.setDrawRange(0, this.count);
    g.computeBoundingSphere();
    return g;
  }
}

function makeOccTexture(w: number, h: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** One soap curl: a ribbon wound in a tightening spiral. */
function curlGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const idx: number[] = [];
  const N = 28;
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const a = t * Math.PI * 3.2;
    const r = 0.055 * (1 - 0.55 * t);
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r + r;
    const along = t * 0.05;
    const wdt = 0.026 * (1 - 0.3 * t);
    pos.push(cx, along - wdt, cz, cx, along + wdt, cz);
    if (k < N) {
      const b = k * 2;
      idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function emojiTexture(icon: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const g = c.getContext("2d")!;
  g.font = `64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(icon, 48, 54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Curl {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rz: number;
  rx: number;
  spin: number;
  s: number;
  life: number;
  landed: boolean;
}

interface Falling {
  group: THREE.Group;
  vx: number;
  vy: number;
  vz: number;
  spin: THREE.Vector3;
  t: number;
  dispose: () => void;
  charm?: THREE.Sprite;
}

export class SoapView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
  readonly tweens = new Tweens();
  /** Press art: extra room around the bar (world units). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  private shared: SoapUniforms = soapPatternUniforms();
  private topMat = createTopMaterial(this.shared);
  private wallMat = createWallMaterial(this.shared);
  private benchMat = createBenchMaterial();
  private backMat = createBackdropMaterial();
  private top: THREE.Mesh;
  private walls: THREE.Mesh;
  private bench: THREE.Mesh;
  private back: THREE.Mesh;
  private walling = new WallBuilder();
  private occTex: THREE.DataTexture | null = null;
  private sdfTex: THREE.DataTexture | null = null;
  private marksTex: THREE.DataTexture | null = null;
  private blackTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
  private grid: Grid | null = null;
  private def: LevelDef | null = null;
  private seen = -1;
  private topZ = 0.85;
  private origin = new THREE.Vector2();
  private barMin = new THREE.Vector2();
  private barMax = new THREE.Vector2();
  private safe = { top: 100, bottom: 110 };
  private viewW = 400;
  private viewH = 700;
  private time = 0;
  private bladeGroup = new THREE.Group();
  private ring: THREE.Mesh;
  private ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false });
  private knife = new THREE.Group();
  private curlMesh: THREE.InstancedMesh;
  private curls: Curl[] = [];
  private curlNext = 0;
  private falling: Falling[] = [];
  private charmSprites: THREE.Sprite[] = [];
  private soap: SoapType | null = null;
  private dummy = new THREE.Object3D();
  private raycaster = new THREE.Raycaster();
  private wobble = 0;
  /** Turn the bar: the soap's height per grid column (world), or null for a flat-topped bar. */
  private heights: Float32Array | null = null;
  private turnOff = 0;
  /** The bar's top and walls, so the whole bar can tip over. */
  private barGroup = new THREE.Group();

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.blackTex.needsUpdate = true;
    this.scene.add(new THREE.HemisphereLight(0xfff6ee, 0x9a8a80, 1.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.5);
    sun.position.set(-3, -2, 6);
    this.scene.add(sun);
    this.camera.up.set(0, 0, 1);
    this.bench = new THREE.Mesh(new THREE.PlaneGeometry(80, 60), this.benchMat);
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), this.backMat);
    this.back.rotation.x = Math.PI / 2;
    this.top = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.topMat);
    this.walls = new THREE.Mesh(new THREE.BufferGeometry(), this.wallMat);
    this.walls.frustumCulled = false;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 40), this.ringMat);
    this.ring.renderOrder = 10;
    this.bladeGroup.add(this.ring, this.knife);
    this.bladeGroup.visible = false;
    this.curlMesh = new THREE.InstancedMesh(curlGeometry(), new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.18 }), MAX_CURLS);
    this.curlMesh.count = 0;
    this.curlMesh.frustumCulled = false;
    this.barGroup.add(this.walls, this.top);
    this.scene.add(this.back, this.bench, this.barGroup, this.curlMesh, this.bladeGroup);
    this.setBladeLook(0);
  }

  // ---------------------------------------------------------------- style

  applyBench(s: BenchStyle): void {
    (this.backMat.uniforms.uTop.value as THREE.Color).set(s.wallTop);
    (this.backMat.uniforms.uBottom.value as THREE.Color).set(s.wallBottom);
    (this.benchMat.uniforms.uTile.value as THREE.Color).set(s.tile);
    (this.benchMat.uniforms.uGrout.value as THREE.Color).set(s.grout);
  }

  applySoap(s: SoapType): void {
    this.soap = s;
    this.shared.uPattern.value = s.pattern;
    s.colors.forEach((c, i) => (this.shared[`uC${i + 1}`].value as THREE.Color).set(c));
  }

  set symbols(on: boolean) {
    this.topMat.uniforms.uSymbols.value = on ? 1 : 0;
  }

  setGuide(on: boolean): void {
    this.topMat.uniforms.uGuide.value = on ? 1 : 0;
  }

  /** 0 knife, 1 wooden spatula, 2 wire loop, 3 gold knife. */
  setBladeLook(look: number): void {
    this.knife.clear();
    const handleCol = [0xe0705a, 0xc89060, 0x5f8fd0, 0x3b2a1e][look] ?? 0xe0705a;
    const bladeCol = [0xe8edf2, 0xd9a86c, 0xb0b8c0, 0xf2cf5b][look] ?? 0xe8edf2;
    const metal = new THREE.MeshStandardMaterial({ color: bladeCol, metalness: look === 1 ? 0 : 0.7, roughness: look === 1 ? 0.7 : 0.25 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.6, 12), new THREE.MeshStandardMaterial({ color: handleCol, roughness: 0.5 }));
    let blade: THREE.Mesh;
    if (look === 2) {
      blade = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.012, 8, 24), metal);
      blade.position.set(0, -0.1, 0.02);
    } else {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(-0.07, -0.34);
      shape.lineTo(0.07, -0.34);
      shape.lineTo(look === 1 ? 0.07 : 0.03, 0);
      blade = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.012, bevelEnabled: false }), metal);
    }
    handle.position.set(0, -0.64, 0);
    const arm = new THREE.Group();
    arm.add(blade, handle);
    // Lean the knife towards the camera and a little to the right, tip at the origin.
    arm.rotation.set(-0.42, 0, -0.45);
    arm.scale.setScalar(1.35);
    this.knife.add(arm);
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

  private fit(): void {
    const fp = this.framePad;
    const x0 = this.barMin.x - 0.25 - fp.left, x1 = this.barMax.x + 0.25 + fp.right;
    const y0 = this.barMin.y - 0.25 - fp.bottom, y1 = this.barMax.y + 0.25 + fp.top;
    const corners = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [0, this.topZ].map((z) => new THREE.Vector3(x, y, z))));
    this.camera.aspect = this.viewW / Math.max(1, this.viewH);
    const usable = { top: 1 - (2 * this.safe.top) / this.viewH, bottom: -1 + (2 * this.safe.bottom) / this.viewH };
    const availH = Math.max(0.2, usable.top - usable.bottom);
    const availW = 1.86;
    const cy = (y0 + y1) / 2;
    const target = new THREE.Vector3((x0 + x1) / 2, cy, 0);
    let dist = 8;
    for (let it = 0; it < 8; it++) {
      this.camera.position.set(target.x, target.y - Math.sin(TILT) * dist, Math.cos(TILT) * dist);
      this.camera.lookAt(target);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      let nx0 = Infinity, nx1 = -Infinity, ny0 = Infinity, ny1 = -Infinity;
      for (const c of corners) {
        const v = c.clone().project(this.camera);
        nx0 = Math.min(nx0, v.x);
        nx1 = Math.max(nx1, v.x);
        ny0 = Math.min(ny0, v.y);
        ny1 = Math.max(ny1, v.y);
      }
      const s = Math.max((nx1 - nx0) / availW, (ny1 - ny0) / availH);
      dist *= s;
      // Shift so the bar sits in the middle of the usable band.
      const off = (ny0 + ny1) / 2 - (usable.top + usable.bottom) / 2;
      const worldPerNdc = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * dist;
      target.y += off * worldPerNdc * 1.1;
    }
    this.camera.position.set(target.x, target.y - Math.sin(TILT) * dist, Math.cos(TILT) * dist);
    this.camera.lookAt(target);
    this.camera.updateProjectionMatrix();
    this.back.position.set(target.x, this.barMax.y + 3.5, 0);
    this.bench.position.set(target.x, this.barMax.y + 3.5 - 30, 0);
  }

  // ---------------------------------------------------------------- build

  /**
   * Show a level's grid. For the side of a turned bar, `turned` gives the height of the soap in each
   * grid column, the offset of its floor in the old bar, and the old bar's size (for the pattern).
   */
  build(grid: Grid, def: LevelDef, turned?: { heights: Float32Array; turnOff: number; size: [number, number, number] }): void {
    this.grid = grid;
    this.def = def;
    this.seen = -1;
    const { w, h, pad } = grid;
    this.heights = turned?.heights ?? null;
    this.turnOff = turned?.turnOff ?? 0;
    this.topZ = this.heights ? Math.max(0.05, ...this.heights) : def.depth * CELL;
    this.barGroup.rotation.set(0, 0, 0);
    this.barGroup.position.set(0, 0, 0);
    this.origin.set((-w / 2) * CELL, (-h / 2) * CELL);
    this.barMin.set(this.origin.x + pad * CELL, this.origin.y + pad * CELL);
    this.barMax.set(this.barMin.x + def.bar.w * CELL, this.barMin.y + def.bar.h * CELL);
    this.occTex?.dispose();
    this.sdfTex?.dispose();
    this.marksTex?.dispose();
    this.occTex = makeOccTexture(w, h);
    // Signed distance to the outline, ±16 cells into one byte.
    const sdf = new Uint8Array(w * h * 4);
    for (let k = 0; k < w * h; k++) {
      const sd = grid.target[k] ? -grid.distIn[k] + 0.5 : grid.distOut[k] - 0.5;
      sdf[k * 4] = Math.round(Math.max(0, Math.min(1, sd / 32 + 0.5)) * 255);
    }
    this.sdfTex = new THREE.DataTexture(sdf, w, h, THREE.RGBAFormat);
    this.sdfTex.magFilter = this.sdfTex.minFilter = THREE.LinearFilter;
    this.sdfTex.needsUpdate = true;
    this.marksTex = new THREE.DataTexture(new Uint8Array(w * h * 4), w, h, THREE.RGBAFormat);
    this.marksTex.magFilter = this.marksTex.minFilter = THREE.LinearFilter;
    this.marksTex.needsUpdate = true;
    const barOrigin = new THREE.Vector3(this.barMin.x, this.barMin.y, 0);
    for (const m of [this.topMat, this.wallMat]) {
      m.uniforms.uOcc.value = this.occTex;
      (m.uniforms.uGrid.value as THREE.Vector2).set(w, h);
      (m.uniforms.uGridOrigin.value as THREE.Vector2).copy(this.origin);
      (m.uniforms.uBarOrigin.value as THREE.Vector3).copy(barOrigin);
      m.uniforms.uCell.value = CELL;
      m.uniforms.uTop.value = this.topZ;
      m.uniforms.uTurned.value = turned ? 1 : 0;
      m.uniforms.uTurnOff.value = this.turnOff;
    }
    if (turned) (this.shared.uBarSize.value as THREE.Vector3).set(...turned.size);
    else (this.shared.uBarSize.value as THREE.Vector3).set(def.bar.w, def.bar.h, def.depth);
    this.topMat.uniforms.uSdf.value = this.sdfTex;
    this.topMat.uniforms.uMarks.value = this.marksTex;
    this.topMat.uniforms.uBand.value = def.band;
    this.topMat.uniforms.uBlade.value = def.blade;
    this.topMat.uniforms.uAxis.value = grid.axis ?? -1;
    this.topMat.uniforms.uOutline.value = 1;
    this.topMat.uniforms.uShine.value = -1;
    this.topMat.uniforms.uGuide.value = 0;
    this.benchMat.uniforms.uOcc.value = this.occTex;
    (this.benchMat.uniforms.uGrid.value as THREE.Vector2).set(w, h);
    (this.benchMat.uniforms.uGridOrigin.value as THREE.Vector2).copy(this.origin);
    this.benchMat.uniforms.uCell.value = CELL;
    this.top.geometry.dispose();
    this.top.geometry = this.topPlane(w, h, this.origin.x, this.origin.y, 0);
    this.top.position.set(0, 0, 0);
    (this.ring.geometry as THREE.RingGeometry).dispose();
    const r = def.blade * CELL;
    this.ring.geometry = new THREE.RingGeometry(r - 0.012, r + 0.004, 40);
    // Clear the last level's effects.
    for (const f of this.falling) f.dispose();
    this.falling = [];
    this.curls = [];
    this.curlNext = 0;
    this.curlMesh.count = 0;
    for (const s of this.charmSprites) this.scene.remove(s);
    this.charmSprites = grid.charms.map((ch) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTexture(CHARMS[ch.kind].icon), transparent: true, depthTest: false, opacity: 0 }));
      sp.position.set(this.origin.x + ch.x * CELL, this.origin.y + ch.y * CELL, this.topZ * 0.6);
      const s = ch.r * 2.6 * CELL;
      sp.scale.set(s, s, 1);
      sp.renderOrder = 5;
      this.scene.add(sp);
      return sp;
    });
    this.sync();
    this.fit();
  }

  /** Re-read the grid if it changed (textures and walls). */
  sync(): void {
    const g = this.grid;
    if (!g || !this.occTex || g.version === this.seen) return;
    this.seen = g.version;
    const { w, h } = g;
    const N = w * h;
    const solid = new Float32Array(N);
    const pum = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const v = g.cells[k];
      solid[k] = v !== EMPTY ? 1 : 0;
      pum[k] = v === PUMICE ? 1 : 0;
    }
    const r1 = boxBlur(solid, w, h, 1);
    const r3 = boxBlur(solid, w, h, 3);
    const p1 = boxBlur(pum, w, h, 1);
    const data = this.occTex.image.data as Uint8Array;
    for (let k = 0; k < N; k++) {
      data[k * 4] = Math.round(r1[k] * 255);
      data[k * 4 + 1] = Math.round(p1[k] * 255);
      data[k * 4 + 2] = Math.round(r3[k] * 255);
      data[k * 4 + 3] = 255;
    }
    this.occTex.needsUpdate = true;
    this.walling.build(r1, w, h, this.origin.x, this.origin.y, this.topZ, this.heights ? (x) => this.heightAt(x) : undefined);
    this.walls.geometry = this.walling.geometry(this.walls.geometry);
    this.updateCharms();
  }

  /** Charms show through as the soap around them gets thin. */
  private updateCharms(): void {
    const g = this.grid!;
    g.charms.forEach((ch, i) => {
      const sp = this.charmSprites[i];
      if (!sp || ch.freed) return;
      let nearest = 99;
      const R = 12;
      for (let j = Math.floor(ch.y - R); j <= ch.y + R; j++)
        for (let k = Math.floor(ch.x - R); k <= ch.x + R; k++) {
          if (k < 0 || j < 0 || k >= g.w || j >= g.h) continue;
          if (g.cells[j * g.w + k] === EMPTY) nearest = Math.min(nearest, Math.hypot(k + 0.5 - ch.x, j + 0.5 - ch.y) - ch.r);
        }
      const reveal = Math.max(0, Math.min(1, 1 - (nearest - 1) / 9));
      (sp.material as THREE.SpriteMaterial).opacity = 0.08 + reveal * 0.82;
      (sp.material as THREE.SpriteMaterial).color.setScalar(ch.chipped ? 0.65 : 1);
    });
  }

  /** A crack: a jagged line from the chip into the shape, drawn into the marks texture. */
  crack(at: { x: number; y: number }): void {
    const g = this.grid;
    if (!g || !this.marksTex) return;
    const data = this.marksTex.image.data as Uint8Array;
    // Head inwards: down the distance field.
    let x = at.x, y = at.y;
    let len = 0;
    const paint = (px: number, py: number) => {
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const i = Math.floor(px + dx * 0.5), j = Math.floor(py + dy * 0.5);
          if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue;
          const k = j * g.w + i;
          data[k * 4] = Math.min(255, data[k * 4] + (dx === 0 && dy === 0 ? 255 : 90));
        }
    };
    let ang = Math.random() * Math.PI * 2;
    const inward = () => {
      const sd = (px: number, py: number) => g.signedDist(px, py);
      const gx = sd(x + 1, y) - sd(x - 1, y), gy = sd(x, y + 1) - sd(x, y - 1);
      return Math.atan2(-gy, -gx);
    };
    ang = inward();
    while (len < 16 + Math.random() * 10) {
      ang += (Math.random() - 0.5) * 1.1;
      ang = ang * 0.7 + inward() * 0.3;
      x += Math.cos(ang) * 0.8;
      y += Math.sin(ang) * 0.8;
      len += 0.8;
      paint(x, y);
    }
    this.marksTex.needsUpdate = true;
    this.wobble = 1;
  }

  /** Height of the soap's top at grid x (cells): flat, or following a turned bar's columns. */
  heightAt(x: number): number {
    const hs = this.heights;
    if (!hs) return this.topZ;
    const f = Math.max(0, Math.min(hs.length - 1, x - 0.5));
    const i = Math.floor(f);
    const j = Math.min(hs.length - 1, i + 1);
    return hs[i] + (hs[j] - hs[i]) * (f - i);
  }

  /** The top face over bw x bh cells from grid column x0 (world corner ox, oy), at the soap's height. */
  private topPlane(bw: number, bh: number, ox: number, oy: number, x0: number): THREE.BufferGeometry {
    const g = new THREE.PlaneGeometry(bw * CELL, bh * CELL, this.heights ? bw : 1, 1);
    g.translate(ox + (bw * CELL) / 2, oy + (bh * CELL) / 2, 0);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setZ(i, this.heightAt((pos.getX(i) - ox) / CELL + x0));
    if (this.heights) g.computeVertexNormals();
    return g;
  }

  /** Turn the bar: it tips a quarter turn towards the camera about its near bottom edge. */
  turnOver(): Promise<void> {
    this.hideBlade();
    const py = this.barMin.y;
    return this.tweens.to(
      0.75,
      (t) => {
        const a = (t * Math.PI) / 2;
        this.barGroup.rotation.x = a;
        this.barGroup.position.set(0, py * (1 - Math.cos(a)), -py * Math.sin(a));
      },
      { ease: ease.inOutCubic },
    );
  }

  /** Copy of the crack marks (the Sponge and the mend put them back). */
  marksSnapshot(): Uint8Array | null {
    return this.marksTex ? (this.marksTex.image.data as Uint8Array).slice() : null;
  }

  restoreMarks(m: Uint8Array | null): void {
    if (!m || !this.marksTex) return;
    (this.marksTex.image.data as Uint8Array).set(m);
    this.marksTex.needsUpdate = true;
  }

  // ---------------------------------------------------------------- picking

  /** Screen point -> grid cell coordinates on the top face (or null). */
  clientToGrid(cx: number, cy: number): { x: number; y: number } | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    // A turned bar's top isn't flat: settle on the height under the hit point.
    let z = this.topZ;
    const hit = new THREE.Vector3();
    for (let it = 0; it < (this.heights ? 4 : 1); it++) {
      const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -z);
      if (!this.raycaster.ray.intersectPlane(plane, hit)) return null;
      z = this.heightAt((hit.x - this.origin.x) / CELL);
    }
    return { x: (hit.x - this.origin.x) / CELL, y: (hit.y - this.origin.y) / CELL };
  }

  gridToClient(x: number, y: number, z = this.heightAt(x)): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(this.origin.x + x * CELL, this.origin.y + y * CELL, z).project(this.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /** Screen pixels per cell around the bar (for touch offsets and sizes). */
  pxPerCell(): number {
    const g = this.grid;
    if (!g) return 3;
    const a = this.gridToClient(g.w / 2, g.h / 2), b = this.gridToClient(g.w / 2 + 10, g.h / 2);
    return Math.hypot(b.x - a.x, b.y - a.y) / 10;
  }

  // ---------------------------------------------------------------- blade and effects

  showBlade(x: number, y: number, state: "free" | "band" | "deep" | "guard"): void {
    this.bladeGroup.visible = true;
    this.bladeGroup.position.set(this.origin.x + x * CELL, this.origin.y + y * CELL, this.heightAt(x) + 0.004);
    this.ringMat.color.set(state === "free" ? 0xffffff : state === "band" ? 0xffb43c : state === "guard" ? 0x7fc8f8 : 0xff4b3e);
  }

  hideBlade(): void {
    this.bladeGroup.visible = false;
  }

  /** Shavings curl off where the blade is cutting. */
  spawnCurls(x: number, y: number, count: number, dirX: number, dirY: number): void {
    if (!this.soap) return;
    const cols = this.soap.colors;
    for (let n = 0; n < count; n++) {
      const c: Curl = {
        x: this.origin.x + x * CELL,
        y: this.origin.y + y * CELL,
        z: this.topZ,
        vx: -dirY * (Math.random() - 0.5) * 0.8 + dirX * 0.3,
        vy: dirX * (Math.random() - 0.5) * 0.8 + dirY * 0.3,
        vz: 0.8 + Math.random() * 0.6,
        rz: Math.atan2(dirY, dirX) + (Math.random() - 0.5),
        rx: Math.random() * 6,
        spin: (Math.random() - 0.5) * 8,
        s: 1.3 + Math.random() * 0.8,
        life: 0,
        landed: false,
      };
      const i = this.curlNext % MAX_CURLS;
      this.curls[i] = c;
      this.curlNext++;
      const col = this.soap.pattern === 8 ? new THREE.Color().setHSL(Math.random(), 0.75, 0.62) : new THREE.Color(cols[this.soap.pattern === 0 ? 0 : Math.floor(Math.random() * (this.soap.pattern === 3 || this.soap.pattern === 6 ? 1.3 : 4))]);
      this.curlMesh.setColorAt(i, col);
      if (this.curlMesh.instanceColor) this.curlMesh.instanceColor.needsUpdate = true;
    }
    this.curlMesh.count = Math.min(MAX_CURLS, this.curlNext);
  }

  /** Loose pieces become meshes that hop off the bench. */
  dropChunks(chunks: Chunk[]): void {
    const g = this.grid;
    if (!g) return;
    for (const ch of chunks) {
      if (ch.cells.length < 3) continue;
      let i0 = Infinity, i1 = -Infinity, j0 = Infinity, j1 = -Infinity, sx = 0, sy = 0;
      for (const k of ch.cells) {
        const i = k % g.w, j = Math.floor(k / g.w);
        i0 = Math.min(i0, i);
        i1 = Math.max(i1, i);
        j0 = Math.min(j0, j);
        j1 = Math.max(j1, j);
        sx += i + 0.5;
        sy += j + 0.5;
      }
      i0 -= 2;
      j0 -= 2;
      const bw = i1 - i0 + 3, bh = j1 - j0 + 3;
      const f = new Float32Array(bw * bh);
      const pum = new Float32Array(bw * bh);
      for (const k of ch.cells) {
        const i = (k % g.w) - i0, j = Math.floor(k / g.w) - j0;
        f[j * bw + i] = 1;
      }
      const r1 = boxBlur(f, bw, bh, 1);
      const r3 = boxBlur(f, bw, bh, 3);
      void pum;
      const tex = makeOccTexture(bw, bh);
      const data = tex.image.data as Uint8Array;
      for (let k = 0; k < bw * bh; k++) {
        data[k * 4] = Math.round(r1[k] * 255);
        data[k * 4 + 2] = Math.round(r3[k] * 255);
        data[k * 4 + 3] = 255;
      }
      tex.needsUpdate = true;
      const cx = this.origin.x + (sx / ch.cells.length) * CELL, cy = this.origin.y + (sy / ch.cells.length) * CELL;
      const ox = this.origin.x + i0 * CELL, oy = this.origin.y + j0 * CELL;
      const wb = new WallBuilder();
      wb.build(r1, bw, bh, ox - cx, oy - cy, this.topZ, this.heights ? (x) => this.heightAt(x + i0) : undefined);
      const wallGeo = wb.geometry();
      const topGeo = this.topPlane(bw, bh, ox - cx, oy - cy, i0);
      const topMat = createTopMaterial(this.shared);
      const wallMat = createWallMaterial(this.shared);
      // The chunk's geometry is centred on its centroid; the shaders get the world offset back.
      for (const m of [topMat, wallMat]) {
        m.uniforms.uOcc.value = tex;
        (m.uniforms.uGrid.value as THREE.Vector2).set(bw, bh);
        (m.uniforms.uGridOrigin.value as THREE.Vector2).set(ox - cx, oy - cy);
        (m.uniforms.uBarOrigin.value as THREE.Vector3).set(this.barMin.x - cx, this.barMin.y - cy, 0);
        m.uniforms.uCell.value = CELL;
        m.uniforms.uTop.value = this.topZ;
        m.uniforms.uTurned.value = this.heights ? 1 : 0;
        m.uniforms.uTurnOff.value = this.turnOff;
      }
      topMat.uniforms.uSdf.value = this.blackTex;
      topMat.uniforms.uMarks.value = this.blackTex;
      topMat.uniforms.uOutline.value = 0;
      const group = new THREE.Group();
      group.add(new THREE.Mesh(topGeo, topMat), new THREE.Mesh(wallGeo, wallMat));
      group.position.set(cx, cy, 0);
      this.scene.add(group);
      // Fly away from the bar's centre, hop, spin.
      const bcx = (this.barMin.x + this.barMax.x) / 2, bcy = (this.barMin.y + this.barMax.y) / 2;
      let dx = cx - bcx, dy = cy - bcy;
      const dl = Math.hypot(dx, dy) || 1;
      dx /= dl;
      dy /= dl;
      const speed = 1.6 + Math.random() * 0.8;
      const fall: Falling = {
        group,
        vx: dx * speed,
        vy: dy * speed,
        vz: 1.4 + Math.random() * 0.6,
        spin: new THREE.Vector3((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 3),
        t: 0,
        dispose: () => {
          this.scene.remove(group);
          topGeo.dispose();
          wallGeo.dispose();
          topMat.dispose();
          wallMat.dispose();
          tex.dispose();
        },
      };
      for (const ci of ch.charms) {
        const sp = this.charmSprites[ci];
        if (!sp) continue;
        (sp.material as THREE.SpriteMaterial).opacity = 1;
        fall.charm = sp;
      }
      this.falling.push(fall);
    }
  }

  /** Where a freed charm is on screen (for the coin fly). */
  charmClient(i: number): { x: number; y: number } | null {
    const sp = this.charmSprites[i];
    if (!sp) return null;
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = sp.position.clone().project(this.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  /** The finish: a shine sweeps over the soap. */
  polish(): Promise<void> {
    this.hideBlade();
    this.topMat.uniforms.uOutline.value = 0;
    return this.tweens.to(0.9, (t) => (this.topMat.uniforms.uShine.value = -0.3 + t * 1.9), { ease: ease.inOutQuad }).then(() => {
      this.topMat.uniforms.uShine.value = -1;
    });
  }

  /** Celebration: the bar does a little hop. */
  celebrate(): Promise<void> {
    const objs = [this.top, this.walls];
    return this.tweens.to(0.6, (t) => {
      const z = Math.sin(t * Math.PI) * 0.25;
      for (const o of objs) o.position.z = z;
    });
  }

  // ---------------------------------------------------------------- frame

  render(dt: number): void {
    this.time += dt;
    this.tweens.update(dt);
    this.sync();
    this.topMat.uniforms.uTime.value = this.time;
    this.wallMat.uniforms.uTime.value = this.time;
    // A crack makes the bar shudder for a moment.
    if (this.wobble > 0) {
      this.wobble = Math.max(0, this.wobble - dt * 3);
      const s = Math.sin(this.time * 70) * this.wobble * 0.02;
      this.top.position.x = s;
      this.walls.position.x = s;
    }
    // Curls: pop up, fall and settle.
    const g = this.grid;
    for (let i = 0; i < this.curls.length; i++) {
      const c = this.curls[i];
      if (!c) continue;
      if (!c.landed) {
        c.life += dt;
        c.vz -= 6 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.z += c.vz * dt;
        c.rx += c.spin * dt;
        let floor = 0.005;
        if (g) {
          const gi = Math.floor((c.x - this.origin.x) / CELL), gj = Math.floor((c.y - this.origin.y) / CELL);
          if (gi >= 0 && gj >= 0 && gi < g.w && gj < g.h && g.cells[gj * g.w + gi] !== EMPTY) floor = this.heightAt(gi + 0.5) + 0.005;
        }
        if (c.z <= floor && c.vz < 0) {
          c.z = floor;
          c.landed = true;
        }
      }
      const grow = Math.min(1, c.life * 6);
      this.dummy.position.set(c.x, c.y, c.z);
      this.dummy.rotation.set(c.landed ? 0 : c.rx * 0.3, 0, c.rz);
      this.dummy.scale.setScalar(c.s * grow);
      this.dummy.updateMatrix();
      this.curlMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.curlMesh.instanceMatrix.needsUpdate = true;
    // Falling chunks.
    this.falling = this.falling.filter((f) => {
      f.t += dt;
      f.vz -= 7 * dt;
      f.group.position.x += f.vx * dt;
      f.group.position.y += f.vy * dt;
      f.group.position.z += f.vz * dt;
      f.group.rotation.x += f.spin.x * dt;
      f.group.rotation.y += f.spin.y * dt;
      f.group.rotation.z += f.spin.z * dt;
      if (f.charm) {
        f.charm.position.set(f.group.position.x, f.group.position.y, f.group.position.z + this.topZ * 0.6);
      }
      if (f.t > 0.6) f.group.scale.setScalar(Math.max(0.01, 1 - (f.t - 0.6) / 0.5));
      if (f.t > 1.1) {
        f.dispose();
        if (f.charm) f.charm.visible = false;
        return false;
      }
      return true;
    });
    this.renderer.render(this.scene, this.camera);
  }
}
