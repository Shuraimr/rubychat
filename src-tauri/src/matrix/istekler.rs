//! Invitations and join requests ("knock"): what waits for me, what I asked for, and who asks to enter my rooms.
//! Davetler ve katılma istekleri ("knock"): beni bekleyenler, benim istediklerim ve odalarıma girmek isteyenler.

use std::{
    collections::HashSet,
    sync::{Arc, Mutex},
    time::Duration,
};

use futures_util::StreamExt;
use matrix_sdk::{
    ruma::{
        events::room::member::{MembershipState, SyncRoomMemberEvent},
        room::JoinRule,
        OwnedEventId, OwnedServerName, RoomId, RoomOrAliasId, ServerName, UserId,
    },
    Client, Room, RoomMemberships, RoomState,
};
use tauri::{AppHandle, Emitter, State};
use tokio::task::JoinHandle;

use super::{
    oda_kurali::{bekleyen_durum, durumu_gelsin, uyelik_yansisin},
    odalar::{avatar_mxc, bas_harf, oda_adi},
};
use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    tipler::{DavetOgesi, IstekOdasi, Istekler, KisiBilgisi, OdaIstekleri},
};

/// Somebody asked to enter one of my rooms, or such a request was answered or withdrawn: the screen reads the list again.
/// Biri odalarımdan birine girmek istedi ya da böyle bir istek yanıtlandı / geri çekildi: ekran listeyi yeniden okur.
pub const OLAY_ISTEKLER: &str = "istekler-degisti";
/// An older request waited while the app was closed: the list shows it, a notification would come too late.
/// Daha eski istek uygulama kapalıyken beklemiştir: liste gösterir, bildirim için geçtir.
const YENI_ISTEK_MS: u64 = 10 * 60 * 1000;

fn oda_bul(client: &Client, oda_id: &str) -> Sonuc<Room> {
    let id = RoomId::parse(oda_id).map_err(|_| Hata::OdaBulunamadi)?;
    client.get_room(&id).ok_or(Hata::OdaBulunamadi)
}

async fn oda_ozeti(room: &Room, dm: bool) -> IstekOdasi {
    let ad = oda_adi(room);
    IstekOdasi {
        id: room.room_id().to_string(),
        avatar_harf: bas_harf(&ad),
        avatar_mxc: avatar_mxc(room, dm).await,
        ad,
        konu: room.topic().filter(|k| !k.trim().is_empty()),
        uye_sayisi: room.joined_members_count(),
        alan: room.is_space(),
        sifreli: room.encryption_state().is_encrypted(),
        dm,
    }
}

fn kisi(m: &matrix_sdk::room::RoomMember) -> KisiBilgisi {
    KisiBilgisi { id: m.user_id().to_string(), ad: m.name().to_owned(), avatar_mxc: m.avatar_url().map(|a| a.to_string()) }
}

/// May I let people into this room? · Bu odaya insan alabilir miyim?
async fn yanitlayabilir(room: &Room) -> bool {
    room.power_levels().await.is_ok_and(|pl| pl.user_can_invite(room.own_user_id()))
}

/// People knocking on this room, when I may answer them. The sync brings only the members who write, so for rooms one can knock on the
/// whole list is asked for (once, the SDK keeps it).
/// Yanıtlayabildiğim bir odanın kapısını çalanlar. Eşitleme yalnızca yazan üyeleri getirir; bu yüzden kapısı çalınabilen odalarda bütün liste
/// istenir (bir kez, SDK saklar).
async fn kapidakiler(room: &Room) -> Vec<KisiBilgisi> {
    if !yanitlayabilir(room).await {
        return Vec::new();
    }
    if matches!(room.join_rule(), Some(JoinRule::Knock | JoinRule::KnockRestricted(_))) {
        if let Ok(Ok(uyeler)) = tokio::time::timeout(Duration::from_secs(8), room.members(RoomMemberships::KNOCK)).await {
            return uyeler.iter().map(kisi).collect();
        }
    }
    room.members_no_sync(RoomMemberships::KNOCK).await.map(|u| u.iter().map(kisi).collect()).unwrap_or_default()
}

#[tauri::command]
pub async fn istekleri_al(durum: State<'_, AppState>) -> Sonuc<Istekler> {
    let client = durum.client().await?;
    let mut sonuc = Istekler::default();
    let mut icinde = Vec::new();
    for room in client.rooms() {
        match room.state() {
            RoomState::Invited => {
                let dm = room.is_direct().await.unwrap_or(false);
                let davet = room.invite_details().await.ok();
                let davet_eden = davet.map(|d| match &d.inviter {
                    Some(m) => kisi(m),
                    None => KisiBilgisi { ad: d.inviter_id.localpart().to_owned(), id: d.inviter_id.to_string(), avatar_mxc: None },
                });
                sonuc.gelen.push(DavetOgesi { oda: oda_ozeti(&room, dm).await, davet_eden });
            }
            RoomState::Knocked => sonuc.giden.push(oda_ozeti(&room, false).await),
            RoomState::Joined => icinde.push(room),
            _ => {}
        }
    }
    let kapilar: Vec<Option<OdaIstekleri>> = futures_util::stream::iter(icinde.into_iter().map(|room| async move {
        let kisiler = kapidakiler(&room).await;
        if kisiler.is_empty() {
            return None;
        }
        Some(OdaIstekleri { oda: oda_ozeti(&room, false).await, kisiler })
    }))
    .buffered(4)
    .collect()
    .await;
    sonuc.odalar.extend(kapilar.into_iter().flatten());
    Ok(sonuc)
}

