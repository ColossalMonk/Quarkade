// Shaders (DESIGN.md §2): the chopping board and kitchen wall, the fruit (skin with its pattern and
// bruises, juicy flesh where peeled, a pale pith edge, the Guide Line), and the peel ribbon (skin on
// the outside, pith on the inside).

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

/** The board (wood) and the wall behind (tiles); one big plane each. */
export function createBoardMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uLight: { value: new THREE.Color("#d9a66b") }, uDark: { value: new THREE.Color("#b07c45") }, uTint: { value: new THREE.Color("#fff1d6") }, uTintAmt: { value: 0.08 } },
    vertexShader: "varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uTint; uniform float uTintAmt;
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz * 2.2;
        float g = fbm(vec2(p.x * 0.35, p.y * 2.2));
        float grain = sin(p.y * 7.0 + g * 5.0) * 0.5 + 0.5;
        vec3 col = mix(uDark, uLight, 0.35 + 0.65 * smoothstep(0.2, 0.9, grain * 0.6 + g * 0.5));
        // Knife marks.
        col *= 1.0 - 0.05 * smoothstep(0.97, 1.0, vnoise(vec2(p.x * 3.0, p.y * 0.5)));
        // Board edge and the soft light from the window.
        float edge = smoothstep(2.6, 2.4, length(vW.xz * vec2(0.85, 1.2)));
        col *= 0.75 + 0.25 * edge;
        col *= 0.9 + 0.15 * smoothstep(3.0, -1.0, vW.x - vW.z);
        gl_FragColor = vec4(mix(col, uTint, uTintAmt), 1.0);
      }
    `,
  });
}

export function createWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTop: { value: new THREE.Color("#f6efe2") }, uTile: { value: new THREE.Color("#e8f2ec") } },
    vertexShader: "varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uTile;
      varying vec3 vW;
      void main() {
        vec2 t = fract(vW.xy * vec2(1.4, 2.0));
        float grout = smoothstep(0.46, 0.49, max(abs(t.x - 0.5), abs(t.y - 0.5)));
        vec3 col = mix(uTile, uTile * 0.88, grout);
        col = mix(col, uTop, smoothstep(0.5, 3.5, vW.y));
        col *= 0.92 + 0.1 * smoothstep(-3.0, 2.0, -vW.x);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** The fruit. uPeel: R cut (0-1), G bruise. Patterns: 0 plain 1 speckle 2 dimple 3 stripe 4 scale 5 fuzz 6 net. */
export function createFruitMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uPeel: { value: null },
      uSkinA: { value: new THREE.Color("#d7263d") },
      uSkinB: { value: new THREE.Color("#ff8a5c") },
      uFlesh: { value: new THREE.Color("#fff4d6") },
      uPattern: { value: 1 },
      uGloss: { value: 0.8 },
      uGuide: { value: 0 },
      uBand: { value: 0.12 },
      uTime: { value: 0 },
      uGleam: { value: -1 },
      uSymbols: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        vUv = uv;
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      ${NOISE}
      uniform sampler2D uPeel;
      uniform vec3 uSkinA; uniform vec3 uSkinB; uniform vec3 uFlesh;
      uniform int uPattern; uniform float uGloss; uniform float uGuide; uniform float uBand; uniform float uTime; uniform float uGleam;
      uniform float uSymbols;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main() {
        float u = vUv.x, s = 1.0 - vUv.y;
        vec4 pm = texture2D(uPeel, vec2(u, s));
        float cut = smoothstep(0.3, 0.7, pm.r);
        vec2 q = vec2(u * 40.0, s * 20.0);
        // Skin.
        vec3 skin = mix(uSkinA, uSkinB, smoothstep(0.2, 0.9, fbm(vec2(u * 6.0, s * 3.0)) * 0.8 + (1.0 - s) * 0.25));
        float rough = 0.0;
        if (uPattern == 1) { vec2 cell = floor(q * 1.6); vec2 f = fract(q * 1.6) - 0.5; skin = mix(skin, uSkinB * 1.15, smoothstep(0.22, 0.12, length(f)) * step(0.75, hash2(cell)) * 0.7); }
        else if (uPattern == 2) { float d = vnoise(q * 3.0); skin *= 0.92 + 0.1 * d; rough = 0.4; }
        else if (uPattern == 3) skin = mix(skin, uSkinA * 0.55, smoothstep(0.35, 0.6, sin(u * 6.2832 * 14.0 + fbm(vec2(u * 30.0, s * 6.0)) * 3.0)) * 0.8);
        else if (uPattern == 4) { vec2 c = fract(q * vec2(0.8, 1.2)) - 0.5; skin = mix(skin, uSkinB, smoothstep(0.32, 0.2, length(c)) * 0.6); rough = 0.3; }
        else if (uPattern == 5) { skin *= 0.95 + 0.08 * vnoise(q * 6.0); rough = 0.9; }
        else if (uPattern == 6) { float n = abs(vnoise(q * 1.5) - 0.5); skin = mix(skin, uSkinB * 1.1, smoothstep(0.05, 0.0, n) * 0.8); rough = 0.6; }
        // Bruises (from 25): brown soft spots.
        skin = mix(skin, vec3(0.42, 0.27, 0.15), pm.g * 0.75 * (0.8 + 0.2 * vnoise(q * 4.0)));
        if (uSymbols > 0.5 && pm.g > 0.5) skin = mix(skin, vec3(0.2, 0.1, 0.05), step(0.5, fract((u + s) * 60.0)) * 0.5);
        // Flesh: juicy and pale, with the pith edge where the peel stops.
        vec3 flesh = uFlesh * (0.97 + 0.04 * vnoise(q * 2.0));
        if (uPattern == 2) {
          // Citrus: pale pith over the segments, with fine segment lines.
          flesh = mix(uFlesh, vec3(1.0, 0.96, 0.88), 0.55);
          flesh *= 1.0 - 0.12 * smoothstep(0.92, 1.0, abs(sin(u * 3.14159 * 11.0)));
        }
        float edge = cut * (1.0 - cut) * 4.0;
        vec3 col = mix(skin, flesh, cut);
        col = mix(col, vec3(1.0, 0.97, 0.9), edge * 0.6);
        // Light.
        vec3 L = normalize(vec3(-0.5, 0.8, 0.6));
        float dif = max(dot(vN, L), 0.0) * 0.55 + 0.55;
        vec3 H = normalize(L + vV);
        float spec = pow(max(dot(vN, H), 0.0), mix(18.0, 60.0, uGloss)) * mix(uGloss * (1.0 - rough), 0.5, cut);
        float rim = pow(1.0 - max(dot(vN, vV), 0.0), 3.0) * 0.25;
        col = col * dif + spec * 0.6 + rim * mix(skin, flesh, cut);
        // Wet flesh glistens.
        col += cut * pow(max(dot(vN, H), 0.0), 40.0) * 0.25;
        // Guide Line: the ideal spiral (a band a turn, going down as the blade's side turns away).
        if (uGuide > 0.0 && cut < 0.5) {
          float k = fract((s - uBand * 0.5) / uBand + u);
          col = mix(col, vec3(1.0), smoothstep(0.04, 0.0, min(k, 1.0 - k)) * 0.7 * uGuide);
        }
        // The gleam when the fruit's done.
        if (uGleam > -1.0) col += vec3(1.0) * smoothstep(0.12, 0.0, abs(s - uGleam)) * 0.35;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** The peel ribbon: skin outside (front face), pith inside; reddens with strain (vertex attribute). */
export function createRibbonMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uSkinA: { value: new THREE.Color("#d7263d") }, uSkinB: { value: new THREE.Color("#ff8a5c") }, uPith: { value: new THREE.Color("#fff4d6") } },
    vertexShader: /* glsl */ `
      attribute float strain; attribute float along;
      varying float vStrain; varying float vAlong; varying vec3 vN; varying vec2 vUv;
      void main() { vStrain = strain; vAlong = along; vUv = uv; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSkinA; uniform vec3 uSkinB; uniform vec3 uPith;
      varying float vStrain; varying float vAlong; varying vec3 vN; varying vec2 vUv;
      void main() {
        vec3 skin = mix(uSkinA, uSkinB, 0.3 + 0.3 * sin(vAlong * 3.0));
        vec3 col = gl_FrontFacing ? skin : uPith;
        float edge = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        col = mix(uPith, col, 0.4 + 0.6 * edge);
        col = mix(col, vec3(0.95, 0.2, 0.15), smoothstep(0.55, 1.0, vStrain) * 0.6);
        vec3 L = normalize(vec3(-0.5, 0.8, 0.6));
        col *= 0.6 + 0.45 * abs(dot(normalize(vN), L));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}
