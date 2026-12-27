//! The app's own commands against a real Matrix server: what a browser preview with made-up answers cannot tell. CI starts an empty
//! server and runs this (`arka-uc.yml`); everywhere else it is skipped.
//! Uygulamanın kendi komutları gerçek bir Matrix sunucusuna karşı: uydurma yanıtlı önizlemenin söyleyemediği. CI boş bir sunucu açıp
//! bunu çalıştırır (`arka-uc.yml`); başka her yerde atlanır.
//!
//! One person ("rakun") uses the whole app: login, sync, events. The others ("ayse", "mehmet") are plain SDK clients.
//! Bir kişi ("rakun") uygulamanın tamamını kullanır: giriş, eşitleme, olaylar. Ötekiler ("ayse", "mehmet") düz SDK istemcisidir.

use std::{
    collections::HashMap,
    future::Future,
    net::SocketAddr,
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc, Mutex,
    },
    time::{Duration, Instant},
};

use base64::Engine;
use matrix_sdk::{
    encryption::verification::{SasVerification, VerificationRequestState},
    room::{power_levels::RoomPowerLevelChanges, MessagesOptions},
    ruma::{
        api::client::{
            push::get_pushrules_all,
            room::{create_room::v3 as kur, upgrade_room},
        },
        events::{
            key::verification::request::ToDeviceKeyVerificationRequestEvent,
            reaction::ReactionEventContent,
            relation::Annotation,
            room::{
                join_rules::RoomJoinRulesEventContent, member::MembershipState, message::RoomMessageEventContent,
                pinned_events::RoomPinnedEventsEventContent,
            },
            space::child::SpaceChildEventContent,
            InitialStateEvent,
        },
        push::Action,
        room::{JoinRule, RoomType},
        serde::Raw,
        EventId, OwnedRoomId, RoomId, RoomVersionId, ServerName, UserId,
    },
    sliding_sync::VersionBuilder,
    Client, Room, RoomState,
};
use matrix_sdk_ui::sync_service::SyncService;
use serde_json::Value;
use tauri::{http::Request, AppHandle, Listener, Manager, State};
use tokio::{
    net::{TcpListener, TcpStream},
    task::{JoinHandle, JoinSet},
};

use super::{
    alan_yonetimi::{self, AyarDegisikligi},
    alanlar, bildirim_modu, engelleme, esitleme, eylemler, istekler, kesif,
    olusturma::{self, YeniOda},
    taslak, uyeler, zaman,
};
use crate::{
    durum::AppState,
    hata::{Hata, Sonuc},
    komutlar,
    tipler::{
        AnketIstegi, CaprazImza, DogrulamaAsamasi, EsitlemeDurumuAdi, GirisIstegi, KurtarmaDurumu, MedyaGonderIstegi, MesajGonderIstegi, OdaOzeti,
        SifrelemeDurumu, Taslak, YedekDurumu,
    },
};

const SIFRE: &str = "deneme-parolasi";
const SUNUCU_ADI: &str = "deneme.yerel";
/// A PNG of one dot · Tek noktalık bir PNG
const RESIM: &str = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// ---- Helpers · Yardımcılar ----

/// Numbers the openings of rooms, as the UI does · Oda açılışlarını arayüzün yaptığı gibi numaralar
fn acilis() -> u64 {
    static SIRA: AtomicU64 = AtomicU64::new(1);
    SIRA.fetch_add(1, Ordering::SeqCst)
}

fn durum(app: &AppHandle) -> State<'_, AppState> {
    app.state()
}

/// Checks go on after a failure: one run shows everything that is wrong. · Denetim bir hatadan sonra sürer: tek çalıştırma yanlış olan her şeyi gösterir.
struct Defter {
    bas: Instant,
    hatalar: Vec<String>,
}

impl Defter {
    fn bak(&mut self, ne: &str, tamam: bool) {
        println!("{} {:>5.1} sn  {ne}", if tamam { "✓" } else { "✗" }, self.bas.elapsed().as_secs_f32());
        if !tamam {
            self.hatalar.push(ne.to_owned());
        }
    }

    /// A command that must succeed · Başarması gereken komut
    fn al<T>(&mut self, ne: &str, sonuc: Sonuc<T>) -> Option<T> {
        match sonuc {
            Ok(t) => {
                self.bak(ne, true);
                Some(t)
            }
            Err(e) => {
                self.bak(&format!("{ne}: {e:?}"), false);
                None
            }
        }
    }
}

