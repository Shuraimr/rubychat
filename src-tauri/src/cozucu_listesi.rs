//! A video decoder installed later stays unseen: GStreamer keeps a list of what its plugins can do and renews it only when a PLUGIN file changes,
//! not when the ffmpeg library behind one does (Fedora: `libavcodec-freeworld` came, H.265 still did not play, 2026-12-28).
//! If that library was installed after the list was written, the list is removed; GStreamer writes it anew when the first video asks for it.
//! Sonradan kurulan video çözücüsü görünmüyordu: GStreamer, eklentilerinin neler yapabildiğini bir listede tutar ve onu yalnızca EKLENTİ dosyası
//! değişince yeniler; eklentinin arkasındaki ffmpeg kütüphanesi değişince değil (Fedora: `libavcodec-freeworld` geldi, H.265 yine oynamadı, 2026-12-28).
//! Kütüphane listeden sonra kurulmuşsa liste silinir; ilk video istediğinde GStreamer onu yeniden yazar.
use std::os::unix::fs::MetadataExt;
use std::path::{Path, PathBuf};

/// Fedora's full decoder stands beside the free one, in a folder of its own · Fedora'nın tam çözücüsü özgür olanın yanında, kendi klasöründe durur
const KUTUPHANELER: [&str; 5] = ["/usr/lib64/ffmpeg", "/usr/lib64", "/usr/lib/x86_64-linux-gnu", "/usr/lib/aarch64-linux-gnu", "/usr/lib"];

/// Before anything starts GStreamer. In the Flatpak library and list always change together. · GStreamer'ı başlatan her şeyden önce. Flatpak'ta kütüphane ile liste hep birlikte değişir.
pub fn tazele() {
    // Somebody keeps the list elsewhere on purpose · Listeyi bilerek başka yerde tutan var
    if crate::paket::flatpak_mi() || ["GST_REGISTRY", "GST_REGISTRY_1_0"].iter().any(|a| std::env::var_os(a).is_some()) {
        return;
    }
    let onbellek = std::env::var_os("XDG_CACHE_HOME")
        .map(PathBuf::from)
        .filter(|y| y.is_absolute())
        .or_else(|| std::env::var_os("HOME").map(|ev| Path::new(&ev).join(".cache")));
    let Some(onbellek) = onbellek else { return };
    if let Some(kurulus) = KUTUPHANELER.iter().filter_map(|k| en_yeni_kurulus(Path::new(k))).max() {
        let silinen = eskileri_sil(&onbellek.join("gstreamer-1.0"), kurulus);
        if silinen > 0 {
            tracing::info!("video çözücüsü listeden yeni: eklenti listesi yenilenecek");
        }
    }
}

/// When the newest libavcodec was put there. The inode's own time: a package keeps the day it was BUILT as the file's date.
/// En yeni libavcodec'in oraya konduğu an. Düğümün kendi saati: paket, dosya tarihi olarak DERLENDİĞİ günü taşır.
fn en_yeni_kurulus(klasor: &Path) -> Option<i64> {
    std::fs::read_dir(klasor)
        .ok()?
        .flatten()
        .filter(|d| d.file_name().to_string_lossy().starts_with("libavcodec.so"))
        .filter_map(|d| std::fs::metadata(d.path()).ok())
        .map(|m| m.ctime())
        .max()
}

fn eskileri_sil(klasor: &Path, kurulus: i64) -> usize {
    let Ok(dosyalar) = std::fs::read_dir(klasor) else { return 0 };
    dosyalar
        .flatten()
        .filter(|d| {
            let ad = d.file_name();
            let ad = ad.to_string_lossy();
            ad.starts_with("registry.") && ad.ends_with(".bin")
        })
        .filter(|d| d.metadata().is_ok_and(|m| m.is_file() && m.mtime() < kurulus))
        .filter(|d| std::fs::remove_file(d.path()).is_ok())
        .count()
}

#[cfg(test)]
mod testler {
    use super::*;

    #[test]
    fn yalnizca_eski_liste_silinir() {
        let k = std::env::temp_dir().join(format!("rubychat-cozucu-{}", std::process::id()));
        std::fs::create_dir_all(&k).unwrap();
        for ad in ["registry.x86_64.bin", "registry.x86_64.bin.eski", "libavcodec.so.63"] {
            std::fs::write(k.join(ad), b"x").unwrap();
        }
        let kurulus = en_yeni_kurulus(&k).unwrap();
        // Written in the same moment: not older · Aynı anda yazılmış: daha eski değil
        assert_eq!(eskileri_sil(&k, kurulus - 5), 0);
        assert_eq!(eskileri_sil(&k, kurulus + 5), 1);
        assert!(!k.join("registry.x86_64.bin").exists());
        assert!(k.join("registry.x86_64.bin.eski").exists());
        std::fs::remove_dir_all(&k).unwrap();
    }
}
