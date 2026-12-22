// Sahneyi kurar: ada, yapılar, bitkiler, ışıklar, hava. Işık havuzu burada.
import * as THREE from 'three';
import { buildStructures } from './buildings.js';
import { plantIsland } from './flora.js';
import { CISTERN, buildCistern } from './cistern.js';
import { Fauna } from './fauna.js';
import { Lighthouse } from './lighthouse.js';
import { Nav } from './nav.js';
import { createOcean } from './ocean.js';
import { Particles } from './particles.js';
import { Physics } from './physics.js';
import { U } from './shared.js';
import { createSky } from './sky.js';
import { Terrain, createGrass } from './terrain.js';
import { tex } from './textures.js';
import { clamp, damp, noise2 } from './util.js';
import { SHIP, buildShip } from './ship.js';
import { Weather } from './weather.js';

const POOL = 5;

/** Onlarca ışık kaynağından yalnızca en yakın birkaçını gerçek ışığa dönüştürür. */
class LightPool {
  constructor(scene) {
    this.sources = [];
    this.pool = Array.from({ length: POOL }, () => { const l = new THREE.PointLight(0xffffff, 0, 10, 1.7); scene.add(l); return { l, src: null }; });
  }

  update(dt, t, eye) {
    const ranked = this.sources.map((s) => ({ s, d: s.pos.distanceTo(eye) - (s.priority ? 25 : 0) })).filter((r) => r.d < 75).sort((a, b) => a.d - b.d).slice(0, POOL).map((r) => r.s);
    for (const p of this.pool) if (p.src && !ranked.includes(p.src)) { p.l.intensity = damp(p.l.intensity, 0, 14, dt); if (p.l.intensity < 0.05) p.src = null; }
    for (const s of ranked) {
      if (this.pool.some((p) => p.src === s)) continue;
      const free = this.pool.find((p) => !p.src);
      if (free) { free.src = s; free.l.intensity = 0; free.l.color.set(s.color); free.l.distance = s.range; }
    }
    this.pool.forEach((p, i) => {
      if (!p.src || !ranked.includes(p.src)) return;
      p.l.position.copy(p.src.pos);
      const f = 1 - (p.src.flicker ?? 0) * (0.5 + 0.5 * Math.sin(t * 13 + i * 3)) * noise2(t * 9, i * 5) * 1.6;
      p.l.intensity = damp(p.l.intensity, p.src.intensity * f, 16, dt);
    });
  }
}

export class World {
  constructor(quality) {
    this.quality = quality;
    this.scene = new THREE.Scene();
    this.lights = new LightPool(this.scene);
  }

  async build(step) {
    const { scene, quality } = this;
    U.uNoise.value = tex.noise;
    await step('Ada yükseliyor');
    this.terrain = new Terrain();
    this.physics = new Physics(this.terrain);
    scene.add(this.terrain.mesh);
    await step('Fener örülüyor');
    this.lighthouse = new Lighthouse(scene, this.physics);
    const places = buildStructures(scene, this.physics);
    this.spots = places.spots; this.bell = places.bell; this.safe = places.safe;
    this.lights.sources.push(...places.lights);
    const lh = this.lighthouse.b;
    Object.assign(this.spots, { lamp: this.lighthouse.b.world(0.9, 21.0, 0.5), lampLetter: lh.world(-0.2, 20.03, 2.1), towerBase: this.lighthouse.doorPos.clone() });
    this.lights.sources.push({ pos: lh.world(0.9, 2.6, -1.6), color: 0xff9a48, intensity: 5, range: 9, flicker: 0.2 }, { pos: lh.world(-1.2, 11, 1.2), color: 0xff9a48, intensity: 5, range: 10, flicker: 0.2 });
    this.lampGlow = { pos: lh.world(0, 21.9, 0), color: 0xffc27a, intensity: 0, range: 14, flicker: 0.03 };
    this.lights.sources.push(this.lampGlow);
    await step('Orman kuruyor');
    this.flora = plantIsland(scene, this.terrain, this.physics, quality);
    this.grass = createGrass(quality.grass);
    this.ocean = createOcean();
    this.sky = createSky();
    scene.add(this.grass, this.ocean, this.sky);
    this.weather = new Weather(scene, quality);
    this.particles = new Particles(scene);
    this.moon = new THREE.DirectionalLight(0xffffff, 1);
    this.moon.castShadow = quality.moonShadow > 0;
    this.moon.shadow.mapSize.setScalar(Math.max(quality.moonShadow, 16));
    Object.assign(this.moon.shadow.camera, { left: -42, right: 42, top: 42, bottom: -42, near: 1, far: 220 });
    this.moon.shadow.bias = -0.0008; this.moon.shadow.normalBias = 0.12;
    this.hemi = new THREE.HemisphereLight(0x6f86a0, 0x1c1a16, 0.3);
    scene.add(this.moon, this.moon.target, this.hemi);
    this.lighthouse.spot.castShadow = quality.beamShadow > 0;
    this.lighthouse.spot.shadow.mapSize.setScalar(Math.max(quality.beamShadow, 16));
    this.lighthouse.spot.shadow.camera.far = 170;
    await step('Yollar çiziliyor');
    this.islandNav = new Nav(this.terrain, this.physics, (x, z) => this.lighthouse.blocksCell(x, z));
    this.nav = this.islandNav;
    await step('Sarnıç doluyor');
    this.cistern = buildCistern(scene, this.physics);
    Object.assign(this.spots, this.cistern.spots);
    const area = { size: 92, x: CISTERN.x, z: CISTERN.z };
    this.cisternNav = new Nav(this.terrain, this.physics, undefined, area);
    this.hearNav = new Nav(this.terrain, this.physics, undefined, area);
    this.ship = buildShip(scene, this.physics);
    this.ship.reset();
    Object.assign(this.spots, this.ship.spots);
    this.zoneLights = { cistern: this.cistern.lights, meltem: this.ship.lights };
    this.fauna = new Fauna(scene, this.spots, this.physics, this.lighthouse.lampPos);
    this.surface = [this.terrain.mesh, this.grass, this.ocean, this.sky];
    this.moonDir = new THREE.Vector3(-0.42, 0.52, -0.74).normalize();
  }

