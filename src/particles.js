// Kül, kor, su sıçraması ve buhar için tek çizim çağrılık parçacık havuzu.
import * as THREE from 'three';

const MAX = 900;
const KINDS = {
  ember: { color: [5, 1.7, 0.35], size: 0.035, life: 1.6, rise: 1.5, spread: 0.7, gravity: -0.4 },
  ash: { color: [0.1, 0.11, 0.12], size: 0.16, life: 2.6, rise: 0.7, spread: 0.45, gravity: -0.1 },
  water: { color: [0.2, 0.27, 0.3], size: 0.045, life: 0.8, rise: 2.6, spread: 1.3, gravity: 8 },
};

export class Particles {
  constructor(scene) {
    this.items = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.cursor = 0;
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 4);
    this.size = new Float32Array(MAX);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uHeightPx: { value: 800 } },
      vertexShader: `attribute vec4 aColor; attribute float aSize; uniform float uHeightPx; varying vec4 vC;
        void main() { vC = aColor; vec4 v = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = min(aSize * projectionMatrix[1][1] * uHeightPx * 0.5 / max(-v.z, 0.1), 160.0); }`,
      fragmentShader: `varying vec4 vC; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.1, d); gl_FragColor = vec4(vC.rgb * a * vC.a, a * vC.a * step(vC.r, 1.0) * 0.6); }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);
  }

  emit(kind, x, y, z, count, box = 0.3, tall = 0.5) {
    const k = KINDS[kind];
    for (let i = 0; i < count; i++) {
      const p = this.items[this.cursor];
      this.cursor = (this.cursor + 1) % MAX;
      const r = () => Math.random() - 0.5;
      Object.assign(p, { k, max: k.life * (0.6 + Math.random() * 0.8), x: x + r() * box * 2, y: y + r() * tall * 2, z: z + r() * box * 2, vx: r() * k.spread * 2, vy: k.rise * (0.4 + Math.random()), vz: r() * k.spread * 2, s: 0.6 + Math.random() * 0.9 });
      p.life = p.max;
    }
  }

  update(dt, wind, heightPx) {
    this.points.material.uniforms.uHeightPx.value = heightPx;
    this.items.forEach((p, i) => {
      if (p.life <= 0) { this.size[i] = 0; this.col[i * 4 + 3] = 0; return; }
      p.life -= dt;
      p.vy -= p.k.gravity * dt;
      if (p.k.gravity <= 0) { p.vx += wind * 0.9 * dt; p.vz += wind * 0.4 * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const t = Math.max(0, p.life / p.max);
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.col.set([...p.k.color, Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 8)], i * 4);
      this.size[i] = p.k.size * p.s * (p.k === KINDS.ash ? 2 - t : 1);
    });
    for (const a of Object.values(this.points.geometry.attributes)) a.needsUpdate = true;
  }
}
