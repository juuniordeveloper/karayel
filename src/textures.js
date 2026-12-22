// Bütün dokular açılışta kodla üretilir; dışarıdan görsel yüklenmez.
import * as THREE from 'three';
import { U } from './shared.js';
import { clamp, fbm, lerp, makeRng, noise2, ridge, smoothstep, voronoi } from './util.js';

const SIZE = 512;
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/**
 * fn(u, v) => { c: [r,g,b] (0..1 sRGB), h: yükseklik, r: pürüzlülük }
 * Sonuç: renk haritası + (normal.xy, pürüz, yükseklik) paketlenmiş harita + standart normal haritası.
 */
function bake(fn, { size = SIZE, strength = 2, anisotropy = 8 } = {}) {
  const color = new Uint8Array(size * size * 4);
  const packed = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const heights = new Float32Array(size * size);
  const rough = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const s = fn(x / size, y / size);
      color[i * 4] = clamp(s.c[0]) * 255;
      color[i * 4 + 1] = clamp(s.c[1]) * 255;
      color[i * 4 + 2] = clamp(s.c[2]) * 255;
      color[i * 4 + 3] = clamp(s.a ?? 1) * 255;
      heights[i] = s.h;
      rough[i] = s.r;
    }
  }
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const nx = (at(x - 1, y) - at(x + 1, y)) * strength * (size / 128);
      const ny = (at(x, y - 1) - at(x, y + 1)) * strength * (size / 128);
      const inv = 1 / Math.hypot(nx, ny, 1);
      const X = (nx * inv * 0.5 + 0.5) * 255;
      const Y = (ny * inv * 0.5 + 0.5) * 255;
      packed.set([X, Y, clamp(rough[i / 4]) * 255, clamp(heights[i / 4]) * 255], i);
      normal.set([X, Y, (inv * 0.5 + 0.5) * 255, 255], i);
    }
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = anisotropy;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(color, true), packed: tex(packed, false), normalMap: tex(normal, false) };
}

const rock = () => bake((u, v) => {
  const v1 = voronoi(u * 6, v * 6, 6);
  const crack = smoothstep(0, 0.09, v1.d2 - v1.d1);
  const f = fbm(u * 8, v * 8, 6, 8);
  const r = ridge(u * 4, v * 4, 5, 4);
  const h = f * 0.45 + r * 0.35 + crack * 0.2 * (0.5 + v1.id);
  const moss = smoothstep(0.55, 0.72, fbm(u * 5 + 9, v * 5 + 3, 5, 5));
  const base = mix3([0.2, 0.21, 0.22], [0.46, 0.45, 0.43], h);
  return { c: mix3(base.map((c) => c * (0.55 + 0.45 * crack)), [0.2, 0.23, 0.12], moss * 0.55), h, r: 0.72 + 0.2 * f };
}, { strength: 3 });

const ground = () => bake((u, v) => {
  const f = fbm(u * 10, v * 10, 6, 10);
  const blades = Math.pow(noise2(u * 128, v * 40, 0) * 0.5 + noise2(u * 64, v * 128, 64) * 0.5, 1.2);
  const patch = fbm(u * 3, v * 3, 4, 3);
  const c = mix3(mix3([0.12, 0.11, 0.07], [0.2, 0.22, 0.1], patch), [0.31, 0.29, 0.17], blades * 0.55);
  return { c: c.map((x) => x * (0.65 + f * 0.6)), h: f * 0.55 + blades * 0.4, r: 0.92 };
}, { strength: 2 });

const sand = () => bake((u, v) => {
  const ripple = Math.sin((v * 22 + fbm(u * 4, v * 4, 3, 4) * 3.5) * Math.PI * 2) * 0.5 + 0.5;
  const g = noise2(u * 256, v * 256, 256);
  const peb = voronoi(u * 22, v * 22, 22);
  const stone = peb.id > 0.72 ? smoothstep(0.34, 0.2, peb.d1) : 0;
  const base = mix3([0.33, 0.3, 0.25], [0.47, 0.43, 0.36], ripple * 0.35 + g * 0.45);
  return { c: mix3(base, [0.22 + peb.id * 0.1, 0.22, 0.22], stone), h: ripple * 0.18 + g * 0.08 + stone * 0.5, r: 0.85 - stone * 0.3 };
}, { strength: 1.6 });

