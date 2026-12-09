// Untwine shaders (DESIGN.md §2): the night sky, the wooden board and the light strings.

import * as THREE from "three";

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
`;

const WORLD_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec2 vW;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xy;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/** The night sky behind everything: a gradient, twinkling stars and soft festival bokeh. */
export function createSkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color("#141c3a") },
      uBottom: { value: new THREE.Color("#3a2a5a") },
      uGlow: { value: new THREE.Color("#ffb35a") },
      uTime: { value: 0 },
    },
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uBottom, uGlow;
      uniform float uTime;
      varying vec2 vUv;
      varying vec2 vW;
      ${NOISE}
      void main() {
        vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
        // Stars: one per small cell, some twinkling.
        vec2 sc = vW * 3.0;
        vec2 cell = floor(sc);
        float h = hash(cell);
        if (h > 0.86) {
          vec2 c = cell + 0.2 + 0.6 * vec2(hash(cell + 3.1), hash(cell + 7.7));
          float d = length(sc - c);
          float tw = 0.55 + 0.45 * sin(uTime * (1.0 + h * 3.0) + h * 40.0);
          col += vec3(1.0, 0.97, 0.9) * smoothstep(0.07, 0.0, d) * tw * (0.4 + 0.6 * vUv.y);
        }
        // Bokeh: big soft circles of festival light, mostly low down.
        vec2 bc = vW / 2.6;
        vec2 bcell = floor(bc);
        float bh = hash(bcell + 11.0);
        if (bh > 0.45) {
          vec2 c = bcell + 0.25 + 0.5 * vec2(hash(bcell + 1.3), hash(bcell + 5.9));
          float r = 0.12 + 0.22 * hash(bcell + 2.2);
          float d = length(bc - c);
          float disc = smoothstep(r, r * 0.75, d);
          vec3 tint = mix(uGlow, vec3(1.0, 0.45 + 0.4 * hash(bcell + 9.0), 0.6 + 0.3 * hash(bcell + 4.0)), 0.45 * hash(bcell + 8.0));
          col += tint * disc * (0.05 + 0.08 * (1.0 - vUv.y)) * (0.8 + 0.2 * sin(uTime * 0.6 + bh * 20.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** The wooden trellis board: dark painted planks with rounded corners and a soft edge. */
export function createBoardMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uWood: { value: new THREE.Color("#6a4a32") },
      uSize: { value: new THREE.Vector2(4, 5) },
    },
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uWood;
      uniform vec2 uSize;
      varying vec2 vUv;
      varying vec2 vW;
      ${NOISE}
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        vec2 p = (vUv - 0.5) * uSize;
        float d = box(p, uSize * 0.5 - 0.05, 0.35);
        if (d > 0.05) discard;
        // Vertical planks with grain.
        float plank = fract(vW.x * 1.1 + 0.5);
        float id = floor(vW.x * 1.1 + 0.5);
        vec3 col = uWood * (0.5 + 0.12 * hash(vec2(id, 3.0)));
        col *= 0.9 + 0.2 * noise(vec2(vW.x * 9.0, vW.y * 1.2 + id * 4.0));
        col *= 1.0 - 0.45 * smoothstep(0.9, 1.0, plank);
        // Bevel and shadow round the edge.
        col *= 1.0 - 0.35 * smoothstep(-0.35, 0.0, d);
        col += 0.06 * smoothstep(-0.12, -0.05, d) * smoothstep(0.0, -0.05, d);
        float a = smoothstep(0.05, 0.0, d);
        gl_FragColor = vec4(col, a);
      }`,
  });
}

/** One straight run of a light string: a dark cord with bulbs. Dim while tangled, bright when lit. */
export function createStringMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uColor: { value: new THREE.Color("#ff4d5e") },
      uLen: { value: 1 },
      uWidth: { value: 0.62 },
      /** 0 = dark; rises past 1 as the bulbs switch on along the string. */
      uLit: { value: 0 },
      /** 0-1 along the whole string where this run starts and ends (so a garland lights in one sweep). */
      uSpan: { value: new THREE.Vector2(0, 1) },
      uFade: { value: 1 },
      uBulb: { value: 0 },
      uHot: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uLen, uWidth, uLit, uFade, uBulb, uHot, uTime;
      uniform vec2 uSpan;
      varying vec2 vUv;
      float heart(vec2 p, float s) {
        p /= s;
        p.y = -p.y + 0.25;
        p.x = abs(p.x);
        float a = p.y - sqrt(max(p.x, 0.0)) * 0.55;
        return length(vec2(p.x, a)) - 0.75;
      }
      void main() {
        vec2 p = vec2((vUv.x - 0.5) * uWidth, vUv.y * uLen);
        float n = max(1.0, floor(uLen / 0.42 + 0.5));
        float sp = uLen / n;
        float i = floor(p.y / sp);
        vec2 q = vec2(p.x, p.y - (i + 0.5) * sp);
        // How far along the whole string this bulb is, and whether it has switched on.
        float along = mix(uSpan.x, uSpan.y, (i + 0.5) / n);
        float on = smoothstep(along - 0.06, along + 0.02, uLit);
        // Bulb shape (signed distance; < 0 inside).
        float d;
        vec2 bq = q - vec2(0.0, -0.015);
        if (uBulb < 0.5) d = length(bq / vec2(0.085, 0.112)) - 1.0;
        else if (uBulb < 1.5) d = (length(bq) - 0.1 + 0.045 * cos(5.0 * atan(bq.y, bq.x) - 1.5708)) / 0.1;
        else if (uBulb < 2.5) { vec2 b = abs(bq) - vec2(0.07, 0.095); d = (length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.02) * 12.0; }
        else d = heart(bq, 0.11);
        // Cord and sockets.
        float cord = smoothstep(0.036, 0.022, abs(p.x));
        float socket = step(abs(q.x), 0.03) * step(abs(q.y - 0.09), 0.03);
        vec3 dim = uColor * 0.62 + vec3(0.04);
        vec3 bright = mix(uColor, vec3(1.0), 0.25);
        vec3 col = mix(vec3(0.06), uColor, 0.28);
        float alpha = cord;
        float inside = smoothstep(0.08, -0.08, d);
        float core = smoothstep(-0.2, -0.75, d);
        vec3 bulbCol = mix(dim, bright, on);
        bulbCol = mix(bulbCol, vec3(1.0, 0.98, 0.92), core * on * 0.7);
        // A gentle shimmer on dark bulbs, and a warm pulse on strings about to light (uHot).
        bulbCol += uColor * 0.25 * uHot * (0.6 + 0.4 * sin(uTime * 8.0));
        col = mix(col, bulbCol, inside);
        alpha = max(alpha, inside);
        col = mix(col, vec3(0.12), socket * (1.0 - inside));
        alpha = max(alpha, socket);
        // Glow halo round lit bulbs.
        float halo = exp(-max(d, 0.0) * 0.9) * on * 0.55 + exp(-max(d, 0.0) * 0.9) * uHot * 0.25;
        col = mix(col, bright, halo * (1.0 - inside));
        alpha = max(alpha, halo * 0.8);
        gl_FragColor = vec4(col, alpha * uFade);
      }`,
  });
}