  /** Gecenin havasını ve gök renklerini uygular. */
  applyNight(n, post) {
    const s = n.sky;
    const o = this.ocean.material.uniforms, k = this.sky.material.uniforms, p = post.shared;
    this.night = n;
    k.uLow.value.setRGB(...s.low); k.uHigh.value.setRGB(...s.high); k.uCloud.value = s.cloud; k.uStars.value = s.stars;
    const moon = new THREE.Color(...s.moon);
    k.uMoonColor.value.copy(moon).multiplyScalar(1.3); k.uMoonDir.value.copy(this.moonDir); k.uDawn.value = 0;
    o.uSkyLow.value.setRGB(...s.low); o.uSkyHigh.value.setRGB(...s.high); o.uMoonDir.value.copy(this.moonDir);
    o.uMoonColor.value.copy(moon).multiplyScalar(s.moonLight); o.uSwell.value = n.swell;
    this.moon.color.copy(moon); this.baseMoon = s.moonLight * 0.62; this.moon.intensity = this.baseMoon;
    this.hemi.color.setRGB(s.low[0], s.low[1], s.low[2]).multiplyScalar(9); this.hemi.groundColor.setRGB(...s.fog).multiplyScalar(3); this.baseHemi = 0.95;
    this.hemi.intensity = this.baseHemi;
    p.uFogColor.value.setRGB(...s.fog); p.uFogMoon.value.copy(moon).multiplyScalar(0.05 * s.moonLight); p.uMoonDir.value.copy(this.moonDir);
    p.uFogDensity.value = n.fogDensity; p.uMistColor.value.setRGB(...s.fog).multiplyScalar(1.5);
    U.uWind.value = n.wind; U.uWet.value = n.wet ?? 0; U.uSnow.value = n.snowCover ?? 0;
    this.snowCover = !!n.snowCover;
    this.weather.set({ rain: n.rain ?? 0, snow: n.snow ?? 0, storm: n.storm ?? 0 });
    for (const w of [this.weather.rain, this.weather.snow]) w.material.uniforms.uAmbient.value.setRGB(...s.low).multiplyScalar(1.1);
    this.dawn = 0;
  }

  /** Yüzey ile yeraltı arasında geçiş: görünmeyen tarafın çizim maliyeti sıfırdır. */
  setZone(zone, post) {
    const below = zone === 'cistern', afloat = zone === 'meltem';
    this.below = below;
    this.afloat = afloat;
    for (const o of this.surface) o.visible = !below;
    this.terrain.mesh.visible = this.grass.visible = !zone;
    this.ship.group.visible = afloat;
    const sea = this.ocean.material.uniforms;
    sea.uCenter.value.set(afloat ? SHIP.x : 0, afloat ? SHIP.z : 0);
    sea.uLevel.value = 0;
    this.cistern.group.visible = below;
    this.fauna.setVisible(!zone);
    this.nav = below ? this.cisternNav : this.islandNav;
    const own = Object.values(this.zoneLights).flat();
    this.lights.sources = this.lights.sources.filter((l) => !own.includes(l)).concat(this.zoneLights[zone] ?? []);
    if (below) {
      this.baseMoon = 0;
      this.baseHemi = 0.5;
      this.hemi.color.setRGB(0.2, 0.3, 0.3);
      this.hemi.groundColor.setRGB(0.04, 0.08, 0.075);
      post.shared.uFogHeight.value = 1.2;
      post.shared.uFogColor.value.setRGB(0.012, 0.026, 0.026);
      post.shared.uMistColor.value.setRGB(0.02, 0.042, 0.04);
      post.shared.uFogDensity.value = 0.02;
    } else {
      post.shared.uFogHeight.value = 3;
      this.applyNight(this.night, post);
    }
  }

