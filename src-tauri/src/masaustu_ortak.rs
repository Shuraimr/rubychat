//! What Linux and Windows do the same way: the window in the background, links handed over by a second start, the tapped notification.
//! The system calls themselves are in masaustu_linux.rs and masaustu_windows.rs; both export these too, so the rest of the app only
//! says `crate::masaustu`.
//! Linux ile Windows'un aynı yaptıkları: arka plandaki pencere, ikinci açılışın devrettiği bağlantılar, dokunulan bildirim. Sistem
//! çağrıları masaustu_linux.rs ile masaustu_windows.rs'te; ikisi bunları da dışa verir, uygulamanın kalanı yalnızca `crate::masaustu` der.

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Mutex,
};

use tauri::{AppHandle, Emitter, Manager};

/// Same as `identifier` in tauri.conf.json; the desktop file and the Start menu entry carry it too.
/// tauri.conf.json'daki `identifier` ile aynı; masaüstü dosyası ve Başlat menüsü kaydı da bunu taşır.
pub const KIMLIK: &str = "dev.rubyyard.rubychat";
/// Started by the autostart entry: no window until the user asks for it. · Otomatik başlatma kaydıyla açıldı: kullanıcı istemeden pencere yok.
pub const GIZLI_BASLAT: &str = "--arka-planda";

// ---- Links · Bağlantılar ----

/// Matrix links received before the webview started listening (`None` once the UI drained them).
/// Webview dinlemeye başlamadan gelen Matrix bağlantıları (arayüz tüketince `None` olur).
static BEKLEYEN_BAGLANTILAR: Mutex<Option<Vec<String>>> = Mutex::new(Some(Vec::new()));

pub fn baglanti_mi(s: &str) -> bool {
    let k = s.trim();
    k.get(..7).is_some_and(|p| p.eq_ignore_ascii_case("matrix:"))
        || k.get(..18).is_some_and(|p| p.eq_ignore_ascii_case("https://matrix.to/"))
        || k.get(..17).is_some_and(|p| p.eq_ignore_ascii_case("http://matrix.to/"))
}

pub fn argv_baglantilari() -> Vec<String> {
    std::env::args().skip(1).filter(|a| baglanti_mi(a)).collect()
}

/// Keeps the links this start came with until the UI asks. · Bu açılışla gelen bağlantıları arayüz sorana dek tutar.
pub fn baglantilari_beklet(uris: Vec<String>) {
    if let Some(bekleyen) = BEKLEYEN_BAGLANTILAR.lock().unwrap_or_else(|e| e.into_inner()).as_mut() {
        bekleyen.extend(uris);
    }
}

pub fn baglanti_yay(app: &AppHandle, uri: String) {
    let mut kilit = BEKLEYEN_BAGLANTILAR.lock().unwrap_or_else(|e| e.into_inner());
    if let Some(bekleyen) = kilit.as_mut() {
        bekleyen.push(uri);
        return;
    }
    drop(kilit);
    let _ = app.emit("rubychat-baglanti", uri);
}

/// Marks the web UI ready for incoming links and returns any that came before, once.
/// Web arayüzünü gelen bağlantılara hazır sayar ve önceden gelenleri bir kez döndürür.
pub fn bekleyen_baglantilari_al() -> Vec<String> {
    BEKLEYEN_BAGLANTILAR.lock().unwrap_or_else(|e| e.into_inner()).take().unwrap_or_default()
}

// ---- Window · Pencere ----

pub fn pencereyi_goster(app: &AppHandle) {
    app.state::<crate::durum::AppState>().arka_planda.store(false, Ordering::Relaxed);
    if let Some(p) = app.get_webview_window("main") {
        let _ = p.unminimize();
        let _ = p.show();
        let _ = p.set_focus();
        // On Wayland, show()+set_focus() alone may leave the window behind others; GTK present() asks the compositor to raise it.
        // Wayland'da show()+set_focus() tek başına pencereyi arkada bırakabilir; GTK present() bileştiriciden pencereyi öne almasını ister.
        #[cfg(target_os = "linux")]
        if let Ok(gtk_p) = p.gtk_window() {
            gtk::prelude::GtkWindowExt::present(&gtk_p);
        }
    }
}

