// Shared helpers for our custom video/audio player and media viewer: active-player coordination, time & buffer
// formatting, audio detection, deterministic voice waveform bars, memory release, and Web Share Level 2 file sharing.
// Kendi video/ses oynatıcımız ve medya görüntüleyicimiz için ortak yardımcılar: etkin oynatıcı eşgüdümü, süre ve
// arabellek biçimleme, ses algılama, deterministik ses dalgası çubukları, bellek bırakma ve dosya paylaşımı.
import { medyaOku } from "../api/komutlar";
import type { MedyaBilgisi } from "../api/tipler";

/** Supported playback speeds (0.5× to 2×). · Desteklenen oynatma hızları (0.5× – 2×). */
export const OYNATMA_HIZLARI = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;

/** Tap-cycle order starts at 1× and steps up first (best for voice notes & inline videos). */
/** Dokunarak döndürme sırası 1×'ten yukarı çıkar (sesli mesajlar ve satır içi videolar için en pratik). */
const DONGU_SIRASI = [1, 1.25, 1.5, 2, 0.5, 0.75] as const;

export function sonrakiHiz(mevcut: number): number {
  const i = DONGU_SIRASI.findIndex((h) => Math.abs(h - mevcut) < 0.01);
  return DONGU_SIRASI[(i + 1) % DONGU_SIRASI.length];
}

export function hizYaz(hiz: number): string {
  return `${Number.isInteger(hiz) ? hiz : String(hiz)}×`;
}

/** Formats seconds as "0:42" or "1:05:12" (safe against NaN / Infinity / negative values). */
/** Saniyeyi "0:42" ya da "1:05:12" biçiminde yazar (NaN / Infinity / eksi değerlere karşı güvenli). */
export function oynatmaSuresi(sn: number): string {
  if (!Number.isFinite(sn) || sn < 0) return "0:00";
  const toplam = Math.floor(sn);
  const saat = Math.floor(toplam / 3600);
  const dakika = Math.floor((toplam % 3600) / 60);
  const saniye = toplam % 60;
  if (saat > 0) return `${saat}:${String(dakika).padStart(2, "0")}:${String(saniye).padStart(2, "0")}`;
  return `${dakika}:${String(saniye).padStart(2, "0")}`;
}

/** Buffered fraction (0..1) of the range covering `currentTime` (or the latest range up to `currentTime`). */
/** `currentTime`ı kapsayan (ya da ona kadarki en son) arabellek aralığının 0..1 oranı. */
export function arabellekOrani(el: HTMLMediaElement, sure: number): number {
  if (!Number.isFinite(sure) || sure <= 0 || el.buffered.length === 0) return 0;
  const t = Number.isFinite(el.currentTime) ? el.currentTime : 0;
  let bitis = 0;
  for (let i = 0; i < el.buffered.length; i++) {
    const bas = el.buffered.start(i);
    const son = el.buffered.end(i);
    if (bas <= t + 0.5 && son > bitis) bitis = son;
  }
  if (bitis === 0) {
    bitis = el.buffered.end(el.buffered.length - 1);
  }
  return Math.max(0, Math.min(1, bitis / sure));
}

/**
 * How often a video in a blob is opened again before it counts as broken. WebKitGTK 2.54 reads the wrong bytes of a blob after a jump in
 * about one try of three and calls a sound file broken; every try is a new chance (received files avoid blobs: medya_sunucu.rs).
 * Blob içindeki bir video bozuk sayılmadan önce kaç kez yeniden açılır. WebKitGTK 2.54 yaklaşık üç denemede bir, sarmadan sonra blob'un
 * yanlış baytlarını okuyup sağlam dosyaya bozuk der; her deneme yeni bir şanstır (gelen dosyalar blob kullanmaz: medya_sunucu.rs).
 */
export const BLOB_DENEME = 5;

/** Releases decoder buffers and network streams on an off-screen or unmounted media element. */
/** Ekran dışındaki ya da kaldırılan bir medya öğesinin çözücü tamponlarını ve ağ akışlarını serbest bırakır. */
export function medyaBellegiBirak(el: HTMLMediaElement | null | undefined): void {
  if (!el) return;
  try {
    el.pause();
    el.removeAttribute("src");
    el.load();
  } catch {
    /* ignore cleanup errors in restricted webviews · kısıtlı webview temizlik hatalarını yoksay */
  }
}

