// Canavar davranışı: doğuş, avlanma, ışıktan korkma, saldırı, çözülme.
import * as THREE from 'three';
import { CreatureModel } from './creature.js';
import { TAU, angleDiff, clamp, damp, lerp } from './util.js';

export const TYPES = {
  drowned: { hp: 100, walk: 1.7, hunt: 2.35, damage: 22, range: 1.55, sense: 26, radius: 0.35, weight: 1, burn: 1 },
  bloated: { hp: 230, walk: 1.35, hunt: 1.75, damage: 34, range: 1.7, sense: 22, radius: 0.45, weight: 2, burn: 1 },
  crawler: { hp: 60, walk: 3.0, hunt: 5.1, damage: 15, range: 1.6, sense: 34, radius: 0.4, weight: 1, burn: 1.1, crawl: 1 },
  bride: { hp: 1e9, walk: 2.5, hunt: 7.2, damage: 45, range: 1.4, sense: 999, radius: 0.3, weight: 0, burn: 0 },
  echo: { hp: 1e9, walk: 1.5, hunt: 4.6, damage: 60, range: 1.9, sense: 0, radius: 0.35, weight: 0, burn: 0 },
  captain: { hp: 1e9, walk: 2.0, hunt: 2.75, damage: 55, range: 2.5, sense: 999, radius: 0.5, weight: 0, burn: 0.0 },
};

const WINDUP = 0.45;
const RECOVER = 1.1;
const FEAR_RADIUS = 7.5;

class Enemy {
  constructor(type, pos, world) {
    this.type = type;
    this.spec = TYPES[type];
    this.model = new CreatureModel(type);
    this.pos = pos.clone();
    this.vel = new THREE.Vector3();
    this.yaw = Math.random() * TAU;
    this.hp = this.spec.hp;
    this.state = 'rise';
    this.timer = 0;
    this.speed = 0;
    this.attack = 0;
    this.cower = 0;
    this.burn = 0;
    this.stun = 0;
    this.voice = 2 + Math.random() * 6;
    this.memory = 0;
    this.strafe = Math.random() * TAU;
    this.tower = null;
    this.lit = 0;
    world.scene.add(this.model.root);
    this.model.root.position.copy(this.pos);
  }

  get height() { return this.model.body.head; }
  headPos() { const v = new THREE.Vector3(); this.model.bones.head.getWorldPosition(v); return v; }
}

export class Horde {
  constructor(world) {
    this.world = world;
    this.list = [];
    this.timer = 0;
    this.calm = false;
    this.navTimer = 0;
    this.kills = 0;
    this.shore = this.findShore();
  }

