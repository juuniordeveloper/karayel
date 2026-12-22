// Fener kulesi: içi gezilebilir sarmal merdiven, lamba odası ve dönen huzme.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { POI } from './layout.js';
import { material, tex } from './textures.js';
import { TAU, angleDiff, boxGeo, clamp, damp } from './util.js';

const INNER = 3.0;
const OUTER0 = 4.3;
const OUTER1 = 3.5;
const TOP = 20;
const TURNS = 5;
const PITCH = TOP / TURNS;
const STEPS = 18;
const DOOR = -0.42;
const DOOR_HALF = 0.62;
const GLASS = 3.35;
const GALLERY = 4.75;
const GLASS_DOOR = 0.9;
export const BEAM_TILT = 0.25;
export const BEAM_HALF = 0.19;

const polar = (r, a, y) => [Math.cos(a) * r, y, Math.sin(a) * r];

export class Lighthouse {
  constructor(scene, physics) {
    this.physics = physics;
    this.b = new Builder(physics, POI.lighthouse);
    this.fuel = 0;
    this.lit = false;
    this.power = 0;
    this.angle = 0;
    this.speed = 0.42;
    this.build();
    this.b.finish(scene);
    this.makeLamp(scene);
    this.lampPos = this.b.world(0, TOP + 1.55, 0);
    this.direction = new THREE.Vector3(1, 0, 0);
    this.switchPos = this.b.world(0.95, TOP + 1.0, 0.75);
    this.doorPos = this.b.world(...polar(OUTER0 + 1.2, DOOR, 0));
    physics.extraGround.push((x, z, y, best) => this.ground(x, z, y, best));
  }

