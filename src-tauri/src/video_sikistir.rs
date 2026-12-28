//! Linux native video transcoding and remuxing via GStreamer (`cfg(target_os = "linux")`).
//! Linux yerel video sıkıştırma ve yeniden paketleme: GStreamer (`cfg(target_os = "linux")`).
//!
//! Pipeline: `filesrc` → `decodebin` → `videoconvert`/`videoscale`/`videorate` → H.264 encoder → `h264parse` → `mp4mux(faststart=true)` → `filesink`
//! (plus `audioconvert`/`audioresample` → AAC encoder → `aacparse` when audio is present and not muted).
//! Runtime encoder preference: `vah264enc` → `vaapih264enc` → `x264enc` → `openh264enc`.
//! Metadata stripping: resets `GstTagSetter` on `mp4mux`, drops downstream `Tag` events on muxer sink pads, and runs
//! `mp4_temizle::yerinde_temizle` afterwards so zero location/device/date/encoder tags survive.
//!
//! Boru hattı: `filesrc` → `decodebin` → `videoconvert`/`videoscale`/`videorate` → H.264 kodlayıcı → `h264parse` → `mp4mux(faststart=true)` → `filesink`
//! (ses varsa ve sessiz değilse `audioconvert`/`audioresample` → AAC kodlayıcı → `aacparse`).
//! Çalışma anı kodlayıcı sırası: `vah264enc` → `vaapih264enc` → `x264enc` → `openh264enc`.
//! Üstveri silme: `mp4mux` üzerinde `GstTagSetter` sıfırlanır, giriş pad'lerinde aşağı yönlü `Tag` olayları düşürülür ve sonunda
//! `mp4_temizle::yerinde_temizle` çalıştırılır; konum/cihaz/tarih/kodlayıcı etiketi kalmaz.

use std::{
    path::Path,
    sync::{
        atomic::{AtomicBool, AtomicU32, Ordering},
        Arc, OnceLock,
    },
};

use gstreamer as gst;
use gstreamer::prelude::*;
use gstreamer_pbutils as gst_pbutils;
use gstreamer_pbutils::prelude::*;
use tracing::{info, warn};

static GST_HAZIR: OnceLock<Result<(), String>> = OnceLock::new();
static IPTAL: AtomicBool = AtomicBool::new(false);
static ILERLEME: AtomicU32 = AtomicU32::new(0);

#[derive(Debug)]
pub enum VideoHata {
    /// No H.264 encoder (or AAC encoder) plugin found on this system · Bu sistemde H.264 (ya da AAC) kodlayıcı eklentisi yok
    KodlayiciYok(String),
    Iptal,
    Diger(String),
}

#[derive(Clone, Debug)]
pub struct VideoBilgi {
    pub genislik: u32,
    pub yukseklik: u32,
    pub sure_ms: u64,
    pub fps: f64,
    pub video_bitrate: u32,
    pub ses_var: bool,
    pub ses_kanali: u32,
    pub h264_mi: bool,
    pub aac_mi: bool,
}

#[derive(Clone, Debug)]
pub struct SikistirmaSonucu {
    pub genislik: u32,
    pub yukseklik: u32,
    pub sure_ms: u64,
}

fn baslat() -> Result<(), String> {
    GST_HAZIR
        .get_or_init(|| gst::init().map_err(|e| format!("GStreamer başlatılamadı: {e}")))
        .clone()
}

/// Returns true when GStreamer initializes cleanly on Linux (runtime encoder check happens per send so missing codecs give an explicit message).
/// Linux'ta GStreamer temizce açılırsa true döner (eksik kodlayıcıda açık mesaj verilebilmesi için kodlayıcı denetimi gönderimde yapılır).
pub fn kullanilabilir_mi() -> bool {
    baslat().is_ok()
}

pub fn ilerleme() -> u32 {
    ILERLEME.load(Ordering::Relaxed)
}

pub fn iptal_et() {
    IPTAL.store(true, Ordering::SeqCst);
}

