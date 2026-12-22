//! Sync: starts the background synchronisation and keeps the UI informed.
//! Eşitleme: arka plan eşitlemesini başlatır ve arayüzü haberdar eder.
//!
//! Two modes / İki kip:
//!  1. Sliding sync via matrix-sdk-ui `SyncService` (what Element X uses). Used when the server supports MSC4186.
//!     matrix-sdk-ui `SyncService` ile sliding sync (Element X'in kullandığı). Sunucu MSC4186 destekliyorsa kullanılır.
//!  2. Classic `client.sync()` loop as a fallback for older servers.
//!     Eski sunucular için yedek: klasik `client.sync()` döngüsü.
//! In both modes the room list is rebuilt from the client's room store whenever something notable changes
//! (simple and identical for both modes; the heavy lifting is done by the SDK's store).
//! İki kipte de oda listesi, kayda değer bir şey değiştikçe istemcinin oda deposundan yeniden kurulur
//! (iki kip için aynı ve basit; ağır işi SDK'nın deposu yapar).

use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::Duration,
};

use eyeball_im::VectorDiff;
use futures_util::StreamExt;
use matrix_sdk::{
    config::SyncSettings,
    ruma::{OwnedRoomId, RoomId},
    Client, Room, RoomState,
};
use matrix_sdk_ui::sync_service::{State, SyncService};
use tauri::{AppHandle, Emitter};
use tokio::task::JoinHandle;
use tracing::{info, warn};

use crate::{
    hata::{Hata, Sonuc},
    matrix::{kuyruk, odalar},
    tipler::{EsitlemeDurumu, EsitlemeDurumuAdi, OdaListeFarki, OdaOzeti},
};

pub const OLAY_ODALAR: &str = "odalar-guncellendi";
pub const OLAY_ODALAR_FARK: &str = "odalar-fark";
pub const OLAY_DURUM: &str = "esitleme-durumu";

/// The last state we announced: the UI asks for it once, because the event can fire before it subscribes.
/// Duyurduğumuz son durum: olay arayüz abone olmadan önce gelebilir, bu yüzden arayüz bir kez de sorar.
static SON_DURUM: Mutex<Option<EsitlemeDurumu>> = Mutex::new(None);

pub fn son_durum() -> Option<EsitlemeDurumu> {
    SON_DURUM.lock().unwrap_or_else(|e| e.into_inner()).clone()
}

fn durum_yayinla(app: &AppHandle, durum: EsitlemeDurumuAdi, mesaj: Option<String>) {
    let d = EsitlemeDurumu { durum, mesaj };
    *SON_DURUM.lock().unwrap_or_else(|e| e.into_inner()) = Some(d.clone());
    let _ = app.emit(OLAY_DURUM, d);
}

/// Rooms whose latest event the SDK already tracks; emptied with the session (`durdur`). · SDK'nın son olayını zaten izlediği odalar; oturumla boşalır (`durdur`).
static DINLENEN: Mutex<Option<HashSet<String>>> = Mutex::new(None);
/// Generation counter that cancels in-flight background `listen_to_room` loops on logout/account switch.
/// Çıkışta/hesap değişiminde süren arka plan `listen_to_room` döngülerini iptal eden nesil sayacı.
static DINLEME_NESIL: AtomicU64 = AtomicU64::new(0);
/// Last emitted room summaries for the active user: lets us send tiny deltas (`odalar-fark`) and answer `odalari_al` from memory.
/// Etkin kullanıcı için son yayınlanan oda özetleri: küçük farklar (`odalar-fark`) yollamayı ve `odalari_al`'ı bellekten yanıtlamayı sağlar.
static SON_ODALAR: Mutex<Option<(String, HashMap<String, OdaOzeti>)>> = Mutex::new(None);
/// The first list of this run is timed (startup measurement). · Bu çalıştırmanın ilk listesi zamanlanır (açılış ölçümü).
static ILK_YAYIN: std::sync::Once = std::sync::Once::new();

/// Number of top visible rooms warmed first (higher concurrency) and total rooms tracked for latest events.
/// Önce ısıtılan üstteki görünür oda sayısı (yüksek eşzamanlılık) ve son olay için izlenen toplam oda sayısı.
const ONCELIKLI_SON_OLAY: usize = 16;
const EN_COK_SON_OLAY: usize = 80;

