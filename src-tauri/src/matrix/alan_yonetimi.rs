//! Managing a space and room settings: add existing rooms to a space, mark one as suggested, take one out, and read/write the common
//! settings (name, topic, avatar, address, who can join, who reads the history, directory listing, what members may do). A space is just
//! a room, so the same settings commands serve rooms and spaces. New rooms are made in `olusturma.rs`.
//! Alan ve oda ayarlarının yönetimi: var olan odaları alana ekleme, birini öne çıkarma, alandan çıkarma ve ortak ayarları (ad, konu, avatar,
//! adres, kim katılabilir, geçmişi kim okur, dizinde listeleme, üyeler ne yapabilir) okuma/yazma. Alan da bir odadır; bu yüzden aynı ayar
//! komutları hem odalara hem alanlara hizmet eder. Yeni odalar `olusturma.rs`de kurulur.
//!
//! Spec: a space lists its children with `m.space.child` state events (state key = child room id, content `{via}`; empty
//! content = removed). The child may point back with `m.space.parent`. "Space members can join" is the `restricted` join rule
//! with an allow rule for the space's membership.
//! Belirtim: alan çocuklarını `m.space.child` durum olaylarıyla listeler (durum anahtarı = çocuk oda kimliği, içerik `{via}`;
//! boş içerik = kaldırıldı). Çocuk `m.space.parent` ile geri işaret edebilir. "Alan üyeleri katılabilir" = alanın üyeliğine izin
//! veren `restricted` katılma kuralı.

use futures_util::{stream, StreamExt};
use matrix_sdk::{
    ruma::{
        api::client::room::Visibility,
        events::{
            room::power_levels::RoomPowerLevelsEventContent,
            space::{child::SpaceChildEventContent, parent::SpaceParentEventContent},
            StateEventType, TimelineEventType,
        },
        room::{AllowRule, JoinRule, Restricted},
        Int, OwnedRoomAliasId, OwnedServerName, RoomId,
    },
    Client, Room, RoomState,
};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

use crate::{
    dil::sec,
    durum::AppState,
    hata::{dizin_hatasi, Hata, Sonuc},
    matrix::{
        oda_kurali::{durumu_gelsin, gecmis_adi, gecmis_coz, katilma_kurali, kural_adi, yansisin, yol, ARAMA_UYELIGI},
        odalar::bas_harf,
        olusturma::{adres_coz, yetkili_alan},
    },
};

/// What I may do in a space (drives whether the action row and long-press menu appear).
/// Bir alanda neler yapabileceğim (eylem satırının ve uzun bas menüsünün görünüp görünmeyeceğini belirler).
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AlanYetkim {
    /// Can add/remove/suggest children (send `m.space.child`) · Çocuk ekleyip çıkarabilir, öne çıkarabilir
    pub cocuk_yonetebilir: bool,
    /// Can change name/topic/avatar/join rule · Ad/konu/avatar/katılma kuralını değiştirebilir
    pub ayar_degistirebilir: bool,
    /// Can invite people · Kişi davet edebilir
    pub davet_edebilir: bool,
}

/// A joined room offered in "Add existing rooms" · "Var olan odayı ekle"de sunulan katılınmış oda
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct EklenebilirOda {
    pub id: String,
    pub ad: String,
    pub avatar_harf: String,
    pub avatar_mxc: Option<String>,
    pub uye_sayisi: u64,
    pub sifreli: bool,
    pub alan: bool,
    /// I can write `m.space.parent` in it (otherwise it is listed but disabled: adding someone else's room is impolite)
    /// İçine `m.space.parent` yazabilirim (yoksa listelenir ama seçilemez: başkasının odasını eklemek kaba olur)
    pub yetkili: bool,
    /// The space's members could not enter it as it is, and I may change that · Bu hâliyle alanın üyeleri giremez ve bunu değiştirebilirim
    pub kapali: bool,
}

