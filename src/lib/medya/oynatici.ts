// Shared helpers for our custom video/audio player and media viewer: active-player coordination, time & buffer
// formatting, audio detection, deterministic voice waveform bars, memory release, and Web Share Level 2 file sharing.
// Kendi video/ses oynatıcımız ve medya görüntüleyicimiz için ortak yardımcılar: etkin oynatıcı eşgüdümü, süre ve
// arabellek biçimleme, ses algılama, deterministik ses dalgası çubukları, bellek bırakma ve dosya paylaşımı.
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

/** Fetches the decrypted media bytes from the `medya` scheme and hands them to the OS share sheet. */
/** Şifresi çözülmüş medya baytlarını `medya` şemasından alıp işletim sisteminin paylaşım sayfasına verir. */
export async function medyaDosyasiPaylas(url: string, dosyaAdi: string, mime?: string | null): Promise<"paylasildi" | "iptal"> {
  const yanit = await fetch(url);
  if (!yanit.ok) throw new Error("medya okunamadı");
  const blob = await yanit.blob();
  const tur = mime || blob.type || "application/octet-stream";
  const dosya = new File([blob], dosyaAdi || "medya", { type: tur });
  if (!navigator.canShare?.({ files: [dosya] })) throw new Error("paylaşım desteklenmiyor");
  try {
    await navigator.share({ files: [dosya], title: dosya.name });
    return "paylasildi";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return "iptal";
    throw e;
  }
}
