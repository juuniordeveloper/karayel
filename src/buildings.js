// Ada üzerindeki mekânlar. Her fonksiyon ağları ekler, ışık kaynaklarını ve etkileşim noktalarını döndürür.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { POI } from './layout.js';
import { material, tex, textTexture } from './textures.js';
import { TAU, boxGeo, makeRng, noise2 } from './util.js';

const WARM = 0xff9a48;
const CANDLE = 0xff8a3a;
const glowMat = (r, g, b) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b) });

/** Çerçeveli, içeriden ışıyan pencere. */
function windowUnit(b, axis, x, y, z, w, h, mat) {
  const t = 0.05;
  const along = (a, yy, ww, hh) => (axis === 'x' ? b.box('wood', ww, hh, 0.14, x + a, yy, z) : b.box('wood', 0.14, hh, ww, x, yy, z + a));
  along(0, y - h / 2, w + 0.2, 0.09); along(0, y + h / 2, w + 0.1, 0.08);
  along(-w / 2, y, 0.08, h); along(w / 2, y, 0.08, h); along(0, y, 0.045, h); along(0, y, w, 0.045);
  b.add(mat, axis === 'x' ? new THREE.BoxGeometry(w, h, t * 0.4).translate(x, y, z) : new THREE.BoxGeometry(t * 0.4, h, w).translate(x, y, z));
}

