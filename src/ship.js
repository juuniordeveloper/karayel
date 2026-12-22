// 1951: batmakta olan Meltem'in güvertesi. Dördüncü gecenin geri dönüşü burada geçer.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { material, tex, textTexture } from './textures.js';
import { TAU, clamp, damp, lerp, makeRng } from './util.js';

export const MOTHER = { height: 1.62, coat: 0x1d181b };
export const SHIP = { x: 0, z: -470, deck: 4.6 };
const HALF_LENGTH = 22;
const BEAM = 4.6;
const CABIN = { z: 12, w: 5.8, d: 9, h: 2.7 };
const DAVIT_Z = -4.5;
const SINK = { depth: 2.3, list: 0.13 };
const BOAT_DROP = 7.5;
const STEEL = 'steel';

/** Güverte yarı genişliği: baş sivri, kıç yuvarlak. */
const halfWidth = (z) => {
  const t = z / HALF_LENGTH;
  if (t < 0) return BEAM * Math.sqrt(Math.max(0, 1 - Math.max(0, (-t - 0.25) / 0.75) ** 2.2));
  return BEAM * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.72) / 0.36) ** 2));
};

/** Bordayı dilim dilim örer; y0/y1 alt ve üst kenar, flare alta doğru daralma. */
function hullStrip(y0, y1, inset, flare = 0) {
  const N = 72, pos = [], uv = [], idx = [];
  const ring = [];
  for (let i = 0; i <= N; i++) { const z = -HALF_LENGTH + (2 * HALF_LENGTH * i) / N; ring.push([halfWidth(z) - inset, z]); }
  const loop = [...ring, ...ring.slice().reverse().map(([x, z]) => [-x, z])];
  let run = 0;
  loop.forEach(([x, z], i) => {
    if (i) run += Math.hypot(x - loop[i - 1][0], z - loop[i - 1][1]);
    pos.push(x, y1, z, x * (1 - flare), y0, z * (1 - flare * 0.25));
    uv.push(run * 0.3, y1 * 0.3, run * 0.3, y0 * 0.3);
    if (i < loop.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function deckGeometry() {
  const s = new THREE.Shape();
  const N = 60;
  for (let i = 0; i <= N; i++) { const z = -HALF_LENGTH + (2 * HALF_LENGTH * i) / N; s[i ? 'lineTo' : 'moveTo'](halfWidth(z), -z); }
  for (let i = N; i >= 0; i--) { const z = -HALF_LENGTH + (2 * HALF_LENGTH * i) / N; s.lineTo(-halfWidth(z), -z); }
  const g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.4, p.getZ(i) * 0.4);
  return g;
}

/** Kapüşonlu figür: yüz hiç görünmez. Etek kıvrımları kosinüsle açılır. */
export function hooded(height, coat) {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: coat, roughness: 0.8, side: THREE.DoubleSide, normalMap: material('sand').normalMap, normalScale: new THREE.Vector2(0.4, 0.4) });
  const dark = new THREE.MeshStandardMaterial({ color: 0x040404, roughness: 1 });
  const add = (geo, m, x = 0, y = 0, z = 0) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
  const pts = [[0.185, 0.2], [0.17, 0.3], [0.14, 0.44], [0.118, 0.56], [0.13, 0.68], [0.142, 0.75], [0.115, 0.81], [0.055, 0.85]].map((p) => new THREE.Vector2(...p));
  const body = new THREE.LatheGeometry(pts, 60);
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const fold = 1 + Math.max(0, 0.5 - y) * 0.42 * Math.cos(Math.atan2(z, x) * 9);
    p.setXYZ(i, x * fold * (y > 0.6 ? 1.12 : 1), y, z * fold * 0.82);
  }
  body.computeVertexNormals();
  add(body, cloth);
  const hood = add(new THREE.SphereGeometry(0.112, 32, 22, 0.75, TAU - 1.5).rotateY(Math.PI / 2), cloth, 0, 0.925, -0.006);
  hood.scale.set(0.9, 1.16, 1.06); hood.rotation.x = 0.16;
  add(new THREE.SphereGeometry(0.09, 18, 14), dark, 0, 0.918, 0.004);
  for (const s of [-1, 1]) {
    const arm = add(new THREE.CapsuleGeometry(0.036, 0.3, 6, 14), cloth, s * 0.168, 0.6, 0.022); arm.rotation.set(-0.12, 0, s * 0.13);
    add(new THREE.CapsuleGeometry(0.036, 0.2, 5, 10), dark, s * 0.065, 0.13, 0);
    add(new THREE.SphereGeometry(0.046, 12, 8).scale(1, 0.6, 1.6), dark, s * 0.065, 0.025, 0.03);
  }
  g.scale.setScalar(height / 1.05);
  return g;
}

