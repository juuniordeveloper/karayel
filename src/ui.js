// HTML arayüzü: menü, HUD, notlar, harita.
import { GRID, PATHS, POI, WORLD } from './layout.js';
import { EN_NOTES, language, translate } from './lang.js';
import { ACHIEVEMENTS, UPGRADES, upgradeCost } from './progress.js';
import { clamp, wait } from './util.js';

const $ = (id) => document.getElementById(id);
const bar = (el, v) => { el.style.transform = `scaleX(${clamp(v).toFixed(3)})`; };
const CAPTION_LINES = 3;
const CAPTION_MS = 2600;
const ITEM_NAMES = { battery: ['R', 'Pil'], flare: ['G', 'İşaret fişeği'], bandage: ['H', 'Sargı'], salt: ['T', 'Tuz'], oil: ['', 'Gazyağı'], scrap: ['', 'Hurda'] };
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

export class UI {
  constructor() {
    this.actions = {};
    this.subTimer = 0; this.toastTimer = 0;
    document.addEventListener('click', (e) => { const act = e.target.closest('[data-act]')?.dataset.act; if (act) this.actions[act]?.(e.target.closest('[data-act]')); });
  }

  state(s) { document.body.dataset.state = s; }
  show(id, on = true) { $(id).hidden = !on; }
  isOpen(id) { return !$(id).hidden; }
  progress(v, text) { bar($('loadBar'), v); if (text) $('loadText').textContent = text; }

  menu({ save, nights }) {
    const nav = $('menuNav');
    nav.replaceChildren();
    const button = (label, act, small, parent = nav) => {
      const b = Object.assign(document.createElement('button'), { textContent: label });
      b.dataset.act = act;
      if (small) b.append(Object.assign(document.createElement('small'), { textContent: small }));
      parent.append(b);
      return b;
    };
    if (save.night > 0 && save.night < nights.length) button('Devam et', 'continue', `${nights[save.night].roman}. gece, ${nights[save.night].name}`);
    button('Yeni oyun', 'new');
    if (save.unlocked > 0) {
      const row = document.createElement('div');
      row.className = 'nights';
      nights.forEach((n, i) => { const b = button(n.roman, 'night', '', row); b.dataset.night = i; b.disabled = i > save.unlocked; b.title = n.name; });
      nav.append(row);
    }
    if (save.finished) button('Sonsuz gece', 'endless', save.best ? `En uzun: ${formatTime(save.best)}` : '');
    if (save.unlocked > 0) button('Atölye', 'workshop', `${save.scrap} hurda`);
    button('Başarımlar', 'awards', `${save.achievements.length} / ${Object.keys(ACHIEVEMENTS).length}`);
    button('Ayarlar', 'settings');
    button('Kontroller', 'controls');
  }

  async card(html, hold = 3) {
    const el = $('cardText');
    el.innerHTML = html;
    await wait(0.05);
    el.classList.add('on');
    await wait(hold);
    el.classList.remove('on');
    await wait(1.1);
  }

  goal(text, sub = '') {
    if (this.goalKey !== text) { this.goalKey = text; $('goal').classList.remove('new'); void $('goal').offsetWidth; $('goal').classList.add('new'); }
    $('goalText').textContent = text; $('goalSub').textContent = sub;
  }

  say(text, seconds = 5) { $('subtitle').textContent = text; $('subtitle').classList.add('on'); this.subTimer = seconds; }
  caption(text) {
    const box = $('captions');
    if (this.lastCaption === text && box.children.length) return;
    this.lastCaption = text;
    box.append(el('li', { textContent: text }));
    while (box.children.length > CAPTION_LINES) box.firstElementChild.remove();
    const line = box.lastElementChild;
    setTimeout(() => line.remove(), CAPTION_MS);
  }

  toast(text, seconds = 2.4) { $('toast').textContent = text; $('toast').classList.add('on'); this.toastTimer = seconds; }

  prompt(label, progress = 0) {
    this.show('prompt', !!label);
    if (label) { $('promptText').textContent = label; bar($('promptBar'), progress); }
  }

