// Lossless metadata stripping for untouched JPEG / PNG / WebP files, EXIF orientation reading, and neutral file naming.
// Pure Uint8Array parsing with zero dependencies so nothing leaves the device and original bytes are only re-encoded when
// EXIF orientation must be baked into pixels to keep the photo upright.
// Dokunulmamış JPEG / PNG / WebP dosyalarında kayıpsız üstveri silme, EXIF yönlendirme okuma ve nötr dosya adlandırma.
// Bağımlılıksız saf Uint8Array ayrıştırma: hiçbir şey cihazdan çıkmaz ve özgün baytlar yalnızca fotoğrafın yan dönmemesi için
// EXIF yönlendirmesi piksellere işlenecekse yeniden kodlanır.
import type { MedyaTuru } from "../api/tipler";
import { uzantiBul } from "./isleme";

export type UstveriSonucu =
  | { durum: "temizlendi"; blob: Blob }
  | { durum: "yonlendirme_gerekli" }
  | { durum: "desteklenmiyor" };

const PNG_IMZA = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const PNG_SILINECEK = new Set(["tEXt", "iTXt", "zTXt", "eXIf", "tIME"]);
const ICC_ONEK = [0x49, 0x43, 0x43, 0x5f, 0x50, 0x52, 0x4f, 0x46, 0x49, 0x4c, 0x45, 0x00] as const; // "ICC_PROFILE\0"

function asciiOku(b: Uint8Array, bas: number, boy: number): string {
  let s = "";
  for (let i = 0; i < boy; i++) s += String.fromCharCode(b[bas + i]);
  return s;
}

function birlestir(parcalar: Uint8Array[]): Uint8Array<ArrayBuffer> {
  let toplam = 0;
  for (const p of parcalar) toplam += p.length;
  const cikti = new Uint8Array(new ArrayBuffer(toplam));
  let konum = 0;
  for (const p of parcalar) {
    cikti.set(p, konum);
    konum += p.length;
  }
  return cikti;
}

/**
 * Reads the EXIF orientation tag (0x0112) from a JPEG's APP1 segment.
 * Returns 1 when upright or absent, and 2..8 when pixels must be transformed before dropping APP1.
 * JPEG'in APP1 kesiminden EXIF yönlendirme etiketini (0x0112) okur.
 * Dik ya da yoksa 1; APP1 silinmeden önce pikseller döndürülmeliyse 2..8 döner.
 */
export function jpegYonlendirmeOku(b: Uint8Array): number {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return 1;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let i = 2;
  while (i + 3 < b.length) {
    if (b[i] !== 0xff) break;
    while (i < b.length && b[i] === 0xff) i++;
    if (i >= b.length) break;
    const isaret = b[i++];
    if (isaret === 0xda || isaret === 0xd9) break; // SOS / EOI
    if (isaret === 0x01 || (isaret >= 0xd0 && isaret <= 0xd8)) continue;
    if (i + 2 > b.length) break;
    const uz = dv.getUint16(i, false);
    if (uz < 2 || i + uz > b.length) break;
    if (isaret === 0xe1 && uz >= 16 && asciiOku(b, i + 2, 6) === "Exif\0\0") {
      const tiff = i + 8;
      if (tiff + 8 > i + uz) return 1;
      const kucuk = b[tiff] === 0x49 && b[tiff + 1] === 0x49; // "II"
      const buyuk = b[tiff] === 0x4d && b[tiff + 1] === 0x4d; // "MM"
      if (!kucuk && !buyuk) return 1;
      const ifdFark = dv.getUint32(tiff + 4, kucuk);
      const ifd = tiff + ifdFark;
      if (ifd + 2 > i + uz) return 1;
      const adet = dv.getUint16(ifd, kucuk);
      for (let k = 0; k < adet; k++) {
        const girdi = ifd + 2 + k * 12;
        if (girdi + 12 > i + uz) break;
        const etiket = dv.getUint16(girdi, kucuk);
        if (etiket === 0x0112) {
          const deger = dv.getUint16(girdi + 8, kucuk);
          return deger >= 1 && deger <= 8 ? deger : 1;
        }
      }
      return 1;
    }
    i += uz;
  }
  return 1;
}

function iccProfilMi(b: Uint8Array, bas: number, boy: number): boolean {
  if (boy < ICC_ONEK.length) return false;
  for (let i = 0; i < ICC_ONEK.length; i++) {
    if (b[bas + i] !== ICC_ONEK[i]) return false;
  }
  return true;
}