async fn olana_dek<F, Fut>(oldu: F) -> bool
where
    F: Fn() -> Fut,
    Fut: Future<Output = bool>,
{
    let bas = Instant::now();
    while bas.elapsed() < Duration::from_secs(15) {
        if oldu().await {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    false
}

fn kimlik(oda: &str) -> OwnedRoomId {
    RoomId::parse(oda).unwrap_or_else(|_| RoomId::parse("!yok:deneme.yerel").expect("sabit kimlik"))
}

fn yazi(v: &Value) -> String {
    v.as_str().unwrap_or_default().to_owned()
}

fn ozet(sayilar: &[u32]) -> String {
    match (sayilar.first(), sayilar.last()) {
        (Some(a), Some(b)) => format!("m{a}..m{b}, {} mesaj", sayilar.len()),
        _ => "boş".into(),
    }
}

/// The cable between the app and the server: pulled out, open connections drop and new ones are refused.
/// Uygulama ile sunucu arasındaki kablo: çekilince açık bağlantılar kopar, yenileri reddedilir.
struct Kablo {
    adres: SocketAddr,
    sunucu: String,
    takili: Option<JoinHandle<()>>,
}

impl Kablo {
    async fn yeni(sunucu: &str) -> Kablo {
        let sunucu = sunucu.trim_start_matches("http://").trim_end_matches('/').to_owned();
        let mut k = Kablo { adres: SocketAddr::from(([127, 0, 0, 1], 0)), sunucu, takili: None };
        k.tak().await;
        k
    }

    async fn tak(&mut self) {
        let dinleyici = TcpListener::bind(self.adres).await.expect("bağlantı noktası açılamadı");
        self.adres = dinleyici.local_addr().expect("adres");
        let sunucu = self.sunucu.clone();
        self.takili = Some(tokio::spawn(async move {
            let mut baglantilar = JoinSet::new();
            while let Ok((mut uygulama, _)) = dinleyici.accept().await {
                let sunucu = sunucu.clone();
                baglantilar.spawn(async move {
                    if let Ok(mut s) = TcpStream::connect(sunucu).await {
                        let _ = tokio::io::copy_bidirectional(&mut uygulama, &mut s).await;
                    }
                });
            }
        }));
    }

    async fn cek(&mut self) {
        if let Some(t) = self.takili.take() {
            t.abort();
            let _ = t.await;
        }
    }
}

/// What the interface shows: it follows the same two events by the same rules (`zaman.svelte.ts`).
/// Arayüzün gösterdiği: aynı iki olayı aynı kurallarla izler (`zaman.svelte.ts`).
#[derive(Default)]
struct Liste {
    odak: Option<String>,
    yeni_oda: Option<String>,
    basa: bool,
    sira: Vec<String>,
    ogeler: HashMap<String, Value>,
    kusurlar: Vec<String>,
}

impl Liste {
    fn metinler(&self) -> impl Iterator<Item = (&str, &str)> {
        self.sira.iter().filter_map(|id| {
            let o = self.ogeler.get(id)?;
            Some((o["metin"].as_str()?, o["durum"].as_str()?))
        })
    }

    fn sayilar(&self) -> Vec<u32> {
        self.metinler().filter_map(|(m, _)| m.strip_prefix('m')?.parse().ok()).collect()
    }

    fn isle(&mut self, v: &Value, tam: bool) {
        let odak = v["odak"].as_str().map(str::to_owned);
        if !tam && odak != self.odak {
            return;
        }
        let doluydu = !self.sira.is_empty();
        self.odak = odak;
        self.basa = v["basaUlasildi"] == true;
        self.yeni_oda = v["yeniOda"].as_str().map(str::to_owned);
        let gelen = v[if tam { "ogeler" } else { "degisen" }].as_array().cloned().unwrap_or_default();
        if tam {
            self.ogeler.clear();
            self.sira = gelen.iter().map(|o| yazi(&o["id"])).collect();
        } else {
            self.sira = v["sira"].as_array().map(|s| s.iter().map(yazi).collect()).unwrap_or_default();
        }
        for o in gelen {
            self.ogeler.insert(yazi(&o["id"]), o);
        }
        // Every single update must be right, not only the last one: the reader sees them all. The messages are numbered, so a hole, a
        // repetition or a wrong order shows at once.
        // Yalnızca sonuncusu değil her güncelleme doğru olmalı: okuyan hepsini görür. Mesajlar numaralı; boşluk, yineleme ya da yanlış sıra
        // hemen görünür.
        if doluydu && self.sira.is_empty() {
            self.kusurlar.push("liste bir an boşaldı".into());
        }
        if let Some(id) = self.sira.iter().find(|id| !self.ogeler.contains_key(*id)).cloned() {
            self.kusurlar.push(format!("{id} satırı hiç gelmedi"));
        }
        let sayilar = self.sayilar();
        if let Some(p) = sayilar.windows(2).find(|p| p[1] != p[0] + 1) {
            self.kusurlar.push(format!("m{} ardından m{}", p[0], p[1]));
        }
    }
}

#[derive(Clone, Default)]
struct Ekran(Arc<Mutex<HashMap<String, Liste>>>);

impl Ekran {
    fn dinle(&self, app: &AppHandle) {
        for tam in [true, false] {
            let odalar = self.0.clone();
            app.listen(if tam { zaman::OLAY_ZAMAN } else { zaman::OLAY_ZAMAN_FARK }, move |e| {
                let v: Value = serde_json::from_str(e.payload()).expect("olay JSON değil");
                odalar.lock().unwrap().entry(yazi(&v["odaId"])).or_default().isle(&v, tam);
            });
        }
    }

    fn oku<T>(&self, oda: &str, ne: impl Fn(&Liste) -> T) -> T {
        ne(self.0.lock().unwrap().entry(oda.to_owned()).or_default())
    }

    fn sayilar(&self, oda: &str) -> Vec<u32> {
        self.oku(oda, Liste::sayilar)
    }

    fn odak(&self, oda: &str) -> Option<String> {
        self.oku(oda, |l| l.odak.clone())
    }

    /// Waits until the row that `hangi` picks looks as it should · `hangi`nin seçtiği satır olması gerektiği gibi görünene dek bekler
    async fn satir(&self, oda: &str, hangi: impl Fn(&Value) -> bool, nasil: impl Fn(&Value) -> bool) -> bool {
        olana_dek(|| async { self.oku(oda, |l| l.sira.iter().filter_map(|id| l.ogeler.get(id)).any(|o| hangi(o) && nasil(o))) }).await
    }

    fn olay(&self, oda: &str, hangi: impl Fn(&Value) -> bool) -> String {
        self.oku(oda, |l| l.sira.iter().filter_map(|id| l.ogeler.get(id)).find(|o| hangi(o)).map(|o| yazi(&o["olayId"]))).unwrap_or_default()
    }

    fn sonuncu(&self, oda: &str, metin: &str) -> bool {
        self.oku(oda, |l| l.metinler().last().is_some_and(|(m, d)| m == metin && d == "gonderildi"))
    }
}

/// Another person, on the plain SDK · Başka bir kişi, düz SDK ile
struct Kisi {
    c: Client,
    _esitleme: SyncService,
}

impl Kisi {
    async fn gir(sunucu: &str, ad: &str) -> Kisi {
        let c = Client::builder()
            .homeserver_url(sunucu)
            .sliding_sync_version_builder(VersionBuilder::DiscoverUnstable)
            .build()
            .await
            .expect("istemci kurulamadı");
        c.matrix_auth().login_username(ad, SIFRE).send().await.expect("giriş yapılamadı");
        let esitleme = SyncService::builder(c.clone()).build().await.expect("eşitleme kurulamadı");
        esitleme.start().await;
        Kisi { c, _esitleme: esitleme }
    }

    fn id(&self) -> &UserId {
        self.c.user_id().expect("girişli")
    }

    async fn oda_kur(&self, ad: &str, kural: JoinRule, alan: bool) -> Room {
        let mut r = kur::Request::new();
        r.name = Some(ad.to_owned());
        r.preset = Some(kur::RoomPreset::PrivateChat);
        if alan {
            let mut icerik = kur::CreationContent::new();
            icerik.room_type = Some(RoomType::Space);
            r.creation_content = Some(Raw::new(&icerik).expect("JSON"));
        }
        r.initial_state = vec![InitialStateEvent::with_empty_state_key(RoomJoinRulesEventContent::new(kural)).to_raw_any()];
        self.c.create_room(r).await.expect("oda kurulamadı")
    }

    async fn durumu(&self, oda: &str, beklenen: RoomState) -> bool {
        let id = kimlik(oda);
        olana_dek(|| async { self.c.get_room(&id).is_some_and(|o| o.state() == beklenen) }).await
    }

    async fn katil(&self, oda: &str) -> bool {
        self.c.join_room_by_id(&kimlik(oda)).await.is_ok()
    }

    async fn okudu(&self, oda: &str, metin: &str) -> bool {
        let Some(oda) = self.c.get_room(&kimlik(oda)) else { return false };
        let Ok(sayfa) = oda.messages(MessagesOptions::backward()).await else { return false };
        // Parsed first: the server may send "ı" as "\u0131". · Önce çözülür: sunucu "ı"yı "\u0131" diye yollayabilir.
        sayfa.chunk.iter().filter_map(|o| serde_json::from_str::<Value>(o.raw().json().get()).ok()).any(|o| o["content"].to_string().contains(metin))
    }
}

/// What the server says about a member, not what this client remembers · Sunucunun bir üye için dediği, bu istemcinin hatırladığı değil
async fn uyelik(oda: &Room, kim: &UserId, beklenen: MembershipState) -> bool {
    oda.mark_members_missing();
    oda.get_member(kim).await.ok().flatten().is_some_and(|u| *u.membership() == beklenen)
}

async fn yolla(oda: &Room, n: u32) -> String {
    let y = oda.send(RoomMessageEventContent::text_plain(format!("m{n}"))).await.expect("mesaj gitmedi");
    y.response.event_id.to_string()
}

async fn listede(app: &AppHandle, oda: &str, uyar: impl Fn(&OdaOzeti) -> bool) -> bool {
    komutlar::odalari_al(durum(app)).await.is_ok_and(|l| l.iter().any(|o| o.id == oda && uyar(o)))
}

/// What the server itself holds for this room, not the app's copy of it. "yok" = no rule, the account's default applies.
/// Bu oda için uygulamanın kopyası değil, sunucunun kendisindeki. "yok" = kural yok, hesabın varsayılanı geçerli.
async fn sunucudaki_mod(app: &AppHandle, oda: &str) -> &'static str {
    let Ok(client) = durum(app).client().await else { return "istemci yok" };
    let Ok(kurallar) = client.send(get_pushrules_all::v3::Request::new()).await else { return "yanıt yok" };
    if kurallar.global.override_.iter().any(|k| k.rule_id == oda) {
        return "sessiz";
    }
    match kurallar.global.room.iter().find(|k| k.rule_id.as_str() == oda) {
        Some(k) if k.actions.iter().any(|a| matches!(a, Action::Notify)) => "tum",
        Some(_) => "bahsetme",
        None => "yok",
    }
}

async fn davet_var(app: &AppHandle, oda: &str) -> bool {
    istekler::istekleri_al(durum(app)).await.is_ok_and(|i| i.gelen.iter().any(|g| g.oda.id == oda))
}

async fn kapida(app: &AppHandle, oda: &str, kim: &UserId) -> bool {
    istekler::istekleri_al(durum(app))
        .await
        .is_ok_and(|i| i.odalar.iter().any(|o| o.oda.id == oda && o.kisiler.iter().any(|k| k.id == kim.as_str())))
}

/// The child as the space shows it: (joined, suggested, how to enter) · Alanın gösterdiği hâliyle çocuk: (içinde miyim, önerilen mi, nasıl girilir)
async fn cocuk(app: &AppHandle, alan: &str, oda: &str) -> Option<(bool, bool, &'static str)> {
    let icerik = alanlar::alan_icerigi(durum(app), alan.to_owned()).await.ok()?;
    icerik.cocuklar.iter().find(|c| c.id == oda).map(|c| (c.katildi, c.onerilen, c.katilim))
}

struct Odalar {
    gizli: String,
    kediler: String,
    kapi: String,
    alan: String,
    alan_odasi: String,
}

// ---- The steps · Adımlar ----

async fn oda_kurma(app: &AppHandle, d: &mut Defter) -> Odalar {
    let yeni = |ad: &str, katilim: &str| YeniOda { ad: ad.into(), katilim: katilim.into(), ..Default::default() };
    let kurulan = olusturma::oda_olustur(durum(app), YeniOda { sifreli: true, konu: Some("deneme".into()), ..yeni("Gizli oda", "davet") }).await;
    let gizli = d.al("özel oda kuruldu", kurulan).unwrap_or_default();
    d.bak("boş adrese boş deniyor", matches!(olusturma::adres_uygun(durum(app), "kediler".into()).await, Ok(true)));
    let kurulan = olusturma::oda_olustur(durum(app), YeniOda { adres: Some("kediler".into()), dizinde: true, ..yeni("Kediler", "acik") }).await;
    let kediler = d.al("herkese açık oda kuruldu", kurulan).unwrap_or_default();
    d.bak("dolu adrese dolu deniyor", matches!(olusturma::adres_uygun(durum(app), "kediler".into()).await, Ok(false)));
    let ikinci = olusturma::oda_olustur(durum(app), YeniOda { adres: Some("#kediler".into()), ..yeni("İkinci", "acik") }).await;
    d.bak("dolu adresle oda kurulmuyor", matches!(ikinci, Err(Hata::AdresDolu(_))));
    let kapi = d.al("kapısı çalınan oda kuruldu", olusturma::oda_olustur(durum(app), yeni("Kapı", "istek")).await).unwrap_or_default();
    let kurulan = olusturma::oda_olustur(durum(app), YeniOda { alan: true, adres: Some("alan".into()), ..yeni("Alan", "acik") }).await;
    let alan = d.al("alan kuruldu", kurulan).unwrap_or_default();
    let y = alan_yonetimi::alan_yetkim(durum(app), alan.clone()).await;
    d.bak("kurucusu yeni alanı hemen yönetebiliyor", y.is_ok_and(|y| y.cocuk_yonetebilir && y.ayar_degistirebilir && y.davet_edebilir));
    let kurulan = olusturma::oda_olustur(durum(app), YeniOda { ust_alan: Some(alan.clone()), istek_de: true, ..yeni("Alan odası", "alan") }).await;
    let alan_odasi = d.al("alanın içinde oda kuruldu", kurulan).unwrap_or_default();

    let a = alan_yonetimi::oda_ayarlari(durum(app), gizli.clone()).await;
    d.bak(
        "özel oda istendiği gibi: davetle, şifreli, konulu, aramalar herkese açık",
        a.is_ok_and(|a| a.katilim == "davet" && a.sifreli && a.konu == "deneme" && a.aramalar && !a.dizinde && a.guc_degistirebilir),
    );
    let a = alan_yonetimi::oda_ayarlari(durum(app), kediler.clone()).await;
    d.bak(
        "açık oda istendiği gibi: adresli, dizinde, şifresiz",
        a.is_ok_and(|a| a.katilim == "acik" && a.dizinde && !a.sifreli && a.adres.as_deref() == Some("#kediler:deneme.yerel")),
    );
    let a = alan_yonetimi::oda_ayarlari(durum(app), alan_odasi.clone()).await;
    d.bak(
        "alan odası istendiği gibi: üyelere açık, öbürleri isteyebilir",
        a.is_ok_and(|a| a.katilim == "alan" && a.istek_de && a.katilim_alani.as_deref() == Some(alan.as_str())),
    );
    d.bak("kurulan oda adıyla listede", olana_dek(|| listede(app, &gizli, |o| o.ad == "Gizli oda" && o.sifreli && !o.dm)).await);
    d.bak("alan listede alan olarak", olana_dek(|| listede(app, &alan, |o| o.alan)).await);
    Odalar { gizli, kediler, kapi, alan, alan_odasi }
}

async fn davetler(app: &AppHandle, d: &mut Defter, o: &Odalar, ben: &UserId, ayse: &Kisi) {
    let oda = ayse.oda_kur("Ayşe'nin odası", JoinRule::Invite, false).await;
    let id = oda.room_id().to_string();
    d.bak("Ayşe davet etti", oda.invite_user_by_id(ben).await.is_ok());
    d.bak("davet göründü", olana_dek(|| davet_var(app, &id)).await);
    let i = istekler::istekleri_al(durum(app)).await;
    d.bak(
        "davette oda adı ve davet eden var, özel sohbet sanılmıyor",
        i.is_ok_and(|i| {
            i.gelen.iter().any(|g| g.oda.id == id && g.oda.ad == "Ayşe'nin odası" && !g.oda.dm && g.davet_eden.as_ref().is_some_and(|k| k.id == ayse.id().as_str()))
        }),
    );
    d.bak("oda listesinde davet olarak", olana_dek(|| listede(app, &id, |o| o.davet)).await);
    d.al("davet kabul edildi", istekler::davet_kabul(durum(app), id.clone()).await);
    d.bak("kabul edilen davet odaya dönüştü", olana_dek(|| listede(app, &id, |o| !o.davet && o.ad == "Ayşe'nin odası")).await);
    d.bak("davet isteklerden kalktı", !davet_var(app, &id).await);

    let oda = ayse.oda_kur("Vazgeçilen", JoinRule::Invite, false).await;
    let id = oda.room_id().to_string();
    let _ = oda.invite_user_by_id(ben).await;
    d.bak("ikinci davet göründü", olana_dek(|| davet_var(app, &id)).await);
    d.bak("Ayşe daveti geri çekti", oda.kick_user(ben, None).await.is_ok());
    d.bak("geri çekilen davet kayboldu", olana_dek(|| async { !davet_var(app, &id).await }).await);
    d.bak("geri çekilmiş davet için doğru söz", matches!(istekler::davet_kabul(durum(app), id.clone()).await, Err(Hata::DavetBitti)));

    let oda = ayse.oda_kur("Reddedilen", JoinRule::Invite, false).await;
    let id = oda.room_id().to_string();
    let _ = oda.invite_user_by_id(ben).await;
    d.bak("üçüncü davet göründü", olana_dek(|| davet_var(app, &id)).await);
    d.al("davet reddedildi", istekler::davet_reddet(durum(app), id.clone()).await);
    d.bak("reddedilen davet kayboldu", olana_dek(|| async { !davet_var(app, &id).await && !listede(app, &id, |_| true).await }).await);
    d.bak("sunucu reddi biliyor", olana_dek(|| uyelik(&oda, ben, MembershipState::Leave)).await);

    d.al("Ayşe'yi davet ettim", uyeler::uye_davet_et(durum(app), o.gizli.clone(), ayse.id().to_string()).await);
    d.bak("Ayşe daveti aldı", ayse.durumu(&o.gizli, RoomState::Invited).await);
    d.bak("Ayşe katıldı", ayse.katil(&o.gizli).await);
    let uye = || async {
        uyeler::uyeleri_listele(durum(app), o.gizli.clone())
            .await
            .is_ok_and(|l| l.iter().any(|u| u.kullanici_id == ayse.id().as_str() && u.uyelik == "join"))
    };
    d.bak("üye listesinde katılmış görünüyor", olana_dek(uye).await);
}

async fn kapi_calma(app: &AppHandle, d: &mut Defter, o: &Odalar, ben: &UserId, ayse: &Kisi, mehmet: &Kisi) {
    d.bak("Ayşe kapıyı çaldı", ayse.c.knock(kimlik(&o.kapi).into(), Some("merhaba".into()), Vec::new()).await.is_ok());
    d.bak("kapıdaki göründü", olana_dek(|| kapida(app, &o.kapi, ayse.id())).await);
    d.al("Ayşe içeri alındı", istekler::katilma_yanitla(durum(app), o.kapi.clone(), ayse.id().to_string(), true).await);
    d.bak("yanıtlanan istek kalktı", !kapida(app, &o.kapi, ayse.id()).await);
    d.bak("Ayşe'ye davet gitti", ayse.durumu(&o.kapi, RoomState::Invited).await);
    d.bak("Ayşe girdi", ayse.katil(&o.kapi).await);

    let _ = mehmet.c.knock(kimlik(&o.kapi).into(), None, Vec::new()).await;
    d.bak("Mehmet kapıda", olana_dek(|| kapida(app, &o.kapi, mehmet.id())).await);
    d.al("Mehmet geri çevrildi", istekler::katilma_yanitla(durum(app), o.kapi.clone(), mehmet.id().to_string(), false).await);
    d.bak("Mehmet dışarıda", mehmet.durumu(&o.kapi, RoomState::Left).await);
    d.bak("geri çevrilen istek kalktı", !kapida(app, &o.kapi, mehmet.id()).await);

    let oda = ayse.oda_kur("Ayşe'nin kapısı", JoinRule::Knock, false).await;
    let id = oda.room_id().to_string();
    let oniz = alanlar::baglanti_onizle(durum(app), id.clone(), vec![SUNUCU_ADI.into()]).await;
    d.bak("önizleme: katılmak için istemek gerekiyor", oniz.is_ok_and(|b| b.katilim == "kapi" && !b.uye && b.ad.as_deref() == Some("Ayşe'nin kapısı")));
    let sebep = Some("ben geldim".to_owned());
    d.al("katılma isteğim gitti", istekler::katilma_istegi(durum(app), id.clone(), vec![SUNUCU_ADI.into()], sebep).await);
    let giden = || async { istekler::istekleri_al(durum(app)).await.is_ok_and(|i| i.giden.iter().any(|g| g.id == id)) };
    d.bak("isteğim gidenlerde", olana_dek(giden).await);
    d.bak("sunucu isteğimi biliyor", olana_dek(|| uyelik(&oda, ben, MembershipState::Knock)).await);
    d.bak("Ayşe beni içeri aldı", oda.invite_user_by_id(ben).await.is_ok());
    d.bak("isteğim davete dönüştü", olana_dek(|| davet_var(app, &id)).await);
    d.al("davetle girdim", istekler::davet_kabul(durum(app), id.clone()).await);
}

async fn alan_isleri(app: &AppHandle, d: &mut Defter, o: &Odalar, ayse: &Kisi, mehmet: &Kisi) {
    let alanlarda = |id: String| async move { alanlar::alanlari_al(durum(app)).await.is_ok_and(|l| l.iter().any(|a| a.id == id)) };
    d.bak("alan, alanlarda", olana_dek(|| alanlarda(o.alan.clone())).await);
    d.bak("oda alanın içinde", olana_dek(|| async { cocuk(app, &o.alan, &o.alan_odasi).await.is_some_and(|c| c.0) }).await);
    d.bak("Mehmet alanın dışındayken odaya giremiyor", !mehmet.katil(&o.alan_odasi).await);
    d.bak("ama kapısını çalabiliyor", mehmet.c.knock(kimlik(&o.alan_odasi).into(), None, Vec::new()).await.is_ok());
    d.bak("Ayşe alana girdi", ayse.katil(&o.alan).await);
    d.bak("alan üyesi odaya doğrudan giriyor", ayse.katil(&o.alan_odasi).await);

    let eklenebilir = alan_yonetimi::eklenebilir_odalar(durum(app), o.alan.clone()).await;
    d.bak(
        "eklenebilir odalarda Kediler var, zaten içindeki yok",
        eklenebilir.is_ok_and(|l| l.iter().any(|e| e.id == o.kediler && e.yetkili && !e.kapali) && !l.iter().any(|e| e.id == o.alan_odasi)),
    );
    d.al("oda alana eklendi", alan_yonetimi::alana_oda_ekle(durum(app), o.alan.clone(), vec![o.kediler.clone()], false).await);
    d.bak("eklenen oda alanda", olana_dek(|| async { cocuk(app, &o.alan, &o.kediler).await.is_some() }).await);
    d.al("öne çıkarıldı", alan_yonetimi::alan_one_cikar(durum(app), o.alan.clone(), o.kediler.clone(), true).await);
    d.bak("önerilen olarak görünüyor", olana_dek(|| async { cocuk(app, &o.alan, &o.kediler).await.is_some_and(|c| c.1) }).await);
    d.al("alandan çıkarıldı", alan_yonetimi::alandan_cikar(durum(app), o.alan.clone(), o.kediler.clone()).await);
    d.bak("çıkan oda alanda yok", olana_dek(|| async { cocuk(app, &o.alan, &o.kediler).await.is_none() }).await);
    let uc = vec![o.kediler.clone(), o.gizli.clone(), o.kapi.clone()];
    d.bak("üç oda birden, üyelere açılarak eklendi", matches!(alan_yonetimi::alana_oda_ekle(durum(app), o.alan.clone(), uc.clone(), true).await, Ok(3)));
    let ucu_de = || async {
        for id in &uc {
            if cocuk(app, &o.alan, id).await.is_none() {
                return false;
            }
        }
        true
    };
    d.bak("üçü de alanda", olana_dek(ucu_de).await);
    let kural = |id: String| async move { alan_yonetimi::oda_ayarlari(durum(app), id).await.map(|a| (a.katilim, a.istek_de)).unwrap_or_default() };
    let kurallar = [kural(o.gizli.clone()).await, kural(o.kapi.clone()).await, kural(o.kediler.clone()).await];
    d.bak(
        &format!("kapalı olan üyelere açıldı, kapısı çalınan ikisini de kabul ediyor, açık olan açık kaldı: {kurallar:?}"),
        kurallar.iter().map(|(k, istek)| (k.as_str(), *istek)).collect::<Vec<_>>() == [("alan", false), ("alan", true), ("acik", false)],
    );

    let alan = ayse.oda_kur("Ayşe'nin alanı", JoinRule::Public, true).await;
    let ici = ayse.oda_kur("Bahçe", JoinRule::Public, false).await;
    let via = vec![ServerName::parse(SUNUCU_ADI).expect("sunucu adı")];
    d.bak("Ayşe odasını alanına koydu", alan.send_state_event_for_key(ici.room_id(), SpaceChildEventContent::new(via)).await.is_ok());
    let (alan, ici) = (alan.room_id().to_string(), ici.room_id().to_string());
    d.al("Ayşe'nin alanına katıldım", alanlar::alana_katil(durum(app), alan.clone(), vec![SUNUCU_ADI.into()]).await);
    d.bak("yeni alan, alanlarda", olana_dek(|| alanlarda(alan.clone())).await);
    d.bak("içindeki odaya katılabilirim", olana_dek(|| async { cocuk(app, &alan, &ici).await == Some((false, false, "acik")) }).await);
    d.al("alandan odaya katıldım", alanlar::alana_katil(durum(app), ici.clone(), vec![SUNUCU_ADI.into()]).await);
    d.bak("katıldığım oda adıyla listede", olana_dek(|| listede(app, &ici, |o| o.ad == "Bahçe" && !o.davet)).await);
}

async fn kesif_ve_baglanti(app: &AppHandle, d: &mut Defter, o: &Odalar) {
    let bulunan = kesif::odalari_kesfet(durum(app), String::new(), "Kediler".into(), String::new(), None).await;
    d.bak("dizinde bulundu, üyesi olduğum biliniyor", bulunan.is_ok_and(|s| s.odalar.iter().any(|b| b.oda_id == o.kediler && b.uye)));
    let kisi = || async { kesif::kullanici_ara(durum(app), "ayse".into()).await.is_ok_and(|l| l.iter().any(|k| k.kullanici_id.starts_with("@ayse:"))) };
    d.bak("kişi aramasında Ayşe var", olana_dek(kisi).await);
    let baglanti = alanlar::oda_baglantisi(durum(app), o.kediler.clone()).await;
    d.bak(&format!("adresli odanın bağlantısı: {baglanti:?}"), baglanti.as_ref().is_ok_and(|b| b.starts_with("https://matrix.to/#/%23kediler")));
    let baglanti = alanlar::oda_baglantisi(durum(app), o.gizli.clone()).await;
    d.bak(&format!("adressiz odanın bağlantısı: {baglanti:?}"), baglanti.as_ref().is_ok_and(|b| b.contains("via=deneme.yerel")));
    let oniz = alanlar::baglanti_onizle(durum(app), "#kediler:deneme.yerel".into(), Vec::new()).await;
    d.bak("adresten önizleme", oniz.is_ok_and(|b| b.oda_id == o.kediler && b.uye));
    let oniz = alanlar::baglanti_onizle(durum(app), "#hic-yok:deneme.yerel".into(), Vec::new()).await;
    d.bak("olmayan adrese 'bulunamadı' deniyor", matches!(oniz, Err(Hata::OdaBulunamadi)));
}

async fn ayarlar(app: &AppHandle, d: &mut Defter, o: &Odalar, mehmet: &Kisi) {
    let istek = AyarDegisikligi {
        ad: Some("Hayvanlar".into()),
        konu: Some("kediler ve köpekler".into()),
        adres: Some("hayvanlar".into()),
        gecmis: Some("davet".into()),
        duyuru: Some(true),
        ..Default::default()
    };
    d.al("ayarlar yazıldı", alan_yonetimi::oda_ayarlarini_yaz(durum(app), o.kediler.clone(), istek).await);
    let a = alan_yonetimi::oda_ayarlari(durum(app), o.kediler.clone()).await;
    d.bak(
        "yazılan ayarlar hemen okunuyor",
        a.is_ok_and(|a| {
            a.ad == "Hayvanlar" && a.konu == "kediler ve köpekler" && a.adres.as_deref() == Some("#hayvanlar:deneme.yerel") && a.gecmis == "davet" && a.duyuru
        }),
    );
    d.bak("eski adres serbest", matches!(olusturma::adres_uygun(durum(app), "kediler".into()).await, Ok(true)));
    d.bak("Mehmet açık odaya girdi", mehmet.katil(&o.kediler).await);
    let Some(oda) = mehmet.c.get_room(&kimlik(&o.kediler)) else { return d.bak("Mehmet'in odası yok", false) };
    d.bak("duyuru odasında üye yazamıyor", oda.send(RoomMessageEventContent::text_plain("olmaz")).await.is_err());
    let istek = AyarDegisikligi { duyuru: Some(false), ..Default::default() };
    d.al("duyuru kapatıldı", alan_yonetimi::oda_ayarlarini_yaz(durum(app), o.kediler.clone(), istek).await);
    d.bak("artık yazabiliyor", oda.send(RoomMessageEventContent::text_plain("oldu")).await.is_ok());
}

/// Every setting of the room screen, one at a time: written, then read back the way the screen reads it.
/// Oda ekranındaki her ayar, tek tek: yazılır, sonra ekranın okuduğu yoldan geri okunur.
async fn her_ayar(app: &AppHandle, d: &mut Defter, o: &Odalar) {
    let yeni = YeniOda { ad: "Ayar odası".into(), katilim: "davet".into(), ..Default::default() };
    let Some(oda) = d.al("ayar odası kuruldu", olusturma::oda_olustur(durum(app), yeni).await) else { return };
    let katilim = |k: &str| AyarDegisikligi { katilim: Some(k.into()), ..Default::default() };
    let gecmis = |g: &str| AyarDegisikligi { gecmis: Some(g.into()), ..Default::default() };
    let alana = |istek_de: bool| AyarDegisikligi { katilim_alani: Some(o.alan.clone()), istek_de, ..katilim("alan") };
    type Oku = fn(&alan_yonetimi::OdaAyarlari) -> bool;
    let adimlar: [(&str, AyarDegisikligi, Oku); 15] = [
        ("isteyen katılabilir", katilim("istek"), |a| a.katilim == "istek"),
        ("alan üyeleri katılabilir", alana(false), |a| a.katilim == "alan" && a.katilim_alani.is_some() && !a.istek_de),
        ("alan dışındakiler isteyebilir", alana(true), |a| a.katilim == "alan" && a.istek_de),
        ("herkese açık", katilim("acik"), |a| a.katilim == "acik"),
        ("Keşfet'te listeli", AyarDegisikligi { dizinde: Some(true), ..Default::default() }, |a| a.dizinde),
        ("Keşfet'ten çıktı", AyarDegisikligi { dizinde: Some(false), ..Default::default() }, |a| !a.dizinde),
        ("geçmişi herkes görür", gecmis("herkes"), |a| a.gecmis == "herkes"),
        ("geçmişi katılanlar görür", gecmis("katilim"), |a| a.gecmis == "katilim"),
        ("geçmişi üyeler görür", gecmis("uyeler"), |a| a.gecmis == "uyeler"),
        ("aramaya yalnız yetkililer", AyarDegisikligi { aramalar: Some(false), ..Default::default() }, |a| !a.aramalar),
        ("aramaya herkes", AyarDegisikligi { aramalar: Some(true), ..Default::default() }, |a| a.aramalar),
        ("yalnız yetkililer davet eder", AyarDegisikligi { uye_davet: Some(false), ..Default::default() }, |a| !a.uye_davet),
        ("üyeler davet eder", AyarDegisikligi { uye_davet: Some(true), ..Default::default() }, |a| a.uye_davet),
        // What the Save button sends when several were changed · Birkaçı birden değişince Kaydet'in yolladığı
        (
            "hepsi tek kayıtta",
            AyarDegisikligi { gecmis: Some("davet".into()), duyuru: Some(true), aramalar: Some(false), uye_davet: Some(false), ..katilim("davet") },
            |a| a.katilim == "davet" && a.gecmis == "davet" && a.duyuru && !a.aramalar && !a.uye_davet,
        ),
        ("şifreleme açıldı", AyarDegisikligi { sifrele: true, ..Default::default() }, |a| a.sifreli),
    ];
    for (ne, istek, tamam) in adimlar {
        if d.al(&format!("ayar yazıldı: {ne}"), alan_yonetimi::oda_ayarlarini_yaz(durum(app), oda.clone(), istek).await).is_some() {
            let a = alan_yonetimi::oda_ayarlari(durum(app), oda.clone()).await;
            d.bak(&format!("geri okundu: {ne}"), a.is_ok_and(|a| tamam(&a)));
        }
    }
    d.al("ayar odasından ayrıldım", uyeler::oda_ayril(durum(app), oda).await);
}

async fn uye_isleri(app: &AppHandle, d: &mut Defter, o: &Odalar, mehmet: &Kisi) {
    let kim = mehmet.id().to_string();
    let oda = o.kediler.clone();
    d.al("Mehmet moderatör yapıldı", uyeler::guc_ayarla(durum(app), oda.clone(), kim.clone(), 50).await);
    let l = uyeler::uyeleri_listele(durum(app), oda.clone()).await;
    d.bak("yetkisi hemen görünüyor", l.is_ok_and(|l| l.iter().any(|u| u.kullanici_id == kim && u.guc == 50)));
    d.al("Mehmet çıkarıldı", uyeler::uye_cikar(durum(app), oda.clone(), kim.clone(), Some("deneme".into())).await);
    d.bak("Mehmet dışarıda", mehmet.durumu(&oda, RoomState::Left).await);
    d.bak("çıkarılan geri gelebiliyor", mehmet.katil(&oda).await);
    if let Some(oda) = mehmet.c.get_room(&kimlik(&oda)) {
        for _ in 0..3 {
            let _ = oda.send(RoomMessageEventContent::text_plain("silinecek")).await;
        }
    }
    d.al("Mehmet yasaklandı", uyeler::uye_yasakla(durum(app), oda.clone(), kim.clone(), None).await);
    let silinen = uyeler::mesajlarini_sil(durum(app), oda.clone(), kim.clone()).await;
    d.bak(&format!("yazdığı dört mesaj silindi, katılması sayılmadı: {silinen:?}"), matches!(silinen, Ok(4)));
    d.bak("yasaklı giremiyor", !mehmet.katil(&oda).await);
    d.al("yasak kaldırıldı", uyeler::yasak_kaldir(durum(app), oda.clone(), kim).await);
    d.bak("yasağı kalkan girebiliyor", mehmet.katil(&oda).await);

    let b = uyeler::ayrilma_bilgisi(durum(app), o.kapi.clone()).await;
    d.bak("ayrılırken tek yönetici uyarısı", b.is_ok_and(|b| b.tek_yonetici && !b.son_kisi));
    d.al("odadan ayrıldım", uyeler::oda_ayril(durum(app), o.kapi.clone()).await);
    d.bak("ayrılınan oda listede yok", olana_dek(|| async { !listede(app, &o.kapi, |_| true).await }).await);
}

async fn yaz(app: &AppHandle, oda: &str, metin: &str) -> Sonuc<()> {
    let istek = MesajGonderIstegi { oda_id: oda.into(), metin: metin.into(), html: None, yanit_olay_id: None, bahsedilenler: Vec::new(), oda_bahset: false };
    komutlar::mesaj_gonder(durum(app), istek).await
}

async fn ozel_sohbet(app: &AppHandle, ekran: &Ekran, d: &mut Defter, ayse: &Kisi) {
    let Some(dm) = d.al("özel sohbet açıldı", uyeler::dm_ac(durum(app), ayse.id().to_string()).await) else { return };
    d.bak("Ayşe'ye davet gitti", ayse.durumu(&dm, RoomState::Invited).await);
    d.bak("Ayşe katıldı", ayse.katil(&dm).await);
    d.bak("ikinci kez aynı sohbet açılıyor", matches!(uyeler::dm_ac(durum(app), ayse.id().to_string()).await, Ok(o) if o == dm));
    let p = kesif::kullanici_profili(durum(app), ayse.id().to_string()).await;
    d.bak("profil var olan sohbeti biliyor", p.is_ok_and(|p| p.dm_oda.as_deref() == Some(dm.as_str())));
    let b = komutlar::odayi_ac(app.clone(), durum(app), dm.clone(), acilis()).await;
    d.bak("kişiyle, şifreli açıldı", b.is_ok_and(|b| b.dm && b.sifreli && b.karsi_kullanici.as_deref() == Some(ayse.id().as_str())));
    d.al("şifreli mesaj yolladım", yaz(app, &dm, "selam ayse").await);
    d.bak("gönderildi görünüyor", olana_dek(|| async { ekran.sonuncu(&dm, "selam ayse") }).await);
    d.bak("Ayşe şifresini çözdü", olana_dek(|| ayse.okudu(&dm, "selam ayse")).await);
    let Some(oda) = ayse.c.get_room(&kimlik(&dm)) else { return d.bak("Ayşe'nin odası yok", false) };
    d.bak("Ayşe yanıtladı", oda.send(RoomMessageEventContent::text_plain("selam rakun")).await.is_ok());
    d.bak("yanıtı çözülmüş göründü", olana_dek(|| async { ekran.sonuncu(&dm, "selam rakun") }).await);
}

async fn mesaj_isleri(app: &AppHandle, ekran: &Ekran, d: &mut Defter, o: &Odalar, ayse: &Kisi, mehmet: &Kisi) {
    let oda = o.gizli.clone();
    d.al("şifreli oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), oda.clone(), acilis()).await);
    d.al("yazdım", yaz(app, &oda, "ilk").await);
    d.bak("gitti", olana_dek(|| async { ekran.sonuncu(&oda, "ilk") }).await);
    let ilk = ekran.olay(&oda, |o| o["metin"] == "ilk");
    let bu = |o: &Value| o["olayId"] == ilk.as_str();

    let istek = MesajGonderIstegi {
        oda_id: oda.clone(),
        metin: "yanıtım".into(),
        html: None,
        yanit_olay_id: Some(ilk.clone()),
        bahsedilenler: Vec::new(),
        oda_bahset: false,
    };
    d.al("yanıtladım", komutlar::mesaj_gonder(durum(app), istek).await);
    let alinti = |o: &Value| o["yanit"]["olayId"] == ilk.as_str() && o["yanit"]["metin"] == "ilk";
    d.bak("yanıt neyi yanıtladığını gösteriyor", ekran.satir(&oda, |o| o["metin"] == "yanıtım", alinti).await);
    d.bak("Ayşe yanıtı okudu", olana_dek(|| ayse.okudu(&oda, "yanıtım")).await);

    d.al("düzelttim", eylemler::mesaj_duzenle(durum(app), oda.clone(), ilk.clone(), "düzeltilmiş".into(), None, None, None).await);
    d.bak("düzeltme göründü", ekran.satir(&oda, bu, |o| o["metin"] == "düzeltilmiş" && o["duzenlendi"] == true).await);

    let tepki = |sayi: u64, benim: bool| move |o: &Value| o["tepkiler"][0]["sayi"] == sayi && o["tepkiler"][0]["benim"] == benim;
    d.bak("tepki verdim", matches!(eylemler::tepki_degistir(durum(app), oda.clone(), ilk.clone(), "👍".into()).await, Ok(true)));
    d.bak("tepkim göründü", ekran.satir(&oda, bu, tepki(1, true)).await);
    if let (Some(a), Ok(id)) = (ayse.c.get_room(&kimlik(&oda)), EventId::parse(&ilk)) {
        d.bak("Ayşe de verdi", a.send(ReactionEventContent::new(Annotation::new(id, "👍".into()))).await.is_ok());
    }
    d.bak("ikisi birlikte sayılıyor", ekran.satir(&oda, bu, tepki(2, true)).await);
    d.bak("tepkimi aldım", matches!(eylemler::tepki_degistir(durum(app), oda.clone(), ilk.clone(), "👍".into()).await, Ok(false)));
    d.bak("Ayşe'ninki kaldı", ekran.satir(&oda, bu, tepki(1, false)).await);

    let anket = AnketIstegi { oda_id: oda.clone(), soru: "Nerede?".into(), secenekler: vec!["park".into(), "ev".into()], acik: true, coklu: false };
    d.al("anket açtım", eylemler::anket_olustur(durum(app), anket).await);
    d.bak("anket göründü", ekran.satir(&oda, |o| o["anket"]["soru"] == "Nerede?", |o| o["durum"] == "gonderildi" && !o["olayId"].is_null()).await);
    let anket = ekran.olay(&oda, |o| o["anket"]["soru"] == "Nerede?");
    let ev = ekran.oku(&oda, |l| l.ogeler.values().find(|o| o["olayId"] == anket.as_str()).map(|o| yazi(&o["anket"]["secenekler"][1]["id"])).unwrap_or_default());
    d.al("oy verdim", eylemler::anket_oy_ver(durum(app), oda.clone(), anket.clone(), vec![ev]).await);
    d.bak("oyum sayıldı", ekran.satir(&oda, |o| o["olayId"] == anket.as_str(), |o| o["anket"]["toplamOy"] == 1 && o["anket"]["secenekler"][1]["benim"] == true).await);

    d.bak("Ayşe yanıtı ve anketi görüyor", olana_dek(|| ayse.okudu(&oda, "Nerede?")).await);

    let dosya = komutlar::medya_parca_yaz(app.clone(), None, "png".into(), RESIM.into()).await;
    let istek = MedyaGonderIstegi {
        oda_id: oda.clone(),
        tur: "resim".into(),
        kimlik: d.al("resim hazırlandı", dosya).unwrap_or_default(),
        dosya_adi: "nokta.png".into(),
        mime: "image/png".into(),
        genislik: Some(1),
        yukseklik: Some(1),
        sure_ms: None,
        kucuk_kimlik: None,
        kucuk_mime: None,
        kucuk_genislik: None,
        kucuk_yukseklik: None,
        aciklama: Some("bir nokta".into()),
        html: None,
        bahsedilenler: vec![],
        oda_bahset: false,
        yanit_olay_id: Some(ilk.clone()),
    };
    d.al("resim yolladım", komutlar::medya_gonder(app.clone(), durum(app), istek).await);
    d.bak("resim açıklamasıyla gitti", ekran.satir(&oda, |o| o["tur"] == "resim", |o| o["durum"] == "gonderildi" && o["metin"] == "bir nokta").await);
    d.bak("resim ilk mesaja yanıt olarak gitti", ekran.satir(&oda, |o| o["tur"] == "resim", |o| o["yanit"]["olayId"] == ilk.as_str()).await);
    d.bak("resim açılıyor", resim_aciliyor(app, ekran, &oda).await);
    #[cfg(target_os = "linux")]
    d.bak("oynatıcıların adresi yalnızca gizliyi bilene açık", oynatici_adresi(app, ekran, &oda).await);
    d.bak("Ayşe resmi görüyor", olana_dek(|| ayse.okudu(&oda, "nokta.png")).await);

    let yanit = ekran.olay(&oda, |o| o["metin"] == "yanıtım");
    d.al("yanıtı açık odaya ilettim", eylemler::mesaj_ilet(durum(app), oda.clone(), yanit, o.kediler.clone()).await);
    d.bak("Mehmet iletileni okudu", olana_dek(|| mehmet.okudu(&o.kediler, "yanıtım")).await);
    d.al("ilk mesajı sildim", eylemler::mesaj_sil(durum(app), oda.clone(), ilk.clone()).await);
    d.bak("silindiği görünüyor", ekran.satir(&oda, bu, |o| o["tur"] == "silindi").await);

    let sustur = bildirim_modu::oda_bildirim_modu_yaz(app.clone(), durum(app), oda.clone(), "sessiz".into(), None).await;
    d.al("oda susturuldu", sustur.map(|_| ()));
    d.bak("listede sessiz", olana_dek(|| listede(app, &oda, |o| o.sessiz)).await);
    d.al("sesi açıldı", bildirim_modu::oda_sesini_ac(app.clone(), durum(app), oda.clone()).await);
    d.bak("listede sesli", olana_dek(|| listede(app, &oda, |o| !o.sessiz)).await);
    // A finger is faster than the server's echo: no change may get lost behind the one before it. Asking the server gives the echo time to
    // come back, so it is asked only after the steps that have a second value: the mode that must be there.
    // Parmak, sunucunun yankısından hızlıdır: hiçbir değişiklik kendinden öncekinin arkasında kaybolmamalı. Sunucuya sormak yankıya dönecek
    // zaman verir; bu yüzden yalnızca ikinci değeri olan adımlardan sonra sorulur: orada olması gereken mod.
    let adimlar = [
        ("sessiz", None),
        ("ac", Some("yok")),
        ("sessiz", None),
        ("ac", None),
        ("sessiz", Some("sessiz")),
        ("tum", None),
        ("sessiz", Some("sessiz")),
        ("tum", None),
        ("sessiz", None),
        ("tum", Some("tum")),
        ("sessiz", None),
        // Back to what it was before the mute, not to the default · Varsayılana değil, susturulmadan önceki hâline
        ("ac", Some("tum")),
        ("bahsetme", None),
        ("sessiz", None),
        ("ac", None),
        ("sessiz", None),
        ("ac", Some("bahsetme")),
        ("tum", Some("tum")),
    ];
    let mut yanlislar = Vec::new();
    for (i, (kip, beklenen)) in adimlar.into_iter().enumerate() {
        let sonuc = match kip {
            "ac" => bildirim_modu::oda_sesini_ac(app.clone(), durum(app), oda.clone()).await,
            k => bildirim_modu::oda_bildirim_modu_yaz(app.clone(), durum(app), oda.clone(), k.into(), None).await.map(|_| ()),
        };
        if let Err(e) = sonuc {
            yanlislar.push(format!("{}. {kip}: {e}", i + 1));
        }
        if let Some(b) = beklenen {
            let olan = sunucudaki_mod(app, &oda).await;
            if olan != b {
                yanlislar.push(format!("{}. {kip}: {b} yerine {olan}", i + 1));
            }
        }
    }
    d.bak(&format!("art arda susturup açınca sunucu da uydu {yanlislar:?}"), yanlislar.is_empty());
    let mod_ne = bildirim_modu::oda_bildirim_modu(app.clone(), durum(app), oda.clone()).await;
    d.bak("bildirim sayfası da aynı modu söylüyor", mod_ne.is_ok_and(|m| m.kip == "tum" && !m.varsayilan));
    tokio::time::sleep(Duration::from_secs(1)).await;
    d.bak("yankılar gelince de listede sesli", olana_dek(|| listede(app, &oda, |o| !o.sessiz)).await);
    d.al("oda kapandı", komutlar::odayi_kapat(durum(app), oda.clone(), acilis()).await);
    d.al("okunmadı yapıldı", komutlar::okunmadi_isaretle(durum(app), oda.clone()).await);
    d.bak("listede işaretli", olana_dek(|| listede(app, &oda, |o| o.isaretli)).await);
    d.al("okundu işaretlendi", komutlar::okundu_isaretle(durum(app), oda.clone()).await);
    d.bak("işareti kalktı", olana_dek(|| listede(app, &oda, |o| !o.isaretli && o.okunmamis == 0)).await);
}

/// Opening and closing a room are two commands, and they do not always arrive in the order they were sent. Whatever is late must not touch the
/// newer visit: rooms used to stay on their placeholders, without a message.
/// Odayı açmak ve kapatmak iki ayrı komuttur ve hep yollandıkları sırayla ulaşmazlar. Geç kalan, yeni ziyarete dokunmamalı: odalar mesajsız, yer
/// tutucularda kalıyordu.
async fn gec_kalan_komutlar(app: &AppHandle, ekran: &Ekran, d: &mut Defter, ayse: &Kisi) {
    let oda = ayse.oda_kur("Aç kapa", JoinRule::Public, false).await;
    let id = oda.room_id().to_string();
    d.al("odaya katıldım", alanlar::alana_katil(durum(app), id.clone(), vec![SUNUCU_ADI.into()]).await);
    let (once, simdi, sonra) = (acilis(), acilis(), acilis());
    d.al("oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), simdi).await);
    d.al("önceki ziyaretin kapat komutu geç geldi", komutlar::odayi_kapat(durum(app), id.clone(), once).await);
    yolla(&oda, 1).await;
    d.bak("oda açık kaldı, yeni mesaj göründü", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&1) }).await);
    d.al("oda yeniden açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), sonra).await);
    d.al("önceki aç komutu geç geldi", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), simdi).await);
    d.al("onun kapat komutu da", komutlar::odayi_kapat(durum(app), id.clone(), simdi).await);
    yolla(&oda, 2).await;
    d.bak("oda yine açık, yeni mesaj göründü", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&2) }).await);
    d.al("kendi kapat komutu", komutlar::odayi_kapat(durum(app), id.clone(), sonra).await);
    d.bak("oda kapandı", komutlar::geri_sayfala(durum(app), id.clone(), 10).await.is_err());
}