  note(n, id) {
    $('noteTitle').textContent = n.title; $('noteBody').textContent = language() === 'en' ? EN_NOTES[id] ?? n.body : n.body; $('noteFrom').textContent = n.from;
    this.show('note');
    document.querySelector('#note article').scrollTop = 0;
  }

  journal(ids, notes) {
    const list = $('journalList');
    list.replaceChildren(...ids.map((id) => { const li = document.createElement('li'); const b = Object.assign(document.createElement('button'), { textContent: notes[id].title }); b.dataset.act = 'openNote'; b.dataset.note = id; li.append(b); return li; }));
    if (!ids.length) list.append(Object.assign(document.createElement('li'), { textContent: 'Henüz bir şey bulmadın. Masalara ve sandıklara bak.' }));
    this.show('journal');
  }

  /** Gündüz: gecenin özeti ve atölye. Menüden açılınca yalnızca atölye görünür. */
  day({ night, next, stats, save }) {
    $('dayTitle').textContent = night ? `${night.roman}. gece bitti` : 'Atölye';
    $('dayStats').replaceChildren(...(stats ? [['Yakılan', stats.kills], ['Alınan darbe', stats.hits], ['Işıksız geçen süre', formatTime(stats.dark)], ['Bulunan hurda', stats.scrap]] : []).flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
    $('dayNext').textContent = next ? `${next.roman}. geceyi bekle` : 'Geri dön';
    $('dayNext').dataset.act = next ? 'nextNight' : 'closeDay';
    this.workshop(save);
    this.show('day');
  }

  workshop(save) {
    $('dayScrap').textContent = `${save.scrap} hurda`;
    $('upgrades').replaceChildren(...Object.entries(UPGRADES).map(([id, u]) => {
      const level = save.upgrades[id] ?? 0, full = level >= u.max, cost = full ? 0 : upgradeCost(id, level);
      const b = el('button', { disabled: full || save.scrap < cost }, el('span', { textContent: u.name }), el('small', { textContent: u.text }), el('i', { textContent: '●'.repeat(level) + '○'.repeat(u.max - level) }), el('b', { textContent: full ? 'tamam' : `${cost} hurda` }));
      b.dataset.act = 'buy'; b.dataset.upgrade = id;
      return el('li', {}, b);
    }));
  }

  awards(got) {
    $('awardList').replaceChildren(...Object.entries(ACHIEVEMENTS).map(([id, [name, text]]) => el('li', { className: got.includes(id) ? 'got' : '' }, el('span', { textContent: name }), el('small', { textContent: text }))));
    this.show('awards');
  }

  award(name) {
    $('award').querySelector('b').textContent = name;
    $('award').classList.remove('on'); void $('award').offsetWidth; $('award').classList.add('on');
  }

  dead(text, stat, saved) { $('deadResume').hidden = !saved; $('deadText').textContent = text; $('deadStat').textContent = stat; this.show('dead'); }

  hud(dt, p, g) {
    const vital = (id, v, idleAt = 0.995) => { const el = $(id); bar(el.querySelector('i'), v); el.classList.toggle('idle', v > idleAt); el.classList.toggle('low', v < 0.25 && id !== 'vStamina'); };
    vital('vHealth', p.health / 100); vital('vSanity', p.sanity / 100, 0.9); vital('vStamina', p.stamina / 100);
    bar($('batteryBar'), p.torch.battery / 100);
    bar($('fuelBar'), g.fuel / 100);
    $('lampHud').classList.toggle('lit', g.lit); $('lampHud').classList.toggle('low', g.fuel < 20);
    if ($('clock').textContent !== g.clock) $('clock').textContent = g.clock;
    const key = JSON.stringify(p.inv);
    if (key !== this.invKey) {
      this.invKey = key;
      for (const [k, [kbd]] of Object.entries(ITEM_NAMES)) { const b = kbd && document.querySelector(`#tButtons [data-key=Key${kbd}]`); if (b) b.dataset.count = p.inv[k]; }
      $('items').replaceChildren(...Object.entries(ITEM_NAMES).map(([k, [kbd, name]]) => {
        const li = document.createElement('li');
        li.className = p.inv[k] ? '' : 'none';
        const l = document.createElement('span');
        if (kbd) l.append(Object.assign(document.createElement('kbd'), { textContent: kbd }));
        l.append(name);
        li.append(l, Object.assign(document.createElement('span'), { textContent: p.inv[k] }));
        return li;
      }));
    }
    if (this.subTimer > 0 && (this.subTimer -= dt) <= 0) $('subtitle').classList.remove('on');
    if (this.toastTimer > 0 && (this.toastTimer -= dt) <= 0) $('toast').classList.remove('on');
  }

  /** Haritanın değişmeyen zemini bir kez çizilir. */
  buildMap(terrain) {
    const S = 900;
    const c = Object.assign(document.createElement('canvas'), { width: S, height: S });
    const g = c.getContext('2d');
    const img = g.createImageData(S, S);
    const view = 230;
    this.mapScale = S / view;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const wx = (x / S - 0.5) * view, wz = (y / S - 0.5) * view;
        const h = terrain.at(wx, wz);
        const e = terrain.at(wx + 0.8, wz + 0.8);
        const grain = (Math.random() - 0.5) * 13;
        let col = h < 0 ? [150, 146, 120] : [193, 176, 134];
        const lines = h > 0 ? Math.floor(h / 1.6) !== Math.floor(e / 1.6) : Math.floor(h / 1.5) !== Math.floor(e / 1.5) && h > -6;
        if (lines) col = h > 0 ? [142, 116, 78] : [122, 124, 108];
        if ((h < 0) !== (e < 0)) col = [58, 42, 30];
        const v = Math.hypot(x / S - 0.5, y / S - 0.5) * 46;
        img.data.set([col[0] + grain - v, col[1] + grain - v, col[2] + grain - v * 1.2, 255], (y * S + x) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    const P = (x, z) => [(x / view + 0.5) * S, (z / view + 0.5) * S];
    g.setLineDash([7, 6]); g.strokeStyle = 'rgba(70,40,24,.75)'; g.lineWidth = 2.4;
    for (const pts of PATHS) { g.beginPath(); pts.forEach(([x, z]) => g.lineTo(...P(x, z))); g.stroke(); }
    g.setLineDash([]);
    g.textAlign = 'center';
    for (const p of Object.values(POI)) {
      const [x, y] = P(p.x, p.z);
      g.fillStyle = '#3a2016'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
      g.font = '27px Caveat, cursive'; g.fillText(translate(p.name), x, y - 12);
    }
    g.font = '46px Forum, serif'; g.fillText(translate('KUZGUN ADASI'), S / 2, 62);
    g.strokeStyle = '#3a2016'; g.lineWidth = 2; g.beginPath(); g.moveTo(818, 812); g.lineTo(818, 742); g.lineTo(809, 758); g.moveTo(818, 742); g.lineTo(827, 758); g.stroke();
    g.font = '24px Forum, serif'; g.fillText(language() === 'en' ? 'N' : 'K', 818, 734);
    this.mapBase = c;
    void GRID; void WORLD;
  }

  map(player, targets) {
    const g = $('mapCanvas').getContext('2d');
    g.drawImage(this.mapBase, 0, 0);
    const P = (p) => [p.x * this.mapScale + 450, p.z * this.mapScale + 450];
    g.strokeStyle = '#8f1d12'; g.lineWidth = 3.5;
    for (const t of targets) { const [x, y] = P(t); g.beginPath(); g.arc(x, y, 19 + Math.sin(performance.now() / 260) * 2, 0, 7); g.stroke(); }
    const [x, y] = P(player.pos);
    g.save(); g.translate(x, y); g.rotate(-player.yaw); g.fillStyle = '#8f1d12'; g.beginPath(); g.moveTo(0, -15); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.fill(); g.restore();
  }
}

export const formatTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
