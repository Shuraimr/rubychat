//! Keeping unwanted people and content away: the account's block list (`m.ignored_user_list`, it follows the account to other
//! clients) and reports to the server's administrators.
//! İstenmeyen kişi ve içeriği uzak tutma: hesabın engel listesi (`m.ignored_user_list`; hesapla öbür istemcilere de gider) ve
//! sunucu yöneticilerine şikâyet.

use std::collections::HashSet;

use futures_util::StreamExt;
use matrix_sdk::{
    ruma::{
        events::ignored_user_list::{IgnoredUser, IgnoredUserListEventContent},
        EventId, OwnedUserId, RoomId, UserId,
    },
    Client,
};
use tauri::State;
use tracing::warn;

use crate::{
    dil::sec,
    durum::AppState,
    hata::{Hata, Sonuc},
    tipler::KisiBilgisi,
};

/// One change at a time: two quick taps would start from the same list and the second would undo the first.
/// Bir seferde tek değişiklik: iki hızlı dokunuş aynı listeden başlar, ikincisi birincisini geri alırdı.
static SIRA: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

/// The list as the server has it. The SDK's own `ignore_user` starts from the local copy, which is empty right after a login and
/// stale while another device changes it; writing that back would silently unblock everybody else.
/// Listenin sunucudaki hâli. SDK'nın kendi `ignore_user`'ı yerel kopyadan başlar; o ise girişten hemen sonra boş, başka cihaz
/// değiştirirken eskidir: onu geri yazmak öteki herkesin engelini sessizce kaldırırdı.
async fn sunucudaki_liste(client: &Client) -> Sonuc<IgnoredUserListEventContent> {
    let ham = client.account().fetch_account_data_static::<IgnoredUserListEventContent>().await?;
    Ok(ham.map(|h| h.deserialize()).transpose().map_err(|e| Hata::Matrix(e.to_string()))?.unwrap_or_default())
}

/// The blocked people as this device knows them, without asking the server. · Bu cihazın bildiği engellenenler, sunucuya sormadan.
pub async fn engellenen_kume(client: &Client) -> HashSet<String> {
    let ham = client.account().account_data::<IgnoredUserListEventContent>().await.ok().flatten();
    let liste = ham.and_then(|h| h.deserialize().ok()).unwrap_or_default();
    liste.ignored_users.into_keys().map(|id| id.to_string()).collect()
}

/// Blocks a person (or lifts it): the server stops sending their messages and invitations, on every device of this account.
/// The SDK empties its event cache when the list changes, so open rooms reload without them.
/// Bir kişiyi engeller (ya da engeli kaldırır): sunucu mesajlarını ve davetlerini bu hesabın hiçbir cihazına yollamaz.
/// SDK liste değişince olay önbelleğini boşaltır; açık odalar onlarsız yeniden yüklenir.
#[tauri::command]
pub async fn kullanici_engelle(durum: State<'_, AppState>, kullanici_id: String, engelle: bool) -> Sonuc<()> {
    let client = durum.client().await?;
    let kisi = UserId::parse(kullanici_id.trim()).map_err(|e| Hata::Diger(e.to_string()))?;
    if engelle && client.user_id().is_some_and(|ben| ben == kisi) {
        return Err(Hata::Diger(sec("kendini engelleyemezsin", "you cannot block yourself").into()));
    }
    {
        let _sira = SIRA.lock().await;
        let mut liste = sunucudaki_liste(&client).await?;
        let degisti = if engelle {
            liste.ignored_users.insert(kisi.clone(), IgnoredUser::new()).is_none()
        } else {
            liste.ignored_users.remove(&kisi).is_some()
        };
        if degisti {
            client.account().set_account_data(liste).await?;
        }
    }
    if engelle {
        bekleyen_davetleri_reddet(&client, &kisi).await;
    }
    Ok(())
}

/// Invitations they already sent go too: nobody wants to answer somebody they just blocked. Failing here does not undo the block.
/// Önceden yolladığı davetler de gider: kimse az önce engellediği kişiye yanıt vermek istemez. Buradaki hata engeli geri almaz.
async fn bekleyen_davetleri_reddet(client: &Client, kisi: &UserId) {
    for oda in client.invited_rooms() {
        if !oda.invite_details().await.is_ok_and(|d| d.inviter_id == kisi) {
            continue;
        }
        if let Err(e) = oda.leave().await {
            warn!("engellenenin daveti reddedilemedi: {e}");
        }
    }
}

/// Everybody I blocked, with their current names where the server shares them.
/// Engellediğim herkes; sunucu paylaşıyorsa güncel adlarıyla.
#[tauri::command]
pub async fn engellenenler(durum: State<'_, AppState>) -> Sonuc<Vec<KisiBilgisi>> {
    let client = durum.client().await?;
    let kimlikler: Vec<OwnedUserId> = sunucudaki_liste(&client).await?.ignored_users.into_keys().collect();
    let kisiler = futures_util::stream::iter(kimlikler)
        .map(|id| {
            let client = client.clone();
            async move {
                let profil = client.account().fetch_user_profile_of(&id).await.ok();
                let alan = |ad: &str| profil.as_ref().and_then(|p| p.get(ad)).and_then(|v| v.as_str()).map(str::to_owned);
                let ad = alan("displayname").filter(|a| !a.trim().is_empty()).unwrap_or_else(|| id.localpart().to_owned());
                KisiBilgisi { id: id.to_string(), ad, avatar_mxc: alan("avatar_url") }
            }
        })
        .buffered(8)
        .collect()
        .await;
    Ok(kisiler)
}

/// Reports a message to the administrators of my server. · Mesajı kendi sunucumun yöneticilerine şikâyet eder.
#[tauri::command]
pub async fn mesaj_sikayet(durum: State<'_, AppState>, oda_id: String, olay_id: String, neden: Option<String>) -> Sonuc<()> {
    let client = durum.client().await?;
    let oda = client.get_room(&RoomId::parse(&oda_id)?).ok_or(Hata::OdaBulunamadi)?;
    let neden = neden.map(|n| n.trim().to_owned()).filter(|n| !n.is_empty());
    oda.report_content(EventId::parse(&olay_id)?, neden).await?;
    Ok(())
}
