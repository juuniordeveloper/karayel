// Ağaçlar, kayalar, eğreltiler. Hepsi örneklenmiş (instanced) çizilir.
import * as THREE from 'three';
import { POI } from './layout.js';
import { U } from './shared.js';
import { material, tex } from './textures.js';
import { TAU, makeRng, mergeGeometries, noise2 } from './util.js';

function tube(a, b, r0, r1, seg = 6) {
  const d = b.clone().sub(a);
  const len = d.length() + r0 * 0.7;
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, true);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.5);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** Çıplak, bükük ölü ağaç. */
function deadTree(seed) {
  const rng = makeRng(seed);
  const parts = [];
  const grow = (p, dir, r, len, depth) => {
    let a = p.clone();
    const d = dir.clone();
    const segs = depth === 0 ? 6 : 3;
    for (let i = 0; i < segs; i++) {
      d.add(new THREE.Vector3((rng() - 0.5) * 0.5, depth ? 0.06 : 0.1, (rng() - 0.5) * 0.5)).normalize();
      const b = a.clone().addScaledVector(d, len / segs);
      const r1 = r * (1 - ((i + 1) / segs) * 0.62), r0 = r * (1 - (i / segs) * 0.62);
      parts.push(tube(a, b, r0, r1, depth === 0 ? 8 : depth === 1 ? 5 : 3));
      if (depth < 3 && (depth > 0 || i > 1)) {
        const n = depth === 0 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const ang = rng() * TAU;
          const side = new THREE.Vector3(Math.cos(ang), 0.35 + rng() * 0.5, Math.sin(ang)).addScaledVector(d, 0.4).normalize();
          grow(b, side, r1 * 0.55, len * (0.4 + rng() * 0.2), depth + 1);
        }
      }
      a = b;
    }
  };
  grow(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(0, 1, 0), 0.27, 6.5, 0);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + rng(); parts.push(tube(new THREE.Vector3(0, 0.45, 0), new THREE.Vector3(Math.cos(a) * 0.8, -0.35, Math.sin(a) * 0.8), 0.17, 0.05, 5)); }
  return { trunk: mergeGeometries(parts) };
}

function pine(seed) {
  const rng = makeRng(seed);
  const H = 9;
  const trunk = [];
  let a = new THREE.Vector3(0, -0.4, 0);
  for (let i = 0; i < 5; i++) {
    const b = new THREE.Vector3((rng() - 0.5) * 0.22, ((i + 1) / 5) * H, (rng() - 0.5) * 0.22);
    trunk.push(tube(a, b, 0.24 * (1 - i / 5.4), 0.24 * (1 - (i + 1) / 5.4), 7));
    a = b;
  }
  const cards = [];
  const WHORLS = 15;
  for (let i = 0; i < WHORLS; i++) {
    const t = i / (WHORLS - 1);
    const y = 2.7 + t * (H - 2.7);
    const len = (2.35 * (1 - t) ** 0.85 + 0.35) * (0.75 + rng() * 0.45);
    const n = 6 - Math.floor(t * 2);
    for (let k = 0; k < n; k++) {
      if (t < 0.35 && rng() < 0.28) continue;
      const g = new THREE.PlaneGeometry(len * 0.95, len, 1, 2).translate(0, len / 2, 0);
      const p = g.attributes.position;
      for (let v = 0; v < p.count; v++) p.setZ(v, ((p.getY(v) / len) ** 2) * len * 0.3);
      g.rotateX(Math.PI / 2 - 0.12 + t * 0.3 + (rng() - 0.5) * 0.25);
      g.rotateY((k / n) * TAU + i * 1.7 + rng() * 0.4).translate(0, y, 0);
      // Normaller dışa-yukarı: dolgun aydınlanma
      const nr = g.attributes.normal;
      for (let v = 0; v < p.count; v++) { const q = new THREE.Vector3(p.getX(v), 1.0, p.getZ(v)).normalize(); nr.setXYZ(v, q.x, q.y, q.z); }
      cards.push(g);
    }
  }
  return { trunk: mergeGeometries(trunk), leaves: mergeGeometries(cards) };
}

function boulder(seed) {
  const g = new THREE.IcosahedronGeometry(1, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(p, i);
    const n = noise2(v.x * 1.4 + seed * 5, v.y * 1.4 + v.z * 1.9) * 0.55 + noise2(v.x * 4 + seed, v.z * 4 + v.y * 3) * 0.16;
    // Yassı yüzler
    const q = v.clone().multiplyScalar(0.68 + n);
    const f = 0.42;
    q.set(Math.round(q.x / f) * f * 0.45 + q.x * 0.55, (Math.round(q.y / f) * f * 0.45 + q.y * 0.55) * 0.75, Math.round(q.z / f) * f * 0.45 + q.z * 0.55);
    p.setXYZ(i, q.x, q.y, q.z);
  }
  g.computeVertexNormals();
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.5 + p.getY(i) * 0.3, p.getZ(i) * 0.5 + p.getY(i) * 0.5);
  return g;
}

function fern() {
  const cards = [];
  for (let k = 0; k < 7; k++) {
    const g = new THREE.PlaneGeometry(0.42, 1, 1, 3).translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let v = 0; v < p.count; v++) { const t = p.getY(v); p.setXYZ(v, p.getX(v), t * 0.75 - t * t * 0.35, t * 0.75); }
    g.rotateY((k / 7) * TAU + k).translate(0, -0.02, 0);
    const nr = g.attributes.normal;
    for (let v = 0; v < p.count; v++) nr.setXYZ(v, p.getX(v) * 0.6, 1, p.getZ(v) * 0.6);
    cards.push(g);
  }
  return mergeGeometries(cards);
}

