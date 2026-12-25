//! Windows side of what masaustu_linux.rs does on Linux, under the same function names: one running copy, notifications, the tray icon,
//! starting at sign-in. Everything here is per user: nothing needs administrator rights.
//! masaustu_linux.rs'in Linux'ta yaptıklarının Windows karşılığı, aynı işlev adlarıyla: tek çalışan kopya, bildirimler, tepsi simgesi,
//! oturum açılınca başlama. Buradaki her şey kullanıcıya özeldir: hiçbiri yönetici yetkisi istemez.

use std::{
    collections::BTreeMap,
    io::Write,
    path::PathBuf,
    sync::{
        atomic::{AtomicUsize, Ordering},
        Mutex, OnceLock,
    },
    time::Duration,
};

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    window::Color,
    AppHandle, Manager, PhysicalPosition, PhysicalSize,
};
use tokio::{
    io::AsyncReadExt,
    net::windows::named_pipe::{NamedPipeServer, ServerOptions},
};
use tracing::{error, warn};
use windows::{
    core::{IInspectable, HSTRING, PCWSTR},
    Data::Xml::Dom::XmlDocument,
    Foundation::TypedEventHandler,
    Win32::{
        Foundation::{ERROR_FILE_NOT_FOUND, WIN32_ERROR},
        System::Registry::{RegDeleteKeyValueW, RegSetKeyValueW, HKEY_CURRENT_USER, REG_SZ},
        UI::{
            Shell::{SHOpenWithDialog, SetCurrentProcessExplicitAppUserModelID, OAIF_EXEC, OAIF_HIDE_REGISTRATION, OPENASINFO},
            WindowsAndMessaging::{AllowSetForegroundWindow, ASFW_ANY},
        },
    },
    UI::Notifications::{NotificationSetting, ToastNotification, ToastNotificationManager, ToastNotifier},
};

pub use crate::masaustu_ortak::*;

static UYGULAMA: OnceLock<AppHandle> = OnceLock::new();

/// The name Windows knows us by: taskbar, notifications. The installer writes the same one into the Start menu shortcut.
/// Windows'un bizi tanıdığı ad: görev çubuğu, bildirimler. Kurucu, Başlat menüsü kısayoluna aynısını yazar.
fn aumid() -> HSTRING {
    HSTRING::from(format!("{KIMLIK}{}", crate::profil_eki()))
}

/// Windows' own "Open with" window. It belongs on the main thread, which has COM set up. · Windows'un kendi "Birlikte aç" penceresi. COM'u kurulu olan ana iş parçacığında açılır.
pub fn birlikte_ac(app: &AppHandle, dosya: &std::path::Path) -> Result<(), String> {
    let yol = HSTRING::from(dosya);
    app.run_on_main_thread(move || {
        let bilgi = OPENASINFO { pcszFile: PCWSTR(yol.as_ptr()), pcszClass: PCWSTR::null(), oaifInFlags: OAIF_EXEC | OAIF_HIDE_REGISTRATION };
        // An error here is mostly the person closing the window. · Buradaki hata çoğunlukla kişinin pencereyi kapatmasıdır.
        if let Err(e) = unsafe { SHOpenWithDialog(None, &bilgi) } {
            warn!("birlikte aç: {e}");
        }
    })
    .map_err(|e| e.to_string())
}

// ---- One running copy · Tek çalışan kopya ----

/// What a second start hands over · İkinci açılışın devrettiği
#[derive(Serialize, Deserialize)]
struct Devir {
    goster: bool,
    baglantilar: Vec<String>,
}

/// The pipe of this process, made before there is an app to listen for. · Bu sürecin borusu; dinleyecek uygulama daha yokken açılır.
static BORU: Mutex<Option<NamedPipeServer>> = Mutex::new(None);

/// Pipe names are shared by everyone on the computer, so the user's name is part of it. · Boru adları bilgisayardaki herkesle ortaktır; bu yüzden kullanıcı adı da içindedir.
fn boru_adi() -> String {
    let kisi = std::env::var("USERNAME").unwrap_or_default();
    format!(r"\\.\pipe\{KIMLIK}{}.{}", crate::profil_eki(), ozet(kisi.as_bytes()))
}

