# Görev H — Seçmeli üstveri gizliliği + akıllı foto/video sıkıştırma (2026-12-12)

Önce `docs/HARITA.md` ve `docs/gorevler/2026-12-12-ortak.md` oku. Ortak kurallar geçerli. Aynı anda G (Keşfet) çalışıyor olabilir:
`OdaKesfet.svelte`, `src/lib/bilesenler/kesfet/*`, `tr.ts`, `en.ts`, `kur.ts` dosyalarına dokunma.

## Kullanıcının istekleri ve kararları

1. "Matrix çok fazla üstveri paylaşıyor." → İsteğe bağlı gizlilik: **kullanıcı neyi göndermek istemediğini tek tek seçer.**
2. "Fotoğraf ve videoyu atarken çok akıllıca sıkıştırıp sunucunun dosya sınırına takılmayayım." → **Sınıra sığdır**: dosya
   parçalama YOK; her Matrix istemcisinin açabileceği tek dosya gönderilir.
3. Video kodlayıcı: **yerel**. Android'de `androidx.media3:media3-transformer` (Apache-2.0, donanım kodlayıcı), Linux'ta GStreamer
   (`gstreamer` / `gstreamer-app` / `gstreamer-pbutils` crate'leri, MIT/Apache). Kullanıcı bu bağımlılıkları onayladı; başka yeni paket ekleme.

## A. Gizlilik ayarları (her biri ayrı anahtar)

Yeni ekran `src/lib/ekranlar/GizlilikAyarlari.svelte` ("Gizlilik"); ayarlar listesinde Güvenlik'in yanına tek satır olarak eklenir
(ayar listesinin olduğu dosyaya yalnız o satırı ekle). Her anahtarın altında ne sakladığını ve **neyi saklayamadığını** dürüstçe
anlatan bir satır olsun. Sayfanın sonunda kısa, sade bir not: sunucu kimin hangi odaya ne zaman ve hangi boyutta dosya gönderdiğini
protokol gereği görür; uçtan uca şifreli odalarda içerik ve dosya bilgileri şifrelidir. Pazarlama dili yok.

| Anahtar | Varsayılan | Etki |
|---|---|---|
| Dosya üstverisini sil | Açık | Foto: EXIF/XMP/IPTC (konum, cihaz, tarih) silinir. Yeniden kodlanmayan "orijinal" JPEG/PNG/WebP'de de kayıpsız silinir (JPEG APP1/APP13 segmentleri, PNG tEXt/iTXt/zTXt/eXIf, WebP EXIF/XMP chunk'ları); yönlendirme pikseline uygulanır ki foto yan dönmesin. Video: konum, cihaz modeli, oluşturma tarihi, kodlayıcı etiketleri yazılmaz (yeniden kodlamada ve "orijinal" videoda yeniden paketleme/remux ile). Çözülemeyen türlerde (HEIC vb.) kullanıcıya "üstveri silinemedi" bilgisi ve yine de gönder / vazgeç seçeneği. |
| Dosya adını gizle | Açık | `IMG_20261212_143355.jpg` yerine `foto.jpg` / `video.mp4` / belge için yalnız uzantı korunarak `dosya.pdf`. |
| Gizli okundu bilgisi | Kapalı | Okundu `m.read.private` ile gönderilir: sunucu bilir, diğer üyeler görmez. Açıkken başkalarının okundu bilgisini görmeye devam edilir. |
| Yazıyor bildirimi gönderme | Kapalı | Yazarken typing olayı gönderilmez (başkalarınınki yine görünür). |
| Çevrimiçi durumunu gizle | Kapalı | Presence `offline` olarak ayarlanır / gönderilmez; son görülme paylaşılmaz. |

Ayarlar mevcut ayar deposuna (`ayarlar.svelte.ts` / tercihler) eklenir, Rust'a gerekenler komutla iletilir. Okundu, yazıyor ve presence
gönderen Rust kodunu bul (`zaman.rs`, `esitleme.rs` vb.) ve ayara bağla.

## B. Akıllı sıkıştırma

Ortak kural: gönderilecek dosya **sunucunun yükleme sınırının %95'ine** sığmalı (`client.load_or_fetch_max_upload_size()`,
`kuyruk.rs::boyut_denetle` zaten okuyor; sınırı ön yüze de veren bir komut ekle, önbellekli). Sınır bilinmiyorsa 100 MB varsay.