/** Rüzgârla sallanan malzeme sürümü. */
function swaying(mat, amount) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime;
    s.uniforms.uWind = U.uWind;
    s.uniforms.uSnow = U.uSnow;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; varying float vUpN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vUpN = normalize(objectNormal).y;
        #ifdef USE_INSTANCING
        float ph = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.17;
        float sway = (sin(uTime * 1.3 + ph) * 0.6 + sin(uTime * 2.9 + ph * 2.0 + position.x) * 0.25 + 0.5) * uWind * ${amount.toFixed(4)} * position.y * position.y;
        transformed.x += sway; transformed.z += sway * 0.5;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow; varying float vUpN;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.61, 0.7), uSnow * smoothstep(0.35, 0.8, vUpN) * 0.6);');
  };
  return mat;
}

/** Her bitki ağının gölge haritasında da aynı şekilde sallanması ihmal edildi (fark edilmez). */
function scatter(scene, geometry, mat, transforms, { cast = true } = {}) {
  // Kırpma işe yarasın diye adayı bölgelere ayır.
  const regions = new Map();
  for (const t of transforms) {
    const k = `${Math.floor((t.x + 200) / 60)},${Math.floor((t.z + 200) / 60)}`;
    if (!regions.has(k)) regions.set(k, []);
    regions.get(k).push(t);
  }
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (const list of regions.values()) {
    const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y, t.z);
      dummy.rotation.set(t.rx ?? 0, t.ry, t.rz ?? 0);
      dummy.scale.set(t.s, t.sy ?? t.s, t.s);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      const v = 0.75 + (t.tint ?? 0.5) * 0.5;
      mesh.setColorAt(i, color.setRGB(v, v, v));
    });
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }
}

const farFromPOI = (x, z, k = 1) => Object.values(POI).every((p) => Math.hypot(x - p.x, z - p.z) > p.r * k);

export function plantIsland(scene, terrain, physics, quality) {
  const rng = makeRng(2024);
  const place = (tries, test, make) => {
    const out = [];
    for (let i = 0; i < tries; i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * 112;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = terrain.at(x, z);
      if (test(x, z, y)) out.push(make(x, z, y));
    }
    return out;
  };
  const taken = [];
  const free = (x, z, d) => taken.every((t) => Math.hypot(t[0] - x, t[1] - z) > d);

  const treeAt = (density) => place(density, (x, z, y) => {
    const forest = noise2(x * 0.028 + 11, z * 0.028 + 4);
    const ok = y > 3.4 && terrain.slope(x, z) < 0.7 && terrain.pathAt(x, z) < 0.02 && farFromPOI(x, z, 1.05) && rng() < (forest - 0.3) * 2.6 && free(x, z, 2.5)
      && Math.hypot(x - POI.lighthouse.x, z - POI.lighthouse.z) > 21;
    if (ok) taken.push([x, z]);
    return ok;
  }, (x, z, y) => ({ x, y, z, ry: rng() * TAU, rx: (rng() - 0.5) * 0.12, rz: (rng() - 0.5) * 0.12, s: 0.75 + rng() * 0.6, tint: rng() }));

  const trees = treeAt(3600);
  const barkMat = material('bark');
  const leafMat = swaying(new THREE.MeshStandardMaterial({ map: tex.pineBranch, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.8 }), 0.004);
  const kinds = [pine(3), pine(8), deadTree(5), deadTree(21), deadTree(34)];
  const groups = kinds.map(() => []);
  for (const t of trees) {
    const pineZone = noise2(t.x * 0.02 + 40, t.z * 0.02) > 0.42;
    const k = pineZone ? (rng() < 0.85 ? Math.floor(rng() * 2) : 2) : 2 + Math.floor(rng() * 3);
    groups[k].push(t);
    physics.circle(t.x, t.z, 0.27 * t.s, t.y - 1, t.y + 6);
  }
  kinds.forEach((k, i) => {
    scatter(scene, k.trunk, barkMat, groups[i]);
    if (k.leaves) scatter(scene, k.leaves, leafMat, groups[i]);
  });

  const rockTest = (minY, maxY, chance) => (x, z, y) => y > minY && y < maxY && terrain.pathAt(x, z) < 0.05 && farFromPOI(x, z, 0.95) && rng() < chance;
  const makeRock = (s0, s1) => (x, z, y) => {
    const s = s0 + rng() ** 2.5 * (s1 - s0);
    if (s > 0.55) physics.circle(x, z, s * 0.85, y - 2, y + s);
    return { x, y: y - s * 0.2, z, s, ry: rng() * TAU, rx: rng() * 0.6, rz: rng() * 0.6, tint: rng() };
  };
  const rocks = [...place(900, rockTest(-1.2, 2.2, 0.42), makeRock(0.2, 2.1)), ...place(700, rockTest(2.2, 30, 0.3), makeRock(0.18, 1.5))];
  const rockMat = material('rock');
  [boulder(1), boulder(6), boulder(13)].forEach((g, i) => scatter(scene, g, rockMat, rocks.filter((_, k) => k % 3 === i)));

  const ferns = place(quality.ferns, (x, z, y) => y > 3 && terrain.slope(x, z) < 0.6 && terrain.pathAt(x, z) < 0.2 && farFromPOI(x, z, 0.8) && noise2(x * 0.09, z * 0.09 + 8) > 0.52,
    (x, z, y) => ({ x, y, z, s: 0.5 + rng() * 0.8, ry: rng() * TAU, tint: rng() }));
  const fernMat = swaying(new THREE.MeshStandardMaterial({ map: tex.pineBranch, alphaTest: 0.35, side: THREE.DoubleSide, color: 0xb9b08a, roughness: 0.85 }), 0.03);
  scatter(scene, fern(), fernMat, ferns, { cast: false });
  return { trees: trees.length, rocks: rocks.length, ferns: ferns.length };
}
