// Adanın haritası: yükseklik fonksiyonu, mekân konumları, patikalar.
import { clamp, fbm, lerp, noise2, ridge, smoothstep } from './util.js';

export const WORLD = 280;
export const GRID = 320;
export const SEA = 0;

/** Düzleştirilmiş zeminler. rot: yapının dönüşü (radyan). */
export const POI = {
  lighthouse: { x: 18, z: -38, r: 11, h: 13.5, rot: 0.4, name: 'Fener Kulesi' },
  house: { x: -8, z: -14, r: 10, h: 8.8, rot: -0.35, name: 'Bekçi Evi' },
  shed: { x: 38, z: -8, r: 8, h: 8.2, rot: 0.9, name: 'Jeneratör Kulübesi' },
  chapel: { x: -54, z: -26, r: 11, h: 9.6, rot: 1.1, name: 'Şapel' },
  graves: { x: -60, z: 6, r: 12, h: 7.4, rot: 0.2, name: 'Mezarlık' },
  boathouse: { x: 15, z: 72, r: 8, h: 1.7, rot: 0.15, name: 'Kayıkhane' },
  dock: { x: -12, z: 84, r: 5, h: 1.35, rot: 0, name: 'İskele' },
  wreck: { x: 74, z: 34, r: 13, h: 1.0, rot: 0.7, name: 'Meltem Enkazı' },
  well: { x: -18, z: 28, r: 7, h: 6.2, rot: 0, name: 'Kuyu' },
  stones: { x: 44, z: 20, r: 8, h: 6.4, rot: 0, name: 'Dikilitaşlar' },
};

export const PATHS = [
  ['lighthouse', 'house'], ['lighthouse', 'shed'], ['house', 'well'], ['house', 'chapel'], ['chapel', 'graves'],
  ['graves', 'well'], ['well', 'dock'], ['dock', 'boathouse'], ['boathouse', 'stones'], ['stones', 'wreck'], ['stones', 'shed'],
].map(([a, b]) => {
  const A = POI[a], B = POI[b];
  const dx = B.x - A.x, dz = B.z - A.z;
  const len = Math.hypot(dx, dz);
  const pts = [];
  const N = Math.ceil(len / 3);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const bend = Math.sin(t * Math.PI) * (noise2(A.x + t * 4, B.z + 3) - 0.5) * 22;
    pts.push([A.x + dx * t - (dz / len) * bend, A.z + dz * t + (dx / len) * bend]);
  }
  return pts;
});

export function pathDistance(x, z) {
  let best = 99;
  for (const pts of PATHS) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      if (Math.abs(ax - x) > best + 4 || Math.abs(az - z) > best + 4) continue;
      const vx = bx - ax, vz = bz - az;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz));
      best = Math.min(best, Math.hypot(ax + vx * t - x, az + vz * t - z));
    }
  }
  return best;
}

function rawHeight(x, z) {
  const angle = Math.atan2(z, x);
  const d = Math.hypot(x / 1.08, z);
  const edge = 92 + (noise2(Math.cos(angle) * 2.2 + 7, Math.sin(angle) * 2.2 + 7) - 0.5) * 34;
  // Kuzey uçurum, güney kumsal.
  const north = smoothstep(0.1, -0.75, z / Math.max(d, 1));
  const width = lerp(52, 13, north);
  const inland = smoothstep(edge, edge - width, d);
  const shelf = smoothstep(edge + 42, edge, d);
  const hills = fbm(x * 0.022 + 5, z * 0.022 + 9, 5);
  const rough = ridge(x * 0.05, z * 0.05, 4) * north * inland;
  let h = -9 + shelf * 8.4 + inland * 6.2 + inland * (hills - 0.35) * 11 + rough * 2.6;
  h += 5.2 * Math.exp(-((x - 18) ** 2 + (z + 38) ** 2) / 900) * inland;
  h += 7 * Math.exp(-((x + 78) ** 2 + (z + 52) ** 2) / 380) * inland;
  h += (fbm(x * 0.16, z * 0.16, 3) - 0.5) * 0.9 * inland;
  return h;
}

export function buildHeightfield() {
  const n = GRID + 1;
  const height = new Float32Array(n * n);
  const path = new Float32Array(n * n);
  const pad = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = (i / GRID - 0.5) * WORLD;
      const z = (j / GRID - 0.5) * WORLD;
      let h = rawHeight(x, z);
      const pd = Math.hypot(x, z) < 130 ? pathDistance(x, z) : 99;
      let padMask = 0;
      for (const p of Object.values(POI)) {
        const m = smoothstep(p.r * 1.9, p.r * 0.85, Math.hypot(x - p.x, z - p.z));
        h = lerp(h, p.h, m);
        padMask = Math.max(padMask, m);
      }
      if (pd < 5 && h < 1.2) h = lerp(h, 1.2, smoothstep(5, 1.5, pd));
      const k = j * n + i;
      const wob = (fbm(x * 0.4, z * 0.4, 3) - 0.5) * 1.6;
      path[k] = smoothstep(2.3, 0.9, pd + wob);
      height[k] = h - path[k] * 0.12;
      pad[k] = padMask;
    }
  }
  smoothPaths(height, path, n);
  return { height, path, pad, n };
}

/** Patikaları yürünebilir eğime yumuşatır. */
function smoothPaths(height, path, n) {
  for (let pass = 0; pass < 14; pass++) {
    const src = height.slice();
    for (let j = 1; j < n - 1; j++) {
      for (let i = 1; i < n - 1; i++) {
        const k = j * n + i;
        if (path[k] < 0.05) continue;
        const avg = (src[k - 1] + src[k + 1] + src[k - n] + src[k + n]) / 4;
        height[k] = lerp(src[k], avg, path[k] * 0.9);
      }
    }
  }
}
