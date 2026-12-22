//! In-app updates from GitHub Releases: the check, the verified download of the file this copy was installed from (paket.rs), and the
//! installation where the app can do it itself (Android, AppImage, Windows). The other Linux packages belong to the package manager.
//! GitHub Releases'tan uygulama içi güncelleme: denetim, bu kopyanın kurulduğu türden dosyanın doğrulanmış indirmesi (paket.rs) ve
//! uygulamanın kendisinin yapabildiği yerde kurulum (Android, AppImage, Windows). Öteki Linux paketleri paket yöneticisinindir.
//!
//! HTTP uses `matrix_sdk::reqwest`; SHA-256 uses GLib on Linux, `MessageDigest` on Android and `sha2` on Windows.
//! HTTP için `matrix_sdk::reqwest`; SHA-256 için Linux'ta GLib, Android'de `MessageDigest`, Windows'ta `sha2` kullanılır.

use std::{
    cmp::Ordering,
    io::{BufWriter, Write},
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering as AtomicOrdering},
        OnceLock,
    },
    time::{Duration, Instant},
};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

use crate::{
    dil::sec,
    hata::{Hata, Sonuc},
    paket::{self, Paket},
};

/// Real version of the app, with its prerelease part ("0.2.0-beta.1"). tauri.conf.json, Cargo.toml and package.json carry the same number
/// without that part: Android takes versionCode from it and refuses a lower one. surum.yml checks that they agree.
/// Uygulamanın gerçek sürümü, ön sürüm parçasıyla ("0.2.0-beta.1"). tauri.conf.json, Cargo.toml ve package.json aynı numarayı o parça
/// olmadan taşır: Android versionCode'u oradan alır ve düşüğünü kurmaz. Uyuştuklarını surum.yml denetler.
pub const SURUM: &str = "0.1.1";

const SURUMLER_URL: &str = "https://api.github.com/repos/Shuraimr/rubychat/releases?per_page=15";
const INDIRME_ONEKI: &str = "https://github.com/Shuraimr/rubychat/releases/download/";
const OLAY_ILERLEME: &str = "guncelleme-ilerleme";