/// Accepts an invitation. One that was answered on another device or taken back is told apart from a failure: trying again would not help.
/// Daveti kabul eder. Başka cihazda yanıtlanmış ya da geri çekilmiş davet başarısızlıktan ayrılır: yeniden denemek işe yaramaz.
#[tauri::command]
pub async fn davet_kabul(durum: State<'_, AppState>, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id).map_err(|_| Hata::DavetBitti)?;
    match oda.state() {
        RoomState::Joined => return Ok(()),
        RoomState::Invited => {}
        _ => return Err(Hata::DavetBitti),
    }
    oda.join().await.map_err(|e| match Hata::from(e) {
        Hata::Yetki(_) => Hata::DavetBitti,
        diger => diger,
    })?;
    durumu_gelsin(&oda).await;
    Ok(())
}

/// Declines an invitation or takes back my own join request. · Daveti reddeder ya da kendi katılma isteğimi geri çeker.
#[tauri::command]
pub async fn davet_reddet(durum: State<'_, AppState>, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    match client.get_room(&RoomId::parse(&oda_id)?) {
        Some(oda) if matches!(oda.state(), RoomState::Invited | RoomState::Knocked) => Ok(oda.leave().await?),
        // Nothing waits there any more. · Orada bekleyen bir şey kalmamış.
        _ => Ok(()),
    }
}

/// Asks to join a room I cannot enter directly. · Doğrudan giremediğim bir odaya katılma isteği gönderir.
#[tauri::command]
pub async fn katilma_istegi(durum: State<'_, AppState>, kimlik: String, via: Vec<String>, sebep: Option<String>) -> Sonuc<()> {
    let client = durum.client().await?;
    // Asked already (on another device): the answer is still pending, a second request would be refused.
    // Zaten istenmiş (başka cihazda): yanıtı bekliyor, ikinci istek geri çevrilirdi.
    if RoomId::parse(&kimlik).is_ok_and(|id| bekleyen_durum(&client, &id) == Some("istek")) {
        return Ok(());
    }
    let hedef = RoomOrAliasId::parse(&kimlik).map_err(|e| Hata::Diger(e.to_string()))?;
    let sunucular: Vec<OwnedServerName> = via.iter().filter_map(|v| ServerName::parse(v).ok()).collect();
    let sebep = sebep.map(|s| s.trim().to_owned()).filter(|s| !s.is_empty());
    client.knock(hedef, sebep, sunucular).await?;
    Ok(())
}

/// Lets a knocking person in (an invitation) or turns them away. · Kapıyı çalan kişiyi içeri alır (davet) ya da geri çevirir.
#[tauri::command]
pub async fn katilma_yanitla(durum: State<'_, AppState>, oda_id: String, kullanici_id: String, kabul: bool) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let kim = UserId::parse(&kullanici_id).map_err(|e| Hata::Diger(e.to_string()))?;
    let yanit = if kabul { oda.invite_user_by_id(&kim).await } else { oda.kick_user(&kim, None).await };
    if let Err(e) = yanit {
        // Another moderator answered first, or the person gave up: nothing left to do. The server's list decides, ours may be old.
        // Başka bir moderatör önce yanıtlamış ya da kişi vazgeçmiş: yapacak bir şey kalmamış. Bizimki eski olabilir; sunucunun listesi karar verir.
        oda.mark_members_missing();
        let bekliyor = match oda.get_member(&kim).await {
            Ok(Some(u)) => *u.membership() == MembershipState::Knock,
            Ok(None) => false,
            Err(_) => true,
        };
        return if bekliyor { Err(e.into()) } else { Ok(()) };
    }
    let sonra: &[MembershipState] =
        if kabul { &[MembershipState::Invite, MembershipState::Join] } else { &[MembershipState::Leave, MembershipState::Ban] };
    uyelik_yansisin(&oda, &kim, sonra).await;
    Ok(())
}

/// Follows join requests to the rooms I can let people into: the list is read again on every change, and a fresh request is announced.
/// The handler lives as long as this task (see `yazanlar::izle`).
/// İnsan alabildiğim odalara gelen katılma isteklerini izler: her değişiklikte liste yeniden okunur, yeni istek haber verilir. İşleyici bu
/// görevin ömrü kadar yaşar (bkz. `yazanlar::izle`).
pub fn izle(app: AppHandle, client: Client) -> JoinHandle<()> {
    tokio::spawn(async move {
        let haber_verilen: Arc<Mutex<HashSet<OwnedEventId>>> = Arc::default();
        let isleyici = client.add_event_handler(move |olay: SyncRoomMemberEvent, oda: Room, client: Client| {
            let (app, haber_verilen) = (app.clone(), haber_verilen.clone());
            async move {
                let SyncRoomMemberEvent::Original(olay) = olay else { return };
                let istiyor = olay.content.membership == MembershipState::Knock;
                let istiyordu = olay.unsigned.prev_content.as_ref().is_some_and(|o| o.membership == MembershipState::Knock);
                if !istiyor && !istiyordu {
                    return;
                }
                if oda.state() != RoomState::Joined || !yanitlayabilir(&oda).await {
                    return;
                }
                let _ = app.emit(OLAY_ISTEKLER, ());
                let yas = crate::matrix::arama::simdi_ms().saturating_sub(u64::from(olay.origin_server_ts.0));
                let ilk = haber_verilen.lock().unwrap_or_else(|e| e.into_inner()).insert(olay.event_id.clone());
                if istiyor && !istiyordu && ilk && yas < YENI_ISTEK_MS {
                    crate::bildirim::istek_bildir(&app, &oda, &client, &olay.state_key).await;
                }
            }
        });
        let _koruma = client.event_handler_drop_guard(isleyici);
        std::future::pending::<()>().await;
    })
}

/// The language of the native texts (previews, notifications). · Yerel metinlerin (önizlemeler, bildirimler) dili.
#[tauri::command]
pub fn dil_ayarla(en: bool) {
    crate::dil::ayarla(en);
}
