//! Room timeline: open, stream to the UI, load older messages, jump to an old one, send, mark as read.
//!
//! Every place that can be shown (`ZamanYeri`: the newest messages, or an old place opened by a jump) has one task that applies the SDK's
//! diffs to its list and publishes it: the whole list first, then only what changed. That task never waits for the network, so a page being
//! loaded holds back neither a new message nor my own. When to load more is decided by the UI (cizelge.svelte.ts).
//! Oda zaman çizelgesi: aç, arayüze akıt, eski mesajları yükle, eski bir mesaja atla, gönder, okundu işaretle.
//!
//! Gösterilebilen her yerin (`ZamanYeri`: en yeni mesajlar ya da atlamayla açılan eski bir yer) SDK farklarını listesine uygulayıp yayınlayan
//! bir görevi vardır: önce bütün liste, sonra yalnızca değişen. O görev ağı hiç beklemez; yüklenen bir sayfa ne yeni mesajı ne benimkini
//! bekletir. Daha fazlasının ne zaman yükleneceğine arayüz karar verir (cizelge.svelte.ts).

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, Instant},
};

use eyeball_im::{Vector, VectorDiff};
use futures_util::{FutureExt, Stream, StreamExt};
use matrix_sdk::{
    room::{edit::EditedContent, MessagesOptions, Receipts},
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
            AnyMessageLikeEventContent, Mentions, MessageLikeEventType, StateEventContentChange, StateEventType,
        },
        EventId, OwnedEventId, OwnedUserId, RoomId, UInt, UserId,
    },
    Client, Room,
};
use matrix_sdk_ui::timeline::{
    AnyOtherStateEventContentChange, EventSendState, EventTimelineItem, InReplyToDetails, MembershipChange, MsgLikeKind,
    PollResult, RoomExt, RoomPinnedEventsChange, TimelineDetails, TimelineEventFocusThreadMode, TimelineEventItemId, TimelineFocus,
    TimelineItem, TimelineItemContent, VirtualTimelineItem,
};
use tauri::{AppHandle, Emitter, Manager};
use tokio::sync::{mpsc, oneshot};
use tracing::warn;

use crate::{
    dil::sec,
    durum::{AcikZaman, AppState, YayinIstegi, ZamanYeri},
    hata::{Hata, Sonuc},
    matrix::{
        oda_kurali::{gecmis_adi, kural_adi},
        odalar::{bas_harf, oda_adi},
    },
    tipler::{
        AnketBilgisi, AnketSecenegi, AramaSatiri, AramaSonucu, GonderimDurumu, KisiBilgisi, MedyaIlerleme, MesajGonderIstegi,
        OdaBilgisi, OdaOlayTuru, OdaOlayi, OkuyanKisi, Tepki, YanitBilgisi, ZamanFark, ZamanGuncelleme, ZamanHazir, ZamanOgesi, ZamanTuru,
    },
};

pub const OLAY_ZAMAN: &str = "zaman-guncellendi";
pub const OLAY_ZAMAN_FARK: &str = "zaman-fark";
pub const OLAY_YAZIYOR: &str = "yaziyor-guncellendi";

/// Newest items in a room's first list, also when it is prepared ahead: a few screens, all from this device. The UI asks for the rest right away.
/// Odanın ilk listesindeki (önceden hazırlanırken de) en yeni öğeler: birkaç ekran, hepsi bu cihazdan. Kalanını arayüz hemen ister.
const ILK_LISTE: usize = 60;
/// Messages around the target when an old place is opened (half before, half after), and how many each step onwards from there brings.
/// Eski bir yer açılırken hedefin çevresindeki mesajlar (yarısı önce, yarısı sonra) ve oradan ileri her adımın getirdiği.
const YER_CEVRE: u16 = 50;
const YER_SAYFA: u16 = 50;
/// Extra backward pages `geri_sayfala` may fetch in one call when a page holds mostly filtered/aggregated events.
/// Bir sayfa çoğunlukla süzülen/toplanan olayları içerdiğinde `geri_sayfala`'nın tek çağrıda deneyebileceği en fazla sayfa.
const BOS_SAYFA_DENEME: usize = 3;
/// Minimum newly visible messages before `geri_sayfala` stops early (avoids tiny 1-2 message pages in reaction-heavy history).
/// `geri_sayfala`'nın erken durması için gereken en az yeni görünür mesaj (tepki yoğun geçmişte 1-2 mesajlık küçük sayfaları önler).
const MIN_YENI_GORUNUR: usize = 15;
/// Rooms up to this member count include live read receipts on all loaded messages (DMs and small groups).
/// Larger groups still include live read receipts on the newest messages without scanning old history.
/// Bu üye sayısına kadar olan odalar yüklü tüm mesajlarda canlı okundu bilgisi taşır (DM ve küçük gruplar).
/// Daha büyük gruplar eski geçmişi taramadan yalnızca en yeni mesajlarda canlı okundu bilgisi taşır.
const OKUNDU_TUM_UYE_SINIRI: u64 = 20;
/// Number of newest visible messages that carry live read receipts in larger groups.
/// Daha büyük gruplarda canlı okundu bilgisi taşıyan en yeni görünür mesaj sayısı.
const OKUNDU_SON_MESAJ: usize = 20;

type Farklar = Vec<VectorDiff<Arc<TimelineItem>>>;

/// Numbers jumps and returns across all rooms (`AcikZaman::gidis`) · Bütün odalardaki atlama ve dönüşleri numaralar (`AcikZaman::gidis`)
static GIDIS: AtomicU64 = AtomicU64::new(1);
fn yeni_gidis() -> u64 {
    GIDIS.fetch_add(1, Ordering::SeqCst)
}

