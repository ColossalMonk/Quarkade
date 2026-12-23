// The café view (DESIGN.md §2): a 2D orthographic scene seen from above. The counter, the saucer and
// cup (one shader), and the coffee: a disc whose shader reads the milk model's foam from a texture
// (re-rastered while the surface moves). On top: the jug and its stream, the toothpick, steam, spill
// drops and the ghost guide's path. World units are cells, the cup centred on the origin, y up.

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import { GRID, layerLine } from "../logic/foam.ts";
import type { PourSim } from "../logic/pour.ts";
import { strokeAt } from "../logic/pour.ts";
import type { LevelDef } from "../logic/level.ts";
import { MILKS } from "../logic/level.ts";
import { decodeCard } from "../logic/generator.ts";
import { createCoffeeMaterial, createCounterMaterial, createCupMaterial } from "./materials.ts";

/** Where the jug's spout sits from the landing point (cells): the stream falls from up-right. */
const SPOUT = { x: 6, y: 8 };
const MAX_DROPS = 60;

export interface ViewStyle {
  counter: [string, string, number];
  cup: [string, string, string];
  jug: [string, string];
  light: { tint: string; strength: number; rain: boolean };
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

interface Drop {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  life: number;
  max: number;
}

export class LatteView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -100, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room around the cup (cells). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Zoom for press shots (1 = fit the saucer). */
  zoom = 1;
  private counterMat = createCounterMaterial();
  private cupMat = createCupMaterial();
  private coffeeMat = createCoffeeMaterial();
  private cupGroup = new THREE.Group();
  private coffee: THREE.Mesh;
  private foamTex: THREE.DataTexture;
  private foamData = new Uint8Array(GRID * GRID * 4);
  private fField = new Float32Array(GRID * GRID);
  private tField = new Float32Array(GRID * GRID);
  private pField = new Float32Array(GRID * GRID);
  private card: Uint8Array | null = null;
  private sim: PourSim | null = null;
  private def: LevelDef | null = null;
  private viewW = 400;
  private viewH = 700;
  private safe = { top: 160, bottom: 120 };
  private time = 0;
  private jug: THREE.Sprite;
  private jugSkin: [string, string] = ["#c9d0d6", "#ffffff"];
  private stream: THREE.Mesh;
  private streamMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.95, depthTest: false });
  private splash: THREE.Mesh;
  private splashMat = new THREE.MeshBasicMaterial({ color: 0xfffaf0, transparent: true, opacity: 0.6, depthTest: false });
  private pick: THREE.Sprite;
  private steam: THREE.Sprite[] = [];
  private drops: Drop[] = [];
  private stains: THREE.Mesh[] = [];
  private ghostDots: THREE.InstancedMesh;
  private ghostMat = new THREE.MeshBasicMaterial({ color: 0x9be3ff, transparent: true, opacity: 0.0, depthTest: false });
  private ghostMarker: THREE.Mesh;
  private ghostPath: Array<{ x: number; y: number; t: number; on: boolean }> = [];
  private ghostOn = false;
  /** Frames left to keep re-rastering after the surface last moved. */
  private settle = 0;
  private jugState = { at: null as { x: number; y: number } | null, pouring: false, wobble: 0, etch: false, jug: 0 };

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    const counter = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), this.counterMat);
    counter.position.z = -10;
    const cupPlane = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), this.cupMat);
    cupPlane.position.z = -2;
    this.foamTex = new THREE.DataTexture(this.foamData, GRID, GRID, THREE.RGBAFormat);
    this.foamTex.magFilter = this.foamTex.minFilter = THREE.LinearFilter;
    this.foamTex.needsUpdate = true;
    this.coffeeMat.uniforms.uFoam.value = this.foamTex;
    this.coffeeMat.transparent = true;
    this.coffee = new THREE.Mesh(new THREE.PlaneGeometry(GRID, GRID), this.coffeeMat);
    this.coffee.position.z = 0;
    this.cupGroup.add(cupPlane, this.coffee);
    this.jug = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.jugTexture(this.jugSkin), transparent: true, depthTest: false }));
    // The sprite's anchor is the spout tip (bottom-left of the texture).
    this.jug.center.set(0.15, 0.16);
    this.jug.renderOrder = 10;
    this.jug.visible = false;
    this.stream = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.streamMat);
    this.stream.renderOrder = 9;
    this.stream.visible = false;
    this.splash = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 24), this.splashMat);
    this.splash.renderOrder = 8;
    this.splash.visible = false;
    this.pick = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.pickTexture(), transparent: true, depthTest: false }));
    this.pick.center.set(0.08, 0.08);
    this.pick.renderOrder = 10;
    this.pick.visible = false;
    const steamTex = canvasTexture(64, 64, (g) => {
      const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30);
      gr.addColorStop(0, "rgba(255,255,255,0.5)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr;
      g.fillRect(0, 0, 64, 64);
    });
    for (let i = 0; i < 4; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthTest: false, opacity: 0 }));
      sp.renderOrder = 7;
      this.steam.push(sp);
      this.scene.add(sp);
    }
    this.ghostDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.7, 8), this.ghostMat, 400);
    this.ghostDots.count = 0;
    this.ghostDots.frustumCulled = false;
    this.ghostDots.renderOrder = 6;
    this.ghostMarker = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.6, 24), new THREE.MeshBasicMaterial({ color: 0x9be3ff, transparent: true, opacity: 0.9, depthTest: false }));
    this.ghostMarker.renderOrder = 6;
    this.ghostMarker.visible = false;
    this.scene.add(counter, this.cupGroup, this.ghostDots, this.ghostMarker, this.splash, this.stream, this.jug, this.pick);
  }

  // ---------------------------------------------------------------- textures

  /** A milk jug from above: round body, a short pouring lip at the bottom-left, handle at the right. */
  private jugTexture(skin: [string, string]): THREE.CanvasTexture {
    return canvasTexture(160, 160, (g) => {
      const cx = 66, cy = 94, r = 44;
      // Handle.
      g.strokeStyle = skin[0];
      g.lineWidth = 12;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(cx + r - 4, cy - 22);
      g.quadraticCurveTo(cx + r + 30, cy - 4, cx + r - 2, cy + 22);
      g.stroke();
      // Body with a soft metallic gradient, and the lip (a short pointed spout toward the bottom-left).
      const gr = g.createRadialGradient(cx - 18, cy - 18, 6, cx, cy, r);
      gr.addColorStop(0, skin[1]);
      gr.addColorStop(0.55, skin[0]);
      gr.addColorStop(1, "#6f7880");
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
      const a = Math.atan2(1, -1);
      const lip = (d: number, side: number) => [cx + Math.cos(a + side) * d, cy + Math.sin(a + side) * d] as const;
      g.beginPath();
      g.moveTo(...lip(r - 6, -0.42));
      g.quadraticCurveTo(...lip(r + 8, -0.12), 24, 134);
      g.quadraticCurveTo(...lip(r + 8, 0.12), ...lip(r - 6, 0.42));
      g.closePath();
      g.fill();
      // The milk inside, and a rim shine.
      g.fillStyle = "#fffaf0";
      g.beginPath();
      g.arc(cx, cy, r * 0.74, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(0,0,0,0.12)";
      g.beginPath();
      g.arc(cx + 4, cy + 4, r * 0.74, 0, Math.PI * 2);
      g.arc(cx, cy, r * 0.74, 0, Math.PI * 2, true);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.7)";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(cx, cy, r - 2, Math.PI * 0.95, Math.PI * 1.45);
      g.stroke();
    });
  }

  private pickTexture(): THREE.CanvasTexture {
    return canvasTexture(128, 128, (g) => {
      g.translate(10, 118);
      g.rotate(-Math.PI / 4);
      g.fillStyle = "#d9b27c";
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(14, -3);
      g.lineTo(140, -3);
      g.lineTo(140, 3);
      g.lineTo(14, 3);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(255,255,255,0.4)";
      g.fillRect(14, -3, 126, 1.5);
    });
  }

  // ---------------------------------------------------------------- style

  applyStyle(s: ViewStyle): void {
    const cu = this.counterMat.uniforms;
    (cu.uLight.value as THREE.Color).set(s.counter[0]);
    (cu.uDark.value as THREE.Color).set(s.counter[1]);
    cu.uSurface.value = s.counter[2];
    (cu.uTint.value as THREE.Color).set(s.light.tint);
    cu.uTintAmt.value = s.light.strength;
    cu.uRain.value = s.light.rain ? 1 : 0;
    const k = this.cupMat.uniforms;
    (k.uGlaze.value as THREE.Color).set(s.cup[0]);
    (k.uInner.value as THREE.Color).set(s.cup[1]);
    (k.uSaucer.value as THREE.Color).set(s.cup[2]);
    if (s.jug[0] !== this.jugSkin[0]) {
      this.jugSkin = s.jug;
      const m = this.jug.material as THREE.SpriteMaterial;
      m.map?.dispose();
      m.map = this.jugTexture(s.jug);
      m.needsUpdate = true;
    }
  }

  set symbols(on: boolean) {
    this.coffeeMat.uniforms.uSymbols.value = on ? 1 : 0;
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
    const R = this.def?.r ?? 50;
    const half = Math.max(R, 46) * (this.def?.cup === "bowl" ? 1.32 : 1.56) / this.zoom;
    const fp = this.framePad;
    const w = half * 2 + fp.left + fp.right + 6, h = half * 2 + fp.top + fp.bottom + 6;
    const usableH = Math.max(80, this.viewH - this.safe.top - this.safe.bottom);
    const scale = Math.max(w / this.viewW, h / usableH);
    const halfW = (this.viewW * scale) / 2, halfH = (this.viewH * scale) / 2;
    const cx = (fp.right - fp.left) / 2 + (this.def?.cup === "bowl" ? 0 : R * 0.12);
    const cy = (fp.top - fp.bottom) / 2 + ((this.safe.top - this.safe.bottom) / 2) * scale;
    this.camera.left = cx - halfW;
    this.camera.right = cx + halfW;
    this.camera.top = cy + halfH;
    this.camera.bottom = cy - halfH;
    this.camera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- build

  /** Set up a level's cup. */
  build(def: LevelDef, sim: PourSim): void {
    this.def = def;
    this.sim = sim;
    this.card = decodeCard(def.card);
    const u = this.coffeeMat.uniforms;
    u.uR.value = def.r;
    u.uRim.value = def.rim;
    u.uRimGlow.value = 0;
    (u.uMilk.value as THREE.Color).set(MILKS[def.milk].colour);
    u.uMilkKind.value = ["plain", "matcha", "ube", "golden"].indexOf(def.milk);
    this.cupMat.uniforms.uR.value = def.r;
    this.cupMat.uniforms.uBowl.value = def.cup === "bowl" ? 1 : 0;
    this.cupGroup.scale.set(1, 1, 1);
    this.cupGroup.position.set(0, 0, 0);
    this.coffee.rotation.z = 0;
    for (const d of this.drops) this.scene.remove(d.mesh);
    this.drops = [];
    for (const s of this.stains) this.cupGroup.remove(s);
    this.stains = [];
    this.setGhost(false);
    this.buildGhostPath(def);
    this.settle = 2;
    this.sync(true);
    this.fit();
  }

  /** The ghost guide's path: the card's pour script, sampled (screen frame, cells). */
  private buildGhostPath(def: LevelDef): void {
    this.ghostPath = [];
    let t = 0;
    for (const k of def.script) {
      const steps = Math.max(1, Math.round(k.dur / 0.04));
      for (let i = 0; i <= steps; i++) {
        const tt = (i / steps) * k.dur;
        const [x, y] = strokeAt(k, tt);
        this.ghostPath.push({ x: x * def.r, y: y * def.r, t: t + tt, on: k.kind !== "lift" });
      }
      t += k.dur;
    }
    const dots = this.ghostPath.filter((p, i) => p.on && i % 2 === 0).slice(0, 400);
    const m = new THREE.Matrix4();
    dots.forEach((p, i) => this.ghostDots.setMatrixAt(i, m.makeTranslation(p.x, p.y, 3)));
    this.ghostDots.count = dots.length;
    this.ghostDots.instanceMatrix.needsUpdate = true;
  }

  setGhost(on: boolean): void {
    this.ghostOn = on;
    this.coffeeMat.uniforms.uGhost.value = on ? 1 : 0;
    this.ghostMat.opacity = on ? 0.55 : 0;
    this.ghostMarker.visible = on;
  }

  /** Re-raster the foam into the texture (while the surface moves). */
  sync(force = false): void {
    const sim = this.sim;
    if (!sim || !this.card) return;
    if (!force && this.settle <= 0) return;
    this.settle--;
    sim.foam.raster(this.fField, this.tField, 0, 1, this.pField);
    const d = this.foamData, card = this.card;
    for (let k = 0; k < GRID * GRID; k++) {
      const f = this.fField[k];
      const o = k * 4;
      d[o] = Math.min(255, f * 255);
      d[o + 1] = f > 0.05 ? Math.min(255, (this.tField[k] / f) * 255) : 0;
      d[o + 2] = layerLine(this.pField[k]) * 255;
      d[o + 3] = card[k * 2];
    }
    this.foamTex.needsUpdate = true;
  }

  /** The surface is moving: keep re-rastering for a while. */
  stir(frames = 30): void {
    this.settle = Math.max(this.settle, frames);
  }

  // ---------------------------------------------------------------- picking

  /** Client pixels → cells from the cup centre (screen frame). */
  clientToCup(cx: number, cy: number): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const nx = (cx - r.left) / r.width, ny = (cy - r.top) / r.height;
    return { x: this.camera.left + nx * (this.camera.right - this.camera.left), y: this.camera.top - ny * (this.camera.top - this.camera.bottom) };
  }

  cupToClient(x: number, y: number): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    return {
      x: r.left + ((x - this.camera.left) / (this.camera.right - this.camera.left)) * r.width,
      y: r.top + ((this.camera.top - y) / (this.camera.top - this.camera.bottom)) * r.height,
    };
  }

  // ---------------------------------------------------------------- jug, spills

  /** The jug (or toothpick) at `at` (cells, screen frame); pouring or not; wobble 0-1+. */
  setJug(at: { x: number; y: number } | null, pouring: boolean, wobble: number, etch: boolean, jug: number): void {
    this.jugState = { at, pouring, wobble, etch, jug };
  }

  set rimGlow(v: number) {
    this.coffeeMat.uniforms.uRimGlow.value = v;
  }

  /** A spill: drops fly off the rim toward the jug, and a drip stays on the cup. */
  spill(at: { x: number; y: number }): void {
    const R = this.def?.r ?? 50;
    const a = Math.atan2(at.y, at.x);
    const milk = this.def && this.jugState.jug ? MILKS[this.def.milk].colour : "#fffaf0";
    for (let i = 0; i < 7 && this.drops.length < MAX_DROPS; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.8 + Math.random() * 0.8, 10), new THREE.MeshBasicMaterial({ color: milk, transparent: true, depthTest: false }));
      const aa = a + (Math.random() - 0.5) * 0.5;
      m.position.set(Math.cos(aa) * R * 1.02, Math.sin(aa) * R * 1.02, 6);
      m.renderOrder = 11;
      const sp = 25 + Math.random() * 35;
      this.drops.push({ mesh: m, vx: Math.cos(aa) * sp, vy: Math.sin(aa) * sp, life: 0, max: 0.5 + Math.random() * 0.3 });
      this.scene.add(m);
    }
    const stain = new THREE.Mesh(new THREE.CircleGeometry(2.2 + Math.random() * 1.5, 16), new THREE.MeshBasicMaterial({ color: milk, transparent: true, opacity: 0.85 }));
    const wall = R * 1.1;
    stain.position.set(Math.cos(a) * wall, Math.sin(a) * wall, -1);
    stain.scale.set(1, 1.6, 1);
    stain.rotation.z = a - Math.PI / 2;
    this.cupGroup.add(stain);
    this.stains.push(stain);
    void this.tweens.to(0.35, (t) => this.cupGroup.position.set(Math.sin(t * Math.PI * 6) * (1 - t) * 1.6, 0, 0));
  }

  /** Served: a little lift and settle. */
  serve(): Promise<void> {
    this.setJug(null, false, 0, false, 0);
    return this.tweens.to(0.5, (t) => this.cupGroup.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.05), { ease: ease.outCubic });
  }

  // ---------------------------------------------------------------- frame

  render(dt: number): void {
    this.time += dt;
    this.tweens.update(dt);
    if (this.sim) this.coffee.rotation.z = this.sim.theta;
    this.sync();
    this.coffeeMat.uniforms.uTime.value = this.time;
    this.counterMat.uniforms.uTime.value = this.time;
    const R = this.def?.r ?? 50;
    // Jug or toothpick, the stream and its splash.
    const js = this.jugState;
    this.jug.visible = !!js.at && !js.etch;
    this.pick.visible = !!js.at && js.etch;
    this.stream.visible = false;
    this.splash.visible = false;
    if (js.at && !js.etch) {
      const tilt = js.pouring ? -0.12 : 0;
      const shake = js.wobble > 0.72 ? Math.sin(this.time * 45) * Math.min(1, js.wobble - 0.72) * 0.25 : 0;
      const sx = js.at.x + SPOUT.x, sy = js.at.y + SPOUT.y;
      this.jug.position.set(sx, sy, 8);
      const size = R * 0.95 * (js.pouring ? 1.03 : 1.08);
      this.jug.scale.set(size, size, 1);
      (this.jug.material as THREE.SpriteMaterial).rotation = tilt + shake;
      (this.jug.material as THREE.SpriteMaterial).opacity = js.pouring ? 1 : 0.85;
      if (js.pouring) {
        const dx = js.at.x - sx, dy = js.at.y - sy;
        const len = Math.hypot(dx, dy);
        this.stream.visible = true;
        this.stream.position.set((sx + js.at.x) / 2, (sy + js.at.y) / 2, 7);
        this.stream.rotation.z = Math.atan2(dy, dx);
        this.stream.scale.set(len, 2.2 + Math.sin(this.time * 30) * 0.2, 1);
        this.streamMat.color.set(js.jug && this.def ? MILKS[this.def.milk].colour : "#fffaf0");
        this.splash.visible = true;
        this.splash.position.set(js.at.x, js.at.y, 7);
        const ph = (this.time * 3) % 1;
        this.splash.scale.setScalar(1.5 + ph * 2.5);
        this.splashMat.opacity = 0.5 * (1 - ph);
      }
    } else if (js.at && js.etch) {
      this.pick.position.set(js.at.x, js.at.y, 8);
      this.pick.scale.set(R * 0.8, R * 0.8, 1);
    }
    // Steam wisps rising from the cup.
    this.steam.forEach((sp, i) => {
      const ph = (this.time * 0.18 + i / this.steam.length) % 1;
      sp.position.set(Math.sin(ph * 6 + i * 2) * R * 0.25 + (i - 1.5) * R * 0.15, -R * 0.2 + ph * R * 1.1, 5);
      sp.scale.setScalar(R * (0.35 + ph * 0.5));
      (sp.material as THREE.SpriteMaterial).opacity = Math.sin(ph * Math.PI) * 0.22;
    });
    // Spill drops.
    this.drops = this.drops.filter((d) => {
      d.life += dt;
      if (d.life >= d.max) {
        this.scene.remove(d.mesh);
        return false;
      }
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.vx *= 0.9;
      d.vy *= 0.9;
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - d.life / d.max;
      return true;
    });
    // Ghost guide: a marker runs along the card's pour in time.
    if (this.ghostOn && this.ghostPath.length) {
      const total = this.ghostPath[this.ghostPath.length - 1].t + 1.2;
      const tt = this.time % total;
      const p = this.ghostPath.find((q) => q.t >= tt) ?? this.ghostPath[this.ghostPath.length - 1];
      this.ghostMarker.visible = p.on;
      this.ghostMarker.position.set(p.x, p.y, 4);
      this.ghostMat.opacity = 0.35 + 0.15 * Math.sin(this.time * 3);
    }
    this.renderer.render(this.scene, this.camera);
  }
}
