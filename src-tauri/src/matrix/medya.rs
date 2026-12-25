//! Media messages: mapping SDK content to the UI, and sending photos / videos / files.
//! Medya mesajları: SDK içeriğini arayüze eşleme ve fotoğraf / video / dosya gönderme.
//!
//! Flow (see docs/MIMARI.md "Medya"): the webview prepares the bytes (image: canvas re-encode; video: native Media3 transcode),
//! writes them to the app cache in base64 chunks (`parca_yaz`), then `gonder` queues the attachment through the SDK send queue
//! (`Timeline::send_attachment(..).use_send_queue()`), which gives a local echo with upload progress and encrypts in encrypted rooms.
//! Akış (bkz. docs/MIMARI.md "Medya"): webview baytları hazırlar (resim: canvas ile yeniden kodlama; video: yerel Media3 dönüşümü),
//! base64 parçalarıyla uygulama önbelleğine yazar (`parca_yaz`), sonra `gonder` eki SDK gönderim kuyruğuyla sıraya koyar
//! (`Timeline::send_attachment(..).use_send_queue()`); bu, yükleme ilerlemeli yerel yankı verir ve şifreli odalarda şifreler.

use std::{
    collections::hash_map::DefaultHasher,
    hash::{Hash, Hasher},
    io::Write,
    path::PathBuf,
    sync::Arc,
    time::Duration,
};

use base64::Engine;
use matrix_sdk::{
    attachment::{AttachmentInfo, BaseFileInfo, BaseImageInfo, BaseVideoInfo, Thumbnail},
    media::MediaEventContent,
    ruma::{
        events::room::{
            message::{MessageType, TextMessageEventContent},
            MediaSource,
        },
        RoomId, UInt,
    },
    Client,
};
use matrix_sdk_ui::timeline::{AttachmentConfig, AttachmentSource, RoomExt, Timeline};
use tauri::{AppHandle, Emitter, Manager};
use tracing::{info, warn};

use crate::{
    dil::sec,
    android_jni,
    durum::{AppState, MedyaKaynagi},
    hata::{Hata, Sonuc},
    tipler::{
        AkilliVideoIstegi, AkilliVideoSonucu, MedyaAsama, MedyaBilgisi, MedyaGonderIstegi, MedyaIlerleme, MedyaIlerlemeOlayi, MedyaTuru,
        VideoSikistirIstegi, VideoSonucu, ZamanTuru,
    },
};

pub const OLAY_ILERLEME: &str = "medya-ilerleme";

// ---------------------------------------------------------------------------------------------------------------------
// Timeline mapping · Zaman çizelgesi eşlemesi
// ---------------------------------------------------------------------------------------------------------------------

fn sayi(v: Option<UInt>) -> Option<u64> {
    v.map(u64::from)
}

/// Stable short id of a source (same source → same id on every re-map, so the UI does not reload images).
/// Bir kaynağın kararlı kısa kimliği (aynı kaynak → her yeniden eşlemede aynı kimlik; arayüz resmi yeniden yüklemesin).
fn kaynak_id(k: &MediaSource) -> String {
    let anahtar = match k {
        MediaSource::Plain(u) => u.to_string(),
        MediaSource::Encrypted(f) => f.url.to_string(),
    };
    let mut h = DefaultHasher::new();
    anahtar.hash(&mut h);
    format!("{:016x}", h.finish())
}

/// Picture types the webview draws everywhere (HEIC / TIFF are left out: most webviews cannot, they stay files).
/// Webview'in her yerde çizdiği resim türleri (HEIC / TIFF dışarıda: çoğu webview çizemez, dosya olarak kalır).
fn gosterilebilir_resim(m: &str) -> bool {
    matches!(m, "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/avif" | "image/bmp" | "image/svg+xml" | "image/x-icon" | "image/vnd.microsoft.icon")
}

/// Mimetype from the file name extension (only for media the UI can show) · Dosya adı uzantısından mimetype (yalnızca arayüzün gösterebildiği medya için)
fn uzantidan_tur(ad: &str) -> Option<&'static str> {
    let (_, u) = ad.rsplit_once('.')?;
    Some(match u.to_ascii_lowercase().as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" | "jfif" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "avif" => "image/avif",
        "bmp" => "image/bmp",
        "svg" => "image/svg+xml",
        "ico" => "image/x-icon",
        "mp4" | "m4v" => "video/mp4",
        "webm" => "video/webm",
        "mov" => "video/quicktime",
        _ => return None,
    })
}

fn kaydet(app: &AppHandle, kaynak: MediaSource, mime: Option<&str>, ad: &str) -> String {
    let id = kaynak_id(&kaynak);
    if let Ok(mut k) = app.state::<AppState>().medya_kaynaklari.lock() {
        k.ekle(id.clone(), MedyaKaynagi { kaynak, mime: mime.map(str::to_owned), dosya_adi: ad.to_owned() });
    }
    id
}

