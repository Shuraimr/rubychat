//! Instant message search: a local full-text index (tantivy) of every decrypted text message we have seen.
//! Anlık mesaj araması: gördüğümüz her çözülmüş metin mesajının yerel tam metin dizini (tantivy).
//!
//! Why a local index: Matrix server-side search cannot see inside end-to-end encrypted rooms, and scanning thousands of messages
//! in the webview on every keystroke is slow. Messages enter the index three ways:
//!   1. LIVE  – an event handler on the client indexes each message the sync delivers (already decrypted by the SDK).
//!   2. HOLES – the sync does not deliver everything: after a break (app closed, no connection) it only sends the newest message of a
//!      room. Such rooms are walked from the newest message back to `uc`, the last point known to be complete.
//!   3. BACKFILL – a slow background walk through each room's older history. It stores its progress on disk and resumes after a restart.
//! Messages whose keys are missing are remembered by page and looked at again when keys arrive (`EksikSayfa`).
//! Sunucu tarafı arama uçtan uca şifreli odaların içini göremez; binlerce mesajı her tuşta webview'de taramak da yavaştır.
//! Mesajlar dizine üç yoldan girer: (1) CANLI – istemci olay işleyicisi eşitlemenin getirdiği (SDK'nın zaten çözdüğü) her mesajı
//! dizine ekler; (2) BOŞLUK – eşitleme her şeyi getirmez: aradan sonra (uygulama kapalıydı, bağlantı yoktu) odanın yalnızca en yeni
//! mesajını yollar. Böyle odalar en yeni mesajdan, eksiksiz olduğu bilinen son noktaya (`uc`) kadar geri yürünür; (3) DOLDURMA – her
//! odanın eski geçmişinde yavaş bir arka plan yürüyüşü; ilerlemesini diske yazar, yeniden başlatınca kaldığı yerden sürer.
//! Anahtarı eksik mesajlar sayfa sayfa hatırlanır ve anahtar gelince yeniden bakılır (`EksikSayfa`).
//!
//! Threading: tantivy's `IndexWriter` is blocking, so it lives on ONE dedicated std thread fed by a channel; commits happen
//! there (200 pending docs or 2 s). Searching runs on `spawn_blocking` (see `komutlar::mesaj_ara`).
//! İş parçacığı: tantivy `IndexWriter` bloklayıcıdır; bu yüzden bir kanalla beslenen TEK özel std iş parçacığında yaşar,
//! commit orada olur (200 bekleyen belge ya da 2 sn). Arama `spawn_blocking` üzerinde çalışır (bkz. `komutlar::mesaj_ara`).
//!
//! Folding: "Işık", "ışık" and "isik" must all find each other, so both the indexed text and the query go through the same
//! analyzer "tr": SimpleTokenizer → lowercase → Turkish letter folding → ASCII folding.
//! Katlama: "Işık", "ışık" ve "isik" birbirini bulmalı; bu yüzden hem dizine giren metin hem sorgu aynı "tr" çözümleyicisinden
//! geçer: SimpleTokenizer → küçük harf → Türkçe harf katlama → ASCII katlama.

use futures_util::StreamExt;
use std::{
    collections::{HashMap, HashSet, VecDeque},
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicBool, AtomicU64, Ordering},
        mpsc::{self, RecvTimeoutError},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

use matrix_sdk::{
    room::MessagesOptions,
    ruma::{
        events::{room::message::OriginalSyncRoomMessageEvent, room::redaction::OriginalSyncRoomRedactionEvent},
        serde::Raw,
        OwnedRoomId, UserId,
    },
    Client, Room, RoomState,
};
use serde::{Deserialize, Serialize};
use serde_json::Value as Json;
use tantivy::{
    collector::TopDocs,
    directory::MmapDirectory,
    query::{BooleanQuery, Occur, Query, RegexQuery, TermQuery},
    schema::{Field, IndexRecordOption, Schema, TextFieldIndexing, TextOptions, STORED, STRING, FAST, INDEXED},
    tokenizer::{AsciiFoldingFilter, LowerCaser, RemoveLongFilter, SimpleTokenizer, TextAnalyzer, Token, TokenFilter, TokenStream, Tokenizer},
    DocAddress, Index, IndexReader, IndexWriter, Order, ReloadPolicy, TantivyDocument, Term,
};
#[allow(unused_imports)]
use tantivy::schema::{Document, Value};
use tokio::{sync::Notify, task::JoinHandle};
use tracing::{info, warn};

use crate::{
    hata::{Hata, Sonuc},
    matrix::oturum::DIZIN_KLASORU,
    tipler::{MesajAramaSonucu, MesajParcasi},
};

/// Writer heap: the minimum tantivy accepts (15 MB), ONE indexing thread. The phone has little RAM.
/// Yazıcı belleği: tantivy'nin kabul ettiği en az (15 MB), TEK dizinleme iş parçacığı. Telefonda bellek az.
const YAZICI_BELLEK: usize = 15_000_000;
/// Commit when this many operations are pending or this long has passed since the first pending one.
/// Bu kadar işlem bekleyince ya da ilk bekleyenden bu kadar süre geçince commit et.
const COMMIT_ADEDI: usize = 200;
const COMMIT_SURESI: Duration = Duration::from_secs(2);
/// Backfill stops a room after this many events (a cap for now, so a huge room cannot fill the phone). Tune later / make a setting.
/// Doldurma bir odada bu kadar olaydan sonra durur (şimdilik üst sınır; dev oda telefonu doldurmasın). Sonra ayarlanır / ayar olur.
const ODA_BASINA_SINIR: u32 = 20_000;
const SAYFA_BOYU: u32 = 100;
const SAYFA_ARASI: Duration = Duration::from_millis(300);
/// Backfill waits this long after start so it never competes with the first sync and the UI.
/// Doldurma açılıştan sonra bu kadar bekler; ilk eşitleme ve arayüzle yarışmasın.
const DOLDURMA_GECIKMESI: Duration = Duration::from_secs(10);
/// How many starts a page with undecryptable messages waits for its keys · Çözülemeyen mesajlı bir sayfanın anahtarlarını kaç açılış beklediği
const COZULEMEYEN_DENEME: u8 = 3;
/// How many such pages one room remembers; the newest ones are the ones people search. · Bir odanın hatırladığı böyle sayfa sayısı; en çok yenileri aranır.
const EKSIK_SAYFA_SINIRI: usize = 30;
/// First page of a hole: usually only a few messages were skipped. · Boşluğun ilk sayfası: çoğu zaman yalnızca birkaç mesaj atlanmıştır.
const BOSLUK_ILK_SAYFA: u32 = 20;
/// Holes are gathered this long before they are filled, and one room is not looked at more often: a busy room must not cost a request
/// per message. · Boşluklar doldurulmadan önce bu kadar biriktirilir ve bir odaya daha sık bakılmaz: kalabalık oda mesaj başına istek etmesin.
const BOSLUK_BEKLEME: Duration = Duration::from_secs(60);
/// Servers' clocks differ: the walk only trusts the time this far past its goal. · Sunucuların saatleri farklıdır: yürüyüş zamana ancak hedefini bu kadar geçince güvenir.
const SAAT_PAYI_MS: i64 = 24 * 60 * 60 * 1000;
/// 2026-11-20, just before the app's first release: an index from before `uc` existed can have holes back to there, not further.
/// 2026-11-20, uygulamanın ilk sürümünden hemen önce: `uc` yokken kurulmuş dizinin boşlukları en çok oraya kadar uzanır.
const ILK_SURUM_MS: i64 = 1_795_132_800_000;
const ILERLEME_DOSYASI: &str = "ilerleme.json";
const ANALIZCI_ADI: &str = "tr";

// ---------------------------------------------------------------------------------------------------------------------
// Turkish folding analyzer · Türkçe katlamalı çözümleyici
// ---------------------------------------------------------------------------------------------------------------------

/// Token filter: Turkish letters → plain Latin (ı→i, ş→s, ğ→g, ü→u, ö→o, ç→c, â→a, î→i, û→u) and drops the combining dot
/// that lowercasing "İ" leaves behind ("i̇"). Runs after `LowerCaser`; `AsciiFoldingFilter` then handles the rest (é, ß...).
/// Token süzgeci: Türkçe harfler → düz Latin ve "İ" küçültülünce kalan birleştirici noktayı ("i̇") atar. `LowerCaser`dan sonra
/// çalışır; geri kalanı (é, ß...) `AsciiFoldingFilter` halleder.
#[derive(Clone)]
struct TrKatla;

#[derive(Clone)]
struct TrKatlaSarmal<T> {
    tokenizer: T,
}

struct TrKatlaAkis<S> {
    tail: S,
}

impl TokenFilter for TrKatla {
    type Tokenizer<T: Tokenizer> = TrKatlaSarmal<T>;
    fn transform<T: Tokenizer>(self, tokenizer: T) -> Self::Tokenizer<T> {
        TrKatlaSarmal { tokenizer }
    }
}

impl<T: Tokenizer> Tokenizer for TrKatlaSarmal<T> {
    type TokenStream<'a> = TrKatlaAkis<T::TokenStream<'a>>;
    fn token_stream<'a>(&'a mut self, text: &'a str) -> Self::TokenStream<'a> {
        TrKatlaAkis { tail: self.tokenizer.token_stream(text) }
    }
}

