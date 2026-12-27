//! Creating an account. Two kinds of server exist and the app must cope with both:
//! 1. OAuth servers (matrix.org, tchncs.de): accounts are made only on their own account page. We open that page straight on "create
//!    account" (authorization code grant + PKCE, `prompt=create`) and it hands the person back to us through `DONUS`. No code to type.
//! 2. Servers with the classic `/register`: our own form sends the request and walks through the steps the server asks for
//!    (terms, robot check, e-mail). When it is done the UI signs in with the ordinary password login.
//! matrix-sdk could do (1) with `oauth().login()`, but that signs in the throw-away discovery client, which would publish encryption keys
//! for a device whose real store does not exist yet. So the exchange is made here and the session opened by `oturum::oauth_giris`.
//! Hesap açma. İki tür sunucu var, uygulama ikisiyle de baş etmeli:
//! 1. OAuth sunucuları (matrix.org, tchncs.de): hesap yalnızca kendi hesap sayfalarında açılır. O sayfayı doğrudan "hesap oluştur"da
//!    açarız (yetki kodu + PKCE, `prompt=create`); iş bitince kişiyi `DONUS` ile bize geri verir. Elle yazılacak kod yoktur.
//! 2. Klasik `/register` sunucuları: isteği kendi formumuz yollar ve sunucunun istediği adımları (şartlar, robot kontrolü, e-posta)
//!    sırayla geçer. Bitince arayüz sıradan şifreli girişle girer.
//! (1)'i matrix-sdk `oauth().login()` ile yapabilirdi, ama o, geçici keşif istemcisini oturuma sokar ve asıl deposu henüz olmayan bir cihaz
//! için şifreleme anahtarı yayınlar. Bu yüzden takas burada yapılır, oturumu `oturum::oauth_giris` açar.

use std::sync::{
    atomic::{AtomicU64, Ordering},
    Mutex,
};

use base64::Engine;
use matrix_sdk::Client;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use url::Url;

use super::{
    cihaz_giris::{self, coz, form, rastgele_cihaz, yolla, BelirtecYaniti, Kayitli, Onay, EV, FORM},
    oturum,
};
use crate::hata::{Hata, Sonuc};

/// Where the account page sends the person back. Nothing listens there: the sign-up window sees the jump and keeps the address
/// (kayit_penceresi.rs, KayitPenceresi.kt). The name must be the reversed host of `EV`, or the server refuses it.
/// Hesap sayfasının kişiyi geri yolladığı adres. Orada dinleyen yoktur: kayıt penceresi sıçrayışı görür ve adresi alır
/// (kayit_penceresi.rs, KayitPenceresi.kt). Ad, `EV`in ters çevrilmiş alan adı olmalı; yoksa sunucu reddeder.
pub const DONUS: &str = "com.github.shuraimr.rubychat:/giris";

/// How this server lets people in · Bu sunucu insanları nasıl alıyor
#[derive(Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KayitYolu {
    /// "sayfa" = its own page (OAuth) · "form" = our form · "kapali" = no new accounts
    tur: &'static str,
    /// "yok" · "istege_bagli" · "gerekli"
    eposta: &'static str,
    /// The server wants an invitation code · Sunucu davet kodu istiyor
    davet_kodu: bool,
}

/// What to do next in the form · Formda sıradaki iş
#[derive(Debug, Serialize)]
#[serde(tag = "tur", rename_all = "snake_case")]
pub enum KayitAdimi {
    /// The account exists: sign in with it · Hesap açıldı: onunla giriş yap
    Bitti { kullanici: String },
    /// Terms to accept · Kabul edilecek şartlar
    Sartlar { belgeler: Vec<Belge> },
    /// A step only the server's page can do (robot check) · Yalnızca sunucunun sayfasının yapabildiği adım (robot kontrolü)
    Sayfa { adres: String },
    /// Waiting for the link in the e-mail · E-postadaki bağlantı bekleniyor
    Eposta,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Belge {
    ad: String,
    adres: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KayitIstegi {
    pub sunucu: String,
    pub kullanici: String,
    pub sifre: String,
    pub eposta: Option<String>,
    pub davet_kodu: Option<String>,
}

struct Sayfa {
    client: Client,
    sunucu: String,
    istemci_id: String,
    cihaz_id: String,
    belirtec_adresi: String,
    durum: String,
    dogrulayici: String,
}

#[derive(Clone)]
struct Form {
    client: Client,
    istek: std::sync::Arc<KayitIstegi>,
    asamalar: Vec<String>,
    oturum: String,
    params: Value,
    bitenler: Vec<String>,
    /// (sid, client_secret) of the e-mail that was sent · Yollanan e-postanın (sid, client_secret) çifti
    eposta: Option<(String, String)>,
}

static SIRA: AtomicU64 = AtomicU64::new(0);
static SAYFA: Mutex<Option<Sayfa>> = Mutex::new(None);
static FORMUM: Mutex<Option<Form>> = Mutex::new(None);

fn kod(ad: &str) -> Hata {
    Hata::Diger(format!("kayit:{ad}"))
}

/// Unguessable and safe inside an address · Tahmin edilemez, adres içinde güvenli
fn rastgele() -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(rand::random::<[u8; 32]>())
}

fn ozet(dogrulayici: &str) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(dogrulayici.as_bytes()))
}

