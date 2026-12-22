//! Detailed metadata for a single message (`olay_bilgisi` command): sender, timestamps (including latest edit),
//! read receipts with timestamps, encryption / device verification state, media attributes and reply summary.
//! Tek bir mesajın ayrıntılı üstverisi (`olay_bilgisi` komutu): gönderen, zamanlar (son düzenleme dahil),
//! okuyanlar ve okuma zamanları, şifreleme / cihaz doğrulama durumu, medya ayrıntıları ve yanıt özeti.

use std::sync::Arc;

use matrix_sdk::{
    deserialized_responses::{AlgorithmInfo, EncryptionInfo, VerificationState},
    ruma::{
        events::room::message::MessageType,
        EventId, MilliSecondsSinceUnixEpoch, RoomId, UInt, UserId,
    },
    Room,
};
use matrix_sdk_ui::timeline::{InReplyToDetails, MsgLikeKind, TimelineDetails, TimelineItemContent};
use tauri::State;

use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    matrix::zaman,
    tipler::{CihazDogrulama, OkuyanKisi, OlayBilgisi, YanitBilgisi},
};

fn sayi(v: Option<UInt>) -> Option<u64> {
    v.map(u64::from)
}

trait SifreRef {
    fn sifre_ref(&self) -> &EncryptionInfo;
}
impl SifreRef for EncryptionInfo {
    fn sifre_ref(&self) -> &EncryptionInfo {
        self
    }
}
impl SifreRef for &EncryptionInfo {
    fn sifre_ref(&self) -> &EncryptionInfo {
        self
    }
}
impl SifreRef for Arc<EncryptionInfo> {
    fn sifre_ref(&self) -> &EncryptionInfo {
        self
    }
}
impl SifreRef for &Arc<EncryptionInfo> {
    fn sifre_ref(&self) -> &EncryptionInfo {
        self
    }
}

fn sifre_coz<E: SifreRef>(enc: Option<E>) -> (bool, CihazDogrulama, Option<String>, Option<String>) {
    let Some(enc) = enc else {
        return (false, CihazDogrulama::Sifresiz, None, None);
    };
    let enc = enc.sifre_ref();
    let cihaz_id = enc.sender_device.as_ref().map(|d| d.to_string());
    #[allow(unreachable_patterns)]
    let algoritma = match &enc.algorithm_info {
        AlgorithmInfo::MegolmV1AesSha2 { .. } => Some("m.megolm.v1.aes-sha2".to_owned()),
        _ => None,
    };
    #[allow(unreachable_patterns)]
    let cihaz_dogrulama = match &enc.verification_state {
        VerificationState::Verified => CihazDogrulama::Dogrulandi,
        VerificationState::Unverified(_) => {
            // Known sender device that is not trusted vs. unknown/forwarded device.
            // Bilinen ama doğrulanmamış gönderen cihaz ile bilinmeyen/iletilen cihazı ayır.
            if enc.sender_device.is_some() {
                CihazDogrulama::Dogrulanmadi
            } else {
                CihazDogrulama::Bilinmiyor
            }
        }
        _ => CihazDogrulama::Bilinmiyor,
    };
    (true, cihaz_dogrulama, cihaz_id, algoritma)
}

fn yanit_ozeti(y: &InReplyToDetails) -> YanitBilgisi {
    let olay_id = y.event_id.to_string();
    match &y.event {
        TimelineDetails::Ready(e) => {
            let ad = match &e.sender_profile {
                TimelineDetails::Ready(p) => p.display_name.clone().filter(|a| !a.is_empty()),
                _ => None,
            }
            .unwrap_or_else(|| e.sender.localpart().to_owned());
            YanitBilgisi {
                olay_id,
                gonderen: Some(e.sender.to_string()),
                gonderen_ad: Some(ad),
                metin: zaman::icerik_metni(&e.content),
                yukleniyor: false,
            }
        }
        TimelineDetails::Unavailable | TimelineDetails::Pending => {
            YanitBilgisi { olay_id, gonderen: None, gonderen_ad: None, metin: None, yukleniyor: true }
        }
        TimelineDetails::Error(_) => {
            YanitBilgisi { olay_id, gonderen: None, gonderen_ad: None, metin: None, yukleniyor: false }
        }
    }
}