/// Settings shown on the room/space settings screen · Oda/alan ayarları ekranında gösterilen ayarlar
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OdaAyarlari {
    pub ad: String,
    pub konu: String,
    pub avatar_mxc: Option<String>,
    pub adres: Option<String>,
    /// "acik" | "alan" | "davet" | "istek" | "diger"
    pub katilim: String,
    /// The space whose members may join (when katilim = "alan") · Üyeleri katılabilen alan (katilim = "alan" ise)
    pub katilim_alani: Option<String>,
    /// With "alan": people outside the space may ask · "alan" ile: alanın dışındakiler isteyebilir
    pub istek_de: bool,
    /// Who reads what was written before they came: "herkes" | "uyeler" | "davet" | "katilim" | "diger"
    /// Gelmeden önce yazılanı kim okur: "herkes" | "uyeler" | "davet" | "katilim" | "diger"
    pub gecmis: String,
    pub dizinde: bool,
    /// Only moderators can post (events_default > users_default) · Yalnızca yöneticiler yazabilir
    pub duyuru: bool,
    /// Every member may join calls · Her üye aramalara katılabilir
    pub aramalar: bool,
    /// Every member may invite · Her üye davet edebilir
    pub uye_davet: bool,
    pub sifreli: bool,
    pub alan: bool,
    /// What the room's version knows; older rooms lack some rules · Odanın sürümünün bildikleri; eski odalarda bazı kurallar yok
    pub istek_olur: bool,
    pub alan_olur: bool,
    pub istek_de_olur: bool,
    pub ad_degistirebilir: bool,
    pub konu_degistirebilir: bool,
    pub avatar_degistirebilir: bool,
    pub adres_degistirebilir: bool,
    pub katilim_degistirebilir: bool,
    pub gecmis_degistirebilir: bool,
    pub sifreleme_acabilir: bool,
    pub guc_degistirebilir: bool,
}

/// What the settings screen changed; a missing field stays as it is · Ayarlar ekranının değiştirdikleri; eksik alan olduğu gibi kalır
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct AyarDegisikligi {
    pub ad: Option<String>,
    pub konu: Option<String>,
    /// Empty = the room has no address any more · Boş = odanın artık adresi yok
    pub adres: Option<String>,
    pub katilim: Option<String>,
    pub katilim_alani: Option<String>,
    pub istek_de: bool,
    pub gecmis: Option<String>,
    pub dizinde: Option<bool>,
    pub duyuru: Option<bool>,
    pub aramalar: Option<bool>,
    pub uye_davet: Option<bool>,
    pub sifrele: bool,
}

pub(crate) fn oda_bul(client: &Client, oda_id: &str) -> Sonuc<Room> {
    let id = RoomId::parse(oda_id).map_err(|_| Hata::OdaBulunamadi)?;
    client.get_room(&id).ok_or(Hata::OdaBulunamadi)
}

pub(crate) fn mx(e: impl std::fmt::Display) -> Hata {
    Hata::Matrix(e.to_string())
}

pub(crate) async fn yazabilir(oda: &Room, tur: StateEventType) -> bool {
    match oda.power_levels().await {
        Ok(pl) => pl.user_can_send_state(oda.own_user_id(), tur),
        Err(_) => false,
    }
}

/// The join rule that lets this space's members in as well. `None`: they can enter already, or the room's version has no such rule.
/// Bu alanın üyelerini de içeri alan katılma kuralı. `None`: zaten girebiliyorlar ya da odanın sürümünde böyle bir kural yok.
fn uyelere_acan_kural(oda: &Room, alan: &RoomId) -> Option<JoinRule> {
    let surum = oda.clone_info().room_version_rules_or_default().authorization;
    let izin = AllowRule::room_membership(alan.to_owned());
    let ekle = |mut r: Restricted| {
        if r.allow.contains(&izin) {
            return None;
        }
        r.allow.push(izin.clone());
        Some(r)
    };
    match oda.join_rule() {
        Some(JoinRule::Public) => None,
        Some(JoinRule::Restricted(r)) => ekle(r).map(JoinRule::Restricted),
        Some(JoinRule::KnockRestricted(r)) => ekle(r).map(JoinRule::KnockRestricted),
        Some(JoinRule::Knock) if surum.knock_restricted_join_rule => ekle(Restricted::new(Vec::new())).map(JoinRule::KnockRestricted),
        _ if surum.restricted_join_rule => ekle(Restricted::new(Vec::new())).map(JoinRule::Restricted),
        _ => None,
    }
}