pub fn iptal() {
    SIRA.fetch_add(1, Ordering::SeqCst);
    *SAYFA.lock().unwrap_or_else(|e| e.into_inner()) = None;
    // The password goes with it · Şifre de onunla gider
    *FORMUM.lock().unwrap_or_else(|e| e.into_inner()) = None;
}

fn kesildi(sira: u64) -> bool {
    SIRA.load(Ordering::SeqCst) != sira
}

fn uc(client: &Client, yol: &str) -> String {
    format!("{}/_matrix/client/v3/{yol}", client.homeserver().as_str().trim_end_matches('/'))
}

/// Steps we can walk through; a flow with any other one (a phone number, say) is not offered. The robot check and whatever else has a
/// page is done there. · Geçebildiğimiz adımlar; başka bir adım (telefon numarası gibi) içeren yol sunulmaz. Robot kontrolü ve sayfası
/// olan diğerleri orada yapılır.
fn asamalar(govde: &Value) -> Vec<Vec<String>> {
    let yazi = |a: &Value| a.as_str().map(str::to_owned);
    let akislar = govde["flows"].as_array().cloned().unwrap_or_default();
    akislar
        .iter()
        .filter_map(|f| f["stages"].as_array().map(|s| s.iter().filter_map(yazi).collect::<Vec<_>>()))
        .filter(|s| !s.iter().any(|a| a == "m.login.msisdn" || a == "m.login.application_service"))
        .collect()
}

const EPOSTA: &str = "m.login.email.identity";
const DAVET: &str = "m.login.registration_token";

/// The shortest way that fits what the person gave · Kişinin verdiklerine uyan en kısa yol
fn yolu_sec(yollar: &[Vec<String>], eposta: bool, davet: bool) -> Option<Vec<String>> {
    let uyan = |s: &&Vec<String>| (davet || !s.iter().any(|a| a == DAVET)) && (eposta || !s.iter().any(|a| a == EPOSTA));
    // An address that was given should end up on the account: it is what resets a forgotten password.
    // Verilen adres hesaba işlensin: unutulan şifreyi o sıfırlar.
    let sira = |s: &&Vec<String>| (eposta && !s.iter().any(|a| a == EPOSTA), s.len());
    yollar.iter().filter(uyan).min_by_key(sira).cloned()
}

fn yolu_anlat(yollar: &[Vec<String>]) -> KayitYolu {
    let kac = |ad: &str| yollar.iter().filter(|s| s.iter().any(|a| a == ad)).count();
    let eposta = match kac(EPOSTA) {
        0 => "yok",
        n if n == yollar.len() => "gerekli",
        _ => "istege_bagli",
    };
    KayitYolu { tur: if yollar.is_empty() { "kapali" } else { "form" }, eposta, davet_kodu: !yollar.is_empty() && kac(DAVET) == yollar.len() }
}

/// The server's own word for a refusal → a code the UI turns into a sentence · Sunucunun ret sözcüğü → arayüzün cümleye çevirdiği kod
fn ret(govde: &Value) -> Hata {
    kod(match govde["errcode"].as_str().unwrap_or_default() {
        "M_USER_IN_USE" | "M_EXCLUSIVE" => "ad_alinmis",
        "M_INVALID_USERNAME" => "ad_gecersiz",
        "M_WEAK_PASSWORD" | "M_PASSWORD_TOO_SHORT" => "sifre_zayif",
        "M_THREEPID_IN_USE" => "eposta_alinmis",
        "M_THREEPID_DENIED" => "eposta_kabul_yok",
        "M_LIMIT_EXCEEDED" => "cok_sik",
        "M_FORBIDDEN" => "kapali",
        _ => "sunucu",
    })
}

