// Canavar gövdesi: işaretli uzaklık alanından (SDF) yüzey ağı çıkarılır ve iskelete bağlanır.
import * as THREE from 'three';
import { tex } from './textures.js';
import { clamp, fbm, makeRng, noise2, smoothstep } from './util.js';

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);

/** Gövde ölçüleri: her tür aynı iskeletin farklı oranlarıdır. */
export const BODIES = {
  drowned: { hip: 0.92, chest: 1.36, neck: 1.52, head: 1.66, shoulder: 0.2, arm: 0.34, fore: 0.36, hand: 0.2, legW: 0.1, thick: 1, gaunt: 1, bloat: 0.3, cloth: 'rags', cell: 0.021, seed: 1 },
  bloated: { hip: 0.88, chest: 1.3, neck: 1.46, head: 1.58, shoulder: 0.25, arm: 0.33, fore: 0.33, hand: 0.17, legW: 0.13, thick: 1.35, gaunt: 0.2, bloat: 1.5, cloth: 'rags', cell: 0.022, seed: 3 },
  crawler: { hip: 0.9, chest: 1.34, neck: 1.55, head: 1.72, shoulder: 0.19, arm: 0.44, fore: 0.5, hand: 0.27, legW: 0.1, thick: 0.78, gaunt: 1.6, bloat: 0, cloth: 'none', cell: 0.02, seed: 5 },
  echo: { hip: 1.12, chest: 1.62, neck: 1.86, head: 2.02, shoulder: 0.2, arm: 0.5, fore: 0.56, hand: 0.3, legW: 0.1, thick: 0.85, gaunt: 2, bloat: 0, cloth: 'none', cell: 0.023, seed: 11, blind: true },
  bride: { hip: 0.98, chest: 1.42, neck: 1.6, head: 1.75, shoulder: 0.17, arm: 0.33, fore: 0.36, hand: 0.24, legW: 0.08, thick: 0.8, gaunt: 1.2, bloat: 0, cloth: 'dress', cell: 0.021, seed: 7 },
  captain: { hip: 1.3, chest: 1.98, neck: 2.24, head: 2.42, shoulder: 0.31, arm: 0.58, fore: 0.62, hand: 0.34, legW: 0.13, thick: 1.4, gaunt: 1.1, bloat: 0.1, cloth: 'coat', cell: 0.029, seed: 9 },
};

function skeletonPoints(b) {
  const p = {
    hips: [0, b.hip, 0], spine: [0, (b.hip + b.chest) / 2, 0.01], chest: [0, b.chest, 0], neck: [0, b.neck, 0.015], head: [0, b.head, 0.05],
  };
  // Kollar bağlama pozunda yana-aşağı açık durur.
  const ax = Math.sin(0.5), ay = -Math.cos(0.5);
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const sh = [s * b.shoulder, b.chest + 0.05, 0];
    const el = [sh[0] + s * ax * b.arm, sh[1] + ay * b.arm, 0];
    const wr = [el[0] + s * ax * b.fore, el[1] + ay * b.fore, 0.01];
    p[`arm${n}`] = sh; p[`fore${n}`] = el; p[`hand${n}`] = wr;
    p[`tip${n}`] = [wr[0] + s * ax * b.hand, wr[1] + ay * b.hand, 0.02];
    p[`thigh${n}`] = [s * b.legW, b.hip - 0.03, 0];
    p[`shin${n}`] = [s * b.legW * 1.05, b.hip * 0.52, 0.02];
    p[`foot${n}`] = [s * b.legW * 1.05, 0.07, -0.02];
    p[`toe${n}`] = [s * b.legW * 1.25, 0.035, 0.17];
  }
  return p;
}

const PARENTS = {
  hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR',
};
export const BONES = Object.keys(PARENTS);

