// Oyun akışı: geceler, görevler, eşyalar, kayıp/kazanç, sonlar.
import * as THREE from 'three';
import { CreatureModel } from './creature.js';
import { Horde } from './enemies.js';
import { Flares, Salts, makeItem } from './items.js';
import { POI } from './layout.js';
import { ACHIEVEMENTS, UPGRADES, buyUpgrade, upgradeFactor } from './progress.js';
import { LEVEL } from './cistern.js';
import { MOTHER, hooded } from './ship.js';
import { CAPTIONS, DEATHS, ENDINGS, MOODS, SKIES, NIGHTS, NOTES, WHISPERS } from './story.js';
import { formatTime } from './ui.js';
import { clamp, damp, lerp, makeRng, wait } from './util.js';

const SAVE_KEY = 'karayel-save-v1';
const REACH = 2.5;
const OIL_FUEL = 34;
const OIL_CARRY = 2;
const LOOT_SPOTS = {
  oil: ['shedShelf', 'shedOut', 'boatFloor', 'wreckIn', 'wellBack', 'chapelBack', 'graveEdge', 'porch', 'stoneSide', 'dockMid'],
  battery: ['shelf', 'shedShelf2', 'boatCrate', 'altar', 'wreckOut', 'stones', 'pew', 'dockCrate', 'shedFloor', 'graveEdge'],
  flare: ['shedShelf2', 'wreckOut', 'chapelBack', 'boatFloor', 'stoneSide', 'porch', 'wellSide'],
  salt: ['shelf', 'porch', 'pew', 'chapelBack', 'boatFloor', 'dockMid', 'stoneSide'],
  bandage: ['shelf', 'pew', 'wreckTag', 'boatBack', 'graveTag', 'shedFloor'],
};
const LABELS = { oil: 'Gazyağını al', battery: 'Pilleri al', flare: 'İşaret fişeğini al', bandage: 'Sargıyı al', salt: 'Tuzu al', scrap: 'Hurdayı al' };
const SCRAP_PER_NIGHT = 5;
const CRATE_SCRAP = 2;
const CHECKPOINT_FUEL = 30;
const MOOD_LENGTH = 110;
const CROWD = 14;
const MEET_DISTANCE = 2.6;
const ENDLESS_SCRAP_EVERY = 60;
const CAPTION_RANGE = 45;
export const DIFFICULTY = {
  story: { damage: 0.5, spawn: 1.6, max: 0.6, burn: 0.65, drain: 0.6 },
  normal: { damage: 1, spawn: 1, max: 1, burn: 1, drain: 1 },
  hard: { damage: 1.4, spawn: 0.7, max: 1.35, burn: 1.25, drain: 1.3 },
};

export class Game {
  constructor({ world, player, audio, ui, post, settings, input }) {
    Object.assign(this, { world, player, audio, ui, post, settings, input });
    this.scene = world.scene;
    this.save = this.loadSave();
    this.state = 'menu';
    this.interact = [];
    this.flares = new Flares(this.scene, world.physics, audio, world.lights);
    this.salts = new Salts(this.scene, world.physics);
    world.audio = audio;
    this.horde = new Horde(world);
    audio.onPlay = (name, pos) => this.caption(name, pos);
    world.onStartle = () => this.horde.list.forEach((e) => { if (e.dist < 45) e.memory = Math.max(e.memory, 8); });
    player.onDeath = (type, source) => this.die(type, source);
    world.weather.onThunder = (d, p) => setTimeout(() => audio.play('thunder', null, d), d * 700 * (p ? 1 : 1));
    this.fade = 1; this.fadeTarget = 0; this.fadeSpeed = 1;
    this.token = 0;
    this.menuTime = 0;
    this.gather = new THREE.Vector3(POI.chapel.x, POI.chapel.h, POI.chapel.z);
    player.chapelPos = this.gather;
  }

  loadSave() {
    const empty = { night: 0, unlocked: 0, notes: [], finished: false, best: 0, scrap: 0, upgrades: {}, achievements: [] };
    try { return { ...empty, ...JSON.parse(localStorage.getItem(SAVE_KEY) ?? '{}') }; } catch { return empty; }
  }

