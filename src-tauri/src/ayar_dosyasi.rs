//! The settings file (`config.toml`) and the theme files beside it (`themes/*.toml`): finding, reading, making the first one, and noticing when it is
//! saved. What is IN them is the interface's business (src/lib/ayarDosyasi/); here they are only text.
//! Where: the system's own settings folder, `rubychat` inside it. In a Flatpak that is the app's own folder under `~/.var/app`. It asks for no
//! permission on `~/.config`, because Flatpak refuses to self-update to a version that wants more permissions than the installed one. Whoever
//! grants `~/.config/rubychat` themselves gets the file from there.
//! Ayar dosyası (`config.toml`) ve yanındaki tema dosyaları (`themes/*.toml`): bulmak, okumak, ilkini yapmak, kaydedildiğini fark etmek. İÇLERİNDE ne
//! olduğu arayüzün işidir (src/lib/ayarDosyasi/); burada yalnızca metindirler.
//! Yeri: sistemin ayar klasörü, içinde `rubychat`. Flatpak'ta bu, uygulamanın `~/.var/app` altındaki kendi klasörüdür. `~/.config` için izin
//! istemez; çünkü Flatpak, kurulu olandan fazla izin isteyen sürüme kendiliğinden güncellemeyi reddeder. `~/.config/rubychat` iznini kendisi
//! verenin dosyası oradan okunur.

use std::{
    fs,
    io::{ErrorKind, Read, Write},
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

use tauri::{AppHandle, Emitter, Manager};

use crate::{
    hata::{Hata, Sonuc},
    tipler::{AyarDosyasi, TemaDosyasi},
};

const DOSYA: &str = "config.toml";
const TEMALAR: &str = "themes";
/// Far more than anybody writes by hand; a wrong link to something huge must not fill the memory.
/// Elle yazılandan çok daha fazla; dev bir şeye giden yanlış bir bağlantı belleği doldurmamalı.
const EN_COK_BAYT: u64 = 128 * 1024;
const EN_COK_TEMA_BAYT: u64 = 16 * 1024;
const EN_COK_TEMA: usize = 64;

/// None = this platform has no such folder (phones). · None = bu platformda böyle bir klasör yok (telefon).
fn klasor(app: &AppHandle) -> Option<PathBuf> {
    if cfg!(mobile) {
        return None;
    }
    #[cfg(target_os = "linux")]
    if crate::paket::flatpak_mi() {
        let disaridaki = std::env::var_os("HOST_XDG_CONFIG_HOME")
            .map(PathBuf::from)
            .filter(|y| y.is_absolute())
            .or_else(|| std::env::var_os("HOME").map(|ev| PathBuf::from(ev).join(".config")))
            .map(|y| y.join("rubychat"));
        if let Some(y) = disaridaki.filter(|y| y.is_dir()) {
            return Some(y);
        }
    }
    app.path().config_dir().ok().map(|y| y.join("rubychat"))
}

/// None = not there. Only plain files (also through a link, as dotfile managers make them). · None = yok. Yalnızca düz dosyalar (bağlantıyla da; nokta dosyası yöneticileri öyle kurar).
fn metin_oku(yol: &Path, en_cok: u64) -> Sonuc<Option<String>> {
    let bilgi = match fs::metadata(yol) {
        Ok(b) => b,
        Err(e) if e.kind() == ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.into()),
    };
    if !bilgi.is_file() || bilgi.len() > en_cok {
        return Err(Hata::Depolama("düz dosya değil ya da çok büyük".into()));
    }
    let mut metin = String::new();
    fs::File::open(yol)?.take(en_cok).read_to_string(&mut metin)?;
    Ok(Some(metin))
}

fn tema_yollari(klasor: &Path) -> Vec<PathBuf> {
    let Ok(liste) = fs::read_dir(klasor.join(TEMALAR)) else { return Vec::new() };
    let mut yollar: Vec<PathBuf> = liste.flatten().map(|d| d.path()).filter(|y| y.extension().is_some_and(|u| u == "toml")).collect();
    yollar.sort();
    yollar.truncate(EN_COK_TEMA);
    yollar
}

fn oku(klasor: &Path) -> AyarDosyasi {
    let yol = klasor.join(DOSYA);
    let (icerik, okunamadi) = match metin_oku(&yol, EN_COK_BAYT) {
        Ok(metin) => (metin, false),
        Err(e) => {
            tracing::warn!("ayar dosyası okunamadı: {e}");
            (None, true)
        }
    };
    // A theme that cannot be read is simply not on offer; the interface says so if the file asks for it.
    // Okunamayan tema yalnızca sunulmaz; dosya onu isterse arayüz söyler.
    let temalar = tema_yollari(klasor)
        .into_iter()
        .filter_map(|y| Some(TemaDosyasi { ad: y.file_stem()?.to_str()?.to_owned(), icerik: metin_oku(&y, EN_COK_TEMA_BAYT).ok()?? }))
        .collect();
    AyarDosyasi { yol: yol.display().to_string(), icerik, okunamadi, temalar }
}

