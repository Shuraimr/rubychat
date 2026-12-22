//! Room members: list, invite, kick, ban / unban (optionally deleting the last 24 hours of the person's messages) and power levels.
//! The UI hides what the user may not do, but the server is the real judge: we also check here so the error is clear.
//! Oda üyeleri: listele, davet et, çıkar, yasakla / yasağı kaldır (isteğe bağlı kişinin son 24 saatteki mesajlarını silerek) ve yetki düzeyleri.
//! Arayüz yetkisiz olanı gizler ama gerçek hakem sunucudur: hata net olsun diye burada da denetleriz.

use std::time::Duration;

use matrix_sdk::{
    room::MessagesOptions,
    ruma::{
        events::{
            room::{member::MembershipState, power_levels::UserPowerLevel},
            StateEventType,
        },
        Int, MilliSecondsSinceUnixEpoch, RoomId, UInt, UserId,
    },
    Client, Room, RoomMemberships, RoomState,
};
use tauri::State;

use crate::{
    dil::sec,
    durum::AppState,
    hata::{Hata, Sonuc},
    matrix::{
        oda_kurali::{durumu_gelsin, uyelik_yansisin, yansisin},
        odalar::dm_mi,
    },
    tipler::{AyrilmaBilgisi, BenimYetkilerim, Uye},
};

/// A room creator on room version 12+ has "infinite" power; the UI only needs a number bigger than any real level.
/// Oda sürümü 12+'da oda kurucusunun gücü "sonsuz"dur; arayüzün gerçek düzeylerden büyük bir sayıya ihtiyacı var.
fn guc_sayisi(p: UserPowerLevel) -> i64 {
    match p {
        UserPowerLevel::Infinite => 1000,
        UserPowerLevel::Int(i) => i64::from(i),
        _ => 0,
    }
}

fn oda_bul(client: &Client, oda_id: &str) -> Sonuc<Room> {
    let id = RoomId::parse(oda_id)?;
    client.get_room(&id).ok_or(Hata::OdaBulunamadi)
}

fn kullanici(kullanici_id: &str) -> Sonuc<matrix_sdk::ruma::OwnedUserId> {
    UserId::parse(kullanici_id).map_err(|e| Hata::Diger(e.to_string()))
}

fn sebep_temizle(sebep: &Option<String>) -> Option<String> {
    sebep.as_ref().map(|s| s.trim().to_owned()).filter(|s| !s.is_empty())
}

/// Joined, invited and banned members with their power levels. · Katılmış, davetli ve yasaklı üyeler ve yetki düzeyleri.
#[tauri::command]
pub async fn uyeleri_listele(durum: State<'_, AppState>, oda_id: String) -> Sonuc<Vec<Uye>> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    // `members` loads the full list from the server when lazy loading left it incomplete. · `members`, tembel yükleme eksik bıraktıysa tam listeyi sunucudan alır.
    let uyeler = oda
        .members(RoomMemberships::JOIN | RoomMemberships::INVITE | RoomMemberships::BAN)
        .await?;
    let mut sonuc = Vec::with_capacity(uyeler.len());
    for m in uyeler {
        let uyelik = match m.membership() {
            MembershipState::Join => "join",
            MembershipState::Invite => "invite",
            MembershipState::Ban => "ban",
            _ => "leave",
        };
        let id = m.user_id().to_string();
        let ad = m
            .display_name()
            .filter(|s| !s.is_empty())
            .map(|s| s.to_owned())
            .unwrap_or_else(|| id.trim_start_matches('@').split(':').next().unwrap_or("").to_owned());
        sonuc.push(Uye {
            kullanici_id: id,
            ad,
            avatar_mxc: m.avatar_url().map(|a| a.to_string()),
            guc: guc_sayisi(m.power_level()),
            uyelik: uyelik.to_owned(),
        });
    }
    Ok(sonuc)
}