/// A room that was never opened: its last messages must be here before the user taps it · Hiç açılmamış oda: dokunulmadan önce son mesajları burada olmalı
async fn arka_doldurma(app: &AppHandle, d: &mut Defter, mehmet: &Kisi) {
    let oda = mehmet.oda_kur("Unutulan", JoinRule::Public, false).await;
    let baska = mehmet.oda_kur("Öndeki", JoinRule::Public, false).await;
    let id = oda.room_id().to_string();
    for n in 1..=60 {
        yolla(&oda, n).await;
    }
    for o in [&oda, &baska] {
        d.al("odaya katıldım", alanlar::alana_katil(durum(app), o.room_id().to_string(), vec![SUNUCU_ADI.into()]).await);
    }
    let Ok(client) = durum(app).client().await else { return d.bak("istemci yok", false) };
    d.bak("oda bende", olana_dek(|| async { client.get_room(oda.room_id()).is_some() }).await);
    let Some(benim) = client.get_room(oda.room_id()) else { return };
    let once = super::onyukle::yereldeki(&benim).await;
    d.bak(&format!("başta yerelde az mesaj var ({once})"), once < 40);
    // Behind the ones kept warm · Sıcak tutulanların arkasında
    let mut liste = vec![baska.room_id().to_string(); 12];
    liste.push(id);
    d.al("liste verildi", super::onyukle::odalari_hazirla(app.clone(), durum(app), liste, true).await);
    d.bak("açılmadan son mesajları indi", olana_dek(|| async { super::onyukle::yereldeki(&benim).await >= 40 }).await);
}

