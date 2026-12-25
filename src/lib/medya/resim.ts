// Picture work in the webview (no packages): decode, crop / rotate / flip on a canvas, downscale, re-encode, thumbnails. Nothing here touches the
// page, so the same code runs in the worker (resimIscisi.ts) and, where there is none, on the page itself. Re-encoding through a canvas also
// drops EXIF / GPS metadata.
// Webview içinde resim işi (paket yok): çözme, canvas'ta kırp / döndür / çevir, küçültme, yeniden kodlama, küçük resimler. Buradaki hiçbir şey
// sayfaya dokunmaz; aynı kod işçide (resimIscisi.ts), işçi yoksa sayfanın kendisinde çalışır. Canvas üzerinden yeniden kodlama EXIF / GPS
// üstverisini de siler.
/** One choice for photos and videos · Fotoğraf ve video için tek seçim */
export type MedyaKalitesi = "dusuk" | "standart" | "yuksek" | "orijinal";
/** Long-edge limits in px; "orijinal" = no downscale · Uzun kenar sınırları (px); "orijinal" = küçültme yok */
export const UZUN_KENAR: Record<MedyaKalitesi, number> = { dusuk: 1280, standart: 2560, yuksek: 4096, orijinal: Infinity };
/** Encoder quality for each · Her birinin kodlayıcı kalitesi */
const KODLAMA: Record<MedyaKalitesi, number> = { dusuk: 0.72, standart: 0.82, yuksek: 0.82, orijinal: 0.95 };

/** Size in px, upright (after the EXIF rotation) · Piksel boyutu, dik hâliyle (EXIF dönüşünden sonra) */
export interface Boyut {
  width: number;
  height: number;
}

/** A canvas on whichever thread this runs; the worker has no document. · Çalıştığı iş parçacığının tuvali; işçide document yoktur. */
type Tuval = HTMLCanvasElement | OffscreenCanvas;
function tuvalAc(g: number, y: number): [Tuval, CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D] {
  const t = typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas");
  t.width = Math.max(1, Math.round(g));
  t.height = Math.max(1, Math.round(y));
  const c = t.getContext("2d") as CanvasRenderingContext2D | null;
  if (!c) throw new Error("tuval açılamadı");
  c.imageSmoothingQuality = "high";
  return [t, c];
}

/** Fractions (0..1) of the DISPLAYED image, i.e. after rotate / flip · GÖRÜNEN resmin (döndür / çevirden sonra) oranları (0..1) */
export interface KirpAlani {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Duzenleme {
  /** clockwise degrees: 0 | 90 | 180 | 270 · saat yönünde derece */
  dondur: 0 | 90 | 180 | 270;
  /** mirror left-right (after rotating) · soldan sağa aynala (döndürmeden sonra) */
  cevir: boolean;
  kirp: KirpAlani | null;
}

export const bosDuzenleme = (): Duzenleme => ({ dondur: 0, cevir: false, kirp: null });
export const duzenlendiMi = (d: Duzenleme): boolean => d.dondur !== 0 || d.cevir || d.kirp !== null;

/** Decodes a file. imageOrientation "from-image" applies the EXIF rotation, so phone photos come out upright. Null if the WebView cannot decode it (HEIC...). */
/** Dosyayı çözer. imageOrientation "from-image" EXIF dönüşünü uygular; telefon fotoğrafları dik çıkar. WebView çözemezse (HEIC...) null. */
export async function resmiCoz(dosya: Blob): Promise<ImageBitmap | null> {
  try {
    return await createImageBitmap(dosya, { imageOrientation: "from-image" });
  } catch {
    return null;
  }
}

/** Types sent byte for byte, never re-encoded · Bayt bayt gönderilen, asla yeniden kodlanmayan türler */
export const AYNEN_GIDER = ["image/gif", "image/svg+xml"];

/**
 * An SVG as a bitmap, only for its size and the thumbnail other clients show (the file itself is sent as the vector it is).
 * createImageBitmap cannot read an SVG blob, but an <img> can; one without width/height is drawn at 1024 px on its long side.
 * Null if it does not draw (a broken file).
 * SVG'nin bitmap'i, yalnızca boyutu ve başka istemcilerin gösterdiği küçük resim için (dosyanın kendisi olduğu gibi vektör gider).
 * createImageBitmap SVG blob'unu okuyamaz ama <img> okur; genişliği/yüksekliği yazılmamış olan uzun kenarı 1024 px çizilir.
 * Çizilmezse (bozuk dosya) null.
 */
export async function svgCoz(url: string): Promise<ImageBitmap | null> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    let g = img.naturalWidth || 1024;
    let y = img.naturalHeight || 1024;
    const s = 1024 / Math.max(g, y);
    if (s > 1 || !img.naturalWidth) {
      g = Math.round(g * s);
      y = Math.round(y * s);
    }
    return await createImageBitmap(img, { resizeWidth: g, resizeHeight: y });
  } catch {
    return null;
  }
}