/// Fallback when the event is not currently in the open timeline: load/fetch the raw event from cache/server.
/// Olay açık zaman çizelgesinde değilse yedek yol: ham olayı önbellekten/sunucudan yükle.
async fn ham_olaydan_kur(oda: &Room, id: &EventId) -> Sonuc<OlayBilgisi> {
    let olay = oda.load_or_fetch_event(id, None).await?;
    let ham = olay.raw();
    let gonderen_str = ham
        .get_field::<String>("sender")
        .ok()
        .flatten()
        .unwrap_or_default();
    let kisi = match UserId::parse(&gonderen_str) {
        Ok(uid) => zaman::kisi_bilgisi(oda, &uid).await,
        Err(_) => crate::tipler::KisiBilgisi {
            id: gonderen_str.clone(),
            ad: gonderen_str.clone(),
            avatar_mxc: None,
        },
    };
    let zaman_ms = ham
        .get_field::<MilliSecondsSinceUnixEpoch>("origin_server_ts")
        .ok()
        .flatten()
        .map(|t| u64::from(t.0))
        .unwrap_or(0);
    let matrix_turu = ham.get_field::<String>("type").ok().flatten();
    let icerik = ham.get_field::<serde_json::Value>("content").ok().flatten();
    let unsigned = ham.get_field::<serde_json::Value>("unsigned").ok().flatten();
    let silindi = unsigned.as_ref().and_then(|u| u.get("redacted_because")).is_some();
    let son_duzenleme_zamani = unsigned
        .as_ref()
        .and_then(|u| u.pointer("/m.relations/m.replace/origin_server_ts"))
        .and_then(|v| v.as_u64());
    let duzenlendi = son_duzenleme_zamani.is_some();

    let mut dosya_adi = None;
    let mut boyut = None;
    let mut genislik = None;
    let mut yukseklik = None;
    let mut sure_ms = None;
    let mut mime = None;
    let mut mesaj_turu = "diger".to_owned();

    if silindi {
        mesaj_turu = "silindi".to_owned();
    } else {
        match matrix_turu.as_deref() {
            Some("m.room.encrypted") => mesaj_turu = "sifre_cozulemedi".to_owned(),
            Some("m.call.invite") => mesaj_turu = "arama".to_owned(),
            Some("org.matrix.msc3381.poll.start") | Some("m.poll.start") => mesaj_turu = "anket".to_owned(),
            Some("m.sticker") => {
                mesaj_turu = "cikartma".to_owned();
                if let Some(c) = icerik.as_ref() {
                    dosya_adi = c.get("body").and_then(|v| v.as_str()).map(str::to_owned);
                    if let Some(i) = c.get("info") {
                        boyut = i.get("size").and_then(|v| v.as_u64());
                        genislik = i.get("w").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok());
                        yukseklik = i.get("h").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok());
                        mime = i.get("mimetype").and_then(|v| v.as_str()).map(str::to_owned);
                    }
                }
            }
            Some("m.room.message") => {
                let msgtype = icerik.as_ref().and_then(|c| c.get("msgtype")).and_then(|v| v.as_str());
                mesaj_turu = match msgtype {
                    Some("m.image") => "resim",
                    Some("m.video") => "video",
                    Some("m.audio") => "ses",
                    Some("m.file") => "dosya",
                    Some("m.text") | Some("m.notice") | Some("m.emote") => "metin",
                    _ => "diger",
                }
                .to_owned();
                if matches!(msgtype, Some("m.image" | "m.video" | "m.audio" | "m.file")) {
                    if let Some(c) = icerik.as_ref() {
                        dosya_adi = c
                            .get("filename")
                            .or_else(|| c.get("body"))
                            .and_then(|v| v.as_str())
                            .map(str::to_owned);
                        if let Some(i) = c.get("info") {
                            boyut = i.get("size").and_then(|v| v.as_u64());
                            genislik = i.get("w").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok());
                            yukseklik = i.get("h").and_then(|v| v.as_u64()).and_then(|v| u32::try_from(v).ok());
                            sure_ms = i.get("duration").and_then(|v| v.as_u64());
                            mime = i.get("mimetype").and_then(|v| v.as_str()).map(str::to_owned);
                        }
                    }
                }
            }
            _ => {}
        }
    }

    let (mut sifreli, mut cihaz_dogrulama, cihaz_id, algoritma) = sifre_coz(olay.encryption_info());
    if mesaj_turu == "sifre_cozulemedi" {
        sifreli = true;
        cihaz_dogrulama = CihazDogrulama::Bilinmiyor;
    }

    let yanit = icerik
        .as_ref()
        .and_then(|c| c.pointer("/m.relates_to/m.in_reply_to/event_id"))
        .and_then(|v| v.as_str())
        .map(|eid| YanitBilgisi {
            olay_id: eid.to_owned(),
            gonderen: None,
            gonderen_ad: None,
            metin: None,
            yukleniyor: false,
        });

    Ok(OlayBilgisi {
        olay_id: id.to_string(),
        gonderen: kisi.id,
        gonderen_ad: kisi.ad,
        gonderen_avatar_mxc: kisi.avatar_mxc,
        zaman: zaman_ms,
        duzenlendi,
        son_duzenleme_zamani,
        sifreli,
        cihaz_dogrulama,
        cihaz_id,
        algoritma,
        mesaj_turu,
        matrix_turu,
        dosya_adi,
        boyut,
        genislik,
        yukseklik,
        sure_ms,
        mime,
        yanit,
        okuyanlar: Vec::new(),
    })
}

