//! Room Info › Media, files and links gallery: walks room history backwards through `/messages`
//! and returns paginated matches (media sources are registered via `medya::esle` so the viewer can load them).
//! Oda bilgisi › Medya, dosya ve bağlantı galerisi: oda geçmişini `/messages` ile geriye tarar
//! ve sayfalanmış eşleşmeleri döndürür (medya kaynakları görüntüleyicinin açabilmesi için `medya::esle` ile kaydedilir).

use std::collections::HashMap;

use matrix_sdk::{
    room::MessagesOptions,
    ruma::{
        events::room::message::{MessageType, RoomMessageEventContent},
        MilliSecondsSinceUnixEpoch, RoomId, UserId,
    },
    Room,
};
use tauri::{AppHandle, State};

use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    matrix::medya,
    tipler::{GaleriOgesi, GaleriSayfasi},
};

/// Events fetched per `/messages` request · Her `/messages` isteğinde çekilen olay sayısı
const SAYFA_BOYU: u32 = 100;
/// Maximum `/messages` requests per command call so sparse rooms do not block the UI · Seyrek odalar arayüzü kilitlemesin diye çağrı başına en fazla `/messages` isteği
const EN_COK_ISTEK: usize = 5;
/// Stop paginating once at least this many matching items are collected · En az bu kadar eşleşen öğe toplanınca sayfalamayı durdur
const HEDEF_OGE: usize = 60;
/// Snippet length for the message text accompanying a link · Bağlantının geçtiği mesaj metni için özet uzunluğu
const BAGLANTI_OZET_SINIRI: usize = 120;

#[derive(Clone, Copy)]
enum GaleriTuru {
    Medya,
    Dosya,
    Baglanti,
}

/// Resolves a sender's room display name from local state (no network), falling back to the full user id.
/// Gönderenin oda içi görünen adını yerel durumdan (ağa çıkmadan) çözer; yoksa kullanıcı kimliğine düşer.
async fn gonderen_adi(oda: &Room, gonderen: &str, adlar: &mut HashMap<String, String>) -> String {
    if let Some(ad) = adlar.get(gonderen) {
        return ad.clone();
    }
    let ad = match UserId::parse(gonderen) {
        Ok(uid) => oda
            .get_member_no_sync(&uid)
            .await
            .ok()
            .flatten()
            .and_then(|m| m.display_name().map(str::to_owned))
            .filter(|a| !a.trim().is_empty())
            .unwrap_or_else(|| gonderen.to_owned()),
        Err(_) => gonderen.to_owned(),
    };
    adlar.insert(gonderen.to_owned(), ad.clone());
    ad
}

/// Scans plain text for `http://` / `https://` links and strips trailing punctuation (`.,;:!?)`).
/// Düz metinde `http://` / `https://` bağlantılarını tarar ve sondaki noktalama işaretlerini (`.,;:!?)`) atar.
fn baglantilari_bul(metin: &str) -> Vec<String> {
    let mut sonuc = Vec::new();
    let mut kalan = metin;
    while let Some(pos) = kalan.find("http://").into_iter().chain(kalan.find("https://")).min() {
        let bas = &kalan[pos..];
        let son = bas
            .find(|c: char| c.is_whitespace() || matches!(c, '<' | '>' | '"' | '\''))
            .unwrap_or(bas.len());
        let aday = &bas[..son];
        let temiz = aday.trim_end_matches(|c| matches!(c, '.' | ',' | ';' | ':' | '!' | '?' | ')'));
        let govde = temiz
            .strip_prefix("https://")
            .or_else(|| temiz.strip_prefix("http://"))
            .unwrap_or("");
        if !govde.is_empty() && !govde.starts_with('/') {
            sonuc.push(temiz.to_owned());
        }
        kalan = &bas[son..];
    }
    sonuc
}