function makeSDF(b, P) {
  const T = b.thick;
  const segs = [];
  const cap = (a, c, r0, r1, k = 0.05) => segs.push({ a: P[a] ?? a, c: P[c] ?? c, r0: r0 * T, r1: r1 * T, k });
  cap('hips', 'spine', 0.105, 0.085, 0.09);
  cap('spine', 'chest', 0.09, 0.125, 0.1);
  cap([-b.shoulder * 0.8, b.chest + 0.05, -0.01], [b.shoulder * 0.8, b.chest + 0.05, -0.01], 0.062, 0.062, 0.09);
  cap('neck', 'head', 0.045, 0.05, 0.05);
  cap('chest', 'neck', 0.07, 0.045, 0.06);
  for (const n of ['L', 'R']) {
    cap(`arm${n}`, `fore${n}`, 0.052, 0.034, 0.05);
    cap(`fore${n}`, `hand${n}`, 0.038, 0.023, 0.03);
    cap(`thigh${n}`, `shin${n}`, 0.082, 0.048, 0.07);
    cap(`shin${n}`, `foot${n}`, 0.052, 0.03, 0.04);
    cap(`foot${n}`, `toe${n}`, 0.036, 0.024, 0.04);
  }
  const H = P.head;
  const hs = 0.85 + T * 0.15 + (b.chest - 1.36) * 0.35;
  const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
    const dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
    return (Math.sqrt(dx * dx + dy * dy + dz * dz) - 1) * Math.min(rx, ry, rz);
  };
  return (x, y, z) => {
    let d = 9;
    for (const s of segs) {
      const vx = s.c[0] - s.a[0], vy = s.c[1] - s.a[1], vz = s.c[2] - s.a[2];
      const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2];
      const h = clamp((px * vx + py * vy + pz * vz) / (vx * vx + vy * vy + vz * vz));
      const q = Math.hypot(px - vx * h, py - vy * h, pz - vz * h) - (s.r0 + (s.r1 - s.r0) * h);
      d = smin(d, q, s.k);
    }
    // Göğüs kafesi ve karın
    d = smin(d, ell(x, y, z, 0, b.chest - 0.09, 0.012, 0.155 * T, 0.21, 0.108 * T), 0.08);
    if (b.bloat > 0) d = smin(d, ell(x, y, z, 0, b.hip + 0.16, 0.05 * b.bloat, 0.12 * T + 0.03 * b.bloat, 0.17, 0.09 * T + 0.05 * b.bloat), 0.09);
    if (Math.abs(y - b.chest) < 0.4 && Math.abs(x) < 0.3) {
      const ribs = Math.sin((y - Math.abs(x) * 0.55) * 105) * 0.5 + 0.5;
      const zone = smoothstep(b.chest - 0.34, b.chest - 0.22, y) * smoothstep(b.chest + 0.02, b.chest - 0.05, y) * smoothstep(0.02, 0.06, Math.abs(x));
      d += ribs * zone * 0.009 * b.gaunt;
      d += smoothstep(0.02, 0, Math.abs(x)) * 0.006 * b.gaunt;
      if (z < 0) d -= (Math.sin(y * 78) * 0.5 + 0.5) * smoothstep(0.035, 0, Math.abs(x)) * 0.014 * b.gaunt;
    }
    // Kafa
    if (Math.hypot(x, y - H[1], z - H[2]) < 0.34 * hs + 0.1) {
      const u = x / hs, v = (y - H[1]) / hs, w = (z - H[2]) / hs;
      let h = ell(u, v, w, 0, 0.03, -0.01, 0.088, 0.115, 0.108);
      h = smin(h, ell(u, v, w, 0, -0.085, 0.045, 0.056, 0.075, 0.055), 0.05);
      h = smin(h, ell(Math.abs(u), v, w, 0.052, -0.02, 0.062, 0.03, 0.018, 0.03), 0.03);
      h = smin(h, ell(Math.abs(u), v, w, 0.03, 0.035, 0.085, 0.035, 0.013, 0.02), 0.02);
      // Yankı'nın göz çukuru yoktur; ağzı yüzünü yarar.
      if (!b.blind) h = smax(h, -ell(Math.abs(u), v, w, 0.036, 0.008, 0.098, 0.024, 0.021, 0.034), 0.016);
      h = smax(h, -ell(u, v, w, 0, -0.035, 0.108, 0.011, 0.018, 0.02), 0.01);
      h = smax(h, -ell(u, v, w, 0, b.blind ? -0.085 : -0.105, 0.088, b.blind ? 0.04 : 0.031, b.blind ? 0.08 : 0.047, 0.06), 0.014);
      d = smin(d, h * hs, 0.02);
    }
    if (b.cloth === 'dress') {
      const t = clamp((b.hip + 0.1 - y) / (b.hip + 0.1));
      if (y < b.hip + 0.16) {
        const a = Math.atan2(z, x);
        const fold = Math.sin(a * 9 + y * 3) * 0.02 * t + Math.sin(a * 17 + 2) * 0.009 * t;
        const hem = 0.05 + noise2(a * 3 + 9, 2) * 0.16;
        let q = (Math.hypot(x, z * 1.15) - (0.115 + t * 0.27 + fold)) * 0.8;
        q = smax(q, hem - y, 0.02);
        d = smin(d, q, 0.05);
      }
    } else if (b.cloth === 'coat') {
      const top = b.chest + 0.02;
      if (y < top && y > 0.35) {
        const t = clamp((top - y) / (top - 0.4));
        const a = Math.atan2(z, x);
        const fold = Math.sin(a * 7 + y * 2) * 0.018 * t;
        let q = (Math.hypot(x, z * 1.25) - (0.215 + t * 0.15 + fold)) * 0.75;
        q = smax(q, 0.42 + noise2(a * 4, 5) * 0.3 - y, 0.03);
        q = smax(q, -(Math.abs(x) - 0.03 - t * 0.09) + (z > 0 ? 0 : 1), 0.02);
        d = smin(d, q, 0.04);
      }
    } else if (b.cloth === 'rags' && y < b.hip + 0.05 && y > 0.25) {
      const n = noise2(Math.atan2(z, x) * 5 + b.seed, 3);
      if (y > 0.34 + n * 0.32) d -= 0.013 + noise2(x * 40, y * 18) * 0.007;
    }
    d += (fbm(x * 11 + b.seed, y * 11 + z * 9, 3) - 0.5) * 0.017;
    return d;
  };
}

