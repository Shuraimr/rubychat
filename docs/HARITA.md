# rubychat arayüz haritası (ajanlar için)

**Amaç:** bir göreve başlarken projeyi baştan okumak yerine BU dosyayı oku, sonra yalnızca görevde adı geçen ve aşağıdaki
haritada işine yarayan dosyaları aç. Rust tarafı için docs/MIMARI.md (yalnızca görev Rust'a dokunuyorsa). Katalog bölümü dosyaların
kendi baş yorumlarından üretildi; yeni dosya eklersen baş yorumunu yaz, katalog yeniden üretilir.

## Kurallar (CLAUDE.md'nin özü)
- Svelte 5 rune'ları, TypeScript strict, yeni npm paketi/crate YOK. Kod yorumu: önce İngilizce, sonra aynı anlamda Türkçe, "neden"i anlatır.
- Rust çağrısı YALNIZCA `src/lib/api/komutlar.ts` (invoke) ve `src/lib/api/olaylar.ts` (listen) üzerinden; tipler `src/lib/api/tipler.ts`.
- Metinler `t("anahtar")` (`src/lib/i18n/index.ts`). Yeni özellik kendi dosya çiftine yazar: `src/lib/i18n/tr-<ad>.ts` + `en-<ad>.ts`
  (örnek: `tr-alan.ts`), `tr.ts` / `en.ts` içinde `...trAd` olarak yayılır.
- Renk/süre/eğri yalnızca CSS değişkeni (`src/styles/tokens.css`): `--zemin --yuzey-1..3 --kenar --kenar-ince --yazi --yazi-2 --vurgu
  --vurgu-ustu --ton --ton-ustu --bekliyor --cozum --hata --kat-1 --kat-2 --sure-hizli/orta/yavas/menu/sayfa --egri-ac/giris/cikis`.
  Gradyan ve boşta duran animasyon YOK. Arka plan bulanıklığı yalnızca `backdrop-filter: var(--bulanik, none)` ile (Görünüm › Bulanıklık ya da tema açar, kendiliğinden kapalı); yan yana duran paneller bunu almaz, tek ve bir kez bulanıklaştırılmış resmin üstünde ince durur (`buzlu.css`, `PencereZemini.svelte`);
  animasyon yalnızca transform/opacity (açılış bulanıklığı `gecis.ts`'te aynı ayara bağlı), "Animasyonları azalt"ta süreler 0 (`sureMs()` `src/lib/hareket.ts`).
- Dokunma hedefi ≥44px. Yükleme: 400 ms sonra `.parilti` iskeleti (global sınıf), dönen çember yalnız düğmenin kendi işi için.

## Hazır yapı taşları (yeniden YAZMA, kullan)
| İhtiyaç | Kullan |
|---|---|
| Alttan sayfa / pencere | `bilesenler/AltSayfa.svelte` (telefonda alt sayfa, geniş ekranda pencere) |
| Sağ tık / uzun bas menüsü | `bilesenler/BaglamMenusu.svelte` + `uzunBasma` eylemi (`src/lib/dokunma.ts`) |
| Onay sorusu | `bilesenler/SilOnay.svelte` (baslik/metin/eylem/tehlike props); odadan ayrılma `bilesenler/AyrilOnay.svelte` |
| İki düğmeli satır (Vazgeç · Kaydet) | `.form-eylem` (`temel.css`); kendi düzenini yazma |
| Açılır kart hareketi | `src/lib/gecis.ts` (`menuGir/menuCik`, `cekmeceGir/cekmeceCik`), iç içe blokta `|global` ile |
| Açıklamalı tek seçim | `bilesenler/RadyoListe.svelte` |
| Kişi arama ve seçme | `bilesenler/KisiAra.svelte` + `durum/kisiArama.svelte.ts`; davet sayfası `bilesenler/DavetEt.svelte` |
| Oda adresi alanı | `bilesenler/AdresAlani.svelte` + `src/lib/odaAdresi.ts` |
| Bulunan odaya girme (düğme yazısı, işlem, neden) | `durum/odayaGir.svelte.ts` (Keşfet, alan, bağlantı, adres hepsi bunu kullanır) |
| Okunmamış rozeti | `bilesenler/OkunmamisRozeti.svelte` |
| Anahtar (switch), seçici | `bilesenler/Anahtar.svelte`, `bilesenler/Secici.svelte` |
| Avatar, ikon | `bilesenler/Avatar.svelte` (harf + mxc), `bilesenler/Ikon.svelte` (ad → `src/lib/ikonlar/material.ts`) |
| Boş/hata hâli + maskot | `bilesenler/BosDurum.svelte`, `bilesenler/Maskot.svelte` (pozlar public/maskot) |
| Üye satırı, kullanıcı kartı | `bilesenler/UyeSatiri.svelte`, `bilesenler/KullaniciKarti.svelte` |
| Kısa bildirim (toast) | `bildirim.goster(metin, ms, { tur })` (`src/lib/durum/bildirim.svelte.ts`) |
| Titreşim | `titret("tik" / "dokunus")` (`src/lib/dokunma.ts`) |
| Android geri tuşu / katman | `gezinme.katmanAc(kapat)` (`src/lib/durum/gezinme.svelte.ts`); medya için `src/lib/medya/katman.ts` |
| Ekran genişliği, alt ekranlar | `gezinme.genis` (tablet/masaüstü), `gezinme.odaKapat()`, Ben alt ekranları `gezinme.benAlt` |
| Liste paneli gizle/göster | `duzen.listeGizli`, `duzen.degistir()` (`src/lib/durum/duzen.svelte.ts`) |
| Kalıcı tercih | `tercihler.d.<ad>`, `tercihler.yaz("ad", değer)` (`src/lib/durum/tercihler.svelte.ts`: tipe, VARSAYILAN'a ve boolean ise `oku()` listesine ekle) |
| Klavye kısayolu | komut tablosu `src/lib/klavyeKisayol.svelte.ts` (tek kaynak: çalıştırma + ipucu + yardım) |
| Mesaj gruplama | `src/lib/gruplama.ts` (`ayniGrup`, `GRUP_ARALIGI`) |
| Dış bağlantı | `src/lib/disAc.ts` (onaylı açma) |
| Kişi/oda rengi | `Avatar` `anahtar={matrixKimligi}` → `--kisi-N-*` (`src/lib/kisiRenk.ts`); kendi avatarın anahtarsız (`--ton`) |
| Arka uçsuz deneme, ekran görüntüsü | vitrin kipi: `npm run dev` → `/?vitrin` (`&dil=en`); sahte veri `src/vitrin/veri.ts`, komut cevapları `src/vitrin/kur.ts` (yeni komut eklersen orada da cevapla). `npm run vitrin` = web denemesi; projelerim sitesi yayımlar |

## Sık görev → dosyalar
| Görev | Önce bunları aç |
|---|---|
| Oda ekranı / başlık | `ekranlar/Oda.svelte` (başlık `.tepe`/`header.ust`, stiller dosya sonunda), `bilesenler/MesajBalonu.svelte` |
| Mesaj yükleme, kaydırma, atlama | `durum/cizelge.svelte.ts` (ne çizilir, görünüm nerede), `durum/zaman.svelte.ts` (liste), `durum/zamanListe.ts`, `durum/gunler.ts` |
| "Katıldı / ad değişti" satırları | `src/lib/odaOlaylari.ts`, `bilesenler/OdaOlaySatiri.svelte` |
| Oda kurma, ayarları, katılma | `bilesenler/OdaOlustur.svelte`, `ekranlar/OdaAyarlari.svelte`, `durum/odayaGir.svelte.ts` |
| Yazma alanı, ekler, yapıştırma | `bilesenler/YazmaAlani.svelte`, `medya/MedyaAkisi.svelte` |
| Sohbet listesi, klasörler | `ekranlar/Sohbetler.svelte`, `bilesenler/SohbetSatiri.svelte`, `durum/odalar.svelte.ts` |
| Üyeler, yetkiler | `ekranlar/Uyeler.svelte`, `bilesenler/UyeSatiri.svelte`, `bilesenler/KullaniciKarti.svelte` |
| Alanlar | `ekranlar/AlanGorunumu.svelte`, `durum/alanlar.svelte.ts`, `bilesenler/OdaOlustur.svelte`, `ekranlar/OdaAyarlari.svelte` |
| Ayarlar (Ben) | `ekranlar/Ben.svelte` + alt ekran dosyası (`Gorunum`, `SohbetAyarlari`, `KlavyeAyarlari`, `Guvenlik`...) |
| Uygulama iskeleti, katmanlar | `src/App.svelte`, `durum/gezinme.svelte.ts`, `bilesenler/Ray.svelte`, `bilesenler/AltDock.svelte` |
| Bildirimler, güncelleme | `durum/bildirimMerkezi.svelte.ts`, `bilesenler/Zil.svelte`, `durum/guncelleme.svelte.ts` |

## Dosya kataloğu

### `src/lib/ekranlar/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `AlanGorunumu.svelte` | 463 | One space: its child rooms and sub-spaces from the server's `/hierarchy` (so rooms I have NOT joined are listed too, with name, topic and | `adim, gomulu = false` |
| `Alanlar.svelte` | 164 | Spaces tab. Lists the spaces I have joined that are not inside another joined space (sub-spaces are reached through their parent); | `gomulu = false` |
| `Arama.svelte` | 170 | Call screen (design section 11). Phone: full screen. Tablet: a centred card inside the room column (the parent is `position: relative`). |  |
| `AramaAyarlari.svelte` | 108 | Ben › Arama: the user's own launcher; shown only with a keyboard or a mouse (durum/donanim.svelte.ts). At first only one switch; turned on, it unfolds |  |
| `Ben.svelte` | 233 | "Me": one card (the account in use and the others), then the grouped settings list (Account & security, App preferences, System, Session). |  |
| `BildirimAyarlari.svelte` | 216 | Ben › Bildirimler: the system permission (card + link to Android settings), background mode, and the in-app banner options |  |
| `Giris.svelte` | 208 | Login screen (design 22/11 and 22/12): the raccoon at sea (GemiSahnesi), its portrait above the form, "rubychat'e hoş geldin", username + password wit |  |
| `GizlilikAyarlari.svelte` | 159 | Ben › Gizlilik: individual opt-in/opt-out switches for metadata stripping, file name hiding, private read receipts, |  |
| `Gorunum.svelte` | 374 | Görünüm (appearance) page: themes, live preview, theme, accent (rubyyard gems + a custom colour), corners, text size, language. Everything else (chat |  |
| `Guncellemeler.svelte` | 166 | Ben › Güncellemeler: installed version, manual check, automatic-check and beta toggles (beta is a read-only status on a prerelease), |  |
| `Guvenlik.svelte` | 428 | Ben › Güvenlik (design section 12d): device verification, recovery key, key backup, where secrets are kept, and active sessions. |  |
| `Hakkinda.svelte` | 230 | Ben › Hakkında: the mascot, version, licenses (AGPL app, OFL fonts, matrix-rust-sdk, Element Call, icons) and the source link. |  |
| `Hesap.svelte` | 384 | Ben › Hesap. What you can do depends on the server: |  |
| `Istekler.svelte` | 252 | "İstekler": what waits for an answer. A panel with the raccoon says how much there is, then one card per invitation (who invites, what the |  |
| `Kayit.svelte` | 499 | Creating an account, led by the raccoon from the first question to the first chat. Two ways, chosen on the first step: |  |
| `KlavyeAyarlari.svelte` | 81 | Ben › Klavye kısayolları (desktop only): main switch for Vim & modeless Ctrl shortcuts, hint strip switch (when main is on), |  |
| `MedyaDosyalar.svelte` | 798 | Room Info › Media and files screen (Figma 10 |  |
| `Oda.svelte` | 1226 | One open room: header (back, avatar, name, encryption chip, call button in 1:1 rooms), timeline and the composer. | `odaId` |
| `OdaAyarlari.svelte` | 938 | Shared settings screen for both rooms and spaces (full-screen sub-screen on phones, room-column overlay on wide screens). | `hedef` |
| `OdaBilgisi.svelte` | 546 | Room info (Figma 10 |  |
| `ProfilDuzenle.svelte` | 247 | Ben › Profil: change my display name, change / remove my avatar (pick a photo → square crop → upload → set as avatar, confirmed removal), |  |
| `SabitMesajlar.svelte` | 226 | Pinned messages screen opened from Room Info (Figma 10 |  |
| `SohbetAramasi.svelte` | 403 | Bottom bar of the chat list. On phones (`dock`) it is the search itself: the field stays hidden and grows out of the dock when "Ara" is |  |
| `SohbetAyarlari.svelte` | 193 | Ben › Sohbet: Enter to send and photo quality; the rest (join notices, name colours, links, previews, calls, file view, KLIPY key) waits under |  |
| `Sohbetler.svelte` | 665 | Chat list: title, folder tabs (Telegram style; hide / reorder with the sliders button) over a swipeable pager with one page per folder. On phones |  |
| `TelefonlaGiris.svelte` | 123 | Sign in with the phone: QR to the account page + short code; the app waits until it is approved in a browser (matrix/cihaz_giris.rs). |  |
| `Temalar.svelte` | 154 | Themes: every one of them on one page, as posters in a grid, like the rooms in Explore. rubychat's own look comes first and is the only one with |  |
| `Uyeler.svelte` | 217 | Members screen (design 22/06): filter chips (Tümü / Yöneticiler / Davetli / Yasaklı), who asks to join, "Kişi davet et" (`DavetEt`), and the |  |

### `src/lib/bilesenler/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `Aciklama.svelte` | 41 | What a room or a space is about, wherever it is told (Explore, room info, space page): links can be opened, line breaks are kept and a long | `metin, satir = 5` |
| `Acilis.svelte` | 40 | Cold-start splash: the raccoon settles in, the wordmark follows, and the whole page fades into the app. Transform/opacity only, each |  |
| `AdresAlani.svelte` | 135 | The room address field: "#" and ":my-server" are fixed, only the middle is typed, and it says while typing whether the address is free. |  |
| `AdresleKatil.svelte` | 80 | "Join by address": an address, a room id or a pasted link. It does not join blindly: the room is shown first (name, members, whether it is |  |
| `AlanSatiri.svelte` | 111 | One row of the space screens: a joined room / space opens when tapped; a room that is not joined shows its name, topic and member |  |
| `AlanaOdaEkle.svelte` | 254 | Add existing rooms to a space (bottom sheet on phones, anchored card on wide screens via AltSayfa). |  |
| `AltDock.svelte` | 289 | Phone dock (Figma 24 |  |
| `AltSayfa.svelte` | 308 | Modal sheet: a bottom sheet on phones (24px top corners, rises 280ms with a slight spring, drag the handle down >=30% to close) |  |
| `Anahtar.svelte` | 31 | Switch (design section 3): 52x32 track inside a 52x48 hit area. Used by Ben, Görünüm and room settings. |  |
| `AnketKarti.svelte` | 112 | A poll inside a message bubble (MSC3381). Rules: | `oge` |
| `AnketOlustur.svelte` | 103 | "Anket oluştur" sheet (composer "+" menu): a question, 2 to 10 options (each can be removed once there are more than two), and two |  |
| `AramaCubugu.svelte` | 34 | Pinned green bar at the top of the app while a call runs in the background: "ayse ile görüşme |  |
| `AramaSonuclari.svelte` | 686 | What the launcher (OdaPaleti) finds: chats, commands and messages together under their own headings, nothing to pick before searching. |  |
| `AsagiIn.svelte` | 27 | "To the newest message" button above the bottom bar of a room, with the number of messages that arrived meanwhile. |  |
| `Avatar.svelte` | 62 | Rounded-square avatar (sized in rem so it grows with the text size / Android font scale; the image request still uses px): | `harf, boyut = 48, mxc = null, yaricap: ozelYaricap, anahtar = null,` |
| `AyarDosyasiKarti.svelte` | 54 | "Settings file" at the end of Görünüm › Gelişmiş: make config.toml or open its folder, how many settings come from it, and which lines are wrong. |  |
| `AyarIskeleti.svelte` | 51 | Skeleton of a settings page while its file loads (src/lib/tembel.ts): a header bar, then grouped cards whose rows have the round | `kartlar = [3, 4, 2], baslik = true` |
| `AyrilOnay.svelte` | 37 | "Leave the room / space?" with what leaving would cost here: nobody left inside, no admin left, or no way back without an invitation. |  |
| `BaglamMenusu.svelte` | 268 | Context menu (design section 8): opens at the touch point, the rest dims. Only actions that really work are listed (the parent decides). It is a LAYER |  |
| `BaglantiKarti.svelte` | 99 | Rich link card under a message. YouTube: 16:9 thumbnail with a play button, title + channel (oEmbed), tap plays INLINE (youtube-nocookie). | `b, sifreli = false` |
| `BaglantiOnay.svelte` | 87 | Link sheet (mounted once in App.svelte): the full address, the ways to open it, "always for this site", copy and share. |  |
| `Baslangic.svelte` | 90 | Wide start page, while no chat is open: four ways on and one tip at a time. The chats themselves stand in the list on the left, so |  |
| `Baslik.svelte` | 36 | Screen header: 56px, title on the left (or a back arrow + title on sub-pages), optional actions on the right. |  |
| `BicimDugum.svelte` | 96 | One node of the sanitized message HTML tree (see bicim/temizle.ts). Every allowed tag is written out here as normal Svelte markup, so | `d, odaId` |
| `BicimliMetin.svelte` | 20 | A received formatted message body (HTML) drawn safely: the HTML goes through the whitelist sanitizer (bicim/temizle.ts) and the resulting | `html, odaId` |
| `Bildirim.svelte` | 51 | Toast (design section 8): sits above the fixed bottom bars (--alt-yer), 4 s, Material snackbar: grows up from the bottom, fades out. |  |
| `BildirimPaneli.svelte` | 554 | Notification center panel (mounted once in App.svelte): |  |
| `BildirimSayfasi.svelte` | 410 | Per-room notification mode sheet (Figma 10 |  |
| `BirakmaAlani.svelte` | 130 | Everything that comes into the window from outside: files and folders dragged over it, and Ctrl+V. They go to the chat whose message box is on the |  |
| `BosDurum.svelte` | 148 | Empty / error state (design section 13): the raccoon mascot (pose per situation), a title, one sentence and at most one primary action. |  |
| `CikartmaGorsel.svelte` | 32 | A received / sent sticker: just the image, no bubble (the time sits in a small chip over its corner). Size is limited to 160px and keeps | `oge` |
| `DavetEt.svelte` | 151 | "Invite people" for a room or a space: search, tick several, send. One sheet for every place that invites (room info, members, a new room, |  |
| `DurumIkonu.svelte` | 37 | Per-message delivery status, 14px, next to the time (design section 9). The normal state is NOT worded: only an icon. | `durum, okundu = false` |
| `EkTepsisi.svelte` | 130 | The files waiting in the message box: small pictures over the text, the chat stays in sight. A tap opens one in the editor |  |
| `EmojiIzgara.svelte` | 26 | The seven SAS emojis (design section 12b): 4 + 3 in 72px boxes, each with its Turkish name. Fits a 375px screen without sideways scrolling. | `emojiler` |
| `EmojiPaneli.svelte` | 665 | Emoji / sticker / GIF picker body, used in two places: |  |
| `EmojiSayfasi.svelte` | 107 | Reaction picker: full emoji panel (search + categories + recently used) inside AltSayfa. |  |
| `EngellenenListesi.svelte` | 103 | Ben › Gizlilik › "Engellenenler": everybody this account blocked, with a way back. Names come from the server, so the list says when it |  |
| `Ertele.svelte` | 63 | Defers mounting heavy child content until after the layer's opening transition finishes (or immediately under reduced motion), | `etkin = true, sure = "--sure-orta", enFazlaMs, minYukseklik, iskelet, children,` |
| `EsitlemeSeridi.svelte` | 80 | The ONE place that says the connection is gone: over the whole window on wide screens (App.svelte), under the header on phones, where only | `genis = false` |
| `Gelismis.svelte` | 39 | "Gelişmiş" at the end of a settings page: one row that says what is inside. Its sections unfold right there, in the page's own grid; | `alt, children` |
| `GemiSahnesi.svelte` | 125 | The welcome drawing: the raccoon sails out with a spyglass, and what it finds is Matrix. Every island is a server with its own houses, |  |
| `Gezdirme.svelte` | 229 | The raccoon shows the menus on the real app, right after the first sign-in (and again from Ben › About). The app dims, one real button |  |
| `GifSecici.svelte` | 194 | GIF tab of the picker: KLIPY search (debounced 400 ms) and trending (empty search). Tapping a result SENDS ITS LINK as a normal text message |  |
| `GonderilemediSayfasi.svelte` | 27 | "This message could not be sent": asks what to do with it. A message that cannot be sent holds up everything written after it, so the |  |
| `GuncellemeSayfasi.svelte` | 594 | In-app update sheet (mounted once in App.svelte, independent of login state). |  |
| `GuvenlikSatiri.svelte` | 47 | One row of the Security card / setup sheet (design section 12d): a neutral 40px round icon (matching .ay-simge), title, short help, |  |
| `HesapListesi.svelte` | 49 | The other signed-in accounts (one tap switches) and "add or create": ordinary rows of the card they are put in, right under the account in use. |  |
| `HizliGecis.svelte` | 136 | Card of the held dock buttons (see durum/hizliGecis.svelte.ts). "Ara": the most recent chats in ONE column, the newest beside the finger |  |
| `Ikon.svelte` | 132 | Inline SVG icon set (24 viewBox, stroke currentColor, width 2). Paths copied from rubyyard's ikon.ejs. | `ad, boyut = 24, dolu = false` |
| `IletSayfasi.svelte` | 120 | "İlet" sheet: pick the room a message is forwarded to (joined chats, not spaces, not the current one), with a search box. Choosing a |  |
| `IstekKatmani.svelte` | 73 | Requests layer: the phone's "İstekler" page (incoming invitations, people asking to enter my rooms, my own pending requests) |  |
| `KapiCubugu.svelte` | 31 | Slim bar under the room header while somebody asks to join and I may let them in; it opens the requests. Before it, a request was only | `odaId` |
| `KareKirp.svelte` | 193 | Square crop sheet: drag to move, slider to zoom, then "Kırp" exports a square image. Used for the avatar (JPEG/WebP, 512px, plain square) and for |  |
| `KartManzarasi.svelte` | 164 | The release's scenery, in the accent's own tones: a far ridge, one snowy mountain and the near hill with its pines, under a sky that |  |
| `Katman.svelte` | 13 | One layer of a theme's drawing: its path once, or the same small path set down at many places (`at`), as flowers on a branch. | `k, renk` |
| `KisayolIpucu.svelte` | 115 | Thin one-line shortcut hint + Vim mode strip right under the composer while a message is selected. | `oge` |
| `KisiAra.svelte` | 148 | Search box + list of people, shared by "New chat" (a row opens the person) and "Invite" (a row ticks the person). |  |
| `KisilerPaneli.svelte` | 723 | Right-side People panel (desktop / tablet only): 300px, surface-1, hairline left border. |  |
| `KlasorSekmeleri.svelte` | 213 | Folder tabs of the chat list (Telegram style): a horizontally scrolling strip. The tinted pill behind the selected tab is ONE element that |  |
| `KlavyeDurum.svelte` | 337 | The ":" mini command line, and a small pill for a count or pending key ("5g…") while no chat is open. In a chat the composer itself shows the |  |
| `KlavyeListesi.svelte` | 271 | Grouped, searchable shortcut list driven by YARDIM_GRUPLARI / YARDIM_OGELERI. | `otoOdak = false` |
| `KlavyeYardim.svelte` | 11 | Keyboard shortcut help (? or Ctrl+/) |  |
| `KullaniciKarti.svelte` | 345 | The user card (design 22/07), mounted ONCE in App.svelte and opened from anywhere with `kullaniciKartiAc(kullaniciId, odaId?)`: |  |
| `KurulumRaporu.svelte` | 451 | Setup report modal (mounted in App.svelte outside session gating so it works right after the first-run tour too). |  |
| `Maskot.svelte` | 17 | The raccoon of empty, waiting and failed screens: the portrait of the scenery's own raccoon (RakunYuzu). The sticker-like pictures that stood here | `poz, boyut = 120` |
| `MesajBalonu.svelte` | 449 | One message bubble (design section 6): others on the left (surface-2), own on the right (tone). Same sender within 5 min = a group: |  |
| `MesajBilgisi.svelte` | 515 | Message info sheet / anchored card (opened from the message context menu's "Bilgi" action): |  |
| `OdaKesfet.svelte` | 1267 | "Odaları keşfet" showcase: single-scroll sectioned directory when search is empty (Featured rubychat space, Popular rooms, |  |
| `OdaOlaySatiri.svelte` | 72 | A quiet line between the messages about the room itself: who came and went, its new name (odaOlaylari.ts). One person: a tap opens their card. | `oge, odaId` |
| `OdaOlustur.svelte` | 307 | Creating a group, a space, a room inside a space, or a sub-space: ONE form. Whatever defines the room (who can enter, its address, whether it |  |
| `OdaOnizlemeSayfasi.svelte` | 419 | Room / space preview: modal sheet (AltSayfa) on phones & Matrix links, or embedded in the desktop room column (`gomulu`) |  |
| `OdaPaleti.svelte` | 524 | Ctrl+Space, the launcher: one field for everything (chats, commands, messages) from anywhere in the app. The search under the chat list |  |
| `OdaRengi.svelte` | 55 | The room's colours on its own button in the chat header, nowhere else (switch: Ayarlar › Sohbet › "Oda renkleri"). | `renkler` |
| `OdaSeridi.svelte` | 358 | Compact window strip (~76px): Search (OdaPaleti beside the button), "+" New menu (to its right), Chats (toggles the drawer) with the |  |
| `OkunmamisRozeti.svelte` | 28 | The unread badge of a room, the same everywhere a room is listed: "@" when I was mentioned, the message count (grey when the room is | `oda, sayiYaninda = false,` |
| `OkuyanAvatarlar.svelte` | 58 | Read-receipt avatars of the people whose latest read receipt is on this message (both group rooms and DMs; never the sender or me). |  |
| `OkuyanListesi.svelte` | 89 | Sheet / popover listing who has read up to a message, with each person's read time carried directly on the timeline item. |  |
| `OzellestirSayfasi.svelte` | 184 | Chat look sheet, like WhatsApp: scope, a tall live preview, wallpaper tiles (solid colours + own photo), dimming and message text size. |  |
| `Parcaciklar.svelte` | 80 | What a theme lets drift behind the messages and on the empty page: petals, snow, bubbles (Tema.parcacik). Pure decoration, nothing can be pressed. | `p, oran = 1, arkada = false, soluk = false` |
| `PencereZemini.svelte` | 36 | What the panels of the window are glass IN FRONT OF: the chat's own photo if there is one, else the scenery (the theme's, or the release's). |  |
| `ProfilAvatar.svelte` | 33 | A profile or room picture that can be looked at: tap / click opens it in the full-screen photo viewer, like any photo in a chat. | `harf, mxc, anahtar, ad = "", boyut = 72` |
| `RadyoListe.svelte` | 55 | Settings card with one choice out of a few, each with its own explanation (who can join, who sees the history). Arrow keys move the choice. |  |
| `RakunCizimi.svelte` | 35 | The seated raccoon of the scenery (maskot/tepede.svg) with one arm raised: waving, or holding a spyglass to its eye. A piece of a drawing, | `durbun = false, kol = true` |
| `RakunYuzu.svelte` | 42 | Portrait of the scenery's raccoon, for the places where it speaks: setup, sign-up, the menu tour. `poz` changes what it does: it waves | `poz = "selam", boyut = 96` |
| `Ray.svelte` | 102 | Side rail of the wide layout: desktop and tablet (Figma 18:555). Phones have the dock (AltDock). |  |
| `Rehber.svelte` | 28 | The raccoon says one thing at a time: mascot on the left, its words in a speech bubble. The words are the heading of the step, so a | `poz = "selam", soz, boyut = 96` |
| `SabitCubugu.svelte` | 108 | Pinned-messages bar at the top of a room (only when something is pinned). Shows the current pinned message (name + one line); tapping it jumps | `odaId, idler` |
| `Sayfalayici.svelte` | 450 | Horizontal pager on native scroll-snap: the page follows the finger 1:1, flicks, and never drops frames because the browser scrolls it. |  |
| `Secici.svelte` | 50 | Segmented selector (design section 3: "Sistem |  |
| `SifrelemeKatmani.svelte` | 320 | All encryption sheets in one place (opened through `sifreleme.katman`): |  |
| `SikayetSayfasi.svelte` | 73 | "Mesajı şikâyet et": says who sees the report, takes a reason, and can block the writer in the same step. In an encrypted room the |  |
| `SilOnay.svelte` | 52 | "Bu mesaj silinsin mi?" confirm sheet. Deleting is not undoable, so it asks once: Vazgeç / Sil (red). The deletion itself is the |  |
| `SohbetKlasoru.svelte` | 198 | Folder of the compact strip: the latest chats right under "Sohbetler", in one quiet tray that the small arrow opens and closes (the | `adet, gizli = false,` |
| `SohbetListesi.svelte` | 52 | The rows of one folder. Only what fits the screen is drawn at first; the rest is added while scrolling, well before it comes into view, and |  |
| `SohbetSatiri.svelte` | 137 | One 72px row in the chat list (design section 5). States: unread (bold name + preview, accent time, count badge), mention ("@" badge), |  |
| `SohbetZemini.svelte` | 53 | The chat wallpaper: an own photo (this device only), blurred and dimmed as asked. Solid colours come from --sohbet-zemin, so this renders nothing then | `g, resimAnahtari, fotolu = $bindable(false),` |
| `TemaAfis.svelte` | 79 | A theme as a poster: its own scenery, a small window in its colours before it, and its name in its own lettering on its own ground, so one is told |  |
| `TemaAyrinti.svelte` | 112 | A theme's card in the gallery: rubychat wearing it on one side; on the other what it changes and what it costs the screen, always both, and the |  |
| `TemaDemo.svelte` | 118 | A small rubychat wearing a theme that is not installed: the chat list, a conversation, or the empty page with the theme's scenery. Nothing in | `tema, bos` |
| `TemaSecimi.svelte` | 81 | What a theme changes, one line each, and under it what it costs the screen; both always stand on the theme's card (TemaAyrinti), so they are seen |  |
| `TemaVitrini.svelte` | 55 | The themes at the top of Görünüm: what the app wears now, a few others, and the way to all of them (ekranlar/Temalar.svelte). A poster opens the |  |
| `Tembel.svelte` | 70 | Draws a lazily loaded screen (src/lib/tembel.ts). Already loaded: drawn at once, in the same frame. Not yet: the skeleton that mimics | `ad, iskelet, ...props` |
| `TembelKatman.svelte` | 31 | A lazily loaded layer (src/lib/tembel.ts) that opens on top of the page: sheet, card, panel, viewer. Unlike Tembel.svelte it adds nothing of | `ad, gerek = true, ...ozellikler` |
| `TepkiCubugu.svelte` | 41 | Quick reaction bar shown above the message context menu (❤️ 😂 👍 😮 😢 🙏 and "+" for the full emoji picker). The reactions I already |  |
| `TepkiKimler.svelte` | 61 | "Who reacted" sheet (opened by a long press on a reaction chip): the chips of the message as tabs-in-a-list, each group with the people |  |
| `TepkiMenusu.svelte` | 110 | Quick reaction popover opened from the keyboard (Ctrl+T): reuses TepkiCubugu inside a lightweight dialog layer. |  |
| `TepkiSatiri.svelte` | 60 | Reactions under a message: one chip per emoji with its count; mine are tinted (tonal + accent border). Tap = toggle my reaction, |  |
| `Tur.svelte` | 129 | First run, before signing in: the language, then the look. Both start as the device has them, so a person in a hurry just presses on. |  |
| `UstBildirim.svelte` | 326 | In-app heads-up banner for incoming messages and update alerts. |  |
| `UstKat.svelte` | 34 | Draws cards, menus and their curtains at the top of the window instead of inside the column that opened them. A column that is still sliding in, or | `children` |
| `UyeSatiri.svelte` | 125 | One member row (design 22/06): avatar, name, mxid, role pill. Swipe LEFT reveals "Çıkar" / "Yasakla" (only the ones my power allows: the |  |
| `VarlikRozeti.svelte` | 43 | Presence line for the other person of a DM ("çevrimiçi" / "son görülme ..."): asked from the server once when the room opens. Many servers | `kullaniciId` |
| `VurguSecici.svelte` | 65 | The accents of rubychat's own look: five gems and a colour of one's own. Only that look has them; every other theme brings its colours itself |  |
| `YanitAlintisi.svelte` | 34 | The quote at the top of a reply bubble: the replied-to person's name (accent), one line of their text and a thin accent bar on the left. |  |
| `YanitOnizleme.svelte` | 34 | The strip above the composer while replying ("<ad> kişisine yanıt") or editing ("Mesajı düzenle"): a short preview of the message and a ✕ |  |
| `YasaklaPenceresi.svelte` | 75 | Ban dialog (design 22/08): avatar, "<ad> yasaklansın mı?", optional reason, a toggle "Son 24 saatteki mesajlarını sil", Vazgeç (left) / |  |
| `YaziyorSatiri.svelte` | 36 | "X yazıyor…" line above the composer: one name, two names or "N kişi yazıyor…". It takes no room while nobody types (the row is not rendered), | `kisiler` |
| `YazmaAlani.svelte` | 726 | Composer bar: one floating pill (emoji / keyboard |  |
| `YazmaKapali.svelte` | 55 | Stands where the composer would when nothing can be written: only some people may write in this room, or the room was replaced by a new |  |
| `YeniMenusu.svelte` | 508 | Shared "+" New menu used by the phone dock, the list bottom bar and the compact strip (Figma 18:1820). |  |
| `YeniSayfalar.svelte` | 23 | The sheet behind each entry of the "New" menu. The menu lives in three places (dock, list bar, compact strip); the sheets are listed only here. |  |
| `YeniSohbet.svelte` | 190 | "Yeni sohbet" sheet. Type a name, a username or a full Matrix id (`KisiAra`); with an empty field the people you already talk to are listed. |  |
| `Zil.svelte` | 225 | Notification center bell button: 44px round button in Sohbetler (phone) or labelled rail item in Ray (`ray`). | `ray = false, kompakt = false` |

### `src/lib/durum/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `alanlar.svelte.ts` | 109 | Navigation inside the "Alanlar" tab: a stack of the spaces the user opened (a space can hold sub-spaces). Every level is a back-button |  |
| `arama.svelte.ts` | 385 | 1:1 voice call state machine: bos → ariyor/caliyor → baglaniyor → bagli → bitti (→ bos). |  |
| `aramaDuzeni.svelte.ts` | 62 | The user's own search (Ben › Sohbet › Gelişmiş). Off by default: then the search is one plain list, nothing to pick. |  |
| `ayarDosyasi.svelte.ts` | 234 | config.toml while the app runs: read at start, read again whenever it is saved, laid over the person's own choices. The app never writes into it |  |
| `ayarlar.svelte.ts` | 314 | Local settings (per device), persisted in localStorage. Storage can be blocked, so every access is wrapped. |  |
| `baglantiOnay.svelte.ts` | 57 | Links in messages. A tap opens at once, the way the site's rule / the general choice says; the sheet (BaglantiOnay) appears when the choice |  |
| `baglantiTercihi.svelte.ts` | 53 | How web links open (device only): one general choice + a rule per site ("sekme" = tab inside the app, "tarayici" = the browser app, else a package nam |  |
| `bildirim.svelte.ts` | 33 | Tiny toast store. A toast has an optional kind (icon) and an optional action button ("Yeniden dene"). |  |
| `bildirimMerkezi.svelte.ts` | 270 | Notification center store (bell): keeps up to 50 newest-first items across messages, mentions, invites, updates and setup checks. |  |
| `cizelge.svelte.ts` | 674 | Which of the open room's messages are drawn, where the view stays, and when more is asked for. |  |
| `donanim.svelte.ts` | 28 | Is there a keyboard or a mouse? A phone has neither, a tablet once one is attached. What only makes sense with them (the launcher's own settings, |  |
| `duzen.svelte.ts` | 132 | Desktop layout: is the window compact, is the list hidden, is the compact list drawer open, and right People panel state. |  |
| `gezinme.svelte.ts` | 574 | Navigation state: which tab and which room are open, the screen SHAPE (phone / landscape phone / tablet), and the LAYER STACK |  |
| `gonderEkrani.svelte.ts` | 286 | Files waiting in a chat's message box: what has been chosen and how it will go out. Every room has a tray of its own, so files never end up in another |  |
| `guncelleme.svelte.ts` | 362 | In-app update store: checks GitHub Releases, handles Android unknown-sources permission and return resume, |  |
| `gunler.ts` | 79 | Turns the drawn messages into what the room shows: days, sender groups (5 min), the "new messages" line and the row for missing messages. |  |
| `hizliGecis.svelte.ts` | 158 | Quick switcher: hold a search button, slide over the popup, release on a chat. `hizliGecis` is the action for such a button; HizliGecis.svelte |  |
| `istekler.svelte.ts` | 82 | Invitations and join requests (the "İstekler" screen). The numbers follow the room list, so a new invitation shows up by itself. |  |
| `kabuk.svelte.ts` | 51 | Shell state shared by the floating bottom dock and the chat-list search pill: they hide when the user scrolls down and come back when |  |
| `kisiArama.svelte.ts` | 96 | Finding a person by name, username or full Matrix id: "New chat" and "Invite" share it. The server's directory is asked while one types. |  |
| `kullaniciKarti.svelte.ts` | 21 | The one place that opens the user card: `kullaniciKartiAc(kullaniciId, odaId?)` from ANY avatar / name / result row. |  |
| `kurulum.svelte.ts` | 328 | Setup diagnostics report store and onboarding tour replay toggle. |  |
| `matrisBaglanti.svelte.ts` | 232 | Handles incoming Matrix links (matrix.to and MSC2312 matrix: URIs) from OS intents, D-Bus Open, in-app pills/links and the command palette. |  |
| `medya.svelte.ts` | 363 | Media sending queue: prepares each chosen item (image re-encode, video transcode, thumbnail), uploads it to the Rust cache and |  |
| `odaAyarOnbellek.ts` | 87 | Small per-account in-memory stale-while-revalidate caches for room/space info, settings, notifications, pins and message details. |  |
| `odalar.svelte.ts` | 498 | Room list state: initial snapshot from "odalar-guncellendi" / odalariAl, then incremental deltas from "odalar-fark", filtered locally. |  |
| `odayaGir.svelte.ts` | 155 | One way into a room, wherever it was found (Discover, a space, a link, an address). Each of those screens used to decide on its own and |  |
| `onYukle.svelte.ts` | 214 | Decides which rooms are kept warm. Score = how often and how recently the user visits (halves every 5 days) + unread / mention / pinned. |  |
| `oturum.svelte.ts` | 221 | Session state (Svelte 5 runes). Single source of truth for "who is logged in". |  |
| `rubychatAlan.ts` | 33 | Single source of truth for the official rubychat community Matrix space (used in Explore and Ben › About). |  |
| `saat.svelte.ts` | 28 | The hour on the device's clock, for whatever changes with the time of day. Looked at once a minute and when the app comes back into view (a |  |
| `sifreleme.svelte.ts` | 248 | End-to-end encryption UI state (Svelte 5 runes): verification, recovery key, cross-signing password, which sheet is open. |  |
| `sohbetChipleri.svelte.ts` | 101 | The filter chips above the chat list: the user can hide and reorder them (the "+" chip opens the editor). "Tümü" always stays, first. |  |
| `sohbetGorunum.svelte.ts` | 120 | Chat look, like WhatsApp: a wallpaper (solid colour or an own photo + dimming) and the message text size. |  |
| `sonAramalar.ts` | 47 | Last searches of the chat-list search (device only, newest first, at most 8). |  |
| `temaGalerisi.svelte.ts` | 31 | The gallery of themes (ekranlar/Temalar.svelte): whether it stands, and which theme's card it opened with. It lies over the page it was opened from, |  |
| `tercihler.svelte.ts` | 166 | Device preferences that are not "appearance" (those live in ayarlar.svelte.ts): chat, notifications, haptics, link previews, photo quality. |  |
| `ustBildirim.svelte.ts` | 64 | The in-app banner (UstBildirim.svelte): one at a time, for incoming messages, requests to join one of my rooms, and update alerts. |  |
| `uyeler.svelte.ts` | 112 | Member lists and my permissions, cached per room (members screen, user card and ban dialog share it). The backend does the real checks; |  |
| `varlik.svelte.ts` | 79 | Lightweight presence cache shared by the chat header online counter and the People panel. |  |
| `yazanlar.svelte.ts` | 63 | Client-wide typing state (roomId -> typing users, me excluded). Subscribes once to `yaziyor-guncellendi` |  |
| `yazma.svelte.ts` | 24 | What the composer is doing with a message: replying to one, or editing one. Shared between the room screen (context menu, swipe) |  |
| `zaman.svelte.ts` | 519 | The messages of the open room. Three sources become one list here: |  |
| `zamanListe.ts` | 191 | The pure part of the message list: lasting names for the rows, joining what we remember with what the backend has now, and which slice |  |
| `zeminResmi.ts` | 123 | Custom chat backgrounds picked from the device. Matrix has no such thing and the picture is personal, so it is NEVER uploaded: the |  |

### `src/lib/medya/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `Goruntuleyici.svelte` | 1042 | Full-screen media viewer (photos and videos). |  |
| `IlerlemeHalkasi.svelte` | 73 | Round progress ring with a cancel cross in the middle (design 10-medya, part 5). `oran` null = unknown (slow spin). |  |
| `KameraCekim.svelte` | 479 | Desktop in-app camera capture dialog (photo only, no video recording): live getUserMedia preview (mirrored only in preview), |  |
| `Kirpma.svelte` | 180 | Crop view of the send screen: rotate, mirror, and a rectangle dragged over the whole picture (free or with a fixed ratio). The rectangle is kept as |  |
| `MedyaAkisi.svelte` | 188 | Editor of one waiting file: crop, rotate, trim, mute. It opens only when a file in the message box is tapped; the quality, writing and sending |  |
| `MedyaBekleyenler.svelte` | 125 | Our own media messages that are still being prepared (compressing / copying), drawn as right-aligned bubbles at the end of the room's | `odaId` |
| `MedyaIcerik.svelte` | 437 | The inside of a media bubble: | `oge, aciklama` |
| `Oynatici.svelte` | 2299 | Unified custom video and audio player styled with rubychat's design tokens (replaces browser <video controls> / <audio controls>). |  |
| `VideoKesme.svelte` | 93 | Trim strip of the send screen: frames of the video with a handle at each end; the preview follows the handle being moved (also with the arrow keys). |  |
| `calma.svelte.ts` | 16 | Address of a received video or sound for the players. Everywhere but on Linux it is the `medya` address pictures use; WebKitGTK's player |  |
| `gelen.ts` | 112 | Files that arrive from outside: dropped on the window, or pasted. A folder becomes one ZIP, because a chat message carries one file and a |  |
| `isleme.ts` | 52 | What a chosen file goes through on its way to Rust: its type, its name, and the chunked upload into the app cache. The pictures themselves are |  |
| `katman.ts` | 28 | Back-button layers for the media screens (crop screen → media flow → viewer). A thin adapter over the app's single layer stack |  |
| `metin.ts` | 164 | Turkish texts of the media screens. Kept in one small local dictionary (like i18n/tr.ts) so the media work does not edit the |  |
| `oynatici.ts` | 337 | Shared helpers for our custom video/audio player and media viewer: active-player coordination, time & buffer |  |
| `resim.ts` | 296 | Picture work in the webview (no packages): decode, crop / rotate / flip on a canvas, downscale, re-encode, thumbnails. Nothing here touches the |  |
| `resimIscisi.ts` | 10 | Worker: runs one picture job at a time off the page (resimIsi.ts hands them out). |  |
| `resimIsi.ts` | 58 | Picture jobs, one after another in a worker. On the page a 12 MP photo froze everything for about 300 ms each time (measured in WebKitGTK), and |  |
| `url.ts` | 14 | URLs of the Rust `medya` scheme for message media: `medya://localhost/m/<id>` (Android/Windows: `http://medya.localhost/m/<id>`). |  |
| `ustveri.ts` | 258 | Lossless metadata stripping for untouched JPEG / PNG / WebP files, EXIF orientation reading, and neutral file naming. |  |
| `video.ts` | 228 | Video helpers in the WebView: read metadata, draw frame thumbnails for the trim strip, grab a poster frame, estimate sizes. |  |
| `zip.ts` | 180 | A small ZIP writer and reader on the webview's own (de)compression streams, so no package is needed. Written: folders dropped or pasted into a |  |

### `src/lib/arama-mesaj/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `MesajAramaSonuclari.svelte` | 112 | Message search results for a query (and an optional room). Self-contained: give it `sorgu`, it debounces, searches, shows the list |  |
| `OdaAramasi.svelte` | 20 | Takes the open room to the search result that was tapped (`atlama.hedef`), as soon as the room has its first messages. No UI of its own: the | `odaId` |
| `OdaIciArama.svelte` | 343 | In-chat search bar: stands exactly where the composer does, in its shape and height, so opening it moves nothing (user, 2026-12-26: "too crude"). |  |
| `atla.ts` | 31 | "Take me to that message in the open room": reply quotes, the pinned bar, search results and links all come through here. The store finds the |  |
| `durum.svelte.ts` | 97 | Message search state: one `MesajAramasi` per search box (debounce + stale-response guard) and one shared `atlama` (jump to a result). |  |
| `vurgula.ts` | 30 | The bubble itself takes the accent tone for a moment, then goes back (styles: temel.css, `data-vardi`). Nothing is laid over the text. |  |

### `src/lib/arama-ec/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `EcCubuk.svelte` | 36 | Green bar at the top of the app while an Element Call call runs minimised: "ayse ile görüşme |  |
| `EcKatilSeridi.svelte` | 54 | Ringing strip for a DM call somebody started (Katıl / Yoksay), wherever you are. A call running in the room you have open is joined from |  |
| `EcKatman.svelte` | 96 | Full-screen call layer: Element Call in an <iframe> under a slim header with the minimise button. Back (Android) / Escape / the chevron |  |
| `SesAyarlariSayfasi.svelte` | 209 | Call audio settings sheet (inside AltSayfa): desktop microphone/output pickers, live microphone level meter, |  |
| `YerelArama.svelte` | 781 | Native call screen (Figma "08 |  |
| `YerelVideo.svelte` | 135 | Picture of a native call: pulls the newest frame from Rust (raw I420) and draws it with WebGL. Independent of requestAnimationFrame, and | `anahtar` |
| `ec.svelte.ts` | 428 | Calls through Element Call (EC), the way Element X does it: EC runs in an <iframe> (EcKatman.svelte), the Rust `WidgetDriver` answers |  |
| `izgara.ts` | 36 | * How the tiles of a call share the free space: the arrangement with the largest tiles that all fit. Tiles used to follow the width |  |
| `ses.ts` | 52 | Android side of a call: audio mode + audio focus, the microphone foreground service and output routing, through the Kotlin bridge |  |
| `sesAyarlari.svelte.ts` | 87 | Native call audio settings: preferred input/output devices (persisted in localStorage), noise suppression (delegated to |  |
| `tipler.ts` | 97 | Types of the Element Call (EC) bridge. They mirror src-tauri/src/matrix/ec.rs (serde camelCase). |  |

### `src/lib/api/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `komutlar.ts` | 374 | The ONLY place that calls invoke(). Every Rust command gets one typed wrapper here. |  |
| `olaylar.ts` | 96 | The ONLY place that calls listen(). Each backend event gets a typed subscription that returns an unsubscribe function. |  |
| `tipler.ts` | 986 | TypeScript types mirroring the Rust DTOs EXACTLY (serde rename_all = "camelCase"). |  |

### `src/lib/`

| Dosya | Satır | Ne yapar | Props |
|---|---|---|---|
| `adEslesme.ts` | 25 | Matching a typed word against a name, shared by the launcher and the search in the chat list, so both find the same chats. |  |
| `alt-yer.ts` | 72 | Measures the total height of fixed bottom bars ([data-alt-cubuk]) and writes it to --alt-yer, |  |
| `aramaDuzeni.ts` | 59 | The shape of the advanced search, without storage or screen, so it can be tested: which filter buttons and which sections of results |  |
| `asagiKaydir.ts` | 327 | Swipe-down-to-dismiss Svelte action for bottom-rising sheets and full-screen overlays on phones. |  |
| `benAlt.ts` | 12 | Which lazy screen a settings page is. Shared by the phone (Ben.svelte slides it over the list) and wide windows (App.svelte puts it on |  |
| `bildirim-sistem.ts` | 94 | System notifications, UI side: permission helpers, the "tapped a notification" route, the foreground / background report and the |  |
| `capa.ts` | 233 | Anchor tracker and popover positioning for desktop sheets and palettes. |  |
| `ciftDokun.ts` | 31 | Double tap on a message: two taps within 280ms, at most 24px apart. Links, buttons and media inside the message keep their own tap. |  |
| `derinlik.ts` | 67 | The scenery's depth, as from a train window: when the mouse moves, near things shift a few pixels and far ones hardly at all; the sky stands |  |
| `disAc.ts` | 63 | Opening a web address. On Android the native bridge (RubyBaglanti, MainActivity.kt) does it: a browser tab inside the app (Custom Tab, the |  |
| `dokunma.ts` | 227 | The tactile layer: ONE mechanism for every tappable thing (design 22/10), installed once with `dokunmaBaslat()`. |  |
| `ertele.svelte.ts` | 149 | Deferred-mount and progressive-list helpers so heavy content never blocks the opening animation's first frames. |  |
| `fareGezinme.ts` | 110 | Desktop mouse navigation and native context-menu suppression: |  |
| `fareOynadi.ts` | 26 | Did the hand move the mouse, or did the list move under a mouse that lies still? Browsers send a pointermove for both. Lists that |  |
| `gecis.ts` | 259 | Screen transition for the room (and Ben sub-pages): the whole page slides in from the right edge, going back is the reverse (the page |  |
| `geriKaydir.ts` | 136 | Swipe right anywhere to go back: the page follows the finger 1:1, the page under it (`altta`) comes along from -25%, and on release it |  |
| `gruplama.ts` | 17 | One grouping rule for every message list (room timeline, palette preview), so the same conversation never looks different |  |
| `hareket.ts` | 25 | Motion tokens read from JS. The CSS minifier of the release build rewrites `280ms` as `.28s`, so a bare parseFloat() gave 0.28 ms and |  |
| `hesapSayfasi.ts` | 24 | The account's own web page (MSC4191). On an OAuth server (matrix.org + MAS) sessions, password and e-mail exist only there; `action` opens the |  |
| `kaydir.ts` | 168 | Keeps the selected row of a list in view while the keys walk through it, gliding instead of jumping. One place for it: the launcher, the chat list, |  |
| `kaydirYanit.ts` | 95 | Swipe-left-to-reply (right is "go back", see geriKaydir): a Svelte action for a message row. A leftward drag of 48px (mostly horizontal) fires `ac`; t |  |
| `kayit.ts` | 111 | Creating an account: the rules of a name and a password, and the script that carries what was typed here into the server's own page. |  |
| `kesfet.ts` | 644 | Client-side helpers for the Explore showcase: topic classification (TR + EN, case and Turkish-character insensitive), |  |
| `kisiRenk.ts` | 16 | Deterministic 1–6 gem colour index for a room or user id (djb2 hash), so the same person or room keeps one stable avatar and sender colour across scre |  |
| `klavye.ts` | 111 | Keeps the app exactly as tall as the visible area, so the composer stays above the on-screen keyboard. |  |
| `klavyeKisayol.svelte.ts` | 2414 | Desktop Vim + modeless Ctrl keyboard shortcuts: one command table drives dispatch, hint strip, help sheet and settings. |  |
| `matrisBaglanti.ts` | 162 | Single parser for Matrix links: https://matrix.to/#/... and MSC2312 matrix: URIs. |  |
| `medya.ts` | 28 | Builds URLs for the Rust `medya` URI scheme (Matrix avatar thumbnails). |  |
| `odaAdresi.ts` | 47 | The address of a room is made from its name: "Kedi Sevenler" → "kedi-sevenler". Pure, so `npm test` can run it. |  |
| `odaOlaylari.ts` | 234 | Lines about the room itself: "Elif joined", "the name is now …". Two pure parts, so `npm test` can run them: |  |
| `odaRenk.ts` | 88 | The two colours a room's picture is about, for the room's button in the chat header (OdaRengi.svelte). |  |
| `ortulu.ts` | 48 | For a big layer that stays in the page under another one (the open chat under the settings, the chat list under Explore or, on phones, under a chat).  |  |
| `pano.ts` | 23 | The clipboard. Desktop Linux goes through GTK (masaustu_linux.rs), the rest through the webview. |  |
| `pay.ts` | 15 | How far a menu may reach: the window without the clock above, the phone's own buttons below, the camera cut-out, and the on-screen keyboard. |  |
| `paylas.ts` | 39 | Structural sharing for lists the backend re-sends whole (room list, timeline). Every update arrives as fresh objects, so Svelte would |  |
| `qr.ts` | 187 | Small QR code maker (byte mode, error level M, versions 1-10 = up to 213 bytes): enough for a web address, without a package. |  |
| `renk.ts` | 17 | Readable text on any colour (WCAG relative luminance). |  |
| `selam.ts` | 15 | Which greeting the clock asks for |  |
| `seyrekYuru.ts` | 66 | Drifting pieces on a touch device. Every step of a petal makes the phone draw the whole screen anew. A CSS animation does that 120 times a second: |  |
| `surum.ts` | 30 | Versions such as "0.1.0-beta.17" and their order, by the same rules as `Surum` in guncelleme.rs. |  |
| `tekMenu.ts` | 21 | One menu at a time. The dock's buttons stay in reach while a menu stands open, so holding "Ara" used to lay the recent chats over the "+" menu (user,  |  |
| `tembel.ts` | 105 | Lazily loaded screens. The app was ONE 1.3 MB script, so every start parsed all settings pages, the call screen, the tour... even |  |
| `yaziyorBildirim.ts` | 53 | My own "typing…" notice: when to announce it, renew it and take it back. The only place that keeps this time; Rust just passes |  |
| `zaman-bicim.ts` | 58 | Small date/time formatting helpers (locale follows the app language). |  |