/// What I may do in this room (the UI hides the rest). · Bu odada neler yapabilirim (arayüz gerisini gizler).
#[tauri::command]
pub async fn benim_yetkilerim(durum: State<'_, AppState>, oda_id: String) -> Sonuc<BenimYetkilerim> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let pl = oda.power_levels().await.map_err(|e| Hata::Matrix(e.to_string()))?;
    let ben = oda.own_user_id();
    let guc_esigi = i64::from(pl.for_state(StateEventType::RoomPowerLevels));
    Ok(BenimYetkilerim {
        guc: guc_sayisi(pl.for_user(ben)),
        atma_esigi: i64::from(pl.kick),
        yasaklama_esigi: i64::from(pl.ban),
        davet_esigi: i64::from(pl.invite),
        yazma_esigi: i64::from(pl.events_default),
        varsayilan_guc: i64::from(pl.users_default),
        guc_esigi,
        atabilir: pl.user_can_kick(ben),
        yasaklayabilir: pl.user_can_ban(ben),
        davet_edebilir: pl.user_can_invite(ben),
        mesaj_silebilir: pl.user_can_redact_event_of_other(ben),
        guc_degistirebilir: pl.user_can_send_state(ben, StateEventType::RoomPowerLevels),
        odayi_bildirebilir: pl.user_can_trigger_room_notification(ben),
    })
}

#[tauri::command]
pub async fn uye_davet_et(durum: State<'_, AppState>, oda_id: String, kullanici_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    oda.invite_user_by_id(&hedef).await?;
    uyelik_yansisin(&oda, &hedef, &[MembershipState::Invite, MembershipState::Join]).await;
    Ok(())
}

/// Removes a member, or takes back an invitation that was not answered yet. · Bir üyeyi çıkarır ya da henüz yanıtlanmamış daveti geri çeker.
#[tauri::command]
pub async fn uye_cikar(durum: State<'_, AppState>, oda_id: String, kullanici_id: String, sebep: Option<String>) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    let pl = oda.power_levels().await.map_err(|e| Hata::Matrix(e.to_string()))?;
    if !pl.user_can_kick_user(oda.own_user_id(), &hedef) {
        return Err(Hata::Yetki(sec("bu kişiyi çıkarma yetkin yok", "you have no permission to remove this person").into()));
    }
    let sebep = sebep_temizle(&sebep);
    oda.kick_user(&hedef, sebep.as_deref()).await?;
    uyelik_yansisin(&oda, &hedef, &[MembershipState::Leave, MembershipState::Ban]).await;
    Ok(())
}

/// Ban the person. What they wrote stays; `mesajlarini_sil` takes that away. · Kişiyi yasakla. Yazdıkları durur; onları `mesajlarini_sil` kaldırır.
#[tauri::command]
pub async fn uye_yasakla(durum: State<'_, AppState>, oda_id: String, kullanici_id: String, sebep: Option<String>) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    let pl = oda.power_levels().await.map_err(|e| Hata::Matrix(e.to_string()))?;
    if !pl.user_can_ban_user(oda.own_user_id(), &hedef) {
        return Err(Hata::Yetki(sec("bu kişiyi yasaklama yetkin yok", "you have no permission to ban this person").into()));
    }
    oda.ban_user(&hedef, sebep_temizle(&sebep).as_deref()).await?;
    uyelik_yansisin(&oda, &hedef, &[MembershipState::Ban]).await;
    Ok(())
}

/// What goes when a banned person's messages are deleted. `None` stays: a state event ("joined"), something already deleted, a deletion of their own.
/// `Some(true)` is a message people read, `Some(false)` goes along uncounted (a reaction, an edit).
/// Yasaklanan kişinin mesajları silinirken ne gider. `None` kalır: durum olayı ("katıldı"), zaten silinmiş olan, kendi yaptığı silme.
/// `Some(true)` insanların okuduğu mesajdır, `Some(false)` sayılmadan gider (tepki, düzenleme).
fn silinecek(olay: &serde_json::Value) -> Option<bool> {
    if olay.get("state_key").is_some() || olay.pointer("/unsigned/redacted_because").is_some() || olay["type"] == "m.room.redaction" {
        return None;
    }
    let mesaj = ["m.room.message", "m.room.encrypted", "m.sticker", "m.poll.start", "org.matrix.msc3381.poll.start"].iter().any(|t| olay["type"] == *t);
    Some(mesaj && olay.pointer("/content/m.relates_to/rel_type").is_none_or(|r| r != "m.replace"))
}

