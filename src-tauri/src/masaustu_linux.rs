//! Linux desktop glue over D-Bus, with the GIO bindings WebKitGTK already brings (no new dependency):
//!  - one running copy: two processes on the same crypto store would corrupt each other's keys; a second start shows the first window.
//!  - system notifications: the Flatpak through the desktop portal (no extra permission), every other package straight to the
//!    notification service: the portal cannot tell which app an unsandboxed program is.
//! Linux masaüstü bağları, D-Bus üzerinden, WebKitGTK'nin zaten getirdiği GIO ile (yeni bağımlılık yok):
//!  - tek çalışan kopya: aynı şifreleme deposundaki iki süreç birbirinin anahtarlarını bozardı; ikinci açılış ilk pencereyi gösterir.
//!  - sistem bildirimleri: Flatpak masaüstü portalıyla (ek izin istemez), öteki paketler doğrudan bildirim servisine: portal,
//!    korumalı alanda olmayan programın hangi uygulama olduğunu bilemez.

use std::{
    collections::BTreeMap,
    sync::Mutex,
    time::{Duration, Instant},
};

use gtk::gdk_pixbuf::Pixbuf;
use tauri::AppHandle;
use tracing::warn;
use webkit2gtk::{
    gio::{self, BusType, Cancellable, DBusCallFlags, DBusConnection, DBusNodeInfo, DBusSignalFlags, MemoryInputStream},
    glib::{self, Bytes, ToVariant, Variant, VariantDict},
};

pub use crate::masaustu_ortak::*;
use crate::paket;

const PENCERE_ARAYUZ: &str = "dev.rubyyard.rubychat.Pencere";
const FDO_UYGULAMA: &str = "org.freedesktop.Application";
/// Bus name; a second profile is a copy of its own. · Veri yolu adı; ikinci profil kendi başına bir kopyadır.
fn ad() -> String {
    format!("{KIMLIK}{}", crate::profil_eki())
}
const YOL: &str = "/dev/rubyyard/rubychat";
const PORTAL: &str = "org.freedesktop.portal.Desktop";
const PORTAL_YOL: &str = "/org/freedesktop/portal/desktop";
const PORTAL_BILDIRIM: &str = "org.freedesktop.portal.Notification";
/// The notification service itself · Bildirim servisinin kendisi
const SERVIS: &str = "org.freedesktop.Notifications";
const SERVIS_YOL: &str = "/org/freedesktop/Notifications";

/// Given to the copy that an update opens: the old one is still closing, so wait for it instead of handing over to it.
/// Güncellemenin açtığı kopyaya verilir: eskisi hâlâ kapanıyordur; işi ona devretme, gitmesini bekle.
pub const YENIDEN: &str = "--yeniden";
const YENIDEN_BEKLE: Duration = Duration::from_secs(20);

const PENCERE_XML: &str = r#"
<node>
  <interface name="dev.rubyyard.rubychat.Pencere">
    <method name="Goster"/>
  </interface>
  <interface name="org.freedesktop.Application">
    <method name="Activate">
      <arg name="platform_data" type="a{sv}" direction="in"/>
    </method>
    <method name="Open">
      <arg name="uris" type="as" direction="in"/>
      <arg name="platform_data" type="a{sv}" direction="in"/>
    </method>
    <method name="ActivateAction">
      <arg name="action_name" type="s" direction="in"/>
      <arg name="parameter" type="av" direction="in"/>
      <arg name="platform_data" type="a{sv}" direction="in"/>
    </method>
  </interface>
</node>
"#;

pub(crate) fn veriyolu() -> Result<DBusConnection, glib::Error> {
    gio::bus_get_sync(BusType::Session, Cancellable::NONE)
}

/// One call to the portal that opens things. The file goes as an open handle, not as an address: outside the Flatpak's box its path may be another.
/// Bir şeyler açan portala tek çağrı. Dosya adres olarak değil açık tutamaç olarak gider: Flatpak kutusunun dışında yolu başka olabilir.
fn portalda_ac(islev: &str, dosya: std::fs::File, secenek: VariantDict) -> Result<(), glib::Error> {
    let arg = Variant::tuple_from_iter(["".to_variant(), glib::variant::Handle(0).to_variant(), secenek.end()]);
    veriyolu()?
        .call_with_unix_fd_list_sync(
            Some("org.freedesktop.portal.Desktop"),
            "/org/freedesktop/portal/desktop",
            "org.freedesktop.portal.OpenURI",
            islev,
            Some(&arg),
            None,
            DBusCallFlags::NONE,
            30_000,
            Some(&gio::UnixFDList::from_array([dosya])),
            Cancellable::NONE,
        )
        .map(|_| ())
}

