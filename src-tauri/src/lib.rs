//! rubychat backend: a thin Tauri shell around matrix-rust-sdk.
//! rubychat arka ucu: matrix-rust-sdk'nın etrafında ince bir Tauri kabuğu.

// Windows has neither the calls nor the encoder that use half of it. · Yarısını kullanan aramalar da kodlayıcı da Windows'ta yok.
#[cfg_attr(windows, allow(dead_code))]
mod android_jni;
mod bildirim;
#[cfg(target_os = "linux")]
mod cozucu_listesi;
mod dil;
mod durum;
#[cfg(target_os = "linux")]
mod gelen_linux;
mod gizli_depo;
mod guncelleme;
#[cfg(target_os = "linux")]
mod guncelleme_flatpak;
mod hata;
mod kurulum_raporu;
#[cfg(target_os = "linux")]
mod masaustu_linux;
#[cfg(any(target_os = "linux", windows))]
mod masaustu_ortak;
#[cfg(windows)]
mod masaustu_windows;
#[cfg(target_os = "linux")]
mod tepsi_linux;
mod arka_plan;
mod ayar_dosyasi;
mod kayit_penceresi;
mod komutlar;
mod matrix;
mod medya;
#[cfg(target_os = "linux")]
mod medya_sunucu;
mod mp4_temizle;
mod paket;
#[cfg(target_os = "linux")]
mod video_sikistir;
mod tipler;

// The desktop system calls, one name for both systems. · Masaüstünün sistem çağrıları, iki sistem için tek ad.
#[cfg(target_os = "linux")]
use masaustu_linux as masaustu;
#[cfg(windows)]
use masaustu_windows as masaustu;
use tauri::Manager;

/// Where Tauri keeps the app's data too; needed before there is an app to ask. · Tauri'nin uygulama verisini tuttuğu yer; soracak uygulama daha yokken gerekir.
#[cfg(windows)]
fn veri_tabani() -> Option<std::path::PathBuf> {
    std::env::var_os("APPDATA").filter(|v| !v.is_empty()).map(Into::into)
}

#[cfg(not(any(windows, target_os = "android")))]
fn veri_tabani() -> Option<std::path::PathBuf> {
    match std::env::var_os("XDG_DATA_HOME") {
        Some(v) if !v.is_empty() => Some(v.into()),
        _ => Some(std::path::PathBuf::from(std::env::var_os("HOME").filter(|v| !v.is_empty())?).join(".local/share")),
    }
}

#[cfg(not(target_os = "android"))]
fn gunluk_dosyasi_ac() -> Option<std::fs::File> {
    let taban = veri_tabani()?;
    let klasor = taban.join(format!("dev.rubyyard.rubychat{}", profil_eki()));
    std::fs::create_dir_all(&klasor).ok()?;
    let yol = klasor.join("gunluk.txt");
    // Rotate on startup once the file grows past 4 MiB so logs cannot fill the disk.
    // Açılışta dosya 4 MiB'ı aşmışsa döndür ki günlükler diski doldurmasın.
    if std::fs::metadata(&yol).is_ok_and(|m| m.len() > 4 * 1024 * 1024) {
        let eski = klasor.join("gunluk.1.txt");
        let _ = std::fs::remove_file(&eski);
        let _ = std::fs::rename(&yol, &eski);
    }
    std::fs::OpenOptions::new().create(true).append(true).open(&yol).ok()
}

/// Without a connection the SDK asks for the server every few seconds and writes the same long error each time (2729 of 4200 lines in one
/// log). One a minute says as much and leaves the rest of the log readable.
/// Bağlantı yokken SDK birkaç saniyede bir sunucuyu yoklar ve her seferinde aynı uzun hatayı yazar (bir günlükte 4200 satırın 2729'u).
/// Dakikada bir satır aynı şeyi söyler ve günlüğün kalanını okunur bırakır.
fn yazilsin_mi(m: &tracing::Metadata<'_>) -> bool {
    static SON: std::sync::Mutex<Option<std::time::Instant>> = std::sync::Mutex::new(None);
    if m.target() != "matrix_sdk::http_client" || *m.level() != tracing::Level::ERROR || !m.is_event() {
        return true;
    }
    let mut son = SON.lock().unwrap_or_else(|e| e.into_inner());
    if son.is_some_and(|s| s.elapsed().as_secs() < 60) {
        return false;
    }
    *son = Some(std::time::Instant::now());
    true
}