/** Displayed size of the bitmap after rotating · Bitmap'in döndürmeden sonraki görünen boyutu */
export function gorunenBoyut(b: Boyut, d: Duzenleme): { g: number; y: number } {
  return d.dondur % 180 === 0 ? { g: b.width, y: b.height } : { g: b.height, y: b.width };
}

/** The same after cropping: what goes out before it is scaled down · Kırpmadan sonraki hâli: küçültülmeden önce giden */
export function gidenBoyut(b: Boyut, d: Duzenleme): { g: number; y: number } {
  const { g, y } = gorunenBoyut(b, d);
  return d.kirp ? { g: Math.max(1, Math.round(g * d.kirp.w)), y: Math.max(1, Math.round(y * d.kirp.h)) } : { g, y };
}

/**
 * Draws the edited image into a new canvas whose long edge is at most `sinir` px.
 * The matrix chain (applied right-to-left to a source point): rotate → mirror → move the crop origin to (0,0) → scale.
 * Düzenlenmiş resmi uzun kenarı en çok `sinir` px olan yeni bir canvas'a çizer.
 * Matris zinciri (kaynak noktaya sağdan sola uygulanır): döndür → aynala → kırpma başlangıcını (0,0)'a taşı → ölçekle.
 */
export function cizCanvas(b: ImageBitmap, d: Duzenleme, sinir: number): Tuval {
  const { g: dg, y: dy } = gorunenBoyut(b, d);
  const k = d.kirp ?? { x: 0, y: 0, w: 1, h: 1 };
  const kx = Math.round(k.x * dg);
  const ky = Math.round(k.y * dy);
  const kg = Math.max(1, Math.round(k.w * dg));
  const ky2 = Math.max(1, Math.round(k.h * dy));
  const olcek = Math.min(1, sinir / Math.max(kg, ky2));
  const [tuval, c] = tuvalAc(kg * olcek, ky2 * olcek);
  c.scale(tuval.width / kg, tuval.height / ky2);
  c.translate(-kx, -ky);
  if (d.cevir) c.transform(-1, 0, 0, 1, dg, 0);
  // source → displayed, per rotation (x' = a·x + c·y + e, y' = b·x + d·y + f)
  // kaynak → görünen, dönüşe göre
  if (d.dondur === 90) c.transform(0, 1, -1, 0, b.height, 0);
  else if (d.dondur === 180) c.transform(-1, 0, 0, -1, b.width, b.height);
  else if (d.dondur === 270) c.transform(0, -1, 1, 0, 0, b.width);
  c.drawImage(b, 0, 0);
  return tuval;
}