/// Everything `esle` needs besides the item itself, resolved once per publish (async lookups cannot run inside the sync mapper).
/// `esle`nin öğenin kendisi dışında ihtiyaç duyduğu her şey; yayın başına bir kez çözülür (async sorgular eşleyicinin içinde çalışamaz).
struct Baglam {
    ben: OwnedUserId,
    /// Names / avatars of everyone who reacted or has a read receipt · Tepki verenlerin ve okundu bilgisi olanların adı / avatarı
    profiller: HashMap<OwnedUserId, KisiBilgisi>,
    yetki: Yetki,
    /// The room that replaced this one (`m.room.tombstone`) · Bu odanın yerini alan oda (`m.room.tombstone`)
    yeni_oda: Option<String>,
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

/// What the room's power levels let me do. They decide what the UI offers ("Sil", "Sabitle", the composer); the server stays the real
/// judge. · Odanın yetki düzeylerinin bana izin verdikleri. Arayüzün neyi sunacağını ("Sil", "Sabitle", yazma alanı) belirler; gerçek
/// hakem yine sunucudur.
#[derive(Clone, Copy, PartialEq, Eq)]
struct Yetki {
    kendini_silebilir: bool,
    baskasini_silebilir: bool,
    sabitleyebilir: bool,
    yazabilir: bool,
    davet_edebilir: bool,
}

/// While the rights are not known yet: offer the ordinary things. · Yetkiler henüz bilinmezken: olağan olanı sun.
const BILINMEYEN_YETKI: Yetki = Yetki { kendini_silebilir: true, baskasini_silebilir: false, sabitleyebilir: false, yazabilir: true, davet_edebilir: false };

/// `None` = the sync has not brought them yet · `None` = eşitleme henüz getirmedi
async fn yetki_oku(room: &Room, ben: &UserId) -> Option<Yetki> {
    // The type that really goes out: in an encrypted room every message is an `m.room.encrypted`.
    // Gerçekten giden tür: şifreli odada her mesaj bir `m.room.encrypted`tir.
    let mesaj = if room.encryption_state().is_encrypted() { MessageLikeEventType::RoomEncrypted } else { MessageLikeEventType::RoomMessage };
    let pl = room.power_levels().await.ok()?;
    Some(Yetki {
        kendini_silebilir: pl.user_can_redact_own_event(ben),
        baskasini_silebilir: pl.user_can_redact_event_of_other(ben),
        sabitleyebilir: pl.user_can_send_state(ben, StateEventType::RoomPinnedEvents),
        yazabilir: pl.user_can_send_message(ben, mesaj),
        davet_edebilir: pl.user_can_invite(ben),
    })
}

/// Cached room permissions so rapid timeline diffs skip repeated state-store reads.
/// Hızlı zaman çizelgesi farklarında yinelenen durum deposu okumalarını atlamak için önbellekli oda yetkileri.
struct YetkiOnbellek {
    yetki: Yetki,
    zaman: Instant,
}

const YETKI_ONBELLEK_SURESI: Duration = Duration::from_secs(15);

/// Everything outside `TimelineItem` that affects `esle`: when this matches the previous emit, unchanged `Arc<TimelineItem>`
/// pointers are guaranteed to map to the exact same `ZamanOgesi`.
/// `TimelineItem` dışında `esle`'yi etkileyen her şey: önceki yayınla aynıysa değişmeyen `Arc<TimelineItem>` işaretçileri
/// birebir aynı `ZamanOgesi`'ni üretir.
#[derive(PartialEq, Eq)]
struct BaglamAnahtar {
    yetki: Yetki,
    yeni_oda: Option<String>,
    sabitler: Vec<String>,
    arama_surum: u64,
}

#[derive(Default)]
struct YayinDurumu {
    /// Which place this is (`ZamanYeri::odak`) · Bunun hangi yer olduğu (`ZamanYeri::odak`)
    odak: Option<String>,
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
    yetki_onbellek: Option<&mut Option<YetkiOnbellek>>,
) -> Baglam {
    let ben = room.own_user_id().to_owned();
    let taze = yetki_onbellek.as_deref().and_then(|y| y.as_ref()).filter(|y| y.zaman.elapsed() < YETKI_ONBELLEK_SURESI).map(|y| y.yetki);
    let yetki = match taze {
        Some(y) => y,
        None => {
            let y = yetki_oku(room, &ben).await;
            // Only what is known is kept: a guess would stay on the screen after the real rights came.
            // Yalnızca bilinen saklanır: tahmin, gerçek yetkiler geldikten sonra da ekranda kalırdı.
            if let (Some(yer), Some(yetki)) = (yetki_onbellek, y) {
                *yer = Some(YetkiOnbellek { yetki, zaman: Instant::now() });
            }
            y.unwrap_or(BILINMEYEN_YETKI)
        }
    };
    let yeni_oda = room.successor_room().map(|y| y.room_id.to_string());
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
        for (_, kimler) in e.reactions().iter() {
            idler.extend(kimler.keys().cloned());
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
    Baglam { ben, profiller, yetki, yeni_oda, sabitler, okuyucu_baslangic }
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
        oda_olayi: None,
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
            MessageType::Image(_) => sec("Fotoğraf", "Photo").to_owned(),
            MessageType::Video(_) => "Video".to_owned(),
            MessageType::Audio(_) => sec("Ses", "Audio").to_owned(),
            MessageType::File(_) => sec("Dosya", "File").to_owned(),
            t => t.body().to_owned(),
        },
        MsgLikeKind::Sticker(_) => sec("Çıkartma", "Sticker").to_owned(),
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
fn tepki_listesi(o: &EventTimelineItem, b: &Baglam) -> Vec<Tepki> {
    o.reactions()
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
                benim: veren.is_some_and(|v| v.iter().any(|u| *u == b.ben)),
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
        // A caption is written in the same box as a message: people tagged in it and its bold words are here.
        // Açıklama mesajla aynı kutuda yazılır: içinde etiketlenenler ve kalın sözcükler buradadır.
        MessageType::Image(m) => m.formatted_caption(),
        MessageType::Video(m) => m.formatted_caption(),
        MessageType::File(m) => m.formatted_caption(),
        MessageType::Audio(m) => m.formatted_caption(),
        _ => None,
    }?;
    matches!(f.format, MessageFormat::Html).then(|| f.body.clone())
}

/// People whose latest read receipt is on this event, newest first · Son okundu bilgisi bu olayda olan kişiler, en yeni önce
fn okuyan_listesi(o: &EventTimelineItem, b: &Baglam) -> Vec<OkuyanKisi> {
    let gonderen = o.sender();
    let mut liste: Vec<OkuyanKisi> = Vec::new();
    for (uid, makbuz) in o.read_receipts() {
        if uid.as_str() == b.ben.as_str() || uid.as_str() == gonderen.as_str() {
            continue;
        }
        let k = kisi_yedek(b, uid);
        liste.push(OkuyanKisi { id: k.id, ad: k.ad, avatar_mxc: k.avatar_mxc, zaman: makbuz.ts.map(|t| u64::from(t.0)) });
    }
    // Newest read receipts first, then alphabetical by display name. · En son okuyanlar önce, sonra ada göre alfabetik.
    liste.sort_by(|a, b| b.zaman.cmp(&a.zaman).then_with(|| a.ad.cmp(&b.ad)));
    liste
}

/// The event tells of the room itself: who came and went, its name, its rules. `None` = not worth a line (permissions, people entering and
/// leaving a call, widgets…). The UI puts events that follow each other on one line (odaOlaylari.ts).
/// Olay odanın kendisini anlatır: kim geldi kim gitti, adı, kuralları. `None` = satıra değmez (yetkiler, aramaya girip çıkanlar, widget'lar…).
/// Art arda gelen olayları arayüz tek satırda toplar (odaOlaylari.ts).
fn oda_olayi(o: &EventTimelineItem) -> Option<OdaOlayi> {
    let dolu = |s: String| Some(s).filter(|s| !s.trim().is_empty());
    match o.content() {
        TimelineItemContent::MembershipChange(d) => {
            let ne = match d.change()? {
                MembershipChange::Joined | MembershipChange::InvitationAccepted => OdaOlayTuru::Katildi,
                MembershipChange::Left => OdaOlayTuru::Ayrildi,
                MembershipChange::Invited | MembershipChange::KnockAccepted => OdaOlayTuru::DavetEdildi,
                MembershipChange::InvitationRejected => OdaOlayTuru::DavetReddedildi,
                MembershipChange::InvitationRevoked => OdaOlayTuru::DavetGeriAlindi,
                MembershipChange::Kicked => OdaOlayTuru::Cikarildi,
                MembershipChange::Banned | MembershipChange::KickedAndBanned => OdaOlayTuru::Yasaklandi,
                MembershipChange::Unbanned => OdaOlayTuru::YasagiKalkti,
                MembershipChange::Knocked => OdaOlayTuru::GirmekIstedi,
                MembershipChange::KnockRetracted => OdaOlayTuru::IstekGeriAlindi,
                MembershipChange::KnockDenied => OdaOlayTuru::IstekReddedildi,
                _ => return None,
            };
            let kisi = KisiBilgisi {
                id: d.user_id().to_string(),
                ad: d.display_name().and_then(dolu).unwrap_or_else(|| d.user_id().localpart().to_owned()),
                avatar_mxc: d.avatar_url().map(|a| a.to_string()),
            };
            Some(OdaOlayi { ne, kisi: Some(kisi), deger: None })
        }
        // A new picture alone is no news. · Tek başına yeni resim haber değildir.
        TimelineItemContent::ProfileChange(p) => {
            let ad = p.displayname_change()?;
            let yerel = || p.user_id().localpart().to_owned();
            Some(OdaOlayi {
                ne: OdaOlayTuru::AdiDegisti,
                kisi: Some(KisiBilgisi { id: p.user_id().to_string(), ad: ad.old.clone().and_then(dolu).unwrap_or_else(yerel), avatar_mxc: None }),
                deger: Some(ad.new.clone().and_then(dolu).unwrap_or_else(yerel)),
            })
        }
        TimelineItemContent::OtherState(s) => {
            use AnyOtherStateEventContentChange as Durum;
            use StateEventContentChange::Original;
            let (ne, deger) = match s.content() {
                Durum::RoomCreate(_) => (OdaOlayTuru::Kuruldu, None),
                Durum::RoomName(Original { content, .. }) => (OdaOlayTuru::OdaAdi, dolu(content.name.clone())),
                Durum::RoomTopic(Original { content, .. }) => (OdaOlayTuru::OdaKonusu, dolu(content.topic.clone())),
                Durum::RoomAvatar(Original { content, .. }) => (OdaOlayTuru::OdaResmi, content.url.as_ref().map(|u| u.to_string())),
                Durum::RoomEncryption(Original { .. }) => (OdaOlayTuru::Sifreleme, None),
                Durum::RoomJoinRules(Original { content, .. }) => (OdaOlayTuru::KatilmaKurali, Some(kural_adi(Some(&content.join_rule)).0.to_owned())),
                Durum::RoomHistoryVisibility(Original { content, .. }) => {
                    (OdaOlayTuru::GecmisKurali, Some(gecmis_adi(&content.history_visibility).to_owned()))
                }
                Durum::RoomPinnedEvents(c) => {
                    // The very first pin has nothing before it, which the SDK calls a plain "change". · İlk sabitlemenin öncesi yoktur; SDK ona düz "değişiklik" der.
                    let ilk = matches!(c, Original { content, prev_content: None } if !content.pinned.is_empty());
                    if !ilk && !matches!(RoomPinnedEventsChange::from(c), RoomPinnedEventsChange::Added) {
                        return None;
                    }
                    (OdaOlayTuru::Sabitlendi, None)
                }
                _ => return None,
            };
            Some(OdaOlayi { ne, kisi: None, deger })
        }
        _ => None,
    }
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
    let mut olay = None;
    let okuyanlar = if okuyucu_al { okuyan_listesi(o, b) } else { Vec::new() };
    let (tur, metin) = match o.content() {
        TimelineItemContent::CallInvite => {
            arama = Some(arama_satiri(app, o));
            (ZamanTuru::Arama, None)
        }
        TimelineItemContent::MsgLike(m) => {
            tepkiler = tepki_listesi(o, b);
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
                                    html = html_govde(t);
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
        _ => {
            olay = oda_olayi(o);
            if olay.is_none() {
                if okuyanlar.is_empty() {
                    return None;
                }
                // Somebody read up to here: the row is not shown, but the UI needs to know it for the message before. · Biri buraya dek okumuş: satır
                // gösterilmez ama arayüz bunu bir önceki mesaj için bilmeli.
                olay = Some(OdaOlayi { ne: OdaOlayTuru::Gizli, kisi: None, deger: None });
            }
            (ZamanTuru::OdaOlayi, None)
        }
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
        && !matches!(tur, ZamanTuru::Silindi | ZamanTuru::Arama | ZamanTuru::SifreCozulemedi | ZamanTuru::OdaOlayi)
        && if o.is_own() { b.yetki.kendini_silebilir } else { b.yetki.baskasini_silebilir };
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
        oda_olayi: olay,
    })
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
    sessiz: &std::sync::Mutex<bool>,
) {
    let susuyor = *sessiz.lock().unwrap_or_else(|e| e.into_inner());
    if susuyor {
        return;
    }
    #[cfg(debug_assertions)]
    let bas = Instant::now();
    let basa = ek_basa_ulasildi || ogeler.iter().any(|o| matches!(o.as_virtual(), Some(VirtualTimelineItem::TimelineStart)));
    let baglam = baglam_kur(room, ogeler, Some(&mut durum.profiller), Some(&mut durum.yetki)).await;
    let mut sabitler: Vec<String> = baglam.sabitler.iter().cloned().collect();
    sabitler.sort();
    let anahtar = BaglamAnahtar {
        yetki: baglam.yetki,
        yeni_oda: baglam.yeni_oda.clone(),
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
            odak: durum.odak.clone(),
            ogeler: liste,
            basa_ulasildi: basa,
            sabitler,
            sabitleyebilir: baglam.yetki.sabitleyebilir,
            yazabilir: baglam.yetki.yazabilir,
            davet_edebilir: baglam.yetki.davet_edebilir,
            yeni_oda: baglam.yeni_oda,
        };
        if !gonder(app, sessiz, OLAY_ZAMAN, g) {
            return;
        }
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
            odak: durum.odak.clone(),
            sira: sira.clone(),
            degisen,
            basa_ulasildi: basa,
            sabitler,
            sabitleyebilir: baglam.yetki.sabitleyebilir,
            yazabilir: baglam.yetki.yazabilir,
            davet_edebilir: baglam.yetki.davet_edebilir,
            yeni_oda: baglam.yeni_oda,
        };
        if !gonder(app, sessiz, OLAY_ZAMAN_FARK, f) {
            return;
        }
    }
    durum.onceki_sira = sira;
    durum.onceki_baglam = Some(anahtar);
    durum.onceki_basa = basa;
    durum.yayin_sayaci += 1;
}

