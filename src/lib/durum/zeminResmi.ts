// Custom chat backgrounds picked from the device. Matrix has no such thing and the picture is personal, so it is NEVER uploaded: the
// compressed image lives in this device's IndexedDB (localStorage is far too small for pictures). Key "genel" = all chats, or a room id.
// The blob is shown through a blob: URL (allowed by the CSP img-src). Compression reuses medya/resim.ts (long edge 2560px, so it stays sharp on a large window).
// Cihazdan seçilen sohbet arka planları. Matrix'te böyle bir şey yok ve resim kişisel; bu yüzden ASLA yüklenmez: sıkıştırılmış resim bu
// cihazın IndexedDB'sinde durur (localStorage resim için çok küçük). Anahtar "genel" = bütün sohbetler ya da bir oda kimliği.
// Blob, blob: adresiyle gösterilir (CSP img-src izin verir). Sıkıştırma medya/resim.ts'i kullanır (uzun kenar 2560px; büyük pencerede de net kalır).
import { bosDuzenleme, cizCanvas, resmiCoz, blobaCevir } from "../medya/resim";

const VT = "rubychat-zemin";
const DEPO = "resimler";

function ac(): Promise<IDBDatabase> {
  return new Promise((coz, red) => {
    const i = indexedDB.open(VT, 1);
    i.onupgradeneeded = () => i.result.createObjectStore(DEPO);
    i.onsuccess = () => coz(i.result);
    i.onerror = () => red(i.error);
  });
}

async function islem<T>(mod: IDBTransactionMode, f: (d: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await ac();
  try {
    return await new Promise<T>((coz, red) => {
      const r = f(db.transaction(DEPO, mod).objectStore(DEPO));
      r.onsuccess = () => coz(r.result);
      r.onerror = () => red(r.error);
    });
  } finally {
    db.close();
  }
}

/** Compress a picked file and store it under `anahtar`. Returns false if it is not a readable image. · Seçilen dosyayı sıkıştırıp `anahtar` altında saklar. Okunabilir resim değilse false. */
export async function zeminKaydet(anahtar: string, dosya: Blob): Promise<boolean> {
  const bmp = await resmiCoz(dosya);
  if (!bmp) return false;
  const tuval = cizCanvas(bmp, bosDuzenleme(), 2560);
  const blob = await blobaCevir(tuval, 0.85, 0.85);
  await islem("readwrite", (d) => d.put(blob, anahtar));
  unut(anahtar);
  return true;
}

/** Addresses by "blur|key" · "bulanıklık|anahtar" ile adresler */
const urlOnbellek = new Map<string, string>();

function unut(anahtar: string) {
  for (const [k, u] of urlOnbellek) {
    if (k.slice(k.indexOf("|") + 1) !== anahtar) continue;
    URL.revokeObjectURL(u);
    urlOnbellek.delete(k);
  }
}

/** Long edge of the blurred copy: blurring hides the lost detail and the work stays at a few milliseconds · Bulanık kopyanın uzun kenarı: yitirilen ayrıntıyı bulanıklık gizler, iş birkaç milisaniyede biter */
const BULANIK_KENAR = 640;

/** One pass of a box blur along one direction; three passes both ways look like a Gaussian · Tek yönde bir kutu bulanıklığı geçişi; iki yönde üçer geçiş Gauss gibi görünür */
function kutuGecis(k: Uint8ClampedArray, h: Uint8ClampedArray, uzun: number, kisa: number, adim: number, satir: number, r: number) {
  const pay = 2 * r + 1;
  for (let y = 0; y < kisa; y++) {
    const bas = y * satir;
    for (let c = 0; c < 3; c++) {
      let top = 0;
      for (let i = -r; i <= r; i++) top += k[bas + Math.min(uzun - 1, Math.max(0, i)) * adim + c];
      for (let x = 0; x < uzun; x++) {
        h[bas + x * adim + c] = top / pay;
        top += k[bas + Math.min(uzun - 1, x + r + 1) * adim + c] - k[bas + Math.max(0, x - r) * adim + c];
      }
    }
    for (let x = 0; x < uzun; x++) h[bas + x * adim + 3] = 255;
  }
}

/** Blurred once into its own small picture: a CSS filter would be worked out again by the web view on every frame the chat moves.
    Bir kez, kendi küçük resmine bulanıklaştırılır: CSS süzgecini web görünümü sohbetin oynadığı her karede yeniden hesaplardı. */
async function bulaniklastir(blob: Blob, yuzde: number): Promise<Blob> {
  const bmp = await resmiCoz(blob);
  if (!bmp) return blob;
  const tuval = cizCanvas(bmp, bosDuzenleme(), BULANIK_KENAR);
  const c = tuval.getContext("2d") as CanvasRenderingContext2D | null;
  if (!c) return blob;
  const { width: w, height: h } = tuval;
  const v = c.getImageData(0, 0, w, h);
  const ara = new Uint8ClampedArray(v.data.length);
  const r = Math.min(Math.max(1, Math.round((yuzde / 100) * 12)), Math.min(w, h) >> 1);
  for (let i = 0; i < 3; i++) {
    kutuGecis(v.data, ara, w, h, 4, w * 4, r);
    kutuGecis(ara, v.data, h, w, w * 4, 4, r);
  }
  c.putImageData(v, 0, 0);
  return blobaCevir(tuval, 0.85, 0.85, false);
}

/** A blob: URL for the stored picture (blurred by `bulanik` %), or null. Cached, so the same URL is reused. · Saklanan resim için (`bulanik` % bulanıklıkla) blob: adresi ya da null. Önbelleğe alınır. */
export async function zeminUrl(anahtar: string, bulanik = 0): Promise<string | null> {
  const ad = `${bulanik}|${anahtar}`;
  const var_ = urlOnbellek.get(ad);
  if (var_) return var_;
  try {
    const blob = await islem<Blob | undefined>("readonly", (d) => d.get(anahtar));
    if (!blob) return null;
    const son = bulanik > 0 ? await bulaniklastir(blob, bulanik) : blob;
    // The chat and its preview may ask for the same one at once · Sohbet ile önizlemesi aynısını aynı anda isteyebilir
    const once = urlOnbellek.get(ad);
    if (once) return once;
    const u = URL.createObjectURL(son);
    urlOnbellek.set(ad, u);
    return u;
  } catch {
    return null;
  }
}

export async function zeminSil(anahtar: string): Promise<void> {
  try {
    await islem("readwrite", (d) => d.delete(anahtar));
  } catch {
    /* nothing stored · saklanan yok */
  }
  unut(anahtar);
}