  setDawn(v, post) {
    if (this.below) return;
    this.dawn = v;
    this.sky.material.uniforms.uDawn.value = v;
    const low = this.night.sky.low, fog = this.night.sky.fog;
    const mix = (a, b) => a + (b - a) * v;
    this.ocean.material.uniforms.uSkyLow.value.setRGB(mix(low[0], 0.42), mix(low[1], 0.3), mix(low[2], 0.26));
    post.shared.uFogColor.value.setRGB(mix(fog[0], 0.2), mix(fog[1], 0.17), mix(fog[2], 0.17));
    this.hemi.intensity = this.baseHemi + v * 1.2;
    this.hemi.color.setRGB(mix(low[0] * 9, 0.75), mix(low[1] * 9, 0.62), mix(low[2] * 9, 0.6));
  }

  update(dt, t, camera, player, post, frame) {
    const L = this.lighthouse;
    U.uTime.value = t;
    U.uPlayer.value.copy(camera.position);
    U.uPlayer.value.y = 0;
    const torch = player ? { position: player.spot.position, direction: player.torchDir ?? new THREE.Vector3(0, 0, -1), power: player.torch.power ?? 0 } : { position: camera.position, direction: new THREE.Vector3(0, -1, 0), power: 0 };
    const indoors = player ? this.indoors(player.pos) : false;
    this.weather.update(dt, torch, indoors);
    if (this.below) this.cistern.update(dt);
    else if (this.afloat) { if (player) this.ship.update(dt, t, player, this.particles, this.audio); this.ocean.material.uniforms.uLevel.value = this.ship.seaLevel(); }
    else this.fauna.update(t, camera.position, L.power, (pos) => { this.audio?.play('crows', pos); this.onStartle?.(pos); });
    L.updateGlare(camera);
    this.lampGlow.intensity = L.power * 16;
    this.lights.update(dt, t, camera.position);
    this.particles.update(dt, U.uWind.value, post.main.height);
    // Ay gölgesi: doku ızgarasına oturtulur ki titremesin.
    const texel = 84 / Math.max(this.quality.moonShadow, 16);
    const c = new THREE.Vector3(Math.round(camera.position.x / texel) * texel, 6, Math.round(camera.position.z / texel) * texel);
    this.moon.target.position.copy(c);
    this.moon.position.copy(c).addScaledVector(this.moonDir, 110);
    this.moon.intensity = this.baseMoon * (1 - this.dawn * 0.6) + U.uFlash.value * 2.1;
    this.hemi.intensity = Math.max(this.hemi.intensity * 0, this.baseHemi + this.dawn * 1.2) + U.uFlash.value * 0.8;
    const o = this.ocean.material.uniforms, p = post.shared;
    for (const u of [o]) { u.uBeamPos.value.copy(L.lampPos); u.uBeamDir.value.copy(L.direction); u.uBeamPower.value = L.power; u.uTorchPos.value.copy(torch.position); u.uTorchDir.value.copy(torch.direction); u.uTorchPower.value = torch.power; }
    p.uBeamPos.value.copy(L.lampPos); p.uBeamDir.value.copy(L.direction); p.uBeamPower.value = L.power; p.uBeamCos.value = Math.cos(0.2);
    p.uTorchPos.value.copy(torch.position); p.uTorchDir.value.copy(torch.direction); p.uTorchPower.value = torch.power; p.uTorchCos.value = player ? Math.cos(player.spot.angle) : 0.9;
    if (this.bell) {
      this.bell.swing = Math.max(0, this.bell.swing - dt * 0.28);
      this.bell.mesh.rotation.x = Math.sin(t * 4.2) * this.bell.swing * 0.75;
    }
    void frame; void clamp;
  }

  indoors(pos) {
    if (this.below) return true;
    if (this.afloat) return this.ship.inCabin(pos);
    if (this.lighthouse.inside(pos)) return true;
    return this.safe.some((s) => s.kind === 'house' && Math.hypot(pos.x - s.pos.x, pos.z - s.pos.z) < s.r);
  }
}