static IPTAL: AtomicBool = AtomicBool::new(false);
static INDIRME_KILIDI: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Varlik {
    pub ad: String,
    pub url: String,
    pub boyut: u64,
    pub sha256: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct YayimlananSurum {
    pub surum: String,
    pub etiket: String,
    pub notlar: String,
    pub tarih: String,
    pub sayfa: String,
    /// The file for this kind of installation; a release may lack it. · Bu kurulum türünün dosyası; sürümde bulunmayabilir.
    pub dosya: Option<Varlik>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GuncellemeBilgisi {
    pub mevcut: String,
    pub yeni: Option<YayimlananSurum>,
    /// The running version itself, for its notes · Çalışan sürümün kendisi, notları için
    pub kurulu: Option<YayimlananSurum>,
    /// `Paket::ad` of this copy · Bu kopyanın `Paket::ad`ı
    pub paket: &'static str,
    /// What installs the downloaded file, without its path; None where the app does it itself. · İndirilen dosyayı kuran komut, yolu olmadan; uygulamanın kendisi kuruyorsa None.
    pub komut: Option<&'static str>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct IndirmeIlerleme {
    indirilen: u64,
    toplam: u64,
}

#[derive(Deserialize)]
struct GithubSurum {
    tag_name: String,
    draft: bool,
    prerelease: bool,
    body: Option<String>,
    published_at: Option<String>,
    html_url: String,
    #[serde(default)]
    assets: Vec<GithubVarlik>,
}

#[derive(Deserialize)]
struct GithubVarlik {
    name: String,
    browser_download_url: String,
    size: u64,
    digest: Option<String>,
}

/// Parsed semantic version with an optional prerelease pair like `("beta", 9)`.
/// `("beta", 9)` gibi isteğe bağlı ön sürüm çifti içeren ayrıştırılmış anlamsal sürüm.
#[derive(Debug, Clone, PartialEq, Eq)]
struct Surum {
    major: u64,
    minor: u64,
    patch: u64,
    on_surum: Option<(String, u64)>,
}

impl Surum {
    fn ayristir(metin: &str) -> Option<Self> {
        let s = metin.trim();
        let s = s.strip_prefix('v').or_else(|| s.strip_prefix('V')).unwrap_or(s);
        let (cekirdek, ek) = match s.split_once('-') {
            Some((c, e)) => (c, Some(e)),
            None => (s, None),
        };
        let mut parcalar = cekirdek.split('.');
        let major = parcalar.next()?.parse::<u64>().ok()?;
        let minor = parcalar.next()?.parse::<u64>().ok()?;
        let patch = parcalar.next()?.parse::<u64>().ok()?;
        if parcalar.next().is_some() {
            return None;
        }
        let on_surum = match ek {
            None => None,
            Some(e) => {
                if e.is_empty() {
                    return None;
                }
                match e.split_once('.') {
                    Some((ad, no_str)) => {
                        if ad.is_empty() {
                            return None;
                        }
                        let no = no_str.parse::<u64>().ok()?;
                        Some((ad.to_ascii_lowercase(), no))
                    }
                    None => Some((e.to_ascii_lowercase(), 0)),
                }
            }
        };
        Some(Self { major, minor, patch, on_surum })
    }
}

impl Ord for Surum {
    fn cmp(&self, other: &Self) -> Ordering {
        (self.major, self.minor, self.patch)
            .cmp(&(other.major, other.minor, other.patch))
            .then_with(|| match (&self.on_surum, &other.on_surum) {
                // Same core: stable outranks any prerelease; two prereleases compare name then number numerically.
                // Aynı çekirdekte kararlı, ön sürümden büyüktür; iki ön sürüm önce ad sonra sayısal no ile karşılaştırılır.
                (None, None) => Ordering::Equal,
                (None, Some(_)) => Ordering::Greater,
                (Some(_), None) => Ordering::Less,
                (Some((a_ad, a_no)), Some((b_ad, b_no))) => a_ad.cmp(b_ad).then_with(|| a_no.cmp(b_no)),
            })
    }
}

impl PartialOrd for Surum {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

/// Validates a 64-character hex SHA-256 digest and normalizes it to lowercase.
/// 64 karakterlik onaltılık SHA-256 özetini doğrular ve küçük harfe çevirir.
fn gecerli_sha256(metin: &str) -> Option<String> {
    let s = metin.trim();
    if s.len() == 64 && s.bytes().all(|b| b.is_ascii_hexdigit()) {
        Some(s.to_ascii_lowercase())
    } else {
        None
    }
}

/// Extracts hex SHA-256 from GitHub's `digest` field (`"sha256:<hex>"`).
/// GitHub'ın `digest` alanından (`"sha256:<hex>"`) onaltılık SHA-256 özetini çıkarır.
fn digest_sha256(deger: &str) -> Option<String> {
    let s = deger.trim();
    let (on, kalan) = s.split_once(':')?;
    if !on.eq_ignore_ascii_case("sha256") {
        return None;
    }
    gecerli_sha256(kalan)
}

/// Fallback SHA-256 parser for release notes (`APK: `<64 hex>`` / `Flatpak: `<64 hex>``) without pulling in a regex crate.
/// Regex crate eklemeden sürüm notlarından (`APK: `<64 hex>`` / `Flatpak: `<64 hex>``) yedek SHA-256 ayrıştırıcısı.
fn notlardan_sha256(notlar: &str, etiket: &str) -> Option<String> {
    let aranan = format!("{etiket}:");
    for satir in notlar.lines() {
        let temiz = satir
            .trim()
            .trim_start_matches(['-', '*', '•'])
            .trim();
        if temiz.len() <= aranan.len() {
            continue;
        }
        let Some((bas, devam)) = temiz.split_at_checked(aranan.len()) else {
            continue;
        };
        if !bas.eq_ignore_ascii_case(&aranan) {
            continue;
        }
        let kalan = devam.trim_start();
        let aday = if let Some(ic) = kalan.strip_prefix('`') {
            ic.split('`').next().unwrap_or("")
        } else {
            kalan.split_whitespace().next().unwrap_or("")
        };
        if let Some(ozet) = gecerli_sha256(aday) {
            return Some(ozet);
        }
    }
    None
}

fn varlik_yap(v: &GithubVarlik, notlar: &str, not_etiket: &str) -> Varlik {
    let sha256 = v
        .digest
        .as_deref()
        .and_then(digest_sha256)
        .or_else(|| notlardan_sha256(notlar, not_etiket));
    Varlik {
        ad: v.name.clone(),
        url: v.browser_download_url.clone(),
        boyut: v.size,
        sha256,
    }
}

/// Only GitHub Releases of this repo may be downloaded, and file names cannot traverse paths.
/// Yalnızca bu deponun GitHub Releases indirmeleri kabul edilir ve dosya adları yol geçişi yapamaz.
fn indirme_dogrula(url: &str, ad: &str) -> Sonuc<()> {
    if !url.starts_with(INDIRME_ONEKI) {
        return Err(Hata::Diger(sec("güvenilmeyen indirme adresi", "untrusted download address").into()));
    }
    let ayrisik = url::Url::parse(url).map_err(|_| Hata::Diger(sec("geçersiz indirme adresi", "invalid download address").into()))?;
    if ayrisik.scheme() != "https"
        || ayrisik.host_str() != Some("github.com")
        || !ayrisik.path().starts_with("/Shuraimr/rubychat/releases/download/")
        || ayrisik.path().contains("..")
    {
        return Err(Hata::Diger(sec("güvenilmeyen indirme adresi", "untrusted download address").into()));
    }
    let ad_gecerli = !ad.is_empty()
        && !ad.contains("..")
        && ad.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-'))
        && [".apk", ".flatpak", ".AppImage", ".deb", ".rpm", "-setup.exe"].iter().any(|son| ad.ends_with(son));
    if !ad_gecerli {
        return Err(Hata::Diger(sec("geçersiz dosya adı", "invalid file name").into()));
    }
    Ok(())
}

/// Real app version string for the UI (including prerelease tags like `0.1.0-beta.9`).
/// Arayüz için gerçek uygulama sürümü (`0.1.0-beta.9` gibi ön sürüm etiketleriyle).
#[tauri::command]
pub fn uygulama_surumu() -> &'static str {
    SURUM
}

/// What the interface shows of a release · Bir sürümden arayüzde gösterilenler
fn yayimlanan(r: GithubSurum, tur: Paket) -> YayimlananSurum {
    let notlar = r.body.unwrap_or_default();
    let etiket = r.tag_name.trim();
    let surum = etiket.strip_prefix('v').or_else(|| etiket.strip_prefix('V')).unwrap_or(etiket).to_owned();
    let dosya = tur.dosya_sonu().and_then(|son| r.assets.iter().find(|v| v.name.ends_with(son))).map(|v| varlik_yap(v, &notlar, tur.ad()));
    YayimlananSurum { surum, etiket: r.tag_name, notlar, tarih: r.published_at.unwrap_or_default(), sayfa: r.html_url, dosya }
}

/// (the newest release after `mevcut`, the release of `mevcut` itself) · (`mevcut`tan sonraki en yeni sürüm, `mevcut`un kendi sürümü)
fn ayikla(liste: Vec<GithubSurum>, mevcut: &Surum, beta: bool, tur: Paket) -> (Option<YayimlananSurum>, Option<YayimlananSurum>) {
    let mut en_yeni: Option<(Surum, GithubSurum)> = None;
    let mut kurulu = None;
    for kayit in liste.into_iter().filter(|k| !k.draft) {
        let Some(s) = Surum::ayristir(&kayit.tag_name) else { continue };
        if s == *mevcut {
            kurulu = Some(yayimlanan(kayit, tur));
            continue;
        }
        let sunulur = beta || !(kayit.prerelease || s.on_surum.is_some());
        if sunulur && s > *mevcut && en_yeni.as_ref().is_none_or(|(eski, _)| s > *eski) {
            en_yeni = Some((s, kayit));
        }
    }
    (en_yeni.map(|(_, k)| yayimlanan(k, tur)), kurulu)
}

/// Checks GitHub Releases for a version newer than `SURUM`.
/// `SURUM`'dan daha yeni bir sürüm için GitHub Releases'ı denetler.
#[tauri::command]
pub async fn guncelleme_denetle(beta: bool) -> Sonuc<GuncellemeBilgisi> {
    let istemci = matrix_sdk::reqwest::Client::builder()
        .user_agent("rubychat")
        .timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| Hata::Ag(e.to_string()))?;

    let yanit = istemci
        .get(SURUMLER_URL)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| Hata::Ag(e.to_string()))?;

    if !yanit.status().is_success() {
        return Err(Hata::Ag(format!("GitHub HTTP {}", yanit.status().as_u16())));
    }

    let bayt = yanit.bytes().await.map_err(|e| Hata::Ag(e.to_string()))?;
    let liste: Vec<GithubSurum> = serde_json::from_slice(&bayt).map_err(|e| Hata::Ag(e.to_string()))?;

    let mevcut = Surum::ayristir(SURUM).ok_or_else(|| Hata::Diger(sec("mevcut sürüm ayrıştırılamadı", "the current version could not be read").into()))?;
    let tur = paket::tur();
    let (yeni, kurulu) = ayikla(liste, &mevcut, beta, tur);
    Ok(GuncellemeBilgisi { mevcut: SURUM.to_owned(), yeni, kurulu, paket: tur.ad(), komut: tur.kurma_komutu() })
}