fn kullanici_anahtari(client: &Client) -> String {
    client.user_id().map(|u| u.to_string()).unwrap_or_default()
}

/// Returns the already-built room list for this user from memory so startup `odalari_al` skips a duplicate full SQLite scan.
/// Bu kullanıcı için bellekteki hazır oda listesini döndürür; açılışta `odalari_al` ikinci bir tam SQLite taraması yapmaz.
pub fn onbellekteki_liste(client: &Client) -> Option<Vec<OdaOzeti>> {
    let kullanici = kullanici_anahtari(client);
    let kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
    let (sahip, harita) = kilit.as_ref()?;
    if *sahip != kullanici {
        return None;
    }
    let mut liste: Vec<OdaOzeti> = harita.values().cloned().collect();
    odalar::sirala(&mut liste);
    Some(liste)
}

#[cfg(any(target_os = "linux", windows))]
fn tepsi_guncelle(harita: &HashMap<String, OdaOzeti>) {
    // A muted room asks for attention only when it mentions me or I marked it (same rule as `dikkatIster` in odalar.svelte.ts).
    // Sessize alınan oda yalnızca benden bahsederse ya da ben işaretlediysem dikkat ister (odalar.svelte.ts'teki `dikkatIster` ile aynı kural).
    let dikkat = |o: &&OdaOzeti| !o.davet && !o.alan && (o.bahsedilme > 0 || o.isaretli || (!o.sessiz && o.okunmamis > 0));
    crate::masaustu::tepsi_okunmamis(harita.values().filter(dikkat).count());
}

/// Registers `LatestEvents::listen_to_room` in a background task so the room-list publisher is NEVER blocked for seconds:
/// pinned and newest visible chats run first (4-way concurrent), the rest follow gently (2-way concurrent), and spaces are skipped.
/// `LatestEvents::listen_to_room` kayıtlarını arka plan görevinde yapar; oda listesi yayıncısı ASLA saniyelerce beklemez:
/// sabitli ve en yeni görünür sohbetler önce (4 eşzamanlı), kalanlar yumuşakça (2 eşzamanlı) çalışır; alanlar atlanır.
fn son_olaylari_dinle(client: Client, adaylar: &[OdaOzeti]) {
    let mut sirali: Vec<&OdaOzeti> = adaylar.iter().filter(|o| !o.davet && !o.alan).collect();
    if sirali.is_empty() {
        return;
    }
    // Mirror the UI order: pinned rooms sit at the top of the chat list, then newest activity.
    // Arayüz sırasını yansıt: sabitli odalar sohbet listesinin en üstünde, ardından en yeni etkinlik.
    sirali.sort_by(|a, b| {
        b.sabit
            .cmp(&a.sabit)
            .then_with(|| b.son_zaman.unwrap_or(0).cmp(&a.son_zaman.unwrap_or(0)))
    });
    let yeni: Vec<OwnedRoomId> = {
        let mut d = DINLENEN.lock().unwrap_or_else(|e| e.into_inner());
        let d = d.get_or_insert_with(HashSet::new);
        if d.len() >= EN_COK_SON_OLAY {
            return;
        }
        let kalan_hak = EN_COK_SON_OLAY - d.len();
        sirali
            .into_iter()
            .filter_map(|o| {
                let rid = RoomId::parse(&o.id).ok()?;
                d.insert(o.id.clone()).then_some(rid)
            })
            .take(kalan_hak)
            .collect()
    };
    if yeni.is_empty() {
        return;
    }
    let nesil = DINLEME_NESIL.load(Ordering::SeqCst);
    let bol = yeni.len().min(ONCELIKLI_SON_OLAY);
    let mut ilk = yeni;
    let kalan = ilk.split_off(bol);
    tokio::spawn(async move {
        #[cfg(debug_assertions)]
        let bas = std::time::Instant::now();
        let son_olaylar = client.latest_events().await;
        futures_util::stream::iter(ilk)
            .map(|id| {
                let sl = &son_olaylar;
                async move {
                    if DINLEME_NESIL.load(Ordering::SeqCst) != nesil {
                        return;
                    }
                    let _ = sl.listen_to_room(&id).await;
                }
            })
            .buffer_unordered(4)
            .for_each(|_| async {})
            .await;
        #[cfg(debug_assertions)]
        tracing::debug!("hız: en üstteki {} odanın son olay dinleyicisi {} ms'de kuruldu", bol, bas.elapsed().as_millis());
        if kalan.is_empty() || DINLEME_NESIL.load(Ordering::SeqCst) != nesil {
            return;
        }
        futures_util::stream::iter(kalan)
            .map(|id| {
                let sl = &son_olaylar;
                async move {
                    if DINLEME_NESIL.load(Ordering::SeqCst) != nesil {
                        return;
                    }
                    let _ = sl.listen_to_room(&id).await;
                }
            })
            .buffer_unordered(2)
            .for_each(|_| async {})
            .await;
    });
}

