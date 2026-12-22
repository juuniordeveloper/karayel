// Akış alanı: oyuncudan dışarı yayılan BFS. Bütün canavarlar aynı haritayı paylaşır.
const CELL = 0.8;
const FAR = 65535;
const DIRS = [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [1, 1, 14], [1, -1, 14], [-1, 1, 14], [-1, -1, 14]];

export class Nav {
  constructor(terrain, physics, blocksCell = () => false, { size = 300, x: ox = 0, z: oz = 0 } = {}) {
    const N = size;
    this.N = N;
    this.x0 = ox - (N * CELL) / 2;
    this.z0 = oz - (N * CELL) / 2;
    this.open = new Uint8Array(N * N);
    this.dist = new Uint16Array(N * N).fill(FAR);
    this.queue = new Int32Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = (i + 0.5) * CELL + this.x0, z = (j + 0.5) * CELL + this.z0;
        const ground = terrain.at(x, z);
        // Denizin üstündeki iskele tahtaları da yürünebilir sayılır.
        const h = physics.ground(x, z, ground < 1.4 ? 3 : ground + 0.6);
        const ok = h > -3.2 && (h > ground + 0.3 || terrain.slope(x, z) < 1.5) && !physics.blocked(x, z, 0.24, h + 0.3) && !blocksCell(x, z);
        this.open[j * N + i] = ok ? 1 : 0;
      }
    }
  }

  index(x, z) {
    const { N } = this;
    const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL);
    return i < 1 || j < 1 || i >= N - 1 || j >= N - 1 ? -1 : j * N + i;
  }

  walkable(x, z) { const k = this.index(x, z); return k >= 0 && this.open[k] === 1; }

  /** Kova tabanlı olmayan, yaklaşık (FIFO) yayılım; oyun için yeterince doğru. */
  update(tx, tz) {
    const start = this.nearestOpen(tx, tz);
    if (start < 0) return;
    const { dist, open, queue, N } = this;
    dist.fill(FAR);
    let head = 0, tail = 0;
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail && tail < queue.length - 8) {
      const k = queue[head++];
      const d = dist[k];
      const i = k % N, j = (k / N) | 0;
      if (i < 1 || j < 1 || i >= N - 1 || j >= N - 1) continue;
      for (const [dx, dz, cost] of DIRS) {
        const q = k + dx + dz * N;
        if (!open[q] || d + cost >= dist[q]) continue;
        if (dx && dz && (!open[k + dx] || !open[k + dz * N])) continue;
        dist[q] = d + cost;
        queue[tail++] = q;
      }
    }
  }

  nearestOpen(x, z) {
    const c = this.index(x, z);
    if (c < 0) return -1;
    if (this.open[c]) return c;
    const { N } = this;
    for (let r = 1; r < 6; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const k = c + i + j * N; if (this.open[k]) return k; }
    return -1;
  }

  /** Metre cinsinden yol uzunluğu. */
  distance(x, z) { const k = this.nearestOpen(x, z); return k < 0 || this.dist[k] === FAR ? Infinity : (this.dist[k] / 10) * CELL; }

  /** Oyuncuya giden yön (birim vektör) ya da null. */
  direction(x, z) {
    const { N } = this;
    let k = this.nearestOpen(x, z);
    if (k < 0 || this.dist[k] === FAR) return null;
    for (let step = 0; step < 3; step++) {
      let best = this.dist[k], next = k;
      for (const [dx, dz] of DIRS) {
        const q = k + dx + dz * N;
        if (dx && dz && (!this.open[k + dx] || !this.open[k + dz * N])) continue;
        if (this.dist[q] < best) { best = this.dist[q]; next = q; }
      }
      if (next === k) break;
      k = next;
    }
    const gx = ((k % N) + 0.5) * CELL + this.x0 - x, gz = (((k / N) | 0) + 0.5) * CELL + this.z0 - z;
    const l = Math.hypot(gx, gz);
    return l < 0.01 ? null : { x: gx / l, z: gz / l };
  }
}
