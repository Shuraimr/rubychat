//! Notifications: decides when a new message becomes a system notification (Android) or an in-app banner event.
//! Bildirimler: yeni bir mesajın ne zaman sistem bildirimi (Android) ya da uygulama içi şerit olayı olacağına karar verir.
//!
//! The decision uses the SDK's own push-rule evaluation (`Client::register_notification_handler`): the server's rules already
//! know about muted rooms, mentions, our own messages and calls (`.m.rule.call`), and events of encrypted rooms arrive decrypted.
//! Karar, SDK'nın kendi push kuralı değerlendirmesini kullanır (`Client::register_notification_handler`): sunucunun kuralları
//! sessize alınan odaları, bahsetmeleri, kendi mesajlarımızı ve aramaları (`.m.rule.call`) zaten bilir; şifreli odaların
//! olayları çözülmüş gelir.
//!
//! HONEST LIMIT: there is no push (FCM / UnifiedPush) yet, so this only works while the app process is alive and syncing.
//! DÜRÜST SINIR: henüz anlık bildirim (FCM / UnifiedPush) yok; yalnızca uygulama süreci canlı ve eşitlemedeyken çalışır.

use std::{
    collections::HashSet,
    sync::{Arc, Mutex, OnceLock},
    time::Duration,
};

use matrix_sdk::{
    deserialized_responses::RawAnySyncOrStrippedTimelineEvent,
    media::{MediaFormat, MediaRequestParameters, MediaThumbnailSettings},
    notification_settings::RoomNotificationMode,
    ruma::{
        api::client::media::get_content_thumbnail::v3::Method,
        events::{
            room::{
                message::{MessageType, Relation},
                MediaSource,
            },
            AnyStrippedStateEvent, AnySyncMessageLikeEvent, AnySyncTimelineEvent,
        },
        serde::Raw,
        OwnedEventId, OwnedMxcUri, OwnedRoomId, RoomId, UserId,
    },
    Client, Room, RoomState,
};
use tauri::{AppHandle, Emitter, Manager};
use tracing::{info, warn};

use crate::{
    android_jni,
    dil::sec,
    durum::AppState,
    hata::{Hata, Sonuc},
    matrix::{odalar, zaman},
    tipler::UygulamaIciBildirim,
};

pub const OLAY_UYGULAMA_ICI: &str = "uygulama-ici-bildirim";

/// The app handle for code that enters from Kotlin (inline reply / mark-read) with no Tauri context.
/// Kotlin'den giren (satır içi yanıt / okundu) ve elinde Tauri bağlamı olmayan kod için uygulama tutamacı.
static UYGULAMA: OnceLock<AppHandle> = OnceLock::new();

/// Registers the notification handler on a freshly logged-in client. Call once per client (see `komutlar::oturumu_baslat`).
/// Yeni giriş yapmış istemciye bildirim işleyicisini kaydeder. İstemci başına bir kez çağır (bkz. `komutlar::oturumu_baslat`).
pub fn kaydet(app: AppHandle, client: &Client) {
    let _ = UYGULAMA.set(app.clone());
    let c = client.clone();
    // Invites that were waiting before this run are no news, even when the server sends them again (it does after a long break).
    // Bu çalıştırmadan önce bekleyen davetler haber değildir; sunucu yeniden yollasa bile (uzun aradan sonra yollar).
    let bilinen: BilinenDavetler = Arc::new(Mutex::new(client.invited_rooms().iter().map(|o| o.room_id().to_owned()).collect()));
    tauri::async_runtime::spawn(async move {
        c.register_notification_handler(move |bildirim, oda, client| {
            let (app, bilinen) = (app.clone(), bilinen.clone());
            async move { isle(app, bildirim, oda, client, bilinen).await }
        })
        .await;
    });
}

type BilinenDavetler = Arc<Mutex<HashSet<OwnedRoomId>>>;

/// Is the app visible? Android asks the Kotlin lifecycle; the desktop trusts what the webview reported.
/// Uygulama görünür mü? Android, Kotlin yaşam döngüsüne sorar; masaüstü webview'in bildirdiğine güvenir.
fn on_planda(app: &AppHandle) -> bool {
    if cfg!(target_os = "android") {
        android_jni::on_planda_mi()
    } else {
        // On the desktop a window behind others is still "visible": the focus decides. · Masaüstünde arkadaki pencere de "görünür"dür: odak belirler.
        !app.state::<AppState>().arka_planda.load(std::sync::atomic::Ordering::Relaxed)
            && app.get_webview_window("main").and_then(|p| p.is_focused().ok()).unwrap_or(true)
    }
}

