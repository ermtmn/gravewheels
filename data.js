// Oyun verisi: araçlar, itemler, denge ve yerel (test) ilerleme kaydı
export const SLOTS = { front: { tr: 'Ön', en: 'Front' }, body: { tr: 'Gövde', en: 'Body' }, wheels: { tr: 'Teker', en: 'Wheels' }, engine: { tr: 'Motor', en: 'Engine' } };
export const RARITY = [
  { name: { tr: 'Sıradan', en: 'Common' }, color: '#b8bcc4', power: 10 },
  { name: { tr: 'Nadir', en: 'Rare' }, color: '#4aa8ff', power: 18 },
  { name: { tr: 'Destansı', en: 'Epic' }, color: '#b06cff', power: 28 },
];

// Araç sınıfları: her biri farklı oynanış
export const CARS = {
  Sports: { name: { tr: 'Sokak Canavarı', en: 'Street Beast' }, desc: { tr: 'Hızlı ve hafif. Kaç, vur, kaç.', en: 'Fast and light. Hit and run.' }, model: 'Sports', mass: 780, engine: 3200, top: 34, grip: 3.4, hp: 90, stat: { speed: 5, accel: 5, tough: 2, weight: 2 } },
  Pickup: { name: { tr: 'Kamyonet', en: 'Pickup' }, desc: { tr: 'Dengeli. Her işe yarar.', en: 'Balanced. Good at everything.' }, model: 'Pickup', mass: 1050, engine: 3400, top: 29, grip: 3.1, hp: 110, stat: { speed: 4, accel: 3, tough: 3, weight: 3 } },
  Truck: { name: { tr: 'Hurda Kamyon', en: 'Junk Truck' }, desc: { tr: 'Ağır ve yavaş. İtilmesi çok zor.', en: 'Heavy and slow. Very hard to push.' }, model: 'Truck', mass: 1650, engine: 4300, top: 24, grip: 2.9, hp: 140, stat: { speed: 2, accel: 2, tough: 5, weight: 5 } },
};