/// SHA-256 with what each platform already has · Her platformda zaten olanla SHA-256
fn dosya_sha256(yol: &std::path::Path) -> Sonuc<String> {
    if cfg!(target_os = "android") {
        let s = yol.to_string_lossy();
        return crate::android_jni::guncelleme_sha256(&s)
            .map(|h| h.to_ascii_lowercase())
            .map_err(Hata::Depolama);
    }
    #[cfg(target_os = "linux")]
    {
        use std::io::Read;
        use webkit2gtk::glib::{Checksum, ChecksumType};
        let mut f = std::fs::File::open(yol)?;
        let mut ozet = Checksum::new(ChecksumType::Sha256)
            .ok_or_else(|| Hata::Diger(sec("SHA-256 başlatılamadı", "SHA-256 could not be started").into()))?;
        let mut tampon = [0u8; 64 * 1024];
        loop {
            let n = f.read(&mut tampon)?;
            if n == 0 {
                break;
            }
            ozet.update(&tampon[..n]);
        }
        ozet.string()
            .map(|s| s.to_string().to_ascii_lowercase())
            .ok_or_else(|| Hata::Diger(sec("SHA-256 hesaplanamadı", "SHA-256 could not be computed").into()))
    }
    #[cfg(windows)]
    {
        use sha2::{Digest, Sha256};
        let mut ozet = Sha256::new();
        std::io::copy(&mut std::fs::File::open(yol)?, &mut ozet)?;
        Ok(ozet.finalize().iter().map(|b| format!("{b:02x}")).collect())
    }
    #[cfg(not(any(target_os = "linux", windows)))]
    {
        let _ = yol;
        Err(Hata::Diger(sec("bu platformda özet doğrulama desteklenmiyor", "checksum verification is not supported on this platform").into()))
    }
}

