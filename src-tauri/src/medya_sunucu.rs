//! Linux: plays received videos and sounds from an address on this computer.
//! Linux: gelen videoları ve sesleri bu bilgisayardaki bir adresten oynatır.
//!
//! WebKitGTK gives its player (GStreamer) only http and blob addresses; our `medya://` is refused before the file is even asked for. A blob
//! is not enough either: WebKitGTK 2.54 now and then reads the wrong bytes of one after a jump and calls a sound file broken (10 of 32 tries;
//! 0 of 32 over http). So the players get `http://127.0.0.1:<port>/<secret>/m/<id>`. Pictures stay on `medya://`.
//! WebKitGTK oynatıcısına (GStreamer) yalnızca http ve blob adreslerini verir; bizim `medya://` daha dosya istenmeden reddedilir. Blob da
//! yetmez: WebKitGTK 2.54 sarmadan sonra ara sıra yanlış baytları okuyup sağlam dosyaya bozuk der (32 denemede 10; http ile 32'de 0). Bu
//! yüzden oynatıcılar `http://127.0.0.1:<port>/<gizli>/m/<id>` alır. Resimler `medya://`de kalır.
//!
//! Who can reach it: only programs on this computer, and of those only one that knows the secret (256 random bits, new at every start, never
//! written anywhere). `Host` is checked too, so a web page that points its own name at 127.0.0.1 gets nothing.
//! Kim ulaşabilir: yalnızca bu bilgisayardaki programlar, onlardan da yalnızca gizliyi bilen (256 rastgele bit, her açılışta yeni, hiçbir yere
//! yazılmaz). `Host` da denetlenir; kendi adını 127.0.0.1'e yönlendiren bir web sayfası hiçbir şey alamaz.

use std::{io, net::Ipv4Addr, sync::Arc, time::Duration};

use tauri::AppHandle;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream},
    sync::OnceCell,
    time::timeout,
};
use tracing::warn;

use crate::medya;

/// Nobody's player asks with more than this. · Hiçbir oynatıcı bundan uzun istek yazmaz.
const EN_COK_ISTEK: usize = 16 * 1024;
const ISTEK_SURESI: Duration = Duration::from_secs(10);

static ADRES: OnceCell<Option<String>> = OnceCell::const_new();

struct Kapi {
    /// "127.0.0.1:41234"
    ev: String,
    gizli: String,
}

/// Address before `/m/<id>`; opened at the first call. None: no port could be opened, players then show their error.
/// `/m/<id>`den önceki adres; ilk çağrıda açılır. None: port açılamadı, oynatıcılar o zaman hatalarını gösterir.
pub async fn adres(app: &AppHandle) -> Option<String> {
    ADRES
        .get_or_init(|| async { ac(app.clone()).await.inspect_err(|e| warn!("medya sunucusu açılamadı: {e}")).ok() })
        .await
        .clone()
}

async fn ac(app: AppHandle) -> io::Result<String> {
    let dinleyici = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await?;
    let ev = dinleyici.local_addr()?.to_string();
    let bayt: [u8; 32] = rand::random();
    let gizli: String = bayt.iter().map(|b| format!("{b:02x}")).collect();
    let adres = format!("http://{ev}/{gizli}");
    let kapi = Arc::new(Kapi { ev, gizli });
    tokio::spawn(async move {
        loop {
            match dinleyici.accept().await {
                Ok((baglanti, _)) => {
                    let (app, kapi) = (app.clone(), kapi.clone());
                    tokio::spawn(async move {
                        // The player hangs up whenever it jumps elsewhere; that is not an error. · Oynatıcı başka yere atlayınca kapatır; bu hata değildir.
                        let _ = konus(&app, &kapi, baglanti).await;
                    });
                }
                Err(e) => {
                    // For example no file handles left: do not spin. · Örneğin dosya tanıtıcısı kalmadı: boşa dönme.
                    warn!("medya sunucusu bağlantı alamadı: {e}");
                    tokio::time::sleep(Duration::from_millis(500)).await;
                }
            }
        }
    });
    Ok(adres)
}

#[derive(Debug, PartialEq)]
struct Istek<'a> {
    id: &'a str,
    aralik: Option<&'a str>,
    yalniz_baslik: bool,
}

/// Reads the head of a request; an HTTP status when it is not one of ours. · İsteğin başını okur; bizim isteğimiz değilse HTTP durumu.
fn istek_coz<'a>(bas: &'a str, kapi: &Kapi) -> Result<Istek<'a>, u16> {
    let mut satirlar = bas.split("\r\n");
    let mut ilk = satirlar.next().unwrap_or_default().split(' ');
    let (Some(yontem), Some(hedef), Some(_)) = (ilk.next(), ilk.next(), ilk.next()) else { return Err(400) };
    let (mut ev, mut aralik) = (None, None);
    for (ad, deger) in satirlar.filter_map(|s| s.split_once(':')) {
        if ad.eq_ignore_ascii_case("host") {
            ev = Some(deger.trim());
        } else if ad.eq_ignore_ascii_case("range") {
            aralik = Some(deger.trim());
        }
    }
    if ev != Some(kapi.ev.as_str()) {
        return Err(403);
    }
    let yol = hedef.split('?').next().unwrap_or_default();
    let id = yol
        .strip_prefix('/')
        .and_then(|y| y.strip_prefix(kapi.gizli.as_str()))
        .and_then(|y| y.strip_prefix("/m/"))
        .filter(|id| medya::temiz(id))
        .ok_or(404u16)?;
    match yontem {
        "GET" => Ok(Istek { id, aralik, yalniz_baslik: false }),
        "HEAD" => Ok(Istek { id, aralik, yalniz_baslik: true }),
        _ => Err(405),
    }
}