/**
 * Losslessly removes JPEG metadata segments (APP1 EXIF/XMP, APP12, APP13 IPTC, COM, non-ICC APP2) while keeping scan data untouched.
 * Tarama verisine dokunmadan JPEG üstveri kesimlerini (APP1 EXIF/XMP, APP12, APP13 IPTC, COM, ICC dışı APP2) kayıpsız siler.
 */
export function jpegUstveriSil(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parcalar: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  let sosGoruldu = false;

  while (i < b.length) {
    if (b[i] !== 0xff) return null;
    while (i < b.length && b[i] === 0xff) i++;
    if (i >= b.length) break;
    const isaret = b[i++];

    if (isaret === 0xda) {
      // Start of Scan: copy the marker and the entire remaining entropy-coded image stream verbatim.
      // Tarama başlangıcı: işaretleyiciyi ve kalan tüm sıkıştırılmış görüntü akışını aynen kopyala.
      parcalar.push(new Uint8Array([0xff, isaret]), b.subarray(i));
      sosGoruldu = true;
      break;
    }
    if (isaret === 0xd9) {
      parcalar.push(new Uint8Array([0xff, isaret]));
      break;
    }
    if (isaret === 0x01 || (isaret >= 0xd0 && isaret <= 0xd8)) {
      parcalar.push(new Uint8Array([0xff, isaret]));
      continue;
    }
    if (i + 2 > b.length) return null;
    const uz = dv.getUint16(i, false);
    if (uz < 2 || i + uz > b.length) return null;

    const sil =
      isaret === 0xe1 || // APP1: EXIF, XMP
      isaret === 0xec || // APP12: Picture Info / Ducky
      isaret === 0xed || // APP13: IPTC / Photoshop IRB
      isaret === 0xfe || // COM: comment
      (isaret === 0xe2 && !iccProfilMi(b, i + 2, uz - 2)); // APP2: keep ICC color profile, drop MPF/FlashPix

    if (!sil) {
      parcalar.push(new Uint8Array([0xff, isaret]), b.subarray(i, i + uz));
    }
    i += uz;
  }

  return sosGoruldu ? birlestir(parcalar) : null;
}

/**
 * Losslessly removes PNG metadata chunks (`tEXt`, `iTXt`, `zTXt`, `eXIf`, `tIME`) while preserving pixels, alpha, color profile and APNG frames.
 * Pikselleri, saydamlığı, renk profilini ve APNG karelerini koruyarak PNG üstveri parçalarını (`tEXt`, `iTXt`, `zTXt`, `eXIf`, `tIME`) kayıpsız siler.
 */
export function pngUstveriSil(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (b.length < 24) return null;
  for (let k = 0; k < 8; k++) {
    if (b[k] !== PNG_IMZA[k]) return null;
  }
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parcalar: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  let iendGoruldu = false;

  while (i + 12 <= b.length) {
    const uz = dv.getUint32(i, false);
    const son = i + 12 + uz;
    if (son > b.length || son < i + 12) return null;
    const tur = asciiOku(b, i + 4, 4);
    if (!PNG_SILINECEK.has(tur)) {
      parcalar.push(b.subarray(i, son));
    }
    i = son;
    if (tur === "IEND") {
      iendGoruldu = true;
      break;
    }
  }

  return iendGoruldu ? birlestir(parcalar) : null;
}

/**
 * Losslessly removes WebP `EXIF` and `XMP ` chunks, clears their flags in `VP8X`, and updates the RIFF container length.
 * WebP `EXIF` ve `XMP ` parçalarını kayıpsız siler, `VP8X` içindeki ilgili bayrakları temizler ve RIFF uzunluğunu günceller.
 */
