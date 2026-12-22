// Birinci şahıs oyuncu: hareket, el feneri, can/akıl/nefes ve eldeki fener modeli.
import * as THREE from 'three';
import { material } from './textures.js';
import { clamp, damp, lerp, noise2 } from './util.js';

const EYE = 1.66;
const WALK = 3.1;
const SPRINT = 5.5;
const CROUCH = 1.6;
const GRAVITY = 16;
const JUMP = 4.9;
const BATTERY_IDLE = 0.32;
const BATTERY_FOCUS = 3.6;

export class Player {
  constructor(camera, world) {
    this.camera = camera;
    this.world = world;
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.torch = { on: true, focus: 0, battery: 100, flicker: 1 };
    this.makeTorch();
    this.reset();
  }

  reset() {
    this.health = 100; this.sanity = 100; this.stamina = 100;
    this.inv = { battery: 1, oil: 0, flare: 1, bandage: 0 };
    this.torch.on = true; this.torch.battery = 100;
    this.vel.set(0, 0, 0);
    this.noise = 0; this.crouch = 0; this.gaze = 0; this.hurtFlash = 0; this.shake = 0; this.bob = 0; this.stepDist = 0;
    this.grounded = true; this.dead = false; this.exhausted = false; this.healing = 0; this.sway = { x: 0, y: 0 }; this.lean = 0;
  }