// ---- Single active player coordinator · Tek etkin oynatıcı eşgüdümü ----
// Only one inline/viewer media player plays at a time: starting a new one pauses the previous one.
// Aynı anda yalnızca bir medya oynatıcı çalar: yenisi başlayınca önceki kendiliğinden duraklatılır.
let etkinDuraklat: (() => void) | null = null;

export function aktifOynaticiBildir(duraklat: () => void): void {
  if (etkinDuraklat && etkinDuraklat !== duraklat) {
    try {
      etkinDuraklat();
    } catch {
      /* ignore · yoksay */
    }
  }
  etkinDuraklat = duraklat;
}

export function aktifOynaticiBirak(duraklat: () => void): void {
  if (etkinDuraklat === duraklat) etkinDuraklat = null;
}

// ---- Session-wide video audio state · Oturum geneli video ses durumu ----
// Kept in memory for the session (no extra settings screen) so volume & mute persist across bubbles and fullscreen.
// Oturum boyunca bellekte tutulur (yeni ayar ekranı yok); ses düzeyi ve sessiz seçimi balonlar ile tam ekran arasında korunur.
let oturumDuzey = 1;
let oturumSonDuzey = 1;
let oturumSessiz = false;
const sesDinleyicileri = new Set<() => void>();

function sesYay(): void {
  for (const fn of sesDinleyicileri) {
    try {
      fn();
    } catch {
      /* ignore · yoksay */
    }
  }
}

export function oturumSesiAl(): { duzey: number; sessiz: boolean } {
  return { duzey: oturumDuzey, sessiz: oturumSessiz };
}

export function oturumSesDuzeyiYaz(yeni: number): void {
  const kirp = Math.max(0, Math.min(1, Number.isFinite(yeni) ? yeni : 1));
  const duzey = Math.round(kirp * 100) / 100;
  oturumDuzey = duzey;
  if (duzey > 0) {
    oturumSonDuzey = duzey;
    oturumSessiz = false;
  } else {
    oturumSessiz = true;
  }
  sesYay();
}

export function oturumSessizYaz(sessiz: boolean): void {
  oturumSessiz = sessiz;
  if (!sessiz && oturumDuzey <= 0) {
    oturumDuzey = oturumSonDuzey > 0 ? oturumSonDuzey : 0.7;
  }
  sesYay();
}

export function oturumSesiDinle(fn: () => void): () => void {
  sesDinleyicileri.add(fn);
  return () => {
    sesDinleyicileri.delete(fn);
  };
}

// ---- Smart inline media sizing · Satır içi akıllı medya boyutlandırma ----

export interface MedyaKutuStili {
  /** Preferred CSS width (paired with max-width: 100% so phones fit the bubble cleanly). · Tercih edilen CSS genişliği (telefonlarda balona sığsın diye max-width: 100% ile). */
  genislik: string;
  /** CSS aspect-ratio value. · CSS aspect-ratio değeri. */
  oran: string;
  /** CSS min-height value (keeps panoramas readable). · CSS min-height değeri (panoramaları okunur tutar). */
  minYukseklik: string;
  /** CSS max-height value (caps portrait height). · CSS max-height değeri (dikey yüksekliği sınırlar). */
  maksYukseklik: string;
  /** True when mild cover cropping (upper-center bias) is safe; false falls back to contain. · Hafif cover kırpması (üst-orta odak) güvenliyse true; yoksa contain. */
  kapla: boolean;
}

/**
 * Computes responsive inline bubble dimensions from natural aspect ratio:
 * - Unknown dimensions: 16:9 placeholder for video, 4:3 for photo until metadata/load arrives.
 * - Landscape: full bubble width up to 420px on desktop; panoramas keep at least 140px height.
 * - Portrait: height capped at min(60vh, 480px) with proportional width (at least 200px / 220px for video).
 * - Mild aspect mismatch (<=1.28×) uses cover with upper-center focus; extreme ratios fall back to contain.
 * Doğal en-boy oranından duyarlı satır içi balon boyutlarını hesaplar:
 * - Bilinmeyen boyut: üstveri/yükleme gelene dek videoda 16:9, fotoğrafta 4:3 yer tutucu.
 * - Yatay: masaüstünde 420px'e kadar tam balon genişliği; panoramalar en az 140px yüksek kalır.
 * - Dikey: yükseklik min(60vh, 480px) ile sınırlı, genişlik orantılı (en az 200px / videoda 220px).
 * - Hafif oran farkı (≤1.28×) üst-orta odaklı cover kullanır; aşırı oranlar contain'e düşer.
 */