const dirt = () => bake((u, v) => {
  const f = fbm(u * 7, v * 7, 6, 7);
  const peb = voronoi(u * 30, v * 30, 30);
  const stone = peb.id > 0.55 ? smoothstep(0.42, 0.22, peb.d1) : 0;
  const c = mix3([0.13, 0.1, 0.075], [0.29, 0.235, 0.18], f);
  return { c: mix3(c, [0.33, 0.32, 0.3].map((x) => x * (0.6 + peb.id * 0.5)), stone * 0.8), h: f * 0.5 + stone * 0.35, r: 0.9 - stone * 0.2 };
}, { strength: 2.4 });

const wood = () => bake((u, v) => {
  const PLANKS = 6;
  const p = Math.floor(u * PLANKS);
  const pu = u * PLANKS - p;
  const gap = smoothstep(0, 0.035, pu) * smoothstep(1, 0.965, pu);
  const tone = noise2(p * 7.3 + 1, 3.1);
  const warp = fbm(u * 6, v * 2 + p, 4, 0) * 2.5;
  const grain = Math.pow(Math.abs(Math.sin((pu * 5 + warp + noise2(p * 3, v * 4, 0)) * 6.28)), 0.6);
  const fine = noise2(u * 220, v * 9, 0);
  const wear = fbm(u * 4 + 5, v * 4, 5, 4);
  const c = mix3([0.17, 0.125, 0.09], [0.42, 0.34, 0.26], grain * 0.45 + fine * 0.3 + tone * 0.3);
  return { c: mix3(c, [0.38, 0.38, 0.36], smoothstep(0.5, 0.8, wear) * 0.5).map((x) => x * (0.25 + gap * 0.75)), h: gap * 0.6 + grain * 0.2 + fine * 0.15, r: 0.78 + fine * 0.15 };
}, { strength: 2.2 });

const plaster = () => bake((u, v) => {
  const f = fbm(u * 6, v * 6, 6, 6);
  const chip = smoothstep(0.66, 0.7, fbm(u * 5 + 20, v * 5, 5, 5));
  const streak = smoothstep(0.45, 0.85, fbm(u * 24, v * 2, 4, 0)) * 0.5;
  const crack = smoothstep(0.988, 1.0, ridge(u * 3 + 4, v * 3, 5, 3)) * smoothstep(0.45, 0.7, f);
  const c = mix3(mix3([0.5, 0.49, 0.45], [0.66, 0.645, 0.6], f), [0.33, 0.29, 0.24], streak * 0.8);
  const brickRow = Math.floor(v * 20);
  const bu = (u * 8 + (brickRow % 2) * 0.5) % 1;
  const bv = (v * 20) % 1;
  const brick = smoothstep(0, 0.06, bu) * smoothstep(1, 0.94, bu) * smoothstep(0, 0.14, bv) * smoothstep(1, 0.86, bv);
  const under = mix3([0.27, 0.25, 0.23], [0.36, 0.255, 0.2], brick);
  return { c: mix3(c, under, chip).map((x) => x * (1 - crack * 0.5)), h: (1 - chip) * 0.55 + chip * brick * 0.3 + f * 0.12 - crack * 0.2, r: 0.88 };
}, { strength: 2.4 });

const stone = () => bake((u, v) => {
  const ROWS = 8;
  const row = Math.floor(v * ROWS);
  const bu = u * 5 + (row % 2) * 0.5 + noise2(row * 3.7, 1) * 0.2;
  const col = Math.floor(bu) % 5;
  const wob = (fbm(u * 12, v * 12, 3, 12) - 0.5) * 0.12;
  const fu = bu - Math.floor(bu) + wob;
  const fv = v * ROWS - row + wob;
  const m = smoothstep(0.02, 0.1, fu) * smoothstep(0.98, 0.9, fu) * smoothstep(0.03, 0.15, fv) * smoothstep(0.97, 0.85, fv);
  const id = noise2(col * 5.1 + 2, row * 9.7);
  const f = fbm(u * 16, v * 16, 5, 16);
  const c = mix3([0.29, 0.285, 0.27], [0.52, 0.5, 0.46], id * 0.6 + f * 0.4);
  const moss = smoothstep(0.52, 0.7, fbm(u * 6 + 3, v * 6 + 8, 5, 6));
  return { c: mix3(mix3([0.15, 0.14, 0.13], c, m), [0.17, 0.2, 0.11], moss * 0.5), h: m * 0.6 + f * 0.3, r: 0.85 };
}, { strength: 2.6 });