/// Runs `pencereyi_goster` on the main thread (safe from system callbacks and Tokio tasks).
/// `pencereyi_goster`i ana iş parçacığında çalıştırır (sistem geri çağrılarından ve Tokio görevlerinden güvenli).
pub fn pencereyi_goster_ana_iplikte(app: &AppHandle) {
    let a = app.clone();
    let _ = app.run_on_main_thread(move || pencereyi_goster(&a));
}

/// Toggles the main window for the tray icon: hide if visible and focused, otherwise show and focus.
/// Tepsi simgesi için ana pencereyi değiştirir: görünür ve odaktaysa gizle, değilse göster ve odakla.
/// Not on Windows: a click there takes the focus away first, so the window always comes to the front.
/// Windows'ta yok: orada tıklama önce odağı alır; pencere hep öne gelir.
#[cfg(target_os = "linux")]
pub fn pencereyi_gecis(app: &AppHandle) {
    let gorunur_ve_odakta = app
        .get_webview_window("main")
        .map(|p| p.is_visible().unwrap_or(false) && p.is_focused().unwrap_or(false))
        .unwrap_or(false);
    if gorunur_ve_odakta {
        pencereyi_gizle(app);
    } else {
        pencereyi_goster(app);
    }
}

/// Hides the window instead of closing it (see `arka_planda_kal`). · Pencereyi kapatmak yerine gizler (bkz. `arka_planda_kal`).
pub fn pencereyi_gizle(app: &AppHandle) {
    if let Some(p) = app.get_webview_window("main") {
        let _ = p.hide();
    }
    // Hidden = system notifications, without waiting for the page to say so. · Gizli = sistem bildirimi; sayfanın söylemesini beklemeden.
    app.state::<crate::durum::AppState>().arka_planda.store(true, Ordering::Relaxed);
}

/// A notification was tapped: the same window event Android uses (bildirim-sistem.ts).
/// Bildirime dokunuldu: Android'in kullandığı pencere olayının aynısı (bildirim-sistem.ts).
pub fn oda_ac(app: &AppHandle, oda_id: &str) {
    pencereyi_goster_ana_iplikte(app);
    if let (Some(w), Ok(metin)) = (app.get_webview_window("main"), serde_json::to_string(oda_id)) {
        let _ = w.eval(format!("window.dispatchEvent(new CustomEvent('rubychat-oda-ac', {{ detail: {metin} }}))"));
    }
}

// ---- Running in the background · Arka planda çalışma ----

/// Off until a session starts and the UI applies its setting (tercihler.svelte.ts `arkaPlan`): the sign-in window closes for real.
/// Oturum başlayıp arayüz ayarını uygulayana dek kapalı (tercihler.svelte.ts `arkaPlan`): giriş penceresi gerçekten kapanır.
static ARKA_PLAN: AtomicBool = AtomicBool::new(false);

pub fn arka_planda_kal() -> bool {
    ARKA_PLAN.load(Ordering::Relaxed)
}

pub fn arka_plan_isaretle(acik: bool) {
    ARKA_PLAN.store(acik, Ordering::Relaxed);
}

#[cfg(test)]
mod testler {
    use super::baglanti_mi;

    #[test]
    fn yalniz_matrix_baglantilari() {
        for iyi in ["matrix:r/oda:ornek.org", "MATRIX:u/ayse:ornek.org", "https://matrix.to/#/!oda:ornek.org", " https://matrix.to/#/@ayse:ornek.org"] {
            assert!(baglanti_mi(iyi), "{iyi}");
        }
        for kotu in ["", "--arka-planda", "https://ornek.org/matrix:", "file:///etc/passwd", "matrixx", "ş"] {
            assert!(!baglanti_mi(kotu), "{kotu}");
        }
    }
}
