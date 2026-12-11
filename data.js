// Oyun verisi: araçlar, itemler, denge ve yerel (test) ilerleme kaydı
export const SLOTS = { front: 'Ön', body: 'Gövde', wheels: 'Teker', engine: 'Motor' };
export const RARITY = [
  { name: 'Sıradan', color: '#b8bcc4', power: 10 },
  { name: 'Nadir', color: '#4aa8ff', power: 18 },
  { name: 'Destansı', color: '#b06cff', power: 28 },
];

// Araç sınıfları: her biri farklı oynanış
export const CARS = {
  Sports: { name: 'Sokak Canavarı', desc: 'Hızlı ve hafif. Kaç, vur, kaç.', model: 'Sports', mass: 780, engine: 3200, top: 34, grip: 3.4, hp: 90, stat: { speed: 5, accel: 5, tough: 2, weight: 2 } },
  Pickup: { name: 'Kamyonet', desc: 'Dengeli. Her işe yarar.', model: 'Pickup', mass: 1050, engine: 3400, top: 29, grip: 3.1, hp: 110, stat: { speed: 4, accel: 3, tough: 3, weight: 3 } },
  Truck: { name: 'Hurda Kamyon', desc: 'Ağır ve yavaş. İtilmesi çok zor.', model: 'Truck', mass: 1650, engine: 4300, top: 24, grip: 2.9, hp: 140, stat: { speed: 2, accel: 2, tough: 5, weight: 5 } },
};

// Item etkileri seviye seviye (1: Sıradan, 2: Nadir, 3: Destansı)
// Her güçlü yönün bir bedeli var: denge bu takaslarla kuruluyor.
export const ITEMS = {
  spikes: { slot: 'front', name: 'Dikenli Tampon', icon: 'spikes', text: 'Önden vuruş hasarı artar, zombi ezme alanı genişler.',
    lv: [{ frontDmg: .25, zReach: .3 }, { frontDmg: .38, zReach: .45 }, { frontDmg: .52, zReach: .6 }] },
  lance: { slot: 'front', name: 'Mızrak', icon: 'lance', text: 'Tam karşıdan vuruşta çok yüksek hasar. Biraz yavaşlatır.',
    lv: [{ lanceDmg: .7, reach: 1.6, top: -.04 }, { lanceDmg: .95, reach: 1.9, top: -.04 }, { lanceDmg: 1.25, reach: 2.2, top: -.05 }] },
  ram: { slot: 'front', name: 'Koç Tamponu', icon: 'ram', text: 'Rakibi çok daha uzağa iter (denize!). Önden alınan hasar azalır. Hızlanma düşer.',
    lv: [{ knock: .45, frontArmor: .25, accel: -.05 }, { knock: .7, frontArmor: .32, accel: -.05 }, { knock: 1.0, frontArmor: .4, accel: -.06 }] },
  armor: { slot: 'body', name: 'Zırh Plakaları', icon: 'armor', text: 'Alınan hasar azalır, araç ağırlaşır. Hızlanma düşer.',
    lv: [{ armor: .18, mass: .15, accel: -.07 }, { armor: .27, mass: .2, accel: -.08 }, { armor: .36, mass: .25, accel: -.09 }] },
  saw: { slot: 'wheels', name: 'Testere Jant', icon: 'saw', text: 'Yandan sürtünen rakibe ekstra hasar verir.',
    lv: [{ sideDmg: 7 }, { sideDmg: 11 }, { sideDmg: 15 }] },
  tires: { slot: 'wheels', name: 'Arazi Lastiği', icon: 'tires', text: 'Yol tutuş artar, kenardan itilmek zorlaşır. Azami hız biraz düşer.',
    lv: [{ grip: .18, top: -.03 }, { grip: .28, top: -.03 }, { grip: .38, top: -.04 }] },
  nitro: { slot: 'engine', name: 'Nitro Tankı', icon: 'nitro', text: 'Nitro kapasitesi ve dolum hızı artar.',
    lv: [{ nitroCap: .3 }, { nitroCap: .5 }, { nitroCap: .75 }] },
  turbo: { slot: 'engine', name: 'Turbo Motor', icon: 'turbo', text: 'Hızlanma ve azami hız artar. Alınan hasar biraz artar.',
    lv: [{ accel: .1, top: .04, armor: -.05 }, { accel: .15, top: .06, armor: -.05 }, { accel: .2, top: .08, armor: -.06 }] },
};