/// A file the app installs itself goes to its own cache; one the user installs goes where they can find it.
/// Uygulamanın kendisinin kurduğu dosya kendi önbelleğine, kullanıcının kuracağı dosya bulabileceği yere iner.
fn hedef_klasor(app: &AppHandle) -> Sonuc<PathBuf> {
    if paket::tur().kendi_kurar() {
        Ok(app.path().app_cache_dir()?.join("guncelleme"))
    } else {
        Ok(app.path().download_dir()?)
    }
}

/// Streams a release asset to a `.part` file, emits progress, verifies SHA-256, and atomically renames it into place.
/// Sürüm varlığını `.part` dosyasına akışla indirir, ilerleme yayınlar, SHA-256'yı doğrular ve yerine yeniden adlandırır.
#[tauri::command]
pub async fn guncelleme_indir(app: AppHandle, url: String, ad: String, sha256: Option<String>) -> Sonuc<String> {
    indirme_dogrula(&url, &ad)?;
    let beklenen = match sha256 {
        None => return Err(Hata::Diger(sec("özet yok, güvenli değil", "there is no checksum, so it is not safe").into())),
        Some(s) => gecerli_sha256(&s).ok_or_else(|| Hata::Diger(sec("özet yok, güvenli değil", "there is no checksum, so it is not safe").into()))?,
    };

    let kilit = INDIRME_KILIDI.get_or_init(|| tokio::sync::Mutex::new(()));
    let _bekci = kilit
        .try_lock()
        .map_err(|_| Hata::Diger(sec("indirme zaten sürüyor", "the download is already running").into()))?;

    IPTAL.store(false, AtomicOrdering::SeqCst);

    let klasor = hedef_klasor(&app)?;
    let gecici = klasor.join(format!("{ad}.part"));
    let hedef = klasor.join(&ad);

    let istemci = matrix_sdk::reqwest::Client::builder()
        .user_agent("rubychat")
        .connect_timeout(Duration::from_secs(15))
        .build()
        .map_err(|e| Hata::Ag(e.to_string()))?;

    let mut yanit = istemci
        .get(&url)
        .send()
        .await
        .map_err(|e| Hata::Ag(e.to_string()))?;

    if !yanit.status().is_success() {
        return Err(Hata::Ag(format!("{} HTTP {}", sec("indirme", "download"), yanit.status().as_u16())));
    }

    let toplam = yanit.content_length().unwrap_or(0);
    let _ = app.emit(OLAY_ILERLEME, IndirmeIlerleme { indirilen: 0, toplam });

    // Write on a dedicated blocking task because `tokio` is compiled without its `fs` feature.
    // `tokio` `fs` özelliği olmadan derlendiği için dosya yazımı ayrı bir blocking görevinde yapılır.
    let (tx, mut rx) = tokio::sync::mpsc::channel::<Vec<u8>>(8);
    let gecici_yaz = gecici.clone();
    let yazici = tokio::task::spawn_blocking(move || -> std::io::Result<()> {
        if let Some(ust) = gecici_yaz.parent() {
            std::fs::create_dir_all(ust)?;
        }
        let mut cikis = BufWriter::new(std::fs::File::create(&gecici_yaz)?);
        while let Some(parca) = rx.blocking_recv() {
            cikis.write_all(&parca)?;
        }
        cikis.flush()?;
        Ok(())
    });

    let mut indirilen: u64 = 0;
    let mut son_yayin = Instant::now();
    let mut son_yuzde: u64 = 0;
    let mut akis_hatasi: Option<Hata> = None;

    loop {
        if IPTAL.load(AtomicOrdering::SeqCst) {
            akis_hatasi = Some(Hata::Diger("iptal".into()));
            break;
        }
        match tokio::time::timeout(Duration::from_secs(30), yanit.chunk()).await {
            Ok(Ok(Some(parca))) => {
                if IPTAL.load(AtomicOrdering::SeqCst) {
                    akis_hatasi = Some(Hata::Diger("iptal".into()));
                    break;
                }
                indirilen = indirilen.saturating_add(parca.len() as u64);
                if tx.send(parca.to_vec()).await.is_err() {
                    akis_hatasi = Some(Hata::Depolama(sec("dosya yazılamadı", "the file could not be written").into()));
                    break;
                }
                let yuzde = if toplam > 0 { indirilen.saturating_mul(100) / toplam } else { 0 };
                if son_yayin.elapsed() >= Duration::from_millis(150) || (toplam > 0 && yuzde > son_yuzde) {
                    son_yayin = Instant::now();
                    son_yuzde = yuzde;
                    let _ = app.emit(OLAY_ILERLEME, IndirmeIlerleme { indirilen, toplam });
                }
            }
            Ok(Ok(None)) => break,
            Ok(Err(e)) => {
                akis_hatasi = Some(Hata::Ag(e.to_string()));
                break;
            }
            Err(_) => {
                akis_hatasi = Some(Hata::Ag(sec("indirme zaman aşımına uğradı", "the download timed out").into()));
                break;
            }
        }
    }

    // Close the channel first so the blocking writer flushes and drops the file handle before any remove/read.
    // Önce kanalı kapat ki blocking yazıcı boşaltıp dosya tutamacını silme/okumadan önce bıraksın.
    drop(tx);
    let yazma_sonucu = yazici.await;

    if let Some(hata) = akis_hatasi {
        let _ = std::fs::remove_file(&gecici);
        return Err(hata);
    }
    match yazma_sonucu {
        Ok(Ok(())) => {}
        Ok(Err(e)) => {
            let _ = std::fs::remove_file(&gecici);
            return Err(e.into());
        }
        Err(e) => {
            let _ = std::fs::remove_file(&gecici);
            return Err(Hata::Depolama(e.to_string()));
        }
    }

    let _ = app.emit(OLAY_ILERLEME, IndirmeIlerleme { indirilen, toplam });

    // Verify digest BEFORE renaming so an unverified file never takes the final name.
    // Doğrulanmamış bir dosya asla son adı almasın diye özeti yeniden adlandırmadan ÖNCE denetle.
    let gecici_ozet = gecici.clone();
    let hesaplanan = tokio::task::spawn_blocking(move || dosya_sha256(&gecici_ozet))
        .await
        .map_err(|e| Hata::Depolama(e.to_string()))?;

    let hesaplanan = match hesaplanan {
        Ok(h) => h,
        Err(e) => {
            let _ = std::fs::remove_file(&gecici);
            return Err(e);
        }
    };

    if hesaplanan != beklenen {
        let _ = std::fs::remove_file(&gecici);
        return Err(Hata::Diger(sec("özet eşleşmedi", "the checksum does not match").into()));
    }

    if IPTAL.load(AtomicOrdering::SeqCst) {
        let _ = std::fs::remove_file(&gecici);
        return Err(Hata::Diger("iptal".into()));
    }

    let gecici_tasi = gecici.clone();
    let hedef_tasi = hedef.clone();
    let tasima = tokio::task::spawn_blocking(move || std::fs::rename(&gecici_tasi, &hedef_tasi))
        .await
        .map_err(|e| Hata::Depolama(e.to_string()))?;
    if let Err(e) = tasima {
        let _ = std::fs::remove_file(&gecici);
        return Err(e.into());
    }

    Ok(hedef.to_string_lossy().into_owned())
}