/// The room was read (perhaps on another device) or its invite answered since we last looked: its system notification is out of date.
/// Son baktığımızdan beri oda okunmuş (belki başka cihazda) ya da daveti yanıtlanmış: sistem bildirimi geçersiz.
fn bildirimi_bitti(onceki: Option<&OdaOzeti>, yeni: &OdaOzeti) -> bool {
    onceki.is_some_and(|o| (o.okunmamis > 0 && yeni.okunmamis == 0) || (o.davet && !yeni.davet))
}

/// Full rebuild + emit. The first call of a session emits the full list (`odalar-guncellendi`); subsequent calls emit only the diff (`odalar-fark`).
/// Tam yeniden kurma + yayın. Oturumun ilk çağrısı tam listeyi (`odalar-guncellendi`), sonrakiler yalnızca farkı (`odalar-fark`) yollar.
pub async fn odalari_yayinla(app: &AppHandle, client: &Client) {
    let liste = odalar::liste(client).await;
    let kullanici = kullanici_anahtari(client);
    let yeni_harita: HashMap<String, OdaOzeti> = liste.iter().map(|o| (o.id.clone(), o.clone())).collect();
    let mut bitenler: Vec<String> = Vec::new();
    let (ilk_kez, fark) = {
        let mut kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
        let ayni_kullanici = kilit.as_ref().is_some_and(|(s, _)| *s == kullanici);
        if !ayni_kullanici {
            #[cfg(any(target_os = "linux", windows))]
            tepsi_guncelle(&yeni_harita);
            *kilit = Some((kullanici, yeni_harita));
            (true, None)
        } else {
            let (_, eski) = kilit.as_mut().unwrap();
            let mut guncellenen = Vec::new();
            for o in &liste {
                let onceki = eski.get(&o.id);
                if bildirimi_bitti(onceki, o) {
                    bitenler.push(o.id.clone());
                }
                if !onceki.is_some_and(|e| odalar::ayni_ozet(e, o)) {
                    guncellenen.push(o.clone());
                }
            }
            let silinen: Vec<String> = eski.keys().filter(|id| !yeni_harita.contains_key(*id)).cloned().collect();
            bitenler.extend(silinen.iter().cloned());
            *eski = yeni_harita;
            #[cfg(any(target_os = "linux", windows))]
            tepsi_guncelle(eski);
            let f = (!guncellenen.is_empty() || !silinen.is_empty()).then_some(OdaListeFarki { guncellenen, silinen });
            (false, f)
        }
    };
    bitenler.iter().for_each(|id| crate::bildirim::oda_acildi(id));
    if ilk_kez {
        ILK_YAYIN.call_once(|| info!("açılış: ilk oda listesi ({} oda) süreç başlangıcından {} ms sonra", liste.len(), crate::calisma_suresi_ms()));
        let _ = app.emit(OLAY_ODALAR, &liste);
    } else if let Some(fark) = fark {
        #[cfg(debug_assertions)]
        tracing::debug!("hız: odalar-fark (tam tarama): +{} / -{} oda", fark.guncellenen.len(), fark.silinen.len());
        let _ = app.emit(OLAY_ODALAR_FARK, &fark);
    }
    son_olaylari_dinle(client.clone(), &liste);
}

/// Rooms whose row in the list the UI has now disagrees with `sessizler`, the muted rooms.
/// Arayüzdeki listede satırı `sessizler` (sessize alınmış odalar) ile uyuşmayan odalar.
pub(crate) fn sessizi_eskiyenler(client: &Client, sessizler: &HashSet<OwnedRoomId>) -> Vec<OwnedRoomId> {
    let kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
    let Some((_, satirlar)) = kilit.as_ref().filter(|(s, _)| *s == kullanici_anahtari(client)) else { return Vec::new() };
    satirlar
        .values()
        .filter_map(|o| RoomId::parse(&o.id).ok().filter(|id| o.sessiz != sessizler.contains(id)))
        .collect()
}