pub async fn yolu_ogren(sunucu: &str) -> Sonuc<KayitYolu> {
    let client = oturum::kesif_istemcisi(sunucu.trim()).await?;
    match client.oauth().server_metadata().await {
        // Without a way to introduce ourselves the page would refuse us. · Kendimizi tanıtamıyorsak sayfa bizi reddeder.
        Ok(m) => return Ok(KayitYolu { tur: if m.registration_endpoint.is_some() { "sayfa" } else { "kapali" }, eposta: "gerekli", davet_kodu: false }),
        Err(e) if e.is_not_supported() => {}
        Err(e) => return Err(Hata::Ag(e.to_string())),
    }
    let (_, g) = yolla(&client, &uc(&client, "register"), "application/json", "{}".into()).await?;
    let govde: Value = serde_json::from_slice(&g).map_err(|_| kod("sunucu"))?;
    Ok(yolu_anlat(&asamalar(&govde)))
}

/// Is somebody using this name already? Asked before the person fills in the rest. matrix.org has no answer to "is it free", but a public
/// profile gives it away. Any other reply counts as free: the server has the last word when the account is made.
/// Bu adı kullanan var mı? Kişi gerisini doldurmadan sorulur. matrix.org'un "boşta mı" sorusuna cevabı yok, ama açık profil bunu belli
/// eder. Başka her cevap boş sayılır: son sözü hesap açılırken sunucu söyler.
pub async fn ad_dolu(sunucu: &str, ad: &str) -> Sonuc<bool> {
    let sunucu = sunucu.trim();
    // Only what the screen lets through goes into the address. · Adrese yalnızca ekranın geçirdiği harfler girer.
    if ad.is_empty() || !ad.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b"._-".contains(&b)) || sunucu.contains('/') {
        return Ok(false);
    }
    let client = oturum::kesif_istemcisi(sunucu).await?;
    let adres = uc(&client, &format!("profile/@{ad}:{sunucu}"));
    let y = client.http_client().raw().get(adres).send().await.map_err(|e| Hata::Ag(e.to_string()))?;
    Ok(y.status().is_success())
}

// ---- 1. The server's own page · Sunucunun kendi sayfası ----

pub async fn sayfa_baslat(sunucu: &str) -> Sonuc<String> {
    iptal();
    let sira = SIRA.load(Ordering::SeqCst);
    let sunucu = sunucu.trim().to_owned();
    let client = oturum::kesif_istemcisi(&sunucu).await?;
    let m = client.oauth().server_metadata().await.map_err(|e| if e.is_not_supported() { kod("kapali") } else { Hata::Ag(e.to_string()) })?;
    let kayit_adresi = m.registration_endpoint.ok_or_else(|| kod("kapali"))?;
    let bilgi = json!({
        "application_type": "native",
        "client_name": "rubychat",
        "client_uri": EV,
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "redirect_uris": [DONUS],
        "token_endpoint_auth_method": "none",
    });
    let (iyi, g) = yolla(&client, kayit_adresi.as_str(), "application/json", bilgi.to_string()).await?;
    let kayitli: Kayitli = coz(iyi, &g)?;

    let s = Sayfa {
        client,
        sunucu,
        istemci_id: kayitli.client_id,
        cihaz_id: rastgele_cihaz(),
        belirtec_adresi: m.token_endpoint.to_string(),
        durum: rastgele(),
        dogrulayici: rastgele(),
    };
    let (kapsam, ozeti) = (cihaz_giris::kapsam(&s.cihaz_id), ozet(&s.dogrulayici));
    let mut adres = Url::parse(m.authorization_endpoint.as_str()).map_err(|_| kod("sunucu"))?;
    adres.query_pairs_mut().extend_pairs([
        ("response_type", "code"),
        ("client_id", s.istemci_id.as_str()),
        ("redirect_uri", DONUS),
        ("scope", kapsam.as_str()),
        ("state", s.durum.as_str()),
        ("code_challenge", ozeti.as_str()),
        ("code_challenge_method", "S256"),
        ("prompt", "create"),
    ]);
    let mut yer = SAYFA.lock().unwrap_or_else(|e| e.into_inner());
    if kesildi(sira) {
        return Err(Hata::Diger("iptal".into()));
    }
    *yer = Some(s);
    Ok(adres.into())
}