function buildHouse(ctx) {
  const b = new Builder(ctx.physics, POI.house);
  const W = 8.4, D = 6.6, H = 2.75;
  const pane = new THREE.MeshPhysicalMaterial({ color: 0x9fb4b8, transparent: true, opacity: 0.18, roughness: 0.15, depthWrite: false });
  b.box('stone', W + 0.5, 0.5, D + 0.5, 0, -0.2, 0);
  b.box('wood', W - 0.3, 0.06, D - 0.3, 0, 0.06, 0);
  b.platform(0, 0, W / 2, D / 2, 0.1);
  b.wall('plaster', 'x', W, H, 0.24, 0, D / 2, [{ at: -1.9, w: 1.3, y0: 0, y1: 2.15 }, { at: 1.7, w: 1.2, y0: 0.95, y1: 2.0 }]);
  b.wall('plaster', 'x', W, H, 0.24, 0, -D / 2, [{ at: 0.2, w: 1.2, y0: 0.95, y1: 2.0 }]);
  b.wall('plaster', 'z', D, H, 0.24, -W / 2, 0, [{ at: 0, w: 1.1, y0: 0.95, y1: 2.0 }]);
  b.wall('plaster', 'z', D, H, 0.24, W / 2, 0);
  windowUnit(b, 'x', 1.7, 1.475, D / 2, 1.2, 1.05, pane);
  windowUnit(b, 'x', 0.2, 1.475, -D / 2, 1.2, 1.05, pane);
  windowUnit(b, 'z', -W / 2, 1.475, 0, 1.1, 1.05, pane);
  b.gable('roof', W, D, H, 2.1, 0.5);
  b.gableWall('wood', W, H, 2.1, D / 2 - 0.02);
  b.gableWall('wood', W, H, 2.1, -D / 2 + 0.02);
  for (const z of [-2.2, 0, 2.2]) b.box('wood', W, 0.18, 0.18, 0, H - 0.05, z);
  // Açık kapı
  const door = boxGeo(1.2, 2.1, 0.07, 0.6, 0, 0).rotateY(2.0);
  b.add('wood', door.translate(-2.52, 1.12, D / 2 + 0.05));
  // Baca ve soba
  b.box('stone', 0.75, 5.6, 0.7, W / 2 - 0.55, 2.7, -1.6, { solid: true });
  b.cyl('metal', 0.36, 0.33, 0.85, W / 2 - 1.35, 0.55, -1.6, { solid: true });
  b.cyl('metal', 0.08, 0.08, 1.7, W / 2 - 1.35, 1.8, -1.6, { seg: 8 });
  b.box(glowMat(5, 1.6, 0.35), 0.02, 0.2, 0.3, W / 2 - 1.71, 0.5, -1.6);
  // Yatak
  b.box('wood', 1.05, 0.32, 2.05, -W / 2 + 0.75, 0.3, -D / 2 + 1.25, { solid: true });
  const cloth = new THREE.MeshStandardMaterial({ color: 0x5b5348, roughness: 1, normalMap: tex.sand.normalMap });
  const sheet = new THREE.MeshStandardMaterial({ color: 0x8f887a, roughness: 1, normalMap: tex.skin.normalMap });
  b.box(cloth, 1.0, 0.16, 1.45, -W / 2 + 0.75, 0.52, -D / 2 + 1.5);
  b.box(sheet, 0.98, 0.12, 1.95, -W / 2 + 0.75, 0.46, -D / 2 + 1.25);
  b.box(sheet, 0.62, 0.14, 0.36, -W / 2 + 0.75, 0.6, -D / 2 + 0.45);
  b.box('wood', 1.05, 0.9, 0.07, -W / 2 + 0.75, 0.5, -D / 2 + 0.2);
  // Masa, sandalye, kâğıtlar
  b.box('wood', 1.7, 0.07, 0.85, 0.2, 0.82, -D / 2 + 0.75);
  for (const [x, z] of [[-0.55, 0.4], [0.95, 0.4], [-0.55, 1.1], [0.95, 1.1]]) b.box('wood', 0.07, 0.78, 0.07, x, 0.42, -D / 2 + z);
  b.solid(0.2, -D / 2 + 0.75, 0.85, 0.42, 0, 0.9);
  b.box('wood', 0.42, 0.05, 0.42, 0.3, 0.5, -D / 2 + 1.55, { rotY: 0.4 });
  b.box('wood', 0.42, 0.55, 0.05, 0.38, 0.8, -D / 2 + 1.74, { rotY: 0.4 });
  for (const [x, z] of [[0.14, 1.4], [0.48, 1.4], [0.14, 1.72], [0.48, 1.72]]) b.box('wood', 0.045, 0.45, 0.045, x, 0.27, -D / 2 + z);
  // Raf + konserveler
  for (const y of [1.25, 1.7]) b.box('wood', 0.28, 0.04, 1.8, W / 2 - 0.3, y, 1.5);
  const rng = makeRng(4);
  for (let i = 0; i < 16; i++) b.cyl('metal', 0.05, 0.05, 0.12 + rng() * 0.08, W / 2 - 0.28 + rng() * 0.06, (i % 2 ? 1.72 : 1.27) + 0.08, 0.75 + (i / 16) * 1.5, { seg: 10 });
  b.box('wood', 0.6, 0.85, 1.7, W / 2 - 0.45, 0.45, 1.5, { solid: true });
  // Telsiz
  const dark = new THREE.MeshStandardMaterial({ color: 0x26292a, roughness: 0.5, metalness: 0.4, normalMap: tex.metal.normalMap });
  b.box(dark, 0.42, 0.34, 0.62, W / 2 - 0.45, 1.05, 1.2);
  b.box(glowMat(1.6, 0.8, 0.2), 0.01, 0.08, 0.3, W / 2 - 0.665, 1.12, 1.2);
  for (const z of [1.0, 1.2, 1.4]) b.cyl('metal', 0.03, 0.03, 0.03, W / 2 - 0.67, 0.98, z, { rz: Math.PI / 2, seg: 10 });
  // Halı, tablo, deniz haritası
  const rug = new THREE.MeshStandardMaterial({ color: 0x4e211c, roughness: 1, map: tex.ground.map });
  b.box(rug, 2.6, 0.02, 1.8, -0.3, 0.1, 0.6);
  const chart = new THREE.MeshStandardMaterial({ map: seaChart(), roughness: 1 });
  b.add(chart, new THREE.PlaneGeometry(1.5, 1.05).translate(-2.0, 1.65, -D / 2 + 0.135));
  // Asılı fener
  b.cyl('metal', 0.01, 0.01, 0.45, -0.3, H - 0.35, 0.4, { seg: 4 });
  b.cyl('metal', 0.1, 0.03, 0.08, -0.3, H - 0.6, 0.4, { seg: 10 });
  b.cyl(glowMat(7, 3.6, 1.1), 0.05, 0.05, 0.16, -0.3, H - 0.73, 0.4, { seg: 8 });
  b.cyl('metal', 0.09, 0.09, 0.05, -0.3, H - 0.84, 0.4, { seg: 10 });
  // Dış: odun yığını, varil, bank
  for (let i = 0; i < 18; i++) b.cyl('bark', 0.1, 0.1, 0.8, W / 2 + 0.6, 0.12 + (i % 3) * 0.2, -2.2 + Math.floor(i / 3) * 0.24, { rz: Math.PI / 2, seg: 7 });
  b.solid(W / 2 + 0.6, -1.6, 0.45, 0.8, 0, 0.7);
  b.cyl('metal', 0.3, 0.3, 0.9, -W / 2 - 0.5, 0.45, D / 2 - 0.5, { solid: true });
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(-0.3, H - 0.75, 0.4), color: WARM, intensity: 9, range: 13, flicker: 0.08 });
  ctx.lights.push({ pos: b.world(W / 2 - 1.9, 0.6, -1.6), color: 0xff5a1c, intensity: 4, range: 6, flicker: 0.4 });
  ctx.safe.push({ pos: b.world(0, 0, 0), r: 4.2, kind: 'house' });
  Object.assign(ctx.spots, {
    bed: b.world(-W / 2 + 1.7, 0.1, -D / 2 + 1.4), bedLook: b.world(0.2, 1.0, -D / 2 + 0.7),
    table: b.world(0.45, 0.88, -D / 2 + 0.72), table2: b.world(-0.25, 0.88, -D / 2 + 0.7), radio: b.world(W / 2 - 0.7, 1.05, 1.2),
    houseDoor: b.world(-1.9, 0, D / 2 + 1.4), shelf: b.world(W / 2 - 0.5, 0.92, 1.95), bedside: b.world(-W / 2 + 1.0, 0.7, -D / 2 + 1.7),
    porch: b.world(0.6, 0.02, D / 2 + 1.2),
  });
}

