// Zararsız canlılar: yaklaşınca havalanan kargalar ve lambaya üşüşen pervaneler.
import * as THREE from 'three';
import { U } from './shared.js';
import { TAU, makeRng } from './util.js';

const FLOCKS = ['memorial', 'stones', 'wellBack', 'chapelBack', 'shedOut'];
const CROWS = 7;
const STARTLE = 8.5;
const FLIGHT = 14;
const MOTHS = 60;

/** Gövde ile iki kanat; aWing: kanat ucu 1, gövde 0. */
function crowGeometry() {
  const tris = [
    // gövde: burun, sırt, kuyruk
    [[0, 0.1, 0.2], [0.05, 0.13, 0], [-0.05, 0.13, 0]], [[0, 0.03, 0.05], [0.05, 0.13, 0], [0, 0.1, 0.2]], [[0, 0.03, 0.05], [0, 0.1, 0.2], [-0.05, 0.13, 0]],
    [[0.05, 0.13, 0], [0.04, 0.08, -0.26], [-0.04, 0.08, -0.26]], [[0.05, 0.13, 0], [-0.04, 0.08, -0.26], [-0.05, 0.13, 0]], [[0, 0.03, 0.05], [0.04, 0.08, -0.26], [0.05, 0.13, 0]], [[0, 0.03, 0.05], [-0.05, 0.13, 0], [-0.04, 0.08, -0.26]],
  ];
  const wing = (s) => [[[s * 0.04, 0.12, 0.08], [s * 0.26, 0.13, 0.07], [s * 0.04, 0.12, -0.1]], [[s * 0.26, 0.13, 0.07], [s * 0.24, 0.13, -0.12], [s * 0.04, 0.12, -0.1]], [[s * 0.26, 0.13, 0.07], [s * 0.5, 0.13, -0.06], [s * 0.24, 0.13, -0.12]]];
  const all = [...tris, ...wing(1), ...wing(-1)];
  const pos = all.flat(2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aWing', new THREE.Float32BufferAttribute(all.flatMap((t, i) => t.map((v) => (i < tris.length ? 0 : Math.sign(v[0]) * Math.max(0, Math.abs(v[0]) - 0.04)))), 1));
  g.computeVertexNormals();
  return g;
}

/** Kuşun bütün hareketi vertex shader'da: aStart kalkış anı, aDir uçuş yönü. */
function crowMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x16181f, roughness: 0.35, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWing; attribute vec4 aDir; attribute float aStart; uniform float uTime;')
      .replace('#include <begin_vertex>', `
        float age = max(0.0, uTime - aStart - aDir.w * 0.5);
        float fly = smoothstep(0.0, 0.35, age);
        float flap = sin(uTime * (15.0 + aDir.w * 5.0) + aDir.w * 40.0);
        vec3 transformed = position;
        float w = abs(aWing);
        transformed.x -= sign(aWing) * w * (1.0 - fly) * 0.86;
        transformed.y += w * mix(-0.12, flap * 1.1, fly);
        transformed.z -= w * (1.0 - fly) * 0.35;
        transformed.y -= (1.0 - fly) * max(0.0, sin(uTime * 2.0 + aDir.w * 30.0) - 0.75) * 0.18 * step(0.02, transformed.z);`)
      .replace('#include <project_vertex>', `
        vec4 crowPos = instanceMatrix * vec4(transformed, 1.0);
        crowPos.xyz += aDir.xyz * age * (2.5 + min(age, 3.0) * 2.0) + vec3(sin(age * 2.0 + aDir.w * 9.0), 0.0, cos(age * 1.7 + aDir.w * 7.0)) * min(age, 2.0) * 0.6;
        vec4 mvPosition = modelViewMatrix * crowPos;
        gl_Position = projectionMatrix * mvPosition;`);
  };
  return m;
}

export class Fauna {
  constructor(scene, spots, physics, lampPos) {
    const rng = makeRng(91);
    const geo = crowGeometry(), mat = crowMaterial();
    this.flocks = FLOCKS.map((name) => {
      const c = spots[name];
      const g = geo.clone();
      const dir = new THREE.InstancedBufferAttribute(new Float32Array(CROWS * 4), 4);
      const start = new THREE.InstancedBufferAttribute(new Float32Array(CROWS).fill(1e9), 1);
      g.setAttribute('aDir', dir); g.setAttribute('aStart', start);
      const mesh = new THREE.InstancedMesh(g, mat, CROWS);
      const d = new THREE.Object3D();
      for (let i = 0; i < CROWS; i++) {
        const a = rng() * TAU, r = 1.4 + rng() * 3;
        const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        d.position.set(x, physics.ground(x, z, c.y + 2.2), z);
        d.rotation.y = rng() * TAU;
        d.scale.setScalar(1.25 + rng() * 0.4);
        d.updateMatrix();
        mesh.setMatrixAt(i, d.matrix);
      }
      mesh.frustumCulled = false;
      scene.add(mesh);
      return { mesh, dir, start, pos: new THREE.Vector3(c.x, c.y, c.z), left: 0 };
    });
    this.addMoths(scene, lampPos);
  }

  addMoths(scene, lamp) {
    const seed = new Float32Array(MOTHS * 3).map(() => Math.random());
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(seed, 3));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uLamp: { value: lamp }, uPower: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `uniform float uTime; uniform vec3 uLamp; varying float vB;
        void main() { float t = uTime * (0.8 + position.y) + position.x * 60.0; float r = 1.5 + position.z * 1.3 + sin(t * 2.3) * 0.35;
          vec3 p = uLamp + vec3(cos(t) * r, sin(t * 1.7 + position.z * 9.0) * 0.9, sin(t * 1.1) * r);
          vB = 0.55 + 0.45 * sin(uTime * 40.0 * (0.6 + position.y)); vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; gl_PointSize = clamp(34.0 / -v.z, 1.0, 9.0); }`,
      fragmentShader: `uniform float uPower; varying float vB; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0, 0.78, 0.46) * vB * uPower * smoothstep(0.5, 0.1, d), 1.0); }`,
    });
    this.moths = new THREE.Points(g, m);
    this.moths.frustumCulled = false;
    scene.add(this.moths);
  }

  /** Her gece başında sürüler geri konar. */
  reset() { for (const f of this.flocks) { f.start.array.fill(1e9); f.start.needsUpdate = true; f.left = 0; f.mesh.visible = true; } }

  setVisible(on) { this.moths.visible = on; this.flocks.forEach((f) => { f.mesh.visible = on; }); }

  update(t, eye, lampPower, onStartle) {
    this.moths.material.uniforms.uPower.value = lampPower;
    for (const f of this.flocks) {
      if (f.left) { if (t - f.left > FLIGHT) f.mesh.visible = false; continue; }
      if (eye.distanceTo(f.pos) > STARTLE) continue;
      f.left = t;
      const away = Math.atan2(f.pos.z - eye.z, f.pos.x - eye.x);
      for (let i = 0; i < CROWS; i++) {
        const a = away + (Math.random() - 0.5) * 1.8;
        f.dir.setXYZW(i, Math.cos(a) * 0.8, 0.5 + Math.random() * 0.3, Math.sin(a) * 0.8, Math.random());
        f.start.setX(i, t);
      }
      f.dir.needsUpdate = f.start.needsUpdate = true;
      onStartle(f.pos);
    }
  }
}