fn mesaj_metni(t: &MessageType) -> String {
    match t {
        MessageType::Text(m) => m.body.clone(),
        MessageType::Notice(m) => m.body.clone(),
        MessageType::Emote(m) => m.body.clone(),
        MessageType::Image(m) => m.caption().map(str::to_owned).unwrap_or_else(|| sec("Fotoğraf", "Photo").into()),
        MessageType::Video(m) => m.caption().map(str::to_owned).unwrap_or_else(|| sec("Video", "Video").into()),
        MessageType::Audio(_) => sec("Ses", "Audio").into(),
        MessageType::File(m) => format!("{}: {}", sec("Dosya", "File"), m.filename()),
        MessageType::Location(_) => sec("Konum", "Location").into(),
        other => other.body().to_owned(),
    }
}

/// Thumbnail size for notification avatars: matches `medya.rs`/`medya.ts` (`b=96`), so cached avatars return from SQLite with zero network I/O.
/// Bildirim avatarları için küçük resim boyutu: `medya.rs`/`medya.ts` (`b=96`) ile eşleşir; önbellekteki avatarlar ağa çıkmadan SQLite'tan döner.
const AVATAR_BOYUT: u32 = 96;
/// Short cap so a slow server never delays showing a notification; on timeout the native side falls back to the letter avatar.
/// Yavaş bir sunucu bildirimi geciktirmesin diye kısa üst sınır; zaman aşımında yerel taraf harf avatarına düşer.
const AVATAR_ZAMAN_ASIMI: Duration = Duration::from_millis(1500);
/// Upper byte bound for notification icons to avoid oversized IPC / JNI transfers.
/// Aşırı büyük IPC / JNI aktarımlarını önlemek için bildirim simgesi üst bayt sınırı.
const AVATAR_MAKS_BAYT: usize = 512 * 1024;

/// Fetches a square thumbnail (or decrypted file for encrypted sources) from the SDK media cache/server within a short timeout.
/// Kısa zaman aşımı içinde SDK medya önbelleğinden / sunucudan kare küçük resmi (şifreli kaynakta çözülmüş dosyayı) alır.
async fn medya_kucuk_resim(client: &Client, kaynak: MediaSource) -> Option<Vec<u8>> {
    let format = match &kaynak {
        MediaSource::Plain(_) => MediaFormat::Thumbnail(MediaThumbnailSettings::with_method(
            Method::Crop,
            AVATAR_BOYUT.into(),
            AVATAR_BOYUT.into(),
        )),
        // Encrypted blobs cannot be thumbnailed server-side; the SDK downloads and decrypts the file itself.
        // Şifreli dosyalar sunucuda küçültülemez; SDK dosyayı kendisi indirip çözer.
        MediaSource::Encrypted(_) => MediaFormat::File,
    };
    let params = MediaRequestParameters { source: kaynak, format };
    match tokio::time::timeout(AVATAR_ZAMAN_ASIMI, client.media().get_media_content(&params, true)).await {
        Ok(Ok(bayt)) if !bayt.is_empty() && bayt.len() <= AVATAR_MAKS_BAYT => Some(bayt),
        _ => None,
    }
}

/// Resolves and fetches `(sender_avatar, room_avatar)` concurrently for system notifications.
/// Sistem bildirimleri için `(gonderen_avatar, oda_avatar)` çiftini eşzamanlı çözer ve alır.
async fn bildirim_avatarlari(client: &Client, oda: &Room, uye_avatar: Option<OwnedMxcUri>) -> (Option<Vec<u8>>, Option<Vec<u8>>) {
    let dm = odalar::dm_mi(oda).await;
    let oda_mxc = oda.avatar_url();
    let mut gonderen_mxc = uye_avatar;
    if gonderen_mxc.is_none() && dm {
        gonderen_mxc = oda_mxc.clone();
        if gonderen_mxc.is_none() {
            gonderen_mxc = oda.heroes().await.into_iter().find_map(|h| h.avatar_url);
        }
    }
    if dm {
        let gonderen = match gonderen_mxc {
            Some(m) => medya_kucuk_resim(client, MediaSource::Plain(m)).await,
            None => None,
        };
        return (gonderen, None);
    }
    if let (Some(g), Some(o)) = (&gonderen_mxc, &oda_mxc) {
        if g == o {
            let bayt = medya_kucuk_resim(client, MediaSource::Plain(g.clone())).await;
            return (bayt.clone(), bayt);
        }
    }
    let (gonderen, oda_resim) = tokio::join!(
        async {
            match gonderen_mxc {
                Some(m) => medya_kucuk_resim(client, MediaSource::Plain(m)).await,
                None => None,
            }
        },
        async {
            match oda_mxc {
                Some(m) => medya_kucuk_resim(client, MediaSource::Plain(m)).await,
                None => None,
            }
        }
    );
    (gonderen, oda_resim)
}