fn cift(n: u32) -> u32 {
    let v = n.max(2);
    if v % 2 == 0 { v } else { (v - 1).max(2) }
}

fn h264_kodlayici_sec() -> Option<&'static str> {
    ["vah264enc", "vaapih264enc", "x264enc", "openh264enc"]
        .into_iter()
        .find(|ad| gst::ElementFactory::find(ad).is_some())
}

fn aac_kodlayici_sec() -> Option<&'static str> {
    ["avenc_aac", "fdkaacenc", "voaacenc", "faac"]
        .into_iter()
        .find(|ad| gst::ElementFactory::find(ad).is_some())
}

/// Probes dimensions, duration, framerate, codecs and audio channel count with `gst_pbutils::Discoverer`.
/// `gst_pbutils::Discoverer` ile boyut, süre, kare hızı, kodek ve ses kanalı sayısını okur.
pub fn incele(girdi: &Path) -> Result<VideoBilgi, String> {
    baslat()?;
    let uri = url::Url::from_file_path(girdi).map_err(|_| "geçersiz dosya yolu".to_owned())?;
    let kesif = gst_pbutils::Discoverer::new(gst::ClockTime::from_seconds(10)).map_err(|e| format!("discoverer: {e}"))?;
    let bilgi = kesif.discover_uri(uri.as_str()).map_err(|e| format!("video incelenemedi: {e}"))?;
    let sure_ms = bilgi.duration().map(|d| d.mseconds()).unwrap_or(0);

    let video = bilgi.video_streams().into_iter().find(|s| !s.is_image());
    let (genislik, yukseklik, fps, video_bitrate, h264_mi) = match video {
        Some(v) => {
            let fr = v.framerate();
            let fps = if fr.denom() > 0 { fr.numer() as f64 / fr.denom() as f64 } else { 30.0 };
            let h264 = v
                .caps()
                .and_then(|c| c.structure(0).map(|s| s.name().as_str() == "video/x-h264"))
                .unwrap_or(false);
            (v.width(), v.height(), fps, v.bitrate(), h264)
        }
        None => (0, 0, 30.0, 0, false),
    };

    let ses = bilgi.audio_streams().into_iter().next();
    let (ses_var, ses_kanali, aac_mi) = match ses {
        Some(a) => {
            let aac = a
                .caps()
                .and_then(|c| {
                    c.structure(0).map(|s| {
                        s.name().as_str() == "audio/mpeg" && s.get::<i32>("mpegversion").is_ok_and(|v| v == 4)
                    })
                })
                .unwrap_or(false);
            (true, a.channels().max(1), aac)
        }
        None => (false, 0, false),
    };

    Ok(VideoBilgi { genislik, yukseklik, sure_ms, fps, video_bitrate, ses_var, ses_kanali, h264_mi, aac_mi })
}

/// Attaches a probe on an `mp4mux` sink pad to drop all upstream `Tag` events so GPS/device/date tags never reach the container.
/// Üst akıştan gelen tüm `Tag` olaylarını düşürmek için `mp4mux` giriş pad'ine prob ekler; konum/cihaz/tarih etiketleri kaba yazılmaz.
fn etiket_probu_ekle(pad: &gst::Pad) {
    pad.add_probe(gst::PadProbeType::EVENT_DOWNSTREAM, |_, bilgi| {
        if let Some(gst::PadProbeData::Event(ref olay)) = bilgi.data {
            if olay.type_() == gst::EventType::Tag {
                return gst::PadProbeReturn::Drop;
            }
        }
        gst::PadProbeReturn::Ok
    });
}

fn mux_etiket_temizle(mux: &gst::Element) {
    if let Some(ts) = mux.dynamic_cast_ref::<gst::TagSetter>() {
        ts.reset_tags();
        ts.set_tag_merge_mode(gst::TagMergeMode::ReplaceAll);
        ts.merge_tags(&gst::TagList::new(), gst::TagMergeMode::ReplaceAll);
    }
}