/// The desktop's own "open with" window, through the portal: works the same in every package and also outside the Flatpak's box.
/// Masaüstünün kendi "birlikte aç" penceresi, portal üzerinden: her pakette aynı çalışır, Flatpak kutusunun dışına da böyle ulaşılır.
pub fn birlikte_ac(_app: &AppHandle, dosya: &std::path::Path) -> Result<(), String> {
    let f = std::fs::OpenOptions::new().read(true).write(true).open(dosya).map_err(|e| e.to_string())?;
    let secenek = VariantDict::new(None);
    secenek.insert("ask", true);
    secenek.insert("writable", true);
    portalda_ac("OpenFile", f, secenek).map_err(|e| e.to_string())
}

/// Shows a file in its folder. In a Flatpak only the portal can be reached; elsewhere the file manager is asked first, because not every desktop
/// has a portal. The opener plugin (2.7.3) is of no use here: it calls the portal by a wrong name and with an address instead of a handle.
/// Dosyayı klasöründe gösterir. Flatpak'ta yalnızca portala ulaşılır; başka yerde önce dosya yöneticisine sorulur, çünkü her masaüstünde portal
/// yok. opener eklentisi (2.7.3) burada işe yaramıyor: portalı yanlış adla ve tutamaç yerine adresle çağırıyor.
pub fn klasorde_goster(dosya: &std::path::Path) -> Result<(), String> {
    if !crate::paket::flatpak_mi() {
        let adres = url::Url::from_file_path(dosya).map_err(|()| "tam yol değil".to_owned())?;
        let arg = (vec![adres.as_str()], "").to_variant();
        let ad = "org.freedesktop.FileManager1";
        let sonuc = veriyolu().and_then(|yol| yol.call_sync(Some(ad), "/org/freedesktop/FileManager1", ad, "ShowItems", Some(&arg), None, DBusCallFlags::NONE, 10_000, Cancellable::NONE));
        if sonuc.is_ok() {
            return Ok(());
        }
    }
    let f = std::fs::File::open(dosya).map_err(|e| e.to_string())?;
    portalda_ac("OpenDirectory", f, VariantDict::new(None)).map_err(|e| e.to_string())
}

/// Call first. `false` = another copy is running and was asked to show itself (or open the argv links): exit.
/// Önce çağır. `false` = başka kopya çalışıyor ve kendini göstermesi (ya da argv bağlantılarını açması) istendi: çık.
pub fn ilk_kopya_mi() -> bool {
    // The Wayland app id; it must match the .desktop file, or the window has no icon. · Wayland uygulama kimliği; .desktop dosyasıyla aynı olmalı, yoksa pencerenin simgesi olmaz.
    glib::set_prgname(Some(KIMLIK));
    let uris = argv_baglantilari();
    let Ok(yol) = veriyolu() else {
        baglantilari_beklet(uris);
        return true;
    };
    // 4 = do not wait in the queue; the answer 3 = somebody else owns the name. · 4 = sırada bekleme; 3 yanıtı = ad başkasında.
    let istek = (ad(), 4u32).to_variant();
    let ad_iste = || {
        let yanit = yol.call_sync(
            Some("org.freedesktop.DBus"),
            "/org/freedesktop/DBus",
            "org.freedesktop.DBus",
            "RequestName",
            Some(&istek),
            None,
            DBusCallFlags::NONE,
            3000,
            Cancellable::NONE,
        );
        matches!(yanit, Ok(v) if v.child_value(0).get::<u32>() == Some(3))
    };
    let mut sahip_baska = ad_iste();
    if sahip_baska && std::env::args().any(|a| a == YENIDEN) {
        let son = Instant::now() + YENIDEN_BEKLE;
        while sahip_baska && Instant::now() < son {
            std::thread::sleep(Duration::from_millis(200));
            sahip_baska = ad_iste();
        }
    }
    if sahip_baska {
        // Direct method call to our well-known name instead of a broadcast signal: Flatpak's xdg-dbus-proxy drops peer signals
        // from another unique name, while calls to our own app-id name are always allowed.
        // Yayın sinyali yerine iyi bilinen adımıza doğrudan yöntem çağrısı: Flatpak'ın xdg-dbus-proxy'si başka benzersiz addan gelen
        // yayın sinyallerini düşürür, oysa kendi uygulama kimliğimize yapılan çağrılara her zaman izin verilir.
        if !uris.is_empty() {
            let arg = Variant::tuple_from_iter([uris.to_variant(), VariantDict::new(None).end()]);
            if let Err(e) = yol.call_sync(
                Some(&ad()),
                YOL,
                FDO_UYGULAMA,
                "Open",
                Some(&arg),
                None,
                DBusCallFlags::NONE,
                3000,
                Cancellable::NONE,
            ) {
                warn!("mevcut kopyaya Open çağrısı başarısız: {e}");
            }
        } else if let Err(e) = yol.call_sync(
            Some(&ad()),
            YOL,
            PENCERE_ARAYUZ,
            "Goster",
            None,
            None,
            DBusCallFlags::NONE,
            3000,
            Cancellable::NONE,
        ) {
            warn!("mevcut kopyaya Goster çağrısı başarısız: {e}");
        }
        return false;
    }
    baglantilari_beklet(uris);
    // The name lives as long as the connection. · Ad, bağlantı yaşadıkça durur.
    std::mem::forget(yol);
    true
}

