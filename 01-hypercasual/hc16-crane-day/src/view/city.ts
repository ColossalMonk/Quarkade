// Finished toy buildings and the skyline page. Drawn y down.

import { READY, buildingById } from "../logic/districts.ts";
import type { Building } from "../logic/districts.ts";
import { box, el, path, poly, ring } from "./kit.ts";
import type { G } from "./kit.ts";
import { drawResident } from "./residents.ts";

const DISTRICT_OF = new Map(READY.flatMap((d) => d.items.map((i) => [i.id, d.id] as const)));

export const FLOOR = 0.42;
/** Height of a building without its roof, in the same units as its width. */
export const bodyHeight = (b: Building): number => b.floors * FLOOR + 0.12;

function drawRoof(g: G, b: Building, w: number, y: number, s: number, time: number): void {
  const c = b.trim === "#ffffff" ? "#ff4d5e" : b.trim;
  switch (b.roof) {
    case "gable":
      poly(g, [-w * 0.6, y, w * 0.6, y, 0, y - s * 0.55], c);
      poly(g, [0, y - s * 0.55, w * 0.6, y, w * 0.2, y], "rgba(30,20,70,0.14)");
      break;
    case "wave": {
      const n = 5;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? "#ffffff" : c;
        g.beginPath();
        g.roundRect(-w * 0.58 + (i * w * 1.16) / n, y - s * 0.2, (w * 1.16) / n, s * 0.32, [s * 0.03, s * 0.03, s * 0.1, s * 0.1]);
        g.fill();
      }
      break;
    }
    case "flat":
      box(g, -w * 0.56, y - s * 0.12, w * 1.12, s * 0.16, s * 0.04, c);
      for (const k of [-0.4, 0, 0.4]) box(g, k * w - s * 0.07, y - s * 0.24, s * 0.14, s * 0.14, s * 0.03, c);
      break;
    case "dome":
      g.fillStyle = c;
      g.beginPath();
      g.arc(0, y, w * 0.48, Math.PI, 0);
      g.fill();
      el(g, -w * 0.18, y - w * 0.26, w * 0.06, w * 0.12, "rgba(255,255,255,0.55)", 0.5);
      box(g, -w * 0.55, y - s * 0.06, w * 1.1, s * 0.1, s * 0.04, "#ffffff");
      break;
    case "onion":
      g.save();
      g.translate(0, y);
      g.scale(w * 0.5, w * 0.5);
      path(g, "M-0.7 0 C-1.15 -0.6 -0.3 -0.95 0 -1.6 C0.3 -0.95 1.15 -0.6 0.7 0 Z", c);
      path(g, "M-0.38 -0.1 C-0.62 -0.5 -0.3 -0.75 -0.1 -1", null, "rgba(255,255,255,0.6)", 0.12);
      g.restore();
      box(g, -w * 0.55, y - s * 0.05, w * 1.1, s * 0.1, s * 0.04, "#ffffff");
      break;
    case "leaf":
      for (const [k, col] of [[0.62, "#2f9e44"], [0.5, c], [0.34, "#7bd84a"]] as Array<[number, string]>) {
        const top = y - s * ((0.62 - k) * 1.4 + 0.03);
        for (let i = 0; i < 5; i++) el(g, -w * k + ((i + 0.5) * w * k * 2) / 5, top, (w * k) / 4, s * 0.15, col);
        poly(g, [-w * k, top, w * k, top, w * k * 0.55, top - s * 0.24, -w * k * 0.55, top - s * 0.24], col);
      }
      break;
    case "scoop":
      el(g, -w * 0.24, y - s * 0.16, w * 0.28, s * 0.25, "#ff9ecb");
      el(g, w * 0.24, y - s * 0.16, w * 0.28, s * 0.25, "#fff3b0");
      el(g, 0, y - s * 0.4, w * 0.29, s * 0.27, "#8a4b2a");
      el(g, 0, y - s * 0.7, s * 0.08, s * 0.08, "#ff2f55");
      box(g, -w * 0.56, y - s * 0.06, w * 1.12, s * 0.12, s * 0.05, c);
      break;
    case "doughnut":
      ring(g, 0, y - s * 0.34, s * 0.25, "#e8a55a", s * 0.24);
      ring(g, 0, y - s * 0.36, s * 0.25, c, s * 0.17);
      for (let k = 0; k < 7; k++) el(g, Math.cos(k * 0.9) * s * 0.25, y - s * 0.36 + Math.sin(k * 0.9) * s * 0.25, s * 0.028, s * 0.028, ["#fff", "#7be6f2", "#ffe45c"][k % 3]);
      box(g, -w * 0.55, y - s * 0.05, w * 1.1, s * 0.1, s * 0.04, "#ffffff");
      break;
    case "lolly":
      box(g, -s * 0.04, y - s * 0.4, s * 0.08, s * 0.4, 0, "#ffffff");
      g.save();
      g.translate(0, y - s * 0.52);
      g.rotate(time * 0.6);
      for (let k = 0; k < 6; k++) {
        g.fillStyle = k % 2 ? "#ffffff" : c;
        g.beginPath();
        g.moveTo(0, 0);
        g.arc(0, 0, s * 0.33, (k * Math.PI) / 3, ((k + 1) * Math.PI) / 3);
        g.fill();
      }
      g.restore();
      box(g, -w * 0.56, y - s * 0.08, w * 1.12, s * 0.13, s * 0.05, c);
      break;
    case "rocket":
      poly(g, [-s * 0.32, y, s * 0.32, y, s * 0.18, y - s * 0.3, -s * 0.18, y - s * 0.3], "#35a8ff");
      g.save();
      g.translate(0, y - s * 0.02);
      g.scale(s, s);
      path(g, "M-0.17 0 L-0.17 -0.42 Q-0.13 -0.7 0 -0.82 Q0.13 -0.7 0.17 -0.42 L0.17 0 Z", "#ffffff");
      path(g, "M-0.12 -0.6 Q-0.07 -0.74 0 -0.82 Q0.07 -0.74 0.12 -0.6 Z", "#ff4d5e");
      g.restore();
      el(g, 0, y - s * 0.38, s * 0.075, s * 0.075, "#35a8ff");
      box(g, -w * 0.56, y - s * 0.06, w * 1.12, s * 0.12, s * 0.04, "#c8cfec");
      break;
    case "dish":
      box(g, -s * 0.04, y - s * 0.3, s * 0.08, s * 0.3, 0, "#8b93b8");
      g.save();
      g.translate(0, y - s * 0.4);
      g.rotate(-0.5 + Math.sin(time * 0.5) * 0.35);
      path(g, `M${-s * 0.36} ${-s * 0.06} Q0 ${s * 0.36} ${s * 0.36} ${-s * 0.06} Z`, "#ffffff");
      box(g, -s * 0.02, -s * 0.26, s * 0.04, s * 0.24, 0, "#8b93b8");
      el(g, 0, -s * 0.27, s * 0.05, s * 0.05, "#ff4d8d");
      g.restore();
      box(g, -w * 0.56, y - s * 0.06, w * 1.12, s * 0.12, s * 0.04, "#ff4d8d");
      break;
    case "star": {
      const pts: number[] = [];
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k * Math.PI) / 5, r = s * (k % 2 ? 0.15 : 0.34);
        pts.push(Math.cos(a) * r, y - s * 0.36 + Math.sin(a) * r);
      }
      poly(g, pts, c);
      box(g, -w * 0.56, y - s * 0.09, w * 1.12, s * 0.13, s * 0.04, c);
      break;
    }
    case "lamp": {
      const glow = 0.55 + Math.sin(time * 2.4) * 0.3;
      g.fillStyle = `rgba(255,226,110,${glow * 0.55})`;
      poly(g, [0, y - s * 0.24, -s * 1.5, y - s * 0.62, -s * 1.5, y + s * 0.1], `rgba(255,236,150,${glow * 0.5})`);
      poly(g, [0, y - s * 0.24, s * 1.5, y - s * 0.62, s * 1.5, y + s * 0.1], `rgba(255,236,150,${glow * 0.5})`);
      box(g, -w * 0.6, y - s * 0.06, w * 1.2, s * 0.1, s * 0.04, b.trim);
      box(g, -w * 0.36, y - s * 0.42, w * 0.72, s * 0.38, s * 0.05, "#fff3a8");
      el(g, 0, y - s * 0.22, s * 0.12, s * 0.12, "#ffcf33");
      poly(g, [-w * 0.46, y - s * 0.4, w * 0.46, y - s * 0.4, 0, y - s * 0.74], b.trim);
      break;
    }
  }
}

