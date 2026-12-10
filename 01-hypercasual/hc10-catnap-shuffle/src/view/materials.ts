// Catnap Shuffle shaders (DESIGN.md §2): the wallpaper behind the room, the wooden floor with its rug
// and skirting, and the sleeping cats (one quad each, drawn with signed distances).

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

/** Behind the room: a warm gradient with a soft polka-dot wallpaper. */
export function createWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color("#fbe9d4") },
      uBottom: { value: new THREE.Color("#f2cfa8") },
      uTime: { value: 0 },
    },
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uBottom;
      uniform float uTime;
      varying vec2 vUv;
      varying vec2 vW;
      void main() {
        vec3 col = mix(uBottom, uTop, smoothstep(0.0, 1.0, vUv.y));
        vec2 g = vW * 1.4;
        vec2 cell = floor(g);
        vec2 f = fract(g + vec2(mod(cell.y, 2.0) * 0.5, 0.0)) - 0.5;
        float dot1 = smoothstep(0.11, 0.08, length(f));
        col = mix(col, col * 1.06 + 0.03, dot1 * 0.6);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/** The floor: wooden planks, a rug under the grid (one soft square per tile), and skirting at the edge. */
export function createFloorMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uGrid: { value: new THREE.Vector2(6, 6) },
      uMargin: { value: 0.75 },
      uFloor: { value: new THREE.Color("#c48a58") },
      uRug: { value: new THREE.Color("#d8645a") },
      uRug2: { value: new THREE.Color("#f2c46a") },
      uWall: { value: new THREE.Color("#8a5a3a") },
    },
    vertexShader: WORLD_VERT,
    fragmentShader: /* glsl */ `
      uniform vec2 uGrid;
      uniform float uMargin;
      uniform vec3 uFloor, uRug, uRug2, uWall;
      varying vec2 vW;
      ${NOISE}
      void main() {
        // Grid coordinates: x right, y down, tiles 1 unit.
        vec2 p = vec2(vW.x, -vW.y);
        // Planks run left to right, staggered.
        float row = floor(p.y * 2.2);
        float px = p.x * 0.7 + hash(vec2(row, 1.0)) * 3.0;
        float seam = smoothstep(0.035, 0.0, abs(fract(p.y * 2.2) - 0.0)) + smoothstep(0.02, 0.0, abs(fract(px) - 0.0)) * 0.8;
        float grain = noise(vec2(p.x * 1.2, p.y * 22.0 + row * 7.0)) * 0.5 + noise(vec2(p.x * 6.0, p.y * 40.0)) * 0.2;
        vec3 col = uFloor * (0.86 + 0.18 * grain + 0.06 * (hash(vec2(row, floor(px))) - 0.5));
        col *= 1.0 - seam * 0.28;
        // The rug under the grid, with a fringe border.
        vec2 q = p;
        float inRug = step(-0.18, q.x) * step(q.x, uGrid.x + 0.18) * step(-0.18, q.y) * step(q.y, uGrid.y + 0.18);
        if (inRug > 0.5) {
          vec3 rug = uRug;
          float border = step(q.x, 0.0) + step(uGrid.x, q.x) + step(q.y, 0.0) + step(uGrid.y, q.y);
          vec2 t = fract(q) - 0.5;
          vec2 cell = floor(q);
          // Each tile: a soft square with a little diamond.
          float sq = max(abs(t.x), abs(t.y));
          float dia = abs(t.x) + abs(t.y);
          rug = mix(rug, rug * 0.88, smoothstep(0.44, 0.5, sq));
          rug = mix(rug, uRug2, smoothstep(0.17, 0.14, dia) * 0.75);
          rug = mix(rug, uRug2, smoothstep(0.03, 0.0, abs(dia - 0.3)) * 0.35);
          rug *= 0.97 + 0.06 * noise(q * 18.0);
          if (border > 0.5) {
            float stripes = step(0.5, fract((q.x + q.y) * 4.0));
            rug = mix(uRug2, uRug2 * 0.82, stripes);
          }
          col = rug;
        }
        // Rug shadow on the floor.
        float d = max(max(-0.18 - q.x, q.x - uGrid.x - 0.18), max(-0.18 - q.y, q.y - uGrid.y - 0.18));
        if (inRug < 0.5) col *= 1.0 - 0.22 * smoothstep(0.12, 0.0, d);
        // Skirting round the edge.
        float edge = min(min(p.x + uMargin, uGrid.x + uMargin - p.x), min(p.y + uMargin, uGrid.y + uMargin - p.y));
        if (edge < 0.26) {
          col = uWall * (0.9 + 0.2 * smoothstep(0.0, 0.26, edge));
          col += 0.12 * smoothstep(0.03, 0.0, abs(edge - 0.2));
        } else col *= 1.0 - 0.25 * smoothstep(0.42, 0.26, edge);
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}

/**
 * A sleeping cat, drawn in its own frame: x runs along its length (head at +x), y across. The quad is
 * the cat's footprint (len × wide tiles).
 */
export function createCatMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uSize: { value: new THREE.Vector2(3, 1) },
      uCoat: { value: new THREE.Color("#f0954a") },
      uMark: { value: new THREE.Color("#c4622a") },
      uBelly: { value: new THREE.Color("#ffe2c0") },
      uPattern: { value: 1 },
      uSeed: { value: 0 },
      uTime: { value: 0 },
      /** 0 deep asleep … 1 awake (eyes open, ears up). */
      uAwake: { value: 0 },
      /** Breathing amount (slower and deeper when deeply asleep). */
      uBreath: { value: 1 },
      uSel: { value: 0 },
      uGlow: { value: 0 },
      uAlpha: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uSize;
      uniform vec3 uCoat, uMark, uBelly;
      uniform float uPattern, uSeed, uTime, uAwake, uBreath, uSel, uGlow, uAlpha;
      varying vec2 vUv;
      ${NOISE}
      float sdBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + r;
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }
      float sdSeg(vec2 p, vec2 a, vec2 b) {
        vec2 pa = p - a, ba = b - a;
        float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
        return length(pa - ba * h);
      }
      float sdTri(vec2 p, vec2 a, vec2 b, vec2 c) {
        vec2 e0 = b - a, e1 = c - b, e2 = a - c;
        vec2 v0 = p - a, v1 = p - b, v2 = p - c;
        vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
        vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
        vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
        float s = sign(e0.x * e2.y - e0.y * e2.x);
        vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
        return -sqrt(d.x) * sign(d.y);
      }
      float smin(float a, float b, float k) {
        float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
        return mix(b, a, h) - k * h * (1.0 - h);
      }
      void main() {
        vec2 p = vUv * uSize;
        float L = uSize.x, W = uSize.y;
        float cy = W * 0.5;
        float breath = 1.0 + 0.025 * uBreath * sin(uTime * (1.6 + uSeed * 0.3) + uSeed * 6.0);
        float hr = (0.37 + 0.16 * (W - 1.0)) * (1.0 + 0.06 * uAwake);
        vec2 hc = vec2(L - hr - 0.1, cy);
        // Body: a long soft loaf.
        vec2 bc = vec2((L - 0.2) * 0.5, cy);
        float bw = (W * 0.5 - 0.07) * breath;
        float body = sdBox(p - bc, vec2(L * 0.5 - 0.2, bw), min(bw, 0.44));
        float head = length(p - hc) - hr;
        // Ears point forward-out from the head.
        float earLift = mix(0.0, 0.08, uAwake);
        vec2 ef = vec2(1.0, 0.0);
        float ears = 1e3;
        for (int k = 0; k < 2; k++) {
          float sgn = k == 0 ? 1.0 : -1.0;
          float twitch = 0.04 * uBreath * max(0.0, sin(uTime * 2.3 + uSeed * 4.0 + float(k) * 1.7) - 0.92) * 10.0;
          vec2 dir = normalize(vec2(0.62 + earLift, sgn * (0.78 - twitch)));
          vec2 base = hc + dir * hr * 0.72;
          vec2 tip = hc + dir * (hr + 0.2 + earLift);
          vec2 side = vec2(-dir.y, dir.x) * 0.13;
          ears = min(ears, sdTri(p, base + side, base - side, tip));
        }
        // Tail curls round the back and along one side.
        vec2 t0 = vec2(0.2, cy + 0.02);
        vec2 t1 = vec2(0.28, cy - bw * 0.85);
        vec2 t2 = vec2(L * 0.55, cy - bw * 1.02);
        float tail = min(sdSeg(p, t0, t1), sdSeg(p, t1, t2)) - 0.075;
        float cat = smin(body, head, 0.12);
        cat = min(cat, ears);
        cat = min(cat, tail);
        // Paws tucked under the chin.
        vec2 pw1 = vec2(hc.x - hr * 0.55, cy + hr * 0.62);
        vec2 pw2 = vec2(hc.x - hr * 0.55, cy - hr * 0.62);
        float paws = min(length(p - pw1), length(p - pw2)) - 0.1;
        cat = min(cat, paws);

        float aa = fwidth(cat) * 1.2;
        // Shadow under the cat.
        float sh = smin(sdBox(p - bc - vec2(0.04, -0.06), vec2(L * 0.5 - 0.2, bw), min(bw, 0.44)), length(p - hc - vec2(0.04, -0.06)) - hr, 0.12);
        float shadowA = 0.28 * smoothstep(0.1, -0.06, sh);
        // Selection and hint glow.
        float glowA = (uSel * 0.75 + uGlow * (0.55 + 0.45 * sin(uTime * 7.0))) * smoothstep(0.16, 0.0, cat) * step(0.0, cat);
        float inside = smoothstep(aa, -aa, cat);

        // Coat with pattern.
        vec3 col = uCoat;
        float m = 0.0;
        if (uPattern < 0.5) {
          m = 0.15 * noise(p * 3.0 + uSeed);
        } else if (uPattern < 1.5) {
          // Stripes across the body.
          float s = sin(p.x * 7.5 + noise(p * 2.0 + uSeed) * 1.6 + abs(p.y - cy) * 2.2);
          m = 0.8 * smoothstep(0.62, 0.88, s) * smoothstep(0.0, -0.12, body);
          m = max(m, 0.7 * smoothstep(0.7, 0.9, sin((p.x - hc.x) * 30.0)) * step(head, 0.0) * step(p.x, hc.x - hr * 0.2) * step(abs(p.y - cy), hr * 0.35));
        } else if (uPattern < 2.5) {
          // Patches.
          m = smoothstep(0.52, 0.6, noise(p * 1.7 + uSeed * 13.0));
        } else if (uPattern < 3.5) {
          // Points: dark face, ears, paws and tail.
          m = smoothstep(-hr * 0.1, hr * 0.5, p.x - hc.x) * step(head, 0.02);
          m = max(m, step(ears, 0.0));
          m = max(m, step(tail, 0.0));
          m = max(m, step(paws, 0.0));
          m = max(m, 0.15 * noise(p * 3.0));
        } else if (uPattern < 4.5) {
          m = 0.0;
        } else if (uPattern < 5.5) {
          // Spots.
          vec2 g = p * 3.2 + uSeed;
          vec2 c = floor(g);
          vec2 f = fract(g) - 0.5 - (vec2(hash(c), hash(c + 3.3)) - 0.5) * 0.4;
          m = smoothstep(0.22, 0.14, length(f)) * step(0.3, hash(c + 9.1));
        } else {
          // Sparkle (Legends): a soft shimmer and tiny stars.
          m = 0.25 + 0.25 * sin(p.x * 3.0 + uTime * 1.5);
        }
        col = mix(col, uMark, clamp(m, 0.0, 1.0));
        // Belly and paws (and the tuxedo's white chest).
        float bellyM = step(paws, 0.0);
        if (uPattern > 3.5 && uPattern < 4.5) {
          bellyM = max(bellyM, smoothstep(0.015, -0.015, length((p - vec2(hc.x - hr * 0.95, cy)) * vec2(1.3, 1.6)) - 0.26) * step(0.0, head));
          bellyM = max(bellyM, step(head, 0.0) * smoothstep(0.0, 0.03, p.x - hc.x - hr * 0.45) * step(abs(p.y - cy), hr * 0.4));
          bellyM = max(bellyM, step(tail, 0.0) * step(p.x, 0.3));
        }
        col = mix(col, uBelly, bellyM);
        // Soft shading: darker at the rim, a highlight on top.
        float rim = smoothstep(-0.18, 0.0, cat);
        col *= 1.0 - 0.22 * rim;
        col += 0.08 * smoothstep(-0.3, -0.1, -abs(p.y - cy - bw * 0.25));
        // Inner ears.
        float innerEar = 1e3;
        for (int k = 0; k < 2; k++) {
          float sgn = k == 0 ? 1.0 : -1.0;
          vec2 dir = normalize(vec2(0.62 + earLift, sgn * 0.78));
          vec2 base = hc + dir * hr * 0.8;
          vec2 tip = hc + dir * (hr + 0.12 + earLift);
          vec2 side = vec2(-dir.y, dir.x) * 0.07;
          innerEar = min(innerEar, sdTri(p, base + side, base - side, tip));
        }
        col = mix(col, vec3(0.96, 0.62, 0.66), smoothstep(0.01, -0.01, innerEar) * 0.8);
        // Face: closed eyes (little arcs) or open eyes when awake, and a pink nose.
        vec3 ink = vec3(0.16, 0.11, 0.1);
        if (dot(uCoat, vec3(0.33)) < 0.25) ink = vec3(0.85, 0.8, 0.75);
        for (int k = 0; k < 2; k++) {
          float sgn = k == 0 ? 1.0 : -1.0;
          vec2 ec = hc + vec2(hr * 0.22, sgn * hr * 0.42);
          vec2 q = p - ec;
          float arc = abs(length(q + vec2(0.07, 0.0)) - 0.09) - 0.018;
          arc = max(arc, -q.x - 0.02);
          float open = length(q * vec2(1.0, 0.8)) - 0.065;
          float e = mix(arc, open, smoothstep(0.4, 0.8, uAwake));
          col = mix(col, ink, smoothstep(0.012, -0.004, e));
          if (uAwake > 0.6) col = mix(col, vec3(1.0), smoothstep(0.02, 0.0, length(q - vec2(0.02, 0.02)) - 0.018) * step(open, 0.0));
        }
        vec2 nq = p - (hc + vec2(hr * 0.78, 0.0));
        col = mix(col, vec3(0.95, 0.55, 0.6), smoothstep(0.012, -0.004, length(nq * vec2(1.4, 1.0)) - 0.045));
        // Legends twinkle.
        if (uPattern > 5.5) {
          vec2 g = p * 4.0;
          vec2 c = floor(g);
          float tw = 0.5 + 0.5 * sin(uTime * 3.0 + hash(c) * 20.0);
          col += uMark * smoothstep(0.12, 0.0, length(fract(g) - 0.5)) * step(0.7, hash(c + 1.7)) * tw;
        }
        vec3 glowCol = vec3(1.0, 0.95, 0.6);
        vec4 outc = vec4(0.0);
        outc = mix(outc, vec4(0.15, 0.08, 0.04, 1.0) * shadowA, step(0.0, cat));
        outc.a = max(outc.a, glowA);
        outc.rgb = mix(outc.rgb, glowCol, glowA);
        outc = mix(outc, vec4(col, 1.0), inside);
        gl_FragColor = vec4(outc.rgb, outc.a * uAlpha);
        #include <colorspace_fragment>
      }`,
  });
}