/// One refused entry used to hold every later message of its room, for weeks and across restarts · Geri çevrilen tek kayıt, odanın sonraki
/// bütün mesajlarını haftalarca ve yeniden başlatmalara rağmen tutuyordu
async fn takilan_gonderim(app: &AppHandle, ekran: &Ekran, d: &mut Defter, ayse: &Kisi) {
    let oda = ayse.oda_kur("Takılan", JoinRule::Public, false).await;
    let id = oda.room_id().to_string();
    d.al("odaya katıldım", alanlar::alana_katil(durum(app), id.clone(), vec![SUNUCU_ADI.into()]).await);
    d.al("oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), acilis()).await);
    let Ok(client) = durum(app).client().await else { return d.bak("istemci yok", false) };
    let Some(benim) = client.get_room(oda.room_id()) else { return d.bak("oda bende yok", false) };

    // The server takes the same reaction only once; the second one has no row to show the refusal on.
    // Sunucu aynı tepkiyi yalnızca bir kez alır; ikincisinin, geri çevrildiğini gösterecek satırı yoktur.
    let olay = EventId::parse(yolla(&oda, 1).await).expect("olay kimliği");
    for _ in 0..2 {
        let tepki = ReactionEventContent::new(Annotation::new(olay.clone(), "👍".into()));
        d.bak("tepki kuyruğa girdi", benim.send_queue().send(tepki.into()).await.is_ok());
    }
    d.al("arkasından yazdım", yaz(app, &id, "tepkinin arkasında").await);
    d.bak("geri çevrilen tepki mesajı tutmadı", olana_dek(|| ayse.okudu(&id, "tepkinin arkasında")).await);

    // Refused, then allowed · Önce yasak, sonra serbest
    let izin = |n: i64| RoomPowerLevelChanges { events_default: Some(n), ..Default::default() };
    d.bak("Ayşe odayı susturdu", oda.apply_power_level_changes(izin(50)).await.is_ok());
    d.al("yasakken yazdım", yaz(app, &id, "yasakken").await);
    d.bak("gönderilemedi görünüyor", ekran.satir(&id, |o| o["metin"] == "yasakken", |o| o["durum"] == "hata").await);
    d.bak("Ayşe odayı açtı", oda.apply_power_level_changes(izin(0)).await.is_ok());
    super::kuyruk::eskileri_dene(&client).await;
    client.send_queue().set_enabled(true).await;
    d.bak("açılışta yeniden denendi, gitti", olana_dek(|| ayse.okudu(&id, "yasakken")).await);

    // Too long for the server: stays marked until it is deleted, then the rest goes · Sunucuya uzun: silinene dek işaretli kalır, sonra gerisi gider
    let uzun = "u".repeat(70_000);
    d.al("çok uzun yazdım", yaz(app, &id, &uzun).await);
    d.al("bir de kısa", yaz(app, &id, "kısası").await);
    d.bak("uzun olan işaretlendi", ekran.satir(&id, |o| o["metin"] == uzun.as_str(), |o| o["durum"] == "hata").await);
    let oge = ekran.oku(&id, |l| l.ogeler.values().find(|o| o["metin"] == uzun.as_str()).map(|o| yazi(&o["id"]))).unwrap_or_default();
    d.al("uzunu sildim", super::medya::gonderimi_iptal(&durum(app), &client, &id, &oge).await);
    d.bak("kısası gitti", olana_dek(|| ayse.okudu(&id, "kısası")).await);
}

async fn tasinan_oda(app: &AppHandle, ekran: &Ekran, d: &mut Defter, ayse: &Kisi) {
    let eski = ayse.oda_kur("Taşınan", JoinRule::Public, false).await.room_id().to_string();
    d.al("odaya katıldım", alanlar::alana_katil(durum(app), eski.clone(), vec![SUNUCU_ADI.into()]).await);
    d.al("oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), eski.clone(), acilis()).await);
    let tasi = ayse.c.send(upgrade_room::v3::Request::new(kimlik(&eski), RoomVersionId::V12)).await;
    let Ok(yeni) = tasi.map(|y| y.replacement_room.to_string()) else { return d.bak("Ayşe odayı taşıyamadı", false) };
    d.bak("eski oda yenisini gösteriyor", olana_dek(|| async { ekran.oku(&eski, |l| l.yeni_oda.as_deref() == Some(yeni.as_str())) }).await);
    d.bak("yeni odaya geçtim", matches!(alanlar::yeni_odaya_gec(durum(app), eski.clone()).await, Ok(y) if y == yeni));
    d.bak("yeni oda aynı adla listede", olana_dek(|| listede(app, &yeni, |o| o.ad == "Taşınan")).await);
}

/// Loads older messages until the start of the room · Odanın başına dek eski mesaj yükler
async fn basa_dek(app: &AppHandle, ekran: &Ekran, d: &mut Defter, oda: &str) {
    for _ in 0..20 {
        if ekran.oku(oda, |l| l.basa) {
            return;
        }
        if let Err(e) = komutlar::geri_sayfala(durum(app), oda.to_owned(), 50).await {
            return d.bak(&format!("eski mesajlar yüklenemedi: {e:?}"), false);
        }
    }
    d.bak("odanın başına ulaşılamadı", false);
}

async fn mesaj_yukleme(app: &AppHandle, ekran: &Ekran, d: &mut Defter, mehmet: &Kisi) -> Room {
    let oda = mehmet.oda_kur("Uzun oda", JoinRule::Public, false).await;
    let id = oda.room_id().to_string();
    let mut olaylar = Vec::new();
    for n in 1..=300 {
        olaylar.push(yolla(&oda, n).await);
    }
    d.al("300 mesajlık odaya katıldım", alanlar::alana_katil(durum(app), id.clone(), vec![SUNUCU_ADI.into()]).await);
    let bas = Instant::now();
    d.al("oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), acilis()).await);
    d.bak("en yeni mesaj göründü", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&300) }).await);
    println!("        {} ms sonra: {}", bas.elapsed().as_millis(), ozet(&ekran.sayilar(&id)));

    // Pinned messages far above what is loaded · Yüklenenin çok üstündeki sabit mesajlar
    let sabitler = [9, 19, 299].iter().filter_map(|i| EventId::parse(&olaylar[*i]).ok()).collect();
    d.bak("Mehmet üç mesaj sabitledi", oda.send_state_event(RoomPinnedEventsEventContent::new(sabitler)).await.is_ok());
    let sabit = || async {
        let l = eylemler::sabit_mesajlar(durum(app), id.clone()).await.unwrap_or_default();
        let metinler: Vec<String> = l.into_iter().filter_map(|m| m.metin).collect();
        metinler == ["m10", "m20", "m300"]
    };
    d.bak("sabitler metinleriyle ve sırasıyla", olana_dek(sabit).await);

    // To an old message, on from there, back to the newest · Eski bir mesaja, oradan ileriye, yeniden en yeniye
    let bas = Instant::now();
    let gidildi = komutlar::olaya_git(app.clone(), durum(app), id.clone(), olaylar[49].clone()).await;
    let s = ekran.sayilar(&id);
    d.bak(
        &format!("m50'ye gidildi, {} ms: {}", bas.elapsed().as_millis(), ozet(&s)),
        matches!(gidildi, Ok(true)) && ekran.odak(&id).as_deref() == Some(olaylar[49].as_str()) && s.contains(&50),
    );
    olaylar.push(yolla(&oda, 301).await);
    d.al("orada yukarı yüklendi", komutlar::geri_sayfala(durum(app), id.clone(), 50).await);
    let s = ekran.sayilar(&id);
    d.bak(&format!("yukarısı geldi, yeni mesaj araya girmedi: {}", ozet(&s)), s.first() == Some(&1) && s.last().is_some_and(|n| *n < 300));
    let mut adim = 0;
    while ekran.odak(&id).is_some() && adim < 12 {
        adim += 1;
        if let Err(e) = komutlar::ileri_sayfala(durum(app), id.clone()).await {
            d.bak(&format!("ileri yüklenemedi: {e:?}"), false);
            break;
        }
    }
    d.bak(&format!("{adim} sayfada en yeniye ulaşıldı"), ekran.odak(&id).is_none());
    d.bak("arada gelen mesaj orada", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&301) }).await);

    let _ = komutlar::olaya_git(app.clone(), durum(app), id.clone(), olaylar[99].clone()).await;
    d.bak("m100'e gidildi", ekran.sayilar(&id).contains(&100) && ekran.odak(&id).is_some());
    d.al("en yeniye dönüldü", komutlar::canliya_don(durum(app), id.clone()).await);
    d.bak("dönünce en yeni mesaj var", ekran.odak(&id).is_none() && ekran.sayilar(&id).last() == Some(&301));
    let _ = komutlar::olaya_git(app.clone(), durum(app), id.clone(), olaylar[149].clone()).await;
    d.al("eski yerdeyken yazdım", yaz(app, &id, "m302").await);
    d.bak("yazınca en yeniye dönüldü, mesaj gitti", olana_dek(|| async { ekran.odak(&id).is_none() && ekran.sonuncu(&id, "m302") }).await);
    let olmayan = "$hicbir-zaman-olmadi-boyle-bir-olay-kimligi-0000";
    d.bak("olmayan mesaja gidilmiyor", matches!(komutlar::olaya_git(app.clone(), durum(app), id.clone(), olmayan.into()).await, Ok(false)));
    basa_dek(app, ekran, d, &id).await;
    let s = ekran.sayilar(&id);
    d.bak(&format!("bütün geçmiş eksiksiz: {}", ozet(&s)), s == (1..=302).collect::<Vec<_>>());

    // Many messages while the room is closed: the sync leaves a gap · Oda kapalıyken çok mesaj: eşitleme boşluk bırakır
    d.al("oda kapandı", komutlar::odayi_kapat(durum(app), id.clone(), acilis()).await);
    for n in 303..=362 {
        yolla(&oda, n).await;
    }
    d.bak("kapalı odaya gelenler okunmamış", olana_dek(|| listede(app, &id, |o| o.okunmamis > 0 && o.son_mesaj.as_deref().is_some_and(|m| m.contains("m362")))).await);
    d.al("oda yeniden açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), acilis()).await);
    d.bak("yeniler göründü", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&362) }).await);
    d.al("okundu işaretlendi", komutlar::okundu_isaretle(durum(app), id.clone()).await);
    d.bak("okunmamış sayısı sıfırlandı", olana_dek(|| listede(app, &id, |o| o.okunmamis == 0)).await);
    basa_dek(app, ekran, d, &id).await;
    let s = ekran.sayilar(&id);
    d.bak(&format!("boşluk doldu, geçmiş eksiksiz: {}", ozet(&s)), s == (1..=362).collect::<Vec<_>>());
    let kusurlar = ekran.oku(&id, |l| l.kusurlar.clone());
    d.bak(&format!("hiçbir güncelleme yanlış liste göstermedi: {:?}", &kusurlar[..kusurlar.len().min(6)]), kusurlar.is_empty());
    let bulundu = || async { komutlar::mesaj_ara(durum(app), "m362".into(), Some(id.clone()), None).await.is_ok_and(|s| !s.is_empty()) };
    d.bak("mesaj aramada bulundu", olana_dek(bulundu).await);
    oda
}

