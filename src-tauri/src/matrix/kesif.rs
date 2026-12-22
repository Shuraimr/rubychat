//! Discovery: finding people (the server's user directory) and public rooms (a server's room directory, `/publicRooms`).
//! Joining a found room goes through `alanlar::alana_katil` (id + the directory's server as `via`); a "knock" room through
//! `istekler::katilma_istegi`.
//! Keşif: kişi bulma (sunucunun kullanıcı dizini) ve herkese açık odalar (bir sunucunun oda dizini, `/publicRooms`).
//! Bulunan odaya katılma `alanlar::alana_katil` (kimlik + dizinin sunucusu `via` olarak) ile, "kapı çal" odası
//! `istekler::katilma_istegi` ile olur.

use matrix_sdk::ruma::{
    api::client::directory::get_public_rooms_filtered::v3 as dizin,
    directory::{Filter, RoomTypeFilter},
    room::{JoinRuleKind, RoomType},
    ServerName, UInt,
};
use serde::Serialize;
use tauri::State;

use crate::{
    dil::sec,
    durum::AppState,
    hata::{Hata, Sonuc},
    matrix::{
        oda_kurali::{bekleyen_durum, uyesiyim},
        uyeler::{dm_bul, Dm},
    },
};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BulunanKisi {
    pub kullanici_id: String,
    pub ad: Option<String>,
    pub avatar_mxc: Option<String>,
}

/// The server's user directory. Most servers only list people who share a room with you or are public on the server.
/// Sunucunun kullanıcı dizini. Çoğu sunucu yalnızca seninle bir odayı paylaşanları ya da sunucuda herkese açık olanları listeler.
#[tauri::command]
pub async fn kullanici_ara(durum: State<'_, AppState>, sorgu: String) -> Sonuc<Vec<BulunanKisi>> {
    let sorgu = sorgu.trim();
    if sorgu.chars().count() < 2 {
        return Ok(Vec::new());
    }
    let client = durum.client().await?;
    let yanit = client.search_users(sorgu, 20).await?;
    Ok(yanit
        .results
        .into_iter()
        .map(|k| BulunanKisi { kullanici_id: k.user_id.to_string(), ad: k.display_name, avatar_mxc: k.avatar_url.map(|u| u.to_string()) })
        .collect())
}

/// A person's public profile plus the DM I already have with them, if any (the profile preview before starting a chat).
/// Bir kişinin herkese açık profili ve varsa onunla zaten olan DM'im (sohbet başlatmadan önceki profil önizlemesi).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KisiProfili {
    pub kullanici_id: String,
    pub ad: Option<String>,
    pub avatar_mxc: Option<String>,
    /// Existing DM room id: "open chat" instead of "send request" · Var olan DM oda kimliği: "istek gönder" yerine "sohbeti aç"
    pub dm_oda: Option<String>,
    /// They invited me to a chat and wait: "accept the invitation" · Beni sohbete davet etmiş, bekliyor: "daveti kabul et"
    pub davet_oda: Option<String>,
    /// I blocked this person · Bu kişiyi engelledim
    pub engellendi: bool,
}