/// Takes the code out of the address the page came back with; `state` proves that it answers our own question.
/// Sayfanın döndüğü adresten kodu alır; `state`, bunun bizim sorumuzun cevabı olduğunu gösterir.
fn donusu_oku(adres: &str, durum: &str) -> Sonuc<String> {
    if !adres.starts_with(DONUS) {
        return Err(kod("sunucu"));
    }
    let url = Url::parse(adres).map_err(|_| kod("sunucu"))?;
    let al = |ad: &str| url.query_pairs().find(|(k, _)| k == ad).map(|(_, v)| v.into_owned());
    if al("state").as_deref() != Some(durum) {
        return Err(kod("sunucu"));
    }
    match (al("code"), al("error").as_deref()) {
        (Some(k), None) => Ok(k),
        (_, Some("access_denied")) => Err(Hata::Diger("ret".into())),
        _ => Err(kod("sunucu")),
    }
}

pub async fn sayfa_bitir(adres: &str) -> Sonuc<Onay> {
    let s = SAYFA.lock().unwrap_or_else(|e| e.into_inner()).take().ok_or_else(|| Hata::Diger("iptal".into()))?;
    let yetki = donusu_oku(adres, &s.durum)?;
    let govde = form(&[
        ("grant_type", "authorization_code"),
        ("code", &yetki),
        ("redirect_uri", DONUS),
        ("client_id", &s.istemci_id),
        ("code_verifier", &s.dogrulayici),
    ]);
    let (iyi, g) = yolla(&s.client, &s.belirtec_adresi, FORM, govde).await?;
    let belirtec: BelirtecYaniti = coz(iyi, &g)?;
    cihaz_giris::onay_kur(&s.client, s.sunucu, s.istemci_id, &s.cihaz_id, belirtec).await
}

// ---- 2. Our own form · Kendi formumuz ----

/// Our form in words of `/register` · `/register` diliyle formumuz
fn govde(f: &KayitIstegi, kimlik: Option<Value>) -> String {
    // `inhibit_login`: the account only; the ordinary login then opens the session in its real store.
    // `inhibit_login`: yalnızca hesap; oturumu sonra sıradan giriş, asıl deposunda açar.
    let mut g = json!({ "username": f.kullanici, "password": f.sifre, "inhibit_login": true });
    if let Some(k) = kimlik {
        g["auth"] = k;
    }
    g.to_string()
}

pub async fn form_baslat(istek: KayitIstegi) -> Sonuc<KayitAdimi> {
    iptal();
    let sira = SIRA.load(Ordering::SeqCst);
    let client = oturum::kesif_istemcisi(istek.sunucu.trim()).await?;
    let (iyi, g) = yolla(&client, &uc(&client, "register"), "application/json", govde(&istek, None)).await?;
    let y: Value = serde_json::from_slice(&g).map_err(|_| kod("sunucu"))?;
    if iyi {
        return Ok(KayitAdimi::Bitti { kullanici: istek.kullanici });
    }
    let yollar = asamalar(&y);
    let Some(oturum) = y["session"].as_str().filter(|_| !yollar.is_empty()) else { return Err(ret(&y)) };
    let dolu = |a: &Option<String>| a.as_deref().is_some_and(|a| !a.trim().is_empty());
    let sec = yolu_sec(&yollar, dolu(&istek.eposta), dolu(&istek.davet_kodu));
    let asamalar = sec.ok_or_else(|| kod(if dolu(&istek.davet_kodu) || !yolu_anlat(&yollar).davet_kodu { "eposta_gerek" } else { "davet_gerek" }))?;
    let f = Form { client, istek: istek.into(), asamalar, oturum: oturum.to_owned(), params: y["params"].clone(), bitenler: Vec::new(), eposta: None };
    ilerle(f, sira, false).await
}

/// The person did the step on the screen (ticked the terms, passed the robot check, tapped the link): go on.
/// Kişi ekrandaki adımı yaptı (şartları işaretledi, robot kontrolünü geçti, bağlantıya dokundu): sürdür.
pub async fn form_devam() -> Sonuc<KayitAdimi> {
    let sira = SIRA.load(Ordering::SeqCst);
    let f = FORMUM.lock().unwrap_or_else(|e| e.into_inner()).clone().ok_or_else(|| Hata::Diger("iptal".into()))?;
    ilerle(f, sira, true).await
}