/// The event says that I was invited. · Olay, davet edildiğimi söylüyor.
fn bana_davet_mi(ham: &Raw<AnyStrippedStateEvent>, ben: &UserId) -> bool {
    let kime: Option<String> = ham.get_field("state_key").ok().flatten();
    let icerik: Option<serde_json::Value> = ham.get_field("content").ok().flatten();
    kime.as_deref() == Some(ben.as_str()) && icerik.and_then(|i| i.get("membership")?.as_str().map(|m| m == "invite")).unwrap_or(false)
}

/// Somebody invited me while the app is not on screen. (On screen the list and the notification centre show it anyway.)
/// Uygulama ekranda değilken biri beni davet etti. (Ekrandayken liste ve bildirim merkezi zaten gösterir.)
async fn davet_bildir(app: &AppHandle, oda: &Room, client: &Client) {
    if on_planda(app) {
        return;
    }
    let davet = oda.invite_details().await.ok();
    if let Some(d) = &davet {
        // Most servers hold back a blocked person's invites themselves, not all. · Çoğu sunucu engellenen kişinin davetini kendisi tutar, hepsi değil.
        if client.is_user_ignored(&d.inviter_id).await {
            return;
        }
    }
    let (gonderen_ad, avatar) = match &davet {
        Some(d) => match &d.inviter {
            Some(m) => (m.name().to_owned(), m.avatar_url().map(ToOwned::to_owned)),
            None => (d.inviter_id.localpart().to_owned(), None),
        },
        None => (odalar::oda_adi(oda), None),
    };
    let metin = if oda.is_direct().await.unwrap_or(false) {
        sec("Seninle sohbet etmek istiyor", "Wants to chat with you")
    } else if oda.is_space() {
        sec("Seni bir alana davet etti", "Invited you to a space")
    } else {
        sec("Seni bir odaya davet etti", "Invited you to a room")
    };
    let kart = Kart {
        oda_ad: odalar::oda_adi(oda),
        gonderen_ad,
        metin: metin.into(),
        zaman: crate::matrix::arama::simdi_ms(),
        arama: false,
        olay_id: String::new(),
        avatar,
    };
    sistem_bildirimi(client, oda, kart).await;
}

/// Somebody asks to enter a room I can let people into: a banner while the app is in front, a system notification otherwise. A muted
/// room stays quiet; the request waits in the list.
/// Biri, insan alabildiğim bir odaya girmek istiyor: uygulama öndeyken şerit, değilse sistem bildirimi. Sessize alınmış oda sessiz kalır; istek
/// listede bekler.
pub(crate) async fn istek_bildir(app: &AppHandle, oda: &Room, client: &Client, kim: &UserId) {
    if oda.cached_user_defined_notification_mode() == Some(RoomNotificationMode::Mute) || client.is_user_ignored(kim).await {
        return;
    }
    let (gonderen_ad, avatar) = match oda.get_member_no_sync(kim).await {
        Ok(Some(u)) => (u.name().to_owned(), u.avatar_url().map(ToOwned::to_owned)),
        _ => (kim.localpart().to_owned(), None),
    };
    let oda_ad = odalar::oda_adi(oda);
    let metin = sec("Katılmak istiyor", "Asks to join").to_owned();
    if on_planda(app) {
        let _ = app.emit(
            OLAY_UYGULAMA_ICI,
            UygulamaIciBildirim {
                oda_id: oda.room_id().to_string(),
                oda_ad,
                gonderen_ad,
                metin,
                avatar_mxc: odalar::avatar_mxc(oda, false).await,
                arama: false,
                istek: true,
                bahsetme: false,
            },
        );
        return;
    }
    let kart = Kart { oda_ad, gonderen_ad, metin, zaman: crate::matrix::arama::simdi_ms(), arama: false, olay_id: String::new(), avatar };
    sistem_bildirimi(client, oda, kart).await;
}