fn ozet(bayt: &[u8]) -> String {
    Sha256::digest(bayt).iter().take(12).map(|b| format!("{b:02x}")).collect()
}

/// False = another copy runs; it was asked to show itself and got our links. · False = başka kopya çalışıyor; kendini göstermesi istendi, bağlantılarımız ona verildi.
pub fn ilk_kopya_mi() -> bool {
    // SAFETY: a plain call with a string that outlives it. · GÜVENLİK: kendisinden uzun yaşayan bir metinle düz çağrı.
    if let Err(e) = unsafe { SetCurrentProcessExplicitAppUserModelID(&aumid()) } {
        warn!("uygulama kimliği ayarlanamadı: {e}");
    }
    let ad = boru_adi();
    let uris = argv_baglantilari();
    let devir = Devir { goster: !std::env::args().any(|a| a == GIZLI_BASLAT), baglantilar: uris.clone() };
    // The other copy may be closing right now: then the pipe goes away in between, and it is our turn.
    // Öteki kopya tam şu an kapanıyor olabilir: o zaman boru arada kaybolur, sıra bize gelir.
    for _ in 0..50 {
        // Opening a pipe needs the runtime's I/O driver. · Boru açmak çalışma zamanının G/Ç sürücüsünü ister.
        match tauri::async_runtime::block_on(async { ServerOptions::new().first_pipe_instance(true).create(&ad) }) {
            Ok(b) => {
                *BORU.lock().unwrap_or_else(|e| e.into_inner()) = Some(b);
                baglantilari_beklet(uris);
                return true;
            }
            // Access denied is how Windows says "somebody already made the first one". · Windows "ilkini başkası açtı"yı erişim engeliyle söyler.
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {}
            Err(e) => {
                warn!("tek kopya borusu açılamadı: {e}");
                baglantilari_beklet(uris);
                return true;
            }
        }
        if devret(&ad, &devir).is_ok() {
            return false;
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    // Two copies must not share the session's databases. · İki kopya oturumun veritabanlarını paylaşmamalı.
    error!("rubychat zaten çalışıyor ama yanıt vermiyor");
    false
}

fn devret(ad: &str, devir: &Devir) -> std::io::Result<()> {
    let mut boru = std::fs::OpenOptions::new().write(true).open(ad)?;
    // Only the program the user just started may bring a window forward; pass that right on. · Pencereyi yalnızca kullanıcının az önce açtığı program öne getirebilir; o hakkı devret.
    // SAFETY: no pointers involved. · GÜVENLİK: işaretçi yok.
    let _ = unsafe { AllowSetForegroundWindow(ASFW_ANY) };
    boru.write_all(&serde_json::to_vec(devir)?)?;
    boru.flush()
}

async fn boruyu_dinle(app: AppHandle, mut boru: NamedPipeServer) {
    let ad = boru_adi();
    loop {
        if let Err(e) = boru.connect().await {
            warn!("tek kopya borusu: {e}");
            tokio::time::sleep(Duration::from_secs(1)).await;
            continue;
        }
        // The next one is open before this one is read, so the name never disappears. · Bu okunmadan sonraki açılır; ad hiç ortadan kaybolmaz.
        let sonraki = match ServerOptions::new().create(&ad) {
            Ok(b) => b,
            Err(e) => {
                error!("tek kopya borusu yeniden açılamadı: {e}");
                return;
            }
        };
        let mut gelen = std::mem::replace(&mut boru, sonraki);
        let a = app.clone();
        tauri::async_runtime::spawn(async move {
            let mut veri = Vec::new();
            let mut parca = [0u8; 4096];
            let oku = async {
                while veri.len() < 64 * 1024 {
                    match gelen.read(&mut parca).await {
                        Ok(n) if n > 0 => veri.extend_from_slice(&parca[..n]),
                        _ => break,
                    }
                }
            };
            let _ = tokio::time::timeout(Duration::from_secs(3), oku).await;
            let Ok(d) = serde_json::from_slice::<Devir>(&veri) else { return };
            if d.goster {
                pencereyi_goster_ana_iplikte(&a);
            }
            for u in d.baglantilar.into_iter().filter(|u| baglanti_mi(u)) {
                baglanti_yay(&a, u);
            }
        });
    }
}

/// Windows puts a new window anywhere, even half under the taskbar, and shows it white until the page is there. So it starts hidden
/// (tauri.windows.conf.json), is made to fit the free part of the screen, gets the colour of the opening screen, and only then appears.
/// Windows yeni pencereyi herhangi bir yere, yarısı görev çubuğunun altında bile koyar ve sayfa gelene dek beyaz gösterir. Bu yüzden gizli
/// başlar (tauri.windows.conf.json), ekranın boş kısmına sığdırılır, açılış ekranının rengini alır, ancak sonra görünür.
pub fn ilk_pencere(app: &AppHandle, gizli: bool) {
    if let Some(p) = app.get_webview_window("main") {
        if let Err(e) = yerlestir(&p) {
            warn!("pencere yerleştirilemedi: {e}");
        }
        // Same colours as in index.html · index.html'dekiyle aynı renkler
        let zemin = if matches!(p.theme(), Ok(tauri::Theme::Light)) { Color(0xE9, 0xEE, 0xF5, 255) } else { Color(0x12, 0x12, 0x12, 255) };
        let _ = p.set_background_color(Some(zemin));
    }
    if !gizli {
        pencereyi_goster(app);
    }
}

fn yerlestir(p: &tauri::WebviewWindow) -> tauri::Result<()> {
    let ekran = match p.current_monitor()? {
        Some(e) => Some(e),
        None => p.primary_monitor()?,
    };
    let Some(ekran) = ekran else { return Ok(()) };
    let alan = ekran.work_area();
    let (dis, ic) = (p.outer_size()?, p.inner_size()?);
    let (dis_g, ic_g) = sigdir(dis.width, ic.width, alan.size.width);
    let (dis_y, ic_y) = sigdir(dis.height, ic.height, alan.size.height);
    p.set_size(PhysicalSize::new(ic_g, ic_y))?;
    p.set_position(PhysicalPosition::new(
        alan.position.x + (alan.size.width.saturating_sub(dis_g) / 2) as i32,
        alan.position.y + (alan.size.height.saturating_sub(dis_y) / 2) as i32,
    ))
}

/// One side of the window: (with its frame, without it), never longer than the free space. · Pencerenin bir kenarı: (çerçeveli, çerçevesiz); boş yerden uzun olamaz.
fn sigdir(dis: u32, ic: u32, bos: u32) -> (u32, u32) {
    let sigan = dis.min(bos);
    (sigan, ic.saturating_sub(dis - sigan))
}

/// Called once at start, on the main thread. · Açılışta bir kez, ana iş parçacığında çağrılır.
pub fn dinle(app: &AppHandle) {
    let _ = UYGULAMA.set(app.clone());
    if let Some(boru) = BORU.lock().unwrap_or_else(|e| e.into_inner()).take() {
        tauri::async_runtime::spawn(boruyu_dinle(app.clone(), boru));
    }
    let a = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        // Pictures of notifications that are long gone · Çoktan gitmiş bildirimlerin resimleri
        simge_klasorunu_bosalt();
        bildirim_adini_kaydet(&a);
    });
}