/// Emits unless the place has been left meanwhile. The lock is held while sending: a change of place waits for it, and nothing follows.
/// Bu arada yer bırakılmadıysa yayınlar. Kilit gönderirken tutulur: yer değişimi onu bekler, ardından hiçbir şey gelmez.
fn gonder<T: serde::Serialize + Clone>(app: &AppHandle, sessiz: &std::sync::Mutex<bool>, olay: &str, yuk: T) -> bool {
    let susuyor = sessiz.lock().unwrap_or_else(|e| e.into_inner());
    if *susuyor {
        return false;
    }
    let _ = app.emit(olay, yuk);
    true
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

/// Whether a diff batch brings a state event: the permissions may have changed, so the cached ones no longer count.
/// Bir fark grubu durum olayı getiriyor mu: yetkiler değişmiş olabilir, önbellektekiler artık geçmez.
fn durum_olayi_var_mi(farklar: &[VectorDiff<Arc<TimelineItem>>]) -> bool {
    let kontrol = |o: &Arc<TimelineItem>| o.as_event().is_some_and(|e| matches!(e.content(), TimelineItemContent::OtherState(_)));
    farklar.iter().any(|f| match f {
        VectorDiff::PushBack { value } | VectorDiff::PushFront { value } | VectorDiff::Insert { value, .. } | VectorDiff::Set { value, .. } => kontrol(value),
        VectorDiff::Append { values } | VectorDiff::Reset { values } => values.iter().any(kontrol),
        _ => false,
    })
}

/// A preloaded room for the UI's memory: its header and its newest items. · Arayüz belleği için ön yüklenmiş oda: başlığı ve en yeni öğeleri.
pub async fn hazir_kur(app: &AppHandle, room: &Room, zaman: &matrix_sdk_ui::Timeline) -> ZamanHazir {
    let (gorunen, _) = zaman.subscribe().await;
    // Cut before mapping: "the start was reached" must be about the part that is sent. · Eşlemeden önce kesilir: "başa ulaşıldı" yollanan kısım için doğru olmalı.
    let son: Vector<Arc<TimelineItem>> = gorunen.iter().skip(gorunen.len().saturating_sub(ILK_LISTE)).cloned().collect();
    let (bilgi, zaman) = tokio::join!(bilgi_kur(room), guncelleme_kur(app, room, &son, false, None));
    ZamanHazir { bilgi, zaman }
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
    ZamanGuncelleme {
        oda_id: room.room_id().to_string(),
        odak: None,
        ogeler: liste,
        basa_ulasildi: basa,
        sabitler,
        sabitleyebilir: baglam.yetki.sabitleyebilir,
        yazabilir: baglam.yetki.yazabilir,
        davet_edebilir: baglam.yetki.davet_edebilir,
        yeni_oda: baglam.yeni_oda,
    }
}

/// Counts the messages among the items (also stickers, polls, calls, undecryptable and deleted ones). Room events do not count: a page
/// of joins and leaves is one small line on the screen.
/// Öğeler arasındaki mesajları sayar (çıkartma, anket, arama, çözülemeyen ve silinmişler dahil). Oda olayları sayılmaz: bir sayfa dolusu
/// katılma ve ayrılma ekranda tek küçük satırdır.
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
    let dm = crate::matrix::odalar::dm_mi(room).await;
    let avatar_mxc = crate::matrix::odalar::avatar_mxc(room, dm).await;
    OdaBilgisi {
        id: room.room_id().to_string(),
        avatar_harf: bas_harf(&ad),
        ad,
        sifreli: room.encryption_state().is_encrypted(),
        uye_sayisi: room.joined_members_count(),
        avatar_mxc,
        dm,
        karsi_kullanici: if dm { crate::matrix::odalar::dm_kisisi(room).await } else { None },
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
pub async fn ac(app: AppHandle, durum: &AppState, client: &Client, oda_id: &str, acilis: u64) -> Sonuc<OdaBilgisi> {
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
    // Opening is reading: the "unread" I put there myself goes, even when there is nothing new to send a receipt for.
    // Açmak okumaktır: kendi koyduğum "okunmadı" gider; okundu bilgisi yollanacak yeni bir şey olmasa da.
    if room.is_marked_unread() {
        let oda = room.clone();
        tokio::spawn(async move {
            if let Err(e) = oda.set_unread_flag(false).await {
                warn!("okunmadı işareti kaldırılamadı: {e}");
            }
        });
    }
    crate::matrix::onyukle::acildi(&app, &id);

    // The lock is not held while a cold timeline is built: another room must be able to open meanwhile.
    // Soğuk çizelge kurulurken kilit tutulmaz: bu arada başka bir oda açılabilmeli.
    let onceki = {
        let mut zamanlar = durum.zamanlar.lock().await;
        if zamanlar.get(&id).is_some_and(|o| o.acilis > acilis) {
            // Overtaken on the way here: the room already stands open for a newer visit. · Yolda geçildi: oda daha yeni bir ziyaret için zaten açık.
            drop(zamanlar);
            return Ok(bilgi_kur(&room).await);
        }
        zamanlar.remove(&id)
    };
    let hazir = match onceki {
        Some(o) => {
            o.birak();
            Some(o.canli.zaman)
        }
        None => crate::matrix::onyukle::al(&id),
    };
    // Header and messages side by side · Başlık ve mesajlar yan yana
    let (bilgi, zaman) = tokio::join!(bilgi_kur(&room), async {
        let z = match hazir {
            Some(z) => z,
            None => Arc::new(room.timeline().await?),
        };
        yereldekileri_ac(&z).await;
        Ok::<_, matrix_sdk_ui::timeline::Error>(z)
    });
    // Typing notifications of all rooms come from `matrix::yazanlar`. · Bütün odaların yazıyor bildirimleri `matrix::yazanlar`dan gelir.
    let canli = yayina_al(&app, zaman?, None).await;
    #[cfg(debug_assertions)]
    tracing::debug!("hız: oda {} açıldı {} ms", oda_id, acilis_bas.elapsed().as_millis());

    // Abort and discard if the session closed or switched while `room.timeline()` was running.
    // `room.timeline()` sürerken oturum kapandıysa ya da hesap değiştiyse görevi durdur ve bırak.
    let ayni_oturum = durum.oturum.read().await.as_ref().is_some_and(|o| o.client.user_id() == client.user_id());
    if !ayni_oturum {
        canli.birak();
        return Err(Hata::OturumYok);
    }
    // The same room was opened twice at once: the newer one stays, whichever finished first. · Aynı oda aynı anda iki kez açıldı: hangisi önce bitmiş olursa olsun yenisi kalır.
    let mut zamanlar = durum.zamanlar.lock().await;
    if zamanlar.get(&id).is_some_and(|o| o.acilis > acilis) {
        canli.birak();
    } else if let Some(o) = zamanlar.insert(id, AcikZaman { canli, eski_yer: None, gidis: yeni_gidis(), acilis }) {
        o.birak();
    }
    Ok(bilgi)
}

/// Ends the visit numbered `acilis` (or an earlier one). A room that was opened again since then stays open.
/// `acilis` numaralı (ya da daha önceki) ziyareti bitirir. O zamandan beri yeniden açılan oda açık kalır.
pub async fn kapat(durum: &AppState, oda_id: &str, acilis: u64) -> Sonuc<()> {
    let id = RoomId::parse(oda_id)?;
    let kapanan = {
        let mut zamanlar = durum.zamanlar.lock().await;
        if zamanlar.get(&id).is_some_and(|o| o.acilis > acilis) {
            return Ok(());
        }
        zamanlar.remove(&id)
    };
    if let Some(a) = kapanan {
        a.birak();
        crate::matrix::onyukle::geri_koy(id, a.canli.zaman).await;
    }
    Ok(())
}

/// Closes every open timeline (used on logout). · Açık bütün zaman çizelgelerini kapatır (çıkışta kullanılır).
pub async fn hepsini_kapat(durum: &AppState) {
    crate::matrix::onyukle::bosalt();
    for (_, a) in durum.zamanlar.lock().await.drain() {
        a.birak();
    }
}

// ---- Publishing · Yayınlama ----

/// The SDK holds more in memory than it shows (the newest 20 items at first): the rest is one call away, but that call goes to the server when it
/// asks for more than is hidden. So it asks for exactly what is there.
/// SDK bellekte gösterdiğinden (başta en yeni 20 öğe) fazlasını tutar: kalanı bir çağrı uzakta, ama gizliden fazlasını isteyen çağrı sunucuya
/// gider. Bu yüzden tam olan kadarı istenir.
pub(crate) async fn yereldekileri_ac(zaman: &matrix_sdk_ui::Timeline) {
    let (gorunen, _) = zaman.subscribe().await;
    let gizli = zaman.items().await.len().saturating_sub(gorunen.len());
    let adet = gizli.min(ILK_LISTE.saturating_sub(gorunen.len()));
    if adet > 0 {
        // Should the list shrink right now, opening must still not wait for the server. · Liste tam şu an küçülse de açılış sunucuyu beklememeli.
        let _ = tokio::time::timeout(Duration::from_millis(250), zaman.paginate_backwards(adet as u16)).await;
    }
}

/// Starts publishing a timeline: the whole list at once, then what changes. · Bir çizelgeyi yayınlamaya başlar: önce hemen bütün liste, sonra değişen.
async fn yayina_al(app: &AppHandle, zaman: Arc<matrix_sdk_ui::Timeline>, odak: Option<String>) -> ZamanYeri {
    let (liste, akis) = zaman.subscribe().await;
    let (yayin_iste, istekler) = mpsc::unbounded_channel();
    let sessiz = Arc::new(std::sync::Mutex::new(false));
    let gorev = tokio::spawn(yayin_dongusu(app.clone(), zaman.clone(), odak.clone(), sessiz.clone(), liste, akis, istekler)).abort_handle();
    ZamanYeri { zaman, odak, gorev, kilit: Arc::new(tokio::sync::Mutex::new(())), yayin_iste, sessiz }
}

/// Applies one batch. True = it brings a message I am sending: that must not wait for anything.
/// Bir grubu uygular. true = yollamakta olduğum bir mesajı getiriyor: o hiçbir şeyi beklememeli.
fn uygula(farklar: Farklar, liste: &mut Vector<Arc<TimelineItem>>, durum: &mut YayinDurumu) -> bool {
    // A state event or a list that starts over may have changed what I am allowed to do. · Durum olayı ya da baştan başlayan liste, neye yetkim olduğunu değiştirmiş olabilir.
    if durum_olayi_var_mi(&farklar) || farklar.iter().any(|f| matches!(f, VectorDiff::Clear | VectorDiff::Reset { .. })) {
        durum.yetki = None;
    }
    let acil = yerel_yanki_var_mi(&farklar);
    for f in farklar {
        f.apply(liste);
    }
    acil
}

async fn yayin_dongusu<S>(
    app: AppHandle,
    zaman: Arc<matrix_sdk_ui::Timeline>,
    odak: Option<String>,
    sessiz: Arc<std::sync::Mutex<bool>>,
    mut liste: Vector<Arc<TimelineItem>>,
    mut akis: S,
    mut istekler: mpsc::UnboundedReceiver<YayinIstegi>,
) where
    S: Stream<Item = Farklar> + Unpin + Send + 'static,
{
    let room = zaman.room().clone();
    let uyandir = app.state::<AppState>().arama_degisti.clone();
    let mut istenen_yanitlar: HashSet<String> = HashSet::new();
    let mut durum = YayinDurumu { odak, ..Default::default() };
    let mut tam = true;
    let mut basa = false;
    let mut bitenler: Vec<oneshot::Sender<()>> = Vec::new();
    let mut akis_kapandi = false;
    loop {
        // Asked for before publishing: an outcome that arrives meanwhile is not missed. · Yayından önce istenir: bu arada gelen sonuç kaçmaz.
        let arama_haberi = uyandir.notified();
        yayinla_durumlu(&app, &room, &liste, basa, &mut durum, tam, &sessiz).await;
        eksik_yanitlari_iste(&zaman, &liste, &mut istenen_yanitlar);
        for b in bitenler.drain(..) {
            let _ = b.send(());
        }
        if akis_kapandi {
            break;
        }
        tam = false;
        // The live timeline has an item for the start of the room; an old place is told once, so it is remembered there.
        // Canlı çizelgede odanın başı için bir öğe vardır; eski yere bir kez söylenir, orada hatırlanır.
        basa = basa && durum.odak.is_some();
        tokio::select! {
            farklar = akis.next() => {
                let Some(farklar) = farklar else { break };
                let mut acil = uygula(farklar, &mut liste, &mut durum);
                // Bursts (25 room keys arriving one after another) become one update; my own message never waits.
                // Art arda gelenler (peş peşe 25 oda anahtarı) tek güncelleme olur; kendi mesajım hiç beklemez.
                let bas = tokio::time::Instant::now();
                while !acil {
                    // An emptied list is about to be filled again (a gap in the sync): do not show it empty. · Boşalan liste yeniden dolmak üzeredir (eşitlemede boşluk): boş gösterme.
                    let sure = Duration::from_millis(if liste.is_empty() { 150 } else { 25 });
                    match tokio::time::timeout_at(bas + sure, akis.next()).await {
                        Ok(Some(farklar)) => acil = uygula(farklar, &mut liste, &mut durum),
                        Ok(None) => {
                            akis_kapandi = true;
                            break;
                        }
                        Err(_) => break,
                    }
                }
            }
            istek = istekler.recv() => {
                let Some(ilk) = istek else { break };
                // What is already waiting goes out with it. · Zaten bekleyen de onunla gider.
                while let Some(sonraki) = akis.next().now_or_never() {
                    match sonraki {
                        Some(farklar) => {
                            uygula(farklar, &mut liste, &mut durum);
                        }
                        None => {
                            akis_kapandi = true;
                            break;
                        }
                    }
                }
                let mut istek = Some(ilk);
                while let Some(i) = istek {
                    basa |= i.basa;
                    tam |= i.tam;
                    bitenler.push(i.bitti);
                    istek = istekler.try_recv().ok();
                }
                durum.yetki = None;
            }
            // A call outcome arrived: re-map so the call line updates. · Arama sonucu geldi: satır güncellensin diye yeniden eşle.
            _ = arama_haberi => durum.arama_surum += 1,
        }
    }
}

/// Has the place publish now and waits until it did; a place that was left simply does not answer.
/// Yere şimdi yayınlatır ve bitmesini bekler; bırakılmış bir yer yalnızca yanıt vermez.
async fn yayinlat(yer: &ZamanYeri, basa: bool, tam: bool) {
    let (bitti, bekle) = oneshot::channel();
    if yer.yayin_iste.send(YayinIstegi { basa, tam, bitti }).is_ok() {
        let _ = bekle.await;
    }
}

// ---- Places of the open room · Açık odanın yerleri ----

async fn gosterilen_yer(durum: &AppState, oda_id: &str) -> Sonuc<ZamanYeri> {
    let id = RoomId::parse(oda_id)?;
    durum.zamanlar.lock().await.get(&id).map(|a| a.gosterilen().clone()).ok_or(Hata::OdaBulunamadi)
}

/// The timeline the UI shows now. · Arayüzün şu an gösterdiği çizelge.
pub async fn gosterilen_zaman(durum: &AppState, oda_id: &str) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    gosterilen_yer(durum, oda_id).await.map(|y| y.zaman)
}

/// The timeline of the newest messages, whatever is shown. · Ne gösterilirse gösterilsin en yeni mesajların çizelgesi.
pub async fn canli_zaman(durum: &AppState, oda_id: &str) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    let id = RoomId::parse(oda_id)?;
    durum.zamanlar.lock().await.get(&id).map(|a| a.canli.zaman.clone()).ok_or(Hata::OdaBulunamadi)
}

