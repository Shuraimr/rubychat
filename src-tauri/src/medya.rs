//! `medya` URI scheme: serves Matrix avatar thumbnails to the webview as normal images.
//! `medya` URI şeması: Matrix avatar küçük resimlerini webview'e sıradan resim olarak sunar.
//!
//! URL: `medya://localhost/<server>/<mediaId>?b=96` (Android/Windows: `http://medya.localhost/...`).
//! The SDK downloads the thumbnail (cropped square, `b` px, 32..512; whole up to 1024 with `o=1`) and keeps it in its media cache on disk.
//! Adres: `medya://localhost/<sunucu>/<medyaId>?b=96` (Android/Windows: `http://medya.localhost/...`).
//! SDK küçük resmi indirir (kare kırpılmış, `b` px, 32..512; `o=1` ile bütün hâlde 1024'e dek) ve diskteki medya önbelleğinde tutar.

use matrix_sdk::{
    media::{MediaFormat, MediaRequestParameters, MediaThumbnailSettings},
    ruma::{
        api::client::media::get_content_thumbnail::v3::Method, events::room::MediaSource, OwnedMxcUri,
    },
};
use tauri::{http::{HeaderValue, Request, Response}, AppHandle, Manager};
use std::sync::{Arc, Mutex};

use crate::durum::AppState;

fn yanit(kod: u16, tur: &str, govde: Vec<u8>) -> Response<Vec<u8>> {
    Response::builder()
        .status(kod)
        .header("Content-Type", tur)
        .header("Cache-Control", "private, max-age=86400")
        .body(govde)
        .unwrap_or_else(|_| Response::new(Vec::new()))
}

/// Guess the image type from magic bytes (the server may send anything, and other clients often leave the mimetype out).
/// Sihirli baytlardan resim türünü tahmin et (sunucu her şeyi gönderebilir, başka istemciler de mimetype'ı çoğu zaman yazmaz).
fn tur_bul(b: &[u8]) -> &'static str {
    if b.starts_with(&[0x89, b'P', b'N', b'G']) {
        "image/png"
    } else if b.starts_with(&[0xFF, 0xD8]) {
        "image/jpeg"
    } else if b.starts_with(b"GIF8") {
        "image/gif"
    } else if b.len() > 12 && &b[0..4] == b"RIFF" && &b[8..12] == b"WEBP" {
        "image/webp"
    } else if b.len() > 12 && &b[4..8] == b"ftyp" && matches!(&b[8..12], b"avif" | b"avis") {
        "image/avif"
    } else if b.starts_with(b"BM") {
        "image/bmp"
    } else if b.starts_with(&[0, 0, 1, 0]) {
        "image/x-icon"
    } else if svg_mi(b) {
        "image/svg+xml"
    } else {
        "application/octet-stream"
    }
}

/// SVG is text: an `<svg` tag near the start (after an optional XML header, comments or a BOM).
/// SVG metindir: başa yakın bir `<svg` etiketi (isteğe bağlı XML başlığı, yorumlar ya da BOM'dan sonra).
fn svg_mi(b: &[u8]) -> bool {
    let bas = &b[..b.len().min(2048)];
    let Ok(metin) = std::str::from_utf8(bas).or_else(|e| std::str::from_utf8(&bas[..e.valid_up_to()])) else { return false };
    let metin = metin.trim_start_matches('\u{feff}').trim_start();
    metin.starts_with('<') && metin.to_ascii_lowercase().contains("<svg")
}

/// SVG answers carry a policy that forbids scripts and outside loads: an `<img>` never runs them anyway, and even a file opened
/// directly can then never run code in the app's origin.
/// SVG yanıtları betikleri ve dış yüklemeleri yasaklayan bir politika taşır: `<img>` onları zaten çalıştırmaz; doğrudan açılan
/// bir dosya bile böylece uygulamanın kökeninde kod çalıştıramaz.
const SVG_POLITIKA: &str = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox";

/// Only plain id characters: keeps weird input out of the mxc URI. · Yalnızca düz kimlik karakterleri: tuhaf girdi mxc adresine girmesin.
fn temiz(s: &str) -> bool {
    !s.is_empty() && s.len() < 256 && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.' | ':'))
}

/// Magic-byte guess for videos (used when the event carries no mimetype). · Video için sihirli bayt tahmini (olayda mimetype yoksa).
fn video_tur_bul(b: &[u8]) -> Option<&'static str> {
    // AVIF / HEIF share the MP4 box layout; their brands are pictures, not videos. · AVIF / HEIF MP4 kutu düzenini paylaşır; markaları video değil resimdir.
    if b.len() > 12 && &b[4..8] == b"ftyp" && !matches!(&b[8..12], b"avif" | b"avis" | b"heic" | b"heix" | b"mif1" | b"msf1") {
        Some("video/mp4")
    } else if b.starts_with(&[0x1A, 0x45, 0xDF, 0xA3]) {
        Some("video/webm")
    } else {
        None
    }
}