/// Exports the single-instance & org.freedesktop.Application D-Bus object, listens for tapped notifications, and prepares the tray.
/// Call on the main thread (setup).
/// Tek kopya ve org.freedesktop.Application D-Bus nesnesini dışa aktarır, dokunulan bildirimleri dinler ve tepsiyi hazırlar.
/// Ana iş parçacığında çağır (setup).
pub fn dinle(app: &AppHandle) {
    let Ok(yol) = veriyolu() else { return };
    match DBusNodeInfo::for_xml(PENCERE_XML) {
        Ok(dugum) => {
            if let Some(arayuz) = dugum.lookup_interface(PENCERE_ARAYUZ) {
                let a = app.clone();
                if let Err(e) = yol
                    .register_object(
                        YOL,
                        &arayuz,
                        move |_, _, _, _, yontem, _, cagri| match yontem {
                        "Goster" => {
                            pencereyi_goster_ana_iplikte(&a);
                            cagri.return_value(None);
                        }
                        _ => cagri.return_dbus_error("org.freedesktop.DBus.Error.UnknownMethod", "bilinmeyen yöntem"),
                        },
                        // No properties on these interfaces (GDBus rejects unknown names before calling this).
                        // Bu arayüzlerde özellik yok (GDBus bilinmeyen adları bunu çağırmadan reddeder).
                        |_, _, _, _, _| "".to_variant(),
                        |_, _, _, _, _, _| false,
                    )
                {
                    warn!("pencere D-Bus nesnesi kaydedilemedi: {e}");
                }
            }
            if let Some(arayuz) = dugum.lookup_interface(FDO_UYGULAMA) {
                let a = app.clone();
                if let Err(e) = yol
                    .register_object(
                        YOL,
                        &arayuz,
                        move |_, _, _, _, yontem, parametre, cagri| match yontem {
                        "Open" => {
                            pencereyi_goster_ana_iplikte(&a);
                            if parametre.n_children() > 0 {
                                if let Some(uris) = parametre.child_value(0).get::<Vec<String>>() {
                                    for uri in uris {
                                        if baglanti_mi(&uri) {
                                            baglanti_yay(&a, uri);
                                        }
                                    }
                                }
                            }
                            cagri.return_value(None);
                        }
                        "Activate" | "ActivateAction" => {
                            pencereyi_goster_ana_iplikte(&a);
                            cagri.return_value(None);
                        }
                        _ => cagri.return_dbus_error("org.freedesktop.DBus.Error.UnknownMethod", "bilinmeyen yöntem"),
                        },
                        // No properties on these interfaces (GDBus rejects unknown names before calling this).
                        // Bu arayüzlerde özellik yok (GDBus bilinmeyen adları bunu çağırmadan reddeder).
                        |_, _, _, _, _| "".to_variant(),
                        |_, _, _, _, _, _| false,
                    )
                {
                    warn!("org.freedesktop.Application kaydedilemedi: {e}");
                }
            }
        }
        Err(e) => warn!("pencere D-Bus XML'i çözülemedi: {e}"),
    }
    let a = app.clone();
    if paket::flatpak_mi() {
        yol.signal_subscribe(
            Some(PORTAL),
            Some(PORTAL_BILDIRIM),
            Some("ActionInvoked"),
            Some(PORTAL_YOL),
            None,
            DBusSignalFlags::NONE,
            move |_, _, _, _, _, p| {
                if let Some(oda) = p.child_value(0).get::<String>() {
                    oda_ac(&a, &oda);
                }
            },
        );
    } else {
        // Every program hears about every notification here: only the numbers we were given are ours.
        // Burada her program her bildirimi duyar: yalnızca bize verilen numaralar bizimdir.
        yol.signal_subscribe(
            Some(SERVIS),
            Some(SERVIS),
            Some("ActionInvoked"),
            Some(SERVIS_YOL),
            None,
            DBusSignalFlags::NONE,
            move |_, _, _, _, _, p| {
                let Some(no) = p.child_value(0).get::<u32>() else { return };
                let oda = gosterilen().iter().find(|(_, n)| **n == no).map(|(o, _)| o.clone());
                if let Some(oda) = oda {
                    oda_ac(&a, &oda);
                }
            },
        );
        yol.signal_subscribe(Some(SERVIS), Some(SERVIS), Some("NotificationClosed"), Some(SERVIS_YOL), None, DBusSignalFlags::NONE, |_, _, _, _, _, p| {
            if let Some(no) = p.child_value(0).get::<u32>() {
                gosterilen().retain(|_, n| *n != no);
            }
        });
    }
    std::mem::forget(yol);
    crate::tepsi_linux::baslat(app);
}

