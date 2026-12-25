// Where the files of the in-app file view come from: a received file, a received ZIP, a code block, a GitHub repository. Only ever read:
// nothing is written to the disk and nothing is run.
// Uygulama içi dosya görünümünün dosyaları nereden gelir: gelen dosya, gelen ZIP, kod bloğu, GitHub deposu. Yalnızca okunur: diske hiçbir
// şey yazılmaz, hiçbir şey çalıştırılmaz.
import { medyaOku } from "../api/komutlar";
import type { MedyaBilgisi } from "../api/tipler";
import { ZipHatasi, zipDosyasi, zipOku, type ZipKaydi } from "../medya/zip";
import type { Girdi } from "./agac";
import { metinUzantisi } from "./renk";

export interface Icerik {
  veri: Uint8Array<ArrayBuffer>;
  /** Only the beginning is here · Yalnızca başı burada */
  kesildi: boolean;
}
export interface Kaynak {
  ad: string;
  /** null = a single file · null = tek dosya */
  listele: (() => Promise<{ girdiler: Girdi[]; eksik: boolean }>) | null;
  oku: (yol: string) => Promise<Icerik>;
  /** The received file behind it, for saving and "open with" · Arkasındaki gelen dosya; kaydetme ve "birlikte aç" için */
  kaynakId?: string;
  /** Its page on the web · Web'deki sayfası */
  url?: string;
}
/** Reasons that have a sentence of their own (`dosyabak.hata.*`) · Kendi cümlesi olan nedenler (`dosyabak.hata.*`) */
export class BakisHatasi extends Error {
  constructor(readonly neden: "sinir" | "bozuk" | "sifreli" | "desteklenmiyor" | "yok" | "kota") {
    super(neden);
  }
}

/** One file on the screen; a longer one is cut there and says so. · Ekrandaki tek dosya; uzunu burada kesilir ve bunu söyler. */
export const EN_COK_DOSYA = 1024 * 1024;
export const EN_COK_RESIM = 12 * 1024 * 1024;
/** The whole ZIP is in memory while it is open. · ZIP açıkken bütünüyle bellektedir. */
export const EN_COK_ZIP = 64 * 1024 * 1024;

const RESIM: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", bmp: "image/bmp" };
/** Not SVG: that is shown as the text it is. · SVG değil: o, olduğu gibi metin olarak gösterilir. */
export const resimTuru = (yol: string): string | null => RESIM[yol.slice(yol.lastIndexOf(".") + 1).toLowerCase()] ?? null;
const sinir = (yol: string) => (resimTuru(yol) ? EN_COK_RESIM : EN_COK_DOSYA);

const zipMi = (md: MedyaBilgisi) => /\.zip$/i.test(md.dosyaAdi) || md.mime === "application/zip" || md.mime === "application/x-zip-compressed";
export function bakilabilirMi(md: MedyaBilgisi): boolean {
  if (md.tur !== "dosya" || md.ilerleme) return false;
  if (zipMi(md)) return (md.boyut ?? 0) <= EN_COK_ZIP;
  return metinUzantisi(md.dosyaAdi) && (md.boyut ?? 0) <= EN_COK_ZIP;
}

export function dosyaKaynagi(md: MedyaBilgisi): Kaynak {
  const ortak = { ad: md.dosyaAdi, kaynakId: md.kaynakId };
  if (!zipMi(md)) {
    return {
      ...ortak,
      listele: null,
      oku: async () => {
        const b = new Uint8Array(await medyaOku(md.kaynakId, EN_COK_ZIP));
        return { veri: b.slice(0, EN_COK_DOSYA), kesildi: b.length > EN_COK_DOSYA };
      },
    };
  }
  let zip: Promise<{ blob: Blob; kayitlar: Map<string, ZipKaydi> }> | undefined;
  const ac = () =>
    (zip ??= medyaOku(md.kaynakId, EN_COK_ZIP).then(async (b) => {
      const blob = new Blob([b]);
      return { blob, kayitlar: new Map((await zipOku(blob)).filter((k) => !k.klasor).map((k) => [k.yol, k])) };
    }));
  return {
    ...ortak,
    listele: async () => ({ girdiler: [...(await ac()).kayitlar.values()].map((k) => ({ yol: k.yol, boyut: k.boyut })), eksik: false }),
    oku: async (yol) => {
      const { blob, kayitlar } = await ac();
      const k = kayitlar.get(yol);
      if (!k) throw new BakisHatasi("yok");
      return zipDosyasi(blob, k, sinir(yol));
    },
  };
}

export const metinKaynagi = (ad: string, metin: string): Kaynak => ({
  ad,
  listele: null,
  oku: async () => ({ veri: new TextEncoder().encode(metin), kesildi: false }),
});

async function github<T>(yol: string): Promise<T> {
  const r = await fetch(`https://api.github.com/repos/${yol}`, { headers: { Accept: "application/vnd.github+json" }, referrerPolicy: "no-referrer", credentials: "omit" });
  if (r.ok) return r.json() as Promise<T>;
  throw new BakisHatasi(r.status === 403 || r.status === 429 ? "kota" : "yok");
}
/** GitHub's public API, asked only when the person opens the files. · GitHub'ın herkese açık API'si; yalnızca kişi dosyaları açınca sorulur. */
export function githubKaynagi(sahip: string, depo: string): Kaynak {
  const kok = `${encodeURIComponent(sahip)}/${encodeURIComponent(depo)}`;
  const kimlikler = new Map<string, string>();
  return {
    ad: `${sahip}/${depo}`,
    url: `https://github.com/${kok}`,
    listele: async () => {
      const a = await github<{ tree: { path: string; type: string; size?: number; sha: string }[]; truncated: boolean }>(`${kok}/git/trees/HEAD?recursive=1`);
      const dosyalar = a.tree.filter((d) => d.type === "blob");
      for (const d of dosyalar) kimlikler.set(d.path, d.sha);
      return { girdiler: dosyalar.map((d) => ({ yol: d.path, boyut: d.size ?? 0 })), eksik: a.truncated };
    },
    oku: async (yol) => {
      const b = await github<{ content: string }>(`${kok}/git/blobs/${kimlikler.get(yol) ?? ""}`);
      const veri = Uint8Array.from(atob(b.content.replace(/\s/g, "")), (k) => k.charCodeAt(0));
      return { veri: veri.slice(0, sinir(yol)), kesildi: veri.length > sinir(yol) };
    },
  };
}

/** null = not text · null = metin değil */
export function metinCoz(veri: Uint8Array): string | null {
  // UTF-16 with its mark (Windows tools), otherwise a zero byte means a binary file. · İşaretli UTF-16 (Windows araçları); onun dışında sıfır baytı ikili dosya demektir.
  if (veri[0] === 0xff && veri[1] === 0xfe) return new TextDecoder("utf-16le").decode(veri);
  if (veri[0] === 0xfe && veri[1] === 0xff) return new TextDecoder("utf-16be").decode(veri);
  if (veri.subarray(0, 8192).includes(0)) return null;
  return new TextDecoder().decode(veri);
}

export const hataNedeni = (e: unknown): BakisHatasi["neden"] | "okunamadi" => (e instanceof BakisHatasi || e instanceof ZipHatasi ? e.neden : "okunamadi");
