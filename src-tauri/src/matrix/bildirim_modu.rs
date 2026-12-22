//! Per-room notification mode, kept in the account's Matrix push rules, and a local timed-mute store. The rules are read through the SDK
//! (`client.notification_settings()`, what the last sync brought) but written here, see `kurali_yaz`.
//! Matrix has no timed mute, so expiry timestamps and the previous user-defined mode live in `sessiz_sureler.json` in the account's
//! own data folder (the same client-side approach Element uses) and are restored on expiry or on the next startup.
//! Oda başına bildirim modu (hesabın Matrix push kurallarında durur) ve yerel süreli sessiz deposu. Kurallar SDK'dan okunur
//! (`client.notification_settings()`, son eşitlemenin getirdiği) ama burada yazılır, bkz. `kurali_yaz`.
//! Matrix'te süreli sessiz yoktur; bitiş zamanları ve önceki kullanıcı ayarı hesabın kendi veri klasöründeki `sessiz_sureler.json`
//! dosyasında tutulur (Element'in istemci tarafındaki yaklaşımıyla aynı) ve süre dolunca ya da sonraki açılışta geri alınır.

use std::{
    collections::{HashMap, HashSet},
    path::{Path, PathBuf},
    sync::Mutex,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use futures_util::future::try_join_all;
use matrix_sdk::{
    config::RequestConfig,
    notification_settings::{IsEncrypted, IsOneToOne, NotificationSettings, RoomNotificationMode},
    ruma::{
        api::client::push::{delete_pushrule, set_pushrule},
        push::{
            Action, EventMatchConditionData, NewConditionalPushRule, NewPushRule, NewSimplePushRule, PushCondition, RuleKind, Ruleset,
            SoundTweakValue, Tweak,
        },
        OwnedRoomId, OwnedUserId, RoomId,
    },
    Client, Room,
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

/// Changes go to the server one after the other, in the order they were asked for: the last tap decides.
/// Değişiklikler sunucuya istendikleri sırayla, birer birer gider: son dokunuş geçerlidir.
static SIRA: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// A mode written here a moment ago · Az önce burada yazılmış bir mod
struct Yazilan {
    kisi: OwnedUserId,
    oda: OwnedRoomId,
    kip: Option<RoomNotificationMode>,
    an: Instant,
}

/// The echo of an earlier change may still arrive after a later one and put the old mode back into the SDK's memory for a moment. Muting
/// again just then took "muted" for the mode to return to, and "all messages" was lost. So what was written here counts for a while.
/// Önceki bir değişikliğin yankısı, sonrakinden sonra gelip SDK'nın belleğine bir an için eski modu geri koyabilir. Tam o sırada yeniden
/// susturunca geri dönülecek mod "sessiz" sanılıyor, "bütün mesajlar" ayarı kayboluyordu. Bu yüzden burada yazılan bir süre geçerlidir.
static YAZILANLAR: Mutex<Vec<Yazilan>> = Mutex::new(Vec::new());
const YANKI_SURESI: Duration = Duration::from_secs(5);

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
pub fn sessiz_mi(oda: &Room) -> bool {
    oda.cached_user_defined_notification_mode() == Some(RoomNotificationMode::Mute)
}

/// The mode the user gave the room; None = the account's default. · Kullanıcının odaya verdiği mod; None = hesabın varsayılanı.
fn simdiki_mod(oda: &Room) -> Option<RoomNotificationMode> {
    let yazilanlar = YAZILANLAR.lock().unwrap_or_else(|e| e.into_inner());
    match yazilanlar.iter().find(|y| *y.oda == *oda.room_id() && *y.kisi == *oda.own_user_id() && y.an.elapsed() < YANKI_SURESI) {
        Some(y) => y.kip,
        None => oda.cached_user_defined_notification_mode(),
    }
}

fn yazilani_hatirla(oda: &Room, kip: Option<RoomNotificationMode>) {
    let mut yazilanlar = YAZILANLAR.lock().unwrap_or_else(|e| e.into_inner());
    yazilanlar.retain(|y| y.an.elapsed() < YANKI_SURESI && !(*y.oda == *oda.room_id() && *y.kisi == *oda.own_user_id()));
    yazilanlar.push(Yazilan { kisi: oda.own_user_id().to_owned(), oda: oda.room_id().to_owned(), kip, an: Instant::now() });
}

/// The rule that gives a room this mode. Its id is the room's own, as every client writes it.
/// Odaya bu modu veren kural. Kimliği, her istemcinin yazdığı gibi, odanınkidir.
fn kural(oda: &RoomId, m: RoomNotificationMode) -> NewPushRule {
    match m {
        RoomNotificationMode::AllMessages => {
            let sesli = vec![Action::Notify, Action::SetTweak(Tweak::Sound(SoundTweakValue::Default))];
            NewPushRule::Room(NewSimplePushRule::new(oda.to_owned(), sesli))
        }
        RoomNotificationMode::MentionsAndKeywordsOnly => NewPushRule::Room(NewSimplePushRule::new(oda.to_owned(), vec![])),
        RoomNotificationMode::Mute => {
            let bu_oda = PushCondition::EventMatch(EventMatchConditionData::new("room_id".into(), oda.to_string()));
            NewPushRule::Override(NewConditionalPushRule::new(oda.to_string(), vec![bu_oda], vec![]))
        }
    }
}

/// Every place a rule of this room may be in: the two all clients write to, and what some left under other names.
/// Bu odanın kuralının durabileceği her yer: bütün istemcilerin yazdığı iki yer ve bazılarının başka adlarla bıraktıkları.
fn kural_yerleri(kurallar: &Ruleset, oda: &RoomId) -> Vec<(RuleKind, String)> {
    let mut yerler = vec![(RuleKind::Override, oda.to_string()), (RuleKind::Room, oda.to_string())];
    for (tur, liste) in [(RuleKind::Override, &kurallar.override_), (RuleKind::Underride, &kurallar.underride)] {
        for k in liste {
            let bu_odanin = k.rule_id == oda.as_str()
                || k.conditions.iter().any(|s| matches!(s, PushCondition::EventMatch(d) if d.key == "room_id" && d.pattern == oda.as_str()));
            let yer = (tur.clone(), k.rule_id.clone());
            if bu_odanin && !yerler.contains(&yer) {
                yerler.push(yer);
            }
        }
    }
    yerler
}

/// Writes the room's rule and removes every other one of its rules; None = the account's default applies.
///
/// Not through the SDK: it plans its requests from the rules of the last sync, and right after a change those are old. "Mute", then at
/// once "unmute" found nothing to remove, sent nothing, answered "done", and the room stayed muted. Here the two usual places are always
/// told, whatever we think is in them, and all at once: fewer half-done states come back with the sync.
///
/// Odanın kuralını yazar, bu odaya ait öteki kuralları siler; None = hesabın varsayılanı geçerli olur.
///
/// SDK üzerinden değil: o, isteklerini son eşitlemenin kurallarına bakarak kurar; bir değişikliğin hemen ardından onlar eskidir. "Sustur",
/// hemen sonra "sesini aç" silinecek bir şey bulamıyor, hiçbir şey yollamıyor, "tamam" diyor ve oda sessiz kalıyordu. Burada bilinen iki
/// yere, içlerinde ne var sanırsak sanalım, her seferinde söylenir; hepsi birden, eşitlemeyle daha az yarım hâl geri gelsin diye.
async fn kurali_yaz(client: &Client, oda: &RoomId, yeni: Option<RoomNotificationMode>) -> Sonuc<()> {
    let ayar = RequestConfig::short_retry();
    let yazilacak = yeni.map(|m| kural(oda, m));
    let yeni_yer = yazilacak.as_ref().map(|k| (k.kind(), k.rule_id().to_owned()));
    let kurallar = client.account().push_rules().await.unwrap_or_else(|_| Ruleset::new());
    let silinecekler = kural_yerleri(&kurallar, oda).into_iter().filter(|y| yeni_yer.as_ref() != Some(y));

    let yaz = async {
        if let Some(k) = yazilacak {
            client.send(set_pushrule::v3::Request::new(k)).with_request_config(ayar).await?;
        }
        Sonuc::Ok(())
    };
    let sil = try_join_all(silinecekler.map(|(tur, kimlik)| async move {
        match client.send(delete_pushrule::v3::Request::new(tur, kimlik)).with_request_config(ayar).await {
            Ok(_) => Sonuc::Ok(()),
            // There was no such rule (servers say so with either code): just what we want.
            // Böyle bir kural yokmuş (sunucular bunu iki koddan biriyle söyler): istediğimiz de bu.
            Err(e) if e.as_client_api_error().is_some_and(|h| matches!(h.status_code.as_u16(), 400 | 404)) => Ok(()),
            Err(e) => Err(e.into()),
        }
    }));
    let (yazildi, silindi) = tokio::join!(yaz, sil);
    yazildi?;
    silindi?;
    Ok(())
}

/// Puts the mode into the SDK's memory and into the chat list. · Modu SDK'nın belleğine ve sohbet listesine koyar.
async fn goster(app: &AppHandle, client: &Client, oda: &Room, m: Option<RoomNotificationMode>) {
    match m {
        Some(m) => oda.update_cached_user_defined_notification_mode(m),
        None => oda.clear_user_defined_notification_mode(),
    }
    yazilani_hatirla(oda, m);
    esitleme::odayi_yayinla(app, client, oda.room_id()).await;
}

/// Changes the room's mode: on the screen at once, on the server right behind; if that fails the screen goes back.
/// Odanın modunu değiştirir: ekranda hemen, hemen arkasından sunucuda; o başarısız olursa ekran geri döner.
async fn modu_degistir(app: &AppHandle, client: &Client, oda: &Room, yeni: Option<RoomNotificationMode>) -> Sonuc<()> {
    let onceki = simdiki_mod(oda);
    goster(app, client, oda, yeni).await;
    let sonuc = kurali_yaz(client, oda.room_id(), yeni).await;
    if sonuc.is_err() {
        goster(app, client, oda, onceki).await;
    }
    sonuc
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

    let (kip_mod, varsayilan) = match simdiki_mod(&oda) {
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
    let _sira = SIRA.lock().await;

    // Read the pre-mute mode BEFORE muting. If already muted (e.g. changing 1h to 8h), keep the original `onceki` so nothing ever
    // restores `Mute`. · Sessize almadan ÖNCEKİ modu oku. Zaten sessizdeyse (örn. 1 saat -> 8 saat) ilk `onceki` değerini koru; hiçbir
    // şey yeniden sessiz kurmasın.
    let kayit = if yeni_mod == RoomNotificationMode::Mute {
        let onceki = match simdiki_mod(&oda) {
            Some(RoomNotificationMode::Mute) => harita_oku(&veri).await.remove(&oda_id).and_then(|k| k.onceki),
            onceki => onceki.map(|m| mod_adi(m).to_owned()),
        };
        Some(SessizKaydi { bitis: sure_dk.filter(|&d| d > 0).map(|dk| simdi_ms() + i64::from(dk) * 60_000), onceki })
    } else {
        None
    };
    let sessiz_bitis = kayit.as_ref().and_then(|k| k.bitis);

    modu_degistir(&app, &client, &oda, Some(yeni_mod)).await?;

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
    let _sira = SIRA.lock().await;
    let onceki = harita_oku(&veri).await.remove(&oda_id).and_then(|k| k.onceki);
    modu_degistir(&app, &client, &oda, geri_konacak(onceki.as_deref())).await?;
    if let Err(e) = harita_guncelle(&veri, move |h| h.remove(&oda_id).is_some()).await {
        warn!("sessiz kaydı silinemedi: {e}");
    }
    Ok(())
}

/// What the room had before it was muted; None = the account's default. · Odanın sessize alınmadan önceki modu; None = hesabın varsayılanı.
fn geri_konacak(onceki: Option<&str>) -> Option<RoomNotificationMode> {
    onceki.and_then(mod_coz).filter(|m| *m != RoomNotificationMode::Mute)
}

/// The first look at the timers waits for the first sync, which may bring what another device changed meanwhile.
/// Sürelere ilk bakış ilk eşitlemeyi bekler; o, başka bir cihazın bu arada değiştirdiğini getirebilir.
const ILK_BAKIS: Duration = Duration::from_secs(10);
const BAKIS_ARASI: Duration = Duration::from_secs(60);
/// One change is two or three requests and each comes back with its own echo: look once they are over. Nobody waits for it, what was
/// changed here is on the screen already. · Bir değişiklik iki üç istektir ve her birinin ayrı yankısı gelir: hepsi bitince bakılır.
/// Kimse beklemez, burada değiştirilen zaten ekrandadır.
const DURULMA: Duration = Duration::from_millis(400);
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
                _ = aralik.tick() => suresi_dolanlari_isle(&app, &client, &ayarlar, &veri).await,
                d = degisim.recv() => match d {
                    Ok(()) | Err(RecvError::Lagged(_)) => {
                        tokio::time::sleep(DURULMA).await;
                        degisim = degisim.resubscribe();
                        sessizleri_tazele(&app, &client, &ayarlar, &mut sessizler).await;
                    }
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
    let mut degisen: HashSet<OwnedRoomId> = yeni.symmetric_difference(sessizler).cloned().collect();
    // A row sent for another reason in the middle of a change may have caught it half done. · Değişikliğin ortasında başka bir nedenle
    // yollanan satır, onu yarım hâliyle yakalamış olabilir.
    degisen.extend(esitleme::sessizi_eskiyenler(client, &yeni));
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
async fn suresi_dolanlari_isle(app: &AppHandle, client: &Client, ayarlar: &NotificationSettings, veri: &Path) {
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
        let _sira = SIRA.lock().await;
        // A new end was set while we waited for our turn. · Sıramızı beklerken yeni bir bitiş verilmiş.
        if !harita_oku(veri).await.get(&oda_id).is_some_and(|k| k.bitis.is_some_and(|b| b <= simdi)) {
            continue;
        }
        // Changed by hand meanwhile (perhaps on another device): that choice stands. · Bu arada elle değiştirilmiş (belki başka cihazda): o seçim geçerli.
        if ayarlar.get_user_defined_room_notification_mode(&id).await != Some(RoomNotificationMode::Mute) {
            silinecekler.push(oda_id);
            continue;
        }
        match modu_degistir(app, client, &oda, geri_konacak(kayit.onceki.as_deref())).await {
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

#[cfg(test)]
mod testler {
    use matrix_sdk::ruma::UserId;

    use super::*;

    /// A mute some client left under a name of its own has to go too, or "unmute" would leave the room silent.
    /// Bir istemcinin kendi verdiği adla bıraktığı sessiz de gitmeli; yoksa "sesi aç" odayı sessiz bırakırdı.
    #[test]
    fn baska_adla_yazilmis_kural_da_bulunur() {
        let oda = RoomId::parse("!a:ornek.org").unwrap();
        let baska = RoomId::parse("!b:ornek.org").unwrap();
        let adli = |ad: &str, oda: &RoomId| {
            let bu_oda = PushCondition::EventMatch(EventMatchConditionData::new("room_id".into(), oda.to_string()));
            NewPushRule::Override(NewConditionalPushRule::new(ad.into(), vec![bu_oda], vec![]))
        };
        // The set every account starts with; none of its rules is about one room. · Her hesabın başladığı küme; hiçbir kuralı tek bir odaya ait değil.
        let mut kurallar = Ruleset::server_default(&UserId::parse("@ben:ornek.org").unwrap());
        for k in [adli("eski-ad", &oda), adli("baskasinin", &baska), kural(&oda, RoomNotificationMode::Mute)] {
            kurallar.insert(k, None, None).unwrap();
        }
        let yerler = kural_yerleri(&kurallar, &oda);
        assert_eq!(yerler.len(), 3, "{yerler:?}");
        for yer in [(RuleKind::Override, oda.as_str()), (RuleKind::Room, oda.as_str()), (RuleKind::Override, "eski-ad")] {
            assert!(yerler.contains(&(yer.0, yer.1.to_owned())), "{yerler:?}");
        }
    }
}