/** Naive Surface Nets: tablosuz, pürüzsüz eş yüzey. */
function surfaceNets(sdf, min, max, cell) {
  const n = min.map((m, i) => Math.ceil((max[i] - m) / cell) + 1);
  const [nx, ny, nz] = n;
  const field = new Float32Array(nx * ny * nz);
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let l = 0; l < nx; l++, i++) field[i] = sdf(min[0] + l * cell, min[1] + j * cell, min[2] + k * cell);
  const index = new Int32Array(field.length).fill(-1);
  const pos = [], tri = [];
  const at = (x, y, z) => x + nx * (y + ny * z);
  const corners = [0, 1, nx, nx + 1, nx * ny, nx * ny + 1, nx * ny + nx, nx * ny + nx + 1];
  const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let z = 0; z < nz - 1; z++) {
    for (let y = 0; y < ny - 1; y++) {
      for (let x = 0; x < nx - 1; x++) {
        const i = at(x, y, z);
        let mask = 0;
        for (let c = 0; c < 8; c++) if (field[i + corners[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let sx = 0, sy = 0, sz = 0, cnt = 0;
        for (const [a, b] of edges) {
          const va = field[i + corners[a]], vb = field[i + corners[b]];
          if ((va < 0) === (vb < 0)) continue;
          const t = va / (va - vb);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          cnt++;
        }
        index[i] = pos.length / 3;
        pos.push(min[0] + (x + sx / cnt) * cell, min[1] + (y + sy / cnt) * cell, min[2] + (z + sz / cnt) * cell);
      }
    }
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) tri.push(a, c, b, a, d, c); else tri.push(a, b, c, a, c, d); };
  for (let z = 1; z < nz - 1; z++) {
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const i = at(x, y, z), s = field[i] < 0;
        if (s !== field[i + 1] < 0) quad(index[i], index[i - nx], index[i - nx - nx * ny], index[i - nx * ny], s);
        if (s !== field[i + nx] < 0) quad(index[i], index[i - nx * ny], index[i - nx * ny - 1], index[i - 1], s);
        if (s !== field[i + nx * ny] < 0) quad(index[i], index[i - 1], index[i - 1 - nx], index[i - nx], s);
      }
    }
  }
  return { pos, tri };
}

