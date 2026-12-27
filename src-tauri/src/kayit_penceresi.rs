//! In-app sign-up page (desktop): a separate window of the app with a page of the account's server, so nobody is sent to a browser.
//! matrix/kayit.rs explains which pages these are. When the page is done it jumps to `DONUS`; nothing lives there, so the jump is
//! stopped and its address goes to the UI, which closes the window. Android does the same with a WebView dialog (KayitPenceresi.kt).
//! Uygulama içi kayıt sayfası (masaüstü): hesabın sunucusuna ait bir sayfa, uygulamanın ayrı bir penceresinde; kimse tarayıcıya
//! yollanmaz. Bunların hangi sayfalar olduğunu matrix/kayit.rs anlatır. Sayfa bitince `DONUS`e sıçrar; orada bir şey yoktur, sıçrayış
//! durdurulur ve adresi arayüze gider, pencereyi o kapatır. Android aynısını WebView penceresiyle yapar (KayitPenceresi.kt).

use tauri::AppHandle;

use crate::hata::{Hata, Sonuc};
#[cfg(desktop)]
use crate::matrix::kayit::DONUS;

#[cfg(desktop)]
const ETIKET: &str = "kayit";
/// Counter for unique window labels: `close()` is asynchronous, so reusing one label right after fails.
/// Benzersiz pencere etiketi sayacı: `close()` asenkron olduğundan aynı etiketi hemen yeniden kullanmak başarısız olur.
#[cfg(desktop)]
static SAYAC: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
/// Label of the window that is open now (None after we closed it ourselves). Only that window may report "closed".
/// Şu an açık pencerenin etiketi (biz kapattıysak None). Yalnızca o pencere "kapandı" bildirebilir.
#[cfg(desktop)]
static AKTIF: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);
/// Sent to the UI when the person closes the window themselves. · Kişi pencereyi kendisi kapatınca arayüze gönderilir.
#[cfg(desktop)]
pub const OLAY_KAPANDI: &str = "kayit-kapandi";

/// The page is done; carries the address it jumped to. · Sayfa bitti; sıçradığı adresi taşır.
#[cfg(desktop)]
pub const OLAY_DONDU: &str = "kayit-dondu";

/// The step pages of `/register` (robot check...) call this when they are done (Matrix spec, "fallback"): turned into the same jump.
/// `/register`in adım sayfaları (robot kontrolü...) bitince bunu çağırır (Matrix belirtimi, "fallback"): aynı sıçrayışa çevrilir.
#[cfg(desktop)]
fn bitti_betigi() -> String {
    format!("window.onAuthDone = () => {{ location.href = '{DONUS}?tamam=1'; }};")
}

#[tauri::command]
pub async fn kayit_penceresi_ac(app: AppHandle, adres: String, baslik: String, doldur: Option<String>) -> Sonuc<()> {
    #[cfg(mobile)]
    {
        // Android opens its own WebView dialog from the UI bridge. · Android kendi WebView penceresini arayüz köprüsünden açar.
        let _ = (app, adres, baslik, doldur);
        return Err(Hata::Diger("masaüstü değil".into()));
    }
    #[cfg(desktop)]
    ac(app, adres, baslik, doldur)
}

#[cfg(desktop)]
fn ac(app: AppHandle, adres: String, baslik: String, doldur: Option<String>) -> Sonuc<()> {
    use std::sync::atomic::Ordering;
    use tauri::{webview::PageLoadEvent, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

    let url: tauri::Url = adres.parse().map_err(|_| Hata::Diger("adres".into()))?;
    if url.scheme() != "https" {
        return Err(Hata::Diger("adres".into()));
    }
    // The new window becomes the active one first, so the old one's Destroyed event stays silent.
    // Yeni pencere önce aktif olur; böylece eskisinin Destroyed olayı sessiz kalır.
    let etiket = format!("{ETIKET}-{}", SAYAC.fetch_add(1, Ordering::SeqCst) + 1);
    let eski = AKTIF.lock().unwrap_or_else(|e| e.into_inner()).replace(etiket.clone());
    if let Some(w) = eski.and_then(|e| app.get_webview_window(&e)) {
        let _ = w.destroy();
    }
    let ana = url.host_str().unwrap_or_default().to_owned();
    let uygulama = app.clone();
    let pencere = WebviewWindowBuilder::new(&app, etiket.as_str(), WebviewUrl::External(url))
        .title(baslik)
        .inner_size(480.0, 760.0)
        .min_inner_size(360.0, 480.0)
        .initialization_script(bitti_betigi())
        .on_navigation(move |adres| {
            // Only https, whatever the page redirects to (no http, file, medya, ec, tauri...): the password must never travel in clear
            // text and app-wide schemes must stay out of reach of a foreign page. Our own return address is only read, never opened.
            // Sayfa nereye yönlendirirse yönlendirsin yalnızca https (http, file, medya, ec, tauri... yok): parola düz metin gitmesin,
            // uygulama çapındaki şemalar yabancı sayfanın erişiminden uzak kalsın. Kendi dönüş adresimiz yalnızca okunur, açılmaz.
            if adres.as_str().starts_with(DONUS) {
                let _ = uygulama.emit_to("main", OLAY_DONDU, adres.as_str());
                return false;
            }
            // `about:` is the empty frame a robot check builds itself in. · `about:`, robot kontrolünün kendini kurduğu boş çerçevedir.
            matches!(adres.scheme(), "https" | "about")
        })
        .on_page_load(move |pencere, yuk| {
            // What was typed in the app is put into the page's fields, on this server only. · Uygulamada yazılanlar sayfanın alanlarına konur, yalnızca bu sunucuda.
            let Some(betik) = doldur.as_deref() else { return };
            let ayni = yuk.url().scheme() == "https" && yuk.url().host_str() == Some(ana.as_str());
            if ayni && matches!(yuk.event(), PageLoadEvent::Finished) {
                let _ = pencere.eval(betik);
            }
        })
        .build()
        .map_err(|e| Hata::Diger(format!("kayıt penceresi: {e}")))?;
    let u = app.clone();
    pencere.on_window_event(move |olay| {
        if matches!(olay, WindowEvent::Destroyed) {
            // Report only if this is still the active window and we did not close it ourselves.
            // Yalnızca bu hâlâ aktif pencereyse ve onu biz kapatmadıysak bildir.
            let mut aktif = AKTIF.lock().unwrap_or_else(|e| e.into_inner());
            if aktif.as_deref() == Some(etiket.as_str()) {
                *aktif = None;
                drop(aktif);
                let _ = u.emit(OLAY_KAPANDI, ());
            }
        }
    });
    Ok(())
}

/// Closes it after a successful sign-up (no "closed" event matters then). · Başarılı kayıttan sonra kapatır.
#[tauri::command]
pub fn kayit_penceresi_kapat(app: AppHandle) {
    #[cfg(desktop)]
    {
        // Clear the active label first: a programmatic close must not look like the person closing it.
        // Önce aktif etiketi temizle: kodla kapatma, kişinin kapatması gibi görünmemeli.
        let etiket = AKTIF.lock().unwrap_or_else(|e| e.into_inner()).take();
        if let Some(w) = etiket.and_then(|e| tauri::Manager::get_webview_window(&app, &e)) {
            let _ = w.destroy();
        }
    }
    #[cfg(mobile)]
    let _ = app;
}
