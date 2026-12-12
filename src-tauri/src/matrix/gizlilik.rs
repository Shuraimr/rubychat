//! Opt-in privacy controls (private read receipts, typing suppression, offline presence) and cached server upload limit.
//! İsteğe bağlı gizlilik ayarları (gizli okundu, yazıyor kapatma, çevrimdışı durum) ve önbellekli sunucu yükleme sınırı.
//!
//! Flags are kept in atomics so sync loops, typing commands and receipt senders read them with zero locking overhead, and
//! persisted to a tiny JSON file in `app_data_dir` so early desktop session restore respects offline presence before the UI mounts.
//! Bayraklar atomiklerde tutulur ki eşitleme döngüleri, yazıyor ve okundu komutları kilitsiz okuyabilsin; ayrıca `app_data_dir`
//! içindeki küçük JSON dosyasına yazılır ki masaüstü erken oturum geri yüklemesi arayüz açılmadan önce çevrimdışı ayarı bilsin.

use std::{
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Duration,
};

use matrix_sdk::{
    ruma::{api::client::presence::set_presence, presence::PresenceState},
    Client,
};
use tauri::{AppHandle, Manager, State};

use crate::{durum::AppState, hata::Sonuc, tipler::GizlilikAyarlari};

/// Fallback upload limit when the homeserver does not advertise one (100 MiB).
/// Sunucu yükleme sınırını bildirmediğinde kullanılan varsayılan sınır (100 MiB).
pub const VARSAYILAN_YUKLEME_SINIRI: u64 = 100 * 1024 * 1024;

static GIZLI_OKUNDU: AtomicBool = AtomicBool::new(false);
static YAZIYOR_KAPAT: AtomicBool = AtomicBool::new(false);
static CEVRIMICI_GIZLE: AtomicBool = AtomicBool::new(false);
static DISKTEN_OKUNDU: AtomicBool = AtomicBool::new(false);

/// Per-user cached upload limit `(user_id, bytes)` so repeated media picker opens avoid extra network calls.
/// Kullanıcı başına önbellekli yükleme sınırı `(user_id, bayt)`: medya seçici yeniden açılınca ağa tekrar sormaz.
static SINIR_ONBELLEK: Mutex<Option<(String, u64)>> = Mutex::new(None);

pub fn gizli_okundu() -> bool {
    GIZLI_OKUNDU.load(Ordering::Relaxed)
}

pub fn yaziyor_kapat() -> bool {
    YAZIYOR_KAPAT.load(Ordering::Relaxed)
}

pub fn cevrimici_gizle() -> bool {
    CEVRIMICI_GIZLE.load(Ordering::Relaxed)
}

fn dosya_yolu(app: &AppHandle) -> Option<PathBuf> {
    let d = app.path().app_data_dir().ok()?;
    let ek = crate::profil_eki();
    let kok = if ek.is_empty() { d } else { d.join(format!("profil{ek}")) };
    Some(kok.join("gizlilik.json"))
}

/// Loads persisted privacy flags once before early background sync starts on desktop.
/// Masaüstünde erken arka plan eşitlemesi başlamadan önce kayıtlı gizlilik bayraklarını bir kez yükler.
pub fn diskten_yukle(app: &AppHandle) {
    if DISKTEN_OKUNDU.swap(true, Ordering::SeqCst) {
        return;
    }
    let Some(yol) = dosya_yolu(app) else { return };
    let Ok(metin) = std::fs::read_to_string(yol) else { return };
    let Ok(ayar) = serde_json::from_str::<GizlilikAyarlari>(&metin) else { return };
    GIZLI_OKUNDU.store(ayar.gizli_okundu, Ordering::Relaxed);
    YAZIYOR_KAPAT.store(ayar.yaziyor_kapat, Ordering::Relaxed);
    CEVRIMICI_GIZLE.store(ayar.cevrimici_gizle, Ordering::Relaxed);
}