/// My permissions in a space · Bir alandaki yetkilerim
#[tauri::command]
pub async fn alan_yetkim(durum: State<'_, AppState>, alan_id: String) -> Sonuc<AlanYetkim> {
    let client = durum.client().await?;
    // Not joined (only previewed): no management at all · Katılmamış (yalnızca önizleme): yönetim yok
    let Ok(alan) = oda_bul(&client, &alan_id) else {
        return Ok(AlanYetkim { cocuk_yonetebilir: false, ayar_degistirebilir: false, davet_edebilir: false });
    };
    if alan.state() != RoomState::Joined {
        return Ok(AlanYetkim { cocuk_yonetebilir: false, ayar_degistirebilir: false, davet_edebilir: false });
    }
    // Asked right after the space is made or joined · Alan kurulur ya da girilir girilmez sorulur
    durumu_gelsin(&alan).await;
    let pl = alan.power_levels().await.map_err(mx)?;
    let ben = alan.own_user_id();
    Ok(AlanYetkim {
        cocuk_yonetebilir: pl.user_can_send_state(ben, StateEventType::SpaceChild),
        ayar_degistirebilir: pl.user_can_send_state(ben, StateEventType::RoomName),
        davet_edebilir: pl.user_can_invite(ben),
    })
}

/// Joined rooms that can be added to the space (not DMs, not the space itself, not already its children).
/// Alana eklenebilecek katılınmış odalar (DM değil, alanın kendisi değil, zaten çocuğu değil).
#[tauri::command]
pub async fn eklenebilir_odalar(durum: State<'_, AppState>, alan_id: String) -> Sonuc<Vec<EklenebilirOda>> {
    let client = durum.client().await?;
    let alan = oda_bul(&client, &alan_id)?;
    let mut mevcut = std::collections::HashSet::new();
    if let Ok(olaylar) = alan.get_state_events(StateEventType::SpaceChild).await {
        for o in olaylar {
            let ham = match &o {
                matrix_sdk::deserialized_responses::RawAnySyncOrStrippedState::Sync(r) => r.json().get(),
                matrix_sdk::deserialized_responses::RawAnySyncOrStrippedState::Stripped(r) => r.json().get(),
            };
            let Ok(v) = serde_json::from_str::<serde_json::Value>(ham) else { continue };
            // An emptied child event (no via) means "removed" · Boşaltılmış çocuk olayı (via yok) "çıkarıldı" demektir
            let dolu = v.pointer("/content/via").and_then(|x| x.as_array()).is_some_and(|a| !a.is_empty());
            if let (true, Some(k)) = (dolu, v.get("state_key").and_then(|k| k.as_str())) {
                mevcut.insert(k.to_owned());
            }
        }
    }
    let mut sonuc = Vec::new();
    for oda in client.joined_rooms() {
        if oda.room_id() == alan.room_id() || mevcut.contains(oda.room_id().as_str()) {
            continue;
        }
        if crate::matrix::odalar::dm_mi(&oda).await {
            continue;
        }
        let ad = oda.display_name().await.map(|d| d.to_string()).unwrap_or_else(|_| oda.room_id().to_string());
        sonuc.push(EklenebilirOda {
            id: oda.room_id().to_string(),
            avatar_harf: bas_harf(&ad),
            ad,
            avatar_mxc: oda.avatar_url().map(|a| a.to_string()),
            uye_sayisi: oda.joined_members_count(),
            sifreli: oda.encryption_state().is_encrypted(),
            alan: oda.is_space(),
            yetkili: yazabilir(&oda, StateEventType::SpaceParent).await,
            kapali: uyelere_acan_kural(&oda, alan.room_id()).is_some() && yazabilir(&oda, StateEventType::RoomJoinRules).await,
        });
    }
    // Rooms I can add first, then by name · Önce ekleyebildiklerim, sonra ada göre
    sonuc.sort_by(|a, b| b.yetkili.cmp(&a.yetkili).then_with(|| a.ad.to_lowercase().cmp(&b.ad.to_lowercase())));
    Ok(sonuc)
}