fn portal(yontem: &str, arg: &Variant) -> Result<(), glib::Error> {
    veriyolu()?
        .call_sync(Some(PORTAL), PORTAL_YOL, PORTAL_BILDIRIM, yontem, Some(arg), None, DBusCallFlags::NONE, 3000, Cancellable::NONE)
        .map(|_| ())
}

/// Ensures portal notification icon bytes are PNG or JPEG (converting WebP/GIF/etc. to PNG so every daemon accepts them).
/// Portal bildirim simgesi baytlarının PNG ya da JPEG olmasını sağlar (WebP/GIF vb. PNG'ye çevrilir; her bildirim servisi kabul etsin).
fn bildirim_simgesi_hazirla(bayt: &[u8]) -> Option<Vec<u8>> {
    if bayt.is_empty() {
        return None;
    }
    if bayt.starts_with(&[0x89, b'P', b'N', b'G']) || bayt.starts_with(&[0xFF, 0xD8]) {
        return Some(bayt.to_vec());
    }
    let akis = MemoryInputStream::from_bytes(&Bytes::from(bayt));
    let pb = Pixbuf::from_stream(&akis, Cancellable::NONE).ok()?;
    pb.save_to_bufferv("png", &[("compression", "1")]).ok()
}

/// Rooms with a notification on screen and its number (always 0 with the portal, which goes by room id); neither can list them back.
/// Ekranda bildirimi olan odalar ve bildirimin numarası (oda kimliğiyle çalışan portalda hep 0); ikisi de bunları geri listeleyemez.
static GOSTERILEN: Mutex<BTreeMap<String, u32>> = Mutex::new(BTreeMap::new());

fn gosterilen() -> std::sync::MutexGuard<'static, BTreeMap<String, u32>> {
    GOSTERILEN.lock().unwrap_or_else(|e| e.into_inner())
}

/// One notification per room: a newer message replaces it. · Oda başına bir bildirim: yeni mesaj eskisinin yerine geçer.
pub fn bildirim_goster(oda_id: &str, baslik: &str, metin: &str, simge: Option<&[u8]>) {
    let sonuc = if paket::flatpak_mi() { portal_bildirimi(oda_id, baslik, metin, simge).map(|()| 0) } else { servis_bildirimi(oda_id, baslik, metin, simge) };
    match sonuc {
        Ok(no) => {
            gosterilen().insert(oda_id.to_owned(), no);
        }
        Err(e) => warn!("bildirim gösterilemedi: {e}"),
    }
}

