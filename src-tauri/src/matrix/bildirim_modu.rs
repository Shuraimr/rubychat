//! Per-room notification mode backed by Matrix push rules (`client.notification_settings()`) and a local timed-mute store.
//! Matrix has no timed mute, so expiry timestamps and the previous user-defined mode live in `sessiz_sureler.json` in the account's
//! own data folder (the same client-side approach Element uses) and are restored on expiry or on the next startup.
//! Matrix push kurallarına (`client.notification_settings()`) ve yerel süreli sessiz deposuna dayanan oda başına bildirim modu.
//! Matrix'te süreli sessiz yoktur; bitiş zamanları ve önceki kullanıcı ayarı hesabın kendi veri klasöründeki `sessiz_sureler.json`
//! dosyasında tutulur (Element'in istemci tarafındaki yaklaşımıyla aynı) ve süre dolunca ya da sonraki açılışta geri alınır.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use matrix_sdk::{
    notification_settings::{IsEncrypted, IsOneToOne, NotificationSettings, RoomNotificationMode},
    ruma::{OwnedRoomId, RoomId},
    Client,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};
use tokio::{sync::broadcast::error::RecvError, task::JoinHandle};
use tracing::warn;

use crate::{
    dil::sec,
    durum::AppState,
    hata::{Hata, Sonuc},
    komutlar::{kok_dizin, veri_dizini},
    matrix::esitleme,
    tipler::OdaBildirimModu,
};

const DOSYA: &str = "sessiz_sureler.json";

/// Serializes read-modify-write access to `sessiz_sureler.json` so commands and the watcher never race on the temp file.
/// `sessiz_sureler.json` üzerindeki oku-değiştir-yaz işlemlerini sıraya dizer; komutlarla izleyici geçici dosyada yarışmasın.
static DOSYA_KILIDI: Mutex<()> = Mutex::new(());