fn boru_calistir(
    boru: &gst::Pipeline,
    basla_ms: u64,
    bitis_ms: u64,
    toplam_sure_ms: u64,
    cikti: &Path,
) -> Result<(), VideoHata> {
    let bus = boru.bus().ok_or_else(|| VideoHata::Diger("GStreamer bus yok".into()))?;
    let kesilecek = basla_ms > 50 || (bitis_ms > 0 && toplam_sure_ms > 0 && bitis_ms + 100 < toplam_sure_ms);
    let hedef_sure_ms = if bitis_ms > basla_ms {
        bitis_ms - basla_ms
    } else if toplam_sure_ms > basla_ms {
        toplam_sure_ms - basla_ms
    } else {
        1
    };

    let baslangic_durum = if kesilecek { gst::State::Paused } else { gst::State::Playing };
    boru.set_state(baslangic_durum).map_err(|e| VideoHata::Diger(format!("boru başlatılamadı: {e}")))?;

    let mut kesme_uygulandi = !kesilecek;
    let sonuc = loop {
        if IPTAL.load(Ordering::SeqCst) {
            break Err(VideoHata::Iptal);
        }
        if let Some(msg) = bus.timed_pop(gst::ClockTime::from_mseconds(200)) {
            use gst::MessageView;
            match msg.view() {
                MessageView::AsyncDone(_) if !kesme_uygulandi => {
                    kesme_uygulandi = true;
                    let son_tip = if bitis_ms > 0 { gst::SeekType::Set } else { gst::SeekType::None };
                    let son_zaman = if bitis_ms > 0 { Some(gst::ClockTime::from_mseconds(bitis_ms)) } else { None };
                    if let Err(e) = boru.seek(
                        1.0,
                        gst::SeekFlags::FLUSH | gst::SeekFlags::ACCURATE,
                        gst::SeekType::Set,
                        Some(gst::ClockTime::from_mseconds(basla_ms)),
                        son_tip,
                        son_zaman,
                    ) {
                        warn!("video kesme başarısız: {e}");
                    }
                    if let Err(e) = boru.set_state(gst::State::Playing) {
                        break Err(VideoHata::Diger(format!("oynatma başlatılamadı: {e}")));
                    }
                }
                MessageView::Eos(_) => {
                    ILERLEME.store(100, Ordering::Relaxed);
                    break Ok(());
                }
                MessageView::Error(h) => {
                    let hata = h.error();
                    let detay = format!("{hata} ({:?})", h.debug());
                    // No decoder for the file: it can still go as it is, like without an encoder. · Dosyanın çözücüsü yok: kodlayıcı yokken olduğu gibi yine de gidebilir.
                    let cozucu_yok = hata.matches(gst::StreamError::CodecNotFound) || hata.matches(gst::CoreError::MissingPlugin);
                    break Err(if cozucu_yok { VideoHata::KodlayiciYok(detay) } else { VideoHata::Diger(detay) });
                }
                _ => {}
            }
        }
        if kesme_uygulandi {
            if let Some(pos) = boru.query_position::<gst::ClockTime>() {
                let gecen = pos.mseconds().saturating_sub(basla_ms);
                let y = ((gecen * 100) / hedef_sure_ms.max(1)).min(99) as u32;
                ILERLEME.store(y, Ordering::Relaxed);
            }
        }
    };

    let _ = boru.set_state(gst::State::Null);
    if sonuc.is_err() {
        let _ = std::fs::remove_file(cikti);
    }
    sonuc
}

