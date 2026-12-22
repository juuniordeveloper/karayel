// Yapıları malzemeye göre tek ağda birleştiren ve aynı anda çarpışma üreten yardımcı.
import * as THREE from 'three';
import { material } from './textures.js';
import { boxGeo, mergeGeometries } from './util.js';

const PLANKS = 6;

/** Ahşap damarını parçanın uzun kenarı boyunca döndürür; ince parça tek tahtadan kesilmiş görünür. */
function alignGrain(g, w, h, d) {
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  const plank = Math.floor(Math.random() * PLANKS) / PLANKS + 0.015;
  const shift = Math.random();
  dims.forEach(([a, b], f) => {
    const swap = a > b * 1.4;
    const thin = Math.min(a, b) < 0.45;
    if (!swap && !thin) return;
    for (let i = f * 4; i < f * 4 + 4; i++) {
      const u = i % 2, v = i % 4 < 2 ? 1 : 0;
      const across = swap ? v : u, along = swap ? u : v;
      const span = Math.min(a, b);
      uv.setXY(i, thin ? plank + across * Math.min(span * 0.4, 0.13) : across * span * 0.4 + plank, along * Math.max(a, b) * 0.4 + shift);
    }
  });
}

export class Builder {
  constructor(physics, { x, z, h, rot = 0 }) {
    this.physics = physics;
    this.origin = { x, z, h, rot };
    this.group = new THREE.Group();
    this.group.position.set(x, h, z);
    this.group.rotation.y = rot;
    this.group.updateMatrixWorld();
    this.buckets = new Map();
  }

  /** Yerel konumu dünya konumuna çevirir. */
  world(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.group.matrixWorld); }

  add(mat, geo) {
    if (!this.buckets.has(mat)) this.buckets.set(mat, []);
    this.buckets.get(mat).push(geo);
    return geo;
  }

  solid(x, z, hx, hz, y0 = -1, y1 = 4, rotY = 0) {
    const p = this.world(x, 0, z);
    return this.physics.box(p.x, p.z, hx, hz, this.origin.rot + rotY, this.origin.h + y0, this.origin.h + y1);
  }

  round(x, z, r, y0 = -1, y1 = 4) {
    const p = this.world(x, 0, z);
    return this.physics.circle(p.x, p.z, r, this.origin.h + y0, this.origin.h + y1);
  }

  platform(x, z, hx, hz, y, slope = 0, rotY = 0) {
    const p = this.world(x, 0, z);
    this.physics.platform(p.x, p.z, hx, hz, this.origin.rot + rotY, this.origin.h + y, slope);
  }

  box(mat, w, h, d, x, y, z, { solid = false, uv = 0.4, rotY = 0 } = {}) {
    const g = boxGeo(w, h, d, x, y, z, uv, 0);
    if (mat === 'wood') alignGrain(g, w, h, d);
    this.add(mat, g);
    if (rotY) {
      const g = this.buckets.get(mat).at(-1);
      g.translate(-x, -y, -z).rotateY(rotY).translate(x, y, z);
    }
    if (solid) this.solid(x, z, w / 2, d / 2, y - h / 2, y + h / 2, rotY);
  }

  cyl(mat, r0, r1, h, x, y, z, { seg = 14, solid = false, rx = 0, rz = 0, open = false } = {}) {
    const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1, open);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(r0 * 3)), uv.getY(i) * h * 0.4);
    if (rx) g.rotateX(rx);
    if (rz) g.rotateZ(rz);
    this.add(mat, g.translate(x, y, z));
    if (solid) this.round(x, z, Math.max(r0, r1), y - h / 2, y + h / 2);
  }

  /** İki nokta arasında kiriş. */
  beam(mat, a, b, thick) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
    const len = A.distanceTo(B);
    const g = boxGeo(thick, len, thick, 0, 0, 0, 0.4);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
    const m = A.add(B).multiplyScalar(0.5);
    this.add(mat, g.translate(m.x, m.y, m.z));
  }

  /**
   * Boşluklu duvar. axis 'x' ya da 'z' boyunca uzanır.
   * openings: [{ at, w, y0, y1 }] (duvar merkezine göre)
   */
  wall(mat, axis, length, height, thick, cx, cz, openings = []) {
    const put = (at, w, y0, y1, isSolid) => {
      if (w <= 0.01 || y1 - y0 <= 0.01) return;
      const y = (y0 + y1) / 2;
      const h = y1 - y0;
      if (axis === 'x') this.box(mat, w, h, thick, cx + at, y, cz, { solid: isSolid });
      else this.box(mat, thick, h, w, cx, y, cz + at, { solid: isSolid });
    };
    let cursor = -length / 2;
    for (const o of [...openings].sort((a, b) => a.at - b.at)) {
      const left = o.at - o.w / 2;
      put((cursor + left) / 2, left - cursor, 0, height, true);
      put(o.at, o.w, 0, o.y0, true);
      put(o.at, o.w, o.y1, height, true);
      cursor = o.at + o.w / 2;
    }
    put((cursor + length / 2) / 2, length / 2 - cursor, 0, height, true);
  }

  /** Beşik çatı: sırt z ekseni boyunca. */
  gable(mat, w, d, y, rise, overhang = 0.4, gaps = null) {
    const half = w / 2 + overhang;
    const slope = Math.atan2(rise, w / 2);
    const len = half / Math.cos(slope);
    for (const s of [-1, 1]) {
      const strips = gaps ?? [[-d / 2 - overhang, d / 2 + overhang]];
      for (const [z0, z1] of strips) {
        const g = boxGeo(len, 0.12, z1 - z0, 0, 0, 0, 0.35);
        g.rotateZ(-s * slope).translate((s * half) / 2, y + rise - (half / 2) * Math.tan(slope) + 0.06, (z0 + z1) / 2);
        this.add(mat, g);
      }
    }
  }

  /** Çatı üçgenini dolduran alın duvarı. */
  gableWall(mat, w, y, rise, z, thick = 0.2) {
    const s = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.4, uv.getY(i) * 0.4);
    this.add(mat, g.translate(0, y, z - thick / 2));
  }

  finish(scene, overrides = {}) {
    for (const [name, geos] of this.buckets) {
      const mesh = new THREE.Mesh(mergeGeometries(geos), overrides[name] ?? (typeof name === 'string' ? material(name) : name));
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    scene.add(this.group);
    return this;
  }
}
