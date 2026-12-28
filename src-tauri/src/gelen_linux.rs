//! Files coming from a Linux file manager, copied or dragged. The Flatpak cannot open the paths it is told: its sandbox does not see those
//! folders. The desktop's file transfer portal opens them for us, and GTK speaks to it, but WebKitGTK asks only for the plain paths. So:
//!  - paste: GTK resolves the clipboard and the page reads the files through `pano_dosyasi_oku`, by number, never by path;
//!  - drop: before WebKitGTK sees the plain paths they are replaced by the ones the portal opened, and the page gets ordinary files.
//! Linux dosya yöneticisinden gelen dosyalar, kopyalanan ya da sürüklenen. Flatpak kendisine söylenen yolları açamaz: korumalı alanı o
//! klasörleri görmez. Masaüstünün dosya aktarma portalı onları bizim için açar, GTK de onunla konuşur; ama WebKitGTK yalnızca düz yolları
//! ister. Bu yüzden:
//!  - yapıştırma: panoyu GTK çözer, sayfa dosyaları `pano_dosyasi_oku` ile, yolla değil numarayla okur;
//!  - bırakma: WebKitGTK düz yolları görmeden önce yerlerine portalın açtıkları konur, sayfa sıradan dosyalar alır.

use std::{
    cell::Cell,
    collections::BTreeMap,
    io::{Read, Seek, SeekFrom},
    path::{Path, PathBuf},
    sync::Mutex,
};

use gtk::{gdk, prelude::*, SelectionData};
use tauri::AppHandle;
use tracing::warn;
use webkit2gtk::glib;

use crate::{
    paket,
    tipler::{PanoDosyasi, PanoOgesi},
};

const URI_LISTESI: &str = "text/uri-list";
const PORTAL_TURU: &str = "application/vnd.portal.filetransfer";
/// One more than the page accepts, so that it can tell "too many" (medya/gelen.ts, KLASOR_EN_COK). · Sayfanın kabul ettiğinden bir fazla; "çok fazla"yı anlayabilsin.
const KLASOR_EN_COK: usize = 5001;
/// Largest piece per call · Çağrı başına en büyük parça
const PARCA_EN_COK: u64 = 8 * 1024 * 1024;

/// Files the user pasted, by number; the oldest are forgotten. · Kullanıcının yapıştırdığı dosyalar, numarayla; en eskiler unutulur.
struct Izinliler {
    sonraki: u64,
    yollar: BTreeMap<u64, PathBuf>,
}
static IZINLILER: Mutex<Izinliler> = Mutex::new(Izinliler { sonraki: 1, yollar: BTreeMap::new() });

fn izin_ver(yol: PathBuf) -> u64 {
    let mut i = IZINLILER.lock().unwrap_or_else(|e| e.into_inner());
    let kimlik = i.sonraki;
    i.sonraki += 1;
    i.yollar.insert(kimlik, yol);
    while i.yollar.len() > KLASOR_EN_COK * 4 {
        i.yollar.pop_first();
    }
    kimlik
}

fn yollar(veri: &[glib::GString]) -> Vec<PathBuf> {
    veri.iter().filter_map(|u| glib::filename_from_uri(u).ok().map(|(yol, _)| yol)).collect()
}

/// Paths of the copied files; empty when the clipboard holds something else. · Kopyalanan dosyaların yolları; panoda başka şey varsa boş.
async fn pano_yollari(app: &AppHandle) -> Option<Vec<PathBuf>> {
    let (yolla, al) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        let pano = gtk::Clipboard::get(&gdk::SELECTION_CLIPBOARD);
        if !paket::flatpak_mi() {
            pano.request_uris(move |_, uris| drop(yolla.send(yollar(uris))));
            return;
        }
        pano.request_contents(&gdk::Atom::intern(PORTAL_TURU), move |pano, veri| {
            let acilan = yollar(&veri.uris());
            if !acilan.is_empty() {
                drop(yolla.send(acilan));
                return;
            }
            // The other program knows nothing of the portal: the plain paths still work for folders we may see (Downloads).
            // Öteki program portalı bilmiyor: düz yollar, görebildiğimiz klasörlerde (İndirilenler) yine işe yarar.
            pano.request_uris(move |_, uris| drop(yolla.send(yollar(uris))));
        });
    })
    .ok()?;
    tokio::time::timeout(std::time::Duration::from_secs(5), al).await.ok()?.ok()
}

