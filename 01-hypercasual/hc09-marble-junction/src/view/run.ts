// The run view (DESIGN.md §2): a perspective look at a wooden marble run on a pegboard wall. Chutes,
// switches, cups and the hopper are simple meshes; marbles are glossy spheres that roll along the
// simulation's edges. World units are the simulation's track units (x right, y up, the board at z=0).

import * as THREE from "three";
import { Tweens, ease } from "../../../../forge/src/core/tween.ts";
import type { LevelDef, Run, SimEvent } from "../logic/sim.ts";
import { CLEAR, marblePos, outs } from "../logic/sim.ts";
import { COLORS } from "../data/colors.ts";
import { createWallMaterial, marbleMaterial, woodMaterial } from "./materials.ts";

const R = 0.17;
const CHUTE_Z = 0.0;
const FOV = 30;

export interface RunStyle {
  wallTop: string;
  wallBottom: string;
  table: string;
  /** Track wood. */
  wood: string;
  /** "pine", "walnut", "painted" or "rainbow". */
  trim: string;
}

interface SwitchV {
  node: number;
  hub: THREE.Mesh;
  lever: THREE.Group;
  angles: number[];
  angle: number;
  label: THREE.Sprite | null;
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

function textTexture(text: string, bg?: string, fg = "#3b2a1e"): THREE.CanvasTexture {
  return canvasTexture(96, 96, (g) => {
    if (bg) {
      g.fillStyle = bg;
      g.beginPath();
      g.arc(48, 48, 44, 0, Math.PI * 2);
      g.fill();
    }
    g.font = `bold 58px "Baloo 2", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = fg;
    g.fillText(text, 48, 52);
  });
}

/** A marble's surface: its colour with the shop's pattern, and the colour-blind symbol if wanted. */
function marbleTexture(hex: string, look: number, symbol: string | null): THREE.CanvasTexture {
  return canvasTexture(128, 64, (g) => {
    const base = new THREE.Color(hex);
    g.fillStyle = hex;
    g.fillRect(0, 0, 128, 64);
    if (look === 3) {
      g.fillStyle = `#${base.clone().multiplyScalar(0.35).getHexString()}`;
      g.fillRect(0, 0, 128, 64);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = i % 3 ? hex : "#ffffff";
        g.globalAlpha = 0.5 + ((i * 37) % 50) / 100;
        g.beginPath();
        g.arc((i * 53) % 128, (i * 29) % 64, 1 + (i % 3), 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    } else {
      // A lighter swirl (glass), a white eye (cat's-eye), a soft sheen (pearl).
      g.strokeStyle = look === 1 ? "rgba(255,255,255,0.9)" : "rgba(255,255,255,0.35)";
      g.lineWidth = look === 1 ? 7 : 5;
      g.beginPath();
      for (let x = 0; x <= 128; x += 4) g.lineTo(x, 32 + Math.sin((x / 128) * Math.PI * 4) * (look === 1 ? 5 : 12));
      g.stroke();
    }
    if (symbol) {
      g.font = `bold 22px system-ui, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillStyle = "rgba(255,255,255,0.95)";
      for (const x of [16, 48, 80, 112]) g.fillText(symbol, x, 32);
    }
  });
}

export class RunView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 100);
  readonly tweens = new Tweens();
  /** Press art: extra room around the run (world units). */
  framePad = { left: 0, right: 0, top: 0, bottom: 0 };
  /** Colour-blind patterns on marbles and cups. */
  symbols = false;
  /** Marble look from the shop: 0 glass, 1 cat's-eye, 2 pearl, 3 galaxy. */
  look = 0;
  /** Switch numbers (desktop keys 1-9). */
  numbers = false;
  private style: RunStyle = { wallTop: "#f6e6c8", wallBottom: "#e9cfa4", table: "#b9824f", wood: "#e0b07a", trim: "pine" };
  private def: LevelDef | null = null;
  private wallMat = createWallMaterial();
  private wall: THREE.Mesh;
  private table: THREE.Mesh;
  private track = new THREE.Group();
  private marbleGroup = new THREE.Group();
  private fx = new THREE.Group();
  private switchViews: SwitchV[] = [];
  private cupMeshes = new Map<number, THREE.Group>();
  private marbleMeshes: THREE.Mesh[] = [];
  private texCache = new Map<string, THREE.Texture>();
  private matCache = new Map<string, THREE.Material>();
  private safe = { top: 100, bottom: 110 };
  private viewW = 400;
  private viewH = 700;
  private bounds = { x0: 0, x1: 1, y0: -2, y1: 1 };
  private time = 0;
  private spin: number[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.add(new THREE.HemisphereLight(0xfff6e8, 0x8a6a4a, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-3, 5, 6);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight(0xffe0c0, 0.5);
    rim.position.set(4, -2, 3);
    this.scene.add(rim);
    this.wall = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.wallMat);
    this.wall.position.z = -0.4;
    this.table = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 2.2), woodMaterial("#b9824f"));
    this.scene.add(this.wall, this.table, this.track, this.marbleGroup, this.fx);
  }

  private tex(key: string, make: () => THREE.Texture): THREE.Texture {
    let t = this.texCache.get(key);
    if (!t) {
      t = make();
      this.texCache.set(key, t);
    }
    return t;
  }

  private mat<T extends THREE.Material>(key: string, make: () => T): T {
    let m = this.matCache.get(key) as T | undefined;
    if (!m) {
      m = make();
      this.matCache.set(key, m);
    }
    return m;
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

  applyStyle(s: Partial<RunStyle>): void {
    this.style = { ...this.style, ...s };
    (this.wallMat.uniforms.uTop.value as THREE.Color).set(this.style.wallTop);
    (this.wallMat.uniforms.uBottom.value as THREE.Color).set(this.style.wallBottom);
    (this.table.material as THREE.MeshStandardMaterial).color.set(this.style.table);
    this.matCache.clear();
  }

  private fit(): void {
    const fp = this.framePad;
    const b = this.bounds;
    const x0 = b.x0 - 0.55 - fp.left;
    const x1 = b.x1 + 0.55 + fp.right;
    const y0 = b.y0 - 0.55 - fp.bottom;
    const y1 = b.y1 + 0.45 + fp.top;
    const usableH = Math.max(80, this.viewH - this.safe.top - this.safe.bottom);
    const aspect = this.viewW / this.viewH;
    // World units per pixel needed so the bounds fit the usable area.
    const scale = Math.max((x1 - x0) / this.viewW, (y1 - y0) / usableH);
    const visH = this.viewH * scale;
    const dist = visH / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const cx = (x0 + x1) / 2;
    const cyPx = this.safe.top + usableH / 2;
    const cy = (y0 + y1) / 2 + (cyPx - this.viewH / 2) * scale;
    this.camera.aspect = aspect;
    this.camera.position.set(cx, cy + dist * 0.12, dist);
    this.camera.lookAt(cx, cy, 0);
    this.camera.updateProjectionMatrix();
    const ww = visH * aspect * 1.6 + 4;
    this.wall.scale.set(ww, visH * 1.6 + 4, 1);
    this.wall.position.set(cx, cy, -0.4);
    this.table.scale.set(ww, 1, 1);
    this.table.position.set(cx, b.y0 - 0.55 - 0.25, 0.2);
  }

  // ---------------------------------------------------------------- picking

  private toClient(x: number, y: number, z = 0): { x: number; y: number } {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  nodeClient(node: number): { x: number; y: number } | null {
    const nd = this.def?.nodes[node];
    return nd ? this.toClient(nd.x, nd.y, 0.1) : null;
  }

  /** The switch nearest a tap (within reach on screen), or -1. */
  pickSwitch(cx: number, cy: number, reachPx = 64): number {
    let best = -1;
    let bestD = reachPx;
    for (const sv of this.switchViews) {
      const p = this.nodeClient(sv.node)!;
      const d = Math.hypot(p.x - cx, p.y - cy);
      if (d < bestD) {
        bestD = d;
        best = sv.node;
      }
    }
    return best;
  }

  /** The rolling marble nearest a tap (for the Magnet), or -1. */
  pickMarble(run: Run, cx: number, cy: number, reachPx = 56): number {
    let best = -1;
    let bestD = reachPx;
    for (const m of run.marbles) {
      const p = marblePos(run, m);
      if (!p) continue;
      const c = this.toClient(p.x, p.y, R);
      const d = Math.hypot(c.x - cx, c.y - cy);
      if (d < bestD) {
        bestD = d;
        best = m.id;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- build

  build(run: Run): void {
    const def = run.def;
    this.def = def;
    this.tweens.finishAll();
    this.track.clear();
    this.marbleGroup.clear();
    this.fx.clear();
    this.switchViews = [];
    this.cupMeshes.clear();
    this.marbleMeshes = [];
    const xs = def.nodes.map((n) => n.x);
    const ys = def.nodes.map((n) => n.y);
    this.bounds = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys) - 0.35, y1: Math.max(...ys) + 0.9 };
    const o = outs(def);
    // Chutes.
    def.edges.forEach((ed, i) => {
      const a = def.nodes[ed.a];
      const b = def.nodes[ed.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const g = new THREE.Group();
      g.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, CHUTE_Z);
      g.rotation.z = ang;
      if (ed.lift) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(len + 0.3, 0.42, 0.3), this.mat("lift", () => woodMaterial("#8a5f3a")));
        col.position.z = -0.1;
        g.add(col);
        const cab = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.36, 0.4), this.mat("cab", () => woodMaterial("#e8403a")));
        cab.name = "cab";
        cab.userData.len = len;
        g.add(cab);
      } else {
        const shade = 0.9 + ((i * 37) % 20) / 100;
        const floor = new THREE.Mesh(new THREE.BoxGeometry(len + 0.12, 0.06, 0.4), this.mat(`floor${this.style.trim}${i % 3}`, () => woodMaterial(this.trimColour(i), shade)));
        // The floor sits just under the marble's path (on the downhill side).
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        const down = ny > 0 || (ny === 0 && nx > 0) ? -1 : 1;
        floor.position.set(0, down * (R + 0.03), 0);
        g.add(floor);
        const lip = new THREE.Mesh(new THREE.BoxGeometry(len + 0.12, 0.16, 0.05), this.mat(`lip${this.style.trim}${i % 3}`, () => woodMaterial(this.trimColour(i), 0.72)));
        lip.position.set(0, down * (R - 0.04), 0.2);
        g.add(lip);
        // A soft shadow on the wall, so the track's shape reads at a glance.
        const shadow = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.2, 0.34), this.mat("shadow", () => new THREE.MeshBasicMaterial({ color: "#3a2410", transparent: true, opacity: 0.16, depthWrite: false })));
        shadow.position.set(0.04, down * (R + 0.08), -0.37);
        g.add(shadow);
      }
      if (ed.paint !== undefined) {
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.26, 16), this.mat(`pot${ed.paint}`, () => woodMaterial(COLORS[ed.paint!].hex)));
        pot.position.set(0, 0.36, 0.05);
        pot.rotation.z = -ang;
        g.add(pot);
        const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 8), this.mat(`drip${ed.paint}`, () => woodMaterial(COLORS[ed.paint!].hex, 1.1)));
        drip.position.set(0, 0.16, 0.05);
        drip.rotation.z = -ang;
        g.add(drip);
      }
      this.track.add(g);
    });
    // Nodes.
    def.nodes.forEach((nd, i) => {
      if (nd.k === "switch") {
        const n = o[i].length;
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 24), this.mat(nd.auto ? "hubAuto" : n === 3 ? "hubTurn" : "hub", () => woodMaterial(nd.auto ? "#f2a13a" : n === 3 ? "#7fb6d8" : "#c98d55")));
        hub.rotation.x = Math.PI / 2;
        hub.position.set(nd.x, nd.y, -0.08);
        const lever = new THREE.Group();
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.08), this.mat("arm", () => woodMaterial("#fff2dc")));
        arm.position.x = 0.18;
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 8), this.mat("knob", () => woodMaterial("#e8403a")));
        knob.position.x = 0.36;
        lever.add(arm, knob);
        lever.position.set(nd.x, nd.y, 0.3);
        const angles = o[i].map((e) => {
          const b = def.nodes[def.edges[e].b];
          return Math.atan2(b.y - nd.y, b.x - nd.x);
        });
        const angle = angles[run.sw[i]];
        lever.rotation.z = angle;
        let label: THREE.Sprite | null = null;
        if (this.numbers) {
          const k = this.switchViews.length + 1;
          if (k <= 9) {
            label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`num${k}`, () => textTexture(String(k), "#fff7e8")), depthTest: false }));
            label.scale.setScalar(0.24);
            label.position.set(nd.x - 0.28, nd.y + 0.26, 0.3);
            this.track.add(label);
          }
        }
        this.track.add(hub, lever);
        this.switchViews.push({ node: i, hub, lever, angles, angle, label });
      } else if (nd.k === "cup") {
        const g = new THREE.Group();
        const hex = COLORS[nd.c!].hex;
        const body = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.27, 0.42, 24, 1, true), this.mat(`cup${nd.c}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5, side: THREE.DoubleSide })));
        const inner = new THREE.Mesh(new THREE.CircleGeometry(0.33, 24), this.mat("cupIn", () => new THREE.MeshStandardMaterial({ color: "#3a2a1e", roughness: 1 })));
        inner.rotation.x = -Math.PI / 2;
        inner.position.y = 0.15;
        const rimRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 24), this.mat(`rim${nd.c}`, () => woodMaterial(hex, 1.15)));
        rimRing.rotation.x = Math.PI / 2;
        rimRing.position.y = 0.21;
        g.add(body, inner, rimRing);
        if (this.symbols) {
          const sym = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex(`sym${nd.c}`, () => textTexture(COLORS[nd.c!].symbol, undefined, "#ffffff")), depthTest: false }));
          sym.scale.setScalar(0.3);
          sym.position.set(0, -0.02, 0.36);
          g.add(sym);
        }
        g.position.set(nd.x, nd.y - 0.12, 0.05);
        this.cupMeshes.set(i, g);
        this.track.add(g);
      } else if (nd.k === "hopper") {
        const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.12, 0.34, 20, 1, true), this.mat("funnel", () => new THREE.MeshStandardMaterial({ color: this.style.wood, roughness: 0.6, side: THREE.DoubleSide })));
        funnel.position.set(nd.x, nd.y - 0.05, 0.05);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 16, 1, true), this.mat("tube", () => new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.22, roughness: 0.05, side: THREE.DoubleSide })));
        tube.position.set(nd.x, nd.y + 0.72, 0.05);
        this.track.add(funnel, tube);
      } else if (nd.k === "join" || nd.k === "lift") {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), this.mat("join", () => woodMaterial("#a8743f")));
        block.position.set(nd.x, nd.y, -0.08);
        this.track.add(block);
      }
    });
    // Marbles (hidden until they drop or queue in the hopper's tube).
    const geo = new THREE.SphereGeometry(R, 24, 16);
    this.spin = [];
    for (const m of run.marbles) {
      const mesh = new THREE.Mesh(geo, this.marbleMat(m.c));
      mesh.visible = false;
      this.marbleMeshes.push(mesh);
      this.marbleGroup.add(mesh);
      this.spin.push(0);
    }
    this.fit();
  }

  private trimColour(i: number): string {
    if (this.style.trim === "walnut") return "#7a5232";
    if (this.style.trim === "painted") return ["#e8403a", "#f5c42e", "#3a7fe0"][i % 3];
    if (this.style.trim === "rainbow") return ["#e8403a", "#f28a2e", "#f5c42e", "#3fae55", "#3a7fe0", "#9257d8"][i % 6];
    return this.style.wood;
  }

  private marbleMat(c: number): THREE.Material {
    return this.mat(`marble${c}-${this.look}-${this.symbols ? 1 : 0}`, () => {
      const hex = COLORS[c].hex;
      const m = marbleMaterial("#ffffff", this.look, c === CLEAR);
      m.map = this.tex(`mt${c}-${this.look}-${this.symbols}`, () => marbleTexture(hex, this.look, this.symbols && c !== CLEAR ? COLORS[c].symbol : null));
      m.emissive = new THREE.Color(hex).multiplyScalar(this.look === 3 ? 0.2 : 0.06);
      return m;
    });
  }

  // ---------------------------------------------------------------- events

  /** Visual reactions to simulation events (sound and haptics are the controller's). */
  onEvent(run: Run, ev: SimEvent): void {
    if (ev.t === "flip") {
      const sv = this.switchViews.find((s) => s.node === ev.node);
      if (!sv) return;
      const from = sv.lever.rotation.z;
      let to = sv.angles[ev.state];
      while (to - from > Math.PI) to -= Math.PI * 2;
      while (to - from < -Math.PI) to += Math.PI * 2;
      sv.angle = to;
      void this.tweens.to(0.12, (t) => (sv.lever.rotation.z = from + (to - from) * t), { ease: ease.outBack });
    } else if (ev.t === "paint") {
      this.marbleMeshes[ev.m].material = this.marbleMat(ev.c);
    } else if (ev.t === "land") {
      const cup = this.cupMeshes.get(ev.node);
      const mesh = this.marbleMeshes[ev.m];
      if (mesh) mesh.visible = false;
      if (!cup) return;
      if (ev.ok) {
        this.sparkle(cup.position, COLORS[run.marbles[ev.m].c].hex);
        void this.tweens.to(0.25, (t) => cup.scale.setScalar(1 + Math.sin(t * Math.PI) * 0.12));
      } else {
        this.sparkle(cup.position, "#5a4a3a");
        const x = cup.position.x;
        void this.tweens.to(0.4, (t) => (cup.position.x = x + Math.sin(t * Math.PI * 6) * 0.06 * (1 - t))).then(() => (cup.position.x = x));
      }
    }
  }

  private sparkle(at: THREE.Vector3, hex: string): void {
    const map = this.tex("dot", () =>
      canvasTexture(32, 32, (g) => {
        const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
        grad.addColorStop(0, "rgba(255,255,255,1)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grad;
        g.fillRect(0, 0, 32, 32);
      }),
    );
    for (let i = 0; i < 10; i++) {
      const m = new THREE.SpriteMaterial({ map, color: hex, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(m);
      s.position.set(at.x, at.y + 0.2, 0.4);
      s.scale.setScalar(0.18);
      this.fx.add(s);
      const a = (i / 10) * Math.PI * 2;
      const v = 0.5 + Math.random() * 0.5;
      void this.tweens
        .to(0.6, (t) => {
          s.position.set(at.x + Math.cos(a) * v * t, at.y + 0.2 + Math.sin(a) * v * t * 0.8 + t * 0.3, 0.4);
          m.opacity = 1 - t;
        })
        .then(() => {
          s.removeFromParent();
          m.dispose();
        });
    }
  }

  /** The run is clear: confetti over the cups. */
  celebrate(): void {
    const b = this.bounds;
    for (let i = 0; i < 6; i++) setTimeout(() => this.sparkle(new THREE.Vector3(b.x0 + Math.random() * (b.x1 - b.x0), b.y0 + Math.random() * 1.5, 0), COLORS[i % 8].hex), i * 120);
  }

  /** The Hold power-up shows on the hopper; Slow-Mo tints nothing (the HUD shows it). */
  pulseSwitch(node: number): void {
    const sv = this.switchViews.find((s) => s.node === node);
    if (!sv) return;
    void this.tweens.to(0.6, (t) => sv.hub.scale.setScalar(1 + Math.sin(t * Math.PI * 2) * 0.15));
  }

  // ---------------------------------------------------------------- frame

  /** Draw the run as it is now. */
  render(dt: number, run: Run | null): void {
    this.time += dt;
    this.tweens.update(dt);
    if (run && this.def === run.def) {
      // Marbles on the track, and the next few waiting in each hopper's tube.
      const queued = new Map<number, number>();
      run.marbles.forEach((m, i) => {
        const mesh = this.marbleMeshes[i];
        if (!mesh) return;
        if (m.edge === -2) {
          mesh.visible = false;
          return;
        }
        if (m.edge === -1) {
          const k = queued.get(m.h) ?? 0;
          queued.set(m.h, k + 1);
          const h = run.def.nodes[m.h];
          mesh.visible = k < 4;
          mesh.position.set(h.x, h.y + 0.25 + k * 0.3, 0.05);
          return;
        }
        const p = marblePos(run, m)!;
        mesh.visible = true;
        const last = mesh.position.clone();
        mesh.position.set(p.x, p.y, CHUTE_Z);
        const moved = last.distanceTo(mesh.position);
        if (moved < 0.5) mesh.rotation.z -= (moved / R) * Math.sign(mesh.position.x - last.x || 1);
      });
      // Lift cabs bob up and down.
      this.track.traverse((o) => {
        if (o.name === "cab") o.position.x = Math.sin(this.time * 1.4) * (o.userData.len / 2 - 0.2);
      });
    }
    this.renderer.render(this.scene, this.camera);
  }
}