/// Deletes what a person wrote in the room in the last 24 hours (up to 5 pages of 100 events) and returns how many messages went.
/// Its own command, apart from the ban: servers allow only a few deletions a second, so this can take minutes and nobody should have to wait.
/// Kişinin odada son 24 saatte yazdıklarını siler (en çok 5 sayfa x 100 olay); silinen mesaj sayısını döndürür.
/// Yasaktan ayrı bir komut: sunucular saniyede yalnızca birkaç silmeye izin verir, bu iş dakikalar sürebilir ve kimse beklememeli.
#[tauri::command]
pub async fn mesajlarini_sil(durum: State<'_, AppState>, oda_id: String, kullanici_id: String) -> Sonuc<u32> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    let pl = oda.power_levels().await.map_err(|e| Hata::Matrix(e.to_string()))?;
    if !pl.user_can_redact_event_of_other(oda.own_user_id()) {
        return Err(Hata::Yetki(sec("başkalarının mesajını silme yetkin yok", "you have no permission to delete other people's messages").into()));
    }
    let sinir = u64::from(MilliSecondsSinceUnixEpoch::now().0).saturating_sub(24 * 60 * 60 * 1000);
    let mut belirtec: Option<String> = None;
    let mut silinen = 0;
    for _ in 0..5 {
        let mut secenek = MessagesOptions::backward();
        secenek.limit = UInt::from(100u32);
        secenek.from = belirtec;
        let sayfa = oda.messages(secenek).await?;
        for olay in &sayfa.chunk {
            if olay.timestamp().is_some_and(|z| u64::from(z.0) < sinir) {
                return Ok(silinen); // older than 24 h: the rest is older still · 24 saatten eski: kalanı daha da eski
            }
            if olay.sender().as_deref() != Some(&*hedef) {
                continue;
            }
            let Some(mesaj) = serde_json::from_str(olay.raw().json().get()).ok().and_then(|o| silinecek(&o)) else { continue };
            let Some(id) = olay.event_id() else { continue };
            if oda.redact(id, Some(sec("yasaklandı", "banned")), None).await.is_ok() && mesaj {
                silinen += 1;
            }
        }
        belirtec = sayfa.end;
        if belirtec.is_none() {
            break;
        }
    }
    Ok(silinen)
}

#[tauri::command]
pub async fn yasak_kaldir(durum: State<'_, AppState>, oda_id: String, kullanici_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    oda.unban_user(&hedef, None).await?;
    uyelik_yansisin(&oda, &hedef, &[MembershipState::Leave, MembershipState::Invite, MembershipState::Join]).await;
    Ok(())
}

/// Set a member's power level (100 admin, 50 moderator, 0 member, or any number).
/// Bir üyenin yetki düzeyini ayarla (100 yönetici, 50 moderatör, 0 üye ya da herhangi bir sayı).
#[tauri::command]
pub async fn guc_ayarla(durum: State<'_, AppState>, oda_id: String, kullanici_id: String, guc: i64) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let hedef = kullanici(&kullanici_id)?;
    let seviye = Int::new(guc).ok_or_else(|| Hata::Diger(sec("geçersiz yetki düzeyi", "invalid power level").into()))?;
    let pl = oda.power_levels().await.map_err(|e| Hata::Matrix(e.to_string()))?;
    if !pl.user_can_change_user_power_level(oda.own_user_id(), &hedef) {
        return Err(Hata::Yetki(sec("bu kişinin yetkisini değiştirme yetkin yok", "you have no permission to change this person's role").into()));
    }
    oda.update_power_levels(vec![(&*hedef, seviye)]).await?;
    let (oda, hedef) = (&oda, &hedef);
    yansisin(|| async move { oda.power_levels().await.is_ok_and(|pl| guc_sayisi(pl.for_user(hedef)) == guc) }).await;
    Ok(())
}

