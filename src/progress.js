// Kalıcı ilerleme: hurdayla alınan geliştirmeler ve başarımlar.
export const UPGRADES = {
  battery: { name: 'Pil sargısı', text: 'El feneri pili daha yavaş biter', max: 3, step: -0.18 },
  focus: { name: 'Odak merceği', text: 'Odaklı ışık daha çok yakar', max: 3, step: 0.25 },
  burner: { name: 'Fitil ayarı', text: 'Fener lambası daha az gaz yakar', max: 3, step: -0.12 },
  boots: { name: 'Çivili çizme', text: 'Koşarken daha geç yorulursun', max: 3, step: -0.2 },
  coat: { name: 'Muşamba palto', text: 'Aldığın darbeler hafifler', max: 3, step: -0.13 },
  straps: { name: 'Bidon askısı', text: 'Bir bidon daha taşırsın', max: 1, step: 1 },
};
const COSTS = [3, 5, 8];

export const upgradeCost = (id, level) => (id === 'straps' ? 6 : COSTS[level]);
export const upgradeFactor = (levels, id) => 1 + (levels[id] ?? 0) * UPGRADES[id].step;

/** Satın alma; param yetmezse ya da seviye doluysa aynı kayıt döner. */
export function buyUpgrade(save, id) {
  const level = save.upgrades[id] ?? 0;
  if (level >= UPGRADES[id].max) return save;
  const cost = upgradeCost(id, level);
  if (save.scrap < cost) return save;
  return { ...save, scrap: save.scrap - cost, upgrades: { ...save.upgrades, [id]: level + 1 } };
}

export const ACHIEVEMENTS = {
  firstNight: ['İlk nöbet', 'Birinci geceyi atlat'],
  burn10: ['Işık yakar', 'Bir gecede 10 canavar yak'],
  untouched: ['Kuru kaldın', 'Bir geceyi hiç yara almadan bitir'],
  neverDark: ['Işık sönmedi', 'Beşinci gecede ya da sonrasında lambayı hiç söndürmeden şafağı gör'],
  silent: ['Nefes bile alma', 'Sarnıçtan Yankı sana dokunmadan çık'],
  meltem: ['14 Şubat 1951', 'Meltem\'in son gecesini gör'],
  ring: ['Yüzük yerini buldu', 'Nermin\'i dinlendir'],
  mother: ['Arkadaki sandal', 'İsimsiz taşı bul'],
  reader: ['Arşivci', 'Bütün yazıları bul'],
  tinkerer: ['Usta eli', 'Bir geliştirmeyi son seviyeye çıkar'],
  keeper: ['Bekçi', 'Lambayı yanık tut'],
  rest: ['Huzur', 'Çanı çal'],
  endless5: ['Sabahı olmayan', 'Sonsuz Gece\'de beş dakika dayan'],
  hard: ['Karayel', 'Oyunu Karayel zorluğunda bitir'],
};