fn harf_katla(c: char) -> Option<char> {
    Some(match c {
        'ı' | 'İ' | 'î' | 'Î' => 'i',
        'ş' | 'Ş' => 's',
        'ğ' | 'Ğ' => 'g',
        'ü' | 'Ü' | 'û' | 'Û' => 'u',
        'ö' | 'Ö' => 'o',
        'ç' | 'Ç' => 'c',
        'â' | 'Â' => 'a',
        _ => return None,
    })
}

impl<S: TokenStream> TokenStream for TrKatlaAkis<S> {
    fn advance(&mut self) -> bool {
        if !self.tail.advance() {
            return false;
        }
        let t = &mut self.tail.token_mut().text;
        if !t.is_ascii() {
            let katli: String = t.chars().filter(|&c| c != '\u{307}').map(|c| harf_katla(c).unwrap_or(c)).collect();
            *t = katli;
        }
        true
    }
    fn token(&self) -> &Token {
        self.tail.token()
    }
    fn token_mut(&mut self) -> &mut Token {
        self.tail.token_mut()
    }
}

fn cozumleyici() -> TextAnalyzer {
    TextAnalyzer::builder(SimpleTokenizer::default())
        // Very long "words" (URLs, base64) only bloat the term dictionary. · Çok uzun "sözcükler" (URL, base64) terim sözlüğünü şişirir.
        .filter(RemoveLongFilter::limit(64))
        .filter(LowerCaser)
        .filter(TrKatla)
        .filter(AsciiFoldingFilter)
        .build()
}

/// (folded token, start byte, end byte) of every token; offsets point into the ORIGINAL text (filters do not move them).
/// Her tokenin (katlanmış metin, başlangıç bayt, bitiş bayt) değeri; konumlar ORİJİNAL metni gösterir (süzgeçler kaydırmaz).
fn belirtecler(c: &mut TextAnalyzer, metin: &str) -> Vec<(String, usize, usize)> {
    let mut akis = c.token_stream(metin);
    let mut v = Vec::new();
    while akis.advance() {
        let t = akis.token();
        v.push((t.text.clone(), t.offset_from, t.offset_to));
    }
    v
}

// ---------------------------------------------------------------------------------------------------------------------
// Schema and index · Şema ve dizin
// ---------------------------------------------------------------------------------------------------------------------

#[derive(Clone, Copy)]
struct Alanlar {
    olay_id: Field,
    oda_id: Field,
    gonderen: Field,
    gonderen_ad: Field,
    zaman: Field,
    govde: Field,
}

fn sema_kur() -> Schema {
    let mut s = Schema::builder();
    s.add_text_field("olay_id", STRING | STORED);
    s.add_text_field("oda_id", STRING | STORED);
    s.add_text_field("gonderen", STORED);
    s.add_text_field("gonderen_ad", STORED);
    s.add_i64_field("zaman", INDEXED | STORED | FAST);
    // Only document ids are indexed (no positions): we never run phrase queries, and the index stays smaller.
    // Yalnızca belge kimlikleri dizinlenir (konum yok): ifade sorgusu yapmıyoruz, dizin küçük kalır.
    s.add_text_field(
        "govde",
        TextOptions::default()
            .set_indexing_options(TextFieldIndexing::default().set_tokenizer(ANALIZCI_ADI).set_index_option(IndexRecordOption::Basic))
            .set_stored(),
    );
    s.build()
}

fn alanlari_al(index: &Index) -> Option<Alanlar> {
    let s = index.schema();
    Some(Alanlar {
        olay_id: s.get_field("olay_id").ok()?,
        oda_id: s.get_field("oda_id").ok()?,
        gonderen: s.get_field("gonderen").ok()?,
        gonderen_ad: s.get_field("gonderen_ad").ok()?,
        zaman: s.get_field("zaman").ok()?,
        govde: s.get_field("govde").ok()?,
    })
}

fn dep<E: std::fmt::Display>(e: E) -> Hata {
    Hata::Depolama(format!("arama dizini: {e}"))
}

/// Opens the index, creating it if needed. A broken or old-schema index is wiped and rebuilt (it is only a cache of the
/// message history, which the backfill refills).
/// Dizini açar, gerekirse oluşturur. Bozuk ya da eski şemalı dizin silinip yeniden kurulur (zaten mesaj geçmişinin önbelleği;
/// doldurma yeniden dolduracaktır).
fn dizini_ac(yol: &Path) -> Sonuc<(Index, Alanlar)> {
    std::fs::create_dir_all(yol)?;
    let dene = || -> tantivy::Result<Index> {
        let index = Index::open_or_create(MmapDirectory::open(yol)?, sema_kur())?;
        index.tokenizers().register(ANALIZCI_ADI, cozumleyici());
        Ok(index)
    };
    let index = match dene() {
        Ok(i) => i,
        Err(e) => {
            warn!("arama dizini açılamadı, sıfırlanıyor: {e}");
            let _ = std::fs::remove_dir_all(yol);
            std::fs::create_dir_all(yol)?;
            dene().map_err(dep)?
        }
    };
    let alanlar = alanlari_al(&index).ok_or_else(|| dep("şema alanları bulunamadı"))?;
    Ok((index, alanlar))
}

// ---------------------------------------------------------------------------------------------------------------------
// Writer thread · Yazıcı iş parçacığı
// ---------------------------------------------------------------------------------------------------------------------

/// One message as stored in the index. · Dizinde saklanan bir mesaj.
#[derive(Debug, Clone)]
pub struct Belge {
    pub olay_id: String,
    pub oda_id: String,
    pub gonderen: String,
    pub gonderen_ad: Option<String>,
    pub zaman: i64,
    pub govde: String,
}

/// One event of a room, by id and time. · Odadaki bir olay, kimliği ve zamanıyla.
#[derive(Serialize, Deserialize, Clone, PartialEq, Eq, Debug)]
struct Uc {
    olay_id: String,
    zaman: i64,
}

/// A page of history with messages we had no key for. · Anahtarı bizde olmayan mesajlar bulunan bir geçmiş sayfası.
#[derive(Serialize, Deserialize, Clone, PartialEq, Eq, Debug)]
struct EksikSayfa {
    token: String,
    /// Starts at which it was looked at in vain · Boşuna bakılan açılış sayısı
    #[serde(default)]
    deneme: u8,
}

/// Progress of one room (persisted). `token` = where the next older page starts; `bitti` = nothing older to fetch.
/// Bir odanın ilerlemesi (diske yazılır). `token` = bir sonraki eski sayfanın başladığı yer; `bitti` = daha eski bir şey yok.
#[derive(Serialize, Deserialize, Clone, Default, Debug)]
struct OdaIlerlemesi {
    token: Option<String>,
    bitti: bool,
    sayi: u32,
    /// Starts at which the walk stood before a page it could not read at all · Yürüyüşün hiç okuyamadığı bir sayfanın önünde durduğu açılış sayısı
    #[serde(default)]
    cozulemeyen: u8,
    /// The newest event up to which nothing is missing. None in an index from before this field existed.
    /// Öncesinde hiçbir şeyin eksik olmadığı en yeni olay. Bu alan yokken kurulmuş dizinde None.
    #[serde(default)]
    uc: Option<Uc>,
    #[serde(default)]
    eksik: Vec<EksikSayfa>,
}

impl OdaIlerlemesi {
    /// The walk through old history has passed its first page. · Eski geçmiş yürüyüşü ilk sayfasını geçti.
    fn basladi(&self) -> bool {
        self.bitti || self.token.is_some()
    }

    fn eksik_ekle(&mut self, token: String) {
        if self.eksik.len() < EKSIK_SAYFA_SINIRI && !self.eksik.iter().any(|e| e.token == token) {
            self.eksik.push(EksikSayfa { token, deneme: 0 });
        }
    }
}

type IlerlemeHaritasi = HashMap<String, OdaIlerlemesi>;

enum Komut {
    Ekle(Belge),
    /// An edit: replace the body of an already indexed message. Ignored when the original is not indexed or belongs to somebody else:
    /// anyone can send an event that claims to edit another person's message, and it must not change what search shows for them.
    /// Düzenleme: dizindeki mesajın gövdesini değiştir. Orijinal dizinde yoksa ya da başkasınınsa yok sayılır: herkes başkasının
    /// mesajını düzenlediğini söyleyen bir olay yollayabilir; aramanın o kişi için gösterdiğini değiştirememeli.
    Duzenle { olay_id: String, gonderen: String, govde: String },
    Sil(String),
    Ilerleme(String, OdaIlerlemesi),
    /// Stop without committing (logout: the directory is about to be deleted). · Commit etmeden dur (çıkış: klasör silinecek).
    Kapat,
}

fn ilerleme_oku(yol: &Path) -> IlerlemeHaritasi {
    std::fs::read(yol.join(ILERLEME_DOSYASI)).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_default()
}

fn ilerleme_yaz(yol: &Path, h: &IlerlemeHaritasi) {
    match serde_json::to_vec(h) {
        Ok(b) => {
            if let Err(e) = std::fs::write(yol.join(ILERLEME_DOSYASI), b) {
                warn!("arama ilerlemesi yazılamadı: {e}");
            }
        }
        Err(e) => warn!("arama ilerlemesi serileştirilemedi: {e}"),
    }
}

