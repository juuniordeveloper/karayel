// Fenerin altındaki Ceneviz sarnıcı: sütun ormanı, tonozlar ve ayna gibi su.
import * as THREE from 'three';
import { Builder } from './builder.js';
import { U } from './shared.js';
import { material, tex } from './textures.js';
import { TAU, boxGeo, clamp, makeRng } from './util.js';

export const CISTERN = { x: 420, z: 0, floor: 1, cols: 13, rows: 11, gap: 4.6 };
export const LEVEL = { full: 0.36, empty: 0.05 };
const COLUMN = 4.2;
const VAULT = 1.7;
const HALF_W = (CISTERN.cols * CISTERN.gap) / 2;
const HALF_D = (CISTERN.rows * CISTERN.gap) / 2;

function columnGeometry() {
  const pts = [[0.62, 0], [0.62, 0.22], [0.5, 0.3], [0.52, 0.42], [0.4, 0.52], [0.37, 0.6], [0.33, 3.45], [0.38, 3.5], [0.36, 3.58], [0.5, 3.85], [0.66, 4.05], [0.66, COLUMN]].map((p) => new THREE.Vector2(...p));
  const g = new THREE.LatheGeometry(pts, 18);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.5, p.getY(i) * 0.35);
  return g;
}

/** Tek hücrelik çapraz tonoz. */
function vaultGeometry() {
  const { gap } = CISTERN, N = 14;
  const g = new THREE.PlaneGeometry(gap, gap, N, N).rotateX(Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const arch = (v) => Math.sqrt(Math.max(0, 1 - (v / (gap / 2)) ** 2 * 0.98));
    const h = Math.max(arch(p.getX(i)), arch(p.getZ(i)));
    p.setY(i, COLUMN + h * VAULT);
    uv.setXY(i, p.getX(i) * 0.3, p.getZ(i) * 0.3 + h * 0.4);
  }
  g.computeVertexNormals();
  return g;
}

function waterMaterial(ping) {
  const mat = new THREE.MeshStandardMaterial({ color: 0x05100f, roughness: 0.07, metalness: 0.1, transparent: true, opacity: 0.62, depthWrite: false });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: U.uTime, uNoise: U.uNoise, uPlayer: U.uPlayer, uPing: ping });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWP = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform float uTime; uniform sampler2D uNoise; uniform vec3 uPlayer; uniform vec3 uPing;\nfloat pingRing() { float a = uTime - uPing.z; float r = length(vWP.xz - uPing.xy); return exp(-abs(r - a * 13.0) * 2.4) * exp(-a * 0.75) * step(0.0, a); }')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.10, 0.34, 0.30) * pingRing();')
      .replace('#include <normal_fragment_maps>', `
        vec2 q = vWP.xz * 0.09; vec2 e = vec2(0.004, 0.0);
        vec2 f = vec2(uTime * 0.006, uTime * 0.004);
        float a = texture2D(uNoise, q + f).r + texture2D(uNoise, q * 2.7 - f * 2.0).g * 0.5;
        float bx = texture2D(uNoise, q + e.xy + f).r + texture2D(uNoise, (q + e.xy) * 2.7 - f * 2.0).g * 0.5;
        float by = texture2D(uNoise, q + e.yx + f).r + texture2D(uNoise, (q + e.yx) * 2.7 - f * 2.0).g * 0.5;
        vec2 slope = vec2(a - bx, a - by) * 0.9;
        vec2 d = vWP.xz - uPlayer.xz; float l = length(d);
        slope += d / max(l, 0.1) * sin(l * 9.0 - uTime * 8.0) * exp(-l * 0.9) * 0.16;
        normal = normalize((viewMatrix * vec4(normalize(vec3(slope.x, 1.0, slope.y)), 0.0)).xyz);`);
  };
  return mat;
}

const bump = (x, y, cx, cy, rx, ry) => Math.exp(-(((x - cx) / rx) ** 2) - ((y - cy) / ry) ** 2);