/** Detects whether any pixel in the canvas has transparency (alpha < 255). Skips scanning when the source is already JPEG. */
/** Canvas'ta şeffaf (alpha < 255) piksel olup olmadığını denetler. Kaynak zaten JPEG ise taramayı atlar. */
export function seffafMi(tuval: Tuval, kaynakMime?: string): boolean {
  if (kaynakMime === "image/jpeg") return false;
  const ctx = tuval.getContext("2d") as CanvasRenderingContext2D | null;
  if (!ctx) return false;
  try {
    const veri = ctx.getImageData(0, 0, tuval.width, tuval.height).data;
    for (let i = 3; i < veri.length; i += 4) {
      if (veri[i] < 255) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * canvas → blob. Uses JPEG for opaque photos and WebP when transparency is present (never AVIF: client support is uneven).
 * Falls back cleanly if the WebView cannot encode WebP.
 * canvas → blob. Şeffaflık yoksa JPEG, varsa WebP kullanır (AVIF yok: istemci desteği dengesiz).
 * WebView WebP kodlayamazsa güvenle geri düşer.
 */
export async function blobaCevir(tuval: Tuval, webpKalite: number, jpegKalite: number, seffaf?: boolean): Promise<Blob> {
  const al = (type: string, quality?: number) =>
    "convertToBlob" in tuval ? tuval.convertToBlob({ type, quality }) : new Promise<Blob | null>((coz) => tuval.toBlob(coz, type, quality));
  const saydam = seffaf ?? seffafMi(tuval);
  if (saydam) {
    const w = await al("image/webp", webpKalite);
    if (w && w.type === "image/webp") return w;
    // WebView cannot encode WebP: keep PNG so alpha is not lost. · WebView WebP kodlayamadı: şeffaflık kaybolmasın diye PNG tut.
    const p = await al("image/png");
    if (p) return p;
  }
  const j = await al("image/jpeg", jpegKalite);
  if (!j) throw new Error("kodlanamadı");
  return j;
}

export interface HazirResim {
  blob: Blob;
  genislik: number;
  yukseklik: number;
}

/**
 * Encodes an image to fit within `maksBayt` (95% of the server upload limit): steps quality down (0.82 → 0.7 → 0.6),
 * then shrinks the long edge in ×0.85 steps until it fits. Never uses AVIF.
 * Resmi `maksBayt` (sunucu sınırının %95'i) içine sığdırır: önce kaliteyi (0.82 → 0.7 → 0.6), ardından uzun kenarı
 * ×0.85 adımlarla düşürerek sığdırır. AVIF kullanmaz.
 */
export async function resimSigdir(
  b: ImageBitmap,
  d: Duzenleme,
  kalite: MedyaKalitesi,
  maksBayt = Infinity,
  kaynakMime?: string,
): Promise<HazirResim> {
  const { g, y } = gidenBoyut(b, d);
  const basKenar = Math.min(UZUN_KENAR[kalite], Math.max(g, y));

  let tuval = cizCanvas(b, d, basKenar);
  const saydam = seffafMi(tuval, kaynakMime);
  const ilkKalite = KODLAMA[kalite];
  let blob = await blobaCevir(tuval, ilkKalite, ilkKalite, saydam);
  if (blob.size <= maksBayt) return { blob, genislik: tuval.width, yukseklik: tuval.height };

  // Step 1: lower encoder quality (0.82 → 0.7 → 0.6). · 1. adım: kodlayıcı kalitesini düşür (0.82 → 0.7 → 0.6).
  for (const q of [0.82, 0.7, 0.6]) {
    if (q >= ilkKalite) continue;
    blob = await blobaCevir(tuval, q, q, saydam);
    if (blob.size <= maksBayt) return { blob, genislik: tuval.width, yukseklik: tuval.height };
  }

  // Step 2: reduce long edge by ×0.85 per step at quality 0.6 until it fits. · 2. adım: sığana dek 0.6 kalitede uzun kenarı ×0.85 düşür.
  let kenar = Math.max(tuval.width, tuval.height);
  for (let adim = 0; adim < 14 && kenar > 320; adim++) {
    kenar = Math.max(320, Math.round(kenar * 0.85));
    tuval = cizCanvas(b, d, kenar);
    blob = await blobaCevir(tuval, 0.6, 0.6, saydam);
    if (blob.size <= maksBayt) break;
  }
  return { blob, genislik: tuval.width, yukseklik: tuval.height };
}

/** Thumbnail (WebP 0.7), drawn from a ready canvas or bitmap; the long edge is 800 px in a message. · Hazır canvas ya da bitmap'ten küçük resim (WebP 0.7); mesajdakinin uzun kenarı 800 px. */
export async function kucukResim(kaynak: CanvasImageSource & Boyut, kenar = 800): Promise<HazirResim> {
  const olcek = Math.min(1, kenar / Math.max(kaynak.width, kaynak.height));
  const [t, c] = tuvalAc(kaynak.width * olcek, kaynak.height * olcek);
  c.drawImage(kaynak, 0, 0, t.width, t.height);
  return { blob: await blobaCevir(t, 0.7, 0.75), genislik: t.width, yukseklik: t.height };
}

/** Bytes per pixel · Piksel başına bayt */
const TAHMIN: Record<MedyaKalitesi, number> = { dusuk: 0.14, standart: 0.17, yuksek: 0.17, orijinal: 0.4 };

/** Rough size before encoding; shown with "≈" until the real encode finishes. · Kodlamadan önce kaba boyut. */
export function tahminiResimBoyutu(b: Boyut, d: Duzenleme, kalite: MedyaKalitesi): number {
  const { g, y } = gidenBoyut(b, d);
  const olcek = Math.min(1, UZUN_KENAR[kalite] / Math.max(g, y));
  return Math.round(g * olcek * y * olcek * TAHMIN[kalite]);
}

// ---- Jobs (resimIsi.ts) · İşler ----

export interface Isler {
  /** Size and a small picture · Boyut ve küçük resim */
  incele: { istek: { kenar: number }; sonuc: { boyut: Boyut; kucuk: HazirResim } };
  /** The edited picture for the screen · Ekran için düzenlenmiş resim */
  ciz: { istek: { duz: Duzenleme; kenar: number }; sonuc: Blob };
  /** The picture to send, with its thumbnail · Gönderilecek resim, küçük resmiyle */
  uret: { istek: { duz: Duzenleme; kalite: MedyaKalitesi; maksBayt: number; mime: string }; sonuc: HazirResim & { kucuk: HazirResim } };
}
export type Is = keyof Isler;
export type ResimIstegi = { [K in Is]: { is: K; dosya: Blob } & Isler[K]["istek"] }[Is];

/** Null = this webview cannot decode the file (HEIC...). · Null = webview dosyayı çözemiyor (HEIC...). */
export async function resimIsiYap(i: ResimIstegi): Promise<Isler[Is]["sonuc"] | null> {
  const b = await resmiCoz(i.dosya);
  if (!b) return null;
  try {
    if (i.is === "incele") return { boyut: { width: b.width, height: b.height }, kucuk: await kucukResim(b, i.kenar) };
    if (i.is === "ciz") return await blobaCevir(cizCanvas(b, i.duz, i.kenar), 0.8, 0.85);
    const hazir = await resimSigdir(b, i.duz, i.kalite, i.maksBayt, i.mime);
    return { ...hazir, kucuk: await kucukResim(duzenlendiMi(i.duz) ? cizCanvas(b, i.duz, 800) : b) };
  } finally {
    b.close();
  }
}