/// Adds existing rooms to the space; also writes the parent link into each room I administer. Returns how many were added. `uyelere_ac`:
/// the space's members may enter the closed ones among them (the user said so; adding alone never opens a room).
/// Var olan odaları alana ekler; yönettiğim her odaya ebeveyn bağını da yazar. Kaç tanesinin eklendiğini döndürür. `uyelere_ac`: aralarındaki
/// kapalı odalara alanın üyeleri girebilsin (kullanıcı söyledi; yalnızca eklemek hiçbir odayı açmaz).
#[tauri::command]
pub async fn alana_oda_ekle(durum: State<'_, AppState>, alan_id: String, oda_idler: Vec<String>, uyelere_ac: bool) -> Sonuc<u32> {
    let client = durum.client().await?;
    let alan = yetkili_alan(&client, &alan_id).await?;
    let alan_yolu = yol(&client, &alan).await;
    // Four rooms at a time: one after another, a long selection takes longer than anybody waits.
    // Aynı anda dört oda: art arda eklenen uzun bir seçim, kimsenin beklemeyeceği kadar sürer.
    let sonuclar: Vec<Sonuc<()>> = stream::iter(oda_idler.into_iter().take(50))
        .map(|id| {
            let (client, alan, alan_yolu) = (client.clone(), alan.clone(), alan_yolu.clone());
            async move { odayi_ekle(&client, &alan, alan_yolu, &id, uyelere_ac).await }
        })
        .buffered(4)
        .collect()
        .await;
    Ok(sonuclar.into_iter().collect::<Sonuc<Vec<()>>>()?.len() as u32)
}

async fn odayi_ekle(client: &Client, alan: &Room, alan_yolu: Vec<OwnedServerName>, id: &str, uyelere_ac: bool) -> Sonuc<()> {
    let oda = oda_bul(client, id)?;
    alan.send_state_event_for_key(oda.room_id(), SpaceChildEventContent::new(yol(client, &oda).await)).await?;
    if yazabilir(&oda, StateEventType::SpaceParent).await {
        // Best effort: the child link alone is enough for the space to list it · En iyi çaba: alanın listelemesi için çocuk bağı yeter
        let _ = oda.send_state_event_for_key(alan.room_id(), SpaceParentEventContent::new(alan_yolu)).await;
    }
    if uyelere_ac {
        if let Some(kural) = uyelere_acan_kural(&oda, alan.room_id()) {
            if yazabilir(&oda, StateEventType::RoomJoinRules).await {
                oda.privacy_settings().update_join_rule(kural).await?;
                // The next rule is built on the one we know: added to another space right away, the room would lose this space's permission.
                // Sonraki kural bildiğimizin üstüne kurulur: oda hemen başka bir alana eklenirse bu alanın izni silinirdi.
                yansisin(|| async { uyelere_acan_kural(&oda, alan.room_id()).is_none() }).await;
            }
        }
    }
    Ok(())
}

/// Takes a room out of the space (the room itself is not deleted). · Odayı alandan çıkarır (odanın kendisi silinmez).
#[tauri::command]
pub async fn alandan_cikar(durum: State<'_, AppState>, alan_id: String, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    let alan = oda_bul(&client, &alan_id)?;
    let hedef = RoomId::parse(&oda_id).map_err(|_| Hata::OdaBulunamadi)?;
    // Empty content is how the spec removes a child · Belirtimde çocuk boş içerikle kaldırılır
    alan.send_state_event_raw("m.space.child", hedef.as_str(), serde_json::json!({})).await?;
    if let Some(oda) = client.get_room(&hedef) {
        if oda.state() == RoomState::Joined && yazabilir(&oda, StateEventType::SpaceParent).await {
            let _ = oda.send_state_event_raw("m.space.parent", alan.room_id().as_str(), serde_json::json!({})).await;
        }
    }
    Ok(())
}

/// Marks a child as suggested ("Featured") or not, keeping its via/order. · Bir çocuğu öne çıkarır ya da geri alır; via/sırasını korur.
#[tauri::command]
pub async fn alan_one_cikar(durum: State<'_, AppState>, alan_id: String, oda_id: String, onerilen: bool) -> Sonuc<()> {
    let client = durum.client().await?;
    let alan = oda_bul(&client, &alan_id)?;
    let hedef = RoomId::parse(&oda_id).map_err(|_| Hata::OdaBulunamadi)?;
    // Read the current child event as JSON (works for joined and invited spaces alike) to keep its via/order.
    // Var olan çocuk olayını JSON olarak oku (katılmış ve davetli alanlarda aynı çalışır); via/sırası korunsun.
    let mut icerik = alan
        .get_state_event_static_for_key::<SpaceChildEventContent, _>(&hedef)
        .await
        .ok()
        .flatten()
        .and_then(|r| {
            let ham = match &r {
                matrix_sdk::deserialized_responses::RawSyncOrStrippedState::Sync(x) => x.json().get().to_owned(),
                matrix_sdk::deserialized_responses::RawSyncOrStrippedState::Stripped(x) => x.json().get().to_owned(),
            };
            let v: serde_json::Value = serde_json::from_str(&ham).ok()?;
            serde_json::from_value::<SpaceChildEventContent>(v.get("content")?.clone()).ok()
        })
        .unwrap_or_else(|| SpaceChildEventContent::new(Vec::new()));
    if icerik.via.is_empty() {
        icerik.via = match client.get_room(&hedef) {
            Some(oda) => yol(&client, &oda).await,
            // Not in it myself: the servers of the space are the ones that know the room. · Kendim içinde değilim: odayı alanın sunucuları bilir.
            None => yol(&client, &alan).await,
        };
    }
    icerik.suggested = onerilen;
    alan.send_state_event_for_key(&hedef, icerik).await?;
    Ok(())
}

