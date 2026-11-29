//! Desktop "keep running in the background" commands (the work itself is in masaustu_linux.rs; Android has its own service,
//! BaglantiServisi.kt, driven through the JS bridge). Elsewhere they do nothing, so the UI can call them everywhere.
//! Masaüstü "arka planda çalışmaya devam et" komutları (asıl iş masaustu_linux.rs'te; Android'in kendi servisi var, BaglantiServisi.kt,
//! JS köprüsüyle sürülür). Başka yerde hiçbir şey yapmazlar; arayüz her yerde çağırabilir.

use tauri::AppHandle;

/// `acik`: closing the window hides it. `acilista`: also start hidden at login (autostart entry through the portal).
/// `acik`: pencereyi kapatmak gizler. `acilista`: oturum açılınca da gizli başlat (portal üzerinden otomatik başlatma kaydı).
#[tauri::command]
pub async fn masaustu_arka_plan(acik: bool, acilista: bool) {
    #[cfg(target_os = "linux")]
    let _ = tauri::async_runtime::spawn_blocking(move || crate::masaustu_linux::arka_plan_ayarla(acik, acilista)).await;
    #[cfg(not(target_os = "linux"))]
    let _ = (acik, acilista);
}

/// Quits for real (Ctrl+Q, the settings button): the window's close button only hides it while running in the background.
/// Gerçekten çıkar (Ctrl+Q, ayarlardaki düğme): arka planda çalışırken pencerenin kapatma düğmesi yalnızca gizler.
#[tauri::command]
pub fn uygulamadan_cik(app: AppHandle) {
    app.exit(0);
}

/// File holding the experimental window transparency (Settings › Appearance › Experimental): "95", "90" or "85" = base opacity in
/// percent, missing = opaque. A window's transparency is fixed when GTK creates it, so the level is read once at start (lib.rs setup),
/// which also hands it to the page (`window.__rubySaydam`); the file, not the page's storage, is the truth, because a restart can come
/// before WebKit has flushed localStorage. Opaque stays the default: a transparent window makes the compositor blend what is behind it
/// on every frame.
/// Deneysel pencere saydamlığını tutan dosya (Ayarlar › Görünüm › Deneysel): "95", "90" ya da "85" = yüzde taban opaklığı, yoksa opak.
/// Pencerenin saydamlığı GTK onu oluştururken sabitlenir; bu yüzden seviye açılışta bir kez okunur (lib.rs setup) ve sayfaya da verilir
/// (`window.__rubySaydam`). Doğru olan sayfanın deposu değil dosyadır, çünkü yeniden başlatma WebKit localStorage'ı diske yazmadan
/// gelebilir. Varsayılan opak kalır: saydam pencere birleştiricinin arkadaki her şeyi her karede karıştırmasına yol açar.
#[cfg(target_os = "linux")]
fn saydam_dosyasi(app: &AppHandle) -> Option<std::path::PathBuf> {
    use tauri::Manager;
    app.path().app_config_dir().ok().map(|d| d.join("saydam-pencere"))
}

/// Saved transparency level; 0 = opaque. Unknown contents count as opaque. · Kayıtlı saydamlık seviyesi; 0 = opak. Bilinmeyen içerik opak sayılır.
#[cfg(target_os = "linux")]
pub fn saydam_seviyesi(app: &AppHandle) -> u8 {
    saydam_dosyasi(app)
        .and_then(|d| std::fs::read_to_string(d).ok())
        .and_then(|m| m.trim().parse::<u8>().ok())
        .filter(|s| matches!(s, 85 | 90 | 95))
        .unwrap_or(0)
}

/// Saves the transparency level and restarts the app so the window is rebuilt with it (the user confirmed in Settings).
/// Inside Flatpak the old sandbox dies with its main process, so the new copy is started through the Flatpak portal
/// (`flatpak-spawn` without `--host`: a fresh sandbox of this same app, no extra permission). The short wait lets this copy release its
/// single-instance D-Bus name first, otherwise the new one would just hand over to it and quit.
/// Saydamlık seviyesini kaydeder ve pencere onunla yeniden kurulsun diye uygulamayı yeniden başlatır (kullanıcı Ayarlar'da onayladı).
/// Flatpak'ta eski kum havuzu ana süreciyle ölür; bu yüzden yeni kopya Flatpak portalıyla başlatılır (`--host` olmadan `flatpak-spawn`:
/// aynı uygulamanın yeni kum havuzu, ek izin gerekmez). Kısa bekleme, bu kopyanın tek kopya D-Bus adını önce bırakmasını sağlar; yoksa
/// yeni kopya işi buna devredip kapanırdı.
#[tauri::command]
pub fn pencere_saydam_uygula(app: AppHandle, seviye: u8) {
    #[cfg(target_os = "linux")]
    {
        let Some(dosya) = saydam_dosyasi(&app) else { return };
        if matches!(seviye, 85 | 90 | 95) {
            if let Some(ust) = dosya.parent() {
                let _ = std::fs::create_dir_all(ust);
            }
            let _ = std::fs::write(&dosya, seviye.to_string());
        } else {
            let _ = std::fs::remove_file(&dosya);
        }
        let Ok(exe) = std::env::current_exe() else { return };
        let betik = "sleep 1.5; exec \"$0\"";
        let mut komut = if std::env::var_os("FLATPAK_ID").is_some() {
            let mut k = std::process::Command::new("flatpak-spawn");
            k.args(["sh", "-c", betik]).arg(&exe);
            k
        } else {
            let mut k = std::process::Command::new("sh");
            k.args(["-c", betik]).arg(&exe);
            k
        };
        if komut.spawn().is_ok() {
            app.exit(0);
        }
    }
    #[cfg(not(target_os = "linux"))]
    let _ = (app, seviye);
}