// ---- Registry · Kayıt defteri ----

fn kayit_yaz(anahtar: &str, ad: &str, deger: &str) -> windows::core::Result<()> {
    let metin: Vec<u16> = deger.encode_utf16().chain([0]).collect();
    // SAFETY: the pointer and the byte length describe `metin`, which lives until the call returns.
    // GÜVENLİK: işaretçi ile bayt uzunluğu, çağrı bitene dek yaşayan `metin`i anlatır.
    unsafe {
        RegSetKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(anahtar), &HSTRING::from(ad), REG_SZ.0, Some(metin.as_ptr().cast()), (metin.len() * 2) as u32)
    }
    .ok()
}

fn kayit_sil(anahtar: &str, ad: &str) -> windows::core::Result<()> {
    // SAFETY: both strings outlive the call. · GÜVENLİK: iki metin de çağrıdan uzun yaşar.
    let s: WIN32_ERROR = unsafe { RegDeleteKeyValueW(HKEY_CURRENT_USER, &HSTRING::from(anahtar), &HSTRING::from(ad)) };
    if s == ERROR_FILE_NOT_FOUND { Ok(()) } else { s.ok() }
}

// ---- Notifications · Bildirimler ----

/// Rooms with a notification on screen or in the notification centre. The objects stay here because a tap is reported through them.
/// Ekranda ya da bildirim merkezinde bildirimi olan odalar. Dokunma bu nesneler üzerinden bildirildiği için burada tutulurlar.
static GOSTERILEN: Mutex<BTreeMap<String, ToastNotification>> = Mutex::new(BTreeMap::new());