function lifeboat() {
  const g = new THREE.Group();
  const wood = material('wood', { color: 0xc9c2b0, side: THREE.DoubleSide });
  const h = new THREE.Mesh(new THREE.SphereGeometry(1, 30, 16, 0, TAU, Math.PI / 2, Math.PI / 2).scale(0.85, 0.75, 2.5), wood);
  h.castShadow = h.receiveShadow = true;
  g.add(h);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 6, 44).rotateX(Math.PI / 2).scale(0.85, 1, 2.5), wood); g.add(rim);
  for (const z of [-1.1, 0, 1.1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.28), wood); s.position.set(0, -0.2, z); g.add(s); }
  return g;
}

function buildCabin(b) {
  const { z, w, d, h } = CABIN;
  const white = material('wood', { color: 0xf0e9d6, roughness: 0.92, normalScale: new THREE.Vector2(0.35, 0.35) });
  b.wall(white, 'x', w, h, 0.14, 0, z - d / 2, [{ at: -1.2, w: 1.1, y0: 0, y1: 2.1 }, { at: 1.2, w: 1.0, y0: 1.1, y1: 1.8 }]);
  b.wall(white, 'x', w, h, 0.14, 0, z + d / 2);
  for (const s of [-1, 1]) b.wall(white, 'z', d, h, 0.14, (s * w) / 2, z, [{ at: -2.2, w: 0.9, y0: 1.1, y1: 1.8 }, { at: 1.2, w: 0.9, y0: 1.1, y1: 1.8 }]);
  b.box(STEEL, w + 0.5, 0.12, d + 0.5, 0, h + 0.06, z);
  // Kaptan köşkü ve baca
  b.box(white, 4.2, 0.9, 0.12, 0, h + 0.55, z - 3.4);
  b.box(white, 4.2, 0.5, 0.12, 0, h + 1.95, z - 3.4);
  for (const x of [-2, -0.7, 0.7, 2]) b.box(white, 0.2, 0.8, 0.12, x, h + 1.35, z - 3.4);
  for (const s of [-1, 1]) b.box(white, 0.12, 2.1, 3.4, s * 2.1, h + 1.15, z - 1.7);
  b.box(STEEL, 4.7, 0.1, 4, 0, h + 2.25, z - 1.7);
  b.cyl(STEEL, 0.75, 0.68, 3.8, 0, h + 1.9, z + 2.2, { seg: 22 });
  // Telsiz masası
  b.box('wood', 1.7, 0.07, 0.75, 1.6, 0.86, z - 1, { solid: true });
  for (const [x, dz] of [[0.85, -1.3], [2.35, -1.3], [0.85, -0.7], [2.35, -0.7]]) b.box('wood', 0.07, 0.84, 0.07, x, 0.42, z + dz);
  b.box(STEEL, 0.85, 0.46, 0.38, 1.6, 1.13, z - 0.88);
  for (const x of [1.35, 1.6, 1.85]) b.cyl(STEEL, 0.05, 0.05, 0.05, x, 1.2, z - 1.09, { rx: Math.PI / 2, seg: 14 });
  b.box('wood', 1.9, 0.4, 0.8, -1.8, 0.35, z + 3.6, { solid: true });
  b.box('wood', 0.5, 1.7, 1.2, 2.5, 0.85, z + 3, { solid: true });
}

function buildRigging(b) {
  for (const z of [-12, 2.6]) {
    b.cyl('wood', 0.17, 0.1, 12, 0, 6, z, { seg: 12, solid: true });
    b.beam('wood', [0, 2.4, z], [0, 5.6, z + (z < 0 ? 5 : -5)], 0.13);
    for (const s of [-1, 1]) { b.beam(STEEL, [0, 11.4, z], [s * halfWidth(z + 1.5), 0.9, z + 1.5], 0.022); b.beam(STEEL, [0, 11.4, z], [s * halfWidth(z - 1.5), 0.9, z - 1.5], 0.022); }
  }
  b.beam(STEEL, [0, 11.6, -12], [0, 11.6, 2.6], 0.02);
  b.beam(STEEL, [0, 11.6, -12], [0, 1.2, -21], 0.022);
}