export function webpUstveriSil(b: Uint8Array): Uint8Array<ArrayBuffer> | null {
  if (b.length < 16 || asciiOku(b, 0, 4) !== "RIFF" || asciiOku(b, 8, 4) !== "WEBP") return null;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const parcalar: Uint8Array[] = [new Uint8Array(b.subarray(0, 12))];
  let i = 12;

  while (i + 8 <= b.length) {
    const tur = asciiOku(b, i, 4);
    const uz = dv.getUint32(i + 4, true);
    const hizali = uz + (uz & 1);
    if (i + 8 + uz > b.length) return null;
    const son = Math.min(b.length, i + 8 + hizali);

    if (tur !== "EXIF" && tur !== "XMP ") {
      if (tur === "VP8X" && uz >= 10) {
        // Clear EXIF (bit 3 = 0x08) and XMP (bit 2 = 0x04) feature flags so strict decoders accept the stripped WebP.
        // Katı çözücüler temizlenmiş WebP'yi kabul etsin diye EXIF (bit 3 = 0x08) ve XMP (bit 2 = 0x04) bayraklarını temizle.
        const kopya = new Uint8Array(b.subarray(i, son));
        kopya[8] &= ~(0x08 | 0x04);
        parcalar.push(kopya);
      } else {
        parcalar.push(b.subarray(i, son));
      }
    }
    i = i + 8 + hizali;
  }

  if (parcalar.length <= 1) return null;
  const sonuc = birlestir(parcalar);
  new DataView(sonuc.buffer).setUint32(4, sonuc.length - 8, true);
  return sonuc;
}

/**
 * Strips metadata from an original image without re-encoding when possible (JPEG / PNG / WebP).
 * Signals `yonlendirme_gerekli` when a JPEG has non-trivial EXIF orientation (2..8) so pixels are rotated upright instead of losing orientation.
 * Mümkün olduğunda yeniden kodlamadan özgün resimden üstveriyi siler (JPEG / PNG / WebP).
 * JPEG'de 2..8 EXIF yönlendirmesi varsa fotoğraf yan dönmesin diye piksellerin düzeltilmesi için `yonlendirme_gerekli` döner.
 */
export async function resimUstveriSil(dosya: Blob, mime: string): Promise<UstveriSonucu> {
  const b = new Uint8Array(await dosya.arrayBuffer());
  const isJpeg = mime === "image/jpeg" || (b.length >= 2 && b[0] === 0xff && b[1] === 0xd8);
  const isPng = mime === "image/png" || (b.length >= 8 && PNG_IMZA.every((v, idx) => b[idx] === v));
  const isWebp = mime === "image/webp" || (b.length >= 12 && asciiOku(b, 0, 4) === "RIFF" && asciiOku(b, 8, 4) === "WEBP");

  if (isJpeg) {
    if (jpegYonlendirmeOku(b) > 1) return { durum: "yonlendirme_gerekli" };
    const temiz = jpegUstveriSil(b);
    return temiz ? { durum: "temizlendi", blob: new Blob([temiz], { type: "image/jpeg" }) } : { durum: "desteklenmiyor" };
  }
  if (isPng) {
    const temiz = pngUstveriSil(b);
    return temiz ? { durum: "temizlendi", blob: new Blob([temiz], { type: "image/png" }) } : { durum: "desteklenmiyor" };
  }
  if (isWebp) {
    const temiz = webpUstveriSil(b);
    return temiz ? { durum: "temizlendi", blob: new Blob([temiz], { type: "image/webp" }) } : { durum: "desteklenmiyor" };
  }
  return { durum: "desteklenmiyor" };
}

/**
 * Checks whether an image format can have its metadata removed (decoded via canvas or stripped losslessly).
 * Bir resim türünün üstverisinin silinip silinemeyeceğini denetler (canvas ile çözülebilir ya da kayıpsız temizlenebilir).
 */
export function resimUstveriSilinebilirMi(bitmap: ImageBitmap | null, mime: string): boolean {
  if (bitmap) return true;
  return mime === "image/jpeg" || mime === "image/png" || mime === "image/webp";
}

/**
 * Replaces the original file name with a neutral name keeping only the extension (`foto.jpg`, `video.mp4`, `dosya.pdf`).
 * Özgün dosya adını yalnızca uzantıyı koruyan nötr bir adla değiştirir (`foto.jpg`, `video.mp4`, `dosya.pdf`).
 */
export function gizliDosyaAdi(tur: MedyaTuru, ad: string, mime: string): string {
  if (tur === "resim") return `foto.${uzantiBul(ad, mime || "image/jpeg")}`;
  if (tur === "video") return `video.${uzantiBul(ad, mime || "video/mp4")}`;
  const hamUz = ad.includes(".") ? ad.split(".").pop()!.toLowerCase() : "";
  if (/^[a-z0-9]{1,8}$/.test(hamUz)) return `dosya.${hamUz}`;
  return "dosya";
}