fn gosterilen() -> std::sync::MutexGuard<'static, BTreeMap<String, ToastNotification>> {
    GOSTERILEN.lock().unwrap_or_else(|e| e.into_inner())
}

/// Every notification of ours is in one group; the tag is the room. · Bütün bildirimlerimiz tek grupta; etiket odadır.
fn grup() -> HSTRING {
    HSTRING::from("oda")
}

/// Tags hold 64 characters at most, room ids may be longer. · Etiket en çok 64 karakterdir, oda kimliği daha uzun olabilir.
fn etiket(oda_id: &str) -> HSTRING {
    HSTRING::from(ozet(oda_id.as_bytes()))
}

/// The Start menu shortcut names us too, but a copy that was never installed has none. · Başlat menüsü kısayolu da bizi adlandırır; ama hiç kurulmamış kopyada o yok.
fn bildirim_adini_kaydet(app: &AppHandle) {
    let anahtar = format!(r"Software\Classes\AppUserModelId\{}", aumid().to_string_lossy());
    let simge = app.default_window_icon().and_then(|s| {
        let yol = simge_klasoru()?.join("rubychat.png");
        let mut png = Vec::new();
        let mut k = png::Encoder::new(&mut png, s.width(), s.height());
        k.set_color(png::ColorType::Rgba);
        k.set_depth(png::BitDepth::Eight);
        k.write_header().ok()?.write_image_data(s.rgba()).ok()?;
        std::fs::write(&yol, png).ok()?;
        Some(yol)
    });
    let sonuc = kayit_yaz(&anahtar, "DisplayName", "rubychat")
        .and_then(|()| simge.map_or(Ok(()), |y| kayit_yaz(&anahtar, "IconUri", &y.to_string_lossy())));
    if let Err(e) = sonuc {
        warn!("bildirim adı kaydedilemedi: {e}");
    }
}

fn gosterici() -> windows::core::Result<ToastNotifier> {
    ToastNotificationManager::CreateToastNotifierWithId(&aumid())
}

/// False when the user switched our notifications off in Windows. · Kullanıcı bildirimlerimizi Windows'ta kapattıysa false.
pub fn bildirim_izni() -> bool {
    match gosterici().and_then(|g| g.Setting()) {
        Ok(s) => s == NotificationSetting::Enabled,
        // Unknown until the first notification was shown · İlk bildirim gösterilene dek bilinmez
        Err(_) => true,
    }
}

fn simge_klasoru() -> Option<PathBuf> {
    let k = PathBuf::from(std::env::var_os("LOCALAPPDATA")?).join(format!("{KIMLIK}{}", crate::profil_eki())).join("bildirim");
    std::fs::create_dir_all(&k).ok()?;
    Some(k)
}

fn simge_klasorunu_bosalt() {
    let Some(dosyalar) = simge_klasoru().and_then(|k| std::fs::read_dir(k).ok()) else { return };
    for d in dosyalar.flatten() {
        let _ = std::fs::remove_file(d.path());
    }
}

/// Windows takes a picture only as a file, and only in these formats. · Windows resmi yalnızca dosya olarak ve yalnızca bu biçimlerde alır.
fn simge_dosyasi(bayt: &[u8]) -> Option<String> {
    let uzanti = match bayt {
        [0x89, b'P', b'N', b'G', ..] => "png",
        [0xFF, 0xD8, 0xFF, ..] => "jpg",
        [b'G', b'I', b'F', b'8', ..] => "gif",
        _ => return None,
    };
    let yol = simge_klasoru()?.join(format!("{}.{uzanti}", ozet(bayt)));
    if !yol.exists() {
        std::fs::write(&yol, bayt).ok()?;
    }
    Some(url::Url::from_file_path(&yol).ok()?.into())
}