enum DosyaGovdesi {
    /// Owned freshly fetched bytes: moved into a 200 response with zero copy, and only wrapped in `Arc` + cached on Range requests.
    /// Yeni indirilmiş sahiplenilen baytlar: 200 yanıtına sıfır kopyayla taşınır, yalnızca Range isteklerinde `Arc`'a alınıp önbelleklenir.
    Tek(Vec<u8>),
    Paylasilan(Arc<Vec<u8>>),
}

impl DosyaGovdesi {
    fn as_slice(&self) -> &[u8] {
        match self {
            Self::Tek(b) => b.as_slice(),
            Self::Paylasilan(b) => b.as_slice(),
        }
    }
}

/// `medya://localhost/m/<id>`: a full media file or a message thumbnail registered by the timeline mapper (see `durum::MedyaKayit`).
/// Works for encrypted media too (the SDK decrypts with the `EncryptedFile` it finds in the registry) and answers `Range`
/// requests, which the Android video player needs for seeking.
/// `medya://localhost/m/<id>`: zaman çizelgesi eşleyicisinin kaydettiği tam medya dosyası ya da mesaj küçük resmi (bkz. `durum::MedyaKayit`).
/// Şifreli medyada da çalışır (SDK, kayıttaki `EncryptedFile` ile çözer) ve Android video oynatıcının sarma için istediği `Range`
/// isteklerini yanıtlar.
async fn kayitli_sun(app: &AppHandle, istek: &Request<Vec<u8>>, id: &str) -> Response<Vec<u8>> {
    let state = app.state::<AppState>();
    let kayit = state.medya_kaynaklari.lock().ok().and_then(|k| k.harita.get(id).cloned());
    let Some(kayit) = kayit else { return yanit(404, "text/plain", vec![]) };
    let Ok(client) = state.client().await else { return yanit(401, "text/plain", vec![]) };
    let govde = match son_dosya_al(id) {
        Some(b) => DosyaGovdesi::Paylasilan(b),
        None => {
            let params = MediaRequestParameters { source: kayit.kaynak, format: MediaFormat::File };
            match client.media().get_media_content(&params, true).await {
                Ok(b) => DosyaGovdesi::Tek(b),
                Err(_) => return yanit(404, "text/plain", vec![]),
            }
        }
    };
    let dilim = govde.as_slice();
    let tur = kayit
        .mime
        .as_deref()
        .filter(|m| !m.is_empty() && *m != "application/octet-stream")
        .or_else(|| video_tur_bul(dilim))
        .unwrap_or_else(|| tur_bul(dilim))
        .to_owned();
    let politika = (tur == "image/svg+xml").then_some(SVG_POLITIKA);
    let toplam = dilim.len();
    // "bytes=START-END" (END optional). Anything else = send the whole body. · "bytes=BAŞ-SON" (SON isteğe bağlı). Başka her şey = tamamını gönder.
    let aralik = istek
        .headers()
        .get("range")
        .and_then(|v| v.to_str().ok())
        .and_then(|v| v.strip_prefix("bytes="))
        .and_then(|v| v.split(',').next())
        .and_then(|v| {
            let (a, b) = v.split_once('-')?;
            let (a, b) = (a.trim(), b.trim());
            // "bytes=-N" = the last N bytes (players ask for the end of an MP4 this way). · "bytes=-N" = son N bayt (oynatıcılar MP4'ün sonunu böyle ister).
            if a.is_empty() {
                let n: usize = b.parse().ok()?;
                return Some((toplam.saturating_sub(n), toplam.saturating_sub(1)));
            }
            let bas: usize = a.parse().ok()?;
            // An open end gets a slice, not the rest of a possibly huge file; the player asks for the next one.
            // Açık uç bir dilim alır, olası dev dosyanın kalanını değil; oynatıcı sonrakini ister.
            let son: usize = if b.is_empty() { bas.saturating_add(ACIK_UC_DILIM - 1) } else { b.parse().ok()? };
            Some((bas, son.min(toplam.saturating_sub(1))))
        });
    match aralik {
        Some((bas, son)) if bas <= son && bas < toplam => {
            let parca = govde.as_slice()[bas..=son].to_vec();
            // Cache only Range-served files (video/audio seeking): plain images skip `SON_DOSYA` so they neither copy nor evict a playing video.
            // Yalnızca Range ile sunulan dosyaları (video/ses sarma) önbellekle: düz resimler `SON_DOSYA`'ya girmez; hem kopya oluşmaz hem oynayan video atılmaz.
            if let DosyaGovdesi::Tek(b) = govde {
                son_dosya_koy(id, Arc::new(b));
            }
            let mut r = Response::builder().status(206);
            if let Some(p) = politika {
                r = r.header("Content-Security-Policy", p);
            }
            r.header("Content-Type", tur)
                .header("Accept-Ranges", "bytes")
                .header("Content-Range", format!("bytes {bas}-{son}/{toplam}"))
                .header("Cache-Control", "private, max-age=86400")
                .body(parca)
                .unwrap_or_else(|_| Response::new(Vec::new()))
        }
        Some(_) => Response::builder()
            .status(416)
            .header("Content-Range", format!("bytes */{toplam}"))
            .body(Vec::new())
            .unwrap_or_else(|_| Response::new(Vec::new())),
        None => {
            let baytlar = match govde {
                DosyaGovdesi::Tek(b) => b,
                DosyaGovdesi::Paylasilan(b) => Arc::unwrap_or_clone(b),
            };
            let mut r = Response::builder().status(200);
            if let Some(p) = politika {
                r = r.header("Content-Security-Policy", p);
            }
            r.header("Content-Type", tur)
                .header("Accept-Ranges", "bytes")
                .header("Cache-Control", "private, max-age=86400")
                .body(baytlar)
                .unwrap_or_else(|_| Response::new(Vec::new()))
        }
    }
}