fn belgeler(params: &Value) -> Vec<Belge> {
    let Some(p) = params["m.login.terms"]["policies"].as_object() else { return Vec::new() };
    let dil = if crate::dil::en() { "en" } else { "tr" };
    p.values()
        .filter_map(|b| {
            let b = b.as_object()?;
            // The text in our language, else English, else whatever there is · Dilimizdeki metin, yoksa İngilizcesi, o da yoksa ne varsa
            let d = b.get(dil).or_else(|| b.get("en")).or_else(|| b.values().find(|v| v.is_object()))?;
            let adres = d["url"].as_str().filter(|u| u.starts_with("https://"))?;
            Some(Belge { ad: d["name"].as_str().unwrap_or(adres).to_owned(), adres: adres.to_owned() })
        })
        .collect()
}

/// Sends every step that needs nobody, and stops at the first that needs the person. `yapti`: that one has just been done.
/// Kimseyi gerektirmeyen adımları yollar, kişiyi gerektiren ilkinde durur. `yapti`: o adım az önce yapıldı.
async fn ilerle(mut f: Form, sira: u64, mut yapti: bool) -> Sonuc<KayitAdimi> {
    // Each round ends a step or stops; the limit only guards against a server that never says "done".
    // Her tur bir adımı bitirir ya da durur; sınır yalnızca hiç "bitti" demeyen sunucuya karşıdır.
    for _ in 0..12 {
        let asama = f.asamalar.iter().find(|a| !f.bitenler.contains(a)).cloned();
        let oturum = f.oturum.clone();
        let kimlik = match asama.as_deref() {
            None => json!({ "session": oturum }),
            Some("m.login.dummy") => json!({ "type": "m.login.dummy", "session": oturum }),
            Some(DAVET) => json!({ "type": DAVET, "token": f.istek.davet_kodu.as_deref().unwrap_or_default().trim(), "session": oturum }),
            Some("m.login.terms") => {
                let b = belgeler(&f.params);
                if !yapti && !b.is_empty() {
                    return dur(f, sira, KayitAdimi::Sartlar { belgeler: b });
                }
                json!({ "type": "m.login.terms", "session": oturum })
            }
            Some(EPOSTA) => match &f.eposta {
                Some((sid, gizli)) if yapti => {
                    json!({ "type": EPOSTA, "session": oturum, "threepid_creds": { "sid": sid, "client_secret": gizli } })
                }
                Some(_) => return dur(f, sira, KayitAdimi::Eposta),
                None => {
                    let gizli = rastgele();
                    let istek = json!({ "client_secret": gizli, "email": f.istek.eposta.as_deref().unwrap_or_default().trim(), "send_attempt": 1 });
                    let (iyi, g) = yolla(&f.client, &uc(&f.client, "register/email/requestToken"), "application/json", istek.to_string()).await?;
                    let y: Value = serde_json::from_slice(&g).map_err(|_| kod("sunucu"))?;
                    let sid = y["sid"].as_str().filter(|_| iyi).ok_or_else(|| ret(&y))?;
                    f.eposta = Some((sid.to_owned(), gizli));
                    return dur(f, sira, KayitAdimi::Eposta);
                }
            },
            // The server keeps a page for every other step; what was done there is known by the session alone.
            // Sunucu öteki her adım için bir sayfa tutar; orada yapılan, yalnızca oturumdan bilinir.
            Some(_) if yapti => json!({ "session": oturum }),
            Some(diger) => {
                let mut adres = Url::parse(&uc(&f.client, "auth")).map_err(|_| kod("sunucu"))?;
                if let Ok(mut p) = adres.path_segments_mut() {
                    p.extend([diger, "fallback", "web"]);
                }
                adres.query_pairs_mut().append_pair("session", &oturum);
                return dur(f, sira, KayitAdimi::Sayfa { adres: adres.into() });
            }
        };
        let (iyi, g) = yolla(&f.client, &uc(&f.client, "register"), "application/json", govde(&f.istek, Some(kimlik))).await?;
        if kesildi(sira) {
            return Err(Hata::Diger("iptal".into()));
        }
        let y: Value = serde_json::from_slice(&g).map_err(|_| kod("sunucu"))?;
        if iyi {
            let kullanici = f.istek.kullanici.clone();
            iptal();
            return Ok(KayitAdimi::Bitti { kullanici });
        }
        if y["flows"].is_null() {
            return Err(ret(&y));
        }
        let biten: Vec<String> = y["completed"].as_array().into_iter().flatten().filter_map(|a| a.as_str().map(str::to_owned)).collect();
        // Nothing new was accepted: a wrong code is an error; a step not done yet is simply shown again.
        // Yeni bir şey kabul edilmedi: yanlış kod bir hatadır; daha yapılmamış adım ise yeniden gösterilir.
        if biten.len() <= f.bitenler.len() {
            match asama.as_deref() {
                Some(DAVET) => return Err(kod("davet_yanlis")),
                Some("m.login.dummy") | None => return Err(kod("sunucu")),
                _ if !yapti => return Err(kod("sunucu")),
                _ => {}
            }
        }
        f.bitenler = biten;
        if let Some(o) = y["session"].as_str() {
            f.oturum = o.to_owned();
        }
        yapti = false;
    }
    Err(kod("sunucu"))
}

