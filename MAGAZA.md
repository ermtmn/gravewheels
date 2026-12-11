# Gravewheels – Mağazaya çıkış rehberi

Uygulama kimliği: **com.azaleasan.gravewheels** · Sürüm: **1.0.0** · Yön: yalnızca **yatay** ekran

```
index.html, *.js      Oyun (tarayıcı sürümüyle aynı dosyalar)
native.js             Telefon köprüsü: ödüllü reklam, geri tuşu, titreşim
tools/build_www.mjs   Uygulama paketini (www/) hazırlar — kütüphaneler internetten değil pakettten yüklenir
android/  ios/        Capacitor ile üretilmiş yerel projeler
resources/            Uygulama ikonu ve açılış ekranı kaynakları
codemagic.yaml        Bulutta derleme (Android AAB + iOS TestFlight)
supabase/             Veritabanı şeması
server/               Online oyun sunucusu (Render, bkz. DEPLOY.md)
```

Sıra önemli değil ama önerilen sıra aşağıda. Uzun Eşek / Seksek'te yaptıklarının çoğu aynen tekrar ediyor.

---

## 1. Supabase: bildirim tablosu (2 dk)
SQL Editor → New query → `supabase/reports.sql` dosyasının içeriğini yapıştır → **Run**.
Oyuncuların "Bildir" ile gönderdiği şikâyetler **Table Editor → reports** tablosunda görünür. Uygunsuz adı olan oyuncuyu silmek için **Authentication → Users** içinden `target` kimliğindeki kullanıcıyı sil (profil, kayıt ve puanları da silinir). Bildirimlere 24 saat içinde bakmayı taahhüt ediyoruz (kullanım koşulları).

## 2. Oyun sunucusu (Render) — `DEPLOY.md`
Sunucu kurulmadan da uygulama çalışır (botlarla). Mağaza incelemesinden **önce** kurulu olmalı, yoksa inceleyen kişi online modu göremez.

## 3. AdMob (15 dk)
1. https://admob.google.com → Google hesabınla gir → **Uygulamalar → Uygulama ekle**.
2. Platform **Android**, "Uygulama mağazada mı?" → **Hayır** → ad: `Gravewheels`. Aynısını **iOS** için tekrarla.
3. Her uygulamada **Reklam birimleri → Reklam birimi ekle → Ödüllü** → ad: `rewarded_main`.
4. Bana şu dört değeri gönder (gizli değiller):
   - Android uygulama kimliği (`ca-app-pub-...~...`) ve ödüllü birim kimliği (`ca-app-pub-.../...`)
   - iOS uygulama kimliği ve ödüllü birim kimliği
   Ben bunları `android/.../strings.xml`, `ios/App/App/Info.plist` ve `native.js` içine yazıp test reklamlarını kapatacağım.
5. **Gizlilik ve mesajlaşma → GDPR → Mesaj oluştur**: iki uygulamayı seç, dil Türkçe+İngilizce, gizlilik politikası adresi: `https://azaleasan.com/gravewheels/privacy/` → **Yayınla**. (AB oyuncularına izin formu bundan gösterilir.)
6. **app-ads.txt**: AdMob'un verdiği satırı azaleasan.com'un köküne `app-ads.txt` olarak koymamı iste.

> Geliştirme sırasında gerçek reklama kendi telefonundan **tıklama** — AdMob hesabı kapatılabilir. Test reklamları "Test Ad" yazar, onlar serbest.

