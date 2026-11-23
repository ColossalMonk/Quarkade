// Harbor Hustle shaders (DESIGN.md §2): water (from Koi Out), ferries, piers and passengers.

import * as THREE from "three";

export const MAX_RIPPLES = 10;

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
`;

/** Water inside the pond rectangle, stones and grass on the bank, reeds where exits are closed. */
export function createWaterMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSize: { value: new THREE.Vector2(5, 7) },
      uTime: { value: 0 },
      uDeep: { value: new THREE.Color("#1f5f6b") },
      uShallow: { value: new THREE.Color("#4fa3a5") },
      uStone: { value: new THREE.Color("#9a9488") },
      uGrass: { value: new THREE.Color("#6f9a4a") },
      uReeds: { value: null as THREE.DataTexture | null },
      uRipples: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector3(0, 0, -99)) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xy;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uSize;
      uniform float uTime;
      uniform vec3 uDeep, uShallow, uStone, uGrass;
      uniform sampler2D uReeds;
      uniform vec3 uRipples[${MAX_RIPPLES}];
      varying vec2 vW;
      ${NOISE}
      void main() {
        // Pond space: x right, y down, in cells.
        vec2 p = vec2(vW.x, -vW.y);
        vec2 inside = step(vec2(0.0), p) * step(p, uSize);
        float inPond = inside.x * inside.y;
        float edge = min(min(p.x, p.y), min(uSize.x - p.x, uSize.y - p.y));
        vec3 col;
        if (inPond > 0.5) {
          float depth = smoothstep(0.0, 2.2, edge);
          col = mix(uShallow, uDeep, depth);
          // Caustics: two drifting noise layers, bright where they meet.
          float c1 = noise(p * 1.7 + vec2(uTime * 0.18, uTime * 0.11));
          float c2 = noise(p * 2.3 - vec2(uTime * 0.13, -uTime * 0.16));
          float caust = pow(1.0 - abs(c1 - c2), 6.0);
          col += caust * 0.16;
          // Dappled light from the trees above.
          col *= 0.92 + 0.12 * noise(p * 0.6 + uTime * 0.03);
          // A faint cell grid on the pond floor.
          vec2 g = abs(fract(p) - 0.5);
          col *= 1.0 - 0.05 * smoothstep(0.47, 0.5, max(g.x, g.y));
          // Ripples.
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec3 r = uRipples[i];
            float age = uTime - r.z;
            if (age < 0.0 || age > 1.6) continue;
            float d = length(p - r.xy);
            float ring = smoothstep(0.07, 0.0, abs(d - age * 1.4)) * (1.0 - age / 1.6);
            col += ring * 0.22;
          }
          // Soft shade along the bank.
          col *= 0.75 + 0.25 * smoothstep(0.0, 0.35, edge);
        } else {
          // Bank: rounded stones near the water, grass beyond.
          float away = -min(min(p.x, p.y), min(uSize.x - p.x, uSize.y - p.y));
          vec2 sp = p * 2.2;
          vec2 id = floor(sp);
          vec2 f = fract(sp) - 0.5;
          float r = 0.36 + 0.1 * hash(id);
          float stone = smoothstep(r, r - 0.07, length(f + (vec2(hash(id + 3.1), hash(id + 7.7)) - 0.5) * 0.2));
          vec3 st = uStone * (0.8 + 0.35 * hash(id + 1.3)) * (0.85 + 0.15 * noise(p * 9.0));
          vec3 grass = uGrass * (0.85 + 0.25 * noise(p * 4.0));
          col = mix(grass * 0.85, st, stone * smoothstep(0.75, 0.45, away));
          col = mix(col, grass, smoothstep(0.55, 0.85, away));
          // Reeds on closed stretches of the bank.
          vec2 cell = floor(p) + 1.0;
          float reed = texture2D(uReeds, (cell + 0.5) / (uSize + 2.0)).r;
          if (reed > 0.5 && away < 0.8) {
            // Reed tufts close to the water: thin blades, fading out away from the edge.
            float blade = smoothstep(0.12, 0.0, abs(fract(p.x * 7.0 + noise(p * 4.0) * 0.8 + p.y * 2.0) - 0.5) - 0.32);
            float fade = smoothstep(0.8, 0.2, away);
            col = mix(col, uGrass * vec3(0.7, 0.95, 0.6) * (0.75 + 0.5 * noise(p * 14.0)), blade * fade * 0.9);
          }
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** A ferry seen from above, bow up: hull, cabin, funnel, and seat dots that fill as people board. */
export function createFerryMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uColor: { value: new THREE.Color("#e0352b") },
      uSeats: { value: 3 },
      uFilled: { value: 0 },
      uMys: { value: 0 },
      uGlow: { value: 0 },
      uAlpha: { value: 1 },
      uLen: { value: 1 },
      uPaint: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uSeats, uFilled, uMys, uGlow, uAlpha, uLen, uPaint;
      varying vec2 vUv;
      ${NOISE}
      float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
      void main() {
        // Hull: local units, x across (-0.5..0.5), y along (0 stern .. uLen bow).
        vec2 p = vec2((vUv.x - 0.5), vUv.y * uLen);
        float bowStart = uLen - 0.32;
        float halfW = 0.36;
        if (p.y > bowStart) halfW *= sqrt(max(0.0, 1.0 - pow((p.y - bowStart) / 0.32, 2.0)));
        float hull = halfW - abs(p.x);
        if (hull < 0.0 || p.y < 0.04) discard;
        vec3 col = uColor;
        // Gunwale and deck.
        float rim = smoothstep(0.0, 0.05, hull);
        col = mix(col * 0.55, col, rim);
        // The deck is the ferry colour (a touch lighter), with faint planks.
        vec3 deck = mix(uColor, vec3(1.0), 0.18) * (0.94 + 0.06 * step(0.5, fract(p.x * 14.0)));
        // Paints (shop): 1 stripes, 2 dots, 3 varnished wood; the ferry keeps its colour in every paint.
        if (uPaint > 0.5 && uPaint < 1.5) deck = mix(deck, vec3(1.0), 0.5 * step(0.5, fract(p.y * 4.5)));
        if (uPaint > 1.5 && uPaint < 2.5) deck = mix(deck, vec3(1.0), 0.6 * (1.0 - smoothstep(0.2, 0.26, length(fract(p * 3.6 + vec2(0.5, 0.0)) - 0.5))));
        if (uPaint > 2.5) {
          float plank = fract(p.x * 9.0 + 0.5);
          float grain = noise(vec2(p.x * 9.0, p.y * 3.0) + floor(p.x * 9.0 + 0.5) * 3.7);
          deck = uColor * (0.72 + 0.3 * grain) * (1.0 - 0.35 * smoothstep(0.88, 1.0, plank)) + vec3(0.07, 0.04, 0.0);
        }
        if (hull > 0.07 && p.y > 0.12 && p.y < uLen - 0.1) col = deck;
        // Cabin with windows near the stern; funnel behind it.
        float cab = box(p - vec2(0.0, 0.34), vec2(0.22, 0.17), 0.05);
        if (cab < 0.0) {
          col = vec3(0.98);
          vec2 w = fract(vec2(p.x * 9.0 + 0.5, (p.y - 0.2) * 6.0));
          if (abs(p.x) < 0.17 && w.x > 0.25 && w.x < 0.75 && abs(p.y - 0.34) < 0.1) col = vec3(0.45, 0.68, 0.85);
        }
        float fun = length(p - vec2(0.0, 0.62)) - 0.075;
        if (fun < 0.0) col = mix(uColor * 0.7, vec3(0.12), step(0.0, -fun - 0.03));
        // Seats on the fore deck: 3 (one row) or 6 (two rows); filled ones show a passenger.
        float rows = uSeats > 3.5 ? 2.0 : 1.0;
        float y0 = 0.82;
        for (int i = 0; i < 6; i++) {
          if (float(i) >= uSeats) break;
          float row = floor(float(i) / 3.0);
          float colI = mod(float(i), 3.0);
          vec2 sp = vec2((colI - 1.0) * 0.19, y0 + row * 0.26);
          float dd = length(p - sp);
          if (dd < 0.075) col = float(i) < uFilled ? (dd < 0.04 ? vec3(0.95, 0.8, 0.65) : uColor * 0.6) : mix(uColor, vec3(0.0), 0.35);
        }
        // Tarpaulin over mystery ferries.
        if (uMys > 0.5 && hull > 0.03) {
          vec3 tarp = mix(vec3(0.32, 0.42, 0.55), vec3(0.42, 0.52, 0.65), step(0.5, fract((p.x + p.y) * 5.0)));
          col = tarp * (0.9 + 0.1 * noise(p * 20.0));
        }
        col = mix(col, vec3(1.0, 0.95, 0.6), uGlow * 0.45 * (1.0 - rim * 0.5));
        gl_FragColor = vec4(col, uAlpha);
      }`,
  });
}

/** Wooden pier boardwalk between lanes. */
export function createPierMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uWood: { value: new THREE.Color("#a77b4f") } },
    vertexShader: /* glsl */ `
      varying vec2 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xy;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uWood;
      varying vec2 vW;
      ${NOISE}
      void main() {
        float plank = fract(vW.y * 3.2);
        vec3 col = uWood * (0.85 + 0.2 * noise(vec2(vW.x * 3.0, floor(vW.y * 3.2) * 7.1)));
        col *= 1.0 - 0.35 * smoothstep(0.9, 1.0, plank);
        col *= 0.95 + 0.05 * sin(vW.x * 60.0 + noise(vW * 8.0) * 4.0);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}
