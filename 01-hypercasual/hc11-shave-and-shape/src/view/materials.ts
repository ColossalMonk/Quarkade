// Shaders (DESIGN.md §2): the soap (top face and cut walls share one pattern function of the
// bar-local 3D position, so every cut shows what's inside), the tiled bench and the wall behind it.

import * as THREE from "three";

/** GLSL: hash noise and the twelve soap patterns. `p` is bar-local, 0-1 on each axis; `cells` scales it to cells. */
const PATTERN = /* glsl */ `
uniform int uPattern;
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uC4;
uniform vec3 uBarSize; // cells
uniform vec3 uBarOrigin; // world corner of the bar (z = 0)
uniform float uCell;
uniform float uTurned; // Turn the bar: the side is up
uniform float uTurnOff; // cells from the bar's base to the turned bar's floor

// Bar-local position (0-1 on each axis of the bar as it was made) of a world point. Once the bar is
// turned, world z is the old y and world y runs back along the old depth.
vec3 barP(vec3 w) {
  vec3 c = (w - uBarOrigin) / uCell;
  if (uTurned > 0.5) return vec3(c.x / uBarSize.x, (c.z + uTurnOff) / uBarSize.y, 1.0 - c.y / uBarSize.z);
  return c / uBarSize;
}

float hash3(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yxz + 19.19);
  return fract((p.x + p.y) * p.z);
}
float vnoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash3(i), b = hash3(i + vec3(1, 0, 0)), c = hash3(i + vec3(0, 1, 0)), d = hash3(i + vec3(1, 1, 0));
  float e = hash3(i + vec3(0, 0, 1)), g = hash3(i + vec3(1, 0, 1)), h = hash3(i + vec3(0, 1, 1)), k = hash3(i + vec3(1, 1, 1));
  return mix(mix(mix(a, b, f.x), mix(c, d, f.x), f.y), mix(mix(e, g, f.x), mix(h, k, f.x), f.y), f.z);
}
float fbm(vec3 p) {
  return vnoise(p) * 0.55 + vnoise(p * 2.03) * 0.3 + vnoise(p * 4.1) * 0.15;
}

vec3 rainbow(float t) {
  t = fract(t) * 6.0;
  vec3 cols[6];
  cols[0] = vec3(1.0, 0.42, 0.42);
  cols[1] = vec3(1.0, 0.66, 0.30);
  cols[2] = vec3(1.0, 0.85, 0.24);
  cols[3] = vec3(0.42, 0.80, 0.47);
  cols[4] = vec3(0.30, 0.59, 1.0);
  cols[5] = vec3(0.61, 0.36, 0.90);
  int i = int(floor(t));
  vec3 c = cols[0];
  for (int k = 0; k < 6; k++) if (k == i) c = cols[k];
  return c;
}

// Soap colour at bar-local p (0-1); also returns glitter amount in .a.
vec4 soapColor(vec3 p) {
  vec3 q = p * uBarSize / 40.0; // noise space: one unit per 40 cells
  float grain = (vnoise(q * 22.0) - 0.5) * 0.04;
  vec3 col = uC1;
  float glit = 0.0;
  if (uPattern == 0) {
    col = mix(uC1, uC2, smoothstep(0.35, 0.8, fbm(q * 3.0)));
  } else if (uPattern == 1) {
    // Layer boundaries sit between the top and bottom faces, never on them.
    float z = p.z * 5.0 + 0.5 + (fbm(q * 2.0) - 0.5) * 0.3;
    float band = floor(z);
    float f = fract(z);
    vec3 a = uC1;
    int bi = int(mod(band, 4.0));
    if (bi == 1) a = uC2; else if (bi == 2) a = uC3; else if (bi == 3) a = uC4;
    col = a * (0.94 + 0.06 * smoothstep(0.0, 0.15, f) * smoothstep(1.0, 0.85, f));
  } else if (uPattern == 2) {
    float v = fbm(q * 2.2 + fbm(q * 1.4) * 2.5);
    float vein = smoothstep(0.022, 0.0, abs(v - 0.5));
    col = mix(mix(uC1, uC3, smoothstep(0.3, 0.7, v) * 0.7), uC2, vein * 0.65);
  } else if (uPattern == 3) {
    vec3 cell = floor(q * 9.0);
    float h = hash3(cell);
    vec3 off = vec3(hash3(cell + 7.1), hash3(cell + 3.3), hash3(cell + 5.7)) * 0.6 + 0.2;
    float d = length(fract(q * 9.0) - off);
    col = uC1;
    if (h < 0.35 && d < 0.17) col = h < 0.12 ? uC2 : h < 0.24 ? uC3 : uC4;
  } else if (uPattern == 4) {
    float t = clamp(p.z * 0.65 + (1.0 - p.y) * 0.35 + (fbm(q * 2.0) - 0.5) * 0.15, 0.0, 1.0);
    col = t < 0.5 ? mix(uC1, uC3, t * 2.0) : mix(uC3, uC2, t * 2.0 - 1.0);
  } else if (uPattern == 5) {
    vec2 c = (p.xy - 0.5) * uBarSize.xy / 40.0;
    float r = length(c) * 3.2 + (fbm(q * 3.0) - 0.5) * 0.15;
    float ang = atan(c.y, c.x);
    float ring = fract(r);
    col = ring < 0.78 ? uC1 : uC2;
    float seg = abs(fract(ang / 6.2831853 * 10.0) - 0.5);
    if (ring < 0.78 && seg < 0.03) col = uC3;
    if (r < 0.25) col = uC3;
  } else if (uPattern == 6) {
    vec3 cell = floor(q * 6.0);
    float h = hash3(cell);
    vec3 f = fract(q * 6.0) - 0.5;
    float a = h * 6.28;
    vec2 e = mat2(cos(a), -sin(a), sin(a), cos(a)) * f.xy;
    float petal = length(vec2(e.x * 0.6, e.y * 1.8)) + abs(f.z) * 0.8;
    col = mix(uC1, uC3, smoothstep(0.3, 0.8, fbm(q * 2.0)) * 0.35);
    if (h < 0.55 && petal < 0.18) col = h < 0.3 ? uC2 : uC4;
  } else if (uPattern == 7) {
    vec3 c = (p - vec3(0.5, 0.5, 0.5)) * vec3(1.0, uBarSize.y / uBarSize.x, 0.9);
    float d = length(c) + (fbm(q * 3.0) - 0.5) * 0.06;
    col = d < 0.28 ? mix(uC2, uC4, fbm(q * 5.0) * 0.6) : d < 0.3 ? uC4 : mix(uC1, uC3, step(0.8, hash3(floor(q * 30.0))) * 0.5);
  } else if (uPattern == 8) {
    col = rainbow(p.z * 0.92 + 0.04 + (fbm(q * 2.0) - 0.5) * 0.04);
    col = mix(col, vec3(1.0), 0.18);
  } else if (uPattern == 9) {
    vec2 h = q.xy * 7.0;
    vec2 r = vec2(1.0, 1.732);
    vec2 a = mod(h, r) - r * 0.5;
    vec2 b = mod(h - r * 0.5, r) - r * 0.5;
    vec2 g = dot(a, a) < dot(b, b) ? a : b;
    float edge = max(abs(g.x) * 0.866 + abs(g.y) * 0.5, abs(g.y));
    col = mix(mix(uC3, uC1, smoothstep(0.0, 0.42, edge)), uC2, smoothstep(0.4, 0.46, edge));
    col = mix(col, uC4, smoothstep(0.6, 1.0, fbm(q * 3.0)) * 0.3);
  } else if (uPattern == 10) {
    float n = fbm(q * 2.0 + fbm(q * 1.5));
    col = mix(uC1, uC2, smoothstep(0.35, 0.75, n));
    col = mix(col, uC3, smoothstep(0.6, 0.85, fbm(q * 3.3 + 4.0)) * 0.8);
    vec3 cell = floor(q * 16.0);
    float s = hash3(cell);
    float d = length(fract(q * 16.0) - 0.5);
    if (s > 0.86) glit = smoothstep(0.22, 0.0, d);
    col = mix(col, uC4, glit);
  } else {
    col = mix(uC1, uC4, smoothstep(0.3, 0.8, fbm(q * 2.5)));
    glit = 0.25;
  }
  return vec4(col + grain, glit);
}
`;

