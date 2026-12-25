// What a chosen file goes through on its way to Rust: its type, its name, and the chunked upload into the app cache. The pictures themselves are
// worked on in resim.ts.
// Seçilen dosyanın Rust'a giderken geçtikleri: türü, adı ve uygulama önbelleğine parçalı yüklenmesi. Resimlerin kendisi resim.ts'te işlenir.
import { medyaParcaYaz } from "../api/komutlar";

/** Mimetype from the extension, for pickers that leave the type empty · Türü boş bırakan seçiciler için uzantıdan mimetype */
export function uzantidanTur(ad: string): string {
  const u = ad.includes(".") ? ad.split(".").pop()!.toLowerCase() : "";
  const t: Record<string, string> = {
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif",
    bmp: "image/bmp", svg: "image/svg+xml", heic: "image/heic", mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime",
  };
  return t[u] ?? "";
}

// ---- Upload to Rust · Rust'a yükleme ----

const PARCA = 1.5 * 1024 * 1024;

function base64Oku(parca: Blob): Promise<string> {
  return new Promise((coz, red) => {
    const r = new FileReader();
    r.onload = () => coz(String(r.result).split(",")[1] ?? "");
    r.onerror = () => red(r.error);
    r.readAsDataURL(parca);
  });
}

/** Writes a Blob / File into the app cache in 1.5 MB base64 chunks (Tauri cannot send raw bodies on Android). Returns the file id. */
/** Blob / File'ı uygulama önbelleğine 1,5 MB'lık base64 parçalarla yazar (Tauri Android'de ham gövde yollayamaz). Dosya kimliğini döndürür. */
export async function dosyaYukle(veri: Blob, uzanti: string, ilerle?: (oran: number) => void): Promise<string> {
  let kimlik: string | null = null;
  if (veri.size === 0) return medyaParcaYaz(null, uzanti, "");
  for (let bas = 0; bas < veri.size; bas += PARCA) {
    kimlik = await medyaParcaYaz(kimlik, uzanti, await base64Oku(veri.slice(bas, bas + PARCA)));
    ilerle?.(Math.min(1, (bas + PARCA) / veri.size));
  }
  return kimlik!;
}

/** File name extension in lower case without the dot · Küçük harfli, noktasız dosya uzantısı */
export function uzantiBul(ad: string, mime: string): string {
  const u = ad.includes(".") ? ad.split(".").pop()!.toLowerCase() : "";
  if (/^[a-z0-9]{1,8}$/.test(u)) return u;
  return mime.split("/")[1]?.replace(/[^a-z0-9]/gi, "").slice(0, 8) || "bin";
}

/** The name of an edited image: same base name, new extension · Düzenlenmiş resmin adı: aynı ad, yeni uzantı */
export function adDegistir(ad: string, uzanti: string): string {
  const govde = ad.includes(".") ? ad.slice(0, ad.lastIndexOf(".")) : ad;
  return `${govde || "foto"}.${uzanti}`;
}