export interface BuildingLook {
  time?: number;
  resident?: boolean;
  wave?: boolean;
  party?: boolean;
  /** Night lights. */
  lit?: boolean;
}

/** Draw a building standing on (x, y); `s` = pixels per unit. */
export function drawBuilding(g: G, id: string, x: number, y: number, s: number, o: BuildingLook = {}): void {
  const b = buildingById(id), w = b.w * s, h = bodyHeight(b) * s, time = o.time ?? 0;
  g.save();
  g.translate(x, y);
  el(g, 0, 0, w * 0.68, s * 0.08, "rgba(20,30,70,0.2)");
  box(g, -w / 2, -h, w, h, s * 0.07, b.wall);
  if (id === "lighthouse") for (let f = 1; f < b.floors; f += 2) box(g, -w / 2, -h + f * FLOOR * s, w, FLOOR * s, 0, b.trim);
  box(g, w * 0.3, -h, w * 0.2, h, s * 0.07, "rgba(30,20,70,0.1)");
  box(g, -w / 2 + s * 0.05, -h + s * 0.05, s * 0.06, h - s * 0.1, s * 0.03, "rgba(255,255,255,0.4)");
  const glass = o.lit ? "#ffe27a" : "#bfeaff";
  const n = b.w >= 1 ? 3 : 2;
  // The resident's big window sits on the second floor; other floors get small ones.
  for (let f = 0; f < b.floors; f++) {
    const fy = -(f + 1) * FLOOR * s - s * 0.03;
    if (f === 1) continue;
    for (let k = 0; k < n; k++) {
      const wx = ((k + 0.5) / n - 0.5) * w * 0.86;
      if (f === 0 && k === Math.floor(n / 2)) {
        box(g, wx - s * 0.12, -s * 0.34, s * 0.24, s * 0.34, s * 0.04, "#7a3b20");
        el(g, wx + s * 0.06, -s * 0.16, s * 0.02, s * 0.02, "#ffe08a");
        continue;
      }
      box(g, wx - s * 0.1, fy + s * 0.08, s * 0.2, s * 0.22, s * 0.03, "#ffffff");
      box(g, wx - s * 0.075, fy + s * 0.1, s * 0.15, s * 0.17, s * 0.02, glass);
    }
  }
  const ry = -2 * FLOOR * s + s * 0.0, r = s * 0.24;
  box(g, -r * 1.35, ry - r * 0.45, r * 2.7, r * 2.1, r * 0.2, "#ffffff");
  g.save();
  g.beginPath();
  g.roundRect(-r * 1.2, ry - r * 0.3 - (o.party ? r : r * 0.6), r * 2.9, r * 1.8 + (o.party ? r : r * 0.6), r * 0.15);
  g.clip();
  box(g, -r * 1.2, ry - r * 0.3, r * 2.4, r * 1.8, r * 0.15, glass);
  if (o.resident) drawResident(g, id, 0, ry + r * 0.62, r * 1.05, { time, wave: o.wave, party: o.party });
  g.restore();
  box(g, -r * 1.45, ry + r * 1.5, r * 2.9, r * 0.28, r * 0.1, b.trim);
  drawRoof(g, b, w, -h, s, time);
  const home = DISTRICT_OF.get(id);
  if (home === "snowtown") for (let i = 0; i < 5; i++) el(g, -w * 0.5 + (i * w) / 4, -h - s * 0.05, w * 0.15, s * (0.08 + (i % 2) * 0.04), "#ffffff");
  if (id === "gingerbread" || id === "cocoa" || id === "cakehall") for (let i = 0; i < 6; i++) el(g, -w * 0.44 + (i * w * 0.88) / 5, -h + s * 0.06, s * 0.04, s * 0.04, ["#ff4d5e", "#ffffff", "#3cc13b"][i % 3]);
  g.restore();
}

