// Shaders (DESIGN.md §2): the counter (wood, marble, terrazzo or tiles under a soft window light),
// the cup and saucer (glazed ceramic, from above), and the coffee: tiger-striped crema with the foam
// on top, read from the milk model's texture (foam, coloured share, layer lines, the ghost card).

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

const VERT_WORLD = /* glsl */ `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** The counter: a big plane behind everything. */
export function createCounterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uLight: { value: new THREE.Color("#c8925a") },
      uDark: { value: new THREE.Color("#a4703e") },
      uSurface: { value: 0 },
      uTint: { value: new THREE.Color("#fff1d6") },
      uTintAmt: { value: 0.08 },
      uTime: { value: 0 },
      uRain: { value: 0 },
    },
    vertexShader: VERT_WORLD,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform vec3 uLight;
      uniform vec3 uDark;
      uniform int uSurface;
      uniform vec3 uTint;
      uniform float uTintAmt;
      uniform float uTime;
      uniform float uRain;
      varying vec3 vWorld;
      void main() {
        vec2 p = vWorld.xy;
        vec3 col;
        if (uSurface == 0) {
          // Wood planks running across, with grain.
          float plank = floor(p.y / 34.0);
          float g = fbm(vec2(p.x * 0.012 + plank * 7.3, p.y * 0.18));
          float grain = sin((p.x * 0.05 + g * 6.0 + plank * 3.1)) * 0.5 + 0.5;
          col = mix(uDark, uLight, 0.35 + 0.65 * smoothstep(0.2, 0.9, grain * 0.6 + g * 0.5));
          col *= 1.0 - 0.18 * smoothstep(0.44, 0.5, abs(fract(p.y / 34.0) - 0.5));
          col *= 0.94 + 0.12 * hash2(vec2(plank, 3.0));
        } else if (uSurface == 1) {
          // Marble: soft veins.
          float v = fbm(p * 0.012 + vec2(fbm(p * 0.02) * 2.0));
          float vein = smoothstep(0.03, 0.0, abs(v - 0.5)) * 0.6 + smoothstep(0.08, 0.0, abs(fbm(p * 0.03) - 0.52)) * 0.25;
          col = mix(uLight, uDark, vein);
        } else if (uSurface == 2) {
          // Terrazzo: chips on a pale ground.
          col = uLight;
          vec2 g = floor(p / 7.0);
          vec2 f = fract(p / 7.0) - 0.5;
          float h = hash2(g);
          vec3 chip = h < 0.33 ? vec3(0.88, 0.55, 0.42) : h < 0.66 ? vec3(0.42, 0.65, 0.56) : uDark;
          float rr = 0.12 + 0.2 * hash2(g + 5.0);
          col = mix(col, chip, smoothstep(rr, rr - 0.06, length(f + (vec2(hash2(g + 1.0), hash2(g + 2.0)) - 0.5) * 0.4)) * step(0.45, hash2(g + 9.0)));
        } else {
          // Tiles with grout.
          vec2 t = fract(p / 22.0);
          float grout = smoothstep(0.46, 0.49, max(abs(t.x - 0.5), abs(t.y - 0.5)));
          col = mix(uLight * (0.95 + 0.08 * hash2(floor(p / 22.0))), uDark * 0.9, grout);
        }
        // Window light from the upper left, and a soft vignette.
        float light = smoothstep(260.0, -40.0, length(p - vec2(-120.0, 160.0)));
        col *= 0.86 + 0.22 * light;
        col = mix(col, uTint, uTintAmt);
        if (uRain > 0.5) {
          // Rain shadows from the window running down the counter.
          vec2 q = vec2(p.x * 0.08, p.y * 0.012 + uTime * 0.6);
          col *= 1.0 - 0.06 * smoothstep(0.7, 0.95, vnoise(q * vec2(3.0, 1.0)));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Cup and saucer from above: the saucer, the cup's shadow, wall and rim, and the handle (right). */
export function createCupMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uR: { value: 50 },
      uGlaze: { value: new THREE.Color("#f6f1e8") },
      uInner: { value: new THREE.Color("#e6dccb") },
      uSaucer: { value: new THREE.Color("#ece5d8") },
      uBowl: { value: 0 },
      uSpill: { value: 0 },
    },
    vertexShader: VERT_WORLD,
    fragmentShader: /* glsl */ `
      uniform float uR;
      uniform vec3 uGlaze;
      uniform vec3 uInner;
      uniform vec3 uSaucer;
      uniform float uBowl;
      uniform float uSpill;
      varying vec3 vWorld;
      float sdBox(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
      void main() {
        vec2 p = vWorld.xy;
        float r = length(p);
        float wall = uR * (uBowl > 0.5 ? 1.08 : 1.14);
        float saucer = uR * (uBowl > 0.5 ? 1.25 : 1.5);
        vec4 col = vec4(0.0);
        // Saucer with a raised ring and a soft shadow on the counter.
        float sh = smoothstep(saucer + 9.0, saucer - 2.0, length(p - vec2(4.0, -5.0)));
        col = vec4(0.12, 0.07, 0.04, 0.28 * sh);
        if (r < saucer) {
          float t = r / saucer;
          vec3 s = uSaucer * (0.92 + 0.1 * smoothstep(0.7, 0.95, t) - 0.08 * smoothstep(0.95, 1.0, t));
          s *= 1.0 - 0.12 * smoothstep(0.8, 1.0, length((p - vec2(-saucer * 0.4, saucer * 0.4)) / saucer));
          col = vec4(s, 1.0);
        }
        // The cup's shadow on the saucer, then the handle loop and its shadow.
        float cs = smoothstep(wall + 6.0, wall - 1.0, length(p - vec2(3.0, -4.0)));
        col.rgb *= 1.0 - 0.25 * cs * step(r, saucer);
        vec2 hp = p - vec2(wall + uR * 0.18, 0.0);
        float handle = abs(sdBox(hp, vec2(uR * 0.2, uR * 0.12)) - uR * 0.03) - uR * 0.045;
        if (uBowl < 0.5) {
          float hs = abs(sdBox(hp - vec2(3.0, -4.0), vec2(uR * 0.2, uR * 0.12)) - uR * 0.03) - uR * 0.045;
          col.rgb *= 1.0 - 0.2 * smoothstep(2.0, -1.0, hs);
          if (handle < 0.0) col = vec4(uGlaze * (0.9 + 0.12 * smoothstep(0.0, -uR * 0.04, handle)), 1.0);
        }
        // The cup wall from above: glaze with a bright rim and a darker inner lip.
        if (r < wall) {
          float t = (r - uR) / (wall - uR);
          vec3 g = mix(uInner, uGlaze, smoothstep(0.0, 0.5, t));
          g *= 0.9 + 0.16 * smoothstep(0.2, 0.6, t) - 0.08 * smoothstep(0.8, 1.0, t);
          // Light from the upper left.
          g += 0.08 * smoothstep(0.0, 1.0, dot(normalize(p + 0.001), normalize(vec2(-1.0, 1.0)))) * smoothstep(0.0, 0.5, t);
          // A milk drip from a spill.
          col = vec4(g, 1.0);
        }
        gl_FragColor = col;
      }
    `,
  });
}

/** The coffee and its foam. The texture: R foam, G coloured share, B layer line, A the ghost card. */
export function createCoffeeMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uFoam: { value: null },
      uGrid: { value: 128 },
      uR: { value: 50 },
      uRim: { value: 0.05 },
      uRimGlow: { value: 0 },
      uMilk: { value: new THREE.Color("#a8cf6a") },
      uGhost: { value: 0 },
      uTime: { value: 0 },
      uSymbols: { value: 0 },
      uMilkKind: { value: 0 },
    },
    vertexShader: VERT_WORLD,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform sampler2D uFoam;
      uniform float uGrid;
      uniform float uR;
      uniform float uRim;
      uniform float uRimGlow;
      uniform vec3 uMilk;
      uniform float uGhost;
      uniform float uTime;
      uniform float uSymbols;
      uniform float uMilkKind;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * uGrid;
        float r = length(c);
        if (r > uR + 0.5) discard;
        float t = r / uR;
        // Crema: warm brown, lighter in the middle, tiger flecks, darker at the edge.
        float an = atan(c.y, c.x);
        float fl = fbm(vec2(an * 3.0, r * 0.12)) * 0.6 + fbm(c * 0.09) * 0.4;
        vec3 crema = mix(vec3(0.66, 0.41, 0.2), vec3(0.47, 0.26, 0.11), smoothstep(0.1, 0.95, t));
        crema = mix(crema, vec3(0.36, 0.19, 0.08), smoothstep(0.55, 0.8, fl) * 0.45);
        crema *= 0.94 + 0.1 * hash2(floor(c * 2.0));
        // Foam.
        vec4 f = texture2D(uFoam, vUv);
        float px = 1.0 / uGrid;
        float fr = texture2D(uFoam, vUv + vec2(px, 0.0)).r, fl2 = texture2D(uFoam, vUv - vec2(px, 0.0)).r;
        float fu = texture2D(uFoam, vUv + vec2(0.0, px)).r, fd = texture2D(uFoam, vUv - vec2(0.0, px)).r;
        vec2 grad = vec2(fr - fl2, fu - fd);
        float foam = smoothstep(0.38, 0.62, f.r);
        vec3 milk = mix(vec3(1.0, 0.985, 0.95), uMilk, smoothstep(0.25, 0.7, f.g));
        // Microfoam: fine bubbles and a glossy sheen toward the light (upper left).
        milk *= 0.965 + 0.035 * vnoise(c * 1.7);
        milk += 0.05 * clamp(dot(grad, vec2(-1.0, 1.0)) * 2.0, -1.0, 1.0);
        if (uSymbols > 0.5 && f.g > 0.4) {
          // Colour-blind help: matcha speckled, ube marbled, golden glossy.
          if (uMilkKind < 1.5) milk *= 0.88 + 0.12 * step(0.35, hash2(floor(c * 1.3)));
          else if (uMilkKind < 2.5) milk *= 0.9 + 0.1 * sin(c.x * 0.6 + fbm(c * 0.2) * 6.0);
          else milk += 0.08 * smoothstep(0.6, 1.0, vnoise(c * 0.5 + uTime * 0.2));
        }
        // Where foam meets crema: a soft creamy-brown halo.
        float edge = foam * (1.0 - foam) * 4.0;
        vec3 col = mix(crema, milk, foam);
        col = mix(col, vec3(0.82, 0.66, 0.47), edge * 0.35);
        // Layer lines (rosetta leaves, tulip stacks): thin crema lines inside the foam.
        col = mix(col, mix(crema, vec3(0.78, 0.6, 0.42), 0.35), f.b * foam * 0.85);
        // The rim band: a faint dashed ring (pouring past it spills), glowing when the jug's in it.
        float band = 1.0 - uRim;
        float ring = smoothstep(0.012, 0.0, abs(t - band)) * step(0.5, fract(an * 18.0 / 6.2832));
        col = mix(col, vec3(1.0, 0.95, 0.85), ring * 0.22);
        col = mix(col, vec3(1.0, 0.45, 0.3), uRimGlow * 0.35 * smoothstep(band - 0.01, band + 0.02, t));
        // Ghost guide: the card's outline, dashed and drifting.
        if (uGhost > 0.0) {
          float g = f.a;
          float gl = smoothstep(0.18, 0.0, abs(g - 0.5)) * step(0.45, fract(an * 10.0 + r * 0.15 - uTime * 0.8));
          col = mix(col, vec3(0.55, 0.85, 1.0), gl * uGhost * 0.8);
        }
        // Inner shadow from the cup wall.
        col *= 1.0 - 0.3 * smoothstep(0.88, 1.0, t);
        gl_FragColor = vec4(col, smoothstep(uR + 0.5, uR - 0.5, r));
      }
    `,
  });
}