/// Rooms the two of us are in, without our private chat. Members arrive lazily, so a room can be missing here but none is ever made up.
/// İkimizin de olduğu odalar, özel sohbetimiz hariç. Üyeler tembel gelir; burada bir oda eksik kalabilir ama olmayan oda hiç çıkmaz.
#[tauri::command]
pub async fn ortak_odalar(durum: State<'_, AppState>, kullanici_id: String) -> Sonuc<Vec<String>> {
    let client = durum.client().await?;
    let hedef = kullanici(&kullanici_id)?;
    let mut sonuc = Vec::new();
    for oda in client.joined_rooms() {
        if oda.is_space() || dm_mi(&oda).await {
            continue;
        }
        if let Ok(Some(u)) = oda.get_member_no_sync(&hedef).await {
            if matches!(u.membership(), MembershipState::Join) {
                sonuc.push(oda.room_id().to_string());
            }
        }
    }
    Ok(sonuc)
}

/// Where my private chat with a person stands. · Bir kişiyle özel sohbetimin durumu.
pub(crate) enum Dm {
    /// I am in it, and they are too (or have not answered my invitation yet) · İçindeyim, o da öyle (ya da davetimi henüz yanıtlamadı)
    Acik(Room),
    /// They wrote first and wait for my answer · Önce o yazdı, yanıtımı bekliyor
    Davet(Room),
    /// I am still in it, they left · Ben hâlâ içindeyim, o ayrıldı
    Ayrilmis(Room),
}

/// Looks for the chat I already have with this person. A DM they left does not count as one: a message there would reach nobody. Their
/// waiting invitation does: writing to them must not open a second chat beside it.
/// Bu kişiyle zaten olan sohbetimi arar. Ayrıldığı DM sayılmaz: oraya yazılan kimseye ulaşmaz. Bekleyen daveti sayılır: ona yazmak yanına ikinci
/// bir sohbet açmamalı.
pub(crate) async fn dm_bul(client: &Client, hedef: &UserId) -> Option<Dm> {
    let mut odalar: Vec<Room> = client.get_dm_rooms(hedef).collect();
    // The one written in last first. · Önce en son yazılanı.
    odalar.sort_by_key(|o| std::cmp::Reverse(o.recency_stamp().map(u64::from)));
    let mut ayrilmis = None;
    for oda in odalar {
        match oda.get_member_no_sync(hedef).await {
            Ok(Some(u)) if matches!(u.membership(), MembershipState::Leave | MembershipState::Ban) => {
                ayrilmis.get_or_insert(oda);
            }
            // Members arrive lazily: not knowing is no sign of having left. · Üyeler tembel gelir: bilmemek ayrıldığını göstermez.
            _ => return Some(Dm::Acik(oda)),
        }
    }
    for oda in client.invited_rooms() {
        if oda.is_direct().await.unwrap_or(false) && oda.invite_details().await.is_ok_and(|d| d.inviter_id == *hedef) {
            return Some(Dm::Davet(oda));
        }
    }
    ayrilmis.map(Dm::Ayrilmis)
}

/// Opens the private chat with this person and returns its room id: the one we have, the one they invited me to, the one they left
/// (invited back, so its history stays), or a new encrypted one.
/// Bu kişiyle özel sohbeti açar ve oda kimliğini döndürür: var olanı, onun davet ettiğini, ayrıldığını (geri davet edilir, geçmişi kalır) ya da
/// yeni bir şifreli sohbeti.
#[tauri::command]
pub async fn dm_ac(durum: State<'_, AppState>, kullanici_id: String) -> Sonuc<String> {
    let client = durum.client().await?;
    let hedef = kullanici(&kullanici_id)?;
    match dm_bul(&client, &hedef).await {
        Some(Dm::Acik(oda)) => return Ok(oda.room_id().to_string()),
        Some(Dm::Davet(oda)) => {
            oda.join().await?;
            durumu_gelsin(&oda).await;
            return Ok(oda.room_id().to_string());
        }
        Some(Dm::Ayrilmis(oda)) => {
            // Refused (they blocked me, or the room is closed): a new chat is the only way left. · Kabul edilmezse (beni engellemiş ya da oda kapalı) tek yol yeni sohbet.
            if oda.invite_user_by_id(&hedef).await.is_ok() {
                return Ok(oda.room_id().to_string());
            }
        }
        None => {}
    }
    let oda = client.create_dm(&hedef).await?;
    durumu_gelsin(&oda).await;
    Ok(oda.room_id().to_string())
}