/// Maps an image / video / file / audio message. `None` = not a media message. The caption (if the user wrote one) is returned
/// separately; `ilerleme` is the SDK's upload progress for a local echo.
/// Resim / video / dosya / ses mesajını eşler. `None` = medya mesajı değil. Açıklama (kullanıcı yazdıysa) ayrı döner;
/// `ilerleme`, yerel yankı için SDK'nın yükleme ilerlemesidir.
pub fn esle(app: &AppHandle, tur: &MessageType, ilerleme: Option<MedyaIlerleme>) -> Option<(ZamanTuru, Option<String>, MedyaBilgisi)> {
    let (zt, mt, kaynak, kucuk, ad, aciklama, g, y, sure, boyut, mime) = match tur {
        MessageType::Image(c) => {
            let i = c.info.as_deref();
            (
                ZamanTuru::Resim,
                MedyaTuru::Resim,
                c.source.clone(),
                c.thumbnail_source(),
                c.filename().to_owned(),
                c.caption().map(str::to_owned),
                sayi(i.and_then(|i| i.width)),
                sayi(i.and_then(|i| i.height)),
                None,
                sayi(i.and_then(|i| i.size)),
                i.and_then(|i| i.mimetype.clone()),
            )
        }
        MessageType::Video(c) => {
            let i = c.info.as_deref();
            (
                ZamanTuru::Video,
                MedyaTuru::Video,
                c.source.clone(),
                c.thumbnail_source(),
                c.filename().to_owned(),
                c.caption().map(str::to_owned),
                sayi(i.and_then(|i| i.width)),
                sayi(i.and_then(|i| i.height)),
                i.and_then(|i| i.duration).map(|d| d.as_millis() as u64),
                sayi(i.and_then(|i| i.size)),
                i.and_then(|i| i.mimetype.clone()),
            )
        }
        MessageType::File(c) => {
            let i = c.info.as_deref();
            (
                ZamanTuru::Dosya,
                MedyaTuru::Dosya,
                c.source.clone(),
                None,
                c.filename().to_owned(),
                c.caption().map(str::to_owned),
                None,
                None,
                None,
                sayi(i.and_then(|i| i.size)),
                i.and_then(|i| i.mimetype.clone()),
            )
        }
        MessageType::Audio(c) => {
            let i = c.info.as_deref();
            (
                ZamanTuru::Dosya,
                MedyaTuru::Dosya,
                c.source.clone(),
                None,
                c.filename().to_owned(),
                c.caption().map(str::to_owned),
                None,
                None,
                i.and_then(|i| i.duration).map(|d| d.as_millis() as u64),
                sayi(i.and_then(|i| i.size)),
                i.and_then(|i| i.mimetype.clone()),
            )
        }
        _ => return None,
    };
    // Other clients often leave the mimetype out, or send pictures (SVG above all) as plain files: guess it from the name, and
    // show image / video files as what they are instead of a download card.
    // Başka istemciler mimetype'ı çoğu zaman yazmaz ya da resimleri (özellikle SVG) düz dosya olarak gönderir: adından tahmin et
    // ve resim / video dosyalarını indirme kartı yerine oldukları gibi göster.
    let mime = mime.filter(|m| !m.is_empty() && m != "application/octet-stream").or_else(|| uzantidan_tur(&ad).map(str::to_owned));
    let (zt, mt) = match (mt, mime.as_deref()) {
        (MedyaTuru::Dosya, Some(m)) if gosterilebilir_resim(m) && !matches!(tur, MessageType::Audio(_)) => (ZamanTuru::Resim, MedyaTuru::Resim),
        (MedyaTuru::Dosya, Some(m)) if m.starts_with("video/") && !matches!(tur, MessageType::Audio(_)) => (ZamanTuru::Video, MedyaTuru::Video),
        _ => (zt, mt),
    };
    let bilgi = MedyaBilgisi {
        tur: mt,
        kaynak_id: kaydet(app, kaynak, mime.as_deref(), &ad),
        kucuk_id: kucuk.map(|k| kaydet(app, k, None, &ad)),
        genislik: g.and_then(|v| u32::try_from(v).ok()),
        yukseklik: y.and_then(|v| u32::try_from(v).ok()),
        sure_ms: sure,
        boyut,
        dosya_adi: ad,
        mime,
        ilerleme,
    };
    Some((zt, aciklama, bilgi))
}

