//! How this copy of rubychat was installed. The updater offers the same kind of file again and says how to install it; on Linux only
//! the Flatpak goes through the desktop portals.
//! Bu rubychat kopyası nasıl kuruldu. Güncelleyici aynı tür dosyayı sunar ve nasıl kurulacağını söyler; Linux'ta masaüstü portallarını
//! yalnızca Flatpak kullanır.

use std::sync::OnceLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub enum Paket {
    Apk,
    Flatpak,
    AppImage,
    Deb,
    Rpm,
    /// The Windows installer · Windows kurucusu
    Kurucu,
    /// Built by hand, or packaged by somebody else: they update it, not we. · Elle derlenmiş ya da başkası paketlemiş: onlar günceller, biz değil.
    Diger,
}

impl Paket {
    /// The name the UI knows (`PaketTuru` in tipler.ts). · Arayüzün bildiği ad (tipler.ts'te `PaketTuru`).
    pub fn ad(self) -> &'static str {
        match self {
            Paket::Apk => "apk",
            Paket::Flatpak => "flatpak",
            Paket::AppImage => "appimage",
            Paket::Deb => "deb",
            Paket::Rpm => "rpm",
            Paket::Kurucu => "kurucu",
            Paket::Diger => "diger",
        }
    }

    /// End of its file's name in a release (surum.yml, "Yayınla"). · Sürümdeki dosyasının adının sonu (surum.yml, "Yayınla").
    pub fn dosya_sonu(self) -> Option<&'static str> {
        match self {
            Paket::Apk => Some(".apk"),
            Paket::Flatpak => Some("-x86_64.flatpak"),
            Paket::AppImage => Some("-x86_64.AppImage"),
            Paket::Deb => Some("-amd64.deb"),
            Paket::Rpm => Some("-x86_64.rpm"),
            Paket::Kurucu => Some("-x64-setup.exe"),
            Paket::Diger => None,
        }
    }

    /// The way out when the app cannot install the update itself (no password window, no portal); the UI puts the file's path in `{dosya}`.
    /// Uygulama güncellemeyi kendisi kuramazsa (parola penceresi ya da portal yoksa) çıkış yolu; arayüz `{dosya}` yerine dosyanın yolunu koyar.
    pub fn kurma_komutu(self, on_surum: bool) -> Option<&'static str> {
        match self {
            // Betas are not at the address, only on GitHub. From the address once, and every later update comes by itself.
            // Betalar adreste değil, yalnızca GitHub'da. Adresten bir kez kurulunca sonraki güncellemeler kendiliğinden gelir.
            Paket::Flatpak if on_surum => Some("flatpak install --user --bundle {dosya}"),
            // The .flatpakref would be shorter, but Flatpak refuses it for an app that is installed, `--reinstall` or not.
            // .flatpakref daha kısa olurdu ama Flatpak, kurulu bir uygulama için onu `--reinstall` ile de kabul etmez.
            Paket::Flatpak => Some(concat!(
                "flatpak remote-add --user --if-not-exists rubychat https://shuraimr.github.io/rubychat/rubychat.flatpakrepo",
                " && flatpak install --user --reinstall rubychat dev.rubyyard.rubychat"
            )),
            Paket::Deb => Some("sudo apt install {dosya}"),
            Paket::Rpm if suse_mi() => Some("sudo zypper install --allow-unsigned-rpm {dosya}"),
            Paket::Rpm => Some("sudo dnf install {dosya}"),
            _ => None,
        }
    }
}

fn suse_mi() -> bool {
    std::fs::read_to_string("/etc/os-release").is_ok_and(|m| suse_metni(&m))
}

/// ID / ID_LIKE of openSUSE and SLE · openSUSE ve SLE'nin ID / ID_LIKE'ı
fn suse_metni(os_release: &str) -> bool {
    os_release
        .lines()
        .filter_map(|s| s.strip_prefix("ID=").or_else(|| s.strip_prefix("ID_LIKE=")))
        .any(|d| d.contains("suse"))
}

pub fn tur() -> Paket {
    static TUR: OnceLock<Paket> = OnceLock::new();
    *TUR.get_or_init(bul)
}

#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn flatpak_mi() -> bool {
    tur() == Paket::Flatpak
}

/// The AppImage file itself (the running program is inside the image it mounts). · AppImage dosyasının kendisi (çalışan program onun bağladığı görüntünün içindedir).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
pub fn appimage_yolu() -> Option<std::path::PathBuf> {
    let yol = std::path::PathBuf::from(std::env::var_os("APPIMAGE")?);
    // The variable is inherited: a terminal that is an AppImage itself would pass its own on. · Değişken miras kalır: kendisi AppImage olan bir uçbirim kendininkini aktarırdı.
    let ic = std::path::PathBuf::from(std::env::var_os("APPDIR")?);
    let ben = std::env::current_exe().ok()?;
    (ben.starts_with(&ic) && yol.is_file()).then_some(yol)
}