/// Publishes a single room change right away (e.g. pin/unpin) without rebuilding the entire room list.
/// Tek bir oda değişikliğini (ör. sabitle/kaldır) tüm oda listesini yeniden kurmadan hemen yayınlar.
pub async fn odayi_yayinla(app: &AppHandle, client: &Client, id: &RoomId) {
    let mut kirli = HashSet::with_capacity(1);
    kirli.insert(id.to_owned());
    degisenleri_yayinla(app, client, kirli, false).await;
}

/// Re-summarizes ONLY the dirty rooms (and reconciles removed/added room ids when the room set changed) and emits `odalar-fark`.
/// YALNIZCA değişen odaları yeniden özetler (oda kümesi değiştiyse eklenen/silinen kimlikleri eşleştirir) ve `odalar-fark` yayınlar.
pub(crate) async fn degisenleri_yayinla(app: &AppHandle, client: &Client, mut kirli: HashSet<OwnedRoomId>, kume_kontrol: bool) {
    let kullanici = kullanici_anahtari(client);
    let hazir = {
        let kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
        kilit.as_ref().is_some_and(|(s, _)| *s == kullanici)
    };
    if !hazir {
        odalari_yayinla(app, client).await;
        return;
    }

    #[cfg(debug_assertions)]
    let bas = std::time::Instant::now();
    let mut silinen_aday: HashSet<String> = HashSet::new();
    if kume_kontrol {
        let gecerli_idler: HashSet<String> = client
            .rooms()
            .into_iter()
            .filter(|r| matches!(r.state(), RoomState::Joined | RoomState::Invited))
            .map(|r| r.room_id().to_string())
            .collect();
        let kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
        if let Some((s, eski)) = kilit.as_ref() {
            if *s == kullanici {
                for id in eski.keys() {
                    if !gecerli_idler.contains(id) {
                        silinen_aday.insert(id.clone());
                    }
                }
                for id in gecerli_idler {
                    if !eski.contains_key(&id) {
                        if let Ok(rid) = RoomId::parse(&id) {
                            kirli.insert(rid);
                        }
                    }
                }
            }
        }
    }

    let mut ozetlenecek: Vec<Room> = Vec::with_capacity(kirli.len());
    for rid in kirli {
        match client.get_room(&rid) {
            Some(r) if matches!(r.state(), RoomState::Joined | RoomState::Invited) => ozetlenecek.push(r),
            _ => {
                silinen_aday.insert(rid.to_string());
            }
        }
    }

    let yeni_ozetler: Vec<OdaOzeti> = futures_util::stream::iter(ozetlenecek)
        .map(|r| async move { odalar::ozetle(&r).await })
        .buffer_unordered(8)
        .collect()
        .await;

    let mut bitenler: Vec<String> = Vec::new();
    let fark = {
        let mut kilit = SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner());
        let Some((s, eski)) = kilit.as_mut() else { return };
        if *s != kullanici {
            return;
        }
        let mut guncellenen = Vec::new();
        for o in yeni_ozetler {
            let onceki = eski.get(&o.id);
            if bildirimi_bitti(onceki, &o) {
                bitenler.push(o.id.clone());
            }
            if !onceki.is_some_and(|e| odalar::ayni_ozet(e, &o)) {
                eski.insert(o.id.clone(), o.clone());
                guncellenen.push(o);
            }
        }
        let mut silinen = Vec::new();
        for id in silinen_aday {
            if eski.remove(&id).is_some() {
                bitenler.push(id.clone());
                silinen.push(id);
            }
        }
        if guncellenen.is_empty() && silinen.is_empty() {
            None
        } else {
            #[cfg(any(target_os = "linux", windows))]
            tepsi_guncelle(eski);
            Some(OdaListeFarki { guncellenen, silinen })
        }
    };
    bitenler.iter().for_each(|id| crate::bildirim::oda_acildi(id));

    if let Some(fark) = fark {
        #[cfg(debug_assertions)]
        tracing::debug!(
            "hız: odalar-fark (+{} / -{} oda) {} ms'de yollandı",
            fark.guncellenen.len(),
            fark.silinen.len(),
            bas.elapsed().as_millis()
        );
        let _ = app.emit(OLAY_ODALAR_FARK, &fark);
        son_olaylari_dinle(client.clone(), &fark.guncellenen);
    }
}

