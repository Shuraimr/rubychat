//! The rules of a room, in one place: who may enter, what members may do, and through which servers others reach it. Creating rooms
//! (`olusturma.rs`), their settings (`alan_yonetimi.rs`) and the previews (`alanlar.rs`, `kesif.rs`) all use the same words from here.
//! Odanın kuralları, tek yerde: kim girebilir, üyeler ne yapabilir, başkaları ona hangi sunuculardan ulaşır. Oda oluşturma
//! (`olusturma.rs`), ayarları (`alan_yonetimi.rs`) ve önizlemeler (`alanlar.rs`, `kesif.rs`) aynı sözleri buradan kullanır.

use std::{future::Future, time::Duration};

use matrix_sdk::{
    ruma::{
        events::room::{history_visibility::HistoryVisibility, member::MembershipState},
        room::{AllowRule, JoinRule, JoinRuleSummary, Restricted},
        OwnedRoomId, OwnedServerName, RoomId, UserId,
    },
    Client, Room, RoomState,
};
use serde_json::json;

use crate::{
    dil::sec,
    hata::{Hata, Sonuc},
};

/// The state event of group calls: whoever may not send it cannot join a call. Servers start it at 50, that is moderators only.
/// Grup aramalarının durum olayı: gönderemeyen kişi aramaya katılamaz. Sunucular onu 50'den, yani yalnızca moderatörlerden başlatır.
pub(crate) const ARAMA_UYELIGI: &str = "org.matrix.msc3401.call.member";

/// Power levels a new room starts with. The server swaps its own `events` table for ours as a whole, so its usual entries are repeated here.
/// Yeni odanın başlangıç yetkileri. Sunucu kendi `events` tablosunu bütünüyle bizimkiyle değiştirir; olağan girdileri burada yinelenir.
pub(crate) fn ilk_yetkiler(alan: bool, katilim: &str, duyuru: bool) -> serde_json::Value {
    let mut olaylar = json!({
        "m.room.name": 50,
        "m.room.avatar": 50,
        "m.room.topic": 50,
        "m.room.canonical_alias": 50,
        "m.room.history_visibility": 100,
        "m.room.power_levels": 100,
        "m.room.tombstone": 100,
        "m.room.server_acl": 100,
        "m.room.encryption": 100,
    });
    if alan {
        // Nobody writes into a space, so messages hidden in it could only be spam. · Alana kimse yazmaz; içine gizlenen mesaj ancak istenmeyen olur.
        return json!({ "events": olaylar, "events_default": 100, "invite": if katilim == "acik" { 0 } else { 50 } });
    }
    olaylar[ARAMA_UYELIGI] = json!(0);
    olaylar["m.call.member"] = json!(0);
    if duyuru {
        // Only moderators write here, but everyone may react (and take it back). · Burada yalnızca moderatörler yazar ama herkes tepki verebilir (ve geri alabilir).
        olaylar["m.reaction"] = json!(0);
        olaylar["m.room.redaction"] = json!(0);
    }
    let mut yetkiler = json!({ "events": olaylar });
    if duyuru {
        yetkiler["events_default"] = json!(50);
    }
    if katilim == "istek" {
        // Letting somebody in is an invitation: asking would mean little if any member could answer. · İçeri almak bir davettir: her üye yanıtlayabilseydi istemenin anlamı kalmazdı.
        yetkiler["invite"] = json!(50);
    }
    yetkiler
}

/// "acik" anyone, "istek" after asking, "alan" members of `alan_id` (`istek_de`: the others may ask), "davet" only invited people.
/// "acik" herkes, "istek" isteyince, "alan" `alan_id` üyeleri (`istek_de`: öbürleri isteyebilir), "davet" yalnızca davet edilenler.
pub(crate) fn katilma_kurali(katilim: &str, alan_id: Option<&RoomId>, istek_de: bool) -> Sonuc<JoinRule> {
    Ok(match katilim {
        "acik" => JoinRule::Public,
        "davet" => JoinRule::Invite,
        "istek" => JoinRule::Knock,
        "alan" => {
            let alan = alan_id.ok_or_else(|| Hata::Diger(sec("hangi alanın üyeleri olduğu belli değil", "the space is missing").into()))?;
            let izinli = Restricted::new(vec![AllowRule::room_membership(alan.to_owned())]);
            if istek_de {
                JoinRule::KnockRestricted(izinli)
            } else {
                JoinRule::Restricted(izinli)
            }
        }
        _ => return Err(Hata::Diger(sec("bilinmeyen katılma kuralı", "unknown join rule").into())),
    })
}

