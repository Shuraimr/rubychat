//! Smart preloading: builds the timelines of the rooms the user is likely to open next and keeps them warm, so opening is instant.
//! The UI ranks the rooms (visits, unread, pinned) and says whether the network may be used; this side only works through the list, two at a
//! time, and stops whenever a newer list arrives. What this device already has is handed over first, the server comes second. The same rooms
//! are subscribed to, so their new messages arrive in full: a room that was busy while closed opens without a hole. The room the user taps
//! never waits here: `zaman::ac` runs on its own.
//! Akıllı ön yükleme: kullanıcının açması muhtemel odaların çizelgelerini kurup sıcak tutar; açılış anında olur. Odaları arayüz sıralar
//! (ziyaret, okunmamış, sabit) ve ağın kullanılıp kullanılamayacağını söyler; bu taraf listeyi ikişer ikişer işler ve yeni liste gelince
//! durur. Önce bu cihazda olan verilir, sunucu sonra gelir. Aynı odalara abone de olunur ki yeni mesajları eksiksiz gelsin: kapalıyken
//! kalabalıklaşan oda deliksiz açılır. Kullanıcının dokunduğu oda burada hiç beklemez: `zaman::ac` kendi başına çalışır.

use std::{
    collections::{HashMap, VecDeque},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        Arc, Mutex, MutexGuard,
    },
    time::{Duration, Instant},
};

use matrix_sdk::{
    deserialized_responses::TimelineEvent,
    ruma::{OwnedRoomId, RoomId},
    Client, Room, RoomState,
};
use matrix_sdk_ui::{timeline::RoomExt, Timeline};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::sync::Semaphore;
use tracing::{info, warn};

use super::zaman;
use crate::{durum::AppState, hata::Sonuc};

pub const OLAY_HAZIR: &str = "zaman-hazir";
/// Warm timelines kept in memory, and rooms subscribed to for them · Bellekte tutulan sıcak çizelge ve onlar için abone olunan oda sayısı
const EN_COK: usize = 12;
/// A long scrolled-back timeline is cheaper to rebuild than to send whole · Uzun geri kaydırılmış çizelgeyi yeniden kurmak bütününü yollamaktan ucuz
const EN_COK_OGE: usize = 240;
const SAYFA: u16 = 50;
/// Enough to fill the viewport plus a comfortable scroll-up buffer · Görünümü ve rahat bir yukarı kaydırma tamponunu doldurmaya yeter
const YETER: usize = 40;

struct Sicak {
    id: OwnedRoomId,
    zaman: Arc<Timeline>,
    /// A page was asked for once: a room that stays short is not asked about again with every new list.
    /// Bir kez sayfa istendi: kısa kalan oda her yeni listede yeniden sorulmaz.
    soruldu: bool,
}

/// Two rooms at a time; apart for the network, so a slow server does not hold up what is already on this device.
/// Aynı anda iki oda; ağ için ayrı, böylece yavaş sunucu bu cihazda zaten duranı bekletmez.
static YEREL_IZIN: Semaphore = Semaphore::const_new(2);
static AG_IZIN: Semaphore = Semaphore::const_new(2);
static NESIL: AtomicU64 = AtomicU64::new(0);
/// Set at logout: nothing may enter the pool any more · Çıkışta kurulur: havuza artık hiçbir şey girmez
static SICAK_KAPALI: AtomicBool = AtomicBool::new(false);
static SICAK: Mutex<VecDeque<Sicak>> = Mutex::new(VecDeque::new());
/// Rooms wanted warm while the network could be used, best first · Ağ kullanılabilirken sıcak istenen odalar, en iyi önce
static ISTENEN: Mutex<Vec<OwnedRoomId>> = Mutex::new(Vec::new());
static SON_ACILAN: Mutex<Option<OwnedRoomId>> = Mutex::new(None);
/// Rooms filled on disk, with the activity they had then: asked again only when something new happened there.
/// Diskte doldurulmuş odalar ve o andaki etkinlikleri: ancak orada yeni bir şey olunca yeniden sorulur.
static DOLU: Mutex<Option<HashMap<OwnedRoomId, u64>>> = Mutex::new(None);
static ABONE: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