/// Signals an in-flight download to stop and delete its `.part` file.
/// Süren indirmeye durup `.part` dosyasını silmesi için işaret verir.
#[tauri::command]
pub fn guncelleme_iptal() {
    IPTAL.store(true, AtomicOrdering::SeqCst);
}

/// Whether the app is allowed to launch APK installs (always true on Linux desktop).
/// Uygulamanın APK kurulumu başlatma izni olup olmadığı (Linux masaüstünde her zaman true).
#[tauri::command]
pub fn guncelleme_izin_var() -> bool {
    if cfg!(target_os = "android") {
        crate::android_jni::guncelleme_izin_var()
    } else {
        true
    }
}

/// Opens Android's "install unknown apps" settings screen for rubychat.
/// Android'de rubychat için "bilinmeyen uygulamaları yükle" ayar ekranını açar.
#[tauri::command]
pub fn guncelleme_izin_ac() -> Sonuc<()> {
    if cfg!(target_os = "android") {
        crate::android_jni::guncelleme_izin_ac().map_err(Hata::Diger)
    } else {
        Err(Hata::Diger("yalnızca Android".into()))
    }
}

/// Installs the verified file inside our update cache: Android's own installer, the Windows one, or the AppImage takes the old one's place.
/// The last two close the app and open the new version.
/// Güncelleme önbelleğimizdeki doğrulanmış dosyayı kurar: Android'in kendi yükleyicisi, Windows kurucusu ya da AppImage eskisinin yerini
/// alır. Son ikisi uygulamayı kapatıp yeni sürümü açar.
#[tauri::command]
pub async fn guncelleme_kur(app: AppHandle, yol: String) -> Sonuc<bool> {
    let tur = paket::tur();
    let Some(son) = tur.dosya_sonu().filter(|_| tur.kendi_kurar()) else {
        return Err(Hata::Diger("bu paket komutla kurulur".into()));
    };
    let kok = std::fs::canonicalize(hedef_klasor(&app)?)
        .map_err(|_| Hata::Diger(sec("güncelleme klasörü bulunamadı", "the update folder was not found").into()))?;
    let dosya = std::fs::canonicalize(&yol)
        .map_err(|_| Hata::Diger(sec("güncelleme dosyası bulunamadı", "the update file was not found").into()))?;
    // Refuse anything outside our own update cache folder: a caller must not get arbitrary files installed or run.
    // Kendi güncelleme önbellek klasörümüz dışındakileri reddet: çağıran rastgele dosya kurduramamalı ya da çalıştıramamalı.
    if !dosya.starts_with(&kok) || !dosya.to_string_lossy().ends_with(son) {
        return Err(Hata::Diger(sec("geçersiz güncelleme yolu", "invalid update path").into()));
    }
    if tur == Paket::Apk {
        return crate::android_jni::guncelleme_kur(&dosya.to_string_lossy()).map_err(Hata::Diger);
    }
    #[cfg(target_os = "linux")]
    {
        let yeni = tokio::task::spawn_blocking(move || appimage_degistir(&dosya)).await.map_err(|e| Hata::Depolama(e.to_string()))??;
        kapaninca_ac(&yeni)?;
        crate::arka_plan::uygulamadan_cik(app);
    }
    #[cfg(windows)]
    {
        // The installer stops a copy that still runs, so the databases are closed before it starts. · Kurucu hâlâ çalışan kopyayı durdurur; bu yüzden veritabanları o başlamadan kapatılır.
        let client = app.state::<crate::durum::AppState>().oturum.read().await.as_ref().map(|o| o.client.clone());
        if let Some(c) = client {
            crate::matrix::oturum::dosyalari_birak(&c).await;
        }
        // /P: progress only, no questions · /R: open rubychat afterwards · /UPDATE: keep the shortcuts as they are.
        // /P: yalnızca ilerleme, soru yok · /R: sonra rubychat'i aç · /UPDATE: kısayollara dokunma.
        std::process::Command::new(&yol).args(["/P", "/R", "/UPDATE"]).spawn()?;
        crate::arka_plan::uygulamadan_cik(app);
    }
    Ok(true)
}

