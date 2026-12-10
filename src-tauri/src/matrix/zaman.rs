//! Room timeline: open, stream to the UI, paginate backwards, send, mark as read.
//! Oda zaman çizelgesi: aç, arayüze akıt, geriye sayfala, gönder, okundu işaretle.
//!
//! Simplest robust approach: on every diff batch we apply the diffs to our own copy of the item list and then send the
//! WHOLE mapped list to the UI. Rooms are small enough for this; if it ever gets slow, switch to sending the diffs.
//! En basit sağlam yaklaşım: her değişiklik grubunda farkları kendi liste kopyamıza uygular, sonra eşlenmiş
//! TÜM listeyi arayüze yollarız. Odalar buna yetecek kadar küçük; yavaşlarsa farkları göndermeye geçilir.

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};

use eyeball_im::{Vector, VectorDiff};
use futures_util::{FutureExt, StreamExt};
use matrix_sdk::{
    room::edit::EditedContent,
    ruma::{
        api::client::receipt::create_receipt::v3::ReceiptType,
        events::{
            poll::{
                start::PollKind,
                unstable_end::UnstablePollEndEventContent,
                unstable_response::UnstablePollResponseEventContent,
                unstable_start::{
                    NewUnstablePollStartEventContent, UnstablePollAnswer, UnstablePollAnswers, UnstablePollStartContentBlock,
                    UnstablePollStartEventContent,
                },
            },
            room::message::{MessageFormat, MessageType, RoomMessageEventContent, RoomMessageEventContentWithoutRelation},
            AnyMessageLikeEventContent, Mentions, StateEventType,
        },
        EventId, OwnedEventId, OwnedUserId, RoomId, UInt, UserId,
    },
    Client, Room,
};
use matrix_sdk_ui::timeline::{
    EventSendState, EventTimelineItem, InReplyToDetails, MsgLikeContent, MsgLikeKind, PollResult, RoomExt, TimelineDetails,
    TimelineEventItemId, TimelineItem, TimelineItemContent, VirtualTimelineItem,
};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, oneshot};
use tracing::warn;

use crate::{
    durum::{AcikZaman, AppState},
    hata::{Hata, Sonuc},
    matrix::odalar::{bas_harf, oda_adi},
    tipler::{
        AnketBilgisi, AnketSecenegi, AramaSatiri, AramaSonucu, GonderimDurumu, KisiBilgisi, MedyaIlerleme, MesajGonderIstegi,
        OdaBilgisi, OkuyanKisi, Tepki, YanitBilgisi, YaziyorGuncelleme, ZamanFark, ZamanGuncelleme, ZamanHazir, ZamanOgesi,
        ZamanTuru,
    },
};

pub const OLAY_ZAMAN: &str = "zaman-guncellendi";
pub const OLAY_ZAMAN_FARK: &str = "zaman-fark";
pub const OLAY_YAZIYOR: &str = "yaziyor-guncellendi";

/// Events requested per backward pagination call (large enough to stay ahead of fast scrolling without stalling).
/// Her geri sayfalama çağrısında istenen olay sayısı (hızlı kaydırmanın önünde kalacak kadar büyük, takılmayacak kadar ölçülü).
const SAYFA_BOYU: u16 = 80;
/// Minimum items targeted right after opening a room so the viewport and top buffer start full.
/// Oda açıldıktan hemen sonra hedeflenen en az öğe sayısı; görünüm ve üst tampon dolu başlasın.
const ILK_HEDEF: usize = 40;
/// Extra backward pages `geri_sayfala` may fetch in one call when a page holds only filtered/aggregated events.
/// Bir sayfa yalnızca süzülen/toplanan olayları içerdiğinde `geri_sayfala`'nın tek çağrıda deneyebileceği en fazla sayfa.
const BOS_SAYFA_DENEME: usize = 3;
/// Rooms up to this member count include live read receipts on all loaded messages (DMs and small groups).
/// Larger groups still include live read receipts on the newest messages without scanning old history.
/// Bu üye sayısına kadar olan odalar yüklü tüm mesajlarda canlı okundu bilgisi taşır (DM ve küçük gruplar).
/// Daha büyük gruplar eski geçmişi taramadan yalnızca en yeni mesajlarda canlı okundu bilgisi taşır.
const OKUNDU_TUM_UYE_SINIRI: u64 = 20;
/// Number of newest visible messages that carry live read receipts in larger groups.
/// Daha büyük gruplarda canlı okundu bilgisi taşıyan en yeni görünür mesaj sayısı.
const OKUNDU_SON_MESAJ: usize = 20;

/// Pauses intermediate diff publishes while `geri_sayfala` or `olaya_git` paginates, always restoring on drop.
/// `geri_sayfala` ya da `olaya_git` sayfalarken ara fark yayınlarını duraklatır; drop'ta her zaman geri açar.
struct YayinDuraklat(Arc<AtomicBool>);

impl YayinDuraklat {
    fn baslat(bayrak: &Arc<AtomicBool>) -> Self {
        bayrak.store(true, Ordering::SeqCst);
        Self(bayrak.clone())
    }
}

impl Drop for YayinDuraklat {
    fn drop(&mut self) {
        self.0.store(false, Ordering::SeqCst);
    }
}

type YayinIstegi = (bool, oneshot::Sender<()>);

/// Everything `esle` needs besides the item itself, resolved once per publish (async lookups cannot run inside the sync mapper).
/// `esle`nin öğenin kendisi dışında ihtiyaç duyduğu her şey; yayın başına bir kez çözülür (async sorgular eşleyicinin içinde çalışamaz).
struct Baglam {
    ben: OwnedUserId,
    /// Names / avatars of everyone who reacted or has a read receipt · Tepki verenlerin ve okundu bilgisi olanların adı / avatarı
    profiller: HashMap<OwnedUserId, KisiBilgisi>,
    kendini_silebilir: bool,
    baskasini_silebilir: bool,
    sabitleyebilir: bool,
    sabitler: HashSet<String>,
    /// Index in `ogeler` from which live read receipts are attached (0 in small rooms; last `OKUNDU_SON_MESAJ` visible items in larger groups).
    /// Canlı okundu bilgisinin ekleneceği başlangıç `ogeler` dizini (küçük odalarda 0; büyük gruplarda son `OKUNDU_SON_MESAJ` görünür öğe).
    okuyucu_baslangic: usize,
}

/// Name + avatar of a member from the local store (no network): display name → localpart.
/// Yerel depodan üyenin adı + avatarı (ağ yok): görünen ad → kullanıcı adı kısmı.
pub async fn kisi_bilgisi(room: &Room, id: &UserId) -> KisiBilgisi {
    let uye = room.get_member_no_sync(id).await.ok().flatten();
    let ad = uye
        .as_ref()
        .and_then(|m| m.display_name().map(str::to_owned))
        .filter(|a| !a.is_empty())
        .unwrap_or_else(|| id.localpart().to_owned());
    KisiBilgisi { id: id.to_string(), ad, avatar_mxc: uye.as_ref().and_then(|m| m.avatar_url().map(|a| a.to_string())) }
}

/// Cached room power-level booleans so rapid timeline diffs skip repeated state-store reads.
/// Hızlı zaman çizelgesi farklarında yinelenen durum deposu okumalarını atlamak için önbellekli yetki bayrakları.
struct YetkiOnbellek {
    kendini_silebilir: bool,
    baskasini_silebilir: bool,
    sabitleyebilir: bool,
    zaman: Instant,
}

const YETKI_ONBELLEK_SURESI: Duration = Duration::from_secs(15);

/// Everything outside `TimelineItem` that affects `esle`: when this matches the previous emit, unchanged `Arc<TimelineItem>`
/// pointers are guaranteed to map to the exact same `ZamanOgesi`.
/// `TimelineItem` dışında `esle`'yi etkileyen her şey: önceki yayınla aynıysa değişmeyen `Arc<TimelineItem>` işaretçileri
/// birebir aynı `ZamanOgesi`'ni üretir.
#[derive(PartialEq, Eq)]
struct BaglamAnahtar {
    kendini_silebilir: bool,
    baskasini_silebilir: bool,
    sabitleyebilir: bool,
    sabitler: Vec<String>,
    arama_surum: u64,
}

#[derive(Default)]
struct YayinDurumu {
    profiller: HashMap<OwnedUserId, KisiBilgisi>,
    yetki: Option<YetkiOnbellek>,
    /// unique_id -> (Arc<TimelineItem>, readers_included, mapped Option<ZamanOgesi>) for zero-clone reuse across emits.
    /// unique_id -> (Arc<TimelineItem>, okuyucu_dahil, eşlenmiş Option<ZamanOgesi>); yayınlar arası kopyasız yeniden kullanım için.
    ogeler: HashMap<String, (Arc<TimelineItem>, bool, Option<ZamanOgesi>)>,
    onceki_sira: Vec<String>,
    onceki_baglam: Option<BaglamAnahtar>,
    onceki_basa: bool,
    arama_surum: u64,
    yayin_sayaci: u64,
}

/// First index in `ogeler` whose items should carry live read receipts.
/// Small rooms (<= `OKUNDU_TUM_UYE_SINIRI`) keep receipts across the whole loaded timeline so DM read ticks stay accurate;
/// larger rooms restrict receipts to the newest `OKUNDU_SON_MESAJ` visible messages to keep member lookups and IPC payloads tiny.
/// Canlı okundu bilgisi taşıyacak öğelerin `ogeler` içindeki ilk dizini.
/// Küçük odalar (<= `OKUNDU_TUM_UYE_SINIRI`) DM çift tikinin doğru kalması için tüm yüklü çizelgede tutar;
/// büyük odalar üye sorgularını ve IPC boyutunu küçük tutmak için son `OKUNDU_SON_MESAJ` görünür mesajla sınırlar.
fn okuyucu_baslangic_bul(room: &Room, ogeler: &Vector<Arc<TimelineItem>>) -> usize {
    if room.joined_members_count() <= OKUNDU_TUM_UYE_SINIRI {
        return 0;
    }
    let mut kalan = OKUNDU_SON_MESAJ;
    for i in (0..ogeler.len()).rev() {
        let Some(o) = ogeler.get(i) else { continue };
        let gorunur = o
            .as_event()
            .is_some_and(|e| matches!(e.content(), TimelineItemContent::CallInvite | TimelineItemContent::MsgLike(_)));
        if gorunur {
            kalan -= 1;
            if kalan == 0 {
                return i;
            }
        }
    }
    0
}

