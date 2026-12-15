// Shaders (DESIGN.md §2): the object (its hidden pattern, detail lines and stickers, then the grime
// layers, gum, drip streaks, foam and the wet sheen on top, all read from the wash grid's textures),
// and the sunny yard behind it.

import * as THREE from "three";

const NOISE = /* glsl */ `
float hash2(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p.yx + 19.19);
  return fract((p.x + p.y) * p.x);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash2(i), b = hash2(i + vec2(1, 0)), c = hash2(i + vec2(0, 1)), d = hash2(i + vec2(1, 1));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) { return vnoise(p) * 0.55 + vnoise(p * 2.03) * 0.3 + vnoise(p * 4.1) * 0.15; }
`;

/** The 12 pattern families (data/patterns.ts order), in the object's unit space. */
const PATTERNS = /* glsl */ `
uniform int uFamily;
uniform vec3 uPal[5];
uniform float uPatSeed;

vec3 patternColor(vec2 q) {
  vec3 bg = uPal[0], a = uPal[1], b = uPal[2], c = uPal[3], d = uPal[4];
  float s = uPatSeed;
  vec3 col = bg;
  if (uFamily == 0) { // stripes
    float t = fract((q.x + q.y) * 2.6 + s);
    col = t < 0.25 ? a : t < 0.5 ? bg : t < 0.75 ? b : bg;
    if (abs(fract((q.x + q.y) * 2.6 + s) - 0.5) < 0.04) col = c;
  } else if (uFamily == 1) { // polka dots
    vec2 g = q * 4.0;
    vec2 cell = floor(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0));
    vec2 f = fract(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0)) - 0.5;
    float h = hash2(cell + s);
    col = length(f) < 0.28 ? (h < 0.5 ? a : h < 0.8 ? b : c) : bg;
  } else if (uFamily == 2) { // checks
    vec2 g = floor(q * 3.2 + s);
    float k = mod(g.x + g.y, 2.0);
    col = k < 0.5 ? a : bg;
    vec2 f = fract(q * 3.2 + s);
    if (k < 0.5 && length(f - 0.5) < 0.18) col = b;
  } else if (uFamily == 3) { // mandala
    float r = length(q), an = atan(q.y, q.x);
    float petals = abs(sin(an * 8.0 + s)) * 0.12;
    float ring = fract(r * 4.0 - petals * 2.0);
    col = ring < 0.33 ? a : ring < 0.55 ? b : ring < 0.7 ? c : bg;
    if (r < 0.14) col = d;
  } else if (uFamily == 4) { // waves
    float w = q.y * 4.0 + sin(q.x * 6.0 + s) * 0.35;
    float t = fract(w);
    col = t < 0.33 ? a : t < 0.66 ? c : bg;
    if (abs(t - 0.33) < 0.04) col = b;
  } else if (uFamily == 5) { // terrazzo
    col = bg;
    for (int i = 0; i < 2; i++) {
      vec2 g = q * (5.0 + float(i) * 3.0) + s * float(i + 1);
      vec2 cell = floor(g);
      float h = hash2(cell);
      vec2 o = vec2(hash2(cell + 3.1), hash2(cell + 7.7)) * 0.5 + 0.25;
      vec2 f = fract(g) - o;
      float sh = length(f * vec2(1.0 + h, 1.6 - h));
      if (sh < 0.22) col = h < 0.33 ? a : h < 0.66 ? b : c;
    }
  } else if (uFamily == 6) { // scales
    vec2 g = q * vec2(4.0, 5.0);
    vec2 cell = floor(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0));
    vec2 f = fract(g + vec2(0.5 * mod(floor(g.y), 2.0), 0.0));
    float r = length(f - vec2(0.5, 0.0));
    col = r < 0.5 ? (r < 0.38 ? (mod(cell.x + cell.y, 2.0) < 1.0 ? a : b) : d) : c;
  } else if (uFamily == 7) { // plaid
    float x = fract(q.x * 2.2 + s), y = fract(q.y * 2.2 + s);
    col = bg;
    if (x < 0.3) col = mix(col, a, 0.6);
    if (y < 0.3) col = mix(col, b, 0.6);
    if (abs(x - 0.6) < 0.04 || abs(y - 0.6) < 0.04) col = c;
  } else if (uFamily == 8) { // hex
    vec2 h = q * 4.0;
    vec2 r = vec2(1.0, 1.732);
    vec2 p1 = mod(h, r) - r * 0.5, p2 = mod(h - r * 0.5, r) - r * 0.5;
    vec2 g = dot(p1, p1) < dot(p2, p2) ? p1 : p2;
    float e = max(abs(g.x) * 0.866 + abs(g.y) * 0.5, abs(g.y));
    vec2 id = h - g;
    float k = hash2(floor(id * 10.0) + s);
    col = e > 0.42 ? d : (k < 0.4 ? a : k < 0.75 ? b : c);
  } else if (uFamily == 9) { // confetti
    col = bg;
    vec2 g = q * 7.0;
    vec2 cell = floor(g);
    float h = hash2(cell + s);
    vec2 f = fract(g) - 0.5;
    float an = h * 6.28;
    vec2 e = mat2(cos(an), -sin(an), sin(an), cos(an)) * f;
    if (abs(e.x) < 0.26 && abs(e.y) < 0.08 && h > 0.2) col = h < 0.45 ? a : h < 0.7 ? b : h < 0.85 ? c : d;
  } else if (uFamily == 10) { // truchet
    vec2 g = q * 4.0 + s;
    vec2 cell = floor(g);
    vec2 f = fract(g);
    if (hash2(cell) > 0.5) f.x = 1.0 - f.x;
    float d1 = abs(length(f) - 0.5), d2 = abs(length(f - 1.0) - 0.5);
    float l = min(d1, d2);
    col = l < 0.1 ? a : l < 0.16 ? c : bg;
  } else { // sunburst
    float an = atan(q.y, q.x) + s;
    float t = fract(an / 6.2831853 * 16.0);
    col = t < 0.5 ? a : b;
    float r = length(q);
    if (r < 0.22) col = c;
    if (abs(r - 0.22) < 0.025) col = d;
  }
  return col;
}
`;