function buildDeckCargo(b, rng) {
  for (const z of [-8.4, -1]) { b.box(STEEL, 3, 0.75, 3, 0, 0.37, z, { solid: true }); b.box('wood', 3.2, 0.1, 3.2, 0, 0.8, z); }
  b.cyl(STEEL, 0.34, 0.34, 1.3, 0, 0.6, -16.6, { rz: Math.PI / 2, seg: 18 });
  b.solid(0, -16.6, 0.8, 0.45, 0, 1.2);
  for (const x of [-0.8, 0.8]) b.box(STEEL, 0.14, 1.0, 0.8, x, 0.5, -16.6);
  for (const [x, z, s] of [[2.2, -14.2, 0.9], [2.4, -13.2, 0.7], [-2.3, -13.9, 0.8], [2.9, -7.4, 0.8], [3, 4.6, 0.9], [-2.9, 5.6, 0.7]]) b.box('wood', s, s, s, x, s / 2, z, { solid: true, rotY: rng() });
  for (const [x, z] of [[-3, -8.2], [-2.6, -7.5], [3.2, -2.2]]) b.cyl(STEEL, 0.29, 0.29, 0.85, x, 0.43, z, { seg: 16, solid: true });
  // Filika mataforaları
  for (const s of [-1.7, 1.7]) { b.cyl(STEEL, 0.07, 0.07, 2.4, -4.0, 1.2, DAVIT_Z + s, { seg: 10 }); b.beam(STEEL, [-4.0, 2.4, DAVIT_Z + s], [-5.5, 2.9, DAVIT_Z + s], 0.1); }
  b.cyl(STEEL, 0.17, 0.17, 0.5, -3.5, 0.9, DAVIT_Z + 2.7, { rx: Math.PI / 2, seg: 14 }); b.box(STEEL, 0.3, 0.8, 0.3, -3.5, 0.4, DAVIT_Z + 2.7, { solid: true });
}

/** Ufukta karanlık fener: yalnızca şimşekte görünür. */
function darkLighthouse(b) {
  const m = new THREE.MeshStandardMaterial({ color: 0x3b3f44, roughness: 1 });
  const add = (geo, x, y, z) => { const k = new THREE.Mesh(geo, m); k.position.set(x, y, z); b.group.add(k); };
  const X = 88, Z = -46;
  const rock = new THREE.IcosahedronGeometry(17, 3);
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 0.82 + 0.3 * Math.abs(Math.sin(p.getX(i) * 0.5) * Math.cos(p.getZ(i) * 0.43)); p.setXYZ(i, p.getX(i) * k * 1.7, p.getY(i) * k * 0.46, p.getZ(i) * k); }
  rock.computeVertexNormals();
  add(rock, X, -5, Z);
  add(new THREE.CylinderGeometry(1.9, 2.7, 21, 20), X, 12, Z);
  add(new THREE.CylinderGeometry(2.5, 2.5, 0.5, 20), X, 22.6, Z);
  add(new THREE.CylinderGeometry(1.5, 1.5, 2.6, 12), X, 24, Z);
  add(new THREE.ConeGeometry(2, 1.6, 16), X, 26, Z);
}