/// Text as XML wants it; control characters are not allowed even when escaped. · XML'in istediği biçimde metin; denetim karakterleri kaçışlı bile olamaz.
fn xml(metin: &str) -> String {
    let mut s = String::with_capacity(metin.len());
    for c in metin.chars() {
        match c {
            '&' => s.push_str("&amp;"),
            '<' => s.push_str("&lt;"),
            '>' => s.push_str("&gt;"),
            '"' => s.push_str("&quot;"),
            '\'' => s.push_str("&apos;"),
            '\n' | '\t' => s.push(c),
            c if c.is_control() || matches!(c, '\u{FFFE}' | '\u{FFFF}') => {}
            c => s.push(c),
        }
    }
    s
}

fn bildirim_xml(baslik: &str, metin: &str, simge: Option<&str>) -> String {
    let resim = simge.map(|u| format!(r#"<image placement="appLogoOverride" hint-crop="circle" src="{}"/>"#, xml(u))).unwrap_or_default();
    format!(
        r#"<toast><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text>{resim}</binding></visual></toast>"#,
        xml(baslik),
        xml(metin)
    )
}

/// One notification per room: a newer message replaces it. · Oda başına bir bildirim: yeni mesaj eskisinin yerine geçer.
pub fn bildirim_goster(oda_id: &str, baslik: &str, metin: &str, simge: Option<&[u8]>) {
    let goster = || -> windows::core::Result<ToastNotification> {
        let belge = XmlDocument::new()?;
        belge.LoadXml(&HSTRING::from(bildirim_xml(baslik, metin, simge.and_then(simge_dosyasi).as_deref())))?;
        let b = ToastNotification::CreateToastNotification(&belge)?;
        b.SetTag(&etiket(oda_id))?;
        b.SetGroup(&grup())?;
        // After a restart a tap could not reach the room any more. · Yeniden başlatmadan sonra dokunma odaya ulaşamazdı.
        b.SetExpiresOnReboot(true)?;
        let oda = oda_id.to_owned();
        b.Activated(&TypedEventHandler::<ToastNotification, IInspectable>::new(move |_, _| {
            if let Some(app) = UYGULAMA.get() {
                oda_ac(app, &oda);
            }
            Ok(())
        }))?;
        gosterici()?.Show(&b)?;
        Ok(b)
    };
    match goster() {
        Ok(b) => {
            gosterilen().insert(oda_id.to_owned(), b);
        }
        Err(e) => warn!("bildirim gösterilemedi: {e}"),
    }
}

pub fn bildirim_temizle(oda_id: &str) {
    if gosterilen().remove(oda_id).is_some() {
        let _ = ToastNotificationManager::History().and_then(|g| g.RemoveGroupedTagWithId(&etiket(oda_id), &grup(), &aumid()));
    }
}

/// Also those of an earlier run. · Önceki çalıştırmanınkiler de.
pub fn bildirim_hepsini_temizle() {
    gosterilen().clear();
    let _ = ToastNotificationManager::History().and_then(|g| g.ClearWithId(&aumid()));
    simge_klasorunu_bosalt();
}

// ---- Running in the background · Arka planda çalışma ----

const ACILIS_ANAHTARI: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// The uninstaller removes the value with the product's name. · Kaldırıcı, ürün adını taşıyan değeri siler.
const ACILIS_ADI: &str = "rubychat";

pub fn arka_plan_ayarla(acik: bool, acilista: bool) {
    arka_plan_isaretle(acik);
    tepsi_ayarla(acik);
    // A second profile is for trying things: it must not take over the real one's entry. · İkinci profil denemeliktir: gerçek olanın kaydına el koymamalı.
    if !crate::profil_eki().is_empty() {
        return;
    }
    let sonuc = match std::env::current_exe() {
        Ok(program) if acik && acilista => kayit_yaz(ACILIS_ANAHTARI, ACILIS_ADI, &format!("\"{}\" {GIZLI_BASLAT}", program.display())),
        _ => kayit_sil(ACILIS_ANAHTARI, ACILIS_ADI),
    };
    if let Err(e) = sonuc {
        warn!("otomatik başlatma kaydı yazılamadı: {e}");
    }
}

// ---- Tray · Tepsi ----

const TEPSI: &str = "rubychat";
static OKUNMAMIS: AtomicUsize = AtomicUsize::new(0);

fn tepsi_ipucu() -> String {
    match (OKUNMAMIS.load(Ordering::Relaxed), crate::dil::en()) {
        (0, _) => "rubychat".to_owned(),
        (1, true) => "rubychat · 1 unread chat".to_owned(),
        (n, true) => format!("rubychat · {n} unread chats"),
        (n, false) => format!("rubychat · {n} okunmamış sohbet"),
    }
}

/// The icon is there only while closing the window keeps rubychat running. · Simge yalnızca pencereyi kapatmak rubychat'i açık tutuyorken vardır.
fn tepsi_ayarla(acik: bool) {
    let Some(app) = UYGULAMA.get() else { return };
    let a = app.clone();
    let _ = app.run_on_main_thread(move || {
        let sonuc = match (acik, a.tray_by_id(TEPSI).is_some()) {
            (true, false) => tepsi_kur(&a),
            (false, true) => {
                a.remove_tray_by_id(TEPSI);
                Ok(())
            }
            _ => Ok(()),
        };
        if let Err(e) = sonuc {
            warn!("tepsi simgesi kurulamadı: {e}");
        }
    });
}

fn tepsi_kur(app: &AppHandle) -> tauri::Result<()> {
    let goster = MenuItem::with_id(app, "goster", crate::dil::sec("rubychat'i göster", "Show rubychat"), true, None::<&str>)?;
    let cik = MenuItem::with_id(app, "cik", crate::dil::sec("Çık", "Quit"), true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&goster, &cik])?;
    let mut t = TrayIconBuilder::with_id(TEPSI)
        .tooltip(tepsi_ipucu())
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, olay| match olay.id().as_ref() {
            "goster" => pencereyi_goster(app),
            "cik" => crate::arka_plan::uygulamadan_cik(app.clone()),
            _ => {}
        })
        // The click itself takes the focus from our window, so "is it in front?" cannot be asked here: a click always shows it.
        // Tıklamanın kendisi odağı penceremizden alır; "önde mi?" diye burada sorulamaz: tıklamak her zaman gösterir.
        .on_tray_icon_event(|simge, olay| {
            if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = olay {
                pencereyi_goster(simge.app_handle());
            }
        });
    if let Some(s) = app.default_window_icon() {
        t = t.icon(s.clone());
    }
    t.build(app).map(|_| ())
}