/** Boyalı gemi sacı: perçin sıraları, birkaç pas akıntısı. */
const steel = () => bake((u, v) => {
  const f = fbm(u * 6, v * 6, 5, 6);
  const px = (u * 2) % 1, py = (v * 2) % 1;
  const seam = Math.max(smoothstep(0.012, 0.002, Math.min(px, 1 - px)), smoothstep(0.012, 0.002, Math.min(py, 1 - py)));
  const near = Math.min(px, 1 - px, py, 1 - py) < 0.05;
  const rx = ((u * 40) % 1) - 0.5, ry = ((v * 40) % 1) - 0.5;
  const rivet = near ? smoothstep(0.34, 0.2, Math.hypot(rx, ry)) : 0;
  const run = smoothstep(0.64, 0.82, fbm(u * 22, v * 1.6, 4, 0)) * smoothstep(0.35, 0.6, fbm(u * 3 + 5, v * 3, 4, 3));
  const c = mix3([0.4, 0.42, 0.42], [0.52, 0.54, 0.53], f);
  return { c: mix3(c.map((x) => x * (1 - seam * 0.5)), [0.32, 0.17, 0.09], run * 0.75), h: 0.5 + rivet * 0.5 - seam * 0.4 + f * 0.08, r: 0.5 };
}, { strength: 1.8 });

/** Sarnıç mermeri: damarlı, kireç akıntılı, çatlak. */
const marble = () => bake((u, v) => {
  const f = fbm(u * 6, v * 6, 5, 6);
  const vein = smoothstep(0.9, 0.995, ridge(u * 4 + 1, v * 4 + 3, 5, 4));
  const run = smoothstep(0.5, 0.75, fbm(u * 18, v * 2, 4, 0));
  const pit = smoothstep(0.66, 0.74, fbm(u * 26, v * 26, 3, 26));
  const c = mix3([0.47, 0.46, 0.42], [0.66, 0.64, 0.58], f);
  const stained = mix3(c, [0.25, 0.28, 0.22], run * 0.55);
  return { c: mix3(stained, [0.2, 0.19, 0.17], Math.max(vein * 0.6, pit * 0.7)), h: 0.6 + f * 0.3 - vein * 0.12 - pit * 0.14, r: 0.5 };
}, { strength: 1.5 });

/** İnce Bizans tuğlası ve kalın harç. */
const brick = () => bake((u, v) => {
  const ROWS = 16;
  const row = Math.floor(v * ROWS);
  const bu = u * 6 + (row % 2) * 0.5;
  const col = Math.floor(bu) % 6;
  const wob = (fbm(u * 14, v * 14, 3, 14) - 0.5) * 0.2;
  const fu = bu - Math.floor(bu) + wob * 0.4;
  const fv = v * ROWS - row + wob;
  const m = smoothstep(0.02, 0.07, fu) * smoothstep(0.98, 0.93, fu) * smoothstep(0.16, 0.3, fv) * smoothstep(0.96, 0.84, fv);
  const id = noise2(col * 7.3 + 4, row * 5.9);
  const f = fbm(u * 10, v * 10, 5, 10);
  const lime = smoothstep(0.55, 0.72, fbm(u * 4 + 6, v * 4 + 1, 5, 4));
  const c = mix3([0.3, 0.29, 0.26], mix3([0.2, 0.14, 0.11], [0.38, 0.27, 0.2], id * 0.7 + f * 0.3), m);
  return { c: mix3(c, [0.5, 0.5, 0.45], lime * 0.6), h: m * 0.55 + f * 0.35, r: 0.8 };
}, { strength: 2.6 });

const metal = () => bake((u, v) => {
  const f = fbm(u * 8, v * 8, 6, 8);
  const rust = smoothstep(0.42, 0.62, fbm(u * 5 + 2, v * 5 + 7, 6, 5));
  const scratch = Math.pow(noise2(u * 6, v * 180, 0), 6);
  const c = mix3([0.19, 0.2, 0.205].map((x) => x + scratch * 0.14), mix3([0.23, 0.11, 0.06], [0.42, 0.22, 0.11], f), rust);
  return { c, h: 0.4 + rust * (f - 0.3) * 0.7, r: 0.42 + rust * 0.48 };
}, { strength: 2 });