/// Every ordinary file below `klasor`. Links are skipped: one could point anywhere, and the sender would not know what went out.
/// `klasor` altındaki bütün sıradan dosyalar. Bağlantılar atlanır: herhangi bir yeri gösterebilirler ve gönderen neyin gittiğini bilmez.
fn gez(kok: &Path, klasor: &Path, liste: &mut Vec<PanoDosyasi>) -> std::io::Result<()> {
    for oge in std::fs::read_dir(klasor)? {
        if liste.len() >= KLASOR_EN_COK {
            return Ok(());
        }
        let oge = oge?;
        let tur = oge.file_type()?;
        let yol = oge.path();
        if tur.is_dir() {
            gez(kok, &yol, liste)?;
        } else if tur.is_file() {
            let boyut = oge.metadata()?.len();
            let goreli = yol.strip_prefix(kok).unwrap_or(&yol).to_string_lossy().into_owned();
            liste.push(PanoDosyasi { kimlik: izin_ver(yol), yol: goreli, boyut });
        }
    }
    Ok(())
}

fn oge(yol: PathBuf) -> std::io::Result<PanoOgesi> {
    let ad = yol.file_name().map(|a| a.to_string_lossy().into_owned()).unwrap_or_default();
    let m = std::fs::metadata(&yol)?;
    if !m.is_dir() {
        let dosyalar = vec![PanoDosyasi { yol: ad.clone(), boyut: m.len(), kimlik: izin_ver(yol) }];
        return Ok(PanoOgesi { ad, klasor: false, dosyalar });
    }
    let mut dosyalar = Vec::new();
    gez(&yol, &yol, &mut dosyalar)?;
    Ok(PanoOgesi { ad, klasor: true, dosyalar })
}

/// Files and folders on the clipboard. · Panodaki dosyalar ve klasörler.
pub async fn pano_dosyalari(app: &AppHandle) -> Vec<PanoOgesi> {
    let yollar = pano_yollari(app).await.unwrap_or_default();
    let tara = move || {
        yollar
            .into_iter()
            .filter_map(|y| oge(y).map_err(|e| warn!("yapıştırılan dosya açılamadı: {}", e.kind())).ok())
            .collect()
    };
    tauri::async_runtime::spawn_blocking(tara).await.unwrap_or_default()
}

/// A piece of a pasted file; `None` = not one of them, or it cannot be read. · Yapıştırılan dosyanın bir parçası; `None` = onlardan biri değil ya da okunamıyor.
pub async fn pano_dosyasi_oku(kimlik: u64, bas: u64, boy: u64) -> Option<Vec<u8>> {
    let yol = IZINLILER.lock().unwrap_or_else(|e| e.into_inner()).yollar.get(&kimlik).cloned()?;
    let oku = move || -> std::io::Result<Vec<u8>> {
        let mut d = std::fs::File::open(yol)?;
        d.seek(SeekFrom::Start(bas))?;
        let mut parca = Vec::new();
        d.take(boy.min(PARCA_EN_COK)).read_to_end(&mut parca)?;
        Ok(parca)
    };
    tauri::async_runtime::spawn_blocking(oku).await.ok()?.ok()
}

/// Flatpak only: puts the paths the portal opened in place of the plain ones while something is dragged over the window.
/// Yalnızca Flatpak: pencerenin üstünde bir şey sürüklenirken düz yolların yerine portalın açtıklarını koyar.
pub fn birakmayi_portala_bagla(app: &AppHandle) {
    if !paket::flatpak_mi() {
        return;
    }
    let Some(pencere) = tauri::Manager::get_webview_window(app, "main") else { return };
    if let Err(e) = pencere.with_webview(|w| portaldan_gecir(&w.inner(), SelectionData::uris)) {
        warn!("sürüklenen dosyalar portala bağlanamadı: {e}");
    }
}