fn portal_bildirimi(oda_id: &str, baslik: &str, metin: &str, simge: Option<&[u8]>) -> Result<(), glib::Error> {
    let hazir_simge = simge.and_then(bildirim_simgesi_hazirla);
    let yolla = |ikon: Option<&Vec<u8>>| {
        let d = VariantDict::new(None);
        d.insert("title", baslik);
        d.insert("body", metin);
        d.insert("default-action", "ac");
        if let Some(bayt) = ikon {
            // Serialized GBytesIcon: `(sv)` with tag `"bytes"` and `ay` image payload, per org.freedesktop.portal.Notification.
            // `insert_value` inserts `(sv)` directly into `a{sv}` without double-boxing it as `v`.
            // Serileştirilmiş GBytesIcon: org.freedesktop.portal.Notification gereği `"bytes"` etiketi ve `ay` resim verisiyle `(sv)`.
            // `insert_value`, `(sv)` değerini `v` içine iki kez sarmadan doğrudan `a{sv}` sözlüğüne koyar.
            let gicon = Variant::tuple_from_iter(["bytes".to_variant(), Variant::from_variant(&bayt.to_variant())]);
            d.insert_value("icon", &gicon);
        }
        let arg = Variant::tuple_from_iter([oda_id.to_variant(), d.end()]);
        portal("AddNotification", &arg)
    };
    match yolla(hazir_simge.as_ref()) {
        // If a portal rejects the bytes icon (e.g. older daemon), fall back to showing the notification without an icon.
        // Portal bayt simgesini reddederse (ör. eski servis), bildirimi simgesiz göstermeye düş.
        Err(_) if hazir_simge.is_some() => yolla(None),
        s => s,
    }
}

fn servis(yontem: &str, arg: &Variant) -> Result<Variant, glib::Error> {
    veriyolu()?.call_sync(Some(SERVIS), SERVIS_YOL, SERVIS, yontem, Some(arg), None, DBusCallFlags::NONE, 3000, Cancellable::NONE)
}

/// Returns the notification's number. · Bildirimin numarasını döndürür.
fn servis_bildirimi(oda_id: &str, baslik: &str, metin: &str, simge: Option<&[u8]>) -> Result<u32, glib::Error> {
    let eski = gosterilen().get(oda_id).copied().unwrap_or(0);
    let d = VariantDict::new(None);
    d.insert("desktop-entry", KIMLIK);
    d.insert("category", "im.received");
    if let Some(resim) = simge.and_then(resim_verisi) {
        d.insert_value("image-data", &resim);
    }
    // The body is markup for most services: a message must not be read as tags. · Gövde çoğu servis için işaretlemedir: mesaj etiket sanılmamalı.
    let govde = glib::markup_escape_text(metin);
    let arg = Variant::tuple_from_iter([
        "rubychat".to_variant(),
        eski.to_variant(),
        KIMLIK.to_variant(),
        baslik.to_variant(),
        govde.as_str().to_variant(),
        ["default", crate::dil::sec("Aç", "Open")].to_variant(),
        d.end(),
        (-1i32).to_variant(),
    ]);
    Ok(servis("Notify", &arg)?.child_value(0).get::<u32>().unwrap_or(0))
}

/// `(iiibiiay)`: width, height, row length, transparency, bits, channels, pixels. · Genişlik, yükseklik, satır boyu, saydamlık, bit, kanal, pikseller.
fn resim_verisi(bayt: &[u8]) -> Option<Variant> {
    let akis = MemoryInputStream::from_bytes(&Bytes::from(bayt));
    let pb = Pixbuf::from_stream_at_scale(&akis, 96, 96, true, Cancellable::NONE).ok()?;
    let pikseller = pb.read_pixel_bytes();
    Some(Variant::tuple_from_iter([
        pb.width().to_variant(),
        pb.height().to_variant(),
        pb.rowstride().to_variant(),
        pb.has_alpha().to_variant(),
        pb.bits_per_sample().to_variant(),
        pb.n_channels().to_variant(),
        pikseller.as_ref().to_variant(),
    ]))
}

fn bildirim_kapat(oda_id: &str, no: u32) {
    let _ = if paket::flatpak_mi() { portal("RemoveNotification", &(oda_id,).to_variant()) } else { servis("CloseNotification", &(no,).to_variant()).map(|_| ()) };
}