/// Current settings of a room or space plus what I may change. · Bir odanın ya da alanın ayarları ve neleri değiştirebileceğim.
#[tauri::command]
pub async fn oda_ayarlari(durum: State<'_, AppState>, oda_id: String) -> Sonuc<OdaAyarlari> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let pl = oda.power_levels().await.map_err(mx)?;
    let ben = oda.own_user_id();
    let degistirir = |tur: StateEventType| pl.user_can_send_state(ben, tur);
    let (katilim, katilim_alani, istek_de) = kural_adi(oda.join_rule().as_ref());
    let surum = oda.clone_info().room_version_rules_or_default().authorization;
    let dizinde = matches!(oda.privacy_settings().get_room_visibility().await, Ok(Visibility::Public));
    Ok(OdaAyarlari {
        ad: oda.name().unwrap_or_default(),
        konu: oda.topic().unwrap_or_default(),
        avatar_mxc: oda.avatar_url().map(|a| a.to_string()),
        adres: oda.canonical_alias().map(|a| a.to_string()),
        katilim: katilim.into(),
        katilim_alani,
        istek_de,
        gecmis: gecmis_adi(&oda.history_visibility_or_default()).into(),
        dizinde,
        duyuru: pl.events_default > pl.users_default,
        aramalar: pl.for_state(StateEventType::from(ARAMA_UYELIGI)) <= pl.users_default,
        uye_davet: pl.invite <= pl.users_default,
        sifreli: oda.encryption_state().is_encrypted(),
        alan: oda.is_space(),
        istek_olur: surum.knocking,
        alan_olur: surum.restricted_join_rule,
        istek_de_olur: surum.knock_restricted_join_rule,
        ad_degistirebilir: degistirir(StateEventType::RoomName),
        konu_degistirebilir: degistirir(StateEventType::RoomTopic),
        avatar_degistirebilir: degistirir(StateEventType::RoomAvatar),
        adres_degistirebilir: degistirir(StateEventType::RoomCanonicalAlias),
        katilim_degistirebilir: degistirir(StateEventType::RoomJoinRules),
        gecmis_degistirebilir: degistirir(StateEventType::RoomHistoryVisibility),
        sifreleme_acabilir: degistirir(StateEventType::RoomEncryption),
        guc_degistirebilir: degistirir(StateEventType::RoomPowerLevels),
    })
}

/// Gives the room a new address, or none (`yazilan` empty). The old one is freed: the settings show a single address, so another one that
/// quietly keeps working would be out of the user's sight. Returns the address it has now.
/// Odaya yeni adres verir ya da adresini kaldırır (`yazilan` boş). Eskisi serbest kalır: ayarlar tek adres gösterir, sessizce çalışmayı
/// sürdüren bir başkası kullanıcının gözünden kaçardı. Odanın şimdiki adresini döndürür.
async fn adres_degistir(client: &Client, oda: &Room, yazilan: &str) -> Sonuc<Option<OwnedRoomAliasId>> {
    let eski = oda.canonical_alias();
    let yeni = if yazilan.trim().is_empty() { None } else { Some(adres_coz(client, yazilan)?) };
    if yeni == eski {
        return Ok(eski);
    }
    // One of its own second addresses only moves to the front. · Kendi ikinci adreslerinden biriyse yalnızca öne geçer.
    let mut acildi = false;
    if let Some(y) = &yeni {
        if client.is_room_alias_available(y).await? {
            client.create_room_alias(y, oda.room_id()).await?;
            acildi = true;
        } else if client.resolve_room_alias(y).await?.room_id != oda.room_id() {
            return Err(Hata::AdresDolu(y.to_string()));
        }
    }
    let digerleri = oda.alt_aliases().into_iter().filter(|a| Some(a) != yeni.as_ref() && Some(a) != eski.as_ref()).collect();
    if let Err(e) = oda.privacy_settings().update_canonical_alias(yeni.clone(), digerleri).await {
        if let (true, Some(y)) = (acildi, &yeni) {
            let _ = client.remove_room_alias(y).await;
        }
        return Err(e.into());
    }
    if let Some(e) = &eski {
        // Another server's address cannot be deleted from here. · Başka sunucunun adresi buradan silinemez.
        let _ = client.remove_room_alias(e).await;
    }
    Ok(yeni)
}