/// The new file takes the old one's name, so shortcuts and the autostart entry stay right. Returns that path.
/// Yeni dosya eskisinin adını alır; kısayollar ve otomatik başlatma kaydı doğru kalır. O yolu döndürür.
#[cfg(target_os = "linux")]
fn appimage_degistir(yeni: &std::path::Path) -> Sonuc<PathBuf> {
    use std::os::unix::fs::PermissionsExt;
    let eski = paket::appimage_yolu().ok_or_else(|| Hata::Diger("AppImage yolu yok".into()))?;
    let eski = std::fs::canonicalize(eski)?;
    let ad = eski.file_name().unwrap_or_default().to_string_lossy().into_owned();
    // Beside the old one first: a rename inside one folder cannot stop halfway. · Önce eskisinin yanına: aynı klasör içinde yeniden adlandırma yarıda kalamaz.
    let ara = eski.with_file_name(format!(".{ad}.yeni"));
    let sonuc = std::fs::copy(yeni, &ara)
        .and_then(|_| std::fs::set_permissions(&ara, std::fs::Permissions::from_mode(0o755)))
        .and_then(|()| std::fs::rename(&ara, &eski));
    if let Err(e) = sonuc {
        let _ = std::fs::remove_file(&ara);
        let klasor = eski.parent().unwrap_or(&eski).display();
        return Err(Hata::Depolama(format!("{} ({klasor}): {e}", sec("AppImage'ın bulunduğu klasöre yazılamadı", "could not write to the AppImage's folder"))));
    }
    let _ = std::fs::remove_file(yeni);
    Ok(eski)
}