fn dur(f: Form, sira: u64, adim: KayitAdimi) -> Sonuc<KayitAdimi> {
    let mut yer = FORMUM.lock().unwrap_or_else(|e| e.into_inner());
    if kesildi(sira) {
        return Err(Hata::Diger("iptal".into()));
    }
    *yer = Some(f);
    Ok(adim)
}

#[cfg(test)]
mod testler {
    use super::*;

    fn yollar(y: &[&[&str]]) -> Vec<Vec<String>> {
        y.iter().map(|s| s.iter().map(|a| a.to_string()).collect()).collect()
    }

    #[test]
    fn pkce_ozeti_standarttaki_ornekle_ayni() {
        // RFC 7636, appendix B · RFC 7636, ek B
        assert_eq!(ozet("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        assert_ne!(rastgele(), rastgele());
        assert_eq!(rastgele().len(), 43);
    }

    #[test]
    fn donus_yalnizca_kendi_sorumuza_uyarsa_okunur() {
        let a = |ek: &str| format!("{DONUS}?{ek}");
        assert_eq!(donusu_oku(&a("state=S&code=K"), "S").unwrap(), "K");
        assert!(donusu_oku(&a("state=baska&code=K"), "S").is_err());
        assert!(donusu_oku("https://kotu.example/?state=S&code=K", "S").is_err());
        assert!(matches!(donusu_oku(&a("state=S&error=access_denied"), "S"), Err(Hata::Diger(m)) if m == "ret"));
        assert!(donusu_oku(&a("state=S"), "S").is_err());
    }

    #[test]
    fn sunucunun_istedigine_gore_yol() {
        let y = yollar(&[&["m.login.recaptcha", EPOSTA]]);
        assert_eq!(yolu_anlat(&y), KayitYolu { tur: "form", eposta: "gerekli", davet_kodu: false });
        assert!(yolu_sec(&y, false, false).is_none());
        let y = yollar(&[&["m.login.dummy"], &[EPOSTA]]);
        assert_eq!(yolu_anlat(&y).eposta, "istege_bagli");
        assert_eq!(yolu_sec(&y, true, false).unwrap(), [EPOSTA]);
        assert_eq!(yolu_sec(&y, false, false).unwrap(), ["m.login.dummy"]);
        assert!(yolu_anlat(&yollar(&[&[DAVET, "m.login.dummy"]])).davet_kodu);
        assert_eq!(yolu_anlat(&[]).tur, "kapali");
    }

    #[test]
    fn telefon_isteyen_yol_sunulmaz() {
        let g = json!({ "flows": [{ "stages": ["m.login.msisdn"] }, { "stages": ["m.login.dummy"] }] });
        assert_eq!(asamalar(&g), yollar(&[&["m.login.dummy"]]));
        assert!(asamalar(&json!({ "errcode": "M_FORBIDDEN" })).is_empty());
    }

    #[test]
    fn sartlarin_yalnizca_guvenli_adresi_gosterilir() {
        let p = json!({ "m.login.terms": { "policies": {
            "a": { "version": "1", "en": { "name": "Terms", "url": "https://x.org/t" } },
            "b": { "version": "1", "en": { "name": "Kötü", "url": "javascript:alert(1)" } },
        } } });
        assert_eq!(belgeler(&p), [Belge { ad: "Terms".into(), adres: "https://x.org/t".into() }]);
    }
}
