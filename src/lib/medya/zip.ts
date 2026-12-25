// A small ZIP writer and reader on the webview's own (de)compression streams, so no package is needed. Written: folders dropped or pasted into a
// chat. Read: the file tree of a received ZIP; only the list is read at first, a file is unpacked when it is opened and never beyond a limit.
// Webview'in kendi sıkıştırma akışlarıyla küçük bir ZIP yazıcı ve okuyucu; paket gerekmez. Yazılan: sohbete bırakılan ya da yapıştırılan
// klasörler. Okunan: gelen ZIP'in dosya ağacı; önce yalnızca liste okunur, dosya açılınca çözülür ve hiçbir zaman sınırı aşmaz.

/** One file to pack; `oku` is called when its turn comes, so the files are never in memory together. · Paketlenecek dosya; `oku` sırası gelince çağrılır, dosyalar bellekte bir arada durmaz. */
export interface ZipGirdisi {
  /** Path inside the archive, with "/" · Arşiv içindeki yol, "/" ile */
  yol: string;
  oku: () => Promise<Blob>;
  tarih?: Date;
}

export interface ZipKaydi {
  yol: string;
  klasor: boolean;
  boyut: number;
  sikisik: number;
  yontem: number;
  sifreli: boolean;
  ofset: number;
}

/** "sinir": the result would not fit. "bozuk": not a ZIP we can read. · "sinir": sonuç sığmaz. "bozuk": okuyabildiğimiz bir ZIP değil. */
export class ZipHatasi extends Error {
  constructor(readonly neden: "sinir" | "bozuk" | "sifreli" | "desteklenmiyor") {
    super(neden);
  }
}

const YEREL = 0x04034b50;
const MERKEZ = 0x02014b50;
const SON = 0x06054b50;
const UTF8_ADI = 0x0800;
/** Without ZIP64 these fields end here. · ZIP64 olmadan bu alanlar burada biter. */
const EN_COK_KAYIT = 0xffff;
const EN_COK_BAYT = 0xffffffff;
/** Already compressed: deflating them again costs time and saves nothing. · Zaten sıkışık: yeniden sıkıştırmak zaman alır, yer kazandırmaz. */
const SIKISIK = /\.(jpe?g|png|gif|webp|avif|heic|mp4|m4v|mov|webm|mkv|mp3|m4a|ogg|opus|flac|zip|7z|rar|gz|xz|zst|bz2|apk|jar|docx|xlsx|pptx|woff2)$/i;