fn oda_farki_isle(farklar: Vec<VectorDiff<Room>>, kirli: &mut HashSet<OwnedRoomId>, kume_kontrol: &mut bool) {
    for f in farklar {
        match f {
            VectorDiff::Append { values } => {
                for r in values.iter() {
                    kirli.insert(r.room_id().to_owned());
                }
            }
            VectorDiff::PushFront { value } | VectorDiff::PushBack { value } | VectorDiff::Insert { value, .. } | VectorDiff::Set { value, .. } => {
                kirli.insert(value.room_id().to_owned());
            }
            VectorDiff::Reset { values } => {
                *kume_kontrol = true;
                for r in values.iter() {
                    kirli.insert(r.room_id().to_owned());
                }
            }
            _ => {
                *kume_kontrol = true;
            }
        }
    }
}

/// Asks the server once (`whoami`) whether the session still exists. `Some(false)` only on a definite answer: a hard "unknown token"
/// or a refresh token the server called `invalid_grant`. A network error is `None` (unknown), so a bad connection never signs anyone out.
/// Oturumun hâlâ var olup olmadığını sunucuya bir kez sorar (`whoami`). `Some(false)` yalnızca kesin yanıtta: katı "bilinmeyen belirteç" ya
/// da sunucunun `invalid_grant` dediği yenileme belirteci. Ağ hatası `None`dır (bilinmiyor); kötü bağlantı kimseyi çıkarmaz.
async fn oturum_gecerli_mi(client: &Client) -> Option<bool> {
    use matrix_sdk::ruma::api::error::ErrorKind;
    match client.whoami().await {
        Ok(_) => Some(true),
        Err(e) => {
            if let Some(ErrorKind::UnknownToken(d)) = e.client_api_error_kind() {
                return Some(d.soft_logout);
            }
            if matches!(e, matrix_sdk::HttpError::RefreshToken(_)) && e.to_string().contains("invalid_grant") {
                return Some(false);
            }
            None
        }
    }
}

