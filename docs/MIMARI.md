# rubychat mimarisi

rubychat, rubyyard ailesinin Matrix istemcisidir: Tauri 2 (kabuk) + matrix-rust-sdk (Rust, ağ ve şifreleme) + Svelte 5 (arayüz).
Öncelik Android; masaüstü de çalışır. Sürüm: v0.1.0 (temel).

## Katmanlar

```
Svelte 5 arayüzü  ──invoke──▶  src-tauri/src/komutlar.rs  ──▶  src-tauri/src/matrix/*  ──▶  matrix-sdk / matrix-sdk-ui
       ▲                                                                                          │
       └──────────────── listen: "odalar-guncellendi" · "esitleme-durumu" · "zaman-guncellendi" ◀──┘
```

- Arayüz yalnızca `src/lib/api/komutlar.ts` içinden `invoke`, yalnızca `src/lib/api/olaylar.ts` içinden `listen` çağırır.
  Veri tipleri `src/lib/api/tipler.ts` ile `src-tauri/src/tipler.rs` arasında BİREBİR aynıdır (camelCase); biri değişirse ötekisi de değişir.
- Hatalar tek türdür (`hata.rs`): `{ tur, mesaj }`. Arayüz `tur`a göre Türkçe metin seçer (`hata.<tur>` anahtarı).
- Durum: `durum.rs` içindeki `AppState` (aktif `Client`, `SyncService`, açık zaman çizelgeleri, arka plan görevleri).

## Rust modülleri (`src-tauri/src/`)