/** Çürümüş gemi sacı: alfa kanalında pas delikleri. */
const hull = () => bake((u, v) => {
  const f = fbm(u * 8, v * 8, 6, 8);
  const rust = smoothstep(0.36, 0.6, fbm(u * 4 + 2, v * 4 + 7, 6, 4));
  const hole = fbm(u * 5 + 13, v * 5 + 4, 6, 5);
  const seam = smoothstep(0.012, 0.0, Math.abs((v * 6) % 1 - 0.5) / 6) + smoothstep(0.01, 0, Math.abs((u * 4) % 1 - 0.5) / 4);
  const c = mix3([0.16, 0.19, 0.2], mix3([0.17, 0.08, 0.045], [0.4, 0.2, 0.1], f), Math.max(rust, smoothstep(0.54, 0.62, hole)));
  return { c: c.map((x) => x * (1 - seam * 0.45)), h: 0.5 + rust * (f - 0.3) * 0.6 + seam * 0.25, r: 0.5 + rust * 0.4, a: hole > 0.645 ? 0 : 1 };
}, { strength: 2.4 });

const bark = () => bake((u, v) => {
  const w = fbm(u * 5, v * 3, 4, 0) * 0.9;
  const r = Math.pow(ridge(u * 12 + w * 2, v * 3, 4, 0), 1.6);
  const f = fbm(u * 24, v * 24, 4, 24);
  return { c: mix3([0.075, 0.06, 0.05], [0.29, 0.245, 0.205], r * 0.7 + f * 0.25), h: r * 0.75 + f * 0.2, r: 0.93 };
}, { strength: 3 });

const roof = () => bake((u, v) => {
  const ROWS = 8;
  const row = Math.floor(v * ROWS);
  const bu = u * 8 + (row % 2) * 0.5;
  const fu = bu - Math.floor(bu);
  const fv = v * ROWS - row;
  const id = noise2((Math.floor(bu) % 8) * 3.3, row * 7.1);
  const edge = smoothstep(0, 0.05, fu) * smoothstep(1, 0.95, fu);
  const c = mix3([0.12, 0.105, 0.1], [0.3, 0.255, 0.23], id * 0.7 + fbm(u * 20, v * 20, 3, 20) * 0.4);
  return { c: c.map((x) => x * (0.35 + edge * 0.65) * (0.55 + fv * 0.45)), h: (1 - fv) * 0.7 * edge + id * 0.15, r: 0.85 };
}, { strength: 2.4 });

/** Canavar derisi: ıslak, damarlı, gözenekli. */
const skin = () => bake((u, v) => {
  const vein = smoothstep(0.93, 0.99, ridge(u * 5, v * 5, 5, 5));
  const pore = noise2(u * 200, v * 200, 200);
  const f = fbm(u * 6, v * 6, 5, 6);
  const blotch = smoothstep(0.45, 0.7, fbm(u * 4 + 8, v * 4, 5, 4));
  const c = mix3([0.62, 0.66, 0.62], [0.34, 0.39, 0.38], blotch * 0.8);
  return { c: mix3(c, [0.2, 0.22, 0.3], vein * 0.6).map((x) => x * (0.8 + f * 0.35)), h: f * 0.5 + pore * 0.12 + vein * 0.2, r: 0.32 + pore * 0.2 + blotch * 0.15 };
}, { strength: 2.4 });

function canvasTexture(w, h, draw) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  draw(canvas.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Çam dalı kartı (alfa kesmeli). */
const pineBranch = () => canvasTexture(256, 256, (g) => {
  const rng = makeRng(77);
  g.lineCap = 'round';
  const twig = (x0, y0, x1, y1, w, needles) => {
    g.strokeStyle = '#2b2119';
    g.lineWidth = w;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    const a = Math.atan2(y1 - y0, x1 - x0);
    for (let i = 0; i < needles; i++) {
      const t = i / needles;
      const x = lerp(x0, x1, t), y = lerp(y0, y1, t);
      const len = (15 + rng() * 14) * (1 - t * 0.35);
      const side = i % 2 ? 1 : -1;
      const na = a + side * (0.55 + rng() * 0.5);
      const s = 20 + rng() * 26;
      g.strokeStyle = `rgb(${s * 0.75 | 0},${s * 1.25 + 12 | 0},${s * 0.8 | 0})`;
      g.lineWidth = 1.7;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(na) * len, y + Math.sin(na) * len); g.stroke();
    }
  };
  twig(128, 256, 128, 12, 6, 120);
  for (let i = 0; i < 9; i++) {
    const y = 226 - i * 23;
    const l = 108 - i * 9.5;
    for (const s of [-1, 1]) twig(128, y, 128 + s * l * (0.8 + rng() * 0.2), y - l * 0.55 + 12, 3, 60);
  }
});