**Foto** (`src/lib/medya/isleme.ts`): mevcut canvas yolu kalır. Ek: sonuç sınırı aşarsa kaliteyi (0.82 → 0.7 → 0.6) sonra uzun kenarı
(×0.85 adımlarla) düşürerek sığdır. Çıktı türü: şeffaflık yoksa JPEG, varsa WebP (AVIF kullanma: istemci desteği dengesiz).
Gönderme sayfasında kalite seçiminin yanında tahmini boyut zaten var; sınır aşılacaksa "sunucu sınırı X MB, sığdırılacak" ipucu.

**Video** (yeni): gönderme akışında video için kalite seçimi: Standart (varsayılan) / Yüksek / Orijinal.
- Hedef bit hızı = min(kaliteye göre tavan, sınıra göre bütçe). Bütçe = (sınır × 0.95 × 8 / süre) − ses bit hızı. Tavanlar:
  Standart ~720p 2.5 Mbps, Yüksek ~1080p 6 Mbps. Bütçe düşükse çözünürlüğü merdivenle indir (1080 → 720 → 540 → 360) ki
  piksel başına bit makul kalsın; kare hızı en çok 30 (Yüksek'te kaynak 60 ise 60 kalabilir). Ses AAC ~96 kbps (mono kaynakta 64).
- Kaynak zaten hedefin altındaysa ve üstveri silme kapalıysa yeniden kodlama, olduğu gibi gönder. Üstveri silme açıksa yalnız
  remux (kodlamadan yeniden paketle) yeter.
- "Orijinal" seçildi ve sınırı aşıyorsa: gönderme düğmesi yerine açıklama + "Sığdır" önerisi.
- Çıktı: MP4 (H.264 + AAC), `+faststart` (moov başta) ki karşı taraf indirirken oynatabilsin. Küçük resim (poster) ve `info`
  (w, h, duration, size, mimetype) doğru doldurulur.
- **Android**: `src-tauri/gen/android/app/src/main/java/dev/rubyyard/rubychat/VideoSikistirici.kt` + `build.gradle(.kts)`'e
  media3-transformer (ve gerekli media3 modülleri, aynı sürüm). JNI üzerinden Rust çağırır (bkz. `android_jni.rs` ve
  `Bildirimci.kt` deseni). İlerleme yüzdesi ve iptal desteklenir. Metadata: Transformer'ın konum/tarih yazmasını engelle.
- **Linux**: yeni `src-tauri/src/video_sikistir.rs` (cfg linux). GStreamer boru hattı: decodebin → videoconvert/videoscale/
  videorate → kodlayıcı → mp4mux(faststart=true); kodlayıcıyı çalışma anında seç: `vah264enc` / `vaapih264enc` → `x264enc` →
  `openh264enc`; hiçbiri yoksa sıkıştırma yapılamadığını bildir ve dosya sınıra sığıyorsa olduğu gibi gönder, sığmıyorsa açık
  hata. Etiketleri (`GstTagSetter`) boş yaz. Flatpak'ta GNOME çalışma zamanında x264 yoktur: `flatpak/` manifestine openh264
  uzantısını ya da uygun eklentiyi eklemek gerekiyorsa raporda belirt, manifesti kendin değiştirme. Geliştirme ortamı için
  `flake.nix`'e gstreamer dev paketlerini (gst_all_1.gstreamer, gst-plugins-base/good/bad/ugly, gst-libav) ekle.
- Ön yüz: sıkıştırma sırasında gönderilen balonda mevcut `IlerlemeHalkasi` (yüzde + iptal) kullanılır; "Sıkıştırılıyor" ve
  "Yükleniyor" aşamaları ayırt edilir. Kuyruk mantığı `kuyruk.rs`'te.

## Kurallar

- Yorumlar önce İngilizce sonra Türkçe, "neden"i anlatır. Arayüz metinleri `tr-gizlilik.ts` / `en-gizlilik.ts` (yeni, Claude yayar).
- ≥44px, nötr simgeler (vurgu yalnız seçili/etkin), taşma/çakışma yok, boşta animasyon yok.
- Sıkıştırma ve üstveri silme ağ'a hiçbir şey sızdırmaz; geçici dosyalar iş bitince silinir.

## Doğrulama

`npx svelte-check --threshold warning`, `cd src-tauri && nix develop .. -c cargo check -j 2` (çalıştıramazsan raporda yaz).
Vitrinde Gizlilik ekranı 375 / 1440.

## Rapor

Kısa Türkçe: eklenen bağımlılıklar (tam sürümleriyle), değişen dosyalar, Flatpak için gerekenler, doğrulayamadıkların,
Claude'un yapacağı bağlamalar.