const segDist = (p, a, b) => {
  const vx = b[0] - a[0], vy = b[1] - a[1], vz = b[2] - a[2];
  const h = clamp(((p[0] - a[0]) * vx + (p[1] - a[1]) * vy + (p[2] - a[2]) * vz) / (vx * vx + vy * vy + vz * vz || 1));
  return Math.hypot(p[0] - a[0] - vx * h, p[1] - a[1] - vy * h, p[2] - a[2] - vz * h);
};

function buildBody(name) {
  const b = BODIES[name];
  const P = skeletonPoints(b);
  const reach = Math.abs(P.tipL[0]) + 0.12;
  const depth = b.cloth === 'dress' ? 0.44 : b.cloth === 'coat' ? 0.42 : 0.3;
  const { pos, tri } = surfaceNets(makeSDF(b, P), [-reach, -0.04, -depth], [reach, b.head + 0.32, depth], b.cell);
  const ends = {
    hips: P.spine, spine: P.chest, chest: P.neck, neck: P.head, head: [0, b.head + 0.14, 0.03],
    ...Object.fromEntries(['L', 'R'].flatMap((n) => [[`arm${n}`, P[`fore${n}`]], [`fore${n}`, P[`hand${n}`]], [`hand${n}`, P[`tip${n}`]], [`thigh${n}`, P[`shin${n}`]], [`shin${n}`, P[`foot${n}`]], [`foot${n}`, P[`toe${n}`]]])),
  };
  const extra = appendages(b, P);
  const count = pos.length / 3 + extra.pos.length / 3;
  const all = new Float32Array(count * 3);
  all.set(pos); all.set(extra.pos, pos.length);
  const col = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const si = new Uint16Array(count * 4), sw = new Float32Array(count * 4);
  const skin = [0.62, 0.68, 0.66], dark = [0.055, 0.05, 0.06];
  const clothColor = { dress: [0.72, 0.7, 0.65], coat: [0.1, 0.12, 0.15], rags: [0.2, 0.19, 0.17], none: [0.4, 0.43, 0.42] }[b.cloth];
  for (let i = 0; i < count; i++) {
    const p = [all[i * 3], all[i * 3 + 1], all[i * 3 + 2]];
    const ei = i - pos.length / 3;
    if (ei >= 0) {
      const bone = BONES.indexOf(extra.bone[ei]);
      si.set([bone, 0, 0, 0], i * 4); sw.set([1, 0, 0, 0], i * 4);
      col.set(extra.col[ei], i * 3);
      uv.set([p[0] * 3, p[1] * 3], i * 2);
      continue;
    }
    const near = BONES.map((n, k) => {
      let d = segDist(p, P[n], ends[n]);
      if (b.cloth === 'dress' && p[1] < b.hip && /thigh|shin|foot/.test(n)) d += n.startsWith('thigh') ? 0.06 : 0.4;
      if (b.cloth === 'coat' && p[1] > 0.4 && /shin|foot/.test(n)) d += 0.25;
      return [d, k];
    }).sort((x, y) => x[0] - y[0]).slice(0, 4);
    const w = near.map(([d]) => 1 / (d - near[0][0] * 0.75 + 0.012) ** 3);
    const sum = w.reduce((x, y) => x + y, 0);
    near.forEach(([, k], q) => { si[i * 4 + q] = k; sw[i * 4 + q] = w[q] / sum; });
    // Renk
    const h = [(p[0]) / 1, p[1] - b.head, p[2] - 0.05];
    const mouth = smoothstep(0.075, 0.03, Math.hypot(h[0], (h[1] + 0.105) * 0.8, h[2] - 0.08));
    const eye = b.blind ? 0 : smoothstep(0.045, 0.018, Math.hypot(Math.abs(h[0]) - 0.036, h[1] - 0.008, h[2] - 0.09));
    const ext = smoothstep(0.35, 0.05, p[1]) * 0.5 + (Math.abs(p[0]) > b.shoulder + b.arm * 0.5 + b.fore * 0.45 ? 0.45 : 0);
    const n = fbm(p[0] * 9 + 3, p[1] * 7 + p[2] * 8, 4);
    let cloth = 0;
    const a = Math.atan2(p[2], p[0]);
    if (b.cloth === 'dress') cloth = smoothstep(b.chest + 0.02, b.chest - 0.03, p[1]) * (Math.abs(p[0]) < b.shoulder + 0.06 || p[1] < b.hip ? 1 : 0);
    else if (b.cloth === 'coat') cloth = p[1] > 0.45 && p[1] < b.neck - 0.02 && Math.abs(p[0]) < b.shoulder + b.arm * 0.45 + b.fore * 0.42 ? 1 : 0.35;
    else if (b.cloth === 'rags') cloth = p[1] < b.hip + 0.05 && p[1] > 0.34 + noise2(a * 5 + b.seed, 3) * 0.32 ? 1 : p[1] < b.chest + 0.09 && p[1] > b.chest - 0.12 + n * 0.3 && Math.abs(p[0]) < 0.3 ? 0.8 : 0;
    const base = skin.map((c, q) => (c * (1 - cloth) + clothColor[q] * cloth) * (0.55 + n * 0.8));
    const k = clamp(Math.max(mouth, eye, ext * 0.8));
    col.set(base.map((c, q) => c * (1 - k) + dark[q] * k), i * 3);
    uv.set([(a / Math.PI) * 1.5 + p[0], p[1] * 1.8], i * 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(all, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setIndex([...tri, ...extra.tri.map((t) => t + pos.length / 3)]);
  g.computeVertexNormals();
  return { geometry: g, P, b };
}

/** Pençeler, dişler, sarkan yosun ve saç. */
function appendages(b, P) {
  const pos = [], tri = [], bone = [], col = [];
  const rng = makeRng(b.seed * 31);
  const push = (p, bn, c) => { pos.push(...p); bone.push(bn); col.push(c); return pos.length / 3 - 1; };
  const spike = (pts, r, bn, c) => {
    const S = 5;
    let prev = null;
    pts.forEach((p, i) => {
      const rr = r * (1 - i / (pts.length - 1)) + 0.0008;
      const ring = [];
      for (let k = 0; k < S; k++) { const a = (k / S) * Math.PI * 2; ring.push(push([p[0] + Math.cos(a) * rr, p[1] + Math.sin(a) * rr * 0.4, p[2] + Math.sin(a) * rr], bn, c)); }
      if (prev) for (let k = 0; k < S; k++) { const q = (k + 1) % S; tri.push(prev[k], ring[k], prev[q], prev[q], ring[k], ring[q]); }
      prev = ring;
    });
  };
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const w = P[`hand${n}`], t = P[`tip${n}`];
    const dx = t[0] - w[0], dy = t[1] - w[1];
    for (let f = 0; f < 5; f++) {
      const sp = (f - 2) * 0.017 * (b.hand / 0.2);
      const len = f === 0 ? 0.7 : 1 + (f === 2 ? 0.15 : 0);
      const out = f === 0 ? 0.05 : 0;
      spike([[w[0], w[1], w[2] + sp * 0.7], [w[0] + dx * 0.5 * len, w[1] + dy * 0.5 * len, w[2] + sp * 1.7 + out * 0.7], [w[0] + dx * 0.85 * len - s * 0.005, w[1] + dy * 0.85 * len, w[2] + sp * 2.0 + 0.02 + out], [w[0] + dx * 1.15 * len - s * 0.03, w[1] + dy * 1.2 * len, w[2] + sp * 2.0 + 0.035 + out]],
        0.014 * b.thick, `hand${n}`, [0.13, 0.13, 0.13]);
    }
  }
  const hy = b.head, hz = 0.05, hs = 0.85 + b.thick * 0.15 + (b.chest - 1.36) * 0.35;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * 1.9;
    const x = Math.sin(a) * 0.03 * hs, z = hz + (0.062 + Math.cos(a) * 0.035) * hs;
    spike([[x, hy - 0.064 * hs, z], [x * 0.95, hy - (0.085 + rng() * 0.014) * hs, z]], 0.0052, 'head', [0.6, 0.55, 0.4]);
    spike([[x * 0.9, hy - 0.15 * hs, z - 0.008], [x * 0.9, hy - (0.128 - rng() * 0.012) * hs, z - 0.004]], 0.0052, 'head', [0.55, 0.5, 0.36]);
  }
  const strand = (x, y, z, len, w, bn, c) => {
    let px = x, py = y, pz = z, prev = null;
    const a = Math.atan2(z, x) + (rng() - 0.5);
    for (let i = 0; i <= 4; i++) {
      const ww = w * (1 - i / 5);
      const l = push([px - Math.sin(a) * ww, py, pz + Math.cos(a) * ww], bn, c);
      const r = push([px + Math.sin(a) * ww, py, pz - Math.cos(a) * ww], bn, c);
      if (prev) tri.push(prev[0], prev[1], l, prev[1], r, l);
      prev = [l, r];
      px += Math.cos(a) * 0.012 + (rng() - 0.5) * 0.02; pz += Math.sin(a) * 0.012 + (rng() - 0.5) * 0.02; py -= len / 4;
    }
  };
  const hair = { echo: 8, bride: 90, drowned: 34, bloated: 14, crawler: 26, captain: 60 }[Object.keys(BODIES).find((k) => BODIES[k] === b)];
  for (let i = 0; i < hair; i++) {
    // Yüzün önünü açık bırak
    const a = 0.62 + rng() * (Math.PI * 2 - 1.24) + Math.PI / 2;
    const r = 0.088 * hs;
    strand(Math.cos(a) * r, hy + (0.05 + rng() * 0.09) * hs, hz - 0.012 + Math.sin(a) * r * 1.15, (b.cloth === 'dress' ? 0.42 : 0.16) + rng() * 0.16, 0.012, 'head', [0.035, 0.04, 0.035]);
  }
  if (b.cloth === 'rags' || b.cloth === 'coat') {
    for (let i = 0; i < 16; i++) {
      const s = rng() > 0.5 ? 1 : -1;
      strand(s * rng() * b.shoulder * 1.05, b.chest + 0.06, (rng() - 0.5) * 0.2, 0.2 + rng() * 0.35, 0.013, 'chest', [0.05, 0.085, 0.045]);
    }
  }
  return { pos, tri, bone, col };
}

const bodies = new Map();
export function prepareBody(name) {
  if (!bodies.has(name)) bodies.set(name, buildBody(name));
  return bodies.get(name);
}

const EYE_COLORS = { drowned: [2.2, 3.4, 3.0], bloated: [2.6, 3.0, 1.6], crawler: [4.2, 3.2, 1.4], bride: [3.4, 3.6, 4.4], captain: [7, 2.2, 0.6], echo: [0, 0, 0] };

/** Yanma + çözülme efektli deri malzemesi. */
function skinMaterial(name) {
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, map: tex.skin.map, normalMap: tex.skin.normalMap, normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: name === 'bride' ? 0.6 : 0.36, metalness: 0.02, side: THREE.DoubleSide, transparent: name === 'bride', opacity: 1,
  });
  const uniforms = { uDissolve: { value: 0 }, uBurn: { value: 0 }, uNoiseTex: { value: tex.noise } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uDissolve, uBurn; uniform sampler2D uNoiseTex;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        float dn = texture2D(uNoiseTex, vRest.xy * 0.55 + vRest.z * 0.4).r * 0.6 + texture2D(uNoiseTex, vRest.zy * 1.7 + vRest.x).g * 0.4;
        dn = clamp((dn - 0.28) / 0.44, 0.0, 1.0);
        float veins = texture2D(uNoiseTex, vRest.xy * 0.42 + vRest.z * 0.5).b;
        float cut = uDissolve * 1.1 - 0.06;
        if (dn < cut) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float rim = smoothstep(0.07, 0.0, dn - cut) * step(0.001, uDissolve);
        float ember = pow(smoothstep(0.8, 1.0, veins), 2.0) * uBurn + smoothstep(0.7, 1.0, dn) * uBurn * 0.18;
        totalEmissiveRadiance += vec3(5.0, 2.1, 0.5) * rim * 1.6 + vec3(5.0, 1.5, 0.25) * ember;`);
  };
  mat.customProgramCacheKey = () => `creature-${name === 'bride'}`;
  return { mat, uniforms };
}

export class CreatureModel {
  constructor(name) {
    const { geometry, P, b } = prepareBody(name);
    this.name = name;
    this.body = b;
    this.bones = {};
    for (const n of BONES) { this.bones[n] = new THREE.Bone(); }
    for (const n of BONES) {
      const parent = PARENTS[n];
      const p = P[n], q = parent ? P[parent] : [0, 0, 0];
      this.bones[n].position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      if (parent) this.bones[parent].add(this.bones[n]);
    }
    const { mat, uniforms } = skinMaterial(name);
    this.uniforms = uniforms;
    this.mesh = new THREE.SkinnedMesh(geometry, mat);
    this.mesh.add(this.bones.hips);
    this.mesh.bind(new THREE.Skeleton(BONES.map((n) => this.bones[n])));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root = new THREE.Group();
    this.root.add(this.mesh);
    this.hipY = P.hips[1];
    const hs = 0.85 + b.thick * 0.15 + (b.chest - 1.36) * 0.35;
    this.eyeColor = new THREE.Color(...EYE_COLORS[name]);
    this.eyeMat = new THREE.MeshBasicMaterial({ color: this.eyeColor.clone() });
    for (const s of b.blind ? [] : [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.0095 * hs, 8, 6), this.eyeMat);
      e.position.set(s * 0.036 * hs, 0.006 * hs, 0.079 * hs);
      this.bones.head.add(e);
    }
    this.phase = Math.random() * 6;
    this.seed = Math.random() * 100;
    if (name === 'captain') this.addLantern();
  }

  addLantern() {
    const g = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2622, metalness: 0.7, roughness: 0.5 });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.04, 8), metal), new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.1, 8).translate(0, 0.27, 0), metal));
    this.lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 1.6, 0.35) });
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8).translate(0, 0.12, 0), this.lanternMat));
    g.position.set(-0.17, -0.55, 0.05);
    this.bones.handR.add(g);
    this.lantern = g;
  }

  /** Yordamsal animasyon. s: { speed, crawl, attack, cower, rise, stare } */
  animate(dt, t, s) {
    const B = this.bones;
    const n = (k, f = 1) => noise2(t * f + this.seed, k * 7.7) - 0.5;
    this.phase += dt * (s.crawl ? 5.2 : 3.1) * (0.25 + s.speed * (s.crawl ? 0.36 : 0.62)) / (this.hipY / 0.92);
    const p = this.phase, w = clamp(s.speed / 1.2), S = Math.sin(p), C = Math.cos(p);
    const run = clamp((s.speed - 2) / 2.5);
    const twitch = Math.max(0, noise2(t * 3.1 + this.seed, 9) - 0.78) * 6;
    const crawl = s.crawl ?? 0;
    const set = (b, x, y = 0, z = 0) => b.rotation.set(x, y, z);
    B.hips.position.y = this.hipY * (1 - crawl * 0.56) - Math.abs(C) * 0.035 * w - s.cower * 0.22;
    B.hips.position.z = -crawl * 0.25;
    set(B.hips, 0.1 * w + run * 0.2 + crawl * 1.25 + s.cower * 0.3, S * 0.12 * w, C * 0.06 * w);
    set(B.spine, 0.14 + n(1) * 0.12 - crawl * 0.15 + s.cower * 0.35 - s.attack * 0.15, -S * 0.12 * w, n(2) * 0.15);
    set(B.chest, 0.16 + run * 0.1 - crawl * 0.1 + s.cower * 0.3, -S * 0.14 * w + n(3) * 0.12, -C * 0.05 * w);
    set(B.neck, -0.12 - run * 0.15 - crawl * 0.55 + s.cower * 0.4, n(4) * 0.3, n(5) * 0.35 + twitch * 0.5);
    set(B.head, -0.12 - run * 0.1 - crawl * 0.5 + n(6) * 0.2 - s.attack * 0.3, n(7) * 0.35 + twitch, n(8) * 0.45 + twitch * 0.6);
    const reach = Math.max(s.attack, s.reach ?? 0);
    for (const [L, sg, ph] of [['L', 1, 1], ['R', -1, -1]]) {
      const sw = S * ph;
      const lift = crawl ? 0 : reach * 1.45 + s.cower * 1.9;
      const lantern = this.lantern && L === 'R' ? 1 : 0;
      set(B[`arm${L}`], (crawl ? -1.5 - sw * 0.75 : -sw * 0.45 * w - lift * (lantern ? 0.45 : 1)) - lantern * 0.35, 0, sg * (-0.38 + crawl * 0.25 + reach * 0.22) + n(10 + sg) * 0.25);
      set(B[`fore${L}`], (crawl ? -0.35 + Math.max(0, sw) * 0.5 : -0.28 - w * 0.25 - s.cower * 1.3 + reach * 0.1) - lantern * 0.4, 0, sg * -0.1);
      set(B[`hand${L}`], crawl ? 1.1 : 0.25 + n(13 + sg, 2) * 0.6 + lantern * 0.5, 0, 0);
      const lg = -sw, stride = crawl ? 0.7 : 0.42 + run * 0.35;
      set(B[`thigh${L}`], (crawl ? -2.15 : -0.1 * w - run * 0.15) - lg * stride * Math.max(w, crawl * 0.3) - s.cower * 0.85, 0, sg * (0.03 + crawl * 0.5 + s.cower * 0.1));
      set(B[`shin${L}`], (crawl ? 1.75 : 0.08) + Math.max(0, Math.cos(p + (ph > 0 ? 0 : Math.PI))) * (0.75 + run * 0.6) * w + s.cower * 1.3, 0, 0);
      set(B[`foot${L}`], (crawl ? 0.4 : -0.05) + lg * 0.2 * w - s.cower * 0.5);
    }
    if (this.lantern) this.lantern.rotation.set(-B.armR.rotation.x - B.foreR.rotation.x - B.handR.rotation.x, 0, Math.sin(t * 1.7) * 0.12);
  }

  dispose() {
    this.root.removeFromParent();
    this.mesh.material.dispose();
    this.mesh.skeleton.dispose();
    this.eyeMat.dispose();
  }
}