/// Called from Tokio sync tasks. · Tokio eşitleme görevlerinden çağrılır.
pub fn tepsi_okunmamis(sayi: usize) {
    if OKUNMAMIS.swap(sayi, Ordering::Relaxed) == sayi {
        return;
    }
    if let Some(t) = UYGULAMA.get().and_then(|a| a.tray_by_id(TEPSI)) {
        let _ = t.set_tooltip(Some(tepsi_ipucu()));
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn bildirim_metni_isaretleme_olamaz() {
        let x = bildirim_xml("a & b", "</text><action/>\u{1}\"", Some("file:///C:/a%20b.png"));
        assert!(x.contains("<text>a &amp; b</text>"));
        assert!(x.contains("<text>&lt;/text&gt;&lt;action/&gt;&quot;</text>"));
        let belge = XmlDocument::new().unwrap();
        belge.LoadXml(&HSTRING::from(x)).unwrap();
    }

    #[test]
    fn pencere_ekrana_sigar() {
        assert_eq!(sigdir(791, 760, 852), (791, 760)); // fits · sığıyor
        assert_eq!(sigdir(791, 760, 720), (720, 689)); // the frame stays, the inside gets shorter · çerçeve kalır, içi kısalır
    }

    #[test]
    fn etiket_sinira_sigar() {
        assert!(etiket(&"!çok-uzun-oda:ornek.org".repeat(20)).to_string_lossy().len() <= 64);
        assert_ne!(etiket("!a:b"), etiket("!a:c"));
    }

    #[test]
    fn kayit_defteri_yazilip_silinir() {
        let anahtar = r"Software\dev.rubyyard.rubychat.deneme";
        kayit_yaz(anahtar, "ad", "değer").unwrap();
        kayit_sil(anahtar, "ad").unwrap();
        kayit_sil(anahtar, "ad").unwrap();
    }
}
