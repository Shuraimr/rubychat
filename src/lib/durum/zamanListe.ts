// The pure part of the message list: lasting names for the rows, joining what we remember with what the backend has now, and which slice
// to draw. No Svelte and no Tauri in here, so `npm test` can run it.
// Why it exists: the backend's list is short-lived. After a gap in the sync it forgets everything but the newest messages, and it numbers
// its rows anew. Drawing it as it comes emptied the screen and drew every bubble again. Here the messages the person was looking at stay.
// Mesaj listesinin saf kısmı: satırlara kalıcı adlar, hatırladığımızla arka ucun şu an bildiğini birleştirme ve hangi dilimin çizileceği.
// Burada Svelte de Tauri de yok; `npm test` çalıştırabilir.
// Neden var: arka ucun listesi kısa ömürlüdür. Eşitlemede boşluk olunca en yeni mesajlar dışında her şeyi unutur ve satırlarını baştan
// numaralar. Geldiği gibi çizmek ekranı boşaltıyor, her balonu yeniden çizdiriyordu. Burada kişinin baktığı mesajlar yerinde kalır.
import type { ZamanOgesi } from "../api/tipler";

/** Local calendar day · Yerel takvim günü */
export function gunu(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** The last one that fits (`findLast` is newer than our language target) · Uyan sonuncusu (`findLast` dil hedefimizden yeni) */
export function sonuncu<T>(l: readonly T[], uyar: (x: T) => boolean): T | undefined {
  for (let i = l.length - 1; i >= 0; i--) if (uyar(l[i])) return l[i];
}

/** Rows that started as my unsent message: backend row id → event id once it has one · Gönderilmemiş mesajım olarak doğan satırlar: arka uç satır kimliği → alınca olay kimliği */
export type Yankilar = Map<string, string | null>;

/**
 * Gives a row a name that survives the backend renumbering its rows: the event id, or the day for a date. Only a message born here keeps its
 * first name, so its bubble is not drawn again the moment the server confirms it (retry and cancel need that name too).
 * Satıra, arka uç satırları yeniden numaralasa da değişmeyen bir ad verir: olay kimliği, tarihse günü. Yalnızca burada doğan mesaj ilk adını
 * korur; sunucu onaylayınca balonu yeniden çizilmez (yeniden dene ve vazgeç de o ada bakar).
 */
export function adlandir(o: ZamanOgesi, yankilar: Yankilar): ZamanOgesi {
  if (o.tur === "tarih_ayirici") return { ...o, id: `gun-${gunu(o.zaman)}` };
  if (!o.olayId) {
    if (o.kendi) yankilar.set(o.id, null);
    return o;
  }
  const bilinen = yankilar.get(o.id);
  if (bilinen === null) yankilar.set(o.id, o.olayId);
  return bilinen === null || bilinen === o.olayId ? o : { ...o, id: o.olayId };
}

/** What may be kept of a list the backend no longer has: sent messages under their lasting names. `cizgiyle`: the unread line too (only good for a first look).
 *  Arka uçta artık olmayan listeden saklanabilecek olan: gönderilmiş mesajlar, kalıcı adlarıyla. `cizgiyle`: okunmamış çizgisi de (yalnızca ilk bakış için). */
export function dondur(ogeler: readonly ZamanOgesi[], cizgiyle = false): ZamanOgesi[] {
  const sonuc: ZamanOgesi[] = [];
  for (const o of ogeler) {
    if ((o.tur === "okunmamis_ayirici" && !cizgiyle) || o.durum !== "gonderildi") continue;
    sonuc.push(o.olayId && o.id !== o.olayId ? { ...o, id: o.olayId } : o);
  }
  // A date or a gap with nothing after it says nothing · Ardında mesaj olmayan tarih ya da boşluk bir şey söylemez
  while (sonuc.length > 0 && !sonuc[sonuc.length - 1].olayId) sonuc.pop();
  return sonuc;
}

/** Did the backend drop the older part (a gap in the sync), as opposed to one message going away? · Arka uç eski kısmı bıraktı mı (eşitlemede boşluk); tek bir mesajın gitmesi değil */
export function basiGitti(onceki: readonly ZamanOgesi[], simdi: readonly ZamanOgesi[]): boolean {
  const eskiIlk = onceki.find((o) => o.olayId);
  if (!eskiIlk) return false;
  const ilk = simdi.find((o) => o.olayId);
  if (!ilk) return true;
  if (simdi.some((o) => o.olayId === eskiIlk.olayId)) return false;
  let giden = 0;
  for (const o of onceki) {
    if (o.olayId === ilk.olayId) return giden > 2;
    if (o.olayId) giden++;
  }
  return eskiIlk.zaman <= ilk.zaman;
}

/** The row that stands where messages are still missing. One object per place: an unchanged list stays unchanged. · Mesajların henüz eksik olduğu yerde duran satır. Yer başına tek nesne: değişmeyen liste değişmemiş kalır. */
const bosluklar = new WeakMap<ZamanOgesi, ZamanOgesi>();
function bosluk(once: ZamanOgesi): ZamanOgesi {
  let b = bosluklar.get(once);
  if (!b) {
    b = {
      ...once, id: `bosluk-${once.id}`, tur: "bosluk", olayId: null, gonderen: "", gonderenAd: "", kendi: false, metin: null, html: null, medya: null,
      arama: null, anket: null, yanit: null, odaOlayi: null, tepkiler: [], okuyanlar: [], duzenlendi: false, silinebilir: false, sabit: false, duzenlenebilir: false,
    };
    bosluklar.set(once, b);
  }
  return b;
}

/** Every message once, at its newest place. Two rows with one name stop the whole room from being drawn. Dates may repeat (see `Gunler`).
 *  Her mesaj bir kez, en yeni yerinde. Aynı adlı iki satır bütün odanın çizilmesini durdurur. Tarihler yinelenebilir (bkz. `Gunler`). */
function tekle(ogeler: ZamanOgesi[]): ZamanOgesi[] {
  const son = new Map<string, number>();
  ogeler.forEach((o, i) => o.tur !== "tarih_ayirici" && son.set(o.id, i));
  const tekrarsiz = ogeler.filter((o, i) => o.tur === "tarih_ayirici" || son.get(o.id) === i);
  return tekrarsiz.length === ogeler.length ? ogeler : tekrarsiz;
}

export interface Birlesik {
  ogeler: ZamanOgesi[];
  /** Index of the first row the backend itself has · Arka ucun kendisinde olan ilk satırın sırası */
  canliBas: number;
}

/**
 * Puts the remembered older messages in front of the backend's list. Where both know a message, the backend's word counts from there on.
 * If they do not touch, a gap row goes between them until the missing messages arrive.
 * Hatırlanan eski mesajları arka ucun listesinin önüne koyar. İkisinin de bildiği mesajdan sonra söz arka ucundur. Birbirlerine değmiyorlarsa
 * eksik mesajlar gelene dek aralarına boşluk satırı girer.
 */
export function birlestir(eskiler: readonly ZamanOgesi[], gelen: ZamanOgesi[], basa: boolean): Birlesik {
  const canli = tekle(gelen);
  if (basa || eskiler.length === 0) return { ogeler: canli, canliBas: 0 };
  const yerleri = new Map<string, number>();
  eskiler.forEach((o, i) => o.olayId && yerleri.set(o.olayId, i));
  let ilk: ZamanOgesi | null = null;
  let kes = -1;
  for (const o of canli) {
    if (!o.olayId) continue;
    ilk ??= o;
    kes = yerleri.get(o.olayId) ?? -1;
    if (kes >= 0) break;
  }
  let on: ZamanOgesi[];
  if (!ilk) on = [...eskiler];
  else if (kes >= 0) on = eskiler.slice(0, kes);
  else {
    const son = sonuncu(eskiler, (o) => !!o.olayId);
    // Older than what we remember, or another place altogether: the backend's list stands alone. · Hatırladığımızdan eski ya da bambaşka bir yer: arka ucun listesi tek başına durur.
    if (!son || son.zaman > ilk.zaman) return { ogeler: canli, canliBas: 0 };
    on = [...eskiler, bosluk(son)];
  }
  // The backend may have put the same messages in another order since: whatever it has is drawn from its list only.
  // Arka uç aynı mesajları bu arada başka sıraya koymuş olabilir: onda olan, yalnızca onun listesinden çizilir.
  const onda = new Set(canli.map((o) => o.olayId));
  if (on.some((o) => o.olayId && onda.has(o.olayId))) on = on.filter((o) => !o.olayId || !onda.has(o.olayId));
  while (on.length > 0 && on[on.length - 1].tur === "tarih_ayirici") on.pop();
  if (on.length === 0) return { ogeler: canli, canliBas: 0 };
  // The day goes on: no second date chip in the middle of it · Gün sürüyor: ortasına ikinci tarih hapı girmez
  const gunSuruyor = canli[0]?.tur === "tarih_ayirici" && sonuncu(on, (o) => o.tur === "tarih_ayirici")?.id === canli[0].id;
  return { ogeler: [...on, ...(gunSuruyor ? canli.slice(1) : canli)], canliBas: on.length };
}

// ---- The drawn slice · Çizilen dilim ----

/** Rows `bas`..`son`, starting with their date so the date chip is never missing · `bas`..`son` satırları; tarih hapı hiç eksik kalmasın diye günüyle başlar */
export function dilim(ogeler: ZamanOgesi[], bas: number, son = ogeler.length): ZamanOgesi[] {
  if (bas <= 0 && son >= ogeler.length) return ogeler;
  const d = ogeler.slice(bas, son);
  if (bas > 0 && d.length > 0 && d[0].tur !== "tarih_ayirici") {
    for (let i = bas - 1; i >= 0; i--) {
      if (ogeler[i].tur === "tarih_ayirici") {
        d.unshift(ogeler[i]);
        break;
      }
    }
  }
  return d;
}

/** The least a row can take on the page, px at normal size. Too little only means a few rows more than needed; too much would leave a hole at the
 *  top of a room that opens. · Bir satırın sayfada kaplayabileceği en az yer (normal boyda px). Az tahmin yalnızca birkaç fazla satır demektir;
 *  çok tahmin, açılan odanın tepesinde boşluk bırakırdı. */
export function enAzBoy(o: ZamanOgesi): number {
  if (o.tur === "tarih_ayirici" || o.tur === "okunmamis_ayirici" || o.tur === "bosluk") return 0;
  if (o.tur === "oda_olayi" || o.tur === "arama") return 20;
  let boy = 36;
  if (o.tur === "resim" || o.tur === "video" || o.tur === "cikartma" || o.tur === "anket") {
    boy = 90;
    // A real photo is at least 240 px wide, even on a narrow phone · Gerçek bir fotoğraf dar telefonda bile en az 240 px enindedir
    const { genislik: g, yukseklik: y } = o.medya ?? {};
    if (g && y && g >= 420) boy = Math.min(240, Math.max(90, Math.round((240 * y) / g)));
  }
  else if (o.tur === "metin" && o.metin) {
    // No line holds a hundred letters, in any density · Hiçbir yoğunlukta bir satıra yüz harf sığmaz
    let satir = 0;
    for (const s of o.metin.split("\n")) satir += Math.max(1, Math.ceil(s.length / 100));
    boy += (satir - 1) * 17;
  }
  if (o.yanit) boy += 36;
  if (o.tepkiler.length > 0) boy += 24;
  return boy;
}

/** First row to draw so that the newest ones surely fill `yer` px, at most `enCok` rows · En yeni satırların `yer` px'i kesin doldurması için çizilecek ilk satır, en çok `enCok` satır */
export function doldurandan(ogeler: readonly ZamanOgesi[], yer: number, enCok: number): number {
  const sinir = Math.max(0, ogeler.length - enCok);
  let i = ogeler.length;
  for (let boy = 0; i > sinir && boy < yer; ) boy += enAzBoy(ogeler[--i]);
  return i;
}

/** The newest `n` rows, with their date · En yeni `n` satır, tarihiyle */
export const sonu = (ogeler: ZamanOgesi[], n: number) => dilim(ogeler, Math.max(0, ogeler.length - n));

/** Same rows, same objects · Aynı satırlar, aynı nesneler */
export const ayniMi = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);