/// Logs go to stdout (plus a rotating file on desktop) and to logcat (tag "rubychat") on Android, where stdout is discarded.
/// Günlükler masaüstünde stdout'a (ek olarak dönen dosyaya), Android'de logcat'e ("rubychat" etiketi) gider; Android stdout'u atar.
fn gunlukleri_baslat() {
    use tracing_subscriber::{filter::dynamic_filter_fn, layer::SubscriberExt, util::SubscriberInitExt};
    let filtre = tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| {
        "rubychat_lib=info,matrix_sdk=warn,matrix_rtc_core=info,matrix_rtc_call=info,matrix_rtc_call_sdk=info,matrix_rtc_livekit=info,matrix_rtc_transport=info,matrix_rtc_matrix_sdk=info,livekit=warn,libwebrtc=warn".into()
    });
    #[cfg(target_os = "android")]
    {
        use tracing_logcat::{LogcatMakeWriter, LogcatTag};
        let yazici = LogcatMakeWriter::new(LogcatTag::Fixed("rubychat".to_owned())).expect("logcat");
        tracing_subscriber::fmt().with_env_filter(filtre).with_writer(yazici).with_ansi(false).without_time().finish().with(dynamic_filter_fn(|m, _| yazilsin_mi(m))).init();
    }
    #[cfg(not(target_os = "android"))]
    {
        use tracing_subscriber::fmt::writer::MakeWriterExt;
        if let Some(dosya) = gunluk_dosyasi_ac() {
            // Flatpak sends stdout to /dev/null, so mirror logs to a file alongside stdout (no ANSI escapes in the file).
            // Flatpak stdout'u /dev/null'a gönderir; günlükleri stdout'la birlikte dosyaya da yaz (dosyada ANSI kaçışı yok).
            let yazici = std::io::stdout.and(std::sync::Mutex::new(dosya));
            tracing_subscriber::fmt().with_env_filter(filtre).with_writer(yazici).with_ansi(false).finish().with(dynamic_filter_fn(|m, _| yazilsin_mi(m))).init();
        } else {
            tracing_subscriber::fmt().with_env_filter(filtre).finish().with(dynamic_filter_fn(|m, _| yazilsin_mi(m))).init();
        }
    }

    // A panic inside an async command would otherwise vanish silently and leave the UI waiting forever.
    // Async bir komuttaki panik aksi hâlde sessizce kaybolur ve arayüz sonsuza dek bekler.
    std::panic::set_hook(Box::new(|bilgi| tracing::error!("panik: {bilgi}")));
}

/// Android only: hand the JVM + app context to rustls-platform-verifier before any HTTPS request.
/// Without this the first request (login) panics with "Expect rustls-platform-verifier to be initialized".
/// Yalnızca Android: herhangi bir HTTPS isteğinden önce JVM'i ve uygulama bağlamını rustls-platform-verifier'a ver.
/// Bu yapılmazsa ilk istek (giriş) "Expect rustls-platform-verifier to be initialized" paniğiyle çöker.
#[cfg(target_os = "android")]
fn android_tls_baslat() -> Result<(), String> {
    use jni22::{objects::JObject, JavaVM};
    let baglam = ndk_context::android_context();
    // SAFETY: ndk_context holds valid global pointers to the JavaVM and the Activity for the app's lifetime.
    // GÜVENLİK: ndk_context, uygulama boyunca geçerli JavaVM ve Activity işaretçilerini tutar.
    let vm = unsafe { JavaVM::from_raw(baglam.vm().cast()) };
    vm.attach_current_thread(|env| -> Result<(), jni22::errors::Error> {
        let ctx = unsafe { JObject::from_raw(env, baglam.context().cast()) };
        rustls_platform_verifier::android::init_with_env(env, ctx)
    })
    .map_err(|e| e.to_string())
}