export function createObjectMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uMask: { value: null },
      uGrime: { value: null },
      uMisc: { value: null },
      uGrid: { value: new THREE.Vector2(1, 1) },
      uPlace: { value: new THREE.Vector3(0, 0, 1) },
      uFamily: { value: 0 },
      uPal: { value: [0, 1, 2, 3, 4].map(() => new THREE.Vector3()) },
      uPatSeed: { value: 0 },
      uLayerType: { value: new THREE.Vector3(-1, -1, -1) },
      uTime: { value: 0 },
      uPulse: { value: 0 },
      uShine: { value: -1 },
      uSymbols: { value: 0 },
      uFoamCol: { value: new THREE.Color("#ffffff") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE}
      ${PATTERNS}
      uniform sampler2D uMask;
      uniform sampler2D uGrime;
      uniform sampler2D uMisc;
      uniform vec2 uGrid;
      uniform vec3 uPlace; // cx, cy, scale (cells)
      uniform vec3 uLayerType;
      uniform float uTime;
      uniform float uPulse;
      uniform float uShine;
      uniform float uSymbols;
      uniform vec3 uFoamCol;
      varying vec2 vUv;

      // Grime colour and texture by type: 0 dust, 1 mud, 2 moss, 3 rust, 4 paint.
      vec4 grimeColor(float type, vec2 c, float amount) {
        float n = fbm(c * 0.35);
        float fine = vnoise(c * 1.7);
        vec3 col;
        float edge;
        if (type < 0.5) { col = mix(vec3(0.72, 0.66, 0.58), vec3(0.6, 0.55, 0.48), fine); edge = 0.25 + 0.5 * fine; }
        else if (type < 1.5) { col = mix(vec3(0.46, 0.32, 0.2), vec3(0.28, 0.18, 0.1), smoothstep(0.3, 0.7, n)); col *= 0.88 + 0.24 * fine; edge = 0.15 + 0.4 * n; }
        else if (type < 2.5) { col = mix(vec3(0.33, 0.5, 0.18), vec3(0.2, 0.36, 0.12), fine * 0.7 + n * 0.3); edge = 0.2 + 0.6 * fine; }
        else if (type < 3.5) { col = mix(vec3(0.66, 0.33, 0.14), vec3(0.45, 0.2, 0.09), n); col = mix(col, vec3(0.8, 0.5, 0.25), step(0.82, fine) * 0.6); edge = 0.1 + 0.5 * fine; }
        else { col = mix(vec3(0.55, 0.62, 0.66), vec3(0.47, 0.53, 0.58), n * 0.6); edge = 0.35 + 0.3 * n; }
        // Bolder textures for the colour-blind option: each grime its own marks.
        if (uSymbols > 0.5) {
          if (type < 0.5) col *= 0.85 + 0.3 * step(0.8, vnoise(c * 3.0));
          else if (type < 1.5) col *= 0.9 + 0.2 * sin(c.x * 0.8);
          else if (type < 2.5) col *= 0.8 + 0.4 * step(0.6, fine);
          else if (type < 3.5) col *= 0.85 + 0.3 * step(0.5, fract((c.x - c.y) * 0.25));
        }
        float a = smoothstep(edge * 0.6, edge * 0.6 + 0.2, amount);
        return vec4(col * (0.85 + 0.3 * amount), a);
      }

      void main() {
        vec4 mk = texture2D(uMask, vUv);
        if (mk.r < 0.01) discard;
        vec2 c = vUv * uGrid; // cells
        vec2 q = (c - uPlace.xy) / uPlace.z; // object unit space
        vec3 col = patternColor(q);
        // A soft rounded shading so the object reads as solid.
        col *= 0.88 + 0.18 * (1.0 - length(q) * 0.6);
        col = mix(col, col * 0.45, mk.g);
        vec4 misc = texture2D(uMisc, vUv);
        // Stickers: white with a coral edge; chipped ones crack and grey.
        float stk = misc.a;
        if (stk > 0.2) {
          float chipped = smoothstep(0.7, 0.9, stk);
          vec3 sc = mix(vec3(1.0, 0.98, 0.94), vec3(1.0, 0.82, 0.3), step(0.5, fract((c.x + c.y) * 0.08)) * 0.35);
          sc = mix(sc, sc * vec3(0.7, 0.66, 0.62), chipped);
          sc *= 1.0 - chipped * step(0.85, vnoise(c * 1.3)) * 0.6;
          col = mix(col, sc, smoothstep(0.2, 0.45, stk));
        }
        // Wet: a little darker, with a sliding highlight.
        float wet = misc.g;
        col *= 1.0 - 0.12 * wet;
        col += vec3(1.0) * wet * 0.18 * smoothstep(0.55, 0.95, sin(q.x * 3.0 - q.y * 2.0 + uTime * 0.6) * 0.5 + 0.5);
        // Grime layers, bottom first.
        vec4 gr = texture2D(uGrime, vUv);
        float dirt = 0.0;
        for (int i = 2; i >= 0; i--) {
          float t = i == 0 ? uLayerType.x : i == 1 ? uLayerType.y : uLayerType.z;
          float amt = i == 0 ? gr.r : i == 1 ? gr.g : gr.b;
          if (t < -0.5 || amt < 0.005) continue;
          vec4 g = grimeColor(t, c + float(i) * 17.0, amt);
          col = mix(col, g.rgb * (1.0 - 0.15 * wet), g.a);
          dirt = max(dirt, g.a);
        }
        // Drip streaks: thin muddy runs.
        float st = misc.b;
        col = mix(col, vec3(0.38, 0.27, 0.17), smoothstep(0.05, 0.4, st) * 0.75);
        dirt = max(dirt, smoothstep(0.05, 0.4, st));
        // Gum: raised pink blobs with a highlight.
        float gum = gr.a;
        if (gum > 0.02) {
          vec2 e = vec2(1.0) / uGrid;
          float gx = texture2D(uGrime, vUv + vec2(e.x, 0.0)).a - texture2D(uGrime, vUv - vec2(e.x, 0.0)).a;
          float gy = texture2D(uGrime, vUv + vec2(0.0, e.y)).a - texture2D(uGrime, vUv - vec2(0.0, e.y)).a;
          vec3 gc = vec3(1.0, 0.56, 0.72) * (0.85 + 0.6 * (-gx - gy));
          col = mix(col, gc, smoothstep(0.02, 0.2, gum));
          dirt = max(dirt, smoothstep(0.02, 0.2, gum));
        }
        // Foam: white bubbles.
        float foam = misc.r;
        if (foam > 0.02) {
          float bub = smoothstep(0.32, 0.25, length(fract(c * 0.35 + vnoise(c * 0.2) * 0.5) - 0.5));
          col = mix(col, uFoamCol, foam * (0.55 + 0.35 * bub));
        }
        // Near the end, the last dirty spots pulse.
        col += vec3(1.0, 0.9, 0.4) * dirt * uPulse * (0.25 + 0.25 * sin(uTime * 6.0));
        // The reveal shine.
        if (uShine > -0.5) {
          float s = smoothstep(0.12, 0.0, abs((q.x + q.y) * 0.5 - uShine));
          col += vec3(1.0) * s * 0.6;
        }
        gl_FragColor = vec4(col, smoothstep(0.0, 0.6, mk.r));
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The yard: sky down to a horizon, then paving or decking; the object stands on it. */
export function createYardMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSkyTop: { value: new THREE.Color("#9fd8ff") },
      uSkyBottom: { value: new THREE.Color("#e6f6ff") },
      uGround: { value: new THREE.Color("#cfc8bf") },
      uGroundDark: { value: new THREE.Color("#b4ada3") },
      uHorizon: { value: 0 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform vec3 uSkyTop;
      uniform vec3 uSkyBottom;
      uniform vec3 uGround;
      uniform vec3 uGroundDark;
      uniform float uHorizon;
      uniform float uTime;
      varying vec3 vWorld;
      void main() {
        vec3 col;
        float y = vWorld.y - uHorizon;
        if (y > 0.0) {
          col = mix(uSkyBottom, uSkyTop, smoothstep(0.0, 180.0, y));
          // A soft sun and a couple of clouds.
          vec2 sp = vWorld.xy - vec2(60.0, uHorizon + 150.0);
          col += vec3(1.0, 0.95, 0.75) * smoothstep(60.0, 0.0, length(sp)) * 0.35;
          float cl = smoothstep(0.62, 0.72, fbm(vec2(vWorld.x * 0.02 + uTime * 0.01, vWorld.y * 0.05)));
          col = mix(col, vec3(1.0), cl * 0.55 * smoothstep(20.0, 80.0, y));
        } else {
          vec2 t = vec2(vWorld.x / 24.0, y / (10.0 - y * 0.05));
          vec2 f = abs(fract(t) - 0.5);
          float grout = smoothstep(0.46, 0.49, max(f.x, f.y));
          float shade = 0.94 + 0.06 * hash2(floor(t));
          col = mix(uGround * shade, uGroundDark, grout);
          col *= 0.9 + 0.1 * smoothstep(-200.0, 0.0, y);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}