/// Returns rich metadata for a single message (prefers the open timeline for live read receipts & edit info;
/// falls back to the room cache/server if the event is not currently loaded).
/// Tek bir mesaj için ayrıntılı bilgi döndürür (canlı okundu bilgisi ve düzenleme zamanı için açık çizelgeyi yeğler;
/// olay yüklü değilse oda önbelleği/sunucusuna düşer).
#[tauri::command]
pub async fn olay_bilgisi(durum: State<'_, AppState>, oda_id: String, olay_id: String) -> Sonuc<OlayBilgisi> {
    let client = durum.client().await?;
    let rid = RoomId::parse(&oda_id)?;
    let oda = client.get_room(&rid).ok_or(Hata::OdaBulunamadi)?;
    let eid = EventId::parse(&olay_id)?;

    let yuklu = match zaman::gosterilen_zaman(&durum, &oda_id).await {
        Ok(z) => z.item_by_event_id(&eid).await,
        Err(_) => None,
    };

    let Some(o) = yuklu else {
        return ham_olaydan_kur(&oda, &eid).await;
    };

    let ben = oda.own_user_id().to_owned();
    let gonderen_id = o.sender().to_owned();
    let gonderen_kisi = zaman::kisi_bilgisi(&oda, &gonderen_id).await;

    let matrix_turu = o
        .original_json()
        .and_then(|r| r.get_field::<String>("type").ok().flatten());

    let mut duzenlendi = false;
    let mut dosya_adi = None;
    let mut boyut = None;
    let mut genislik = None;
    let mut yukseklik = None;
    let mut sure_ms = None;
    let mut mime = None;
    let mut yanit = None;

    let mesaj_turu = match o.content() {
        TimelineItemContent::CallInvite => "arama",
        TimelineItemContent::MsgLike(m) => {
            yanit = m.in_reply_to.as_ref().map(yanit_ozeti);
            match &m.kind {
                MsgLikeKind::Message(mesaj) => {
                    duzenlendi = mesaj.is_edited();
                    match mesaj.msgtype() {
                        MessageType::Image(c) => {
                            let i = c.info.as_deref();
                            dosya_adi = Some(c.filename().to_owned());
                            boyut = sayi(i.and_then(|x| x.size));
                            genislik = sayi(i.and_then(|x| x.width)).and_then(|v| u32::try_from(v).ok());
                            yukseklik = sayi(i.and_then(|x| x.height)).and_then(|v| u32::try_from(v).ok());
                            mime = i.and_then(|x| x.mimetype.clone());
                            "resim"
                        }
                        MessageType::Video(c) => {
                            let i = c.info.as_deref();
                            dosya_adi = Some(c.filename().to_owned());
                            boyut = sayi(i.and_then(|x| x.size));
                            genislik = sayi(i.and_then(|x| x.width)).and_then(|v| u32::try_from(v).ok());
                            yukseklik = sayi(i.and_then(|x| x.height)).and_then(|v| u32::try_from(v).ok());
                            sure_ms = i.and_then(|x| x.duration).map(|d| d.as_millis() as u64);
                            mime = i.and_then(|x| x.mimetype.clone());
                            "video"
                        }
                        MessageType::Audio(c) => {
                            let i = c.info.as_deref();
                            dosya_adi = Some(c.filename().to_owned());
                            boyut = sayi(i.and_then(|x| x.size));
                            sure_ms = i.and_then(|x| x.duration).map(|d| d.as_millis() as u64);
                            mime = i.and_then(|x| x.mimetype.clone());
                            "ses"
                        }
                        MessageType::File(c) => {
                            let i = c.info.as_deref();
                            dosya_adi = Some(c.filename().to_owned());
                            boyut = sayi(i.and_then(|x| x.size));
                            mime = i.and_then(|x| x.mimetype.clone());
                            "dosya"
                        }
                        MessageType::Text(_) | MessageType::Notice(_) | MessageType::Emote(_) => "metin",
                        _ => "diger",
                    }
                }
                MsgLikeKind::Sticker(s) => {
                    let i = &s.content().info;
                    dosya_adi = Some(s.content().body.clone());
                    boyut = sayi(i.size);
                    genislik = sayi(i.width).and_then(|v| u32::try_from(v).ok());
                    yukseklik = sayi(i.height).and_then(|v| u32::try_from(v).ok());
                    mime = i.mimetype.clone();
                    "cikartma"
                }
                MsgLikeKind::Poll(_) => "anket",
                MsgLikeKind::Redacted => "silindi",
                MsgLikeKind::UnableToDecrypt(_) => "sifre_cozulemedi",
                _ => "diger",
            }
        }
        _ => "diger",
    }
    .to_owned();

    // Latest edit timestamp from the SDK's aggregated edit event, falling back to unsigned.m.relations.m.replace.
    // Son düzenleme zamanı SDK'nın topladığı düzenleme olayından, yoksa unsigned.m.relations.m.replace'ten alınır.
    let son_duzenleme_zamani = if duzenlendi {
        o.latest_edit_json()
            .and_then(|r| r.get_field::<MilliSecondsSinceUnixEpoch>("origin_server_ts").ok().flatten())
            .map(|t| u64::from(t.0))
            .or_else(|| {
                o.original_json()
                    .and_then(|r| r.get_field::<serde_json::Value>("unsigned").ok().flatten())
                    .and_then(|u| u.pointer("/m.relations/m.replace/origin_server_ts").and_then(|v| v.as_u64()))
            })
    } else {
        None
    };

    let (mut sifreli, mut cihaz_dogrulama, cihaz_id, algoritma) = sifre_coz(o.encryption_info());
    if mesaj_turu == "sifre_cozulemedi" {
        sifreli = true;
        cihaz_dogrulama = CihazDogrulama::Bilinmiyor;
    }

    // Collect every reader on this event (excluding own account and message sender) with their receipt timestamp.
    // Bu olaydaki tüm okuyanları (kendi hesabım ve mesajı gönderen hariç) okuma zaman damgalarıyla topla.
    let mut okuyanlar: Vec<OkuyanKisi> = Vec::new();
    for (uid, makbuz) in o.read_receipts() {
        if *uid == ben || *uid == gonderen_id {
            continue;
        }
        let k = zaman::kisi_bilgisi(&oda, uid).await;
        okuyanlar.push(OkuyanKisi {
            id: k.id,
            ad: k.ad,
            avatar_mxc: k.avatar_mxc,
            zaman: makbuz.ts.map(|t| u64::from(t.0)),
        });
    }
    // Newest read receipts first, then alphabetical by display name. · En son okuyanlar önce, sonra ada göre alfabetik.
    okuyanlar.sort_by(|a, b| b.zaman.cmp(&a.zaman).then_with(|| a.ad.cmp(&b.ad)));

    Ok(OlayBilgisi {
        olay_id: o.event_id().map(|e| e.to_string()).unwrap_or(olay_id),
        gonderen: gonderen_kisi.id,
        gonderen_ad: gonderen_kisi.ad,
        gonderen_avatar_mxc: gonderen_kisi.avatar_mxc,
        zaman: u64::from(o.timestamp().0),
        duzenlendi,
        son_duzenleme_zamani,
        sifreli,
        cihaz_dogrulama,
        cihaz_id,
        algoritma,
        mesaj_turu,
        matrix_turu,
        dosya_adi,
        boyut,
        genislik,
        yukseklik,
        sure_ms,
        mime,
        yanit,
        okuyanlar,
    })
}