  findShore() {
    const out = [];
    const { terrain, nav } = this.world;
    for (let i = 0; i < 1400; i++) {
      const a = Math.random() * TAU;
      for (let r = 115; r > 40; r -= 1.2) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r, h = terrain.at(x, z);
        if (h < -0.9) continue;
        if (h < 0.5 && nav.walkable(x, z)) out.push(new THREE.Vector3(x, h, z));
        break;
      }
    }
    return out;
  }

  clear() { this.list.forEach((e) => e.model.dispose()); this.list = []; }

  spawn(type, pos) {
    const e = new Enemy(type, pos, this.world);
    this.list.push(e);
    return e;
  }

  /** Kıyıda, oyuncunun görmediği ve yolu açık bir nokta seçer. */
  spawnPoint(player, min = 28, max = 75) {
    const { nav } = this.world;
    const fwd = player.forward();
    for (let i = 0; i < 60; i++) {
      const p = this.shore[Math.floor(Math.random() * this.shore.length)];
      const dx = p.x - player.pos.x, dz = p.z - player.pos.z, d = Math.hypot(dx, dz);
      if (d < min || d > max + i * 1.5) continue;
      if ((dx * fwd.x + dz * fwd.z) / d > 0.6 && d < 45) continue;
      if (!Number.isFinite(nav.distance(p.x, p.z))) continue;
      return p;
    }
    return null;
  }

  /** Adanın içinden, oyuncunun arkasından: ıslak topraktan çıkarlar. */
  inlandPoint(player, min = 26, max = 46) {
    const { nav, terrain } = this.world;
    const back = Math.atan2(-player.forward().z, -player.forward().x);
    for (let i = 0; i < 24; i++) {
      const a = back + (Math.random() - 0.5) * 3.4, r = min + Math.random() * (max - min);
      const x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r;
      const h = terrain.at(x, z), d = nav.distance(x, z);
      if (h > 0.2 && nav.walkable(x, z) && d < 80 && terrain.padAt(x, z) < 0.5) return new THREE.Vector3(x, h, z);
    }
    return null;
  }

  direct(dt, cfg, player, lampOn, progress) {
    if (!cfg || this.calm) return;
    this.timer -= dt * (lampOn ? 1 : 1.8) * lerp(0.75, 1.35, progress);
    const alive = this.list.filter((e) => e.state !== 'dead' && e.spec.weight > 0).length;
    const max = Math.round(cfg.max * lerp(0.6, 1, progress) + (lampOn ? 0 : 1));
    if (this.timer > 0 || alive >= max) return;
    this.timer = cfg.every * (0.6 + Math.random() * 0.8);
    const inland = Math.random() < lerp(0.3, 0.6, Math.min(1, progress));
    const p = (inland && this.inlandPoint(player)) || this.spawnPoint(player);
    if (!p) return;
    const entries = Object.entries(cfg.mix);
    let roll = Math.random() * entries.reduce((s, [, w]) => s + w, 0);
    const type = entries.find(([, w]) => (roll -= w) <= 0)?.[0] ?? 'drowned';
    this.spawn(type, p);
  }

  has(type) { return this.list.some((e) => e.type === type && e.state !== 'dead'); }

  retire(type) { for (const e of this.list) if (e.type === type) { e.state = 'dead'; e.timer = 0; } }

  update(dt, t, player, ctx) {
    const { nav, audio } = this.world;
    this.navTimer -= dt;
    if (this.navTimer <= 0) { this.navTimer = 0.35; nav.update(player.pos.x, player.pos.z); }
    let threat = 0, burning = false, nearest = null, nd = 99;
    for (const e of this.list) {
      const dx = player.pos.x - e.pos.x, dz = player.pos.z - e.pos.z, dy = player.pos.y - e.pos.y;
      const d = Math.hypot(dx, dz, dy);
      e.timer += dt;
      e.dist = d;
      if (e.state === 'dead') { this.dissolve(e, dt); continue; }
      if (e.state !== 'rise') threat = Math.max(threat, clamp(1.25 - d / 28) * (e.state === 'hunt' || e.state === 'attack' ? 1 : 0.6));
      if (d < nd) { nd = d; nearest = e; }
      burning = this.applyLight(e, dt, player, ctx, d) || burning;
      if (e.state === 'dead') continue;
      this.think(e, dt, t, player, ctx, { dx, dz, dy, d });
      this.move(e, dt);
      ctx.salts?.repel(e);
      e.voice -= dt;
      if (e.voice <= 0 && d < 45) {
        e.voice = e.type === 'echo' ? 3 + Math.random() * 2.5 : 4 + Math.random() * 8;
        const s = { drowned: Math.random() < 0.5 ? 'moan' : 'gurgle', bloated: 'gurgle', crawler: 'click2', bride: 'sing', captain: 'moan', echo: 'click2' }[e.type];
        if (e.type === 'echo') this.world.cistern.ping.value.set(e.pos.x, e.pos.z, t);
        audio.play(s, e.headPos(), e.type === 'captain' ? 1.6 : 1);
      }
      this.pose(e, dt, t);
    }
    this.list = this.list.filter((e) => { if (e.gone) e.model.dispose(); return !e.gone; });
    return { threat, burning, nearest, distance: nd };
  }

  applyLight(e, dt, player, ctx, d) {
    if (e.type === 'echo') return false;
    let damage = 0, stun = false;
    e.lit = Math.max(0, e.lit - dt * 4);
    const eye = player.eye();
    const head = new THREE.Vector3(e.pos.x, e.pos.y + e.height * (e.spec.crawl ? 0.35 : 0.75), e.pos.z);
    // El feneri
    if (player.torch.on && d < 24 && e.state !== 'rise') {
      const v = head.clone().sub(eye).normalize();
      const c = v.dot(player.look());
      const cone = player.torch.focus > 0.5 ? 0.955 : 0.88;
      const near = d < 2.2 ? 0.1 : 0;
      if (c > cone - near && this.world.physics.sees(eye, head)) {
        e.lit = 1;
        if (player.torch.focus > 0.5) { damage += 46 * (player.focusPower ?? 1) * clamp(1.35 - d / 20) * e.spec.burn; }
      }
    }
    // Büyük ışık
    const beam = ctx.lighthouse.beamAt(e.pos.x, e.pos.z);
    if (beam > 0.2 && !this.calm && !e.tower && this.world.physics.sees(ctx.lighthouse.lampPos, head)) {
      e.lit = 1;
      stun = true;
      damage += 75 * beam * e.spec.burn;
      if (e.type === 'captain') e.stun = 4.5;
      if (e.type === 'bride') e.stun = 2.5;
    }
    for (const f of ctx.flares) {
      if (f.life <= 0) continue;
      const fd = Math.hypot(f.pos.x - e.pos.x, f.pos.z - e.pos.z);
      if (fd < FEAR_RADIUS) { damage += 14 * e.spec.burn; e.fear = { x: f.pos.x, z: f.pos.z, until: 0.8 }; e.lit = 1; }
    }
    if (this.calm) damage = 0;
    const target = damage > 0 ? 1 : 0;
    e.burn = damp(e.burn, target, target ? 6 : 2, dt);
    if (stun) e.stun = Math.max(e.stun, 0.9);
    if (damage <= 0) return false;
    e.hp -= damage * dt;
    if (Math.random() < dt * 40) this.world.particles.emit(Math.random() < 0.65 ? 'ember' : 'ash', e.pos.x, head.y, e.pos.z, 1, 0.22, 0.4);
    e.cry = (e.cry ?? 0) - dt;
    if (e.cry <= 0) { e.cry = 0.9 + Math.random(); this.world.audio.play('hurtE', head); }
    if (e.hp <= 0) this.kill(e, head);
    return true;
  }

  kill(e, head) {
    e.state = 'dead';
    e.timer = 0;
    this.kills++;
    this.world.audio.play('dissolve', head);
    this.world.onKill?.(e);
  }

  dissolve(e, dt) {
    const fx = this.world.particles, h = e.spec.crawl ? 0.45 : e.height * 0.5;
    if (e.timer < 1.6) { fx.emit('ember', e.pos.x, e.pos.y + h, e.pos.z, Math.random() < 0.8 ? 3 : 1, 0.25, h * 0.8); if (Math.random() < 0.6) fx.emit('ash', e.pos.x, e.pos.y + h, e.pos.z, 1, 0.25, h * 0.7); }
    const u = e.model.uniforms;
    u.uDissolve.value = Math.min(1, e.timer / 1.9);
    u.uBurn.value = 1;
    e.model.eyeMat.color.multiplyScalar(Math.exp(-dt * 5));
    e.model.root.position.y -= dt * 0.18;
    e.cower = damp(e.cower, 1, 4, dt);
    e.speed = 0;
    this.pose(e, dt, performance.now() / 1000, true);
    if (e.timer > 2) e.gone = true;
  }

  think(e, dt, t, player, ctx, { dx, dz, dy, d }) {
    const { audio, nav, physics } = this.world;
    e.stun = Math.max(0, e.stun - dt);
    const face = Math.atan2(dx, dz);
    e.wish = null;
    e.wishSpeed = 0;
    if (e.state === 'rise') { if (e.timer < 1.8 && Math.random() < dt * 30) this.world.particles.emit('water', e.pos.x, Math.max(0, e.pos.y) + 0.1, e.pos.z, 2, 0.4, 0.05); if (e.timer > 2.4) { e.state = 'roam'; e.timer = 0; } return; }

    if (this.calm) { this.mourn(e, dt, ctx, player); return; }

    if (e.state === 'attack') {
      e.attack = damp(e.attack, e.timer < WINDUP ? 0.6 : 1.1, 9, dt);
      e.yaw += angleDiff(face, e.yaw) * Math.min(1, dt * 7);
      if (!e.struck && e.timer > WINDUP) {
        e.struck = true;
        if (d < e.spec.range + 0.55 && Math.abs(dy) < 1.8 && Math.abs(angleDiff(face, e.yaw)) < 1.1) {
          player.hurt(e.spec.damage * ctx.damageScale, e);
          if (e.type === 'echo') { e.stun = 2.8; e.alert = 0; e.goal = null; }
          if (e.type === 'bride') { const p = this.spawnPoint(player, 30, 90); if (p) { e.pos.copy(p); e.state = 'roam'; e.timer = 0; return; } }
        }
      }
      if (e.timer > WINDUP + RECOVER) { e.state = 'hunt'; e.timer = 0; }
      return;
    }
    e.attack = damp(e.attack, 0, 4, dt);

    if (e.stun > 0) { e.cower = damp(e.cower, e.type === 'captain' ? 0.55 : 1, 7, dt); return; }
    e.cower = damp(e.cower, e.burn > 0.4 && e.type !== 'crawler' ? 0.5 : 0, 4, dt);

    if (e.fear) {
      e.fear.until -= dt;
      const a = Math.atan2(e.pos.x - e.fear.x, e.pos.z - e.fear.z);
      e.wish = { x: Math.sin(a), z: Math.cos(a) };
      e.wishSpeed = e.spec.hunt;
      if (e.fear.until <= 0) e.fear = null;
      return;
    }

    if (e.type === 'bride') { this.brideThink(e, dt, player, d, face); return; }
    if (e.type === 'echo') { this.echoThink(e, dt, player, ctx, d, dy); return; }

    // Algı: ışık ve gürültü menzili artırır.
    const sense = e.spec.sense * (player.torch.on ? 1.25 : 0.7) * (player.noise > 0.6 ? 1.35 : player.crouch > 0.5 ? 0.5 : 0.9) * (ctx.lampOn ? 1 : 1.5);
    const aware = d < sense && (d < 9 || physics.sees({ x: e.pos.x, y: e.pos.y + 1.5, z: e.pos.z }, player.eye()));
    if (aware) {
      if (e.memory <= 0 && e.state === 'roam' && d < 30) { audio.play(e.type === 'crawler' ? 'scream' : 'moan', e.headPos(), 1.2); e.freeze = e.type === 'crawler' ? 0.5 : 0.25; }
      e.memory = 9;
    } else e.memory -= dt;
    e.state = e.memory > 0 || e.type === 'captain' ? 'hunt' : 'roam';
    if (e.freeze > 0) { e.freeze -= dt; e.yaw += angleDiff(face, e.yaw) * Math.min(1, dt * 8); return; }

    if (this.towerThink(e, dt, player, ctx, d)) return;

    const guarded = ctx.lampOn && ctx.lighthouse.local(e.pos.x, e.pos.z).r < 9.5;
    if (guarded && ctx.lighthouse.local(player.pos.x, player.pos.z).r < 8) {
      // Işığın dibine giremez: durur, kuleye bakar.
      e.yaw += angleDiff(face, e.yaw) * Math.min(1, dt * 2);
      return;
    }
    if (d < e.spec.range && Math.abs(dy) < 1.7) { e.state = 'attack'; e.timer = 0; e.struck = false; return; }
    const dir = d < 5 && Math.abs(dy) < 1 && physics.sees({ x: e.pos.x, y: e.pos.y + 0.7, z: e.pos.z }, { x: player.pos.x, y: player.pos.y + 0.7, z: player.pos.z })
      ? { x: dx / (Math.hypot(dx, dz) || 1), z: dz / (Math.hypot(dx, dz) || 1) } : nav.direction(e.pos.x, e.pos.z);
    e.wish = dir;
    const rage = ctx.lampOn ? 1 : 1.18;
    e.wishSpeed = (e.state === 'hunt' ? e.spec.hunt : e.spec.walk) * rage * (e.burn > 0.3 ? 0.42 : 1);
    if (e.type === 'crawler' && e.state === 'hunt' && dir) {
      // Zikzak yaklaşma
      const s = Math.sin(t * 2.6 + e.strafe) * clamp((d - 3) / 8) * 0.8;
      e.wish = { x: dir.x + dir.z * s, z: dir.z - dir.x * s };
    }
  }

  brideThink(e, dt, player, d, face) {
    const eye = player.eye();
    const chest = { x: e.pos.x, y: e.pos.y + 1.3, z: e.pos.z };
    const v = new THREE.Vector3(chest.x - eye.x, chest.y - eye.y, chest.z - eye.z).normalize();
    const watched = v.dot(player.look()) > 0.72 && d < 40 && this.world.physics.sees(eye, chest);
    e.state = 'hunt';
    if (watched) {
      e.frozen = true;
      e.speed = 0;
      e.vel.set(0, 0, 0);
      player.gaze = Math.max(player.gaze, clamp(1.2 - d / 16));
      return;
    }
    if (e.frozen) { e.frozen = false; if (d < 14 && Math.random() < 0.5) this.world.audio.play('creak', chest); }
    e.yaw += angleDiff(face, e.yaw) * Math.min(1, dt * 10);
    if (d < e.spec.range) { e.state = 'attack'; e.timer = WINDUP * 0.6; e.struck = false; this.world.audio.play('scream', chest); return; }
    e.wish = this.world.nav.direction(e.pos.x, e.pos.z);
    e.wishSpeed = d > 26 ? e.spec.walk : e.spec.hunt * 0.72;
  }

  /** Bir gürültüyü Yankı'lara duyurur. loud: metre cinsinden menzil. */
  noise(pos, loud) {
    for (const e of this.list) {
      if (e.type !== 'echo' || e.state === 'dead') continue;
      const d = Math.hypot(pos.x - e.pos.x, pos.z - e.pos.z);
      if (d > loud) continue;
      if (!(e.alert > 0)) this.world.audio.play('scream', e.headPos(), 0.8);
      e.alert = 6 + loud * 0.12;
      e.goal = { x: pos.x, z: pos.z };
    }
  }

  /** Kördür: ışık işlemez, yalnızca duyduğu yere gider. */
  echoThink(e, dt, player, ctx, d, dy) {
    const { hearNav, cistern } = this.world;
    const heard = player.noise > 0.75 ? 24 : player.noise > 0.22 ? 9.5 : 1.7;
    if (d < heard) this.noise(player.pos, d + 0.1);
    for (const f of ctx.flares) if (f.life > 0 && f.life < 21 && Math.random() < dt * 3) this.noise(f.pos, 30);
    e.alert = Math.max(0, (e.alert ?? 0) - dt);
    e.state = e.alert > 0 ? 'hunt' : 'roam';
    if (d < e.spec.range && Math.abs(dy) < 1.7 && (e.alert > 0 || d < 1.1)) { e.state = 'attack'; e.timer = 0; e.struck = false; return; }
    const reached = !e.goal || Math.hypot(e.goal.x - e.pos.x, e.goal.z - e.pos.z) < 1.4;
    if (reached) {
      e.listen = (e.listen ?? 0) + dt;
      if (e.listen < (e.alert > 0 ? 1.6 : 2.6)) return;
      e.listen = 0;
      // Devriyesi oyuncunun genel çevresine kayar: hep yakında bir yerdedir.
      const near = cistern.points.filter((p) => { const k = Math.hypot(p.x - player.pos.x, p.z - player.pos.z); return k > 5 && k < 24; });
      const p = near[Math.floor(Math.random() * near.length)] ?? cistern.points[0];
      e.goal = { x: p.x, z: p.z };
    }
    e.repath = (e.repath ?? 0) - dt;
    if (e.repath <= 0) { e.repath = 0.3; hearNav.update(e.goal.x, e.goal.z); }
    e.wish = hearNav.direction(e.pos.x, e.pos.z);
    if (!e.wish) { e.goal = null; return; }
    e.wishSpeed = e.alert > 0 ? e.spec.hunt : e.spec.walk;
  }

  /** Lamba sönükken kulenin merdivenini tırmanır. */
  towerThink(e, dt, player, ctx, d) {
    const L = ctx.lighthouse;
    if (e.tower) {
      if (ctx.lampOn || !L.inside(player.pos)) { e.tower = null; e.pos.copy(L.doorPos); return true; }
      const goal = player.pos.y - L.b.origin.h;
      const step = e.spec.hunt * 0.9 * dt * 0.28;
      e.tower.h += clamp(goal - e.tower.h, -step, step);
      const a = (e.tower.h / 4) * TAU;
      const p = L.b.world(Math.cos(a) * 1.9, e.tower.h, Math.sin(a) * 1.9);
      e.yaw = Math.atan2(p.x - e.pos.x, p.z - e.pos.z) || e.yaw;
      e.speed = e.spec.hunt * 0.9;
      e.pos.copy(p);
      if (d < e.spec.range + 0.2 && Math.abs(goal - e.tower.h) < 1.4) { e.state = 'attack'; e.timer = 0; e.struck = false; }
      return true;
    }
    if (!ctx.lampOn && L.inside(player.pos) && Math.hypot(e.pos.x - L.doorPos.x, e.pos.z - L.doorPos.z) < 2.4) { e.tower = { h: 0.05 }; return true; }
    return false;
  }

  /** Son gece, lamba söndürülünce: kimse saldırmaz, şapele yürürler. */
  mourn(e, dt, ctx, player) {
    e.attack = damp(e.attack, 0, 3, dt);
    e.cower = damp(e.cower, 0, 3, dt);
    e.tower = null;
    const g = ctx.gather;
    const slot = (this.list.indexOf(e) / Math.max(1, this.list.length)) * TAU;
    const tx = g.x + Math.cos(slot) * 7, tz = g.z + Math.sin(slot) * 7;
    const dx = tx - e.pos.x, dz = tz - e.pos.z, d = Math.hypot(dx, dz);
    e.state = 'roam';
    if (d < 1.2) { e.yaw += angleDiff(Math.atan2(g.x - e.pos.x, g.z - e.pos.z), e.yaw) * Math.min(1, dt * 2); return; }
    e.wish = { x: dx / d, z: dz / d };
    e.wishSpeed = 1.5;
    void player;
  }

  move(e, dt) {
    if (e.tower) return;
    const { physics, lighthouse } = this.world;
    const target = e.wish ? e.wishSpeed : 0;
    const stop = e.stun > 0 || e.state === 'attack';
    e.speed = damp(e.speed, stop ? 0 : target, 5, dt);
    if (e.wish && !stop) {
      const want = Math.atan2(e.wish.x, e.wish.z);
      e.yaw += angleDiff(want, e.yaw) * Math.min(1, dt * (e.spec.crawl ? 9 : 5));
      e.pos.x += Math.sin(e.yaw) * e.speed * dt;
      e.pos.z += Math.cos(e.yaw) * e.speed * dt;
    }
    for (const o of this.list) {
      if (o === e || o.state === 'dead') continue;
      const dx = e.pos.x - o.pos.x, dz = e.pos.z - o.pos.z, d = Math.hypot(dx, dz), min = e.spec.radius + o.spec.radius + 0.25;
      if (d > 0.001 && d < min) { e.pos.x += (dx / d) * (min - d) * 0.5; e.pos.z += (dz / d) * (min - d) * 0.5; }
    }
    e.strideLeft = (e.strideLeft ?? 1) - e.speed * dt;
    if (e.strideLeft <= 0 && e.dist < 26) {
      e.strideLeft = e.type === 'captain' ? 1.7 : e.spec.crawl ? 0.8 : 0.95;
      this.world.audio.footfall(e.pos, e.type === 'captain' ? 2.6 : e.type === 'bloated' ? 1.6 : e.type === 'bride' ? 0.5 : 1, e.spec.crawl);
    }
    physics.resolve(e.pos, e.spec.radius * 0.8, 1.5);
    lighthouse.resolve(e.pos, e.spec.radius);
    const g = physics.ground(e.pos.x, e.pos.z, e.pos.y + 0.4);
    e.pos.y = damp(e.pos.y, g, 14, dt);
  }

  pose(e, dt, t, fading = false) {
    const m = e.model;
    const rise = e.state === 'rise' ? 1 - clamp(e.timer / 2.4) : 0;
    if (!fading) { m.root.position.copy(e.pos); m.root.position.y -= rise * rise * (e.height * 0.95); m.uniforms.uBurn.value = e.burn; }
    m.root.rotation.y = e.yaw;
    if (e.frozen) return;
    const blink = Math.sin(t * 0.7 + m.seed) > 0.985 ? 0.05 : 1;
    if (!fading) m.eyeMat.color.copy(m.eyeColor).multiplyScalar(blink * (e.state === 'hunt' || e.state === 'attack' ? 1 : 0.55));
    m.animate(dt, t, { speed: e.speed, crawl: e.spec.crawl ?? 0, attack: Math.max(0, e.attack), cower: e.cower, reach: e.state === 'hunt' && e.dist < 7 ? clamp((7 - e.dist) / 4) * 0.7 : 0 });
  }
}