/// `ac` turns the portal's answer into addresses. WebKitGTK connects its own handlers "after", so this one always comes first.
/// `ac`, portalın yanıtını adreslere çevirir. WebKitGTK kendi işleyicilerini "sonra" bağlar; bu yüzden hep bu önce çalışır.
fn portaldan_gecir(gorunum: &impl IsA<gtk::Widget>, ac: impl Fn(&SelectionData) -> Vec<glib::GString> + 'static) {
    let duz = gdk::Atom::intern(URI_LISTESI);
    let portal = gdk::Atom::intern(PORTAL_TURU);
    // Set when the portal could not help: the plain list asked for again then passes untouched. · Portal yardım edemediğinde kurulur: yeniden istenen düz liste o zaman olduğu gibi geçer.
    let birak = Cell::new(false);
    // Set while our own answer is on its way to WebKitGTK · Kendi yanıtımız WebKitGTK'ya giderken kuruludur
    let bizden = Cell::new(false);
    gorunum.connect_drag_data_received(move |gorunum, surukleme, x, y, veri, bilgi, zaman| {
        if bizden.get() {
            return;
        }
        let hedef = veri.target();
        if hedef == duz && !birak.replace(false) {
            let bilinen = gorunum.drag_dest_get_target_list().is_some_and(|l| l.find(&portal).is_some());
            if bilinen && surukleme.list_targets().contains(&portal) {
                gorunum.stop_signal_emission_by_name("drag-data-received");
                gorunum.drag_get_data(surukleme, &portal, zaman);
            }
        } else if hedef == portal {
            gorunum.stop_signal_emission_by_name("drag-data-received");
            let acilan = ac(veri);
            if acilan.is_empty() {
                birak.set(true);
                gorunum.drag_get_data(surukleme, &duz, zaman);
                return;
            }
            // `veri` stays GTK's: it frees those bytes itself when the signal ends. Writing into it freed them twice, and the app fell over at
            // the first file dragged in (3.1.0 – 3.4.0). So a copy is changed, and sent as a signal of its own.
            // `veri` GTK'nındır: baytlarını sinyal bitince kendisi boşaltır. İçine yazmak onları iki kez boşaltıyordu; uygulama sürüklenen ilk
            // dosyada kapanıyordu (3.1.0 – 3.4.0). Bu yüzden bir kopyası değiştirilir ve ayrı bir sinyalle gönderilir.
            let kopya = veri.clone();
            let liste: String = acilan.iter().map(|u| format!("{u}\r\n")).collect();
            kopya.set(&duz, 8, liste.as_bytes());
            bizden.set(true);
            gorunum.emit_by_name::<()>("drag-data-received", &[surukleme, &x, &y, &kopya, &bilgi, &zaman]);
            bizden.set(false);
        }
    });
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn klasor_gezilir_ve_baglantilar_atlanir() {
        let kok = std::env::temp_dir().join(format!("rubychat-gelen-{}", std::process::id()));
        let proje = kok.join("proje");
        std::fs::create_dir_all(proje.join("src")).unwrap();
        std::fs::write(proje.join("src/ana dosya.rs"), b"fn main() {}").unwrap();
        std::fs::write(proje.join("bos.txt"), b"").unwrap();
        std::fs::write(kok.join("gizli"), b"parola").unwrap();
        std::os::unix::fs::symlink(kok.join("gizli"), proje.join("baglanti")).unwrap();

        let o = oge(proje).unwrap();
        let mut adlar: Vec<_> = o.dosyalar.iter().map(|d| (d.yol.as_str(), d.boyut)).collect();
        adlar.sort_unstable();
        assert!(o.klasor);
        assert_eq!(o.ad, "proje");
        assert_eq!(adlar, [("bos.txt", 0), ("src/ana dosya.rs", 12)]);

        let kimlik = o.dosyalar.iter().find(|d| d.boyut == 12).unwrap().kimlik;
        let oku = |k, bas, boy| tauri::async_runtime::block_on(pano_dosyasi_oku(k, bas, boy));
        assert_eq!(oku(kimlik, 3, 4).as_deref(), Some(&b"main"[..]));
        assert_eq!(oku(u64::MAX, 0, 4), None);
        std::fs::remove_dir_all(kok).unwrap();
    }

    /// Files dragged with a real mouse onto a real page: once the portal opens them, once it cannot. Needs a screen and xdotool; CI has both
    /// (`arka-uc.yml`), elsewhere it is skipped.
    /// Gerçek fareyle gerçek bir sayfaya sürüklenen dosyalar: bir kez portal açar, bir kez açamaz. Ekran ve xdotool ister; CI'da ikisi de var
    /// (`arka-uc.yml`), başka yerde atlanır.
    #[test]
    fn suruklenen_dosya_sayfaya_ulasir() {
        use std::{
            process::Command,
            rc::Rc,
            time::{Duration, Instant},
        };
        use webkit2gtk::{WebView, WebViewExt};

        if std::env::var_os("RUBYCHAT_DENEME_SURUKLE").is_none() {
            println!("RUBYCHAT_DENEME_SURUKLE yok: atlandı");
            return;
        }
        fn bekle(kosul: impl Fn() -> bool) -> bool {
            let son = Instant::now() + Duration::from_secs(20);
            while Instant::now() < son {
                while gtk::events_pending() {
                    gtk::main_iteration_do(false);
                }
                if kosul() {
                    return true;
                }
                std::thread::sleep(Duration::from_millis(10));
            }
            false
        }
        const SAYFA: &str = r#"<!doctype html><title>bekliyor</title><body style="margin:0;height:100vh" ondragover="event.preventDefault()" ondrop="
            event.preventDefault();
            const d = event.dataTransfer.files;
            if (d.length) d[0].text().then((t) => (document.title = d.length + ' ' + t), (e) => (document.title = 'okunamadı ' + e));
            else document.title = 'dosya gelmedi'">"#;
        // The mouse goes from the strip on top into the page. · Fare, üstteki şeritten sayfanın içine gider.
        const FARE: &str = "mousemove 60 40 sleep 0.3 mousedown 1 sleep 0.2 mousemove 80 55 sleep 0.1 mousemove 110 80 sleep 0.2 \
            mousemove 200 250 sleep 0.3 mousemove 205 300 sleep 1 mousemove 200 305 sleep 1 mouseup 1";

        gtk::init().unwrap();
        let dosya = std::env::temp_dir().join(format!("rubychat-birak-{}.txt", std::process::id()));
        std::fs::write(&dosya, "kitap kulübü").unwrap();
        let acik = glib::filename_to_uri(&dosya, None).unwrap();
        let kapali = glib::GString::from("file:///gorunmeyen/klasor/dosya.txt");
        for (portaldan, duzden) in [(vec![acik.clone()], kapali), (vec![], acik)] {
            let pencere = gtk::Window::new(gtk::WindowType::Toplevel);
            pencere.set_default_size(400, 500);
            let kutu = gtk::Box::new(gtk::Orientation::Vertical, 0);
            let kaynak = gtk::EventBox::new();
            kaynak.set_size_request(400, 100);
            let hedefler = [PORTAL_TURU, URI_LISTESI].map(|t| gtk::TargetEntry::new(t, gtk::TargetFlags::empty(), 0));
            kaynak.drag_source_set(gdk::ModifierType::BUTTON1_MASK, &hedefler, gdk::DragAction::COPY);
            kaynak.connect_drag_data_get(move |_, _, veri, _, _| {
                let duz = veri.target() == gdk::Atom::intern(URI_LISTESI);
                let icerik = if duz { format!("{duzden}\r\n") } else { "anahtar".into() };
                veri.set(&veri.target(), 8, icerik.as_bytes());
            });
            let sayfa = WebView::new();
            // GTK offers this by itself only on a desktop that has the portal; a test machine has none. · GTK bunu yalnızca portalı olan masaüstünde kendisi sunar; deneme makinesinde portal yok.
            let bilinenler = sayfa.drag_dest_get_target_list().unwrap();
            if bilinenler.find(&gdk::Atom::intern(PORTAL_TURU)).is_none() {
                bilinenler.add(&gdk::Atom::intern(PORTAL_TURU), 0, bilinenler.find(&gdk::Atom::intern(URI_LISTESI)).unwrap());
            }
            let sorulan = Rc::new(Cell::new(0));
            let (say, yanit) = (sorulan.clone(), portaldan.clone());
            portaldan_gecir(&sayfa, move |veri| {
                assert_eq!(veri.data(), b"anahtar");
                say.set(say.get() + 1);
                yanit.clone()
            });
            sayfa.load_html(SAYFA, None);
            kutu.pack_start(&kaynak, false, false, 0);
            kutu.pack_start(&sayfa, true, true, 0);
            pencere.add(&kutu);
            pencere.show_all();
            assert!(bekle(|| sayfa.title().as_deref() == Some("bekliyor")), "sayfa açılmadı");

            let mut fare = Command::new("xdotool").args(FARE.split_whitespace()).spawn().unwrap();
            bekle(|| sayfa.title().as_deref() != Some("bekliyor"));
            assert_eq!(sayfa.title().as_deref(), Some("1 kitap kulübü"), "portal: {portaldan:?}");
            assert!(sorulan.get() > 0, "portala hiç sorulmadı");
            assert!(fare.wait().unwrap().success());
            unsafe { pencere.destroy() };
        }
        std::fs::remove_file(dosya).unwrap();
    }
}
