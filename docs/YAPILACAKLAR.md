# rubychat · Yapılacaklar

## 0. Cila turu (2026-12-22): vitrinde ve CI'da gerçek bir sunucuda denendi; gerçek hesapla ve cihazda denenecek
Ayrıntı: `docs/MIMARI.md` "Cila turu". Kutular yalnızca telefonda ya da masaüstünde denenince işaretlenir.
- [ ] Tema mağazası (2026-12-27): siteden gönderilen gerçek bir istek, `mağazaya al` etiketi ve temanın sitede görünmesi
- [ ] Oda açılışı: önce cihazdaki mesajlar, sonra yenileri; hızlı yukarı kaydırmada boşluk ya da sıçrama yok
- [ ] Alıntıya, sabit mesaja ve arama sonucuna dokununca eski yere gidiş; "en yeni mesaja in" ile dönüş
- [ ] Oda kurma: özel, herkese açık, alan üyelerine açık, kapı çalınan; adresin boş/dolu olduğunun yazarken söylenmesi
- [ ] Davet gönderme, kabul, ret, geri çekme; davet bildirimi yanıtlanınca kalkıyor
- [ ] Keşfet'ten, alandan, adresle ve bağlantıyla katılma (rubychat'in paylaştığı bağlantı dahil)
- [ ] Alan kurma, hemen içinde oda kurma, var olan odaları ekleme, alandan ayrılma
- [ ] Yetki verme, susturma, çıkarma, yasaklama, engelleme; "mesajlarını da sil" ile yasaklayınca pencere hemen kapanıyor
- [ ] "Katıldı / ayrıldı" satırları ve ayarlardan kapatılması
- [ ] beta.17'den 0.1.0'a uygulama içinden geçiş: telefonda üstüne kurulum, Linux'ta yeni kopyanın açılması ve eskisinin silinmesi
- [ ] Güncelleme bildirimi: kurunca "rubychat … kuruldu"ya dönüyor, notları açıyor
- [ ] Android: yanıtlanan bildirim ikinci kez ses çıkarmıyor; yedeklemeye uygulama verisi girmiyor
- [ ] Yan şeritte Sohbetler klasörü, "+" menüsü ve zil kartının açılışı
- [ ] Telefon yatayken grup araması: kutular üst üste binmiyor
- [ ] Uzun ve geniş fotoğraf gönderme, kırpma, çevirme; görüntüleyicinin zemini
- [ ] Zaten ekli hesapla yeniden giriş (şifreyle ve telefonla): ikizi eklenmiyor, o hesap açılıyor
- [ ] İki sohbette aynı anda video yollama; bekleyeni iptal edince süren durmuyor
- [ ] Odayı susturup hemen sesini açma (ve tersi): ikinci dokunuş geçerli kalıyor

### 0.2.0 (2026-12-23)
- [ ] Telefon yan tutulunca: dik dock, iki sütun, tam ekran oda; kamera deliği ve gezinme çubuğu hiçbir şeyin üstüne binmiyor, durum çubuğu gizleniyor
- [ ] Açık odada telefonu çevirme: okunan yer, yarım mesaj ve açık klavye korunuyor
- [ ] Masaüstünde sohbetler arasında hızlı geçiş: hiçbiri yer tutucularda kalmıyor

### Yeni paketler (2026-12-23): GitHub'ın makinelerinde kurulup açılıyor; gerçek bilgisayarda denenecek
- [ ] Windows: kurucu, giriş, mesajlaşma, bildirim ve üstüne tıklama, tepsi, bilgisayar açılınca başlama
- [ ] Windows: uygulama içinden güncelleme (0.1.x → sonraki)
- [ ] .rpm Fedora'da, .deb Ubuntu / Debian'da: giriş, bildirim, `matrix:` bağlantısı, parola penceresiyle güncelleme
- [ ] Flatpak: bir kez komutla adrese geçiş, sonraki güncellemenin uygulamanın içinden gelmesi
- [ ] AppImage: GNOME, KDE ve niri'de açılış; tarayıcıda bağlantı açma; kendini güncelleme
- Eksik: Windows'ta uygulama içi arama ve video sıkıştırma; Windows kurucusunun imzası (sertifika ücretli)

