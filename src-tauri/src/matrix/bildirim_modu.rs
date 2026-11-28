//! Per-room notification mode backed by Matrix push rules (`client.notification_settings()`) and a local timed-mute store.
//! Matrix has no timed mute, so expiry timestamps and the previous user-defined mode live in `app_data_dir/sessiz_sureler.json`
//! (the same client-side approach Element uses) and are restored on expiry or on the next startup.
//! Matrix push kurallarına (`client.notification_settings()`) ve yerel süreli sessiz deposuna dayanan oda başına bildirim modu.
//! Matrix'te süreli sessiz yoktur; bitiş zamanları ve önceki kullanıcı ayarı `app_data_dir/sessiz_sureler.json` dosyasında tutulur
//! (Element'in istemci tarafındaki yaklaşımıyla aynı) ve süre dolunca ya da sonraki açılışta geri alınır.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use matrix_sdk::{
    notification_settings::{IsEncrypted, IsOneToOne, RoomNotificationMode},
    ruma::RoomId,
    Client,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager, State};
use tokio::task::JoinHandle;
use tracing::warn;

use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    tipler::OdaBildirimModu,
};

const DOSYA: &str = "sessiz_sureler.json";

/// Serializes read-modify-write access to `sessiz_sureler.json` so commands and the watcher never race on the temp file.
/// `sessiz_sureler.json` üzerindeki oku-değiştir-yaz işlemlerini sıraya dizer; komutlarla izleyici geçici dosyada yarışmasın.
static DOSYA_KILIDI: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize, Clone, Debug)]
struct SessizKaydi {
    /// Expiry time in ms since the Unix epoch · Unix epoch'tan beri ms cinsinden bitiş zamanı
    bitis: i64,
    /// Previous user-defined mode ("tum" | "bahsetme"), or None if the room used its default · Önceki kullanıcı modu ("tum" | "bahsetme"), oda varsayılanıysa None
    onceki: Option<String>,
}

type SessizHaritasi = HashMap<String, SessizKaydi>;

fn simdi_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn mod_adi(m: RoomNotificationMode) -> &'static str {
    match m {
        RoomNotificationMode::AllMessages => "tum",
        RoomNotificationMode::MentionsAndKeywordsOnly => "bahsetme",
        RoomNotificationMode::Mute => "sessiz",
    }
}

fn mod_coz(ad: &str) -> Option<RoomNotificationMode> {
    match ad {
        "tum" => Some(RoomNotificationMode::AllMessages),
        "bahsetme" => Some(RoomNotificationMode::MentionsAndKeywordsOnly),
        "sessiz" => Some(RoomNotificationMode::Mute),
        _ => None,
    }
}

fn dosya_yolu(app: &AppHandle) -> Sonuc<PathBuf> {
    let kok = app.path().app_data_dir().map_err(|e| Hata::Depolama(e.to_string()))?;
    Ok(kok.join(DOSYA))
}