async fn baglanti(beklenen: EsitlemeDurumuAdi) -> bool {
    olana_dek(|| async { esitleme::son_durum().is_some_and(|s| s.durum == beklenen) }).await
}

async fn kopma(app: &AppHandle, ekran: &Ekran, d: &mut Defter, kablo: &mut Kablo, oda: &Room) {
    let id = oda.room_id().to_string();
    let bekliyor = |metin: &'static str| ekran.satir(&id, move |o| o["metin"] == metin, |o| o["durum"] == "bekliyor");
    kablo.cek().await;
    d.bak("kopunca çevrimdışı deniyor", baglanti(EsitlemeDurumuAdi::Cevrimdisi).await);
    d.al("bağlantısız yazdım", yaz(app, &id, "bağlantısızken").await);
    d.bak("mesaj bekliyor görünüyor", bekliyor("bağlantısızken").await);
    for n in 363..=402 {
        yolla(oda, n).await;
    }
    let bas = Instant::now();
    kablo.tak().await;
    d.bak("bağlantı kendiliğinden geldi", baglanti(EsitlemeDurumuAdi::Calisiyor).await);
    let geldi = bas.elapsed();
    let gitti = olana_dek(|| async { ekran.sonuncu(&id, "bağlantısızken") }).await;
    let fark = bas.elapsed().saturating_sub(geldi);
    d.bak(&format!("bekleyen mesaj hemen gitti: bağlantı {} ms, mesaj {} ms sonra", geldi.as_millis(), fark.as_millis()), gitti && fark < Duration::from_secs(3));
    d.bak("arada yazılanlar geldi", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&402) }).await);

    // Closed without a connection, opened without one: everything must come from the device · Bağlantısız kapandı, bağlantısız açıldı: her şey cihazdan gelmeli
    kablo.cek().await;
    d.bak("yine koptu", baglanti(EsitlemeDurumuAdi::Cevrimdisi).await);
    d.al("kapanmadan yazdım", yaz(app, &id, "kapanmadan önce").await);
    d.bak("o da bekliyor", bekliyor("kapanmadan önce").await);
    match komutlar::oturumu_birak(&durum(app)).await {
        // As if the process had ended: the old session must not go on beside the new one. · Süreç bitmiş gibi: eski oturum yenisinin yanında sürmemeli.
        Some(p) => d.bak("kapanan oturum dosyalarını bıraktı", komutlar::parki_bitir(p).await),
        None => d.bak("kapatılacak oturum yok", false),
    }
    ekran.0.lock().unwrap().clear();
    for n in 403..=422 {
        yolla(oda, n).await;
    }
    let bas = Instant::now();
    d.bak("uygulama bağlantısız açıldı", matches!(komutlar::geri_yukle(app.clone()).await, Ok(Some(_))));
    d.bak("sohbetler duruyor", olana_dek(|| listede(app, &id, |o| o.ad == "Uzun oda")).await);
    println!("        liste {} ms sonra", bas.elapsed().as_millis());
    let bas = Instant::now();
    d.al("oda bağlantısız açıldı", komutlar::odayi_ac(app.clone(), durum(app), id.clone(), acilis()).await);
    d.bak("mesajlar cihazdan geldi", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&402) }).await);
    println!("        {} ms sonra: {}", bas.elapsed().as_millis(), ozet(&ekran.sayilar(&id)));
    d.bak("yazdığım hâlâ bekliyor", bekliyor("kapanmadan önce").await);
    kablo.tak().await;
    d.bak("açıkken bağlantı geldi", baglanti(EsitlemeDurumuAdi::Calisiyor).await);
    d.bak("kapanmadan yazdığım gitti", olana_dek(|| async { ekran.sonuncu(&id, "kapanmadan önce") }).await);
    d.bak("kapalıyken gelenler geldi", olana_dek(|| async { ekran.sayilar(&id).last() == Some(&422) }).await);
    basa_dek(app, ekran, d, &id).await;
    let s = ekran.sayilar(&id);
    d.bak(&format!("geçmiş yine eksiksiz: {}", ozet(&s)), s == (1..=422).collect::<Vec<_>>());
    let kusurlar = ekran.oku(&id, |l| l.kusurlar.clone());
    d.bak(&format!("kopukken de yanlış liste görünmedi: {:?}", &kusurlar[..kusurlar.len().min(6)]), kusurlar.is_empty());
}