/// RUBYCHAT_PROFIL=deneme runs a second, separate account next to the normal one (own data folder, keyring entry and bus name): for trying
/// things without risking the real session. Empty normally. Desktop only.
/// RUBYCHAT_PROFIL=deneme, normalin yanında ayrı bir hesap çalıştırır (kendi veri klasörü, anahtarlık kaydı ve veri yolu adı): gerçek oturumu
/// riske atmadan denemek için. Normalde boş. Yalnızca masaüstü.
pub fn profil_eki() -> String {
    match std::env::var("RUBYCHAT_PROFIL") {
        Ok(p) if !p.is_empty() && p.len() <= 20 && p.bytes().all(|b| b.is_ascii_lowercase()) => format!(".{p}"),
        _ => String::new(),
    }
}

/// When the process started, for the startup measurements in the log. · Sürecin başladığı an; günlükteki açılış ölçümleri için.
static BASLANGIC: std::sync::OnceLock<std::time::Instant> = std::sync::OnceLock::new();
pub fn calisma_suresi_ms() -> u128 {
    BASLANGIC.get().map(|b| b.elapsed().as_millis()).unwrap_or(0)
}

/// tauri.conf.json and the built interface, compiled in. In one place because the real-server test starts the app too (matrix/gercek_sunucu.rs).
/// tauri.conf.json ve derlenmiş arayüz, ikiliye gömülü. Tek yerde; çünkü gerçek sunucu denemesi de uygulamayı başlatır (matrix/gercek_sunucu.rs).
fn baglam() -> tauri::Context {
    tauri::generate_context!()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    BASLANGIC.get_or_init(std::time::Instant::now);
    // libwebrtc prints its statistics with the locale's decimal separator: "0,5" (Turkish) aborts the process. GTK reads the locale from the
    // environment, so this comes before it and before any thread. LC_ALL would override LC_NUMERIC.
    // libwebrtc istatistiklerini yerel ayarın ondalık ayracıyla yazar: "0,5" (Türkçe) süreci düşürür. GTK yerel ayarı ortamdan okur; bu yüzden
    // ondan ve her iş parçacığından önce gelir. LC_ALL, LC_NUMERIC'i ezerdi.
    #[cfg(all(feature = "yerel-arama", target_os = "linux"))]
    {
        if let Ok(v) = std::env::var("LC_ALL") {
            std::env::set_var("LANG", v);
            std::env::remove_var("LC_ALL");
        }
        std::env::set_var("LC_NUMERIC", "C");
    }
    gunlukleri_baslat();
    #[cfg(target_os = "linux")]
    if paket::flatpak_mi() && std::env::args().any(|a| a == "--guncelle") {
        std::process::exit(guncelleme_flatpak::komut_satirindan());
    }
    // Choose files with the desktop's own window (KDE's on KDE, with its places and previews) instead of GTK's plain one; where the desktop
    // offers none, GTK falls back to its own. The Flatpak always does this. Read when GTK starts, so it comes before it.
    // Dosyalar GTK'nin sade penceresi yerine masaüstünün kendi penceresiyle seçilsin (KDE'de KDE'ninki, yerleri ve önizlemeleriyle); masaüstü
    // sunmuyorsa GTK kendininkine döner. Flatpak'ta hep böyledir. GTK başlarken okur; o yüzden ondan önce gelir.
    #[cfg(target_os = "linux")]
    if std::env::var_os("GTK_USE_PORTAL").is_none() {
        std::env::set_var("GTK_USE_PORTAL", "1");
    }
    #[cfg(any(target_os = "linux", windows))]
    if !masaustu::ilk_kopya_mi() {
        return;
    }
    #[cfg(target_os = "linux")]
    cozucu_listesi::tazele();
    #[cfg(target_os = "android")]
    match android_tls_baslat() {
        Ok(()) => tracing::info!("TLS doğrulayıcı hazır"),
        Err(e) => tracing::error!("TLS doğrulayıcı başlatılamadı: {e}"),
    }
    // libwebrtc is initialised from MainActivity.onCreate on the Java main thread (android_jni.rs, WebrtcKoprusu), not here.
    // libwebrtc burada değil, MainActivity.onCreate'te Java ana iş parçacığında başlatılır (android_jni.rs, WebrtcKoprusu).

    tauri::Builder::default()
        // System browser for account pages (MAS). · Hesap sayfaları için sistem tarayıcısı (MAS).
        .plugin(tauri_plugin_opener::init())
        .register_asynchronous_uri_scheme_protocol("medya", |ctx, istek, yanitci| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move { yanitci.respond(medya::sun(&app, istek).await) });
        })
        // Bundled Element Call, served with its own CSP (see matrix/ec.rs). · Paketlenmiş Element Call, kendi CSP'siyle sunulur (bkz. matrix/ec.rs).
        .register_asynchronous_uri_scheme_protocol("ec", |ctx, istek, yanitci| {
            let app = ctx.app_handle().clone();
            tauri::async_runtime::spawn(async move { yanitci.respond(matrix::ec::sun(&app, istek).await) });
        })
        .setup(|app| {
            let durum = durum::AppState::default();
            // The UI restores the session as its first act; until then other commands wait for it (see AppState::client).
            // Arayüz ilk iş oturumu geri yükler; o zamana dek öteki komutlar onu bekler (bkz. AppState::client).
            durum.geri_yukleniyor.store(true, std::sync::atomic::Ordering::SeqCst);
            app.manage(durum);
            // Started by the autostart entry: hide the window before the main loop ever draws it.
            // Otomatik başlatma kaydıyla açıldı: pencereyi ana döngü onu hiç çizmeden gizle.
            #[cfg(any(target_os = "linux", windows))]
            let gizli = std::env::args().any(|a| a == masaustu::GIZLI_BASLAT);
            #[cfg(windows)]
            masaustu::ilk_pencere(app.handle(), gizli);
            #[cfg(any(target_os = "linux", windows))]
            if gizli {
                masaustu::pencereyi_gizle(app.handle());
            }
            // Desktop: restore the session while the webview is still starting. Android waits for the page (its keystore and TLS
            // glue want the activity up first).
            // Masaüstü: webview daha açılırken oturumu geri yükle. Android sayfayı bekler (keystore ve TLS bağları önce etkinliği ister).
            #[cfg(any(target_os = "linux", windows))]
            {
                let a = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(e) = komutlar::geri_yukle(a).await {
                        tracing::warn!("erken geri yükleme başarısız (sayfa yeniden deneyecek): {e}");
                    }
                });
            }
            // Linux: WebKitGTK ships WebRTC / media capture off; Element Call needs them. · Linux: WebKitGTK WebRTC / medya yakalamayı kapalı getirir; Element Call'un ihtiyacı var.
            #[cfg(target_os = "linux")]
            {
                matrix::ec::linux_medya_ac(app.handle());
                gelen_linux::suruklemeyi_izle(app.handle());
            }
            #[cfg(any(target_os = "linux", windows))]
            masaustu::dinle(app.handle());
            #[cfg(desktop)]
            ayar_dosyasi::izle(app.handle().clone());
            Ok(())
        })
        // Closing the main window hides it while "run in the background" is on (masaustu_ortak.rs). · "Arka planda çalış" açıkken ana pencereyi kapatmak onu gizler.
        .on_window_event(|pencere, olay| {
            #[cfg(any(target_os = "linux", windows))]
            if let tauri::WindowEvent::CloseRequested { api, .. } = olay {
                if pencere.label() == "main" && masaustu::arka_planda_kal() {
                    api.prevent_close();
                    masaustu::pencereyi_gizle(pencere.app_handle());
                }
            }
            #[cfg(not(any(target_os = "linux", windows)))]
            let _ = (pencere, olay);
        })
        .invoke_handler(tauri::generate_handler![
            arka_plan::masaustu_arka_plan,
            arka_plan::uygulamadan_cik,
            ayar_dosyasi::ayar_dosyasi_oku,
            ayar_dosyasi::ayar_dosyasi_olustur,
            komutlar::giris,
            komutlar::oturumu_geri_yukle,
            komutlar::cikis,
            komutlar::hesaplari_al,
            komutlar::hesap_degistir,
            komutlar::ben,
            komutlar::odalari_al,
            komutlar::esitleme_durumu,
            komutlar::oda_sabitle,
            komutlar::odayi_ac,
            komutlar::odayi_kapat,
            komutlar::geri_sayfala,
            komutlar::ileri_sayfala,
            komutlar::canliya_don,
            komutlar::mesaj_ara,
            komutlar::dizin_durumu,
            komutlar::olaya_git,
            komutlar::mesaj_gonder,
            komutlar::okundu_isaretle,
            komutlar::okunmadi_isaretle,
            komutlar::mesaj_yeniden_dene,
            komutlar::arama_turn_sunuculari,
            komutlar::arama_olayi_gonder,
            komutlar::sifreleme_durumu,
            komutlar::capraz_imza_kur,
            komutlar::kurtarma_olustur,
            komutlar::kurtarma_kurtar,
            komutlar::dogrulama_baslat,
            komutlar::dogrulama_kabul_et,
            komutlar::dogrulama_onayla,
            komutlar::dogrulama_eslesmiyor,
            komutlar::dogrulama_iptal,
            komutlar::dogrulama_durumu,
            komutlar::medya_yetenekleri,
            komutlar::medya_parca_yaz,
            komutlar::medya_temizle,
            komutlar::medya_gonder,
            komutlar::medya_gonderimi_iptal,
            komutlar::video_sikistirmayi_iptal,
            komutlar::medya_kaydet,
            komutlar::medya_oku,
            komutlar::medya_sunucusu,
            komutlar::medya_oynatilamadi,
            komutlar::medya_birlikte_ac,
            komutlar::bildirim_izni_durumu,
            komutlar::bildirim_izni_iste,
            komutlar::bildirim_ayarlarini_ac,
            komutlar::disarida_ac,
            komutlar::klasorde_goster,
            komutlar::bildirim_bekleyen_oda,
            komutlar::bekleyen_baglantilari_al,
            komutlar::uygulama_arka_planda,
            komutlar::cihaz_girisi_baslat,
            komutlar::cihaz_girisi_bekle,
            komutlar::cihaz_girisi_iptal,
            komutlar::kayit_yolu,
            komutlar::kayit_adi_dolu,
            komutlar::kayit_sayfasi_baslat,
            komutlar::kayit_sayfasi_bitir,
            komutlar::kayit_formu_baslat,
            komutlar::kayit_formu_devam,
            komutlar::kayit_iptal,
            kayit_penceresi::kayit_penceresi_ac,
            kayit_penceresi::kayit_penceresi_kapat,
            komutlar::pano_yaz,
            komutlar::pano_resim,
            komutlar::pano_dosyalari,
            komutlar::pano_dosyasi_oku,
            matrix::uyeler::uyeleri_listele,
            matrix::uyeler::benim_yetkilerim,
            matrix::uyeler::uye_davet_et,
            matrix::uyeler::uye_cikar,
            matrix::uyeler::uye_yasakla,
            matrix::uyeler::mesajlarini_sil,
            matrix::uyeler::yasak_kaldir,
            matrix::uyeler::guc_ayarla,
            matrix::uyeler::ortak_odalar,
            matrix::uyeler::dm_ac,
            matrix::uyeler::ayrilma_bilgisi,
            matrix::uyeler::oda_ayril,
            matrix::olusturma::oda_olustur,
            matrix::olusturma::adres_uygun,
            matrix::onyukle::odalari_hazirla,
            matrix::onizleme::oda_onizleme,
            matrix::istekler::istekleri_al,
            matrix::istekler::davet_kabul,
            matrix::istekler::davet_reddet,
            matrix::istekler::katilma_istegi,
            matrix::istekler::katilma_yanitla,
            matrix::istekler::dil_ayarla,
            matrix::eylemler::tepki_degistir,
            matrix::eylemler::mesaj_sil,
            matrix::eylemler::mesaj_duzenle,
            matrix::eylemler::yaziyor_bildir,
            matrix::eylemler::mesaj_sabitle,
            matrix::eylemler::sabit_mesajlar,
            matrix::eylemler::anket_olustur,
            matrix::eylemler::anket_oy_ver,
            matrix::eylemler::anket_bitir,
            matrix::eylemler::mesaj_ilet,
            matrix::eylemler::cikartma_gonder,
            matrix::eylemler::varlik_durumu,
            matrix::engelleme::kullanici_engelle,
            matrix::engelleme::engellenenler,
            matrix::engelleme::mesaj_sikayet,
            matrix::taslak::taslaklari_al,
            matrix::taslak::taslak_yaz,
            matrix::galeri::oda_galerisi,
            matrix::bildirim_modu::oda_bildirim_modu,
            matrix::bildirim_modu::oda_bildirim_modu_yaz,
            matrix::bildirim_modu::oda_sesini_ac,
            matrix::paketler::emoji_paketleri,
            matrix::alanlar::alanlari_al,
            matrix::alanlar::alan_icerigi,
            matrix::alanlar::alana_katil,
            matrix::alanlar::yeni_odaya_gec,
            matrix::alanlar::baglanti_onizle,
            matrix::alanlar::oda_baglantisi,
            matrix::alan_yonetimi::alan_yetkim,
            matrix::alan_yonetimi::eklenebilir_odalar,
            matrix::alan_yonetimi::alana_oda_ekle,
            matrix::alan_yonetimi::alandan_cikar,
            matrix::alan_yonetimi::alan_one_cikar,
            matrix::alan_yonetimi::oda_ayarlari,
            matrix::alan_yonetimi::oda_ayarlarini_yaz,
            matrix::alan_yonetimi::oda_avatar_ayarla,
            matrix::alan_yonetimi::oda_avatar_kaldir,
            matrix::kesif::kullanici_ara,
            matrix::kesif::kullanici_profili,
            matrix::kesif::odalari_kesfet,
            matrix::yerel_arama::yerel_arama_var,
            matrix::yerel_arama::yerel_arama_baslat,
            matrix::yerel_arama::yerel_arama_kapat,
            matrix::yerel_arama::yerel_arama_sustur,
            matrix::yerel_arama::yerel_arama_duzey,
            matrix::yerel_arama::yerel_arama_uygulamalar,
            matrix::yerel_arama::yerel_arama_paylas,
            matrix::yerel_arama::yerel_arama_paylasilan_sesler,
            matrix::yerel_arama::yerel_arama_paylasimi_durdur,
            matrix::yerel_arama::yerel_arama_kare,
            matrix::yerel_arama::yerel_arama_aygitlar,
            matrix::yerel_arama::yerel_arama_ses_ayarla,
            matrix::ec::ec_ac,
            matrix::ec::kamera_penceresi,
            matrix::ec::ec_gonder,
            matrix::ec::ec_kapat,
            matrix::ec::ec_aktif_aramalar,
            matrix::ec::ec_sunucu_destekliyor,
            matrix::profil::profil_ad_ayarla,
            matrix::profil::profil_avatar_ayarla,
            matrix::profil::profil_avatar_kaldir,
            matrix::profil::oturumlar_listele,
            matrix::profil::cihaz_yeniden_adlandir,
            matrix::profil::cihaz_cikis,
            matrix::profil::yedek_ayarla,
            matrix::profil::kurtarma_sifirla,
            matrix::profil::cikartma_paketine_ekle,
            matrix::profil::hesap_bilgisi,
            matrix::profil::sifre_degistir,
            matrix::profil::epostalar_listele,
            matrix::profil::eposta_sil,
            guncelleme::uygulama_surumu,
            guncelleme::guncelleme_denetle,
            guncelleme::guncelleme_indir,
            guncelleme::guncelleme_iptal,
            guncelleme::guncelleme_izin_var,
            guncelleme::guncelleme_izin_ac,
            guncelleme::guncelleme_kur,
            guncelleme::guncelleme_portaldan,
            kurulum_raporu::kurulum_raporu,
            kurulum_raporu::kurulum_duzelt,
            matrix::olay_bilgisi::olay_bilgisi,
            matrix::gizlilik::gizlilik_ayarla,
            matrix::gizlilik::yukleme_siniri,
            matrix::medya::video_akilli_sikistir,
        ])
        .build(baglam())
        .expect("rubychat başlatılamadı")
        .run(|app, olay| {
            if let tauri::RunEvent::Exit = olay {
                matrix::eylemler::cikarken_yaziyor_kapat(app);
            }
        });
}