fn belge_yap(a: &Alanlar, b: &Belge) -> TantivyDocument {
    let mut d = TantivyDocument::default();
    d.add_text(a.olay_id, &b.olay_id);
    d.add_text(a.oda_id, &b.oda_id);
    d.add_text(a.gonderen, &b.gonderen);
    if let Some(ad) = &b.gonderen_ad {
        d.add_text(a.gonderen_ad, ad);
    }
    d.add_i64(a.zaman, b.zaman);
    d.add_text(a.govde, &b.govde);
    d
}

/// Reads a stored document back as a `Belge` (used to apply an edit while keeping time, room and sender).
/// Saklı belgeyi `Belge` olarak geri okur (düzenlemeyi zaman, oda ve gönderen korunarak uygulamak için).
fn belge_oku(a: &Alanlar, d: &TantivyDocument) -> Option<Belge> {
    let metin = |f: Field| d.get_first(f).and_then(|v| v.as_str()).map(str::to_owned);
    Some(Belge {
        olay_id: metin(a.olay_id)?,
        oda_id: metin(a.oda_id)?,
        gonderen: metin(a.gonderen).unwrap_or_default(),
        gonderen_ad: metin(a.gonderen_ad),
        zaman: d.get_first(a.zaman).and_then(|v| v.as_i64())?,
        govde: metin(a.govde).unwrap_or_default(),
    })
}

fn yazici_dongusu(
    mut yazici: IndexWriter,
    okuyucu: IndexReader,
    a: Alanlar,
    yol: PathBuf,
    rx: mpsc::Receiver<Komut>,
    belge_sayisi: Arc<AtomicU64>,
) {
    let mut ilerleme = ilerleme_oku(&yol);
    let mut ilerleme_kirli = false;
    let mut bekleyen = 0usize;
    let mut ilk_bekleyen: Option<Instant> = None;
    // Uncommitted documents and deletions in the current batch so edits never force an early commit+reload.
    // Geçerli yığındaki commit edilmemiş belgeler ve silmeler: düzenlemeler erken commit+reload zorlamasın.
    let mut bekleyen_belgeler: HashMap<String, Belge> = HashMap::new();
    let mut bekleyen_silinenler: HashSet<String> = HashSet::new();

    // Commit, then make searches see it, update the counter. · Commit et, aramalar görsün, sayacı güncelle.
    let commit = |yazici: &mut IndexWriter,
                  bekleyen: &mut usize,
                  ilk: &mut Option<Instant>,
                  belgeler: &mut HashMap<String, Belge>,
                  silinenler: &mut HashSet<String>| {
        if let Err(e) = yazici.commit() {
            warn!("arama dizini commit hatası: {e}");
        }
        if let Err(e) = okuyucu.reload() {
            warn!("arama dizini yeniden yüklenemedi: {e}");
        }
        belge_sayisi.store(okuyucu.searcher().num_docs(), Ordering::Relaxed);
        *bekleyen = 0;
        *ilk = None;
        belgeler.clear();
        silinenler.clear();
    };

    loop {
        // Nothing waiting for a commit: sleep until there is work. This used to look twice a second, day and night, and kept a phone's
        // processor from resting. · Commit bekleyen yok: iş gelene dek uyu. Önceden gece gündüz saniyede iki kez bakıyor, telefonun
        // işlemcisini dinlendirmiyordu.
        let gelen = match ilk_bekleyen {
            Some(t) => rx.recv_timeout(COMMIT_SURESI.saturating_sub(t.elapsed())),
            None => rx.recv().map_err(|_| RecvTimeoutError::Disconnected),
        };
        match gelen {
            Ok(Komut::Ekle(b)) => {
                // Delete-then-add makes indexing the same event twice harmless (restart, live + backfill overlap).
                // Sil-sonra-ekle, aynı olayı iki kez dizinlemeyi zararsız yapar (yeniden başlatma, canlı + doldurma çakışması).
                yazici.delete_term(Term::from_field_text(a.olay_id, &b.olay_id));
                if let Err(e) = yazici.add_document(belge_yap(&a, &b)) {
                    warn!("belge eklenemedi: {e}");
                } else {
                    bekleyen_silinenler.remove(&b.olay_id);
                    bekleyen_belgeler.insert(b.olay_id.clone(), b);
                }
                bekleyen += 1;
                ilk_bekleyen.get_or_insert_with(Instant::now);
            }
            Ok(Komut::Duzenle { olay_id, gonderen, govde }) => {
                // Check uncommitted docs first; only fall back to the committed searcher when absent, avoiding a forced commit+reload.
                // Önce commit edilmemiş belgelere bak; yoksa commit edilmiş arayıcıya düş: zorunlu commit+reload engellenir.
                if let Some(eski) = bekleyen_belgeler.get_mut(&olay_id) {
                    if eski.gonderen == gonderen {
                        eski.govde = govde;
                        yazici.delete_term(Term::from_field_text(a.olay_id, &olay_id));
                        if let Err(e) = yazici.add_document(belge_yap(&a, eski)) {
                            warn!("düzenlenen belge eklenemedi: {e}");
                        }
                        bekleyen += 1;
                        ilk_bekleyen.get_or_insert_with(Instant::now);
                    }
                } else if !bekleyen_silinenler.contains(&olay_id) {
                    let searcher = okuyucu.searcher();
                    let q = TermQuery::new(Term::from_field_text(a.olay_id, &olay_id), IndexRecordOption::Basic);
                    let bulunan = searcher.search(&q, &TopDocs::with_limit(1).order_by_score()).ok().and_then(|v| v.into_iter().next());
                    if let Some((_, adres)) = bulunan {
                        if let Some(mut eski) = searcher.doc::<TantivyDocument>(adres).ok().and_then(|d| belge_oku(&a, &d)).filter(|e| e.gonderen == gonderen) {
                            eski.govde = govde;
                            yazici.delete_term(Term::from_field_text(a.olay_id, &olay_id));
                            if let Err(e) = yazici.add_document(belge_yap(&a, &eski)) {
                                warn!("düzenlenen belge eklenemedi: {e}");
                            } else {
                                bekleyen_belgeler.insert(olay_id, eski);
                            }
                            bekleyen += 1;
                            ilk_bekleyen.get_or_insert_with(Instant::now);
                        }
                    }
                }
            }
            Ok(Komut::Sil(id)) => {
                bekleyen_belgeler.remove(&id);
                bekleyen_silinenler.insert(id.clone());
                yazici.delete_term(Term::from_field_text(a.olay_id, &id));
                bekleyen += 1;
                ilk_bekleyen.get_or_insert_with(Instant::now);
            }
            Ok(Komut::Ilerleme(oda, k)) => {
                ilerleme.insert(oda, k);
                ilerleme_kirli = true;
            }
            Ok(Komut::Kapat) => return,
            Err(RecvTimeoutError::Timeout) => {}
            Err(RecvTimeoutError::Disconnected) => {
                if bekleyen > 0 {
                    commit(&mut yazici, &mut bekleyen, &mut ilk_bekleyen, &mut bekleyen_belgeler, &mut bekleyen_silinenler);
                }
                if ilerleme_kirli {
                    ilerleme_yaz(&yol, &ilerleme);
                }
                return;
            }
        }
        if bekleyen >= COMMIT_ADEDI || ilk_bekleyen.is_some_and(|t| t.elapsed() >= COMMIT_SURESI) {
            commit(&mut yazici, &mut bekleyen, &mut ilk_bekleyen, &mut bekleyen_belgeler, &mut bekleyen_silinenler);
        }
        // Progress is written only when nothing is uncommitted: a crash must never leave "page done" without its messages indexed.
        // İlerleme yalnızca commit edilmemiş bir şey yokken yazılır: çökme "sayfa bitti" bilgisini mesajları dizinlenmeden bırakmasın.
        if ilerleme_kirli && bekleyen == 0 {
            ilerleme_yaz(&yol, &ilerleme);
            ilerleme_kirli = false;
        }
    }
}

// ---------------------------------------------------------------------------------------------------------------------
// Public handle · Genel tutamaç
// ---------------------------------------------------------------------------------------------------------------------

/// Max compiled prefix `RegexQuery` entries kept in memory (LRU). · Bellekte tutulan en çok derlenmiş önek `RegexQuery` sayısı (LRU).
const ONEK_ONBELLEK_SINIR: usize = 64;

pub struct Dizin {
    index: Index,
    okuyucu: IndexReader,
    a: Alanlar,
    gonder: mpsc::Sender<Komut>,
    iplik: Mutex<Option<std::thread::JoinHandle<()>>>,
    belge_sayisi: Arc<AtomicU64>,
    dolduruluyor: Arc<AtomicBool>,
    /// Bounded LRU cache of compiled prefix queries so backspacing / room-filter switches / repeated queries skip DFA compilation.
    /// Derlenmiş önek sorgularının sınırlı LRU önbelleği: silme / oda filtresi değişimi / yinelenen aramalarda DFA yeniden derlenmez.
    onek_onbellek: Mutex<VecDeque<(String, RegexQuery)>>,
}

impl Dizin {
    pub fn belge_sayisi(&self) -> u64 {
        self.belge_sayisi.load(Ordering::Relaxed)
    }

