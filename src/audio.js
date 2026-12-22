// Bütün sesler Web Audio ile anlık sentezlenir.
import { clamp } from './util.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.volume = 0.8;
    this.loops = {};
    this.threat = 0;
  }

  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const c = new AudioContext();
    this.ctx = c;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.004;
    this.master.connect(comp).connect(c.destination);
    this.noiseBuf = this.makeNoise(3, false);
    this.brownBuf = this.makeNoise(4, true);
    this.reverb = c.createConvolver();
    this.reverb.buffer = this.makeImpulse(3.2);
    this.wet = c.createGain();
    this.wet.gain.value = 0.32;
    this.reverb.connect(this.wet).connect(this.master);
    this.ambience();
  }

  makeNoise(sec, brown) {
    const n = sec * this.ctx.sampleRate, b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = brown ? last * 3.5 : w; }
    return b;
  }

  makeImpulse(sec) {
    const n = sec * this.ctx.sampleRate, b = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.5 - 0.42 * (i / n)); d[i] = lp * (1 - i / n) ** 3; } }
    return b;
  }

  noise(buf = this.noiseBuf, loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = buf; s.loop = loop;
    s.start(0, Math.random() * 2);
    return s;
  }

  filter(type, f, q = 0.7) { const n = this.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
  gain(v = 0) { const g = this.ctx.createGain(); g.gain.value = v; return g; }
  lfo(freq, depth, param) { const o = this.ctx.createOscillator(), g = this.gain(depth); o.frequency.value = freq; o.connect(g).connect(param); o.start(); return o; }

  ambience() {
    const L = this.loops;
    const bed = (buf, type, f, q) => { const g = this.gain(0), fl = this.filter(type, f, q); this.noise(buf).connect(fl).connect(g).connect(this.master); return { g, f: fl }; };
    L.wind = bed(this.brownBuf, 'bandpass', 320, 0.7);
    this.lfo(0.11, 120, L.wind.f.frequency); this.lfo(0.27, 60, L.wind.f.frequency);
    L.howl = bed(this.noiseBuf, 'bandpass', 620, 14);
    this.lfo(0.07, 190, L.howl.f.frequency); this.lfo(0.19, 70, L.howl.f.frequency);
    L.sea = bed(this.brownBuf, 'lowpass', 480, 0.5);
    const swell = this.gain(1); L.sea.g.disconnect(); L.sea.g.connect(swell).connect(this.master); this.lfo(0.12, 0.45, swell.gain);
    L.rain = bed(this.noiseBuf, 'highpass', 2600, 0.4);
    L.rainLow = bed(this.noiseBuf, 'bandpass', 900, 0.5);
    L.fire = bed(this.brownBuf, 'lowpass', 900, 0.6);
    L.burn = bed(this.noiseBuf, 'bandpass', 2400, 0.8);
    L.lampHum = { g: this.gain(0) };
    for (const [f, v] of [[55, 0.5], [110, 0.25], [221, 0.08]]) { const o = this.ctx.createOscillator(), g = this.gain(v); o.type = 'sawtooth'; o.frequency.value = f; o.connect(this.filter('lowpass', 340)).connect(g).connect(L.lampHum.g); o.start(); }
    L.lampHum.g.connect(this.master);
    // Gerilim dronu: uyumsuz aralıklar, tehdide göre açılır.
    L.drone = { g: this.gain(0), f: this.filter('lowpass', 220, 2) };
    for (const [f, d] of [[36.7, 0], [55, 4], [58.3, -5], [73.4, 6], [77.8, -7]]) { const o = this.ctx.createOscillator(), g = this.gain(0.16); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; this.lfo(0.05 + Math.random() * 0.1, 9, o.detune); o.connect(g).connect(L.drone.f); o.start(); }
    L.drone.f.connect(L.drone.g); L.drone.g.connect(this.master); L.drone.g.connect(this.reverb);
    L.tinnitus = { g: this.gain(0) };
    for (const f of [3140, 3161]) { const o = this.ctx.createOscillator(); o.frequency.value = f; o.connect(L.tinnitus.g); o.start(); }
    L.tinnitus.g.connect(this.master);
  }

  set(name, v, time = 0.6) { const l = this.loops[name]; if (l) l.g.gain.setTargetAtTime(v, this.ctx.currentTime, time); }

  setVolume(v) { this.volume = v; this.master?.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }

  listener(pos, dir) {
    if (!this.ctx) return;
    const l = this.ctx.listener, t = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setTargetAtTime(pos.x, t, 0.02); l.positionY.setTargetAtTime(pos.y, t, 0.02); l.positionZ.setTargetAtTime(pos.z, t, 0.02);
      l.forwardX.setTargetAtTime(dir.x, t, 0.02); l.forwardY.setTargetAtTime(dir.y, t, 0.02); l.forwardZ.setTargetAtTime(dir.z, t, 0.02);
    } else { l.setPosition(pos.x, pos.y, pos.z); l.setOrientation(dir.x, dir.y, dir.z, 0, 1, 0); }
  }

  /** Çıkış düğümü: konum verilirse 3B, verilmezse doğrudan. */
  out(pos, { ref = 4, wet = 0.4, gain = 1 } = {}) {
    const g = this.gain(gain);
    const send = this.gain(wet);
    if (pos) {
      const p = this.ctx.createPanner();
      p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.3;
      p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z;
      g.connect(p); p.connect(this.master); p.connect(send);
    } else { g.connect(this.master); g.connect(send); }
    send.connect(this.reverb);
    return g;
  }

  env(param, points) {
    const t = this.ctx.currentTime;
    param.cancelScheduledValues(t);
    points.forEach(([dt, v], i) => (i === 0 ? param.setValueAtTime(Math.max(v, 0.0001), t + dt) : param.exponentialRampToValueAtTime(Math.max(v, 0.0001), t + dt)));
  }

  burst({ pos, buf, type = 'bandpass', f = 1000, f2 = f, q = 1, dur = 0.2, gain = 0.5, attack = 0.004, wet, ref }) {
    const s = this.noise(buf ?? this.noiseBuf), fl = this.filter(type, f, q), g = this.gain(0);
    this.env(fl.frequency, [[0, f], [dur, f2]]);
    this.env(g.gain, [[0, 0.0001], [attack, gain], [dur, 0.0001]]);
    s.connect(fl).connect(g).connect(this.out(pos, { wet, ref }));
    s.stop(this.ctx.currentTime + dur + 0.05);
  }

  tone({ pos, type = 'sine', f = 440, f2 = f, dur = 0.4, gain = 0.3, attack = 0.01, wet, ref, delay = 0 }) {
    const o = this.ctx.createOscillator(), g = this.gain(0);
    o.type = type;
    this.env(o.frequency, [[delay, f], [delay + dur, f2]]);
    this.env(g.gain, [[delay, 0.0001], [delay + attack, gain], [delay + dur, 0.0001]]);
    o.connect(g).connect(this.out(pos, { wet, ref }));
    o.start(this.ctx.currentTime + delay); o.stop(this.ctx.currentTime + delay + dur + 0.05);
  }

  /** Gırtlak sentezi: testere dişi + ünlü formantları. */
  voice({ pos, f = 80, f2 = 60, dur = 1.6, gain = 0.5, formants = [[600, 9], [1040, 10], [2300, 12]], rough = 30, breath = 0.3, ref = 5, wet = 0.6 }) {
    const c = this.ctx, o = c.createOscillator(), g = this.gain(0), sum = this.gain(1), am = this.gain(0.6);
    o.type = 'sawtooth';
    this.env(o.frequency, [[0, f * 0.8], [dur * 0.25, f], [dur, f2]]);
    const jitter = this.noise(this.brownBuf), jg = this.gain(f * 0.5);
    jitter.connect(jg).connect(o.frequency);
    const r = this.lfo(rough, 0.5, am.gain);
    o.connect(am);
    const b = this.noise(), bg = this.gain(breath);
    b.connect(bg).connect(am);
    for (const [ff, q] of formants) { const fl = this.filter('bandpass', ff, q); this.env(fl.frequency, [[0, ff * 0.85], [dur * 0.4, ff * 1.1], [dur, ff * 0.75]]); am.connect(fl).connect(sum); }
    this.env(g.gain, [[0, 0.0001], [dur * 0.2, gain * 3], [dur * 0.6, gain * 2.2], [dur, 0.0001]]);
    sum.connect(g).connect(this.out(pos, { ref, wet }));
    const end = c.currentTime + dur + 0.05;
    o.start(); [o, jitter, r, b].forEach((n) => n.stop(end));
  }

  play(name, pos, k = 1) {
    this.onPlay?.(name, pos);
    if (!this.ctx) return;
    const r = Math.random();
    const S = {
      step: () => { const [f, q, g] = { grass: [700, 0.6, 0.12], sand: [420, 0.6, 0.15], dirt: [900, 0.8, 0.15], wood: [190, 3, 0.4], stone: [1500, 1.2, 0.14], metal: [520, 7, 0.3], water: [600, 0.4, 0.3], snow: [1700, 0.7, 0.16] }[k] ?? [800, 1, 0.15];
        this.burst({ f: f * (0.85 + r * 0.3), f2: f * 0.5, q, dur: k === 'water' ? 0.35 : 0.13, gain: g, wet: k === 'stone' || k === 'metal' ? 0.5 : 0.1 });
        if (k === 'wood' || k === 'metal') this.tone({ f: k === 'wood' ? 95 : 210, f2: 60, dur: 0.1, gain: 0.12, wet: 0.2 }); if (k === 'snow') this.burst({ f: 3200, dur: 0.18, gain: 0.05, attack: 0.05, wet: 0.05 }); },
      click: () => { this.burst({ f: 3200, dur: 0.03, gain: 0.35, wet: 0.05 }); this.tone({ f: 900, f2: 300, dur: 0.03, gain: 0.15, wet: 0.05 }); },
      pickup: () => { this.burst({ f: 1200, dur: 0.12, gain: 0.25 }); this.tone({ type: 'triangle', f: 330, f2: 495, dur: 0.2, gain: 0.12 }); },
      paper: () => { for (let i = 0; i < 4; i++) setTimeout(() => this.burst({ f: 3400 + Math.random() * 2500, dur: 0.09, gain: 0.14, wet: 0.05 }), i * 70); },
      pour: () => { for (let i = 0; i < 9; i++) setTimeout(() => this.tone({ f: 260 + i * 34 + Math.random() * 90, f2: 180 + i * 50, dur: 0.13, gain: 0.13, wet: 0.4 }), i * 150); },
      lamp: () => { this.burst({ type: 'lowpass', f: 90, f2: 1400, dur: 1.4, gain: 0.7, attack: 0.5, wet: 0.7 }); [110, 164.8, 220, 277.2].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 5, gain: 0.11, attack: 0.9, delay: 0.3 + i * 0.16, wet: 0.9 })); },
      lampOut: () => { this.tone({ type: 'sawtooth', f: 160, f2: 26, dur: 2.6, gain: 0.3, wet: 0.9 }); this.burst({ type: 'lowpass', f: 900, f2: 60, dur: 2, gain: 0.5, wet: 0.8 }); },
      generator: () => { for (let i = 0; i < 26; i++) setTimeout(() => this.burst({ pos, buf: this.brownBuf, type: 'lowpass', f: 160 + i * 6, dur: 0.12, gain: 1.4, ref: 8 }), 700 * Math.log(i + 1) + i * 12); },
      moan: () => this.voice({ pos, f: 72 + r * 34, f2: 50, dur: 1.5 + r * 1.3, gain: 0.5 * k, formants: [[420 + r * 260, 8], [900 + r * 300, 9], [2300, 10]] }),
      gurgle: () => { for (let i = 0; i < 5; i++) setTimeout(() => this.tone({ pos, f: 110 + Math.random() * 170, f2: 60, dur: 0.13, gain: 0.35, ref: 5 }), i * 80 + Math.random() * 50); this.voice({ pos, f: 58, f2: 44, dur: 1.1, gain: 0.35, rough: 19 }); },
      click2: () => { for (let i = 0; i < 9; i++) setTimeout(() => this.burst({ pos, f: 1700 + Math.random() * 900, q: 8, dur: 0.025, gain: 1.1, ref: 6, wet: 0.5 }), i * (38 + r * 30)); },
      scream: () => { this.voice({ pos, f: 330 + r * 110, f2: 190, dur: 1.1, gain: 0.75 * k, rough: 62, breath: 1.0, formants: [[950, 5], [1700, 6], [3100, 7]], ref: 8 }); },
      hurtE: () => { this.voice({ pos, f: 210 + r * 80, f2: 90, dur: 0.5, gain: 0.6, rough: 50, breath: 0.8, formants: [[800, 5], [1500, 6], [2900, 7]], ref: 6 }); },
      dissolve: () => { this.burst({ pos, f: 3800, f2: 380, q: 0.5, dur: 1.6, gain: 0.7, attack: 0.05, ref: 7 }); this.voice({ pos, f: 190, f2: 38, dur: 1.5, gain: 0.5, rough: 24, breath: 0.8, ref: 7 }); },
      hit: () => { this.burst({ buf: this.brownBuf, type: 'lowpass', f: 420, f2: 60, dur: 0.3, gain: 2.2, wet: 0.2 }); this.tone({ f: 120, f2: 34, dur: 0.25, gain: 0.6, wet: 0.1 }); this.burst({ f: 2400, dur: 0.09, gain: 0.4 }); },
      jump: () => { this.voice({ f: 420, f2: 240, dur: 1.7, gain: 1.1, rough: 71, breath: 1.4, formants: [[1000, 3], [1900, 4], [3300, 5]], wet: 0.8 }); this.burst({ type: 'lowpass', f: 3000, f2: 70, dur: 1.4, gain: 1.2, wet: 0.8 }); for (const f of [233, 247, 311, 466, 494]) this.tone({ type: 'sawtooth', f, f2: f * 0.94, dur: 1.8, gain: 0.13, wet: 0.7 }); },
      sting: () => { for (const f of [185, 196, 277, 294]) this.tone({ type: 'sawtooth', f: f * 0.97, f2: f, dur: 2.2, gain: 0.05, attack: 0.03, wet: 1 }); this.tone({ f: 46, f2: 32, dur: 1.6, gain: 0.55 }); },
      heart: () => { this.tone({ f: 64, f2: 38, dur: 0.13, gain: 0.6 * k, wet: 0.05 }); this.tone({ f: 54, f2: 34, dur: 0.16, gain: 0.42 * k, delay: 0.19, wet: 0.05 }); },
      flare: () => { this.burst({ pos, f: 5200, f2: 2600, dur: 1.1, gain: 0.5, attack: 0.02 }); },
      bell: () => { const F = 196; for (const [m, g, d] of [[0.5, 0.35, 9], [1, 0.4, 7], [1.19, 0.25, 5], [1.5, 0.18, 4.4], [2, 0.26, 4], [2.74, 0.13, 2.6], [3.76, 0.09, 1.7], [5.1, 0.05, 1]]) this.tone({ pos, f: F * m, dur: d, gain: g, attack: 0.003, ref: 26, wet: 0.7 }); this.burst({ pos, f: 2400, dur: 0.05, gain: 0.5, ref: 26 }); },
      horn: () => { for (const f of [73.4, 74.2, 110, 146.8]) this.tone({ type: 'sawtooth', f, f2: f * 0.985, dur: 5, gain: 0.12, attack: 0.5, wet: 1 }); },
      thunder: () => { this.burst({ buf: this.brownBuf, type: 'lowpass', f: 900 / (0.5 + k), f2: 50, dur: 4.2, gain: 2.4 / (0.6 + k), attack: 0.02 + k * 0.05, wet: 0.7 }); this.burst({ type: 'lowpass', f: 2600 / (0.4 + k * 1.6), f2: 90, dur: 0.9, gain: 0.9 / (0.5 + k * 1.5), wet: 0.6 }); },
      radio: () => { this.burst({ pos, f: 1800, q: 0.7, dur: 5, gain: 0.5, attack: 0.3, ref: 3 }); for (let i = 0; i < 7; i++) setTimeout(() => this.voice({ pos, f: 120 + Math.random() * 40, f2: 105, dur: 0.45, gain: 0.55, formants: [[700 + Math.random() * 500, 7], [1700, 9], [2500, 9]], rough: 90, ref: 3 }), 500 + i * 560); },
      whisper: () => { for (let i = 0; i < 6; i++) setTimeout(() => this.burst({ pos: pos ?? null, f: 1500 + Math.random() * 2800, f2: 1100 + Math.random() * 1800, q: 3.5, dur: 0.22 + Math.random() * 0.2, gain: 0.26, attack: 0.07, wet: 0.9, ref: 3 }), i * 210 + Math.random() * 90); },
      sigh: () => { this.voice({ pos, f: 262, f2: 196, dur: 3.2, gain: 0.3, rough: 5, breath: 0.6, formants: [[640, 9], [1190, 10], [2650, 11]], ref: 8, wet: 1.2 }); },
      sing: () => { const scale = [293.7, 311.1, 370, 392, 440, 466.2]; let d = 0; for (let i = 0; i < 5; i++) { const n = scale[Math.floor(Math.random() * scale.length)]; const len = 0.6 + Math.random() * 0.8; setTimeout(() => this.voice({ pos, f: n, f2: n * 0.995, dur: len * 1.25, gain: 0.26, rough: 5.5, breath: 0.12, formants: [[560, 10], [1150, 12], [2700, 12]], ref: 7, wet: 1.4 }), d * 1000); d += len; } },
      pain: () => { this.voice({ f: 150 + r * 30, f2: 105, dur: 0.36, gain: 0.35, rough: 12, breath: 0.6, wet: 0.15 }); },
      breath: () => { this.burst({ f: 900, f2: 1500, q: 1.2, dur: 0.55, gain: 0.05 * k, attack: 0.25, wet: 0.05 }); setTimeout(() => this.burst({ f: 1100, f2: 600, q: 1.1, dur: 0.6, gain: 0.05 * k, attack: 0.12, wet: 0.05 }), 620); },
      creak: () => { for (let i = 0; i < 16; i++) setTimeout(() => this.burst({ pos, f: 420 + i * 16 + r * 200, q: 16, dur: 0.05, gain: 0.7, ref: 3 }), i * (26 + r * 22)); },
      crows: () => { for (let i = 0; i < 9; i++) setTimeout(() => this.voice({ pos, f: 390 + Math.random() * 130, f2: 300, dur: 0.24 + Math.random() * 0.12, gain: 0.5, rough: 88, breath: 0.9, formants: [[1150, 5], [1900, 6], [3300, 6]], ref: 9, wet: 0.5 }), i * 120 + Math.random() * 190); for (let i = 0; i < 22; i++) setTimeout(() => this.burst({ pos, f: 620, f2: 260, q: 0.7, dur: 0.07, gain: 0.55, ref: 7 }), i * 62 + Math.random() * 40); },
      strike: () => { this.burst({ type: 'highpass', f: 1400, f2: 5200, dur: 0.35, gain: 1.5, attack: 0.001, wet: 0.5 }); this.play('thunder', null, 0); for (let i = 0; i < 14; i++) setTimeout(() => this.burst({ f: 5200 + Math.random() * 2600, q: 5, dur: 0.05, gain: 0.3, wet: 0.5 }), 180 + i * 45 + Math.random() * 60); },
      splash: () => { this.burst({ pos, buf: this.brownBuf, type: 'lowpass', f: 1500, f2: 200, dur: 1.3, gain: 1.8, attack: 0.04, ref: 7 }); this.burst({ pos, f: 3800, f2: 1300, q: 0.4, dur: 1.5, gain: 0.5, attack: 0.12, ref: 7 }); },
      groan: () => { this.voice({ pos, f: 46 + r * 16, f2: 36, dur: 3.4, gain: 0.8, rough: 9, breath: 0.3, formants: [[230, 7], [520, 10], [1180, 13]], ref: 14, wet: 1 }); },
      drip: () => { this.tone({ pos, f: 1100 + r * 900, f2: 2200 + r * 700, dur: 0.07, gain: 0.3, attack: 0.002, ref: 5, wet: 1.6 }); this.tone({ pos, f: 520 + r * 200, f2: 900, dur: 0.12, gain: 0.12, delay: 0.09, ref: 5, wet: 1.6 }); },
      valve: () => { this.voice({ pos, f: 190 + r * 70, f2: 150, dur: 0.55, gain: 0.5, rough: 43, breath: 1.2, formants: [[1250 + r * 500, 14], [2100, 16], [3400, 12]], ref: 6, wet: 0.9 }); this.burst({ pos, f: 480, q: 5, dur: 0.12, gain: 0.8, ref: 6, wet: 0.8 }); },
      drain: () => { this.burst({ buf: this.brownBuf, type: 'lowpass', f: 160, f2: 520, dur: 5, gain: 1.1, attack: 1.2, wet: 0.9 }); for (let i = 0; i < 12; i++) setTimeout(() => this.tone({ f: 90 + Math.random() * 160, f2: 60, dur: 0.18, gain: 0.2, wet: 1 }), 700 + i * 260); },
      salt: () => { for (let i = 0; i < 6; i++) setTimeout(() => this.burst({ f: 5200 + Math.random() * 2000, q: 0.5, dur: 0.16, gain: 0.12, attack: 0.03, wet: 0.1 }), i * 95); },
      craft: () => { for (let i = 0; i < 3; i++) setTimeout(() => { this.burst({ f: 2600, q: 6, dur: 0.05, gain: 0.5, wet: 0.3 }); this.tone({ type: 'triangle', f: 620 + i * 90, f2: 580, dur: 0.22, gain: 0.12, wet: 0.4 }); }, i * 170); },
      award: () => { [293.7, 440, 587.3].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 2.6, gain: 0.08, delay: i * 0.11, wet: 1 })); },
      gull: () => { for (let i = 0; i < 3; i++) this.tone({ pos, type: 'sawtooth', f: 900, f2: 640, dur: 0.3, gain: 0.05, delay: i * 0.4, ref: 30 }); },
      dawn: () => { [146.8, 220, 293.7, 370, 440].forEach((f, i) => this.tone({ type: 'triangle', f, dur: 8, gain: 0.09, attack: 2, delay: i * 0.5, wet: 1 })); },
      note: () => { const n = [146.8, 174.6, 220, 233.1, 261.6, 293.7][Math.floor(r * 6)]; this.tone({ type: 'triangle', f: n, dur: 5, gain: 0.07 * k, attack: 0.01, wet: 1.4 }); this.tone({ f: n * 2.01, dur: 2.4, gain: 0.025 * k, wet: 1.4 }); },
    };
    S[name]?.();
  }

  /** Canavar adımı: ıslak, ağır, yönü kulaktan seçilir. */
  footfall(pos, weight, quick) {
    if (!this.ctx) return;
    this.burst({ pos, buf: this.brownBuf, type: 'lowpass', f: quick ? 900 : 420, f2: 90, dur: quick ? 0.07 : 0.16, gain: 1.1 * weight, ref: 3, wet: 0.15 });
    if (!quick) this.burst({ pos, f: 1300 + Math.random() * 900, f2: 500, q: 1.5, dur: 0.12, gain: 0.16 * weight, ref: 3, wet: 0.2 });
  }

  /** Her karede çevre seslerini oyun durumuna göre ayarlar. */
  update(dt, s) {
    if (!this.ctx) return;
    const inside = s.indoors ? 0.35 : 1;
    this.set('wind', (0.12 + s.wind * 0.2) * inside);
    this.set('howl', clamp(s.wind - 0.5) * 0.34 * (s.indoors ? 0.8 : 1));
    this.set('sea', clamp(1.15 - s.seaDistance / 75, 0.06, 1) * 0.55 * (0.6 + s.swell * 0.4) * inside);
    this.set('rain', s.rain * 0.1 * inside); this.set('rainLow', s.rain * (s.indoors ? 0.16 : 0.06));
    this.set('lampHum', s.lamp * 0.1); this.set('fire', s.fire * 0.35);
    this.set('burn', s.burning ? 0.14 : 0, 0.06);
    this.threat += (s.threat - this.threat) * Math.min(1, dt * 0.8);
    this.set('drone', 0.05 + this.threat * 0.34, 0.8);
    this.loops.drone.f.frequency.setTargetAtTime(120 + this.threat * 900, this.ctx.currentTime, 0.5);
    this.set('tinnitus', clamp(0.35 - s.sanity / 100) * 0.03);
    if (Math.random() < dt * 0.07 * (1 - this.threat)) this.play('note', null, 1);
  }
}