/// Opens the program once this process is gone: until then the running copy would answer for it.
/// Programı bu süreç bitince açar: o zamana dek onun yerine çalışan kopya yanıt verirdi.
#[cfg(target_os = "linux")]
fn kapaninca_ac(program: &std::path::Path) -> std::io::Result<()> {
    use std::{os::unix::process::CommandExt, process::Stdio};
    let mut k = std::process::Command::new("/bin/sh");
    k.args(["-c", r#"while kill -0 "$1" 2>/dev/null; do sleep 0.2; done; exec "$2""#, "sh"])
        .arg(std::process::id().to_string())
        .arg(program)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .process_group(0);
    paket::disari_ortami(&mut k);
    k.spawn().map(|_| ())
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn surum_siralamasi() {
        let b9 = Surum::ayristir("v0.1.0-beta.9").unwrap();
        let b10 = Surum::ayristir("0.1.0-beta.10").unwrap();
        let rc1 = Surum::ayristir("v0.1.0-rc.1").unwrap();
        let kararli = Surum::ayristir("0.1.0").unwrap();
        let sonraki = Surum::ayristir("0.2.0-alpha.1").unwrap();

        assert!(b10 > b9, "beta.10 sayısal olarak beta.9'dan büyük olmalı");
        assert!(rc1 > b10, "rc > beta");
        assert!(kararli > rc1, "kararlı sürüm ön sürümden büyük olmalı");
        assert!(sonraki > kararli, "çekirdek sürüm farkı önce gelir");
        assert_eq!(Surum::ayristir("v0.1.0-beta.9"), Surum::ayristir("0.1.0-beta.9"));
    }

    #[test]
    fn surum_secimi() {
        let ayir = |etiketler: &[&str], mevcut: &str, beta: bool| {
            let liste: Vec<GithubSurum> = etiketler
                .iter()
                .map(|e| {
                    let taslak = e.starts_with('?');
                    let json = serde_json::json!({
                        "tag_name": e.trim_start_matches('?'), "draft": taslak, "prerelease": e.contains('-'),
                        "body": "notlar", "published_at": null, "html_url": "https://github.com/Shuraimr/rubychat",
                    });
                    serde_json::from_value(json).unwrap()
                })
                .collect();
            let (yeni, kurulu) = ayikla(liste, &Surum::ayristir(mevcut).unwrap(), beta, Paket::Deb);
            (yeni.map(|s| s.surum), kurulu.map(|s| s.surum))
        };
        let b = |s: &str| Some(s.to_owned());
        assert_eq!(ayir(&["v0.1.0-beta.9", "v0.1.0-beta.10", "deneme"], "0.1.0-beta.9", true), (b("0.1.0-beta.10"), b("0.1.0-beta.9")));
        assert_eq!(ayir(&["v0.1.0-beta.9", "v0.1.0-beta.8"], "0.1.0-beta.9", true), (None, b("0.1.0-beta.9")));
        assert_eq!(ayir(&["?v0.2.0", "v0.1.1"], "0.1.0", true), (b("0.1.1"), None), "taslak sunulmaz");
        assert_eq!(ayir(&["v0.2.0-beta.1", "v0.1.1"], "0.1.0", false), (b("0.1.1"), None), "beta istenmedi");
        for beta in [true, false] {
            assert_eq!(ayir(&["v0.1.0", "v0.1.0-beta.17"], "0.1.0-beta.17", beta), (b("0.1.0"), b("0.1.0-beta.17")), "beta'dan çıkış");
            assert_eq!(ayir(&["v0.1.0", "v0.1.0-beta.17"], "0.1.0", beta), (None, b("0.1.0")), "beta'ya geri dönülmez");
        }
    }

    #[test]
    fn her_kurulum_kendi_dosyasini_gorur() {
        let ozet = "a".repeat(64);
        let adlar = ["rubychat-0.2.0.apk", "rubychat-0.2.0-x86_64.flatpak", "rubychat-0.2.0-x86_64.AppImage", "rubychat-0.2.0-amd64.deb", "rubychat-0.2.0-x86_64.rpm", "rubychat-0.2.0-x64-setup.exe"];
        let dosyalar: Vec<_> = adlar
            .iter()
            .map(|a| serde_json::json!({ "name": a, "browser_download_url": format!("{INDIRME_ONEKI}v0.2.0/{a}"), "size": 1, "digest": format!("sha256:{ozet}") }))
            .collect();
        let bul = |tur: Paket| {
            let r = serde_json::json!({ "tag_name": "v0.2.0", "draft": false, "prerelease": false, "body": "", "published_at": null, "html_url": "", "assets": dosyalar });
            let (yeni, _) = ayikla(vec![serde_json::from_value(r).unwrap()], &Surum::ayristir("0.1.1").unwrap(), false, tur);
            yeni.unwrap().dosya
        };
        for (tur, ad) in [Paket::Apk, Paket::Flatpak, Paket::AppImage, Paket::Deb, Paket::Rpm, Paket::Kurucu].into_iter().zip(adlar) {
            let v = bul(tur).unwrap();
            assert_eq!((v.ad.as_str(), v.sha256.as_deref()), (ad, Some(ozet.as_str())));
            assert!(indirme_dogrula(&v.url, &v.ad).is_ok(), "{ad}");
        }
        assert!(bul(Paket::Diger).is_none());
    }

    #[test]
    fn gecersiz_surumler() {
        assert!(Surum::ayristir("").is_none());
        assert!(Surum::ayristir("0.1").is_none());
        assert!(Surum::ayristir("0.1.0.1").is_none());
        assert!(Surum::ayristir("0.1.0-beta.abc").is_none());
        assert!(Surum::ayristir("0.1.0-").is_none());
    }

    #[test]
    fn sha256_ayristirma() {
        let hex_apk = "A".repeat(64);
        let hex_fp = "0123456789abcdef".repeat(4);
        let notlar = format!("Değişiklikler\n- APK: `{hex_apk}`\nFlatpak: `{hex_fp}`\n");
        assert_eq!(notlardan_sha256(&notlar, "APK"), Some("a".repeat(64)));
        assert_eq!(notlardan_sha256(&notlar, "Flatpak"), Some(hex_fp.clone()));
        assert_eq!(digest_sha256(&format!("sha256:{hex_apk}")), Some("a".repeat(64)));
        assert_eq!(digest_sha256("md5:1234"), None);
    }

    #[test]
    fn indirme_guvenlik_denetimi() {
        assert!(indirme_dogrula(
            "https://github.com/Shuraimr/rubychat/releases/download/v0.1.0-beta.10/rubychat.apk",
            "rubychat-0.1.0-beta.10.apk"
        )
        .is_ok());
        assert!(indirme_dogrula("https://example.com/rubychat.apk", "rubychat.apk").is_err());
        assert!(indirme_dogrula(
            "https://github.com/Shuraimr/rubychat/releases/download/v1/a.apk",
            "../kotu.apk"
        )
        .is_err());
        assert!(indirme_dogrula(
            "https://github.com/Shuraimr/rubychat/releases/download/v1/a.sh",
            "betik.sh"
        )
        .is_err());
    }
}
