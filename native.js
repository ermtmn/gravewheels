// Telefon uygulaması köprüsü (Capacitor). Tarayıcıda hiçbir şey yapmaz; oyun sahte reklamla çalışmaya devam eder.
const Cap = window.Capacitor;
export const isNative = !!Cap?.isNativePlatform?.();
export const platform = Cap?.getPlatform?.() || 'web';
const P = n => Cap?.Plugins?.[n];

// Reklam birimleri. TEST_ADS = true iken Google'ın test reklamları gösterilir (geliştirme sırasında gerçek reklama
// tıklamak AdMob hesabını kapattırabilir). Yayından önce gerçek birim kimlikleri girilip false yapılacak.
export const TEST_ADS = true;
// Test araçları (tüm eşyalar, +5 seviye): tarayıcı testinde açık; telefonda yalnızca test reklamı dönemi boyunca
export const DEV_TOOLS = !isNative || TEST_ADS;
const UNITS = {
  test: { android: 'ca-app-pub-3940256099942544/5224354917', ios: 'ca-app-pub-3940256099942544/1712485313' },
  live: { android: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX', ios: 'ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX' },
};
const unit = () => UNITS[TEST_ADS ? 'test' : 'live'][platform];

let adsReady = false, preparing = null, prepared = false;

export async function initNative({ onBack } = {}) {
  if (!isNative) return;
  try { await P('StatusBar')?.hide(); } catch (e) { }
  try { await P('SplashScreen')?.hide(); } catch (e) { }
  // Android geri tuşu: açık paneli kapat / menüye dön (uygulamayı hemen kapatma)
  try { P('App')?.addListener('backButton', () => onBack?.()); } catch (e) { }
  const ad = P('AdMob'); if (!ad) return;
  try {
    await ad.initialize({ initializeForTesting: TEST_ADS });
    // AB/İngiltere için izin formu (GDPR); Türkiye'de gerekmez, Google kendisi karar verir
    const ci = await ad.requestConsentInfo();
    if (ci.isConsentFormAvailable && ci.status === 'REQUIRED') await ad.showConsentForm();
    // iOS: reklam takibi izni (Apple kuralı)
    if (platform === 'ios') { const s = await ad.trackingAuthorizationStatus(); if (s.status === 'notDetermined') await ad.requestTrackingAuthorization(); }
    adsReady = true; prepare();
  } catch (e) { console.warn('reklam başlatılamadı', e); }
}
// Gizlilik seçenekleri (AB kullanıcıları reklam iznini değiştirebilsin — ayarlarda düğme)
export async function privacyOptions() { try { await P('AdMob')?.showPrivacyOptionsForm(); return true; } catch (e) { return false; } }

function prepare() {
  if (!adsReady || prepared || preparing) return preparing;
  preparing = P('AdMob').prepareRewardVideoAd({ adId: unit() }).then(() => { prepared = true; }).catch(e => { console.warn('reklam yüklenemedi', e); }).finally(() => { preparing = null; });
  return preparing;
}
// Ödüllü reklam: izlenip ödül hak edilirse true, yarıda kapatılırsa false, reklam yoksa null döner
export async function showRewarded() {
  if (!isNative) return null;
  const ad = P('AdMob'); if (!ad || !adsReady) return null;
  if (!prepared) { await prepare(); if (!prepared) return null; }
  prepared = false;
  return new Promise(res => {
    let rewarded = false, done = false; const subs = [];
    const finish = v => { if (done) return; done = true; subs.forEach(s => s.then(h => h.remove())); res(v); setTimeout(prepare, 500); };
    subs.push(ad.addListener('onRewardedVideoAdReward', () => { rewarded = true; }));
    subs.push(ad.addListener('onRewardedVideoAdDismissed', () => setTimeout(() => finish(rewarded), 300)));
    subs.push(ad.addListener('onRewardedVideoAdFailedToShow', () => finish(null)));
    ad.showRewardVideoAd().then(() => { rewarded = true; }).catch(() => finish(null));
  });
}
export function vibrate(ms) {
  if (isNative && P('Haptics')) { P('Haptics').impact({ style: ms > 25 ? 'HEAVY' : 'LIGHT' }).catch(() => { }); return; }
  navigator.vibrate?.(ms);
}
