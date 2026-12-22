// Gerstner dalgalı okyanus; kıyıda köpürür, feneri ve şimşeği yansıtır.
import * as THREE from 'three';
import { GRID, WORLD } from './layout.js';
import { U } from './shared.js';

const WAVES = [
  [1, 0.35, 0.055, 41], [0.7, -0.7, 0.06, 23], [0.2, 1, 0.07, 13], [-0.4, 0.9, 0.07, 7.7], [0.95, 0.1, 0.06, 4.9],
];
const waveGLSL = WAVES.map(([x, z, s, l]) => {
  const n = Math.hypot(x, z);
  return `gerstner(p, vec2(${(x / n).toFixed(3)}, ${(z / n).toFixed(3)}), ${s.toFixed(3)} * uSwell, ${l.toFixed(1)}, disp, tx, tz);`;
}).join('\n');

export function createOcean() {
  const geo = new THREE.PlaneGeometry(2, 2, 200, 200).rotateX(-Math.PI / 2);
  // Merkez sık, ufuk seyrek.
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const m = Math.max(Math.abs(x), Math.abs(z));
    const k = (150 * m + 1350 * m ** 5) / Math.max(m, 1e-4);
    pos.setXY(i, x * k, 0);
    pos.setZ(i, z * k);
  }
  const uniforms = {
    ...U,
    uSwell: { value: 1 },
    uCenter: { value: new THREE.Vector2() },
    uLevel: { value: 0 },
    uDeep: { value: new THREE.Color(0.004, 0.012, 0.018) },
    uSkyLow: { value: new THREE.Color(0.05, 0.07, 0.09) },
    uSkyHigh: { value: new THREE.Color(0.01, 0.015, 0.025) },
    uMoonDir: { value: new THREE.Vector3(0, 1, 0) },
    uMoonColor: { value: new THREE.Color(0.5, 0.6, 0.8) },
    uBeamPos: { value: new THREE.Vector3() },
    uBeamDir: { value: new THREE.Vector3(1, 0, 0) },
    uBeamPower: { value: 0 },
    uTorchPos: { value: new THREE.Vector3() },
    uTorchDir: { value: new THREE.Vector3() },
    uTorchPower: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime, uSwell, uLevel; uniform vec2 uCenter; uniform sampler2D uHeight;
      varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vDepth;
      void gerstner(vec2 p, vec2 d, float s, float l, inout vec3 o, inout vec3 tx, inout vec3 tz) {
        float k = 6.28318 / l, c = sqrt(9.8 / k), a = s / k;
        float f = k * (dot(d, p) - c * uTime * 0.8), S = sin(f), C = cos(f);
        o += vec3(d.x * a * C, a * S, d.y * a * C);
        tx += vec3(-d.x * d.x * s * S, d.x * s * C, -d.x * d.y * s * S);
        tz += vec3(-d.x * d.y * s * S, d.y * s * C, -d.y * d.y * s * S);
      }
      void main() {
        vec2 p = position.xz + uCenter;
        vec2 huv = (p / ${WORLD.toFixed(1)} + 0.5) * ${(GRID / (GRID + 1)).toFixed(6)} + ${(0.5 / (GRID + 1)).toFixed(6)};
        float ground = (abs(p.x) < ${(WORLD / 2 - 1).toFixed(1)} && abs(p.y) < ${(WORLD / 2 - 1).toFixed(1)}) ? texture2D(uHeight, huv).r : -9.0;
        vec3 disp = vec3(0.0), tx = vec3(1.0, 0.0, 0.0), tz = vec3(0.0, 0.0, 1.0);
        ${waveGLSL}
        float shallow = smoothstep(0.0, 7.0, -ground) * 0.85 + 0.15;
        disp *= shallow;
        vCrest = disp.y;
        vDepth = -ground + disp.y;
        vN = normalize(mix(vec3(0.0, 1.0, 0.0), normalize(cross(tz, tx)), shallow));
        vW = vec3(p.x, uLevel, p.y) + disp;
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`,
    fragmentShader: `
      uniform float uTime, uWind, uFlash, uBeamPower, uTorchPower, uSwell;
      uniform sampler2D uNoise;
      uniform vec3 uDeep, uSkyLow, uSkyHigh, uMoonDir, uMoonColor, uBeamPos, uBeamDir, uTorchPos, uTorchDir;
      varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vDepth;
      vec2 slope(vec2 p) {
        vec2 e = vec2(1.0 / 256.0, 0.0);
        float a = texture2D(uNoise, p).r;
        return vec2(a - texture2D(uNoise, p + e.xy).r, a - texture2D(uNoise, p + e.yx).r);
      }
      float ggx(vec3 n, vec3 h, float r) { float a = r * r; float d = max(dot(n, h), 0.0); d = d * d * (a * a - 1.0) + 1.0; return a * a / (3.1416 * d * d); }
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float dist = distance(cameraPosition, vW);
        float t = uTime * 0.012;
        vec2 s = slope(vW.xz * 0.021 + vec2(t, t * 0.6)) * 2.4 + slope(vW.xz * 0.063 - vec2(t * 1.7, -t)) * 1.8 + slope(vW.xz * 0.21 + vec2(-t, t) * 3.0) * 1.1;
        s *= (0.7 + uWind * 0.5) / (1.0 + dist * 0.008);
        vec3 N = normalize(vN + vec3(s.x, 0.0, s.y) * 1.5);
        float rough = 0.12 + min(dist * 0.0009, 0.22);
        float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 R = reflect(-V, N); R.y = abs(R.y);
        float cloud = texture2D(uNoise, R.xz / (R.y + 0.35) * 0.09 + uTime * 0.002).r;
        vec3 sky = mix(uSkyLow, uSkyHigh, pow(R.y, 0.45)) * (0.55 + cloud * 0.9);
        sky += uFlash * vec3(0.55, 0.62, 0.8) * (0.3 + cloud);
        vec3 scatter = uDeep + vec3(0.004, 0.02, 0.019) * smoothstep(-0.6, 1.4, vCrest) * (1.0 + uFlash * 8.0);
        vec3 col = mix(scatter, sky, fres);
        col += uMoonColor * ggx(N, normalize(uMoonDir + V), rough + 0.08) * 0.22 * max(uMoonDir.y, 0.0);
        // Fener huzmesi
        vec3 L = uBeamPos - vW; float bl = length(L); L /= bl;
        float cone = smoothstep(0.955, 0.992, dot(-L, uBeamDir)) * uBeamPower;
        vec3 beamC = vec3(1.0, 0.82, 0.55) * cone;
        col += beamC * (ggx(N, normalize(L + V), rough + 0.12) * 0.5 + 0.045 * max(dot(N, L), 0.0));
        vec3 T = uTorchPos - vW; float tl = length(T); T /= tl;
        float tc = smoothstep(0.86, 0.97, dot(-T, uTorchDir)) * uTorchPower / (1.0 + tl * tl * 0.02);
        col += vec3(1.0, 0.9, 0.75) * tc * (ggx(N, normalize(T + V), 0.3) * 0.25 + 0.03);
        // Köpük
        float f1 = texture2D(uNoise, vW.xz * 0.09 + vec2(t * 2.0, 0.0)).b;
        float f2 = texture2D(uNoise, vW.xz * 0.31 - vec2(0.0, t * 3.0)).g;
        float surf = sin(vDepth * 2.4 - uTime * 1.1 + f1 * 5.0) * 0.5 + 0.5;
        float lace = smoothstep(0.62, 0.9, f1) * 0.6 + smoothstep(0.5, 0.72, f2) * 0.55;
        float shore = smoothstep(1.5, 0.1, vDepth) * smoothstep(0.35, 1.0, surf * 0.6 + lace * 0.75) + smoothstep(0.16, 0.02, vDepth) * (0.35 + lace * 0.5);
        float caps = smoothstep(0.55, 1.5, vCrest * (0.55 + uSwell * 0.25)) * smoothstep(0.5, 0.75, f1 * f2 * 2.1);
        float foam = clamp(shore + caps * 0.8, 0.0, 1.0);
        vec3 foamLight = uSkyLow * 1.15 + uMoonColor * 0.12 * max(uMoonDir.y, 0.0) + uFlash * 0.6 + beamC * 0.35 + vec3(1.0, 0.9, 0.75) * tc * 0.3;
        col = mix(col, foamLight * 0.75, foam * 0.85);
        float alpha = smoothstep(-0.05, 0.6, vDepth);
        gl_FragColor = vec4(col, max(alpha, foam * smoothstep(-0.05, 0.1, vDepth)));
      }`,
    transparent: true,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
