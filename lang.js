// Tüm oyun yazıları. Yeni dil = yeni sözlük. Kodda düz yazı kalmaz.
const STR = {
  tr: {
    loading: 'Yükleniyor…', loadingModels: 'Modeller yükleniyor {n}/{t}', buildingIsland: 'Ada oluşturuluyor…', loadError: 'Yükleme hatası: {e}',
    welcome: 'Hoş geldin', chooseNick: 'Takma adını seç', nickHint: '3–16 harf, rakam ya da _', nickBad: 'Bu takma ad kullanılamaz', language: 'Dil', start: 'Başla',
    acceptTerms: '{terms} ve {privacy} kabul ediyorum', terms: 'Kullanım koşullarını', privacy: 'Gizlilik politikasını', mustAccept: 'Devam etmek için koşulları kabul etmelisin',
    level: 'Seviye', power: 'Güç', play: 'OYNA', online: 'Online', createRoom: 'Oda kur', dailyReward: 'Günlük ödül', adsLeft: 'Bugün {n} reklam hakkı',
    garage: 'Garaj', slotsTitle: 'Ekipman', empty: 'Boş', noItemsSlot: 'Bu yuva için henüz item yok. Reklam izle, seri kazan ya da sıralamaya gir.',
    equip: 'Tak', unequip: 'Çıkar', equipped: 'Takılı', upgrade: 'Geliştir', upgradeAds: 'Geliştir · {have}/{need} reklam', maxLevel: 'En üst seviye', needLevel: 'Seviye {l} gerekli',
    upgraded: '{item} {rarity} oldu!', noAdsLeft: 'Bugünkü reklam hakkın bitti', inventory: 'Dolabın',
    searching: 'Oyuncu aranıyor', botsFillIn: '{s} sn sonra boş yerlere bot girer', startNow: 'Hemen başla (test)', cancel: 'Vazgeç', waiting: 'Bekleniyor…',
    roomTitle: 'Oda', roomCode: 'Oda kodu', copyLink: 'Bağlantıyı kopyala', copied: 'Kopyalandı', players: 'Oyuncu sayısı', fillBots: 'Boş yerleri botla doldur', matchCount: 'Maç sayısı', startMatch: 'Başlat', you: 'Sen', roomNote: 'Arkadaşların kodla girebilecek (online aşamada açılacak). Şimdilik botlarla oynanır.', on: 'Açık', off: 'Kapalı',
    timeLeft: 'Süre', alive: 'Hayatta', zombies: 'Zombi', match: 'Maç {r}/{t}', protect: 'Koruma {s}', combo: 'x{n} KOMBO',
    gas: 'GAZ', reverse: 'GERİ', nitro: 'NİTRO', keyHint: 'WASD/oklar sür · S geri · Boşluk nitro',
    zombiesAttack: 'Zombiler saldırıyor! Hareket et!', killHeal: 'CAN +%60 · +10s',
    pushedSea: 'denize itti', wrecked: 'hurdaya çevirdi', fellSea: 'denize düştü', timeUp: 'süresi bitti', wreckedSelf: 'hurdaya döndü', hit: 'ÇARP!',
    spectating: 'İzliyorsun', nextPlayer: 'Sıradaki', backToMenu: 'Ana menü', youOut: 'Elendin',
    won: 'KAZANDIN!', place: '{n}. OLDUN', thPlayer: 'Oyuncu', thKills: 'Yok etti', thZombies: 'Zombi', thPts: 'Puan', thSeries: 'Seri', thTotal: 'Toplam',
    nextMatch: 'SONRAKİ MAÇ ({r}/{t})', seriesResult: 'SERİ SONUCU', toGarage: 'GARAJA DÖN', seriesChamp: 'SERİ ŞAMPİYONU!', seriesOver: 'SERİ BİTTİ',
    seriesWonReward: 'Seriyi kazandın! Ödül:', seriesLost: 'Seriyi {n} kazandı. Kazanırsan item ödülü alırsın.', ptsAdded: 'Haftalık ve aylık sıralamaya +{n} puan eklendi.',
    xpGained: '+{n} XP', levelUp: 'SEVİYE {l}!', newBadge: 'Yeni rozet: {b}', levelReward: 'Seviye ödülü:',
    leaderboard: 'Sıralama', weekly: 'Haftalık', monthly: 'Aylık', yourRank: 'Senin sıran: {n}', fakeNote: 'Rakipler test verisidir. Dönem bitince ilk 3 ödül alır.', endPeriodW: 'Haftayı bitir (test)', endPeriodM: 'Ayı bitir (test)',
    periodEnd: 'Dönem sonu', periodWin: '{n}. oldun! Ödüllerin:', periodLose: '{n}. oldun. İlk 3\'e girersen item kazanırsın.',
    rw1w: '1 Destansı item', rw2w: '2 Nadir item', rw3w: '1 Nadir item', rw1m: '2 Destansı item', rw2m: '1 Destansı + 1 Nadir', rw3m: '1 Destansı item',
    adTitle: 'Reklam (test)', adNote: 'Gerçek uygulamada burada ödüllü reklam oynar.', dailyGot: 'Günlük ödülün', tomorrow: 'Yarın yeni ödül açılır.', odds: 'Olasılıklar: Sıradan %{a} · Nadir %{b} · Destansı %{c}',
    newItem: 'Yeni item!', ok: 'Tamam', close: 'Kapat',
    settings: 'Ayarlar', graphics: 'Grafik', low: 'Düşük', medium: 'Orta', high: 'Yüksek', auto: 'Otomatik', blood: 'Kan efekti', vibration: 'Titreşim', nickname: 'Takma ad', save: 'Kaydet',
    legal: 'Yasal', support: 'Destek', deleteAccount: 'Hesabımı sil', deleteConfirm: 'Tüm itemlerin, seviyen ve sıralaman kalıcı olarak silinecek. Emin misin?', deleteYes: 'Evet, sil', deleted: 'Hesabın silindi.',
    testTools: 'Test araçları', giveAll: 'Tüm itemleri ver', plus5: '+5 seviye', resetSave: 'Kaydı sıfırla',
    itemsHelp: 'Itemler ve denge', balanceNote: 'Her yuvaya tek item takılır. Her güçlü yönün bir bedeli var. Itemlerin hasar artışı en fazla +%60. Tek vuruş en fazla canın %35\'ini alır. İlk 20 sn araçlar birbirine hasar vermez. Hareket ederken her 5 sn +1 can. Bir aracı parçalayan ya da denize iten +%60 can ve +10 sn kazanır.',
    credits: '3D modeller: Quaternius ve Kenney (CC0).',
    pause: 'Duraklat', resume: 'Devam', leaveMatch: 'Maçtan çık',
    fx: { frontDmg: 'Ön hasar', lanceDmg: 'Mızrak hasarı', reach: 'Menzil', top: 'Azami hız', knock: 'İtme gücü', frontArmor: 'Ön zırh', accel: 'Hızlanma', armor: 'Hasar azaltma', mass: 'Ağırlık', sideDmg: 'Yan hasar', grip: 'Yol tutuş', nitroCap: 'Nitro', zReach: 'Zombi alanı' },
    stat: { speed: 'Hız', accel: 'Hızlanma', tough: 'Dayanıklılık', weight: 'Ağırlık', hp: 'Can' },
  },
  en: {
    loading: 'Loading…', loadingModels: 'Loading models {n}/{t}', buildingIsland: 'Building the island…', loadError: 'Loading error: {e}',
    welcome: 'Welcome', chooseNick: 'Choose your nickname', nickHint: '3–16 letters, digits or _', nickBad: 'This nickname cannot be used', language: 'Language', start: 'Start',
    acceptTerms: 'I accept the {terms} and the {privacy}', terms: 'Terms of Use', privacy: 'Privacy Policy', mustAccept: 'You must accept the terms to continue',
    level: 'Level', power: 'Power', play: 'PLAY', online: 'Online', createRoom: 'Create room', dailyReward: 'Daily reward', adsLeft: '{n} ads left today',
    garage: 'Garage', slotsTitle: 'Gear', empty: 'Empty', noItemsSlot: 'No items for this slot yet. Watch an ad, win a series or reach the leaderboard.',
    equip: 'Equip', unequip: 'Remove', equipped: 'Equipped', upgrade: 'Upgrade', upgradeAds: 'Upgrade · {have}/{need} ads', maxLevel: 'Max level', needLevel: 'Requires level {l}',
    upgraded: '{item} is now {rarity}!', noAdsLeft: 'No ads left today', inventory: 'Your locker',
    searching: 'Finding players', botsFillIn: 'Bots fill empty seats in {s}s', startNow: 'Start now (test)', cancel: 'Cancel', waiting: 'Waiting…',
    roomTitle: 'Room', roomCode: 'Room code', copyLink: 'Copy link', copied: 'Copied', players: 'Players', fillBots: 'Fill empty seats with bots', matchCount: 'Matches', startMatch: 'Start', you: 'You', roomNote: 'Friends will join with the code (opens in the online phase). For now you play with bots.', on: 'On', off: 'Off',
    timeLeft: 'Time', alive: 'Alive', zombies: 'Zombies', match: 'Match {r}/{t}', protect: 'Shield {s}', combo: 'x{n} COMBO',
    gas: 'GAS', reverse: 'BACK', nitro: 'NITRO', keyHint: 'WASD/arrows drive · S reverse · Space nitro',
    zombiesAttack: 'Zombies are attacking! Keep moving!', killHeal: 'HP +60% · +10s',
    pushedSea: 'pushed into the sea', wrecked: 'wrecked', fellSea: 'fell into the sea', timeUp: 'ran out of time', wreckedSelf: 'was wrecked', hit: 'CRASH!',
    spectating: 'Spectating', nextPlayer: 'Next', backToMenu: 'Main menu', youOut: 'You are out',
    won: 'YOU WIN!', place: '{n}. PLACE', thPlayer: 'Player', thKills: 'Kills', thZombies: 'Zombies', thPts: 'Points', thSeries: 'Series', thTotal: 'Total',
    nextMatch: 'NEXT MATCH ({r}/{t})', seriesResult: 'SERIES RESULT', toGarage: 'BACK TO GARAGE', seriesChamp: 'SERIES CHAMPION!', seriesOver: 'SERIES OVER',
    seriesWonReward: 'You won the series! Reward:', seriesLost: '{n} won the series. Win one to earn an item.', ptsAdded: '+{n} points added to the weekly and monthly leaderboards.',
    xpGained: '+{n} XP', levelUp: 'LEVEL {l}!', newBadge: 'New badge: {b}', levelReward: 'Level reward:',
    leaderboard: 'Leaderboard', weekly: 'Weekly', monthly: 'Monthly', yourRank: 'Your rank: {n}', fakeNote: 'Rivals are test data. The top 3 get rewards when the period ends.', endPeriodW: 'End week (test)', endPeriodM: 'End month (test)',
    periodEnd: 'Period ended', periodWin: 'You placed {n}! Your rewards:', periodLose: 'You placed {n}. Reach the top 3 to win items.',
    rw1w: '1 Epic item', rw2w: '2 Rare items', rw3w: '1 Rare item', rw1m: '2 Epic items', rw2m: '1 Epic + 1 Rare', rw3m: '1 Epic item',
    adTitle: 'Ad (test)', adNote: 'In the real app a rewarded ad plays here.', dailyGot: 'Your daily reward', tomorrow: 'A new reward unlocks tomorrow.', odds: 'Odds: Common {a}% · Rare {b}% · Epic {c}%',
    newItem: 'New item!', ok: 'OK', close: 'Close',
    settings: 'Settings', graphics: 'Graphics', low: 'Low', medium: 'Medium', high: 'High', auto: 'Auto', blood: 'Blood effect', vibration: 'Vibration', nickname: 'Nickname', save: 'Save',
    legal: 'Legal', support: 'Support', deleteAccount: 'Delete my account', deleteConfirm: 'All your items, level and rankings will be permanently deleted. Are you sure?', deleteYes: 'Yes, delete', deleted: 'Your account was deleted.',
    testTools: 'Test tools', giveAll: 'Give all items', plus5: '+5 levels', resetSave: 'Reset save',
    itemsHelp: 'Items and balance', balanceNote: 'One item per slot. Every strength has a cost. Item damage bonus is capped at +60%. A single hit takes at most 35% of HP. Cars cannot damage each other for the first 20 s. Moving restores +1 HP every 5 s. Wrecking a car or pushing it into the sea gives +60% HP and +10 s.',
    credits: '3D models: Quaternius and Kenney (CC0).',
    pause: 'Pause', resume: 'Resume', leaveMatch: 'Leave match',
    fx: { frontDmg: 'Front damage', lanceDmg: 'Lance damage', reach: 'Reach', top: 'Top speed', knock: 'Knockback', frontArmor: 'Front armor', accel: 'Acceleration', armor: 'Damage reduction', mass: 'Weight', sideDmg: 'Side damage', grip: 'Grip', nitroCap: 'Nitro', zReach: 'Zombie area' },
    stat: { speed: 'Speed', accel: 'Acceleration', tough: 'Toughness', weight: 'Weight', hp: 'HP' },
  },
};
let lang = 'en';
export function setLang(l) { lang = STR[l] ? l : 'en'; document.documentElement.lang = lang; }
export const getLang = () => lang;
export const detectLang = () => ((navigator.language || 'en').toLowerCase().startsWith('tr') ? 'tr' : 'en');
export function T(key, vars) {
  let s = key.split('.').reduce((o, k) => o?.[k], STR[lang]) ?? key.split('.').reduce((o, k) => o?.[k], STR.en) ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, v);
  return s;
}
export const L = o => (o && typeof o === 'object' ? (o[lang] ?? o.en) : o); // { tr, en } nesnesinden seçili dil
export const LEGAL = { terms: 'https://azaleasan.com/gravewheels/terms', privacy: 'https://azaleasan.com/gravewheels/privacy', support: 'https://azaleasan.com/gravewheels/support', deleteAccount: 'https://azaleasan.com/gravewheels/delete-account' };