const CRC_TABLOSU = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n;
});
export function crc32(veri: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < veri.length; i++) c = CRC_TABLOSU[(c ^ veri[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Little-endian fields: [size, value] pairs · Küçük uçlu alanlar: [boyut, değer] çiftleri */
function alanlar(...ciftler: [2 | 4, number][]): Uint8Array<ArrayBuffer> {
  const d = new DataView(new ArrayBuffer(ciftler.reduce((t, [b]) => t + b, 0)));
  let o = 0;
  for (const [b, deger] of ciftler) {
    if (b === 2) d.setUint16(o, deger, true);
    else d.setUint32(o, deger, true);
    o += b;
  }
  return new Uint8Array(d.buffer);
}

function dosTarihi(t: Date): [number, number] {
  if (t.getFullYear() < 1980) return [0, 0x21];
  return [(t.getHours() << 11) | (t.getMinutes() << 5) | (t.getSeconds() >> 1), ((t.getFullYear() - 1980) << 9) | ((t.getMonth() + 1) << 5) | t.getDate()];
}

const sikistir = (b: Blob): Promise<Blob> => new Response(b.stream().pipeThrough(new CompressionStream("deflate-raw"))).blob();

/** Packs the files one after another; stops with "sinir" as soon as the archive outgrows `enCok` bytes. · Dosyaları sırayla paketler; arşiv `enCok` baytı aşar aşmaz "sinir" ile durur. */
export async function zipYaz(girdiler: ZipGirdisi[], enCok = EN_COK_BAYT): Promise<Blob> {
  if (girdiler.length > EN_COK_KAYIT) throw new ZipHatasi("sinir");
  const sinir = Math.min(enCok, EN_COK_BAYT);
  const govde: BlobPart[] = [];
  const merkez: BlobPart[] = [];
  let ofset = 0;
  let merkezBoyu = 0;
  for (const g of girdiler) {
    const ham = await g.oku();
    const ad = new TextEncoder().encode(g.yol);
    const crc = crc32(new Uint8Array(await ham.arrayBuffer()));
    let veri = ham;
    let yontem = 0;
    if (ham.size > 64 && !SIKISIK.test(g.yol)) {
      const kucuk = await sikistir(ham);
      if (kucuk.size < ham.size) [veri, yontem] = [kucuk, 8];
    }
    const [saat, gun] = dosTarihi(g.tarih ?? new Date());
    const ortak: [2 | 4, number][] = [[2, 20], [2, UTF8_ADI], [2, yontem], [2, saat], [2, gun], [4, crc], [4, veri.size], [4, ham.size], [2, ad.length], [2, 0]];
    govde.push(alanlar([4, YEREL], ...ortak), ad, veri);
    // 0o100644: an ordinary file for Unix unpackers, which would otherwise create it without permissions · Unix açıcıları için sıradan dosya; yoksa izinsiz oluştururlar
    merkez.push(alanlar([4, MERKEZ], [2, (3 << 8) | 20], ...ortak, [2, 0], [2, 0], [2, 0], [4, (0o100644 << 16) >>> 0], [4, ofset]), ad);
    ofset += 30 + ad.length + veri.size;
    merkezBoyu += 46 + ad.length;
    if (ofset + merkezBoyu + 22 > sinir) throw new ZipHatasi("sinir");
  }
  const son = alanlar([4, SON], [2, 0], [2, 0], [2, girdiler.length], [2, girdiler.length], [4, merkezBoyu], [4, ofset], [2, 0]);
  return new Blob([...govde, ...merkez, son], { type: "application/zip" });
}

function adCoz(bayt: Uint8Array, utf8: boolean): string {
  // Old Windows tools write UTF-8 names without saying so. · Eski Windows araçları UTF-8 adları belirtmeden yazar.
  try {
    return new TextDecoder("utf-8", { fatal: !utf8 }).decode(bayt);
  } catch {
    return new TextDecoder("latin1").decode(bayt);
  }
}

/** The list of files; nothing is unpacked. · Dosya listesi; hiçbir şey çözülmez. */
export async function zipOku(b: Blob): Promise<ZipKaydi[]> {
  // The end record is within the last 64 KB (its comment is at most that long). · Son kayıt son 64 KB içindedir (yorumu en çok o kadar olabilir).
  const kuyrukBasi = Math.max(0, b.size - 22 - EN_COK_KAYIT);
  const kuyruk = new DataView(await b.slice(kuyrukBasi).arrayBuffer());
  let s = kuyruk.byteLength - 22;
  while (s >= 0 && kuyruk.getUint32(s, true) !== SON) s--;
  if (s < 0) throw new ZipHatasi("bozuk");
  const sayi = kuyruk.getUint16(s + 10, true);
  const boy = kuyruk.getUint32(s + 12, true);
  const bas = kuyruk.getUint32(s + 16, true);
  if (bas === EN_COK_BAYT || boy === EN_COK_BAYT) throw new ZipHatasi("desteklenmiyor");
  if (bas + boy > b.size) throw new ZipHatasi("bozuk");
  const m = new Uint8Array(await b.slice(bas, bas + boy).arrayBuffer());
  const d = new DataView(m.buffer);
  const liste: ZipKaydi[] = [];
  let o = 0;
  for (let i = 0; i < sayi; i++) {
    if (o + 46 > m.length || d.getUint32(o, true) !== MERKEZ) throw new ZipHatasi("bozuk");
    const bayrak = d.getUint16(o + 8, true);
    const adBoyu = d.getUint16(o + 28, true);
    const yol = adCoz(m.subarray(o + 46, o + 46 + adBoyu), (bayrak & UTF8_ADI) !== 0).replaceAll("\\", "/");
    liste.push({
      yol,
      klasor: yol.endsWith("/"),
      boyut: d.getUint32(o + 24, true),
      sikisik: d.getUint32(o + 20, true),
      yontem: d.getUint16(o + 10, true),
      sifreli: (bayrak & 1) !== 0,
      ofset: d.getUint32(o + 42, true),
    });
    o += 46 + adBoyu + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
  }
  return liste;
}

/**
 * Unpacks one file, at most `enCok` bytes: the size written in the archive is only a claim, a crafted one can unpack to gigabytes.
 * Tek dosyayı çözer, en çok `enCok` bayt: arşivde yazan boyut yalnızca bir iddiadır, kötü niyetli biri gigabaytlara açılabilir.
 */
export async function zipDosyasi(b: Blob, k: ZipKaydi, enCok: number): Promise<{ veri: Uint8Array<ArrayBuffer>; kesildi: boolean }> {
  if (k.sifreli) throw new ZipHatasi("sifreli");
  if (k.yontem !== 0 && k.yontem !== 8) throw new ZipHatasi("desteklenmiyor");
  const bas = new DataView(await b.slice(k.ofset, k.ofset + 30).arrayBuffer());
  if (bas.byteLength < 30 || bas.getUint32(0, true) !== YEREL) throw new ZipHatasi("bozuk");
  const veriBasi = k.ofset + 30 + bas.getUint16(26, true) + bas.getUint16(28, true);
  const ham = b.slice(veriBasi, veriBasi + k.sikisik);
  const akis = (k.yontem === 8 ? ham.stream().pipeThrough(new DecompressionStream("deflate-raw")) : ham.stream()) as ReadableStream<Uint8Array>;
  const okur = akis.getReader();
  const parcalar: Uint8Array[] = [];
  let boy = 0;
  try {
    while (boy < enCok) {
      const { done, value } = await okur.read();
      if (done) break;
      parcalar.push(value);
      boy += value.length;
    }
  } catch {
    throw new ZipHatasi("bozuk");
  }
  const kesildi = boy >= enCok && (boy > enCok || !(await okur.read().catch(() => ({ done: true }))).done);
  void okur.cancel().catch(() => {});
  const veri = new Uint8Array(Math.min(boy, enCok));
  let o = 0;
  for (const p of parcalar) {
    veri.set(p.subarray(0, veri.length - o), o);
    o += p.length;
  }
  return { veri, kesildi };
}