async fn baglam_kur(
    room: &Room,
    ogeler: &Vector<Arc<TimelineItem>>,
    mut onbellek: Option<&mut HashMap<OwnedUserId, KisiBilgisi>>,
    mut yetki_onbellek: Option<&mut Option<YetkiOnbellek>>,
) -> Baglam {
    let ben = room.own_user_id().to_owned();
    // Power levels decide which "Sil" / "Sabitle" actions are offered; the server stays the real judge.
    // Yetki düzeyleri hangi "Sil" / "Sabitle" eylemlerinin sunulacağını belirler; gerçek hakem yine sunucudur.
    let (baskasini, kendini, sabitle) = if let Some(Some(y)) = yetki_onbellek.as_deref() {
        if y.zaman.elapsed() < YETKI_ONBELLEK_SURESI {
            (y.baskasini_silebilir, y.kendini_silebilir, y.sabitleyebilir)
        } else {
            let v = match room.power_levels().await {
                Ok(pl) => (
                    pl.user_can_redact_event_of_other(&ben),
                    pl.user_can_redact_own_event(&ben),
                    pl.user_can_send_state(&ben, StateEventType::RoomPinnedEvents),
                ),
                Err(_) => (false, true, false),
            };
            if let Some(slot) = yetki_onbellek.as_deref_mut() {
                *slot = Some(YetkiOnbellek { baskasini_silebilir: v.0, kendini_silebilir: v.1, sabitleyebilir: v.2, zaman: Instant::now() });
            }
            v
        }
    } else {
        let v = match room.power_levels().await {
            Ok(pl) => (
                pl.user_can_redact_event_of_other(&ben),
                pl.user_can_redact_own_event(&ben),
                pl.user_can_send_state(&ben, StateEventType::RoomPinnedEvents),
            ),
            Err(_) => (false, true, false),
        };
        if let Some(slot) = yetki_onbellek.as_deref_mut() {
            *slot = Some(YetkiOnbellek { baskasini_silebilir: v.0, kendini_silebilir: v.1, sabitleyebilir: v.2, zaman: Instant::now() });
        }
        v
    };
    let sabitler = room.pinned_event_ids().unwrap_or_default().into_iter().map(|e| e.to_string()).collect();
    let okuyucu_baslangic = okuyucu_baslangic_bul(room, ogeler);

    let mut idler: HashSet<OwnedUserId> = HashSet::new();
    for (idx, o) in ogeler.iter().enumerate() {
        let Some(e) = o.as_event() else { continue };
        if idx >= okuyucu_baslangic {
            let gonderen = e.sender();
            for u in e.read_receipts().keys() {
                if u.as_str() != ben.as_str() && u.as_str() != gonderen.as_str() {
                    idler.insert(u.clone());
                }
            }
        }
        if let Some(m) = e.content().as_msglike() {
            for (_, kimler) in m.reactions.iter() {
                idler.extend(kimler.keys().cloned());
            }
        }
    }
    let mut profiller = HashMap::with_capacity(idler.len());
    let mut eksikler: Vec<OwnedUserId> = Vec::new();
    for id in idler {
        if let Some(k) = onbellek.as_deref().and_then(|m| m.get(&id)).cloned() {
            profiller.insert(id, k);
        } else {
            eksikler.push(id);
        }
    }
    // Resolve uncached member profiles concurrently instead of awaiting store reads one by one.
    // Önbellekte olmayan üye profillerini depo okumalarını tek tek beklemek yerine eşzamanlı çöz.
    if !eksikler.is_empty() {
        let yeniler: Vec<(OwnedUserId, KisiBilgisi)> = futures_util::stream::iter(eksikler)
            .map(|id| async move {
                let k = kisi_bilgisi(room, &id).await;
                (id, k)
            })
            .buffer_unordered(8)
            .collect()
            .await;
        for (id, k) in yeniler {
            if let Some(m) = onbellek.as_deref_mut() {
                m.insert(id.clone(), k.clone());
            }
            profiller.insert(id, k);
        }
    }
    Baglam { ben, profiller, kendini_silebilir: kendini, baskasini_silebilir: baskasini, sabitleyebilir: sabitle, sabitler, okuyucu_baslangic }
}

fn gonderen_adi(o: &EventTimelineItem) -> String {
    if let TimelineDetails::Ready(profil) = o.sender_profile() {
        if let Some(ad) = profil.display_name.as_ref().filter(|a| !a.is_empty()) {
            return ad.clone();
        }
    }
    // "@ayse:example.org" → "ayse"
    o.sender().localpart().to_owned()
}

/// A date divider / read marker row: no sender, no content, only the new fields at their empty values.
/// Tarih ayırıcı / okundu işareti satırı: gönderen yok, içerik yok; yeni alanlar boş değerlerinde.
fn sanal_oge(id: String, zaman: u64, tur: ZamanTuru) -> ZamanOgesi {
    ZamanOgesi {
        id,
        gonderen: String::new(),
        gonderen_ad: String::new(),
        kendi: false,
        zaman,
        tur,
        metin: None,
        durum: GonderimDurumu::Gonderildi,
        gonderen_avatar_mxc: None,
        arama: None,
        medya: None,
        olay_id: None,
        html: None,
        duzenlendi: false,
        tepkiler: Vec::new(),
        yanit: None,
        okuyanlar: Vec::new(),
        anket: None,
        silinebilir: false,
        sabit: false,
        duzenlenebilir: false,
    }
}

/// Outcome of the call behind an `m.call.invite` item, from what the call handlers recorded.
/// Bir `m.call.invite` öğesinin ardındaki aramanın sonucu; arama işleyicilerinin kaydettiklerinden.
fn arama_satiri(app: &AppHandle, o: &EventTimelineItem) -> AramaSatiri {
    let arama_id = o
        .original_json()
        .and_then(|r| r.get_field::<serde_json::Value>("content").ok().flatten())
        .and_then(|c| c.get("call_id").and_then(|i| i.as_str()).map(str::to_owned));
    let kayit = arama_id.and_then(|id| app.state::<AppState>().arama_gecmisi.lock().ok().and_then(|m| m.get(&id).cloned()));
    let Some(k) = kayit else { return AramaSatiri { sonuc: AramaSonucu::Bilinmiyor, sure_sn: None } };
    if let Some(cevap) = k.cevap_ms {
        let sure = k.bitis_ms.map(|b| b.saturating_sub(cevap) / 1000);
        return AramaSatiri { sonuc: AramaSonucu::Yapildi, sure_sn: sure };
    }
    if k.reddedildi {
        return AramaSatiri { sonuc: AramaSonucu::Reddedildi, sure_sn: None };
    }
    if k.bitis_ms.is_some() {
        return AramaSatiri { sonuc: AramaSonucu::Cevapsiz, sure_sn: None };
    }
    AramaSatiri { sonuc: AramaSonucu::Bilinmiyor, sure_sn: None }
}

/// One-line text of a message-like item (reply quote, pinned bar): media get a label, long text is cut.
/// Mesaj benzeri öğenin tek satırlık metni (yanıt alıntısı, sabit çubuğu): medyaya etiket verilir, uzun metin kısaltılır.
pub fn icerik_metni(c: &TimelineItemContent) -> Option<String> {
    let m = c.as_msglike()?;
    let ham = match &m.kind {
        MsgLikeKind::Message(mesaj) => match mesaj.msgtype() {
            MessageType::Image(_) => "Fotoğraf".to_owned(),
            MessageType::Video(_) => "Video".to_owned(),
            MessageType::Audio(_) => "Ses".to_owned(),
            MessageType::File(_) => "Dosya".to_owned(),
            t => t.body().to_owned(),
        },
        MsgLikeKind::Sticker(_) => "Çıkartma".to_owned(),
        MsgLikeKind::Poll(p) => p.results().question,
        _ => return None,
    };
    Some(ham.lines().next().unwrap_or("").chars().take(140).collect())
}

fn yanit_bilgisi(y: &InReplyToDetails) -> YanitBilgisi {
    let olay_id = y.event_id.to_string();
    match &y.event {
        TimelineDetails::Ready(e) => {
            let ad = match &e.sender_profile {
                TimelineDetails::Ready(p) => p.display_name.clone().filter(|a| !a.is_empty()),
                _ => None,
            }
            .unwrap_or_else(|| e.sender.localpart().to_owned());
            YanitBilgisi { olay_id, gonderen: Some(e.sender.to_string()), gonderen_ad: Some(ad), metin: icerik_metni(&e.content), yukleniyor: false }
        }
        // Not fetched yet: the task asks the SDK for it (see `eksik_yanitlari_iste`); the UI shows a placeholder meanwhile.
        // Henüz getirilmedi: görev SDK'dan ister (bkz. `eksik_yanitlari_iste`); arayüz bu arada yer tutucu gösterir.
        TimelineDetails::Unavailable | TimelineDetails::Pending => {
            YanitBilgisi { olay_id, gonderen: None, gonderen_ad: None, metin: None, yukleniyor: true }
        }
        TimelineDetails::Error(_) => YanitBilgisi { olay_id, gonderen: None, gonderen_ad: None, metin: None, yukleniyor: false },
    }
}

fn kisi_yedek(b: &Baglam, id: &UserId) -> KisiBilgisi {
    b.profiller.get(id).cloned().unwrap_or_else(|| KisiBilgisi { id: id.to_string(), ad: id.localpart().to_owned(), avatar_mxc: None })
}

/// Reactions grouped by key (the SDK already aggregates them, one entry per sender). · Anahtara göre gruplu tepkiler (SDK zaten toplar, gönderen başına tek kayıt).
fn tepki_listesi(m: &MsgLikeContent, b: &Baglam) -> Vec<Tepki> {
    m.reactions
        .iter()
        .map(|(anahtar, kimler)| Tepki {
            anahtar: anahtar.clone(),
            sayi: kimler.len() as u32,
            benim: kimler.contains_key(&b.ben),
            kisiler: kimler.keys().map(|u| kisi_yedek(b, u)).collect(),
        })
        .collect()
}

