// Files that arrive from outside: dropped on the window, or pasted. A folder becomes one ZIP, because a chat message carries one file and a
// folder read as a file is empty (that is how 0 KB "files" used to be sent from Windows).
// Dışarıdan gelen dosyalar: pencereye bırakılan ya da yapıştırılan. Klasör tek bir ZIP olur; çünkü sohbet mesajı tek dosya taşır ve dosya
// gibi okunan klasör boştur (Windows'tan 0 KB "dosya" gitmesinin nedeni buydu).
import { panoDosyalari, panoDosyasiOku } from "../api/komutlar";
import { masaustuLinux, panodakiResim } from "../pano";
import { uzantidanTur } from "./isleme";
import { zipYaz, ZipHatasi, type ZipGirdisi } from "./zip";

/** Why something could not be taken; `ad` is the file or folder. · Bir şeyin neden alınamadığı; `ad` dosya ya da klasördür. */
export class GelenHatasi extends Error {
  constructor(
    readonly neden: "bos" | "buyuk" | "cokDosya" | "okunamadi",
    readonly ad: string,
  ) {
    super(neden);
  }
}
/** What came in: ready files, and folders still to be packed. · Gelenler: hazır dosyalar ve paketlenecek klasörler. */
export type Gelen = File | { ad: string; paketle: (enCok: number) => Promise<File> };

/** A project folder with its dependencies has tens of thousands of files; nobody means to send that. · Bağımlılıklarıyla bir proje klasöründe on binlerce dosya olur; kimse onu yollamak istemez. */
export const KLASOR_EN_COK = 5000;

const klasor = (ad: string, topla: () => Promise<ZipGirdisi[]>): Gelen => ({
  ad,
  async paketle(enCok) {
    try {
      const girdiler = await topla();
      if (!girdiler.length) throw new GelenHatasi("bos", ad);
      return new File([await zipYaz(girdiler, enCok)], `${ad}.zip`, { type: "application/zip" });
    } catch (e) {
      if (e instanceof GelenHatasi) throw e;
      throw new GelenHatasi(e instanceof ZipHatasi ? "buyuk" : "okunamadi", ad);
    }
  },
});

const kur = <T>(f: (coz: (v: T) => void, red: (e: unknown) => void) => void) => new Promise<T>(f);

async function gez(k: FileSystemDirectoryEntry, onek: string, liste: ZipGirdisi[], kok: string): Promise<ZipGirdisi[]> {
  const okur = k.createReader();
  // readEntries gives at most 100 at a time and an empty list at the end. · readEntries her seferinde en çok 100 verir, sonda boş liste döner.
  for (let grup: FileSystemEntry[]; (grup = await kur<FileSystemEntry[]>((c, r) => okur.readEntries(c, r))).length; ) {
    for (const g of grup) {
      const yol = `${onek}/${g.name}`;
      if (g.isDirectory) await gez(g as FileSystemDirectoryEntry, yol, liste, kok);
      else liste.push({ yol, oku: () => kur<File>((c, r) => (g as FileSystemFileEntry).file(c, r)) });
      if (liste.length > KLASOR_EN_COK) throw new GelenHatasi("cokDosya", kok);
    }
  }
  return liste;
}

/**
 * The files and folders of a drop or a paste. Call it INSIDE the event: the browser empties the list as soon as the handler returns.
 * Bırakma ya da yapıştırmadaki dosya ve klasörler. Olayın İÇİNDE çağrılmalı: tarayıcı listeyi işleyici döner dönmez boşaltır.
 */
export function aktarilanlar(v: DataTransfer | null | undefined): Gelen[] {
  const ogeler = Array.from(v?.items ?? []).filter((o) => o.kind === "file");
  if (!ogeler.length) return Array.from(v?.files ?? []);
  return ogeler.flatMap((o): Gelen[] => {
    const g = o.webkitGetAsEntry?.();
    if (g?.isDirectory) return [klasor(g.name, () => gez(g as FileSystemDirectoryEntry, g.name, [], g.name))];
    const d = o.getAsFile();
    return d ? [d] : [];
  });
}

/**
 * Files copied in a Linux file manager, or dropped from it. They come through GTK instead of the page's event: only GTK can ask the desktop to
 * open them for the Flatpak, and some WebKitGTK versions do not hand over dropped files at all (src-tauri/src/gelen_linux.rs).
 * Linux dosya yöneticisinde kopyalanan ya da oradan bırakılan dosyalar. Sayfanın olayı yerine GTK'den gelirler: Flatpak için masaüstünden onları
 * açmasını yalnızca GTK isteyebilir, bazı WebKitGTK sürümleri de bırakılan dosyaları hiç vermez (src-tauri/src/gelen_linux.rs).
 */
async function gtkDosyalari(birakilan: boolean): Promise<Gelen[]> {
  const PARCA = 4 * 1024 * 1024;
  const oku = async (kimlik: number, boyut: number): Promise<Blob> => {
    const parcalar: ArrayBuffer[] = [];
    for (let bas = 0; bas < boyut; bas += PARCA) parcalar.push(await panoDosyasiOku(kimlik, bas, PARCA));
    return new Blob(parcalar);
  };
  const liste = await panoDosyalari(birakilan);
  const sonuc: Gelen[] = [];
  for (const o of liste) {
    if (o.klasor) {
      sonuc.push(
        klasor(o.ad, async () => {
          if (o.dosyalar.length > KLASOR_EN_COK) throw new GelenHatasi("cokDosya", o.ad);
          return o.dosyalar.map((d) => ({ yol: `${o.ad}/${d.yol}`, oku: () => oku(d.kimlik, d.boyut) }));
        }),
      );
    } else for (const d of o.dosyalar) sonuc.push(new File([await oku(d.kimlik, d.boyut)], o.ad, { type: uzantidanTur(o.ad) }));
  }
  return sonuc;
}

/** What was dropped on the window · Pencereye bırakılanlar */
export async function birakilanlar(olaydan: Gelen[]): Promise<Gelen[]> {
  const dosyalar = masaustuLinux ? await gtkDosyalari(true).catch(() => []) : [];
  return dosyalar.length ? dosyalar : olaydan;
}

/** Everything a Ctrl+V can carry except text · Ctrl+V'nin metin dışında taşıyabileceği her şey */
export async function yapistirilanlar(olaydan: Gelen[]): Promise<Gelen[]> {
  if (!masaustuLinux) return olaydan;
  const dosyalar = await gtkDosyalari(false).catch(() => []);
  if (dosyalar.length) return dosyalar;
  if (olaydan.length) return olaydan;
  const resim = await panodakiResim();
  return resim ? [resim] : [];
}