async fn engel_ve_taslak(app: &AppHandle, d: &mut Defter, o: &Odalar, ben: &UserId, mehmet: &Kisi) {
    let oda = mehmet.oda_kur("İstenmeyen", JoinRule::Invite, false).await;
    let id = oda.room_id().to_string();
    let _ = oda.invite_user_by_id(ben).await;
    d.bak("Mehmet'in daveti geldi", olana_dek(|| davet_var(app, &id)).await);
    d.al("Mehmet engellendi", engelleme::kullanici_engelle(durum(app), mehmet.id().to_string(), true).await);
    let engelli = || async { engelleme::engellenenler(durum(app)).await.is_ok_and(|l| l.iter().any(|k| k.id == mehmet.id().as_str())) };
    d.bak("engel listesinde", engelli().await);
    d.bak("engellenenin daveti gitti", olana_dek(|| async { !davet_var(app, &id).await }).await);
    d.al("engel kaldırıldı", engelleme::kullanici_engelle(durum(app), mehmet.id().to_string(), false).await);
    d.bak("engel listesi boş", !engelli().await);

    let yarim = Taslak { metin: "yarım kalan".into(), bahisler: Vec::new() };
    d.al("taslak saklandı", taslak::taslak_yaz(durum(app), ben.to_string(), o.gizli.clone(), yarim).await);
    let l = taslak::taslaklari_al(durum(app)).await;
    d.bak("taslak geri geldi", l.is_ok_and(|l| l.get(&o.gizli).is_some_and(|t| t.metin == "yarım kalan")));
}