fn anket_bilgisi(r: &PollResult, b: &Baglam, benim: bool) -> AnketBilgisi {
    let secenekler: Vec<AnketSecenegi> = r
        .answers
        .iter()
        .map(|a| {
            let veren = r.votes.get(&a.id);
            AnketSecenegi {
                id: a.id.clone(),
                metin: a.text.clone(),
                oy: veren.map(|v| v.len() as u32).unwrap_or(0),
                benim: veren.is_some_and(|v| v.iter().any(|u| u == b.ben.as_str())),
            }
        })
        .collect();
    AnketBilgisi {
        soru: r.question.clone(),
        toplam_oy: secenekler.iter().map(|s| s.oy).sum(),
        secenekler,
        bitti: r.end_time.is_some(),
        acik: matches!(r.kind, PollKind::Disclosed),
        maks_secim: r.max_selections as u32,
        benim_anketim: benim,
    }
}

/// The HTML body of a text-like message, only when the sender really used the HTML format. · Metin benzeri mesajın HTML gövdesi; yalnızca gönderen gerçekten HTML biçimini kullandıysa.
fn html_govde(t: &MessageType) -> Option<String> {
    let f = match t {
        MessageType::Text(m) => m.formatted.as_ref(),
        MessageType::Notice(m) => m.formatted.as_ref(),
        MessageType::Emote(m) => m.formatted.as_ref(),
        _ => None,
    }?;
    matches!(f.format, MessageFormat::Html).then(|| f.body.clone())
}

fn esle(app: &AppHandle, oge: &TimelineItem, b: &Baglam, okuyucu_al: bool) -> Option<ZamanOgesi> {
    let id = oge.unique_id().0.clone();
    if let Some(sanal) = oge.as_virtual() {
        return match sanal {
            VirtualTimelineItem::DateDivider(ts) => Some(sanal_oge(id, ts.0.into(), ZamanTuru::TarihAyirici)),
            VirtualTimelineItem::ReadMarker => Some(sanal_oge(id, 0, ZamanTuru::OkunmamisAyirici)),
            _ => None,
        };
    }
    let o = oge.as_event()?;
    let mut arama = None;
    let mut medya = None;
    let mut anket = None;
    let mut html = None;
    let mut duzenlendi = false;
    let mut tepkiler = Vec::new();
    let mut yanit = None;
    let (tur, metin) = match o.content() {
        TimelineItemContent::CallInvite => {
            arama = Some(arama_satiri(app, o));
            (ZamanTuru::Arama, None)
        }
        TimelineItemContent::MsgLike(m) => {
            tepkiler = tepki_listesi(m, b);
            yanit = m.in_reply_to.as_ref().map(yanit_bilgisi);
            match &m.kind {
                MsgLikeKind::Message(mesaj) => {
                    duzenlendi = mesaj.is_edited();
                    match mesaj.msgtype() {
                        // Image / video / file / audio: the UI draws `medya`; `metin` is only the caption.
                        // Resim / video / dosya / ses: arayüz `medya`yı çizer; `metin` yalnızca açıklamadır.
                        t @ (MessageType::Image(_) | MessageType::Video(_) | MessageType::File(_) | MessageType::Audio(_)) => {
                            let ilerleme = match o.send_state() {
                                Some(EventSendState::NotSentYet { progress: Some(p) }) => {
                                    Some(MedyaIlerleme { gecerli: p.progress.current as u64, toplam: p.progress.total as u64 })
                                }
                                _ => None,
                            };
                            match crate::matrix::medya::esle(app, t, ilerleme) {
                                Some((zt, aciklama, bilgi)) => {
                                    medya = Some(bilgi);
                                    (zt, aciklama)
                                }
                                None => (ZamanTuru::Diger, Some(mesaj.body().to_owned())),
                            }
                        }
                        t @ (MessageType::Text(_) | MessageType::Notice(_) | MessageType::Emote(_)) => {
                            html = html_govde(t);
                            (ZamanTuru::Metin, Some(mesaj.body().to_owned()))
                        }
                        _ => (ZamanTuru::Diger, Some(mesaj.body().to_owned())),
                    }
                }
                // A sticker is only an image: no bubble, no text. · Çıkartma yalnızca resimdir: balon yok, metin yok.
                MsgLikeKind::Sticker(s) => {
                    medya = Some(crate::matrix::medya::cikartma_esle(app, s.content()));
                    (ZamanTuru::Cikartma, None)
                }
                MsgLikeKind::Poll(p) => {
                    anket = Some(anket_bilgisi(&p.results(), b, o.is_own()));
                    (ZamanTuru::Anket, None)
                }
                MsgLikeKind::Redacted => (ZamanTuru::Silindi, None),
                MsgLikeKind::UnableToDecrypt(_) => (ZamanTuru::SifreCozulemedi, None),
                _ => (ZamanTuru::Diger, None),
            }
        }
        // Membership / state changes are noise for now. · Üyelik / durum değişiklikleri şimdilik gürültü.
        _ => return None,
    };
    let durum = match o.send_state() {
        Some(EventSendState::NotSentYet { .. }) => GonderimDurumu::Gonderiliyor,
        // A passing failure is retried by itself (see kuyruk.rs): only a lasting one needs the user. · Geçici hata kendiliğinden yeniden
        // denenir (bkz. kuyruk.rs): yalnızca kalıcı olan kullanıcıyı ister.
        Some(EventSendState::SendingFailed { is_recoverable: true, .. }) => GonderimDurumu::Bekliyor,
        Some(EventSendState::SendingFailed { .. }) => GonderimDurumu::Hata,
        Some(EventSendState::Sent { .. }) | None => GonderimDurumu::Gonderildi,
    };
    let olay_id = o.event_id().map(|e| e.to_string());
    let silinebilir = olay_id.is_some()
        && !matches!(tur, ZamanTuru::Silindi | ZamanTuru::Arama | ZamanTuru::SifreCozulemedi)
        && if o.is_own() { b.kendini_silebilir } else { b.baskasini_silebilir };
    let okuyanlar = if okuyucu_al {
        let gonderen = o.sender();
        let mut liste: Vec<OkuyanKisi> = Vec::new();
        for (uid, makbuz) in o.read_receipts() {
            if uid.as_str() == b.ben.as_str() || uid.as_str() == gonderen.as_str() {
                continue;
            }
            let k = kisi_yedek(b, uid);
            liste.push(OkuyanKisi {
                id: k.id,
                ad: k.ad,
                avatar_mxc: k.avatar_mxc,
                zaman: makbuz.ts.map(|t| u64::from(t.0)),
            });
        }
        // Newest read receipts first, then alphabetical by display name. · En son okuyanlar önce, sonra ada göre alfabetik.
        liste.sort_by(|a, b| b.zaman.cmp(&a.zaman).then_with(|| a.ad.cmp(&b.ad)));
        liste
    } else {
        Vec::new()
    };
    Some(ZamanOgesi {
        id,
        gonderen: o.sender().to_string(),
        gonderen_ad: gonderen_adi(o),
        kendi: o.is_own(),
        zaman: o.timestamp().0.into(),
        duzenlenebilir: tur == ZamanTuru::Metin && olay_id.is_some() && o.is_editable(),
        sabit: olay_id.as_ref().is_some_and(|e| b.sabitler.contains(e)),
        tur,
        metin,
        durum,
        gonderen_avatar_mxc: match o.sender_profile() {
            TimelineDetails::Ready(p) => p.avatar_url.as_ref().map(|a| a.to_string()),
            _ => None,
        },
        arama,
        medya,
        olay_id,
        html,
        duzenlendi,
        tepkiler,
        yanit,
        okuyanlar,
        anket,
        silinebilir,
    })
}

/// Maps the whole item list and emits it. Used only by fallback paths outside the main timeline task.
/// Bütün öğe listesini eşler ve yayınlar. Yalnızca ana çizelge görevi dışındaki yedek yollarda kullanılır.
async fn yayinla(
    app: &AppHandle,
    room: &Room,
    ogeler: &Vector<Arc<TimelineItem>>,
    ek_basa_ulasildi: bool,
    onbellek: Option<&mut HashMap<OwnedUserId, KisiBilgisi>>,
) {
    let g = guncelleme_kur(app, room, ogeler, ek_basa_ulasildi, onbellek).await;
    let _ = app.emit(OLAY_ZAMAN, g);
}