fn kilitle<T>(m: &'static Mutex<T>) -> MutexGuard<'static, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

/// Still worth preparing: signed in, not open. After an account switch the pool is open again for the NEW account, so the flag alone is not
/// enough: the room must belong to the account in use now.
/// Hâlâ hazırlamaya değer: oturum açık, oda kapalı. Hesap değişince havuz YENİ hesap için yeniden açılır; bayrak tek başına yetmez: oda şu an
/// kullanılan hesabın olmalı.
async fn uygun(app: &AppHandle, room: &Room) -> bool {
    let durum = app.state::<AppState>();
    if SICAK_KAPALI.load(Ordering::SeqCst) {
        return false;
    }
    match durum.client().await {
        Ok(c) if c.user_id() == Some(room.own_user_id()) => {}
        _ => return false,
    }
    let acik = durum.zamanlar.lock().await.contains_key(room.room_id());
    !acik
}

/// Takes the warm timeline of a room, if there is one. · Odanın sıcak çizelgesini (varsa) alır.
pub fn al(id: &RoomId) -> Option<Arc<Timeline>> {
    let mut s = kilitle(&SICAK);
    let i = s.iter().position(|o| o.id == *id)?;
    s.remove(i).map(|o| o.zaman)
}

/// Puts a timeline into the pool; the least recently used ones fall out. · Çizelgeyi havuza koyar; en eski kullanılanlar düşer.
fn koy(yeni: Sicak) {
    let mut s = kilitle(&SICAK);
    s.retain(|o| o.id != yeni.id);
    s.push_back(yeni);
    let fazla = s.len().saturating_sub(EN_COK);
    let dusen: Vec<Sicak> = s.drain(..fazla).collect();
    drop(s);
    // Dropped outside the lock. · Kilidin dışında bırakılır.
    drop(dusen);
}

/// The room was closed: keep its timeline warm. · Oda kapandı: çizelgesini sıcak tut.
pub async fn geri_koy(id: OwnedRoomId, zaman: Arc<Timeline>) {
    if zaman.items().await.len() <= EN_COK_OGE && !SICAK_KAPALI.load(Ordering::SeqCst) {
        koy(Sicak { id, zaman, soruldu: true });
    }
}

/// Logout: stop everything, forget everything. · Çıkış: her şeyi durdur, unut.
pub fn bosalt() {
    SICAK_KAPALI.store(true, Ordering::SeqCst);
    NESIL.fetch_add(1, Ordering::SeqCst);
    kilitle(&ISTENEN).clear();
    *kilitle(&SON_ACILAN) = None;
    *kilitle(&DOLU) = None;
    let eski = std::mem::take(&mut *kilitle(&SICAK));
    drop(eski);
}

/// A room is being opened: from now on the server sends its messages in full, not only the newest one.
/// Bir oda açılıyor: bundan sonra sunucu yalnızca en yeni mesajını değil hepsini yollar.
pub fn acildi(app: &AppHandle, id: &RoomId) {
    *kilitle(&SON_ACILAN) = Some(id.to_owned());
    abone_ol(app);
}

/// Subscribes to what is open and what is kept warm. The set is built here from the current state, one caller at a time, so two rooms opened in
/// quick succession cannot undo each other. Runs on its own: nobody waits for it and nothing fails from it.
/// Açık olana ve sıcak tutulana abone olur. Küme burada, o anki durumdan ve sırayla kurulur; art arda açılan iki oda birbirini silemez.
/// Kendi başına çalışır: kimse onu beklemez, hiçbir şey onunla bozulmaz.
fn abone_ol(app: &AppHandle) {
    let app = app.clone();
    tokio::spawn(async move {
        let _sira = ABONE.lock().await;
        let durum = app.state::<AppState>();
        let servis = durum.oturum.read().await.as_ref().and_then(|o| o.esitleme.clone());
        let Some(servis) = servis else { return };
        let mut odalar: Vec<OwnedRoomId> = durum.zamanlar.lock().await.keys().cloned().collect();
        odalar.extend(kilitle(&SON_ACILAN).clone());
        odalar.extend(kilitle(&ISTENEN).iter().cloned());
        odalar.sort();
        odalar.dedup();
        let kimlikler: Vec<&RoomId> = odalar.iter().map(|o| &**o).collect();
        servis.room_list_service().set_room_subscriptions(&kimlikler).await;
    });
}

/// The new list of rooms to keep ready, best first; replaces the previous one. Empty = pause. `ag` = the network may be used for it. The first
/// `EN_COK` are kept warm in memory; the rest only get their last messages onto this device. Returns at once.
/// Hazır tutulacak odaların yeni listesi, en iyi önce; öncekinin yerine geçer. Boş = duraklat. `ag` = bunun için ağ kullanılabilir. İlk `EN_COK`
/// tanesi bellekte sıcak tutulur; kalanların yalnızca son mesajları bu cihaza indirilir. Hemen döner.
#[tauri::command]
pub async fn odalari_hazirla(app: AppHandle, durum: State<'_, AppState>, idler: Vec<String>, ag: bool) -> Sonuc<()> {
    let client = durum.client().await?;
    SICAK_KAPALI.store(false, Ordering::SeqCst);
    let nesil = NESIL.fetch_add(1, Ordering::SeqCst) + 1;
    let mut idler: Vec<OwnedRoomId> = idler.iter().filter_map(|i| RoomId::parse(i).ok()).collect();
    let kalan = idler.split_off(idler.len().min(EN_COK));
    if idler.is_empty() {
        return Ok(());
    }
    // Already warm: mark as recently wanted, worst first, so the best ones fall out last.
    // Zaten sıcak: yeni istenmiş say; en kötüden başla ki en iyiler en son düşsün.
    {
        let mut s = kilitle(&SICAK);
        for id in idler.iter().rev() {
            if let Some(o) = s.iter().position(|o| o.id == *id).and_then(|i| s.remove(i)) {
                s.push_back(o);
            }
        }
    }
    if ag {
        // The UI sends its best few first and the rest shortly after: what was wanted before stays as long as there is room, otherwise the server
        // would send the same messages again each time. · Arayüz önce en iyileri, kalanı az sonra yollar: önceden istenen yer oldukça kalır, yoksa
        // sunucu aynı mesajları her seferinde yeniden yollardı.
        {
            let mut istenen = kilitle(&ISTENEN);
            let onceki = std::mem::replace(&mut *istenen, idler.clone());
            for o in onceki {
                if istenen.len() < EN_COK && !istenen.contains(&o) {
                    istenen.push(o);
                }
            }
        }
        abone_ol(&app);
    }
    for id in idler {
        let Some(room) = client.get_room(&id) else { continue };
        if room.state() == RoomState::Joined && !room.is_space() {
            // The semaphore is fair: tasks start in the order of the list. · Semafor adildir: görevler listenin sırasıyla başlar.
            tokio::spawn(hazirla(app.clone(), client.clone(), room, nesil, ag));
        }
    }
    if ag && !kalan.is_empty() {
        tokio::spawn(kalani_doldur(app, client, kalan, nesil));
    }
    Ok(())
}

/// The server sends only the newest message of a room that is not subscribed to, and leaves a hole behind it. A room nobody opened for a while
/// therefore had one or two messages here and made the user wait for the server. One room at a time, unhurried, its last page is fetched into the
/// store; no timeline is kept for it. Any newer list (also: a room being opened) stops this one.
/// Sunucu, abone olunmayan odanın yalnızca en yeni mesajını yollar ve arkasında boşluk bırakır. Bir süredir açılmayan odanın bu yüzden burada bir
/// iki mesajı olur, kullanıcı sunucuyu beklerdi. Son sayfası teker teker, acele etmeden depoya indirilir; çizelgesi tutulmaz. Daha yeni her liste
/// (bir odanın açılması da) bunu durdurur.
async fn kalani_doldur(app: AppHandle, client: Client, odalar: Vec<OwnedRoomId>, nesil: u64) {
    let gecerli = || NESIL.load(Ordering::SeqCst) == nesil;
    // The warm ones come first. · Önce sıcak tutulacaklar.
    tokio::time::sleep(Duration::from_secs(2)).await;
    let mut sayi = 0;
    for id in odalar {
        if !gecerli() {
            return;
        }
        let Some(room) = client.get_room(&id).filter(|o| o.state() == RoomState::Joined && !o.is_space()) else { continue };
        let an: u64 = room.recency_stamp().map(Into::into).unwrap_or(0);
        if kilitle(&DOLU).as_ref().is_some_and(|d| d.get(&id) == Some(&an)) || !uygun(&app, &room).await {
            continue;
        }
        let Ok(_izin) = AG_IZIN.acquire().await else { return };
        if !gecerli() {
            return;
        }
        match tokio::time::timeout(Duration::from_secs(15), son_sayfayi_indir(&room)).await {
            Ok(Ok(indi)) => sayi += usize::from(indi),
            // The connection is gone: the next list tries again. · Bağlantı gitti: sonraki liste yeniden dener.
            Ok(Err(e)) => {
                info!("arka doldurma durdu: {e}");
                return;
            }
            // One slow room must not be asked about over and over. · Tek bir yavaş oda tekrar tekrar sorulmasın.
            Err(_) => {}
        }
        if !SICAK_KAPALI.load(Ordering::SeqCst) {
            kilitle(&DOLU).get_or_insert_with(HashMap::new).insert(id, an);
        }
        drop(_izin);
        tokio::time::sleep(Duration::from_millis(300)).await;
    }
    if sayi > 0 {
        info!("arka doldurma: {sayi} odanın son mesajları indirildi");
    }
}

/// Is it something the user reads as a message? · Kullanıcının mesaj diye okuduğu bir şey mi?
fn mesaj_mi(o: &TimelineEvent) -> bool {
    let tur = o.raw().get_field::<String>("type").ok().flatten();
    matches!(tur.as_deref(), Some("m.room.message" | "m.room.encrypted" | "m.sticker" | "org.matrix.msc3381.poll.start"))
}

/// Fills the end of the room up to a screenful. True when something had to be fetched. · Odanın sonunu bir ekranlık doldurur. Bir şey indirildiyse true.
async fn son_sayfayi_indir(room: &Room) -> Result<bool, matrix_sdk::event_cache::EventCacheError> {
    let (bellek, _tut) = super::oda_onbellegi(room).await?;
    let mut yuruyus = false;
    // From the store page by page, then from the server; a room full of joins and leaves must not go on forever.
    // Önce depodan, sonra sunucudan sayfa sayfa; katılma ve ayrılmayla dolu oda sonsuza dek sürmesin.
    for _ in 0..6 {
        if bellek.events().await?.iter().filter(|o| mesaj_mi(o)).count() >= YETER {
            break;
        }
        yuruyus = true;
        if bellek.pagination().run_backwards_once(SAYFA).await?.reached_start {
            break;
        }
    }
    Ok(yuruyus)
}

/// How many messages of the room are here without asking the server · Sunucuya sormadan burada kaç mesajı var
#[cfg(test)]
pub async fn yereldeki(room: &Room) -> usize {
    let Ok((bellek, _tut)) = super::oda_onbellegi(room).await else { return 0 };
    bellek.events().await.map(|o| o.iter().filter(|o| mesaj_mi(o)).count()).unwrap_or(0)
}

async fn hazirla(app: AppHandle, client: Client, room: Room, nesil: u64, ag: bool) {
    let gecerli = || NESIL.load(Ordering::SeqCst) == nesil;
    let id = room.room_id().to_owned();
    let (zaman, soruldu) = {
        let Ok(_izin) = YEREL_IZIN.acquire().await else { return };
        if !gecerli() || !uygun(&app, &room).await {
            return;
        }
        let sicak = kilitle(&SICAK).iter().find(|o| o.id == id).map(|o| (o.zaman.clone(), o.soruldu));
        match sicak {
            Some(s) => s,
            None => {
                let bas = Instant::now();
                let zaman = match room.timeline().await {
                    Ok(z) => Arc::new(z),
                    Err(e) => {
                        warn!("ön yükleme: çizelge kurulamadı: {e}");
                        return;
                    }
                };
                zaman::yereldekileri_ac(&zaman).await;
                if !uygun(&app, &room).await {
                    return;
                }
                // Into the pool and to the UI before any request: a tap right now already finds it. · Her istekten önce havuza ve arayüze: tam şu an dokunulsa bile hazır bulunur.
                koy(Sicak { id: id.clone(), zaman: zaman.clone(), soruldu: false });
                if zaman::gorunen_sayisi(&zaman).await > 0 {
                    ver(&app, &room, &zaman).await;
                }
                info!("ön yükleme: oda {} ms'de hazır", bas.elapsed().as_millis());
                (zaman, false)
            }
        }
    };
    let ilk = zaman::gorunen_sayisi(&zaman).await;
    if !ag || soruldu || ilk >= YETER {
        return;
    }
    let Ok(_izin) = AG_IZIN.acquire().await else { return };
    if !gecerli() || !uygun(&app, &room).await {
        return;
    }
    if let Some(o) = kilitle(&SICAK).iter_mut().find(|o| o.id == id) {
        o.soruldu = true;
    }
    // One slow/federated room must not hold up the others in the list for long. · Tek bir yavaş/federasyon odası listedeki ötekileri uzun süre bekletmemeli.
    if let Ok(Ok(_)) = tokio::time::timeout(Duration::from_secs(12), zaman.paginate_backwards(SAYFA)).await {
        if zaman::artisi_bekle(&zaman, ilk).await > ilk && uygun(&app, &room).await {
            ver(&app, &room, &zaman).await;
            // The page may have brought the room's newest message for the first time: refresh its line in the chat list (sends nothing if unchanged).
            // Sayfa odanın en yeni mesajını ilk kez getirmiş olabilir: sohbet listesindeki satırını tazele (değişmediyse bir şey yollamaz).
            super::esitleme::odayi_yayinla(&app, &client, &id).await;
        }
    }
}

/// Hands the room to the UI's memory, unless it was opened or the account changed meanwhile. · Bu arada açılmadıysa ya da hesap değişmediyse odayı arayüzün belleğine verir.
async fn ver(app: &AppHandle, room: &Room, zaman: &Timeline) {
    let hazir = zaman::hazir_kur(app, room, zaman).await;
    if uygun(app, room).await {
        let _ = app.emit(OLAY_HAZIR, hazir);
    }
}
