# Görev: Oda bilgisi › Medya ve dosyalar (Figma 10 · 42:502) — AŞAMA C

Önce `docs/HARITA.md` oku, sonra YALNIZCA şu dosyaları aç:
Rust: `src-tauri/src/matrix/medya.rs` (`esle`, `kaydet`), `src-tauri/src/matrix/eylemler.rs` (komut biçimi: `sabit_mesajlar`),
`src-tauri/src/tipler.rs` (`MedyaBilgisi`), `src-tauri/src/matrix/mod.rs`, `src-tauri/src/lib.rs` (`generate_handler!`).
Arayüz: `src/lib/ekranlar/OdaBilgisi.svelte`, `src/lib/ekranlar/SabitMesajlar.svelte` (katman düzeni örneği), `src/lib/medya/Goruntuleyici.svelte`,
`src/lib/medya/MedyaIcerik.svelte` (dosya satırı, `boyutYaz`), `src/lib/medya/url.ts`, `src/lib/api/komutlar.ts`, `src/lib/api/tipler.ts`,
`src/lib/i18n/tr-odabilgi.ts` + `en-odabilgi.ts`, `src/vitrin/kur.ts`.
YENİ: `src-tauri/src/matrix/galeri.rs`, `src/lib/ekranlar/MedyaDosyalar.svelte`.

Kurallar: yeni crate/npm paketi YOK; yorumlar önce İngilizce sonra Türkçe ve "neden"i anlatır; Svelte 5 rune'ları; metinler `t()`;
renkler CSS değişkeni; dokunma ≥44px; gradyan/blur/boşta animasyon YOK. Kabuk komutu çalıştıramazsın; derlemeyi ben yaparım.

## 1. Rust — `matrix/galeri.rs`
Komut `oda_galerisi(oda_id, tur: String /* "medya" | "dosya" | "baglanti" */, sonraki: Option<String>) -> GaleriSayfasi`.
- Geçmişi `room.messages(MessagesOptions::backward()` + `.from(sonraki)`) ile geriye doğru sayfala (istek başına 100 olay). SDK şifreli olayları
  çözer; çözülemeyenleri atla. Silinmiş (redacted) olayları atla. Yalnızca `m.room.message`.
- Tür eşleme: "medya" = Image + Video (`medya::esle` ile `MedyaBilgisi` üret, böylece `kaynakId`/`kucukId` görüntüleyicide çalışır);
  "dosya" = File + Audio (yine `esle`); "baglanti" = Text/Notice gövdesindeki `http://` / `https://` adresleri (basit tarama; sondaki `.,;:!?)` atılır;
  bir mesajda birden çok adres varsa her biri ayrı öğe).
- Bir çağrıda en çok 5 istek yap ya da en az 60 eşleşen öğe topla, hangisi önce gelirse. Geçmiş bittiyse `sonraki: None`.
- Tipler (tipler.rs, camelCase):
```
GaleriOgesi { olayId: String, zaman: u64 /* ms */, gonderenAd: String, medya: Option<MedyaBilgisi>, baglanti: Option<String>, metin: Option<String> /* bağlantının geçtiği mesajın ilk 120 karakteri */ }
GaleriSayfasi { ogeler: Vec<GaleriOgesi>, sonraki: Option<String> }
```
- Gönderen adı: odanın üye görünen adı, yoksa kullanıcı kimliği. Komutu `generate_handler!`'a ekle, modülü bildir.

## 2. Arayüz — `MedyaDosyalar.svelte` (SabitMesajlar ile aynı katman düzeni; başlık "Medya ve dosyalar")
- Üstte üç sekmeli bölmeli denetim (Figma 42:524; 45px yükseklik, `--yuzey-2` kapsül, seçili sekme `--yuzey-3`): **Medya**, **Dosyalar**, **Bağlantılar**.
  Sekme adının yanındaki sayı YALNIZCA o sekmenin geçmişi tamamen yüklendiyse (`sonraki === null`) gösterilir; yoksa sayı yok.
  Seçili sekme `role="tab"` / `aria-selected`; sekme değişince o sekme ilk kez açılıyorsa yüklenir, sonra bellekte kalır.
- Öğeler aya göre gruplanır: ay başlığı ("Kasım", geçen yıldan ise "Kasım 2025"), 13px `--yazi-2`.
- **Medya**: 3 sütunlu kare ızgara, 4px boşluk, köşeler 4px (kenardaki öğeler dahil sade kare), `kucukId` varsa onu, yoksa `kaynakId`'yi
  `medyaUrl` ile `object-fit: cover` göster; yüklenmezse `--yuzey-2` zemin + `galeri` ikonu. Videoda sol altta süre çipi ("0:42",
  zemin `color-mix(in srgb, var(--zemin) 70%, transparent)`, 11px). Dokununca `Goruntuleyici` açılır: Goruntuleyici'ye isteğe bağlı
  `liste?: ZamanOgesi[]` prop'u ekle (verilmezse bugünkü davranış: açık odanın zamanı); galeri öğelerini görüntüleyicinin kullandığı alanlarla
  `ZamanOgesi` biçimine çeviren küçük bir yardımcı yaz.
- **Dosyalar**: 64px satır: `dosya` ikonu kutusu (40px, `--yuzey-2`), dosya adı (tek satır, üç nokta), altında "boyut · gönderen · tarih".
  Dokununca dosya indirilir/açılır — MedyaIcerik'teki dosya satırının yaptığının aynısı (kodu kopyalama; mümkünse aynı fonksiyonu çağır).
- **Bağlantılar**: 64px satır: `baglanti` ikonu kutusu, alan adı (kalın, tek satır), altında tam adres (tek satır, `--yazi-2`) ve gönderen.
  Dokununca bağlantı sistem tarayıcısında açılır (projede dış bağlantıyı nasıl açıyorsa öyle).
- Listenin sonuna gelince (IntersectionObserver, son öğeden 600px önce) `sonraki` varsa bir sonraki sayfa yüklenir; yüklenirken altta küçük `.yuklenme`.
- İlk yükleme: 400 ms sonra `.parilti` iskelet (medyada 9 kare, listede 4 satır). Boş: `BosDurum` ("Bu sohbette henüz medya yok" vb., sekmeye göre).
  Hata: `BosDurum` + "Yeniden dene".
- Masaüstünde ızgara 4 sütun (genişlik > 600px).

## 3. OdaBilgisi.svelte
"Sabit mesajlar" ile "Bildirimler" arasına **Medya ve dosyalar** satırı: ikon `galeri`, değer yok (sayı bilinmiyor). Dokununca
`{#if medyaAcik}<MedyaDosyalar .../>{/if}`.

## 4. Vitrin
`kur.ts`: `oda_galerisi` — "medya" için `src/vitrin/medya/m/` altındaki resimleri (uzun.png, genis.png, onaltion.png, kucuk.png, cizim.svg) ve
en az bir video öğesi (süre 42000 ms) iki farklı aya dağıtarak 12+ öğe, ilk çağrıda `sonraki: "2"`, ikinci çağrıda kalanlar + `sonraki: null`;
"dosya" 3 öğe (pdf, zip, mp3), "baglanti" 2 öğe (github.com, matrix.org), ikisi de `sonraki: null`.

## Bitti sayılması için
`cargo check` ve `npx svelte-check --threshold warning` temiz (ben çalıştıracağım). 375px'te yatay taşma yok.