/// Maps only new/changed `Arc<TimelineItem>` entries and emits either a tiny `zaman-fark` delta or a full `zaman-guncellendi`
/// (first emit, context change such as pins/power-levels/calls, or when >50% of items changed). Skips emitting when nothing visible changed.
/// Yalnızca yeni/değişen `Arc<TimelineItem>` girdilerini eşler ve ya küçük bir `zaman-fark` farkı ya da tam `zaman-guncellendi`
/// yayınlar (ilk yayın, sabit/yetki/arama bağlam değişimi ya da öğelerin >%50'si değiştiğinde). Görünür değişiklik yoksa yayın atlanır.
async fn yayinla_durumlu(
    app: &AppHandle,
    room: &Room,
    ogeler: &Vector<Arc<TimelineItem>>,
    ek_basa_ulasildi: bool,
    durum: &mut YayinDurumu,
    tam_zorla: bool,
) {
    #[cfg(debug_assertions)]
    let bas = Instant::now();
    let basa = ek_basa_ulasildi || ogeler.iter().any(|o| matches!(o.as_virtual(), Some(VirtualTimelineItem::TimelineStart)));
    let baglam = baglam_kur(room, ogeler, Some(&mut durum.profiller), Some(&mut durum.yetki)).await;
    let mut sabitler: Vec<String> = baglam.sabitler.iter().cloned().collect();
    sabitler.sort();
    let anahtar = BaglamAnahtar {
        kendini_silebilir: baglam.kendini_silebilir,
        baskasini_silebilir: baglam.baskasini_silebilir,
        sabitleyebilir: baglam.sabitleyebilir,
        sabitler: sabitler.clone(),
        arama_surum: durum.arama_surum,
    };
    let baglam_ayni = durum.onceki_baglam.as_ref() == Some(&anahtar);
    let mut yeni_onbellek: HashMap<String, (Arc<TimelineItem>, bool, Option<ZamanOgesi>)> = HashMap::with_capacity(ogeler.len());
    let mut sira: Vec<String> = Vec::with_capacity(ogeler.len());
    let mut degisen: Vec<ZamanOgesi> = Vec::new();

    for (idx, o) in ogeler.iter().enumerate() {
        let uid = o.unique_id().0.clone();
        let okuyucu_al = idx >= baglam.okuyucu_baslangic;
        if baglam_ayni {
            if let Some((eski_arc, eski_okuyucu, eski_oge)) = durum.ogeler.remove(&uid) {
                let okuyucu_gecerli = eski_okuyucu == okuyucu_al
                    || (!okuyucu_al && eski_oge.as_ref().map_or(true, |z| z.okuyanlar.is_empty()));
                if Arc::ptr_eq(&eski_arc, o) && okuyucu_gecerli {
                    if eski_oge.is_some() {
                        sira.push(uid.clone());
                    }
                    yeni_onbellek.insert(uid, (eski_arc, okuyucu_al, eski_oge));
                    continue;
                }
            }
        }
        let eslenmis = esle(app, o, &baglam, okuyucu_al);
        if let Some(z) = eslenmis.clone() {
            sira.push(uid.clone());
            degisen.push(z);
        }
        yeni_onbellek.insert(uid, (o.clone(), okuyucu_al, eslenmis));
    }

    let sira_degisti = sira != durum.onceki_sira;
    let basa_degisti = basa != durum.onceki_basa;
    durum.ogeler = yeni_onbellek;

    if durum.yayin_sayaci > 0 && !tam_zorla && baglam_ayni && degisen.is_empty() && !sira_degisti && !basa_degisti {
        return;
    }

    let tam_yolla = durum.yayin_sayaci == 0 || tam_zorla || !baglam_ayni || degisen.len() * 2 >= sira.len();
    if tam_yolla {
        let liste: Vec<ZamanOgesi> = sira
            .iter()
            .filter_map(|id| durum.ogeler.get(id).and_then(|(_, _, z)| z.clone()))
            .collect();
        #[cfg(debug_assertions)]
        tracing::debug!(
            "hız: zaman-guncellendi ({} öğe, {} yeni/değişen) {} ms",
            liste.len(),
            degisen.len(),
            bas.elapsed().as_millis()
        );
        let g = ZamanGuncelleme {
            oda_id: room.room_id().to_string(),
            ogeler: liste,
            basa_ulasildi: basa,
            sabitler,
            sabitleyebilir: baglam.sabitleyebilir,
        };
        let _ = app.emit(OLAY_ZAMAN, g);
    } else {
        #[cfg(debug_assertions)]
        tracing::debug!(
            "hız: zaman-fark ({} toplam, {} değişen) {} ms",
            sira.len(),
            degisen.len(),
            bas.elapsed().as_millis()
        );
        let f = ZamanFark {
            oda_id: room.room_id().to_string(),
            sira: sira.clone(),
            degisen,
            basa_ulasildi: basa,
            sabitler,
            sabitleyebilir: baglam.sabitleyebilir,
        };
        let _ = app.emit(OLAY_ZAMAN_FARK, f);
    }
    durum.onceki_sira = sira;
    durum.onceki_baglam = Some(anahtar);
    durum.onceki_basa = basa;
    durum.yayin_sayaci += 1;
}

/// Whether a diff batch contains our own in-flight local echo (must flush with 0 ms delay for snappy send feedback).
/// Bir fark grubu kendi gönderilmekte olan yerel yankımızı içeriyor mu (anlık gönderim hissi için 0 ms gecikmeyle yayınlanır).
fn yerel_yanki_var_mi(farklar: &[VectorDiff<Arc<TimelineItem>>]) -> bool {
    let kontrol = |o: &Arc<TimelineItem>| o.as_event().is_some_and(|e| e.is_own() && e.send_state().is_some());
    farklar.iter().any(|f| match f {
        VectorDiff::PushBack { value } | VectorDiff::PushFront { value } | VectorDiff::Insert { value, .. } | VectorDiff::Set { value, .. } => kontrol(value),
        VectorDiff::Append { values } | VectorDiff::Reset { values } => values.iter().any(kontrol),
        _ => false,
    })
}

/// A preloaded room for the UI's memory: its header and its newest items. · Arayüz belleği için ön yüklenmiş oda: başlığı ve en yeni öğeleri.
pub async fn hazir_kur(app: &AppHandle, room: &Room, zaman: &matrix_sdk_ui::Timeline) -> ZamanHazir {
    let ogeler = zaman.items().await;
    let mut g = guncelleme_kur(app, room, &ogeler, false, None).await;
    let fazla = g.ogeler.len().saturating_sub(40);
    g.ogeler.drain(..fazla);
    ZamanHazir { bilgi: bilgi_kur(room).await, zaman: g }
}

async fn guncelleme_kur(
    app: &AppHandle,
    room: &Room,
    ogeler: &Vector<Arc<TimelineItem>>,
    ek_basa_ulasildi: bool,
    onbellek: Option<&mut HashMap<OwnedUserId, KisiBilgisi>>,
) -> ZamanGuncelleme {
    let basa = ek_basa_ulasildi || ogeler.iter().any(|o| matches!(o.as_virtual(), Some(VirtualTimelineItem::TimelineStart)));
    let baglam = baglam_kur(room, ogeler, onbellek, None).await;
    let liste = ogeler
        .iter()
        .enumerate()
        .filter_map(|(i, o)| esle(app, o, &baglam, i >= baglam.okuyucu_baslangic))
        .collect();
    let mut sabitler: Vec<String> = baglam.sabitler.iter().cloned().collect();
    sabitler.sort();
    ZamanGuncelleme { oda_id: room.room_id().to_string(), ogeler: liste, basa_ulasildi: basa, sabitler, sabitleyebilir: baglam.sabitleyebilir }
}

/// Counts timeline items that `esle` will render (messages, stickers, polls, calls, undecryptable, redacted).
/// `esle`nin çizeceği zaman çizelgesi öğelerini sayar (mesaj, çıkartma, anket, arama, çözülemeyen, silinmiş).
pub(crate) fn gorunur_sayisi(ogeler: &Vector<Arc<TimelineItem>>) -> usize {
    ogeler
        .iter()
        .filter(|o| {
            o.as_event()
                .is_some_and(|e| matches!(e.content(), TimelineItemContent::CallInvite | TimelineItemContent::MsgLike(_)))
        })
        .count()
}

async fn bilgi_kur(room: &Room) -> OdaBilgisi {
    let ad = oda_adi(room);
    // Run `is_direct` and 1:1 partner lookup concurrently so opening a room never waits sequentially on both store reads.
    // Oda açılışında iki depo okumasını art arda beklememek için `is_direct` ile 1:1 karşı üye sorgusunu eşzamanlı çalıştır.
    let (dm, karsi_kullanici) = tokio::join!(
        async { room.is_direct().await.unwrap_or(false) },
        crate::matrix::odalar::karsi_kullanici(room),
    );
    let avatar_mxc = crate::matrix::odalar::avatar_mxc(room, dm).await;
    OdaBilgisi {
        id: room.room_id().to_string(),
        avatar_harf: bas_harf(&ad),
        ad,
        sifreli: room.encryption_state().is_encrypted(),
        uye_sayisi: room.joined_members_count(),
        avatar_mxc,
        karsi_kullanici,
    }
}

/// Asks the SDK for replied-to events it has not loaded (old replies): the answer arrives as a normal diff and re-publishes.
/// SDK'nın yüklemediği yanıtlanan olayları (eski yanıtlar) ister: cevap normal fark olarak gelir ve yeniden yayınlanır.
fn eksik_yanitlari_iste(zaman: &Arc<matrix_sdk_ui::Timeline>, ogeler: &Vector<Arc<TimelineItem>>, istenen: &mut HashSet<String>) {
    for o in ogeler.iter() {
        let Some(e) = o.as_event() else { continue };
        let (Some(id), Some(m)) = (e.event_id(), e.content().as_msglike()) else { continue };
        let Some(y) = &m.in_reply_to else { continue };
        if matches!(y.event, TimelineDetails::Unavailable) && istenen.insert(id.to_string()) {
            let (z, id) = (zaman.clone(), id.to_owned());
            tokio::spawn(async move {
                let _ = z.fetch_details_for_event(&id).await;
            });
        }
    }
}

/// Whether the timeline currently contains the given event id. · Zaman çizelgesi verilen olay kimliğini şu an içeriyor mu.
fn olay_var_mi(ogeler: &Vector<Arc<TimelineItem>>, aranan: &EventId) -> bool {
    ogeler.iter().any(|o| o.as_event().and_then(|e| e.event_id()) == Some(aranan))
}