/** One building with its resident on a canvas sized by CSS (the win card). */
export function paintBuilding(c: HTMLCanvasElement, id: string, party: boolean): void {
  const t0 = performance.now();
  const frame = () => {
    if (!c.isConnected) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr)) (c.width = Math.round(W * dpr)), (c.height = Math.round(H * dpr));
    const g = c.getContext("2d")!, b = buildingById(id);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const s = Math.min((H - 8) / (bodyHeight(b) + 0.85), (W * 0.8) / b.w);
    drawBuilding(g, id, W / 2, H - 6, s, { time: (performance.now() - t0) / 1000, resident: true, wave: true, party });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Distant shapes behind a district. y = horizon, in pixels. */
export function drawBackdrop(g: G, district: number, W: number, y: number, s: number, time: number): void {
  const d = READY[district];
  if (d.id === "harbour") {
    g.fillStyle = "rgba(255,255,255,0.35)";
    for (const [k, r] of [[0.12, 1.3], [0.75, 1.7], [1, 1]]) {
      g.beginPath();
      g.arc(W * k, y, r * s, Math.PI, 0);
      g.fill();
    }
    box(g, 0, y - s * 0.55, W, s * 2, 0, "#38b6e8");
    for (let i = 0; i < 9; i++) box(g, ((i * 97 + time * 9) % (W + 60)) - 60, y - s * (0.42 - (i % 3) * 0.13), s * 0.6, s * 0.05, s * 0.02, "rgba(255,255,255,0.55)");
    for (const [k, col] of [[0.16, "#ff5a5a"], [0.86, "#ffffff"]] as Array<[number, string]>) {
      const bx = W * k + Math.sin(time * 0.3 + k * 9) * s * 0.2, by = y - s * 0.5 + Math.sin(time * 1.5 + k * 5) * 2;
      poly(g, [bx - s * 0.05, by - s * 0.1, bx - s * 0.05, by - s * 0.9, bx + s * 0.45, by - s * 0.1], "#ffffff");
      poly(g, [bx - s * 0.4, by - s * 0.05, bx + s * 0.5, by - s * 0.05, bx + s * 0.3, by + s * 0.18, bx - s * 0.25, by + s * 0.18], col);
    }
  } else if (d.id === "snowtown") {
    for (const [k, r, col] of [[0.2, 2.1, "#a9d0f7"], [0.82, 2.6, "#bcdcfb"], [0.5, 1.6, "#cfe7fd"]] as Array<[number, number, string]>) {
      const x = W * k, t = y - r * s;
      poly(g, [x - r * s, y, x, t, x + r * s, y], col);
      poly(g, [x - r * s * 0.32, t + r * s * 0.32, x, t, x + r * s * 0.32, t + r * s * 0.32, x + r * s * 0.12, t + r * s * 0.24, x, t + r * s * 0.36, x - r * s * 0.14, t + r * s * 0.24], "#ffffff");
    }
    for (const k of [0.05, 0.14, 0.9, 0.98]) for (let i = 0; i < 3; i++) poly(g, [W * k - s * (0.34 - i * 0.08), y - s * i * 0.28, W * k, y - s * (0.5 + i * 0.28), W * k + s * (0.34 - i * 0.08), y - s * i * 0.28], i % 2 ? "#2fa37c" : "#26906c");
  } else if (d.id === "jungle") {
    for (const [k, r, col] of [[0.08, 1.5, "#58c878"], [0.36, 1.1, "#79d98c"], [0.68, 1.4, "#58c878"], [0.98, 1.7, "#45b86b"]] as Array<[number, number, string]>) el(g, W * k, y, r * s, r * s, col);
    for (const [k, dir] of [[0.02, 1], [0.98, -1]])
      for (let i = 0; i < 4; i++) {
        const a = -0.35 - i * 0.38 + Math.sin(time * 0.8 + i) * 0.03;
        el(g, W * k + dir * Math.cos(a) * s * 0.55, y + Math.sin(a) * s * 0.75, s * 0.65, s * 0.17, i % 2 ? "#1f9b4b" : "#2fb85a", dir > 0 ? a : -a);
      }
  } else if (d.id === "candy") {
    for (const [k, r, col] of [[0.15, 1.5, "#ffc3e6"], [0.55, 1.2, "#d9c2ff"], [0.92, 1.6, "#ffb0d8"]] as Array<[number, number, string]>) el(g, W * k, y, r * s, r * s, col);
    for (const [k, h, col] of [[0.06, 1.15, "#ff4d8d"], [0.95, 1.3, "#35b6ff"], [0.17, 0.75, "#ffb52e"]] as Array<[number, number, string]>) {
      const x = W * k, t = y - s * h;
      box(g, x - s * 0.04, t, s * 0.08, s * h, 0, "#ffffff");
      el(g, x, t, s * 0.32, s * 0.32, col);
      ring(g, x, t, s * 0.18, "#ffffff", s * 0.07, time * 0.5, time * 0.5 + 4.6);
    }
  } else if (d.id === "moon") {
    const ex = W * 0.2, ey = y - s * 2.1;
    el(g, ex, ey, s * 0.55, s * 0.55, "#35a8ff");
    el(g, ex - s * 0.15, ey - s * 0.12, s * 0.24, s * 0.16, "#5fd07a", 0.5);
    el(g, ex + s * 0.2, ey + s * 0.2, s * 0.17, s * 0.12, "#5fd07a", -0.4);
    for (const [k, r, col] of [[0.1, 1.2, "#8d88c4"], [0.6, 0.9, "#9c97d0"], [0.95, 1.4, "#827db8"]] as Array<[number, number, string]>) {
      el(g, W * k, y + r * s * 0.35, r * s, r * s, col);
      el(g, W * k - r * s * 0.2, y - r * s * 0.3, r * s * 0.2, r * s * 0.09, "rgba(40,30,100,0.25)");
      el(g, W * k + r * s * 0.35, y - r * s * 0.12, r * s * 0.14, r * s * 0.06, "rgba(40,30,100,0.25)");
    }
  } else {
    g.fillStyle = "rgba(255,190,110,0.75)";
    g.beginPath();
    g.moveTo(0, y);
    for (let i = 0; i <= 20; i++) g.lineTo((W * i) / 20, y - s * (0.75 + Math.sin(i * 0.8) * 0.35 + Math.sin(i * 0.33 + 1) * 0.4));
    g.lineTo(W, y);
    g.fill();
    for (const [k, h] of [[0.1, 0.9], [0.9, 1.15]]) {
      const px = W * k;
      box(g, px - s * 0.05, y - s * h, s * 0.1, s * h, s * 0.03, "#a8642a");
      for (let a = 0; a < 6; a++) {
        const an = Math.PI + (a * Math.PI) / 5, e = Math.sin(time + k * 9) * 0.05;
        path(g, `M${px} ${y - s * h} Q${px + Math.cos(an) * s * 0.35} ${y - s * h + Math.sin(an) * s * 0.35 - s * 0.12} ${px + Math.cos(an + e) * s * 0.6} ${y - s * h + Math.sin(an + e) * s * 0.22 + s * 0.12}`, null, "#2f9e44", s * 0.09);
      }
    }
  }
}

