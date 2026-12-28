// Video helpers in the WebView: read metadata, draw frame thumbnails for the trim strip, grab a poster frame, estimate sizes.
// The heavy part (re-encoding) is native, see src-tauri/.../VideoSikistir.kt.
// WebView'de video yardımcıları: üstveri okuma, kesme şeridi için kare küçük resimleri, poster karesi, boyut tahmini.
// Ağır iş (yeniden kodlama) yereldir: bkz. src-tauri/.../VideoSikistir.kt.
import { medyaKaydet } from "../api/komutlar";
import { bildirim } from "../durum/bildirim.svelte";
import { masaustuLinux } from "../pano";
import { kucukResim, type HazirResim, type MedyaKalitesi } from "./resim";
import { m } from "./metin";
import { BLOB_DENEME, medyaBellegiBirak } from "./oynatici";

/** Default fallback server upload limit when unknown (100 MiB). · Bilinmeyen sunucu yükleme sınırı için varsayılan (100 MiB). */
export const VARSAYILAN_SINIR_BAYT = 100 * 1024 * 1024;

/** Quality ceilings · Kalite tavanları */
export const VIDEO_TAVAN: Record<Exclude<MedyaKalitesi, "orijinal">, { yukseklik: number; bitrate: number; maksFps: number }> = {
  dusuk: { yukseklik: 480, bitrate: 1_000_000, maksFps: 30 },
  standart: { yukseklik: 720, bitrate: 2_500_000, maksFps: 30 },
  yuksek: { yukseklik: 1080, bitrate: 6_000_000, maksFps: 60 },
};

export const SES_BITRATE = 96_000;

export interface VideoPlani {
  /** Target short-edge in px (0 = keep original) · Hedef kısa kenar (px; 0 = özgün) */
  yukseklik: number;
  /** Target video bitrate in bps (0 = keep original) · Hedef video bit hızı (bps; 0 = özgün) */
  bitrateBps: number;
  /** Max frame rate (30 or 60; 0 = keep original) · En çok kare hızı (30 ya da 60; 0 = özgün) */
  maksFps: number;
  /** Estimated output size in bytes · Tahmini çıktı boyutu (bayt) */
  tahminiBoyut: number;
  /** True when the server limit forced a lower bitrate/resolution than the chosen quality ceiling · Sunucu sınırı bit hızını/çözünürlüğü düşürdüyse true */
  siniraSigdirildi: boolean;
  /** True when "orijinal" exceeds 95% of the server upload limit · "orijinal" sunucu sınırının %95'ini aşıyorsa true */
  siniriAsiyor: boolean;
  /** True when the source already sits under the target bitrate/size so re-encoding can be skipped · Kaynak zaten hedefin altındaysa true */
  zatenUygun: boolean;
}

/**
 * Computes smart video transcode parameters to fit within 95% of the server upload limit (`maksBayt`):
 * target bitrate = min(quality ceiling, (maksBayt × 8 / duration) − audio bitrate), stepping resolution down
 * along 1080 → 720 → 540 → 360 when the budget is tight so bits per pixel stay reasonable.
 * Sunucu sınırının %95'ine (`maksBayt`) sığacak akıllı video parametrelerini hesaplar:
 * hedef bit hızı = min(kalite tavanı, (maksBayt × 8 / süre) − ses bit hızı); bütçe düşükse piksel başına bit makul
 * kalsın diye çözünürlüğü 1080 → 720 → 540 → 360 merdiveninden indirir.
 */