/// Changes what members may do, in one event (one line in the room, one chance to fail). · Üyelerin yapabildiklerini tek olayla değiştirir (odada tek satır, tek hata olasılığı).
async fn yetkileri_yaz(oda: &Room, d: &AyarDegisikligi) -> Sonuc<()> {
    let mut pl = oda.power_levels().await.map_err(mx)?;
    let (uye, moderator) = (pl.users_default, Int::from(50i32));
    let duzey = |herkes: bool| if herkes { uye } else { moderator };
    if let Some(duyuru) = d.duyuru {
        pl.events_default = duzey(!duyuru);
        for tur in [TimelineEventType::Reaction, TimelineEventType::RoomRedaction] {
            // Reacting (and taking it back) stays open in an announcement room. · Duyuru odasında tepki vermek (ve geri almak) açık kalır.
            if duyuru {
                pl.events.insert(tur, uye);
            } else {
                pl.events.remove(&tur);
            }
        }
    }
    if let Some(herkes) = d.aramalar {
        pl.events.insert(TimelineEventType::from(ARAMA_UYELIGI), duzey(herkes));
    }
    if let Some(herkes) = d.uye_davet {
        pl.invite = duzey(herkes);
    }
    oda.send_state_event(RoomPowerLevelsEventContent::try_from(pl).map_err(mx)?).await?;
    Ok(())
}

/// Does our copy of the room already say what was just written? · Odanın buradaki kopyası az önce yazılanı söylüyor mu?
async fn ayarlar_yansidi(oda: &Room, d: &AyarDegisikligi, adres: Option<&Option<OwnedRoomAliasId>>) -> bool {
    let ayni = |istenen: &Option<String>, simdi: Option<String>| istenen.as_ref().is_none_or(|i| i.trim() == simdi.unwrap_or_default());
    if !ayni(&d.ad, oda.name()) || !ayni(&d.konu, oda.topic()) || adres.is_some_and(|a| *a != oda.canonical_alias()) {
        return false;
    }
    let (katilim, alan, istek_de) = kural_adi(oda.join_rule().as_ref());
    if d.katilim.as_deref().is_some_and(|k| k != katilim || (k == "alan" && (alan != d.katilim_alani || istek_de != d.istek_de))) {
        return false;
    }
    if d.gecmis.as_deref().is_some_and(|g| g != gecmis_adi(&oda.history_visibility_or_default())) {
        return false;
    }
    if d.sifrele && !oda.encryption_state().is_encrypted() {
        return false;
    }
    oda.power_levels().await.is_ok_and(|pl| {
        d.duyuru.is_none_or(|i| i == (pl.events_default > pl.users_default))
            && d.aramalar.is_none_or(|i| i == (pl.for_state(StateEventType::from(ARAMA_UYELIGI)) <= pl.users_default))
            && d.uye_davet.is_none_or(|i| i == (pl.invite <= pl.users_default))
    })
}

/// Lists the room in the server's directory, or takes it out. Nothing is asked when it already is so: a closed directory would refuse even that.
/// Odayı sunucunun dizininde gösterir ya da oradan alır. Zaten öyleyse bir şey istenmez: kapalı dizin bunu bile reddederdi.
async fn dizinde_goster(client: &Client, oda: &Room, acik: bool) -> Sonuc<()> {
    let istenen = if acik { Visibility::Public } else { Visibility::Private };
    let gizlilik = oda.privacy_settings();
    if gizlilik.get_room_visibility().await.is_ok_and(|v| matches!(v, Visibility::Public) == acik) {
        return Ok(());
    }
    // Without the right to set the address the room itself forbids it, not the server · Adresi belirleme yetkisi yoksa engel sunucu değil odadır
    let yetkili = yazabilir(oda, StateEventType::RoomCanonicalAlias).await;
    gizlilik.update_room_visibility(istenen).await.map_err(|e| if yetkili { dizin_hatasi(client, e) } else { e.into() })
}

