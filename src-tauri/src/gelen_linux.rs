//! Files coming from a Linux file manager, copied or dragged. The page cannot be left to read them: the Flatpak's sandbox does not see the folders
//! they are in, only the desktop's file transfer portal opens them, and GTK speaks to it but WebKitGTK does not; and some WebKitGTK versions
//! (2.52) do not tell the page about dropped files at all. So GTK finds the files, for both, and the page reads them through `pano_dosyasi_oku`, by
//! number, never by path.
//! Linux dosya yöneticisinden gelen dosyalar, kopyalanan ya da sürüklenen. Okumak sayfaya bırakılamaz: Flatpak'ın korumalı alanı onların durduğu
//! klasörleri görmez, onları yalnızca masaüstünün dosya aktarma portalı açar; onunla GTK konuşur, WebKitGTK konuşmaz. Bazı WebKitGTK sürümleri de
//! (2.52) bırakılan dosyaları sayfaya hiç söylemez. Bu yüzden ikisinde de dosyaları GTK bulur; sayfa onları `pano_dosyasi_oku` ile, yolla değil
//! numarayla okur.

use std::{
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

/// Files the user pasted or dropped, by number; the oldest are forgotten. · Kullanıcının yapıştırdığı ya da bıraktığı dosyalar, numarayla; en eskiler unutulur.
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

async fn ogeler(yollar: Vec<PathBuf>) -> Vec<PanoOgesi> {
    let tara = move || yollar.into_iter().filter_map(|y| oge(y).map_err(|e| warn!("gelen dosya açılamadı: {}", e.kind())).ok()).collect();
    tauri::async_runtime::spawn_blocking(tara).await.unwrap_or_default()
}

/// Files and folders on the clipboard. · Panodaki dosyalar ve klasörler.
pub async fn pano_dosyalari(app: &AppHandle) -> Vec<PanoOgesi> {
    ogeler(pano_yollari(app).await.unwrap_or_default()).await
}

/// Files and folders just dropped on the window; given once. · Pencereye az önce bırakılan dosyalar ve klasörler; bir kez verilir.
pub async fn birakilan_dosyalar() -> Vec<PanoOgesi> {
    // Dropped quickly, the files may be here before the portal's answer. · Hızlı bırakılınca dosyalar portalın yanıtından önce gelmiş olabilir.
    for _ in 0..100 {
        if !suruklenen().portal_bekleniyor {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
    }
    let yollar = std::mem::take(&mut suruklenen().birakilan);
    ogeler(yollar).await
}

/// A piece of one of those files; `None` = not one of them, or it cannot be read. · O dosyalardan birinin bir parçası; `None` = onlardan biri değil ya da okunamıyor.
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

/// What is held over the window, and what was let go there: only that is given to the page.
/// Pencerenin üstünde tutulan ve oraya bırakılan; sayfaya yalnızca bırakılan verilir.
struct Suruklenen {
    ustunde: Vec<PathBuf>,
    birakilan: Vec<PathBuf>,
    /// GTK says "left" before "dropped" too. · GTK "bırakıldı"dan önce de "ayrıldı" der.
    ayrildi: bool,
    birakildi: bool,
    portal_bekleniyor: bool,
}

impl Suruklenen {
    fn koy(&mut self, yollar: Vec<PathBuf>) {
        *(if self.birakildi { &mut self.birakilan } else { &mut self.ustunde }) = yollar;
    }
}

static SURUKLENEN: Mutex<Suruklenen> = Mutex::new(Suruklenen { ustunde: Vec::new(), birakilan: Vec::new(), ayrildi: false, birakildi: false, portal_bekleniyor: false });

fn suruklenen() -> std::sync::MutexGuard<'static, Suruklenen> {
    SURUKLENEN.lock().unwrap_or_else(|e| e.into_inner())
}

pub fn suruklemeyi_izle(app: &AppHandle) {
    let Some(pencere) = tauri::Manager::get_webview_window(app, "main") else { return };
    let app = app.clone();
    let haber = move |dosya: bool| drop(tauri::Emitter::emit(&app, "dosya-surukleniyor", dosya));
    if let Err(e) = pencere.with_webview(|w| izle(&w.inner(), paket::flatpak_mi(), SelectionData::uris, haber)) {
        warn!("sürüklenen dosyalar izlenemiyor: {e}");
    }
}

/// `ac` turns the portal's answer into addresses; `haber` is told whether the thing over the window is files. WebKitGTK connects its own handlers
/// "after", so these always come first.
/// `ac`, portalın yanıtını adreslere çevirir; `haber`e pencerenin üstündekinin dosya olup olmadığı söylenir. WebKitGTK kendi işleyicilerini "sonra"
/// bağlar; bu yüzden hep bunlar önce çalışır.
fn izle(gorunum: &impl IsA<gtk::Widget>, portalla: bool, ac: impl Fn(&SelectionData) -> Vec<glib::GString> + 'static, haber: impl Fn(bool) + 'static) {
    let duz = gdk::Atom::intern(URI_LISTESI);
    let portal = gdk::Atom::intern(PORTAL_TURU);
    gorunum.connect_drag_motion(|_, _, _, _, _| {
        let mut s = suruklenen();
        if s.ayrildi {
            // A new one, or the same one back: WebKitGTK asks for its data afresh. · Yenisi ya da geri gelen aynısı: WebKitGTK verisini baştan ister.
            (s.ayrildi, s.birakildi, s.portal_bekleniyor) = (false, false, false);
            s.ustunde.clear();
        }
        false
    });
    gorunum.connect_drag_leave(|_, _, _| suruklenen().ayrildi = true);
    // WebKitGTK asks for the list as soon as the mouse comes in. Only look: `veri` is GTK's, which frees it itself (writing into it could close
    // the app in 3.1.0 – 3.4.0). · WebKitGTK listeyi fare girer girmez ister. Yalnızca bakılır: `veri` GTK'nındır, onu kendisi boşaltır (içine
    // yazmak 3.1.0 – 3.4.0'da uygulamayı kapatabiliyordu).
    gorunum.connect_drag_data_received(move |gorunum, surukleme, _, _, veri, _, zaman| {
        let hedef = veri.target();
        if hedef == duz {
            // Not what the page itself lets be dragged: a link in a message could name any file here. · Sayfanın kendi sürüklettiği sayılmaz: mesajdaki bir bağlantı buradaki herhangi bir dosyayı gösterebilir.
            let bizden = surukleme.drag_get_source_widget().is_some_and(|k| &k == gorunum.upcast_ref::<gtk::Widget>());
            let gelen = if bizden { Vec::new() } else { yollar(&veri.uris()) };
            let dosya = !gelen.is_empty();
            // GTK drops the answer to a kind the page's list does not have; then there is nothing to wait for. · GTK, sayfanın listesinde olmayan türün yanıtını atar; o zaman beklenecek bir şey yoktur.
            let bilinen = || gorunum.drag_dest_get_target_list().is_some_and(|l| l.find(&portal).is_some());
            let sor = portalla && dosya && surukleme.list_targets().contains(&portal) && bilinen();
            {
                let mut s = suruklenen();
                s.koy(gelen);
                s.portal_bekleniyor = sor;
            }
            haber(dosya);
            if sor {
                gorunum.drag_get_data(surukleme, &portal, zaman);
            }
        } else if hedef == portal {
            // We asked for this one; WebKitGTK counts the answers it waits for. · Bunu biz istedik; WebKitGTK beklediği yanıtları sayar.
            gorunum.stop_signal_emission_by_name("drag-data-received");
            // Empty = the portal could not help; the plain paths still work for folders we may see (Downloads). · Boş = portal yardım edemedi; düz yollar görebildiğimiz klasörlerde (İndirilenler) yine işe yarar.
            let acilan = yollar(&ac(veri));
            let mut s = suruklenen();
            if !acilan.is_empty() {
                s.koy(acilan);
            }
            s.portal_bekleniyor = false;
        }
    });
    gorunum.connect_drag_drop(|_, _, _, _, _| {
        let mut s = suruklenen();
        s.birakilan = std::mem::take(&mut s.ustunde);
        s.birakildi = true;
        // Not ours alone: WebKitGTK tells the page. · Yalnızca bizim değil: sayfaya WebKitGTK söyler.
        false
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

    /// A file dragged with a real mouse onto a real page: once the portal opens it, once it cannot, once there is no portal. Needs a screen and
    /// xdotool; CI has both (`arka-uc.yml`), elsewhere it is skipped.
    /// Gerçek fareyle gerçek bir sayfaya sürüklenen dosya: bir kez portal açar, bir kez açamaz, bir kez portal hiç yoktur. Ekran ve xdotool ister;
    /// CI'da ikisi de var (`arka-uc.yml`), başka yerde atlanır.
    #[test]
    fn birakilan_dosya_bulunur() {
        use std::{
            cell::Cell,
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
        const SAYFA: &str = r#"<!doctype html><title>bekliyor</title><body style="margin:0;height:100vh" ondragover="event.preventDefault()"
            ondrop="event.preventDefault(); document.title = event.dataTransfer.types.includes('text/uri-list') ? 'geldi' : 'boş'">"#;
        // The mouse goes from the strip on top into the page. · Fare, üstteki şeritten sayfanın içine gider.
        const FARE: &str = "mousemove 60 40 sleep 0.3 mousedown 1 sleep 0.2 mousemove 80 55 sleep 0.1 mousemove 110 80 sleep 0.2 \
            mousemove 200 250 sleep 0.3 mousemove 205 300 sleep 1 mousemove 200 305 sleep 1 mouseup 1";
        let portal_atomu = || gdk::Atom::intern(PORTAL_TURU);

        gtk::init().unwrap();
        let (duz, acilan) = (PathBuf::from("/bir yer/not.txt"), PathBuf::from("/run/user/1000/doc/5/not.txt"));
        for (portalla, acan, beklenen) in [(true, Some(&acilan), &acilan), (true, None, &duz), (false, Some(&acilan), &duz)] {
            let pencere = gtk::Window::new(gtk::WindowType::Toplevel);
            pencere.set_default_size(400, 500);
            let kutu = gtk::Box::new(gtk::Orientation::Vertical, 0);
            let kaynak = gtk::EventBox::new();
            kaynak.set_size_request(400, 100);
            // GTK4 file managers offer their files as text too. · GTK4 dosya yöneticileri dosyalarını yazı olarak da sunar.
            let hedefler = [PORTAL_TURU, URI_LISTESI, "text/plain;charset=utf-8"].map(|t| gtk::TargetEntry::new(t, gtk::TargetFlags::empty(), 0));
            kaynak.drag_source_set(gdk::ModifierType::BUTTON1_MASK, &hedefler, gdk::DragAction::COPY);
            let adres = glib::filename_to_uri(&duz, None).unwrap();
            kaynak.connect_drag_data_get(move |_, _, veri, _, _| {
                let icerik = if veri.target() == portal_atomu() { "anahtar".into() } else { format!("{adres}\r\n") };
                veri.set(&veri.target(), 8, icerik.as_bytes());
            });
            let sayfa = WebView::new();
            // GTK offers this by itself only on a desktop that has the portal; a test machine has none. · GTK bunu yalnızca portalı olan masaüstünde kendisi sunar; deneme makinesinde portal yok.
            let bilinenler = sayfa.drag_dest_get_target_list().unwrap();
            if bilinenler.find(&portal_atomu()).is_none() {
                bilinenler.add(&portal_atomu(), 0, bilinenler.find(&gdk::Atom::intern(URI_LISTESI)).unwrap());
            }
            let yanit: Vec<_> = acan.map(|y| glib::filename_to_uri(y, None).unwrap()).into_iter().collect();
            let haber = Rc::new(Cell::new(false));
            let haberci = haber.clone();
            let ac = move |veri: &SelectionData| {
                assert_eq!(veri.data(), b"anahtar");
                yanit.clone()
            };
            izle(&sayfa, portalla, ac, move |dosya| haberci.set(dosya));
            sayfa.load_html(SAYFA, None);
            kutu.pack_start(&kaynak, false, false, 0);
            kutu.pack_start(&sayfa, true, true, 0);
            pencere.add(&kutu);
            pencere.show_all();
            assert!(bekle(|| sayfa.title().as_deref() == Some("bekliyor")), "sayfa açılmadı");

            let mut fare = Command::new("xdotool").args(FARE.split_whitespace()).spawn().unwrap();
            bekle(|| sayfa.title().as_deref() != Some("bekliyor"));
            assert_eq!(sayfa.title().as_deref(), Some("geldi"));
            assert!(haber.get() && !suruklenen().portal_bekleniyor);
            assert_eq!(std::mem::take(&mut suruklenen().birakilan), std::slice::from_ref(beklenen));
            assert!(fare.wait().unwrap().success());
            unsafe { pencere.destroy() };
        }
        // WebKit aborts when the process ends from another thread than the one it began on, and the test runner's is another. It runs alone here.
        // WebKit, süreç başladığı iş parçacığından başkasından biterse kendini düşürür; deneme koşucusununki başkadır. Burada tek başına çalışır.
        println!("bırakılan dosya bulundu");
        std::process::exit(0);
    }
}