/// The same words back: the rule, the space it names, and whether outsiders may ask. · Aynı sözlerle geri: kural, andığı alan ve dışarıdakilerin isteyip isteyemeyeceği.
pub(crate) fn kural_adi(kural: Option<&JoinRule>) -> (&'static str, Option<String>, bool) {
    let alan = |r: &Restricted| {
        r.allow.iter().find_map(|a| match a {
            AllowRule::RoomMembership(m) => Some(m.room_id.to_string()),
            _ => None,
        })
    };
    match kural {
        Some(JoinRule::Public) => ("acik", None, false),
        Some(JoinRule::Invite | JoinRule::Private) | None => ("davet", None, false),
        Some(JoinRule::Knock) => ("istek", None, false),
        Some(JoinRule::Restricted(r)) => ("alan", alan(r), false),
        Some(JoinRule::KnockRestricted(r)) => ("alan", alan(r), true),
        Some(_) => ("diger", None, false),
    }
}

/// How somebody outside gets in: "acik" walks in, "kapi" asks first, "davet" needs an invitation. A room for a space's members is open to me
/// when I am in that space.
/// Dışarıdaki biri nasıl girer: "acik" doğrudan girer, "kapi" önce ister, "davet" davet bekler. Bir alanın üyelerine açık oda, o alandaysam bana açıktır.
pub(crate) fn giris_yolu(kural: Option<&JoinRuleSummary>, icindeyim: impl Fn(&RoomId) -> bool) -> &'static str {
    let girer = |izinli: &[OwnedRoomId]| izinli.iter().any(|o| icindeyim(o));
    match kural {
        Some(JoinRuleSummary::Knock) => "kapi",
        Some(JoinRuleSummary::KnockRestricted(r)) => {
            if girer(&r.allowed_room_ids) {
                "acik"
            } else {
                "kapi"
            }
        }
        // Some servers do not say whose members: then trying is the only way to know. · Bazı sunucular kimin üyeleri olduğunu söylemez: o zaman denemekten başka yol yok.
        Some(JoinRuleSummary::Restricted(r)) if !r.allowed_room_ids.is_empty() && !girer(&r.allowed_room_ids) => "davet",
        Some(JoinRuleSummary::Invite | JoinRuleSummary::Private) => "davet",
        _ => "acik",
    }
}

/// Am I in this room? · Bu odada mıyım?
pub(crate) fn uyesiyim(client: &Client, oda: &RoomId) -> bool {
    client.get_room(oda).is_some_and(|o| o.state() == RoomState::Joined)
}

/// How I stand with a room I am not in: "davet" I was invited, "istek" I asked to join, "yasak" I am banned.
/// İçinde olmadığım odayla aram: "davet" davet edildim, "istek" katılmak istedim, "yasak" yasaklandım.
pub(crate) fn bekleyen_durum(client: &Client, oda: &RoomId) -> Option<&'static str> {
    match client.get_room(oda)?.state() {
        RoomState::Invited => Some("davet"),
        RoomState::Knocked => Some("istek"),
        RoomState::Banned => Some("yasak"),
        _ => None,
    }
}

/// Who may read what was written before they came · Gelmeden önce yazılanı kim okuyabilir
pub(crate) fn gecmis_adi(g: &HistoryVisibility) -> &'static str {
    match g {
        HistoryVisibility::WorldReadable => "herkes",
        HistoryVisibility::Shared => "uyeler",
        HistoryVisibility::Invited => "davet",
        HistoryVisibility::Joined => "katilim",
        _ => "diger",
    }
}

pub(crate) fn gecmis_coz(ad: &str) -> Sonuc<HistoryVisibility> {
    Ok(match ad {
        "herkes" => HistoryVisibility::WorldReadable,
        "uyeler" => HistoryVisibility::Shared,
        "davet" => HistoryVisibility::Invited,
        "katilim" => HistoryVisibility::Joined,
        _ => return Err(Hata::Diger(sec("bilinmeyen geçmiş ayarı", "unknown history setting").into())),
    })
}

/// Servers through which others can reach this room. Its id alone need not name one, so links and space entries carry these.
/// Başkalarının bu odaya ulaşabileceği sunucular. Kimliği tek başına bir sunucu söylemeyebilir; bağlantılar ve alan girdileri bunları taşır.
pub(crate) async fn yol(client: &Client, oda: &Room) -> Vec<OwnedServerName> {
    let mut sunucular = oda.route().await.unwrap_or_default();
    // Mine always works: I am in the room. · Benimki hep çalışır: odadayım.
    if let Some(benim) = client.user_id().map(|u| u.server_name().to_owned()) {
        if !sunucular.contains(&benim) {
            sunucular.push(benim);
        }
    }
    sunucular
}