/// Opens (or re-uses) the room's timeline and starts forwarding updates.
/// Odanın zaman çizelgesini açar (ya da var olanı kullanır) ve güncellemeleri iletmeye başlar.
pub async fn ac(app: AppHandle, durum: &AppState, client: &Client, oda_id: &str) -> Sonuc<OdaBilgisi> {
    #[cfg(debug_assertions)]
    let acilis_bas = Instant::now();
    let id = RoomId::parse(oda_id)?;
    let room = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    // A space has no message timeline (only state events): opening it as a chat used to leave an empty dark screen.
    // The UI routes spaces to the "Alanlar" view; this is the safety net for any other path (notification, link, search).
    // Alanın mesaj çizelgesi yoktur (yalnızca durum olayları): sohbet olarak açmak boş, karanlık bir ekran bırakıyordu.
    // Arayüz alanları "Alanlar" görünümüne yönlendirir; bu, öteki her yol (bildirim, bağlantı, arama) için güvenlik ağıdır.
    if room.is_space() {
        return Err(Hata::OdaTuru);
    }
    // Subscribe the open room in sliding sync so it gets a deeper timeline than the room-list's limit of 1.
    // Spawned so opening never waits on or fails from it; the lock is dropped before spawning.
    // Açık odayı sliding sync'te abone et ki oda listesinin 1 olan zaman çizelgesi sınırından kurtulsun.
    // Oda açılışını geciktirmemesi ve bozmaması için ayrı görevde çalışır; kilit başlatmadan önce bırakılır.
    let esitleme = durum.oturum.read().await.as_ref().and_then(|o| o.esitleme.clone());
    if let Some(servis) = esitleme {
        let id_abone = id.clone();
        tokio::spawn(async move {
            servis.room_list_service().set_room_subscriptions(&[&*id_abone]).await;
        });
    }

    // The lock is not held while a cold timeline is built: another room must be able to open meanwhile.
    // Soğuk çizelge kurulurken kilit tutulmaz: bu arada başka bir oda açılabilmeli.
    let onceki = durum.zamanlar.lock().await.remove(&id);
    let hazir = match onceki {
        Some(o) => {
            o.gorev.abort();
            Some(o.zaman)
        }
        None => crate::matrix::onyukle::al(&id),
    };
    #[cfg(debug_assertions)]
    let sicakti = hazir.is_some();
    // Build header info and cold timeline in parallel instead of waiting on header store reads before starting the timeline.
    // Çizelgeyi başlatmadan önce başlık depo okumalarını beklemek yerine başlık bilgisi ile soğuk çizelgeyi eşzamanlı kur.
    let (bilgi, zaman_sonuc) = match hazir {
        Some(z) => (bilgi_kur(&room).await, Ok(z)),
        None => {
            let (b, z) = tokio::join!(bilgi_kur(&room), async { room.timeline().await.map(Arc::new) });
            (b, z)
        }
    };
    let zaman = zaman_sonuc?;
    let (baslangic, mut akis) = zaman.subscribe().await;
    #[cfg(debug_assertions)]
    tracing::debug!(
        "hız: oda {} çizelge hazır (sıcak: {}, {} ham öğe) {} ms",
        oda_id,
        sicakti,
        baslangic.len(),
        acilis_bas.elapsed().as_millis()
    );
    // Typing notices of the OTHER people arrive on this channel; the guard keeps the event handler alive while the task runs.
    // BAŞKALARININ yazıyor bildirimleri bu kanaldan gelir; koruma, görev çalıştığı sürece olay işleyicisini canlı tutar.
    let (yazan_koruma, mut yazan_rx) = room.subscribe_to_typing_notifications();

    let kilit = Arc::new(tokio::sync::Mutex::new(()));
    let yayin_duraklat = Arc::new(AtomicBool::new(false));
    let (yayin_iste, mut yayin_rx) = mpsc::unbounded_channel::<YayinIstegi>();
    let (app2, oda_id2, zaman2, room2, kilit2, duraklat2) = (
        app.clone(),
        oda_id.to_owned(),
        zaman.clone(),
        room.clone(),
        kilit.clone(),
        yayin_duraklat.clone(),
    );
    let gorev = tokio::spawn(async move {
        let _yazan_koruma = yazan_koruma;
        let mut yazan_kapali = false;
        let mut yayin_kapali = false;
        let mut istenen_yanitlar: HashSet<String> = HashSet::new();
        let mut yayin_durumu = YayinDurumu::default();
        let mut liste = baslangic;
        yayinla_durumlu(&app2, &room2, &liste, false, &mut yayin_durumu, true).await;
        eksik_yanitlari_iste(&zaman2, &liste, &mut istenen_yanitlar);
        // Load one deeper page of history up front based on VISIBLE items (not raw membership/state noise) so a fresh room
        // opens with a comfortable scroll-up buffer.
        // Yeni açılan oda rahat bir yukarı kaydırma tamponuyla başlasın diye GÖRÜNÜR öğe sayısına göre (ham üyelik/durum
        // gürültüsü değil) en baştan bir sayfa geçmiş yükle.
        if gorunur_sayisi(&liste) < ILK_HEDEF {
            let _kilit = kilit2.lock().await;
            let ilk_len = liste.len();
            match zaman2.paginate_backwards(SAYFA_BOYU).await {
                Ok(basa) => {
                    while let Some(Some(farklar)) = akis.next().now_or_never() {
                        for f in farklar {
                            f.apply(&mut liste);
                        }
                    }
                    if basa || liste.len() != ilk_len {
                        yayinla_durumlu(&app2, &room2, &liste, basa, &mut yayin_durumu, false).await;
                        eksik_yanitlari_iste(&zaman2, &liste, &mut istenen_yanitlar);
                    }
                }
                Err(e) => warn!("ilk geri sayfalama başarısız: {e}"),
            }
        }
        let uyandir = app2.state::<AppState>().arama_degisti.clone();
        loop {
            let mut akis_kapandi = false;
            tokio::select! {
                farklar = akis.next() => {
                    let Some(mut tum_farklar) = farklar else { break };
                    // Drain any diff batches already queued so rapid bursts coalesce into a single IPC emit.
                    // Kuyrukta bekleyen fark gruplarını boşalt ki hızlı dalgalar tek IPC yayınında birleşsin.
                    while let Some(sonraki) = akis.next().now_or_never() {
                        match sonraki {
                            Some(ek) => tum_farklar.extend(ek),
                            None => {
                                akis_kapandi = true;
                                break;
                            }
                        }
                    }
                    // Coalesce rapid decryption / sync bursts (e.g. 25 room keys arriving back-to-back) over 25 ms into one emit,
                    // but never delay our own sent message local echo.
                    // Hızlı şifre çözme / eşitleme dalgalarını (ör. art arda çözülen 25 mesaj) 25 ms içinde tek yayında birleştir,
                    // ama kendi gönderdiğimiz mesajın yerel yankısını hiç geciktirme.
                    if !duraklat2.load(Ordering::SeqCst) && !akis_kapandi && !yerel_yanki_var_mi(&tum_farklar) {
                        let bitis = tokio::time::Instant::now() + Duration::from_millis(25);
                        loop {
                            let kalan = bitis.saturating_duration_since(tokio::time::Instant::now());
                            if kalan.is_zero() {
                                break;
                            }
                            match tokio::time::timeout(kalan, akis.next()).await {
                                Ok(Some(ek)) => {
                                    let acil = yerel_yanki_var_mi(&ek);
                                    tum_farklar.extend(ek);
                                    if acil {
                                        break;
                                    }
                                }
                                Ok(None) => {
                                    akis_kapandi = true;
                                    break;
                                }
                                Err(_) => break,
                            }
                        }
                    }
                    let sifirlandi = tum_farklar.iter().any(|f| matches!(f, VectorDiff::Clear | VectorDiff::Reset { .. }));
                    let (eski_idler, en_eski) = if sifirlandi {
                        yayin_durumu.yetki = None;
                        let mut idler: HashSet<OwnedEventId> = HashSet::new();
                        let mut ilk: Option<OwnedEventId> = None;
                        for o in liste.iter() {
                            if let Some(eid) = o.as_event().and_then(|e| e.event_id()) {
                                let eid = eid.to_owned();
                                if ilk.is_none() {
                                    ilk = Some(eid.clone());
                                }
                                idler.insert(eid);
                            }
                        }
                        (idler, ilk)
                    } else {
                        (HashSet::new(), None)
                    };
                    for f in tum_farklar {
                        f.apply(&mut liste);
                    }
                    // When sliding sync drops a loaded timeline back to a tiny tail (Clear/Reset), refill up to the
                    // previous oldest event before publishing so the UI keeps its old list until restored.
                    // Skip while an external pagination holds the lock (`try_lock`) so we can never deadlock.
                    // Sliding sync yüklü çizelgeyi küçük bir kuyruğa düşürünce (Clear/Reset), yayınlamadan önce
                    // önceki en eski olaya dek yeniden doldur ki arayüz geri yüklenene dek eski listeyi korusun.
                    // Dış sayfalama kilidi tutuyorken (`try_lock`) atla; kilitlenme olmasın.
                    if !duraklat2.load(Ordering::SeqCst) {
                        if let Some(eski_id) = en_eski.filter(|_| eski_idler.len() > 20) {
                            if !olay_var_mi(&liste, &eski_id) {
                                if let Ok(_kilit) = kilit2.try_lock() {
                                    let bas = Instant::now();
                                    let mut basa_ulasildi = false;
                                    let mut akis_bitti = akis_kapandi;
                                    for _ in 0..20 {
                                        if akis_bitti || olay_var_mi(&liste, &eski_id) || bas.elapsed() >= Duration::from_secs(10) {
                                            break;
                                        }
                                        match zaman2.paginate_backwards(50).await {
                                            Ok(basa) => {
                                                while let Ok(sonraki) = tokio::time::timeout(Duration::from_millis(150), akis.next()).await {
                                                    match sonraki {
                                                        Some(yeni_farklar) => {
                                                            for f in yeni_farklar {
                                                                f.apply(&mut liste);
                                                            }
                                                        }
                                                        None => {
                                                            akis_bitti = true;
                                                            break;
                                                        }
                                                    }
                                                }
                                                if akis_bitti {
                                                    break;
                                                }
                                                if basa {
                                                    basa_ulasildi = true;
                                                    break;
                                                }
                                            }
                                            Err(e) => {
                                                warn!("sıfırlama sonrası yeniden doldurma başarısız: {e}");
                                                break;
                                            }
                                        }
                                    }
                                    if akis_bitti {
                                        break;
                                    }
                                    yayinla_durumlu(&app2, &room2, &liste, basa_ulasildi, &mut yayin_durumu, false).await;
                                    eksik_yanitlari_iste(&zaman2, &liste, &mut istenen_yanitlar);
                                    continue;
                                }
                            }
                        }
                    }
                    // Suppress intermediate publishes while `geri_sayfala` / `olaya_git` is running; it requests one final publish.
                    // `geri_sayfala` / `olaya_git` çalışırken ara yayınları bastır; sonunda tek bir birleşik yayın ister.
                    if duraklat2.load(Ordering::SeqCst) {
                        if akis_kapandi {
                            break;
                        }
                        continue;
                    }
                }
                // Explicit single-publish request from `geri_sayfala`, `olaya_git`, or `yeniden_yayinla`.
                // `geri_sayfala`, `olaya_git` ya da `yeniden_yayinla`'dan gelen tekil açık yayın isteği.
                istek = yayin_rx.recv(), if !yayin_kapali => {
                    match istek {
                        Some((basa, bitti)) => {
                            while let Some(sonraki) = akis.next().now_or_never() {
                                match sonraki {
                                    Some(ek) => {
                                        for f in ek {
                                            f.apply(&mut liste);
                                        }
                                    }
                                    None => {
                                        akis_kapandi = true;
                                        break;
                                    }
                                }
                            }
                            yayin_durumu.yetki = None;
                            yayinla_durumlu(&app2, &room2, &liste, basa, &mut yayin_durumu, false).await;
                            eksik_yanitlari_iste(&zaman2, &liste, &mut istenen_yanitlar);
                            let _ = bitti.send(());
                            if akis_kapandi {
                                break;
                            }
                        }
                        None => yayin_kapali = true,
                    }
                    continue;
                }
                // A call outcome arrived: re-map so the call line updates. · Arama sonucu geldi: satır güncellensin diye yeniden eşle.
                _ = uyandir.notified() => {
                    yayin_durumu.arama_surum += 1;
                }
                // Somebody started / stopped typing: tell the UI and leave the timeline alone. · Biri yazmaya başladı / bıraktı: arayüze söyle, çizelgeye dokunma.
                yazanlar = yazan_rx.recv(), if !yazan_kapali => {
                    match yazanlar {
                        Ok(idler) => {
                            let mut kisiler = Vec::with_capacity(idler.len());
                            for k in idler {
                                if let Some(b) = yayin_durumu.profiller.get(&k) {
                                    kisiler.push(b.clone());
                                } else {
                                    let b = kisi_bilgisi(&room2, &k).await;
                                    yayin_durumu.profiller.insert(k, b.clone());
                                    kisiler.push(b);
                                }
                            }
                            let _ = app2.emit(OLAY_YAZIYOR, YaziyorGuncelleme { oda_id: oda_id2.clone(), kisiler });
                        }
                        // Lagged = we missed some updates; the next one carries the full list anyway. · Lagged = bazıları kaçtı; sonraki zaten tam listeyi taşır.
                        Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {}
                        Err(_) => yazan_kapali = true,
                    }
                    continue;
                }
            }
            yayinla_durumlu(&app2, &room2, &liste, false, &mut yayin_durumu, false).await;
            eksik_yanitlari_iste(&zaman2, &liste, &mut istenen_yanitlar);
            if akis_kapandi {
                break;
            }
        }
    });
    // Abort and discard if the session closed or switched while `room.timeline()` was running.
    // `room.timeline()` sürerken oturum kapandıysa ya da hesap değiştiyse görevi durdur ve bırak.
    let ayni_oturum = durum.oturum.read().await.as_ref().is_some_and(|o| o.client.user_id() == client.user_id());
    if !ayni_oturum {
        gorev.abort();
        return Err(Hata::OturumYok);
    }
    if let Some(o) = durum.zamanlar.lock().await.insert(id, AcikZaman { zaman, gorev, kilit, yayin_duraklat, yayin_iste }) {
        // The same room was opened twice at once: the newer one wins. · Aynı oda aynı anda iki kez açıldı: yenisi kalır.
        o.gorev.abort();
    }
    Ok(bilgi)
}