const LIGHT = /* glsl */ `
vec3 shadeSoap(vec3 base, vec3 n, vec3 viewDir, float gloss) {
  vec3 L = normalize(vec3(-0.45, -0.35, 0.82));
  float wrap = max(0.0, (dot(n, L) + 0.35) / 1.35);
  vec3 H = normalize(L + viewDir);
  float spec = pow(max(dot(n, H), 0.0), 40.0) * (0.18 + gloss);
  float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0) * 0.18;
  vec3 col = base * (0.42 + 0.68 * wrap) + vec3(1.0, 0.97, 0.92) * spec + vec3(1.0) * rim;
  // A little subsurface warmth.
  col += base * base * 0.08;
  return col;
}
`;

export interface SoapUniforms {
  [k: string]: THREE.IUniform;
}

/** Uniforms shared by every soap material (pattern, colours, bar size). */
export function soapPatternUniforms(): SoapUniforms {
  return {
    uPattern: { value: 0 },
    uC1: { value: new THREE.Color("#fbf1df") },
    uC2: { value: new THREE.Color("#f3e2c4") },
    uC3: { value: new THREE.Color("#fff8ec") },
    uC4: { value: new THREE.Color("#e9d3ac") },
    uBarSize: { value: new THREE.Vector3(120, 140, 34) },
  };
}

