//! Pure-Rust MP4 (ISO BMFF) metadata stripper and `+faststart` (`moov` before `mdat`) relocator.
//! Saf Rust MP4 (ISO BMFF) üstveri temizleyici ve `+faststart` (`moov`u `mdat`tan önceye taşıyıcı).
//!
//! Why: both Android MediaMuxer and remuxed original MP4 files place `moov` at the end and/or embed creation timestamps
//! (`mvhd`/`tkhd`/`mdhd`) and metadata boxes (`udta`, `meta`, `uuid` — GPS, device model, encoder strings). Running this
//! lightweight pass on every outgoing MP4 guarantees instant streaming playback and zero leaked container metadata with
//! zero external dependencies.
//! Neden: hem Android MediaMuxer hem de yeniden paketlenen özgün MP4 dosyaları `moov` kutusunu sona koyabilir ve oluşturma
//! zamanı (`mvhd`/`tkhd`/`mdhd`) ya da üstveri kutuları (`udta`, `meta`, `uuid` — konum, cihaz modeli, kodlayıcı bilgisi)
//! taşıyabilir. Her giden MP4'te bu hafif adımı çalıştırmak, dış bağımlılık olmadan anında oynatma ve sıfır sızan üstveri sağlar.

use std::{
    fs::File,
    io::{self, Read, Seek, SeekFrom, Write},
    path::Path,
};

/// Upper bound on an in-memory `moov` box (64 MiB) so corrupt inputs cannot exhaust RAM.
/// Belleğe alınacak `moov` kutusu üst sınırı (64 MiB); bozuk girdiler belleği tüketmesin.
const MAKS_MOOV: u64 = 64 * 1024 * 1024;

#[derive(Clone, Copy)]
struct UstKutu {
    bas: u64,
    boyut: u64,
    tur: [u8; 4],
}

fn kutu_basligi_oku(f: &mut File, konum: u64, dosya_boyu: u64) -> io::Result<Option<UstKutu>> {
    if konum + 8 > dosya_boyu {
        return Ok(None);
    }
    f.seek(SeekFrom::Start(konum))?;
    let mut b = [0u8; 8];
    f.read_exact(&mut b)?;
    let kisa = u32::from_be_bytes([b[0], b[1], b[2], b[3]]);
    let tur = [b[4], b[5], b[6], b[7]];
    let boyut = if kisa == 1 {
        if konum + 16 > dosya_boyu {
            return Ok(None);
        }
        let mut uzun = [0u8; 8];
        f.read_exact(&mut uzun)?;
        let v = u64::from_be_bytes(uzun);
        if v < 16 {
            return Ok(None);
        }
        v
    } else if kisa == 0 {
        dosya_boyu - konum
    } else if kisa >= 8 {
        u64::from(kisa)
    } else {
        return Ok(None);
    };
    if konum.checked_add(boyut).is_none_or(|son| son > dosya_boyu) {
        return Ok(None);
    }
    Ok(Some(UstKutu { bas: konum, boyut, tur }))
}

fn kap_kutusu_mu(tur: [u8; 4]) -> bool {
    matches!(&tur, b"moov" | b"trak" | b"mdia" | b"minf" | b"stbl" | b"edts" | b"dinf")
}

fn ustveri_kutusu_mu(tur: [u8; 4]) -> bool {
    matches!(&tur, b"udta" | b"meta" | b"uuid")
}

fn zaman_kutusu_mu(tur: [u8; 4]) -> bool {
    matches!(&tur, b"mvhd" | b"tkhd" | b"mdhd")
}