async fn isle(app: AppHandle, bildirim: matrix_sdk::sync::Notification, oda: Room, client: Client, bilinen: BilinenDavetler) {
    // The rules highlight what is addressed to me: my name, a mention, @room. · Kurallar bana seslenileni vurgular: adım, bahsetme, @room.
    let bahsetme = bildirim.actions.iter().any(|a| a.is_highlight());
    let ham = match bildirim.event {
        RawAnySyncOrStrippedTimelineEvent::Sync(ham) => {
            // An answered invite is forgotten, so a later one to the same room counts again. · Yanıtlanan davet unutulur; aynı odaya sonraki davet yine sayılır.
            bilinen.lock().unwrap_or_else(|e| e.into_inner()).retain(|id| client.get_room(id).is_some_and(|o| o.state() == RoomState::Invited));
            ham
        }
        RawAnySyncOrStrippedTimelineEvent::Stripped(ham) => {
            let yeni = bana_davet_mi(&ham, oda.own_user_id()) && bilinen.lock().unwrap_or_else(|e| e.into_inner()).insert(oda.room_id().to_owned());
            if yeni {
                davet_bildir(&app, &oda, &client).await;
            }
            return;
        }
    };
    let Ok(olay) = ham.deserialize() else { return };
    if client.user_id().is_some_and(|ben| ben == olay.sender()) {
        return;
    }
    let AnySyncTimelineEvent::MessageLike(ml) = &olay else { return };
    let (metin, arama) = match ml {
        AnySyncMessageLikeEvent::RoomMessage(m) => match m.as_original() {
            // An edit is not a new message; older servers' rules still ring for it. · Düzenleme yeni mesaj değildir; eski sunucuların kuralları yine de çaldırır.
            Some(o) if matches!(o.content.relates_to, Some(Relation::Replacement(_))) => return,
            Some(o) => (mesaj_metni(&o.content.msgtype), false),
            None => return,
        },
        // Same words as the chat list · Sohbet listesiyle aynı sözler
        AnySyncMessageLikeEvent::Sticker(_) | AnySyncMessageLikeEvent::UnstablePollStart(_) | AnySyncMessageLikeEvent::PollStart(_) => {
            let Some(metin) = odalar::ham_onizleme(&ham) else { return };
            (metin, false)
        }
        // Could not be decrypted (yet): still tell the user something arrived. · Çözülemedi (henüz): yine de bir şey geldiğini söyle.
        AnySyncMessageLikeEvent::RoomEncrypted(_) => (sec("Yeni mesaj", "New message").into(), false),
        AnySyncMessageLikeEvent::CallInvite(c) => {
            let Some(o) = c.as_original() else { return };
            // Stale invite = the ring time is over. · Bayat davet = çalma süresi geçti.
            let zaman: u64 = o.origin_server_ts.0.into();
            if crate::matrix::arama::simdi_ms().saturating_sub(zaman) > u64::from(o.content.lifetime) {
                return;
            }
            (sec("Gelen sesli arama", "Incoming voice call").into(), true)
        }
        _ => return,
    };

    let durum = app.state::<AppState>();
    let oda_id = oda.room_id().to_owned();
    let acik = durum.zamanlar.lock().await.contains_key(&oda_id);
    let (gonderen_ad, uye_avatar) = match oda.get_member_no_sync(olay.sender()).await {
        Ok(Some(u)) => (
            u.display_name().map(str::to_owned).unwrap_or_else(|| olay.sender().localpart().to_owned()),
            u.avatar_url().map(ToOwned::to_owned),
        ),
        _ => (olay.sender().localpart().to_owned(), None),
    };
    let oda_ad = odalar::oda_adi(&oda);
    let zaman: u64 = olay.origin_server_ts().0.into();

    if on_planda(&app) {
        // The user is looking at the app: a banner, unless that room is already open (calls have their own screen).
        // Kullanıcı uygulamaya bakıyor: o oda zaten açık değilse şerit (aramaların kendi ekranı var).
        if !acik && !arama {
            let dm = odalar::dm_mi(&oda).await;
            let _ = app.emit(
                OLAY_UYGULAMA_ICI,
                UygulamaIciBildirim {
                    oda_id: oda_id.to_string(),
                    oda_ad,
                    gonderen_ad,
                    metin,
                    avatar_mxc: odalar::avatar_mxc(&oda, dm).await,
                    arama: false,
                    istek: false,
                    bahsetme,
                },
            );
        }
    } else {
        let kart = Kart { oda_ad, gonderen_ad, metin, zaman, arama, olay_id: olay.event_id().to_string(), avatar: uye_avatar };
        sistem_bildirimi(&client, &oda, kart).await;
    }
}