/** Ters duran dev taş baş: küreye oyulmuş yüz, dalga dalga saç. Ön yüz +z. */
function stoneHead() {
  const g = new THREE.SphereGeometry(1, 128, 96);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const { x, y, z } = v;
    const face = clamp((z - 0.1) / 0.5) * clamp((0.62 - y) / 0.16);
    const side = Math.abs(x);
    let r = 1 - 0.13 * clamp((side - 0.35) / 0.6) + 0.05 * bump(x, y, 0, -0.82, 0.3, 0.24);
    // Saç: yılan gibi kıvrılan lüleler
    const lock = Math.sin(Math.atan2(x, z) * 13 + Math.sin(y * 7 + x * 3) * 2.2);
    r += (1 - face) * (0.07 + 0.055 * lock + 0.03 * Math.sin(y * 24 + lock * 2));
    r += face * (0.1 * bump(side, y, 0.27, 0.27, 0.23, 0.075) - 0.2 * bump(side, y, 0.29, 0.09, 0.17, 0.1) + 0.12 * bump(side, y, 0.29, 0.08, 0.12, 0.06)
      + 0.24 * bump(x, y, 0, -0.1, 0.085, 0.17) + 0.09 * bump(side, y, 0.07, -0.21, 0.07, 0.05) + 0.07 * bump(side, y, 0.44, -0.16, 0.17, 0.17)
      - 0.17 * bump(x, y, 0, -0.475, 0.2, 0.05) + 0.1 * bump(x, y, 0, -0.39, 0.2, 0.045) + 0.11 * bump(x, y, 0, -0.565, 0.17, 0.05) + 0.1 * bump(x, y, 0, -0.78, 0.17, 0.11));
    p.setXYZ(i, x * r * 0.86, y * r * 1.12, z * r);
  }
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, uv.getY(i) * 1.6);
  g.computeVertexNormals();
  return g;
}