  build() {
    const { b } = this;
    const ring = (r0, r1, y0, y1, start, len, inside, mat) => {
      const g = new THREE.CylinderGeometry(r1, r0, y1 - y0, Math.max(6, Math.round(48 * len / TAU)), 1, true, start, len);
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 1.6, uv.getY(i) * (y1 - y0) * 0.25 + y0 * 0.25);
      if (inside) { g.index.array.reverse(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
      b.add(mat, g.translate(0, (y0 + y1) / 2, 0));
    };
    // Cylinder açısı sin/cos sırası: theta_cyl = PI/2 - açı.
    const dh = 2.5;
    const start = Math.PI / 2 - DOOR + DOOR_HALF / 1.4;
    const len = TAU - (DOOR_HALF / 1.4) * 2;
    const rAt = (y) => OUTER0 + (OUTER1 - OUTER0) * (y / TOP);
    ring(OUTER0, rAt(dh), 0, dh, start, len, false, 'plaster');
    ring(rAt(dh), OUTER1, dh, TOP, 0, TAU, false, 'plaster');
    ring(INNER, INNER, 0, dh, start, len, true, 'stone');
    ring(INNER, INNER, dh, TOP, 0, TAU, true, 'stone');
    const red = new THREE.MeshStandardMaterial({ map: tex.plaster.map, normalMap: tex.plaster.normalMap, color: 0x8e2a22, roughness: 0.75 });
    for (const [y0, y1] of [[5.5, 9], [13.5, 17]]) ring(rAt(y0) + 0.02, rAt(y1) + 0.02, y0, y1, 0, TAU, false, red);
    // Kapı kasası
    for (const s of [-1, 1]) {
      const a = DOOR + s * (DOOR_HALF / 1.4);
      const g = boxGeo(1.5, dh, 0.16, 0, 0, 0).rotateY(-a);
      b.add('wood', g.translate(...polar(3.65, a, dh / 2)));
    }
    const lintel = boxGeo(1.6, 0.18, 3.5, 0, 0, 0).rotateY(-DOOR);
    b.add('wood', lintel.translate(...polar(3.65, DOOR, dh + 0.05)));
    const door = boxGeo(1.25, 2.35, 0.09, 0.62, 0, 0).rotateY(-DOOR + 0.35);
    b.add('wood', door.translate(...polar(OUTER0 - 0.1, DOOR + 0.46, 1.2)));
    // Merdiven
    b.cyl('stone', 0.42, 0.42, TOP, 0, TOP / 2, 0, { seg: 16 });
    const total = TURNS * STEPS;
    for (let i = 0; i < total; i++) {
      const a = ((i + 0.5) / STEPS) * TAU;
      const y = ((i + 1) / STEPS) * PITCH;
      const g = boxGeo(2.7, 0.13, 1.0, 0, 0, 0, 0.5);
      // İçe doğru daralan basamak
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * (p.getX(k) < 0 ? 0.18 : 1.05));
      b.add('stone', g.rotateY(-a).translate(...polar(1.7, a, y - 0.07)));
      if (i % 2 === 0) b.cyl('metal', 0.018, 0.018, 0.95, ...polar(0.72, a, y + 0.47), { seg: 5 });
    }
    // Merdiven altı kapatan sandıklar
    const wa = (3.35 / PITCH / TAU) * PITCH * 0 + 3.15;
    b.add('wood', boxGeo(2.4, 1.9, 0.5, 0, 0, 0).rotateY(-wa).translate(...polar(1.75, wa, 0.95)));
    b.solid(polar(1.75, wa, 0)[0], polar(1.75, wa, 0)[2], 1.3, 0.3, 0, 1.55, -wa);
    b.cyl('metal', 0.29, 0.29, 0.88, ...polar(2.4, 5.0, 0.44), { solid: true });
    b.cyl('metal', 0.29, 0.29, 0.88, ...polar(2.35, 4.6, 0.44), { solid: true });
    // Zemin ve taban
    b.cyl('stone', OUTER0 + 0.5, OUTER0 + 0.35, 0.5, 0, -0.22, 0, { seg: 40 });
    // Pencereler
    const pane = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.85, 0.35) });
    for (let i = 0; i < 6; i++) {
      const a = i * 2.2 + 1.2, y = 4 + i * 2.7;
      b.add(pane, new THREE.BoxGeometry(0.06, 0.8, 0.42).rotateY(-a).translate(...polar(rAt(y) - 0.005, a, y)));
      b.add('wood', boxGeo(0.16, 0.12, 0.66, 0, 0, 0).rotateY(-a).translate(...polar(rAt(y) + 0.02, a, y - 0.48)));
      b.add('wood', boxGeo(0.1, 0.9, 0.05, 0, 0, 0).rotateY(-a).translate(...polar(rAt(y) + 0.03, a, y)));
    }
    // Lamba odası zemini: merdiven boşluğu açı PI..TAU
    const floor = (r0, r1, a0, a1, y, up) => {
      const g = new THREE.RingGeometry(r0, r1, 40, 1, a0, a1 - a0).rotateX(up ? -Math.PI / 2 : Math.PI / 2);
      if (up) g.scale(1, 1, -1).index.array.reverse();
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 4);
      g.computeVertexNormals();
      b.add('metal', g.translate(0, y, 0));
    };
    floor(0.4, INNER, 0, Math.PI, TOP, true);
    floor(0.4, INNER, 0, Math.PI, TOP - 0.15, false);
    floor(INNER - 0.02, GALLERY, 0, TAU, TOP, true);
    floor(INNER, GALLERY, 0, TAU, TOP - 0.25, false);
    ring(GALLERY, GALLERY, TOP - 0.25, TOP, 0, TAU, false, 'metal');
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      b.beam('metal', polar(OUTER1 - 0.05, a, TOP - 1.3), polar(GALLERY - 0.2, a, TOP - 0.2), 0.12);
    }
    // Korkuluk
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU, a2 = ((i + 1) / 32) * TAU;
      b.cyl('metal', 0.025, 0.025, 1.05, ...polar(GALLERY - 0.12, a, TOP + 0.52), { seg: 5 });
      for (const y of [0.4, 0.72, 1.05]) b.beam('metal', polar(GALLERY - 0.12, a, TOP + y), polar(GALLERY - 0.12, a2, TOP + y), 0.04);
    }
    // Camlı bölme
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + 0.15;
      b.cyl('metal', 0.05, 0.05, 3.1, ...polar(GLASS, a, TOP + 1.55), { seg: 6 });
    }
    for (const y of [0.05, 1.1, 3.05]) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU, a2 = ((i + 1) / 24) * TAU;
        if (y < 2 && Math.abs(angleDiff((a + a2) / 2, GLASS_DOOR)) < 0.32) continue;
        b.beam('metal', polar(GLASS, a, TOP + y), polar(GLASS, a2, TOP + y), 0.08);
      }
    }
    b.cyl(red, GLASS + 0.45, 0.45, 1.6, 0, TOP + 3.9, 0, { seg: 24 });
    b.cyl('metal', 0.42, 0.3, 0.6, 0, TOP + 4.9, 0);
    b.add('metal', new THREE.SphereGeometry(0.42, 16, 12).translate(0, TOP + 5.3, 0));
    b.cyl('metal', 0.03, 0.01, 2.4, 0, TOP + 6.6, 0, { seg: 5 });
    b.cyl('metal', 0.85, 0.6, 0.9, 0, TOP + 0.45, 0, { seg: 20 });
    const p = this.b.world(0, 0, 0);
    this.center = p;
  }

  makeLamp(scene) {
    const { b } = this;
    const glass = new THREE.MeshPhysicalMaterial({ color: 0xa8c4c0, transparent: true, opacity: 0.1, roughness: 0.08, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
    const pane = new THREE.Mesh(new THREE.CylinderGeometry(GLASS, GLASS, 2.9, 24, 1, true), glass);
    pane.position.y = TOP + 1.55;
    pane.renderOrder = 4;
    b.group.add(pane);
    // Fresnel mercek
    this.lens = new THREE.Group();
    this.lens.position.y = TOP + 1.55;
    this.lensMat = new THREE.MeshStandardMaterial({ color: 0xbfd6cf, roughness: 0.05, metalness: 0.35, transparent: true, opacity: 0.55, emissive: 0xffb45e, emissiveIntensity: 0, side: THREE.DoubleSide, depthWrite: false });
    const profile = [];
    for (let i = 0; i <= 22; i++) {
      const y = -0.72 + (i / 22) * 1.44;
      profile.push(new THREE.Vector2(0.56 * Math.sqrt(1 - (y / 0.98) ** 2) + (i % 2 ? 0.05 : -0.01), y));
    }
    const lathe = new THREE.LatheGeometry(profile, 28);
    this.lens.add(new THREE.Mesh(lathe, this.lensMat));
    for (const y of [-0.74, 0.74]) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 28).rotateX(Math.PI / 2), material('metal', { color: 0xc09040 }));
      r.position.y = y;
      this.lens.add(r);
    }
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.48, 5), material('metal', { color: 0xc09040 }));
      r.position.set(Math.cos(i * TAU / 6 + 0.5) * 0.61, 0, Math.sin(i * TAU / 6 + 0.5) * 0.61);
      this.lens.add(r);
    }
    this.bulbMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    this.lens.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), this.bulbMat));
    b.group.add(this.lens);
    this.glare = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffc27a, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.glare.position.y = TOP + 1.55;
    b.group.add(this.glare);
    this.spot = new THREE.SpotLight(0xffd9a0, 0, 230, BEAM_HALF * 1.12, 0.55, 0.9);
    this.spot.position.copy(b.world(0, TOP + 1.55, 0));
    this.spot.shadow.camera.near = 3.6;
    this.spot.shadow.camera.far = 230;
    this.spot.shadow.bias = -0.0006;
    this.spot.shadow.normalBias = 0.25;
    scene.add(this.spot, this.spot.target);
  }

  local(x, z) {
    const { x: ox, z: oz, rot } = this.b.origin;
    const dx = x - ox, dz = z - oz;
    const c = Math.cos(rot), s = Math.sin(rot);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const a = Math.atan2(lz, lx);
    return { lx, lz, r: Math.hypot(lx, lz), a: a < 0 ? a + TAU : a };
  }

  ground(x, z, y, best) {
    const p = this.local(x, z);
    if (p.r > GALLERY) return best;
    const base = this.b.origin.h;
    let h = Math.max(best, base + 0.03);
    const limit = y - base + 0.65;
    if (p.r < INNER + 0.05) {
      const frac = p.a / TAU;
      for (let k = 0; k < TURNS; k++) {
        const s = (k + frac) * PITCH;
        if (s <= limit) h = Math.max(h, base + s);
      }
    }
    if (TOP <= limit && (p.a < Math.PI || p.r > INNER - 0.05)) h = Math.max(h, base + TOP);
    return h;
  }

  inside(pos) { return this.local(pos.x, pos.z).r < 3.4 && pos.y > this.b.origin.h - 1; }
  onTop(pos) { return pos.y > this.b.origin.h + TOP - 0.6 && this.local(pos.x, pos.z).r < GALLERY; }

  /** Dairesel duvarlar için özel çarpışma. */
  resolve(pos, radius) {
    const p = this.local(pos.x, pos.z);
    if (p.r > OUTER0 + 1) return;
    const y = pos.y - this.b.origin.h;
    let r = p.r, a = p.a;
    if (y > TOP - 0.5) {
      r = Math.max(r, 0.85 + radius);
      const dA = angleDiff(a, GLASS_DOOR);
      const door = Math.abs(dA) < 0.3;
      if (!door) r = r < GLASS ? Math.min(r, GLASS - radius) : Math.max(r, GLASS + radius);
      else if (Math.abs(r - GLASS) < radius) a = GLASS_DOOR + clamp(dA, -0.2, 0.2);
      r = Math.min(r, GALLERY - 0.15 - radius);
    } else {
      r = Math.max(r, 0.45 + radius);
      const outer = OUTER0 + (OUTER1 - OUTER0) * (y / TOP);
      const dA = angleDiff(a, DOOR);
      const canPass = y < 1 && Math.abs(dA) * r < DOOR_HALF * 2.2 && Math.abs(dA) < DOOR_HALF / 1.4;
      if (canPass) { if (r > INNER - radius && r < outer + radius) { const m = DOOR_HALF / 1.4 - radius / r - 0.03; a = DOOR + clamp(dA, -m, m); } } else {
        r = r < (INNER + outer) / 2 ? Math.min(r, INNER - radius) : Math.max(r, outer + radius);
      }
    }
    if (r === p.r && a === p.a) return;
    const w = this.b.world(Math.cos(a) * r, 0, Math.sin(a) * r);
    pos.x = w.x;
    pos.z = w.z;
  }

  blocksCell(x, z) {
    const p = this.local(x, z);
    if (p.r > OUTER0 + 0.3) return false;
    if (Math.abs(angleDiff(p.a, DOOR)) < 0.3) return p.r < 1.0;
    return p.r > INNER - 0.4 || p.r < 0.8 || (p.a < 3.4);
  }

  /** Nokta dönen huzmenin içinde mi? (0..1) */
  beamAt(x, z) {
    if (this.power < 0.3) return 0;
    const dx = x - this.center.x, dz = z - this.center.z;
    const d = Math.hypot(dx, dz);
    if (d < 12) return 0;
    const off = Math.abs(angleDiff(Math.atan2(dz, dx), this.angle));
    return clamp((BEAM_HALF * 0.95 - off) / 0.05) * this.power;
  }

  addFuel(amount) { this.fuel = clamp(this.fuel + amount, 0, 100); }

  update(dt, time, burnRate, enabled) {
    if (this.lit) {
      this.fuel = Math.max(0, this.fuel - burnRate * dt);
      if (this.fuel <= 0) this.lit = false;
    }
    const low = this.fuel < 15 ? 0.6 + 0.4 * Math.sin(time * 17) * Math.sin(time * 5.3) : 1;
    this.power = damp(this.power, this.lit && enabled ? low : 0, this.lit ? 1.6 : 3.5, dt);
    this.angle = (this.angle + this.speed * dt * clamp(this.power * 1.4 + 0.02)) % TAU;
    const c = Math.cos(BEAM_TILT);
    this.direction.set(Math.cos(this.angle) * c, -Math.sin(BEAM_TILT), Math.sin(this.angle) * c);
    this.spot.intensity = this.power * 420;
    this.spot.target.position.copy(this.spot.position).addScaledVector(this.direction, 10);
    this.lens.rotation.y = -this.angle - this.b.origin.rot;
    this.lensMat.emissiveIntensity = this.power * 1.6;
    this.bulbMat.color.setRGB(0.05 + this.power * 14, 0.05 + this.power * 9, 0.04 + this.power * 4.5);
  }

  /** Kamera huzmenin içine bakınca göz alan parlama. */
  updateGlare(camera) {
    const v = camera.position.clone().sub(this.lampPos);
    const d = v.length();
    const facing = Math.max(0, v.normalize().dot(this.direction));
    const s = (1.4 + facing ** 40 * (6 + d * 0.32)) * this.power;
    this.glare.scale.setScalar(Math.max(0.001, s * (1 + d * 0.012)));
    this.glare.material.opacity = clamp(0.25 + facing ** 30) * this.power;
    this.glare.visible = this.power > 0.02 && d > 4;
  }
}
