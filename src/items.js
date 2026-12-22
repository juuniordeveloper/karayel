// Toplanabilir nesnelerin küçük modelleri ve atılan işaret fişekleri.
import * as THREE from 'three';
import { material, tex, textTexture } from './textures.js';
import { boxGeo } from './util.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const mesh = (g, m) => { const k = new THREE.Mesh(g, m); k.castShadow = k.receiveShadow = true; return k; };

const MODELS = {
  oil() {
    const g = new THREE.Group();
    const red = material('metal', { color: 0xb5402a, metalness: 0.3 });
    g.add(mesh(boxGeo(0.34, 0.4, 0.17, 0, 0.2, 0, 1.2), red));
    for (const s of [-1, 1]) { const x = mesh(boxGeo(0.4, 0.025, 0.012, 0, 0, 0), red); x.position.set(0, 0.2, 0.09); x.rotation.z = s * 0.86; g.add(x); }
    for (const x of [-0.06, 0, 0.06]) g.add(mesh(boxGeo(0.02, 0.05, 0.13, x, 0.44, 0), red));
    const spout = mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.07, 10).rotateZ(-0.5).translate(0.14, 0.43, 0), material('metal')); g.add(spout);
    return g;
  },
  battery() {
    const g = new THREE.Group();
    for (const x of [-0.022, 0.022]) {
      g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.085, 12).translate(x, 0.043, 0), std(0x26303a)), mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.026, 12).translate(x, 0.07, 0), std(0xc98a34, { metalness: 0.7, roughness: 0.35 })), mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.01, 8).translate(x, 0.09, 0), std(0xaaaaaa, { metalness: 0.9, roughness: 0.3 })));
    }
    return g;
  },
  flare() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.25, 12).rotateZ(Math.PI / 2).translate(0, 0.018, 0), std(0xa22b1e)), mesh(new THREE.CylinderGeometry(0.0185, 0.0185, 0.045, 12).rotateZ(Math.PI / 2).translate(0.12, 0.018, 0), std(0xd8cfb8)));
    return g;
  },
  bandage() {
    const g = new THREE.Group();
    g.add(mesh(boxGeo(0.23, 0.08, 0.15, 0, 0.04, 0), std(0xc9c1ab)), mesh(boxGeo(0.08, 0.004, 0.024, 0, 0.082, 0), std(0xa3281c)), mesh(boxGeo(0.024, 0.004, 0.08, 0, 0.082, 0), std(0xa3281c)));
    return g;
  },
  salt() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.SphereGeometry(0.095, 14, 10).scale(1, 0.85, 0.9).translate(0, 0.075, 0), std(0xb5a88a, { roughness: 1 })), mesh(new THREE.ConeGeometry(0.05, 0.07, 10, 1, true).rotateX(Math.PI).translate(0, 0.18, 0), std(0xa3967a, { roughness: 1, side: THREE.DoubleSide })), mesh(new THREE.TorusGeometry(0.026, 0.007, 6, 12).rotateX(Math.PI / 2).translate(0, 0.15, 0), std(0x4a3524)));
    return g;
  },
  scrap() {
    const g = new THREE.Group();
    const m = material('metal', { color: 0xb8a888 });
    g.add(mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 9).rotateX(Math.PI / 2).translate(0, 0.022, 0), m), mesh(boxGeo(0.17, 0.02, 0.045, 0.05, 0.05, 0.02).rotateY(0.6), m), mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 6).rotateZ(1.4).translate(-0.05, 0.05, 0.03), m));
    return g;
  },
  note() {
    const g = new THREE.PlaneGeometry(0.21, 0.29, 6, 6).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, 0.012 + Math.abs(p.getX(i)) ** 2 * 0.9 + Math.sin(p.getZ(i) * 14) * 0.003);
    g.computeVertexNormals();
    const G = new THREE.Group();
    G.add(mesh(g, new THREE.MeshStandardMaterial({ map: textTexture(['~~~~~~~', '~~~~~~~~', '~~~~~~', '~~~~~~~~', '~~~~~'], { bg: '#cbbf9e', fg: '#4a3c2e', font: 30 }), roughness: 0.95, side: THREE.DoubleSide })));
    G.rotation.y = 0.3;
    return G;
  },
  book() {
    const g = new THREE.Group();
    g.add(mesh(boxGeo(0.22, 0.045, 0.3, 0, 0.022, 0), std(0x33241b, { roughness: 0.85 })), mesh(boxGeo(0.2, 0.034, 0.285, 0.013, 0.022, 0), std(0xb9ab88)));
    return g;
  },
  fuse() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 14).rotateZ(Math.PI / 2).translate(0, 0.026, 0), std(0xd9d2c0, { roughness: 0.25 })));
    for (const x of [-0.055, 0.055]) g.add(mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.035, 14).rotateZ(Math.PI / 2).translate(x, 0.026, 0), std(0xb07a35, { metalness: 0.8, roughness: 0.3 })));
    return g;
  },
  ring() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.TorusGeometry(0.018, 0.0032, 10, 28).rotateX(1.2).translate(0, 0.018, 0), std(0xe0b050, { metalness: 1, roughness: 0.18, emissive: 0x6a4210 })));
    return g;
  },
  tag() {
    const g = new THREE.Group();
    g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.006, 20).translate(0, 0.01, 0), std(0xb09a68, { metalness: 0.85, roughness: 0.35, emissive: 0x2a1c08 })));
    for (let i = 0; i < 12; i++) g.add(mesh(new THREE.TorusGeometry(0.008, 0.0018, 5, 8).rotateX(i % 2 ? 1.57 : 0.4).translate(0.05 + i * 0.012, 0.008, Math.sin(i * 0.8) * 0.02), std(0x8d8d8d, { metalness: 0.9, roughness: 0.4 })));
    return g;
  },
  lens() {
    const g = new THREE.Group();
    const m = new THREE.MeshPhysicalMaterial({ color: 0xa6d8cc, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.6, emissive: 0x2a5a50, side: THREE.DoubleSide });
    for (let i = 0; i < 4; i++) g.add(mesh(new THREE.TorusGeometry(0.1 + i * 0.045, 0.017, 6, 14, 1.7).translate(0, 0.02, 0), m));
    g.rotation.x = -0.3;
    return g;
  },
};

