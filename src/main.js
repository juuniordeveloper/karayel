// Başlatma, girdi, ayarlar ve ana döngü.
import * as THREE from 'three';
import { Sound } from './audio.js';
import { prepareBody, BODIES } from './creature.js';
import { Game } from './game.js';
import { initLanguage } from './lang.js';
import { Player } from './player.js';
import { Post } from './post.js';
import { NIGHTS, NOTES } from './story.js';
import { buildTextures } from './textures.js';
import { UI } from './ui.js';
import { clamp } from './util.js';
import { World } from './world.js';

const QUALITY = {
  low: { scale: 0.7, msaa: 0, volumeScale: 0.33, grass: 9000, rain: 3500, ferns: 300, moonShadow: 0, beamShadow: 0, ao: false, mist: false },
  medium: { scale: 0.9, msaa: 2, volumeScale: 0.5, grass: 22000, rain: 6000, ferns: 700, moonShadow: 1024, beamShadow: 0, ao: true, mist: true },
  high: { scale: 1.0, msaa: 4, volumeScale: 0.5, grass: 42000, rain: 9000, ferns: 1100, moonShadow: 2048, beamShadow: 1024, ao: true, mist: true },
  ultra: { scale: 1.5, msaa: 4, volumeScale: 0.5, grass: 70000, rain: 13000, ferns: 1500, moonShadow: 4096, beamShadow: 2048, ao: true, mist: true },
};
const SETTINGS_KEY = 'karayel-settings-v1';
const TARGET_MS = 1000 / 57;
const MIN_SCALE = 0.55;
const isTouch = matchMedia('(pointer: coarse)').matches;
const params = new URLSearchParams(location.search);

const settings = (() => {
  const base = { quality: isTouch ? 'low' : 'high', difficulty: 'normal', volume: 0.8, sens: 1, fov: 74, bright: 1.05, invert: false, calm: false, captions: false, lang: navigator.language?.startsWith('tr') ? 'tr' : 'en' };
  try { return { ...base, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }; } catch { return base; }
})();
if (params.has('q') && QUALITY[params.get('q')]) settings.quality = params.get('q');
const saveSettings = () => { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { console.warn('Ayarlar yazılamadı', e); } };

