// Matematik, gürültü ve küçük yardımcılar.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const angleDiff = (a, b) => {
  const d = (a - b) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};

/** Tekrarlanabilir rastgele sayı üreteci (mulberry32). */
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HASH_SIZE = 65536;
const hashTable = (() => {
  const rng = makeRng(1951);
  return Float32Array.from({ length: HASH_SIZE }, () => rng());
})();
const hash2 = (x, y) => hashTable[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) & (HASH_SIZE - 1)];

/** Değer gürültüsü 0..1; period verilirse kenarları birleşir. */
export function noise2(x, y, period = 0) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10);
  const v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  let x0 = xi, x1 = xi + 1, y0 = yi, y1 = yi + 1;
  if (period) {
    x0 = ((x0 % period) + period) % period;
    x1 = ((x1 % period) + period) % period;
    y0 = ((y0 % period) + period) % period;
    y1 = ((y1 % period) + period) % period;
  }
  return lerp(lerp(hash2(x0, y0), hash2(x1, y0), u), lerp(hash2(x0, y1), hash2(x1, y1), u), v);
}

export function fbm(x, y, octaves = 4, period = 0, gain = 0.5) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(x * f + i * 17, y * f + i * 31, period ? period * f : 0) * amp;
    norm += amp;
    amp *= gain;
    f *= 2;
  }
  return sum / norm;
}

export const ridge = (x, y, octaves = 4, period = 0) => 1 - Math.abs(fbm(x, y, octaves, period) * 2 - 1);

/** Voronoi: en yakın iki hücre uzaklığı ve hücre kimliği. */
export function voronoi(x, y, period) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (((xi + i) % period) + period) % period;
      const cy = (((yi + j) % period) + period) % period;
      const dx = xi + i + hash2(cx, cy + 97) - x;
      const dy = yi + j + hash2(cx + 53, cy) - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < d1) { d2 = d1; d1 = d; id = hash2(cx + 11, cy + 7); } else if (d < d2) d2 = d;
    }
  }
  return { d1, d2, id };
}

/** Birden çok geometriyi (position/normal/uv/color) tek geometride birleştirir. */
export function mergeGeometries(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const total = parts.reduce((n, g) => n + g.attributes.position.count, 0);
  const out = new THREE.BufferGeometry();
  const sizes = { position: 3, normal: 3, uv: 2, color: 3 };
  for (const [name, size] of Object.entries(sizes)) {
    if (name === 'color' && !parts.some((g) => g.attributes.color)) continue;
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of parts) {
      const a = g.attributes[name];
      const n = g.attributes.position.count * size;
      if (a) arr.set(a.array.subarray(0, n), o);
      else if (name === 'color') arr.fill(1, o, o + n);
      o += n;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

export function paint(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([r, g, b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Dünya ölçüsünde UV'li kutu: doku her boyda aynı yoğunlukta görünür. */
export function boxGeo(w, h, d, x = 0, y = 0, z = 0, uvScale = 0.5, rotY = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, uv.getX(k) * dims[f][0] * uvScale + x * 0.37, uv.getY(k) * dims[f][1] * uvScale + y * uvScale);
    }
  }
  if (rotY) g.rotateY(rotY);
  g.translate(x, y, z);
  return g;
}

export const wait = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));
