//! Desktop "keep running in the background" commands (the work itself is in masaustu_linux.rs and masaustu_windows.rs; Android has its own service,
//! BaglantiServisi.kt, driven through the JS bridge). Elsewhere they do nothing, so the UI can call them everywhere.
//! Masaüstü "arka planda çalışmaya devam et" komutları (asıl iş masaustu_linux.rs ile masaustu_windows.rs'te; Android'in kendi servisi var, BaglantiServisi.kt,
//! JS köprüsüyle sürülür). Başka yerde hiçbir şey yapmazlar; arayüz her yerde çağırabilir.

use tauri::AppHandle;

/// `acik`: closing the window hides it. `acilista`: also start hidden at login (autostart entry).
/// `acik`: pencereyi kapatmak gizler. `acilista`: oturum açılınca da gizli başlat (otomatik başlatma kaydı).
#[tauri::command]
pub async fn masaustu_arka_plan(acik: bool, acilista: bool) {
    #[cfg(any(target_os = "linux", windows))]
    let _ = tauri::async_runtime::spawn_blocking(move || crate::masaustu::arka_plan_ayarla(acik, acilista)).await;
    #[cfg(not(any(target_os = "linux", windows)))]
    let _ = (acik, acilista);
}

/// Quits for real (Ctrl+Q, the settings button): the window's close button only hides it while running in the background.
/// Gerçekten çıkar (Ctrl+Q, ayarlardaki düğme): arka planda çalışırken pencerenin kapatma düğmesi yalnızca gizler.
#[tauri::command]
pub fn uygulamadan_cik(app: AppHandle) {
    // The window disappears at once; closing the sync loop and the stores (exit's own clean-up) then happens out of sight, so
    // quitting never looks frozen. Nothing is cut short: exit still waits for the same clean-up as before.
    // Pencere hemen kaybolur; eşitleme döngüsünün ve depoların kapanması (exit'in kendi temizliği) sonra görünmeden olur, böylece
    // çıkış hiçbir zaman donmuş görünmez. Hiçbir şey yarıda kesilmez: exit yine önceki temizliği bekler.
    #[cfg(any(target_os = "linux", windows))]
    if let Some(p) = tauri::Manager::get_webview_window(&app, "main") {
        let _ = p.hide();
    }
    app.exit(0);
}