## 4. Codemagic (Android)
1. Codemagic → **Add application** → GitHub → `ermtmn/gravewheels` → proje türü: **codemagic.yaml**.
2. **Team settings → Code signing identities → Android keystores → Generate keystore**, referans adı tam olarak: `gravewheels_keystore`. Şifreleri bir yere not et (kaybolursa Google Play'e güncelleme yüklenemez — Play App Signing açık olduğu için Google kurtarabilir, yine de sakla).
3. Uygulamada dal olarak `main` seç → **Start new build → android-release**.
4. Çıkan `.aab` dosyasını indir.

## 5. Google Play Console
1. **Uygulama oluştur**: ad `Gravewheels`, varsayılan dil Türkçe (ya da İngilizce), **Oyun**, **Ücretsiz**.
2. **Test → Dahili test → Yeni sürüm** → `.aab`'yi yükle → kaydet. (İlk yükleme elle; sonra Codemagic otomatik yükleyebilir.)
3. **Uygulama içeriği** bölümleri (cevaplar aşağıda, bölüm 8):
   - Gizlilik politikası: `https://azaleasan.com/gravewheels/privacy/`
   - Reklamlar: **Evet, reklam içerir**
   - Uygulama erişimi: **Tüm işlevler özel erişim gerektirmez**
   - İçerik derecelendirmesi: anketi doldur (bölüm 8)
   - Hedef kitle: **13–15, 16–17, 18+** (13 altını seçme)
   - Veri güvenliği: bölüm 8
   - Hesap silme: uygulama içi **Ayarlar → Hesabımı sil**; web adresi `https://azaleasan.com/support/#delete`
4. **Mağaza girişi**: metinler `store/` klasöründe; ikon `resources/icon-only.png` (512×512'ye küçültülmüş hali `store/icon-512.png`), öne çıkan görsel `store/feature-1024x500.png`. Ekran görüntülerini telefondan alacağız (en az 2, yatay).
5. Yeni kişisel geliştirici hesaplarında üretime çıkmadan önce **kapalı test: 12 test kullanıcısı × 14 gün** şartı var (Seksek'te yaşadığın süreç).

## 6. App Store (iOS)
1. https://appstoreconnect.apple.com → **Uygulamalar → + → Yeni Uygulama**: platform iOS, ad `Gravewheels` (alınmışsa `Gravewheels: Zombie Crash`), dil Türkçe ya da İngilizce, Bundle ID: **com.azaleasan.gravewheels** (listede yoksa önce developer.apple.com → Identifiers → + ile oluştur), SKU: `gravewheels`.
2. Codemagic'te **Start new build → ios-release**. Derleme TestFlight'a kendiliğinden yüklenir (Uzun Eşek'teki `codemagic` API anahtarı kullanılır).
3. **TestFlight**'ta kendini iç test kullanıcısı yap → telefondan TestFlight uygulamasıyla dene.
4. **App Privacy** (Uygulama Gizliliği): bölüm 8'deki tabloyu gir.
5. **Yaş derecelendirmesi**: bölüm 8.
6. Sürüm sayfası: metinler `store/`, ekran görüntüleri (iPhone 6,9" ve iPad 13" — yatay). Destek adresi `https://azaleasan.com/support/`, gizlilik `https://azaleasan.com/gravewheels/privacy/`.
7. **İnceleme notu** (App Review Information → Notes) — bunu aynen yapıştır:
   > Gravewheels is an online car-combat game. Tap PLAY to join a quick match; empty seats are filled with bots after 30 seconds, so a single reviewer can play a full match. No login is required (anonymous account). Player names are filtered; players can be reported and blocked by tapping their name on the match results screen; blocked players are listed in Settings → Blocked players. Account deletion: Settings → Delete account. Rewarded ads are optional and only shown when the player taps a "watch ad" button.

## 7. Yayından önce kontrol listesi
- [ ] `native.js` içinde `TEST_ADS = false` ve gerçek reklam birimleri (bölüm 3) — ben yapacağım
- [ ] `render.yaml` içinde `EARLY_START` = `0` ("Hemen başla" test düğmesi kapanır)
- [ ] Ayarlardaki "Test araçları" bölümü yayında gizlenmeli — ben yapacağım
- [ ] Sunucu (Render) ayakta, `/health` çalışıyor
- [ ] azaleasan.com'daki Gravewheels sayfaları yayında (GitHub'daki birleştirme isteği #5)
- [ ] Haftalık/aylık sıralama ödüllerinin otomatik dağıtımı (şu an uygulamada "dönemi bitir" test düğmesiyle) — Supabase zamanlanmış görev olarak eklenecek

## 8. Form cevapları

### Veri güvenliği (Google) / App Privacy (Apple)
| Veri | Toplanıyor mu | Neden | Kimlikle bağlantılı | İzleme |
|---|---|---|---|---|
| Kullanıcı kimliği (anonim oyuncu ID) | Evet | Uygulama işlevi | Evet | Hayır |
| Takma ad (Diğer kullanıcı içeriği) | Evet | Uygulama işlevi | Evet | Hayır |
| Oyun içeriği / ilerleme (Diğer kullanıcı içeriği) | Evet | Uygulama işlevi | Evet | Hayır |
| Cihaz veya diğer kimlikler (reklam kimliği) | Evet (AdMob) | Reklam, analiz | Hayır | **Evet** (yalnızca iOS'ta izin verilirse) |
| Ürün etkileşimi (reklam etkileşimi) | Evet (AdMob) | Reklam | Hayır | Evet |
| Kaba konum (IP'den) | Evet (AdMob) | Reklam | Hayır | Evet |
| Çökme kayıtları, tanılama | Hayır | — | — | — |

- Veriler aktarım sırasında şifreleniyor mu: **Evet**
- Kullanıcı verilerinin silinmesini isteyebilir mi: **Evet** (uygulama içi + web)
- Google için: "Veriler üçüncü taraflarla paylaşılıyor mu" → **Evet: Cihaz kimlikleri, reklam amacıyla (Google AdMob)**

### İçerik derecelendirmesi (IARC / Apple)
- Şiddet: **Evet — gerçekçi olmayan / çizgi film tarzı şiddet** (araçlar çarpışıyor, zombiler eziliyor; kan efekti var, ayarlardan yeşile çevrilebiliyor). İnsanlara karşı şiddet: **Hayır** (zombiler ve araçlar).
- Korku: **Hafif** (zombiler).
- Kullanıcılar arası etkileşim: **Evet** (online oyun, oyuncu adları görünür; sohbet yok).
- Kumar, cinsellik, uyuşturucu, küfür: **Hayır**.
- Uygulama içi satın alma: **Hayır**. Ödüllü reklam: **Evet**. "Loot box / rastgele ödül": **Evet** — sandıktan rastgele eşya çıkıyor ama parayla satın alınamıyor; olasılıklar oyunda gösteriliyor.
- Beklenen sonuç: Google **PEGI 12 / USK 12**, Apple **12+**.