pub fn bildirim_temizle(oda_id: &str) {
    let no = gosterilen().remove(oda_id);
    // The portal also keeps those of an earlier run. · Portal önceki çalıştırmanınkileri de tutar.
    if no.is_some() || paket::flatpak_mi() {
        bildirim_kapat(oda_id, no.unwrap_or(0));
    }
}

pub fn bildirim_hepsini_temizle() {
    let odalar = std::mem::take(&mut *gosterilen());
    for (oda, no) in odalar {
        bildirim_kapat(&oda, no);
    }
}

// ---- Clipboard · Pano ----
// WebKitGTK gives our custom scheme no `navigator.clipboard`, and a pasted picture often reaches the page without its bytes: GTK's own
// clipboard has neither problem. It lives on the main thread; the answer comes back through a channel.
// WebKitGTK özel şemamıza `navigator.clipboard` vermez, yapıştırılan resim de çoğu kez sayfaya verisi olmadan gelir: GTK'nin kendi
// panosunda iki sorun da yok. Pano ana iş parçacığında yaşar; yanıt bir kanaldan döner.
fn pano() -> gtk::Clipboard {
    gtk::Clipboard::get(&gtk::gdk::SELECTION_CLIPBOARD)
}

pub fn pano_yaz(app: &AppHandle, metin: String) -> bool {
    app.run_on_main_thread(move || {
        let p = pano();
        p.set_text(&metin);
        // Survives the app closing, where a clipboard manager runs. · Pano yöneticisi varsa uygulama kapanınca da kalır.
        p.store();
    })
    .is_ok()
}

/// The picture on the clipboard as PNG. · Panodaki resim, PNG olarak.
pub async fn pano_resim(app: &AppHandle) -> Option<Vec<u8>> {
    let (yolla, al) = tokio::sync::oneshot::channel();
    app.run_on_main_thread(move || {
        // Screenshot tools put the PNG file itself on the clipboard: take those bytes as they are. Decoding to a pixbuf and
        // encoding PNG again took ~2 s for a full-screen shot, on the UI thread, which froze the window.
        // Ekran görüntüsü araçları panoya PNG dosyasının kendisini koyar: o baytları olduğu gibi al. Pixbuf'a çözüp yeniden PNG
        // kodlamak tam ekran bir görüntüde ~2 sn sürüyordu ve arayüz iş parçacığında olduğu için pencereyi donduruyordu.
        let p = pano();
        p.request_contents(&gtk::gdk::Atom::intern("image/png"), move |pano, secim| {
            let ham = secim.data();
            if ham.len() > 8 && ham.starts_with(&[0x89, b'P', b'N', b'G']) {
                let _ = yolla.send(Some(ham));
                return;
            }
            // Fallback (an app offered only another image format): convert, with the fastest PNG compression.
            // Yedek (uygulama yalnızca başka bir resim biçimi sundu): dönüştür, en hızlı PNG sıkıştırmasıyla.
            pano.request_image(move |_, resim| {
                let _ = yolla.send(resim.and_then(|r| r.save_to_bufferv("png", &[("compression", "1")]).ok()));
            });
        });
    })
    .ok()?;
    tokio::time::timeout(std::time::Duration::from_secs(5), al).await.ok()?.ok()?
}

// ---- Running in the background · Arka planda çalışma ----
// Closing the window only hides it while this is on: the process keeps syncing and the notifications keep coming, like other chat
// apps. The Flatpak tells the desktop through the background portal (GNOME lists rubychat under "background apps", where it can also be
// quit), which also writes the entry that starts rubychat hidden at login; the other packages write that entry themselves.
// Bu açıkken pencereyi kapatmak yalnızca gizler: süreç eşitlemeye devam eder, bildirimler gelir; öteki sohbet uygulamaları gibi.
// Flatpak bunu arka plan portalıyla masaüstüne söyler (GNOME rubychat'i "arka plan uygulamaları"nda listeler, oradan da kapatılabilir);
// portal, oturum açılışında rubychat'i gizli başlatan kaydı da yazar. Öteki paketler o kaydı kendileri yazar.

