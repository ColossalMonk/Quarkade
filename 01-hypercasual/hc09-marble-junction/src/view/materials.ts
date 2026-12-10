// Marble Junction materials (DESIGN.md §2): the pegboard wall behind the run, wood for the track,
// and glossy marbles.

import * as THREE from "three";

const NOISE = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
`;

/** The playroom wall behind the run: a soft gradient with a pegboard of little holes and a vignette. */
export function createWallMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color("#f6e6c8") },
      uBottom: { value: new THREE.Color("#e9cfa4") },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec2 vW;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xy;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop, uBottom;
      varying vec2 vUv;
      varying vec2 vW;
      ${NOISE}
      void main() {
        vec3 col = mix(uBottom, uTop, smoothstep(0.1, 0.9, vUv.y));
        col *= 0.96 + 0.04 * noise(vW * 6.0);
        // Pegboard holes.
        vec2 g = fract(vW * 2.0) - 0.5;
        float hole = smoothstep(0.07, 0.05, length(g));
        col = mix(col, col * 0.72, hole * 0.6);
        // Vignette.
        vec2 q = vUv - 0.5;
        col *= 1.0 - 0.35 * dot(q, q);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** Wood for chutes, switches and cups: a standard material with a little variation per piece. */
export function woodMaterial(hex: string, shade = 1): THREE.MeshStandardMaterial {
  const c = new THREE.Color(hex).multiplyScalar(shade);
  return new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, metalness: 0.0 });
}

/** A glossy glass marble. Clear marbles are see-through; the pattern look comes from the shop. */
export function marbleMaterial(hex: string, look: number, clear: boolean): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(hex),
    roughness: look === 2 ? 0.35 : 0.08,
    metalness: look === 2 ? 0.1 : 0.0,
    clearcoat: 1,
    clearcoatRoughness: 0.05,
    sheen: look === 2 ? 1 : 0,
    transparent: clear,
    opacity: clear ? 0.55 : 1,
    emissive: new THREE.Color(hex).multiplyScalar(look === 3 ? 0.25 : 0.08),
  });
  return m;
}