pub async fn kapat(durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let id = RoomId::parse(oda_id)?;
    let kapanan = durum.zamanlar.lock().await.remove(&id);
    if let Some(a) = kapanan {
        a.gorev.abort();
        crate::matrix::onyukle::geri_koy(id, a.zaman).await;
    }
    Ok(())
}

/// Closes every open timeline (used on logout). · Açık bütün zaman çizelgelerini kapatır (çıkışta kullanılır).
pub async fn hepsini_kapat(durum: &AppState) {
    crate::matrix::onyukle::bosalt();
    for (_, a) in durum.zamanlar.lock().await.drain() {
        a.gorev.abort();
    }
}

/// Clones the open room's timeline handles, releasing the map lock before any await on the pagination lock.
/// Açık odanın çizelge tutamaçlarını kopyalar; sayfalama kilidini beklemeden önce harita kilidini bırakır.
async fn zaman_kaydi_bul(
    durum: &AppState,
    oda_id: &str,
) -> Sonuc<(Arc<matrix_sdk_ui::Timeline>, Arc<tokio::sync::Mutex<()>>, Arc<AtomicBool>, mpsc::UnboundedSender<YayinIstegi>)> {
    let id = RoomId::parse(oda_id)?;
    durum
        .zamanlar
        .lock()
        .await
        .get(&id)
        .map(|a| (a.zaman.clone(), a.kilit.clone(), a.yayin_duraklat.clone(), a.yayin_iste.clone()))
        .ok_or(Hata::OdaBulunamadi)
}

async fn zaman_bul(durum: &AppState, oda_id: &str) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    zaman_kaydi_bul(durum, oda_id).await.map(|(z, _, _, _)| z)
}

/// Asks the single publisher task to drain diffs and emit once, waiting until the emit completes.
/// Tek yayıncı görevden farkları boşaltıp bir kez yayınlamasını ister ve yayın bitene dek bekler.
async fn yayin_istegi_gonder(
    app: &AppHandle,
    zaman: &Arc<matrix_sdk_ui::Timeline>,
    yayin_iste: &mpsc::UnboundedSender<YayinIstegi>,
    basa: bool,
) {
    let (tx, rx) = oneshot::channel();
    if yayin_iste.send((basa, tx)).is_ok() && rx.await.is_ok() {
        return;
    }
    // Fallback if the diff task already exited · Fark görevi zaten çıktıysa yedek
    let ogeler = zaman.items().await;
    yayinla(app, zaman.room(), &ogeler, basa, None).await;
}

/// Loads older messages (`Timeline::paginate_backwards` reads from the room's local event cache first, then hits the network).
/// Intermediate diff publishes are paused so the UI receives one coalesced list update right before this command resolves.
/// Eski mesajları yükler (`Timeline::paginate_backwards` önce odanın yerel olay önbelleğinden okur, sonra ağa çıkar).
/// Ara fark yayınları duraklatılır; böylece arayüz bu komut dönmeden hemen önce tek birleşik liste güncellemesi alır.
pub async fn geri_sayfala(app: AppHandle, durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let (zaman, kilit, duraklat, yayin_iste) = zaman_kaydi_bul(durum, oda_id).await?;
    let _kilit = kilit.lock().await;
    let _durak = YayinDuraklat::baslat(&duraklat);
    let bas = Instant::now();
    let onceki_gorunur = gorunur_sayisi(&zaman.items().await);
    let mut basa = false;
    for _ in 0..BOS_SAYFA_DENEME {
        basa = zaman.paginate_backwards(SAYFA_BOYU).await?;
        if basa {
            break;
        }
        // The event cache hands the page to the timeline on its own task, so the items may grow a moment after the call
        // returns: wait briefly for them instead of fetching more pages that were not needed.
        // Olay önbelleği sayfayı çizelgeye kendi görevinde verir; öğeler çağrı döndükten biraz sonra artabilir: gereksiz yeni
        // sayfalar çekmek yerine kısa bir süre onları bekle.
        let mut buyudu = false;
        for _ in 0..12 {
            if gorunur_sayisi(&zaman.items().await) > onceki_gorunur {
                buyudu = true;
                break;
            }
            tokio::time::sleep(Duration::from_millis(25)).await;
        }
        if buyudu || bas.elapsed() >= Duration::from_secs(4) {
            break;
        }
    }
    yayin_istegi_gonder(&app, &zaman, &yayin_iste, basa).await;
    drop(_durak);
    Ok(())
}

/// How many backward pages `olaya_git` may load while looking for an event, and how many events per page.
/// `olaya_git`in bir olayı ararken yükleyebileceği geri sayfa sayısı ve sayfa başına olay sayısı.
const OLAYA_GIT_SAYFA: usize = 60;
const OLAYA_GIT_SAYFA_BOYU: u16 = 50;

/// Makes sure the live timeline contains `olay_id` (message search "jump to result"): paginates backwards until the event
/// shows up, the start of the room is reached, or the page limit is hit. Returns whether the event is now in the timeline.
/// Chosen over a focused timeline (`TimelineFocus::Event`) because the UI, the diff task and every command here assume ONE
/// live timeline per room; a second, temporary timeline would have touched all of them.
/// Canlı zaman çizelgesinin `olay_id`yi içerdiğinden emin olur (mesaj araması "sonuca atla"): olay görünene, odanın başına
/// ulaşılana ya da sayfa sınırına varılana dek geriye sayfalar. Olay artık çizelgede mi, onu döndürür.
/// Odaklı zaman çizelgesi (`TimelineFocus::Event`) yerine seçildi: arayüz, fark görevi ve buradaki her komut oda başına TEK
/// canlı çizelge varsayar; ikinci geçici çizelge hepsine dokunmayı gerektirirdi.
pub async fn olaya_git(app: AppHandle, durum: &AppState, oda_id: &str, olay_id: &str) -> Sonuc<bool> {
    let (zaman, kilit, duraklat, yayin_iste) = zaman_kaydi_bul(durum, oda_id).await?;
    let _kilit = kilit.lock().await;
    let _durak = YayinDuraklat::baslat(&duraklat);
    let var_mi = |ogeler: &Vector<Arc<TimelineItem>>| ogeler.iter().any(|o| o.as_event().and_then(|e| e.event_id()).is_some_and(|e| e.as_str() == olay_id));
    let mut basa = false;
    let mut bulundu = false;
    for _ in 0..OLAYA_GIT_SAYFA {
        let ogeler = zaman.items().await;
        if var_mi(&ogeler) {
            bulundu = true;
            break;
        }
        basa = zaman.paginate_backwards(OLAYA_GIT_SAYFA_BOYU).await?;
        if basa {
            let ogeler = zaman.items().await;
            bulundu = var_mi(&ogeler);
            break;
        }
    }
    if !bulundu && !basa {
        let ogeler = zaman.items().await;
        bulundu = var_mi(&ogeler);
    }
    yayin_istegi_gonder(&app, &zaman, &yayin_iste, basa).await;
    drop(_durak);
    Ok(bulundu)
}