/** Alınabilir nesneye uzaktan seçilsin diye zayıf bir pırıltı ekler. */
export function makeItem(kind) {
  const g = MODELS[kind]();
  const root = new THREE.Group();
  root.add(g);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: 0xffd9a0, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.position.y = 0.12;
  s.scale.setScalar(0.5);
  root.add(s);
  root.userData.glint = s;
  return root;
}

const SALT = { life: 26, radius: 2.5, grains: 420 };
const SALT_IMMUNE = ['captain', 'echo'];

/** Yere dökülen tuz çemberi: ölüler içeri adım atamaz, zamanla erir. */
export class Salts {
  constructor(scene, physics) { Object.assign(this, { scene, physics, list: [] }); }

  pour(pos) {
    const at = new Float32Array(SALT.grains * 3);
    for (let i = 0; i < SALT.grains; i++) {
      const a = Math.random() * Math.PI * 2, r = SALT.radius - 0.25 + (Math.random() + Math.random() - 1) * 0.14;
      const x = pos.x + Math.cos(a) * r, z = pos.z + Math.sin(a) * r;
      at.set([x, this.physics.ground(x, z, pos.y + 0.3) + 0.025, z], i * 3);
    }
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfe4ea, size: 0.05, transparent: true, map: tex.glow, depthWrite: false }));
    this.scene.add(m);
    this.list = [...this.list, { m, x: pos.x, z: pos.z, life: SALT.life }];
  }

  repel(e) {
    if (SALT_IMMUNE.includes(e.type)) return;
    for (const s of this.list) {
      const dx = e.pos.x - s.x, dz = e.pos.z - s.z, d = Math.hypot(dx, dz) || 0.01;
      if (d >= SALT.radius) continue;
      e.pos.x = s.x + (dx / d) * SALT.radius;
      e.pos.z = s.z + (dz / d) * SALT.radius;
      s.life -= 0.012;
    }
  }

  update(dt) {
    for (const s of this.list) { s.life -= dt; s.m.material.opacity = Math.min(0.9, s.life / 6); }
    this.drop((s) => s.life <= 0);
  }

  clear() { this.drop(() => true); }

  drop(test) {
    if (!this.list.some(test)) return;
    this.list.filter(test).forEach((s) => { s.m.removeFromParent(); s.m.geometry.dispose(); s.m.material.dispose(); });
    this.list = this.list.filter((s) => !test(s));
  }
}

const FLARE_LIFE = 22;

export class Flares {
  constructor(scene, physics, audio, lights) { Object.assign(this, { scene, physics, audio, lights, list: [] }); }

  throw(pos, dir) {
    const g = MODELS.flare();
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: new THREE.Color(5, 0.9, 0.4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.x = 0.14;
    g.add(s);
    g.position.copy(pos);
    this.scene.add(g);
    const light = { pos: g.position, color: 0xff3a1e, intensity: 34, range: 20, flicker: 0.5, priority: true };
    this.lights.sources.push(light);
    this.list.push({ g, s, light, pos: g.position, vel: dir.clone().multiplyScalar(11).add(new THREE.Vector3(0, 3, 0)), life: FLARE_LIFE });
    this.audio.play('flare', pos);
  }

  update(dt, t) {
    for (const f of this.list) {
      f.life -= dt;
      f.vel.y -= 12 * dt;
      f.pos.addScaledVector(f.vel, dt);
      const g = this.physics.ground(f.pos.x, f.pos.z, f.pos.y + 0.3) + 0.03;
      if (f.pos.y < g) { f.pos.y = g; f.vel.y = Math.abs(f.vel.y) > 1.2 ? -f.vel.y * 0.35 : 0; f.vel.x *= 0.55; f.vel.z *= 0.55; }
      this.physics.resolve(f.pos, 0.08, 0.1);
      f.g.rotation.y += Math.hypot(f.vel.x, f.vel.z) * dt * 2;
      const k = Math.min(1, f.life / 3) * (0.8 + Math.sin(t * 43) * 0.12 + Math.sin(t * 71) * 0.1);
      f.s.scale.setScalar(Math.max(0.01, 0.9 * k));
      f.light.intensity = 34 * Math.max(0, k);
      if (this.audio.ctx && Math.random() < dt * 5) this.audio.burst({ pos: f.pos, f: 4200, f2: 3000, dur: 0.12, gain: 0.12 });
    }
    const dead = this.list.filter((f) => f.life <= 0);
    dead.forEach((f) => { f.g.removeFromParent(); this.lights.sources = this.lights.sources.filter((l) => l !== f.light); });
    if (dead.length) this.list = this.list.filter((f) => f.life > 0);
  }

  clear() { this.list.forEach((f) => { f.life = 0; }); this.update(0, 0); }
}