    pub fn dolduruluyor(&self) -> bool {
        self.dolduruluyor.load(Ordering::Relaxed)
    }

    fn onek_sorgusu(&self, k: &str) -> Sonuc<RegexQuery> {
        {
            let mut ob = self.onek_onbellek.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(i) = ob.iter().position(|(anahtar, _)| anahtar == k) {
                if let Some((anahtar, q)) = ob.remove(i) {
                    let kopya = q.clone();
                    ob.push_back((anahtar, q));
                    return Ok(kopya);
                }
            }
        }
        // Compile outside the lock so concurrent searches never block each other. · Kilidin dışında derle: eşzamanlı aramalar birbirini beklemesin.
        let q = RegexQuery::from_pattern(&format!("{}.*", regex_kacis(k)), self.a.govde).map_err(dep)?;
        let mut ob = self.onek_onbellek.lock().unwrap_or_else(|e| e.into_inner());
        if !ob.iter().any(|(anahtar, _)| anahtar == k) {
            if ob.len() >= ONEK_ONBELLEK_SINIR {
                ob.pop_front();
            }
            ob.push_back((k.to_owned(), q.clone()));
        }
        Ok(q)
    }

    fn komut(&self, k: Komut) {
        // The writer thread only ends at logout; a failed send then is fine to ignore. · Yazıcı iş parçacığı yalnızca çıkışta biter; o zaman başarısız gönderim yok sayılabilir.
        let _ = self.gonder.send(k);
    }

    /// Logout: stop the writer WITHOUT committing and wait until it released the index files, so the caller can delete the folder.
    /// Çıkış: yazıcıyı commit ETMEDEN durdur ve dizin dosyalarını bırakmasını bekle; çağıran klasörü silebilsin.
    pub async fn durdur(self: Arc<Self>) {
        self.komut(Komut::Kapat);
        let iplik = self.iplik.lock().ok().and_then(|mut i| i.take());
        if let Some(i) = iplik {
            let _ = tokio::task::spawn_blocking(move || i.join()).await;
        }
    }

    /// Search. Every folded token must match; the LAST one is a prefix while the user is still typing (the query does not end
    /// in a space), so results appear as you type. Newest first.
    /// Arama. Her katlanmış token eşleşmeli; kullanıcı hâlâ yazıyorsa (sorgu boşlukla bitmiyorsa) SON token önek sayılır; sonuçlar
    /// yazdıkça gelir. En yeni önce.
    pub fn ara(&self, sorgu: &str, oda_id: Option<&str>, sinir: usize) -> Sonuc<Vec<MesajAramaSonucu>> {
        let mut c = self.index.tokenizers().get(ANALIZCI_ADI).ok_or_else(|| dep("çözümleyici kayıtlı değil"))?;
        let mut kelimeler: Vec<String> = belirtecler(&mut c, sorgu).into_iter().map(|(t, _, _)| t).collect();
        if kelimeler.is_empty() {
            return Ok(Vec::new());
        }
        // Cap the work a pasted paragraph can cause; the newest words are the ones being typed. · Yapıştırılan paragrafın yaratacağı işi sınırla; yazılmakta olan en yeni sözcüklerdir.
        if kelimeler.len() > 8 {
            kelimeler.drain(..kelimeler.len() - 8);
        }
        let onek = sorgu.chars().last().is_some_and(|c| !c.is_whitespace());
        // Turkish puts its endings on the word (kitap → kitapları), so EVERY word matches as a prefix, not only the one being typed.
        // A finished last word (trailing space) stays exact, and one-letter words are exact (a one-letter prefix matches everything).
        // Türkçe ekleri sözcüğe ekler (kitap → kitapları); bu yüzden yalnızca yazılmakta olan değil HER sözcük önek olarak eşleşir.
        // Bitmiş son sözcük (sonda boşluk) tam eşleşir; tek harfli sözcükler de tam (tek harflik önek her şeyi eşler).
        let n = kelimeler.len();
        let onekler: Vec<bool> = kelimeler.iter().enumerate().map(|(i, k)| (i + 1 < n || onek) && k.chars().count() >= 2).collect();

        let mut parcalar: Vec<(Occur, Box<dyn Query>)> = Vec::new();
        for (i, k) in kelimeler.iter().enumerate() {
            let q: Box<dyn Query> = if onekler[i] {
                Box::new(self.onek_sorgusu(k)?)
            } else {
                Box::new(TermQuery::new(Term::from_field_text(self.a.govde, k), IndexRecordOption::Basic))
            };
            parcalar.push((Occur::Must, q));
        }
        if let Some(oda) = oda_id {
            parcalar.push((Occur::Must, Box::new(TermQuery::new(Term::from_field_text(self.a.oda_id, oda), IndexRecordOption::Basic))));
        }
        let sorgu_nesnesi = BooleanQuery::new(parcalar);

        let searcher = self.okuyucu.searcher();
        let sonuclar: Vec<(Option<i64>, DocAddress)> = searcher
            .search(&sorgu_nesnesi, &TopDocs::with_limit(sinir.clamp(1, 200)).order_by_fast_field::<i64>("zaman", Order::Desc))
            .map_err(dep)?;

        let mut cikti = Vec::with_capacity(sonuclar.len());
        for (_, adres) in sonuclar {
            let Ok(d) = searcher.doc::<TantivyDocument>(adres) else { continue };
            let Some(b) = belge_oku(&self.a, &d) else { continue };
            let parcalar = parcalar_yap(&b.govde, &mut c, &kelimeler, &onekler);
            cikti.push(MesajAramaSonucu {
                olay_id: b.olay_id,
                oda_id: b.oda_id,
                gonderen: b.gonderen,
                gonderen_ad: b.gonderen_ad,
                zaman: b.zaman,
                parcalar,
            });
        }
        Ok(cikti)
    }
}

/// Escapes regex metacharacters (folded tokens are alphanumeric, so this is only a safety net).
/// Düzenli ifade özel karakterlerini kaçırır (katlanmış tokenlar harf/rakamdır; bu yalnızca güvenlik ağı).
fn regex_kacis(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        if "\\.+*?()|[]{}^$#&-~".contains(c) {
            o.push('\\');
        }
        o.push(c);
    }
    o
}

/// Builds the result snippet: a window of ~200 chars around the first match, split into plain / highlighted pieces.
/// Highlights are computed here (not with tantivy's SnippetGenerator) because it cannot highlight the prefix (regex) term.
/// Sonuç özetini kurar: ilk eşleşmenin çevresinde ~200 karakterlik pencere, düz / vurgulu parçalara bölünmüş.
/// Vurgu burada hesaplanır (tantivy'nin SnippetGenerator'ı ile değil): o, önek (regex) terimini vurgulayamaz.
fn parcalar_yap(govde: &str, c: &mut TextAnalyzer, sorgu: &[String], onekler: &[bool]) -> Vec<MesajParcasi> {
    // Same byte length as the original, so token offsets stay valid. · Orijinalle aynı bayt uzunluğu; token konumları geçerli kalır.
    let temiz = govde.replace(['\n', '\r', '\t'], " ");
    let mut araliklar: Vec<(usize, usize)> = Vec::new();
    for (t, bas, son) in belirtecler(c, &temiz) {
        let eslesti = sorgu.iter().enumerate().any(|(i, k)| if onekler.get(i).copied().unwrap_or(false) { t.starts_with(k.as_str()) } else { t == *k });
        if eslesti && temiz.is_char_boundary(bas) && temiz.is_char_boundary(son) {
            araliklar.push((bas, son));
        }
    }

    const ONCE: usize = 40;
    const TOPLAM: usize = 200;
    let ilk = araliklar.first().map(|r| r.0).unwrap_or(0);
    let bas = temiz[..ilk].char_indices().rev().nth(ONCE - 1).map(|(i, _)| i).unwrap_or(0);
    let son = temiz[bas..].char_indices().nth(TOPLAM).map(|(i, _)| bas + i).unwrap_or(temiz.len());

    let mut cikti = Vec::new();
    if bas > 0 {
        cikti.push(MesajParcasi { metin: "…".into(), vurgu: false });
    }
    let mut imlec = bas;
    for (a, b) in araliklar.into_iter().filter(|r| r.0 >= bas && r.1 <= son) {
        if a > imlec {
            cikti.push(MesajParcasi { metin: temiz[imlec..a].to_owned(), vurgu: false });
        }
        cikti.push(MesajParcasi { metin: temiz[a..b].to_owned(), vurgu: true });
        imlec = b;
    }
    if imlec < son {
        cikti.push(MesajParcasi { metin: temiz[imlec..son].to_owned(), vurgu: false });
    }
    if son < temiz.len() {
        cikti.push(MesajParcasi { metin: "…".into(), vurgu: false });
    }
    cikti
}

// ---------------------------------------------------------------------------------------------------------------------
// Turning Matrix events into documents · Matrix olaylarını belgeye çevirme
// ---------------------------------------------------------------------------------------------------------------------

enum Cikarim {
    Ekle(Belge),
    Duzenle { olay_id: String, gonderen: String, govde: String },
    Yok,
}