/// Starts syncing. Returns the `SyncService` (sliding-sync mode) and the background tasks to abort on logout. `veri` = the account's data folder.
/// Eşitlemeyi başlatır. `SyncService`i (sliding sync kipinde) ve çıkışta durdurulacak arka plan görevlerini döndürür. `veri` = hesabın veri klasörü.
pub async fn baslat(app: AppHandle, client: Client, veri: PathBuf) -> Sonuc<(Option<Arc<SyncService>>, Vec<JoinHandle<()>>)> {
    let mut gorevler = Vec::new();
    durum_yayinla(&app, EsitlemeDurumuAdi::Basliyor, None);

    // Before anything syncs: without this the classic mode stores no events until a room is opened, so the list has no previews.
    // Her şeyden önce: bu olmadan klasik kipte oda açılana dek olay saklanmaz; listede önizleme olmaz.
    if let Err(e) = client.event_cache().subscribe() {
        warn!("olay önbelleği başlatılamadı: {e}");
    }

    let sliding = matches!(client.sliding_sync_version(), matrix_sdk::sliding_sync::Version::Native);
    let servis = if sliding {
        info!("sliding sync kullanılıyor");
        // `with_offline_mode`: when the network drops, the service goes `Offline` and retries by itself.
        // `with_offline_mode`: ağ kopunca servis `Offline` olur ve kendiliğinden yeniden dener.
        let servis = Arc::new(SyncService::builder(client.clone()).with_offline_mode().build().await?);
        // Subscribe BEFORE starting and handle the current value too: `next()` only yields later changes, so a quick `Running` was missed
        // and the UI said "connecting" forever.
        // Başlatmadan ÖNCE abone ol ve şimdiki değeri de işle: `next()` yalnızca sonraki değişimleri verir; hızlı gelen `Running` kaçıyor,
        // arayüz sonsuza dek "bağlanıyor" diyordu.
        let mut durumlar = servis.state();
        servis.start().await;
        let (app2, servis2, client2) = (app.clone(), servis.clone(), client.clone());
        gorevler.push(tokio::spawn(async move {
            let mut sonraki = Some(durumlar.get());
            while let Some(d) = sonraki {
                // Offline mode only checks that the server answers, so a revoked session looked like "no connection" and retried
                // twice a second. Ask once; a definite "no" stops the service and says so.
                // Çevrimdışı kip yalnızca sunucunun yanıt verdiğine bakar; iptal edilmiş oturum "bağlantı yok" gibi görünüyor ve saniyede
                // iki kez yeniden deniyordu. Bir kez sor; kesin "hayır" servisi durdurur ve bunu söyler.
                if matches!(d, State::Offline | State::Error(_) | State::Terminated) && oturum_gecerli_mi(&client2).await == Some(false) {
                    warn!("sunucu oturumu kesin reddetti: eşitleme durduruldu");
                    servis2.stop().await;
                    durum_yayinla(&app2, EsitlemeDurumuAdi::OturumKapali, None);
                    break;
                }
                let dustu = matches!(d, State::Error(_) | State::Terminated);
                match d {
                    State::Idle => durum_yayinla(&app2, EsitlemeDurumuAdi::Basliyor, None),
                    State::Running => {
                        durum_yayinla(&app2, EsitlemeDurumuAdi::Calisiyor, None);
                        kuyruk::baglandi(&client2).await;
                    }
                    State::Offline | State::Terminated => durum_yayinla(&app2, EsitlemeDurumuAdi::Cevrimdisi, None),
                    State::Error(e) => durum_yayinla(&app2, EsitlemeDurumuAdi::Hata, Some(e.to_string())),
                }
                // A stopped service never comes back by itself. · Duran servis kendiliğinden geri gelmez.
                if dustu {
                    tokio::time::sleep(Duration::from_secs(5)).await;
                    servis2.start().await;
                }
                sonraki = durumlar.next().await;
            }
        }));
        Some(servis)
    } else {
        info!("sunucu sliding sync desteklemiyor: klasik sync yedeği");
        let (c, app2) = (client.clone(), app.clone());
        gorevler.push(tokio::spawn(async move {
            // First sync is awaited on its own so the room list fills quickly, then the endless loop runs.
            // İlk eşitleme ayrıca beklenir (liste çabuk dolsun), sonra sonsuz döngü çalışır.
            loop {
                // Without waiting: it continues from the stored token, so with nothing new the server would hold it for 30 s and the
                // UI would say "connecting" all that time. · Beklemeden: saklanan belirteçten sürer; yeni bir şey yokken sunucu onu 30 sn
                // tutar, arayüz de bu süre boyunca "bağlanıyor" derdi.
                let mut ilk_ayar = SyncSettings::default().timeout(Duration::ZERO);
                if crate::matrix::gizlilik::cevrimici_gizle() {
                    ilk_ayar = ilk_ayar.set_presence(matrix_sdk::ruma::presence::PresenceState::Offline);
                }
                let ilk = c.sync_once(ilk_ayar).await;
                match ilk {
                    Ok(yanit) => {
                        durum_yayinla(&app2, EsitlemeDurumuAdi::Calisiyor, None);
                        kuyruk::baglandi(&c).await;
                        odalari_yayinla(&app2, &c).await;
                        let mut sonraki = yanit.next_batch;
                        loop {
                            let mut ayar = SyncSettings::default().token(sonraki.clone()).timeout(Duration::from_secs(30));
                            // Re-check on each poll so toggling "Hide online status" applies on the very next /sync request.
                            // Her sorguda yeniden denetle ki "Çevrimiçi durumunu gizle" bir sonraki /sync isteğinde hemen geçerli olsun.
                            if crate::matrix::gizlilik::cevrimici_gizle() {
                                ayar = ayar.set_presence(matrix_sdk::ruma::presence::PresenceState::Offline);
                            }
                            match c.sync_once(ayar).await {
                                Ok(y) => sonraki = y.next_batch,
                                Err(e) => {
                                    warn!("klasik sync durdu: {e}");
                                    let metin = e.to_string();
                                    let ad = if matches!(Hata::from(e), Hata::Ag(_)) { EsitlemeDurumuAdi::Cevrimdisi } else { EsitlemeDurumuAdi::Hata };
                                    durum_yayinla(&app2, ad, Some(metin));
                                    break;
                                }
                            }
                        }
                    }
                    Err(e) => {
                        warn!("ilk sync başarısız: {e}");
                        if oturum_gecerli_mi(&c).await == Some(false) {
                            durum_yayinla(&app2, EsitlemeDurumuAdi::OturumKapali, None);
                            break;
                        }
                        durum_yayinla(&app2, EsitlemeDurumuAdi::Cevrimdisi, Some(e.to_string()));
                    }
                }
                tokio::time::sleep(Duration::from_secs(5)).await;
            }
        }));
        None
    };

    gorevler.push(liste_yayincisi(app.clone(), client.clone()));
    gorevler.push(crate::matrix::yazanlar::izle(app.clone(), client.clone()));
    gorevler.push(crate::matrix::istekler::izle(app.clone(), client.clone()));
    gorevler.push(crate::matrix::bildirim_modu::izle(app, client, veri));
    Ok((servis, gorevler))
}

