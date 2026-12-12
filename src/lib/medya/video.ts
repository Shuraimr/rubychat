// Video helpers in the WebView: read metadata, draw frame thumbnails for the trim strip, grab a poster frame, estimate sizes.
// The heavy part (re-encoding) is native, see src-tauri/.../VideoSikistir.kt.
// WebView'de video yardımcıları: üstveri okuma, kesme şeridi için kare küçük resimleri, poster karesi, boyut tahmini.
// Ağır iş (yeniden kodlama) yereldir: bkz. src-tauri/.../VideoSikistir.kt.
import { medyaKaydet } from "../api/komutlar";
import { bildirim } from "../durum/bildirim.svelte";
import { kucukResim, type HazirResim } from "./isleme";
import { m } from "./metin";

export type VideoKalitesi = "standart" | "yuksek" | "orijinal";

/** Default fallback server upload limit when unknown (100 MiB). · Bilinmeyen sunucu yükleme sınırı için varsayılan (100 MiB). */
export const VARSAYILAN_SINIR_BAYT = 100 * 1024 * 1024;

/** Quality ceilings: Standard ≈ 720p 2.5 Mbps 30fps, High ≈ 1080p 6 Mbps 60fps. · Kalite tavanları: Standart ≈ 720p 2.5 Mbps 30fps, Yüksek ≈ 1080p 6 Mbps 60fps. */
export const VIDEO_TAVAN: Record<Exclude<VideoKalitesi, "orijinal">, { yukseklik: number; bitrate: number; maksFps: number }> = {
  standart: { yukseklik: 720, bitrate: 2_500_000, maksFps: 30 },
  yuksek: { yukseklik: 1080, bitrate: 6_000_000, maksFps: 60 },
};

/** Legacy ceiling map kept for callers that index by quality · Kaliteye göre bit hızı haritası */
export const VIDEO_BITRATE: Record<VideoKalitesi, number> = { standart: 2_500_000, yuksek: 6_000_000, orijinal: 0 };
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
  kalite: VideoKalitesi,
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
  const bitrateBps = Math.min(tavan.bitrate, butceVideo);
  const siniraSigdirildi = butceVideo < tavan.bitrate;

  const merdiven = bitrateBps >= 3_000_000 ? 1080 : bitrateBps >= 1_200_000 ? 720 : bitrateBps >= 600_000 ? 540 : 360;
  const yukseklik = Math.min(tavan.yukseklik, merdiven);
  const maksFps = yukseklik <= 720 ? Math.min(tavan.maksFps, 30) : tavan.maksFps;

  const kaynakKisa = kaynakG > 0 && kaynakY > 0 ? Math.min(kaynakG, kaynakY) : 0;
  const kaynakBps = (dosyaBoyutu * 8) / Math.max(0.5, toplamSure);
  const zatenUygun = orijinalTahmin <= maksBayt && (kaynakKisa === 0 || kaynakKisa <= yukseklik) && kaynakBps <= bitrateBps * 1.15;
  const tahminiBoyut = zatenUygun ? orijinalTahmin : Math.min(maksBayt, Math.round(((bitrateBps + sesBps) * s) / 8));

  return { yukseklik, bitrateBps, maksFps, tahminiBoyut, siniraSigdirildi, siniriAsiyor: false, zatenUygun };
}

export interface VideoMeta {
  sure: number;
  genislik: number;
  yukseklik: number;
}

/** A hidden <video> element for a blob URL, ready once metadata is known. · Blob adresi için gizli <video>; üstveri gelince hazır. */
export function videoAc(url: string): Promise<HTMLVideoElement> {
  return new Promise((coz, red) => {
    const v = document.createElement("video");
    v.preload = "auto";
    v.muted = true;
    v.playsInline = true;
    v.onloadedmetadata = () => coz(v);
    v.onerror = () => red(new Error("video açılamadı"));
    v.src = url;
  });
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
    tuval.getContext("2d")!.drawImage(v, 0, 0);
    return await kucukResim(tuval);
  } catch {
    return null;
  }
}

/** Estimated size in bytes of `sure` seconds at the chosen quality, clamped to the server upload budget. */
/** `sure` saniyenin seçilen kalitedeki tahmini boyutu (sunucu yükleme bütçesine sığdırılmış). */
export function tahminiVideoBoyutu(
  sure: number,
  toplamSure: number,
  dosyaBoyutu: number,
  kalite: VideoKalitesi,
  sessiz: boolean,
  maksBayt = Math.floor(VARSAYILAN_SINIR_BAYT * 0.95),
  kaynakG = 0,
  kaynakY = 0,
): number {
  return videoPlani(sure, toplamSure, dosyaBoyutu, kalite, sessiz, maksBayt, kaynakG, kaynakY).tahminiBoyut;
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
    const ad = yol.split("/").pop() || dosyaAdi || yol;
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
