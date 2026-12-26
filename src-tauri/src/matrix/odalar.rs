//! Room list: maps `matrix_sdk::Room` → `OdaOzeti` and builds the sorted list.
//! Oda listesi: `matrix_sdk::Room` → `OdaOzeti` dönüşümü ve sıralı liste.

use std::time::{SystemTime, UNIX_EPOCH};

use matrix_sdk::{
    latest_events::LatestEventValue,
    ruma::{MilliSecondsSinceUnixEpoch, UserId},
    Client, Room, RoomMemberships, RoomState,
};

use crate::{
    dil::sec,
    matrix::bildirim_modu,
    tipler::{GonderimDurumu, OdaOzeti},
};

/// First letter/digit of the name, uppercase; "#" if there is none.
/// Adın ilk harfi/rakamı, büyük; yoksa "#".
pub fn bas_harf(ad: &str) -> String {
    ad.chars()
        .find(|c| c.is_alphanumeric())
        .map(|c| c.to_uppercase().collect())
        .unwrap_or_else(|| "#".to_owned())
}

/// Best available name without hitting the network: cached display name → id.
/// Ağa çıkmadan bulunabilen en iyi ad: önbellekteki görünen ad → kimlik.
pub fn oda_adi(room: &Room) -> String {
    room.cached_display_name().map(|a| a.to_string()).filter(|a| !a.trim().is_empty()).unwrap_or_else(|| room.room_id().to_string())
}

fn simdi_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis() as u64).unwrap_or(0)
}

/// Extracts the poll question from MSC3381 / stable poll-start content (`None` if redacted/empty).
/// MSC3381 / kararlı anket başlatma içeriğinden soruyu çıkarır (silinmiş/boşsa `None`).
fn anket_sorusu(icerik: &serde_json::Value) -> Option<String> {
    let soru = icerik
        .pointer("/org.matrix.msc3381.poll.start/question/org.matrix.msc1767.text")
        .or_else(|| icerik.pointer("/org.matrix.msc3381.poll.start/question/body"))
        .or_else(|| icerik.pointer("/m.poll/question/m.text"))
        .or_else(|| icerik.pointer("/org.matrix.msc1767.text"))
        .or_else(|| icerik.pointer("/m.text"))
        .and_then(|v| v.as_str())
        .and_then(|s| s.lines().next())
        .map(str::trim)
        .filter(|s| !s.is_empty());
    if let Some(s) = soru {
        return Some(format!("{}: {s}", sec("Anket", "Poll")));
    }
    icerik.as_object().is_some_and(|m| !m.is_empty()).then(|| sec("Anket", "Poll").to_owned())
}

/// Preview text for a meaningful chat message event (`None` = edit, reaction, state, redacted, or other non-message event).
/// Anlamlı bir sohbet mesajı olayı için önizleme metni (`None` = düzenleme, tepki, durum, silinmiş ya da diğer mesaj dışı olay).
fn icerik_onizleme(tur: &str, icerik: &serde_json::Value) -> Option<String> {
    // Redacted events keep an empty `{}` content object; never treat them as active messages.
    // Silinmiş olayların içeriği boş `{}` nesnesidir; bunları asla etkin mesaj sayma.
    if !icerik.as_object().is_some_and(|m| !m.is_empty()) {
        return None;
    }
    // Edits (`m.replace`) do not create a new message and must not bump the chat in the list.
    // Düzenlemeler (`m.replace`) yeni mesaj oluşturmaz ve sohbeti listede yukarı taşımamalıdır.
    if icerik.pointer("/m.relates_to/rel_type").and_then(|r| r.as_str()) == Some("m.replace") {
        return None;
    }
    match tur {
        "m.room.message" => match icerik.get("msgtype").and_then(|m| m.as_str()) {
            Some("m.image") => Some(sec("Fotoğraf", "Photo").to_owned()),
            Some("m.video") => Some("Video".to_owned()),
            Some("m.audio") => Some(sec("Ses", "Audio").to_owned()),
            Some("m.file") => Some(sec("Dosya", "File").to_owned()),
            Some("m.location") => Some(sec("Konum", "Location").to_owned()),
            Some(_) => icerik.get("body").and_then(|b| b.as_str()).map(|b| b.lines().next().unwrap_or("").to_owned()),
            None => None,
        },
        "m.room.encrypted" => Some(sec("Şifreli mesaj", "Encrypted message").to_owned()),
        "m.sticker" => Some(sec("Çıkartma", "Sticker").to_owned()),
        "org.matrix.msc3381.poll.start" | "m.poll.start" => anket_sorusu(icerik),
        "m.call.invite" => Some(sec("Sesli arama", "Voice call").to_owned()),
        "m.rtc.notification" | "org.matrix.msc4075.rtc.notification" => Some(sec("Arama", "Call").to_owned()),
        _ => None,
    }
}

