//! Room list: maps `matrix_sdk::Room` → `OdaOzeti` and builds the sorted list.
//! Oda listesi: `matrix_sdk::Room` → `OdaOzeti` dönüşümü ve sıralı liste.

use std::time::{SystemTime, UNIX_EPOCH};

use matrix_sdk::{latest_events::LatestEventValue, ruma::MilliSecondsSinceUnixEpoch, Client, Room, RoomMemberships, RoomState};

use crate::{dil::sec, tipler::OdaOzeti};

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

/// Preview text + origin timestamp for a meaningful raw event; returns `None` for non-message events.
/// Anlamlı bir ham olay için önizleme metni + sunucu zamanı; mesaj dışı olaylarda `None` döner.
fn ham_anlamli<T>(ham: &matrix_sdk::ruma::serde::Raw<T>) -> Option<(String, u64)> {
    let metin = ham_onizleme(ham)?;
    let zaman: u64 = ham.get_field::<MilliSecondsSinceUnixEpoch>("origin_server_ts").ok().flatten()?.0.into();
    Some((metin, zaman))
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

/// Preview + timestamp from `room.latest_event()` ONLY when it is a meaningful message (including our own outgoing echoes).
/// Non-message events return `None` so their timestamps never push the room to the top.
/// `room.latest_event()` içinden YALNIZCA anlamlı bir mesajsa (kendi giden yankılarımız dahil) önizleme + zaman çıkarır.
/// Mesaj dışı olaylar `None` döner; böylece zaman damgaları odayı yukarı taşımaz.
fn son_olaydan(room: &Room) -> Option<(String, u64)> {
    let deger = room.latest_event();
    match &deger {
        LatestEventValue::Remote(olay) => ham_anlamli(olay.raw()),
        LatestEventValue::LocalIsSending(v)
        | LatestEventValue::LocalCannotBeSent(v)
        | LatestEventValue::LocalHasBeenSent { value: v, .. } => {
            let json = serde_json::to_value(&v.content).ok()?;
            let metin = yerel_onizleme(&json)?;
            let zaman = room.latest_event_timestamp().map(|t| u64::from(t.0)).unwrap_or_else(simdi_ms);
            Some((metin, zaman))
        }
        _ => None,
    }
}

/// Walks the room's in-memory event cache backwards for the newest meaningful message. Never hits the network.
/// Also heals stale `LatestEvents` (rooms beyond the listener cap, async lag, or classic sync).
/// Odanın bellek içi olay önbelleğinde en yeni anlamlı mesaj için sondan yürür. Ağa hiç çıkmaz.
/// Bayat `LatestEvents` durumlarını (dinleyici sınırı dışındaki odalar, gecikme, klasik eşitleme) da iyileştirir.
async fn onbellekten(room: &Room) -> Option<(String, u64)> {
    let (onbellek, _birak) = room.event_cache().await.ok()?;
    // Walks backwards and stops at the first meaningful message; nothing is cloned. · Sondan yürür, ilk anlamlı mesajda durur; hiçbir şey kopyalanmaz.
    let bul = onbellek.rfind_map_event_in_memory_by(|o| ham_anlamli(o.raw()));
    bul.await.ok()?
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
        && a.okunmamis == b.okunmamis
        && a.bahsedilme == b.bahsedilme
        && a.sifreli == b.sifreli
        && a.dm == b.dm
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
    // Run `is_direct` and the optional event-cache walk concurrently instead of waiting on two sequential store reads.
    // İki sıralı depo okuması beklemek yerine `is_direct` ile isteğe bağlı olay önbelleği yürüyüşünü eşzamanlı çalıştır.
    let (dm, onbellek_sonuc) = tokio::join!(
        async { room.is_direct().await.unwrap_or(false) },
        async {
            if onbellek_gerekli {
                onbellekten(room).await
            } else {
                None
            }
        }
    );
    let (son_mesaj, son_zaman) = if davet {
        (None, room.latest_event_timestamp().map(|t| u64::from(t.0)))
    } else if alan {
        (None, None)
    } else {
        match (son_aday, onbellek_sonuc) {
            (Some((m1, t1)), Some((m2, t2))) => {
                if t2 >= t1 {
                    (Some(m2), Some(t2))
                } else {
                    (Some(m1), Some(t1))
                }
            }
            (Some((m, t)), None) => (Some(m), Some(t)),
            (None, Some((m, t))) => (Some(m), Some(t)),
            (None, None) => (None, None),
        }
    };
    let bahsedilme = room.num_unread_mentions();
    let mut okunmamis = room.num_unread_notifications().max(bahsedilme);
    if okunmamis == 0 {
        okunmamis = room.num_unread_messages();
    }
    if okunmamis == 0 && room.is_marked_unread() {
        okunmamis = 1;
    }
    OdaOzeti {
        id: room.room_id().to_string(),
        takma_ad: room.canonical_alias().map(|a| a.to_string()),
        avatar_mxc: avatar_mxc(room, dm).await,
        avatar_harf: bas_harf(&ad),
        ad,
        son_mesaj,
        son_zaman,
        okunmamis,
        bahsedilme,
        sifreli: room.encryption_state().is_encrypted(),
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