  makeTorch() {
    const spot = new THREE.SpotLight(0xffe6c4, 0, 48, 0.5, 0.55, 1.0);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.25; spot.shadow.camera.far = 40;
    spot.shadow.bias = -0.0012; spot.shadow.normalBias = 0.03;
    this.spot = spot;
    this.fill = new THREE.PointLight(0xffdcb8, 0, 5, 1.6);
    this.world.scene.add(spot, spot.target, this.fill);
    // Eldeki fener
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x3a3d3c, roughness: 0.38, metalness: 0.75, normalMap: material('metal').normalMap, normalScale: new THREE.Vector2(0.25, 0.25) });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x14130f, roughness: 0.7 });
    const pts = [[0, -0.14], [0.021, -0.14], [0.023, -0.13], [0.023, 0.02], [0.026, 0.035], [0.04, 0.075], [0.042, 0.1], [0.038, 0.102], [0.034, 0.085]].map((p) => new THREE.Vector2(...p));
    g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 24), metal));
    for (let i = 0; i < 6; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.0235, 0.0022, 6, 20).rotateX(Math.PI / 2), rubber); r.position.y = -0.11 + i * 0.018; g.add(r); }
    this.glass = new THREE.MeshBasicMaterial({ color: 0x222222 });
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.035, 20).rotateX(-Math.PI / 2), this.glass); lens.position.y = 0.093; g.add(lens);
    // El: parmaklar gövdeyi kavrar
    const skin = new THREE.MeshStandardMaterial({ color: 0x211d19, roughness: 0.7, normalMap: material('skin').normalMap });
    const palm = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.055, 6, 12), skin); palm.position.set(0.024, -0.055, 0.014); palm.scale.set(0.75, 1, 1.05); g.add(palm);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.TorusGeometry(0.0325, 0.0112 - i * 0.0006, 10, 16, 3.5).rotateX(Math.PI / 2).rotateY(-0.6 + i * 0.05);
      const f = new THREE.Mesh(c, skin); f.position.y = -0.024 - i * 0.0185; g.add(f);
    }
    const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0105, 0.05, 5, 10), skin); thumb.position.set(-0.008, 0.0, 0.034); thumb.rotation.set(0.2, 0, 0.35); g.add(thumb);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.058, 0.3, 16, 1), new THREE.MeshStandardMaterial({ color: 0x23282c, roughness: 1, normalMap: material('sand').normalMap }));
    sleeve.position.set(0.052, -0.215, -0.085); sleeve.rotation.set(0.5, 0, 0.2); g.add(sleeve);
    g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    this.model = g;
    this.camera.add(g);
  }

  eye() { return this.camera.position; }
  look() { const v = new THREE.Vector3(); this.camera.getWorldDirection(v); return v; }
  forward() { return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) }; }

  place(p, lookAt) {
    this.pos.copy(p);
    if (lookAt) { this.yaw = Math.atan2(-(lookAt.x - p.x), -(lookAt.z - p.z)); this.pitch = 0; }
    this.camera.position.set(p.x, p.y + EYE, p.z);
  }

  turn(dx, dy) {
    this.yaw -= dx; this.pitch = clamp(this.pitch - dy, -1.5, 1.5);
    this.sway = { x: clamp(this.sway.x + dx * 0.5, -0.09, 0.09), y: clamp(this.sway.y + dy * 0.5, -0.09, 0.09) };
  }

  hurt(amount, source) {
    if (this.dead || this.invincible) return;
    this.health -= source ? amount * (this.armor ?? 1) : amount;
    this.touched = (this.touched ?? 0) + 1;
    this.hurtFlash = 1; this.shake = 1;
    this.sanity = Math.max(0, this.sanity - amount * 0.35);
    this.world.audio.play('hit'); this.world.audio.play('pain');
    if (source) { const a = Math.atan2(this.pos.x - source.pos.x, this.pos.z - source.pos.z); this.vel.x += Math.sin(a) * 3.5; this.vel.z += Math.cos(a) * 3.5; }
    if (this.health <= 0) { this.health = 0; this.dead = true; this.killer = source; this.onDeath?.(source?.type ?? 'mind', source); }
  }

  surface() {
    const { terrain, lighthouse, physics } = this.world;
    if (this.world.below) return 'water';
    if (this.world.afloat) return 'wood';
    if (lighthouse.inside(this.pos)) return 'stone';
    if (lighthouse.onTop(this.pos)) return 'metal';
    const h = terrain.at(this.pos.x, this.pos.z);
    if (this.pos.y > h + 0.08) return this.pos.distanceTo(this.chapelPos ?? this.pos) < 7 && this.chapelPos ? 'stone' : 'wood';
    if (h < 0.05) return 'water';
    void physics;
    if (this.world.snowCover) return 'snow';
    if (h < 1.9) return 'sand';
    return terrain.pathAt(this.pos.x, this.pos.z) > 0.4 ? 'dirt' : 'grass';
  }

  update(dt, input, t) {
    const { physics, lighthouse, terrain, audio } = this.world;
    const depth = -terrain.at(this.pos.x, this.pos.z);
    const wading = clamp(depth / 1.1) * (this.pos.y < 0.1 ? 1 : 0);
    let mx = input.x, mz = input.z;
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    this.crouch = damp(this.crouch, input.crouch ? 1 : 0, 9, dt);
    const sprint = input.sprint && ml > 0.1 && mz < 0.3 && this.stamina > 0 && !this.exhausted && this.crouch < 0.4;
    this.stamina = clamp(this.stamina + (sprint ? -15 * (this.tire ?? 1) : ml > 0.1 ? 9 : 17) * dt, 0, 100);
    if (this.stamina <= 0) { this.exhausted = true; audio.play('breath', null, 3); }
    if (this.stamina > 28) this.exhausted = false;
    const speed = (sprint ? SPRINT : lerp(WALK, CROUCH, this.crouch)) * (1 - wading * 0.55) * (this.inv.oil > 1 ? 0.88 : 1) * (this.torch.focus > 0.5 ? 0.72 : 1) * (this.exhausted ? 0.8 : 1);
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    const wx = (mx * c + mz * s) * speed, wz = (-mx * s + mz * c) * speed;
    const acc = this.grounded ? 11 : 2.5;
    this.vel.x = damp(this.vel.x, wx, acc, dt);
    this.vel.z = damp(this.vel.z, wz, acc, dt);
    // Dik yamaçta kayma
    const h0 = physics.ground(this.pos.x, this.pos.z, this.pos.y);
    const onTerrain = Math.abs(h0 - terrain.at(this.pos.x, this.pos.z)) < 0.05;
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const ahead = terrain.at(nx + this.vel.x * 0.12, nz + this.vel.z * 0.12) - h0;
    const run = Math.hypot(this.vel.x, this.vel.z) * 0.12 + 0.001;
    const steep = onTerrain && this.grounded ? clamp((ahead / run - 0.95) / 0.7) : 0;
    this.pos.x += this.vel.x * dt * (1 - steep);
    this.pos.z += this.vel.z * dt * (1 - steep);
    physics.resolve(this.pos, 0.32);
    lighthouse.resolve(this.pos, 0.32);
    if (terrain.at(this.pos.x, this.pos.z) < -1.35 && this.pos.y < 0) { const a = Math.atan2(this.pos.z, this.pos.x); this.pos.x -= Math.cos(a) * 3 * dt; this.pos.z -= Math.sin(a) * 3 * dt; this.sanity -= 14 * dt; if (terrain.at(this.pos.x, this.pos.z) < -2.2) this.hurt(200, null); }
    // Düşey
    if (input.jump && this.grounded && this.stamina > 8) { this.vel.y = JUMP; this.grounded = false; this.stamina -= 8; }
    const g = physics.ground(this.pos.x, this.pos.z, this.pos.y);
    this.vel.y -= GRAVITY * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= g || (this.grounded && this.vel.y <= 0 && this.pos.y - g < 0.42)) {
      if (!this.grounded && this.vel.y < -4) { audio.play('step', null, this.surface()); this.shake = Math.max(this.shake, clamp(-this.vel.y / 16)); if (this.vel.y < -10.5) this.hurt((-this.vel.y - 10) * 9, null); }
      this.pos.y = this.grounded ? damp(this.pos.y, g, 18, dt) : g;
      if (this.pos.y < g) this.pos.y = lerp(this.pos.y, g, 0.5);
      this.vel.y = 0; this.grounded = true;
    } else this.grounded = false;
    // Adımlar
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded) this.stepDist += hs * dt;
    const stride = sprint ? 2.15 : 1.55;
    if (this.stepDist > stride) { this.stepDist = 0; audio.play('step', null, wading > 0.05 ? 'water' : this.surface()); }
    this.noise = damp(this.noise, sprint ? 1 : hs > 0.5 ? 0.4 * (1 - this.crouch) : 0, 5, dt);
    this.updateTorch(dt, t, input);
    this.updateCamera(dt, t, hs, stride, sprint, mx);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 0.9);
    this.shake = Math.max(0, this.shake - dt * 2.4);
    this.gaze = Math.max(0, this.gaze - dt * 1.5);
  }

  updateTorch(dt, t, input) {
    const T = this.torch;
    if (T.on) T.battery = Math.max(0, T.battery - (T.focus > 0.5 ? BATTERY_FOCUS : BATTERY_IDLE) * dt * (this.drain ?? 1) * (this.thrift ?? 1));
    if (T.battery <= 0 && T.on) { T.on = false; this.world.audio.play('click'); }
    T.focus = damp(T.focus, input.focus && T.on ? 1 : 0, 11, dt);
    const low = T.battery < 12 ? (noise2(t * 14, 3) > 0.42 ? 1 : 0.25) : 1;
    const scared = this.scare > 0.6 && noise2(t * 11, 8) > 0.72 ? 0.35 : 1;
    T.flicker = damp(T.flicker, low * scared, 26, dt);
    const p = (T.on ? 1 : 0) * T.flicker;
    T.power = p * lerp(1, 2.3, T.focus);
    this.spot.angle = lerp(0.5, 0.2, T.focus);
    this.spot.penumbra = lerp(0.65, 0.4, T.focus);
    this.spot.intensity = p * lerp(52, 250, T.focus);
    this.fill.intensity = p * 0.9;
    this.glass.color.setRGB(0.05 + p * 6, 0.05 + p * 5, 0.05 + p * 3.6);
  }

  updateCamera(dt, t, hs, stride, sprint, mx) {
    const cam = this.camera;
    const amp = clamp(hs / SPRINT) * (this.grounded ? 1 : 0.2);
    this.bobPhase = ((this.bobPhase ?? 0) + (hs * dt * Math.PI) / stride) % (Math.PI * 200);
    const b = this.bobPhase;
    this.bob = damp(this.bob, amp, 7, dt);
    const sh = this.shake * this.shake * (this.calm ? 0.2 : 1);
    const eye = lerp(EYE, 1.02, this.crouch);
    const right = { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
    const side = Math.cos(b) * 0.032 * this.bob;
    cam.position.set(this.pos.x + right.x * side, this.pos.y + eye - Math.abs(Math.sin(b)) * 0.062 * this.bob + Math.sin(t * 1.1) * 0.006, this.pos.z + right.z * side);
    this.lean = damp(this.lean, -mx * 0.014, 6, dt);
    cam.rotation.set(
      this.pitch + (noise2(t * 22, 1) - 0.5) * sh * 0.17 + Math.sin(t * 0.8) * 0.0025,
      this.yaw + (noise2(t * 22, 5) - 0.5) * sh * 0.17, this.lean + Math.cos(b) * 0.0035 * this.bob + (noise2(t * 19, 9) - 0.5) * sh * 0.12, 'YXZ');
    const fov = this.baseFov + (sprint ? 5 : 0) - this.torch.focus * 9;
    if (Math.abs(cam.fov - fov) > 0.02) { cam.fov = damp(cam.fov, fov, 7, dt); cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    // Eldeki fener gecikmeli izler
    this.sway = { x: damp(this.sway.x, 0, 7, dt), y: damp(this.sway.y, 0, 7, dt) };
    const f = this.torch.focus;
    this.model.position.set(lerp(0.27, 0.15, f) - this.sway.x + Math.cos(b) * 0.011 * this.bob, lerp(-0.255, -0.2, f) + this.sway.y - Math.abs(Math.sin(b)) * 0.014 * this.bob - (sprint ? 0.03 : 0) + Math.sin(t * 1.1) * 0.003, lerp(-0.47, -0.4, f));
    this.model.rotation.set(-Math.PI / 2 + 0.05 - this.sway.y * 1.3 + (sprint ? 0.12 : 0), 0, 0.1 * (1 - f) + this.sway.x * 1.5);
    const dir = this.look();
    const lag = new THREE.Vector3(-this.sway.x * 0.9, this.sway.y * 0.9, 0).applyQuaternion(cam.quaternion);
    this.torchDir = (this.torchDir ?? new THREE.Vector3()).copy(dir).add(lag).normalize();
    this.spot.position.copy(cam.position).add(new THREE.Vector3(0.17, -0.15, -0.56).applyQuaternion(cam.quaternion));
    this.spot.target.position.copy(cam.position).addScaledVector(this.torchDir, 7);
    this.torchDir.copy(this.spot.target.position).sub(this.spot.position).normalize();
    this.spot.target.updateMatrixWorld();
    this.fill.position.copy(cam.position).add(new THREE.Vector3(-0.1, 0.1, -0.35).applyQuaternion(cam.quaternion));
  }
}