/// Looks a person up WITHOUT creating anything: tapping a search result used to call `dm_ac`, which invites them at once.
/// Some servers hide profiles from strangers; then only the DM check answers and the name / avatar stay empty.
/// Bir kişiye hiçbir şey oluşturMADAN bakar: arama sonucuna dokunmak eskiden `dm_ac`'yi çağırıp kişiyi hemen davet ediyordu.
/// Bazı sunucular profili yabancılardan gizler; o zaman yalnızca DM denetimi cevap verir, ad / avatar boş kalır.
#[tauri::command]
pub async fn kullanici_profili(durum: State<'_, AppState>, kullanici_id: String) -> Sonuc<KisiProfili> {
    let hedef = matrix_sdk::ruma::UserId::parse(kullanici_id.trim()).map_err(|e| Hata::Diger(e.to_string()))?;
    let client = durum.client().await?;
    // The same rule as `dm_ac`, so the button promises what will happen. · `dm_ac` ile aynı kural; düğme olacak şeyi söyler.
    let (dm_oda, davet_oda) = match dm_bul(&client, &hedef).await {
        Some(Dm::Acik(o)) => (Some(o.room_id().to_string()), None),
        Some(Dm::Davet(o)) => (None, Some(o.room_id().to_string())),
        Some(Dm::Ayrilmis(_)) | None => (None, None),
    };
    let (ad, avatar_mxc) = match client.account().fetch_user_profile_of(&hedef).await {
        Ok(p) => (
            p.get("displayname").and_then(|v| v.as_str()).map(str::to_owned),
            p.get("avatar_url").and_then(|v| v.as_str()).map(str::to_owned),
        ),
        Err(_) => (None, None),
    };
    let engellendi = client.is_user_ignored(&hedef).await;
    Ok(KisiProfili { kullanici_id: hedef.to_string(), ad, avatar_mxc, dm_oda, davet_oda, engellendi })
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BulunanOda {
    pub oda_id: String,
    pub adres: Option<String>,
    pub ad: Option<String>,
    pub konu: Option<String>,
    pub avatar_mxc: Option<String>,
    pub uye_sayisi: u64,
    /// "acik" = I can join, "kapi" = knock (ask to join), "davet" = only by invitation (see `oda_kurali::giris_yolu`)
    /// "acik" = katılabilirim, "kapi" = kapı çal (katılma isteği), "davet" = yalnızca davetle (bkz. `oda_kurali::giris_yolu`)
    pub katilim: &'static str,
    pub alan: bool,
    /// Already a member here · Zaten burada üyeyim
    pub uye: bool,
    /// "davet" | "istek" | "yasak": what already stands between me and the room · Odayla aramda zaten ne var
    pub bekleyen: Option<&'static str>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KesifSayfasi {
    pub odalar: Vec<BulunanOda>,
    pub sonraki: Option<String>,
    /// The server whose directory this is (the `via` for joining). · Bu dizinin sunucusu (katılmada `via`).
    pub sunucu: String,
}

/// One page of a server's public rooms. `sunucu` empty = my own server; `tur`: "oda", "alan" or "" (both).
/// Bir sunucunun herkese açık odalarından bir sayfa. `sunucu` boş = kendi sunucum; `tur`: "oda", "alan" ya da "" (ikisi).
#[tauri::command]
pub async fn odalari_kesfet(
    durum: State<'_, AppState>,
    sunucu: String,
    sorgu: String,
    tur: String,
    sonraki: Option<String>,
) -> Sonuc<KesifSayfasi> {
    let client = durum.client().await?;
    let sunucu = sunucu.trim().trim_start_matches("https://").trim_end_matches('/').to_lowercase();
    let mut istek = dizin::Request::new();
    if !sunucu.is_empty() {
        istek.server = Some(ServerName::parse(&sunucu).map_err(|_| Hata::Diger(sec("geçersiz sunucu adı", "invalid server name").into()))?);
    }
    // The unfiltered first page feeds every Discover section (popular, spaces, topics), so it is larger; later pages stay small.
    // Süzgeçsiz ilk sayfa Keşfet'in bütün bölümlerini (popüler, alanlar, konular) besler, bu yüzden daha büyük; sonraki sayfalar küçük kalır.
    let ilk_vitrin = sonraki.is_none() && sorgu.trim().is_empty() && tur.is_empty();
    istek.limit = Some(UInt::from(if ilk_vitrin { 60u32 } else { 30u32 }));
    istek.since = sonraki;
    let mut suzgec = Filter::new();
    let sorgu = sorgu.trim();
    if !sorgu.is_empty() {
        suzgec.generic_search_term = Some(sorgu.to_owned());
    }
    suzgec.room_types = match tur.as_str() {
        "oda" => vec![RoomTypeFilter::Default],
        "alan" => vec![RoomTypeFilter::Space],
        _ => Vec::new(),
    };
    istek.filter = suzgec;
    let yanit = client.public_rooms_filtered(istek).await?;
    let odalar = yanit
        .chunk
        .into_iter()
        // Only rooms one can actually enter from here. · Yalnızca buradan gerçekten girilebilen odalar.
        .filter(|o| matches!(o.join_rule, JoinRuleKind::Public | JoinRuleKind::Knock | JoinRuleKind::KnockRestricted))
        .map(|o| {
            let uye = uyesiyim(&client, &o.room_id);
            BulunanOda {
                bekleyen: bekleyen_durum(&client, &o.room_id),
                oda_id: o.room_id.to_string(),
                adres: o.canonical_alias.map(|a| a.to_string()),
                ad: o.name.filter(|a| !a.trim().is_empty()),
                konu: o.topic.filter(|k| !k.trim().is_empty()),
                avatar_mxc: o.avatar_url.map(|u| u.to_string()),
                uye_sayisi: u64::from(o.num_joined_members),
                katilim: if o.join_rule == JoinRuleKind::Public { "acik" } else { "kapi" },
                alan: o.room_type == Some(RoomType::Space),
                uye,
            }
        })
        .collect();
    let sunucu = if sunucu.is_empty() { client.user_id().map(|u| u.server_name().to_string()).unwrap_or_default() } else { sunucu };
    Ok(KesifSayfasi { odalar, sonraki: yanit.next_batch, sunucu })
}