/// What leaving would mean, for the question asked before it. · Ayrılmanın ne anlama geleceği; öncesinde sorulan soru için.
#[tauri::command]
pub async fn ayrilma_bilgisi(durum: State<'_, AppState>, oda_id: String) -> Sonuc<AyrilmaBilgisi> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let davetle = !matches!(
        crate::matrix::oda_kurali::kural_adi(oda.join_rule().as_ref()).0,
        "acik" | "istek" | "alan"
    );
    let bos = AyrilmaBilgisi { tek_yonetici: false, son_kisi: false, davetle };
    // The question must not wait for a slow server; without the list it is simply asked without the warning.
    // Soru yavaş bir sunucuyu beklememeli; liste gelmezse uyarısız sorulur.
    let Ok(Ok(uyeler)) = tokio::time::timeout(Duration::from_secs(3), oda.members(RoomMemberships::JOIN)).await else { return Ok(bos) };
    let Ok(pl) = oda.power_levels().await else { return Ok(bos) };
    let yonetir = |id: &UserId| pl.user_can_send_state(id, StateEventType::RoomPowerLevels);
    let ben = oda.own_user_id();
    let mut baskalari = uyeler.iter().filter(|u| u.user_id() != ben).peekable();
    Ok(AyrilmaBilgisi {
        son_kisi: baskalari.peek().is_none(),
        tek_yonetici: yonetir(ben) && baskalari.peek().is_some() && !baskalari.any(|u| yonetir(u.user_id())),
        davetle,
    })
}

/// Leave the room. Being out already (left on another device) is what was asked for, not an error.
/// Odadan ayrıl. Zaten dışarıda olmak (başka cihazda ayrılmış) istenen şeydir, hata değil.
#[tauri::command]
pub async fn oda_ayril(durum: State<'_, AppState>, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    match client.get_room(&RoomId::parse(&oda_id)?) {
        Some(oda) if oda.state() != RoomState::Left => Ok(oda.leave().await?),
        _ => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::silinecek;

    #[test]
    fn silinecekler() {
        let mesaj = json!({ "type": "m.room.message", "content": { "body": "x" } });
        let yanit = json!({ "type": "m.room.message", "content": { "body": "x", "m.relates_to": { "m.in_reply_to": { "event_id": "$a" } } } });
        let duzenleme = json!({ "type": "m.room.message", "content": { "m.relates_to": { "rel_type": "m.replace", "event_id": "$a" } } });
        let tepki = json!({ "type": "m.reaction", "content": { "m.relates_to": { "rel_type": "m.annotation", "event_id": "$a", "key": "x" } } });
        let katildi = json!({ "type": "m.room.member", "state_key": "@a:b", "content": { "membership": "join" } });
        let silinmis = json!({ "type": "m.room.message", "content": {}, "unsigned": { "redacted_because": {} } });
        let silme = json!({ "type": "m.room.redaction", "redacts": "$a", "content": {} });
        assert_eq!([mesaj, yanit].iter().map(silinecek).collect::<Vec<_>>(), [Some(true); 2]);
        assert_eq!([duzenleme, tepki].iter().map(silinecek).collect::<Vec<_>>(), [Some(false); 2]);
        assert_eq!([katildi, silinmis, silme].iter().map(silinecek).collect::<Vec<_>>(), [None; 3]);
    }
}
