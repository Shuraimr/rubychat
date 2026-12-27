//! Creating a room or a space: one form, one command, whether it starts from the "New" menu or from a space's own page. Everything that
//! defines the room is part of the creation request, so it never exists half-configured (unencrypted, or open to anyone for a moment).
//! Oda ya da alan oluşturma: ister "Yeni" menüsünden ister alanın kendi sayfasından başlasın, tek form, tek komut. Odayı tanımlayan her şey
//! oluşturma isteğinin parçasıdır; oda hiçbir an yarım ayarlı (şifresiz ya da bir anlığına herkese açık) var olmaz.

use std::time::Duration;

use matrix_sdk::{
    ruma::{
        api::client::room::{create_room::v3 as olustur, Visibility},
        events::{
            room::{encryption::RoomEncryptionEventContent, join_rules::RoomJoinRulesEventContent},
            space::{child::SpaceChildEventContent, parent::SpaceParentEventContent},
            InitialStateEvent, StateEventType,
        },
        room::RoomType,
        serde::Raw,
        OwnedRoomAliasId, RoomAliasId, ServerName,
    },
    Client, Room,
};
use serde::Deserialize;
use tauri::State;

use crate::{
    dil::sec,
    durum::AppState,
    hata::{dizin_hatasi, Hata, Sonuc},
    matrix::{
        alan_yonetimi::{mx, oda_bul},
        oda_kurali::{durumu_gelsin, ilk_yetkiler, katilma_kurali, yol},
    },
};

/// What the creation form sends (`YeniOda` in tipler.ts) · Oluşturma formunun yolladığı (tipler.ts'teki `YeniOda`)
#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct YeniOda {
    pub ad: String,
    pub konu: Option<String>,
    /// A space instead of a room · Oda yerine alan
    pub alan: bool,
    /// "davet" | "istek" | "alan" | "acik" (see `oda_kurali::katilma_kurali`) · (bkz. `oda_kurali::katilma_kurali`)
    pub katilim: String,
    /// With "alan": people outside the space may ask · "alan" ile: alanın dışındakiler isteyebilir
    pub istek_de: bool,
    /// The part before ":sunucu" · ":sunucu"dan önceki parça
    pub adres: Option<String>,
    /// Listed in the server's directory (Discover) · Sunucunun dizininde (Keşfet) listelenir
    pub dizinde: bool,
    pub sifreli: bool,
    /// Only moderators write · Yalnızca moderatörler yazar
    pub duyuru: bool,
    /// The space it is created in · İçinde oluşturulduğu alan
    pub ust_alan: Option<String>,
}

fn dolu(yazi: &Option<String>) -> Option<&str> {
    yazi.as_deref().map(str::trim).filter(|y| !y.is_empty())
}

/// "#oda:sunucu", "#oda" or "oda" → the address on `sunucu` (an address can only be opened on one's own server).
/// "#oda:sunucu", "#oda" ya da "oda" → `sunucu` üzerindeki adres (adres yalnızca kişinin kendi sunucusunda açılabilir).
fn adres_kur(yazilan: &str, sunucu: &ServerName) -> Sonuc<OwnedRoomAliasId> {
    let yerel = yazilan.trim().trim_start_matches('#').split(':').next().unwrap_or_default();
    if yerel.is_empty() || yerel.chars().any(char::is_whitespace) {
        return Err(Hata::Diger(sec("geçersiz adres", "invalid address").into()));
    }
    RoomAliasId::parse(format!("#{yerel}:{sunucu}")).map_err(|_| Hata::Diger(sec("geçersiz adres", "invalid address").into()))
}

pub(crate) fn adres_coz(client: &Client, yazilan: &str) -> Sonuc<OwnedRoomAliasId> {
    adres_kur(yazilan, client.user_id().ok_or(Hata::OturumYok)?.server_name())
}

/// The space, unless I may not add rooms to it. One made a moment ago may not have told its rights yet: not knowing is not "no", then the
/// server decides.
/// Alan; ona oda ekleyemiyorsam hata. Az önce kurulan alanın yetkileri henüz gelmemiş olabilir: bilmemek "hayır" değildir, o zaman kararı
/// sunucu verir.
pub(crate) async fn yetkili_alan(client: &Client, alan_id: &str) -> Sonuc<Room> {
    let alan = oda_bul(client, alan_id)?;
    durumu_gelsin(&alan).await;
    match alan.power_levels().await {
        Ok(pl) if !pl.user_can_send_state(alan.own_user_id(), StateEventType::SpaceChild) => {
            Err(Hata::Yetki(sec("bu alana oda ekleme yetkin yok", "you have no permission to add rooms to this space").into()))
        }
        _ => Ok(alan),
    }
}

/// The space lists the room from now on. A second try, because one lost request would undo the whole creation.
/// Alan bundan sonra odayı listeler. İkinci bir deneme var; kaybolan tek bir istek bütün oluşturmayı geri aldırırdı.
async fn alana_bagla(client: &Client, alan: &Room, oda: &Room, onerilen: bool) -> Sonuc<()> {
    let mut cocuk = SpaceChildEventContent::new(yol(client, oda).await);
    cocuk.suggested = onerilen;
    if alan.send_state_event_for_key(oda.room_id(), cocuk.clone()).await.is_ok() {
        return Ok(());
    }
    tokio::time::sleep(Duration::from_secs(1)).await;
    alan.send_state_event_for_key(oda.room_id(), cocuk).await?;
    Ok(())
}