/// Reads the timer map; treats a missing or unreadable file as empty so corrupted disk state never blocks notifications.
/// Zamanlayıcı haritasını okur; eksik ya da okunamayan dosyayı boş sayar ki bozuk disk durumu bildirimleri kilitlemesin.
fn harita_oku_sync(yol: &Path) -> SessizHaritasi {
    let _kilit = DOSYA_KILIDI.lock().unwrap_or_else(|e| e.into_inner());
    std::fs::read(yol)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

async fn harita_oku(app: &AppHandle) -> SessizHaritasi {
    let Ok(yol) = dosya_yolu(app) else {
        return HashMap::new();
    };
    tokio::task::spawn_blocking(move || harita_oku_sync(&yol))
        .await
        .unwrap_or_default()
}

/// Atomic read-modify-write under `DOSYA_KILIDI` via a `.yeni` temp file, skipping the write when `f` reports no change.
/// `DOSYA_KILIDI` altında `.yeni` geçici dosyasıyla atomik oku-değiştir-yaz; `f` değişiklik yok derse yazmayı atlar.
async fn harita_guncelle<F>(app: &AppHandle, f: F) -> Sonuc<()>
where
    F: FnOnce(&mut SessizHaritasi) -> bool + Send + 'static,
{
    let yol = dosya_yolu(app)?;
    tokio::task::spawn_blocking(move || -> Sonuc<()> {
        let _kilit = DOSYA_KILIDI.lock().unwrap_or_else(|e| e.into_inner());
        let mut harita: SessizHaritasi = std::fs::read(&yol)
            .ok()
            .and_then(|b| serde_json::from_slice(&b).ok())
            .unwrap_or_default();
        if !f(&mut harita) {
            return Ok(());
        }
        if let Some(kok) = yol.parent() {
            std::fs::create_dir_all(kok)?;
        }
        let gecici = yol.with_file_name(format!("{DOSYA}.yeni"));
        std::fs::write(&gecici, serde_json::to_vec_pretty(&harita)?)?;
        std::fs::rename(gecici, &yol)?;
        Ok(())
    })
    .await
    .map_err(|e| Hata::Depolama(e.to_string()))?
}

/// Returns the room's effective notification mode (user rule if set, otherwise room default with `varsayilan: true`)
/// plus any active local timed-mute expiry.
/// Odanın geçerli bildirim modunu (kullanıcı kuralı varsa onu, yoksa `varsayilan: true` ile oda varsayılanını)
/// ve etkin bir yerel süreli sessiz bitişini döndürür.
#[tauri::command]
pub async fn oda_bildirim_modu(app: AppHandle, durum: State<'_, AppState>, oda_id: String) -> Sonuc<OdaBildirimModu> {
    let client = durum.client().await?;
    let id = RoomId::parse(&oda_id)?;
    let oda = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    let ayarlar = client.notification_settings().await;

    let (kip_mod, varsayilan) = match ayarlar.get_user_defined_room_notification_mode(&id).await {
        Some(m) => (m, false),
        None => {
            let sifreli = if oda.latest_encryption_state().await.map(|d| d.is_encrypted()).unwrap_or(false) {
                IsEncrypted::Yes
            } else {
                IsEncrypted::No
            };
            let bire_bir = if oda.active_members_count() == 2 {
                IsOneToOne::Yes
            } else {
                IsOneToOne::No
            };
            (ayarlar.get_default_room_notification_mode(sifreli, bire_bir).await, true)
        }
    };

    let sessiz_bitis = if kip_mod == RoomNotificationMode::Mute {
        let simdi = simdi_ms();
        harita_oku(&app).await.get(&oda_id).map(|k| k.bitis).filter(|&b| b > simdi)
    } else {
        None
    };

    Ok(OdaBildirimModu {
        kip: mod_adi(kip_mod).to_owned(),
        varsayilan,
        sessiz_bitis,
    })
}

/// Writes the room's push-rule mode (`kip`: "tum" | "bahsetme" | "sessiz").
/// For a timed mute (`sure_dk` = 60 / 480 / 1440), remembers the pre-mute user mode locally so `sureleri_izle` can restore it.
/// Odanın push kuralı modunu yazar (`kip`: "tum" | "bahsetme" | "sessiz").
/// Süreli sessizde (`sure_dk` = 60 / 480 / 1440), `sureleri_izle` geri alabilsin diye sessiz öncesi kullanıcı modunu yerelde saklar.
#[tauri::command]
pub async fn oda_bildirim_modu_yaz(
    app: AppHandle,
    durum: State<'_, AppState>,
    oda_id: String,
    kip: String,
    sure_dk: Option<u32>,
) -> Sonuc<OdaBildirimModu> {
    let yeni_mod = mod_coz(&kip).ok_or_else(|| Hata::Diger("geçersiz bildirim modu".into()))?;
    let client = durum.client().await?;
    let id = RoomId::parse(&oda_id)?;
    let _oda = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    let ayarlar = client.notification_settings().await;

    if yeni_mod == RoomNotificationMode::Mute {
        if let Some(dk) = sure_dk.filter(|&d| d > 0) {
            // Read the pre-mute mode BEFORE muting. If already muted (e.g. changing 1h to 8h), keep the original `onceki`
            // so expiry never restores `Mute`.
            // Sessize almadan ÖNCEKİ modu oku. Zaten sessizdeyse (örn. 1 saat -> 8 saat), süre dolunca yeniden sessiz
            // kurulmasın diye ilk `onceki` değerini koru.
            let onceki = match ayarlar.get_user_defined_room_notification_mode(&id).await {
                Some(RoomNotificationMode::AllMessages) => Some("tum".to_owned()),
                Some(RoomNotificationMode::MentionsAndKeywordsOnly) => Some("bahsetme".to_owned()),
                Some(RoomNotificationMode::Mute) => harita_oku(&app).await.get(&oda_id).and_then(|k| k.onceki.clone()),
                None => None,
            };
            ayarlar
                .set_room_notification_mode(&id, RoomNotificationMode::Mute)
                .await
                .map_err(|e| Hata::Matrix(e.to_string()))?;
            let bitis = simdi_ms() + i64::from(dk) * 60_000;
            let anahtar = oda_id.clone();
            harita_guncelle(&app, move |h| {
                h.insert(anahtar, SessizKaydi { bitis, onceki });
                true
            })
            .await?;
            return Ok(OdaBildirimModu {
                kip: "sessiz".to_owned(),
                varsayilan: false,
                sessiz_bitis: Some(bitis),
            });
        }
    }

    ayarlar
        .set_room_notification_mode(&id, yeni_mod)
        .await
        .map_err(|e| Hata::Matrix(e.to_string()))?;
    let anahtar = oda_id.clone();
    if let Err(e) = harita_guncelle(&app, move |h| h.remove(&anahtar).is_some()).await {
        warn!("süreli sessiz kaydı silinemedi ({oda_id}): {e}");
    }

    Ok(OdaBildirimModu {
        kip: mod_adi(yeni_mod).to_owned(),
        varsayilan: false,
        sessiz_bitis: None,
    })
}

/// Restores rooms whose timed mute has expired. Runs immediately once after login and every 60 seconds thereafter.
/// On network/server failure the entry is kept so the next tick retries.
/// Süreli sessizliği dolan odaları geri alır. Giriş sonrası hemen bir kez, ardından 60 saniyede bir çalışır.
/// Ağ/sunucu hatasında kayıt silinmez; bir sonraki turda yeniden denenir.
pub fn sureleri_izle(app: AppHandle, client: Client) -> JoinHandle<()> {
    tokio::spawn(async move {
        let mut aralik = tokio::time::interval(Duration::from_secs(60));
        aralik.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            // Tokio's interval fires immediately on the first tick, then every 60 s.
            // Tokio aralığı ilk tıkta hemen, ardından her 60 sn'de bir ateşlenir.
            aralik.tick().await;
            suresi_dolanlari_isle(&app, &client).await;
        }
    })
}