class Input {
  constructor(canvas) {
    this.canvas = canvas; this.keys = new Set(); this.stick = { x: 0, z: 0 }; this.focus = false; this.onKey = () => {}; this.onLook = () => {}; this.onUnlock = () => {}; this.wanted = false;
    addEventListener('keydown', (e) => { if (['Tab', 'Space'].includes(e.code) && document.pointerLockElement) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.onKey(e.code); } });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.focus = false; });
    addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) this.onLook(e.movementX, e.movementY); });
    addEventListener('mousedown', (e) => { if (e.button === 2) this.focus = true; });
    addEventListener('mouseup', (e) => { if (e.button === 2) this.focus = false; });
    addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('click', () => { if (this.wanted) this.lock(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.wanted && !isTouch) this.onUnlock(); });
    if (isTouch) this.touch();
  }

  lock() { this.wanted = true; if (!isTouch && document.pointerLockElement !== this.canvas) this.canvas.requestPointerLock?.()?.catch?.(() => {}); }
  unlock() { this.wanted = false; if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.keys.has(code); }

  /** Oyun kolu: sol çubuk yürür, sağ çubuk bakar, LT odaklar. */
  pollPad(dt) {
    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected && p.mapping === 'standard');
    if (!pad) return;
    const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v);
    this.stick = { x: dz(pad.axes[0]), z: dz(pad.axes[1]) };
    const lx = dz(pad.axes[2]), ly = dz(pad.axes[3]);
    if (lx || ly) this.onLook(lx * Math.abs(lx) * 1500 * dt, ly * Math.abs(ly) * 1000 * dt);
    const map = { 0: 'Space', 1: 'KeyC', 2: 'KeyE', 3: 'KeyF', 4: 'KeyG', 5: 'KeyR', 6: 'Focus', 7: 'ShiftLeft', 8: 'KeyM', 11: 'KeyT', 9: 'KeyP', 12: 'KeyJ', 13: 'KeyH' };
    this.padDown ??= {};
    for (const [i, code] of Object.entries(map)) {
      const now = !!pad.buttons[i]?.pressed, was = !!this.padDown[i];
      if (now === was) continue;
      this.padDown[i] = now;
      if (code === 'Focus') this.focus = now;
      else if (now) { this.keys.add(code); this.onKey(code); } else this.keys.delete(code);
    }
  }

  move() {
    const k = (a, b) => (this.down(a) || this.down(b) ? 1 : 0);
    return {
      x: k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + this.stick.x, z: k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + this.stick.z,
      sprint: this.down('ShiftLeft') || this.down('ShiftRight'), crouch: this.down('KeyC') || this.down('ControlLeft'), jump: this.down('Space'), focus: this.focus,
    };
  }

  touch() {
    document.getElementById('touch').hidden = false;
    const stick = document.getElementById('stick'), knob = stick.firstElementChild;
    const active = new Map();
    addEventListener('touchstart', (e) => { for (const t of e.changedTouches) { const key = t.target.dataset?.key; active.set(t.identifier, { kind: key ? 'key' : stick.contains(t.target) ? 'stick' : t.target === this.canvas || t.target.id === 'touch' ? 'look' : 'ui', key, x: t.clientX, y: t.clientY }); if (key === 'Focus') this.focus = true; else if (key === 'KeyC') { if (!this.keys.delete(key)) this.keys.add(key); t.target.classList.toggle('held', this.keys.has(key)); } else if (key) { this.keys.add(key); this.onKey(key); } } }, { passive: true });
    addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { const a = active.get(t.identifier); if (!a) continue; if (a.kind === 'look') { this.onLook((t.clientX - a.x) * 2.2, (t.clientY - a.y) * 2.2); a.x = t.clientX; a.y = t.clientY; } if (a.kind === 'stick') { const r = stick.getBoundingClientRect(); const x = clamp((t.clientX - r.left - 62) / 50, -1, 1), z = clamp((t.clientY - r.top - 62) / 50, -1, 1); this.stick = { x, z }; knob.style.transform = `translate(${x * 34}px, ${z * 34}px)`; } } }, { passive: true });
    const end = (e) => { for (const t of e.changedTouches) { const a = active.get(t.identifier); active.delete(t.identifier); if (a?.kind === 'stick') { this.stick = { x: 0, z: 0 }; knob.style.transform = ''; } if (a?.key === 'Focus') this.focus = false; else if (a?.key && a.key !== 'KeyC') this.keys.delete(a.key); } };
    addEventListener('touchend', end); addEventListener('touchcancel', end);
  }
}