/// Removes the "> quoted line" reply fallback some clients still send, so quoted text does not match as if it was written here.
/// Bazı istemcilerin hâlâ yolladığı "> alıntı satırı" yanıt yedeğini siler; alıntılanan metin burada yazılmış gibi eşleşmesin.
fn alintiyi_at(s: &str) -> &str {
    let mut kalan = s;
    while kalan.starts_with('>') {
        match kalan.split_once('\n') {
            Some((_, geri)) => kalan = geri,
            None => return "",
        }
    }
    kalan.trim_start_matches('\n')
}

/// Searchable text of a message content: body of text-ish kinds, caption / file name of image, video and file messages.
/// Bir mesaj içeriğinin aranabilir metni: metin türlerinde gövde, resim / video / dosyada açıklama ya da dosya adı.
fn govde_al(icerik: &Json, yanit: bool) -> Option<String> {
    let tur = icerik.get("msgtype")?.as_str()?;
    if !matches!(tur, "m.text" | "m.notice" | "m.emote" | "m.image" | "m.video" | "m.file") {
        return None;
    }
    let mut govde = icerik.get("body")?.as_str()?.to_owned();
    if yanit {
        govde = alintiyi_at(&govde).to_owned();
    }
    // New-style media: `body` is the caption and `filename` the real name; index both. · Yeni biçim medya: `body` açıklama, `filename` gerçek ad; ikisi de dizinlenir.
    if let Some(ad) = icerik.get("filename").and_then(|f| f.as_str()) {
        if ad != govde {
            govde = format!("{govde} {ad}");
        }
    }
    let govde = govde.trim().to_owned();
    (!govde.is_empty()).then_some(govde)
}

/// `olay` is the event JSON (`content`, `event_id`, `sender`, `origin_server_ts`, `unsigned`).
/// `olay` olay JSON'u (`content`, `event_id`, `sender`, `origin_server_ts`, `unsigned`).
fn mesaj_cikar(olay: &Json, oda_id: &str, gonderen_ad: Option<String>) -> Cikarim {
    let Some(icerik) = olay.get("content") else { return Cikarim::Yok };
    let iliski = icerik.get("m.relates_to");
    if iliski.and_then(|r| r.get("rel_type")).and_then(|r| r.as_str()) == Some("m.replace") {
        let hedef = iliski.and_then(|r| r.get("event_id")).and_then(|e| e.as_str());
        let gonderen = olay.get("sender").and_then(|s| s.as_str());
        let govde = icerik.get("m.new_content").and_then(|n| govde_al(n, false));
        return match (hedef, gonderen, govde) {
            (Some(h), Some(k), Some(g)) => Cikarim::Duzenle { olay_id: h.to_owned(), gonderen: k.to_owned(), govde: g },
            _ => Cikarim::Yok,
        };
    }
    let yanit = iliski.and_then(|r| r.get("m.in_reply_to")).is_some();
    let mut govde = govde_al(icerik, yanit);
    // Bundled latest edit (present on events fetched through /messages); only the author's own counts.
    // Birleştirilmiş son düzenleme (/messages ile gelen olaylarda bulunur); yalnızca yazanın kendisininki sayılır.
    if let Some(duzenleme) = olay.pointer("/unsigned/m.relations/m.replace").filter(|d| d.get("sender") == olay.get("sender")) {
        if let Some(g) = duzenleme.pointer("/content/m.new_content").and_then(|yeni| govde_al(yeni, yanit)) {
            govde = Some(g);
        }
    }
    let (Some(govde), Some(olay_id), Some(gonderen), Some(zaman)) = (
        govde,
        olay.get("event_id").and_then(|e| e.as_str()),
        olay.get("sender").and_then(|s| s.as_str()),
        olay.get("origin_server_ts").and_then(|t| t.as_i64()),
    ) else {
        return Cikarim::Yok;
    };
    Cikarim::Ekle(Belge { olay_id: olay_id.to_owned(), oda_id: oda_id.to_owned(), gonderen: gonderen.to_owned(), gonderen_ad, zaman, govde })
}

async fn gorunen_ad(oda: &Room, kullanici: &str) -> Option<String> {
    let id = UserId::parse(kullanici).ok()?;
    let uye = oda.get_member_no_sync(&id).await.ok().flatten()?;
    uye.display_name().map(str::to_owned)
}

// ---------------------------------------------------------------------------------------------------------------------
// Start-up: index, live handlers, backfill · Başlatma: dizin, canlı işleyiciler, doldurma
// ---------------------------------------------------------------------------------------------------------------------

impl Dizin {
    /// Opens (or creates) the index in `yol` and starts its writer thread. Blocking disk work: call it on the blocking pool.
    /// `yol`daki dizini açar (ya da oluşturur) ve yazıcı iş parçacığını başlatır. Bloklayan disk işi: blocking havuzunda çağır.
    fn ac(yol: PathBuf) -> Sonuc<Self> {
        let (index, a) = dizini_ac(&yol)?;
        let yazici: IndexWriter = index.writer_with_num_threads(1, YAZICI_BELLEK).map_err(dep)?;
        // Searches are made visible by an explicit `reload()` after each commit. · Aramalar her commit'ten sonra açık `reload()` ile görünür olur.
        let okuyucu: IndexReader = index.reader_builder().reload_policy(ReloadPolicy::Manual).try_into().map_err(dep)?;
        let belge_sayisi = Arc::new(AtomicU64::new(okuyucu.searcher().num_docs()));
        let (tx, rx) = mpsc::channel();
        let iplik = {
            let (okuyucu, sayac) = (okuyucu.clone(), belge_sayisi.clone());
            std::thread::Builder::new()
                .name("arama-dizini".into())
                .spawn(move || yazici_dongusu(yazici, okuyucu, a, yol, rx, sayac))
                .map_err(dep)?
        };
        Ok(Dizin {
            index,
            okuyucu,
            a,
            gonder: tx,
            iplik: Mutex::new(Some(iplik)),
            belge_sayisi,
            dolduruluyor: Arc::new(AtomicBool::new(false)),
            onek_onbellek: Mutex::new(VecDeque::new()),
        })
    }
}

/// Opens the index, hooks the live event handlers and starts the two background tasks (`eksikleri_izle`, `dolgu_gorevi`).
/// Returns the handle (kept in `AppState`) and the tasks to abort on logout.
/// Dizini açar, canlı olay işleyicilerini bağlar ve iki arka plan görevini başlatır (`eksikleri_izle`, `dolgu_gorevi`).
/// Tutamacı (`AppState`te saklanır) ve çıkışta durdurulacak görevleri döndürür.
pub async fn baslat(client: &Client, veri: &Path) -> Sonuc<(Arc<Dizin>, Vec<JoinHandle<()>>)> {
    let yol = veri.join(DIZIN_KLASORU);
    let (dizin, kayit) = tokio::task::spawn_blocking(move || -> Sonuc<(Dizin, IlerlemeHaritasi)> {
        let dizin = Dizin::ac(yol.clone())?;
        Ok((dizin, ilerleme_oku(&yol)))
    })
    .await
    .map_err(dep)??;
    let dizin = Arc::new(dizin);

    // LIVE: new messages (and edits) from sync. The SDK has already decrypted them. · CANLI: eşitlemeden gelen yeni mesajlar (ve düzenlemeler). SDK bunları zaten çözdü.
    let d = dizin.clone();
    // Raw<…>: ruma's event types are not Serialize, and we read the JSON anyway. · Raw<…>: ruma olay türleri Serialize değil; zaten JSON okuyoruz.
    client.add_event_handler(move |ev: Raw<OriginalSyncRoomMessageEvent>, oda: Room| {
        let d = d.clone();
        async move {
            let Ok(json) = serde_json::from_str::<Json>(ev.json().get()) else { return };
            let gonderen = json.get("sender").and_then(|s| s.as_str()).unwrap_or_default().to_owned();
            let ad = gorunen_ad(&oda, &gonderen).await;
            match mesaj_cikar(&json, oda.room_id().as_str(), ad) {
                Cikarim::Ekle(b) => d.komut(Komut::Ekle(b)),
                Cikarim::Duzenle { olay_id, gonderen, govde } => d.komut(Komut::Duzenle { olay_id, gonderen, govde }),
                Cikarim::Yok => {}
            }
        }
    });
    // Redactions (deleted messages) leave the index. · Silinen mesajlar dizinden çıkar.
    let d = dizin.clone();
    client.add_event_handler(move |ev: Raw<OriginalSyncRoomRedactionEvent>| {
        let d = d.clone();
        async move {
            let Ok(json) = serde_json::from_str::<Json>(ev.json().get()) else { return };
            if let Some(h) = silinen_olay(&json) {
                d.komut(Komut::Sil(h));
            }
        }
    });

    let takip = Arc::new(Takipci { takip: Mutex::new(Takip { kayit, ..Default::default() }), uyan: Notify::new() });
    let izle = tokio::spawn(eksikleri_izle(client.clone(), dizin.clone(), takip.clone()));
    let dolgu = tokio::spawn(dolgu_gorevi(client.clone(), dizin.clone(), takip));
    info!("mesaj arama dizini hazır ({} belge)", dizin.belge_sayisi());
    Ok((dizin, vec![izle, dolgu]))
}

/// The message a redaction deletes: `redacts` is top-level in old room versions and inside `content` in v11+.
/// Silme olayının sildiği mesaj: `redacts` eski oda sürümlerinde üst düzeyde, v11+'da `content` içindedir.
fn silinen_olay(olay: &Json) -> Option<String> {
    olay.get("redacts").or_else(|| olay.pointer("/content/redacts")).and_then(|r| r.as_str()).map(str::to_owned)
}