/// Builds a text message: with `html` it carries a `formatted_body` (`org.matrix.custom.html`), `metin` is the plain fallback.
/// Metin mesajı kurar: `html` varsa `formatted_body` (`org.matrix.custom.html`) taşır, `metin` düz yedektir.
fn metin_icerigi(metin: &str, html: Option<&str>) -> RoomMessageEventContent {
    match html {
        Some(h) if !h.trim().is_empty() => RoomMessageEventContent::text_html(metin, h),
        _ => RoomMessageEventContent::text_plain(metin),
    }
}

/// The same without a relation (replies and edits add their own relation). · Aynısı ilişkisiz (yanıt ve düzenleme kendi ilişkisini ekler).
fn metin_icerigi_iliskisiz(metin: &str, html: Option<&str>) -> RoomMessageEventContentWithoutRelation {
    match html {
        Some(h) if !h.trim().is_empty() => RoomMessageEventContentWithoutRelation::text_html(metin, h),
        _ => RoomMessageEventContentWithoutRelation::text_plain(metin),
    }
}

/// Escapes text for safe inclusion in HTML bodies (matches `markdown.ts` `kacir`).
/// Metni HTML gövdesinde güvenle kullanmak için kaçırır (`markdown.ts` `kacir` ile uyumlu).
fn html_kacir(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            _ => out.push(c),
        }
    }
    out
}

/// Builds a `https://matrix.to/#/...` permalink for a Matrix user id, percent-encoding any byte that could break
/// URL/attribute boundaries while keeping `@` and `:` readable for all Matrix clients.
/// Bir Matrix kullanıcı kimliği için `https://matrix.to/#/...` kalıcı bağlantısı kurar; `@` ve `:` okunaklı kalırken
/// URL/öznitelik sınırını bozabilecek her baytı yüzde-kodlar.
fn matrix_to_url(id: &UserId) -> String {
    let mut out = String::from("https://matrix.to/#/");
    for b in id.as_str().bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~' | b'@' | b':') {
            out.push(b as char);
        } else {
            use std::fmt::Write;
            let _ = write!(out, "%{b:02X}");
        }
    }
    out
}

/// Returns `(start, end)` byte ranges of visible text segments in `html` outside HTML tags and outside
/// `<a>`, `<code>` and `<pre>` elements, so mention pills never corrupt markup or code blocks.
/// `html` içinde etiketlerin ve `<a>`, `<code>`, `<pre>` öğelerinin dışındaki görünür metin dilimlerinin
/// `(bas, son)` bayt aralıklarını döndürür; bahsetme hapları işaretlemeyi ya da kod bloklarını bozmaz.
fn gorunur_metin_araliklari(html: &str) -> Vec<(usize, usize)> {
    let bytes = html.as_bytes();
    let mut araliklar = Vec::new();
    let mut i = 0usize;
    let mut metin_bas = 0usize;
    let mut a_derin = 0usize;
    let mut kod_derin = 0usize;

    while i < bytes.len() {
        if bytes[i] == b'<' {
            if a_derin == 0 && kod_derin == 0 && i > metin_bas {
                araliklar.push((metin_bas, i));
            }
            let mut j = i + 1;
            let mut tirnak: Option<u8> = None;
            while j < bytes.len() {
                let b = bytes[j];
                if let Some(q) = tirnak {
                    if b == q {
                        tirnak = None;
                    }
                } else if b == b'"' || b == b'\'' {
                    tirnak = Some(b);
                } else if b == b'>' {
                    break;
                }
                j += 1;
            }
            let tag_son = if j < bytes.len() { j + 1 } else { bytes.len() };
            let ic = html[i + 1..j.min(bytes.len())].trim();
            let kapanis = ic.starts_with('/');
            let oz_kapanis = !kapanis && ic.ends_with('/');
            let ad_dilim = if kapanis { ic[1..].trim_start() } else { ic };
            let ad_son = ad_dilim.find(|c: char| c.is_whitespace() || c == '/').unwrap_or(ad_dilim.len());
            let ad = &ad_dilim[..ad_son];
            if !oz_kapanis {
                if ad.eq_ignore_ascii_case("a") {
                    if kapanis {
                        a_derin = a_derin.saturating_sub(1);
                    } else {
                        a_derin += 1;
                    }
                } else if ad.eq_ignore_ascii_case("code") || ad.eq_ignore_ascii_case("pre") {
                    if kapanis {
                        kod_derin = kod_derin.saturating_sub(1);
                    } else {
                        kod_derin += 1;
                    }
                }
            }
            i = tag_son;
            metin_bas = i;
        } else {
            i += 1;
        }
    }
    if a_derin == 0 && kod_derin == 0 && bytes.len() > metin_bas {
        araliklar.push((metin_bas, bytes.len()));
    }
    araliklar
}

/// Checks word-like boundaries around `dilim[bas..son]` so `@Ali` never matches inside `foo@Ali` or `@Alibaba`,
/// while still allowing punctuation and Turkish apostrophe suffixes (`@Ali,`, `@Ali'ye`).
/// `dilim[bas..son]` çevresindeki sınırları denetler: `@Ali`, `foo@Ali` ya da `@Alibaba` içinde eşleşmez;
/// noktalama ve Türkçe kesme ekleri (`@Ali,`, `@Ali'ye`) geçerlidir.
fn sinir_uygun(dilim: &str, bas: usize, son: usize) -> bool {
    let once_tamam = match dilim[..bas].chars().next_back() {
        Some(c) => !c.is_alphanumeric() && c != '_',
        None => true,
    };
    let sonra_tamam = match dilim[son..].chars().next() {
        Some(c) => !c.is_alphanumeric(),
        None => true,
    };
    once_tamam && sonra_tamam
}

/// Replaces each mentioned user's visible `@Name` (or mxid) in `html` with a `<a href="https://matrix.to/#/@id">...</a>`
/// pill, in order of appearance, skipping markup tags and code/link elements. Returns `(new_html, any_replaced)`.
/// `html` içinde bahsedilen her kullanıcının görünen `@Ad` (ya da mxid) metnini görünme sırasıyla
/// `<a href="https://matrix.to/#/@id">...</a>` hapına çevirir; etiketleri ve kod/bağlantı öğelerini atlar.
fn bahis_haplari_ekle(html: &str, hedefler: &[(OwnedUserId, String)]) -> (String, bool) {
    let araliklar = gorunur_metin_araliklari(html);
    let mut degisiklikler: Vec<(usize, usize, String)> = Vec::new();
    let mut imlec = 0usize;

    for (uid, ad) in hedefler {
        let adaylar = [html_kacir(&format!("@{ad}")), html_kacir(uid.as_str()), html_kacir(&format!("@{}", uid.localpart()))];
        let mut en_iyi: Option<(usize, usize)> = None;
        for &(a_bas, a_son) in &araliklar {
            if a_son <= imlec {
                continue;
            }
            let basla = a_bas.max(imlec);
            let dilim = &html[basla..a_son];
            for aday in &adaylar {
                if aday.is_empty() {
                    continue;
                }
                let mut ara = 0usize;
                while let Some(pos) = dilim[ara..].find(aday.as_str()) {
                    let g_bas = ara + pos;
                    let g_son = g_bas + aday.len();
                    if sinir_uygun(dilim, g_bas, g_son) {
                        let abs_bas = basla + g_bas;
                        let abs_son = basla + g_son;
                        let daha_iyi = match en_iyi {
                            None => true,
                            Some((e_bas, e_son)) => abs_bas < e_bas || (abs_bas == e_bas && abs_son > e_son),
                        };
                        if daha_iyi {
                            en_iyi = Some((abs_bas, abs_son));
                        }
                        break;
                    }
                    ara = g_bas + 1;
                    while ara < dilim.len() && !dilim.is_char_boundary(ara) {
                        ara += 1;
                    }
                }
            }
            if en_iyi.is_some() {
                break;
            }
        }
        if let Some((abs_bas, abs_son)) = en_iyi {
            let hap = format!("<a href=\"{}\">{}</a>", matrix_to_url(uid), &html[abs_bas..abs_son]);
            degisiklikler.push((abs_bas, abs_son, hap));
            imlec = abs_son;
        }
    }

    if degisiklikler.is_empty() {
        return (html.to_owned(), false);
    }
    let mut cikti = String::with_capacity(html.len() + degisiklikler.len() * 48);
    let mut pos = 0usize;
    for (bas, son, hap) in degisiklikler {
        cikti.push_str(&html[pos..bas]);
        cikti.push_str(&hap);
        pos = son;
    }
    cikti.push_str(&html[pos..]);
    (cikti, true)
}

/// Validates mentioned user ids and room-notification permission, builds `m.mentions`, and inserts `matrix.to` pills into `formatted_body`.
/// Bahsedilen kullanıcı kimliklerini ve oda bildirim yetkisini doğrular, `m.mentions` kurar ve `formatted_body` içine `matrix.to` haplarını ekler.
async fn bahis_hazirla(
    room: &Room,
    metin: &str,
    html: Option<&str>,
    bahsedilenler: &[String],
    oda_bahset: bool,
) -> Sonuc<(Option<String>, Option<Mentions>)> {
    let mut sirali: Vec<OwnedUserId> = Vec::with_capacity(bahsedilenler.len());
    let mut kume: BTreeSet<OwnedUserId> = BTreeSet::new();
    for ham in bahsedilenler {
        let id = UserId::parse(ham.trim())?;
        kume.insert(id.clone());
        sirali.push(id);
    }
    let oda_izinli = if oda_bahset {
        room.power_levels()
            .await
            .map(|pl| pl.user_can_trigger_room_notification(room.own_user_id()))
            .unwrap_or(false)
    } else {
        false
    };

    let html_temiz = html.filter(|h| !h.trim().is_empty());
    let sonuc_html = if !sirali.is_empty() {
        let mut hedefler = Vec::with_capacity(sirali.len());
        for uid in &sirali {
            let kisi = kisi_bilgisi(room, uid).await;
            hedefler.push((uid.clone(), kisi.ad));
        }
        let temel = match html_temiz {
            Some(h) => h.to_owned(),
            None => html_kacir(metin).replace('\n', "<br>"),
        };
        let (hapli, degisti) = bahis_haplari_ekle(&temel, &hedefler);
        if degisti || html_temiz.is_some() { Some(hapli) } else { None }
    } else {
        html_temiz.map(str::to_owned)
    };

    let mentions = if !kume.is_empty() || oda_izinli {
        let mut m = Mentions::with_user_ids(kume);
        m.room = oda_izinli;
        Some(m)
    } else {
        None
    };
    Ok((sonuc_html, mentions))
}