Sonraki aşama için öneriler (önce Figma, onay): sesli mesaj, konu dizileri.
Figma güncel: sayfa 04 (telefon, 55:5990), 06 (kompakt, 55:7960) ve 07 (geniş, 55:3420) "Güncel uygulama 0.1.0" bölümleri; 05 (yatay telefon, 59:1252) 0.2.0.

---

Aşağısı kullanıcının ilk telefon testinden (2026-11-22) kalan eski liste.

İlk telefon denemesinden sonra kullanıcının bulduğu sorunlar. Sırayla, her adım telefonda denenerek ilerlenecek.

## Karar bekleyen fikirler
- **Geliştirici ayarları** (kullanıcının fikri, 2026-12-23): Hakkında'da maskota birkaç kez dokununca teşekkürün yanında "Geliştirici ayarlarını açmak ister misin?" diye sorulsun.
  İşe yarayan ama son kullanıcının ihtiyacı olmayan bazı ayarlar normal ayarlardan gizlenip oraya taşınsın. Hangileri olacağına kullanıcı karar verecek; o zamana dek kodlanmaz.

- **Yan yana birden çok sohbet** (kullanıcının isteği, 2026-12-23; biçimi onay bekliyor, sonra önce Figma): geniş pencerede oda alanı bölünür. Arka uç birden çok açık
  çizelgeyi zaten taşıyor (`AppState.zamanlar`); arayüzde `durum/zaman.svelte.ts` ve `durum/yazma.svelte.ts` tek örnek, bölme başına örnek olmaları gerekiyor
  (kullananlar: Oda, YazmaAlani, Cizelge, OdaIciArama, Goruntuleyici). Okundu bilgisi yalnızca odaktaki bölmeden gider.

