# Görev: Oda başına bildirim modu (Figma 10 · 42:585) — AŞAMA B

Önce `docs/HARITA.md` oku, sonra YALNIZCA şu dosyaları aç:
Rust: `src-tauri/src/matrix/eylemler.rs` (komut biçimi örneği: `sabit_mesajlar`), `src-tauri/src/matrix/mod.rs`, `src-tauri/src/tipler.rs`,
`src-tauri/src/lib.rs` (`generate_handler!` listesi), `src-tauri/src/matrix/esitleme.rs` (giriş sonrası arka plan görevleri `gorevler.push(tokio::spawn…)`),
`src-tauri/src/matrix/hesaplar.rs` (app_data_dir'e JSON yazma örneği).
Arayüz: `src/lib/ekranlar/OdaBilgisi.svelte`, `src/lib/bilesenler/AltSayfa.svelte` (alt sayfa kalıbı), `src/lib/api/komutlar.ts`,
`src/lib/api/tipler.ts`, `src/lib/i18n/tr-odabilgi.ts` + `en-odabilgi.ts`, `src/vitrin/kur.ts`.
YENİ dosyalar: `src-tauri/src/matrix/bildirim_modu.rs`, `src/lib/bilesenler/BildirimSayfasi.svelte`.

Kurallar: yeni crate/npm paketi YOK; yorumlar önce İngilizce sonra Türkçe ve "neden"i anlatır; Svelte 5 rune'ları; metinler `t()`;
renkler CSS değişkeni; dokunma ≥44px; gradyan/blur/boşta animasyon YOK. Kabuk komutu çalıştıramazsın; derleme/denemeyi ben yaparım.

## 1. Rust — `matrix/bildirim_modu.rs`
matrix-sdk 0.19 `client.notification_settings().await` kullan (`RoomNotificationMode::{AllMessages, MentionsAndKeywordsOnly, Mute}`,
`get_user_defined_room_notification_mode`, `get_default_room_notification_mode(is_encrypted, is_one_to_one)`,
`set_room_notification_mode`, `delete_user_defined_room_rules`). Bu kurallar sunucudaki push kurallarıdır: Element vb. ile aynı ayar.

Tip (tipler.rs, `serde(rename_all = "camelCase")`, ts tarafında aynı adlarla):
```
OdaBildirimModu { mod: String /* "tum" | "bahsetme" | "sessiz" */, varsayilan: bool /* kullanıcı ayarı yok, oda varsayılanı */,
                  sessizBitis: Option<i64> /* ms, süreli sessizde bitiş; "ben açana dek" ise None */ }
```
Komutlar:
- `oda_bildirim_modu(oda_id) -> OdaBildirimModu`: kullanıcı tanımlı mod yoksa varsayılan modu döndür, `varsayilan: true`.
- `oda_bildirim_modu_yaz(oda_id, mod: String, sure_dk: Option<u32>) -> OdaBildirimModu`:
  - "tum" / "bahsetme" → `set_room_notification_mode`; süreli sessiz kaydı varsa sil.
  - "sessiz" → `Mute`. `sure_dk` verilirse (60, 480, 1440) sessize almadan ÖNCEKİ kullanıcı tanımlı modu (yoksa `null`) ve bitiş zamanını
    `app_data_dir/sessiz_sureler.json` dosyasına yaz: `{ "<oda_id>": { "bitis": ms, "onceki": "tum"|"bahsetme"|null } }`.
    `sure_dk` yoksa (ben açana dek) o odanın kaydını sil.
- Süre dolunca geri alma: `pub fn sureleri_izle(app, client)` — esitleme.rs'de giriş sonrası `gorevler.push(tokio::spawn(...))` ile başlar,
  hemen bir kez ve sonra 60 sn'de bir dosyayı okur; süresi dolanlarda `onceki` varsa onu kurar, `null` ise `delete_user_defined_room_rules`;
  kaydı siler. Hata olursa `warn!` ile yaz, kaydı silme (bir sonraki turda yeniden dener). Dosya okunamazsa boş say.
  Neden yerel: Matrix'te süreli sessiz yok; Element de bunu istemcide tutar. Not: uygulama kapalıyken süre dolarsa açılışta geri alınır.
- İki komutu `generate_handler!`'a ekle; `mod.rs`'de modülü bildir.

## 2. Arayüz — `BildirimSayfasi.svelte` (AltSayfa kalıbı, telefonda alttan, masaüstünde AltSayfa'nın kendi davranışı)
Figma 42:585: başlık "Bildirimler", altında 13px `--yazi-2` "Yalnızca bu sohbet için. Genel ayarlar: Profil › Bildirimler."
Üç radyo satırı (her biri ≥56px, tüm satır dokunulabilir, `role="radio"` + `aria-checked`, grup `role="radiogroup"`):
1. **Tüm mesajlar** — "Her yeni mesajda bildirim"
2. **Yalnızca bahsedilince** — "Adın, @oda ya da yanıtlar"
3. **Sessiz** — "Bildirim yok; okunmamış sayısı yine görünür"
Sessiz seçiliyken altında süre çipleri (36px görünür, 44px dokunma, `--yuzey-3` zemin, seçili olan `--vurgu` kenarlı):
**1 saat**, **8 saat**, **1 gün**, **Ben açana dek** (varsayılan seçili). Süreli sessizdeyse açıklama satırı "14:30'a dek sessiz" biçimine
döner (yerel saat; ertesi gün ise "yarın 14:30'a dek").
Seçim anında kaydedilir (kaydet düğmesi yok); kaydederken seçili satırda küçük `.yuklenme`; hata olursa önceki seçime dön ve
`bildirim.goster(hataMetni)`. Yükleme sürerken satırlar 400 ms sonra `.parilti`.

## 3. OdaBilgisi.svelte
"Sabit mesajlar" satırından sonra, "Görünüm"den önce **Bildirimler** satırı: ikon `zil`, sağda değer metni (`--yazi-2`):
"Tümü" / "Bahsedilince" / "Sessiz" / "Sessiz · 14:30'a dek". Dokununca `BildirimSayfasi` açılır; kapanınca değer yenilenir.
Değer OdaBilgisi açılırken `odaBildirimModu(odaId)` ile bir kez yüklenir (gelmezse satır yine görünür, değer boş).
DM'de de aynı satır var. Hızlı eylemlere "Sessize al" EKLEME (kullanıcı kararı: tekrar yok).

## 4. Vitrin
`kur.ts`: `oda_bildirim_modu` her oda için bellekte tutulan bir değer döndürsün (başta "Kitap kulübü" = "bahsetme", diğerleri varsayılan
"tum"); `oda_bildirim_modu_yaz` bu değeri güncellesin ve süre varsa `sessizBitis = Date.now() + sure_dk*60000` döndürsün.

## Bitti sayılması için
`cargo check` ve `npx svelte-check --threshold warning` temiz (ben çalıştıracağım). 375px'te yatay taşma yok; alt sayfa ekran klavyesi
olmadan da tam görünür, içerik taşarsa kendi içinde kayar.