/// For what I send: it goes to the end of the room, so an old place is left first. · Yolladıklarım için: odanın sonuna gider, o yüzden önce eski yerden ayrılınır.
pub async fn gonderim_zamani(durum: &AppState, oda_id: &str) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    if gosterilen_yer(durum, oda_id).await?.odak.is_some() {
        canliya_gec(durum, oda_id, None).await?;
    }
    canli_zaman(durum, oda_id).await
}

/// A timeline that has this message. The UI may still show one that the backend let go of after a gap, or that it only remembers; then a small
/// one is built around it. · Bu mesajı içeren bir çizelge. Arayüz, arka ucun boşluktan sonra bıraktığı ya da kendisinin yalnızca hatırladığı bir
/// mesajı hâlâ gösteriyor olabilir; o zaman çevresinde küçük bir tane kurulur.
pub async fn olayin_zamani(durum: &AppState, oda_id: &str, olay: &EventId) -> Sonuc<Arc<matrix_sdk_ui::Timeline>> {
    let canli = canli_zaman(durum, oda_id).await?;
    for z in [gosterilen_zaman(durum, oda_id).await?, canli.clone()] {
        if z.item_by_event_id(olay).await.is_some() {
            return Ok(z);
        }
    }
    Ok(Arc::new(yer_kur(canli.room(), olay, 1).await?))
}