async fn hesaplar(app: &AppHandle, d: &mut Defter, o: &Odalar, giris: impl Fn(&str) -> GirisIstegi) {
    d.al("hesap eklemek için boş yer açıldı", komutlar::hesap_degistir(app.clone(), durum(app), None).await);
    let ikinci = komutlar::giris(app.clone(), durum(app), giris(SIFRE)).await;
    let yer = match ikinci {
        Err(Hata::HesapVar(yer)) => Some(yer),
        _ => None,
    };
    d.bak("aynı hesap ikinci kez eklenmedi", yer.is_some());
    d.al("var olan hesaba dönüldü", komutlar::hesap_degistir(app.clone(), durum(app), Some(yer.unwrap_or_default())).await);
    d.bak("oturum kaldığı yerden sürüyor", matches!(komutlar::geri_yukle(app.clone()).await, Ok(Some(_))));
    d.bak("odaları duruyor", olana_dek(|| listede(app, &o.gizli, |_| true)).await);
}

/// Signs out and in again: the old device's keys are gone, only the recovery key opens the encrypted history.
/// Çıkıp yeniden girer: eski cihazın anahtarları gitti, şifreli geçmişi yalnızca kurtarma anahtarı açar.
async fn yeni_cihaz(app: &AppHandle, ekran: &Ekran, d: &mut Defter, o: &Odalar, giris: impl Fn(&str) -> GirisIstegi) {
    let sifreleme = |uyar: fn(&SifrelemeDurumu) -> bool| async move { komutlar::sifreleme_durumu(durum(app)).await.is_ok_and(|s| uyar(&s)) };
    d.bak("çapraz imza kurulu", olana_dek(|| sifreleme(|s| s.capraz_imza == CaprazImza::Hazir)).await);
    let Some(anahtar) = d.al("kurtarma anahtarı oluşturuldu", komutlar::kurtarma_olustur(app.clone(), durum(app)).await) else { return };
    // At once, as the sign-out sheet suggests: the key backup must still be complete · Çıkış sayfasının önerdiği gibi hemen: anahtar yedeği yine de tam olmalı
    let bas = Instant::now();
    d.al("hemen çıkış yapıldı", komutlar::cikis(app.clone(), durum(app)).await);
    println!("        {} ms sürdü", bas.elapsed().as_millis());
    d.bak("oturum kapandı", matches!(durum(app).client().await, Err(Hata::OturumYok)));

    ekran.0.lock().unwrap().clear();
    d.al("yeniden girildi", komutlar::giris(app.clone(), durum(app), giris(SIFRE)).await);
    d.bak("odalar geldi", olana_dek(|| listede(app, &o.gizli, |_| true)).await);
    d.al("şifreli oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), o.gizli.clone(), acilis()).await);
    d.bak("eski mesajlar kilitli", ekran.satir(&o.gizli, |o| o["tur"] == "sifre_cozulemedi", |_| true).await);
    let yanlis = komutlar::kurtarma_kurtar(app.clone(), durum(app), "EsTc yanl isan ahta r".into()).await;
    d.bak("yanlış anahtar kabul edilmiyor", yanlis.is_err());
    d.al("kurtarma anahtarı girildi", komutlar::kurtarma_kurtar(app.clone(), durum(app), anahtar).await);
    d.bak("cihaz doğrulandı", olana_dek(|| sifreleme(|s| s.cihaz_dogrulandi && s.kurtarma == KurtarmaDurumu::Hazir)).await);
    d.bak("eski mesajlar açıldı", ekran.satir(&o.gizli, |o| o["metin"] == "yanıtım", |_| true).await);
    let kilitli = || async { ekran.oku(&o.gizli, |l| l.sira.iter().filter_map(|id| l.ogeler.get(id)).any(|o| o["tur"] == "sifre_cozulemedi")) };
    d.bak("kilitli mesaj kalmadı", olana_dek(|| async { !kilitli().await }).await);
    d.bak("eski resim açılıyor", resim_aciliyor(app, ekran, &o.gizli).await);
    d.al("yeni cihazdan yazdım", yaz(app, &o.gizli, "yeni cihazdayım").await);
    d.bak("o da gitti", olana_dek(|| async { ekran.sonuncu(&o.gizli, "yeni cihazdayım") }).await);
}

async fn asama(app: &AppHandle, beklenen: DogrulamaAsamasi) -> bool {
    olana_dek(|| async { komutlar::dogrulama_durumu(app.clone()).await.is_ok_and(|s| s.asama == beklenen) }).await
}

async fn emojiler(app: &AppHandle, d: &mut Defter, oteki: Option<SasVerification>) {
    let Some(oteki) = oteki else { return d.bak("emoji doğrulaması başlamadı", false) };
    let ayni = || async {
        let bende = komutlar::dogrulama_durumu(app.clone()).await.map(|s| s.emojiler).unwrap_or_default();
        oteki.emoji().is_some_and(|onda| bende.len() == 7 && onda.iter().zip(&bende).all(|(o, b)| o.symbol == b.simge))
    };
    d.bak("iki cihazda aynı yedi emoji", olana_dek(ayni).await);
    d.al("eşleşiyor dedim", komutlar::dogrulama_onayla(app.clone()).await);
    d.bak("öteki cihaz da onayladı", oteki.confirm().await.is_ok());
    d.bak("doğrulama iki yanda da bitti", asama(app, DogrulamaAsamasi::Bitti).await && olana_dek(|| async { oteki.is_done() }).await);
    d.al("sonuç kapatıldı", komutlar::dogrulama_iptal(app.clone()).await);
}

/// The same person's other device, an ordinary client. First it asks this one, then a new sign-in here asks it: after the emojis the
/// history must open without the recovery key.
/// Aynı kişinin öteki cihazı, sıradan bir istemci. Önce o bundan ister, sonra buradaki yeni giriş ondan: emojilerden sonra geçmiş
/// kurtarma anahtarı olmadan açılmalı.
async fn emojiyle_dogrulama(app: &AppHandle, ekran: &Ekran, d: &mut Defter, sunucu: &str, o: &Odalar, giris: impl Fn(&str) -> GirisIstegi) {
    let oteki = Kisi::gir(sunucu, "rakun").await;
    let gelen: Arc<Mutex<Option<String>>> = Arc::default();
    let g = gelen.clone();
    oteki.c.add_event_handler(move |ev: ToDeviceKeyVerificationRequestEvent| {
        *g.lock().unwrap() = Some(ev.content.transaction_id.to_string());
        std::future::ready(())
    });
    let sifreleme = oteki.c.encryption();
    // The other device here is the bare SDK: it does not wait before asking, as the app does (`taninmayi_bekle`), so the test waits for it.
    // Buradaki öteki cihaz çıplak SDK'dır: uygulama gibi (`taninmayi_bekle`) istemeden önce beklemez; onun yerine deneme bekler.
    let kimlik = oteki.c.device_id().expect("girişli").to_owned();
    let taniyor = || async {
        let Ok(c) = durum(app).client().await else { return false };
        c.encryption().get_device(oteki.id(), &kimlik).await.is_ok_and(|c| c.is_some())
    };
    d.bak("yeni cihaz tanındı", olana_dek(taniyor).await);
    let Ok(Some(kimligim)) = sifreleme.request_user_identity(oteki.id()).await else { return d.bak("öteki cihaz kimliğimi bulamadı", false) };
    let Ok(istek) = kimligim.request_verification().await else { return d.bak("öteki cihaz isteyemedi", false) };
    d.bak("öteki cihazın isteği geldi", asama(app, DogrulamaAsamasi::GelenIstek).await);
    d.al("kabul ettim", komutlar::dogrulama_kabul_et(app.clone()).await);
    d.bak("öteki cihaz hazır", olana_dek(|| async { istek.is_ready() }).await);
    emojiler(app, d, istek.start_sas().await.ok().flatten()).await;
    let dogrulandi = || async { sifreleme.get_own_device().await.is_ok_and(|c| c.is_some_and(|c| c.is_verified())) };
    d.bak("öteki cihaz doğrulandı", olana_dek(dogrulandi).await);
    d.bak("öteki cihaz yedeğin anahtarını aldı", olana_dek(|| sifreleme_yedegi(&oteki)).await);

    d.al("çıkış yapıldı", komutlar::cikis(app.clone(), durum(app)).await);
    ekran.0.lock().unwrap().clear();
    d.al("bir daha girildi", komutlar::giris(app.clone(), durum(app), giris(SIFRE)).await);
    d.bak("odalar geldi", olana_dek(|| listede(app, &o.gizli, |_| true)).await);
    d.al("şifreli oda açıldı", komutlar::odayi_ac(app.clone(), durum(app), o.gizli.clone(), acilis()).await);
    d.bak("eski mesajlar kilitli", ekran.satir(&o.gizli, |o| o["tur"] == "sifre_cozulemedi", |_| true).await);
    *gelen.lock().unwrap() = None;
    d.al("öteki cihazdan onay istedim", komutlar::dogrulama_baslat(app.clone(), durum(app)).await);
    d.bak("isteğim öteki cihaza ulaştı", olana_dek(|| async { gelen.lock().unwrap().is_some() }).await);
    let akis = gelen.lock().unwrap().clone().unwrap_or_default();
    let Some(istek) = sifreleme.get_verification_request(oteki.id(), &akis).await else { return d.bak("öteki cihaz isteği bulamadı", false) };
    d.bak("öteki cihaz kabul etti", istek.accept().await.is_ok());
    let basladi = || match istek.state() {
        VerificationRequestState::Transitioned { verification } => verification.sas(),
        _ => None,
    };
    d.bak("emoji adımına geçildi", olana_dek(|| async { basladi().is_some() }).await);
    if let Some(sas) = basladi() {
        d.bak("öteki cihaz emojileri istedi", sas.accept().await.is_ok());
    }
    emojiler(app, d, basladi()).await;
    let tamam = || async { komutlar::sifreleme_durumu(durum(app)).await.is_ok_and(|s| s.cihaz_dogrulandi && s.yedek == YedekDurumu::Acik) };
    d.bak("cihaz doğrulandı, yedek açıldı", olana_dek(tamam).await);
    d.bak("eski mesajlar anahtarsız açıldı", ekran.satir(&o.gizli, |o| o["metin"] == "yanıtım", |_| true).await);
    d.al("çıkış yapıldı", komutlar::cikis(app.clone(), durum(app)).await);
}

async fn sifreleme_yedegi(kisi: &Kisi) -> bool {
    kisi.c.encryption().backups().are_enabled().await
}

/// The picture as the screen asks for it, down to the last byte · Resim, ekranın istediği yoldan, son baytına kadar
async fn resim_aciliyor(app: &AppHandle, ekran: &Ekran, oda: &str) -> bool {
    let asil = base64::engine::general_purpose::STANDARD.decode(RESIM).expect("base64");
    olana_dek(|| async {
        let kaynak = ekran.oku(oda, |l| l.ogeler.values().find(|o| o["tur"] == "resim").map(|o| yazi(&o["medya"]["kaynakId"])));
        let Some(kaynak) = kaynak else { return false };
        let istek = Request::get(format!("medya://localhost/m/{kaynak}")).body(Vec::new()).expect("istek");
        crate::medya::sun(app, istek).await.body() == &asil
    })
    .await
}

/// The players' own address (Linux): the whole file, a part of it, and nothing without the secret.
/// Oynatıcıların kendi adresi (Linux): dosyanın tamamı, bir parçası; gizli olmadan hiçbir şey.
#[cfg(target_os = "linux")]
async fn oynatici_adresi(app: &AppHandle, ekran: &Ekran, oda: &str) -> bool {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    async fn sor(ev: &str, yol: &str, ek: &str) -> (String, Vec<u8>) {
        let mut b = TcpStream::connect(ev).await.expect("medya sunucusu");
        b.write_all(format!("GET {yol} HTTP/1.1\r\nHost: {ev}\r\n{ek}\r\n").as_bytes()).await.expect("istek");
        let mut hepsi = Vec::new();
        b.read_to_end(&mut hepsi).await.expect("yanıt");
        let ara = hepsi.windows(4).position(|p| p == b"\r\n\r\n").expect("başlık");
        (String::from_utf8_lossy(&hepsi[..ara]).into_owned(), hepsi[ara + 4..].to_vec())
    }
    let asil = base64::engine::general_purpose::STANDARD.decode(RESIM).expect("base64");
    let kaynak = ekran.oku(oda, |l| l.ogeler.values().find(|o| o["tur"] == "resim").map(|o| yazi(&o["medya"]["kaynakId"])));
    let (Some(kaynak), Some(adres)) = (kaynak, komutlar::medya_sunucusu(app.clone()).await) else { return false };
    let (ev, gizli) = adres.strip_prefix("http://").and_then(|a| a.split_once('/')).expect("adres");
    let (bas, govde) = sor(ev, &format!("/{gizli}/m/{kaynak}"), "").await;
    let (parca_bas, parca) = sor(ev, &format!("/{gizli}/m/{kaynak}"), "Range: bytes=3-9\r\n").await;
    let (kapali, bos) = sor(ev, &format!("/m/{kaynak}"), "").await;
    bas.starts_with("HTTP/1.1 200") && govde == asil && bas.contains("no-store")
        && parca_bas.starts_with("HTTP/1.1 206") && parca == asil[3..=9]
        && kapali.starts_with("HTTP/1.1 404") && bos.is_empty()
}

/// Our own sign-up form against a server that takes new people. · Yeni insan alan bir sunucuya karşı kendi kayıt formumuz.
async fn hesap_acma(d: &mut Defter, adres: &str) {
    use super::kayit::{form_baslat, yolu_ogren, KayitAdimi, KayitIstegi};
    let istek = |ad: &str| KayitIstegi { sunucu: adres.into(), kullanici: ad.into(), sifre: SIFRE.into(), eposta: None, davet_kodu: None };
    let yol = yolu_ogren(adres).await.ok().map(|y| serde_json::to_value(y).unwrap_or_default());
    d.bak("sunucu kaydı kendi formumuzla alıyor", yol.is_some_and(|y| y["tur"] == "form" && y["davetKodu"] == false));
    d.bak("hesap açıldı", matches!(form_baslat(istek("yenirakun")).await, Ok(KayitAdimi::Bitti { .. })));
    let girdi = async { Client::builder().homeserver_url(adres).build().await.ok()?.matrix_auth().login_username("yenirakun", SIFRE).send().await.ok() }.await;
    d.bak("açılan hesapla giriliyor", girdi.is_some());
    d.bak("alınmış ad söyleniyor", matches!(form_baslat(istek("yenirakun")).await, Err(Hata::Diger(m)) if m == "kayit:ad_alinmis"));
}

async fn hepsi(app: &AppHandle, ekran: &Ekran, sunucu: &str, d: &mut Defter) {
    let mut kablo = Kablo::yeni(sunucu).await;
    let adres = format!("http://{}", kablo.adres);
    let giris = |sifre: &str| GirisIstegi { sunucu: adres.clone(), kullanici: "rakun".into(), sifre: sifre.into() };
    d.bak("yanlış şifreye 'yanlış şifre' deniyor", matches!(komutlar::giris(app.clone(), durum(app), giris("yanlis")).await, Err(Hata::Giris(_))));
    let Some(ben) = d.al("giriş yapıldı", komutlar::giris(app.clone(), durum(app), giris(SIFRE)).await) else { return };
    let calisiyor = || async { esitleme::son_durum().is_some_and(|s| s.durum == EsitlemeDurumuAdi::Calisiyor) };
    d.bak("eşitleme çalışıyor", olana_dek(calisiyor).await);
    let ben = UserId::parse(&ben.kullanici_id).expect("kimliğim");
    let (ayse, mehmet) = tokio::join!(Kisi::gir(sunucu, "ayse"), Kisi::gir(sunucu, "mehmet"));

    hesap_acma(d, &adres).await;
    let o = oda_kurma(app, d).await;
    davetler(app, d, &o, &ben, &ayse).await;
    kapi_calma(app, d, &o, &ben, &ayse, &mehmet).await;
    alan_isleri(app, d, &o, &ayse, &mehmet).await;
    kesif_ve_baglanti(app, d, &o).await;
    ayarlar(app, d, &o, &mehmet).await;
    her_ayar(app, d, &o).await;
    uye_isleri(app, d, &o, &mehmet).await;
    ozel_sohbet(app, ekran, d, &ayse).await;
    mesaj_isleri(app, ekran, d, &o, &ayse, &mehmet).await;
    let uzun = mesaj_yukleme(app, ekran, d, &mehmet).await;
    kopma(app, ekran, d, &mut kablo, &uzun).await;
    gec_kalan_komutlar(app, ekran, d, &ayse).await;
    arka_doldurma(app, d, &mehmet).await;
    takilan_gonderim(app, ekran, d, &ayse).await;
    tasinan_oda(app, ekran, d, &ayse).await;
    engel_ve_taslak(app, d, &o, &ben, &mehmet).await;
    hesaplar(app, d, &o, &giris).await;
    yeni_cihaz(app, ekran, d, &o, &giris).await;
    emojiyle_dogrulama(app, ekran, d, sunucu, &o, &giris).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn uygulama_gercek_sunucuda() {
    let Ok(sunucu) = std::env::var("RUBYCHAT_DENEME_SUNUCU") else {
        println!("RUBYCHAT_DENEME_SUNUCU yok: atlandı");
        return;
    };
    // More detail on request (the workflow's "gunluk" box). · İstenince daha çok ayrıntı (iş akışındaki "gunluk" kutusu).
    let suzgec = std::env::var("RUBYCHAT_DENEME_GUNLUK").ok().filter(|s| !s.is_empty()).unwrap_or_else(|| "rubychat_lib=warn,matrix_sdk=error".into());
    let _ = tracing_subscriber::fmt().with_env_filter(suzgec).with_ansi(false).try_init();
    let uygulama = tauri::Builder::default().any_thread().build(crate::baglam()).expect("uygulama kurulamadı");
    uygulama.manage(AppState::default());
    let app = uygulama.handle().clone();
    let ekran = Ekran::default();
    ekran.dinle(&app);
    let mut d = Defter { bas: Instant::now(), hatalar: Vec::new() };
    let bitti = tokio::time::timeout(Duration::from_secs(300), hepsi(&app, &ekran, &sunucu, &mut d)).await;
    d.bak("süresinde bitti", bitti.is_ok());
    assert!(d.hatalar.is_empty(), "{} kusur:\n{}", d.hatalar.len(), d.hatalar.join("\n"));
}