/**
 * The top face: a plane over the grid that shows soap where the occupancy texture says so, with a
 * soft bevel at the edges (from a wide blur), the dashed target outline, cracks and the guide lines.
 * World units: x, y across the bench, z up. `uBarOrigin` is the bar's corner (world) and `uCell` the
 * cell size, so p = (world - origin) / (barSize * cell).
 */
export function createTopMaterial(shared: SoapUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...shared,
      uOcc: { value: null },
      uSdf: { value: null },
      uMarks: { value: null },
      uGrid: { value: new THREE.Vector2(1, 1) },
      uGridOrigin: { value: new THREE.Vector2(0, 0) },
      uBarOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uCell: { value: 0.025 },
      uTop: { value: 0.85 },
      uBand: { value: 4 },
      uBlade: { value: 6 },
      uGuide: { value: 0 },
      uOutline: { value: 1 },
      uAxis: { value: -1 },
      uTime: { value: 0 },
      uShine: { value: -1 },
      uSymbols: { value: 0 },
      uTurned: { value: 0 },
      uTurnOff: { value: 0 },
      uLocalOffset: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uLocalOffset;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNrm;
      void main() {
        vLocal = position + uLocalOffset;
        vNrm = normal;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PATTERN}
      ${LIGHT}
      uniform sampler2D uOcc;
      uniform sampler2D uSdf;
      uniform sampler2D uMarks;
      uniform vec2 uGrid;
      uniform vec2 uGridOrigin;
      uniform float uTop;
      uniform float uBand;
      uniform float uBlade;
      uniform float uGuide;
      uniform float uOutline;
      uniform float uAxis;
      uniform float uTime;
      uniform float uShine;
      uniform float uSymbols;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNrm;
      float sdAt(vec2 uv) { return (texture2D(uSdf, uv).r - 0.5) * 32.0; }
      // Dashes that break up a line in any direction: a checkerboard of size-cell squares.
      float dashes(vec2 gc, float size) {
        vec2 f = step(0.5, fract(gc / size));
        return abs(f.x - f.y);
      }
      void main() {
        vec2 gc = (vLocal.xy - uGridOrigin) / uCell; // grid cells
        vec2 uv = gc / uGrid;
        vec4 occ = texture2D(uOcc, uv);
        if (occ.r < 0.5) discard;
        // Bevel: the wide blur falls off near the edge; tilt the normal down there.
        vec2 e = vec2(1.0) / uGrid;
        float bx = texture2D(uOcc, uv + vec2(e.x, 0.0)).b - texture2D(uOcc, uv - vec2(e.x, 0.0)).b;
        float by = texture2D(uOcc, uv + vec2(0.0, e.y)).b - texture2D(uOcc, uv - vec2(0.0, e.y)).b;
        vec3 n = normalize(normalize(vNrm) + vec3(-bx * 2.2, -by * 2.2, 0.0));
        float edge = 1.0 - occ.b;
        float z = (uTurned > 0.5 ? vLocal.z - 0.015 * uTop : uTop * 0.985) - edge * 0.25 * min(uTop, 0.85);
        vec3 p = barP(vec3(vLocal.xy, z));
        vec4 sc = soapColor(clamp(p, 0.0, 1.0));
        vec3 base = sc.rgb;
        // Pumice: grey and speckled.
        if (occ.g > 0.5) {
          float s = hash3(floor(vec3(gc * 1.5, 1.0)));
          base = mix(vec3(0.62, 0.6, 0.57), vec3(0.42, 0.4, 0.38), step(0.7, s));
          n = normalize(n + vec3(s - 0.5, hash3(floor(vec3(gc * 1.5, 2.0))) - 0.5, 0.0) * 0.5);
        }
        vec3 viewDir = normalize(cameraPosition - vWorld);
        vec3 col = shadeSoap(base, n, viewDir, sc.a);
        // Glitter sparkle that twinkles.
        col += sc.a * vec3(1.0) * (0.5 + 0.5 * sin(uTime * 3.0 + hash3(floor(vec3(gc, 3.0))) * 30.0)) * 0.6;
        // Cracks.
        float mk = texture2D(uMarks, uv).r;
        col = mix(col, col * vec3(0.45, 0.38, 0.36), smoothstep(0.25, 0.7, mk));
        // Target outline: dashes along the edge; green where the soap outside it is already gone.
        float sd = sdAt(uv);
        if (uOutline > 0.5) {
          float w = 0.55 + 0.25 * step(0.5, uSymbols);
          float line = smoothstep(w + 0.35, w, abs(sd + 0.3));
          float dash = dashes(gc, 4.5);
          vec2 g = normalize(vec2(sdAt(uv + vec2(e.x, 0.0)) - sdAt(uv - vec2(e.x, 0.0)), sdAt(uv + vec2(0.0, e.y)) - sdAt(uv - vec2(0.0, e.y))) + 1e-5);
          float outside = texture2D(uOcc, uv + g * e * 2.5).r;
          vec3 lc = outside < 0.5 ? vec3(0.2, 0.62, 0.4) : vec3(0.17, 0.2, 0.3);
          // A soft light halo under the dashes so the line reads on any soap.
          float halo = smoothstep(w + 1.6, w + 0.6, abs(sd + 0.3));
          col = mix(col, vec3(1.0), halo * 0.45);
          col = mix(col, lc, line * dash * 0.9);
        }
        // Guide Lines: the safe band in amber and the path for the blade's centre.
        if (uGuide > 0.5) {
          float inBand = step(-uBand, sd) * step(sd, 0.0);
          col = mix(col, vec3(1.0, 0.66, 0.2), inBand * 0.45);
          float path = smoothstep(1.0, 0.4, abs(sd - uBlade - 0.5)) * dashes(gc, 3.0);
          col = mix(col, vec3(0.42, 0.35, 0.8), path * 0.85);
        }
        // Mirror blade axis.
        if (uAxis > 0.0) {
          float ax = smoothstep(0.7, 0.2, abs(gc.x - uAxis)) * step(0.5, fract(gc.y / 6.0));
          col = mix(col, vec3(0.45, 0.6, 0.95), ax * 0.6);
        }
        // The polish shine sweeping across.
        if (uShine > -0.5) {
          float s = smoothstep(0.08, 0.0, abs(p.x + p.y * 0.5 - uShine));
          col += vec3(1.0) * s * 0.55;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The walls of the cuts: vertical quads from marching squares, coloured by the same pattern. */
export function createWallMaterial(shared: SoapUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uOcc: { value: null },
      uGrid: { value: new THREE.Vector2(1, 1) },
      uGridOrigin: { value: new THREE.Vector2(0, 0) },
      uBarOrigin: { value: new THREE.Vector3(0, 0, 0) },
      uCell: { value: 0.025 },
      uTop: { value: 0.85 },
      uTime: { value: 0 },
      uTurned: { value: 0 },
      uTurnOff: { value: 0 },
      uLocalOffset: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */ `
      uniform vec3 uLocalOffset;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNormal2;
      void main() {
        vLocal = position + uLocalOffset;
        vNormal2 = normalize(mat3(modelMatrix) * normal);
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }
    `,
    fragmentShader: /* glsl */ `
      ${PATTERN}
      ${LIGHT}
      uniform sampler2D uOcc;
      uniform vec2 uGrid;
      uniform vec2 uGridOrigin;
      uniform float uTop;
      uniform float uTime;
      varying vec3 vWorld;
      varying vec3 vLocal;
      varying vec3 vNormal2;
      void main() {
        vec3 p = barP(vLocal);
        vec4 sc = soapColor(clamp(p, 0.0, 1.0));
        vec3 base = sc.rgb;
        vec2 gc = (vLocal.xy - uGridOrigin) / uCell;
        vec4 occ = texture2D(uOcc, (gc - vNormal2.xy * 0.8) / uGrid);
        if (occ.g > 0.5) base = mix(vec3(0.6, 0.58, 0.55), vec3(0.4, 0.38, 0.36), step(0.7, hash3(floor(vec3(gc * 1.5, vLocal.z * 40.0)))));
        vec3 n = normalize(vNormal2);
        vec3 viewDir = normalize(cameraPosition - vWorld);
        if (dot(n, viewDir) < 0.0) n = -n;
        vec3 col = shadeSoap(base, n, viewDir, sc.a);
        col += sc.a * (0.5 + 0.5 * sin(uTime * 3.0 + hash3(floor(vec3(gc, vLocal.z * 40.0))) * 30.0)) * 0.5;
        // Soft contact shadow at the foot of the wall.
        col *= 0.72 + 0.28 * smoothstep(0.0, 0.25, vLocal.z / uTop);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The bench: square tiles with grout lines, and a soft shadow under the bar from the wide blur. */
export function createBenchMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTile: { value: new THREE.Color("#eaf6f2") },
      uGrout: { value: new THREE.Color("#cfe3dc") },
      uOcc: { value: null },
      uGrid: { value: new THREE.Vector2(1, 1) },
      uGridOrigin: { value: new THREE.Vector2(0, 0) },
      uCell: { value: 0.025 },
      uShadowOffset: { value: new THREE.Vector2(0.12, -0.16) },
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
      uniform vec3 uTile;
      uniform vec3 uGrout;
      uniform sampler2D uOcc;
      uniform vec2 uGrid;
      uniform vec2 uGridOrigin;
      uniform float uCell;
      uniform vec2 uShadowOffset;
      varying vec3 vWorld;
      void main() {
        vec2 t = vWorld.xy / 0.9;
        vec2 f = abs(fract(t) - 0.5);
        float grout = smoothstep(0.47, 0.49, max(f.x, f.y));
        float shade = 0.94 + 0.06 * fract(sin(dot(floor(t), vec2(12.9898, 78.233))) * 43758.5453);
        vec3 col = mix(uTile * shade, uGrout, grout);
        // Gentle highlight across the counter.
        col *= 0.92 + 0.12 * smoothstep(-6.0, 3.0, vWorld.y);
        vec2 uv = ((vWorld.xy - uShadowOffset - uGridOrigin) / uCell) / uGrid;
        if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) col *= 1.0 - texture2D(uOcc, uv).b * 0.28;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/** The wall behind the bench: a vertical gradient with a soft window light. */
export function createBackdropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTop: { value: new THREE.Color("#fff3e4") }, uBottom: { value: new THREE.Color("#ffe3ea") } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop;
      uniform vec3 uBottom;
      varying vec2 vUv;
      void main() {
        vec3 col = mix(uBottom, uTop, vUv.y);
        float win = smoothstep(0.32, 0.0, length((vUv - vec2(0.22, 0.75)) * vec2(1.0, 1.6)));
        col += vec3(1.0, 0.98, 0.9) * win * 0.25;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}