struct Kart {
    oda_ad: String,
    gonderen_ad: String,
    metin: String,
    zaman: u64,
    arama: bool,
    /// Empty for an invite: there is nothing to reply to or mark as read, so the card gets no buttons.
    /// Davette boş: yanıtlanacak ya da okundu yapılacak bir şey yok; kart düğmesiz olur.
    olay_id: String,
    /// Sender's own avatar · Gönderenin kendi avatarı
    avatar: Option<OwnedMxcUri>,
}

async fn sistem_bildirimi(client: &Client, oda: &Room, kart: Kart) {
    let Kart { oda_ad, gonderen_ad, metin, zaman, arama, olay_id, avatar } = kart;
    let oda_id = oda.room_id().to_string();
    if cfg!(target_os = "android") {
        let (gonderen_avatar, oda_avatar) = bildirim_avatarlari(client, oda, avatar).await;
        let sonuc = tokio::task::spawn_blocking(move || {
            android_jni::bildirim_goster(
                &oda_id,
                &oda_ad,
                &gonderen_ad,
                &metin,
                zaman as i64,
                arama,
                &olay_id,
                gonderen_avatar.as_deref(),
                oda_avatar.as_deref(),
            )
        })
        .await;
        match sonuc {
            Ok(Ok(())) => {}
            Ok(Err(e)) => warn!("bildirim gösterilemedi: {e}"),
            Err(e) => warn!("bildirim görevi çöktü: {e}"),
        }
    } else {
        #[cfg(any(target_os = "linux", windows))]
        {
            let (gonderen_avatar, oda_avatar) = bildirim_avatarlari(client, oda, avatar).await;
            let simge = gonderen_avatar.or(oda_avatar);
            let (baslik, govde) = if oda_ad == gonderen_ad { (oda_ad, metin) } else { (oda_ad, format!("{gonderen_ad}: {metin}")) };
            let _ = tokio::task::spawn_blocking(move || {
                crate::masaustu::bildirim_goster(&oda_id, &baslik, &govde, simge.as_deref())
            })
            .await;
        }
        #[cfg(not(any(target_os = "linux", windows)))]
        let _ = avatar;
    }
}

/// A room was opened here, or read on another device: its system notification is no longer needed.
/// Oda burada açıldı ya da başka cihazda okundu: sistem bildirimi artık gerekmez.
pub fn oda_acildi(oda_id: &str) {
    if cfg!(target_os = "android") {
        android_jni::bildirim_temizle(oda_id);
    }
    #[cfg(any(target_os = "linux", windows))]
    {
        let oda = oda_id.to_owned();
        tauri::async_runtime::spawn_blocking(move || crate::masaustu::bildirim_temizle(&oda));
    }
}

/// Logout or account switch: no notification of the old account may stay (its text, or a reply sent as the next account).
/// Çıkış ya da hesap değişimi: eski hesabın hiçbir bildirimi kalmamalı (metni ya da sonraki hesap adına gönderilen yanıt).
pub fn hepsini_temizle() {
    if cfg!(target_os = "android") {
        android_jni::bildirim_hepsini_temizle();
    }
    #[cfg(any(target_os = "linux", windows))]
    tauri::async_runtime::spawn_blocking(crate::masaustu::bildirim_hepsini_temizle);
}

pub fn izin_var() -> bool {
    #[cfg(windows)]
    return crate::masaustu::bildirim_izni();
    #[cfg(not(windows))]
    if cfg!(target_os = "android") { android_jni::bildirim_izni_var() } else { true }
}