fn diske_yaz(app: &AppHandle, ayar: GizlilikAyarlari) {
    let Some(yol) = dosya_yolu(app) else { return };
    let Ok(metin) = serde_json::to_string(&ayar) else { return };
    tokio::task::spawn_blocking(move || {
        if let Some(dizin) = yol.parent() {
            let _ = std::fs::create_dir_all(dizin);
        }
        let _ = std::fs::write(yol, metin);
    });
}

/// Sends an explicit presence state to the homeserver; servers with presence disabled simply fail and are ignored.
/// Anasunucuya açık varlık durumu yollar; varlığı kapatan sunuculardaki hata sessizce yok sayılır.
pub fn varlik_uygula(client: Client, gizle: bool) {
    let Some(ben) = client.user_id().map(|u| u.to_owned()) else { return };
    let durum = if gizle { PresenceState::Offline } else { PresenceState::Online };
    tokio::spawn(async move {
        let istek = set_presence::v3::Request::new(ben, durum);
        let _ = tokio::time::timeout(Duration::from_secs(6), client.send(istek)).await;
    });
}

/// Stores the user's privacy toggles, persists them for next startup, and updates server presence if a session is active.
/// Kullanıcının gizlilik anahtarlarını kaydeder, sonraki açılış için diske yazar ve oturum açıksa sunucu varlığını günceller.
#[tauri::command]
pub async fn gizlilik_ayarla(app: AppHandle, durum: State<'_, AppState>, ayar: GizlilikAyarlari) -> Sonuc<()> {
    let onceki_cevrimici = CEVRIMICI_GIZLE.swap(ayar.cevrimici_gizle, Ordering::Relaxed);
    GIZLI_OKUNDU.store(ayar.gizli_okundu, Ordering::Relaxed);
    YAZIYOR_KAPAT.store(ayar.yaziyor_kapat, Ordering::Relaxed);
    DISKTEN_OKUNDU.store(true, Ordering::SeqCst);
    diske_yaz(&app, ayar);

    if let Some(client) = durum.oturum.read().await.as_ref().map(|o| o.client.clone()) {
        // Send offline whenever hidden is enabled; send online only when transitioning from hidden back to visible.
        // Gizleme açıkken çevrimdışı bildir; yalnızca gizliden görünür duruma geçerken çevrimiçi bildir.
        if ayar.cevrimici_gizle || onceki_cevrimici {
            varlik_uygula(client, ayar.cevrimici_gizle);
        }
    }
    Ok(())
}

/// Returns the homeserver's maximum upload size in bytes (cached per account, falls back to 100 MiB when unknown).
/// Anasunucunun en büyük yükleme sınırını bayt cinsinden döndürür (hesap başına önbellekli; bilinmiyorsa 100 MiB).
#[tauri::command]
pub async fn yukleme_siniri(durum: State<'_, AppState>) -> Sonuc<u64> {
    let client = match durum.client().await {
        Ok(c) => c,
        Err(_) => return Ok(VARSAYILAN_YUKLEME_SINIRI),
    };
    let sahip = client.user_id().map(|u| u.to_string()).unwrap_or_default();
    if let Some(s) = SINIR_ONBELLEK
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()
        .filter(|(k, _)| *k == sahip)
        .map(|(_, v)| *v)
    {
        return Ok(s);
    }
    let sonuc = match tokio::time::timeout(Duration::from_secs(8), client.load_or_fetch_max_upload_size()).await {
        Ok(Ok(sinir)) => {
            let b = u64::from(sinir);
            if b > 0 { b } else { VARSAYILAN_YUKLEME_SINIRI }
        }
        _ => VARSAYILAN_YUKLEME_SINIRI,
    };
    *SINIR_ONBELLEK.lock().unwrap_or_else(|e| e.into_inner()) = Some((sahip, sonuc));
    Ok(sonuc)
}