/// Environment for a program that is not ours. An AppImage points library and plugin paths into itself; a browser started with them
/// would load our copies instead of its own and fail to start.
/// Bizim olmayan bir programın ortamı. AppImage kitaplık ve eklenti yollarını kendi içine çevirir; onlarla açılan tarayıcı kendi
/// kitaplıkları yerine bizimkileri yükler ve açılamazdı.
#[cfg(target_os = "linux")]
pub fn disari_ortami(komut: &mut std::process::Command) {
    komut.current_dir("/");
    let Some(ic) = std::env::var("APPDIR").ok().filter(|_| tur() == Paket::AppImage) else { return };
    for (ad, deger) in std::env::vars() {
        if let Some(yeni) = disari_degeri(&deger, &ic) {
            if yeni.is_empty() {
                komut.env_remove(&ad);
            } else {
                komut.env(&ad, yeni);
            }
        }
    }
    for ad in ["APPIMAGE", "APPDIR", "ARGV0", "OWD"] {
        komut.env_remove(ad);
    }
}

/// The value without the parts that point into the image; None = there are none. · Görüntünün içini gösteren parçaları çıkarılmış değer; None = öyle parça yok.
#[cfg(target_os = "linux")]
fn disari_degeri(deger: &str, ic: &str) -> Option<String> {
    let icte = |p: &str| p == ic || p.strip_prefix(ic).is_some_and(|k| k.starts_with('/'));
    if !deger.split(':').any(icte) {
        return None;
    }
    Some(deger.split(':').filter(|p| !p.is_empty() && !icte(p)).collect::<Vec<_>>().join(":"))
}

#[cfg(target_os = "linux")]
fn bul() -> Paket {
    if std::path::Path::new("/.flatpak-info").exists() {
        return Paket::Flatpak;
    }
    if appimage_yolu().is_some() {
        return Paket::AppImage;
    }
    // paket/linux.sh puts this file next to the program: /usr/bin/rubychat → /usr/lib/rubychat/paket
    // paket/linux.sh bu dosyayı programın yanına koyar: /usr/bin/rubychat → /usr/lib/rubychat/paket
    let isaret = std::env::current_exe().ok().and_then(|b| Some(b.parent()?.parent()?.join("lib/rubychat/paket")));
    match isaret.and_then(|y| std::fs::read_to_string(y).ok()).as_deref().map(str::trim) {
        Some("deb") => Paket::Deb,
        Some("rpm") => Paket::Rpm,
        _ => Paket::Diger,
    }
}

#[cfg(target_os = "windows")]
fn bul() -> Paket {
    // The installer leaves its uninstaller beside the program. · Kurucu, kaldırıcısını programın yanına bırakır.
    let kaldirici = std::env::current_exe().ok().and_then(|b| Some(b.parent()?.join("uninstall.exe").is_file()));
    if kaldirici == Some(true) { Paket::Kurucu } else { Paket::Diger }
}

#[cfg(target_os = "android")]
fn bul() -> Paket {
    Paket::Apk
}

#[cfg(not(any(target_os = "linux", target_os = "windows", target_os = "android")))]
fn bul() -> Paket {
    Paket::Diger
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn dosya_sonlari_birbirine_karismaz() {
        let hepsi = [Paket::Apk, Paket::Flatpak, Paket::AppImage, Paket::Deb, Paket::Rpm, Paket::Kurucu];
        for a in hepsi {
            let ad = format!("rubychat-0.2.0{}", a.dosya_sonu().unwrap());
            for b in hepsi {
                assert_eq!(ad.ends_with(b.dosya_sonu().unwrap()), a == b, "{ad} / {b:?}");
            }
        }
        assert_eq!(Paket::Diger.dosya_sonu(), None);
    }

    #[test]
    #[cfg(target_os = "linux")]
    fn ortamdan_goruntu_cikar() {
        let ic = "/tmp/.mount_rubyAb";
        assert_eq!(disari_degeri("/usr/share:/usr/local/share", ic), None);
        assert_eq!(disari_degeri("/tmp/.mount_rubyAbc/usr/lib", ic), None, "başka bir görüntü");
        assert_eq!(disari_degeri("/tmp/.mount_rubyAb/usr/lib::/usr/lib", ic).as_deref(), Some("/usr/lib"));
        assert_eq!(disari_degeri("/tmp/.mount_rubyAb/usr/lib/gst", ic).as_deref(), Some(""));
    }

    #[test]
    fn suse_ayirt_edilir() {
        assert!(suse_metni("NAME=\"openSUSE Tumbleweed\"\nID=\"opensuse-tumbleweed\"\nID_LIKE=\"opensuse suse\""));
        assert!(!suse_metni("NAME=\"Fedora Linux\"\nID=fedora\nVARIANT_ID=workstation"));
        assert!(!suse_metni("NAME=Nobara\nID=nobara\nID_LIKE=\"rhel centos fedora\"\nHOME_URL=\"https://suse.example\""));
    }
}