/// The preview text of one raw event (`None` = not a meaningful chat message).
/// Tek bir ham olayın önizleme metni (`None` = anlamlı bir sohbet mesajı değil).
pub(crate) fn ham_onizleme<T>(ham: &matrix_sdk::ruma::serde::Raw<T>) -> Option<String> {
    // State events (membership, name, topic, power levels...) always carry `state_key` and never affect chat ordering.
    // Durum olayları (üyelik, ad, konu, yetkiler...) her zaman `state_key` taşır ve sohbet sırasını asla değiştirmez.
    if ham.get_field::<serde_json::Value>("state_key").ok().flatten().is_some() {
        return None;
    }
    let tur = ham.get_field::<String>("type").ok().flatten()?;
    let icerik = ham.get_field::<serde_json::Value>("content").ok().flatten()?;
    icerik_onizleme(&tur, &icerik)
}

/// What a list row shows of the newest message. · Liste satırının en yeni mesajdan gösterdiği.
struct SonIleti {
    metin: String,
    zaman: u64,
    /// User id; None = me · Kullanıcı kimliği; None = ben
    gonderen: Option<String>,
    durum: Option<GonderimDurumu>,
}

/// The row data of a meaningful raw event; `None` for non-message events. · Anlamlı bir ham olayın satır verisi; mesaj dışı olaylarda `None`.
fn ham_anlamli<T>(ham: &matrix_sdk::ruma::serde::Raw<T>, ben: &UserId) -> Option<SonIleti> {
    let metin = ham_onizleme(ham)?;
    let zaman: u64 = ham.get_field::<MilliSecondsSinceUnixEpoch>("origin_server_ts").ok().flatten()?.0.into();
    let gonderen = ham.get_field::<String>("sender").ok().flatten().filter(|g| g != ben.as_str());
    Some(SonIleti { metin, zaman, gonderen, durum: None })
}

/// Preview text for an outgoing local echo (`send_queue`); skips edits/reactions so only real messages bump the room.
/// Giden yerel yankı (`send_queue`) için önizleme metni; yalnızca gerçek mesajlar odayı yukarı taşısın diye düzenleme/tepkileri atlar.
fn yerel_onizleme(json: &serde_json::Value) -> Option<String> {
    if let (Some(tur), Some(icerik)) = (json.get("type").and_then(|t| t.as_str()), json.get("content")) {
        return icerik_onizleme(tur, icerik);
    }
    if json.pointer("/m.relates_to/rel_type").and_then(|r| r.as_str()) == Some("m.replace") {
        return None;
    }
    if json.get("msgtype").and_then(|m| m.as_str()).is_some() {
        return icerik_onizleme("m.room.message", json);
    }
    if json.get("org.matrix.msc3381.poll.start").is_some() || json.get("m.poll").is_some() {
        return anket_sorusu(json);
    }
    json.get("body").and_then(|b| b.as_str()).map(|b| b.lines().next().unwrap_or("").to_owned())
}