export function medyaKutuOlcusu(
  tur: "resim" | "video",
  genislik: number | null | undefined,
  yukseklik: number | null | undefined,
  vektor = false,
): MedyaKutuStili {
  if (!genislik || !yukseklik || genislik <= 0 || yukseklik <= 0) {
    return {
      genislik: "420px",
      oran: tur === "video" ? "16 / 9" : "4 / 3",
      minYukseklik: "140px",
      maksYukseklik: "min(60vh, 480px)",
      kapla: !vektor,
    };
  }

  const hamOran = genislik / yukseklik;

  // Keep tiny raster icons/stickers crisp (at most 2× upscale) instead of stretching to full bubble width.
  // Küçük raster simgeleri tam balon genişliğine gerip bulanıklaştırmak yerine en fazla 2× büyüt.
  if (tur === "resim" && !vektor && genislik <= 160 && yukseklik <= 160) {
    const olcek = Math.min(2, 260 / genislik, 260 / yukseklik);
    const w = Math.max(120, Math.round(genislik * olcek));
    return {
      genislik: `${w}px`,
      oran: hamOran.toFixed(4),
      minYukseklik: "80px",
      maksYukseklik: "260px",
      kapla: false,
    };
  }

  // Portrait (e.g. 9:16, 3:4): height-capped at min(60vh, 480px), proportional width, never narrower than ~200px.
  // Dikey (9:16, 3:4 gibi): yükseklik min(60vh, 480px) sınırı, orantılı genişlik, ~200px altına düşmez.
  if (hamOran < 0.95) {
    const minG = tur === "video" ? 220 : 200;
    const tavanG = tur === "resim" && !vektor ? Math.min(420, Math.max(minG, Math.round(genislik * 2))) : 420;
    const kutuOran = Math.max(hamOran, minG / 480);
    const bozulma = kutuOran / hamOran;
    return {
      genislik: `min(${tavanG}px, max(${minG}px, calc(min(60vh, 480px) * ${kutuOran.toFixed(4)})))`,
      oran: kutuOran.toFixed(4),
      minYukseklik: "160px",
      maksYukseklik: "min(60vh, 480px)",
      kapla: !vektor && bozulma <= 1.28,
    };
  }

  // Square (~1:1): balanced footprint so square media feels prominent without filling the whole viewport.
  // Kare (~1:1): ekranı boğmadan belirgin duran dengeli boyut.
  if (hamOran <= 1.05) {
    const tavanG = tur === "resim" && !vektor ? Math.min(340, Math.max(160, Math.round(genislik * 2))) : 340;
    return {
      genislik: `${tavanG}px`,
      oran: hamOran.toFixed(4),
      minYukseklik: "140px",
      maksYukseklik: "min(60vh, 360px)",
      kapla: !vektor,
    };
  }

  // Landscape & panorama: full bubble width up to 420px; panoramas never collapse below 140px tall.
  // Yatay ve panorama: 420px'e kadar tam balon genişliği; panoramalar 140px yüksekliğin altına inmez.
  const tavanG = tur === "resim" && !vektor ? Math.min(420, Math.max(200, Math.round(genislik * 2))) : 420;
  const maksOran = tavanG / 140;
  const kutuOran = Math.min(hamOran, maksOran);
  const bozulma = hamOran / kutuOran;
  return {
    genislik: `${tavanG}px`,
    oran: kutuOran.toFixed(4),
    minYukseklik: "140px",
    maksYukseklik: "min(60vh, 420px)",
    kapla: !vektor && bozulma <= 1.28,
  };
}

// ---- Audio detection & waveform bars · Ses algılama ve dalga çubukları ----

