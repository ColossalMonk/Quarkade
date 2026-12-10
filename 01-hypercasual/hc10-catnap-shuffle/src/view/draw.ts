// Canvas drawings (DESIGN.md §2): sprites for the room (mouse, hole, furniture, cushion, vacuum, basket,
// paw print) and the album's curled-up cat portraits.

import * as THREE from "three";
import type { Breed } from "../data/breeds.ts";

function make(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shadow(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, a = 0.25): void {
  g.fillStyle = `rgba(60,30,10,${a})`;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}

/** A small grey mouse seen from above, facing right, holding a cheese wedge; with an optional hat. */
export function mouseTexture(hat: number): THREE.CanvasTexture {
  return make(128, (g, s) => {
    const cx = s * 0.48;
    const cy = s * 0.5;
    shadow(g, cx + 4, cy + 5, s * 0.25, s * 0.17);
    // Tail.
    g.strokeStyle = "#d89a9a";
    g.lineWidth = s * 0.03;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(cx - s * 0.2, cy);
    g.bezierCurveTo(cx - s * 0.36, cy - s * 0.02, cx - s * 0.36, cy + s * 0.2, cx - s * 0.46, cy + s * 0.14);
    g.stroke();
    // Body.
    const grad = g.createRadialGradient(cx - s * 0.04, cy - s * 0.05, s * 0.02, cx, cy, s * 0.24);
    grad.addColorStop(0, "#c8ccd4");
    grad.addColorStop(1, "#8a909c");
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(cx, cy, s * 0.23, s * 0.155, 0, 0, Math.PI * 2);
    g.fill();
    // Head.
    g.beginPath();
    g.ellipse(cx + s * 0.2, cy, s * 0.11, s * 0.09, 0, 0, Math.PI * 2);
    g.fill();
    // Ears.
    for (const sgn of [-1, 1]) {
      g.fillStyle = "#9aa0ac";
      g.beginPath();
      g.arc(cx + s * 0.13, cy + sgn * s * 0.1, s * 0.07, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#f2b4bc";
      g.beginPath();
      g.arc(cx + s * 0.13, cy + sgn * s * 0.1, s * 0.042, 0, Math.PI * 2);
      g.fill();
    }
    // Nose and eyes.
    g.fillStyle = "#ff8a9a";
    g.beginPath();
    g.arc(cx + s * 0.31, cy, s * 0.022, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1e1a22";
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.arc(cx + s * 0.235, cy + sgn * s * 0.04, s * 0.017, 0, Math.PI * 2);
      g.fill();
    }
    // Whiskers.
    g.strokeStyle = "rgba(60,60,70,0.6)";
    g.lineWidth = s * 0.008;
    for (const sgn of [-1, 1])
      for (const k of [0, 1]) {
        g.beginPath();
        g.moveTo(cx + s * 0.29, cy + sgn * s * 0.02);
        g.lineTo(cx + s * 0.38, cy + sgn * s * (0.05 + k * 0.05));
        g.stroke();
      }
    // Cheese wedge held in front.
    g.fillStyle = "#ffcf4a";
    g.strokeStyle = "#d8962a";
    g.lineWidth = s * 0.012;
    g.beginPath();
    g.moveTo(cx + s * 0.32, cy + s * 0.07);
    g.lineTo(cx + s * 0.44, cy + s * 0.12);
    g.lineTo(cx + s * 0.32, cy + s * 0.19);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = "#e8a83a";
    g.beginPath();
    g.arc(cx + s * 0.35, cy + s * 0.12, s * 0.012, 0, Math.PI * 2);
    g.fill();
    // Hats.
    const hx = cx + s * 0.16;
    if (hat === 1) {
      g.fillStyle = "#ff6f9a";
      g.beginPath();
      g.moveTo(hx - s * 0.06, cy - s * 0.06);
      g.lineTo(hx - s * 0.06, cy + s * 0.06);
      g.lineTo(hx - s * 0.2, cy);
      g.closePath();
      g.fill();
      g.fillStyle = "#ffe14a";
      g.beginPath();
      g.arc(hx - s * 0.2, cy, s * 0.025, 0, Math.PI * 2);
      g.fill();
    } else if (hat === 2) {
      g.fillStyle = "#ffcf3a";
      g.strokeStyle = "#c8861a";
      g.lineWidth = s * 0.012;
      g.beginPath();
      g.moveTo(hx, cy - s * 0.07);
      g.lineTo(hx - s * 0.12, cy - s * 0.09);
      g.lineTo(hx - s * 0.08, cy - s * 0.03);
      g.lineTo(hx - s * 0.13, cy);
      g.lineTo(hx - s * 0.08, cy + s * 0.03);
      g.lineTo(hx - s * 0.12, cy + s * 0.09);
      g.lineTo(hx, cy + s * 0.07);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (hat === 3) {
      g.fillStyle = "#ffffff";
      g.strokeStyle = "#d8d0c6";
      g.lineWidth = s * 0.012;
      g.beginPath();
      g.arc(hx - s * 0.08, cy, s * 0.085, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillRect(hx - s * 0.03, cy - s * 0.06, s * 0.05, s * 0.12);
    }
  });
}

/** A mouse hole: a dark arch in the skirting (opening at the bottom of the texture). */
export function holeTexture(): THREE.CanvasTexture {
  return make(96, (g, s) => {
    g.fillStyle = "#2a1a12";
    g.beginPath();
    g.moveTo(s * 0.2, s * 0.85);
    g.lineTo(s * 0.2, s * 0.5);
    g.arc(s * 0.5, s * 0.5, s * 0.3, Math.PI, 0);
    g.lineTo(s * 0.8, s * 0.85);
    g.closePath();
    g.fill();
    g.strokeStyle = "rgba(255,230,200,0.35)";
    g.lineWidth = s * 0.04;
    g.stroke();
    g.fillStyle = "rgba(255,200,120,0.25)";
    g.beginPath();
    g.arc(s * 0.5, s * 0.62, s * 0.08, 0, Math.PI * 2);
    g.fill();
  });
}

/** Furniture tiles: 0 a plant pot, 1 a stack of books, 2 a round footstool, 3 a yarn basket. */
export function furnitureTexture(kind: number): THREE.CanvasTexture {
  return make(128, (g, s) => {
    const c = s / 2;
    shadow(g, c + 5, c + 7, s * 0.38, s * 0.36, 0.28);
    if (kind === 0) {
      g.fillStyle = "#c0643a";
      g.beginPath();
      g.arc(c, c, s * 0.3, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#8a4426";
      g.beginPath();
      g.arc(c, c, s * 0.24, 0, Math.PI * 2);
      g.fill();
      const leaves = ["#4a9a5a", "#5ab46a", "#3a8a4a"];
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        g.fillStyle = leaves[i % 3];
        g.beginPath();
        g.ellipse(c + Math.cos(a) * s * 0.17, c + Math.sin(a) * s * 0.17, s * 0.17, s * 0.075, a, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#6ac87a";
      g.beginPath();
      g.arc(c, c, s * 0.08, 0, Math.PI * 2);
      g.fill();
    } else if (kind === 1) {
      const books = ["#d8645a", "#4a7ab0", "#f2c46a", "#5e9a7a"];
      books.forEach((col, i) => {
        g.save();
        g.translate(c, c);
        g.rotate((i - 1.5) * 0.12);
        g.fillStyle = col;
        const w = s * (0.7 - i * 0.08);
        const h = s * (0.5 - i * 0.06);
        g.fillRect(-w / 2, -h / 2, w, h);
        g.fillStyle = "rgba(255,255,255,0.5)";
        g.fillRect(-w / 2 + s * 0.04, -h / 2 + s * 0.04, w * 0.3, s * 0.03);
        g.restore();
      });
    } else if (kind === 2) {
      g.fillStyle = "#6a4a3a";
      g.beginPath();
      g.arc(c, c, s * 0.38, 0, Math.PI * 2);
      g.fill();
      const grad = g.createRadialGradient(c - s * 0.08, c - s * 0.08, s * 0.05, c, c, s * 0.34);
      grad.addColorStop(0, "#9ad0c4");
      grad.addColorStop(1, "#5a9a8a");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(c, c, s * 0.33, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#3a6a5e";
      g.beginPath();
      g.arc(c, c, s * 0.035, 0, Math.PI * 2);
      g.fill();
    } else {
      g.fillStyle = "#c89a5a";
      g.beginPath();
      g.arc(c, c, s * 0.38, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = "#9a6a34";
      g.lineWidth = s * 0.025;
      for (let r = 0.12; r < 0.38; r += 0.07) {
        g.beginPath();
        g.arc(c, c, s * r, 0, Math.PI * 2);
        g.stroke();
      }
      const yarn = [
        ["#ff6f9a", -0.12, -0.08],
        ["#6aa8ff", 0.12, -0.02],
        ["#ffcf4a", -0.02, 0.13],
      ] as const;
      for (const [col, dx, dy] of yarn) {
        g.fillStyle = col;
        g.beginPath();
        g.arc(c + dx * s, c + dy * s, s * 0.11, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "rgba(255,255,255,0.45)";
        g.lineWidth = s * 0.012;
        g.beginPath();
        g.arc(c + dx * s, c + dy * s, s * 0.07, 0.3, 2.5);
        g.stroke();
      }
    }
  });
}

/** A cushion: a plump square pillow with a button. */
export function cushionTexture(): THREE.CanvasTexture {
  return make(128, (g, s) => {
    const c = s / 2;
    shadow(g, c + 3, c + 4, s * 0.4, s * 0.38, 0.18);
    const grad = g.createRadialGradient(c - s * 0.1, c - s * 0.1, s * 0.05, c, c, s * 0.48);
    grad.addColorStop(0, "#fff4f8");
    grad.addColorStop(1, "#f4a8c4");
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(s * 0.1, s * 0.12);
    g.quadraticCurveTo(c, s * 0.2, s * 0.9, s * 0.12);
    g.quadraticCurveTo(s * 0.8, c, s * 0.9, s * 0.88);
    g.quadraticCurveTo(c, s * 0.8, s * 0.1, s * 0.88);
    g.quadraticCurveTo(s * 0.2, c, s * 0.1, s * 0.12);
    g.fill();
    g.fillStyle = "#e07aa0";
    g.beginPath();
    g.arc(c, c, s * 0.05, 0, Math.PI * 2);
    g.fill();
  });
}

/** The robot vacuum: a round disc with a blinking light and a bumper. */
export function vacuumTexture(): THREE.CanvasTexture {
  return make(128, (g, s) => {
    const c = s / 2;
    shadow(g, c + 4, c + 6, s * 0.4, s * 0.38, 0.3);
    g.fillStyle = "#3a3f4a";
    g.beginPath();
    g.arc(c, c, s * 0.42, 0, Math.PI * 2);
    g.fill();
    const grad = g.createRadialGradient(c - s * 0.12, c - s * 0.12, s * 0.05, c, c, s * 0.36);
    grad.addColorStop(0, "#f2f4f8");
    grad.addColorStop(1, "#aab0bc");
    g.fillStyle = grad;
    g.beginPath();
    g.arc(c, c, s * 0.36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#5a6070";
    g.beginPath();
    g.arc(c, c, s * 0.12, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#3affb0";
    g.beginPath();
    g.arc(c, c - s * 0.24, s * 0.04, 0, Math.PI * 2);
    g.fill();
  });
}

/** A wicker basket (the Basket power-up). */
export function basketTexture(): THREE.CanvasTexture {
  return make(128, (g, s) => {
    const c = s / 2;
    g.strokeStyle = "#8a5a2a";
    g.lineWidth = s * 0.05;
    g.beginPath();
    g.arc(c, c - s * 0.05, s * 0.3, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
    g.fillStyle = "#d8a45a";
    g.beginPath();
    g.ellipse(c, c + s * 0.12, s * 0.38, s * 0.24, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#a87434";
    g.lineWidth = s * 0.02;
    for (let i = -3; i <= 3; i++) {
      g.beginPath();
      g.moveTo(c + i * s * 0.09, c - s * 0.08);
      g.lineTo(c + i * s * 0.09, c + s * 0.34);
      g.stroke();
    }
    g.fillStyle = "#f6dcb0";
    g.beginPath();
    g.ellipse(c, c + s * 0.02, s * 0.3, s * 0.08, 0, 0, Math.PI * 2);
    g.fill();
  });
}

export function pawTexture(): THREE.CanvasTexture {
  return make(96, (g, s) => {
    g.fillStyle = "rgba(120,70,50,0.55)";
    g.beginPath();
    g.ellipse(s / 2, s * 0.62, s * 0.2, s * 0.17, 0, 0, Math.PI * 2);
    g.fill();
    for (const [dx, dy] of [
      [-0.22, 0.3],
      [-0.08, 0.2],
      [0.08, 0.2],
      [0.22, 0.3],
    ]) {
      g.beginPath();
      g.arc(s / 2 + dx * s, dy * s + s * 0.05, s * 0.08, 0, Math.PI * 2);
      g.fill();
    }
  });
}

// ---------------------------------------------------------------- album portraits

/** A curled-up sleeping cat (seen from above) for the album; a grey shadow if not met yet. */
export function drawCatPortrait(g: CanvasRenderingContext2D, x: number, y: number, size: number, br: Breed, met: boolean, t = 0): void {
  const r = size * 0.36;
  const cx = x + size / 2;
  const cy = y + size / 2 + size * 0.03;
  const coat = met ? br.coat : "#c8bcb0";
  const mark = met ? br.mark : "#b8aca0";
  const belly = met ? br.belly : "#c8bcb0";
  g.save();
  g.fillStyle = "rgba(90,50,20,0.16)";
  g.beginPath();
  g.ellipse(cx + 2, cy + r * 0.12 + 3, r * 1.05, r * 0.92, 0, 0, Math.PI * 2);
  g.fill();
  // Body curl.
  g.fillStyle = coat;
  g.beginPath();
  g.ellipse(cx, cy, r, r * 0.88, 0, 0, Math.PI * 2);
  g.fill();
  if (met) {
    g.save();
    g.beginPath();
    g.ellipse(cx, cy, r, r * 0.88, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = mark;
    if (br.pattern === 1) {
      for (let k = -3; k <= 3; k++) {
        g.save();
        g.translate(cx, cy);
        g.rotate(k * 0.42);
        g.fillRect(-r * 0.06, -r * 1.1, r * 0.12, r * 0.5);
        g.restore();
      }
    } else if (br.pattern === 2) {
      g.beginPath();
      g.ellipse(cx - r * 0.4, cy - r * 0.3, r * 0.45, r * 0.32, 0.4, 0, Math.PI * 2);
      g.ellipse(cx + r * 0.45, cy + r * 0.35, r * 0.4, r * 0.3, -0.3, 0, Math.PI * 2);
      g.fill();
    } else if (br.pattern === 5) {
      for (let k = 0; k < 9; k++) {
        const a = k * 2.4;
        g.beginPath();
        g.arc(cx + Math.cos(a) * r * 0.6, cy + Math.sin(a) * r * 0.5, r * 0.09, 0, Math.PI * 2);
        g.fill();
      }
    } else if (br.pattern === 6) {
      for (let k = 0; k < 6; k++) {
        const a = k * 1.9 + t;
        g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + k);
        g.beginPath();
        g.arc(cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.45, r * 0.07, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }
  // Tail wrapped round the front.
  g.strokeStyle = met && (br.pattern === 3 || br.pattern === 1) ? mark : coat;
  g.lineWidth = r * 0.22;
  g.lineCap = "round";
  g.beginPath();
  g.arc(cx, cy, r * 0.9, Math.PI * 0.15, Math.PI * 0.85);
  g.stroke();
  // Head tucked in at the front.
  const hx = cx + r * 0.28;
  const hy = cy + r * 0.28;
  const hr = r * 0.46;
  for (const sgn of [-1, 1]) {
    g.fillStyle = met && br.pattern === 3 ? mark : coat;
    g.beginPath();
    g.moveTo(hx + sgn * hr * 0.75, hy - hr * 0.35);
    g.lineTo(hx + sgn * hr * 0.95, hy - hr * 1.15);
    g.lineTo(hx + sgn * hr * 0.2, hy - hr * 0.8);
    g.closePath();
    g.fill();
  }
  g.fillStyle = coat;
  g.beginPath();
  g.arc(hx, hy, hr, 0, Math.PI * 2);
  g.fill();
  if (met && br.pattern === 3) {
    g.fillStyle = mark;
    g.beginPath();
    g.ellipse(hx, hy + hr * 0.25, hr * 0.6, hr * 0.5, 0, 0, Math.PI * 2);
    g.fill();
  }
  if (met && br.pattern === 4) {
    g.fillStyle = belly;
    g.beginPath();
    g.ellipse(hx, hy + hr * 0.4, hr * 0.5, hr * 0.42, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Paws.
  g.fillStyle = belly;
  for (const sgn of [-1, 1]) {
    g.beginPath();
    g.ellipse(hx + sgn * hr * 0.55, hy + hr * 0.95, hr * 0.26, hr * 0.18, 0, 0, Math.PI * 2);
    g.fill();
  }
  // Closed eyes.
  if (met) {
    const dark = (parseInt(coat.slice(1, 3), 16) + parseInt(coat.slice(3, 5), 16) + parseInt(coat.slice(5, 7), 16)) / 3 < 70;
    g.strokeStyle = dark ? "#e8e0d8" : "#3a2a22";
    g.lineWidth = Math.max(1.2, hr * 0.09);
    for (const sgn of [-1, 1]) {
      g.beginPath();
      g.arc(hx + sgn * hr * 0.38, hy + hr * 0.02, hr * 0.17, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
    g.fillStyle = "#f08a9a";
    g.beginPath();
    g.arc(hx, hy + hr * 0.32, hr * 0.08, 0, Math.PI * 2);
    g.fill();
  } else {
    g.fillStyle = "#8a7e74";
    g.font = `800 ${Math.round(size * 0.3)}px "Baloo 2", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", cx, cy);
  }
  g.restore();
}

/** An album page: 8 portraits in a 4 × 2 grid with names (met) or question marks. */
export function drawAlbumPage(canvas: HTMLCanvasElement, breeds: Breed[], met: number, progress: number, names: string[]): void {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 320;
  const cell = w / 4;
  const h = cell * 2 * 1.22;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.height = `${h}px`;
  const g = canvas.getContext("2d")!;
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, h);
  breeds.forEach((br, i) => {
    const x = (i % 4) * cell;
    const y = Math.floor(i / 4) * cell * 1.22;
    const has = i < met;
    g.fillStyle = has ? "#fff8ee" : "#efe4d6";
    g.beginPath();
    g.roundRect(x + 4, y + 4, cell - 8, cell * 1.22 - 8, 12);
    g.fill();
    if (i === met && progress > 0) {
      g.fillStyle = "#ffd8a0";
      g.fillRect(x + 10, y + cell * 1.22 - 14, (cell - 20) * progress, 5);
    }
    drawCatPortrait(g, x + 6, y + 4, cell - 12, br, has);
    g.fillStyle = has ? "#5a3a2a" : "#a8988a";
    g.font = `700 ${Math.max(9, Math.round(cell * 0.13))}px "Baloo 2", system-ui, sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const label = has ? names[i] : "?";
    let size = Math.max(9, Math.round(cell * 0.13));
    while (g.measureText(label).width > cell - 12 && size > 8) {
      size--;
      g.font = `700 ${size}px "Baloo 2", system-ui, sans-serif`;
    }
    g.fillText(label, x + cell / 2, y + cell * 1.02);
  });
}