/// Writes only the settings that are given. · Yalnızca verilen ayarları yazar.
#[tauri::command]
pub async fn oda_ayarlarini_yaz(durum: State<'_, AppState>, oda_id: String, istek: AyarDegisikligi) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let d = &istek;
    if let Some(ad) = d.ad.as_deref().map(str::trim) {
        if ad.is_empty() || ad.chars().count() > 255 {
            return Err(Hata::Diger(sec("ad boş ya da çok uzun", "the name is empty or too long").into()));
        }
        if oda.name().as_deref() != Some(ad) {
            oda.set_name(ad.to_owned()).await?;
        }
    }
    if let Some(konu) = d.konu.as_deref().map(str::trim) {
        if oda.topic().as_deref().unwrap_or("") != konu {
            oda.set_room_topic(konu).await?;
        }
    }
    let adres = match &d.adres {
        Some(yazilan) => Some(adres_degistir(&client, &oda, yazilan).await?),
        None => None,
    };
    if let Some(k) = d.katilim.as_deref() {
        let alan = d.katilim_alani.as_deref().map(RoomId::parse).transpose().map_err(|_| Hata::OdaBulunamadi)?;
        oda.privacy_settings().update_join_rule(katilma_kurali(k, alan.as_deref(), d.istek_de)?).await?;
        if matches!(k, "davet" | "alan") && d.dizinde.is_none() {
            // Listed in the directory, a room nobody can enter from there only disappoints. · Dizinden girilemeyen oda orada yalnızca hayal kırıklığıdır.
            let _ = oda.privacy_settings().update_room_visibility(Visibility::Private).await;
        }
    }
    if let Some(g) = d.gecmis.as_deref() {
        oda.privacy_settings().update_room_history_visibility(gecmis_coz(g)?).await?;
    }
    if d.duyuru.is_some() || d.aramalar.is_some() || d.uye_davet.is_some() {
        yetkileri_yaz(&oda, d).await?;
    }
    // Encryption can only be turned on, never off (spec) · Şifreleme yalnızca açılabilir, kapatılamaz (belirtim)
    if d.sifrele && !oda.encryption_state().is_encrypted() {
        oda.enable_encryption().await?;
    }
    // Last, and its refusal waits until the rest has arrived: the directory is the server's, the other settings are the room's own.
    // En son, reddi de ötekiler yerine ulaşana dek bekler: dizin sunucunundur, öteki ayarlar odanın kendisinin.
    let dizin = match d.dizinde {
        Some(acik) => dizinde_goster(&client, &oda, acik).await,
        None => Ok(()),
    };
    // The screen reads the settings again right after this. · Ekran bunun hemen ardından ayarları yeniden okur.
    yansisin(|| ayarlar_yansidi(&oda, d, adres.as_ref())).await;
    dizin
}

/// Sets a room/space avatar from a temporary picked file (same flow as the profile avatar). Returns the mxc URI.
/// Seçilmiş geçici dosyadan oda/alan avatarı koyar (profil avatarıyla aynı akış). mxc adresini döndürür.
#[tauri::command]
pub async fn oda_avatar_ayarla(app: AppHandle, durum: State<'_, AppState>, oda_id: String, kimlik: String, mime: String) -> Sonuc<String> {
    let client = durum.client().await?;
    let oda = oda_bul(&client, &oda_id)?;
    let mime = crate::matrix::profil::mime_coz(&mime)?;
    let veri = crate::matrix::profil::gecici_oku(&app, &kimlik).await?;
    let yanit = client.media().upload(&mime, veri, None).await?;
    let mut icerik = matrix_sdk::ruma::events::room::avatar::RoomAvatarEventContent::new();
    icerik.url = Some(yanit.content_uri.clone());
    oda.send_state_event(icerik).await?;
    Ok(yanit.content_uri.to_string())
}

/// Removes a room/space avatar · Oda/alan avatarını kaldırır
#[tauri::command]
pub async fn oda_avatar_kaldir(durum: State<'_, AppState>, oda_id: String) -> Sonuc<()> {
    let client = durum.client().await?;
    oda_bul(&client, &oda_id)?.remove_avatar().await?;
    Ok(())
}