/// Remuxes without re-encoding (`parsebin` → `mp4mux(faststart=true)` → `filesink`) while stripping tags.
/// Yeniden kodlamadan yeniden paketler (`parsebin` → `mp4mux(faststart=true)` → `filesink`) ve etiketleri siler.
pub fn remux(
    girdi: &Path,
    cikti: &Path,
    bilgi: &VideoBilgi,
    basla_ms: u64,
    bitis_ms: u64,
    sessiz: bool,
    ustveri_sil: bool,
) -> Result<SikistirmaSonucu, VideoHata> {
    baslat().map_err(VideoHata::Diger)?;
    IPTAL.store(false, Ordering::SeqCst);
    ILERLEME.store(0, Ordering::Relaxed);

    // Fast lossless path: untrimmed, unmuted MP4 can be cleaned and faststarted in pure Rust without GStreamer.
    // Hızlı kayıpsız yol: kesilmemiş ve sessizleştirilmemiş MP4, GStreamer'sız saf Rust ile temizlenip faststart yapılabilir.
    let kesildi = basla_ms > 50 || (bitis_ms > 0 && bilgi.sure_ms > 0 && bitis_ms + 100 < bilgi.sure_ms);
    if !kesildi && !sessiz {
        if let Ok(true) = crate::mp4_temizle::temizle_ve_faststart(girdi, cikti, ustveri_sil) {
            ILERLEME.store(100, Ordering::Relaxed);
            return Ok(SikistirmaSonucu {
                genislik: bilgi.genislik,
                yukseklik: bilgi.yukseklik,
                sure_ms: bilgi.sure_ms,
            });
        }
    }

    let boru = gst::Pipeline::new();
    let src = gst::ElementFactory::make("filesrc").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    src.set_property("location", girdi.to_string_lossy().as_ref());
    let parse = gst::ElementFactory::make("parsebin").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let mux = gst::ElementFactory::make("mp4mux").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    mux.set_property("faststart", true);
    if ustveri_sil {
        mux_etiket_temizle(&mux);
    }
    let sink = gst::ElementFactory::make("filesink").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    sink.set_property("location", cikti.to_string_lossy().as_ref());

    boru.add_many([&src, &parse, &mux, &sink]).map_err(|e| VideoHata::Diger(e.to_string()))?;
    src.link(&parse).map_err(|e| VideoHata::Diger(e.to_string()))?;
    mux.link(&sink).map_err(|e| VideoHata::Diger(e.to_string()))?;

    let boru_zayif = boru.downgrade();
    let mux_zayif = mux.downgrade();
    let video_bagli = Arc::new(AtomicBool::new(false));
    let ses_bagli = Arc::new(AtomicBool::new(false));
    let uyumsuz = Arc::new(AtomicBool::new(false));
    let uyumsuz_cb = uyumsuz.clone();

    parse.connect_pad_added(move |_, pad| {
        let Some(p) = boru_zayif.upgrade() else { return };
        let Some(m) = mux_zayif.upgrade() else { return };
        let caps = pad.current_caps().unwrap_or_else(|| pad.query_caps(None));
        let Some(s) = caps.structure(0) else { return };
        let ad = s.name().as_str();

        let hedef_sablon = if ad.starts_with("video/") {
            if video_bagli.swap(true, Ordering::SeqCst) {
                return;
            }
            if ad != "video/x-h264" && ad != "video/x-h265" {
                uyumsuz_cb.store(true, Ordering::SeqCst);
                return;
            }
            "video_%u"
        } else if ad.starts_with("audio/") && !sessiz {
            if ses_bagli.swap(true, Ordering::SeqCst) {
                return;
            }
            if ad != "audio/mpeg" && ad != "audio/x-opus" {
                uyumsuz_cb.store(true, Ordering::SeqCst);
                return;
            }
            "audio_%u"
        } else {
            return;
        };

        let Ok(kuyruk) = gst::ElementFactory::make("queue").build() else { return };
        if p.add(&kuyruk).is_err() {
            return;
        }
        let _ = kuyruk.sync_state_with_parent();
        let Some(q_giris) = kuyruk.static_pad("sink") else { return };
        let Some(q_cikis) = kuyruk.static_pad("src") else { return };
        let Some(mux_giris) = m.request_pad_simple(hedef_sablon) else { return };
        if ustveri_sil {
            etiket_probu_ekle(&mux_giris);
        }
        if pad.link(&q_giris).is_err() || q_cikis.link(&mux_giris).is_err() {
            uyumsuz_cb.store(true, Ordering::SeqCst);
        }
    });

    boru_calistir(&boru, basla_ms, bitis_ms, bilgi.sure_ms, cikti)?;
    if uyumsuz.load(Ordering::SeqCst) {
        let _ = std::fs::remove_file(cikti);
        return Err(VideoHata::Diger("remux için uyumsuz akış".into()));
    }
    if ustveri_sil {
        let _ = crate::mp4_temizle::yerinde_temizle(cikti, true);
    }
    let yeni = incele(cikti).ok();
    Ok(SikistirmaSonucu {
        genislik: yeni.as_ref().map(|b| b.genislik).filter(|&w| w > 0).unwrap_or(bilgi.genislik),
        yukseklik: yeni.as_ref().map(|b| b.yukseklik).filter(|&h| h > 0).unwrap_or(bilgi.yukseklik),
        sure_ms: yeni.as_ref().map(|b| b.sure_ms).filter(|&s| s > 0).unwrap_or(bilgi.sure_ms),
    })
}