/// A timeline of the messages around an old one: a single request, however far back it is.
/// Eski bir mesajın çevresindeki mesajların çizelgesi: ne kadar geride olursa olsun tek istek.
async fn yer_kur(room: &Room, olay: &EventId, cevre: u16) -> Result<matrix_sdk_ui::Timeline, matrix_sdk_ui::timeline::Error> {
    room.timeline_builder()
        .with_internal_id_prefix("o".to_owned())
        .with_focus(TimelineFocus::Event {
            target: olay.to_owned(),
            num_context_events: cevre,
            thread_mode: TimelineEventFocusThreadMode::Automatic { hide_threaded_events: false },
        })
        .build()
        .await
}

/// Did the server say that there is no such message (or that I may not see it)? · Sunucu böyle bir mesaj olmadığını (ya da göremeyeceğimi) mi söyledi?
fn olay_yok_mu(e: &matrix_sdk_ui::timeline::Error) -> bool {
    use matrix_sdk::{event_cache::EventCacheError, paginators::PaginatorError, ruma::api::error::ErrorKind};
    use matrix_sdk_ui::timeline::{Error, PaginationError};
    let sebep = match e {
        Error::EventCacheError(EventCacheError::InitialPaginationError(s)) => s,
        Error::PaginationError(PaginationError::Pagination(s)) => s,
        _ => return false,
    };
    match sebep {
        PaginatorError::EventNotFound(_) => true,
        PaginatorError::SdkError(h) => matches!(h.client_api_error_kind(), Some(ErrorKind::NotFound | ErrorKind::Forbidden)),
        _ => false,
    }
}