export function videoPlani(
  sure: number,
  toplamSure: number,
  dosyaBoyutu: number,
  kalite: MedyaKalitesi,
  sessiz: boolean,
  maksBayt = Math.floor(VARSAYILAN_SINIR_BAYT * 0.95),
  kaynakG = 0,
  kaynakY = 0,
): VideoPlani {
  const s = Math.max(0.5, sure);
  const orijinalTahmin = Math.round(dosyaBoyutu * (s / Math.max(0.5, toplamSure)));
  if (kalite === "orijinal") {
    const siniriAsiyor = orijinalTahmin > maksBayt;
    return {
      yukseklik: 0,
      bitrateBps: 0,
      maksFps: 0,
      tahminiBoyut: orijinalTahmin,
      siniraSigdirildi: false,
      siniriAsiyor,
      zatenUygun: !siniriAsiyor,
    };
  }

  const tavan = VIDEO_TAVAN[kalite];
  const sesBps = sessiz ? 0 : SES_BITRATE;
  const butceVideo = Math.max(150_000, Math.floor((maksBayt * 8) / s) - sesBps);
  const hedefBps = Math.min(tavan.bitrate, butceVideo);
  const kaynakBps = (dosyaBoyutu * 8) / Math.max(0.5, toplamSure);
  // Never more than the file already has: a small video written anew at "Low" used to come out heavier than it was.
  // Dosyada zaten olandan fazlası asla: "Düşük"te yeniden yazılan hafif bir video, eskisinden ağır çıkıyordu.
  const bitrateBps = Math.round(Math.min(hedefBps, Math.max(150_000, kaynakBps - SES_BITRATE)));
  const siniraSigdirildi = butceVideo < tavan.bitrate;

  const merdiven = hedefBps >= 3_000_000 ? 1080 : hedefBps >= 1_200_000 ? 720 : hedefBps >= 600_000 ? 540 : 360;
  const yukseklik = Math.min(tavan.yukseklik, merdiven);
  const maksFps = yukseklik <= 720 ? Math.min(tavan.maksFps, 30) : tavan.maksFps;

  const kaynakKisa = kaynakG > 0 && kaynakY > 0 ? Math.min(kaynakG, kaynakY) : 0;
  const zatenUygun = orijinalTahmin <= maksBayt && (kaynakKisa === 0 || kaynakKisa <= yukseklik) && kaynakBps <= hedefBps * 1.15;
  const tahminiBoyut = zatenUygun ? orijinalTahmin : Math.min(maksBayt, orijinalTahmin, Math.round(((bitrateBps + sesBps) * s) / 8));

  return { yukseklik, bitrateBps, maksFps, tahminiBoyut, siniraSigdirildi, siniriAsiyor: false, zatenUygun };
}

export interface VideoMeta {
  sure: number;
  genislik: number;
  yukseklik: number;
}

/** A hidden <video> element for a blob URL, ready once metadata is known; `videoKapat` when done with it. · Blob adresi için gizli <video>; üstveri gelince hazır, iş bitince `videoKapat`. */
export async function videoAc(url: string): Promise<HTMLVideoElement> {
  for (let i = 1; ; i++) {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    if (masaustuLinux) {
      // WebKitGTK 2.54 (Fedora) draws no picture of a video that is not on the page: covers went out blank.
      // WebKitGTK 2.54 (Fedora) sayfada olmayan videonun resmini çizmez: kapaklar boş gidiyordu.
      v.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none";
      v.ariaHidden = "true";
      document.body.append(v);
    }
    const acildi = await new Promise<boolean>((coz) => {
      v.onloadedmetadata = () => coz(true);
      v.onerror = () => coz(false);
      // Sometimes neither comes; the last try waits as long as it takes. · Bazen ikisi de gelmez; son deneme ne kadar gerekirse bekler.
      if (i <= BLOB_DENEME) setTimeout(() => coz(false), 6000);
      v.src = url;
    });
    v.onloadedmetadata = v.onerror = null;
    if (acildi) return v;
    videoKapat(v);
    if (i > BLOB_DENEME) throw new Error("video açılamadı");
  }
}

export function videoKapat(v: HTMLVideoElement | null): void {
  medyaBellegiBirak(v);
  v?.remove();
}

export function metaOku(v: HTMLVideoElement): VideoMeta {
  return { sure: Number.isFinite(v.duration) ? v.duration : 0, genislik: v.videoWidth, yukseklik: v.videoHeight };
}

function ara(v: HTMLVideoElement, t: number): Promise<void> {
  return new Promise((coz) => {
    const bitti = () => {
      v.removeEventListener("seeked", bitti);
      coz();
    };
    v.addEventListener("seeked", bitti);
    v.currentTime = t;
    // Some WebViews never fire "seeked" for a no-op seek. · Bazı WebView'ler anlamsız sarma için "seeked" yollamaz.
    setTimeout(bitti, 1500);
  });
}

