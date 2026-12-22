// Basit çarpışma: daireler + yönlü kutular + yürünebilir platformlar + ışık/görüş engeli.
const CELL = 6;
const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

export class Physics {
  constructor(terrain) {
    this.terrain = terrain;
    this.cells = new Map();
    this.platforms = [];
    this.extraGround = [];
  }

  insert(shape, x, z, reach) {
    const n = Math.ceil(reach / CELL);
    const seen = new Set();
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const k = key(x + i * CELL, z + j * CELL);
        if (seen.has(k)) continue;
        seen.add(k);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(shape);
      }
    }
    return shape;
  }

  circle(x, z, r, y0 = -99, y1 = 99) {
    return this.insert({ kind: 0, x, z, r, y0, y1, on: true }, x, z, r + 1);
  }

  /** Yönlü kutu; hx/hz yarı boyutlar. */
  box(x, z, hx, hz, rot, y0 = -99, y1 = 99) {
    return this.insert({ kind: 1, x, z, hx, hz, c: Math.cos(rot), s: Math.sin(rot), y0, y1, on: true }, x, z, Math.hypot(hx, hz) + 1);
  }

  platform(x, z, hx, hz, rot, y, slope = 0) {
    this.platforms.push({ x, z, hx, hz, c: Math.cos(rot), s: Math.sin(rot), y, slope });
  }

  near(x, z) { return this.cells.get(key(x, z)) ?? []; }

  static local(o, x, z) {
    const dx = x - o.x, dz = z - o.z;
    return [dx * o.c - dz * o.s, dx * o.s + dz * o.c];
  }

  ground(x, z, y) {
    let best = this.terrain.at(x, z);
    for (const p of this.platforms) {
      const [lx, lz] = Physics.local(p, x, z);
      if (Math.abs(lx) > p.hx || Math.abs(lz) > p.hz) continue;
      const top = p.y + p.slope * lz;
      if (top <= y + 0.65 && top > best) best = top;
    }
    for (const fn of this.extraGround) best = fn(x, z, y, best);
    return best;
  }

  /** Konumu çarpışmalardan dışarı iter; pos yerinde güncellenir (sıcak döngü). */
  resolve(pos, radius, height = 1.7) {
    for (let pass = 0; pass < 3; pass++) {
      for (const o of this.near(pos.x, pos.z)) {
        if (!o.on || pos.y > o.y1 || pos.y + height < o.y0) continue;
        if (o.kind === 0) {
          const dx = pos.x - o.x, dz = pos.z - o.z;
          const d = Math.hypot(dx, dz) || 1e-4;
          const push = o.r + radius - d;
          if (push > 0) { pos.x += (dx / d) * push; pos.z += (dz / d) * push; }
          continue;
        }
        const [lx, lz] = Physics.local(o, pos.x, pos.z);
        const qx = Math.max(-o.hx, Math.min(o.hx, lx));
        const qz = Math.max(-o.hz, Math.min(o.hz, lz));
        let nx = lx - qx, nz = lz - qz;
        const d = Math.hypot(nx, nz);
        let push;
        if (d > 1e-5) {
          if (d >= radius) continue;
          push = radius - d; nx /= d; nz /= d;
        } else {
          const ex = o.hx - Math.abs(lx), ez = o.hz - Math.abs(lz);
          if (ex < ez) { nx = Math.sign(lx) || 1; nz = 0; push = ex + radius; } else { nx = 0; nz = Math.sign(lz) || 1; push = ez + radius; }
        }
        pos.x += (nx * o.c + nz * o.s) * push;
        pos.z += (-nx * o.s + nz * o.c) * push;
      }
    }
  }

  blocked(x, z, radius, y) {
    for (const o of this.near(x, z)) {
      if (!o.on || y > o.y1 || y + 1.2 < o.y0) continue;
      if (o.kind === 0) { if (Math.hypot(x - o.x, z - o.z) < o.r + radius) return true; continue; }
      const [lx, lz] = Physics.local(o, x, z);
      if (Math.hypot(Math.max(Math.abs(lx) - o.hx, 0), Math.max(Math.abs(lz) - o.hz, 0)) < radius) return true;
    }
    return false;
  }

  /** İki nokta arasında duvar/tepe var mı? */
  sees(a, b) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
    const len = Math.hypot(dx, dz);
    const steps = Math.ceil(len / 0.6);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + dx * t, y = a.y + dy * t, z = a.z + dz * t;
      if (this.terrain.at(x, z) > y) return false;
      for (const o of this.near(x, z)) {
        if (!o.on || y > o.y1 || y < o.y0) continue;
        if (o.kind === 0) { if (o.r > 0.6 && Math.hypot(x - o.x, z - o.z) < o.r) return false; continue; }
        const [lx, lz] = Physics.local(o, x, z);
        if (Math.abs(lx) < o.hx && Math.abs(lz) < o.hz) return false;
      }
    }
    return true;
  }
}