export function buildShip(scene, physics) {
  const b = new Builder(physics, { x: SHIP.x, z: SHIP.z, h: SHIP.deck });
  const rng = makeRng(1951);
  b.platform(0, 0, BEAM, HALF_LENGTH, 0);
  const plate = material('steel', { color: 0x5f6b72, metalness: 0.25, roughness: 0.5, side: THREE.DoubleSide });
  b.add(plate, hullStrip(-7, 0, 0, 0.3)); b.add(plate, hullStrip(0, 1.02, 0)); b.add(plate, hullStrip(0, 1.02, 0.1));
  b.add('wood', deckGeometry());
  // Küpeşte çarpışması
  for (let z = -HALF_LENGTH; z < HALF_LENGTH; z += 1) for (const s of [-1, 1]) {
    const a = halfWidth(z), c = halfWidth(z + 1);
    b.solid((s * (a + c)) / 2 + s * 0.25, z + 0.5, 0.3, 0.75, -1, 3, -s * Math.atan2(c - a, 1));
  }
  buildCabin(b); buildRigging(b); buildDeckCargo(b, rng); darkLighthouse(b);
  b.finish(scene);
  // Adı
  const name = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.42), new THREE.MeshStandardMaterial({ map: textTexture(['MELTEM'], { bg: '#23282b', fg: '#c9c1ab', font: 150 }), roughness: 0.8 }));
  name.position.set(0, CABIN.h + 0.36, CABIN.z - 3.5); name.rotation.y = Math.PI; b.group.add(name);

  const boat = lifeboat(); const boatHome = new THREE.Vector3(-5.6, 1.5, DAVIT_Z); boat.position.copy(boatHome); b.group.add(boat);
  const child = hooded(1.02, 0x5c430c), mother = hooded(MOTHER.height, MOTHER.coat);
  b.group.add(child, mother);
  const childHome = new THREE.Vector3(1.0, 0, -17.8), motherHome = new THREE.Vector3(-2.7, 0, DAVIT_Z - 1.1);

  const lamps = [[-1.2, 2.5, CABIN.z - 5], [1.3, 2.2, CABIN.z], [0, 3.4, -11.7], [0, 3.6, 2.2], [-3.7, 2.5, DAVIT_Z + 2.4]];
  const lights = lamps.map(([x, y, z]) => ({ pos: b.world(x, y, z), color: 0xffb060, intensity: 8, range: 12, flicker: 0.6 }));
  for (const l of lights) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: l.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(l.pos).sub(b.group.position); s.scale.setScalar(0.5); b.group.add(s);
  }
  b.group.visible = false;

  return {
    group: b.group, lights,
    spots: {
      mStart: b.world(-1.2, 0, CABIN.z + 2.2), mLook: b.world(1.4, 1, CABIN.z - 1), mRadio: b.world(1.6, 1.12, CABIN.z - 1.0), mChild: b.world(1.0, 0.75, -17.8),
      mBoat: b.world(-4.7, 1.25, DAVIT_Z), mWinch: b.world(-3.5, 0.95, DAVIT_Z + 2.7), mRail: b.world(4.5, 1.05, -5.2), mLight: b.world(88, 20, -46),
    },
    reset() {
      Object.assign(this, { progress: 0, sink: 0, childState: 'wait', drop: 0, lowering: false, spray: 2 });
      boat.position.copy(boatHome); boat.visible = true;
      b.group.add(child); child.position.copy(childHome); child.rotation.set(0, 2.6, 0);
      mother.position.copy(motherHome); mother.rotation.y = -Math.PI / 2;
    },
    inCabin(pos) { return Math.abs(pos.x - SHIP.x) < CABIN.w / 2 && Math.abs(pos.z - SHIP.z - CABIN.z) < CABIN.d / 2; },
    follow() { this.childState = 'follow'; },
    board() { this.childState = 'aboard'; boat.add(child); child.position.set(0, -0.4, 0.5); child.rotation.set(0, Math.PI / 2, 0); },
    /** Geminin eğimi: yavaş yalpa artı batarken büyüyen yatıklık. */
    roll(t) { return Math.sin(t * 0.55) * 0.042 + Math.sin(t * 0.93 + 1) * 0.014 + this.sink * SINK.list; },
    seaLevel() { return this.sink * SINK.depth; },
    update(dt, t, player, fx, audio) {
      this.sink = damp(this.sink, this.progress, 0.25, dt);
      if (this.childState === 'follow') {
        const f = player.forward();
        const gx = player.pos.x - f.x * 0.7 - f.z * 0.55 - SHIP.x, gz = player.pos.z - f.z * 0.7 + f.x * 0.55 - SHIP.z;
        const dx = gx - child.position.x, dz = gz - child.position.z, d = Math.hypot(dx, dz);
        if (d > 0.25) { const v = Math.min(d, clamp(d, 0, 4.8) * dt * 2.4); child.position.x += (dx / d) * v; child.position.z += (dz / d) * v; child.rotation.y = Math.atan2(dx, dz); child.position.y = Math.abs(Math.sin(t * 9)) * 0.035; }
      }
      if (this.lowering) this.drop = Math.min(1, this.drop + dt / 9);
      boat.position.y = boatHome.y - this.drop * BOAT_DROP;
      boat.position.x = boatHome.x - this.drop * this.drop * 7;
      boat.rotation.z = Math.sin(t * 1.3) * 0.09; boat.rotation.x = Math.sin(t * 0.9) * 0.04;
      lights.forEach((l, i) => { l.intensity = lerp(8, i % 2 ? 0.6 : 4, this.sink); });
      // Küpeşteden aşan dalga
      this.spray -= dt;
      if (this.spray > 0) return;
      this.spray = 2.2 + Math.random() * 3.5;
      const z = (Math.random() - 0.6) * 26, s = Math.random() < 0.5 ? -1 : 1;
      for (let i = 0; i < 5; i++) fx.emit('water', SHIP.x + s * halfWidth(z), SHIP.deck + 1.1, SHIP.z + z + i * 0.7, 16, 0.7, 0.9);
      audio.play(Math.random() < 0.4 ? 'groan' : 'splash', new THREE.Vector3(SHIP.x + s * 4, SHIP.deck + 1, SHIP.z + z));
    },
  };
}