/** Whether anything was drawn: a video whose picture is not there leaves the canvas see-through. · Bir şey çizildi mi: resmi olmayan video tuvali saydam bırakır. */
const cizildi = (c: CanvasRenderingContext2D) => c.getImageData(c.canvas.width >> 1, c.canvas.height >> 1, 1, 1).data[3] > 0;

/** `adet` evenly spaced frame thumbnails as data URLs (about 96 px high), drawn one after another. */
/** Eşit aralıklı `adet` kare küçük resmi (yaklaşık 96 px yüksek), data URL olarak; sırayla çizilir. */
export async function kareler(v: HTMLVideoElement, adet: number): Promise<string[]> {
  const sure = metaOku(v).sure;
  const oran = v.videoWidth / Math.max(1, v.videoHeight);
  const t = document.createElement("canvas");
  t.height = 96;
  t.width = Math.max(16, Math.round(96 * oran));
  const c = t.getContext("2d")!;
  const cikti: string[] = [];
  for (let i = 0; i < adet; i++) {
    await ara(v, Math.min(sure - 0.05, (sure * (i + 0.5)) / adet));
    c.drawImage(v, 0, 0, t.width, t.height);
    if (!cizildi(c)) return [];
    cikti.push(t.toDataURL("image/jpeg", 0.6));
  }
  return cikti;
}

/** Poster frame at 0.1 s (or the start of the trim), as a WebP thumbnail with a long edge of 800 px. Null if the frame cannot be drawn. */
/** 0,1 sn'deki (ya da kesmenin başındaki) poster karesi; uzun kenarı 800 px WebP küçük resim. Kare çizilemezse null. */
export async function posterAl(v: HTMLVideoElement, t = 0.1): Promise<HazirResim | null> {
  try {
    await ara(v, Math.min(Math.max(0, t), Math.max(0, metaOku(v).sure - 0.05)));
    if (!v.videoWidth) return null;
    const tuval = document.createElement("canvas");
    tuval.width = v.videoWidth;
    tuval.height = v.videoHeight;
    const c = tuval.getContext("2d")!;
    c.drawImage(v, 0, 0);
    // The first picture may come a moment after "seeked". · İlk resim "seeked"den az sonra gelebilir.
    for (let i = 0; i < 10 && !cizildi(c); i++) {
      await new Promise((coz) => setTimeout(coz, 100));
      c.drawImage(v, 0, 0);
    }
    if (!cizildi(c)) return null;
    return await kucukResim(tuval);
  } catch {
    return null;
  }
}

export { medyaBellegiBirak as videoBellegiBirak } from "./oynatici";

// Tracks active downloads by media key so double-taps never trigger duplicate saves.
// Etkin indirmeleri medya kimliğine göre izler; çift dokunuş aynı dosyayı iki kez kaydetmez.
const indirilenler = new Set<string>();

/**
 * Saves received media to Downloads / gallery via Rust and reports completion with the standard toast.
 * Shared across inline video/audio/file bubbles, the full-screen viewer, and the room gallery.
 * Alınan medyayı Rust üzerinden İndirilenler / galeriye kaydeder ve sonucu standart bildirimle gösterir.
 * Satır içi video/ses/dosya balonları, tam ekran görüntüleyici ve oda galerisi arasında paylaşılır.
 */
export async function medyaDosyaIndir(
  kaynakId: string,
  durumDegis?: (indiriliyor: boolean) => void,
  dosyaAdi?: string,
): Promise<boolean> {
  if (!kaynakId || indirilenler.has(kaynakId)) return false;
  indirilenler.add(kaynakId);
  durumDegis?.(true);
  try {
    const yol = await medyaKaydet(kaynakId);
    const ad = yol.split(/[\\/]/).pop() || dosyaAdi || yol;
    bildirim.goster(m("kaydedildi", { ad }), 3500, { tur: "tamam" });
    return true;
  } catch {
    bildirim.goster(m("kaydedilemedi"), 4000, { tur: "hata" });
    return false;
  } finally {
    indirilenler.delete(kaynakId);
    durumDegis?.(false);
  }
}