/// Emits incremental room-list diffs (`odalar-fark`) whenever rooms change or something notable happens (new message, read receipt...).
/// Updates are coalesced over an 80 ms window so a sync burst turns into one tiny delta instead of rebuilding the whole room list.
/// Odalar değişince ya da kayda değer bir şey olunca (yeni mesaj, okundu bilgisi...) artımlı fark (`odalar-fark`) yayınlar.
/// Güncellemeler 80 ms penceresinde birleştirilir; bir eşitleme dalgası bütün listeyi yeniden kurmak yerine tek küçük fark olur.
fn liste_yayincisi(app: AppHandle, client: Client) -> JoinHandle<()> {
    tokio::spawn(async move {
        let mut bildirimler = client.room_info_notable_update_receiver();
        let (_, oda_akisi) = client.rooms_stream();
        futures_util::pin_mut!(oda_akisi);
        odalari_yayinla(&app, &client).await;
        let mut oda_akisi_acik = true;
        loop {
            let mut kirli: HashSet<OwnedRoomId> = HashSet::new();
            let mut kume_kontrol = false;
            let mut tam_tarama = false;
            tokio::select! {
                d = oda_akisi.next(), if oda_akisi_acik => match d {
                    Some(farklar) => oda_farki_isle(farklar, &mut kirli, &mut kume_kontrol),
                    None => {
                        oda_akisi_acik = false;
                        continue;
                    }
                },
                r = bildirimler.recv() => match r {
                    Ok(u) => {
                        kirli.insert(u.room_id);
                    }
                    // Lagged = some room ids were dropped; fall back to a full diff scan once.
                    // Lagged = bazı oda kimlikleri kaçtı; bir kez tam fark taramasına düş.
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {
                        tam_tarama = true;
                    }
                    Err(tokio::sync::broadcast::error::RecvError::Closed) => break,
                }
            }
            // Let the burst finish, then drain everything queued meanwhile into the same dirty set.
            // Dalga bitsin, bu arada biriken her şeyi aynı kirli kümeye topla.
            tokio::time::sleep(Duration::from_millis(80)).await;
            loop {
                match bildirimler.try_recv() {
                    Ok(u) => {
                        kirli.insert(u.room_id);
                    }
                    Err(tokio::sync::broadcast::error::TryRecvError::Lagged(_)) => {
                        tam_tarama = true;
                    }
                    Err(_) => break,
                }
            }
            if oda_akisi_acik {
                while let Some(sonraki) = futures_util::FutureExt::now_or_never(oda_akisi.next()) {
                    match sonraki {
                        Some(farklar) => oda_farki_isle(farklar, &mut kirli, &mut kume_kontrol),
                        None => {
                            oda_akisi_acik = false;
                            break;
                        }
                    }
                }
            }
            if tam_tarama {
                odalari_yayinla(&app, &client).await;
            } else if !kirli.is_empty() || kume_kontrol {
                degisenleri_yayinla(&app, &client, kirli, kume_kontrol).await;
            }
        }
    })
}

/// Stops everything started by `baslat`.
/// `baslat`ın başlattığı her şeyi durdurur.
pub async fn durdur(servis: Option<Arc<SyncService>>, gorevler: Vec<JoinHandle<()>>) {
    DINLEME_NESIL.fetch_add(1, Ordering::SeqCst);
    *DINLENEN.lock().unwrap_or_else(|e| e.into_inner()) = None;
    *SON_ODALAR.lock().unwrap_or_else(|e| e.into_inner()) = None;
    for g in gorevler {
        g.abort();
    }
    if let Some(s) = servis {
        s.stop().await;
    }
}
