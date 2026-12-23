// The kitchen view (DESIGN.md §2): a perspective camera looking at a fruit standing on a chopping
// board. The fruit is a lathe mesh whose shader reads the peel grid (re-uploaded while cutting); the
// knife sits at the cut; the peel is a ribbon mesh that hangs off the knife and coils on the board,
// reddening with strain. World units: the fruit's widest radius is 1 × its size scale.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import { ROWS, fruitById } from "../logic/fruits.ts";
import type { Profile } from "../logic/fruits.ts";
import { COLS } from "../logic/peel.ts";
import type { PeelSim } from "../logic/peel.ts";
import type { LevelDef } from "../logic/generator.ts";
import { createBoardMaterial, createFruitMaterial, createRibbonMaterial, createWallMaterial } from "./materials.ts";

const PATTERNS = ["plain", "speckle", "dimple", "stripe", "scale", "fuzz", "net"];
const HANG = 18;
const COIL_MAX = 220;

export interface ViewStyle {
  board: [string, string];
  knife: [string, string];
  light: { tint: string; strength: number };
}

export class PeelView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room (world units) and zoom. */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  zoom = 1;
  private boardMat = createBoardMaterial();
  private wallMat = createWallMaterial();
  private fruitMat = createFruitMaterial();
  private ribbonMat = createRibbonMaterial();
  private fruit: THREE.Mesh;
  private fruitGroup = new THREE.Group();
  private ribbon: THREE.Mesh;
  private ribbonGeo = new THREE.BufferGeometry();
  private knife = new THREE.Group();
  private knifeBlade: THREE.Mesh;
  private knifeHandle: THREE.Mesh;
  private peelTex: THREE.DataTexture;
  private peelData = new Uint8Array(COLS * ROWS * 4);
  private sim: PeelSim | null = null;
  private def: LevelDef | null = null;
  private prof: Profile | null = null;
  private scale = 1;
  private viewW = 400;
  private viewH = 700;
  private safe = { top: 140, bottom: 110 };
  private time = 0;
  private seenCut = -1;
  private seenStrip = -1;
  private snappedAt = -1;
  private bits: Array<{ m: THREE.Mesh; v: THREE.Vector3; life: number }> = [];
  private shake = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), this.boardMat);
    board.rotation.x = -Math.PI / 2;
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), this.wallMat);
    wall.position.set(0, 10, -6);
    this.peelTex = new THREE.DataTexture(this.peelData, COLS, ROWS, THREE.RGBAFormat);
    this.peelTex.magFilter = this.peelTex.minFilter = THREE.LinearFilter;
    this.peelTex.wrapS = THREE.RepeatWrapping;
    this.peelTex.needsUpdate = true;
    this.fruitMat.uniforms.uPeel.value = this.peelTex;
    this.fruit = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), this.fruitMat);
    this.fruitGroup.add(this.fruit);
    this.ribbon = new THREE.Mesh(this.ribbonGeo, this.ribbonMat);
    this.ribbon.frustumCulled = false;
    this.knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.11, 0.02), new THREE.MeshBasicMaterial({ color: 0xd8dee4 }));
    this.knifeBlade.position.x = 0.3;
    this.knifeHandle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.14, 0.09), new THREE.MeshBasicMaterial({ color: 0x8a5a2a }));
    this.knifeHandle.position.x = 0.8;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.02, 0.025), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    edge.position.set(0.3, -0.05, 0);
    this.knife.add(this.knifeBlade, edge, this.knifeHandle);
    this.knife.visible = false;
    this.scene.add(board, wall, this.fruitGroup, this.ribbon, this.knife);
  }

  // ---------------------------------------------------------------- style and layout

  applyStyle(s: ViewStyle): void {
    (this.boardMat.uniforms.uLight.value as THREE.Color).set(s.board[0]);
    (this.boardMat.uniforms.uDark.value as THREE.Color).set(s.board[1]);
    (this.boardMat.uniforms.uTint.value as THREE.Color).set(s.light.tint);
    this.boardMat.uniforms.uTintAmt.value = s.light.strength;
    (this.knifeBlade.material as THREE.MeshBasicMaterial).color.set(s.knife[0]);
    (this.knifeHandle.material as THREE.MeshBasicMaterial).color.set(s.knife[1]);
  }

  set symbols(on: boolean) {
    this.fruitMat.uniforms.uSymbols.value = on ? 1 : 0;
  }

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
    const half = (this.prof?.half ?? 1) * this.scale;
    const R = this.scale;
    // The fruit plus the ribbon and coil to its right.
    const fp = this.framePad;
    const w = (R * 2 + 1.1 + fp.left + fp.right) / this.zoom, h = (half * 2 + 1.0 + fp.top + fp.bottom) / this.zoom;
    const usableH = Math.max(80, this.viewH - this.safe.top - this.safe.bottom);
    this.camera.aspect = this.viewW / this.viewH;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const needH = Math.max(h, w / this.camera.aspect) * (this.viewH / usableH);
    const dist = needH / 2 / Math.tan(fov / 2) + R;
    const cx = 0.3 + (fp.right - fp.left) / 2;
    // Shift the view so the fruit sits in the free band between the HUDs.
    const worldPerPx = needH / this.viewH;
    const cy = half * 0.8 + ((this.safe.top - this.safe.bottom) / 2) * worldPerPx + (fp.top - fp.bottom) / 2;
    const elev = 0.32;
    this.camera.position.set(cx, cy + Math.sin(elev) * dist, Math.cos(elev) * dist);
    this.camera.lookAt(cx, cy, 0);
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- build

  build(def: LevelDef, sim: PeelSim): void {
    this.def = def;
    this.sim = sim;
    const fr = fruitById(def.fruit);
    const prof = sim.rules.profile;
    this.prof = prof;
    this.scale = 0.85 + 0.25 * (fr.size - 1);
    const S = this.scale;
    const pts: THREE.Vector2[] = [];
    for (let j = ROWS; j >= 0; j--) pts.push(new THREE.Vector2(Math.max(0.001, prof.r[j]) * S, prof.y[j] * S));
    this.fruit.geometry.dispose();
    this.fruit.geometry = new THREE.LatheGeometry(pts, 128);
    this.fruitGroup.position.set(0, prof.half * S, 0);
    this.fruitGroup.scale.setScalar(1);
    const u = this.fruitMat.uniforms;
    (u.uSkinA.value as THREE.Color).set(fr.skin[0]);
    (u.uSkinB.value as THREE.Color).set(fr.skin[1]);
    (u.uFlesh.value as THREE.Color).set(fr.flesh);
    u.uPattern.value = PATTERNS.indexOf(fr.pattern);
    u.uGloss.value = fr.gloss;
    u.uBand.value = sim.rules.band;
    u.uGuide.value = 0;
    u.uGleam.value = -1;
    (this.ribbonMat.uniforms.uSkinA.value as THREE.Color).set(fr.skin[0]);
    (this.ribbonMat.uniforms.uSkinB.value as THREE.Color).set(fr.skin[1]);
    (this.ribbonMat.uniforms.uPith.value as THREE.Color).set(new THREE.Color(fr.flesh).lerp(new THREE.Color("#ffffff"), 0.5));
    this.seenCut = -1;
    this.seenStrip = -1;
    this.snappedAt = -1;
    for (const b of this.bits) this.scene.remove(b.m);
    this.bits = [];
    this.ribbonGeo.setDrawRange(0, 0);
    this.sync();
    this.fit();
  }

  setGuide(on: boolean): void {
    this.fruitMat.uniforms.uGuide.value = on ? 1 : 0;
  }

  /** Re-upload the peel grid if it changed. */
  sync(): void {
    const sim = this.sim;
    if (!sim) return;
    const key = sim.cutCount * 7 + sim.overlap;
    if (key === this.seenCut) return;
    this.seenCut = key;
    const d = this.peelData;
    for (let k = 0; k < COLS * ROWS; k++) {
      d[k * 4] = sim.cut[k] ? 255 : 0;
      d[k * 4 + 1] = sim.blem[k] ? 255 : 0;
    }
    this.peelTex.needsUpdate = true;
  }

  /** Where on the fruit's side a blade position is (world): front surface. */
  contact(s: number): THREE.Vector3 {
    const p = this.prof!;
    const f = Math.max(0, Math.min(ROWS, s * ROWS));
    const j = Math.min(ROWS - 1, Math.floor(f)), t = f - j;
    const r = p.r[j] + (p.r[j + 1] - p.r[j]) * t, y = p.y[j] + (p.y[j + 1] - p.y[j]) * t;
    return new THREE.Vector3(0, (y + p.half) * this.scale, r * this.scale);
  }

  /** Screen pixels covered by the fruit's side, top to bottom (for steering). */
  sidePixels(): number {
    if (!this.prof) return 300;
    const a = this.contact(0).project(this.camera), b = this.contact(1).project(this.camera);
    // A little more than the fruit itself, for a finer touch.
    return Math.max(120, (Math.abs(a.y - b.y) / 2) * this.viewH * 1.8);
  }

  /** A client point for a blade position (dev hooks, the coach's hand). */
  bladeToClient(s: number): { x: number; y: number } {
    const p = this.contact(s).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + ((p.x + 1) / 2) * r.width, y: r.top + ((1 - p.y) / 2) * r.height };
  }

  // ---------------------------------------------------------------- the ribbon

  private rebuildRibbon(): void {
    const sim = this.sim!, prof = this.prof!;
    const strip = sim.strip;
    if (!strip.length) {
      this.ribbonGeo.setDrawRange(0, 0);
      return;
    }
    const S = this.scale;
    const width = sim.rules.band * prof.half * 2.3 * S;
    // Total strip length (world): radius × angle turned.
    let L = 0;
    for (let i = 1; i < strip.length; i++) {
      const j = Math.min(ROWS - 1, Math.floor(strip[i].s * ROWS));
      L += (strip[i].a - strip[i - 1].a) * (prof.r[j] || 0.3) * S;
    }
    const pts: THREE.Vector3[] = [], sides: THREE.Vector3[] = [], strain: number[] = [], along: number[] = [];
    const lastK = strip[strip.length - 1].k;
    const snapped = sim.snapped;
    const c = this.contact(sim.blade);
    // The peel drops in front of the fruit, to the right, and coils there.
    const B = new THREE.Vector3(S * 0.75, 0.01, S + 0.3);
    // Hanging part: from the cut, out to the right, down to the board.
    if (!snapped) {
      const P1 = c.clone().add(new THREE.Vector3(0.3, 0.02, 0.25));
      for (let i = 0; i <= HANG; i++) {
        const t = i / HANG;
        const a = c.clone().lerp(P1, t), b = P1.clone().lerp(B, t);
        const p = a.lerp(b, t);
        pts.push(p);
        // Hanging: the strip faces the camera (its width across the path); on the board it lies flat.
        const tan = (i < HANG ? P1.clone().lerp(B, t).sub(c.clone().lerp(P1, t)) : B.clone().sub(P1)).normalize();
        sides.push(new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 0.3, 1)).normalize());
        strain.push(lastK * (1 - t * 0.6));
        along.push(-t);
      }
    }
    // Coiled part on the board: an outward spiral, as long as the strip (compressed).
    const coilLen = Math.max(0, L * 0.45 - (snapped ? 0 : 0.4));
    const C = B.clone().add(new THREE.Vector3(0.05, 0, 0.32));
    const n = Math.min(COIL_MAX, Math.max(2, Math.round(coilLen / 0.03)));
    let acc = 0, phi = Math.atan2(B.z - C.z, B.x - C.x);
    for (let i = 0; i < n && acc <= coilLen; i++) {
      const rad = 0.34 - 0.24 * Math.min(1, acc / Math.max(0.6, coilLen)) * Math.min(1, coilLen / 2);
      const p = new THREE.Vector3(C.x + Math.cos(phi) * rad, 0.012 + acc * 0.002, C.z + Math.sin(phi) * rad);
      pts.push(p);
      sides.push(new THREE.Vector3(Math.cos(phi), 0.6, Math.sin(phi)).normalize());
      const si = Math.max(0, strip.length - 1 - Math.floor((acc / Math.max(0.01, coilLen)) * (strip.length - 1)));
      strain.push(strip[si]?.k ?? 0);
      along.push(acc);
      const step = coilLen / n;
      acc += step;
      phi -= step / Math.max(0.12, rad);
    }
    const count = pts.length;
    const pos = new Float32Array(count * 2 * 3), nor = new Float32Array(count * 2 * 3), uv = new Float32Array(count * 2 * 2);
    const st = new Float32Array(count * 2), al = new Float32Array(count * 2);
    const idx: number[] = [];
    for (let i = 0; i < count; i++) {
      const w = width * (1 - 0.45 * Math.min(1, Math.max(0, strain[i] - 0.5) * 2));
      const p = pts[i], sd = sides[i];
      const next = pts[Math.min(count - 1, i + 1)], prev = pts[Math.max(0, i - 1)];
      const tan = next.clone().sub(prev).normalize();
      const nrm = new THREE.Vector3().crossVectors(tan, sd).normalize();
      for (let e = 0; e < 2; e++) {
        const q = p.clone().addScaledVector(sd, (e - 0.5) * w);
        pos.set([q.x, q.y, q.z], (i * 2 + e) * 3);
        nor.set([nrm.x, nrm.y, nrm.z], (i * 2 + e) * 3);
        uv.set([i / count, e], (i * 2 + e) * 2);
        st[i * 2 + e] = strain[i];
        al[i * 2 + e] = along[i];
      }
      if (i < count - 1 && !(snapped === false && i === HANG)) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = this.ribbonGeo;
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setAttribute("strain", new THREE.BufferAttribute(st, 1));
    g.setAttribute("along", new THREE.BufferAttribute(al, 1));
    g.setIndex(idx);
    g.setDrawRange(0, idx.length);
  }

  // ---------------------------------------------------------------- moments

  /** The peel snapped: a burst of bits at the cut and a jolt. */
  snap(): void {
    if (!this.sim || !this.def) return;
    const c = this.contact(this.sim.blade);
    const fr = fruitById(this.def.fruit);
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.01), new THREE.MeshBasicMaterial({ color: i % 3 ? fr.skin[0] : fr.flesh }));
      m.position.copy(c);
      this.scene.add(m);
      this.bits.push({ m, v: new THREE.Vector3((Math.random() - 0.3) * 2.5, 1 + Math.random() * 1.5, (Math.random() - 0.2) * 1.5), life: 0 });
    }
    this.shake = 0.35;
  }

  /** Done: a gleam runs down the peeled fruit and it hops. */
  finish(): Promise<void> {
    const u = this.fruitMat.uniforms;
    const base = this.fruitGroup.position.y;
    void this.tweens.to(0.5, (t) => (this.fruitGroup.position.y = base + Math.sin(t * Math.PI) * 0.15));
    return this.tweens.to(0.8, (t) => (u.uGleam.value = -0.1 + t * 1.2), { ease: ease.inOutQuad }).then(() => {
      u.uGleam.value = -1;
    });
  }

  // ---------------------------------------------------------------- frame

  render(dt: number, pressing = false): void {
    this.time += dt;
    this.tweens.update(dt);
    const sim = this.sim;
    if (sim) {
      this.fruit.rotation.y = sim.angle;
      this.sync();
      if (sim.strip.length !== this.seenStrip || sim.snapped !== (this.snappedAt >= 0)) {
        this.seenStrip = sim.strip.length;
        if (sim.snapped && this.snappedAt < 0) this.snappedAt = this.time;
        this.rebuildRibbon();
      }
      // The knife at the cut, shivering as the strain nears the cap.
      const c = this.contact(sim.blade);
      const k = sim.strain / sim.rules.cap;
      const shiver = k > 0.65 ? Math.sin(this.time * 60) * (k - 0.65) * 0.05 : 0;
      this.knife.visible = !sim.finished && !sim.snapped;
      this.knife.position.set(c.x + 0.02 + shiver, c.y + 0.02, c.z + 0.04);
      this.knife.rotation.set(0, -0.35, pressing ? -0.15 : -0.05);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      this.fruitGroup.position.x = Math.sin(this.time * 70) * this.shake * 0.08;
    } else this.fruitGroup.position.x = 0;
    this.bits = this.bits.filter((b) => {
      b.life += dt;
      b.v.y -= 6 * dt;
      b.m.position.addScaledVector(b.v, dt);
      if (b.m.position.y < 0.02) {
        b.m.position.y = 0.02;
        b.v.multiplyScalar(0.3);
      }
      if (b.life > 2.5) {
        this.scene.remove(b.m);
        return false;
      }
      return true;
    });
    this.fruitMat.uniforms.uTime.value = this.time;
    this.renderer.render(this.scene, this.camera);
  }
}