export function computeStats(carKey, loadout) {
  const c = CARS[carKey];
  const s = { mass: c.mass, engine: c.engine, top: c.top, grip: c.grip, hp: c.hp, armor: 0, frontDmg: 0, lanceDmg: 0, reach: 0, zReach: 0, knock: 0, frontArmor: 0, sideDmg: 0, nitroCap: 0, power: 0, accelMul: 1, topMul: 1 };
  for (const slot of Object.keys(SLOTS)) {
    const it = loadout[slot]; if (!it) continue;
    const e = ITEMS[it.type].lv[it.level - 1];
    s.power += RARITY[it.level - 1].power;
    s.armor += e.armor || 0; s.frontDmg += e.frontDmg || 0; s.lanceDmg += e.lanceDmg || 0; s.reach += e.reach || 0; s.zReach += e.zReach || 0;
    s.knock += e.knock || 0; s.frontArmor += e.frontArmor || 0; s.sideDmg += e.sideDmg || 0; s.nitroCap += e.nitroCap || 0;
    s.mass *= 1 + (e.mass || 0); s.accelMul += e.accel || 0; s.topMul += e.top || 0; s.grip *= 1 + (e.grip || 0);
  }
  s.engine *= s.accelMul * (s.mass / c.mass); // ağırlık artınca motor da biraz büyür ama hızlanma yine düşer
  s.top *= s.topMul;
  s.armor = Math.max(-.2, Math.min(.5, s.armor));
  return s;
}

// --------- yerel kayıt (test) ---------
const KEY = 'gravewheels-save-v1';
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function weekKey(d = new Date()) { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const day = (t.getDay() + 6) % 7; t.setDate(t.getDate() - day); return `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`; }
export function monthKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}`; }
let uid = 1;
export const newItem = (type, level) => ({ id: Date.now().toString(36) + (uid++), type, level });
function fresh() {
  return { car: 'Pickup', inv: [newItem('spikes', 1), newItem('armor', 1)], loadout: {}, adDay: '', week: weekKey(), weekPts: 0, month: monthKey(), monthPts: 0, seriesWon: 0, rewardsLog: [] };
}
export function load() {
  let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  if (!s || !s.inv) s = fresh();
  if (s.week !== weekKey()) { s.week = weekKey(); s.weekPts = 0; }
  if (s.month !== monthKey()) { s.month = monthKey(); s.monthPts = 0; }
  // dolapta olmayan item takılı kalmasın
  for (const k of Object.keys(s.loadout)) if (!s.inv.find(i => i.id === s.loadout[k]?.id)) delete s.loadout[k];
  return s;
}
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* depolama yoksa oturum içinde devam */ } }
export const canWatchAd = s => s.adDay !== today();
export const markAd = s => { s.adDay = today(); };

export function randomItem(minLv, maxLv, rnd = Math.random) {
  const types = Object.keys(ITEMS);
  const type = types[Math.floor(rnd() * types.length)];
  const level = minLv + Math.floor(rnd() * (maxLv - minLv + 1));
  return newItem(type, level);
}

// Ödül tabloları
export const REWARDS = {
  series: { label: 'Seri kazananı', min: 1, max: 2, count: 1 },
  ad: { label: 'Günlük reklam', min: 1, max: 1, count: 1 },
  week: [{ min: 3, max: 3, count: 1 }, { min: 2, max: 2, count: 2 }, { min: 2, max: 2, count: 1 }],
  month: [{ min: 3, max: 3, count: 2 }, { min: 3, max: 3, count: 1, plus: { min: 2, max: 2 } }, { min: 3, max: 3, count: 1 }],
};
export const POINTS = [10, 7, 5, 3, 2, 1];

// Test sıralaması için sahte rakipler (haftaya/aya göre sabit)
const NAMES = ['KasapKaan', 'ZombiAvcisi', 'Pervane34', 'DenizKurdu', 'RampaKralı', 'HurdaQueen', 'Nitrocu', 'Kamyoncu_06', 'Gölge', 'TozDuman', 'AdalıBoz', 'Ezici99'];
export function fakeBoard(key, scale) {
  let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const r = () => { h = (h * 1103515245 + 12345) | 0; return ((h >>> 8) & 0xffff) / 0xffff; };
  return NAMES.map(n => ({ name: n, pts: Math.round((20 + r() * 80) * scale) })).sort((a, b) => b.pts - a.pts);
}