// ---- The server said yes; when does it show here? · Sunucu kabul etti; burada ne zaman görünür? ----

/// A change the server accepted reaches our own copy only with the next sync, and the UI reads that copy right after. Gives it up to two
/// seconds; `false` = it did not come.
/// Sunucunun kabul ettiği değişiklik buradaki kopyaya ancak sonraki eşitlemeyle gelir, arayüz ise hemen ardından o kopyayı okur. En çok iki
/// saniye bekler; `false` = gelmedi.
pub(crate) async fn yansisin<F, Fut>(oldu: F) -> bool
where
    F: Fn() -> Fut,
    Fut: Future<Output = bool>,
{
    for _ in 0..20 {
        if oldu().await {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    false
}

/// Waits until this person's membership is one of `beklenen`. If the sync does not say so, the next reader asks the server for the whole list.
/// Bu kişinin üyeliği `beklenen`lerden biri olana dek bekler. Eşitleme söylemezse sonraki okuyan bütün listeyi sunucudan ister.
pub(crate) async fn uyelik_yansisin(oda: &Room, kim: &UserId, beklenen: &[MembershipState]) {
    let geldi = yansisin(|| async move {
        match oda.get_member_no_sync(kim).await {
            Ok(Some(u)) => beklenen.contains(u.membership()),
            _ => beklenen.contains(&MembershipState::Leave),
        }
    })
    .await;
    if !geldi {
        oda.mark_members_missing();
    }
}

/// A room just created or joined has neither name nor rights until the sync brings its state; opened at once it would show its id and
/// refuse its own creator. The rights are the sign to wait for: a name is made up even for a room about which nothing has come yet.
/// Az önce kurulan ya da girilen odanın, eşitleme durumunu getirene dek ne adı ne yetkileri vardır; hemen açılsa kimliği görünür, kendi
/// kurucusunu geri çevirirdi. Beklenecek işaret yetkilerdir: ad, hakkında henüz hiçbir şey gelmemiş oda için bile uydurulur.
pub(crate) async fn durumu_gelsin(oda: &Room) {
    yansisin(|| async move { oda.power_levels().await.is_ok() }).await;
}

#[cfg(test)]
mod testler {
    use matrix_sdk::ruma::{room::RestrictedSummary, room_id};

    use super::*;

    #[test]
    fn uyeler_aramaya_katilabilir() {
        let y = ilk_yetkiler(false, "davet", false);
        assert_eq!(y["events"][ARAMA_UYELIGI], 0);
        assert_eq!(y["events"]["m.room.power_levels"], 100);
        assert!(y.get("events_default").is_none());
        assert!(y.get("invite").is_none());
        assert_eq!(ilk_yetkiler(false, "istek", false)["invite"], 50);
    }

    #[test]
    fn duyuru_odasinda_yalnizca_tepki_serbest() {
        let y = ilk_yetkiler(false, "acik", true);
        assert_eq!(y["events_default"], 50);
        assert_eq!(y["events"]["m.reaction"], 0);
    }

    #[test]
    fn kural_gidip_ayni_doner() {
        let alan = room_id!("!alan:ornek.org");
        for (ad, istek_de) in [("acik", false), ("istek", false), ("davet", false), ("alan", false), ("alan", true)] {
            let kural = katilma_kurali(ad, Some(alan), istek_de).unwrap();
            let (geri, hangi, isteyebilir) = kural_adi(Some(&kural));
            assert_eq!((geri, isteyebilir), (ad, istek_de));
            assert_eq!(hangi.is_some(), ad == "alan");
        }
        assert!(katilma_kurali("alan", None, false).is_err());
    }

    #[test]
    fn alan_uyesine_acik_oda() {
        let alan = room_id!("!alan:ornek.org");
        let kural = JoinRuleSummary::Restricted(RestrictedSummary::new(vec![alan.to_owned()]));
        assert_eq!(giris_yolu(Some(&kural), |o| o == alan), "acik");
        assert_eq!(giris_yolu(Some(&kural), |_| false), "davet");
        let kural = JoinRuleSummary::KnockRestricted(RestrictedSummary::new(vec![alan.to_owned()]));
        assert_eq!(giris_yolu(Some(&kural), |_| false), "kapi");
        assert_eq!(giris_yolu(Some(&JoinRuleSummary::Invite), |_| true), "davet");
        assert_eq!(giris_yolu(None, |_| false), "acik");
    }
}