async fn suresi_dolanlari_isle(app: &AppHandle, client: &Client) {
    let harita = harita_oku(app).await;
    let simdi = simdi_ms();
    let dolanlar: Vec<(String, SessizKaydi)> = harita.into_iter().filter(|(_, k)| k.bitis <= simdi).collect();
    if dolanlar.is_empty() {
        return;
    }

    let ayarlar = client.notification_settings().await;
    let mut silinecekler = Vec::new();

    for (oda_id, kayit) in dolanlar {
        let Ok(id) = RoomId::parse(&oda_id) else {
            warn!("geçersiz süreli sessiz oda kimliği siliniyor: {oda_id}");
            silinecekler.push(oda_id);
            continue;
        };
        let sonuc = match kayit.onceki.as_deref() {
            Some("tum") => ayarlar.set_room_notification_mode(&id, RoomNotificationMode::AllMessages).await,
            Some("bahsetme") => ayarlar.set_room_notification_mode(&id, RoomNotificationMode::MentionsAndKeywordsOnly).await,
            _ => ayarlar.delete_user_defined_room_rules(&id).await,
        };
        match sonuc {
            Ok(()) => silinecekler.push(oda_id),
            Err(e) => warn!("süreli sessiz geri alınamadı ({oda_id}): {e}"),
        }
    }

    if silinecekler.is_empty() {
        return;
    }

    // Only drop entries that were still expired at `simdi`, so a freshly saved newer timer is never overwritten.
    // Yalnızca `simdi` anında hâlâ süresi dolmuş olan kayıtları sil; arada kaydedilen yeni süre ezilmesin.
    if let Err(e) = harita_guncelle(app, move |h| {
        let mut degisti = false;
        for id in silinecekler {
            if h.get(&id).is_some_and(|k| k.bitis <= simdi) {
                h.remove(&id);
                degisti = true;
            }
        }
        degisti
    })
    .await
    {
        warn!("süreli sessiz dosyası güncellenemedi: {e}");
    }
}