| Dosya | Görev |
|---|---|
| `lib.rs` | Tauri kurulumu, komut kaydı |
| `komutlar.rs` | `#[tauri::command]` katmanı; yalnızca `matrix::*` çağırır |
| `matrix/oturum.rs` | Şifreyle giriş, oturumu diske yazma/geri yükleme, çıkış, belirteç yenileme izleyicisi |
| `matrix/esitleme.rs` | Eşitleme: sliding sync (`SyncService`) ya da klasik `sync` yedeği; oda listesi yayıncısı |
| `matrix/odalar.rs` | `Room` → `OdaOzeti` dönüşümü, sıralı liste; "bu bir özel sohbet mi" kuralı (`dm_mi`, `dm_kisisi`) yalnızca burada |
| `matrix/zaman.rs` | `Timeline`: aç, akıt, eski/yeni sayfa, eski bir mesaja atla ve geri dön, gönder, düzenle, sil, tepki, okundu; SDK öğesi → `ZamanOgesi` eşlemesi |
| `matrix/onyukle.rs` | Açılması muhtemel odaların çizelgelerini önceden kurar, o odalara abone olur |
| `matrix/eylemler.rs` | Mesaj eylemleri: tepki, silme, düzenleme, "yazıyor", sabitleme, anket, iletme, çıkartma gönderme, varlık durumu (komutlar burada; çizelge işi `zaman.rs`te) |
| `matrix/paketler.rs` | MSC2545 özel emoji / çıkartma paketleri (oda, kişisel, `emote_rooms`), ham JSON olarak |
| `matrix/alanlar.rs` | Alanlar (`m.space`): üst düzey liste (`SpaceService`), bir alanın çocukları (`SpaceRoomList` = `/hierarchy`), katılma, bağlantı/adres önizleme, taşınan odanın yenisine geçme |
| `matrix/oda_kurali.rs` | Odanın kuralları tek yerde: kim girebilir, üyeler ne yapabilir, hangi sunuculardan ulaşılır (`via`) |
| `matrix/olusturma.rs` | Oda ve alan oluşturma: tek komut (`oda_olustur`), her ayar oluşturma isteğinin içinde; adres boş mu (`adres_uygun`) |
| `matrix/alan_yonetimi.rs` | Oda/alan ayarları (ad, konu, avatar, adres, katılma kuralı, geçmiş, dizin, izinler), alana oda ekleme/çıkarma/öne çıkarma |
| `matrix/uyeler.rs` | Üyeler, davet, çıkarma, yasak, yetki, ortak odalar, ayrılmanın bedeli (`ayrilma_bilgisi`) |
| `matrix/istekler.rs` | Bekleyen davetler, katılma isteklerim, odama girmek isteyenler |
| `matrix/engelleme.rs` | Engellenenler (`m.ignored_user_list`) ve mesaj şikâyeti |
| `matrix/bildirim_modu.rs` | Oda başına bildirim modu (push kuralları) ve süreli sessiz. Kurallar SDK'dan okunur ama doğrudan yazılır: SDK isteklerini son eşitlemeye bakarak kurar, art arda iki değişiklikte ikincisi kaybolurdu |
| `matrix/taslak.rs` | Yarım kalan yazılar; SDK'nın şifreli deposunda, oda başına |
| `matrix/onay.rs` | Sunucunun şifreyle onay istediği işlemler (UIA), tek yerde |
| `matrix/arama.rs` | 1:1 sesli arama sinyalleşmesi: TURN bilgisi, `m.call.*` gönder, gelen olayları `arama-olayi` ile ilet |
| `matrix/sifreleme.rs` | Uçtan uca şifreleme: çapraz imza kurulumu, SAS emoji doğrulaması, kurtarma anahtarı (gizli depo + yedek), `sifreleme-durumu` / `dogrulama-guncellendi` olayları |
| `gizli_depo.rs` | `GizliDepo` trait'i: masaüstünde `keyring` (anahtarlık), Android'de Keystore (JNI → `GizliKasa.kt`) |
| `medya.rs` | `medya` URI şeması: mxc avatar küçük resimleri (96px kare kırpma, SDK'nın disk önbelleği), mesajlardaki resim ve dosyalar |
| `medya_sunucu.rs` | Yalnızca Linux: gelen video ve sesleri oynatıcıya `http://127.0.0.1:<port>/<gizli>/` üzerinden verir (WebKitGTK'nın oynatıcısı `medya` adresini açmaz, blob'u ara sıra bozuk okur) |

### Oturum saklama
`app_data_dir/oturum.json` (sunucu adresi + gizli bilgilerin nerede durduğu: `gizli`) + `app_data_dir/depo/` (SQLite: durum, şifreleme
anahtarları, olay önbelleği; rastgele parolayla şifreli). **Parola ve belirteçler** (`MatrixSession`) tek JSON olarak `GizliDepo` içinde
"oturum" anahtarıyla saklanır: Linux Secret Service / macOS Anahtar Zinciri / Windows Kimlik Bilgisi Yöneticisi (`keyring` 3, MIT/Apache) ve
Android Keystore (AES-256-GCM anahtarı Keystore'dan çıkmaz; şifreli metin `filesDir/gizli/` altında). Arka uç çalışma anında başarısızsa
(ör. Secret Service yok) eski dosya yedeği kullanılır, uyarı günlüğe yazılır ve Ben ekranı "Gizli bilgiler dosyada tutuluyor" notunu gösterir
(`Ben.gizliDepo = "dosya"`). Eski, gizli bilgi içeren `oturum.json` bir sonraki açılışta arka uca taşınır (taşıma) ve gizli alanlar dosyadan silinir.
Dosyaya ve arka uca yalnızca `Kayit` (`matrix/oturum.rs`) dokunur.
**Android notu:** `gizli_depo.rs` içindeki `android` modülü + `GizliKasa.kt` bu makinede yalnızca tip denetiminden geçti (jni 0.21 ile ayrı
bir deneme crate'inde); gerçek cihazda/emülatörde ÇALIŞTIRILMADI. Kotlin sınıfı `Context.getClassLoader().loadClass` ile bulunur
(yerel iş parçacığında `FindClass` uygulama sınıflarını görmez). Çalışmazsa Rust dosya yedeğine düşer, uygulama yine açılır.

### Eşitleme
Sunucu sliding sync (MSC4186) bildiriyorsa `matrix-sdk-ui::SyncService` kullanılır (çevrimdışı kip açık); aksi hâlde `client.sync()` döngüsü.
İki kipte de oda listesi, istemcinin oda deposundan yeniden kurulur ve saniyede en çok ~5 kez yayınlanır.

### Zaman çizelgesi (2026-12-22'de yeniden yazıldı)
Şifreli odalarda SDK mesajı kendisi şifreler; çözülemeyen mesaj `sifre_cozulemedi` olarak gelir.

**Arka uç** (`matrix/zaman.rs`, `durum.rs`): açık odanın `canli` yeri (en yeni mesajlar) ve gerekirse bir `eski_yer`i (atlamayla açılan yer) vardır.
Her yerin bir yayın görevi olur: önce `zaman-guncellendi` (bütün liste, en çok `ILK_LISTE` öğe), sonra `zaman-fark` (yalnızca değişen).
- Yayın görevi **ağı hiç beklemez**: yüklenen sayfa ne gelen mesajı ne benimkini bekletir. Komutlar göreve `YayinIstegi` yollar.
- Eski bir mesaja atlama = tek `/context` isteği (`olaya_git`, çevresiyle `YER_CEVRE` mesaj); oradan `geri_sayfala` / `ileri_sayfala` ile gezilir,
  `canliya_don` en yeniye döner. Eskiden atlama, araya giren bütün sayfaları sırayla indiriyordu.
- Oda açıkken ve ön yüklemede sunucuya abone olunur (`set_room_subscriptions`): kapalıyken kalabalıklaşan oda boşluksuz açılır.

**Ön yükleme** (`matrix/onyukle.rs`, `durum/onYukle.svelte.ts`): arayüz odaları puanlar (ziyaret sıklığı 5 günde yarılanır + okunmamış / bahsedilme /
sabit), en çok 12 oda sıcak tutulur. Mobil veride en iyi 4'ü ağa çıkar; düşük pilde ve veri tasarrufunda hiçbiri. Cihazdaki mesajlar her zaman hazırlanır.

**Arayüz** (`durum/zaman.svelte.ts` listeyi tutar, `durum/cizelge.svelte.ts` ne çizileceğine karar verir):
- Sayfada listenin yalnızca bir dilimi durur; satırlar kare başına en çok `KARE_PAYI` ms'lik avuçlarla eklenir, uzaktakiler kaldırılır.
- Eski mesajlar, çizilmemiş `STOK` mesaj kalmışken istenir: yukarı kaydıran yer tutucuya değil mesaja varır.
- Her değişiklik tek yoldan geçer: liste değişir → çapa satır ölçülür → sayfa çizilir → görünüm çapaya / en yeniye / atlamanın hedefine konur;
  hepsi boyamadan önce. Bütün satırlar değişince Svelte etkiyi satırları yazmadan önce çalıştırır; `#yerlestir` bu yüzden satırları bekler (`#sayfada`).
- Saf kısımlar `zamanListe.ts` ve `gunler.ts`te, `npm test` ile denenir. Son görülen odaların son 80 öğesi bellekte durur (yalnızca bellekte).

Ölçüm (vitrin, 600 eski mesaj, 800 ms yapay ağ gecikmesi, 375×812, Firefox): açılış 65 ms; 6 saniyelik hızlı kaydırmada boş kare 0, sıçrama 0,
uzun görev yok; 481 mesaj öncesine atlama 830 ms (800'ü gecikme), dönüş 60 ms. Önceki sürüm aynı kaydırmada 30 boş kare, 193 px'e varan sıçrama ve
132 ms'lik takılma veriyordu. Yeniden denemek için: `/?vitrin&gecmis=600&gecikme=800&yerel=20`.

## Arayüz (`src/`)

- `lib/durum/*.svelte.ts`: Svelte 5 rune durumları (oturum, odalar, zaman, gezinme, bildirim).
- `lib/ekranlar/`: Giris, Sohbetler, Oda, Alanlar + AlanGorunumu, Ben.
- `lib/bilesenler/`: Avatar, Ikon, SohbetSatiri, MesajBalonu, YazmaAlani, AltMenu (telefon), Ray (geniş), Bildirim.
- `lib/i18n`: `t()`; yalnızca Türkçe şimdilik, İngilizce için `tr.ts` aynı anahtarlarla kopyalanır.
- `styles/tokens.css`: rubyyard tasarım değişkenleri. Renk ve süre YALNIZCA bunlarla kullanılır.
- Düzen: telefon (≤800px) tek ekran + alt menü; geniş ekran Ray 88px | liste 360px | oda.

## Sesli arama (1:1, v0.2)

Yalnızca klasik Matrix VoIP v1 (`m.call.invite/candidates/answer/select_answer/reject/hangup`), WebRTC webview'de; ses, video yok, grup yok
(ücretli sunucu gerekmez). Yalnızca TAM 2 üyeli odalarda arama düğmesi görünür (`OdaBilgisi.karsiKullanici`).

- **Rust** (`matrix/arama.rs`): `arama_turn_sunuculari` (`/voip/turnServer`, TTL bitimine 1 dk kalana dek önbellek), `arama_olayi_gonder`
  (tek komut, `tur` ile hangi olay), `kaydet()` gelen olay işleyicileri. Şifreli DM'de çalışır (işleyiciler çözülmüş olay alır).
  Bayat davet (yaşı > `lifetime`) iletilmez. Kendi cihazlarımızın olayları `kendi: true` ile gelir (başka cihazda yanıtlandı için).
  Sürüm-0 (party_id'siz) davetler yok sayılır.
- **Arayüz**: `lib/arama/motor.ts` (RTCPeerConnection, mikrofon, adaylar 200 ms'de bir toplu), `lib/durum/arama.svelte.ts` (durum makinesi
  bos → ariyor/caliyor → baglaniyor → bagli → bitti; 60 sn çalma zaman aşımı → `invite_timeout`; çakışmada küçük `call_id` yaşar;
  meşgulken `user_busy`; ICE `failed` ya da 8 sn `disconnected` → `ice_failed`), `ekranlar/Arama.svelte` (tam ekran / geniş ekranda kart),
  `bilesenler/AramaCubugu.svelte` (arka plandaki arama çubuğu). Arama ekranı history girdisidir: Android geri tuşu onu çubuğa küçültür.
- **Gürültü engelleme**: Ben ekranındaki anahtar + arama ekranındaki çip; `localStorage` (`rubychat.gurultuEngelleme`, varsayılan açık);
  `getUserMedia({noiseSuppression, echoCancellation, autoGainControl})`, süren aramada `track.applyConstraints`.
- **Android**: manifestte `RECORD_AUDIO` + `MODIFY_AUDIO_SETTINGS`. wry'nin `RustWebChromeClient.onPermissionRequest`i mikrofon isteğini
  kendisi Android çalışma-anı izin penceresine bağlar (Rust tarafında işleyici kaydetmedik = varsayılan: izin iste). Hoparlör/kulaklık için
  `MainActivity.kt` içinde küçük `RubySes` köprüsü (`addJavascriptInterface`; `AudioManager`, `MODE_IN_COMMUNICATION`); köprü yoksa (masaüstü)
  düğme gizlenir.
- **Zaman çizelgesi**: `m.call.invite` tek sistem satırı olur ("Sesli arama · 3 dk", "Cevapsız arama", "Arama reddedildi"). Sonuç, canlı
  görülen answer/reject/hangup olaylarından `AppState.arama_gecmisi`nde (YALNIZCA bellekte) tutulur; görülmeyen eski aramalar yalnızca "Sesli arama" yazar.

## Uçtan uca şifreleme (v0.3)

Amaç: kullanıcı elle anahtar ya da başka istemci kurmadan şifreli odaları gündelik kullanabilsin. Her şey `matrix/sifreleme.rs`te; arayüz
durumu `lib/durum/sifreleme.svelte.ts`, sayfalar `bilesenler/SifrelemeKatmani.svelte` (+ `AltSayfa`, `GuvenlikSatiri`, `EmojiIzgara`).

**Durum olayları**
- `sifreleme-durumu` (`SifrelemeDurumu`): `caprazImza` (hazir / yok / bekliyor), `cihazDogrulandi`, `yedek` (acik / kapali / yukleniyor),
  `kurtarma` (hazir / eksik / kapali / bilinmiyor), `parolaGerekli`. Kurtarma / yedek / doğrulama akışlarına abone olan `izleyici` ve
  20 sn'den 10 dakikaya uzayan nabız yayınlar; yalnızca gerçek değişiklikte. `sifreleme_durumu` komutu anlık görüntü verir.
- `dogrulama-guncellendi` (`DogrulamaDurumu`): `asama` (yok, istek_gonderildi, gelen_istek, hazir, emoji, onay_bekleniyor, bitti, iptal),
  `digerCihaz`, `emojiler` (7: `simge` + İngilizce `ad`; Türkçe adlar `i18n/emoji-tr.ts`), `neden`.

**Akışlar**
1. *Çapraz imza*: girişte/geri yüklemede `capraz_imza_hazirla` `bootstrap_cross_signing_if_needed(None)` çalıştırır (hesapta kimlik varsa hiçbir
   şey yapmaz). Sunucu UIA isterse ve şifre akışı varsa `parolaGerekli` olur; arayüz "parola" sayfasında şifreyi sorar, `capraz_imza_kur(parola)`
   bir kez kullanır (saklanmaz, günlüğe yazılmaz). Sunucu şifre kabul etmiyorsa (OAuth/MAS) açıklayıcı hata gösterilir.
2. *Cihaz doğrulama (SAS emoji)*: `dogrulama_baslat` kendi kimliğimize `request_verification()` gönderir (öteki cihaz Element vb. kabul eder); SAS'ı
   isteği biz yaptıysak biz başlatırız. Gelen istek (`ToDeviceKeyVerificationRequestEvent`, yalnızca kendi kullanıcımızdan, 10 dk'dan yeni) "gelen_istek"
   olur ve sayfayı açar; `dogrulama_kabul_et`. Emojiler → `dogrulama_onayla` ("Eşleşiyor") / `dogrulama_eslesmiyor`; `dogrulama_iptal` iptal eder ve sıfırlar.
   Yalnızca SAS emoji desteklenir (QR yok). Başkalarını doğrulama yok.
3. *Kurtarma*: `kurtarma_olustur` → `recovery().enable()` (gizli depo + yedek) ve YENİ anahtarı döndürür; arayüz tek bir kez gösterir, "Kopyala" +
   zorunlu "güvenli yere kaydettim" onayıyla; anahtar hiçbir yerde saklanmaz. `kurtarma_kurtar(anahtar)` → `recovery().recover()`: çapraz imza
   anahtarları içe aktarılır (cihaz doğrulanır) ve istemci `BackupDownloadStrategy::OneShot` ile ayarlı olduğundan yedek anahtarı gelince TÜM eski oda
   anahtarları indirilir; zaman çizelgesi çözemediği mesajları yeniden dener. `recover_and_fix_backup` BİLEREK kullanılmaz (uyuşmazlıkta eski yedeği siler).
4. *Çıkış uyarısı*: `kurtarma != hazir` ise Ben'deki "Çıkış yap" önce "Kurtarma anahtarın yok…" sayfasını gösterir ("Önce anahtar oluştur / gir" ya da "Yine de çık").
   Çıkış, anahtar yedeğinin bitmesini en çok 30 sn bekler (`yedek_bitsin`): anahtarı oluşturup hemen çıkanın geçmişi kilitli kalmasın.
5. *Arayüz*: Ben › Güvenlik (cihaz doğrulama, kurtarma anahtarı, anahtar yedeği, gizli bilgilerin yeri); Ben sekmesinde (alt menü ve ray) cihaz doğrulanmamış
   ya da kurtarma eksikse vurgu renginde nokta; ilk girişte (cihaz başına bir kez, `localStorage`) eksik varsa "Şifrelemeyi tamamla" sayfası ("Sonra" ile
   geçilir, nokta kalır); çözülemeyen mesajda kurtarma `eksik` ise "Kurtarma anahtarı gir" bağlantısı.

**Sınanmayanlar / yapılacaklar**
- Gerçek sunucu olmadan yazıldı: hiçbir akış (bootstrap, SAS, enable/recover, gelen istek) canlı hesapla denenmedi; yalnızca derleme + sahte Tauri köprüsüyle arayüz görünümü.
- Android Keystore köprüsü cihazda çalıştırılmadı (yukarıya bak).
- Cihaz bulunamayan hesapta "Başka cihazla doğrula" istek gönderir ve bekler; `has_devices_to_verify_against` ile önceden uyarmak yapılabilir.
- Sunucuda yedek varken `enable()` `BackupExistsOnServer` verir: arayüz şimdilik genel şifreleme hatası gösterir (anahtar gir yolu kullanılmalı).
- Odalarda kullanıcı doğrulama / cihaz listesi / "güvenilmeyen cihaz" uyarıları, QR doğrulama ve anahtar dışa aktarma henüz yok.

## Mesaj araması (`matrix/dizin.rs`, `src/lib/arama-mesaj/`)

- Yerel tam metin dizini: **tantivy 0.26** (`<veri>/arama-dizini`, çıkışta silinir). Alanlar: `olay_id`, `oda_id`, `gonderen`, `gonderen_ad`, `zaman` (hızlı alan), `govde` ("tr" çözümleyicisi: küçük harf + Türkçe katlama ı/ş/ğ/ü/ö/ç + ASCII katlama).
- Besleme: (1) canlı: `add_event_handler` ile eşitlemenin getirdiği çözülmüş mesajlar (düzenleme = gövde değişir, silme = dizinden çıkar); (2) doldurma: `Room::messages` ile odaları geriye yürüyen yavaş arka plan görevi, ilerleme `ilerleme.json` (commit'ten sonra yazılır), oda başına 20 000 olay sınırı.
- Tek yazıcı iş parçacığı (15 MB bellek, 200 belge / 2 sn'de commit). Arama `spawn_blocking`; son sözcük önek sayılır (yazdıkça sonuç). Vurgu parçaları Rust'ta hesaplanır (`MesajParcasi`).
- Komutlar: `mesaj_ara`, `dizin_durumu`, `olaya_git` (açık odanın çizelgesine olay girene dek geriye sayfalar).
- Arayüz kendi klasöründe, yerleşimden bağımsız: `MesajAramaSonuclari` (sorgu → liste), `OdaAramasi` (oda başlığı düğmesi + katman + sonuca atlama), `durum.svelte.ts`, `vurgula.ts`.

## Medya şeması (`medya`)

`medya://localhost/<sunucu>/<medyaId>?b=96` (Android/Windows: `http://medya.localhost/...`). `lib/medya.ts` doğru biçimi kurar ve boyutu
2x ekrana göre 48'in katına yuvarlar. Rust `get_media_content(thumbnail, Crop)` ile indirir; SDK medya önbelleği diskte tutar. CSP `img-src`
`medya:` ve `http://medya.localhost` içerir. Avatar bileşeni hata/yüklenirken baş harfe düşer.

## Arayüz notları (v0.2)

- Telefonda oda, listenin üstüne sağdan kayar (`lib/gecis.ts`, süre/eğri token'larından; az harekette kapalı); açılış `history.pushState`,
  Android geri tuşu `popstate` ile kapatır.
- Klavye: `interactive-widget=resizes-content` + `lib/klavye.ts` (`visualViewport` → `--gorunen-yukseklik`).
- Zaman çizelgesi: gün gruplu yapışkan tarih hapı, 5 dk gönderen gruplama, "Yeni mesajlar" ayırıcısı (SDK okundu işareti; oda açıkken
  kilitlenir, okundu bildirimiyle `FullyRead` de ilerler), "aşağı in" düğmesi (+ sayı), gönderiliyor (saat), gönderilemedi → `mesaj_yeniden_dene`.
- `EsitlemeSeridi`: `esitleme-durumu` çevrimdışı/hata iken başlık altında sarı şerit. Sohbetler: göreli zaman, okunmamışta kalın ad/önizleme, `@` rozeti.

## Genişletme noktaları

1. **SSO / OIDC girişi**: `oturum.rs` içindeki `sifreyle_giris` "istemci kur → doğrula → kaydet" biçimindedir; yeni yöntem yalnızca
   "doğrula" adımını değiştirir (`matrix_auth().login_sso` ya da `client.oidc()`), `istemci_kur` ve `Kayit::kaydet` aynen kullanılır.
   Giriş ekranındaki devre dışı SSO düğmesi hazır. rubyyard hesabıyla tek oturum açma bu yoldan gelecek (rubyyard tarafında OIDC sağlayıcı gerekir).
2. **Anahtarlık**: YAPILDI (yukarıdaki "Oturum saklama"; `GizliDepo` trait'i). Yeni bir arka uç = `GizliDepo` uygulaması + `varsayilan()`.
3. **Anlık bildirim**: Android'de UnifiedPush (tercih; Google'sız) ya da FCM; sunucuda pusher (`client.pusher()`), uygulamada Tauri mobil eklentisi.
   Şifreli odalarda bildirim içeriği için bildirim istemcisi (matrix-sdk-ui `NotificationClient`) kullanılır.
4. **Cihaz doğrulama**: YAPILDI (yukarıdaki "Uçtan uca şifreleme"). Sırada: QR doğrulama, başkalarını doğrulama.
5. **Medya**: `Timeline::send_attachment`, `Media` API'si; depolama ve küçültme rubyyard'ın `yukleme` mantığına benzer. Şimdi resim yalnızca etiketle gösterilir.
6. **Alanlar (Spaces)**: YAPILDI (aşağıdaki "Mesajlaşma özellikleri ve Alanlar").
7. **1:1 görüşme**: YAPILDI (yukarıdaki "Sesli arama"). Sırada: görüntülü arama (aynı motor + video izi).
8. **Grup görüşmesi** (sonra): MatrixRTC + LiveKit (`m.rtc.*`); LiveKit sunucusu gerekir (ayrı maliyet).
9. **rubyyard bağlantısı**: rubyyard SSO ve rubyyard topluluklarıyla Matrix odaları arasında köprü (konu ↔ oda).

## Bilinen eksikler (v0.1.0)

(Eski not; çoğu sonradan eklendi.) Mesajlaşma özellikleri için aşağıdaki "Mesajlaşma özellikleri ve Alanlar" bölümüne bak. Sliding sync olmayan sunucuda zaman çizelgesi SDK'nın yedek yoluna bağlıdır (gerçek sunucuda sınanmadı).

## Yapılacaklar (v0.2'den)

- Arama zil sesi yok (ses dosyası yok); yalnızca titreşim (`navigator.vibrate`) ve arayüz. Anlık bildirim olmadan uygulama kapalıyken gelen arama çalmaz.
- Mesajdaki bağlantılar düz metin: tauri opener eklentisi yok; eklenince "bağlantıyı aç" onayıyla bağlanacak.
- Arama sonucu geçmişi yalnızca bellekte (yeniden başlatınca eski aramalar "Sesli arama" olur); kalıcı yapmak için veritabanı ya da `m.call.hangup`ları geri sayfalama sırasında okumak gerekir.
- Sürüm-0 (eski istemci) davetleri desteklenmiyor. Birden çok cihazımız aynı anda çalarsa "başka cihazda yanıtlandı" mantığı gerçek sunucuda sınanmadı.
- Hoparlör köprüsü (`RubySes`) ve mikrofon izni akışı gerçek Android cihazda sınanmadı.


## Mesajlaşma özellikleri ve Alanlar (2026-11-23)

**Durum: KODLANDI, DERLENMEDİ / cihazda denenmedi.** `npx svelte-check` 0 hata, `npx vite build` tamam; Rust yalnızca `rustfmt` ile söz dizimi
denetiminden geçti (cargo çalıştırılmadı). Kullandığımız her SDK API'si ruma/matrix-sdk kaynağında doğrulandı (liste: bu işin raporunda).

### Alanlar (Spaces)
- `OdaOzeti.alan` (`Room::is_space()`): alanlar sohbet listesinde GÖRÜNMEZ (`odalar.gorunen` süzer), "Alanlar" sekmesinde görünür.
- `alanlari_al` (üst düzey katılınmış alanlar, `SpaceService::top_level_joined_spaces`), `alan_icerigi` (bir alanın doğrudan çocukları,
  `SpaceRoomList::paginate` = sunucunun `/hierarchy`si; katılınmayan odalar da ad / konu / üye sayısıyla gelir), `alana_katil`
  (`join_room_by_id_or_alias` + `m.space.child`ın `via` sunucuları). `SpaceService` oturum başına bir kez kurulur (`AppState.alan_servisi`).
- Arayüz: `Alanlar.svelte` (liste; önce oda listesinden, sonra grafikle inceltilir), `AlanGorunumu.svelte` (bir alanın içi), `AlanSatiri.svelte`,
  `durum/alanlar.svelte.ts` (alan yığını; her düzey bir geri tuşu katmanı). Katılınmış oda `gezinme.odaAc(id, true)` ile sekme değişmeden açılır
  (geri → o alana döner). Alt alan aynı görünümü bir düzey derinde açar. Çevrimdışı / sunucu hatası: maskotlu hata durumu + "Tekrar dene".
- **Siyah ekran güvencesi**: `zaman::ac` alanı `Hata::OdaTuru` ("oda_turu") ile reddeder; `Oda.svelte` tamamı `<svelte:boundary>` içinde (çizim hatası →
  maskotlu hata + geri), 15 sn zaman aşımı → hata durumu, `zaman.hata` → hata durumu.

### Zaman çizelgesi ve eylemler
`ZamanOgesi`ye eklenenler: `html`, `duzenlendi`, `tepkiler`, `yanit`, `okuyanlar`, `anket`, `silinebilir`, `sabit`, `duzenlenebilir`; yeni türler
`silindi`, `cikartma`, `anket`. `ZamanGuncelleme`ye `sabitler` + `sabitleyebilir`. Yeni olay `yaziyor-guncellendi`. Hepsi `tipler.rs` ↔ `tipler.ts` birebir.
- **Tepki**: `Timeline::toggle_reaction`; tepkiler SDK'nın topladığı hâliyle (anahtar → kişiler) gelir. `TepkiSatiri` (dokun = aç/kapat, uzun bas = kimler),
  `TepkiCubugu` (menü üstünde hızlı çubuk + "+" tam emoji seçici).
- **Sil**: `Timeline::redact`; `silinebilir` = kendi mesajım ya da güç düzeyim yetiyorsa (`user_can_redact_*`). Silinen mesaj "Bu mesaj silindi" satırı olarak kalır.
- **Yanıt**: `Timeline::send_reply`; alıntı `in_reply_to` ayrıntısından (SDK getirmediyse görev `fetch_details_for_event` ister). Alıntıya dokunmak
  `lib/arama-mesaj/atla.ts` (arama atlamasıyla aynı adımlar: satırı bul → `olaya_git` → kaydır + vurgula). Sağa 48px kaydırma = yanıtla (`lib/kaydirYanit.ts`).
- **Düzenleme**: `Timeline::edit(EditedContent::RoomMessage)`; yalnızca kendi metin mesajım. "düzenlendi" etiketi.
- **Emoji seçici**: `EmojiSayfasi` (kategoriler, Türkçe + İngilizce arama, "Son" = `localStorage`), veri `lib/emoji/veri.ts` (paket yok, ~560 emoji).
- **Özel emoji ve çıkartma (MSC2545)**: `paketler.rs` ham JSON okur: `m.room.image_pack` + `im.ponies.room_emotes`, `m.image_pack` + `im.ponies.user_emotes`,
  `m.image_pack.rooms` + `im.ponies.emote_rooms`. Sliding sync bu özel durum olaylarını İSTEMEZ (`required_state` listesinde yok), bu yüzden depoda yoksa
  `GET /state` ile sunucudan alınır (2000 üyeden büyük odalarda atlanır; arayüz 5 dk önbellekler). `m.sticker` gönderme: `cikartma_gonder`; alınanlar balonsuz resim
  (`CikartmaGorsel`, `medya://localhost/m/<id>`). Satır içi özel emoji: gelen HTML'deki `<img data-mx-emoticon src="mxc://…">`; gönderirken `:kisakod:` → aynı etiket.
  Önizlemeler `medya://…?b=…&o=1` (oranı koruyan küçük resim; `o=1` Rust'ta `Method::Scale`).
- **Biçimli mesaj**: matrix-sdk/ruma'da `markdown` özelliği KAPALI (açmak yeni crate `pulldown-cmark` getirirdi), bu yüzden `lib/bicim/markdown.ts` küçük bir çevirici:
  **kalın**, *italik*, ~~çizili~~, `kod`, ```blok```, [bağlantı](url), ||spoiler||, `> alıntı`. `body` kullanıcının yazdığı metin, `formatted_body` HTML
  (`RoomMessageEventContent::text_html`). Alınan HTML: `lib/bicim/temizle.ts` DOMParser (etkisiz belge) → yalnızca beyaz listedeki etiket / özniteliklerden jeton ağacı →
  `BicimDugum.svelte` normal Svelte işaretlemesiyle çizer (`{@html}` / innerHTML YOK). matrix.to kullanıcı / oda bağlantıları hap (pill) olur; kullanıcı kartını açar.
- **Yazıyor**: `Room::typing_notice` (SDK ~4 sn'de bir isteğe seyreltir; arayüz ayrıca 3 sn seyreltir, 5 sn sessizlikte durdurur); gelenler
  `Room::subscribe_to_typing_notifications`, çizelge görevinin `select!`inde → `yaziyor-guncellendi`.
- **Okundu**: çizelgenin `read_receipts()`i. 1:1'de benim mesajlarım karşı kişinin okuduğu mesaja kadar çift tik; ≤12 üyeli grupta mesajın altında minik avatarlar.
  (Okundu GÖNDERME zaten `okundu_isaretle` ile vardı.)
- **Sabit mesajlar**: `Room::pin_event` / `unpin_event` (`m.room.pinned_events`), `Room::pinned_event_ids`; `sabit_mesajlar` metinleri çizelgeden, yoksa
  `load_or_fetch_event`ten getirir. `SabitCubugu` odanın üstünde, dokunmak mesaja atlar ve sonrakine ilerler.
- **Anket**: SDK çizelgesi yalnızca `org.matrix.msc3381.poll.*` (kararsız) biçimini üretir / toplar; gönderme / oy / bitirme de o biçimde. `AnketKarti`, `AnketOlustur` ("+" menüsü).
  `m.disclosed` (açık sonuç) / `m.undisclosed`, tek / çoklu seçim.
- **İlet**: `mesaj_ilet` mesajın `MessageType`ını başka odanın gönderim kuyruğuna koyar (medya aynı `MediaSource`la, yeniden yükleme yok). Anket / çıkartma iletilmez.
- **Varlık**: `varlik_durumu` (`GET /presence/{user}/status`) DM başlığında bir kez sorulur; sunucu kapalıysa hiçbir şey çizilmez. Canlı DEĞİL.

### Bilinen sınırlar
- Mention gönderme (`m.mentions`) yok; metindeki `@kişi` yalnızca düz metindir (alınan matrix.to bağlantıları hap olur).
- Sabit çubuğu ve tepki kimleri canlı güncellenir ama sabit metinleri yalnızca kimlik kümesi değişince yeniden getirilir.
- Özel emoji tepkisi (anahtar mxc://) gösterilir ama tepki olarak GÖNDERİLEMEZ (seçici tepki kipinde yalnızca standart emoji).
- Thread (konu) yanıtları ayrı çizelge olarak gösterilmez; `m.thread` ilişkili mesajlar normal yanıt gibi çıkar.

## Aramalar: Element Call (2026-11-23, KODLANDI, DERLENMEDİ / denenmedi)

Element X'in yaptığı gibi: **Element Call (EC) bir `<iframe>` içinde çalışır, Matrix tarafını matrix-sdk `WidgetDriver` yürütür.** Araştırma: `docs/arastirma/element-call.md`.

```
Svelte EcKatman (iframe: ec://localhost/element-call/index.html#?...)
   │ postMessage ▲                       src/lib/arama-ec/ec.svelte.ts  (süzgeç: fromWidget istek / toWidget yanıt)
   ▼             │ ec-gelen (olay)
 ec_gonder ──▶ Rust matrix/ec.rs ──▶ WidgetDriver::run(room, EcYetkileri)  ──▶ Matrix (oda olayları, OpenID, gecikmeli olaylar, to-device)
```

- **Rust (`src-tauri/src/matrix/ec.rs`)**: `ec_ac(oda_id, tur: baslat|katil, sesli_mi, dm_mi, ust_url, tema, yedek)` URL'yi kurar
  (`VirtualElementCallWidgetProperties/Config` + `generate_webview_url`; intent Element X gibi: `start_call` / `join_existing` / `*_dm` / `*_dm_voice`;
  `echoCancellation`/`noiseSuppression` URL'ye eklenir; Android'de `controlledAudioDevices`), `WidgetDriver::run`'ı görevde başlatır. `ec_gonder`, `ec_kapat`,
  `ec_aktif_aramalar`, `ec_sunucu_destekliyor` (MatrixRTC arka ucu var mı: `Client::discover_rtc_transports`). Olaylar: `ec-gelen`, `ec-bitti`, `ec-arama-durumu`.
  Aynı anda tek arama; çıkışta (`cikis`) kapatılır. Yetki listesi (`EcYetkileri`) matrix-sdk'da yok, FFI'daki `get_element_call_required_permissions` ile aynıdır.
- **Paketleme**: `@element-hq/element-call-embedded@0.28.2` (npm, devDependency, AGPL-3.0 seçeneği) `vite.config.ts` ile `public/element-call/` içine kopyalanır
  (git'e girmez) ve `ec` URI şemasıyla (`ec://localhost` Linux/macOS, `http://ec.localhost` Android/Windows) **kendi CSP'siyle** sunulur
  (uygulamanın CSP'si EC'yi bozardı). EC `index.html`'ine `public/ec-kopru/kopru.js` enjekte edilir (ses çıkışı için `window.controls` köprüsü).
  Yüklenmezse (15 sn `content_loaded` yok) bir kez `https://call.element.io/` yedeğiyle denenir (`EC_YEDEK_URL`, `ec.rs`); o da olmazsa hata ekranı.
- **Svelte (`src/lib/arama-ec/`)**: `ec.svelte.ts` (durum + köprü), `EcKatman` (tam ekran katman; geri/Escape = küçült, kapatmaz; iframe takılı kalır),
  `EcCubuk` (yeşil çubuk + kapat), `EcKatilSeridi` ("Katıl" şeridi: açık odada süren arama ya da çalan DM), `ses.ts` (Android köprüsü).
  Giriş noktası: `arama.ara()` (`durum/arama.svelte.ts`): DM = sesli, grup odası = görüntülü. MatrixRTC yoksa/başlamazsa DM'de **eski 1:1 WebRTC** (VoIP v1) yedek
  olarak kalır (MatrixRTC bilmeyen istemcilerle de çalışır); gelen v1 davetleri hâlâ alınır.
- **Linux**: `linux_medya_ac` (WebKitGTK `enable-webrtc`, `enable-media-stream`, `enable-mediasource`, kullanıcı hareketi şartı kapalı; `permission-request` →
  `UserMediaPermissionRequest` onaylanır). Çalışma zamanı: GStreamer `nice` eklentisi (`libnice-gstreamer1` / nixpkgs `libnice`), `gst-plugins-bad/good`.
  Paketlemede (AppImage / .deb / Flatpak) bu eklentiler dahil edilmeli ya da bağımlılık yazılmalı. flake.nix'e eklendi.
- **Android**: `MainActivity.kt` `SesKoprusu` (iletişim modu + ses odağı, çıkış aygıtları `cihazlar/cihazSec/varsayilanCihaz`, aygıt değişince olay),
  `AramaServisi.kt` (mikrofon ön plan servisi, "Arama sürüyor" + Kapat, wake lock; RECORD_AUDIO verilmeden başlatılmaz), manifest izinleri. WebView izinlerini
  Tauri'nin `RustWebChromeClient`'ı yönetir (mikrofon/kamera için çalışma anı izni sonrası verir; üretilmiş dosya, değiştirilmedi).
- **Ekran paylaşımı**: Linux'ta EC düğmeyi `getDisplayMedia` varsa gösterir (WebKitGTK ≥ 2.42, portal + PipeWire). Android WebView'de `getDisplayMedia` YOK: EC düğmeyi gizler;
  arayüz yükleme ekranında bunu söyler. Yerel çözüm planı: `docs/arastirma/element-call.md` "Sonraki adım".
- **Lisans**: EC AGPL-3.0; Ben › Hakkında'da lisans notu + kaynak bağlantısı var. Dağıtıma EC lisans metni ve kaynak bağlantısı konmalı.

## Gönderim kuyruğu ve takılan mesajlar (`matrix/kuyruk.rs`, 2026-11-25)

- SDK bir hatadan sonra odanın kuyruğunu kapatır; "wedged" (takılan) mesaj (dosya çok büyük, yasak…) arkasındaki her şeyi bekletir.
  `kuyruk::izle` geçici hatalarda kuyruğu artan beklemeyle yeniden açar ve önceki çalışmadan kalan gönderimleri sürdürür.
  Eşitleme bağlanınca `kuyruk::baglandi` bütün kuyrukları hemen açar; yoksa bekleyen mesaj o aralığın (en çok 60 sn) dolmasını beklerdi.
- Dosya göndermeden önce `boyut_denetle` sunucunun yükleme sınırına bakar (`m.upload.size`): sınırı aşan dosya kuyruğa HİÇ girmez.
- Takılan mesaja dokununca `GonderilemediSayfasi` açılır: **Tekrar dene** ya da **Sil** (`vazgec`: yerel yankıyı kaldırır, kuyruğu açar).
  Böylece bir dosyanın başarısızlığı sonraki mesajları kilitlemez.

## Çoklu hesap (`matrix/hesaplar.rs`, 2026-11-25)

- `hesaplar.json` (gizli bilgi yok) hangi hesapların olduğunu tutar; ilk hesabın verisi uygulamanın veri klasöründe (eski kurulumlarla uyumlu),
  ötekiler `hesaplar/<id>/` altında. Her hesabın gizli bilgisi `GizliDepo`'da ayrı anahtarla (`gizli_anahtar`).
- Komutlar: `hesaplari_al`, `hesap_degistir` (eşitlemeyi ve aramayı durdurur, öteki hesabın oturumunu geri yükler). Arayüz: Ben ekranında profil
  kartının altında `HesapListesi` (geç / hesap ekle); hesap eklerken Giriş ekranında "Geri dön".
- "Hesaptan çık" artık onay ister (çıkınca tekrar giriş + kurtarma anahtarı gerekir).

## Yerel arama motoru (Linux, `yerel-arama` özelliği, 2026-11-26; DERLENDİ, GERÇEK ARAMADA DENENMEDİ)

WebKitGTK'da `RTCPeerConnection` olmadığı için masaüstü Linux'ta aramalar webview yerine Rust'ta yürür. Android'de de aynı motor çalışır (aşağıda).

```
YerelArama.svelte ──invoke──▶ matrix/yerel_arama.rs (komutlar) ──▶ motor.rs (aktör görevi, LiveKitCall sahibi)
       ▲  "yerel-arama" olayı (YerelDurum)                              │ matrix-rtc-call-sdk (motor/) + livekit 0.9.7 (yama: stereo)
       └── yerel_arama_kare (ham I420, ipc::Response) ◀── video izleme ◀┘ ses.rs: parec/pacat + APM (yankı/gürültü/kazanç), karıştırıcı
```

- Üyelik `MembershipFormat::RoomState` (Element Call ile uyumlu). Katılınca mikrofon önce susturulmuş yayınlanır, sonra açılır.
- **Ekran paylaşımı**: portal (libwebrtc DesktopCapturer) → I420, en çok 1080p30, 5 Mbps, simulcast yok (`ekran.rs`). Son kare 1 fps tekrar gönderilir.
- **Uygulama sesleri ayrı**: paylaşılan her uygulama ayrı stereo iz (`MediaStreamKind::AppAudio(n)`); adları Olm şifreli to-device olayıyla
  (`dev.rubyyard.rubychat.app_audio`, `{room_id, names}`) gider. İzleyen her sesi Sesler panelinden ayrı ayarlar (%0–200, yalnızca kendi duyduğu).
  Uygulama listesi `pactl -f json list sink-inputs` (rubychat'in kendi akışları hariç), tek uygulama `parec --monitor-stream=N`.
- Çalma borusu `F_SETPIPE_SZ` ile 4096 bayta kısaltılır (gecikmeyi ses kartı belirler). `LC_NUMERIC=C` GTK'dan önce ayarlanır (Türkçe yerelde libwebrtc
  istatistik çıktısı süreci düşürüyordu).
- **Derleme**: GitHub'da `paket/linux.sh`; elle derlemek için Flatpak GNOME SDK 51 + llvm23 eklentisi (`flatpak/derle.sh`, denetim `flatpak/denetle.sh`); `LK_CUSTOM_WEBRTC`
  `src-tauri/target/flatpak/webrtc` varsa indirme yapılmaz. Özellik kapalıyken `yerel_arama.rs` boş bir `motor` modülü kullanır, `yerel_arama_var` = false
  ve arayüz Element Call'a döner.
- Figma: sayfa "25 · rubychat arama ekranı" (133:2). Kamera yayını YOK; Element'te uygulama ses adları görünmez (yalnızca izler).

### Android'de yerel arama (2026-11-26; KODLANDI, CİHAZDA DENENMEDİ)

Element Call webview'u yerine Android'de de aynı motor çalışır (`yerel-arama` özelliği APK'de açık, `npm run apk` = `araclar/apk.sh`).

- **libwebrtc**: LiveKit'in hazır Android derlemesi (`webrtc-a545de4`, ~160 MB zip) `araclar/apk.sh` ile bir kez `src-tauri/target/webrtc/`'ye
  iner ve `LK_CUSTOM_WEBRTC` ile kullanılır; Java yarısı `libwebrtc.jar` → `gen/android/app/libs/` (git'te yok, betik kopyalar).
  `android_jni::webrtc_baslat()` açılışta JVM + Context'i libwebrtc'ye verir.
- **Ses**: `ses.rs`'in Android yarısı `AramaSesi.kt` (AudioTrack 48 kHz stereo / AudioRecord VOICE_COMMUNICATION + telefonun yankı gidericisi);
  Rust döngüleri `android_jni::arama_sesi_*` ile tek JNI bağlantısında bekleyerek okur/yazar (tempoyu cihaz belirler). Karıştırıcı ve WebRTC APM
  Linux'la aynı. İletişim modu, ses odağı, mikrofon izni ve ön plan servisi arayüzden (`aramaSesiBaslat`, SesKoprusu) açılır.
- **Ekran paylaşımı ve uygulama sesi YOK** (`ekran_android.rs` hemen hata verir); arama ekranında o düğmenin yerinde hoparlör anahtarı durur.

## Kayıt ve keşif (2026-11-26)

- **Uygulama içi kayıt** (`Kayit.svelte`): matrix.org gibi MAS sunucuları kaydı yalnızca kendi hesap sayfasında açar (captcha, e-posta, şartlar),
  uygulamaların kendi formuna izin vermez. Bu yüzden cihazla giriş (`cihaz_giris.rs`) başlatılır, sayfası tarayıcı yerine uygulamanın içinde açılır:
  masaüstünde ayrı pencere (`kayit_penceresi.rs`, IPC yetkisi yok), Android'de tam ekran WebView (`KayitPenceresi.kt`). Aynı sunucuda `/login`'e
  ilk sıçrayış `/register`'a çevrilir; kişi izin verince giriş kendiliğinden tamamlanır ve pencere kapanır.
- **Yeni sohbet** (`YeniSohbet.svelte`): yazdıkça kullanıcı dizini aranır (`kesif::kullanici_ara`), "ad" → `@ad:benim-sunucum` önerilir, boşken
  son DM'ler listelenir. Bir kişi seçilince önce profil kartı açılır (`kesif::kullanici_profili`: ad, avatar ve varsa mevcut DM odası;
  hiçbir şey oluşturmaz); davet ancak "Mesaj isteği gönder" ile `dm_ac` üzerinden gider. Geniş ekranda (dock "Yeni" menüsü yokken) sayfa Keşfet / Grup / Alan kısayollarını taşır.
- **Odaları keşfet** (`OdaKesfet.svelte`, eski "Adresle odaya katıl"ın yerine): sunucunun herkese açık oda dizini (`kesif::odalari_kesfet`),
  arama, Hepsi/Odalar/Alanlar, sunucu seçimi (benimki, matrix.org, yazılan). Katıl = `alana_katil` (via = dizinin sunucusu), kapı çalınan oda →
  katılma isteği, zaten üyesi olunan oda → aç. Alanlar boşken "Alan keşfet".

## Masaüstünde arka planda çalışma ve hızlı açılış (2026-11-26)

- **Arka plan (Linux):** Ayarlar › Bildirimler › "Arka planda çalış" açıkken (varsayılan) pencereyi kapatmak yalnızca gizler
  (`lib.rs` `on_window_event` → `masaustu_linux::pencereyi_gizle`); süreç eşitlemeye ve sistem bildirimi göstermeye devam eder.
  Gizlenince `AppState.arka_planda` doğrudan true olur (bildirim kararı sayfanın görünürlük olayını beklemez). Açık olduğu
  bilgisi masaüstü arka plan portalına (`org.freedesktop.portal.Background.RequestBackground`) verilir; GNOME rubychat'i
  "arka plan uygulamaları"nda gösterir, oradan da kapatılabilir. Yeniden açmak: uygulama simgesi (ikinci kopya ilkini
  gösterir, `ilk_kopya_mi`) ya da bildirime dokunmak. Gerçek çıkış: Ctrl+Q ya da ayarlardaki "rubychat'ten çık"
  (`uygulamadan_cik`). Giriş ekranındayken (oturum yok) kapatma gerçekten kapatır.
- **Oturum açılınca başlat:** aynı portal isteğinin `autostart` seçeneği; komut `rubychat --arka-planda`, pencere `setup`'ta
  ana döngü çizmeden gizlenir. Tepsi simgesi için aşağıdaki "Tepsi ve yeniden açılma" bölümüne bak.
- **Hızlı açılış:** arayüz son girişli hesabı (`rubychat.sonBen`) ve oda listesinin ilk 80 satırını (`rubychat.odaOnbellek`,
  mesaj önizlemeleri ALINMAZ: Matrix deposu şifreli, localStorage değil) saklar ve açılışta hemen bunlarla çizer. Arka uç
  bu sırada oturumu geri yükler; o arada gelen komutlar `AppState::client` içinde geri yüklemeyi bekler (en çok 60 sn,
  `geri_yukleniyor` + `geri_yukleme_bitti`), `OturumYok` ile düşmez. Geri yükleme başarısız olursa giriş ekranına dönülür
  ve önbellek silinir. Odadaki mesajlar zaten SDK olay önbelleğinden (sqlite) gelir.
- **Erken geri yükleme (Linux):** `setup` oturumu webview açılırken başlatır (`komutlar::geri_yukle`); sayfanın kendi
  `oturumu_geri_yukle` çağrısı çoğu zaman oturumu çalışır bulur. Ölçüm (2026-11-26, 38 oda): sayfanın ilk çağrısı süreç
  başlangıcından ~3,6 sn sonra geliyordu; geri yükleme 0,9 sn, eşitlemenin başlaması +1,8 sn. Android sayfayı bekler.
  `listen_to_room` artık liste yayınlandıktan SONRA çağrılır (ilk listeyi geciktiriyordu).
- **Ölçüm:** günlükte `açılış:` satırları (geri yükleme isteğinin süreç başlangıcından gecikmesi, oturum ve eşitleme süresi,
  ilk oda listesi).
- **Oda listesi yayını:** bir eşitleme dalgasındaki bütün güncellemeler tek yayına toplanır (eskiden her biri 200 ms arayla
  ayrı yayın); `listen_to_room` yalnızca yeni odalar için; ön uçta liste `$state.raw`. Alan grafiği yalnızca oda kümesi ya
  da alan adı/avatarı değişince istenir. Emoji paneli her oda açılışında değil, yazma alanı odak alınca boşta kurulur.

## Tepsi, yeniden açılma, kaydırma, arama ve akıcılık (2026-11-26)

- **Yeniden açılma (Linux):** ikinci kopya artık yayın sinyali değil, ilk kopyanın iyi bilinen adına (`dev.rubyyard.rubychat`)
  doğrudan `dev.rubyyard.rubychat.Pencere.Goster` yöntem çağrısı yapar: Flatpak'ın xdg-dbus-proxy'si başka benzersiz addan gelen
  yayın sinyallerini düşürüyordu, pencere bu yüzden geri gelmiyordu. Aynı nesnede (`/dev/rubyyard/rubychat`)
  `org.freedesktop.Application` (Activate/Open/ActivateAction) da var. Pencere ana iş parçacığında gösterilir (`present()` ile).
- **Tepsi simgesi (Linux, `tepsi_linux.rs`):** yeni crate yok; StatusNotifierItem (`/StatusNotifierItem`) + com.canonical.dbusmenu
  (`/MenuBar`: "rubychat'i göster", "Çık") gio ile elle dışa aktarılır, `org.kde.StatusNotifierWatcher`'a nesne yoluyla kaydolunur
  (izleyici sonradan başlarsa NameOwnerChanged ile yeniden). Simge PNG'den (`include_bytes!`) ARGB32 pixmap olarak gider (Flatpak'ta
  simge teması adı çubuğa ulaşmayabilir). Sol tık: göster/gizle; okunmamış oda varsa durum NeedsAttention, ipucunda sayı. Yalnızca
  oturum açık ve "Arka planda çalış" açıkken görünür (kapalıyken Passive). Flatpak izni: `--talk-name=org.kde.StatusNotifierWatcher`.
  GNOME'da eklentisiz tepsi yok; KDE, Waybar vb. gösterir.
- **Kaydırma kararlılığı:** 2026-12-22'de baştan yazıldı, yukarıdaki "Zaman çizelgesi" bölümüne bak (`durum/cizelge.svelte.ts`).
- **Yapısal paylaşım:** içeriği değişmeyen oda (`src/lib/paylas.ts`), öğe ve satırlar (`gunler.ts`) eski nesnelerini korur; bir okundu bilgisi ya da tek tepki bütün
  balonları/satırları yeniden çizmez.
- **Sayfalayıcı:** yandaki sayfalarda yalnızca `.yuklenme` durdurulur; eski `[inert] *` kuralı her kaydırmanın başında ve sonunda
  bütün sayfayı yeniden stillendiriyordu.
- **Klavye açıkken kayma (Android, `klavye.ts`):** WebView yalnızca görsel viewport'u küçültür; parmağın altındaki hiçbir kutunun
  kaydıramadığı dikey sürükleme (emoji sekmeleri, başlık, yazma çubuğu) o viewport'u kaydırıp bütün arayüzü yukarı itiyordu. Klavye
  açıkken (ve yalnızca o sırada: pasif olmayan dinleyici kaydırmayı yavaşlatır) böyle sürüklemeler iptal edilir; viewport yine de
  kayarsa `#uygulama` onu izler (`translate`, yalnızca gerektiğinde).
- **Mesaj araması:** dizinde artık her sözcük önek olarak eşleşir (Türkçe ekler: "kitap okudu" → "kitaplarını okuduk"); bitmiş son
  sözcük (sonda boşluk) ve tek harfli sözcükler tam eşleşir. Oda içi arama: sayaç anında, sohbetin atlaması yazma durulunca (450 ms)
  ya da Enter / ˄ ˅ ile; yalnızca eşleşen balonlar vurgulanır (eskiden arama açıkken BÜTÜN biçimli mesajlar düz metne dönüyordu);
  vurgu Türkçe harf katlamasını izler (`katlamaDeseni`); oda içi sonuç sınırı 200.

## Tembel ekranlar ve sürüm yayını (2026-12-17)

- `src/lib/tembel.ts`: ayar alt sayfaları, Ben, oda ayarları, arama, tur, kısayol yardımı ve oda paleti `import()` ile ayrı dosya. `Tembel.svelte`
  hazırsa aynı karede çizer, değilse iskelet (`AyarIskeleti.svelte`) gösterip solarak geçer; açılıştan 2,5 sn sonra boşta birer birer ön yüklenir.
- Sayfanın üstüne açılan katmanlar (emoji paneli, oda bilgisi, üyeler, Keşfet, görüntüleyici, arama ekranı…) aynı tablodan `TembelKatman.svelte`
  ile çizilir: iskelet ve solma eklemez, tek hareket katmanın kendi açılışıdır. Hep takılı duranlar (`sifreleme`, `guncelleme`,
  `kurulumRaporu`) `gerek` alır. Açılışta gerekmeyen yeni bir katman bu tabloya girer; `import` ile doğrudan alınırsa açılış yüküne geri döner.
- **Telefonda sohbet açılışı:** `Oda.svelte` ilk karede yalnızca zemin ve başlıkla girer (`govdeKurulur`), mesajlar ile yazma kutusu ilk görüntüden sonra kurulur;
  kayma bu sırada kendi kendine sürer. `gezinme.katmanAc` geçmiş girdisini de o görüntüden sonra yazar (`#cizimdenSonra`): `pushState` sayfayı durdurur.
  Girdisi yazılmadan kapanan katman geçmişte iz bırakmaz (test: `gezinme.mjs`).
- **Süzülen parçacıklar telefonda** saniyede 24 kez hep birlikte ilerletilir (`seyrekYuru.ts`), dokununca ve kaydırınca durur, 30 sn dokunulmayınca dinlenir.
  Hareket `<svg>`'de değil `<i>` kabındadır: Chromium yalnızca HTML kutusunu ana iş parçacığı olmadan yürütür.
- **Aynı anda tek menü:** `tekMenu(kapat)` önce açık olanı kapatır. Yeni bir yüzen menü de buradan geçer.
- **Fare ya da klavye var mı:** `durum/donanim.svelte.ts`. Kısayol, tuş ipucu ve gelişmiş arama ayarı yalnızca `donanim.var` iken görünür.
- Sürüm: `git tag vX.Y.Z && git push --tags` → `surum.yml` etiketin `guncelleme.rs` `SURUM`'una eşitliğini denetler, Flatpak'ı, APK'yi ve öteki paketleri ("Paketler ve platformlar")
  (Nix kabuğuyla, önceki APK'lerle aynı anahtarla: depo sırları `ANDROID_KEYSTORE_B64` / `ANDROID_KEYSTORE_PASS`) derler, GitHub
  sürümünü açar. "Run workflow" hepsini yayınlamadan derler (deneme) (sürümde "-" varsa ön sürüm: güncelleyici onu yalnızca "Beta sürümleri al" açıksa ya da çalışan
  sürüm de ön sürümse sunar). Numara dört yerde aynıdır (`SURUM`; ön ek olmadan `tauri.conf.json`, `Cargo.toml`, `package.json`), iş akışı denetler. Flatpak dalı beta dahil
  hep `stable`: güncelleme kurulu kopyanın yerine geçer. Notlar `docs/surum-notlari/<etiket>.md` varsa oradan, yoksa otomatik. `denetim.yml` main'e her
  push'ta check + build.

## Paketler ve platformlar (2026-12-23)

`paket.rs` çalışan kopyanın nasıl kurulduğunu bilir; güncelleyici, portallar ve dış programların ortamı buna göre davranır.

| Tür | Nasıl tanınır | Güncelleme |
|---|---|---|
| apk | Android | sistem yükleyicisi |
| flatpak | `/.flatpak-info` | Flatpak'ın portalı imzalı adresten kurar, yeni sürüm açılır |
| appimage | `APPIMAGE` + program `APPDIR` içinde | yeni dosya eskisinin adını alır, uygulama yeniden açılır |
| deb, rpm | `/usr/lib/rubychat/paket` (paket/linux.sh yazar) | sistem parolayı sorar (`pkexec`), `paket/kur.sh` kurar, uygulama yeniden açılır |
| kurucu | Windows | kurucu `/P /R /UPDATE` ile çalışır, uygulamayı yeniden açar |
| diger | hiçbiri (elle derlenmiş, başkasının paketi) | yalnızca sürüm sayfası gösterilir |

- **Güncellemede komut yok** (kullanıcı kararı, 2026-12-23): komut yalnızca sistem uygulamaya yol bırakmazsa gösterilir (`KurmaSonucu::Komutla`).
  `guncelleme_kur` yalnızca `guncelleme_indir`in az önce doğruladığı dosyayı kurar (`DOGRULANAN`).
- **.deb / .rpm:** `pkexec --disable-internal-agent /usr/lib/rubychat/kur <dosya> <sha256>`; soru metni `paket/dev.rubyyard.rubychat.policy`'de. `kur`
  root'un kendi kopyasında özeti ve paket adını yeniden denetler (dosya kullanıcının klasöründe durduğu için arada değiştirilebilir). Çıkış 126 = kişi
  vazgeçti, 127 = parola penceresi açılamadı → komut.
- **Flatpak:** `guncelleme_flatpak.rs`, `org.freedesktop.portal.Flatpak` (`CreateUpdateMonitor` → `Update`, sonra `Spawn` 2 = en yeni sürüm, `--yeniden`
  eski kopya kapanana dek bekler). `flatpak/depo.sh` imzalı depo, `rubychat.flatpakref` ve adresi bilen `.flatpak` dosyasını üretir; `adres.yml` depoyu
  sürümden önce GitHub Pages'e koyar (https://shuraimr.github.io/rubychat/, `github-pages` ortamı yalnızca `v*` etiketlerinden ve main'den yayın alır).
  İmza anahtarı `FLATPAK_ANAHTAR` sırrında, tek kopyası orada (parmak izi `2696 E929 389E 214B 89E9 9BFD 9E88 CAED 9C1C E866`). Silinirse yeni anahtar üretilir ve
  Flatpak kullanıcıları adresi bir kez daha eklemek zorunda kalır. 0.1.1 ve öncesinden kurulan kopya adres bilmez ve portal onu güncelleyemez: komut bir kez
  gösterilir (`rubychat.flatpakrepo` + `install --reinstall`, veriler kalır; kurulu uygulamada `.flatpakref` reddedilir). Yeni sürüm yeni bir izin isterse portal yine kabul etmez: `build-finish` izinlerini değiştirirken hatırla.
- **dnf, zypper, apt depoları:** `paket/depo.sh`, `.rpm` ve `.deb`'den `rpm/` + `rubychat.repo` ile `apt/` + `rubychat.sources` üretir; Flatpak'la aynı anahtar
  imzalar (`paket/anahtar.sh`), depodaki `.rpm` ayrıca imzalıdır (sürüm sayfasındaki değil). Depoda yalnızca son kararlı sürüm durur. Uygulama içi güncelleme yanında çalışır.
- **Tanıtım sitesi:** iki sayfa, iki dil. `site/sablon.html` (ilk sayfa) ve `site/sablon-tema.html` (tema yapma) + `site/parca/` + `site/metin/*.json` → `node araclar/site.mjs` dördünü yazar (`npm test` unutulanı yakalar).
  Betikler: `palet.js` sayfayı boyayan tema, `cizim.js` manzara ve örnek pencere, `tema.js` tema dosyası; `site.js` ve `atolye.js` sayfaların kendisi. `araclar/site-topla.mjs`
  yayınlanacak dosyaları seçer, sürümü yazar, eksik dosyada durur; deneme `npm run vitrin` ile `dene/` altına derlenir. Yerelde: `npm run dev` → `/site/tr/`.
- **Tema mağazası:** sitedeki "Mağazaya gönder", temayı `#tema=…` bağlantısıyla `.github/ISSUE_TEMPLATE/tema.yml` formuna taşır. Depo sahibi isteğe `mağazaya al`
  etiketini koyunca `tema.yml` iş akışı `araclar/tema-al.mjs` ile ad, renkler ve okunurluğu denetler, dosyayı bunlardan baştan yazar, main'e ekler ve siteyi yayınlar.
- **Güncelleme adresi tek yerden kurulur:** Pages'e her yayın bütün siteyi değiştirir; bu yüzden orada duran her şeyi tek iş akışı, `adres-hazirla.yml` toplar; `adres.yml` onu çağırır ve yayınlar. Sürümde yeni
  paketlerle, elle çalıştırılınca (main) son sürümün paketleriyle kurulur. `paket/dene-depo.sh` yedi dağıtımda kurar, eski sürümden geçirir, başka anahtarla imzalananı reddettirir.
- **Platform katmanı:** `masaustu` takma adı Linux'ta `masaustu_linux.rs`, Windows'ta `masaustu_windows.rs`; ortak kısım `masaustu_ortak.rs`.
  Flatpak dışındaki Linux'ta bildirim `org.freedesktop.Notifications` ile, otomatik başlatma `~/.config/autostart` ile yapılır (Flatpak: portallar).
- **Windows:** tek kopya adlandırılmış boruyla (ikinci açılış bağlantısını devreder), bildirim WinRT ile (AUMID = `dev.rubyyard.rubychat`), tepsi
  Tauri'nin `tray-icon`'u, otomatik başlatma HKCU `Run`. Parolalar Kimlik Bilgisi Yöneticisi'nde ham bayt olarak (kayıt sınırı 2560 bayt).
  Video kodlayıcı ve uygulama içi arama yok; video olduğu gibi gider ama yer / cihaz / zaman bilgisi yine silinir.
- **AppImage:** kendi kitaplıklarını taşır; dışarıda açılan programlara (`xdg-open`) bu yollar aktarılmaz (`paket::disari_ortami`). İçinden
  `libwayland-*` çıkarılır: ekran kartı sürücüsü sistemin Wayland kitaplıklarıyla çalışmalı.
- **Derleme** (`.github/workflows/paketler.yml`): Linux paketleri Ubuntu 22.04 kabında tek programdan (`paket/linux.sh`), Windows kurucusu (NSIS, kullanıcı
  başına, yönetici izni istemez) GitHub'ın Windows makinesinde. `surum.yml` sürümde bunu çağırır.
  Flatpak ayrıca derlenmez: .deb'in programını paketler (`HAZIR_PROGRAM`), program nereden kurulduğunu çalışırken anlar (`paket.rs`).
- **Önbellek** (`onbellek.yml`): GitHub'da bir etiketin sakladığını başka etiket göremez, yalnızca `main`'inkini herkes görür. Bu yüzden derlenmiş
  bağımlılıkları `main` hazır tutar (bağımlılık değişince ve haftada iki kez; hazırsa bir dakikada biter), sürümler yalnızca okur. Anahtar
  `araclar/onbellek-anahtari.sh`: Cargo dosyaları (kendi sürüm numaramız hariç), `motor/` ve Rust sürümü. Tam eşleşmede `motor/` dosyalarının tarihi
  geri alınır, yoksa Cargo onları ve üstündeki her şeyi yeniden derlerdi. Depo başına sınır 10 GB.
- **APK** (`apk.yml`): kütüphaneyi `cargo tauri` derler; Gradle'ın aynı işi yineleyen adımı `RUBYCHAT_KUTUPHANE_HAZIR` ile atlanır (`BuildTask.kt`).
  Araçlar `flake.nix`'in `apk` kabuğundan gelir.
- **Deneme** aynı akışta: `paket/dene-linux.sh` paketi temiz Ubuntu, Debian, Fedora ve openSUSE'ye kurup X11 ve Wayland'da açar;
  `paket/dene-parola.sh` parola yolunu gerçek polkit'le, `paket/dene-flatpak.sh` Flatpak'ın kendini güncellemesini üç kurulum biçiminde dener;
  `paket/dene-windows.ps1` + `dene-sayfa.mjs` Windows'ta kurar, açar, günceller, kaldırır. Görüntüler ve Windows filmi çalışmanın "Artifacts" bölümünde.

### Dışarıdan gelen dosyalar (2026-12-28, 3.4.1)
- **Linux'ta sürüklenen ve yapıştırılan dosyaları sayfa değil GTK bulur** (`gelen_linux.rs`); sayfa onları numarayla, parça parça okur (`pano_dosyalari`, `pano_dosyasi_oku`).
  İki neden: Flatpak dosyaları yalnızca aktarma portalından açabilir; WebKitGTK 2.52 de bırakılan dosyayı sayfaya vermez (`types` içinde "Files" yoktur, Ubuntu 24.04).
- Sürüklenenin dosya olduğunu `dosya-surukleniyor` olayı söyler. Türlerden tahmin edilmez: GTK4 dosya yöneticileri dosyayı düz yazı olarak da sunar.
- GTK'nın verdiği `SelectionData`'ya **yazılmaz**, yalnızca okunur. 3.1.0 – 3.4.0'da yazılıyordu, bellek iki kez boşalıyordu (Flatpak'ta kapanma).
- WebKitGTK bırakmadan birkaç ms önce bir `mousemove` yollar ve `dragleave`de `relatedTarget`ı boş bırakır: bırakma, ekrandaki katmana bakılarak karara bağlanmaz.
- `BirakmaAlani` giriş yapılmamışken de ekrandadır: alan kimse yoksa dosya geri çevrilir, yoksa WebKit onu uygulamanın yerine açar.
- **Denemeler:** `birakilan_dosya_bulunur` (gerçek fare, GTK + WebKitGTK), `paket/dene-flatpak.sh` (portaldan), `paket/dene-masaustu.sh` (kurulu .deb'i boş bir
  sunucuya karşı WebKitWebDriver'la kullanır: giriş, yazışma, video, ses, dosya bırakma, ayar dosyası, yeniden açılış).

### Linux'ta video (2026-12-28, 3.4.1)
- **WebKitGTK 2.54 (Fedora 45) sayfada olmayan `<video>`nun resmini çizmez:** kapak ve kesme şeridi için açılan gizli öğe sayfaya eklenir (`videoAc` / `videoKapat`).
- **Düz Fedora H.265 ve 10 bit H.264 çözemez:** WebKitGTK hata vermeden yalnızca sesi çalar (`videoWidth` 0), oynatıcı bunu söyler. Gönderirken yeniden
  kodlanamayan video olduğu gibi gider. Çözücü RPM Fusion'daki `libavcodec-freeworld`; .rpm onu önerir, depo kapalıysa öneri sessizce atlanır.

## Cila turu (2026-12-22)

Rust ve Kotlin tarafı ilk kez GitHub Actions'ta derlenir; arayüz vitrin kipinde telefon ve geniş düzende denendi, gerçek hesapla denenmedi.

### Oda sistemi
- **Kurallar tek yerde** (`matrix/oda_kurali.rs`): kim girebilir (davetle · kapı çalarak · alan üyeleri · herkes), üyeler ne yapabilir, `via` sunucuları.
  Oluşturma, ayarlar ve önizlemeler aynı sözleri kullanır. Seçenekler her yerde kapalıdan açığa sıralanır.
- **Oluşturma** tek form, tek komut (`OdaOlustur.svelte` → `oda_olustur`): şifreleme, katılma kuralı, geçmiş, adres ve üst alan oluşturma isteğinin
  parçasıdır; oda hiçbir an yarım ayarlı durmaz. Adres addan türer (`odaAdresi.ts`), yazarken boş mu diye bakılır, doluysa yeni önerilir.
- **Odaya giriş tek yoldan** (`durum/odayaGir.svelte.ts`): Keşfet, alan, bağlantı ve adres aynı düğmeyi ve aynı sonucu verir (aç · kabul et · katıl ·
  katılma isteği gönder · girilemez + nedeni). Ekran kendi kararını vermez.
- **Bağlantı ve adres** (`lib/matrisBaglanti.ts` saf çözücü, `lib/baglanti/bul.ts` metinde bulma, `durum/matrisBaglanti.svelte.ts` akış):
  `matrix.to`, `matrix:` ve düz yazılmış `#oda:sunucu` / `@kişi:sunucu` dokunulabilir. Bulunamayan adres, ulaşılamayan sunucu ve zaman aşımı ayrı
  söylenir (`OnizlemeSorunu`); var olmayan odaya "Katıl" önerilmez.
- **Sunucu "tamam" dedi, burada ne zaman görünür?** (`oda_kurali.rs`): değişiklik yerel kopyaya eşitlemeyle gelir, arayüz ise hemen okur. Komut dönmeden
  `yansisin` / `uyelik_yansisin` / `durumu_gelsin` en çok iki saniye bekler. Yeni oda için işaret yetkilerdir, ad değil: SDK hiçbir şey gelmeden de
  boş bir ad üretir. Bilinmeyen yetki "yok" sayılmaz ve saklanmaz.
- **Özel sohbet kuralı** yalnızca Rust'ta (`odalar.rs` `dm_mi`): iki kişilik adlı grup özel sohbet sayılmaz.
- **Kişi kartı** (`KullaniciKarti.svelte`): geri alınamayan ya da karşı tarafın hissedeceği iş önce sorar (`SilOnay`). Engelleme yalnızca buradadır ve
  yasaklamadan ayrıdır. "Susturulmuş" = yetkisi odanın varsayılanının altında. Yasaklananın son 24 saatini silmek de ayrı komuttur (`mesajlarini_sil`):
  sunucu silmeyi yavaşlatır, pencere onu beklemez.
- **Ayrılma** (`AyrilOnay.svelte`, `ayrilma_bilgisi`): içeride kimse kalmayacaksa, yönetici kalmayacaksa ya da davetsiz dönülemeyecekse söyler.

### Oda olayları
"Elif katıldı", "ad … oldu" satırları: Rust `OdaOlayi` yollar, `odaOlaylari.ts` art arda gelenleri tek cümlede toplar, `OdaOlaySatiri.svelte` çizer.
Ayarlar › Sohbet › "Gelen gidenleri göster" (`gelenGiden`) girip çıkanları gizler; ad, konu gibi değişiklikler kalır.

### Bildirimler
- Bildirim nedeniyle biter: okunan sohbetin, yanıtlanan davetin, kurulan güncellemenin bildirimi kendiliğinden kalkar ya da değişir. Sohbet başına tek satır.
- Güncelleme kurulunca "yeni sürüm var" satırı "rubychat … kuruldu"ya döner ve sürüm notlarını açar; her sürüm bir kez duyurulur (`durum/guncelleme.svelte.ts`, `surum.ts`).
- Mesaj metni tarayıcı deposuna yazılmaz; satır açılışta depodan yeniden kurulur (`durum/bildirimMerkezi.svelte.ts`).

### Arayüz kuralları (denemeyle korunur)
| Kural | Nerede | Deneme |
|---|---|---|
| Menü tek renk, tek simge boyu, dolu zemin; kutu taşıyan kart `--kart-zemin`, düz menü `--menu-zemin` | `tokens.css`, `temel.css` | |
| İki düğmeli satır yalnızca `.form-eylem`; soru başına tek dolu düğme; ortak değiştirici sınıf bileşende yeniden tanımlanmaz | `temel.css` | `stil.mjs` |
| Açılan kart ve çekmece `gecis.ts` ile; iç içe blokta ve tembel bileşende geçiş `|global` ister (yoksa hiç oynamaz) | `lib/gecis.ts` | `gecisler.mjs` |
| Etiketin başındaki/sonundaki boşluğu Svelte atar: ayraç `{" · "}` yazılır | | `bosluk.mjs` |
| Kart düğmesinin yanında, sığacağı yöne açılır; altındaki düğmeler hep görünür | `lib/capa.ts`, `AltSayfa.svelte` | `capa.mjs` |
| Arama kutuları boş enin de boyun da izin verdiği en büyük düzeni alır | `lib/arama-ec/izgara.ts` | `arama-izgara.mjs` |
| Kişi her yerde tek renk: özel sohbetin rengi karşıdaki kişininki | `lib/kisiRenk.ts` | |
| Bölüm başlıkları cümle düzeninde, etiketler tek satır (TR ve EN) | `lib/i18n/` | |

Sayfa kapanınca (`onkapat`) aldığı değerler boşalır: gerekeni kapatmadan önce sabite al (yeni alan bu yüzden boş sohbet gibi açılıyordu).

### Yatay telefon (2026-12-23)
- Ekranın şekli `gezinme.sekil`: `telefon` | `yatay` (alçak ve 1024px'ten dar) | `tablet`. Kök öğedeki `data-sekil` aynı bilgiyi CSS'e verir.
  Masaüstü uygulamasında şekil hep `tablet`tir (2026-12-30): dar pencere telefona dönmez, kompakt düzene geçer; 768px altında oda açık değilken yalnız liste durur. Web demosu telefona dönmeye devam eder.
- Yatay telefon ayrı bir uygulama değildir: dikeyle aynı bileşen ağacıdır. Telefon çevrilince açık oda, okunan yer ve yarım mesaj olduğu gibi kalır.
  Yeni ekran yazarken `gezinme.yatay` ile ayrı ağaç kurma; farkı `:global([data-sekil="yatay"])` ile stilde ver.
- Dock sol kenarda dik durur, listeler iki sütundur, oda bütün ekranı kaplar; başlık, mesajlar ve yazma alanı ortadaki tek sütunu paylaşır (`--yatay-sutun`).
- Kamera deliği ve gezinme çubuğu yanlarda kalır: tam ekran her sayfa ve katman yan boşluğuna `--pay-sol` / `--pay-sag` ekler
  (`tokens.css`; `.ekran.yatay` içinde sıfırdır, orada yeri kabuk bırakır).
- Android'de durum çubuğu yatayda gizlenir (`MainActivity.durumCubuguAyarla`), kenardan çekince görünür. Tabletler yan yana düzende kalır.

### Denemeler ve denetim
- `npm test` = `araclar/deneme.mjs`: `araclar/denemeler/*.mjs` içindeki saf modül denemeleri, saniyeler sürer, `denetim.yml`de de çalışır.
- `.github/workflows/arka-uc.yml`: Rust değişince masaüstü derlemesi + birim denemeleri + gerçek sunucu denemesi. Kotlin'i yalnızca `surum.yml`nin deneme çalışması derler.
- Vitrin (`npm run dev` → `/?vitrin`) artık durum tutan sahte bir sunucudur (`src/vitrin/ek-odalar.ts`, `ek-gecmis.ts`, `ek-bildirim.ts`): oda kur, davet et,
  ayrıl, engelle. Parametreler: `gecmis=N` `gecikme=ms` `yerel=N` `gecmisHata` · `istekler` `olaylar` `bildirim` `guncelleme[=hata]` ·
  `yazma=kapali|tasindi` `katil` `ayarHata=…` `oturum=hata` · `arama=izgara|izleme|paylasim|koptu` `medya` `liste` `dil=en`.

## Ayar dosyası (`ayar_dosyasi.rs`, `src/lib/ayarDosyasi/`, 2026-12-27, 3.4.0)
İsteyen, ayarlarını `config.toml`'da tutar (yalnızca masaüstü). Rust dosyayı bulur, metin olarak okur, ilkini yazar ve kaydedildiğini söyler (`ayar-dosyasi-degisti`); içinde
ne olduğunu yalnızca arayüz bilir.
- **Tek liste:** `sema.ts` › `AYARLAR` ve `KISAYOLLAR`. Yeni ayar orada tek satırdır; okuma, hata iletileri ve örnek dosya bu listeden çıkar. Dosyadaki adlar değiştirilmez.
- **Dosya kazanır, kişinin seçimi silinmez:** `ayarlar`, `tercihler` ve `sohbetGorunumu` kişinin seçimini (`#kendi`, saklanan yalnızca budur) ayrı tutar; dosyanın kararları
  `dosyaUygula(...)` ile üstüne konur. Yazan işlevler başta `kilitli("tercih.saat24")` sorar; dosya karar veriyorsa yazmaz ve satırını söyler.
- **Uygulama dosyaya yazmaz**, yalnızca yokken bir kez oluşturur (`create_new`): her ayar bugünkü değeriyle, satır başında `#` ile.
- **Okuyucu bizim** (`toml.ts`, yeni paket yok): bozuk satır yalnızca kendini kaybettirir, satır numarası söylenir. Tarih, satır içi tablo ve üç tırnaklı metin yok; bunlar da hata olarak söylenir.
- **Tema:** `themes/<ad>.toml`; `base`, `required`, `[colors]`, `[look]`, `[pattern]`, `[particles]`, `[scenery]`, `[edge]`. Renkler `RENKLER` (on iki) ve `EK_RENKLER` (balonlar, yazılmayabilir); yalnızca `#RRGGBB`. Serbest CSS, kod, adres yok.
  - `[look]` (`BICIM`): messages, corners, panels, density, transparency, blur, glass, font. config.toml'daki aynı satırın değerlerini alır, o satır yazılmışsa o geçerlidir.
  - **İki hâl:** `base` dosyada baştan sona yazılan hâli söyler; öteki hâl `[light.colors]`, `[dark.scenery.hill]`… altında, yalnızca değiştiği yerde yazılır. Mağazadaki her tema ikisini de taşır (denemeyle zorunlu). Site de aynı bölümleri okur (`site/tema.js`).
  - **Tarz:** mağaza teması `[look]`'un tamamını yazar (denemeyle zorunlu), yoksa kişinin genel bulanıklığı ve saydamlığı üstüne biner, bütün temalar birbirine benzer. Yalnızca temada olanlar: `avatars` (circle / soft / square), `room_colors`. `[about] tr / en`: temanın tek satırlık vaadi, en çok 60 harf.
  - `[scenery]`: `sky_morning/day/evening/night`, `sun`, `moon`; `[scenery.<ad>]` arkadan öne en çok 24 katman: `path` (yalnızca çizim komutları, ≤6000 harf), `color`, `depth` 0–5, `at` ("x y boy açı, …": küçük bir yolu çok yere koyar, ≤240; `Katman.svelte`).
    Tuval 1200×130, rakun y≈98–104'teki tepeye oturur. Uzak katman göğün renginden daha çok alır, tek çizim günün dört vaktine yeter (`KartManzarasi.svelte`).
  - `[edge.<ad>]`: boş sayfanın sağ kenarında, yakın tepenin üstünde duran 620×800'lük ayrı çizim (Sakura'nın ağacı). Düğmelere varmadan biter; sohbetin arkasına hiçbir ayrıntılı çizim konmaz, yazı okunmuyordu (kullanıcı, 2026-12-30).
  - `[pattern]`: sohbetin zemininde 240×240 tekrar eden tek yol; rengi zemine çok yakın olmalı. `[particles]` (`Parcaciklar.svelte`): `motion` fall / rise / twinkle, `count`, `size`, `seconds`, `tumble`, `color`, `color2`, `shade` (kıvrımın koyu yarısının çizimi), `wind` −1…1, `path`. Pencere arkadayken ve üstü örtülüyken durur, hareket azaltılmışsa hiç çizilmez.
  - `required`: temanın onsuz bozulduğu parçalar (`regions`, `pattern`, `particles`, `scenery` ya da `[look]` adları); kurarken kapatılamaz.
  - Manzarası olan tema bir kez sorar ("Manzaraya geç"); sonrası Görünüm › Temanın manzarası (`appearance.theme_scenery`).
  - 3.4.1 ve öncesi yeni bölümleri "bilinmeyen satır" diye söyler, renkleri yine uygular: yeni biçimli mağaza temaları 4.0.0 ile birlikte yayınlanır.
  Parola, belirteç, anahtar bu dosyada olmaz.
- **Temalar** (`Temalar.svelte`, durumu `temaGalerisi.svelte.ts`): bütün temalar tek sayfada, afiş ızgarası (`TemaAfis.svelte`). Görünüm'ün başından (`TemaVitrini.svelte`) ya da launcher'dan açılır; geniş düzende rayın yanında listeyi ve odayı örter, telefonda kendi sayfasıdır. Raydan başka bir şey açılınca kapanır.
  - En başta rubychat'in kendi görünümü; vurgu rengi seçilen tek görünüm odur (`VurguSecici.svelte`). Başka tema takılıyken Görünüm'de vurgu bölümü yoktur.
  - Koyu / Açık / Sistem temayı değiştirmez, aynı temanın hâlini değiştirir (`temaHali`). Öteki hâli olmayan tema (yalnızca içeri aktarılan dosyada olur) elle hâl değiştirilince kalkar.
  - Afiş, temanın kartını açar (`TemaAyrinti.svelte`): önizleme (`TemaDemo.svelte`), "Neler değişsin" ve "Performans" (`TemaSecimi.svelte`) hep birlikte durur. "Kullan"dan önce hiçbir şey saklanmaz. `required` parçalar kilitli. Kapatılan bulanıklık kişinin kendi bulanıklığını da kapatır.
  - Temalar derlemeye girer, siteye yalnızca yenisi var mı diye bir kez sorulur (`magaza.ts`), kimlik bilgisi ve adres gönderilmez. Kurulan tema dosyaya değil `localStorage`'a (`rubychat.tema`) yazılır; sıra: kişinin seçimi < kurulu tema < `config.toml`.
  - Mağazadaki dosya kurulduğundan beri değiştiyse `ayarDosyasi.tazele` yenisini koyar, kişinin bıraktıkları kalır. 4.0'da iki ayrı tema olanlar (`ESKI_ADLAR`) bugünkü tek temaya geçer.
  - Temanın verdiği bir ayarı değiştirmek yalnızca onu temadan alır (`birakilan`). İçeri aktarılan dosya (`eldenTema`) aynı okuyucudan geçer, renk atlayabilir, "mağazadan değil" uyarısıyla gösterilir.
  - Afiş ve önizleme `.tema-demo` kapsamıyla `tokens.css`'in aynı değerlerinden başlar; yalnızca bazı temaların verdiği değişkenler `kristal.css`'te sıfırlanır, yoksa takılı temanınki sızar. Yeni bir tema değişkeni eklenirse oraya da yazılır.
- **Buzlu görünüm** (`buzlu.css`, `<html data-buzlu>`): saydamlık "Belirgin" ya da bulanıklık açıkken (cam temada değil). Yan yana paneller `PencereZemini.svelte`'nin bir kez bulanıklaştırdığı tek resmin üstünde ince durur; gerçek `backdrop-filter` yalnızca arkasından mesaj geçen çubuklarda ve açılan kartlardadır.
  - Bulanık yüzeyi olan kart solarak gelmez, yalnızca hareketle gelir (`gecis.ts` `camlar`, `temel.css` `.acilir`): solan üst öğe bulanıklığı bitene dek söndürür, arkası net görünür.
  - Tuzak: sonunu tutan (`both`, `forwards`) opaklık animasyonu, içindeki öğelerin bulanıklığını arkadakinden koparır; `backwards` yaz (`Tembel.svelte`).
- **Paneller:** odanın başlığında iki simge; soldaki sohbet listesini, sağdaki Kişiler'i tek basışla açar kapatır, açık olanın tarafı doludur (`Oda.svelte`, `duzen.listeAcik`). Ctrl+B yalnızca listeyi gizler, ray kalır; açık bölümün ray düğmesine yeniden basmak da öyle. Oda kapanınca liste kendiliğinden geri gelir. Oda bilgisi ada basınca açılır.
- **Listenin kartları:** geniş düzende klasör tepsisi ve arama alanı dolu zeminli, `--golge-yuzen` gölgeli kartlardır; satırlar biraz altlarına kayıp biter.
- **Bağlantı iletisi** tektir (`EsitlemeSeridi.svelte`): geniş düzende pencerenin üstünde, telefonda kapsül.
- **Koruma gevşetilemez:** `koruma` alanı olan ayarlarda (gizlilik, önizlemeler, bildirimde metin, güncelleme denetimi) dosya kişinin kendi seçiminden gevşek olamaz; öyleyse satır
  uygulanmaz ve söylenir. Neden: başkasından kopyalanan bir dosya fotoğraf konumunu silmeyi ya da güncellemeleri sessizce kapatmamalı. Yeni bir gizlilik ayarına `koruma` yazılması denemeyle zorunlu.
- **Sınırlar:** dosya 128 KB, tema 64 KB, en çok 64 tema, ad en çok 4 parça ve parça başına 64 harf, en çok 50 hata gösterilir. Günlüğe dosyanın yolu ya da içeriği yazılmaz.
- **İlk görüntü:** dosyanın yalnızca geçerli satırları (`ozet`; yorumlar ve yanlışlar değil) `localStorage`'da durur, `main.ts` onu ilk çizimden önce uygular; dosyanın kendisi hemen ardından okunur.
- **Fark etme:** saniyede bir dosyanın saatine bakılır (dosya yokken dört saniyede bir). Klasörü izlemek, başka yere bağlantı olan dosyayı kaçırırdı.
- **Yer:** Linux `~/.config/rubychat/`, Windows `%APPDATA%\rubychat\`, Flatpak `~/.var/app/dev.rubyyard.rubychat/config/rubychat/`. Flatpak'a `~/.config` izni eklenmedi: Flatpak, yeni izin
  isteyen sürüme kendiliğinden güncellemeyi reddeder. İzni kendisi verenin dosyası `~/.config/rubychat`'ten okunur:
  `flatpak override --user --filesystem=xdg-config/rubychat:create dev.rubyyard.rubychat`