// ---------------------------------------------------------------------------------------------------------------------
// Holes and backfill · Boşluklar ve doldurma
// ---------------------------------------------------------------------------------------------------------------------

/// What the sync listener (`eksikleri_izle`) and the walker (`dolgu_gorevi`) share.
/// Eşitleme dinleyicisi (`eksikleri_izle`) ile yürüyüşçünün (`dolgu_gorevi`) paylaştığı.
#[derive(Default)]
struct Takip {
    kayit: IlerlemeHaritasi,
    /// The walker has compared every room with what we know; before that, no room's tip may simply be moved on.
    /// Yürüyüşçü her odayı bildiklerimizle karşılaştırdı; ondan önce hiçbir odanın ucu düpedüz ilerletilemez.
    hazir: bool,
    /// Rooms whose newest messages may have a hole before them · En yeni mesajlarından önce boşluk olabilecek odalar
    bosluk: HashSet<OwnedRoomId>,
    /// The room whose hole is being filled right now · Boşluğu şu an doldurulan oda
    yuruyen: Option<OwnedRoomId>,
    /// Rooms whose unreadable pages deserve another look; true = it counts as one of the tries (`COZULEMEYEN_DENEME`)
    /// Okunamayan sayfalarına yeniden bakılacak odalar; true = denemelerden biri sayılır (`COZULEMEYEN_DENEME`)
    yeniden: HashMap<OwnedRoomId, bool>,
    /// Rooms whose old history stopped at a page without a single readable message, in this run
    /// Bu çalıştırmada eski geçmişi, tek okunur mesajı olmayan bir sayfada duran odalar
    askida: HashSet<OwnedRoomId>,
}

struct Takipci {
    takip: Mutex<Takip>,
    uyan: Notify,
}