/// Asks for the Android 13+ notification permission and waits (up to two minutes) for the user's answer.
/// Android 13+ bildirim iznini ister ve kullanıcının cevabını bekler (en çok iki dakika).
pub async fn izin_iste() -> bool {
    if !cfg!(target_os = "android") {
        return true;
    }
    if android_jni::bildirim_izni_var() {
        return true;
    }
    if android_jni::bildirim_izni_iste().is_err() {
        return false;
    }
    for _ in 0..480 {
        tokio::time::sleep(std::time::Duration::from_millis(250)).await;
        if android_jni::bildirim_izni_sonuc() != 0 {
            break;
        }
    }
    android_jni::bildirim_izni_var()
}

// ---------------------------------------------------------------------------------------------------------------------
// Entry points called FROM Kotlin (BroadcastReceiver for the notification actions)
// Kotlin'den ÇAĞRILAN giriş noktaları (bildirim eylemleri için BroadcastReceiver)
// ---------------------------------------------------------------------------------------------------------------------

/// Is there a logged-in session in this process? Without one the Kotlin side opens the app instead.
/// Bu süreçte giriş yapmış oturum var mı? Yoksa Kotlin tarafı bunun yerine uygulamayı açar.
fn oturum_var() -> Option<AppHandle> {
    let app = UYGULAMA.get()?;
    let var = app.state::<AppState>().oturum.try_read().map(|o| o.is_some()).unwrap_or(false);
    var.then(|| app.clone())
}

fn kotlin_metin(env: &mut jni::JNIEnv, s: &jni::objects::JString) -> Option<String> {
    env.get_string(s).ok().map(Into::into)
}

/// `YerelKoprusu.yanit(odaId, metin)`: inline reply from the notification. Returns false when no session lives in this process.
/// `YerelKoprusu.yanit(odaId, metin)`: bildirimden satır içi yanıt. Bu süreçte oturum yoksa false döner.
#[no_mangle]
pub extern "system" fn Java_dev_rubyyard_rubychat_YerelKoprusu_yanit(
    mut env: jni::JNIEnv,
    _sinif: jni::objects::JClass,
    oda: jni::objects::JString,
    metin: jni::objects::JString,
) -> jni::sys::jboolean {
    let (Some(oda), Some(metin)) = (kotlin_metin(&mut env, &oda), kotlin_metin(&mut env, &metin)) else { return 0 };
    let Some(app) = oturum_var() else { return 0 };
    tauri::async_runtime::spawn(async move {
        let sonuc: Result<(), String> = async {
            let client = app.state::<AppState>().client().await.map_err(|e| e.to_string())?;
            let id = RoomId::parse(&oda).map_err(|e| e.to_string())?;
            let room = client.get_room(&id).ok_or("oda yok")?;
            let icerik = matrix_sdk::ruma::events::AnyMessageLikeEventContent::RoomMessage(
                matrix_sdk::ruma::events::room::message::RoomMessageEventContent::text_plain(metin.trim()),
            );
            room.send_queue().send(icerik).await.map_err(|e| e.to_string())?;
            Ok(())
        }
        .await;
        match sonuc {
            Ok(()) => info!("bildirimden yanıt kuyruğa alındı"),
            Err(e) => warn!("bildirimden yanıt gönderilemedi: {e}"),
        }
    });
    1
}

/// `YerelKoprusu.okundu(odaId, olayId)`: "Okundu" action. · "Okundu" eylemi.
#[no_mangle]
pub extern "system" fn Java_dev_rubyyard_rubychat_YerelKoprusu_okundu(
    mut env: jni::JNIEnv,
    _sinif: jni::objects::JClass,
    oda: jni::objects::JString,
    olay: jni::objects::JString,
) -> jni::sys::jboolean {
    let (Some(oda), Some(olay)) = (kotlin_metin(&mut env, &oda), kotlin_metin(&mut env, &olay)) else { return 0 };
    let Some(app) = oturum_var() else { return 0 };
    tauri::async_runtime::spawn(async move {
        let sonuc: Sonuc<()> = async {
            let client = app.state::<AppState>().client().await?;
            let olay_id: OwnedEventId = olay.parse()?;
            let room = client.get_room(&RoomId::parse(&oda)?).ok_or(Hata::OdaBulunamadi)?;
            zaman::olaya_kadar_oku(&room, olay_id).await
        }
        .await;
        if let Err(e) = sonuc {
            warn!("bildirimden okundu işaretlenemedi: {e}");
        }
    });
    1
}