// Item etkileri seviye seviye (1: Sıradan, 2: Nadir, 3: Destansı)
// Her güçlü yönün bir bedeli var: denge bu takaslarla kuruluyor.
export const ITEMS = {
  spikes: { slot: 'front', name: { tr: 'Dikenli Tampon', en: 'Spiked Bumper' }, icon: 'spikes', text: { tr: 'Önden vuruş hasarı artar, zombi ezme alanı genişler.', en: 'More front hit damage, wider zombie hit area.' },
    lv: [{ frontDmg: .25, zReach: .3 }, { frontDmg: .38, zReach: .45 }, { frontDmg: .52, zReach: .6 }] },
  lance: { slot: 'front', name: { tr: 'Mızrak', en: 'Lance' }, icon: 'lance', text: { tr: 'Tam karşıdan vuruşta çok yüksek hasar. Biraz yavaşlatır.', en: 'Huge damage on a straight hit. Slightly slower.' },
    lv: [{ lanceDmg: .7, reach: 1.6, top: -.04 }, { lanceDmg: .95, reach: 1.9, top: -.04 }, { lanceDmg: 1.25, reach: 2.2, top: -.05 }] },
  ram: { slot: 'front', name: { tr: 'Koç Tamponu', en: 'Ram Plate' }, icon: 'ram', text: { tr: 'Rakibi çok daha uzağa iter (denize!). Önden alınan hasar azalır. Hızlanma düşer.', en: 'Pushes rivals much further (into the sea!). Less front damage taken. Slower acceleration.' },
    lv: [{ knock: .45, frontArmor: .25, accel: -.05 }, { knock: .7, frontArmor: .32, accel: -.05 }, { knock: 1.0, frontArmor: .4, accel: -.06 }] },
  armor: { slot: 'body', name: { tr: 'Zırh Plakaları', en: 'Armor Plates' }, icon: 'armor', text: { tr: 'Alınan hasar azalır, araç ağırlaşır. Hızlanma düşer.', en: 'Less damage taken, heavier car, slower acceleration.' },
    lv: [{ armor: .18, mass: .15, accel: -.07 }, { armor: .27, mass: .2, accel: -.08 }, { armor: .36, mass: .25, accel: -.09 }] },
  saw: { slot: 'wheels', name: { tr: 'Testere Jant', en: 'Saw Rims' }, icon: 'saw', text: { tr: 'Yandan sürtünen rakibe ekstra hasar verir.', en: 'Extra damage when scraping a rival from the side.' },
    lv: [{ sideDmg: 7 }, { sideDmg: 11 }, { sideDmg: 15 }] },
  tires: { slot: 'wheels', name: { tr: 'Arazi Lastiği', en: 'Off-road Tires' }, icon: 'tires', text: { tr: 'Yol tutuş artar, kenardan itilmek zorlaşır. Azami hız biraz düşer.', en: 'Better grip, harder to push off edges. Slightly lower top speed.' },
    lv: [{ grip: .18, top: -.03 }, { grip: .28, top: -.03 }, { grip: .38, top: -.04 }] },
  nitro: { slot: 'engine', name: { tr: 'Nitro Tankı', en: 'Nitro Tank' }, icon: 'nitro', text: { tr: 'Nitro kapasitesi ve dolum hızı artar.', en: 'More nitro and faster refill.' },
    lv: [{ nitroCap: .3 }, { nitroCap: .5 }, { nitroCap: .75 }] },
  turbo: { slot: 'engine', name: { tr: 'Turbo Motor', en: 'Turbo Engine' }, icon: 'turbo', text: { tr: 'Hızlanma ve azami hız artar. Alınan hasar biraz artar.', en: 'Faster acceleration and top speed. Takes a bit more damage.' },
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

// --------- yerel kayıt (test; online aşamada sunucuya taşınacak) ---------
const KEY = 'gravewheels-save-v2';
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
export function weekKey(d = new Date()) { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()); const day = (t.getDay() + 6) % 7; t.setDate(t.getDate() - day); return `${t.getFullYear()}-${t.getMonth() + 1}-${t.getDate()}`; }
export function monthKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}`; }
let uid = 1;
export const newItem = (type, level) => ({ id: Date.now().toString(36) + (uid++), type, level, prog: 0 });
function fresh() {
  // Oyuncu hiç item olmadan başlar; itemler reklam, seri, sıralama ve seviye ödülleriyle gelir.
  return { v: 2, nick: '', car: 'Pickup', inv: [], loadout: {}, ads: { day: '', count: 0 }, claimDay: '', xp: 0, level: 1, badges: [], week: weekKey(), weekPts: 0, month: monthKey(), monthPts: 0, seriesWon: 0, matches: 0, firstOut: [], lang: null, settings: { quality: 'auto', blood: true, haptics: true } };
}
export function load() {
  let s; try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  if (!s || s.v !== 2) s = fresh();
  s = { ...fresh(), ...s, settings: { ...fresh().settings, ...(s.settings || {}) } };
  if (s.week !== weekKey()) { s.week = weekKey(); s.weekPts = 0; }
  if (s.month !== monthKey()) { s.month = monthKey(); s.monthPts = 0; }
  if (s.ads.day !== today()) s.ads = { day: today(), count: 0 };
  for (const k of Object.keys(s.loadout)) { const it = s.inv.find(i => i.id === s.loadout[k]?.id); if (it) s.loadout[k] = it; else delete s.loadout[k]; }
  return s;
}
let onSave = null; export const setOnSave = f => { onSave = f; };
export function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* depolama yoksa oturum içinde devam */ } onSave?.(s); }
export function resetSave() { try { localStorage.removeItem(KEY); } catch (e) { } }

// --------- reklamlar ---------
export const AD_DAILY_CAP = 8; // ödül + geliştirme toplamı
export const adsLeft = s => (s.ads.day === today() ? AD_DAILY_CAP - s.ads.count : AD_DAILY_CAP);
export const canClaimDaily = s => s.claimDay !== today() && adsLeft(s) > 0;
export function useAd(s) { if (s.ads.day !== today()) s.ads = { day: today(), count: 0 }; s.ads.count++; }

// --------- item geliştirme (reklamla) ---------
export const UPGRADE = [null, { ads: 3, minLevel: 1 }, { ads: 6, minLevel: 15 }]; // [seviye] → bir üstüne çıkmak için
export function upgradeInfo(s, it) {
  if (it.level >= 3) return { max: true };
  const u = UPGRADE[it.level];
  return { need: u.ads, have: it.prog || 0, minLevel: u.minLevel, locked: s.level < u.minLevel };
}
export function watchUpgradeAd(s, it) { // bir reklam izlendi → ilerleme; dolunca seviye atlar
  const u = UPGRADE[it.level]; if (!u || s.level < u.minLevel || adsLeft(s) <= 0) return false;
  useAd(s); it.prog = (it.prog || 0) + 1;
  if (it.prog >= u.ads) { it.level++; it.prog = 0; return 'up'; }
  return 'prog';
}

export function randomItem(minLv, maxLv, rnd = Math.random) {
  const types = Object.keys(ITEMS);
  const type = types[Math.floor(rnd() * types.length)];
  const level = minLv + Math.floor(rnd() * (maxLv - minLv + 1));
  return newItem(type, level);
}

// --------- seviye 1–99 ve rozetler ---------
export const MAX_LEVEL = 99;
export const xpToNext = l => 100 + 25 * l;
export const XP = { play: 20, perPlace: 10, kill: 15, zombie: 1, series: 100 };
export const BADGES = {
  5: { tr: 'Paslanmış Tampon', en: 'Rusty Bumper' }, 10: { tr: 'Yol Silindiri', en: 'Road Roller' }, 15: { tr: 'Zombi Avcısı', en: 'Zombie Hunter' },
  20: { tr: 'Hurdacı', en: 'Scrapper' }, 25: { tr: 'Kum Fırtınası', en: 'Sandstorm' }, 30: { tr: 'Rampa Kralı', en: 'Ramp King' },
  35: { tr: 'Uçurum Bekçisi', en: 'Cliff Keeper' }, 40: { tr: 'Demir Yumruk', en: 'Iron Fist' }, 45: { tr: 'Gece Sürücüsü', en: 'Night Driver' },
  50: { tr: 'Ada Efsanesi', en: 'Island Legend' }, 55: { tr: 'Bronz Çarpışmacı I', en: 'Bronze Crasher I' }, 60: { tr: 'Bronz Çarpışmacı II', en: 'Bronze Crasher II' },
  65: { tr: 'Gümüş Çarpışmacı I', en: 'Silver Crasher I' }, 70: { tr: 'Gümüş Çarpışmacı II', en: 'Silver Crasher II' }, 75: { tr: 'Altın Çarpışmacı I', en: 'Gold Crasher I' },
  80: { tr: 'Altın Çarpışmacı II', en: 'Gold Crasher II' }, 85: { tr: 'Platin Çarpışmacı I', en: 'Platinum Crasher I' }, 90: { tr: 'Platin Çarpışmacı II', en: 'Platinum Crasher II' },
  95: { tr: 'Elmas Çarpışmacı', en: 'Diamond Crasher' }, 99: { tr: 'Gravewheels Efsanesi', en: 'Gravewheels Legend' },
};
export const badgeTier = l => l >= 99 ? 'legend' : l >= 95 ? 'diamond' : l >= 85 ? 'platinum' : l >= 75 ? 'gold' : l >= 65 ? 'silver' : l >= 55 ? 'bronze' : 'iron';
export const currentBadge = s => { let b = null; for (const l of Object.keys(BADGES).map(Number)) if (s.level >= l) b = l; return b; };
export function addXp(s, amount) {
  const out = { levels: [], badges: [], items: [] };
  s.xp += amount;
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++; out.levels.push(s.level);
    if (BADGES[s.level]) { s.badges.push(s.level); out.badges.push(s.level); }
    if (s.level % 10 === 0) { const it = randomItem(s.level >= 30 ? 2 : 1, s.level >= 30 ? 3 : 2); s.inv.push(it); out.items.push(it); } // seviye ödülü
  }
  if (s.level >= MAX_LEVEL) s.xp = Math.min(s.xp, xpToNext(MAX_LEVEL));
  return out;
}
// seviyeye göre zorluk: zombi başına süre azalır, botlar zekileşir
export const zombieTime = l => (l < 20 ? 3 : l < 60 ? 2.5 : 2);
export const botSkill = l => Math.min(1, .3 + l / 100);

// --------- ödüller ---------
export const REWARDS = {
  series: { min: 1, max: 2, count: 1 },
  ad: { min: 1, max: 1, count: 1 },
  week: [{ min: 3, max: 3, count: 1 }, { min: 2, max: 2, count: 2 }, { min: 2, max: 2, count: 1 }],
  month: [{ min: 3, max: 3, count: 2 }, { min: 3, max: 3, count: 1, plus: { min: 2, max: 2 } }, { min: 3, max: 3, count: 1 }],
};
// Ödül sandığındaki nadirlik oranları (mağaza kuralı gereği oyuncuya gösterilir)
export const ODDS = { series: [50, 50, 0], ad: [100, 0, 0] };
export const POINTS = [10, 7, 5, 3, 2, 1, 1, 1];

// Test sıralaması için sahte rakipler (haftaya/aya göre sabit)
const FAKE = ['KasapKaan', 'ZombiAvcisi', 'Pervane34', 'DenizKurdu', 'RampaKralı', 'HurdaQueen', 'Nitrocu', 'Kamyoncu_06', 'Gölge', 'TozDuman', 'AdalıBoz', 'Ezici99'];
export function fakeBoard(key, scale) {
  let h = 0; for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  const r = () => { h = (h * 1103515245 + 12345) | 0; return ((h >>> 8) & 0xffff) / 0xffff; };
  return FAKE.map(n => ({ name: n, pts: Math.round((20 + r() * 80) * scale) })).sort((a, b) => b.pts - a.pts);
}
// Sıralama dönemleri (UTC — sunucu ve istemci aynı anahtarı üretir): 'w2026-12-7' (haftanın pazartesisi), 'm2026-12'
export function periodKeys(d = new Date()) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7);
  return { week: `w${t.getUTCFullYear()}-${t.getUTCMonth() + 1}-${t.getUTCDate()}`, month: `m${d.getUTCFullYear()}-${d.getUTCMonth() + 1}` };
}