/// Maps an `m.sticker` event to the same media description the UI already knows how to draw (image, registered for `medya://localhost/m/<id>`).
/// `m.sticker` olayını arayüzün zaten çizmeyi bildiği medya tarifine eşler (resim; `medya://localhost/m/<id>` için kaydedilir).
pub fn cikartma_esle(app: &AppHandle, s: &matrix_sdk::ruma::events::sticker::StickerEventContent) -> MedyaBilgisi {
    // `StickerMediaSource` → `MediaSource` (plain URL or, with compat-encrypted-stickers, an encrypted file).
    // `StickerMediaSource` → `MediaSource` (düz adres ya da compat-encrypted-stickers ile şifreli dosya).
    let kaynak: MediaSource = s.source.clone().into();
    let i = &s.info;
    let mime = i.mimetype.clone();
    MedyaBilgisi {
        tur: MedyaTuru::Resim,
        kaynak_id: kaydet(app, kaynak, mime.as_deref(), &s.body),
        kucuk_id: None,
        genislik: sayi(i.width).and_then(|v| u32::try_from(v).ok()),
        yukseklik: sayi(i.height).and_then(|v| u32::try_from(v).ok()),
        sure_ms: None,
        boyut: sayi(i.size),
        dosya_adi: s.body.clone(),
        mime,
        ilerleme: None,
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Chunked upload from the webview · Webview'den parçalı yükleme
// ---------------------------------------------------------------------------------------------------------------------
//
// Why base64 in JSON and not a raw request body: Tauri's raw `Request` bodies are not supported on Android (the body is dropped
// by the webview's request interception), and we want the same code on both. The webview slices the file (1.5 MB per call) so a
// 200 MB video never sits in memory twice.
// Neden JSON içinde base64, ham istek gövdesi değil: Tauri'nin ham `Request` gövdeleri Android'de desteklenmez (gövde webview'in
// istek yakalamasında düşer) ve iki platformda aynı kodu istiyoruz. Webview dosyayı dilimler (çağrı başına 1,5 MB); 200 MB'lık
// video bellekte iki kez durmaz.

/// Cache folder path without touching the filesystem (creation happens inside `spawn_blocking` only when writing).
/// Dosya sistemine dokunmadan önbellek klasör yolu (oluşturma yalnızca yazarken `spawn_blocking` içinde yapılır).
fn gecici_dizin_yolu(app: &AppHandle) -> Sonuc<PathBuf> {
    Ok(app.path().app_cache_dir()?.join("medya-giden"))
}

/// Only plain file names: nothing from the UI may point outside the cache folder. · Yalnızca düz dosya adları: arayüzden gelen hiçbir şey önbellek klasörünün dışını gösteremez.
fn temiz_kimlik(s: &str) -> bool {
    !s.is_empty() && s.len() < 80 && !s.starts_with('.') && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'))
}

pub fn dosya_yolu(app: &AppHandle, kimlik: &str) -> Sonuc<PathBuf> {
    if !temiz_kimlik(kimlik) {
        return Err(Hata::Diger(sec("geçersiz dosya kimliği", "invalid file id").into()));
    }
    Ok(gecici_dizin_yolu(app)?.join(kimlik))
}

/// Appends one base64 chunk. `kimlik: None` starts a new file (and sweeps cache files older than a day); returns the file id.
/// Bir base64 parçası ekler. `kimlik: None` yeni dosya başlatır (ve bir günden eski önbellek dosyalarını süpürür); dosya kimliğini döndürür.
pub async fn parca_yaz(app: &AppHandle, kimlik: Option<String>, uzanti: &str, veri: String) -> Sonuc<String> {
    let yeni = kimlik.is_none();
    let kimlik = match kimlik {
        Some(k) => k,
        None => {
            let uz: String = uzanti.chars().filter(|c| c.is_ascii_alphanumeric()).take(8).collect();
            format!("{:016x}.{}", rand::random::<u64>(), if uz.is_empty() { "bin".to_owned() } else { uz })
        }
    };
    let yol = dosya_yolu(app, &kimlik)?;
    // Base64 decode (up to ~2 MB) + folder creation + sweep + file append all run on the blocking pool so Tokio workers stay free.
    // Base64 çözme (~2 MB'a kadar) + klasör oluşturma + süpürme + dosyaya ekleme Tokio işçilerini boş tutmak için blocking havuzunda çalışır.
    tokio::task::spawn_blocking(move || -> Sonuc<()> {
        let baytlar = base64::engine::general_purpose::STANDARD
            .decode(&veri)
            .map_err(|e| Hata::Diger(format!("base64: {e}")))?;
        if let Some(dizin) = yol.parent() {
            std::fs::create_dir_all(dizin)?;
            if yeni {
                supur(dizin);
            }
        }
        let mut f = std::fs::OpenOptions::new().create(true).append(true).open(&yol)?;
        f.write_all(&baytlar)?;
        Ok(())
    })
    .await
    .map_err(|e| Hata::Diger(e.to_string()))??;
    Ok(kimlik)
}

/// Removes leftovers (crashed sends) older than a day. · Bir günden eski artıkları (yarım kalan gönderimler) siler.
fn supur(dizin: &std::path::Path) {
    let Ok(girdiler) = std::fs::read_dir(dizin) else { return };
    for g in girdiler.flatten() {
        let eski = g
            .metadata()
            .and_then(|m| m.modified())
            .ok()
            .and_then(|t| t.elapsed().ok())
            .is_some_and(|e| e > Duration::from_secs(24 * 3600));
        if eski {
            let _ = std::fs::remove_file(g.path());
        }
    }
}

/// Deletes prepared temporary files on the blocking pool so async callers never block Tokio on `remove_file`.
/// Hazırlanan geçici dosyaları blocking havuzunda siler; async çağıranlar `remove_file` sırasında Tokio'yu bloklamasın.
pub async fn temizle_async(app: &AppHandle, kimlikler: Vec<String>) {
    let yollar: Vec<PathBuf> = kimlikler.iter().filter_map(|k| dosya_yolu(app, k).ok()).collect();
    if yollar.is_empty() {
        return;
    }
    let _ = tokio::task::spawn_blocking(move || {
        for y in yollar {
            let _ = std::fs::remove_file(y);
        }
    })
    .await;
}

// ---------------------------------------------------------------------------------------------------------------------
// Sending · Gönderme
// ---------------------------------------------------------------------------------------------------------------------

/// The open timeline of a room, or a fresh one (the attach flow may run while the room view is closing).
/// Bir odanın açık zaman çizelgesi, yoksa yenisi (ek akışı oda görünümü kapanırken çalışabilir).
async fn zaman_al(durum: &AppState, client: &Client, oda_id: &str) -> Sonuc<Arc<Timeline>> {
    if let Ok(z) = crate::matrix::zaman::gonderim_zamani(durum, oda_id).await {
        return Ok(z);
    }
    let room = client.get_room(&RoomId::parse(oda_id)?).ok_or(Hata::OdaBulunamadi)?;
    Ok(Arc::new(room.timeline().await?))
}

fn dosya_adi_temizle(ad: &str) -> String {
    let t: String = ad.rsplit(['/', '\\']).next().unwrap_or(ad).trim().chars().filter(|c| !c.is_control()).collect();
    if t.is_empty() { "dosya".to_owned() } else { t }
}

/// Queues the prepared file as a message. Returns as soon as it is in the send queue (the local echo then shows the upload).
/// Hazırlanan dosyayı mesaj olarak sıraya koyar. Gönderim kuyruğuna girer girmez döner (yükleme yerel yankıda görünür).
pub async fn gonder(app: &AppHandle, durum: &AppState, client: &Client, istek: MedyaGonderIstegi) -> Sonuc<()> {
    let zaman = zaman_al(durum, client, &istek.oda_id).await?;
    let yol = dosya_yolu(app, &istek.kimlik)?;
    let mut sil = vec![istek.kimlik.clone()];
    sil.extend(istek.kucuk_kimlik.clone());
    // Refuse here, from the size on disk (not after reading a file that is too big into memory): once queued, a file the
    // server rejects would hold up the whole room. The prepared files go too, nothing will send them.
    // Burada, diskteki boyuttan geri çevir (çok büyük dosyayı belleğe okuduktan sonra değil): kuyruğa girince, sunucunun
    // reddettiği dosya bütün odayı bekletirdi. Hazırlanan dosyalar da silinir, onları gönderecek bir şey yok.
    let disk_boyutu = tokio::fs::metadata(&yol).await?.len();
    if let Err(e) = crate::matrix::kuyruk::boyut_denetle(client, disk_boyutu).await {
        temizle_async(app, sil).await;
        return Err(e);
    }
    let baytlar = tokio::fs::read(&yol).await?;
    let boyut = UInt::new(baytlar.len() as u64);
    let mime: mime::Mime = istek.mime.parse().unwrap_or(mime::APPLICATION_OCTET_STREAM);
    let (g, y) = (istek.genislik.map(UInt::from), istek.yukseklik.map(UInt::from));
    let bilgi = match istek.tur.as_str() {
        "resim" => AttachmentInfo::Image(BaseImageInfo { width: g, height: y, size: boyut, ..Default::default() }),
        "video" => AttachmentInfo::Video(BaseVideoInfo {
            width: g,
            height: y,
            size: boyut,
            duration: istek.sure_ms.map(Duration::from_millis),
            ..Default::default()
        }),
        _ => AttachmentInfo::File(BaseFileInfo { size: boyut }),
    };
    // Thumbnail (images get one too: the bubble shows it first, the full image loads on tap).
    // Küçük resim (resimlere de konur: balon önce onu gösterir, tam resim dokununca yüklenir).
    let kucuk = match (&istek.kucuk_kimlik, istek.kucuk_genislik, istek.kucuk_yukseklik) {
        (Some(k), Some(kg), Some(ky)) => {
            let kucuk_yol = dosya_yolu(app, k)?;
            let veri = tokio::fs::read(&kucuk_yol).await?;
            let boyut = UInt::new(veri.len() as u64).unwrap_or_default();
            Some(Thumbnail {
                content_type: istek.kucuk_mime.as_deref().and_then(|m| m.parse().ok()).unwrap_or(mime::IMAGE_JPEG),
                width: UInt::from(kg),
                height: UInt::from(ky),
                size: boyut,
                data: veri,
            })
        }
        _ => None,
    };
    let (aciklama, mentions) = match istek.aciklama.as_deref().map(str::trim).filter(|a| !a.is_empty()) {
        Some(metin) => {
            let (html, mentions) =
                crate::matrix::zaman::bahis_hazirla(zaman.room(), metin, istek.html.as_deref(), &istek.bahsedilenler, istek.oda_bahset).await?;
            let icerik = match html {
                Some(h) => TextMessageEventContent::html(metin, h),
                None => TextMessageEventContent::plain(metin),
            };
            (Some(icerik), mentions)
        }
        None => (None, None),
    };
    let in_reply_to = match istek.yanit_olay_id.as_deref().filter(|y| !y.is_empty()) {
        Some(yanit) => Some(matrix_sdk::ruma::EventId::parse(yanit)?),
        None => None,
    };
    let ayar = AttachmentConfig { info: Some(bilgi), thumbnail: kucuk, caption: aciklama, mentions, in_reply_to, ..Default::default() };
    let kaynak = AttachmentSource::Data { bytes: baytlar, filename: dosya_adi_temizle(&istek.dosya_adi) };
    zaman.send_attachment(kaynak, mime, ayar).use_send_queue().await?;
    // The SDK keeps its own copy in the media cache, ours can go. · SDK kendi kopyasını medya önbelleğinde tutar, bizimki silinebilir.
    temizle_async(app, sil).await;
    Ok(())
}

/// Aborts an upload that is still running (the local echo disappears). · Süren bir yüklemeyi iptal eder (yerel yankı kaybolur).
pub async fn gonderimi_iptal(durum: &AppState, client: &Client, oda_id: &str, oge_id: &str) -> Sonuc<()> {
    let zaman = zaman_al(durum, client, oda_id).await?;
    crate::matrix::kuyruk::vazgec(client, &zaman, oda_id, oge_id).await
}

// ---------------------------------------------------------------------------------------------------------------------
// Video transcoding (Android) · Video yeniden kodlama (Android)
// ---------------------------------------------------------------------------------------------------------------------

/// Transcodes the cached video on Android (Media3 Transformer, see `VideoSikistir.kt`) and emits `medya-ilerleme`.
/// Not available elsewhere: the UI checks `medya_yetenekleri` first and sends the original on the desktop.
/// TODO(desktop): transcode with ffmpeg (needs a bundled binary or a crate) · TODO(masaüstü): ffmpeg ile yeniden kodlama.
/// Önbellekteki videoyu Android'de yeniden kodlar (Media3 Transformer, bkz. `VideoSikistir.kt`) ve `medya-ilerleme` yayınlar.
/// Başka yerde yok: arayüz önce `medya_yetenekleri`ne bakar, masaüstünde özgün videoyu yollar.
pub async fn video_sikistir(app: &AppHandle, istek: VideoSikistirIstegi) -> Sonuc<VideoSonucu> {
    if !cfg!(target_os = "android") {
        return Err(Hata::Diger("video sıkıştırma yalnızca Android'de var".into()));
    }
    let girdi = dosya_yolu(app, &istek.kimlik)?;
    let cikti_kimlik = format!("{:016x}.mp4", rand::random::<u64>());
    let cikti = dosya_yolu(app, &cikti_kimlik)?;
    let (g, c) = (girdi.to_string_lossy().into_owned(), cikti.to_string_lossy().into_owned());
    let (yuk, bit, bas, son, ses) = (istek.yukseklik as i32, istek.bitrate_bps as i32, istek.basla_ms as i64, istek.bitis_ms as i64, istek.sessiz);
    let cikti_dizin = cikti.parent().map(std::path::Path::to_path_buf);
    let is = tokio::task::spawn_blocking(move || {
        if let Some(d) = cikti_dizin {
            let _ = std::fs::create_dir_all(d);
        }
        android_jni::video_sikistir(&g, &c, yuk, bit, bas, son, ses)
    });

    // Poll the Kotlin side for progress while the blocking call runs. · Bloklayan çağrı sürerken ilerlemeyi Kotlin'den sorgula.
    tokio::pin!(is);
    let mut son_yuzde = u32::MAX;
    let sonuc = loop {
        tokio::select! {
            r = &mut is => break r.map_err(|e| Hata::Diger(e.to_string()))?,
            _ = tokio::time::sleep(Duration::from_millis(350)) => {
                let y = tokio::task::spawn_blocking(android_jni::video_ilerleme).await.unwrap_or(0).clamp(0, 100) as u32;
                if y != son_yuzde {
                    son_yuzde = y;
                    let _ = app.emit(OLAY_ILERLEME, MedyaIlerlemeOlayi { yerel_id: istek.yerel_id.clone(), asama: MedyaAsama::Sikistiriliyor, yuzde: y });
                }
            }
        }
    };
    let metin = sonuc.map_err(Hata::Diger)?;
    let parcalar: Vec<&str> = metin.split(';').collect();
    match parcalar[..] {
        ["ok", w, h, sure] => {
            let boyut = tokio::fs::metadata(&cikti).await?.len();
            info!("video sıkıştırıldı: {boyut} bayt");
            Ok(VideoSonucu {
                kimlik: cikti_kimlik,
                boyut,
                genislik: w.parse().unwrap_or(0),
                yukseklik: h.parse().unwrap_or(0),
                sure_ms: sure.parse().unwrap_or(0),
            })
        }
        _ => {
            let _ = tokio::fs::remove_file(&cikti).await;
            warn!("video sıkıştırma başarısız: {metin}");
            Err(Hata::Diger(format!("{}: {}", sec("video sıkıştırılamadı", "the video could not be compressed"), parcalar.get(1).copied().unwrap_or("bilinmeyen"))))
        }
    }
}

pub fn video_sikistirma_var() -> bool {
    if cfg!(target_os = "android") {
        return true;
    }
    #[cfg(target_os = "linux")]
    {
        return crate::video_sikistir::kullanilabilir_mi();
    }
    #[cfg(not(target_os = "linux"))]
    false
}

pub fn video_iptal() {
    if cfg!(target_os = "android") {
        android_jni::video_iptal();
    }
    #[cfg(target_os = "linux")]
    crate::video_sikistir::iptal_et();
}

/// Computes target video bitrate and short-edge resolution ladder (`1080 → 720 → 540 → 360`) to fit within 95% of the server limit.
/// Sunucu sınırının %95'ine sığacak hedef video bit hızını ve kısa kenar merdivenini (`1080 → 720 → 540 → 360`) hesaplar.
#[cfg(target_os = "linux")]
fn video_hedef_hesapla(kalite: &str, sure_sn: f64, maks_boyut: u64, sessiz: bool, ses_kanali: u32, kaynak_fps: f64) -> (u32, u32, u32) {
    let ses_bps: u64 = if sessiz {
        0
    } else if ses_kanali == 1 {
        64_000
    } else {
        96_000
    };
    let (tavan_yuk, tavan_bps, tavan_fps): (u32, u64, u32) = match kalite {
        "yuksek" => (1080, 6_000_000, if kaynak_fps > 31.0 { 60 } else { 30 }),
        _ => (720, 2_500_000, 30),
    };
    let sure = sure_sn.max(0.5);
    let toplam_butce = ((maks_boyut as f64) * 8.0 / sure).floor() as u64;
    let video_butce = toplam_butce.saturating_sub(ses_bps);
    let hedef_bps = tavan_bps.min(video_butce).max(150_000) as u32;
    let merdiven_yuk: u32 = if hedef_bps >= 3_000_000 {
        1080
    } else if hedef_bps >= 1_200_000 {
        720
    } else if hedef_bps >= 600_000 {
        540
    } else {
        360
    };
    let hedef_yuk = tavan_yuk.min(merdiven_yuk);
    let hedef_fps = if hedef_yuk <= 720 { tavan_fps.min(30) } else { tavan_fps };
    (hedef_yuk, hedef_bps, hedef_fps)
}

/// Smart cross-platform video compression / lossless remux with progress events, cancellation, metadata stripping and `+faststart`.
/// İlerleme olayları, iptal, üstveri silme ve `+faststart` ile çok platformlu akıllı video sıkıştırma / kayıpsız remux.
#[tauri::command]
pub async fn video_akilli_sikistir(app: AppHandle, istek: AkilliVideoIstegi) -> Sonuc<AkilliVideoSonucu> {
    let girdi = dosya_yolu(&app, &istek.kimlik)?;
    let girdi_boyut = tokio::fs::metadata(&girdi).await?.len();
    let cikti_kimlik = format!("{:016x}.mp4", rand::random::<u64>());
    let cikti = dosya_yolu(&app, &cikti_kimlik)?;

    #[cfg(target_os = "android")]
    {
        let _ = girdi_boyut;
        let (g, c) = (girdi.to_string_lossy().into_owned(), cikti.to_string_lossy().into_owned());
        let (yuk, bit, fps, bas, son, ses, remux_mi) = (
            istek.yukseklik as i32,
            istek.bitrate_bps as i32,
            istek.maks_fps as i32,
            istek.basla_ms as i64,
            istek.bitis_ms as i64,
            istek.sessiz,
            istek.yalniz_remux,
        );
        let ustveri_sil = istek.ustveri_sil;
        let cikti_kopya = cikti.clone();
        let cikti_dizin = cikti.parent().map(std::path::Path::to_path_buf);
        let is = tokio::task::spawn_blocking(move || {
            if let Some(d) = cikti_dizin {
                let _ = std::fs::create_dir_all(d);
            }
            let r = android_jni::video_akilli_sikistir(&g, &c, yuk, bit, fps, bas, son, ses, remux_mi);
            if r.as_ref().is_ok_and(|s| s.starts_with("ok;")) {
                // Guarantee `+faststart` (`moov` before `mdat`) and strip any container tags / timestamps MediaMuxer wrote.
                // `+faststart` (`moov` başta) sağla ve MediaMuxer'ın yazdığı kap etiketlerini / zaman damgalarını sil.
                let _ = crate::mp4_temizle::yerinde_temizle(&cikti_kopya, ustveri_sil);
            }
            r
        });

        tokio::pin!(is);
        let mut son_yuzde = u32::MAX;
        let sonuc = loop {
            tokio::select! {
                r = &mut is => break r.map_err(|e| Hata::Diger(e.to_string()))?,
                _ = tokio::time::sleep(Duration::from_millis(300)) => {
                    let y = tokio::task::spawn_blocking(android_jni::video_ilerleme).await.unwrap_or(0).clamp(0, 100) as u32;
                    if y != son_yuzde {
                        son_yuzde = y;
                        let _ = app.emit(OLAY_ILERLEME, MedyaIlerlemeOlayi { yerel_id: istek.yerel_id.clone(), asama: MedyaAsama::Sikistiriliyor, yuzde: y });
                    }
                }
            }
        };
        let metin = sonuc.map_err(Hata::Diger)?;
        let parcalar: Vec<&str> = metin.split(';').collect();
        return match parcalar[..] {
            ["ok", w, h, sure] => {
                let boyut = tokio::fs::metadata(&cikti).await?.len();
                info!("Android akıllı video hazır: {boyut} bayt (remux={remux_mi})");
                Ok(AkilliVideoSonucu {
                    kimlik: cikti_kimlik,
                    boyut,
                    genislik: w.parse().unwrap_or(0),
                    yukseklik: h.parse().unwrap_or(0),
                    sure_ms: sure.parse().unwrap_or(0),
                    mime: "video/mp4".to_owned(),
                    kodlayici_yok: false,
                    ustveri_silinemedi: false,
                })
            }
            _ => {
                let _ = tokio::fs::remove_file(&cikti).await;
                warn!("Android video sıkıştırma başarısız: {metin}");
                Err(Hata::Diger(format!("{}: {}", sec("video sıkıştırılamadı", "the video could not be compressed"), parcalar.get(1).copied().unwrap_or("bilinmeyen"))))
            }
        };
    }

    #[cfg(target_os = "linux")]
    {
        let (girdi2, cikti2) = (girdi.clone(), cikti.clone());
        let istek2 = istek.clone();
        let cikti_dizin = cikti.parent().map(std::path::Path::to_path_buf);
        let is = tokio::task::spawn_blocking(move || -> Result<AkilliVideoSonucu, crate::video_sikistir::VideoHata> {
            if let Some(d) = cikti_dizin {
                let _ = std::fs::create_dir_all(d);
            }
            let bilgi = crate::video_sikistir::incele(&girdi2).map_err(crate::video_sikistir::VideoHata::Diger)?;
            let kesildi = istek2.basla_ms > 50 || (istek2.bitis_ms > 0 && bilgi.sure_ms > 0 && istek2.bitis_ms + 100 < bilgi.sure_ms);
            let sure_sn = if istek2.bitis_ms > istek2.basla_ms {
                (istek2.bitis_ms - istek2.basla_ms) as f64 / 1000.0
            } else if bilgi.sure_ms > istek2.basla_ms {
                (bilgi.sure_ms - istek2.basla_ms) as f64 / 1000.0
            } else {
                1.0
            };

            let (hedef_yuk, hedef_bps, hedef_fps) = if istek2.kalite == "orijinal" {
                (0, 0, 0)
            } else {
                video_hedef_hesapla(&istek2.kalite, sure_sn, istek2.maks_boyut, istek2.sessiz, bilgi.ses_kanali, bilgi.fps)
            };

            // Check whether the source is already below the target ceiling and upload limit so we can skip re-encoding.
            // Kaynak zaten hedef tavanın ve yükleme sınırının altındaysa yeniden kodlamayı atla.
            let kaynak_kisa = bilgi.genislik.min(bilgi.yukseklik);
            let kaynak_bps = if bilgi.video_bitrate > 0 {
                bilgi.video_bitrate
            } else {
                ((girdi_boyut as f64 * 8.0) / sure_sn.max(0.5)) as u32
            };
            let zaten_uygun = !kesildi
                && !istek2.sessiz
                && girdi_boyut <= istek2.maks_boyut
                && bilgi.h264_mi
                && (!bilgi.ses_var || bilgi.aac_mi)
                && (istek2.kalite == "orijinal" || (kaynak_kisa <= hedef_yuk && kaynak_bps <= (hedef_bps as f64 * 1.15) as u32));

            if istek2.yalniz_remux || zaten_uygun {
                if !istek2.ustveri_sil && !kesildi && !istek2.sessiz {
                    return Ok(AkilliVideoSonucu {
                        kimlik: istek2.kimlik,
                        boyut: girdi_boyut,
                        genislik: bilgi.genislik,
                        yukseklik: bilgi.yukseklik,
                        sure_ms: bilgi.sure_ms,
                        mime: "video/mp4".to_owned(),
                        kodlayici_yok: false,
                        ustveri_silinemedi: false,
                    });
                }
                if let Ok(r) = crate::video_sikistir::remux(&girdi2, &cikti2, &bilgi, istek2.basla_ms, istek2.bitis_ms, istek2.sessiz, istek2.ustveri_sil) {
                    let boyut = std::fs::metadata(&cikti2).map(|m| m.len()).unwrap_or(0);
                    return Ok(AkilliVideoSonucu {
                        kimlik: cikti_kimlik,
                        boyut,
                        genislik: r.genislik,
                        yukseklik: r.yukseklik,
                        sure_ms: r.sure_ms,
                        mime: "video/mp4".to_owned(),
                        kodlayici_yok: false,
                        ustveri_silinemedi: false,
                    });
                }
                if istek2.kalite == "orijinal" {
                    // Original mode: do not force a lossy re-encode when remux failed; let the UI warn if metadata could not be stripped.
                    // Orijinal kip: remux başarısız olduysa kayıplı yeniden kodlama yapma; üstveri silinemediyse arayüz uyarsın.
                    return Ok(AkilliVideoSonucu {
                        kimlik: istek2.kimlik,
                        boyut: girdi_boyut,
                        genislik: bilgi.genislik,
                        yukseklik: bilgi.yukseklik,
                        sure_ms: bilgi.sure_ms,
                        mime: "video/mp4".to_owned(),
                        kodlayici_yok: false,
                        ustveri_silinemedi: istek2.ustveri_sil,
                    });
                }
            }

            let son_yuk = if istek2.yukseklik > 0 { istek2.yukseklik.min(hedef_yuk.max(360)) } else { hedef_yuk };
            let son_bps = if istek2.bitrate_bps > 0 { istek2.bitrate_bps.min(hedef_bps) } else { hedef_bps };
            let son_fps = if istek2.maks_fps > 0 { istek2.maks_fps.min(hedef_fps) } else { hedef_fps };

            match crate::video_sikistir::sikistir(&girdi2, &cikti2, &bilgi, son_yuk, son_bps, son_fps, istek2.basla_ms, istek2.bitis_ms, istek2.sessiz, istek2.ustveri_sil) {
                Ok(r) => {
                    let boyut = std::fs::metadata(&cikti2).map(|m| m.len()).unwrap_or(0);
                    info!("Linux akıllı video sıkıştırıldı: {boyut} bayt");
                    Ok(AkilliVideoSonucu {
                        kimlik: cikti_kimlik,
                        boyut,
                        genislik: r.genislik,
                        yukseklik: r.yukseklik,
                        sure_ms: r.sure_ms,
                        mime: "video/mp4".to_owned(),
                        kodlayici_yok: false,
                        ustveri_silinemedi: false,
                    })
                }
                Err(crate::video_sikistir::VideoHata::KodlayiciYok(mesaj)) => {
                    // No H.264/AAC encoder on this machine: send as-is if it fits within the server limit, otherwise fail clearly.
                    // Bu cihazda H.264/AAC kodlayıcı yok: dosya sınıra sığıyorsa olduğu gibi gönder, sığmıyorsa açık hata ver.
                    if girdi_boyut <= istek2.maks_boyut {
                        let temizlendi = if istek2.ustveri_sil {
                            crate::mp4_temizle::temizle_ve_faststart(&girdi2, &cikti2, true).unwrap_or(false)
                        } else {
                            false
                        };
                        if temizlendi {
                            let boyut = std::fs::metadata(&cikti2).map(|m| m.len()).unwrap_or(girdi_boyut);
                            return Ok(AkilliVideoSonucu {
                                kimlik: cikti_kimlik,
                                boyut,
                                genislik: bilgi.genislik,
                                yukseklik: bilgi.yukseklik,
                                sure_ms: bilgi.sure_ms,
                                mime: "video/mp4".to_owned(),
                                kodlayici_yok: true,
                                ustveri_silinemedi: false,
                            });
                        }
                        Ok(AkilliVideoSonucu {
                            kimlik: istek2.kimlik,
                            boyut: girdi_boyut,
                            genislik: bilgi.genislik,
                            yukseklik: bilgi.yukseklik,
                            sure_ms: bilgi.sure_ms,
                            mime: "video/mp4".to_owned(),
                            kodlayici_yok: true,
                            ustveri_silinemedi: istek2.ustveri_sil,
                        })
                    } else {
                        Err(crate::video_sikistir::VideoHata::KodlayiciYok(mesaj))
                    }
                }
                Err(e) => Err(e),
            }
        });

        tokio::pin!(is);
        let mut son_yuzde = u32::MAX;
        let sonuc = loop {
            tokio::select! {
                r = &mut is => break r.map_err(|e| Hata::Diger(e.to_string()))?,
                _ = tokio::time::sleep(Duration::from_millis(250)) => {
                    let y = crate::video_sikistir::ilerleme().min(100);
                    if y != son_yuzde {
                        son_yuzde = y;
                        let _ = app.emit(OLAY_ILERLEME, MedyaIlerlemeOlayi { yerel_id: istek.yerel_id.clone(), asama: MedyaAsama::Sikistiriliyor, yuzde: y });
                    }
                }
            }
        };
        return match sonuc {
            Ok(v) => Ok(v),
            Err(crate::video_sikistir::VideoHata::Iptal) => Err(Hata::Diger(sec("iptal edildi", "cancelled").into())),
            Err(crate::video_sikistir::VideoHata::KodlayiciYok(m)) => Err(Hata::Diger(format!("kodlayici_yok:{m}"))),
            Err(crate::video_sikistir::VideoHata::Diger(m)) => Err(Hata::Diger(format!("{}: {m}", sec("video sıkıştırılamadı", "the video could not be compressed")))),
        };
    }

    // No encoder here: the picture and sound stay as they are, but place, device and time are still taken out.
    // Burada kodlayıcı yok: görüntü ve ses olduğu gibi kalır; ama yer, cihaz ve zaman bilgisi yine silinir.
    #[cfg(not(any(target_os = "android", target_os = "linux")))]
    {
        let _ = app;
        if girdi_boyut > istek.maks_boyut {
            return Err(Hata::Diger("kodlayici_yok:".into()));
        }
        let (g, c) = (girdi.clone(), cikti.clone());
        let temizlendi = istek.ustveri_sil
            && tokio::task::spawn_blocking(move || crate::mp4_temizle::temizle_ve_faststart(&g, &c, true).unwrap_or(false))
                .await
                .map_err(|e| Hata::Diger(e.to_string()))?;
        let boyut = if temizlendi { tokio::fs::metadata(&cikti).await.map(|m| m.len()).unwrap_or(girdi_boyut) } else { girdi_boyut };
        Ok(AkilliVideoSonucu {
            kimlik: if temizlendi { cikti_kimlik } else { istek.kimlik },
            boyut,
            // Zero = unknown: the page keeps what it measured. · Sıfır = bilinmiyor: sayfa kendi ölçtüğünü korur.
            genislik: 0,
            yukseklik: 0,
            sure_ms: 0,
            mime: "video/mp4".to_owned(),
            kodlayici_yok: true,
            ustveri_silinemedi: istek.ustveri_sil && !temizlendi,
        })
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Save to the phone · Telefona kaydet
// ---------------------------------------------------------------------------------------------------------------------

/// The bytes of a received file, for the in-app file view. Nothing is written to the disk.
/// Alınan dosyanın baytları, uygulama içi dosya görünümü için. Diske hiçbir şey yazılmaz.
pub async fn oku(durum: &AppState, kaynak_id: &str, en_cok: usize) -> Sonuc<Vec<u8>> {
    let kayit = durum.medya_kaynaklari.lock().ok().and_then(|k| k.harita.get(kaynak_id).cloned()).ok_or(Hata::Diger(sec("medya bulunamadı", "media not found").into()))?;
    let params = matrix_sdk::media::MediaRequestParameters { source: kayit.kaynak, format: matrix_sdk::media::MediaFormat::File };
    let baytlar = durum.client().await?.media().get_media_content(&params, true).await?;
    // The size in the message is the sender's claim; this is the real one. · Mesajdaki boyut gönderenin iddiasıdır; gerçeği budur.
    if baytlar.len() > en_cok {
        return Err(Hata::Diger(sec("dosya burada açmak için fazla büyük", "the file is too large to open here").into()));
    }
    Ok(baytlar)
}

/// Writes a received media file to the gallery / downloads (Android: MediaStore via Kotlin; desktop: the Downloads folder).
/// Returns where it went, for the toast.
/// Alınan medya dosyasını galeriye / indirilenlere yazar (Android: Kotlin ile MediaStore; masaüstü: İndirilenler klasörü).
/// Bildirim için nereye gittiğini döndürür.
pub async fn kaydet_telefona(app: &AppHandle, durum: &AppState, kaynak_id: &str) -> Sonuc<String> {
    let kayit = durum.medya_kaynaklari.lock().ok().and_then(|k| k.harita.get(kaynak_id).cloned()).ok_or(Hata::Diger(sec("medya bulunamadı", "media not found").into()))?;
    let client = durum.client().await?;
    let params = matrix_sdk::media::MediaRequestParameters { source: kayit.kaynak, format: matrix_sdk::media::MediaFormat::File };
    let baytlar = client.media().get_media_content(&params, true).await?;
    let ad = dosya_adi_temizle(&kayit.dosya_adi);
    if cfg!(target_os = "android") {
        let mime = kayit.mime.unwrap_or_else(|| "application/octet-stream".into());
        let gecici_kok = gecici_dizin_yolu(app)?;
        let gecici = gecici_kok.join(format!("{:016x}-kayit", rand::random::<u64>()));
        let ad_kopya = ad.clone();
        // Writing the temp file, passing it through JNI MediaStore and deleting it all run on the blocking pool.
        // Geçici dosyayı yazma, JNI MediaStore ile kaydetme ve silme işlerinin tümü blocking havuzunda çalışır.
        let sonuc = tokio::task::spawn_blocking(move || -> Sonuc<Result<String, String>> {
            std::fs::create_dir_all(&gecici_kok)?;
            std::fs::write(&gecici, &baytlar)?;
            let g = gecici.to_string_lossy().into_owned();
            let r = android_jni::medya_kaydet(&g, &ad_kopya, &mime);
            let _ = std::fs::remove_file(&gecici);
            Ok(r)
        })
        .await
        .map_err(|e| Hata::Diger(e.to_string()))??;
        match sonuc {
            Ok(h) if h.is_empty() => Ok(ad),
            Ok(h) => Err(Hata::Depolama(h)),
            Err(h) => Err(Hata::Depolama(h)),
        }
    } else {
        let dizin = app.path().download_dir()?;
        tokio::task::spawn_blocking(move || -> Sonuc<String> {
            std::fs::create_dir_all(&dizin)?;
            let mut hedef = dizin.join(&ad);
            // Never overwrite: "foto.webp" → "foto (2).webp" · Asla üzerine yazma: "foto.webp" → "foto (2).webp"
            let mut n = 2;
            loop {
                match std::fs::OpenOptions::new().write(true).create_new(true).open(&hedef) {
                    Ok(mut f) => {
                        f.write_all(&baytlar)?;
                        return Ok(hedef.to_string_lossy().into_owned());
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                        let (govde, uz) = ad.rsplit_once('.').map(|(a, b)| (a.to_owned(), format!(".{b}"))).unwrap_or((ad.clone(), String::new()));
                        hedef = dizin.join(format!("{govde} ({n}){uz}"));
                        n += 1;
                    }
                    Err(e) => return Err(e.into()),
                }
            }
        })
        .await
        .map_err(|e| Hata::Diger(e.to_string()))?
    }
}