impl Takipci {
    fn kilit(&self) -> std::sync::MutexGuard<'_, Takip> {
        self.takip.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Time of the newest event we know of (0 = none) · Bildiğimiz en yeni olayın zamanı (0 = yok)
fn son_zaman(oda: &Room) -> i64 {
    oda.latest_event_timestamp().map(|t| u64::from(t.0) as i64).unwrap_or(0)
}

/// Marks the rooms that have news after the last point known to be complete. · Eksiksiz olduğu bilinen son noktadan sonra haberi olan odaları işaretler.
fn haberi_olanlari_isaretle(client: &Client, t: &mut Takip) {
    for oda in client.joined_rooms() {
        let eksiksiz = t.kayit.get(oda.room_id().as_str()).and_then(|k| k.uc.as_ref()).is_some_and(|u| son_zaman(&oda) <= u.zaman);
        if !eksiksiz {
            t.bosluk.insert(oda.room_id().to_owned());
        }
    }
}

/// Follows the sync: which rooms got news with a hole before it, and which keys arrived for messages we could not read.
/// A room without a hole just has its tip moved on, so the next start does not have to ask the server about it.
/// Eşitlemeyi izler: hangi odaların haberinden önce boşluk var, okuyamadığımız hangi mesajların anahtarı geldi.
/// Boşluğu olmayan odanın ucu ilerletilir; böylece sonraki açılış onu sunucuya sormak zorunda kalmaz.
async fn eksikleri_izle(client: Client, dizin: Arc<Dizin>, takipci: Arc<Takipci>) {
    use tokio::sync::broadcast::error::RecvError;
    let mut guncellemeler = client.subscribe_to_all_room_updates();
    let mut anahtarlar = match client.encryption().room_keys_received_stream().await {
        Some(a) => a.boxed(),
        None => futures_util::stream::pending().boxed(),
    };
    loop {
        tokio::select! {
            g = guncellemeler.recv() => {
                let g = match g {
                    Ok(g) => g,
                    Err(RecvError::Lagged(_)) => {
                        // Some updates were lost, so any room may have a hole. · Bazı güncellemeler kaçtı; her odada boşluk olabilir.
                        haberi_olanlari_isaretle(&client, &mut takipci.kilit());
                        takipci.uyan.notify_one();
                        continue;
                    }
                    Err(RecvError::Closed) => break,
                };
                let mut haber = false;
                {
                    let mut kilit = takipci.kilit();
                    let t = &mut *kilit;
                    for (id, oda) in &g.joined {
                        let olaylar = &oda.timeline.events;
                        let Some(son) = olaylar.last() else { continue };
                        let (Some(olay), Some(zaman)) = (son.event_id(), son.timestamp()) else { continue };
                        let mut k = t.kayit.get_mut(id.as_str());
                        let uc = k.as_ref().and_then(|k| k.uc.as_ref());
                        // The server repeats what we already have. · Sunucu zaten bildiğimizi yineliyor.
                        if uc.is_some_and(|u| u.olay_id == olay.as_str()) {
                            continue;
                        }
                        if !t.hazir || uc.is_none() || oda.timeline.limited || olaylar.iter().any(|e| e.kind.is_utd()) {
                            t.bosluk.insert(id.clone());
                            haber = true;
                        } else if !t.bosluk.contains(id) && t.yuruyen.as_ref() != Some(id) {
                            if let Some(k) = k.as_mut() {
                                k.uc = Some(Uc { olay_id: olay.to_string(), zaman: u64::from(zaman.0) as i64 });
                                dizin.komut(Komut::Ilerleme(id.to_string(), (**k).clone()));
                            }
                        }
                    }
                }
                if haber {
                    takipci.uyan.notify_one();
                }
            }
            Some(a) = anahtarlar.next() => {
                {
                    let mut kilit = takipci.kilit();
                    let t = &mut *kilit;
                    let mut odalar: HashSet<OwnedRoomId> = HashSet::new();
                    match a {
                        Ok(liste) => odalar.extend(liste.into_iter().map(|b| b.room_id)),
                        // The list was too long to follow: look at all of them. · Liste izlenemeyecek kadar uzundu: hepsine bak.
                        Err(_) => odalar.extend(client.joined_rooms().iter().map(|o| o.room_id().to_owned())),
                    }
                    for id in odalar {
                        if t.askida.contains(&id) || t.kayit.get(id.as_str()).is_some_and(|k| !k.eksik.is_empty()) {
                            t.yeniden.entry(id).or_insert(false);
                        }
                    }
                    if t.yeniden.is_empty() {
                        continue;
                    }
                }
                takipci.uyan.notify_one();
            }
        }
    }
}

/// What one page of history contained. · Geçmişin bir sayfasında ne vardı.
struct Sayfa {
    /// Token of this page, to come back to it · Bu sayfanın belirteci, ona dönebilmek için
    baslangic: String,
    /// Where the next older page starts; None = the beginning of the room · Daha eski sayfanın başladığı yer; None = odanın başı
    sonraki: Option<String>,
    en_yeni: Option<Uc>,
    sayi: u32,
    okunan: u32,
    /// Messages without their key (yet) · (Henüz) anahtarı olmayan mesajlar
    okunamayan: u32,
    /// The point this walk was going to is on this page · Yürüyüşün gittiği nokta bu sayfada
    hedefte: bool,
}

/// Newest edits met on a walk, by message and author. We go from new to old, so the first one met is the last word; it is laid over the
/// original when that comes, because not every server sends the edit along with it.
/// Yürüyüşte rastlanan en yeni düzenlemeler, mesaja ve yazana göre. Yeniden eskiye gidiyoruz; ilk rastlanan son sözdür. Orijinal gelince
/// üstüne konur, çünkü her sunucu düzenlemeyi onunla birlikte yollamaz.
type Duzenlemeler = HashMap<(String, String), String>;

/// Fetches one page backwards and puts its messages into the index. With a goal (`hedef`, filling a hole) the edits and deletions on
/// the way are applied as well, because the messages they belong to may lie beyond it, already indexed.
/// Geriye doğru bir sayfa alır, mesajlarını dizine koyar. Hedef varsa (`hedef`, boşluk doldurma) yoldaki düzenleme ve silmeler de
/// uygulanır; çünkü ait oldukları mesajlar hedefin ötesinde, çoktan dizinde olabilir.
async fn sayfa_isle(
    oda: &Room,
    dizin: &Dizin,
    from: Option<String>,
    boy: u32,
    hedef: Option<&Uc>,
    duzenlenen: &mut Duzenlemeler,
) -> matrix_sdk::Result<Sayfa> {
    let mut secenek = MessagesOptions::backward();
    secenek.limit = boy.into();
    secenek.from = from;
    let yanit = oda.messages(secenek).await?;
    let oda_id = oda.room_id().as_str();
    let mut adlar: HashMap<String, Option<String>> = HashMap::new();
    let mut s = Sayfa {
        baslangic: yanit.start,
        sonraki: yanit.end,
        en_yeni: None,
        sayi: yanit.chunk.len() as u32,
        okunan: 0,
        okunamayan: 0,
        hedefte: false,
    };
    for olay in &yanit.chunk {
        let Ok(json) = serde_json::from_str::<Json>(olay.raw().json().get()) else { continue };
        if let (Some(id), Some(zaman)) = (json.get("event_id").and_then(|e| e.as_str()), json.get("origin_server_ts").and_then(|z| z.as_i64())) {
            if hedef.is_some_and(|h| id == h.olay_id || zaman < h.zaman - SAAT_PAYI_MS) {
                s.hedefte = true;
                break;
            }
            if s.en_yeni.is_none() {
                s.en_yeni = Some(Uc { olay_id: id.to_owned(), zaman });
            }
        }
        match json.get("type").and_then(|t| t.as_str()) {
            // A deleted encrypted message keeps this type but has nothing left to decrypt; it must not count as "key missing".
            // Silinmiş şifreli mesaj bu türü korur ama çözülecek bir şeyi kalmamıştır; "anahtarı yok" sayılmamalı.
            Some("m.room.encrypted") if json.pointer("/content/ciphertext").is_some() => s.okunamayan += 1,
            Some("m.room.redaction") if hedef.is_some() => {
                if let Some(h) = silinen_olay(&json) {
                    dizin.komut(Komut::Sil(h));
                }
            }
            Some("m.room.message") => {
                s.okunan += 1;
                let gonderen = json.get("sender").and_then(|g| g.as_str()).unwrap_or_default().to_owned();
                if !adlar.contains_key(&gonderen) {
                    let ad = gorunen_ad(oda, &gonderen).await;
                    adlar.insert(gonderen.clone(), ad);
                }
                match mesaj_cikar(&json, oda_id, adlar.get(&gonderen).cloned().flatten()) {
                    Cikarim::Ekle(mut b) => {
                        if let Some(yeni) = duzenlenen.get(&(b.olay_id.clone(), b.gonderen.clone())) {
                            b.govde = yeni.clone();
                        }
                        dizin.komut(Komut::Ekle(b));
                    }
                    Cikarim::Duzenle { olay_id, gonderen, govde } => {
                        if let std::collections::hash_map::Entry::Vacant(yer) = duzenlenen.entry((olay_id.clone(), gonderen.clone())) {
                            yer.insert(govde.clone());
                            if hedef.is_some() {
                                dizin.komut(Komut::Duzenle { olay_id, gonderen, govde });
                            }
                        }
                    }
                    Cikarim::Yok => {}
                }
            }
            _ => {}
        }
    }
    Ok(s)
}

/// Fills a hole: from the newest message back to the last point known to be complete.
/// Bir boşluğu doldurur: en yeni mesajdan, eksiksiz olduğu bilinen son noktaya kadar.
async fn boslugu_doldur(oda: &Room, dizin: &Dizin, takipci: &Takipci) -> matrix_sdk::Result<()> {
    let id = oda.room_id().to_owned();
    let hedef = {
        let mut t = takipci.kilit();
        t.bosluk.remove(&id);
        t.yuruyen = Some(id.clone());
        t.kayit.get(id.as_str()).and_then(|k| k.uc.clone()).unwrap_or(Uc { olay_id: String::new(), zaman: ILK_SURUM_MS })
    };
    let sonuc = boslukta_yuru(oda, dizin, &hedef).await;
    let mut kilit = takipci.kilit();
    let t = &mut *kilit;
    t.yuruyen = None;
    let (yeni_uc, eksik) = match sonuc {
        Ok(s) => s,
        Err(e) => {
            // The hole is still there. · Boşluk hâlâ orada.
            t.bosluk.insert(id);
            return Err(e);
        }
    };
    let k = t.kayit.entry(id.to_string()).or_default();
    for token in eksik {
        k.eksik_ekle(token);
    }
    if yeni_uc.is_some() {
        k.uc = yeni_uc;
    }
    dizin.komut(Komut::Ilerleme(id.to_string(), k.clone()));
    Ok(())
}

/// Returns the newest event met and the tokens of the pages with unreadable messages. · Rastlanan en yeni olayı ve okunamayan mesajlı sayfaların belirteçlerini döndürür.
async fn boslukta_yuru(oda: &Room, dizin: &Dizin, hedef: &Uc) -> matrix_sdk::Result<(Option<Uc>, Vec<String>)> {
    let (mut uc, mut eksik, mut duzenlenen) = (None, Vec::new(), Duzenlemeler::new());
    let (mut from, mut sayi, mut boy) = (None, 0u32, BOSLUK_ILK_SAYFA);
    loop {
        let s = sayfa_isle(oda, dizin, from, boy, Some(hedef), &mut duzenlenen).await?;
        if uc.is_none() {
            uc = s.en_yeni;
        }
        if s.okunamayan > 0 {
            eksik.push(s.baslangic);
        }
        sayi = sayi.saturating_add(s.sayi);
        if s.hedefte || s.sonraki.is_none() || s.sayi == 0 || sayi >= ODA_BASINA_SINIR {
            return Ok((uc, eksik));
        }
        from = s.sonraki;
        boy = SAYFA_BOYU;
        tokio::time::sleep(SAYFA_ARASI).await;
    }
}

/// Looks again at the pages of a room that had messages without their keys. · Odanın, anahtarı olmayan mesajlı sayfalarına yeniden bakar.
async fn eksiklere_bak(oda: &Room, dizin: &Dizin, takipci: &Takipci, say: bool) -> matrix_sdk::Result<()> {
    let id = oda.room_id().to_string();
    let sayfalar = takipci.kilit().kayit.get(&id).map(|k| k.eksik.clone()).unwrap_or_default();
    for sayfa in sayfalar {
        let s = sayfa_isle(oda, dizin, Some(sayfa.token.clone()), SAYFA_BOYU, None, &mut Duzenlemeler::new()).await?;
        {
            let mut t = takipci.kilit();
            let Some(k) = t.kayit.get_mut(&id) else { return Ok(()) };
            if s.okunamayan == 0 {
                k.eksik.retain(|e| e.token != sayfa.token);
            } else if say {
                for e in k.eksik.iter_mut().filter(|e| e.token == sayfa.token) {
                    e.deneme += 1;
                }
                k.eksik.retain(|e| e.deneme < COZULEMEYEN_DENEME);
            }
            dizin.komut(Komut::Ilerleme(id.clone(), k.clone()));
        }
        tokio::time::sleep(SAYFA_ARASI).await;
    }
    Ok(())
}

/// One more page of a room's old history. Returns true when the room is done for this run.
/// Odanın eski geçmişinden bir sayfa daha. Oda bu çalıştırma için bittiyse true döner.
async fn eski_sayfa(oda: &Room, dizin: &Dizin, takipci: &Takipci) -> matrix_sdk::Result<bool> {
    let id = oda.room_id().to_owned();
    let token = {
        let mut t = takipci.kilit();
        let k = t.kayit.entry(id.to_string()).or_default();
        if !k.bitti && k.sayi >= ODA_BASINA_SINIR {
            k.bitti = true;
            dizin.komut(Komut::Ilerleme(id.to_string(), k.clone()));
        }
        if k.bitti {
            return Ok(true);
        }
        k.token.clone()
    };
    let ilk = token.is_none();
    let s = sayfa_isle(oda, dizin, token, SAYFA_BOYU, None, &mut Duzenlemeler::new()).await?;
    let mut kilit = takipci.kilit();
    let t = &mut *kilit;
    let k = t.kayit.entry(id.to_string()).or_default();
    if ilk {
        k.uc = s.en_yeni;
    }
    // Not one message could be read: the keys may still come (recovery key, another device), and going on would only cost data.
    // Try again when they do, or at the next start.
    // Tek mesaj bile okunamadı: anahtarlar gelebilir (kurtarma anahtarı, öteki cihaz), sürdürmek yalnızca veri harcar. Gelince ya da
    // sonraki açılışta yeniden dene.
    if s.okunamayan > 0 && s.okunan == 0 && k.cozulemeyen < COZULEMEYEN_DENEME {
        // Once per run, however often keys arrive. · Anahtar kaç kez gelirse gelsin çalıştırma başına bir kez.
        if t.askida.insert(id.clone()) {
            k.cozulemeyen += 1;
        }
        dizin.komut(Komut::Ilerleme(id.to_string(), k.clone()));
        return Ok(true);
    }
    if s.okunamayan > 0 {
        k.eksik_ekle(s.baslangic);
    }
    k.sayi = k.sayi.saturating_add(s.sayi);
    k.cozulemeyen = 0;
    k.bitti = s.sonraki.is_none() || s.sayi == 0;
    k.token = s.sonraki;
    dizin.komut(Komut::Ilerleme(id.to_string(), k.clone()));
    Ok(k.bitti)
}

enum Is {
    Bosluk,
    Eksik(bool),
    Eski,
}

/// The walker: holes first (what people search for is recent), then pages whose keys arrived, then old history, one page at a time.
/// Yürüyüşçü: önce boşluklar (aranan şey çoğunlukla yenidir), sonra anahtarı gelen sayfalar, sonra eski geçmiş; her seferinde bir sayfa.
async fn dolgu_gorevi(client: Client, dizin: Arc<Dizin>, takipci: Arc<Takipci>) {
    tokio::time::sleep(DOLDURMA_GECIKMESI).await;
    let mut odalar = client.joined_rooms();
    odalar.sort_by_key(|o| std::cmp::Reverse(son_zaman(o)));
    let mut eski: VecDeque<OwnedRoomId> = VecDeque::new();
    {
        let mut kilit = takipci.kilit();
        let t = &mut *kilit;
        for oda in &odalar {
            let id = oda.room_id();
            let k = t.kayit.get(id.as_str());
            if !k.is_some_and(|k| k.bitti) {
                eski.push_back(id.to_owned());
            }
            if k.is_some_and(|k| !k.eksik.is_empty()) {
                t.yeniden.insert(id.to_owned(), true);
            }
        }
        haberi_olanlari_isaretle(&client, t);
        t.hazir = true;
    }
    let mut son_bakis: HashMap<OwnedRoomId, Instant> = HashMap::new();
    let mut hata = 0u32;
    loop {
        let sira = {
            let mut kilit = takipci.kilit();
            let t = &mut *kilit;
            let bosluk = t
                .bosluk
                .iter()
                .filter(|id| son_bakis.get(*id).is_none_or(|z| z.elapsed() >= BOSLUK_BEKLEME))
                .max_by_key(|id| client.get_room(id).map(|o| son_zaman(&o)).unwrap_or(0))
                .cloned();
            let yeniden = t.yeniden.iter().next().map(|(id, say)| (id.clone(), *say));
            let siradaki = eski.front().cloned();
            match (bosluk, yeniden, siradaki) {
                (Some(id), _, _) => Some((id, Is::Bosluk)),
                (None, Some((id, say)), _) => {
                    t.yeniden.remove(&id);
                    if t.askida.contains(&id) && !eski.contains(&id) {
                        eski.push_back(id.clone());
                    }
                    Some((id, Is::Eksik(say)))
                }
                (None, None, Some(id)) => Some((id, Is::Eski)),
                (None, None, None) => None,
            }
        };
        let Some((id, is)) = sira else {
            if dizin.dolduruluyor.swap(false, Ordering::Relaxed) {
                info!("mesaj arama dizini dolduruldu");
            }
            // Rooms looked at a moment ago wait their turn; otherwise there is nothing to do until the sync says so.
            // Az önce bakılan odalar sırasını bekler; yoksa eşitleme haber verene dek yapacak iş yok.
            let bekleyen_var = !takipci.kilit().bosluk.is_empty();
            if !bekleyen_var {
                takipci.uyan.notified().await;
            }
            tokio::time::sleep(BOSLUK_BEKLEME).await;
            continue;
        };
        let Some(oda) = client.get_room(&id).filter(|o| o.state() == RoomState::Joined) else {
            takipci.kilit().bosluk.remove(&id);
            eski.retain(|e| *e != id);
            continue;
        };
        let sonuc = match is {
            Is::Bosluk => {
                let baslamadi = {
                    let mut t = takipci.kilit();
                    let baslamadi = !t.kayit.get(id.as_str()).is_some_and(|k| k.basladi());
                    if baslamadi {
                        t.bosluk.remove(&id);
                        if !t.askida.contains(&id) && !eski.contains(&id) {
                            eski.push_back(id.clone());
                        }
                    }
                    baslamadi
                };
                // Its old history has not been touched yet (e.g. just joined); that walk starts at the newest message anyway.
                // Eski geçmişine henüz dokunulmadı (ör. yeni katılındı); o yürüyüş zaten en yeni mesajdan başlar.
                if baslamadi {
                    continue;
                }
                son_bakis.insert(id.clone(), Instant::now());
                boslugu_doldur(&oda, &dizin, &takipci).await
            }
            Is::Eksik(say) => eksiklere_bak(&oda, &dizin, &takipci, say).await,
            Is::Eski => {
                dizin.dolduruluyor.store(true, Ordering::Relaxed);
                eski_sayfa(&oda, &dizin, &takipci).await.map(|bitti| {
                    if bitti {
                        eski.pop_front();
                    }
                })
            }
        };
        let Err(e) = sonuc else {
            hata = 0;
            tokio::time::sleep(SAYFA_ARASI).await;
            continue;
        };
        warn!("oda geçmişi alınamadı ({id}): {e}");
        match Hata::from(e) {
            // Offline or told to slow down: the work stays, the pauses grow. · Çevrimdışı ya da yavaşlaması söylendi: iş durur, aralar uzar.
            Hata::Ag(_) | Hata::CokSik(_) => {
                hata = (hata + 1).min(10);
                tokio::time::sleep(Duration::from_secs(30) * hata).await;
            }
            // The server refuses this room's history: leave it until the next start. · Sunucu bu odanın geçmişini vermiyor: sonraki açılışa bırak.
            _ => {
                takipci.kilit().bosluk.remove(&id);
                eski.retain(|e| *e != id);
                tokio::time::sleep(SAYFA_ARASI).await;
            }
        }
    }
}

#[cfg(test)]
mod testler {
    use super::*;
    use serde_json::json;