/// Row data from `room.latest_event()` ONLY when it is a meaningful message (including our own outgoing echoes).
/// Non-message events return `None` so their timestamps never push the room to the top.
/// `room.latest_event()` içinden YALNIZCA anlamlı bir mesajsa (kendi giden yankılarımız dahil) satır verisi çıkarır.
/// Mesaj dışı olaylar `None` döner; böylece zaman damgaları odayı yukarı taşımaz.
fn son_olaydan(room: &Room) -> Option<SonIleti> {
    let deger = room.latest_event();
    match &deger {
        LatestEventValue::Remote(olay) => ham_anlamli(olay.raw(), room.own_user_id()),
        LatestEventValue::LocalIsSending(v)
        | LatestEventValue::LocalCannotBeSent(v)
        | LatestEventValue::LocalHasBeenSent { value: v, .. } => {
            let json = serde_json::to_value(&v.content).ok()?;
            let metin = yerel_onizleme(&json)?;
            let zaman = room.latest_event_timestamp().map(|t| u64::from(t.0)).unwrap_or_else(simdi_ms);
            let durum = match &deger {
                LatestEventValue::LocalIsSending(_) => Some(GonderimDurumu::Gonderiliyor),
                LatestEventValue::LocalCannotBeSent(_) => Some(GonderimDurumu::Hata),
                _ => None,
            };
            Some(SonIleti { metin, zaman, gonderen: None, durum })
        }
        _ => None,
    }
}

/// Walks the room's in-memory event cache backwards for the newest meaningful message. Never hits the network.
/// Also heals stale `LatestEvents` (rooms beyond the listener cap, async lag, or classic sync).
/// Odanın bellek içi olay önbelleğinde en yeni anlamlı mesaj için sondan yürür. Ağa hiç çıkmaz.
/// Bayat `LatestEvents` durumlarını (dinleyici sınırı dışındaki odalar, gecikme, klasik eşitleme) da iyileştirir.
async fn onbellekten(room: &Room) -> Option<SonIleti> {
    let (onbellek, _birak) = super::oda_onbellegi(room).await.ok()?;
    // Walks backwards and stops at the first meaningful message; nothing is cloned. · Sondan yürür, ilk anlamlı mesajda durur; hiçbir şey kopyalanmaz.
    let bul = onbellek.rfind_map_event_in_memory_by(|o| ham_anlamli(o.raw(), room.own_user_id()));
    bul.await.ok()?
}

/// Name of a member from the local profile: one small read, where a whole `RoomMember` takes half a dozen per row.
/// Üyenin adı, yerel profilden: tek küçük okuma; bütün bir `RoomMember` satır başına yarım düzine okuma ister.
async fn uye_adi(room: &Room, kullanici: &str) -> Option<String> {
    let id = UserId::parse(kullanici).ok()?;
    let profil = room.client().state_store().get_profile(room.room_id(), &id).await.ok().flatten();
    let ad = profil.and_then(|p| p.content.displayname).filter(|a| !a.trim().is_empty());
    Some(ad.unwrap_or_else(|| id.localpart().to_owned()))
}

/// Room avatar `mxc://`; in a DM without its own avatar, the other person's avatar.
/// Oda avatarı (`mxc://`); kendi avatarı olmayan DM'de karşıdaki kişinin avatarı.
pub async fn avatar_mxc(room: &Room, dm: bool) -> Option<String> {
    if let Some(a) = room.avatar_url() {
        return Some(a.to_string());
    }
    if dm {
        return room.heroes().await.into_iter().find_map(|h| h.avatar_url).map(|a| a.to_string());
    }
    None
}

/// In a room with exactly 2 joined members: the other member's user id (the person a call would ring).
/// Tam 2 üyeli odada: öbür üyenin kimliği (arama çaldıracağı kişi).
pub async fn karsi_kullanici(room: &Room) -> Option<String> {
    if room.joined_members_count() != 2 {
        return None;
    }
    let ben = room.own_user_id();
    let uyeler = room.members_no_sync(RoomMemberships::JOIN).await.ok()?;
    uyeler.into_iter().map(|m| m.user_id().to_owned()).find(|u| u != ben).map(|u| u.to_string())
}

/// A direct chat: marked as one, or two people in a room nobody named (not every client marks it). A named group that has only two people so
/// far stays a group; taking it for a chat took away its invite button, its members and its settings.
/// İkili sohbet: öyle işaretlenmiş ya da kimsenin ad vermediği odada iki kişi (her istemci işaretlemez). Şimdilik iki kişisi olan adlı grup,
/// grup kalır; sohbet sanılınca davet düğmesi, üyeleri ve ayarları kayboluyordu.
pub async fn dm_mi(room: &Room) -> bool {
    room.is_direct().await.unwrap_or(false)
        || (room.state() == RoomState::Joined
            && !room.is_space()
            && room.name().is_none()
            && room.canonical_alias().is_none()
            && room.joined_members_count() == 2)
}