pub fn arka_plan_ayarla(acik: bool, acilista: bool) {
    arka_plan_isaretle(acik);
    crate::tepsi_linux::etkin_ayarla(acik);
    if !paket::flatpak_mi() {
        if let Err(e) = acilis_kaydi(acik && acilista) {
            warn!("otomatik başlatma kaydı yazılamadı: {e}");
        }
        return;
    }
    let d = VariantDict::new(None);
    d.insert("reason", crate::dil::sec("Pencere kapalıyken mesajları eşitlemek ve bildirim göstermek için", "To sync messages and show notifications while the window is closed"));
    d.insert("autostart", acik && acilista);
    d.insert("commandline", vec!["rubychat".to_owned(), GIZLI_BASLAT.to_owned()]);
    d.insert("dbus-activatable", false);
    let arg = Variant::tuple_from_iter(["".to_variant(), d.end()]);
    // The answer comes later as a portal Request signal; nothing here depends on it. · Yanıt sonra portal Request sinyaliyle gelir; burada ona bağlı bir şey yok.
    let sonuc = veriyolu().and_then(|y| {
        y.call_sync(Some(PORTAL), PORTAL_YOL, "org.freedesktop.portal.Background", "RequestBackground", Some(&arg), None, DBusCallFlags::NONE, 5000, Cancellable::NONE)
    });
    if let Err(e) = sonuc {
        warn!("arka plan portalı yanıt vermedi: {e}");
    }
}

/// Writes or removes the autostart entry of this user. · Bu kullanıcının otomatik başlatma kaydını yazar ya da kaldırır.
fn acilis_kaydi(acik: bool) -> std::io::Result<()> {
    // A second profile is for trying things: it must not take over the real one's entry. · İkinci profil denemeliktir: gerçek olanın kaydına el koymamalı.
    if !crate::profil_eki().is_empty() {
        return Ok(());
    }
    let klasor = glib::user_config_dir().join("autostart");
    let yol = klasor.join(format!("{KIMLIK}.desktop"));
    if !acik {
        return match std::fs::remove_file(&yol) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e),
            _ => Ok(()),
        };
    }
    // An AppImage may be renamed or moved: written again at every start. · AppImage'ın adı ya da yeri değişebilir: her açılışta yeniden yazılır.
    let Some(program) = paket::appimage_yolu().or_else(|| std::env::current_exe().ok()) else { return Ok(()) };
    let kayit = format!(
        "[Desktop Entry]\nType=Application\nName=rubychat\nExec={} {GIZLI_BASLAT}\nIcon={KIMLIK}\nX-GNOME-Autostart-enabled=true\n",
        exec_yolu(&program.to_string_lossy())
    );
    if std::fs::read_to_string(&yol).is_ok_and(|v| v == kayit) {
        return Ok(());
    }
    std::fs::create_dir_all(&klasor)?;
    std::fs::write(&yol, kayit)
}

/// A path as the `Exec` key wants it: quoted, with the special characters escaped for the quotes and then for the file.
/// `Exec` anahtarının istediği biçimde yol: tırnaklı; özel karakterler önce tırnak, sonra dosya için kaçışlı.
fn exec_yolu(yol: &str) -> String {
    let mut s = String::from("\"");
    for c in yol.chars() {
        match c {
            '"' | '`' | '$' => s.extend(["\\\\", c.encode_utf8(&mut [0; 4])]),
            '\\' => s.push_str("\\\\\\\\"),
            '%' => s.push_str("%%"),
            _ => s.push(c),
        }
    }
    s.push('"');
    s
}

/// Updates the system tray unread-room count (called from Tokio sync tasks).
/// Sistem tepsisindeki okunmamış oda sayısını günceller (Tokio eşitleme görevlerinden çağrılır).
pub fn tepsi_okunmamis(sayi: usize) {
    crate::tepsi_linux::okunmamis_ayarla(sayi);
}

#[cfg(test)]
mod testler {
    use super::exec_yolu;

    #[test]
    fn exec_kacislari() {
        assert_eq!(exec_yolu("/usr/bin/rubychat"), r#""/usr/bin/rubychat""#);
        assert_eq!(exec_yolu("/home/a/%50 $x/r.AppImage"), r#""/home/a/%%50 \\$x/r.AppImage""#);
        assert_eq!(exec_yolu(r"/a\b"), r#""/a\\\\b""#);
    }
}