/// Transcodes to H.264 + AAC MP4 (`+faststart`) with runtime encoder fallback, resolution scaling, FPS capping, and tag stripping.
/// Çalışma anı kodlayıcı seçimi, çözünürlük küçültme, kare hızı sınırı ve etiket silme ile H.264 + AAC MP4 (`+faststart`) üretir.
#[allow(clippy::too_many_arguments)]
pub fn sikistir(
    girdi: &Path,
    cikti: &Path,
    bilgi: &VideoBilgi,
    hedef_yukseklik: u32,
    video_bitrate_bps: u32,
    maks_fps: u32,
    basla_ms: u64,
    bitis_ms: u64,
    sessiz: bool,
    ustveri_sil: bool,
) -> Result<SikistirmaSonucu, VideoHata> {
    baslat().map_err(VideoHata::Diger)?;
    IPTAL.store(false, Ordering::SeqCst);
    ILERLEME.store(0, Ordering::Relaxed);

    let Some(h264_adi) = h264_kodlayici_sec() else {
        return Err(VideoHata::KodlayiciYok("H.264 kodlayıcı bulunamadı (vah264enc / vaapih264enc / x264enc / openh264enc)".into()));
    };
    let ses_kodla = bilgi.ses_var && !sessiz;
    let aac_adi = if ses_kodla {
        match aac_kodlayici_sec() {
            Some(ad) => Some(ad),
            None => return Err(VideoHata::KodlayiciYok("AAC ses kodlayıcı bulunamadı (avenc_aac / fdkaacenc / voaacenc / faac)".into())),
        }
    } else {
        None
    };

    info!("Linux video sıkıştırma: video={h264_adi}, ses={aac_adi:?}, hedef_bps={video_bitrate_bps}");

    // Scale by short edge and never upscale; keep even dimensions for H.264 YUV420. Leave (0, 0) if probe dimensions are unknown.
    // Kısa kenara göre küçült ve asla büyütme; H.264 YUV420 için çift boyut koru. İnceleme boyutu bilinmiyorsa (0, 0) bırak.
    let (hedef_g, hedef_y) = if bilgi.genislik > 0 && bilgi.yukseklik > 0 {
        let kisa = bilgi.genislik.min(bilgi.yukseklik);
        if hedef_yukseklik > 0 && kisa > hedef_yukseklik {
            let oran = hedef_yukseklik as f64 / kisa as f64;
            (cift((bilgi.genislik as f64 * oran).round() as u32), cift((bilgi.yukseklik as f64 * oran).round() as u32))
        } else {
            (cift(bilgi.genislik), cift(bilgi.yukseklik))
        }
    } else {
        (0, 0)
    };

    let boru = gst::Pipeline::new();
    let src = gst::ElementFactory::make("filesrc").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    src.set_property("location", girdi.to_string_lossy().as_ref());
    let decode = gst::ElementFactory::make("decodebin").build().map_err(|e| VideoHata::Diger(e.to_string()))?;

    let v_kuyruk = gst::ElementFactory::make("queue").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let v_cevir = gst::ElementFactory::make("videoconvert").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let v_olcek = gst::ElementFactory::make("videoscale").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let v_hiz = gst::ElementFactory::make("videorate").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let v_caps = gst::ElementFactory::make("capsfilter").build().map_err(|e| VideoHata::Diger(e.to_string()))?;

    let mut caps_yapi = gst::Caps::builder("video/x-raw");
    if hedef_g >= 2 && hedef_y >= 2 {
        caps_yapi = caps_yapi.field("width", hedef_g as i32).field("height", hedef_y as i32);
    }
    if maks_fps > 1 {
        caps_yapi = caps_yapi.field("framerate", gst::FractionRange::new(gst::Fraction::new(1, 1), gst::Fraction::new(maks_fps as i32, 1)));
    }
    if matches!(h264_adi, "x264enc" | "openh264enc") {
        caps_yapi = caps_yapi.field("format", "I420");
    }
    v_caps.set_property("caps", caps_yapi.build());

    let v_enc = gst::ElementFactory::make(h264_adi).build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let kbps = (video_bitrate_bps / 1000).max(120);
    // Each GStreamer H.264 encoder expects different units (openh264enc = bit/s; VA / x264 = kbit/s).
    // Her GStreamer H.264 kodlayıcısı farklı birim bekler (openh264enc = bit/sn; VA / x264 = kbit/sn).
    match h264_adi {
        "openh264enc" => {
            if v_enc.find_property("bitrate").is_some() {
                v_enc.set_property_from_str("bitrate", &video_bitrate_bps.max(120_000).to_string());
            }
            if v_enc.find_property("rate-control").is_some() {
                v_enc.set_property_from_str("rate-control", "bitrate");
            }
        }
        "x264enc" => {
            if v_enc.find_property("bitrate").is_some() {
                v_enc.set_property_from_str("bitrate", &kbps.to_string());
            }
            if v_enc.find_property("speed-preset").is_some() {
                v_enc.set_property_from_str("speed-preset", "veryfast");
            }
            if v_enc.find_property("key-int-max").is_some() {
                v_enc.set_property_from_str("key-int-max", "60");
            }
        }
        _ => {
            if v_enc.find_property("bitrate").is_some() {
                v_enc.set_property_from_str("bitrate", &kbps.to_string());
            }
        }
    }

    let v_parse = gst::ElementFactory::make("h264parse").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    let mux = gst::ElementFactory::make("mp4mux").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    mux.set_property("faststart", true);
    if ustveri_sil {
        mux_etiket_temizle(&mux);
    }
    let sink = gst::ElementFactory::make("filesink").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
    sink.set_property("location", cikti.to_string_lossy().as_ref());

    boru.add_many([&src, &decode, &v_kuyruk, &v_cevir, &v_olcek, &v_hiz, &v_caps, &v_enc, &v_parse, &mux, &sink])
        .map_err(|e| VideoHata::Diger(e.to_string()))?;
    src.link(&decode).map_err(|e| VideoHata::Diger(e.to_string()))?;
    gst::Element::link_many([&v_kuyruk, &v_cevir, &v_olcek, &v_hiz, &v_caps, &v_enc, &v_parse])
        .map_err(|e| VideoHata::Diger(e.to_string()))?;

    let v_mux_pad = mux.request_pad_simple("video_%u").ok_or_else(|| VideoHata::Diger("mp4mux video pad yok".into()))?;
    if ustveri_sil {
        etiket_probu_ekle(&v_mux_pad);
    }
    v_parse
        .static_pad("src")
        .ok_or_else(|| VideoHata::Diger("h264parse src yok".into()))?
        .link(&v_mux_pad)
        .map_err(|e| VideoHata::Diger(format!("video mux bağı: {e}")))?;
    mux.link(&sink).map_err(|e| VideoHata::Diger(e.to_string()))?;

    let a_kuyruk_opt = if let Some(ses_kodlayici) = aac_adi {
        let a_kuyruk = gst::ElementFactory::make("queue").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
        let a_cevir = gst::ElementFactory::make("audioconvert").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
        let a_ornek = gst::ElementFactory::make("audioresample").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
        let a_enc = gst::ElementFactory::make(ses_kodlayici).build().map_err(|e| VideoHata::Diger(e.to_string()))?;
        let ses_bps: u32 = if bilgi.ses_kanali == 1 { 64_000 } else { 96_000 };
        if a_enc.find_property("bitrate").is_some() {
            a_enc.set_property_from_str("bitrate", &ses_bps.to_string());
        }
        let a_parse = gst::ElementFactory::make("aacparse").build().map_err(|e| VideoHata::Diger(e.to_string()))?;
        boru.add_many([&a_kuyruk, &a_cevir, &a_ornek, &a_enc, &a_parse])
            .map_err(|e| VideoHata::Diger(e.to_string()))?;
        gst::Element::link_many([&a_kuyruk, &a_cevir, &a_ornek, &a_enc, &a_parse])
            .map_err(|e| VideoHata::Diger(e.to_string()))?;
        let a_mux_pad = mux.request_pad_simple("audio_%u").ok_or_else(|| VideoHata::Diger("mp4mux audio pad yok".into()))?;
        if ustveri_sil {
            etiket_probu_ekle(&a_mux_pad);
        }
        a_parse
            .static_pad("src")
            .ok_or_else(|| VideoHata::Diger("aacparse src yok".into()))?
            .link(&a_mux_pad)
            .map_err(|e| VideoHata::Diger(format!("ses mux bağı: {e}")))?;
        Some(a_kuyruk)
    } else {
        None
    };

    let video_bagli = Arc::new(AtomicBool::new(false));
    let ses_bagli = Arc::new(AtomicBool::new(false));
    // A plain Fedora cannot decode H.265: decodebin then gives the sound alone, and the muxer would wait for the picture forever.
    // Düz Fedora H.265 çözemez: decodebin o zaman yalnızca sesi verir, paketleyici de görüntüyü sonsuza dek beklerdi.
    let (video_geldi, ses_geldi, ses_beklenir) = (video_bagli.clone(), ses_bagli.clone(), a_kuyruk_opt.is_some());
    decode.connect_no_more_pads(move |d| {
        if !video_geldi.load(Ordering::SeqCst) || (ses_beklenir && !ses_geldi.load(Ordering::SeqCst)) {
            gst::element_error!(d, gst::StreamError::CodecNotFound, ["bu video için çözücü yok"]);
        }
    });
    decode.connect_pad_added(move |_, yeni_pad| {
        let caps = yeni_pad.current_caps().unwrap_or_else(|| yeni_pad.query_caps(None));
        let Some(ad) = caps.structure(0).map(|s| s.name().as_str()) else { return };
        if ad.starts_with("video/") && !video_bagli.swap(true, Ordering::SeqCst) {
            if let Some(sink_pad) = v_kuyruk.static_pad("sink") {
                if let Err(e) = yeni_pad.link(&sink_pad) {
                    warn!("decodebin video bağı kurulamadı: {e}");
                }
            }
        } else if ad.starts_with("audio/") && !ses_bagli.swap(true, Ordering::SeqCst) {
            if let Some(ref ak) = a_kuyruk_opt {
                if let Some(sink_pad) = ak.static_pad("sink") {
                    if let Err(e) = yeni_pad.link(&sink_pad) {
                        warn!("decodebin ses bağı kurulamadı: {e}");
                    }
                }
            }
        }
    });

    boru_calistir(&boru, basla_ms, bitis_ms, bilgi.sure_ms, cikti)?;
    if ustveri_sil {
        let _ = crate::mp4_temizle::yerinde_temizle(cikti, true);
    }
    let yeni = incele(cikti).ok();
    Ok(SikistirmaSonucu {
        genislik: yeni.as_ref().map(|b| b.genislik).filter(|&w| w > 0).unwrap_or(hedef_g),
        yukseklik: yeni.as_ref().map(|b| b.yukseklik).filter(|&h| h > 0).unwrap_or(hedef_y),
        sure_ms: yeni.as_ref().map(|b| b.sure_ms).filter(|&s| s > 0).unwrap_or(bilgi.sure_ms),
    })
}