/// Size of the answer to an open-ended range · Açık uçlu aralığa verilen yanıtın boyu
const ACIK_UC_DILIM: usize = 4 * 1024 * 1024;

/// The last whole file served, decrypted. A video player asks for many ranges of the same file; without this every one of
/// them would read and decrypt the whole file again (twice its size in memory each time). Emptied at logout.
/// Sunulan son tam dosya, çözülmüş hâlde. Video oynatıcı aynı dosyadan çok sayıda aralık ister; bu olmasa her biri dosyanın
/// tamamını yeniden okuyup çözerdi (her seferinde boyunun iki katı bellek). Çıkışta boşaltılır.
static SON_DOSYA: Mutex<Option<(String, Arc<Vec<u8>>)>> = Mutex::new(None);

fn son_dosya_al(id: &str) -> Option<Arc<Vec<u8>>> {
    let s = SON_DOSYA.lock().unwrap_or_else(|e| e.into_inner());
    s.as_ref().filter(|(i, _)| i == id).map(|(_, b)| b.clone())
}

fn son_dosya_koy(id: &str, b: Arc<Vec<u8>>) {
    *SON_DOSYA.lock().unwrap_or_else(|e| e.into_inner()) = Some((id.to_owned(), b));
}

/// Forgets the decrypted file (logout, account switch). · Çözülmüş dosyayı unutur (çıkış, hesap değişimi).
pub fn temizle() {
    *SON_DOSYA.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

fn kendi_kokenimiz(k: &str) -> bool {
    matches!(k, "tauri://localhost" | "http://tauri.localhost" | "https://tauri.localhost")
}

pub async fn sun(app: &AppHandle, istek: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let parcalar: Vec<&str> = istek.uri().path().trim_matches('/').split('/').collect();
    if let ["m", id] = parcalar[..] {
        if !temiz(id) {
            return yanit(400, "text/plain", vec![]);
        }
        return kayitli_sun(app, &istek, id).await;
    }
    let [sunucu, medya_id] = parcalar[..] else { return yanit(400, "text/plain", vec![]) };
    if !temiz(sunucu) || !temiz(medya_id) {
        return yanit(400, "text/plain", vec![]);
    }
    // `o=1`: keep the aspect ratio (custom emoji, stickers, a picture opened full screen) instead of the square crop avatars use.
    // `o=1`: avatarların kullandığı kare kırpma yerine en-boy oranını koru (özel emoji, çıkartma, tam ekran açılan resim).
    let olcekle = istek.uri().query().is_some_and(|q| q.split('&').any(|p| p == "o=1"));
    let boyut = istek
        .uri()
        .query()
        .and_then(|q| q.split('&').find_map(|p| p.strip_prefix("b=")))
        .and_then(|v| v.parse::<u32>().ok())
        .unwrap_or(96)
        .clamp(32, if olcekle { 1024 } else { 512 });
    let Ok(client) = app.state::<AppState>().client().await else { return yanit(401, "text/plain", vec![]) };
    let params = MediaRequestParameters {
        source: MediaSource::Plain(OwnedMxcUri::from(format!("mxc://{sunucu}/{medya_id}"))),
        format: MediaFormat::Thumbnail(MediaThumbnailSettings::with_method(if olcekle { Method::Scale } else { Method::Crop }, boyut.into(), boyut.into())),
    };
    // The room backdrop reads the thumbnail's colours from a canvas, which needs this permission. It goes to our own page only: the call
    // screen and video players are other origins and must not read pictures.
    // Oda zemini küçük resmin renklerini tuvalden okur; bunun için bu izin gerekir. Yalnızca kendi sayfamıza verilir: arama ekranı ve
    // video oynatıcılar başka kökendir, resimleri okuyamamalı.
    let koken = istek.headers().get("origin").filter(|k| k.to_str().is_ok_and(kendi_kokenimiz)).cloned();
    match client.media().get_media_content(&params, true).await {
        Ok(bayt) => {
            let mut y = yanit(200, tur_bul(&bayt), bayt);
            y.headers_mut().insert("Vary", HeaderValue::from_static("Origin"));
            if let Some(k) = koken {
                y.headers_mut().insert("Access-Control-Allow-Origin", k);
            }
            y
        }
        Err(_) => yanit(404, "text/plain", vec![]),
    }
}