/// Paginates room history backwards for media (`Image`/`Video`), files (`File`/`Audio`), or links (`Text`/`Notice`).
/// Stops after at most 5 requests or once at least 60 matching items are collected; `sonraki: None` means history ended.
/// Oda geçmişini medya (`Image`/`Video`), dosya (`File`/`Audio`) ya da bağlantılar (`Text`/`Notice`) için geriye sayfalar.
/// En çok 5 istek ya da en az 60 eşleşen öğe toplanınca durur; `sonraki: None` geçmişin bittiğini gösterir.
#[tauri::command]
pub async fn oda_galerisi(
    app: AppHandle,
    durum: State<'_, AppState>,
    oda_id: String,
    tur: String,
    sonraki: Option<String>,
) -> Sonuc<GaleriSayfasi> {
    let secilen = match tur.as_str() {
        "medya" => GaleriTuru::Medya,
        "dosya" => GaleriTuru::Dosya,
        "baglanti" => GaleriTuru::Baglanti,
        _ => return Err(Hata::Diger(format!("geçersiz galeri türü: {tur}"))),
    };

    let client = durum.client().await?;
    let id = RoomId::parse(&oda_id)?;
    let oda = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;

    let mut ogeler = Vec::new();
    let mut imlec = sonraki;
    let mut adlar: HashMap<String, String> = HashMap::new();

    for _ in 0..EN_COK_ISTEK {
        let mut secenek = MessagesOptions::backward();
        secenek.limit = SAYFA_BOYU.into();
        secenek.from = imlec.take();
        let sayfa = oda.messages(secenek).await?;

        for olay in &sayfa.chunk {
            let ham = olay.raw();
            // The SDK decrypts encrypted room messages in place; undecrypted events stay `m.room.encrypted` and are skipped here.
            // SDK şifreli oda mesajlarını yerinde çözer; çözülemeyen olaylar `m.room.encrypted` olarak kalır ve burada atlanır.
            if ham.get_field::<String>("type").ok().flatten().as_deref() != Some("m.room.message") {
                continue;
            }
            // Skip redacted (deleted) events · Silinmiş (redacted) olayları atla
            if let Ok(Some(unsigned)) = ham.get_field::<serde_json::Value>("unsigned") {
                if unsigned.get("redacted_because").is_some() {
                    continue;
                }
            }
            // Skip empty redacted content and replacement edit events (`m.replace`) so links/media are not duplicated.
            // Boş silinmiş içeriği ve düzenleme olaylarını (`m.replace`) atla; bağlantılar/medya yinelenmesin.
            let Ok(Some(icerik_json)) = ham.get_field::<serde_json::Value>("content") else {
                continue;
            };
            if icerik_json.as_object().is_none_or(|o| o.is_empty()) {
                continue;
            }
            if icerik_json.pointer("/m.relates_to/rel_type").and_then(|r| r.as_str()) == Some("m.replace") {
                continue;
            }

            let Ok(Some(icerik)) = ham.get_field::<RoomMessageEventContent>("content") else {
                continue;
            };
            let Some(olay_id) = ham.get_field::<String>("event_id").ok().flatten() else {
                continue;
            };
            let Some(gonderen) = ham.get_field::<String>("sender").ok().flatten() else {
                continue;
            };
            let Some(zaman) = ham
                .get_field::<MilliSecondsSinceUnixEpoch>("origin_server_ts")
                .ok()
                .flatten()
                .map(|t| u64::from(t.0))
            else {
                continue;
            };

            match secilen {
                GaleriTuru::Medya => {
                    if !matches!(icerik.msgtype, MessageType::Image(_) | MessageType::Video(_)) {
                        continue;
                    }
                    let Some((_, aciklama, bilgi)) = medya::esle(&app, &icerik.msgtype, None) else {
                        continue;
                    };
                    let gonderen_ad = gonderen_adi(&oda, &gonderen, &mut adlar).await;
                    ogeler.push(GaleriOgesi {
                        olay_id,
                        zaman,
                        gonderen_ad,
                        medya: Some(bilgi),
                        baglanti: None,
                        metin: aciklama,
                    });
                }
                GaleriTuru::Dosya => {
                    if !matches!(icerik.msgtype, MessageType::File(_) | MessageType::Audio(_)) {
                        continue;
                    }
                    let Some((_, aciklama, bilgi)) = medya::esle(&app, &icerik.msgtype, None) else {
                        continue;
                    };
                    let gonderen_ad = gonderen_adi(&oda, &gonderen, &mut adlar).await;
                    ogeler.push(GaleriOgesi {
                        olay_id,
                        zaman,
                        gonderen_ad,
                        medya: Some(bilgi),
                        baglanti: None,
                        metin: aciklama,
                    });
                }
                GaleriTuru::Baglanti => {
                    let govde = match &icerik.msgtype {
                        MessageType::Text(t) => t.body.as_str(),
                        MessageType::Notice(n) => n.body.as_str(),
                        _ => continue,
                    };
                    let baglantilar = baglantilari_bul(govde);
                    if baglantilar.is_empty() {
                        continue;
                    }
                    let gonderen_ad = gonderen_adi(&oda, &gonderen, &mut adlar).await;
                    let ozet: String = govde.trim().chars().take(BAGLANTI_OZET_SINIRI).collect();
                    let metin = (!ozet.is_empty()).then_some(ozet);
                    for adres in baglantilar {
                        ogeler.push(GaleriOgesi {
                            olay_id: olay_id.clone(),
                            zaman,
                            gonderen_ad: gonderen_ad.clone(),
                            medya: None,
                            baglanti: Some(adres),
                            metin: metin.clone(),
                        });
                    }
                }
            }
        }

        if sayfa.end.is_none() || sayfa.chunk.is_empty() {
            imlec = None;
            break;
        }
        imlec = sayfa.end;
        if ogeler.len() >= HEDEF_OGE {
            break;
        }
    }

    Ok(GaleriSayfasi { ogeler, sonraki: imlec })
}
