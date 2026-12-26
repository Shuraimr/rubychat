// Picture jobs, one after another in a worker. On the page a 12 MP photo froze everything for about 300 ms each time (measured in WebKitGTK), and
// ten photos decoded together took half a gigabyte. Here only one is decoded at any moment, and it is let go before the next.
// Resim işleri, bir işçide art arda. Sayfada 12 MP'lik bir fotoğraf her seferinde her şeyi 300 ms kadar donduruyordu (WebKitGTK'de ölçüldü), birlikte
// çözülen on fotoğraf da yarım gigabayt tutuyordu. Burada aynı anda yalnızca biri çözülür ve sıradakinden önce bırakılır.
import { kucukResim, resimIsiYap, svgCoz, type Is, type Isler, type ResimIstegi } from "./resim";

/** `null` once it turned out that this webview has no usable worker · Bu webview'de kullanılabilir işçi olmadığı anlaşılınca `null` */
let isci: Worker | null | undefined;

function iscideYap(w: Worker, istek: ResimIstegi): Promise<unknown> {
  return new Promise((coz, red) => {
    w.onmessage = (e: MessageEvent<{ sonuc?: unknown; hata?: string }>) => (e.data.hata ? red(new Error(e.data.hata)) : coz(e.data.sonuc));
    w.onerror = (e) => red(new Error(e.message || "resim işçisi çalışmadı"));
    w.postMessage(istek);
  });
}

async function yap(istek: ResimIstegi): Promise<unknown> {
  if (isci === undefined) isci = typeof OffscreenCanvas === "undefined" ? null : new Worker(new URL("./resimIscisi.ts", import.meta.url), { type: "module" });
  if (!isci) return resimIsiYap(istek);
  try {
    return await iscideYap(isci, istek);
  } catch (e) {
    // An old webview without canvases in workers, or one that ran out of memory: the page does the work from now on. · İşçide canvas'ı olmayan eski webview ya da biten bellek: bundan sonra işi sayfa yapar.
    console.warn("resim işçisi bırakıldı", e);
    isci.terminate();
    isci = null;
    return resimIsiYap(istek);
  }
}

const bekleyen: { istek: ResimIstegi; coz: (v: unknown) => void; red: (e: unknown) => void }[] = [];
let calisiyor = false;
async function sirayiIsle() {
  if (calisiyor) return;
  calisiyor = true;
  for (let i; (i = bekleyen.shift()); ) await yap(i.istek).then(i.coz, i.red);
  calisiyor = false;
}

/** `once`: what the user is looking at goes before the thumbnails still waiting. · `once`: kullanıcının baktığı şey, bekleyen küçük resimlerden önce yapılır. */
export function resimIsi<K extends Is>(is: K, dosya: Blob, istek: Isler[K]["istek"], once = false): Promise<Isler[K]["sonuc"] | null> {
  return new Promise((coz, red) => {
    const o = { istek: { is, dosya, ...istek } as ResimIstegi, coz: coz as (v: unknown) => void, red };
    if (once) bekleyen.unshift(o);
    else bekleyen.push(o);
    void sirayiIsle();
  });
}

/** Size and small picture of any picture file, null when it cannot be decoded. An SVG is drawn here: a worker cannot. · Herhangi bir resim dosyasının boyutu ve küçük resmi, çözülemiyorsa null. SVG burada çizilir: işçi çizemez. */
export async function resmiIncele(dosya: Blob, mime: string, kenar: number, olc = false): Promise<Isler["incele"]["sonuc"] | null> {
  if (mime !== "image/svg+xml") return resimIsi("incele", dosya, { kenar, olc });
  const url = URL.createObjectURL(dosya);
  const b = await svgCoz(url);
  URL.revokeObjectURL(url);
  return b && { boyut: { width: b.width, height: b.height }, kucuk: await kucukResim(b, kenar), olcum: null };
}