/** The skyline page: tall buildings on the hill behind, short ones in front, residents at their windows. */
export function drawSkyline(c: HTMLCanvasElement, district: number, have: Record<string, number>, time = 0, next?: string): void {
  const d = READY[district], g = c.getContext("2d")!;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth || 340, H = c.clientHeight || 290;
  if (c.width !== Math.round(W * dpr)) (c.width = Math.round(W * dpr)), (c.height = Math.round(H * dpr));
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const lit = Object.keys(have).length >= d.items.length;
  const sky = g.createLinearGradient(0, 0, 0, H * 0.7);
  const [a, b] = lit ? ["#2a2f7a", "#ff9ac0"] : d.sky;
  sky.addColorStop(0, a);
  sky.addColorStop(1, b);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  if (lit || d.id === "moon") for (let i = 0; i < 24; i++) el(g, (i * 71) % W, (i * 37) % (H * 0.4), 1.4, 1.4, `rgba(255,255,255,${0.5 + Math.sin(time * 2 + i) * 0.4})`);
  const s = Math.min(W / 5.6, H / 4.7);
  drawBackdrop(g, district, W, H * 0.6, s, time);
  const order = [...d.items].sort((p, q) => q.floors - p.floors);
  const row = (list: Building[], y: number, k: number) => {
    const total = list.reduce((m, x) => m + x.w * k, 0), gap = (W - total) / (list.length + 1);
    let x = gap;
    list.forEach((it, i) => {
      const cx = x + (it.w * k) / 2;
      if (have[it.id]) drawBuilding(g, it.id, cx, y, k, { time: time + i, resident: true, wave: Math.sin(time * 0.6 + i * 2.1) > 0.6, party: have[it.id] >= 3, lit });
      else {
        // An empty plot with a sign.
        const now = it.id === next;
        box(g, cx - k * 0.42, y - k * 0.09, k * 0.84, k * 0.12, k * 0.05, now ? "#ffd34d" : "rgba(30,40,90,0.3)");
        box(g, cx - k * 0.03, y - k * 0.4, k * 0.06, k * 0.36, 0, "#8a5a2a");
        box(g, cx - k * 0.25, y - k * 0.75, k * 0.5, k * 0.4, k * 0.07, now ? "#ffd34d" : "#ffffff");
        g.fillStyle = "#1e2f63";
        g.font = `800 ${k * 0.34}px "Baloo 2", sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("?", cx, y - k * 0.53);
      }
      x += it.w * k + gap;
    });
  };
  g.fillStyle = d.ground;
  g.beginPath();
  g.ellipse(W / 2, H * 0.98, W * 0.8, H * 0.4, 0, Math.PI, 0);
  g.fill();
  const back = order.slice(0, 4);
  row([back[1], back[2], back[0], back[3]], H * 0.67, s * 0.92);
  g.fillStyle = d.front;
  g.beginPath();
  g.ellipse(W / 2, H * 1.1, W * 0.85, H * 0.27, 0, Math.PI, 0);
  g.fill();
  row(order.slice(4), H * 0.96, s);
}

/** Keep a skyline moving for as long as its canvas is on the page. */
export function animateSkyline(c: HTMLCanvasElement, district: number, have: Record<string, number>, next?: string): void {
  const t0 = performance.now();
  const frame = () => {
    if (!c.isConnected) return;
    drawSkyline(c, district, have, (performance.now() - t0) / 1000, next);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