async function boot() {
  initLanguage(params.get('lang') ?? settings.lang);
  const ui = new UI();
  const canvas = document.getElementById('view');
  const quality = QUALITY[settings.quality];
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.info.autoReset = false;
  await document.fonts.load('40px Forum', 'ĞŞİ').catch(() => {});
  await Promise.all(['30px Forum', '30px Caveat'].map((f) => document.fonts.load(f, 'Aşğİ')));
  const texts = ['Deniz hazırlanıyor', 'Taşlar ıslanıyor', 'Fenerin camı siliniyor'];
  await buildTextures((v) => ui.progress(v * 0.55, texts[Math.floor(v * 2.9)]));
  let p = 0.55;
  const step = async (text) => { p += 0.07; ui.progress(p, text); await new Promise((r) => setTimeout(r, 16)); };
  const world = new World(quality);
  await world.build(step);
  await step('Boğulanlar uyanıyor');
  for (const name of Object.keys(BODIES)) { prepareBody(name); await new Promise((r) => setTimeout(r)); }
  ui.buildMap(world.terrain);

  const camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.06, 1700);
  world.scene.add(camera);
  const audio = new Sound();
  const post = new Post(renderer, quality);
  const player = new Player(camera, world);
  player.spot.shadow.mapSize.setScalar(quality.moonShadow ? 1024 : 512);
  const input = new Input(canvas);
  const game = new Game({ world, player, audio, ui, post, settings, input });

  let dynScale = 1;
  const resize = () => {
    const dpr = Math.min(devicePixelRatio, 2) * 0.5 + 0.5;
    const s = Math.min(quality.scale * dynScale * Math.min(dpr, 1.5), devicePixelRatio);
    renderer.setPixelRatio(1);
    const w = Math.max(320, Math.round(innerWidth * s)), h = Math.max(180, Math.round(innerHeight * s));
    renderer.setSize(w, h, false);
    post.setSize(w, h);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  const applySettings = () => {
    audio.setVolume(settings.volume); player.baseFov = settings.fov; post.look.uBright.value = settings.bright;
    player.calm = settings.calm;
  };
  applySettings();
  bindSettings(ui, settings, () => { applySettings(); saveSettings(); }, game);

  input.onLook = (dx, dy) => { if (game.state === 'play' && !game.noteOpen && !game.paused) { const k = 0.0021 * settings.sens * (1 - player.torch.focus * 0.4); player.turn(dx * k, dy * k * (settings.invert ? -1 : 1)); } };
  const pause = (on) => { if (game.state !== 'play') return; game.paused = on; ui.show('pause', on); if (on) input.unlock(); else { input.lock(); } audio.ctx?.[on ? 'suspend' : 'resume'](); };
  input.onUnlock = () => { if (game.state === 'play' && !game.noteOpen && !ui.isOpen('journal')) pause(true); };
  input.onKey = (code) => {
    if (game.noteOpen && ['KeyE', 'Escape', 'Space', 'Enter'].includes(code)) { game.useLock = true; game.closeNote(); return; }
    if (code === 'KeyM' && game.zone && game.state === 'play') { ui.toast('Burası haritada yok'); return; }
    if (code === 'KeyM' && game.state === 'play') ui.show('map', !ui.isOpen('map'));
    if (code === 'KeyJ' && game.state === 'play' && !game.paused) { if (ui.isOpen('journal')) ui.actions.closeJournal(); else { ui.journal(game.save.notes, NOTES); input.unlock(); } }
    if (code === 'KeyP' || (code === 'Escape' && isTouch)) pause(!game.paused);
    if (!game.paused) game.useItem(code);
  };
  const begin = (i, o) => { audio.start(); game.paused = false; game.startNight(i, o); };
  Object.assign(ui.actions, {
    new: () => { game.store({ night: 0 }); begin(0); }, continue: () => begin(game.save.night), night: (b) => begin(Number(b.dataset.night)), endless: () => begin(3, { endless: true }),
    settings: () => ui.show('settings'), closeSettings: () => ui.show('settings', false), controls: () => ui.show('controls'), closeControls: () => ui.show('controls', false),
    closeNote: () => game.closeNote(), closeJournal: () => { ui.show('journal', false); if (game.state === 'play') input.lock(); },
    openNote: (b) => { ui.show('journal', false); game.readNote(b.dataset.note); },
    resume: () => pause(false), restart: () => { audio.ctx?.resume(); ui.show('pause', false); ui.show('dead', false); begin(game.index, { endless: game.endless, skipIntro: true }); },
    retry: () => { ui.show('dead', false); begin(game.index, { endless: game.endless, skipIntro: true, resume: true }); },
    buy: (b) => game.buy(b.dataset.upgrade), nextNight: () => { ui.show('day', false); begin(game.save.night); },
    workshop: () => ui.day({ save: game.save }), closeDay: () => ui.show('day', false),
    awards: () => ui.awards(game.save.achievements), closeAwards: () => ui.show('awards', false),
    quit: () => { audio.ctx?.resume(); game.paused = false; input.unlock(); game.toMenu(); },
  });

  let last = performance.now(), time = 0, slow = 0, avg = TARGET_MS, settle = 90;
  const frame = (now) => {
    const raw = now - last;
    last = now;
    const dt = Math.min(raw / 1000, 0.05);
    input.pollPad(dt);
    if (!game.paused) time += dt;
    if (!game.paused) game.update(dt, time, camera);
    renderer.info.reset();
    if (!game.paused) post.render(world.scene, camera);
    // Kare süresine göre çözünürlük: ağır sahnede keskinlikten, akıcılıktan değil.
    if (raw < 250) avg += (raw - avg) * 0.05;
    if (--settle < 0 && !params.has('fixed')) {
      slow = avg > TARGET_MS * 1.22 ? slow + 1 : avg < TARGET_MS * 1.04 ? slow - 0.35 : slow * 0.98;
      if (slow > 40 && dynScale > MIN_SCALE) { dynScale = Math.max(MIN_SCALE, dynScale * 0.88); slow = 0; settle = 60; resize(); }
      if (slow < -240 && dynScale < 1) { dynScale = Math.min(1, dynScale * 1.06); slow = 0; settle = 60; resize(); }
    }
  };
  if (params.has('debug')) {
    const manual = (dt = 1 / 60, n = 1) => { for (let i = 0; i < n; i++) { time += dt; game.update(dt, time, camera); } post.render(world.scene, camera); };
    window.K = { game, world, player, camera, renderer, post, audio, ui, NIGHTS, THREE, input, manual, stats: () => ({ avg, dynScale, ...renderer.info.render, w: renderer.domElement.width }), begin };
  }
  // Shader'ları önceden derle: ilk karşılaşmada takılma olmasın.
  await warmUp(world, camera, renderer, post, game);
  ui.progress(1, 'Işık yandı');
  game.toMenu();
  if (!params.has('manual')) renderer.setAnimationLoop(frame);
  window.__ready = true;
}

