// Gökyüzü kubbesi: ay, yıldızlar, akan bulutlar, şimşek.
import * as THREE from 'three';
import { U } from './shared.js';

export function createSky() {
  const uniforms = {
    ...U,
    uLow: { value: new THREE.Color() },
    uHigh: { value: new THREE.Color() },
    uMoonDir: { value: new THREE.Vector3(0.4, 0.5, -0.7).normalize() },
    uMoonColor: { value: new THREE.Color(0.9, 0.95, 1) },
    uCloud: { value: 0.5 },
    uStars: { value: 1 },
    uDawn: { value: 0 },
    uFlashDir: { value: new THREE.Vector3(1, 0.3, 0) },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `varying vec3 vD; void main() { vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vD;
      uniform sampler2D uNoise; uniform float uTime, uCloud, uStars, uFlash, uWind, uDawn;
      uniform vec3 uLow, uHigh, uMoonDir, uMoonColor, uFlashDir;
      float hash(vec3 p) { p = fract(p * 0.3183 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float clouds(vec2 uv) {
        float t = uTime * 0.0016 * (0.6 + uWind);
        float a = texture2D(uNoise, uv * 0.35 + t).r * 0.55 + texture2D(uNoise, uv * 0.9 + vec2(t * 1.8, t)).r * 0.3 + texture2D(uNoise, uv * 2.6 + t * 2.6).g * 0.15;
        return a;
      }
      void main() {
        vec3 d = normalize(vD);
        float up = max(d.y, 0.0);
        vec3 col = mix(uLow, uHigh, pow(up, 0.42));
        float md = dot(d, uMoonDir);
        // Yıldızlar
        vec3 sp = d * 190.0; vec3 cell = floor(sp);
        float h = hash(cell);
        float star = step(0.9945, h) * smoothstep(0.32, 0.0, length(fract(sp) - 0.5));
        float twinkle = 0.6 + 0.4 * sin(uTime * 2.5 + h * 9000.0);
        col += star * twinkle * uStars * vec3(0.8, 0.88, 1.0) * 1.1 * smoothstep(0.02, 0.3, up);
        // Ay
        vec3 mr = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), mu = cross(mr, uMoonDir);
        vec2 muv = vec2(dot(d, mr), dot(d, mu)) / 0.036;
        float ml = length(muv);
        float disc = smoothstep(1.0, 0.94, ml) * step(0.0, md);
        float crater = texture2D(uNoise, muv * 0.1 + 0.4).r;
        float limb = sqrt(max(1.0 - ml * ml, 0.0));
        col = mix(col, uMoonColor * (1.2 + limb) * smoothstep(0.2, 0.75, crater + 0.12), disc);
        float halo = pow(max(md, 0.0), 900.0) * 0.5 + pow(max(md, 0.0), 60.0) * 0.09 + pow(max(md, 0.0), 8.0) * 0.03;
        // Bulutlar
        vec2 uv = d.xz / (up + 0.16);
        float c = clouds(uv * 0.42);
        float cov = smoothstep(1.0 - uCloud - 0.22, 1.0 - uCloud + 0.22, c + 0.08) * smoothstep(-0.02, 0.12, d.y);
        float lit = clouds(uv * 0.42 + uMoonDir.xz * 0.06);
        float edge = clamp((c - lit) * 4.0 + 0.45, 0.0, 1.0);
        vec3 cloudCol = mix(uLow * 0.55, uLow * 1.35, edge) + uMoonColor * (pow(max(md, 0.0), 12.0) * 0.28 + 0.012) * (1.2 - cov * 0.8);
        float fd = max(dot(d, normalize(uFlashDir)), 0.0);
        cloudCol += uFlash * vec3(0.6, 0.68, 0.95) * (0.15 + pow(fd, 5.0) * 2.6) * (0.35 + c);
        col = mix(col, cloudCol, cov * 0.94);
        col += uMoonColor * halo * (1.0 - cov * 0.45);
        // Şafak
        float east = pow(max(dot(d, normalize(vec3(0.9, 0.05, 0.35))), 0.0), 3.0);
        col += uDawn * (vec3(0.85, 0.36, 0.17) * east * exp(-up * 5.0) + vec3(0.16, 0.2, 0.27) * exp(-up * 2.0)) * (1.0 - cov * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(500, 40, 24), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