## 1. Çökme ve kırık akışlar — KODDA DÜZELTİLDİ (2026-11-23), telefonda doğrulanacak
- Düzeltildi: seçiciden boş dönünce çökme, medya ekranı kapanmıyordu (gezinme `#geriGit`), profil her girişte yükleniyordu (önbellek), Matrix avatarı (`ben` DTO'sunda `avatar_mxc`), çıkışta "destroyed mutex" çökmesi, matrix.org girişinde yanlış "sertifika iptal edildi" (CertificateVerifier.kt).
- Doğrulanmadı: fotoğraf gönderme.
- Fotoğraf ekle → seçiciden **hiçbir şey seçmeden geri gelince uygulama çöküyor** (`src/lib/medya/MedyaAkisi.svelte`: boş/iptal edilen `<input type=file>` durumu; logcat `rubychat` etiketine bak).
- Dosya/medya ekranı açılıyor ama **kapanmıyor** (✕ / geri tuşu çalışmıyor; katman `src/lib/medya/katman.ts` → `gezinme` yığını).
- **Fotoğraf gönderilemiyor** (sıkıştırma → `medya_parca_yaz` → `medya_gonder` zincirinde nerede koptuğunu logcat ile bul).
- Ben/profil sayfası her girişte adı vb. **yeniden yüklüyor**; bir kez al, önbellekte tut.
- **Matrix profil fotoğrafı görünmüyor** (avatar mxc → `medya://` şeması; kendi avatarımız `ben` DTO'sunda yok olabilir).

## 2. Hız: açılış, oda açma, arka plan eşitleme
- Yapıldı (2026-11-23): yayın derlemesi (opt-level 2, strip), sliding sync sürümü ilk girişte keşfedilip dosyada saklanıyor. Telefonda ölçülmedi.
- Uygulama açılışı ve oda açılışı çok yavaş.
- Hedef: açılışta önbellekten ANINDA liste (SQLite durum deposu + sliding sync önbelleği), oda açınca son mesajlar anında (Timeline olay önbelleği / `event_cache` etkin mi kontrol et), arka planda eşitleme sürer.
- Arka planda eşitlemeyi canlı tutmak (Android ön plan servisi) ve ileride push (UnifiedPush) düşünülecek.

## 3. Anlık mesaj araması (binlerce mesaj) — KODLANDI (2026-11-23), DERLENMEDİ / telefonda denenmedi
- Yapıldı: tantivy 0.26 yerel dizin (`src-tauri/src/matrix/dizin.rs`), Türkçe katlama + önek araması, canlı besleme + geriye doğru doldurma (ilerleme diske yazılır, yeniden başlatınca sürer), komutlar `mesaj_ara` / `dizin_durumu` / `olaya_git`, arayüz `src/lib/arama-mesaj/` (sohbet listesinde "Mesajlar" bölümü, oda başlığında arama düğmesi + katman, sonuca atla + vurgula). Ayrıntı: `docs/MIMARI.md` "Mesaj araması".
- Sonuca atlama: odaklı çizelge DEĞİL; açık odanın çizelgesinde olay yoksa `olaya_git` en çok 60×50 olay geriye sayfalar, sonra kaydırır + vurgular. Daha eski mesajlar bulunamaz (uyarı gösterilir).
- Kalan / bilinen sınırlar: arama alanı ekranın altına taşınacak (bileşenler yerleşimden bağımsız yazıldı); kapalıyken kaçan mesajlar (doldurması bitmiş odalarda) dizine girmez; sonradan katılınan odalar sonraki açılışta doldurulur; oda başına 20 000 olay sınırı; sesli/konum mesajları dizinlenmez; kullanıcı adına göre arama / tarih süzgeci yok; Cargo.lock henüz güncellenmedi (ilk derlemede güncellenir).

## 4. Arayüz hâlâ kötü
- Kullanıcı: "UI hâlâ korkunç". Telefonda ekran görüntüleriyle tek tek ele alınacak; dosya yükleme ekranı öncelikli.
- Yeni APK'yı adb ile YÜKLEME: 190 MB aktarım USB internet paylaşımını düşürüyor. Bunun yerine: `cd src-tauri/target/apk-sun && python3 -m http.server 8765 --bind <USB ağ IP>` → telefonda tarayıcıdan indir.

## 5. Mesajlaşma özellikleri + Alanlar hatası — KODLANDI (2026-11-23), DERLENMEDİ / telefonda denenmedi
- **Hata (Alanlar)**: alan oda gibi listeleniyordu, dokununca siyah ekran. Düzeltildi: `OdaOzeti.alan`, alanlar sohbet listesinden çıktı, "Alanlar" sekmesi gerçek (liste + alan görünümü +
  alt alanlar + katıl), `zaman::ac` alanı reddeder, `Oda.svelte` hiçbir koşulda siyah kalmaz (hata durumu + zaman aşımı + boundary). Ayrıntı: `docs/MIMARI.md` "Mesajlaşma özellikleri ve Alanlar".
- **Ayrıca bulunan hata**: mesaj satırlarında `data-olay-id` yoktu; arama sonucuna "atla" kaydırıp vurgulamıyordu. Eklendi.
- Yapıldı: tepkiler, silme, yanıt (+ kaydırarak yanıt), düzenleme, emoji seçici, özel emoji + çıkartma (MSC2545), biçimli mesaj (Markdown → HTML, güvenli gösterim),
  yazıyor göstergesi, okundu bilgisi, sabit mesajlar, anketler, iletme, varlık, bağlam menüsü.
- Telefonda denenecek: her şey (hiçbiri çalıştırılmadı); özellikle özel emoji / çıkartma paketleri (sunucuya `/state` isteği), sabit mesaj metinleri, sağa kaydırma ile yanıt.
- Kalan: mention gönderme (`m.mentions`), thread görünümü, özel emoji ile tepki verme, medyaya açıklama düzenleme, anket düzenleme, tepki / yanıt için çevrimdışı kuyruk davranışının sınanması.

## 6. Aramalar: Element Call — KODLANDI (2026-11-23), DERLENMEDİ / hiçbir yerde denenmedi
Ayrıntı: `docs/MIMARI.md` "Aramalar: Element Call". Kullanıcının yapması gerekenler:
- `npm install` (package.json'a `@element-hq/element-call-embedded` 0.28.2 eklendi, kurulum yapılmadı; kurulana dek yedek olarak call.element.io kullanılır). Paketin klasör düzeni (`dist/index.html`?) doğrulanmadı; `vite.config.ts` `dist/` ya da kökü arar.
- Derle (`cargo`: `experimental-widgets` ve linux `webkit2gtk` eklendi; `Cargo.lock` güncellenecek). Derleme hatası olursa özellikle `ec.rs`teki ruma tür adlarına (`MemberHints`, `RtcDecline`, `OriginalSyncCallMemberEvent`) bak.
- Linux: `gst-inspect-1.0 nicesrc` (yoksa `libnice-gstreamer1`); WebRTC/ses ve `getDisplayMedia` denemesi; Wayland + X11.
- Android: ses (ahize/hoparlör/Bluetooth), kilit ekranı/arka plan, mikrofon ve kamera izni akışı, "Kapat" bildirim eylemi, Bluetooth için BLUETOOTH_CONNECT çalışma anı izni (şimdilik istenmiyor).
- Eksik: uygulama arka plandayken gelen DM araması için sistem bildirimi/zil (yalnızca uygulama içi şerit + titreşim var); `m.rtc.notification` zili; EC adresini Ayarlar'dan değiştirme (sabit: `ec.rs` `EC_YEDEK_URL`); EC 0.28.x ↔ matrix-sdk 0.20.1 yetki uyumsuzluğu (`rtc_livekit_*`) gerçek aramada izlenmeli.

## 3.0 için çizilecek, onay bekleyen (2026-12-23)
- [ ] Yan yana sohbet: bütün bölmeler için tek yazma kutusu; üstündeki anahtar "her sohbetin yazısı ayrı kalsın" (açıkken geçilen sohbet kendi taslağıyla açılır).
- [ ] Aramalar ikiye iner: genel arama (liste altı + Ctrl+Boşluk aynı pencere; komutlar `>` ile) ve sohbette ara (bilgisayarda düğmenin altında, telefonda altta).
- [ ] Güncellemeler sayfasının üstünde sürüm tanıtımı (yeni yıl teması, hafif kar), "yeni sürümde neler geldi" turu, sürüme dağ adı.

## 3.1'den kalan (2026-12-25)
- [ ] Yeni maskot çizimleri taslakta duruyor. Logo, manzara ve oturan rakun 3.1'e girdi; eski logo `docs/marka/eski/`.
- [ ] Gerçek cihazda dene: fareyle dosya ve klasör sürükleme (Windows, Linux), Flatpak'ta portal üzerinden bırakma, "Birlikte aç" penceresi.
- [ ] 3.4.1: Fedora'da H.265 video açma ve gönderme, gönderilen videonun kapağı; yazarken Ctrl+Q ile çıkınca karşıda "yazıyor…"un kalkması.
  CI'da kurulu paketle geçti (2026-12-28, boş sunucu): yukarıdakilerin hepsi, fareyle dosya bırakma (.deb), bağlantıyla katılma, davet kabul ve ret, dolu adresin
  söylenmesi, oda kurma, dar pencerede Profil / Sohbetler düğmeleri, ayar dosyasının bütün satırları, "Klasörü aç" (.deb). Elle denenince tiklenir.
- [ ] ZIP'in içindeki tek dosya için "Birlikte aç" yok.

## 4.0.0 için (3.4.2 olarak başladı, 2026-12-28)
- [ ] Yeni site (2026-12-30): kaydırınca geçen dört temalı gün, batan ada, harf harf kilitlenen mesaj; "Tema yap" ayrı sayfa. Tarayıcıda 375, 1075, 1440 denendi; gerçek telefonda denenecek
- [ ] OAuth sunucusunda (matrix.org) başka bir oturumu kapatma: Ben › Güvenlik › Oturumu kapat, hesap sayfasını o oturumla açar; dönünce liste yenilenir (kodlandı, gerçek hesapta denenecek).
- [ ] Sonradan kurulan video çözücüsü: kütüphane GStreamer'ın listesinden sonra kurulmuşsa liste açılışta silinir, GStreamer yeniden yazar (`cozucu_listesi.rs`; kodlandı, CI'da derlenecek)
- [ ] Yanıt şeridinin kendi zemini var, balonların üstüne binmiyor; uzun ad "…" ile kesiliyor (kodlandı, telefonda denenecek)
- [ ] Mesaj menüsü telefonda daha küçük, uzun gönderen adı "…" ile kesiliyor (kodlandı, telefonda denenecek)
- [ ] Klasör çubuğu telefonda 52 yerine 44px (kodlandı, telefonda denenecek)
- [ ] Masaüstü uygulaması telefon görünümüne geçmiyor: dar pencerede kompakt düzen, en küçük genişlik 640 (kodlandı, gerçek pencerede denenecek)
- [ ] Sohbet listesinin altındaki arama alanı dolgulu kart, satırlar altında soluyor (kodlandı, denenecek)
- [ ] Launcher: "… sohbet daha" satırı kalktı, bütün sohbetler listede; kısa sabit boy, alttan çekince uzar, çift tık olağan boy; liste kenardan bir satır önce kayar; seçim tek kutu, yayla süzülür (kodlandı, denenecek)
- [ ] Kartların köşesindeki açık renkli iz: yarı saydam kenarın altından zemin taşıyordu, `background-clip` tek kuralla her yerde (kodlandı, gerçek pencerede bakılacak)
- [ ] Mesaj biçimi: Balon / Düz (Görünüm) (kodlandı, gerçek hesapta resim, yanıt ve çıkartmayla denenecek)
- [ ] Bulanıklık ayarı, kendiliğinden kapalı. GTX 1650'de açılışta 1–2 ms, kaydırmada fark yok; telefonda ve eski ekran kartında ölçülecek
- [ ] Tema dosyasında `[look]`, balon renkleri ve `[scenery]`; manzarası olan tema bir kez sorar (kodlandı, gerçek dosyayla denenecek)
- [ ] Yeni mağaza temaları: Catppuccin Latte, Rosé Pine Moon; Everforest, Catppuccin, Rosé Pine ailelerine manzara. 4.0.0 ile BİRLİKTE yayınlanır, eski sürüm yeni satırları hata sayar
- [ ] Tanıdık görünümler (kullanıcı, 2026-12-30): rubycord, rubysapp, rubygram, rubymessage, rubyslak, rubyterm. Ad bu tarzda olur, "… benzeri" yazılmaz (kodlandı, denenecek)
- [ ] Launcher'da süzgeç geçişi: hap süzülür, liste hapın gittiği yandan gelir, önizleme belirir; Tab basılıyken liste oynamaz; Ctrl+H / Ctrl+L önceki / sonraki süzgeç (kodlandı, denenecek)
- [ ] rubyaero ve cam seçeneği (`[look] glass`, `appearance.glass`): Windows 7 camı. Duvar kâğıdı, füme çubuk, cam başlıklar, "Yeni" başlat küresi; açılan kartlarda gerçek bulanıklığın üstünde renkli cam (`src/styles/cam.css`; kodlandı, gerçek pencerede ve telefonda denenecek)
- [ ] Görünüm'de temanın belirlediği her seçimde "Tema" var ve seçili durur; başka seçim yalnızca onu temadan alır, "Tema" geri verir (kodlandı, denenecek)
- [ ] Telefonda kaydırma tıkanmıyor: klasörler → Alanlar → Profil tek çizgi, alt menüyü sürükleyince sayfalar parmağı izler (kodlandı, telefonda denenecek)
- [ ] Resim, video ve dosya açıklamasında etiket, kalın yazı ve bağlantı çiziliyor (`zaman.rs`, `MesajBalonu.svelte`; Rust yarısı CI'da derlenecek, gerçek hesapta denenecek)
- [ ] Temalar sayfası telefonda sondaki bir tema seçiliyken boş açılıyordu (kodlandı, telefonda denenecek)
- [ ] İstekler sayfası yeniden yazıldı (Figma "04 · Telefon", bölüm H): rakunlu pano, boşken adresini kopyala; gerçek telefonda davet, kapıdaki kişi ve geri çekme denenecek
- [ ] Bütün temalarda bölge renkleri (çubuk, liste, başlık), sohbet deseni ve çoğunda süzülen parçacık (kodlandı, denenecek)
- [ ] Tema kurarken sayfanın içinde "neler değişsin" ve Performans soruları; temanın zorunlu tuttuğu parçalar kilitli (kodlandı, denenecek)
- [ ] Sakura ve Sakura Night: boş sayfanın sağında ayrıntılı ağaç, kâğıt fenerler, taş fener, süzülen yapraklar; sohbetin arkası sade (kodlandı, gerçek pencerede ve telefonda denenecek)
- [ ] Görünüm'ün başında Temalar bölümü (kodlandı, denenecek)

## Karar bekleyen (2026-12-30)
- [ ] Temalar düzeni de değiştirebilsin: `chat.messages = "bubbles" | "flat"` (düz: balonsuz, solda resim, üstte ad ve saat), tema dosyasında `[layout]`
- [ ] Temalar sayfası (Görünüm › Temalar, 2026-12-30, 4.0.0'da çıkacak; kodlandı, denenmesi bekleniyor): kart listesi, seçilen temayı giyen küçük demo rubychat, kur / kaldır, kendi `.toml` dosyanı içeri aktarma (tek satır uyarıyla). Denenecek: gerçek uygulamada ve telefonda kurma, yeniden açınca durması, telefonda dosya seçici, sitede yeni tema çıkınca listeye gelmesi
- [ ] Android mağazası (2026-12-30, kullanıcı erteledi): öneri, GitHub Pages'te kendi F-Droid depomuz (Neo Store'a adresle eklenir, aynı imza). IzzyOnDroid yapay zekâyla yazılmış kodu ve 30 MB üstünü almıyor;
  F-Droid en az 6 ay açık geliştirme ve kaynaktan derleme istiyor (hazır libwebrtc takılabilir). APK 131 MB: `librubychat_lib.so` sıkıştırılmadan duruyor, sıkıştırmak indirmeyi kabaca yarılar
- [ ] Ad değişikliği: "Ruby Chat" adlı bir yapay zekâ sevgili uygulaması var

## 3.4 için: ayar dosyası (karar 2026-12-26; 3.4.0 ile çıktı; aşağıdakiler gerçek uygulamada denenecek)
Ayrıntı: `docs/MIMARI.md` "Ayar dosyası". Dil TOML; Lua yalnızca ileride, ayrı ve izin isteyen bir eklenti sistemi olursa.
Denenecek (masaüstünde, gerçek uygulamada):
- [ ] Görünüm › Gelişmiş › Ayar dosyası › Oluştur: dosya ve `themes/everforest.toml` oluşuyor, klasör açılıyor
- [ ] Bir satırın `#` işaretini silip kaydedince hemen uygulanıyor; satırı kapatınca kendi seçimin geri geliyor (düzenleyiciler: vim, VS Code, GNOME metin düzenleyici)
- [ ] `theme = "everforest"`; uygulamayı kapatıp açınca ilk görüntü de o renklerde
- [ ] Hatalı satır: uygulama açılıyor, satır numarası söyleniyor, öteki satırlar geçerli
- [ ] Dosyadan gelen ayarı uygulamadan değiştirmeye çalışınca "config.toml'dan geliyor" deniyor
- [ ] Kısayol değiştirme (`search = "Alt+K"`): eski tuş bırakılıyor, ipuçlarında ve yardım listesinde yenisi yazıyor
- [ ] Uygulamada açık olan bir korumayı dosyadan kapatmaya çalışınca (`strip_metadata = false`) koruma açık kalıyor ve satır söyleniyor
- [ ] "Klasörü aç" (Ayar dosyası ve Güncellemeler): 3.4.0-beta.1'de Flatpak'ta açılmıyordu; .deb / .rpm, AppImage ve Windows'ta da denenecek
- [ ] Flatpak: dosya uygulamanın kendi klasöründe; `~/.config/rubychat` izni verilince oradan okunuyor. Windows: `%APPDATA%\rubychat`
Kullanıcıya sorulacak: çelişince dosyanın kazanması (öneri olarak böyle yapıldı); Figma'da çizilmedi.
Sonraya: kilitli ayarın ekranda da belli olması; Android'de ayarları içe/dışa aktarma; dil ayarı.

## Kullanıcılardan gelen eleştiriler (2026-12-27; kararı bekliyor)
- [ ] Arama dizini diskte şifreli dursun: veritabanı şifreli, ama `arama-dizini` çözülmüş metni açık tutuyor (klasör yalnızca kullanıcıya açık, 0700)
- [ ] Hesap değiştirme Profil'in yanından: küçük ok, açılan listede öteki hesaplar ve "hesap ekle"
- [ ] Geniş pencerede ayar sayfaları tek, daha dar sütun
- [ ] Ayarlar bugün bütün hesaplarda ortak; hesap başına olsun mu

## 4.0 için (karar 2026-12-26)

Temel düzen donduruldu; buraya kadar büyük arayüz değişikliği yok.

- [ ] Sağ tarafa taşıma desteği: şerit ve liste sağda durabilsin. Başlamadan önce kapsamı sorulacak (yalnızca şerit mi, liste de mi; telefonda ne olacağı)

## 25 Aralık gecesi: güvenlik, hız, temizlik
Denenecek:
- [ ] Linux: gelen video ve ses oynuyor, sarılıyor (3.1.0'da Flatpak'ta hiç oynamıyor; .deb, .rpm ve AppImage da aynı WebKitGTK'yı kullanır, onlarda da denenmeli); büyük video; ağ yavaşken bekleyip açılıyor
- [ ] Linux: gönderilecek videonun önizlemesi, süresi ve kapak karesi her seferinde geliyor
- [ ] Aynı mesaj iki kez gelince oda açılıyor ("Oda açılamadı" yok)
- [ ] matrix-sdk 0.20.1'e geçiş: eski hesap, eski mesajlar, şifreli odalar, arama. Depo yeni biçime geçer; sonra 3.1.0'a dönüş açılmayabilir
- [ ] Android: uzun oturum ve uzun arama sonrası uygulama kapanmıyor
- [ ] Kalite menüsü: Düşük her zaman en hafifi
- [ ] Yeni cihazda girişten sonra doğrulama: istek öteki cihazda (Element ve rubychat) ilk seferde görünüyor; 15 saniye yanıt yoksa "Yeniden gönder" çıkıyor ve çalışıyor
- [ ] Bölüm geçişi (2026-12-26): geniş düzende Sohbetler ↔ Profil / Alanlar / Keşfet / Görünüm takılmıyor mu; dönünce açık klasör, listedeki yer ve
  yarım mesaj duruyor mu; raydaki okunmamış sayısı ("75", "99+") tek satırda mı.
- [ ] "+" menüsü sohbetin ortasındayken anında açılıyor; fotoğrafların köşesi balonla uyumlu; Vim göstergesi yazıyı itmiyor
- [ ] Mesaj menüsü kısa pencerede küçülüyor (önce sıkı satır, sonra iki sütun, en son kaydırma) ve üst çubuğun üstüne çıkmıyor
- [ ] Kompakt düzende İstekler listenin üstüne binmiyor, kartının içinde onun yerini alıyor; geri okuyla ya da Sohbetler düğmesiyle liste dönüyor
- [ ] Oda ayarları: kısa sayfa, satıra dokununca açılan kartlar; ad, konu, adres, "Kim katılabilir", "Geçmişi kim görür", kaydet çubuğu
- [ ] Grup, alan ve profil resmi olarak SVG seçiliyor; saydam logonun arkası siyah değil beyaz
- [ ] Sohbet bilgisi › Görünüm kartı sayfa başlığının üstüne taşmıyor
- [ ] Linux, pencere telefon genişliğinde: alttaki Profil ve Sohbetler düğmeleri doğru sayfada duruyor (yarı yolda Alanlar'a dönüyordu)
- [ ] Linux, dar pencere: Ayarlar'da iki satıra inen başlıklar (Gizlilik, Klavye kısayolları) kartın kenarına yapışmıyor
- [ ] Telefon: Sohbet bilgisi'nde iki satırlık konu yazısı sola yaslı, üstündeki ad ortada (görüldü, dokunulmadı)
- [ ] Sohbet içi arama: yazma alanının yerinde; Kimden kartı, Medya, ˄ ˅, Liste; Vim'de `/`
- [ ] Telefon: videoya dokununca düzenleyicide ilk kare görünüyor (3.1.0'da boştu); kalite menüsü hiçbir şeyin altında kalmıyor
- [ ] Telefon: "Konu" kutusu yazıyla birlikte büyüyor; kaydırılan satırlar sistem tuşlarının arkasında sönüyor

## 4.1 cilası (2026-12-31, kodlandı; gerçek uygulamada denenecek)
- [ ] İnternet kesilince tek ileti: geniş düzende üstte ince bant, telefonda kapsül; dönünce "Yeniden bağlandı" deyip gidiyor
- [ ] Saydamlık ve bulanıklık: çubuk, liste, Kişiler, oda başlığı, yazma çubuğu, ayarlar. Uzun sohbette kaydırma akıcı mı, özellikle eski ekran kartında ve telefonda
- [ ] Menüler ve kartlar açılırken arkası bir an bile net görünmüyor
- [ ] Başlıktaki iki panel simgesi: sohbet listesi ve Kişiler; Ctrl+B yalnızca listeyi gizliyor; yeniden açılışta aynı kalıyor
- [ ] Sohbetin ilk açılışı ve listenin kapanışı yumuşak
- [ ] Temalar: hepsi tek sayfada, kart "Neler değişsin" ve "Performans"ı hep gösteriyor; Koyu / Açık / Sistem aynı temanın hâlini değiştiriyor; kendi `.toml` dosyası; telefonda geri tuşu önce kartı, sonra sayfayı kapatıyor
- [ ] 4.0'da kurulmuş tema (ör. Sakura Night) güncelleyince aynı görüntüyle yenisine geçiyor
- [ ] Arama açıkken klasör düzenleme: tepsi yerinde kalıyor, kapanınca arama sürüyor
- [ ] Boş, bekleyen ve hata veren ekranlarda yeni rakun
- [ ] Site: temalar tarayıcının koyusuna ya da açığına uyan hâliyle; elle renk değiştirince indirilen dosya doğru
- [ ] Telefon: İstekler, ayar alt sayfaları, Medya, Sabitlenenler, Alanlar ve Temalar sağa kaydırınca kapanıyor (iç kutularda `touch-action: pan-y` eksikti)
- [ ] Telefon: Ayarlar'da "Arama" ve tuş ipuçları yok; tablete klavye ya da fare takılınca geliyor
- [ ] Telefon: sohbete dokununca sayfa hemen kaymaya başlıyor mu (gerçek uygulamada ölçülecek; 4.0.0'da 320-480 ms bekliyordu). Yapılanlar: sayfa önce yalnız
  başlığıyla girer, mesajlar ilk görüntüden sonra kurulur (dokunuşu bekleten iş, bilgisayarda telefon düzeninde ~23 ms → ~6 ms); geçmiş girdisi ilk
  görüntüden sonra yazılır; yapraklar dokununca durur, 30 sn dokunulmayınca dinlenir (telefonda boştaki yük yarıdan aza indi)
  Telefonun tarayıcısında, geliştirme derlemesi ve demo ile eski / yeni (ortanca): dokunuş → kayma ekran kaydında 210 → 81 ms (9'ar açılış), ilk görüntü 176 → 96 ms,
  görünen kayma 183 → 242 ms; mesajlar ~15 ms geç geliyor (134 → 149 ms). Pil %17, ekran 60 Hz idi
- [ ] Telefon: emoji / çıkartma kartı açılınca klavye kapanıyor; çıkartmalar dörtlü, "Çıkartma yap" paket satırının sonunda makas
- [ ] "+" menüsü ile basılı tutulan "Ara" kartı üst üste binmiyor (`tekMenu.ts`)
- [ ] Alt çubuğun bulanıklığı sohbete girip çıkarken gidip gelmiyor
- [ ] Temalar › rubychat: görünüm değiştirilmişse "İlk hâline döndür", ardından "Geri al"

## 4.1'den sonra (2026-12-31)
- [ ] Basılı tutma menüsü ve hızlı tepkiler telefonun tuşlarının, üstteki saatin altına girmiyor (`src/lib/pay.ts`; 4.1.0'da yok, sonraki sürümde telefonda denenecek)
- [ ] Mobil hız: aynı işler (soğuk açılış, sohbete ve ayarlara giriş, mesajların ve resimlerin yüklenmesi, kaydırma, basılı tutma menüsü) rubychat ve Element X'te yan yana ölçülecek; en çok kazandırandan başlanacak
- [ ] Sohbette bulanıklık: telefonda beş ayrı cam yerine üstte bir, altta bir şerit (`buzlu.css`); telefonda kaydırma ve boşta işlemci yeniden ölçülecek
- [ ] Soğuk açılış: hatırlanan hesapta açılış ekranı ve manzarası kurulmuyor, doğrudan liste (`App.svelte`); telefonda yeniden ölçülecek (4.1.0: 3,4–3,6 sn)
- [ ] Bellek: 4.1.0 telefonda 673 MB, Element X 266 MB; ne kadarı WebView'in kendisi, boş bir WebView ile karşılaştırılacak
- [ ] Mesaj menüsü: küçük, en çok üç eylem + "Daha fazla"; parmak kaldırılmadan kaydırılarak seçiliyor (gerçek telefonda denenecek)
- [ ] Bildirim paneli ikinci açılışta kapanmıyor (`tekMenu.ts`; masaüstünde fare ve klavye kısayoluyla denenecek)
- [ ] İlk sürümde yeni derleme düzeninin toplam süresi (4.0.0: 32 dakika)