async function warmUp(world, camera, renderer, post, game) {
  const { CreatureModel } = await import('./creature.js');
  world.applyNight(NIGHTS[4], post);
  world.weather.rain.visible = world.weather.snow.visible = true;
  camera.position.set(40, 14, 40);
  camera.lookAt(18, 10, -38);
  const models = Object.keys(BODIES).map((n, i) => { const m = new CreatureModel(n); m.root.position.set(36 + i, 8, 34); world.scene.add(m.root); return m; });
  world.cistern.group.visible = world.ship.group.visible = true;
  world.scene.updateMatrixWorld(true);
  renderer.setRenderTarget(post.main);
  await renderer.compileAsync(world.scene, camera).catch((e) => console.warn('Ön derleme atlandı', e));
  post.render(world.scene, camera);
  models.forEach((m) => m.dispose());
  void game;
}

function bindSettings(ui, s, changed, game) {
  const $ = (id) => document.getElementById(id);
  const bind = (id, key, prop = 'value', cast = Number) => { const el = $(id); el[prop] = s[key]; el.addEventListener('input', () => { s[key] = cast(el[prop]); changed(); }); };
  bind('optVolume', 'volume'); bind('optSens', 'sens'); bind('optFov', 'fov'); bind('optBright', 'bright');
  bind('optInvert', 'invert', 'checked', Boolean); bind('optShake', 'calm', 'checked', Boolean); bind('optCaptions', 'captions', 'checked', Boolean); bind('optDifficulty', 'difficulty', 'value', String); bind('optQuality', 'quality', 'value', String);
  bind('optLang', 'lang', 'value', String);
  $('optLang').addEventListener('change', () => { if (game.state === 'menu') location.reload(); else $('qualityNote').textContent = 'Dil değişikliği sayfa yenilenince uygulanır.'; });
  $('optQuality').addEventListener('change', () => { $('qualityNote').textContent = 'Kalite değişikliği sayfa yenilenince uygulanır.'; });
  $('optDifficulty').addEventListener('change', () => { if (game.state === 'play') $('qualityNote').textContent = 'Zorluk hemen geçerli.'; });
}

boot().catch((e) => {
  console.error(e);
  document.getElementById('loadText').textContent = 'Oyun başlatılamadı: tarayıcın WebGL 2 desteklemiyor olabilir.';
});