/// Recursively strips metadata boxes (`udta`, `meta`, `uuid`) and zeroes creation/modification times in `mvhd`/`tkhd`/`mdhd`.
/// Özyinelemeli olarak üstveri kutularını (`udta`, `meta`, `uuid`) siler ve `mvhd`/`tkhd`/`mdhd` zamanlarını sıfırlar.
fn moov_temizle(veri: &[u8], ustveri_sil: bool) -> Option<Vec<u8>> {
    let mut cikti = Vec::with_capacity(veri.len());
    let mut i = 0usize;
    while i + 8 <= veri.len() {
        let kisa = u32::from_be_bytes([veri[i], veri[i + 1], veri[i + 2], veri[i + 3]]);
        let tur = [veri[i + 4], veri[i + 5], veri[i + 6], veri[i + 7]];
        let (baslik, boyut) = if kisa == 1 {
            if i + 16 > veri.len() {
                return None;
            }
            let v = u64::from_be_bytes(veri[i + 8..i + 16].try_into().ok()?) as usize;
            if v < 16 {
                return None;
            }
            (16usize, v)
        } else if kisa == 0 {
            (8usize, veri.len() - i)
        } else if kisa >= 8 {
            (8usize, kisa as usize)
        } else {
            return None;
        };
        // Compared this way round because a broken file can claim a size that overflows the sum. · Bozuk dosya, toplamı taşıracak bir boy söyleyebilir; bu yüzden böyle karşılaştırılır.
        if boyut > veri.len() - i {
            return None;
        }
        let parca = &veri[i..i + boyut];
        i += boyut;

        if ustveri_sil && ustveri_kutusu_mu(tur) {
            continue;
        }
        if kap_kutusu_mu(tur) {
            let ic = moov_temizle(&parca[baslik..], ustveri_sil)?;
            let toplam = u32::try_from(8 + ic.len()).ok()?;
            cikti.extend_from_slice(&toplam.to_be_bytes());
            cikti.extend_from_slice(&tur);
            cikti.extend_from_slice(&ic);
        } else {
            let mut kopya = parca.to_vec();
            if ustveri_sil && zaman_kutusu_mu(tur) && kopya.len() >= baslik + 12 {
                let surum = kopya[baslik];
                if surum == 0 {
                    // FullBox version 0: 4-byte creation_time + 4-byte modification_time after version(1)+flags(3).
                    // FullBox sürüm 0: sürüm(1)+bayrak(3) sonrası 4 bayt oluşturma + 4 bayt değişiklik zamanı.
                    kopya[baslik + 4..baslik + 12].fill(0);
                } else if surum == 1 && kopya.len() >= baslik + 20 {
                    // FullBox version 1: 8-byte creation_time + 8-byte modification_time.
                    // FullBox sürüm 1: 8 bayt oluşturma + 8 bayt değişiklik zamanı.
                    kopya[baslik + 4..baslik + 20].fill(0);
                }
            }
            cikti.extend_from_slice(&kopya);
        }
    }
    if i != veri.len() {
        return None;
    }
    Some(cikti)
}

/// Rewrites every chunk offset inside `stco` / `co64` boxes using `(old_start, old_end, new_start)` ranges.
/// `stco` / `co64` kutularındaki tüm parça konumlarını `(eski_bas, eski_son, yeni_bas)` aralıklarına göre günceller.
fn konumlari_guncelle(veri: &mut [u8], harita: &[(u64, u64, u64)]) -> bool {
    let mut i = 0usize;
    while i + 8 <= veri.len() {
        let kisa = u32::from_be_bytes([veri[i], veri[i + 1], veri[i + 2], veri[i + 3]]);
        let tur = [veri[i + 4], veri[i + 5], veri[i + 6], veri[i + 7]];
        let (baslik, boyut) = if kisa == 1 {
            if i + 16 > veri.len() {
                return false;
            }
            let v = u64::from_be_bytes(veri[i + 8..i + 16].try_into().unwrap()) as usize;
            if v < 16 {
                return false;
            }
            (16usize, v)
        } else if kisa == 0 {
            (8usize, veri.len() - i)
        } else if kisa >= 8 {
            (8usize, kisa as usize)
        } else {
            return false;
        };
        if boyut > veri.len() - i {
            return false;
        }
        let alt = &mut veri[i + baslik..i + boyut];
        i += boyut;

        if kap_kutusu_mu(tur) {
            if !konumlari_guncelle(alt, harita) {
                return false;
            }
        } else if &tur == b"stco" {
            if alt.len() < 8 {
                return false;
            }
            let adet = u32::from_be_bytes([alt[4], alt[5], alt[6], alt[7]]) as usize;
            if 8 + adet * 4 > alt.len() {
                return false;
            }
            for k in 0..adet {
                let p = 8 + k * 4;
                let eski = u64::from(u32::from_be_bytes([alt[p], alt[p + 1], alt[p + 2], alt[p + 3]]));
                let Some((_, _, yeni_bas, eski_bas)) = harita.iter().find(|&&(eb, es, _)| eski >= eb && eski < es).map(|&(eb, es, yb)| (eb, es, yb, eb)) else {
                    return false;
                };
                let Ok(yeni) = u32::try_from(yeni_bas + (eski - eski_bas)) else {
                    return false;
                };
                alt[p..p + 4].copy_from_slice(&yeni.to_be_bytes());
            }
        } else if &tur == b"co64" {
            if alt.len() < 8 {
                return false;
            }
            let adet = u32::from_be_bytes([alt[4], alt[5], alt[6], alt[7]]) as usize;
            if 8 + adet * 8 > alt.len() {
                return false;
            }
            for k in 0..adet {
                let p = 8 + k * 8;
                let eski = u64::from_be_bytes(alt[p..p + 8].try_into().unwrap());
                let Some((eski_bas, yeni_bas)) = harita.iter().find(|&&(eb, es, _)| eski >= eb && eski < es).map(|&(eb, _, yb)| (eb, yb)) else {
                    return false;
                };
                let yeni = yeni_bas + (eski - eski_bas);
                alt[p..p + 8].copy_from_slice(&yeni.to_be_bytes());
            }
        }
    }
    true
}