#[derive(Serialize, Deserialize, Clone, Debug)]
struct SessizKaydi {
    /// Expiry time in ms since the Unix epoch; None = until I turn it on · Unix epoch'tan beri ms cinsinden bitiş; None = ben açana dek
    #[serde(default)]
    bitis: Option<i64>,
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

/// Reads the timer map; treats a missing or unreadable file as empty so corrupted disk state never blocks notifications.
/// Zamanlayıcı haritasını okur; eksik ya da okunamayan dosyayı boş sayar ki bozuk disk durumu bildirimleri kilitlemesin.
fn harita_oku_sync(yol: &Path) -> SessizHaritasi {
    let _kilit = DOSYA_KILIDI.lock().unwrap_or_else(|e| e.into_inner());
    std::fs::read(yol)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

/// `veri` = data folder of the account · `veri` = hesabın veri klasörü
async fn harita_oku(veri: &Path) -> SessizHaritasi {
    let yol = veri.join(DOSYA);
    tokio::task::spawn_blocking(move || harita_oku_sync(&yol))
        .await
        .unwrap_or_default()
}

/// Atomic read-modify-write under `DOSYA_KILIDI` via a `.yeni` temp file, skipping the write when `f` reports no change.
/// `DOSYA_KILIDI` altında `.yeni` geçici dosyasıyla atomik oku-değiştir-yaz; `f` değişiklik yok derse yazmayı atlar.
async fn harita_guncelle<F>(veri: &Path, f: F) -> Sonuc<()>
where
    F: FnOnce(&mut SessizHaritasi) -> bool + Send + 'static,
{
    let yol = veri.join(DOSYA);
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

/// Muted by the user (not by a room default). Read from the SDK's memory, so the list may ask for every room.
/// Kullanıcının sessize aldığı (oda varsayılanı değil). SDK'nın belleğinden okunur; liste her oda için sorabilir.
pub fn sessiz_mi(oda: &matrix_sdk::Room) -> bool {
    oda.cached_user_defined_notification_mode() == Some(RoomNotificationMode::Mute)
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
        harita_oku(&veri_dizini(&app)?).await.get(&oda_id).and_then(|k| k.bitis).filter(|&b| b > simdi)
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
/// A mute remembers the mode it replaced (and its end, when `sure_dk` = 60 / 480 / 1440), so `izle` and `oda_sesini_ac` can put it back.
/// Odanın push kuralı modunu yazar (`kip`: "tum" | "bahsetme" | "sessiz").
/// Sessiz, yerini aldığı modu (`sure_dk` = 60 / 480 / 1440 ise bitişini de) hatırlar; `izle` ve `oda_sesini_ac` onu geri koyabilir.
#[tauri::command]
pub async fn oda_bildirim_modu_yaz(
    app: AppHandle,
    durum: State<'_, AppState>,
    oda_id: String,
    kip: String,
    sure_dk: Option<u32>,
) -> Sonuc<OdaBildirimModu> {
    let yeni_mod = mod_coz(&kip).ok_or_else(|| Hata::Diger(sec("geçersiz bildirim modu", "invalid notification mode").into()))?;
    let client = durum.client().await?;
    let veri = veri_dizini(&app)?;
    let id = RoomId::parse(&oda_id)?;
    let oda = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    let ayarlar = client.notification_settings().await;

    // Read the pre-mute mode BEFORE muting. If already muted (e.g. changing 1h to 8h), keep the original `onceki` so nothing ever
    // restores `Mute`. · Sessize almadan ÖNCEKİ modu oku. Zaten sessizdeyse (örn. 1 saat -> 8 saat) ilk `onceki` değerini koru; hiçbir
    // şey yeniden sessiz kurmasın.
    let kayit = if yeni_mod == RoomNotificationMode::Mute {
        let onceki = match ayarlar.get_user_defined_room_notification_mode(&id).await {
            Some(RoomNotificationMode::Mute) => harita_oku(&veri).await.remove(&oda_id).and_then(|k| k.onceki),
            onceki => onceki.map(|m| mod_adi(m).to_owned()),
        };
        Some(SessizKaydi { bitis: sure_dk.filter(|&d| d > 0).map(|dk| simdi_ms() + i64::from(dk) * 60_000), onceki })
    } else {
        None
    };
    let sessiz_bitis = kayit.as_ref().and_then(|k| k.bitis);

    ayarlar
        .set_room_notification_mode(&id, yeni_mod)
        .await
        .map_err(|e| Hata::Matrix(e.to_string()))?;
    // Show it in the chat list without waiting for the server to echo it. · Sunucunun yankısını beklemeden sohbet listesinde göster.
    oda.update_cached_user_defined_notification_mode(yeni_mod);
    esitleme::odayi_yayinla(&app, &client, &id).await;

    let anahtar = oda_id.clone();
    let yazim = harita_guncelle(&veri, move |h| match kayit {
        Some(k) => {
            h.insert(anahtar, k);
            true
        }
        None => h.remove(&anahtar).is_some(),
    })
    .await;
    match yazim {
        // Without its entry a timed mute would never end: say so. · Kaydı olmayan süreli sessiz hiç bitmezdi: bunu söyle.
        Err(e) if sessiz_bitis.is_some() => return Err(e),
        Err(e) => warn!("sessiz kaydı güncellenemedi ({oda_id}): {e}"),
        Ok(_) => {}
    }

    Ok(OdaBildirimModu {
        kip: mod_adi(yeni_mod).to_owned(),
        varsayilan: false,
        sessiz_bitis,
    })
}

/// Unmute (chat list menu): back to what the room had before it was muted here, or to the account's default when that is not known.
/// Sesi aç (sohbet listesi menüsü): oda burada sessize alınmadan önceki hâline, o bilinmiyorsa hesabın varsayılanına döner.
#[tauri::command]
pub async fn oda_sesini_ac(app: AppHandle, durum: State<'_, AppState>, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    let veri = veri_dizini(&app)?;
    let id = RoomId::parse(&oda_id)?;
    let oda = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    let onceki = harita_oku(&veri).await.remove(&oda_id).and_then(|k| k.onceki);
    sessizden_cikar(&client.notification_settings().await, &oda, onceki.as_deref()).await?;
    esitleme::odayi_yayinla(&app, &client, &id).await;
    if let Err(e) = harita_guncelle(&veri, move |h| h.remove(&oda_id).is_some()).await {
        warn!("sessiz kaydı silinemedi: {e}");
    }
    Ok(())
}

/// Puts `onceki` back; without one the room's own rules go and the account's default applies.
/// `onceki`ni geri koyar; yoksa odanın kendi kuralları silinir ve hesabın varsayılanı geçerli olur.
async fn sessizden_cikar(ayarlar: &NotificationSettings, oda: &matrix_sdk::Room, onceki: Option<&str>) -> Sonuc<()> {
    match onceki.and_then(mod_coz).filter(|m| *m != RoomNotificationMode::Mute) {
        Some(m) => {
            ayarlar.set_room_notification_mode(oda.room_id(), m).await.map_err(|e| Hata::Matrix(e.to_string()))?;
            oda.update_cached_user_defined_notification_mode(m);
        }
        None => {
            ayarlar.delete_user_defined_room_rules(oda.room_id()).await.map_err(|e| Hata::Matrix(e.to_string()))?;
            oda.clear_user_defined_notification_mode();
        }
    }
    Ok(())
}

/// The first look at the timers waits for the first sync, which may bring what another device changed meanwhile.
/// Sürelere ilk bakış ilk eşitlemeyi bekler; o, başka bir cihazın bu arada değiştirdiğini getirebilir.
const ILK_BAKIS: Duration = Duration::from_secs(10);
const BAKIS_ARASI: Duration = Duration::from_secs(60);
/// A timer of a room this account does not have is kept this long past its end (see `devral`). · Bu hesapta olmayan odanın süresi, bitişinden sonra bu kadar tutulur (bkz. `devral`).
const YABANCI_KAYIT_MS: i64 = 30 * 24 * 60 * 60 * 1000;

/// Per account, while it is in use: ends timed mutes, and keeps the chat list's idea of "muted" right when the push rules change here
/// or on another device. `veri` is the account's data folder; it must not be looked up later, the account in use may have changed.
/// Hesap başına, kullanımdayken: süreli sessizleri bitirir ve push kuralları burada ya da başka cihazda değişince sohbet listesinin
/// "sessiz" bilgisini doğru tutar. `veri` hesabın veri klasörü; sonradan bakılmamalı, kullanımdaki hesap değişmiş olabilir.
pub fn izle(app: AppHandle, client: Client, veri: PathBuf) -> JoinHandle<()> {
    tokio::spawn(async move {
        let ayarlar = client.notification_settings().await;
        let mut degisim = ayarlar.subscribe_to_changes();
        devral(&app, &client, &ayarlar, &veri).await;
        let mut sessizler = HashSet::new();
        sessizleri_tazele(&app, &client, &ayarlar, &mut sessizler).await;
        let mut aralik = tokio::time::interval_at(tokio::time::Instant::now() + ILK_BAKIS, BAKIS_ARASI);
        aralik.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        loop {
            tokio::select! {
                _ = aralik.tick() => suresi_dolanlari_isle(&client, &ayarlar, &veri).await,
                d = degisim.recv() => match d {
                    Ok(()) | Err(RecvError::Lagged(_)) => sessizleri_tazele(&app, &client, &ayarlar, &mut sessizler).await,
                    Err(RecvError::Closed) => break,
                },
            }
        }
    })
}

/// Writes the current mode of every room into the SDK's memory (the SDK does it by itself only with sliding sync) and sends the list
/// rows whose mute changed. · Her odanın geçerli modunu SDK'nın belleğine yazar (SDK bunu kendiliğinden yalnızca sliding sync'te yapar)
/// ve sessizi değişen liste satırlarını yollar.
async fn sessizleri_tazele(app: &AppHandle, client: &Client, ayarlar: &NotificationSettings, sessizler: &mut HashSet<OwnedRoomId>) {
    let mut yeni = HashSet::new();
    for oda in client.joined_rooms() {
        match ayarlar.get_user_defined_room_notification_mode(oda.room_id()).await {
            Some(m) => {
                if m == RoomNotificationMode::Mute {
                    yeni.insert(oda.room_id().to_owned());
                }
                oda.update_cached_user_defined_notification_mode(m);
            }
            None => oda.clear_user_defined_notification_mode(),
        }
    }
    let degisen: HashSet<OwnedRoomId> = yeni.symmetric_difference(sessizler).cloned().collect();
    *sessizler = yeni;
    if !degisen.is_empty() {
        esitleme::degisenleri_yayinla(app, client, degisen, false).await;
    }
}

/// The timers of all accounts used to share one file, in the first account's folder. An account that has no file of its own yet takes
/// over the entries of the rooms it has muted. · Eskiden bütün hesapların süreleri ilk hesabın klasöründeki tek dosyadaydı. Henüz kendi
/// dosyası olmayan hesap, sessize aldığı odaların kayıtlarını devralır.
async fn devral(app: &AppHandle, client: &Client, ayarlar: &NotificationSettings, veri: &Path) {
    let Ok(kok) = kok_dizin(app) else { return };
    if kok == veri || veri.join(DOSYA).exists() {
        return;
    }
    let mut benimkiler = SessizHaritasi::new();
    for (oda_id, kayit) in harita_oku(&kok).await {
        let Ok(id) = RoomId::parse(&oda_id) else { continue };
        if client.get_room(&id).is_some() && ayarlar.get_user_defined_room_notification_mode(&id).await == Some(RoomNotificationMode::Mute) {
            benimkiler.insert(oda_id, kayit);
        }
    }
    // Written even when empty, so this is asked only once. · Boşken de yazılır; bu yalnızca bir kez sorulsun.
    let sonuc = harita_guncelle(veri, move |h| {
        *h = benimkiler;
        true
    })
    .await;
    if let Err(e) = sonuc {
        warn!("süreli sessiz kayıtları devralınamadı: {e}");
    }
}

/// Restores rooms whose timed mute has expired. On network/server failure the entry is kept so the next tick retries.
/// Süreli sessizliği dolan odaları geri alır. Ağ/sunucu hatasında kayıt silinmez; bir sonraki turda yeniden denenir.
async fn suresi_dolanlari_isle(client: &Client, ayarlar: &NotificationSettings, veri: &Path) {
    let harita = harita_oku(veri).await;
    let simdi = simdi_ms();
    let dolanlar: Vec<(String, SessizKaydi)> = harita.into_iter().filter(|(_, k)| k.bitis.is_some_and(|b| b <= simdi)).collect();
    if dolanlar.is_empty() {
        return;
    }

    let mut silinecekler = Vec::new();
    for (oda_id, kayit) in dolanlar {
        let Ok(id) = RoomId::parse(&oda_id) else {
            warn!("geçersiz süreli sessiz oda kimliği siliniyor: {oda_id}");
            silinecekler.push(oda_id);
            continue;
        };
        let Some(oda) = client.get_room(&id) else {
            // Another account's entry from the shared-file days: leave it for that account. · Tek dosya günlerinden başka hesabın kaydı: ona bırak.
            if kayit.bitis.is_some_and(|b| simdi - b > YABANCI_KAYIT_MS) {
                silinecekler.push(oda_id);
            }
            continue;
        };
        // Changed by hand meanwhile (perhaps on another device): that choice stands. · Bu arada elle değiştirilmiş (belki başka cihazda): o seçim geçerli.
        if ayarlar.get_user_defined_room_notification_mode(&id).await != Some(RoomNotificationMode::Mute) {
            silinecekler.push(oda_id);
            continue;
        }
        match sessizden_cikar(ayarlar, &oda, kayit.onceki.as_deref()).await {
            Ok(()) => silinecekler.push(oda_id),
            Err(e) => warn!("süreli sessiz geri alınamadı ({oda_id}): {e}"),
        }
    }

    if silinecekler.is_empty() {
        return;
    }

    // Only drop entries that were still expired at `simdi`, so a freshly saved newer timer is never overwritten.
    // Yalnızca `simdi` anında hâlâ süresi dolmuş olan kayıtları sil; arada kaydedilen yeni süre ezilmesin.
    let sonuc = harita_guncelle(veri, move |h| {
        let mut degisti = false;
        for id in silinecekler {
            if h.get(&id).is_some_and(|k| k.bitis.is_some_and(|b| b <= simdi)) {
                h.remove(&id);
                degisti = true;
            }
        }
        degisti
    })
    .await;
    if let Err(e) = sonuc {
        warn!("süreli sessiz dosyası güncellenemedi: {e}");
    }
}