/// Reads up to the blank line; None when the other side hung up, was too slow or wrote too much.
/// Boş satıra dek okur; karşı taraf kapattıysa, çok yavaşsa ya da çok yazdıysa None.
async fn istek_oku(b: &mut TcpStream) -> Option<String> {
    let mut tampon = Vec::with_capacity(1024);
    let oku = async {
        while b.read_buf(&mut tampon).await.ok()? > 0 {
            if let Some(son) = tampon.windows(4).position(|p| p == b"\r\n\r\n") {
                tampon.truncate(son);
                return String::from_utf8(std::mem::take(&mut tampon)).ok();
            }
            if tampon.len() > EN_COK_ISTEK {
                break;
            }
        }
        None
    };
    timeout(ISTEK_SURESI, oku).await.ok().flatten()
}

async fn konus(app: &AppHandle, kapi: &Kapi, mut b: TcpStream) -> io::Result<()> {
    let Some(bas) = istek_oku(&mut b).await else { return Ok(()) };
    let istek = match istek_coz(&bas, kapi) {
        Ok(i) => i,
        Err(kod) => return yaz(&mut b, kod, "", 0, &[]).await,
    };
    let (govde, tur) = match medya::dosya_getir(app, istek.id).await {
        Ok(d) => d,
        Err(kod) => return yaz(&mut b, kod, "", 0, &[]).await,
    };
    let dosya = govde.sakla(istek.id);
    let toplam = dosya.len();
    let (kod, bas, son, aralik) = match istek.aralik.and_then(|a| medya::aralik_coz(a, toplam, usize::MAX)) {
        None => (200, 0, toplam, String::new()),
        Some((bas, son)) if bas <= son && bas < toplam => (206, bas, son + 1, format!("Content-Range: bytes {bas}-{son}/{toplam}\r\n")),
        Some(_) => return yaz(&mut b, 416, &format!("Content-Range: bytes */{toplam}\r\n"), 0, &[]).await,
    };
    let ek = format!("Content-Type: {tur}\r\nAccept-Ranges: bytes\r\n{aralik}");
    let govde: &[u8] = if istek.yalniz_baslik { &[] } else { &dosya[bas..son] };
    yaz(&mut b, kod, &ek, son - bas, govde).await
}

/// `no-store`: WebKit keeps http answers on disk, and these are decrypted files. · `no-store`: WebKit http yanıtlarını diskte tutar, bunlarsa çözülmüş dosyalardır.
async fn yaz(b: &mut TcpStream, kod: u16, ek: &str, boy: usize, govde: &[u8]) -> io::Result<()> {
    let ad = match kod {
        200 => "OK",
        206 => "Partial Content",
        416 => "Range Not Satisfiable",
        _ => "Error",
    };
    let politika = medya::POLITIKA;
    let bas = format!(
        "HTTP/1.1 {kod} {ad}\r\n{ek}Content-Length: {boy}\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n\
         Content-Security-Policy: {politika}\r\nConnection: close\r\n\r\n"
    );
    b.write_all(bas.as_bytes()).await?;
    b.write_all(govde).await?;
    b.shutdown().await
}

#[cfg(test)]
mod tests {
    use super::*;

    fn kapi() -> Kapi {
        Kapi { ev: "127.0.0.1:4100".into(), gizli: "abc123".into() }
    }

    fn kod(bas: &str) -> u16 {
        istek_coz(bas, &kapi()).expect_err(bas)
    }

    #[test]
    fn oynaticinin_istegi_okunur() {
        let bas = "GET /abc123/m/dosya-1?2 HTTP/1.1\r\nhost: 127.0.0.1:4100\r\nRANGE: bytes=5-\r\nAccept: */*";
        assert_eq!(istek_coz(bas, &kapi()), Ok(Istek { id: "dosya-1", aralik: Some("bytes=5-"), yalniz_baslik: false }));
        let bas = "HEAD /abc123/m/dosya-1 HTTP/1.1\r\nHost: 127.0.0.1:4100";
        assert_eq!(istek_coz(bas, &kapi()), Ok(Istek { id: "dosya-1", aralik: None, yalniz_baslik: true }));
    }

    #[test]
    fn gizliyi_bilmeyen_ya_da_baska_addan_gelen_alamaz() {
        let ev = "\r\nHost: 127.0.0.1:4100";
        assert_eq!(kod(&format!("GET /m/dosya HTTP/1.1{ev}")), 404);
        assert_eq!(kod(&format!("GET /abc124/m/dosya HTTP/1.1{ev}")), 404);
        assert_eq!(kod(&format!("GET /abc123/m/../gizli HTTP/1.1{ev}")), 404);
        assert_eq!(kod(&format!("GET /abc123/m/ HTTP/1.1{ev}")), 404);
        assert_eq!(kod(&format!("POST /abc123/m/dosya HTTP/1.1{ev}")), 405);
        assert_eq!(kod("GET /abc123/m/dosya HTTP/1.1\r\nHost: kotu.example:4100"), 403);
        assert_eq!(kod("GET /abc123/m/dosya HTTP/1.1"), 403);
        assert_eq!(kod("merhaba"), 400);
    }
}