/// The other person of a direct chat, also before they accepted and after they left.
/// İkili sohbetteki öbür kişi; daveti kabul etmeden önce ve ayrıldıktan sonra da.
pub async fn dm_kisisi(room: &Room) -> Option<String> {
    let hedef = room.direct_targets().iter().find_map(|k| k.as_user_id()).map(|k| k.to_string());
    match hedef {
        Some(k) => Some(k),
        None => karsi_kullanici(room).await,
    }
}

/// Field-by-field comparison so the sync publisher emits only rooms that actually changed.
/// Eşitleme yayıncısının yalnızca gerçekten değişen odaları yollaması için alan bazlı karşılaştırma.
pub(crate) fn ayni_ozet(a: &OdaOzeti, b: &OdaOzeti) -> bool {
    a.id == b.id
        && a.takma_ad == b.takma_ad
        && a.ad == b.ad
        && a.avatar_harf == b.avatar_harf
        && a.avatar_mxc == b.avatar_mxc
        && a.son_mesaj == b.son_mesaj
        && a.son_zaman == b.son_zaman
        && a.son_benden == b.son_benden
        && a.son_gonderen == b.son_gonderen
        && a.son_durum == b.son_durum
        && a.sessiz == b.sessiz
        && a.okunmamis == b.okunmamis
        && a.isaretli == b.isaretli
        && a.bahsedilme == b.bahsedilme
        && a.sifreli == b.sifreli
        && a.dm == b.dm
        && a.dm_kisi == b.dm_kisi
        && a.davet == b.davet
        && a.alan == b.alan
        && a.sabit == b.sabit
}

/// Canonical newest-first order matching the UI's default "son" sort: invites always stay on top,
/// joined rooms without a message timestamp sink to the bottom (0, never `u64::MAX`), deterministic id tie-break.
/// Arayüzün varsayılan "son" sıralamasıyla birebir kurallı en yeni önce sırası: davetler her zaman en üstte,
/// mesaj zamanı olmayan katılınmış odalar en altta (0, asla `u64::MAX`), kararlı kimlik eşitlik bozucu.
pub(crate) fn sirala(sonuc: &mut [OdaOzeti]) {
    sonuc.sort_by(|a, b| {
        b.davet
            .cmp(&a.davet)
            .then_with(|| b.son_zaman.unwrap_or(0).cmp(&a.son_zaman.unwrap_or(0)))
            .then_with(|| a.id.cmp(&b.id))
    });
}

/// Top non-space rooms whose event cache is inspected right away on startup so the first screen shows accurate previews and order.
/// İlk ekranın doğru önizleme ve sırayı hemen göstermesi için açılışta olay önbelleğine doğrudan bakılan en üstteki alan dışı oda sayısı.
const ILK_ONBELLEK_ODA: usize = 40;