    fn klasor(ad: &str) -> PathBuf {
        let yol = std::env::temp_dir().join(format!("rubychat-dizin-{ad}-{:016x}", rand::random::<u64>()));
        std::fs::create_dir_all(&yol).unwrap();
        yol
    }

    fn mesaj(id: &str, gonderen: &str, metin: &str) -> Json {
        json!({
            "type": "m.room.message", "event_id": id, "sender": gonderen, "origin_server_ts": 1_800_000_000_000i64,
            "content": { "msgtype": "m.text", "body": metin }
        })
    }

    fn duzenleme(hedef: &str, gonderen: &str, metin: &str) -> Json {
        json!({
            "type": "m.room.message", "event_id": "$duzenleme", "sender": gonderen, "origin_server_ts": 1_800_000_001_000i64,
            "content": {
                "msgtype": "m.text", "body": format!("* {metin}"),
                "m.new_content": { "msgtype": "m.text", "body": metin },
                "m.relates_to": { "rel_type": "m.replace", "event_id": hedef }
            }
        })
    }

    fn isle(d: &Dizin, olay: &Json) {
        match mesaj_cikar(olay, "!oda:s", None) {
            Cikarim::Ekle(b) => d.komut(Komut::Ekle(b)),
            Cikarim::Duzenle { olay_id, gonderen, govde } => d.komut(Komut::Duzenle { olay_id, gonderen, govde }),
            Cikarim::Yok => {}
        }
    }

    /// Waits for the writer's commit (2 s after the first pending document). · Yazıcının commit'ini bekler (ilk bekleyenden 2 sn sonra).
    fn bulunana_dek(d: &Dizin, sorgu: &str) -> usize {
        let bas = Instant::now();
        loop {
            let n = d.ara(sorgu, None, 10).unwrap().len();
            if n > 0 || bas.elapsed() > Duration::from_secs(8) {
                return n;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
    }

    #[test]
    fn turkce_harfler_katlanir() {
        let mut c = cozumleyici();
        let k = |c: &mut TextAnalyzer, s: &str| belirtecler(c, s).into_iter().map(|(t, _, _)| t).collect::<Vec<_>>();
        assert_eq!(k(&mut c, "IŞIK ışık İğne"), k(&mut c, "isik isik igne"));
    }

    #[test]
    fn baskasinin_duzenlemesi_yok_sayilir() {
        let yol = klasor("duzenleme");
        let d = Dizin::ac(yol.clone()).unwrap();
        isle(&d, &mesaj("$1", "@ayse:s", "patates"));
        isle(&d, &duzenleme("$1", "@kotu:s", "havuc"));
        isle(&d, &duzenleme("$1", "@ayse:s", "domates"));
        assert_eq!(bulunana_dek(&d, "domates"), 1);
        assert_eq!(d.ara("havuc", None, 10).unwrap().len(), 0);
        assert_eq!(d.ara("patates", None, 10).unwrap().len(), 0);
        // The same once the original is committed: the lookup takes another path. · Orijinal commit edildikten sonra da aynısı: arama başka yoldan gider.
        isle(&d, &duzenleme("$1", "@kotu:s", "havuc"));
        isle(&d, &mesaj("$2", "@ayse:s", "biber"));
        assert_eq!(bulunana_dek(&d, "biber"), 1);
        assert_eq!(d.ara("havuc", None, 10).unwrap().len(), 0);
        drop(d);
        let _ = std::fs::remove_dir_all(yol);
    }

    #[test]
    fn birlesik_duzenleme_yalnizca_yazaninsa_sayilir() {
        let mut olay = mesaj("$1", "@ayse:s", "eski");
        olay["unsigned"] = json!({ "m.relations": { "m.replace": { "sender": "@kotu:s", "content": { "m.new_content": { "msgtype": "m.text", "body": "sahte" } } } } });
        assert!(matches!(mesaj_cikar(&olay, "!oda:s", None), Cikarim::Ekle(b) if b.govde == "eski"));
        olay["unsigned"]["m.relations"]["m.replace"]["sender"] = json!("@ayse:s");
        assert!(matches!(mesaj_cikar(&olay, "!oda:s", None), Cikarim::Ekle(b) if b.govde == "sahte"));
    }

    #[test]
    fn eski_ilerleme_dosyasi_okunur() {
        let h: IlerlemeHaritasi = serde_json::from_str(r#"{"!a:s":{"token":"t1","bitti":false,"sayi":100,"cozulemeyen":2},"!b:s":{"token":null,"bitti":true,"sayi":7}}"#).unwrap();
        assert!(h["!a:s"].basladi() && h["!a:s"].uc.is_none() && h["!a:s"].eksik.is_empty());
        assert!(h["!b:s"].basladi());
        assert!(!OdaIlerlemesi::default().basladi());
    }
}
