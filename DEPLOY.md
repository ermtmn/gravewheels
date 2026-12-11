# Sunucuyu Render'a kurma

Oyun sunucusu `server/` klasöründe. Render, depodaki `render.yaml` dosyasını okuyup her şeyi kendisi ayarlar.

## İlk kurulum (bir kez)
1. https://render.com → **Get Started** → **GitHub ile giriş**.
2. Render GitHub'a erişim isterse `ermtmn/gravewheels` deposuna izin ver.
3. Panelde **New +** → **Blueprint** → depoyu seç → **Connect**.
4. Render `gravewheels-server` servisini gösterir ve **SUPABASE_SECRET_KEY** ister:
   - Supabase → Project Settings → **API Keys** → **Secret keys** → anahtarı oluştur/kopyala (`sb_secret_...`).
   - Bu anahtarı **sadece Render'a** yapıştır; sohbete, koda ya da GitHub'a yazma.
5. **Apply** → birkaç dakika sonra servis "Live" olur.
6. Tarayıcıda `https://<servis-adı>.onrender.com/health` aç → `{"ok":true,...}` görmelisin.
   Servis adı farklı çıktıysa adresi Claude'a ilet (oyundaki sunucu adresi ona göre güncellenir).

## Bilinmesi gerekenler
- Ücretsiz plan 15 dk kimse bağlanmazsa uyur; ilk bağlantı ~1 dk sürer (oyun bu sırada "bağlanılıyor" der, olmazsa botlarla açılır).
- Render `asama-2` dalını izler; bu dala her gönderimde otomatik yeniden kurar.
- Test bitince `EARLY_START` değerini `0` yap ("Hemen başla" düğmesi kapanır).
- Ada değişirse `server/layout.json` yeniden üretilmeli (`tools/` içindeki betik); sunucu ile istemci adası farklıysa konsolda uyarı çıkar.

## Yerelde çalıştırma
```
npm install
npm start            # ws://localhost:2567
node tools/load_test.mjs ws://localhost:2567 3 20   # 3 sanal oyuncu ile test
```