pub(crate) async fn ozetle_ic(room: &Room, onbellek_bak: bool) -> OdaOzeti {
    let ad = oda_adi(room);
    let davet = room.state() == RoomState::Invited;
    let alan = room.is_space();
    let son_aday = if davet || alan { None } else { son_olaydan(room) };
    // Always consult the in-memory event cache when `onbellek_bak` is set (not only when `latest_event` is empty),
    // because `LatestEvents` can lag behind sync or omit rooms beyond its listener cap while `event_cache` already holds the new message.
    // `onbellek_bak` açıkken yalnızca `latest_event` boşsa değil her zaman bellek içi olay önbelleğine bak: `LatestEvents`
    // eşitlemenin gerisinde kalabilir ya da dinleyici sınırı dışındaki odaları atlayabilirken `event_cache` yeni mesajı zaten tutar.
    let onbellek_gerekli = onbellek_bak && !davet && !alan;
    // Run `dm_mi` and the optional event-cache walk concurrently instead of waiting on two sequential store reads.
    // İki sıralı depo okuması beklemek yerine `dm_mi` ile isteğe bağlı olay önbelleği yürüyüşünü eşzamanlı çalıştır.
    let (dm, onbellek_sonuc) = tokio::join!(
        dm_mi(room),
        async {
            if onbellek_gerekli {
                onbellekten(room).await
            } else {
                None
            }
        }
    );
    // The newer of the two; both are None for an invite and a space. · İkisinden yenisi; davette ve alanda ikisi de None.
    let son = match (son_aday, onbellek_sonuc) {
        (Some(a), Some(b)) => Some(if b.zaman >= a.zaman { b } else { a }),
        (a, b) => a.or(b),
    };
    let son_zaman = if davet { room.latest_event_timestamp().map(|t| u64::from(t.0)) } else { son.as_ref().map(|s| s.zaman) };
    let son_gonderen = match son.as_ref().and_then(|s| s.gonderen.as_deref()) {
        Some(g) if !dm => uye_adi(room, g).await,
        _ => None,
    };
    let son_benden = son.as_ref().is_some_and(|s| s.gonderen.is_none());
    let son_durum = son.as_ref().and_then(|s| s.durum);
    let bahsedilme = room.num_unread_mentions();
    let mut okunmamis = room.num_unread_notifications().max(bahsedilme);
    if okunmamis == 0 {
        okunmamis = room.num_unread_messages();
    }
    let isaretli = okunmamis == 0 && room.is_marked_unread();
    if isaretli {
        okunmamis = 1;
    }
    OdaOzeti {
        id: room.room_id().to_string(),
        takma_ad: room.canonical_alias().map(|a| a.to_string()),
        avatar_mxc: avatar_mxc(room, dm).await,
        avatar_harf: bas_harf(&ad),
        ad,
        son_mesaj: son.map(|s| s.metin),
        son_zaman,
        son_benden,
        son_gonderen,
        son_durum,
        sessiz: bildirim_modu::sessiz_mi(room),
        okunmamis,
        isaretli,
        bahsedilme,
        sifreli: room.encryption_state().is_encrypted(),
        dm_kisi: if dm { dm_kisisi(room).await } else { None },
        dm,
        davet,
        alan,
        sabit: room.is_favourite(),
    }
}

pub async fn ozetle(room: &Room) -> OdaOzeti {
    ozetle_ic(room, true).await
}

/// All joined + invited rooms, newest meaningful message first (invites always on top).
/// Katıldığımız + davetli bütün odalar, en yeni anlamlı mesaj önce (davetler her zaman en üstte).
pub async fn liste(client: &Client) -> Vec<OdaOzeti> {
    use futures_util::StreamExt;
    #[cfg(debug_assertions)]
    let bas = std::time::Instant::now();
    // Pre-sort cheaply in memory (invites, pinned chats, newest activity, spaces last) so visible top rooms get
    // event-cache cross-checks immediately while deeper rooms avoid blocking startup on SQLite cache scans.
    // Missing timestamps use 0 (never u64::MAX) so empty rooms never steal the top cache slots from active chats.
    // Bellekte ucuzca ön sırala (davetler, sabitli sohbetler, en yeni etkinlik, alanlar en sonda) ki görünür üst odalar
    // olay önbelleği denetimini hemen alsın, alttaki odalar açılışı SQLite taramasına bekletmesin.
    // Eksik zaman damgaları 0 alır (asla u64::MAX değil); böylece boş odalar etkin sohbetlerin önbellek sırasını çalmaz.
    let mut odalar: Vec<Room> = client.rooms().into_iter().filter(|r| matches!(r.state(), RoomState::Joined | RoomState::Invited)).collect();
    odalar.sort_by_key(|r| {
        let ts = r.latest_event_timestamp().map(|t| u64::from(t.0)).unwrap_or(0);
        (r.state() != RoomState::Invited, r.is_space(), !r.is_favourite(), std::cmp::Reverse(ts))
    });
    let mut sonuc: Vec<OdaOzeti> = futures_util::stream::iter(odalar.into_iter().enumerate())
        .map(|(i, r)| async move { ozetle_ic(&r, i < ILK_ONBELLEK_ODA).await })
        .buffer_unordered(8)
        .collect()
        .await;
    sirala(&mut sonuc);
    #[cfg(debug_assertions)]
    tracing::debug!("hız: oda listesi ({} oda) {} ms'de kuruldu", sonuc.len(), bas.elapsed().as_millis());
    sonuc
}