const glow = () => canvasTexture(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.2, 'rgba(255,255,255,0.45)');
  r.addColorStop(0.5, 'rgba(255,255,255,0.1)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});

const smoke = () => canvasTexture(128, 128, (g) => {
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const d = Math.hypot(x - 64, y - 64) / 64;
      const a = smoothstep(1, 0.1, d) * smoothstep(0.25, 0.75, fbm(x / 22, y / 22, 5));
      img.data.set([255, 255, 255, a * 255], (y * 128 + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
});

/** Mezar taşı / tabela yazısı. */
export const textTexture = (lines, { w = 256, h = 256, bg = '#4a4a46', fg = '#1c1c1a', font = 26 } = {}) =>
  canvasTexture(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${Math.random() > 0.5 ? '255,255,255' : '0,0,0'},${Math.random() * 0.07})`;
      g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 1 + Math.random() * 4);
    }
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((line, i) => {
      g.font = `${font}px Forum, serif`;
      g.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * font * 1.35);
    });
  });

/** Shader'ların kullandığı 4 kanallı, kenarları birleşen gürültü. */
const noiseTexture = () => {
  const N = 256;
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / N, v = y / N;
      data.set([
        fbm(u * 8, v * 8, 5, 8) * 255,
        fbm(u * 16 + 5, v * 16, 4, 16) * 255,
        ridge(u * 8 + 3, v * 8 + 9, 5, 8) * 255,
        Math.random() * 255,
      ], (y * N + x) * 4);
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const BUILDERS = { noise: noiseTexture, rock, ground, sand, dirt, wood, plaster, stone, marble, brick, steel, metal, hull, bark, roof, skin, pineBranch, glow, smoke };

export const tex = {};

/** Dokuları sırayla üretir; her adımda ekrana nefes aldırır. */
export async function buildTextures(onProgress) {
  const entries = Object.entries(BUILDERS);
  for (let i = 0; i < entries.length; i++) {
    const [name, build] = entries[i];
    tex[name] = build();
    onProgress((i + 1) / entries.length);
    await new Promise((r) => setTimeout(r));
  }
}

const cache = new Map();

/** Paylaşılan standart malzeme. */
/** Dünya konumuna bağlı lekeler doku tekrarını kırar; yağmurda yüzeyler ıslanıp parlar. */
const BLENDED = ['plaster', 'marble', 'rock'];
function weathered(name, mat) {
  const blended = BLENDED.includes(name);
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uNoise: U.uNoise, uWet: U.uWet });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacro;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 macroPos = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          macroPos = instanceMatrix * macroPos;
        #endif
        vMacro = (modelMatrix * macroPos).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMacro; uniform sampler2D uNoise; uniform float uWet;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float macroA = texture2D(uNoise, (vMacro.xz + vMacro.y * vec2(0.7, -0.4)) * 0.031).r;
        float macroB = texture2D(uNoise, vec2(vMacro.x + vMacro.z, vMacro.y * 0.16) * 0.21).g;
        ${blended ? 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv * 0.71 + vec2(0.37, 0.19)).rgb * diffuse, smoothstep(0.42, 0.56, texture2D(uNoise, vMacro.zy * 0.047 + vMacro.x * 0.03).g));' : ''}
        diffuseColor.rgb *= mix(0.62, 1.22, smoothstep(0.25, 0.75, macroA)) * mix(0.8, 1.1, macroB) * (1.0 - uWet * 0.22);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - uWet * (0.25 + 0.3 * macroA);');
  };
  mat.customProgramCacheKey = () => `weathered${blended}`;
  return mat;
}

export function material(name, opts = {}) {
  const key = name + JSON.stringify(opts);
  if (!cache.has(key)) {
    const t = tex[name];
    cache.set(key, weathered(name, new THREE.MeshStandardMaterial({
      map: t.map, normalMap: t.normalMap, roughnessMap: null, roughness: 0.85, metalness: 0,
      ...(name === 'metal' ? { metalness: 0.55, roughness: 0.6 } : {}), ...opts,
    })));
  }
  return cache.get(key);
}