/// Creates the room or space and returns its id. · Odayı ya da alanı oluşturur, kimliğini döndürür.
#[tauri::command]
pub async fn oda_olustur(durum: State<'_, AppState>, istek: YeniOda) -> Sonuc<String> {
    let ad = istek.ad.trim().to_owned();
    if ad.is_empty() || ad.chars().count() > 255 {
        return Err(Hata::Diger(sec("oda adı boş ya da çok uzun", "the room name is empty or too long").into()));
    }
    let client = durum.client().await?;
    // Asked before anything exists: a room its space cannot list would be one that nobody finds.
    // Daha hiçbir şey yokken sorulur: alanının listeleyemediği oda kimsenin bulamayacağı bir odadır.
    let ust = match dolu(&istek.ust_alan) {
        Some(id) => Some(yetkili_alan(&client, id).await?),
        None => None,
    };
    let kural = katilma_kurali(&istek.katilim, ust.as_ref().map(|a| a.room_id()), istek.istek_de)?;
    let bulunabilir = matches!(istek.katilim.as_str(), "acik" | "istek");

    let mut r = olustur::Request::new();
    r.name = Some(ad);
    r.topic = dolu(&istek.konu).map(str::to_owned);
    r.preset = Some(if istek.katilim == "acik" { olustur::RoomPreset::PublicChat } else { olustur::RoomPreset::PrivateChat });
    r.visibility = if bulunabilir && istek.dizinde { Visibility::Public } else { Visibility::Private };
    if let (true, Some(adres)) = (bulunabilir, dolu(&istek.adres)) {
        r.room_alias_name = Some(adres_coz(&client, adres)?.alias().to_owned());
    }
    if istek.alan {
        let mut icerik = olustur::CreationContent::new();
        icerik.room_type = Some(RoomType::Space);
        r.creation_content = Some(Raw::new(&icerik).map_err(mx)?);
    }
    let mut ilk = vec![InitialStateEvent::with_empty_state_key(RoomJoinRulesEventContent::new(kural)).to_raw_any()];
    if let Some(alan) = &ust {
        let mut ebeveyn = SpaceParentEventContent::new(yol(&client, alan).await);
        ebeveyn.canonical = true;
        ilk.push(InitialStateEvent::new(alan.room_id().to_owned(), ebeveyn).to_raw_any());
    }
    if istek.sifreli && !istek.alan {
        ilk.push(InitialStateEvent::with_empty_state_key(RoomEncryptionEventContent::with_recommended_defaults()).to_raw_any());
    }
    r.initial_state = ilk;
    let yetkiler = ilk_yetkiler(istek.alan, &istek.katilim, istek.duyuru);
    r.power_level_content_override = Some(Raw::from_json(serde_json::value::to_raw_value(&yetkiler).map_err(mx)?));

    let listelensin = matches!(r.visibility, Visibility::Public);
    let oda = client.create_room(r).await.map_err(|e| if listelensin { dizin_hatasi(&client, e) } else { e.into() })?;
    if let Some(alan) = &ust {
        if let Err(e) = alana_bagla(&client, alan, &oda, istek.duyuru).await {
            // Take it back and say so, instead of leaving a room outside its space. · Odayı alanının dışında bırakmak yerine geri al ve söyle.
            let _ = oda.leave().await;
            return Err(e);
        }
    }
    durumu_gelsin(&oda).await;
    Ok(oda.room_id().to_string())
}

/// Is this address still free? Asked while the user types. · Bu adres hâlâ boş mu? Kullanıcı yazarken sorulur.
#[tauri::command]
pub async fn adres_uygun(durum: State<'_, AppState>, adres: String) -> Sonuc<bool> {
    let client = durum.client().await?;
    let tam = adres_coz(&client, &adres)?;
    Ok(client.is_room_alias_available(&tam).await?)
}

#[cfg(test)]
mod testler {
    use matrix_sdk::ruma::server_name;

    use super::*;

    #[test]
    fn adres_nasil_yazilirsa_yazilsin_ayni() {
        let s = server_name!("ornek.org");
        for yazilan in ["kedi", "#kedi", " #kedi:baska.org ", "kedi:ornek.org"] {
            assert_eq!(adres_kur(yazilan, s).unwrap().as_str(), "#kedi:ornek.org");
        }
        assert!(adres_kur("  ", s).is_err());
        assert!(adres_kur("#:ornek.org", s).is_err());
        assert!(adres_kur("iki kelime", s).is_err());
    }

    #[test]
    fn form_eksik_alanla_da_okunur() {
        let y: YeniOda = serde_json::from_str(r#"{"ad":"Kedi","katilim":"acik","ustAlan":"!a:b"}"#).unwrap();
        assert_eq!((y.ad.as_str(), y.ust_alan.as_deref(), y.sifreli), ("Kedi", Some("!a:b"), false));
    }
}