  store(patch) {
    this.save = { ...this.save, ...patch };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.save)); } catch (e) { console.warn('Kayıt yazılamadı', e); }
  }

  get diff() { return DIFFICULTY[this.settings.difficulty] ?? DIFFICULTY.normal; }
  get step() { return this.night?.steps[this.stepIndex]; }

  /* ---------- Menü ---------- */
  toMenu() {
    this.token++;
    this.clearNight();
    this.state = 'menu';
    const i = Math.min(this.save.night, NIGHTS.length - 1);
    this.world.setZone(null, this.post);
    this.world.applyNight({ ...NIGHTS[i], fogDensity: Math.min(NIGHTS[i].fogDensity, 0.009) }, this.post);
    const L = this.world.lighthouse;
    L.fuel = 100; L.lit = true; L.power = 1;
    this.player.model.visible = false; this.player.torch.on = false; this.player.torch.power = 0; this.player.spot.intensity = 0; this.player.fill.intensity = 0;
    Object.assign(this.post.look, {});
    this.post.look.uHurt.value = 0; this.post.look.uInsanity.value = 0;
    this.fade = Math.max(this.fade, 0.6); this.fadeTarget = 0; this.fadeSpeed = 0.7;
    this.ui.menu({ save: this.save, nights: NIGHTS });
    this.ui.state('menu');
  }

  menuCamera(dt, t, camera) {
    this.menuTime += dt;
    const drift = Math.sin(this.menuTime * 0.04);
    const c = POI.lighthouse;
    camera.position.set(94 + drift * 6, 4.6 + Math.sin(this.menuTime * 0.7) * 0.22, 74 - drift * 5);
    camera.lookAt(c.x - 26, 25, c.z);
    camera.rotation.z += Math.sin(this.menuTime * 0.5) * 0.012;
    camera.updateMatrixWorld();
    void t;
  }

  /* ---------- Gece akışı ---------- */
  clearNight() {
    this.horde.clear();
    this.flares.clear();
    this.salts.clear();
    this.mother?.removeFromParent();
    this.interact.forEach((i) => i.mesh?.removeFromParent());
    this.interact = [];
    this.horde.calm = false;
    this.ui.prompt(null);
    for (const id of ['note', 'journal', 'map', 'dead', 'pause', 'day']) this.ui.show(id, false);
  }

  async startNight(index, { endless = false, skipIntro = false, resume = false } = {}) {
    const token = ++this.token;
    const alive = () => token === this.token;
    this.audio.start();
    this.state = 'intro';
    this.ui.state('intro');
    this.fadeTarget = 1; this.fadeSpeed = 1.4;
    await wait(0.8);
    if (!alive()) return;
    this.clearNight();
    this.index = index;
    this.endless = endless;
    this.night = endless ? endlessNight() : NIGHTS[index];
    if (!resume || this.checkpoint?.index !== index || endless) this.checkpoint = null;
    this.setup();
    if (!skipIntro) {
      this.audio.play('sting');
      for (const line of this.night.intro) { await this.ui.card(line, 2.1 + line.length * 0.032); if (!alive()) return; }
      await this.ui.card(`<span class="roman">${this.night.roman}</span>${this.night.name}<small>${this.night.sub}</small>`, 2.6);
      if (!alive()) return;
    }
    this.state = 'play';
    this.ui.state('play');
    this.fadeTarget = 0; this.fadeSpeed = 0.55;
    this.input.lock();
    this.announce();
  }

  setup() {
    const n = this.night, { world, player } = this;
    const cp = this.checkpoint;
    world.night = n;
    world.setZone(null, this.post);
    world.cistern.level = world.cistern.target = LEVEL.full;
    this.zone = null;
    world.fauna.reset();
    this.nightEvents = (n.events ?? []).filter((e) => e.at * n.length > (cp?.time ?? 0));
    this.mood = 0; this.scrapAt = ENDLESS_SCRAP_EVERY;
    const L = world.lighthouse;
    L.fuel = n.startFuel; L.lit = n.startFuel > 0 && !n.lensBroken; L.power = L.lit ? 1 : 0;
    this.lensOk = !n.lensBroken; this.motorOk = !n.motorBroken;
    L.speed = this.motorOk ? 0.42 : 0;
    player.reset();
    player.drain = this.diff.drain;
    const factor = (id) => upgradeFactor(this.save.upgrades, id);
    Object.assign(player, { thrift: factor('battery'), focusPower: factor('focus'), tire: factor('boots'), armor: factor('coat'), touched: 0 });
    this.burner = factor('burner');
    this.oilCarry = OIL_CARRY + (this.save.upgrades.straps ?? 0);
    player.model.visible = true;
    player.inv = { battery: 1 + (this.index > 2 ? 1 : 0), oil: 0, flare: 1, bandage: this.index > 1 ? 1 : 0, salt: this.index > 1 ? 1 : 0, scrap: 0, ...cp?.inv };
    const look = n.start === 'dockEnd' ? world.spots.dockStart : world.spots.bedLook;
    player.place(world.spots[n.start], look);
    player.pos.y = world.physics.ground(player.pos.x, player.pos.z, player.pos.y + 1);
    this.stepIndex = cp?.step ?? 0; this.time = cp?.time ?? 0; this.bellHits = 0; this.extinguished = false; this.kills = 0; this.darkTime = 0; this.collected = 0;
    this.horde.timer = 7; this.horde.kills = 0; this.captainTimer = 24; this.brideTimer = 10; this.captainDone = false; this.brideDone = false;
    this.hold = 0; this.heart = 0; this.whisper = 12; this.events = [30 + Math.random() * 30];
    this.scatterLoot();
    this.buildStatic();
    if (cp) {
      n.steps.slice(0, cp.step).forEach((s) => this.effect(s.effect));
      if (this.lensOk) { L.fuel = Math.max(cp.fuel, CHECKPOINT_FUEL); L.lit = true; L.power = 1; }
    }
    this.enterStep();
    world.nav.update(player.pos.x, player.pos.z);
  }

  scatterLoot() {
    const n = this.night, rng = makeRng(Date.now() & 0xffffff);
    const used = new Set(n.steps.flatMap((s) => [s.spot, ...(s.items ?? []).map((i) => i.spot)]).concat((n.notes ?? []).map((x) => x[1])));
    for (const [kind, count] of [['oil', n.oil], ['battery', n.batteries], ['flare', n.flares], ['bandage', n.bandages], ['salt', this.index > 0 ? 1 + (this.index > 3 ? 1 : 0) : 0]]) {
      const spots = LOOT_SPOTS[kind].filter((s) => !used.has(s)).sort(() => rng() - 0.5);
      // Bir bidon her zaman kulübededir.
      if (kind === 'oil') { const i = spots.indexOf('shedShelf'); if (i > 0) spots.unshift(...spots.splice(i, 1)); }
      spots.slice(0, count).forEach((s) => { used.add(s); this.addPickup(kind, this.world.spots[s], s === 'shedShelf'); });
    }
    if (this.checkpoint) return;
    const free = [...new Set(Object.values(LOOT_SPOTS).flat())].filter((s) => !used.has(s)).sort(() => rng() - 0.5);
    free.slice(0, SCRAP_PER_NIGHT).forEach((s) => this.addPickup('scrap', this.world.spots[s]));
  }

  addPickup(kind, pos, respawn = false, amount = 1) {
    const mesh = makeItem(kind);
    mesh.position.copy(pos);
    mesh.rotation.y = Math.random() * 6;
    this.scene.add(mesh);
    const it = {
      kind, pos: pos.clone(), mesh, label: LABELS[kind], respawn,
      can: () => (kind !== 'oil' || this.player.inv.oil < this.oilCarry ? null : 'Daha fazla bidon taşıyamazsın'),
      use: () => {
        this.player.inv = { ...this.player.inv, [kind]: this.player.inv[kind] + amount };
        this.audio.play('pickup');
        this.remove(it);
        // Kulübedeki stok ağır ağır yenilenir: gece asla kazanılamaz hale gelmez.
        if (respawn) this.later(55, () => this.addPickup(kind, pos, true));
        if (kind === 'oil' && this.step?.type === 'oil') this.nextStep();
      },
    };
    this.interact.push(it);
  }

  later(sec, fn) { this.events2 = [...(this.events2 ?? []), { at: this.time + sec, fn, token: this.token }]; }

  remove(it) { it.mesh?.removeFromParent(); this.interact = this.interact.filter((x) => x !== it); }

  buildStatic() {
    const { spots, lighthouse: L } = this.world;
    this.interact.push({
      id: 'lamp', pos: spots.lamp, reach: 2.6, hold: 1.6,
      get label() { return null; },
      labelFn: () => {
        if (!this.lensOk) return this.step?.spot === 'lamp' ? null : 'Mercek kırık';
        if (this.player.inv.oil > 0) return L.lit ? 'Gazyağı dök' : 'Gazyağı dök ve yak';
        if (!L.lit && L.fuel > 1 && !this.extinguished) return 'Lambayı yak';
        if (this.step?.type === 'choice' && L.lit) return 'Lambayı söndür';
        return L.lit ? null : 'Gazyağı gerekiyor';
      },
      use: () => this.useLamp(),
    });
    this.interact.push({ id: 'bell', pos: spots.bellRope, reach: 2.4, hold: 0.5, labelFn: () => 'Çanı çal', use: () => this.ringBell() });
    this.interact.push({
      id: 'bed', pos: spots.bed, reach: 1.9, hold: 3,
      labelFn: () => (this.player.sanity < 70 && !this.horde.list.some((e) => e.dist < 25) ? 'Gözlerini dinlendir' : null),
      use: () => { this.player.sanity = Math.min(100, this.player.sanity + 35); this.time = Math.min(this.time + 8, this.night.length); this.fade = 1; this.ui.say('Bir an. Yalnızca bir an kapattım.'); },
    });
    if (this.index === NIGHTS.length - 1 && !this.endless) {
      const grave = { pos: spots.mother, reach: 2.6, hold: 1.5, labelFn: () => (this.stepIndex > 0 ? 'Taşın önünde diz çök' : null), use: () => this.visitMother(grave) };
      this.interact.push(grave);
    }
    for (const [id, spot] of this.night.notes ?? []) this.addNote(id, spot);
  }

  addNote(id, spot) {
    const mesh = makeItem('note');
    mesh.position.copy(this.world.spots[spot]);
    this.scene.add(mesh);
    const it = { kind: 'note', pos: mesh.position.clone(), mesh, label: 'Oku', use: () => { this.remove(it); this.readNote(id); } };
    this.interact.push(it);
  }

  readNote(id, after) {
    this.audio.play('paper');
    if (!this.save.notes.includes(id)) this.store({ notes: [...this.save.notes, id] });
    if (Object.keys(NOTES).every((k) => this.save.notes.includes(k))) this.award('reader');
    this.ui.note(NOTES[id], id);
    this.afterNote = after ?? null;
    this.input.unlock();
    this.noteOpen = true;
  }

  closeNote() {
    if (!this.noteOpen) return;
    this.noteOpen = false;
    this.ui.show('note', false);
    if (this.state === 'play') this.input.lock();
    const f = this.afterNote;
    this.afterNote = null;
    f?.();
  }

  /** Gizli an: annenin mezarı. Aklı ve canı tazeler, dinlenme sonunun kapısını hatırlatır. */
  visitMother(grave) {
    this.remove(grave);
    this.award('mother');
    this.player.sanity = 100;
    this.player.healing = 100;
    this.audio.play('sigh', grave.pos);
    this.horde.list.forEach((e) => { e.stun = 6; e.memory = 0; });
    this.readNote('mother', () => this.ui.say('Rüzgâr bir an durdu. Çanı düşündüm.', 6));
  }

  /* ---------- Lamba ve çan ---------- */
  useLamp() {
    const L = this.world.lighthouse, p = this.player;
    if (!this.lensOk) { this.ui.toast('Mercek kırık'); return; }
    if (p.inv.oil > 0) {
      p.inv = { ...p.inv, oil: p.inv.oil - 1 };
      L.addFuel(OIL_FUEL);
      this.audio.play('pour');
      if (!L.lit) this.light();
      this.extinguished = false;
      this.horde.calm = false;
    } else if (!L.lit && L.fuel > 1) this.light();
    else if (this.step?.type === 'choice' && L.lit) this.extinguish();
    else this.ui.toast('Bidonun yok');
  }

  light() {
    const L = this.world.lighthouse;
    L.lit = true;
    this.audio.play('lamp');
    this.player.sanity = Math.min(100, this.player.sanity + 20);
    if (this.index === 0) this.audio.play('horn');
  }

  extinguish() {
    const L = this.world.lighthouse;
    L.lit = false;
    this.extinguished = true;
    this.horde.calm = true;
    this.audio.play('lampOut');
    this.horde.retire('captain'); this.horde.retire('bride');
    this.ui.goal('Şapele yürü, çanı çal', 'Sana dokunmayacaklar');
    this.ui.say('Karanlık oldu. Hepsi aynı anda durdu.', 6);
    // Karanlıkta toplanmaya gelen kalabalık
    for (let i = 0; i < 12; i++) { const s = this.horde.spawnPoint(this.player, 20, 110); if (s) this.horde.spawn(['drowned', 'drowned', 'bloated'][i % 3], s); }
  }

  ringBell() {
    this.world.bell.swing = 1;
    this.audio.play('bell', this.world.bell.pos);
    if (this.extinguished) {
      this.bellHits++;
      const left = this.horde.list.filter((e) => e.state !== 'dead');
      left.slice(0, Math.ceil(left.length / 3)).forEach((e) => { e.state = 'dead'; e.timer = 0; });
      this.ui.goal('Çalmaya devam et', `${Math.min(this.bellHits, 5)} / 5`);
      if (this.bellHits >= 5) this.finish('rest');
      return;
    }
    // Çan gürültüsü herkesi şapele çağırır.
    this.horde.list.forEach((e) => { e.memory = 12; });
    if (!this.bellSaid) { this.bellSaid = true; this.ui.say('Sesi duyan yalnızca ben değilim.'); }
  }

  /* ---------- Görevler ---------- */
  enterStep() {
    const s = this.step;
    this.stepItem = [];
    if (!s) return;
    if ((s.zone ?? null) !== this.zone) this.changeZone(s.zone ?? null);
    if (this.zone === 'meltem') this.world.ship.progress = s.sink;
    if (s.checkpoint || s.type === 'survive') this.mark();
    const add = (spot, model, label, use, hold = 0) => {
      const pos = this.world.spots[spot];
      let mesh = null;
      if (model) { mesh = makeItem(model); mesh.position.copy(pos); this.scene.add(mesh); }
      const it = { quest: true, pos: pos.clone(), mesh, label, hold, reach: 2.7, use: () => { this.remove(it); this.stepItem = this.stepItem.filter((x) => x !== it); use(); } };
      this.interact.push(it);
      this.stepItem.push(it);
    };
    if (s.type === 'use') {
      add(s.spot, s.model, s.label, () => {
        this.audio.play(s.sound ?? 'pickup', ['radio', 'generator', 'sigh'].includes(s.sound) ? this.world.spots[s.spot] : undefined);
        this.effect(s.effect);
        if (s.note) this.readNote(s.note, () => this.nextStep());
        else this.nextStep();
      }, s.hold);
    } else if (s.type === 'collect') {
      this.collected = 0;
      for (const i of s.items) add(i.spot, i.model, i.label, () => { this.collected++; if (s.loud) this.openValve(i.spot, this.collected / s.items.length); else { this.audio.play('pickup'); this.audio.play('whisper'); } if (this.collected >= s.items.length) this.nextStep(); }, s.hold);
    }
  }

  /** Kayıt noktası: Karayel zorluğunda yoktur. */
  mark() {
    if (this.endless || this.stepIndex === 0 || this.settings.difficulty === 'hard') return;
    this.checkpoint = { index: this.index, step: this.stepIndex, time: this.time, inv: { ...this.player.inv }, fuel: this.world.lighthouse.fuel };
  }

  /** Ada ile sarnıç arasında geçiş. */
  changeZone(zone) {
    const { world, player } = this, { spots } = world;
    const from = this.zone;
    this.zone = zone;
    this.horde.clear(); this.flares.clear(); this.salts.clear();
    world.setZone(zone, this.post);
    this.fade = 1;
    this.lastTarget = null;
    player.vel.set(0, 0, 0);
    this.ui.show('map', false);
    if (zone === 'meltem') {
      world.ship.reset();
      player.place(spots.mStart, spots.mLook);
      this.audio.play('horn'); this.audio.play('splash');
      return;
    }
    if (from === 'meltem') {
      player.place(spots.wreckFront, spots.wreckIn);
      player.pos.y = world.physics.ground(player.pos.x, player.pos.z, player.pos.y + 1);
      this.award('meltem');
      return;
    }
    if (zone) {
      player.place(spots.cStart, spots.cLook);
      this.touchedAbove = player.touched;
      const far = world.cistern.points.filter((p) => p.distanceTo(player.pos) > 26);
      this.horde.spawn('echo', far[Math.floor(Math.random() * far.length)]);
      ['cLoot0', 'cLoot2'].forEach((s) => this.addPickup('scrap', spots[s], false, CRATE_SCRAP));
      this.addPickup('flare', spots.cLoot0.clone().add(new THREE.Vector3(0.2, 0, 0.1)));
      this.audio.play('sting');
      return;
    }
    player.place(spots.wellSide, spots.towerBase);
    player.pos.y = world.physics.ground(player.pos.x, player.pos.z, player.pos.y + 1);
    if (player.touched === this.touchedAbove) this.award('silent');
  }

  openValve(spot, share) {
    const { cistern, spots } = this.world;
    cistern.target = lerp(LEVEL.full, LEVEL.empty, share);
    this.audio.play('drain');
    this.horde.noise(spots[spot], 60);
  }

  /** Vana dönerken bağırır; Yankı duyar. */
  turnValve(dt, it) {
    const { spots, cistern } = this.world;
    const i = [0, 1, 2].find((k) => spots[`cValve${k}`].distanceTo(it.pos) < 0.1);
    cistern.wheels[i].rotation.z += dt * 2.6;
    this.squeal = (this.squeal ?? 0) - dt;
    if (this.squeal > 0) return;
    this.squeal = 0.62;
    this.audio.play('valve', it.pos);
    this.horde.noise(it.pos, 34);
  }

  /* ---------- Kalıcı ilerleme ---------- */
  award(id) {
    if (this.save.achievements.includes(id)) return;
    this.store({ achievements: [...this.save.achievements, id] });
    this.audio.play('award');
    this.ui.award(ACHIEVEMENTS[id][0]);
  }

  buy(id) {
    const next = buyUpgrade(this.save, id);
    if (next === this.save) { this.audio.play('click'); return; }
    this.store(next);
    this.audio.play('craft');
    if (next.upgrades[id] === UPGRADES[id].max && UPGRADES[id].max > 1) this.award('tinkerer');
    this.ui.workshop(this.save);
  }

  bankScrap() {
    const found = this.player.inv.scrap;
    this.store({ scrap: this.save.scrap + found });
    this.player.inv = { ...this.player.inv, scrap: 0 };
    return found;
  }

  nightAwards() {
    if (this.index === 0) this.award('firstNight');
    if (this.player.touched === 0) this.award('untouched');
    if (this.index >= 4 && this.darkTime === 0) this.award('neverDark');
  }

  effect(name) {
    const { ship, spots } = this.world;
    if (name === 'childFollow') ship.follow();
    if (name === 'childAboard') ship.board();
    if (name === 'lowerBoat') { ship.lowering = true; this.audio.play('creak', spots.mWinch); }
    if (name === 'darkTower') { this.world.weather.strike(1.8); this.audio.play('sting'); }
    const L = this.world.lighthouse;
    if (name === 'motor') { this.motorOk = true; this.motorSpin = 0; }
    if (name === 'brideRest') { this.brideDone = true; this.horde.retire('bride'); this.award('ring'); }
    if (name === 'captainRest') { this.captainDone = true; this.horde.retire('captain'); }
    if (name === 'lensFixed') { this.lensOk = true; if (L.fuel < 20) L.fuel = 20; this.light(); }
  }

  announce() {
    const s = this.step;
    if (s?.say) this.ui.say(s.say, 6);
  }

  nextStep() {
    this.stepIndex++;
    this.enterStep();
    this.announce();
    this.audio.play('note', null, 2);
  }

  goalTargets() {
    const { spots } = this.world;
    const s = this.step;
    if (!s) return [];
    if (this.stepItem.length) return this.stepItem.map((i) => i.pos);
    if (s.type === 'oil') return [spots.shedShelf];
    if (s.type === 'choice' && this.extinguished) return [spots.bellRope];
    return [spots.towerBase];
  }

  updateGoal() {
    const s = this.step, L = this.world.lighthouse;
    if (!s) return;
    if (this.extinguished) { if (this.bellHits === 0) this.ui.goal('Şapele yürü, çanı çal', 'Sana dokunmayacaklar'); return; }
    let sub = '';
    if (s.type === 'collect') sub = `${this.collected} / ${s.items.length}`;
    if (!this.zone && (this.stepIndex > 0 || this.index > 0)) {
      if (this.lensOk && !L.lit && s.type !== 'oil') sub = L.fuel > 1 ? 'Lamba söndü. Yukarı çık, yeniden yak' : 'Lamba söndü. Gazyağı bul, yak';
      else if (L.lit && L.fuel < 20) sub = 'Gaz bitiyor';
    }
    this.ui.goal(s.text, sub);
    if (s.type === 'fuel' && L.lit && L.fuel >= s.min) this.nextStep();
  }

  /* ---------- Etkileşim ---------- */
  findTarget() {
    const eye = this.player.eye(), look = this.player.look();
    let best = null, score = 0.72;
    for (const it of this.interact) {
      const v = it.pos.clone().sub(eye);
      const d = v.length();
      if (d > (it.reach ?? REACH)) continue;
      const label = it.labelFn ? it.labelFn() : it.label;
      if (!label) continue;
      const s = v.normalize().dot(look) + (it.quest ? 0.05 : 0) - d * 0.02;
      if (s > score) { score = s; best = { it, label }; }
    }
    return best;
  }

  updateInteract(dt) {
    const target = this.findTarget();
    if (target?.it !== this.lastTarget) { this.hold = 0; this.lastTarget = target?.it; }
    const down = this.input.down('KeyE');
    if (!down) this.useLock = false;
    if (!target) { this.ui.prompt(null); this.hold = 0; return; }
    const need = target.it.hold ?? 0;
    if (down && !this.useLock) {
      this.hold += dt;
      if (this.step?.loud && target.it.quest) this.turnValve(dt, target.it);
      if (this.hold >= need) {
        this.useLock = true; this.hold = 0;
        const deny = target.it.can?.();
        if (deny) this.ui.toast(deny); else target.it.use();
      }
    } else this.hold = 0;
    this.ui.prompt(target.label, need ? this.hold / need : 0);
  }

  useItem(key) {
    const p = this.player, inv = p.inv;
    if (this.state !== 'play' || this.noteOpen) return;
    if (key === 'KeyF') { if (p.torch.battery <= 0) this.ui.toast('Pil bitti'); else p.torch.on = !p.torch.on; this.audio.play('click'); }
    if (key === 'KeyR') {
      if (inv.battery < 1) return this.ui.toast('Yedek pil yok');
      if (p.torch.battery > 92) return this.ui.toast('Pil dolu');
      p.inv = { ...inv, battery: inv.battery - 1 }; p.torch.battery = 100; p.torch.on = true; this.audio.play('click');
    }
    if (key === 'KeyG') {
      if (inv.flare < 1) return this.ui.toast('İşaret fişeği yok');
      p.inv = { ...inv, flare: inv.flare - 1 };
      const d = p.look();
      this.flares.throw(p.eye().clone().addScaledVector(d, 0.5), d);
    }
    if (key === 'KeyT') {
      if (inv.salt < 1) return this.ui.toast('Tuz yok');
      p.inv = { ...inv, salt: inv.salt - 1 }; this.salts.pour(p.pos); this.audio.play('salt');
    }
    if (key === 'KeyH') {
      if (inv.bandage < 1) return this.ui.toast('Sargı yok');
      if (p.health > 95) return this.ui.toast('Yaran yok');
      p.inv = { ...inv, bandage: inv.bandage - 1 }; p.healing = 50; this.audio.play('paper');
    }
    return undefined;
  }

  /* ---------- Ölüm, şafak, son ---------- */
  async die(type, source) {
    if (this.state !== 'play') return;
    const token = ++this.token;
    this.state = 'dead';
    this.noteOpen = false; this.ui.show('note', false);
    this.audio.play('jump');
    this.ui.state('intro');
    this.ui.prompt(null);
    this.ui.show('map', false);
    this.deathCam = { source, t: 0 };
    await wait(1.5);
    if (token !== this.token) return;
    this.fadeTarget = 1; this.fadeSpeed = 3;
    await wait(0.9);
    if (token !== this.token) return;
    this.input.unlock();
    this.ui.state('dead');
    if (this.endless) this.bankScrap();
    if (this.endless && this.time > this.save.best) this.store({ best: this.time });
    const stat = this.endless ? `${formatTime(this.time)} dayandın. En uzun: ${formatTime(this.save.best)}` : `${this.night.roman}. gece, saat ${this.clock()}`;
    this.ui.dead(DEATHS[type] ?? DEATHS.mind, stat, !!this.checkpoint && !this.endless);
  }

  async dawn() {
    const token = ++this.token;
    this.state = 'dawn';
    this.ui.prompt(null);
    this.audio.play('dawn');
    this.horde.list.forEach((e) => { if (e.state !== 'dead') { e.state = 'dead'; e.timer = 0; } });
    this.ui.say('Şafak.', 4);
    await wait(6.5);
    if (token !== this.token) return;
    this.fadeTarget = 1; this.fadeSpeed = 0.7;
    await wait(1.6);
    if (token !== this.token) return;
    const next = this.index + 1;
    this.checkpoint = null;
    this.store({ night: next, unlocked: Math.max(this.save.unlocked, next) });
    this.nightAwards();
    const stats = { kills: this.horde.kills, dark: this.darkTime, hits: this.player.touched, scrap: this.bankScrap() };
    this.state = 'day';
    this.horde.clear();
    this.world.setZone(null, this.post);
    this.world.weather.set({});
    this.player.model.visible = false; this.player.spot.intensity = 0; this.player.fill.intensity = 0; this.player.torch.power = 0;
    this.fadeTarget = 0; this.fadeSpeed = 0.5;
    this.input.unlock();
    this.ui.state('intro');
    this.ui.day({ night: this.night, next: NIGHTS[next], stats, save: this.save });
  }

  async finish(kind) {
    const token = ++this.token;
    this.state = 'dawn';
    this.ending = kind;
    this.ui.prompt(null);
    const e = ENDINGS[kind];
    this.audio.play('dawn');
    if (kind === 'rest') { this.horde.list.forEach((x) => { x.state = 'dead'; x.timer = -Math.random() * 3; }); this.world.weather.set({}); this.meetMother(); }
    await wait(7);
    if (token !== this.token) return;
    this.fadeTarget = 1; this.fadeSpeed = 0.4;
    this.ui.state('intro');
    await wait(2.5);
    for (const line of e.lines) { await this.ui.card(line, 2.6 + line.length * 0.035); if (token !== this.token) return; }
    await this.ui.card(`<span class="roman">${e.title}</span><small>${e.hint}</small>`, 5);
    if (token !== this.token) return;
    await this.ui.card('KARAYEL', 3.5);
    if (token !== this.token) return;
    this.nightAwards();
    this.bankScrap();
    this.award(kind);
    if (this.settings.difficulty === 'hard') this.award('hard');
    this.checkpoint = null;
    this.store({ night: 0, unlocked: NIGHTS.length - 1, finished: true });
    this.input.unlock();
    this.toMenu();
  }

  /** Huzur sonu: kalabalık çözülürken kapıda bir kişi kalır. */
  meetMother() {
    const p = this.player, f = p.forward();
    const m = hooded(MOTHER.height, MOTHER.coat);
    const x = p.pos.x + f.x * MEET_DISTANCE, z = p.pos.z + f.z * MEET_DISTANCE;
    m.position.set(x, this.world.physics.ground(x, z, p.pos.y + 0.5), z);
    this.world.physics.resolve(m.position, 0.4);
    m.rotation.y = Math.atan2(p.pos.x - m.position.x, p.pos.z - m.position.z);
    this.scene.add(m);
    this.mother = m;
    this.audio.play('sigh', m.position);
  }

  clock() {
    if (this.world.afloat) return `02:${17 + (this.stepIndex - 2) * 6}`;
    const f = this.endless ? (this.time / 240) % 1 : clamp(this.time / this.night.length);
    const m = Math.floor(f * 360);
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }

  /* ---------- Her kare ---------- */
  update(dt, t, camera) {
    this.fade = this.fade < this.fadeTarget ? Math.min(this.fadeTarget, this.fade + dt * this.fadeSpeed) : Math.max(this.fadeTarget, this.fade - dt * this.fadeSpeed);
    const L = this.world.lighthouse;
    if (this.state === 'menu') { L.update(dt, t, 0, true); this.menuCamera(dt, t, camera); this.finishFrame(dt, t, camera, null, { threat: 0, burning: false }); return; }
    if (this.state === 'day') { this.world.setDawn(1, this.post); L.update(dt, t, 0, true); this.menuCamera(dt, t, camera); this.finishFrame(dt, t, camera, null, { threat: 0, burning: false }); return; }
    if (!this.night) return;
    const p = this.player;
    const active = this.state === 'play' && !this.noteOpen;
    if (this.state === 'dawn') { this.dawnV = damp(this.dawnV ?? 0, 1, 0.45, dt); this.world.setDawn(this.dawnV, this.post); } else this.dawnV = 0;
    if (active || this.state === 'dawn') p.update(dt, active ? this.input.move() : { x: 0, z: 0 }, t);
    if (this.world.afloat) this.rockShip(dt, t, camera, p);
    if (this.motorOk) L.speed = damp(L.speed, this.index === 6 ? 0.55 : 0.42, 0.5, dt);
    if (active) this.playFrame(dt, t);
    else L.update(dt, t, 0, this.lensOk);
    let info = { threat: 0, burning: false, distance: 99 };
    if (this.state === 'play' && !this.noteOpen) {
      info = this.horde.update(dt, t, p, { lighthouse: L, lampOn: L.lit && this.lensOk, flares: this.flares.list, salts: this.salts, damageScale: this.diff.damage, gather: this.gather });
      this.pressure(dt, t, info);
    } else if (this.state === 'dawn') this.horde.list.forEach((e) => { e.timer += dt; if (e.timer > 0) this.horde.dissolve(e, dt); });
    else if (this.state === 'dead') this.deathFrame(dt, t, camera);
    this.flares.update(dt, t);
    this.ui.hud(dt, p, { fuel: L.fuel, lit: L.lit, clock: this.clock() });
    if (this.ui.isOpen('map')) this.ui.map(p, this.goalTargets());
    this.finishFrame(dt, t, camera, p, info);
  }

  /** Gemi yerine kamera yalpalar: çarpışma düz kalır, ufuk döner. */
  rockShip(dt, t, camera, p) {
    const roll = this.world.ship.roll(t);
    const across = Math.cos(p.yaw);
    camera.rotation.z += roll * across;
    camera.rotation.x += roll * Math.sin(p.yaw) * 0.7;
    camera.updateMatrixWorld();
    p.vel.x -= roll * 9 * dt;
  }

  playFrame(dt, t) {
    const n = this.night, L = this.world.lighthouse, p = this.player;
    const waiting = this.step?.type !== 'survive' && this.step?.type !== 'choice';
    // Görev bitmeden şafak sökmez.
    const cap = this.endless ? Infinity : waiting ? n.length * 0.8 : n.length;
    if (!this.world.afloat && (this.stepIndex > 0 || this.index > 0)) this.time = Math.min(cap, this.time + dt * (waiting && this.time > n.length * 0.55 ? 0.35 : 1));
    const wasLit = L.lit;
    if (this.world.afloat) L.power = 0;
    else L.update(dt, t, n.burn * this.burner * this.diff.burn * (this.endless ? 1 + this.time / 500 : 1), this.lensOk);
    if (wasLit && !L.lit && !this.extinguished) { this.audio.play('lampOut'); this.ui.say('Işık gitti.', 4); }
    if (!L.lit && !this.zone) this.darkTime += dt;
    if (this.horde.kills >= 10) this.award('burn10');
    if (this.endless && this.time > 300) this.award('endless5');
    this.salts.update(dt);
    this.updateInteract(dt);
    this.updateGoal();
    if (this.world.below && Math.random() < dt * 0.55) this.audio.play('drip', this.around(4 + Math.random() * 9));
    if (this.index === 0) this.hints();
    this.runEvents();
    if (this.endless) this.endlessTurn();
    const progress = this.endless ? Math.min(2.2, this.time / 260) : clamp(this.time / n.length);
    if (!this.zone && this.stepIndex >= (n.spawn.afterStep ?? 0)) {
      this.horde.direct(dt / this.diff.spawn, { ...n.spawn, max: n.spawn.max * this.diff.max }, p, L.lit && this.lensOk, progress);
      this.specials(dt);
    }
    for (const e of (this.events2 ?? [])) if (e.at <= this.time && e.token === this.token) { e.done = true; e.fn(); }
    this.events2 = (this.events2 ?? []).filter((e) => !e.done && e.token === this.token);
    if (!this.endless && this.time >= n.length && !this.extinguished) { if (this.index === NIGHTS.length - 1) this.finish('keeper'); else this.dawn(); }
    for (const it of this.interact) if (it.mesh) it.mesh.userData.glint.material.opacity = 0.1 + 0.1 * Math.sin(t * 2.3 + it.pos.x);
  }

  /** Gecenin yazılı olayları: yıldırım lambayı söndürür, baskında hepsi birden gelir. */
  runEvents() {
    const n = this.night;
    const due = this.nightEvents.find((e) => this.time >= e.at * n.length);
    if (!due || this.zone || this.extinguished) return;
    this.nightEvents = this.nightEvents.filter((e) => e !== due);
    if (due.type === 'strike') this.strike(); else this.surge(due.count);
  }

  strike() {
    const L = this.world.lighthouse;
    this.world.weather.strike(1.6);
    this.audio.play('strike');
    this.player.shake = 1;
    this.fade = 0;
    if (!L.lit) return;
    L.lit = false;
    this.world.particles.emit('ember', L.lampPos.x, L.lampPos.y, L.lampPos.z, 60, 2.2, 1.4);
    this.audio.play('lampOut');
    this.ui.say('Kuleye yıldırım düştü. Lamba söndü ama gazı duruyor.', 6);
  }

  surge(count) {
    this.audio.play('horn');
    this.ui.say('Deniz bir an geri çekildi. Hepsi birden geliyor.', 6);
    const mix = Object.keys(this.night.spawn.mix);
    const alive = this.horde.list.filter((e) => e.state !== 'dead').length;
    const total = Math.min(CROWD - alive, Math.max(1, Math.round(count * this.diff.max)));
    for (let i = 0; i < total; i++) {
      const p = this.horde.spawnPoint(this.player, 24, 70);
      if (p) { const e = this.horde.spawn(mix[i % mix.length], p); e.memory = 20; }
    }
  }

  /** Sonsuz Gece: hava durmadan değişir, hurda düşer, baskınlar sıklaşır. */
  endlessTurn() {
    if (this.time > this.scrapAt) {
      this.scrapAt += ENDLESS_SCRAP_EVERY;
      const kinds = ['oil', 'battery', 'flare', 'bandage', 'salt', 'scrap'];
      for (const k of kinds.sort(() => Math.random() - 0.5).slice(0, 3)) {
        const free = (LOOT_SPOTS[k] ?? LOOT_SPOTS.battery).filter((s) => !this.interact.some((i) => i.pos.distanceTo(this.world.spots[s]) < 0.3));
        if (free.length) this.addPickup(k, this.world.spots[free[Math.floor(Math.random() * free.length)]]);
      }
    }
    const mood = Math.floor(this.time / MOOD_LENGTH);
    if (mood === this.mood) return;
    this.mood = mood;
    const name = MOODS.filter((m) => m !== this.moodName)[Math.floor(Math.random() * (MOODS.length - 1))];
    this.moodName = name;
    const wet = name === 'rain' || name === 'storm';
    this.night = { ...this.night, sky: SKIES[name], fogDensity: name === 'fog' ? 0.02 : 0.0085, rain: wet ? 0.9 : 0, wet: wet ? 1 : 0, snow: name === 'snow' ? 1 : 0, snowCover: name === 'snow' ? 1 : 0, storm: name === 'storm' ? 1.2 : 0, wind: wet ? 1.8 : 0.7 };
    this.fade = 0.85;
    this.world.applyNight(this.night, this.post);
    this.surge(Math.min(8, 2 + mood));
    this.ui.say(mood % 2 ? 'Hava döndü. Rüzgâr başka yerden esiyor.' : 'Gökyüzü değişti. Gece aynı gece.', 5);
  }

  /** Ses altyazısı: ne duyuldu, ne yanda. */
  caption(name, pos) {
    if (!this.settings.captions || this.state !== 'play' || !CAPTIONS[name]) return;
    let side = '';
    if (pos) {
      const p = this.player.pos, dx = pos.x - p.x, dz = pos.z - p.z;
      if (Math.hypot(dx, dz) > CAPTION_RANGE) return;
      const f = this.player.forward();
      const front = dx * f.x + dz * f.z, right = dz * f.x - dx * f.z;
      side = Math.hypot(dx, dz) < 1.5 ? '' : Math.abs(front) > Math.abs(right) ? (front > 0 ? ', önde' : ', arkada') : right > 0 ? ', sağda' : ', solda';
    }
    this.ui.caption(`[${CAPTIONS[name]}${side}]`);
  }

  /** İlk gece: tuşları yalnızca gerektiği anda öğretir. */
  hints() {
    const near = this.horde.list.find((e) => e.dist < 22 && e.state !== 'dead' && e.state !== 'rise');
    const list = [
      ['move', () => true, 'Shift ile koş, M ile haritaya bak'],
      ['climb', () => this.player.inv.oil > 0, 'Bidonu kulenin tepesindeki lambaya götür'],
      ['focus', () => near, 'Sağ tıkla ışığı odakla ve yak'],
      ['battery', () => this.player.torch.battery < 30 && this.player.inv.battery > 0, 'R ile pili değiştir'],
      ['heal', () => this.player.health < 60 && this.player.inv.bandage > 0, 'H ile yaranı sar'],
      ['flare', () => this.player.health < 45 && this.player.inv.flare > 0, 'G ile işaret fişeği at, uzaklaşırlar'],
    ];
    if (this.ui.toastTimer > 0) return;
    const h = list.find(([id, when]) => !this.hinted?.has(id) && when());
    if (!h) return;
    this.hinted = new Set([...(this.hinted ?? []), h[0]]);
    this.ui.toast(h[2], 5);
  }

  specials(dt) {
    const n = this.night;
    if (this.horde.calm) return;
    if (n.captain && !this.captainDone && !this.horde.has('captain') && (this.captainTimer -= dt) <= 0) {
      const s = this.horde.spawnPoint(this.player, 45, 110);
      if (s) { this.horde.spawn('captain', s); this.audio.play('horn'); this.ui.say('Kırmızı fener karaya çıktı.', 5); }
      this.captainTimer = 40;
    }
    if (n.bride && !this.brideDone && !this.horde.has('bride') && this.stepIndex > 0 && (this.brideTimer -= dt) <= 0) {
      const s = this.horde.spawnPoint(this.player, 30, 90);
      if (s) { this.horde.spawn('bride', s); this.audio.play('sing', s); }
      this.brideTimer = 30;
    }
  }

  /** Can, akıl, kalp atışı, fısıltılar. */
  pressure(dt, t, info) {
    const p = this.player, { world } = this;
    const L = world.lighthouse;
    const nearLight = world.lights.sources.some((s) => s.intensity > 1 && s.pos.distanceTo(p.pos) < s.range * 0.6);
    const beam = L.beamAt(p.pos.x, p.pos.z);
    const safe = L.lit && (L.inside(p.pos) || L.onTop(p.pos)) || (!world.below && world.indoors(p.pos)) || nearLight;
    let ds = 0;
    if (this.horde.calm || this.world.afloat) ds = 6;
    else {
      if (safe) ds += 3.2;
      if (beam > 0.3) ds += 9;
      if (!p.torch.on && !safe) ds -= 1.5;
      if (!L.lit) ds -= 0.55;
      if (info.distance < 12) ds -= (12 - info.distance) * 0.2;
      ds -= p.gaze * 3.2;
      if (ds < 0) ds *= this.diff.drain;
    }
    p.sanity = clamp(p.sanity + ds * dt, 0, 100);
    if (p.sanity <= 0) { p.health -= 3.5 * dt; if (p.health <= 0 && !p.dead) p.hurt(100, null); }
    if (p.healing > 0) { const h = Math.min(p.healing, 16 * dt); p.healing -= h; p.health = Math.min(100, p.health + h); }
    p.scare = info.threat;
    // Kalp
    const fear = Math.max(info.threat, 1 - p.health / 45, 1 - p.sanity / 45);
    this.heart -= dt;
    if (fear > 0.3 && this.heart <= 0) { this.heart = lerp(1.25, 0.46, clamp(fear)); this.audio.play('heart', null, clamp(fear)); }
    // Fısıltı ve sanrı
    this.whisper -= dt * (1 + (1 - p.sanity / 100) * 3);
    if (this.whisper <= 0) {
      this.whisper = 16 + Math.random() * 18;
      if (p.sanity < 60) { this.audio.play('whisper', this.around(3)); this.ui.say(`“${WHISPERS[Math.floor(Math.random() * WHISPERS.length)]}”`, 2.6); }
      if (p.sanity < 38) this.hallucinate();
    }
    if (this.events[0] < this.time) { this.events = [this.time + 28 + Math.random() * 40]; this.scare(); }
    if (this.phantom) this.updatePhantom(dt, t);
  }

  around(r) { const a = Math.random() * 6.283, p = this.player.pos; return new THREE.Vector3(p.x + Math.cos(a) * r, p.y + 1.5, p.z + Math.sin(a) * r); }

  /** Zararsız ama ürkütücü küçük olaylar. */
  scare() {
    const k = Math.random();
    if (k < 0.3) this.audio.play('creak', this.around(6));
    else if (k < 0.5) this.audio.play('moan', this.around(28), 1.4);
    else if (k < 0.65) this.audio.play('horn');
    else if (k < 0.8) this.audio.play('step', null, 'wood');
    else this.hallucinate();
  }

  /** Bakınca kaybolan siluet. */
  hallucinate() {
    if (this.phantom) return;
    const p = this.player, f = p.forward();
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = p.pos.x + f.x * 13 - f.z * side * 9, z = p.pos.z + f.z * 13 + f.x * side * 9;
    if (this.world.terrain.at(x, z) < 0.3 || !this.world.nav.walkable(x, z)) return;
    const m = new CreatureModel('drowned');
    m.root.position.set(x, this.world.terrain.at(x, z), z);
    m.root.rotation.y = Math.atan2(p.pos.x - x, p.pos.z - z);
    this.scene.add(m.root);
    this.phantom = { m, life: 7 };
  }

  updatePhantom(dt, t) {
    const h = this.phantom, p = this.player;
    const v = h.m.root.position.clone().sub(p.pos);
    const d = v.length();
    const seen = v.normalize().dot(p.look()) > 0.9;
    h.life -= dt * (seen ? 5 : 1);
    if (d < 6) h.life = Math.min(h.life, 0.5);
    h.m.uniforms.uDissolve.value = clamp(1 - h.life);
    h.m.animate(dt, t, { speed: 0, attack: 0, cower: 0 });
    if (h.life <= 0) { if (seen) this.audio.play('sting'); h.m.dispose(); this.phantom = null; }
  }

  deathFrame(dt, t, camera) {
    const D = this.deathCam;
    if (!D) return;
    D.t += dt;
    const e = D.source;
    if (e?.model && D.t < 1.6) {
      // Katil yüze yapışır.
      const f = this.player.forward();
      const m = e.model;
      const dist = 0.62 + e.height * 0.06;
      m.root.position.set(this.player.pos.x + f.x * dist, camera.position.y - e.height * (e.spec.crawl ? 0.62 : 0.985), this.player.pos.z + f.z * dist);
      m.root.rotation.y = Math.atan2(-f.x, -f.z);
      m.animate(dt, t * 3, { speed: 0, crawl: e.spec.crawl ? 0.25 : 0, attack: 1, cower: 0 });
      const h = e.headPos();
      camera.position.y = damp(camera.position.y, h.y + 0.02, 12, dt);
      camera.lookAt(h.x + (Math.random() - 0.5) * 0.04, h.y - 0.02 + (Math.random() - 0.5) * 0.04, h.z);
      this.player.fill.position.copy(camera.position); this.player.fill.intensity = 1.1 + Math.random() * 1.3;
      this.player.model.visible = false;
    } else {
      camera.position.y = damp(camera.position.y, this.player.pos.y + 0.25, 3, dt);
      camera.rotation.z = damp(camera.rotation.z, 1.1, 2.4, dt);
    }
    camera.updateMatrixWorld();
  }

  finishFrame(dt, t, camera, p, info) {
    const look = this.post.look, L = this.world.lighthouse, n = this.world.night;
    look.uFade.value = this.fade;
    if (p) {
      const target = clamp((55 - p.sanity) / 55);
      look.uInsanity.value = damp(look.uInsanity.value, this.horde.calm ? 0 : target, 2, dt);
      look.uHurt.value = clamp(p.hurtFlash * 0.8 + clamp((38 - p.health) / 38) * (0.45 + 0.15 * Math.sin(t * 6)));
    }
    look.uLens.value = (n.rain ?? 0) * (p && this.world.indoors(p.pos) ? 0 : 1) * (p ? 0.8 : 0.4);
    const cam = camera.position;
    const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
    this.audio.listener(cam, dir);
    const h = this.world.terrain.at(cam.x, cam.z);
    this.audio.update(dt, {
      wind: this.world.below ? 0.15 : n.wind, swell: this.world.below ? 0.2 : n.swell, rain: this.world.below ? 0 : n.rain ?? 0, indoors: p ? this.world.indoors(p.pos) : false, seaDistance: this.zone ? (this.world.afloat ? 0 : 70) : Math.max(0, 95 - Math.hypot(cam.x, cam.z)) + Math.max(0, h) * 1.5,
      lamp: L.power * clamp(1 - cam.distanceTo(L.lampPos) / 22), fire: clamp(1 - cam.distanceTo(this.world.spots.bed) / 7), burning: info.burning, threat: info.threat ?? 0, sanity: p?.sanity ?? 100,
    });
    this.world.update(dt, t, camera, p, this.post);
  }
}

function endlessNight() {
  const base = NIGHTS[3 + Math.floor(Math.random() * 4)];
  return {
    ...base, roman: '∞', name: 'Sonsuz Gece', sub: 'Şafak yok', length: 1e9, burn: 0.5, startFuel: 60, lensBroken: false, motorBroken: false, oil: 6, batteries: 6, flares: 4, bandages: 3,
    captain: false, bride: false, notes: [], events: [], intro: ['Bu gecenin sabahı yok.'], spawn: { max: 6, every: 11, mix: { drowned: 4, crawler: 3, bloated: 2 }, afterStep: 0 },
    steps: [{ type: 'survive', text: 'Dayanabildiğin kadar dayan' }],
  };
}
