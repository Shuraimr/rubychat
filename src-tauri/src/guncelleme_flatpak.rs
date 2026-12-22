//! A Flatpak updates itself through Flatpak's own portal: the new version comes from the address the package was installed from
//! (flatpak/derle.sh), Flatpak checks its signature, and no hole into the system is needed. The first time, the system asks the person.
//! Flatpak kendini Flatpak'ın kendi portalıyla günceller: yeni sürüm paketin kurulduğu adresten gelir (flatpak/derle.sh), imzasını Flatpak
//! denetler ve sisteme açılan bir delik gerekmez. İlk seferinde sistem kişiye sorar.

use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    time::{Duration, Instant},
};

use tracing::warn;
use webkit2gtk::{
    gio::{Cancellable, DBusCallFlags, DBusConnection, DBusSignalFlags},
    glib::{self, ToVariant, Variant, VariantDict, VariantTy},
};

use crate::masaustu_linux::{veriyolu, YENIDEN};

const AD: &str = "org.freedesktop.portal.Flatpak";
const YOL: &str = "/org/freedesktop/portal/Flatpak";
const IZLEYICI: &str = "org.freedesktop.portal.Flatpak.UpdateMonitor";
/// Without any sign of life for this long we stop waiting. · Bu kadar süre hiç ses çıkmazsa beklemeyi bırakırız.
const SESSIZLIK: Duration = Duration::from_secs(600);

#[derive(Debug)]
pub enum Engel {
    /// Installing again from our address is the way out: the copy knows no address, or the portal is missing or was told "no".
    /// Çıkış yolu bizim adresimizden yeniden kurmak: kopya adres bilmiyor ya da portal yok ya da ona "hayır" denmiş.
    Olmaz(String),
    Iptal,
    /// Network, disk … : trying again may help. · Ağ, disk … : yeniden denemek işe yarayabilir.
    Hata(String),
}

/// Installs the new version and calls `ilerleme` with 0–100. Blocks: give it a thread of its own.
/// Yeni sürümü kurar, `ilerleme`yi 0–100 ile çağırır. Bekletir: kendi iş parçacığında çalıştır.
pub fn guncelle(iptal: &AtomicBool, ilerleme: impl FnMut(u32)) -> Result<(), Engel> {
    // The portal's signals arrive on the context of the thread that asked for them. · Portalın sinyalleri, onları isteyen iş parçacığının bağlamına gelir.
    let baglam = glib::MainContext::new();
    baglam
        .with_thread_default(|| {
            let yol = veriyolu().map_err(engel)?;
            let cagir = |nesne: &str, arayuz: &str, yontem: &str, arg: Option<&Variant>, bekle: i32| {
                yol.call_sync(Some(AD), nesne, arayuz, yontem, arg, None, DBusCallFlags::NONE, bekle, Cancellable::NONE)
            };
            let bos = || VariantDict::new(None).end();
            let yanit = cagir(YOL, AD, "CreateUpdateMonitor", Some(&Variant::tuple_from_iter([bos()])), 10_000).map_err(engel)?;
            let izleyici = yanit.child_value(0).str().unwrap_or_default().to_owned();
            let (gonder, al) = mpsc::channel::<Variant>();
            let kayit = yol.signal_subscribe(Some(AD), Some(IZLEYICI), Some("Progress"), Some(&izleyici), None, DBusSignalFlags::NONE, move |_, _, _, _, _, v| {
                let _ = gonder.send(v.child_value(0));
            });
            // The answer comes after the person has answered the system's question, however long that takes.
            // Yanıt, kişi sistemin sorusunu yanıtladıktan sonra gelir; ne kadar sürerse sürsün.
            let arg = Variant::tuple_from_iter(["".to_variant(), bos()]);
            let sonuc = cagir(&izleyici, IZLEYICI, "Update", Some(&arg), i32::MAX).map_err(engel).and_then(|_| izle(&baglam, &al, iptal, ilerleme));
            yol.signal_unsubscribe(kayit);
            // Closing also stops an installation that still runs. · Kapatmak, hâlâ süren kurulumu da durdurur.
            let _ = cagir(&izleyici, IZLEYICI, "Close", None, 10_000);
            sonuc
        })
        .map_err(|e| Engel::Hata(e.to_string()))?
}

