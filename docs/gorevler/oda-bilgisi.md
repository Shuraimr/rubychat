# Görev: Oda bilgisi yeniden düzeni (Figma 10 · 35:3192, ekran 4 ve 7) — AŞAMA A (yalnızca arayüz)

Önce `docs/HARITA.md` oku, sonra YALNIZCA şu dosyaları aç:
`src/lib/ekranlar/OdaBilgisi.svelte`, `src/lib/ekranlar/OdaAyarlari.svelte` (avatar kırpma/yükleme ve ad kaydetme akışını
oradan örnek al, o dosyayı DEĞİŞTİRME), `src/lib/bilesenler/SabitCubugu.svelte` (mesaja gitme: `mesajaGit`),
`src/lib/api/komutlar.ts`, `src/lib/api/tipler.ts`, `src/lib/i18n/tr.ts`, `src/lib/i18n/en.ts`, `src/vitrin/kur.ts`.
Oda.svelte'ye yalnızca 3. maddedeki bağlantı için dokun.

Kurallar: Svelte 5 rune'ları, yeni paket YOK, yorumlar önce İngilizce sonra Türkçe ve "neden"i anlatır, metinler `t()` ile
(yeni anahtarlar yeni dosya çiftinde: `src/lib/i18n/tr-odabilgi.ts` + `en-odabilgi.ts`, tr.ts/en.ts içinde yayılır), renkler yalnızca
CSS değişkeni, dokunma hedefi ≥44px, gradyan/blur/boşta animasyon YOK. Kabuk komutu çalıştıramazsın; derleme/denemeyi ben yaparım.

## 1. OdaBilgisi.svelte — kimlik alanı (yukarıdan aşağı)
- **Avatar 96px** ve sağ alt köşesine binen **resmi değiştir düğmesi**: 44px dokunma alanı, görünen 36px daire, zemin `--yuzey-2`,
  çevresinde 3px `--zemin` halkası, içinde `kamera` ikonu 18px. Yalnızca odanın avatarını değiştirme izni varsa görünür
  (izin ve mevcut değerler: `odaAyarlari(odaId)` sonucu `avatarDegistirebilir`, `adDegistirebilir`, `konu`, `ad` — dosya zaten
  `konu` için bir kez çağırıyor; aynı çağrının sonucunu sakla). Dokununca gizli `<input type=file accept="image/*">` açılır, sonra
  OdaAyarlari'ndaki gibi `KareKirp` → `dosyaYukle` → `odaAvatarAyarla`; başarıda `bildirim.goster(t("profil.avatarKaydedildi"))`.
- **Ad**: `<h2>` bir düğmenin içinde, yanında `kalem` ikonu 18px `--yazi-2` (yalnızca `adDegistirebilir`). Dokununca aynı yerde aynı
  boyutta bir `<input>` olur (ortalı, odaklı, metin seçili); Enter/odak kaybı = `odaAyarlariniYaz(odaId, { ad })` ile kaydet,
  Escape = vazgeç; boş ad kaydedilmez. Kaydederken düğme kilitli. İzin yoksa ad düz metin.
- **Açıklama (konu)**: adın hemen altında (zaten var, `.konu`), değiştirme.
- Şifreleme çipi olduğu gibi kalır.

## 2. Hızlı eylemler (`.eylemler`, eşit genişlikte kartlar)
- Grup: **Sohbette ara** (`ara` prop, zaten var), **Davet et** (`kisiEkle` ikonu; `uyelerAc()` çağırır — üyeler ekranında davet formu var),
  **Bağlantı** (`baglanti` ikonu; `https://matrix.to/#/<oda takma adı varsa o, yoksa odaId>` panoya, `bildirim.kopyalandi`).
- DM: Sohbette ara + **Kişi** (zaten var). Sessize al YOK, Ara (telefon) YOK.
- "Oda adresini kopyala" satırı KALKAR (Bağlantı aynı işi yapıyor; arayüz kendini tekrar etmez).

## 3. Satırlar (`.ay-kart`, mevcut `ay-satir` biçimi, sağda değer metni `--yazi-2`)
Sırayla: **Kişiler** (`kisi`, değer = üye sayısı, `uyelerAc`), **Katılma istekleri** (yalnızca >0 iken, mevcut satır),
**Sabit mesajlar** (`sabitle`, değer = `zaman.sabitler.length`, 0 ise satır görünmez; dokununca 4. maddedeki ekran),
**Görünüm** (`palet`, `gorunumAc`), **Oda ayarları** (`disli`, `gezinme.odaAyarAc({ odaId })`). Ayrı kartta **Odadan ayrıl** (değişmez).
(Medya ve dosyalar ile Bildirimler satırları sonraki aşamalarda eklenecek; şimdi EKLEME.)

## 4. Yeni ekran `src/lib/ekranlar/SabitMesajlar.svelte`
OdaBilgisi ile aynı katman düzeni (`Baslik` + `kayGir/kayCik` + `gezinme.katmanAc` + `geriKaydir`), başlık "Sabit mesajlar".
Üstte tek satır açıklama (`--yazi-2`, 13px): "Bir mesaja dokun: sohbette o mesaja gider." Liste `sabitMesajlar(odaId)`'den:
her öğe 16px yarıçaplı `--yuzey-2` kart: üst satırda `sabitle` ikonu 16px + gönderen adı (`--vurgu`, 600), altta metin (15px,
en çok 3 satır, `metin` null ise `t("sabit.mesaj")`). Dokununca: bu ekranı ve oda bilgisini kapat, `mesajaGit(odaId, olayId)`.
Yüklenirken 400 ms sonra `.parilti` iskelet kartları; boşsa `BosDurum`. OdaBilgisi bunu kendi içinde `{#if sabitAcik}` ile açar.

## 5. Vitrin
`src/vitrin/kur.ts`: `oda_ayarlari` cevabında `avatarDegistirebilir: true, adDegistirebilir: true` olduğundan emin ol;
`sabit_mesajlar` cevabı en az 2 öğe dönsün; `oda_ayarlarini_yaz` ve `oda_avatar_ayarla` hata vermesin.

## 6. Ekran klavyesi (kullanıcı şartı: hiçbir şey ekrandan taşmaz)
Telefonda ad düzenlenirken ekran klavyesi açılır. `src/lib/klavye.ts` uygulamayı görünen alan kadar yüksek tutar; bunu bozma:
- OdaBilgisi ve SabitMesajlar gövdesi kendi içinde kayar (`min-height:0; overflow-y:auto`), sabit `100vh` YOK (gerekirse `100%`/`dvh`).
- Ad `<input>`'u odaklanınca `scrollIntoView({ block: "center" })` ile görünür kalır (klavye açıldıktan sonra, `requestAnimationFrame`
  ya da visualViewport `resize` sonrası); `enterkeyhint="done"`, `autocapitalize="sentences"`, `maxlength` 255.
- Klavye açıkken yatay taşma ya da başlığın ekran dışına itilmesi olmaz; input genişliği `min(100%, 20rem)`.

## Bitti sayılması için
`npx svelte-check --threshold warning` 0 hata 0 uyarı (ben çalıştıracağım). Telefonda 375px'te yatay taşma yok.