const SES_UZANTILARI = new Set(["ogg", "oga", "opus", "mp3", "m4a", "wav", "aac", "flac", "weba", "amr"]);

export function sesDosyasiMi(mime: string | null | undefined, dosyaAdi?: string | null): boolean {
  if (mime && mime.toLowerCase().startsWith("audio/")) return true;
  if (!dosyaAdi || !dosyaAdi.includes(".")) return false;
  const u = dosyaAdi.split(".").pop()!.toLowerCase();
  return SES_UZANTILARI.has(u);
}

/** Rust maps `m.audio` messages to `tur: "dosya"` with `sureMs` / `audio/*` mime; detect them cleanly here. */
/** Rust `m.audio` mesajlarını `sureMs` / `audio/*` mime ile `tur: "dosya"` olarak eşler; burada temizce algılarız. */
export function sesMedyasiMi(md: MedyaBilgisi): boolean {
  if (md.tur !== "dosya") return false;
  if (sesDosyasiMi(md.mime, md.dosyaAdi)) return true;
  return md.sureMs !== null && md.sureMs > 0;
}

/** Deterministic smooth waveform heights (0.22..1) from a stable key so each audio note keeps one visual shape. */
/** Her sesli mesajın tek ve kararlı bir şekli olması için kararlı anahtardan yumuşak dalga yükseklikleri (0.22..1). */
export function dalgaCubuklari(anahtar: string, adet = 28): number[] {
  let h = 2166136261;
  for (let i = 0; i < anahtar.length; i++) {
    h ^= anahtar.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const ham: number[] = [];
  for (let i = 0; i < adet; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    // Envelope tapers slightly at both ends so the waveform reads naturally. · İki uç hafifçe daralır, dalga doğal okunur.
    const konum = (i + 0.5) / adet;
    const zarf = 0.62 + 0.38 * Math.sin(konum * Math.PI);
    const rast = ((h >>> 0) % 1000) / 1000;
    ham.push(Math.max(0.2, Math.min(1, (0.22 + rast * 0.78) * zarf)));
  }
  // One-pass neighbour smoothing avoids jagged spikes. · Tek geçişli komşu yumuşatması keskin sıçramaları önler.
  return ham.map((v, i) => {
    const once = ham[Math.max(0, i - 1)];
    const sonra = ham[Math.min(adet - 1, i + 1)];
    return Math.round(((once + v * 2 + sonra) / 4) * 100) / 100;
  });
}

// ---- Capability checks · Yetenek denetimleri ----

export function tamEkranDestegiVar(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(document.fullscreenEnabled);
}

export function pipDestegiVar(el?: HTMLVideoElement | null): boolean {
  if (typeof document === "undefined") return false;
  if (!("pictureInPictureEnabled" in document) || !document.pictureInPictureEnabled) return false;
  if (el) {
    if (el.disablePictureInPicture) return false;
    if (typeof el.requestPictureInPicture !== "function") return false;
  }
  return true;
}

// ---- File sharing (Web Share API Level 2) · Dosya paylaşımı (Web Share API Düzey 2) ----

export function dosyaPaylasilabilirMi(mime?: string | null): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") {
    return false;
  }
  try {
    const ornek = new File(["x"], "medya", { type: mime || "application/octet-stream" });
    return navigator.canShare({ files: [ornek] });
  } catch {
    return false;
  }
}

/** Hands the decrypted bytes to the system's share sheet; `fetch("medya:…")` is not possible, the page's own security rules forbid it. */
/** Şifresi çözülmüş baytları sistemin paylaşım sayfasına verir; `fetch("medya:…")` olmaz, sayfanın kendi güvenlik kuralları yasaklar. */
export async function medyaDosyasiPaylas(kaynakId: string, dosyaAdi: string, mime?: string | null): Promise<"paylasildi" | "iptal"> {
  const tur = mime || "application/octet-stream";
  const dosya = new File([await medyaOku(kaynakId, 128 * 1024 * 1024)], dosyaAdi || "medya", { type: tur });
  if (!navigator.canShare?.({ files: [dosya] })) throw new Error("paylaşım desteklenmiyor");
  try {
    await navigator.share({ files: [dosya], title: dosya.name });
    return "paylasildi";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "iptal";
    throw e;
  }
}