export function buildCistern(scene, physics) {
  const { x: X, z: Z, floor, cols, rows, gap } = CISTERN;
  const b = new Builder(physics, { x: X, z: Z, h: floor });
  const rng = makeRng(532);
  b.platform(0, 0, HALF_W, HALF_D, 0);
  const cell = (i, j) => [(i - (cols - 1) / 2) * gap, (j - (rows - 1) / 2) * gap];
  const [sx, sz] = cell(0, rows - 1 - Math.floor(rows / 2));
  // Dış duvarlar
  for (const s of [-1, 1]) {
    b.box('brick', HALF_W * 2, 7, 0.6, 0, 3.2, s * (HALF_D + 0.3), { solid: true });
    b.box('brick', 0.6, 7, HALF_D * 2, s * (HALF_W + 0.3), 3.2, 0, { solid: true });
  }
  // Sütunlar hücre köşelerinde; tonozlar hücre üstünde
  const corners = [];
  for (let i = 1; i < cols; i++) for (let j = 1; j < rows; j++) corners.push([(i - cols / 2) * gap, (j - rows / 2) * gap]);
  // Su yüzeyinin altındaki ters kopya, bedava yansıma verir.
  const reflection = new THREE.Group();
  b.group.add(reflection);
  const instanced = (geo, mat, list, mirror) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    const d = new THREE.Object3D();
    list.forEach(([x, z, r = 0], i) => { d.position.set(x, 0, z); d.scale.set(1, mirror ? -1 : 1, 1); d.rotation.y = r; d.updateMatrix(); m.setMatrixAt(i, d.matrix); });
    m.castShadow = !mirror; m.receiveShadow = !mirror; m.frustumCulled = false;
    (mirror ? reflection : b.group).add(m);
  };
  const columnMat = material('marble', { roughness: 0.42, side: THREE.DoubleSide });
  const vaultMat = material('brick', { roughness: 0.6, side: THREE.DoubleSide });
  const cells = Array.from({ length: cols * rows }, (_, k) => cell(k % cols, Math.floor(k / cols)));
  const spun = corners.map(([x, z]) => [x, z, rng() * TAU]);
  for (const mirror of [false, true]) {
    instanced(columnGeometry(), columnMat, spun, mirror);
    instanced(vaultGeometry(), vaultMat, cells, mirror);
  }
  for (const [x, z] of corners) b.round(x, z, 0.5, -1, 5);
  // Bölme duvarları: labirent hissi, her aralıkta en az bir geçit
  const walls = [];
  for (let k = 0; k < 26; k++) {
    const i = 1 + Math.floor(rng() * (cols - 2)), j = 1 + Math.floor(rng() * (rows - 2)), along = rng() < 0.5;
    const key = `${i},${j},${along}`;
    if (walls.includes(key) || (i > 4 && i < 8 && j > 3 && j < 7)) continue;
    walls.push(key);
    const x = (i - cols / 2) * gap + (along ? gap / 2 : 0), z = (j - rows / 2) * gap + (along ? 0 : gap / 2);
    b.box('brick', along ? gap : 0.4, 3.3 + rng() * 0.8, along ? 0.4 : gap, x, 1.5, z, { solid: true });
  }
  // Moloz
  for (let k = 0; k < 40; k++) {
    const [x, z] = cells[Math.floor(rng() * cells.length)];
    const s = 0.18 + rng() * 0.4;
    b.add('rock', new THREE.IcosahedronGeometry(s, 1).scale(1, 0.6, 1).rotateY(rng() * 6).translate(x + (rng() - 0.5) * 3, 0.05, z + (rng() - 0.5) * 3));
  }
  // Merdiven (çıkış)
  const [ex, ez] = cell(cols - 1, rows - 1);
  for (const s of [-0.28, 0.28]) b.cyl('metal', 0.035, 0.035, 6.5, ex + 1.5, 3, ez + s, { seg: 6 });
  for (let y = 0.3; y < 6; y += 0.38) b.box('metal', 0.04, 0.04, 0.56, ex + 1.5, y, ez);
  // Vanalar
  const valveCells = [[1, 1], [cols - 2, 1], [1, rows - 2]].map(([i, j]) => cell(i, j));
  const wheels = valveCells.map(([x, z]) => {
    b.cyl('metal', 0.14, 0.14, 2.6, x, 1.0, z - 1.2, { seg: 12, solid: true });
    b.cyl('metal', 0.2, 0.2, 0.12, x, 1.15, z - 1.2, { seg: 12 });
    const w = new THREE.Group();
    const red = material('metal', { color: 0xc0452e });
    w.add(new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.028, 8, 28), red));
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(boxGeo(0.03, 0.54, 0.03, 0, 0, 0), red); s.rotation.z = (i * Math.PI) / 4; w.add(s); }
    w.position.set(x, 1.15, z - 0.95);
    b.group.add(w);
    return w;
  });
  // Yağma sandıkları
  const crates = [cell(cols - 2, 5), cell(5, 1), cell(4, rows - 2)];
  for (const [x, z] of [...crates, [sx + 1.1, sz + 0.5]]) b.box('wood', 0.7, 0.62, 0.5, x, 0.31, z, { solid: true, rotY: rng() });
  // Ters baş
  const head = new THREE.Mesh(stoneHead(), material('marble', { color: 0x8c887a, roughness: 0.34, side: THREE.DoubleSide }));
  head.scale.setScalar(0.98);
  head.rotation.set(0.12, 0.3, Math.PI);
  head.position.set(0, 0.86, 0);
  head.castShadow = head.receiveShadow = true;
  b.group.add(head);
  b.round(0, 0, 0.95, -1, 3);
  b.finish(scene);
  const ping = { value: new THREE.Vector3(0, 0, -99) };
  const water = new THREE.Mesh(new THREE.PlaneGeometry(HALF_W * 2, HALF_D * 2).rotateX(-Math.PI / 2), waterMaterial(ping));
  water.receiveShadow = true;
  water.renderOrder = 2;
  b.group.add(water);
  b.group.visible = false;

  const lights = [[ex + 0.6, 2.6, ez], [0.8, 2.2, 1.6], ...valveCells.map(([x, z]) => [x, 2.3, z - 0.4])].map(([x, y, z], i) => ({ pos: b.world(x, y, z), color: i === 1 ? 0x5fb8a4 : 0xff9040, intensity: i === 1 ? 5 : 6, range: 9, flicker: 0.45 }));
  for (const l of lights) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex.glow, color: l.color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.copy(l.pos).sub(b.group.position);
    s.scale.setScalar(0.45);
    b.group.add(s);
  }
  return {
    group: b.group, wheels, lights, ping, level: LEVEL.full, target: LEVEL.full,
    /** Su, vanalar açıldıkça ağır ağır çekilir. */
    update(dt) {
      this.level += clamp(this.target - this.level, -dt * 0.05, dt * 0.05);
      water.position.y = this.level;
      reflection.position.y = this.level * 2;
    },
    points: cells.filter(([x, z]) => Math.hypot(x, z) > 2).map(([x, z]) => b.world(x, 0, z)),
    spots: {
      cStart: b.world(sx, 0, sz), cLook: b.world(0, 1.2, 0), cNote: b.world(sx + 1.1, 0.64, sz + 0.5), cExit: b.world(ex + 1.35, 1.3, ez),
      cValve0: b.world(valveCells[0][0], 1.15, valveCells[0][1] - 0.9), cValve1: b.world(valveCells[1][0], 1.15, valveCells[1][1] - 0.9), cValve2: b.world(valveCells[2][0], 1.15, valveCells[2][1] - 0.9),
      cShard: b.world(0.5, 0.12, 1.5), ...Object.fromEntries(crates.map(([x, z], i) => [`cLoot${i}`, b.world(x, 0.64, z)])),
    },
  };
}