fn izle(baglam: &glib::MainContext, al: &mpsc::Receiver<Variant>, iptal: &AtomicBool, mut ilerleme: impl FnMut(u32)) -> Result<(), Engel> {
    let mut son_ses = Instant::now();
    loop {
        while baglam.iteration(false) {}
        while let Ok(v) = al.try_recv() {
            son_ses = Instant::now();
            let d = VariantDict::new(Some(&v));
            let sayi = |ad: &str| d.lookup::<u32>(ad).ok().flatten().unwrap_or(0);
            let metin = |ad: &str| d.lookup::<String>(ad).ok().flatten().unwrap_or_default();
            match sayi("status") {
                0 => ilerleme((sayi("op") * 100 + sayi("progress")) / sayi("n_ops").max(1)),
                1 => return Err(Engel::Olmaz("bu kopyanın adresinde yeni sürüm yok".into())),
                2 => return Ok(()),
                _ => return Err(ayir(&metin("error"), metin("error_message"))),
            }
        }
        if iptal.load(Ordering::SeqCst) {
            return Err(Engel::Iptal);
        }
        if son_ses.elapsed() > SESSIZLIK {
            return Err(Engel::Hata("Flatpak: zaman aşımı".into()));
        }
        std::thread::sleep(Duration::from_millis(50));
    }
}

fn engel(e: glib::Error) -> Engel {
    ayir(&e.to_string(), e.to_string())
}

/// By the D-Bus error's name; GDBus writes it at the start of the message. · D-Bus hatasının adına göre; GDBus onu iletinin başına yazar.
fn ayir(ad: &str, metin: String) -> Engel {
    const OLMAZLAR: [&str; 5] = ["NotSupported", "AccessDenied", "ServiceUnknown", "UnknownMethod", "UnknownInterface"];
    if OLMAZLAR.iter().any(|o| ad.contains(o)) { Engel::Olmaz(metin) } else { Engel::Hata(metin) }
}

/// Opens the version that was just installed; it waits until this copy is gone. · Az önce kurulan sürümü açar; o, bu kopya gidene dek bekler.
pub fn yeni_kopyayi_ac() -> Result<(), glib::Error> {
    let yol: DBusConnection = veriyolu()?;
    // Working folder, program, open files, environment, 2 = "the latest version", options · Çalışma klasörü, program, açık dosyalar, ortam, 2 = "en yeni sürüm", seçenekler
    let arg = Variant::parse(Some(VariantTy::new("(ayaaya{uh}a{ss}ua{sv})").expect("geçerli tür")), &format!("(b'', [b'rubychat', b'{YENIDEN}'], {{}}, {{}}, 2, {{}})"))?;
    yol.call_sync(Some(AD), YOL, AD, "Spawn", Some(&arg), None, DBusCallFlags::NONE, 30_000, Cancellable::NONE).map(|_| ())
}

/// `flatpak run dev.rubyyard.rubychat --guncelle`: the same update without a window. The automatic test uses it (paket/dene-flatpak.sh).
/// `flatpak run dev.rubyyard.rubychat --guncelle`: aynı güncelleme, penceresiz. Otomatik deneme bunu kullanır (paket/dene-flatpak.sh).
pub fn komut_satirindan() -> i32 {
    let mut son = None;
    let sonuc = guncelle(&AtomicBool::new(false), |y| {
        if son != Some(y) {
            println!("%{y}");
            son = Some(y);
        }
    });
    match sonuc {
        Ok(()) => match yeni_kopyayi_ac() {
            Ok(()) => 0,
            Err(e) => {
                warn!("yeni sürüm açılamadı: {e}");
                1
            }
        },
        Err(Engel::Olmaz(n)) => {
            eprintln!("{n}\n{}", crate::paket::Paket::Flatpak.kurma_komutu(false).unwrap_or_default());
            3
        }
        Err(e) => {
            eprintln!("{e:?}");
            1
        }
    }
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn portal_hatalari_ayrilir() {
        assert!(matches!(ayir("GDBus.Error:org.freedesktop.DBus.Error.ServiceUnknown: yok", String::new()), Engel::Olmaz(_)));
        assert!(matches!(ayir("org.freedesktop.DBus.Error.NotSupported", String::new()), Engel::Olmaz(_)));
        assert!(matches!(ayir("org.freedesktop.DBus.Error.Failed", String::new()), Engel::Hata(_)));
    }

    #[test]
    fn yeni_kopya_cagrisi_portalin_turunde() {
        let metin = format!("(b'', [b'rubychat', b'{YENIDEN}'], {{}}, {{}}, 2, {{}})");
        assert!(Variant::parse(Some(VariantTy::new("(ayaaya{uh}a{ss}ua{sv})").unwrap()), &metin).is_ok());
    }
}