/// Messages a subscriber sees now (`items()` also counts the hidden ones). · Abonenin şu an gördüğü mesajlar (`items()` gizlileri de sayar).
pub(crate) async fn gorunen_sayisi(zaman: &matrix_sdk_ui::Timeline) -> usize {
    let (gorunen, _) = zaman.subscribe().await;
    gorunur_sayisi(&gorunen)
}

/// The event cache hands a page to the timeline on a task of its own, so its messages may come a moment after the call returned.
/// Olay önbelleği sayfayı çizelgeye kendi görevinde verir; mesajlar çağrı döndükten bir an sonra gelebilir.
pub(crate) async fn artisi_bekle(zaman: &matrix_sdk_ui::Timeline, once: usize) -> usize {
    for _ in 0..12 {
        let simdi = gorunen_sayisi(zaman).await;
        if simdi > once {
            return simdi;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    once
}

/// Loads `adet` older messages into the shown place: from this device as far as it goes, then from the server. They reach the UI as they come.
/// Gösterilen yere `adet` eski mesaj yükler: önce bu cihazdan, yetmezse sunucudan. Arayüze geldikçe ulaşırlar.
pub async fn geri_sayfala(durum: &AppState, oda_id: &str, adet: u16) -> Sonuc<()> {
    let yer = gosterilen_yer(durum, oda_id).await?;
    let _kilit = yer.kilit.lock().await;
    let adet = adet.clamp(1, 250);
    let bas = Instant::now();
    let ilk = gorunen_sayisi(&yer.zaman).await;
    let mut simdi = ilk;
    let mut basa = false;
    // A page can hold nothing to show (reactions, joins): then the next one follows at once.
    // Bir sayfada gösterilecek hiçbir şey olmayabilir (tepkiler, katılmalar): o zaman hemen sonraki gelir.
    for _ in 0..BOS_SAYFA_DENEME {
        basa = yer.zaman.paginate_backwards(adet).await?;
        // The first messages of the room, too, may come a moment after "that was the start". · Odanın ilk mesajları da "başı buydu"dan bir an sonra gelebilir.
        simdi = artisi_bekle(&yer.zaman, simdi).await;
        if basa || simdi.saturating_sub(ilk) >= MIN_YENI_GORUNUR.min(adet as usize) || bas.elapsed() >= Duration::from_secs(4) {
            break;
        }
    }
    yayinlat(&yer, basa, false).await;
    Ok(())
}

/// In an old place: the messages after it. Once they reach what the live timeline has, the room shows that again.
/// Eski bir yerdeyken: sonraki mesajlar. Canlı çizelgede olana ulaşınca oda yeniden onu gösterir.
pub async fn ileri_sayfala(durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let yer = gosterilen_yer(durum, oda_id).await?;
    if yer.odak.is_none() {
        return Ok(());
    }
    let _kilit = yer.kilit.lock().await;
    let once = gorunen_sayisi(&yer.zaman).await;
    let sona = yer.zaman.paginate_forwards(YER_SAYFA).await?;
    if !sona {
        artisi_bekle(&yer.zaman, once).await;
    }
    let ogeler = yer.zaman.items().await;
    let son = ogeler.iter().rev().find_map(|o| o.as_event().and_then(|e| e.event_id()).map(|e| e.to_owned()));
    let canli = canli_zaman(durum, oda_id).await?;
    let bulustu = match son {
        Some(olay) => canlida_ac(&canli, &olay).await?,
        None => false,
    };
    // First these messages, then the live list: the two overlap, so the reader's place does not move. · Önce bu mesajlar, sonra canlı liste: ikisi örtüşür, okuyanın yeri oynamaz.
    yayinlat(&yer, false, false).await;
    if sona || bulustu {
        canliya_gec(durum, oda_id, Some(&yer)).await?;
    }
    Ok(())
}

/// Leaves the old place: the live timeline, which stayed current in silence, sends its whole list. `yalniz` = only if that place is still shown.
/// Eski yerden ayrılır: sessizce güncel kalan canlı çizelge bütün listesini yollar. `yalniz` = yalnızca o yer hâlâ gösteriliyorsa.
async fn canliya_gec(durum: &AppState, oda_id: &str, yalniz: Option<&ZamanYeri>) -> Sonuc<()> {
    let id = RoomId::parse(oda_id)?;
    let canli = {
        let mut acik = durum.zamanlar.lock().await;
        let a = acik.get_mut(&id).ok_or(Hata::OdaBulunamadi)?;
        if let Some(y) = yalniz {
            if !a.eski_yer.as_ref().is_some_and(|e| Arc::ptr_eq(&e.zaman, &y.zaman)) {
                return Ok(());
            }
        }
        a.gidis = yeni_gidis();
        if let Some(e) = a.eski_yer.take() {
            e.birak();
        }
        a.canli.sustur(false);
        a.canli.clone()
    };
    yayinlat(&canli, false, true).await;
    Ok(())
}

pub async fn canliya_don(durum: &AppState, oda_id: &str) -> Sonuc<()> {
    canliya_gec(durum, oda_id, None).await
}

/// Is the message in the live timeline's memory? If it is hidden there, the list is opened down to it.
/// Mesaj canlı çizelgenin belleğinde mi? Orada gizliyse liste ona dek açılır.
async fn canlida_ac(zaman: &matrix_sdk_ui::Timeline, olay: &EventId) -> Sonuc<bool> {
    let hepsi = zaman.items().await;
    let Some(sira) = hepsi.iter().position(|o| o.as_event().and_then(|e| e.event_id()) == Some(olay)) else {
        return Ok(false);
    };
    let (gorunen, _) = zaman.subscribe().await;
    let gizli = hepsi.len().saturating_sub(gorunen.len());
    if sira < gizli {
        zaman.paginate_backwards((gizli - sira + YER_CEVRE as usize).min(gizli) as u16).await?;
    }
    Ok(true)
}

/// Makes the room show this message: in the live timeline if it is there, otherwise by opening its place in the history. False = no such message.
/// It used to load every page in between, up to three thousand messages.
/// Odanın bu mesajı göstermesini sağlar: canlı çizelgedeyse orada, değilse geçmişteki yerini açarak. false = böyle bir mesaj yok.
/// Eskiden aradaki bütün sayfaları yüklerdi, üç bin mesaja kadar.
pub async fn olaya_git(app: AppHandle, durum: &AppState, oda_id: &str, olay_id: &str) -> Sonuc<bool> {
    let id = RoomId::parse(oda_id)?;
    let olay = EventId::parse(olay_id)?;
    let (canli, gidis) = {
        let mut acik = durum.zamanlar.lock().await;
        let a = acik.get_mut(&id).ok_or(Hata::OdaBulunamadi)?;
        a.gidis = yeni_gidis();
        (a.canli.clone(), a.gidis)
    };
    if canlida_ac(&canli.zaman, &olay).await? {
        canliya_gec(durum, oda_id, None).await?;
        return Ok(true);
    }
    let zaman = match yer_kur(canli.zaman.room(), &olay, YER_CEVRE).await {
        Ok(z) => Arc::new(z),
        Err(e) if olay_yok_mu(&e) => return Ok(false),
        Err(e) => return Err(e.into()),
    };
    // Something that is never a row of its own (a reaction, an edit) cannot be shown. · Hiçbir zaman kendi satırı olmayan bir şey (tepki, düzenleme) gösterilemez.
    if !olay_var_mi(&zaman.items().await, &olay) {
        return Ok(false);
    }
    let mut acik = durum.zamanlar.lock().await;
    // Closed, returned or jumped elsewhere meanwhile: this answer is too late. · Bu arada kapandı, dönüldü ya da başka yere atlandı: bu yanıt geç kaldı.
    let Some(a) = acik.get_mut(&id).filter(|a| a.gidis == gidis) else { return Ok(true) };
    a.canli.sustur(true);
    if let Some(e) = a.eski_yer.take() {
        e.birak();
    }
    let yer = yayina_al(&app, zaman, Some(olay.to_string())).await;
    a.eski_yer = Some(yer.clone());
    drop(acik);
    // Answered only when the list is out: the UI finds the message as soon as this returns. · Liste çıkınca yanıtlanır: bu döner dönmez arayüz mesajı bulur.
    yayinlat(&yer, false, false).await;
    Ok(true)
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
pub(crate) async fn bahis_hazirla(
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
    let zaman = gonderim_zamani(durum, &istek.oda_id).await?;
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
        return Err(Hata::Diger(sec("boş mesaj", "the message is empty").into()));
    }
    let olay = EventId::parse(olay_id)?;
    let zaman = olayin_zamani(durum, oda_id, &olay).await?;
    let id = TimelineEventItemId::EventId(olay);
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
    let olay = EventId::parse(olay_id)?;
    let zaman = olayin_zamani(durum, oda_id, &olay).await?;
    zaman.redact(&TimelineEventItemId::EventId(olay), None).await?;
    Ok(())
}

/// Adds my reaction, or removes it if I already reacted with the same key. Returns true when it was added.
/// Tepkimi ekler; aynı anahtarla zaten tepki verdiysem kaldırır. Eklendiyse true döner.
pub async fn tepki_degistir(durum: &AppState, oda_id: &str, olay_id: &str, anahtar: &str) -> Sonuc<bool> {
    let olay = EventId::parse(olay_id)?;
    let zaman = olayin_zamani(durum, oda_id, &olay).await?;
    Ok(zaman.toggle_reaction(&TimelineEventItemId::EventId(olay), anahtar).await?)
}

/// Re-sends the current item list (after a state change the timeline does not report itself, e.g. pins).
/// Geçerli öğe listesini yeniden yollar (çizelgenin kendiliğinden bildirmediği durum değişikliklerinden sonra, ör. sabitler).
pub async fn yeniden_yayinla(durum: &AppState, oda_id: &str) -> Sonuc<()> {
    yayinlat(&gosterilen_yer(durum, oda_id).await?, false, false).await;
    Ok(())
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
        return Err(Hata::Diger(sec("anket için soru ve en az iki seçenek gerekir", "a poll needs a question and at least two answers").into()));
    }
    let sayi = secenekler.len();
    let yedek = format!("{soru}\n{}", secenekler.iter().map(|s| format!("- {}", s.text)).collect::<Vec<_>>().join("\n"));
    let cevaplar = UnstablePollAnswers::try_from(secenekler).map_err(|e| Hata::Diger(e.to_string()))?;
    let mut blok = UnstablePollStartContentBlock::new(soru, cevaplar);
    blok.kind = if istek.acik { PollKind::Disclosed } else { PollKind::Undisclosed };
    if istek.coklu {
        blok.max_selections = UInt::from(sayi as u32);
    }
    let zaman = gonderim_zamani(durum, &istek.oda_id).await?;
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
    let zaman = canli_zaman(durum, oda_id).await?;
    let id = EventId::parse(anket_olay_id)?;
    zaman.send(AnyMessageLikeEventContent::UnstablePollResponse(UnstablePollResponseEventContent::new(secenekler, id))).await?;
    Ok(())
}

/// Ends a poll (only its creator can; the server enforces it). · Anketi bitirir (yalnızca oluşturan yapabilir; sunucu denetler).
pub async fn anket_bitir(durum: &AppState, oda_id: &str, anket_olay_id: &str) -> Sonuc<()> {
    let zaman = canli_zaman(durum, oda_id).await?;
    let id = EventId::parse(anket_olay_id)?;
    zaman.send(AnyMessageLikeEventContent::UnstablePollEnd(UnstablePollEndEventContent::new(sec("Anket sona erdi", "The poll has ended"), id))).await?;
    Ok(())
}

/// The newest event of a room that is not open: from memory, or from the server when nothing is known yet.
/// Açık olmayan odanın en yeni olayı: bellekten, henüz hiçbir şey bilinmiyorsa sunucudan.
async fn en_yeni_olay(oda: &Room) -> Sonuc<Option<OwnedEventId>> {
    if let Ok((onbellek, _birak)) = super::oda_onbellegi(oda).await {
        let bul = onbellek.rfind_map_event_in_memory_by(|o| o.event_id().map(ToOwned::to_owned));
        if let Ok(Some(id)) = bul.await {
            return Ok(Some(id));
        }
    }
    let mut istek = MessagesOptions::backward();
    istek.limit = UInt::from(1u32);
    Ok(oda.messages(istek).await?.chunk.first().and_then(|o| o.event_id().map(ToOwned::to_owned)))
}

/// Marks a room as read up to one event, in a single request. "Private read receipts" is respected here, so no path can forget it.
/// Odayı bir olaya kadar okundu yapar, tek istekte. "Gizli okundu bilgisi"ne burada uyulur; hiçbir yol onu unutamaz.
pub async fn olaya_kadar_oku(oda: &Room, olay: OwnedEventId) -> Sonuc<()> {
    let makbuz = Receipts::new().fully_read_marker(olay.clone());
    let makbuz = if crate::matrix::gizlilik::gizli_okundu() { makbuz.private_read_receipt(olay) } else { makbuz.public_read_receipt(olay) };
    Ok(oda.send_multiple_receipts(makbuz).await?)
}

/// The open room asks its timeline, which knows whether the receipt would really move forwards. A room marked from the chat list has
/// no timeline (this used to fail silently there), so its newest known event is used.
/// Açık oda çizelgesine sorar; o, okundu bilgisinin gerçekten ilerleyip ilerlemeyeceğini bilir. Sohbet listesinden işaretlenen odanın
/// çizelgesi yoktur (burada eskiden sessizce başarısız oluyordu); bilinen en yeni olayı kullanılır.
pub async fn okundu_isaretle(client: &Client, durum: &AppState, oda_id: &str) -> Sonuc<()> {
    let Ok(zaman) = canli_zaman(durum, oda_id).await else {
        let oda = client.get_room(&RoomId::parse(oda_id)?).ok_or(Hata::OdaBulunamadi)?;
        return match en_yeni_olay(&oda).await? {
            Some(olay) => olaya_kadar_oku(&oda, olay).await,
            None => Ok(oda.set_unread_flag(false).await?),
        };
    };
    // Private receipts (`m.read.private`) update unread counts on the server without telling other room members.
    // Gizli okundu (`m.read.private`), diğer oda üyelerine göstermeden sunucudaki okunmamış sayısını günceller.
    let tur = if crate::matrix::gizlilik::gizli_okundu() {
        ReceiptType::ReadPrivate
    } else {
        ReceiptType::Read
    };
    zaman.mark_as_read(tur).await?;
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
    let zaman = canli_zaman(durum, oda_id).await?;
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