fn aralik_kopyala(kaynak: &mut File, hedef: &mut File, bas: u64, boyut: u64) -> io::Result<()> {
    kaynak.seek(SeekFrom::Start(bas))?;
    let mut sinirli = kaynak.take(boyut);
    let mut tampon = [0u8; 64 * 1024];
    let mut kalan = boyut;
    while kalan > 0 {
        let oku = sinirli.read(&mut tampon)?;
        if oku == 0 {
            return Err(io::Error::new(io::ErrorKind::UnexpectedEof, "mp4 kesildi"));
        }
        hedef.write_all(&tampon[..oku])?;
        kalan -= oku as u64;
    }
    Ok(())
}

/// Writes a cleaned, `+faststart` copy of `girdi` to `cikti`.
/// Returns `Ok(true)` if the file was a valid standard MP4 and `cikti` was written, or `Ok(false)` for non-MP4 / fragmented files.
/// `girdi`nin temizlenmiş ve `+faststart` uygulanmış kopyasını `cikti`ya yazar.
/// Dosya geçerli standart MP4 ise ve `cikti` yazıldıysa `Ok(true)`, MP4 değilse ya da parçalıysa `Ok(false)` döner.
pub fn temizle_ve_faststart(girdi: &Path, cikti: &Path, ustveri_sil: bool) -> io::Result<bool> {
    let mut kaynak = File::open(girdi)?;
    let dosya_boyu = kaynak.metadata()?.len();
    if dosya_boyu < 24 {
        return Ok(false);
    }

    let mut kutular = Vec::new();
    let mut konum = 0u64;
    while konum < dosya_boyu {
        let Some(k) = kutu_basligi_oku(&mut kaynak, konum, dosya_boyu)? else {
            return Ok(false);
        };
        konum += k.boyut;
        kutular.push(k);
    }

    // Fragmented MP4s (`moof`) use relative segment offsets and cannot be rewritten by simple `moov` relocation.
    // Parçalı MP4'ler (`moof`) göreli kesim konumları kullanır; basit `moov` taşımasıyla yeniden yazılamaz.
    if kutular.iter().any(|k| &k.tur == b"moof") {
        return Ok(false);
    }
    let ftyp_ler: Vec<UstKutu> = kutular.iter().copied().filter(|k| &k.tur == b"ftyp").collect();
    let moov_ler: Vec<UstKutu> = kutular.iter().copied().filter(|k| &k.tur == b"moov").collect();
    if ftyp_ler.is_empty() || moov_ler.len() != 1 {
        return Ok(false);
    }
    let moov = moov_ler[0];
    if moov.boyut > MAKS_MOOV {
        return Ok(false);
    }

    let mut moov_ham = vec![0u8; moov.boyut as usize];
    kaynak.seek(SeekFrom::Start(moov.bas))?;
    kaynak.read_exact(&mut moov_ham)?;
    let Some(mut yeni_moov) = moov_temizle(&moov_ham, ustveri_sil) else {
        return Ok(false);
    };

    let govde_kutulari: Vec<UstKutu> = kutular
        .iter()
        .copied()
        .filter(|k| &k.tur != b"ftyp" && &k.tur != b"moov" && !(ustveri_sil && ustveri_kutusu_mu(k.tur)))
        .collect();

    let mut yeni_konum: u64 = ftyp_ler.iter().map(|k| k.boyut).sum::<u64>() + yeni_moov.len() as u64;
    let mut harita: Vec<(u64, u64, u64)> = Vec::with_capacity(govde_kutulari.len());
    for k in &govde_kutulari {
        harita.push((k.bas, k.bas + k.boyut, yeni_konum));
        yeni_konum += k.boyut;
    }

    if !konumlari_guncelle(&mut yeni_moov, &harita) {
        return Ok(false);
    }

    let mut hedef = File::create(cikti)?;
    for k in &ftyp_ler {
        aralik_kopyala(&mut kaynak, &mut hedef, k.bas, k.boyut)?;
    }
    hedef.write_all(&yeni_moov)?;
    for k in &govde_kutulari {
        aralik_kopyala(&mut kaynak, &mut hedef, k.bas, k.boyut)?;
    }
    hedef.flush()?;
    Ok(true)
}

/// Runs `temizle_ve_faststart` in place via a sibling temporary file so callers never observe a half-written MP4.
/// `temizle_ve_faststart` işlemini komşu geçici dosya üzerinden yerinde çalıştırır; yarım yazılmış MP4 asla görülmez.
#[cfg_attr(not(any(target_os = "linux", target_os = "android")), allow(dead_code))]
pub fn yerinde_temizle(yol: &Path, ustveri_sil: bool) -> io::Result<bool> {
    let gecici = yol.with_extension("mp4.tmp");
    let sonuc = temizle_ve_faststart(yol, &gecici, ustveri_sil);
    match sonuc {
        Ok(true) => {
            std::fs::rename(&gecici, yol)?;
            Ok(true)
        }
        Ok(false) => {
            let _ = std::fs::remove_file(&gecici);
            Ok(false)
        }
        Err(e) => {
            let _ = std::fs::remove_file(&gecici);
            Err(e)
        }
    }
}