/// Never over a file that is there. · Var olan bir dosyanın üstüne asla yazmaz.
fn yeni_yaz(yol: &Path, metin: &str) -> Sonuc<()> {
    match fs::OpenOptions::new().write(true).create_new(true).open(yol) {
        Ok(mut d) => Ok(d.write_all(metin.as_bytes())?),
        Err(e) if e.kind() == ErrorKind::AlreadyExists => Ok(()),
        Err(e) => Err(e.into()),
    }
}

fn olustur(klasor: &Path, icerik: &str, tema: &str) -> Sonuc<()> {
    fs::create_dir_all(klasor.join(TEMALAR))?;
    yeni_yaz(&klasor.join(TEMALAR).join("everforest.toml"), tema)?;
    yeni_yaz(&klasor.join(DOSYA), icerik)
}

#[tauri::command]
pub async fn ayar_dosyasi_oku(app: AppHandle) -> Sonuc<Option<AyarDosyasi>> {
    let Some(k) = klasor(&app) else { return Ok(None) };
    tokio::task::spawn_blocking(move || Some(oku(&k))).await.map_err(|e| Hata::Diger(e.to_string()))
}

#[tauri::command]
pub async fn ayar_dosyasi_olustur(app: AppHandle, icerik: String, tema: String) -> Sonuc<()> {
    let Some(k) = klasor(&app) else { return Ok(()) };
    tokio::task::spawn_blocking(move || olustur(&k, &icerik, &tema)).await.map_err(|e| Hata::Diger(e.to_string()))?
}

type Iz = Vec<(PathBuf, Option<(SystemTime, u64)>)>;

/// When each file was last saved, and its size · Her dosyanın son kaydedilişi ve boyu
fn iz(klasor: &Path) -> Iz {
    std::iter::once(klasor.join(DOSYA))
        .chain(tema_yollari(klasor))
        .map(|y| {
            let damga = fs::metadata(&y).ok().and_then(|b| Some((b.modified().ok()?, b.len())));
            (y, damga)
        })
        .collect()
}

/// Tells the interface when a file was saved. By looking, not by asking the system to watch: a watch on the folder misses a file that is a link into
/// another folder, which is how many people keep these. Looking costs a few file queries a second, a quarter of that while there is no file.
/// Bir dosya kaydedilince arayüze söyler. Sisteme izletmek yerine bakarak: klasörü izlemek, başka klasöre bağlantı olan dosyayı kaçırır ve çok kişi
/// bu dosyaları öyle tutar. Bakmanın bedeli saniyede birkaç dosya sorgusu, dosya yokken bunun dörtte biri.
#[cfg_attr(mobile, allow(dead_code))]
pub fn izle(app: AppHandle) {
    std::thread::spawn(move || {
        let bak = || klasor(&app).map(|k| iz(&k)).unwrap_or_default();
        let mut son = bak();
        loop {
            let var = son.first().is_some_and(|(_, damga)| damga.is_some());
            std::thread::sleep(Duration::from_secs(if var { 1 } else { 4 }));
            let mut simdi = bak();
            if simdi == son {
                continue;
            }
            // Editors save in steps (empty, then full; or away and back): wait until it holds still. · Düzenleyiciler adım adım kaydeder (önce boş, sonra dolu; ya da silip yerine koyar): durulana dek bekle.
            for _ in 0..20 {
                std::thread::sleep(Duration::from_millis(150));
                let yeni = bak();
                if yeni == simdi {
                    break;
                }
                simdi = yeni;
            }
            son = simdi;
            let _ = app.emit("ayar-dosyasi-degisti", ());
        }
    });
}

#[cfg(test)]
mod testler {
    use super::*;

    fn bos_klasor(ad: &str) -> PathBuf {
        let k = std::env::temp_dir().join(format!("rubychat-ayar-{ad}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&k);
        k
    }

    #[test]
    fn yokken_bos_doner_ve_ilk_dosya_yazilir() {
        let k = bos_klasor("ilk");
        let d = oku(&k);
        assert!(d.icerik.is_none() && !d.okunamadi && d.temalar.is_empty());
        let once = iz(&k);
        olustur(&k, "# a\n", "base = \"dark\"\n").unwrap();
        assert_ne!(once, iz(&k));
        let d = oku(&k);
        assert_eq!(d.icerik.as_deref(), Some("# a\n"));
        assert_eq!(d.temalar.iter().map(|x| x.ad.as_str()).collect::<Vec<_>>(), ["everforest"]);
        fs::remove_dir_all(k).unwrap();
    }

    #[test]
    fn var_olanin_ustune_yazmaz() {
        let k = bos_klasor("var");
        fs::create_dir_all(&k).unwrap();
        fs::write(k.join(DOSYA), "[keys]\n").unwrap();
        olustur(&k, "yeni", "yeni").unwrap();
        assert_eq!(oku(&k).icerik.as_deref(), Some("[keys]\n"));
        fs::remove_dir_all(k).unwrap();
    }

    #[test]
    fn klasoru_ve_dev_dosyayi_okumaz() {
        let k = bos_klasor("dev");
        fs::create_dir_all(k.join(DOSYA)).unwrap();
        assert!(oku(&k).okunamadi);
        fs::remove_dir(k.join(DOSYA)).unwrap();
        fs::write(k.join(DOSYA), vec![b'#'; EN_COK_BAYT as usize + 1]).unwrap();
        assert!(oku(&k).okunamadi);
        fs::remove_dir_all(k).unwrap();
    }
}