/// Sends a text message (plain or HTML), optionally as a reply and/or with `m.mentions`. The SDK encrypts automatically
/// in encrypted rooms and shows a local echo in the timeline. `send_reply` builds `m.in_reply_to` and keeps the replied-to person in `m.mentions`.
/// Metin mesajı gönderir (düz ya da HTML), isteğe bağlı yanıt ve/veya `m.mentions` ile. Şifreli odalarda SDK kendiliğinden
/// şifreler ve çizelgede yerel yankı gösterir. `send_reply`, `m.in_reply_to` kurar ve yanıtlanan kişiyi `m.mentions` içinde korur.
pub async fn mesaj_gonder(durum: &AppState, istek: MesajGonderIstegi) -> Sonuc<()> {
    let metin = istek.metin.trim();
    if metin.is_empty() {
        return Ok(());
    }
    let zaman = zaman_bul(durum, &istek.oda_id).await?;
    let (html, mentions) = bahis_hazirla(zaman.room(), metin, istek.html.as_deref(), &istek.bahsedilenler, istek.oda_bahset).await?;
    match istek.yanit_olay_id.as_deref().filter(|y| !y.is_empty()) {
        Some(yanit) => {
            let hedef = EventId::parse(yanit)?;
            let mut icerik = metin_icerigi_iliskisiz(metin, html.as_deref());
            icerik.mentions = mentions;
            zaman.send_reply(icerik, hedef).await?;
        }
        None => {
            let mut icerik = metin_icerigi(metin, html.as_deref());
            if let Some(m) = mentions {
                icerik = icerik.add_mentions(m);
            }
            zaman.send(AnyMessageLikeEventContent::RoomMessage(icerik)).await?;
        }
    }
    Ok(())
}

/// Edits one of my text messages (`m.replace`) with updated `m.mentions` (the SDK diffs mentions against the original event).
/// Kendi metin mesajlarımdan birini güncellenmiş `m.mentions` ile düzenler (`m.replace`; SDK bahsetmeleri asıl olayla karşılaştırır).
pub async fn mesaj_duzenle(
    durum: &AppState,
    oda_id: &str,
    olay_id: &str,
    metin: &str,
    html: Option<&str>,
    bahsedilenler: &[String],
    oda_bahset: bool,
) -> Sonuc<()> {
    let metin = metin.trim();
    if metin.is_empty() {
        return Err(Hata::Diger("boş mesaj".into()));
    }
    let zaman = zaman_bul(durum, oda_id).await?;
    let id = TimelineEventItemId::EventId(EventId::parse(olay_id)?);
    let (sonuc_html, mentions) = bahis_hazirla(zaman.room(), metin, html, bahsedilenler, oda_bahset).await?;
    let mut icerik = metin_icerigi_iliskisiz(metin, sonuc_html.as_deref());
    // Always set `mentions` on edits (empty `Mentions::new()` when none remain) so removed mentions are cleared in `m.new_content`.
    // Düzenlemede `mentions` hep atanır (hiç kalmadıysa boş `Mentions::new()`): kaldırılan bahsetmeler `m.new_content`te temizlenir.
    icerik.mentions = Some(mentions.unwrap_or_else(Mentions::new));
    zaman.edit(&id, EditedContent::RoomMessage(icerik)).await?;
    Ok(())
}

/// Deletes (redacts) a message; the server decides whether my power level allows it. · Mesajı siler (redact); yetkimin yetip yetmediğine sunucu karar verir.
pub async fn mesaj_sil(durum: &AppState, oda_id: &str, olay_id: &str) -> Sonuc<()> {
    let zaman = zaman_bul(durum, oda_id).await?;
    zaman.redact(&TimelineEventItemId::EventId(EventId::parse(olay_id)?), None).await?;
    Ok(())
}

/// Adds my reaction, or removes it if I already reacted with the same key. Returns true when it was added.
/// Tepkimi ekler; aynı anahtarla zaten tepki verdiysem kaldırır. Eklendiyse true döner.
pub async fn tepki_degistir(durum: &AppState, oda_id: &str, olay_id: &str, anahtar: &str) -> Sonuc<bool> {
    let zaman = zaman_bul(durum, oda_id).await?;
    Ok(zaman.toggle_reaction(&TimelineEventItemId::EventId(EventId::parse(olay_id)?), anahtar).await?)
}

/// Re-sends the current item list (after a state change the timeline does not report itself, e.g. pins).
/// Geçerli öğe listesini yeniden yollar (çizelgenin kendiliğinden bildirmediği durum değişikliklerinden sonra, ör. sabitler).
pub async fn yeniden_yayinla(app: AppHandle, durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let (zaman, kilit, _, yayin_iste) = zaman_kaydi_bul(durum, oda_id).await?;
    let _kilit = kilit.lock().await;
    yayin_istegi_gonder(&app, &zaman, &yayin_iste, false).await;
    Ok(())
}

/// The open room's timeline, for the other command modules. · Açık odanın çizelgesi; öteki komut modülleri için.
pub async fn acik_zaman(durum: &AppState, oda_id: &str) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    zaman_bul(durum, oda_id).await
}

/// Sends an MSC3381 poll (`org.matrix.msc3381.poll.start`; the SDK's timeline aggregates this form).
/// MSC3381 anketi gönderir (`org.matrix.msc3381.poll.start`; SDK'nın çizelgesi bu biçimi toplar).
pub async fn anket_gonder(durum: &AppState, istek: crate::tipler::AnketIstegi) -> Sonuc<()> {
    let soru = istek.soru.trim();
    let secenekler: Vec<UnstablePollAnswer> = istek
        .secenekler
        .iter()
        .map(|s| s.trim())
        .filter(|s| !s.is_empty())
        .enumerate()
        .map(|(i, s)| UnstablePollAnswer::new(format!("s{}", i + 1), s))
        .collect();
    if soru.is_empty() || secenekler.len() < 2 {
        return Err(Hata::Diger("anket için soru ve en az iki seçenek gerekir".into()));
    }
    let sayi = secenekler.len();
    let yedek = format!("{soru}\n{}", secenekler.iter().map(|s| format!("- {}", s.text)).collect::<Vec<_>>().join("\n"));
    let cevaplar = UnstablePollAnswers::try_from(secenekler).map_err(|e| Hata::Diger(e.to_string()))?;
    let mut blok = UnstablePollStartContentBlock::new(soru, cevaplar);
    blok.kind = if istek.acik { PollKind::Disclosed } else { PollKind::Undisclosed };
    if istek.coklu {
        blok.max_selections = UInt::from(sayi as u32);
    }
    let zaman = zaman_bul(durum, &istek.oda_id).await?;
    zaman
        .send(AnyMessageLikeEventContent::UnstablePollStart(UnstablePollStartEventContent::New(
            NewUnstablePollStartEventContent::plain_text(yedek, blok),
        )))
        .await?;
    Ok(())
}

/// Votes in a poll: `secenekler` are answer ids; sending again replaces my previous vote (latest response wins).
/// Ankette oy verir: `secenekler` cevap kimlikleridir; yeniden göndermek önceki oyumun yerine geçer (son cevap geçerli).
pub async fn anket_oy_ver(durum: &AppState, oda_id: &str, anket_olay_id: &str, secenekler: Vec<String>) -> Sonuc<()> {
    let zaman = zaman_bul(durum, oda_id).await?;
    let id = EventId::parse(anket_olay_id)?;
    zaman.send(AnyMessageLikeEventContent::UnstablePollResponse(UnstablePollResponseEventContent::new(secenekler, id))).await?;
    Ok(())
}

/// Ends a poll (only its creator can; the server enforces it). · Anketi bitirir (yalnızca oluşturan yapabilir; sunucu denetler).
pub async fn anket_bitir(durum: &AppState, oda_id: &str, anket_olay_id: &str) -> Sonuc<()> {
    let zaman = zaman_bul(durum, oda_id).await?;
    let id = EventId::parse(anket_olay_id)?;
    zaman.send(AnyMessageLikeEventContent::UnstablePollEnd(UnstablePollEndEventContent::new("Anket sona erdi", id))).await?;
    Ok(())
}

pub async fn okundu_isaretle(durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let zaman = zaman_bul(durum, oda_id).await?;
    zaman.mark_as_read(ReceiptType::Read).await?;
    // Also move the fully-read marker so the "new messages" divider is gone next time; failure is harmless.
    // Okundu işaretini de ilerlet ki sonraki açılışta "yeni mesajlar" ayırıcısı çıkmasın; hata zararsız.
    let _ = zaman.mark_as_read(ReceiptType::FullyRead).await;
    Ok(())
}

/// Retries a message that failed to send: re-enables the room's send queue and un-wedges the local echo.
/// Gönderilemeyen mesajı yeniden dener: odanın gönderim kuyruğunu açar ve yerel yankıyı serbest bırakır.
pub async fn yeniden_dene(client: &Client, durum: &AppState, oda_id: &str, oge_id: &str) -> Sonuc<()> {
    let id = RoomId::parse(oda_id)?;
    let room = client.get_room(&id).ok_or(Hata::OdaBulunamadi)?;
    let zaman = zaman_bul(durum, oda_id).await?;
    let tutamac = zaman
        .items()
        .await
        .iter()
        .find(|o| o.unique_id().0 == oge_id)
        .and_then(|o| o.as_event().and_then(|e| e.local_echo_send_handle()));
    if let Some(t) = tutamac {
        t.unwedge().await.map_err(|e| Hata::Diger(e.to_string()))?;
    }
    room.send_queue().set_enabled(true);
    Ok(())
}