function seaChart() {
  const c = Object.assign(document.createElement('canvas'), { width: 512, height: 360 });
  const g = c.getContext('2d');
  g.fillStyle = '#b3a37d'; g.fillRect(0, 0, 512, 360);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(70,45,20,${Math.random() * 0.08})`; g.beginPath(); g.arc(Math.random() * 512, Math.random() * 360, Math.random() * 22, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(50,40,30,.45)';
  for (let i = 0; i < 512; i += 43) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 360); g.stroke(); }
  for (let i = 0; i < 360; i += 43) { g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  for (let k = 0; k < 5; k++) {
    g.beginPath();
    for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const r = 46 + k * 19 + noise2(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5) * 34; g.lineTo(250 + Math.cos(a) * r * 1.15, 180 + Math.sin(a) * r); }
    g.fillStyle = k === 0 ? 'rgba(84,68,40,.55)' : 'transparent'; if (k === 0) g.fill(); g.stroke();
  }
  g.fillStyle = '#3a2417'; g.font = '30px Forum, serif'; g.fillText('KUZGUN ADASI', 30, 44);
  g.font = '16px Forum, serif'; g.fillText('Karadeniz · 42 kulaç', 32, 68);
  g.strokeStyle = '#7a1b12'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(388, 205); g.lineTo(412, 229); g.moveTo(412, 205); g.lineTo(388, 229); g.stroke();
  g.fillStyle = '#7a1b12'; g.font = '26px Caveat, cursive'; g.fillText('Meltem — 41 can', 340, 262);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildShed(ctx) {
  const b = new Builder(ctx.physics, POI.shed);
  const W = 5.4, D = 4.6, H = 2.6;
  b.box('stone', W + 0.3, 0.4, D + 0.3, 0, -0.17, 0);
  b.platform(0, 0, W / 2, D / 2, 0.03);
  b.wall('wood', 'x', W, H, 0.14, 0, D / 2, [{ at: 0, w: 1.9, y0: 0, y1: 2.2 }]);
  b.wall('wood', 'x', W, H, 0.14, 0, -D / 2);
  b.wall('wood', 'z', D, H, 0.14, -W / 2, 0, [{ at: 0, w: 0.8, y0: 1.2, y1: 1.9 }]);
  b.wall('wood', 'z', D, H, 0.14, W / 2, 0);
  b.gable('metal', W, D, H, 1.0, 0.35);
  b.gableWall('wood', W, H, 1.0, D / 2 - 0.05, 0.12);
  b.gableWall('wood', W, H, 1.0, -D / 2 + 0.05, 0.12);
  const doorL = boxGeo(0.95, 2.15, 0.07, -0.47, 0, 0).rotateY(-1.9);
  b.add('wood', doorL.translate(-0.95, 1.1, D / 2 + 0.08));
  // Jeneratör
  b.box('metal', 1.9, 0.25, 0.95, -0.5, 0.2, -1.3);
  b.box('metal', 0.9, 0.7, 0.75, -0.95, 0.65, -1.3);
  b.cyl('metal', 0.33, 0.33, 0.8, 0.05, 0.65, -1.3, { rz: Math.PI / 2, seg: 20 });
  b.cyl('metal', 0.44, 0.44, 0.08, 0.5, 0.65, -1.3, { rz: Math.PI / 2, seg: 24 });
  b.cyl('metal', 0.05, 0.05, 1.8, -1.2, 1.9, -1.45, { seg: 8 });
  for (let i = 0; i < 5; i++) b.box('metal', 0.92, 0.04, 0.8, -0.95, 0.42 + i * 0.13, -1.3);
  b.solid(-0.4, -1.3, 1.0, 0.5, 0, 1.2);
  const panel = new THREE.MeshStandardMaterial({ color: 0x34423c, roughness: 0.55, metalness: 0.4, normalMap: tex.metal.normalMap });
  b.box(panel, 0.7, 0.9, 0.18, 1.5, 1.45, -D / 2 + 0.16);
  // Variller ve raf
  for (const [x, z] of [[2.1, 1.3], [2.1, 0.6], [1.5, 1.5]]) b.cyl('metal', 0.3, 0.3, 0.92, x, 0.48, z, { solid: true, seg: 18 });
  for (const y of [0.5, 1.1, 1.7]) b.box('wood', 0.45, 0.05, 2.6, -W / 2 + 0.33, y, 0.6);
  for (const z of [-0.65, 1.85]) b.box('wood', 0.42, 1.75, 0.06, -W / 2 + 0.33, 0.9, z);
  b.solid(-W / 2 + 0.33, 0.6, 0.24, 1.3, 0, 1.8);
  bulbLamp(b, 0, H - 0.35, 0.3);
  const state = { on: false };
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(0, H - 0.5, 0.3), color: WARM, intensity: 6, range: 10, flicker: 0.15 });
  ctx.generator = state;
  Object.assign(ctx.spots, {
    generator: b.world(1.5, 1.4, -D / 2 + 0.3), shedShelf: b.world(-W / 2 + 0.35, 0.56, 1.2), shedShelf2: b.world(-W / 2 + 0.35, 1.16, 0.3),
    shedFloor: b.world(0.9, 0.05, 0.9), shedOut: b.world(-W / 2 - 0.9, 0.02, 0.6), shedDoor: b.world(0, 0, D / 2 + 1.5),
  });
}

function bulbLamp(b, x, y, z) {
  b.cyl('metal', 0.12, 0.03, 0.1, x, y + 0.12, z, { seg: 10 });
  b.add(glowMat(6, 3.2, 1.1), new THREE.SphereGeometry(0.055, 10, 8).translate(x, y, z));
}

function candle(b, ctx, x, y, z, lit = true) {
  const wax = new THREE.MeshStandardMaterial({ color: 0xc9bfa2, roughness: 0.6, emissive: 0xff7a22, emissiveIntensity: lit ? 0.25 : 0 });
  b.cyl(wax, 0.035, 0.03, 0.16, x, y + 0.08, z, { seg: 8 });
  if (lit) b.add(glowMat(9, 4, 1), new THREE.SphereGeometry(0.022, 8, 6).scale(1, 2, 1).translate(x, y + 0.2, z));
}

function buildChapel(ctx) {
  const b = new Builder(ctx.physics, POI.chapel);
  const W = 6.6, D = 10.5, H = 3.9;
  b.box('stone', W + 0.6, 0.5, D + 0.6, 0, -0.21, 0);
  b.platform(0, 0, W / 2 + 0.2, D / 2 + 0.2, 0.05);
  b.wall('stone', 'x', W, H, 0.4, 0, D / 2, [{ at: 0, w: 1.7, y0: 0, y1: 2.6 }]);
  b.wall('stone', 'x', W, H, 0.4, 0, -D / 2, [{ at: 0, w: 0.9, y0: 1.7, y1: 3.4 }]);
  for (const s of [-1, 1]) b.wall('stone', 'z', D, H, 0.4, s * W / 2, 0, [-3, 0, 3].map((at) => ({ at, w: 0.75, y0: 1.4, y1: 3.0 })));
  const stained = [glowMat(0.05, 0.12, 0.2), glowMat(0.2, 0.05, 0.03), glowMat(0.06, 0.14, 0.07)];
  for (const s of [-1, 1]) [-3, 0, 3].forEach((z, i) => windowUnit(b, 'z', s * W / 2, 2.2, z, 0.75, 1.6, stained[i]));
  windowUnit(b, 'x', 0, 2.55, -D / 2, 0.9, 1.7, stained[1]);
  // Yarısı çökmüş çatı
  b.gable('roof', W, D, H, 2.9, 0.4, [[-D / 2 - 0.4, -1.2], [1.0, 1.9], [2.6, D / 2 + 0.4]]);
  b.gableWall('stone', W, H, 2.9, D / 2, 0.4);
  b.gableWall('stone', W, H, 2.9, -D / 2, 0.4);
  for (const z of [-3.6, -1.2, 1.2, 3.6]) {
    b.box('wood', W, 0.2, 0.2, 0, H, z);
    b.beam('wood', [-W / 2, H, z], [0, H + 2.75, z], 0.16);
    b.beam('wood', [W / 2, H, z], [0, H + 2.75, z], 0.16);
  }
  b.beam('wood', [1.6, 0.1, 0.6], [2.9, 3.6, -0.6], 0.2);
  b.box('wood', 1.8, 0.1, 1.1, 1.7, 0.22, 0.5, { rotY: 0.7 });
  // Çan kulesi
  const tz = D / 2 + 1.5;
  for (const [x, z] of [[-2.7, tz - 0.9], [-1.3, tz - 0.9], [-2.7, tz + 0.5], [-1.3, tz + 0.5]]) b.box('stone', 0.36, 7.2, 0.36, x, 3.5, z, { solid: true });
  b.box('stone', 1.9, 0.3, 1.9, -2.0, 7.2, tz - 0.2);
  b.cyl('roof', 1.5, 0.05, 1.8, -2.0, 8.2, tz - 0.2, { seg: 4 });
  b.box('wood', 1.7, 0.16, 0.16, -2.0, 6.55, tz - 0.2);
  // Sıralar
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      if (s === 1 && i === 1) continue;
      const z = 2.9 - i * 1.35, x = s * 1.75, r = (noise2(i * 3, s + 4) - 0.5) * 0.4;
      b.box('wood', 1.9, 0.07, 0.42, x, 0.5, z, { rotY: r });
      b.box('wood', 1.9, 0.5, 0.06, x, 0.78, z + 0.2, { rotY: r });
      for (const e of [-0.8, 0.8]) b.box('wood', 0.07, 0.48, 0.4, x + e, 0.27, z);
      b.solid(x, z, 0.95, 0.25, 0, 1, r);
    }
  }
  // Sunak
  b.box('stone', 2.2, 0.95, 0.8, 0, 0.5, -D / 2 + 1.3, { solid: true });
  b.box('stone', 2.5, 0.1, 1.0, 0, 1.02, -D / 2 + 1.3);
  b.box('wood', 0.1, 1.5, 0.1, 0, 1.8, -D / 2 + 0.75);
  b.box('wood', 0.8, 0.1, 0.1, 0, 2.15, -D / 2 + 0.75);
  for (const x of [-1.05, -0.88, -0.7, 0.75, 0.98]) candle(b, ctx, x, 1.07, -D / 2 + 1.2 + noise2(x * 9, 2) * 0.3);
  for (const [x, z] of [[-2.9, -4.3], [-2.75, -4.6], [2.8, -4.4]]) candle(b, ctx, x, 0.05, z);
  b.finish(ctx.scene);
  // Çan (ayrı: sallanır)
  const profile = [[0.02, 0.62], [0.16, 0.6], [0.24, 0.48], [0.27, 0.2], [0.34, 0.02], [0.46, -0.1], [0.44, -0.12], [0.3, 0.02]].map((p) => new THREE.Vector2(...p));
  const bell = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), material('metal', { color: 0xb08a4a, side: THREE.DoubleSide }));
  bell.position.set(-2.0, 5.85, tz - 0.2);
  bell.castShadow = true;
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 4.6, 6), material('sand', { color: 0x9a8a66 }));
  rope.position.set(-2.0, 3.4, tz - 0.2);
  b.group.add(bell, rope);
  ctx.bell = { mesh: bell, swing: 0, pos: b.world(-2, 6, tz - 0.2) };
  ctx.lights.push({ pos: b.world(0, 1.6, -D / 2 + 1.5), color: CANDLE, intensity: 6, range: 10, flicker: 0.35 });
  ctx.safe.push({ pos: b.world(0, 0, -D / 2 + 2.4), r: 2.6, kind: 'chapel' });
  Object.assign(ctx.spots, {
    altar: b.world(0.15, 1.1, -D / 2 + 1.45), bellRope: b.world(-2.0, 1.3, tz - 0.2), chapelFloor: b.world(-1.0, 0.08, -2.6),
    chapelBack: b.world(2.4, 0.08, 3.9), chapelDoor: b.world(0.6, 0, D / 2 + 2), pew: b.world(-1.75, 0.56, 1.5),
  });
}

function buildGraves(ctx) {
  const b = new Builder(ctx.physics, POI.graves);
  const rng = makeRng(41);
  const names = ['Hasan', 'Yorgo', 'Emine', 'Dursun', 'Artin', 'Zehra', 'İlyas', 'Marika', 'Cemal', 'Fatma', 'Temel', 'Agop'];
  const faces = names.map((n) => new THREE.MeshStandardMaterial({ map: textTexture([n, '1951'], { bg: '#5d5c56', fg: '#20201e', font: 54 }), roughness: 0.95 }));
  let i = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 6; col++) {
      if ((row === 2 && (col === 2 || col === 3)) || rng() < 0.08) continue;
      const x = (col - 2.5) * 2.7 + (rng() - 0.5) * 0.5, z = (row - 2) * 3.1 + (rng() - 0.5) * 0.4;
      if (Math.hypot(x, z) > 10.5) continue;
      const h = 0.75 + rng() * 0.5, tilt = (rng() - 0.5) * 0.3, r = (rng() - 0.5) * 0.3;
      const kind = rng();
      const pieces = [];
      if (kind < 0.55) {
        pieces.push(['rock', boxGeo(0.62, h, 0.16, 0, h / 2, 0, 0.7)]);
        pieces.push(['rock', new THREE.CylinderGeometry(0.31, 0.31, 0.16, 16, 1, false, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).translate(0, h, 0)]);
        pieces.push([faces[i % faces.length], new THREE.PlaneGeometry(0.5, 0.5).translate(0, h * 0.68, 0.082)]);
      } else if (kind < 0.85) {
        pieces.push(['rock', boxGeo(0.16, h * 1.4, 0.13, 0, h * 0.7, 0, 0.7)], ['rock', boxGeo(0.68, 0.16, 0.13, 0, h * 1.02, 0, 0.7)]);
      } else {
        pieces.push(['rock', boxGeo(0.5, h * 0.55, 0.18, 0, h * 0.2, 0, 0.7)]);
      }
      pieces.push(['dirt', new THREE.SphereGeometry(0.5, 12, 6, 0, TAU, 0, Math.PI / 2).scale(0.95, 0.42, 1.9).translate(0, -0.05, 1.05)]);
      for (const [m, g] of pieces) b.add(m, g.rotateX(m === 'dirt' ? 0 : tilt).rotateZ(m === 'dirt' ? 0 : tilt * 0.6).rotateY(r).translate(x, 0, z));
      b.solid(x, z, 0.33, 0.12, 0, 1.2, r);
      i++;
    }
  }
  // Dördüncü sıradaki isimsiz taş
  b.add('rock', boxGeo(0.5, 0.62, 0.15, 0, 0.3, 0, 0.7).rotateZ(0.05).translate(7.6, 0, 3.4));
  b.add('dirt', new THREE.SphereGeometry(0.5, 12, 6, 0, TAU, 0, Math.PI / 2).scale(0.95, 0.35, 1.9).translate(7.6, -0.05, 4.4));
  b.solid(7.6, 3.4, 0.3, 0.12, 0, 1);
  // Anıt
  b.box('rock', 1.9, 0.3, 1.9, 0, 0.12, 0, { solid: true });
  b.box('rock', 1.3, 0.45, 1.3, 0, 0.45, 0);
  const plaque = new THREE.MeshStandardMaterial({ map: textTexture(['MELTEM', '14 Şubat 1951', '41 can', 'Işık sönmesin'], { w: 256, h: 256, bg: '#3b3a36', fg: '#b7a67a', font: 36 }), roughness: 0.6 });
  const obelisk = new THREE.CylinderGeometry(0.28, 0.52, 3.2, 4, 1).rotateY(Math.PI / 4);
  b.add('rock', obelisk.translate(0, 2.2, 0));
  b.add('rock', new THREE.ConeGeometry(0.28, 0.4, 4).rotateY(Math.PI / 4).translate(0, 4.0, 0));
  b.add(plaque, new THREE.PlaneGeometry(0.62, 0.62).rotateX(-0.075).translate(0, 1.5, 0.415));
  // Demir çit
  const R = 11.4, N = 74;
  for (let k = 0; k < N; k++) {
    const a = (k / N) * TAU;
    if (Math.abs(a - 1.2) < 0.16 || Math.abs(a - 5.1) < 0.13 || rng() < 0.06) continue;
    const x = Math.cos(a) * R, z = Math.sin(a) * R;
    const lean = (rng() - 0.5) * 0.16;
    b.beam('metal', [x, -0.3, z], [x + lean, 1.25, z + lean], 0.035);
    b.add('metal', new THREE.ConeGeometry(0.04, 0.14, 4).translate(x + lean, 1.3, z + lean));
    const a2 = ((k + 1) / N) * TAU;
    for (const y of [0.35, 1.05]) b.beam('metal', [x, y, z], [Math.cos(a2) * R, y, Math.sin(a2) * R], 0.03);
    if (k % 2 === 0) b.round(x, z, 0.55, -1, 1.3);
  }
  candle(b, ctx, 0.5, 0.68, 0.45); candle(b, ctx, -0.45, 0.68, 0.5);
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(0.1, 1.1, 1.0), color: CANDLE, intensity: 2.6, range: 7, flicker: 0.4 });
  Object.assign(ctx.spots, {
    memorial: b.world(0, 0.75, 0.7), nermin: b.world(1.35, 0.05, -5.0), graveEdge: b.world(-6.5, 0.05, 1.6), graveTag: b.world(4.3, 0.05, 4.7),
    graveGate: b.world(4.1, 0, 10.6), mother: b.world(7.6, 0.45, 3.6),
  });
}

function rowboat(b, x, y, z, rot, tilt = 0) {
  const L = 3.6, N = 14, M = 8;
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = 0.72 * Math.sin(Math.PI * (0.12 + t * 0.8)) ** 0.7 * (t > 0.96 ? 0.3 : 1);
    for (let j = 0; j <= M; j++) {
      const s = (j / M) * 2 - 1;
      pos.push(s * w, 0.55 * Math.abs(s) ** 2.4 + (t - 0.4) ** 2 * 0.5, (t - 0.5) * L);
      uv.push(j / M * 1.4, t * 1.8);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * (M + 1) + j; idx.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const place = (q) => q.rotateZ(tilt).rotateY(rot).translate(x, y, z);
  b.add(material('wood', { side: THREE.DoubleSide, color: 0x9fb0a8 }), place(g));
  for (const s of [-0.8, 0.1, 0.9]) b.add('wood', place(boxGeo(1.15, 0.04, 0.24, 0, 0.36, s)));
}

function buildBoathouse(ctx) {
  const b = new Builder(ctx.physics, POI.boathouse);
  const W = 6.2, D = 7.6, H = 2.9;
  b.wall('wood', 'z', D, H, 0.14, -W / 2, 0);
  b.wall('wood', 'z', D, H, 0.14, W / 2, 0, [{ at: 1, w: 1.0, y0: 1.2, y1: 2.0 }]);
  b.wall('wood', 'x', W, H, 0.14, 0, -D / 2, [{ at: -1.6, w: 1.3, y0: 0, y1: 2.2 }]);
  b.gable('metal', W, D, H, 1.5, 0.4, [[-D / 2 - 0.4, 1.1], [1.9, D / 2 + 0.4]]);
  b.gableWall('wood', W, H, 1.5, -D / 2, 0.12);
  for (const z of [-3.6, 0, 3.6]) { b.box('wood', W, 0.16, 0.16, 0, H, z); }
  for (const x of [-W / 2, W / 2]) b.box('wood', 0.2, 3.2, 0.2, x, 1.4, D / 2, { solid: true });
  b.box('dirt', W, 0.06, D, 0, 0.02, 0);
  rowboat(b, 0.9, 0.35, 0.8, 0.12);
  b.solid(0.9, 0.8, 0.75, 1.8, -1, 1.0, 0.12);
  for (const z of [-0.3, 1.9]) b.box('wood', 1.7, 0.3, 0.16, 0.9, 0.18, z);
  for (const [x, z, s] of [[-2.4, 0.4, 0.8], [-2.45, 1.4, 0.65], [-2.4, 0.5, 0.55], [2.5, -3.0, 0.75]]) {
    const y = x === -2.4 && s === 0.55 ? 1.1 : s / 2;
    b.box('wood', s, s, s, x, y, z, { solid: true, rotY: s });
  }
  // Ağlar, kürekler
  const net = new THREE.MeshStandardMaterial({ map: netTexture(), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
  const ng = new THREE.PlaneGeometry(3.4, 1.9, 14, 6);
  const np = ng.attributes.position;
  for (let i = 0; i < np.count; i++) np.setZ(i, Math.sin(np.getX(i) * 3) * 0.09 + np.getY(i) * 0.06);
  ng.computeVertexNormals();
  b.add(net, ng.rotateY(Math.PI / 2).translate(-W / 2 + 0.2, 1.8, -1.4));
  b.beam('wood', [2.85, 0, -1.6], [2.95, 2.5, -1.1], 0.06);
  b.beam('wood', [2.85, 0, -1.9], [2.95, 2.4, -1.5], 0.06);
  bulbLamp(b, 0, H - 0.4, -1.8);
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(0, H - 0.5, -1.8), color: WARM, intensity: 5, range: 9, flicker: 0.3 });
  Object.assign(ctx.spots, {
    boatCrate: b.world(-2.4, 1.42, 0.5), boatFloor: b.world(-1.2, 0.08, 2.6), boatIn: b.world(0.9, 0.75, 0.6), boatBack: b.world(1.7, 0.08, -3.1),
    boatDoor: b.world(-1.6, 0, -D / 2 - 1.2),
  });
}

function netTexture() {
  const c = Object.assign(document.createElement('canvas'), { width: 256, height: 256 });
  const g = c.getContext('2d');
  g.strokeStyle = '#5a5444'; g.lineWidth = 3;
  for (let i = -256; i < 512; i += 21) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 256, 256); g.moveTo(i + 256, 0); g.lineTo(i, 256); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

function buildDock(ctx) {
  const b = new Builder(ctx.physics, POI.dock);
  const rng = makeRng(12);
  const Z0 = 4, Z1 = 30, W = 2.3, Y = 0.06;
  for (let z = Z0; z < Z1; z += 0.3) {
    if (rng() < 0.045) continue;
    b.box('wood', W + (rng() - 0.5) * 0.2, 0.06, 0.26, (rng() - 0.5) * 0.08, Y - 0.03 + (rng() - 0.5) * 0.02, z, { rotY: (rng() - 0.5) * 0.05 });
  }
  b.platform(0, (Z0 + Z1) / 2, W / 2, (Z1 - Z0) / 2, Y);
  for (const x of [-0.95, 0.95]) b.box('wood', 0.14, 0.2, Z1 - Z0, x, Y - 0.17, (Z0 + Z1) / 2);
  for (let z = Z0 + 1; z <= Z1; z += 3.1) {
    for (const x of [-1.2, 1.2]) {
      const top = 0.9 + rng() * 0.3;
      b.cyl('bark', 0.13, 0.11, top + 7, x, top / 2 - 3.4, z, { seg: 8 });
      b.round(x, z, 0.12, -6, 1);
    }
  }
  b.platform(0, Z1 + 1.8, 2.6, 1.8, Y);
  for (let z = Z1; z < Z1 + 3.6; z += 0.3) b.box('wood', 5.2, 0.06, 0.26, 0, Y - 0.03, z);
  for (const [x, z] of [[-2.5, Z1], [2.5, Z1], [-2.5, Z1 + 3.5], [2.5, Z1 + 3.5]]) b.cyl('bark', 0.15, 0.13, 8, x, -3, z, { seg: 8 });
  // Lamba direği
  b.cyl('wood', 0.07, 0.06, 3, 2.2, 1.5, Z1 + 0.4, { seg: 8 });
  b.beam('wood', [2.2, 2.9, Z1 + 0.4], [1.5, 2.9, Z1 + 0.4], 0.07);
  bulbLamp(b, 1.5, 2.55, Z1 + 0.4);
  b.cyl('metal', 0.29, 0.29, 0.88, -1.9, 0.5, Z1 + 2.6, { solid: true });
  b.box('wood', 0.7, 0.55, 0.7, 1.9, 0.33, Z1 + 2.7, { solid: true, rotY: 0.4 });
  rowboat(b, -3.2, -1.65, 20, 0.2, 0.05);
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(1.5, 2.45, Z1 + 0.4), color: WARM, intensity: 8, range: 12, flicker: 0.2 });
  Object.assign(ctx.spots, {
    dockEnd: b.world(0.3, Y + 0.03, Z1 + 2.2), dockCrate: b.world(1.9, 0.66, Z1 + 2.7), dockStart: b.world(0, 0, 2), dockMid: b.world(0.3, Y + 0.03, 22),
  });
}

function buildWreck(ctx) {
  const b = new Builder(ctx.physics, POI.wreck);
  // Gövde: istasyonlardan geçen kaburga yüzeyi; orta yerinden kırık.
  const hull = (z0, z1, sink, roll, yaw, ox, oz) => {
    const N = 22, M = 14, LEN = 30;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = z0 + (z1 - z0) * (i / N);
      const w = 3.7 * Math.sin(Math.PI * Math.min(0.5, t * 0.95 + 0.02)) ** 0.75 * (t > 0.8 ? 1 - (t - 0.8) * 1.1 : 1);
      for (let j = 0; j <= M; j++) {
        const s = (j / M) * 2 - 1;
        const tear = i === N || i === 0 ? (noise2(j * 1.7, z0 * 9) - 0.5) * 1.8 : 0;
        const y = 4.6 * Math.abs(s) ** 1.9 + (1 - t) ** 4 * 2.2;
        pos.push(Math.sign(s) * w * Math.abs(s) ** 0.62, y, (t - 0.5) * LEN + tear);
        uv.push(s * 2.2, t * 7);
      }
    }
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < M; j++) {
        const a = i * (M + 1) + j;
        idx.push(a, a + 1, a + M + 1, a + 1, a + M + 2, a + M + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const place = (q) => q.rotateZ(roll).rotateY(yaw).translate(ox, sink, oz);
    b.add(material('hull', { side: THREE.DoubleSide, alphaTest: 0.5, metalness: 0.35, roughness: 0.7 }), place(g));
    // Kaburgalar
    for (let i = 1; i < N; i += 2) {
      const pts = [];
      for (let j = 0; j <= M; j++) { const k = (i * (M + 1) + j) * 3; pts.push(new THREE.Vector3(pos[k] * 0.97, pos[k + 1] + 0.05, pos[k + 2])); }
      b.add('metal', place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.07, 5)));
    }
    return place;
  };
  hull(0, 0.47, -1.1, 0.16, 0, 0, 3);
  hull(0.56, 1, -1.9, -0.34, 0.35, 2.6, 6);
  // Yan duvar çarpışmaları
  for (const s of [-1, 1]) for (let z = -8; z < 2.5; z += 1.5) {
    const t = (z - 3) / 30 + 0.5;
    const w = 3.7 * Math.sin(Math.PI * Math.min(0.5, t * 0.95 + 0.02)) ** 0.75;
    b.solid(s * Math.max(0.2, w * 0.86), z, 0.35, 0.85, -2, 4.5);
  }
  for (const z of [10, 13, 16]) b.solid(5.0, z, 2.6, 1.4, -4, 4);
  // Güverte ve kamara kalıntısı
  b.box('wood', 4.8, 0.1, 5.0, 0.35, 3.25, -2.8);
  b.box('metal', 2.6, 2.0, 2.4, 0.4, 4.3, -3.0);
  b.cyl('metal', 0.5, 0.45, 2.4, 0.4, 6.4, -3.1, { rz: 0.18 });
  b.beam('wood', [0.6, 3, -6.5], [2.2, 10.5, -7.5], 0.24);
  b.beam('wood', [-0.6, 8.6, -7], [4.4, 8.2, -7.3], 0.13);
  for (const [x, z, s, r] of [[-1.3, -4.6, 0.7, 0.4], [1.4, -5.4, 0.6, 1.1], [-1.9, 0.4, 0.8, 0.2], [4.8, -2, 0.7, 0.6], [-5, 3, 0.9, 0.9]]) b.box('wood', s, s, s, x, s * 0.4, z, { solid: true, rotY: r });
  const plate = new THREE.MeshStandardMaterial({ map: textTexture(['MELTEM', 'TRABZON'], { w: 512, h: 160, bg: '#3a3632', fg: '#a8a291', font: 52 }), roughness: 0.8, side: THREE.DoubleSide });
  b.add(plate, new THREE.PlaneGeometry(2.4, 0.75).rotateY(-Math.PI / 2).rotateZ(-0.12).translate(-3.72, 2.0, -1.2));
  b.box('sand', 5.4, 0.3, 13, 0, -0.13, -2.4);
  b.finish(ctx.scene);
  ctx.lights.push({ pos: b.world(0, 2.4, -3.4), color: 0x5fae9a, intensity: 2.2, range: 9, flicker: 0.2 });
  Object.assign(ctx.spots, {
    wreckLog: b.world(-1.3, 0.72, -4.6), wreckIn: b.world(0.5, 0.1, -2.0), wreckOut: b.world(-5.2, 0.1, 0.5), wreckTag: b.world(3.5, 0.1, 1.2),
    wreckFront: b.world(0, 0, 6),
  });
}

function buildWell(ctx) {
  const b = new Builder(ctx.physics, POI.well);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    for (let k = 0; k < 3; k++) b.add('stone', boxGeo(0.34, 0.3, 0.5, 0, 0, 0, 0.6).rotateY(-(a + k * 0.2)).translate(Math.cos(a + k * 0.2) * 1.1, 0.12 + k * 0.29, Math.sin(a + k * 0.2) * 1.1));
  }
  b.round(0, 0, 1.3, -1, 1);
  b.add(new THREE.MeshStandardMaterial({ color: 0x020304, roughness: 0.05 }), new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2).translate(0, 0.15, 0));
  for (const x of [-1.25, 1.25]) b.box('wood', 0.15, 2.4, 0.15, x, 1.2, 0);
  b.gable('roof', 2.4, 1.7, 2.3, 0.8, 0.25);
  b.cyl('wood', 0.09, 0.09, 2.5, 0, 1.9, 0, { rz: Math.PI / 2, seg: 10 });
  b.cyl('sand', 0.015, 0.015, 0.8, 0, 1.5, 0, { seg: 5 });
  b.cyl('wood', 0.16, 0.2, 0.32, 0, 1.0, 0, { seg: 12 });
  b.finish(ctx.scene);
  Object.assign(ctx.spots, { well: b.world(0, 1.0, 1.15), wellSide: b.world(-1.9, 0.05, 0.7), wellBack: b.world(1.6, 0.05, -1.6) });
}

function buildStones(ctx) {
  const b = new Builder(ctx.physics, POI.stones);
  const rng = makeRng(7);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2, h = 2.4 + rng() * 1.8;
    const g = new THREE.BoxGeometry(0.95, h, 0.5, 4, 8, 3);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) / h + 0.5;
      const n = noise2(p.getX(k) * 3 + i * 9, p.getY(k) * 2 + p.getZ(k) * 3);
      p.setXYZ(k, p.getX(k) * (1.1 - y * 0.4) + (n - 0.5) * 0.22, p.getY(k), p.getZ(k) * (1.1 - y * 0.3) + (n - 0.5) * 0.2);
    }
    g.computeVertexNormals();
    b.add('rock', g.rotateZ((rng() - 0.5) * 0.25).rotateY(-a + Math.PI / 2).translate(Math.cos(a) * 5, h / 2 - 0.3, Math.sin(a) * 5));
    b.round(Math.cos(a) * 5, Math.sin(a) * 5, 0.55, -1, 3);
  }
  for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; b.add('rock', new THREE.IcosahedronGeometry(0.2 + rng() * 0.08, 1).translate(Math.cos(a) * 0.75, 0.08, Math.sin(a) * 0.75)); }
  for (let i = 0; i < 6; i++) b.beam('bark', [Math.cos(i) * 0.6, 0.05, Math.sin(i) * 0.6], [Math.cos(i + 3) * 0.12, 0.45, Math.sin(i + 3) * 0.12], 0.09);
  b.finish(ctx.scene);
  Object.assign(ctx.spots, { stones: b.world(0, 0.35, 1.0), stoneSide: b.world(2.4, 0.05, -1.5), stoneBack: b.world(-2.5, 0.05, 2) });
}

/** Tüm mekânları kurar. */
export function buildStructures(scene, physics) {
  const ctx = { scene, physics, lights: [], safe: [], spots: {} };
  for (const build of [buildHouse, buildShed, buildChapel, buildGraves, buildBoathouse, buildDock, buildWreck, buildWell, buildStones]) build(ctx);
  return ctx;
}

