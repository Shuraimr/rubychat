// Lines about the room itself: "Elif joined", "the name is now …". Two pure parts, so `npm test` can run them:
//   topla    puts events that follow each other on ONE row. A busy public room otherwise shows a screen of joins between two messages.
//   ozetle   says what such a row is about in a few words, `ayrintilar` says it event by event.
// Odanın kendisiyle ilgili satırlar: "Elif katıldı", "adı artık …". İki saf kısım; `npm test` çalıştırabilir:
//   topla    art arda gelen olayları TEK satırda toplar. Yoksa kalabalık bir açık odada iki mesajın arasına bir ekran dolusu katılma girer.
//   ozetle   öyle bir satırın ne anlattığını birkaç sözle söyler, `ayrintilar` olay olay söyler.
import type { KisiBilgisi, OdaOlayTuru, OkuyanKisi, ZamanOgesi } from "./api/tipler";
import type { Birlesik } from "./durum/zamanListe";
import { t, type Anahtar } from "./i18n";
import { belirtmeEki } from "./i18n/ek";

// ---- One row for events that follow each other · Art arda gelen olaylara tek satır ----

/** People coming and going: what the setting hides. Removals and bans stay, they are news for everybody.
 *  Gelen giden: ayarın gizlediği. Çıkarma ve yasaklama kalır, onlar herkes için haberdir. */
const GELEN_GIDEN = new Set<OdaOlayTuru>([
  "katildi", "ayrildi", "davet_edildi", "davet_reddedildi", "davet_geri_alindi", "girmek_istedi", "istek_geri_alindi", "istek_reddedildi", "adi_degisti",
]);

const ayni = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Rows made before, by their newest event: an unchanged group stays the very same object, so its row does no work.
 *  Daha önce yapılmış satırlar, en yeni olaylarına göre: değişmeyen küme aynı nesne kalır, satırı iş yapmaz. */
const satirlar = new WeakMap<ZamanOgesi, ZamanOgesi>();

/** The row keeps the name of its NEWEST event: older ones found while scrolling up join it without the row (and the view) moving.
 *  Satır EN YENİ olayının adını taşır: yukarı kaydırırken bulunan eskiler, satır (ve görünüm) kıpırdamadan ona katılır. */
function satir(kume: ZamanOgesi[]): ZamanOgesi {
  const son = kume[kume.length - 1];
  if (kume.length === 1) return son;
  const e = satirlar.get(son);
  if (e && ayni(e.odaOlaylari!, kume)) return e;
  const yeni = { ...son, okuyanlar: [], odaOlaylari: kume };
  satirlar.set(son, yeni);
  return yeni;
}

const okurlular = new WeakMap<ZamanOgesi, { ek: OkuyanKisi[]; oge: ZamanOgesi }>();

/** Whoever read up to an event has read the message before it: their picture goes there · Bir olaya dek okuyan, ondan önceki mesajı okumuştur: resmi oraya gider */
function okurEkle(o: ZamanOgesi, gelen: OkuyanKisi[]): ZamanOgesi {
  const ek = [...new Map(gelen.map((k) => [k.id, k])).values()].filter((k) => k.id !== o.gonderen && !o.okuyanlar.some((x) => x.id === k.id));
  if (ek.length === 0) return o;
  const e = okurlular.get(o);
  if (e && ayni(e.ek, ek)) return e.oge;
  const oge = { ...o, okuyanlar: [...o.okuyanlar, ...ek].sort((a, b) => (b.zaman ?? 0) - (a.zaman ?? 0)) };
  okurlular.set(o, { ek, oge });
  return oge;
}

/** `canliBas`: index of the first row the backend itself has, before and after · `canliBas`: arka ucun kendisinde olan ilk satırın sırası, öncesinde ve sonrasında */
export function topla(ogeler: ZamanOgesi[], canliBas: number, gelenGiden: boolean): Birlesik {
  if (!ogeler.some((o) => o.tur === "oda_olayi")) return { ogeler, canliBas };
  const sonuc: ZamanOgesi[] = [];
  let bas = -1;
  let kume: ZamanOgesi[] = [];
  let kumeCanli = false;
  /** The last message, and the readers waiting to be put under it · Son mesaj ve altına konmayı bekleyen okuyanlar */
  let mesaj = -1;
  let okurlar: OkuyanKisi[] = [];
  const kumeyiBitir = () => {
    if (kume.length === 0) return;
    if (bas < 0 && kumeCanli) bas = sonuc.length;
    sonuc.push(satir(kume));
    kume = [];
    kumeCanli = false;
  };
  const okurlariVer = () => {
    if (okurlar.length > 0 && mesaj >= 0) sonuc[mesaj] = okurEkle(sonuc[mesaj], okurlar);
    okurlar = [];
  };
  ogeler.forEach((o, i) => {
    if (o.tur === "oda_olayi") {
      okurlar.push(...o.okuyanlar);
      const ne = o.odaOlayi?.ne ?? "gizli";
      if (ne === "gizli" || (!gelenGiden && GELEN_GIDEN.has(ne))) return;
      kume.push(o);
      kumeCanli ||= i >= canliBas;
      return;
    }
    // The unread line is drawn at the next message, so it does not cut a group in two · Okunmamış çizgisi sonraki mesajda çizilir, kümeyi ikiye bölmez
    if (o.tur !== "okunmamis_ayirici") kumeyiBitir();
    if (bas < 0 && i >= canliBas) bas = sonuc.length;
    if (o.tur === "bosluk") {
      // Who read up to the other side of a gap did not stop at the message before it · Boşluğun öte yanına dek okuyan, öncesindeki mesajda durmamıştır
      okurlariVer();
      mesaj = -1;
    } else if (o.olayId && o.tur !== "arama") {
      okurlariVer();
      mesaj = sonuc.length;
    }
    sonuc.push(o);
  });
  kumeyiBitir();
  okurlariVer();
  return { ogeler: sonuc, canliBas: bas < 0 ? sonuc.length : bas };
}

// ---- The words · Sözler ----

/** A piece of a sentence; names stand out · Cümlenin bir parçası; adlar öne çıkar */
export interface Parca { m: string; ad: boolean }
export type Cumle = Parca[];

/** Names travel through the translation between these two · Adlar çeviriden bu ikisinin arasında geçer */
const AC = "\u0002";
const KAPA = "\u0003";
const EN_UZUN_AD = 32;
const EN_UZUN_DEGER = 60;
/** One line, not endless · Tek satır, sonsuz değil */
function kisalt(s: string, en: number): string {
  const harfler = Array.from(s.replace(/[\u0002\u0003\s]+/g, " ").trim());
  return harfler.length > en ? `${harfler.slice(0, en - 1).join("").trimEnd()}…` : harfler.join("");
}
const adYaz = (ad: string) => AC + (kisalt(ad, EN_UZUN_AD) || "?") + KAPA;

function cumle(anahtar: string, degerler: Record<string, string | number> = {}): Cumle {
  return t(anahtar as Anahtar, degerler)
    .split(/\u0002([^\u0003]*)\u0003/)
    .map((m, i) => ({ m, ad: i % 2 === 1 }))
    .filter((p) => p.m !== "");
}
/** Without the names' emphasis · Adların vurgusu olmadan */
export const duzYazi = (c: Cumle) => c.map((p) => p.m).join("");

/** "A", "A and B", "A, B and C", "A, B and 5 others" */
function adlar(kisiler: KisiBilgisi[]): string {
  const l = kisiler.map((k) => adYaz(k.ad));
  if (l.length <= 1) return l[0] ?? "";
  if (l.length > 3) return t("olay.dahasi", { a: l.slice(0, 2).join(", "), n: l.length - 2 });
  return t("olay.ve", { a: l.slice(0, -1).join(", "), b: l[l.length - 1] });
}

/** Someone did it to somebody else · Biri bunu bir başkasına yaptı */
const BASKASINA = new Set(["davet_edildi", "cikarildi", "yasaklandi"]);
/** What the room itself went through · Odanın kendisinin geçirdiği */
const ODA = new Set<OdaOlayTuru>(["kuruldu", "oda_adi", "oda_konusu", "oda_resmi", "sifreleme", "katilma_kurali", "gecmis_kurali", "sabitlendi"]);
/** Set up while creating the room: "X started this chat" says it all · Oda kurulurken ayarlananlar: "X sohbeti başlattı" hepsini anlatır */
const KURULUM_MS = 60_000;

/** What happened to one person in the end: whoever joined and left within a group has "joined and left" · Bir kişiye sonunda ne olduğu: küme içinde gelip giden "katılıp ayrıldı" */
function sonHal(olaylar: ZamanOgesi[]): string {
  const ne = olaylar.map((o) => o.odaOlayi!.ne);
  const son = ne[ne.length - 1];
  if (son === "katildi") return ne[0] === "ayrildi" || ne[0] === "cikarildi" ? "ciktiGirdi" : "katildi";
  if (son === "ayrildi") return ne.includes("katildi") ? "girdiCikti" : "ayrildi";
  return son;
}

function odaCumlesi(o: ZamanOgesi, kac = 1): Cumle {
  const { ne, deger } = o.odaOlayi!;
  if (ne === "sifreleme") return cumle("olay.sifreleme");
  if (ne === "katilma_kurali") return cumle(`olay.katilma.${deger ?? "diger"}`);
  if (ne === "gecmis_kurali") return cumle(`olay.gecmis.${deger ?? "diger"}`);
  const ek = kac > 1 ? "Cok" : deger === null && ["oda_adi", "oda_konusu", "oda_resmi"].includes(ne) ? "Yok" : "";
  return cumle(`olay.${o.kendi ? "ben." : ""}${ne}${ek}`, { yapan: adYaz(o.gonderenAd), deger: kisalt(deger ?? "", EN_UZUN_DEGER), n: kac });
}

/** The same thing happened to these people, by the same hand · Bu kişilere aynı elden aynı şey oldu */
function kisiCumlesi(tur: string, kisiler: KisiBilgisi[], yapan: ZamanOgesi, ben: string | null): Cumle {
  const kim = adlar(kisiler);
  // `kimi`: with the ending of the last name, for Turkish · `kimi`: son adın ekiyle, Türkçe için
  const degerler = { kim, kimi: kim + belirtmeEki(kisiler[kisiler.length - 1].ad), yapan: adYaz(yapan.gonderenAd), n: kisiler.length };
  if (kisiler.length === 1 && kisiler[0].id === ben) return cumle(`olay.ben.${tur}`, degerler);
  if (!BASKASINA.has(tur)) return cumle(`olay.${tur}`, degerler);
  return cumle(`olay.${tur}${yapan.kendi ? "Benden" : ""}${kisiler.length > 2 ? "Cok" : ""}`, degerler);
}

/** The row in a few words · Satır, birkaç sözle */
export function ozetle(olaylar: ZamanOgesi[], ben: string | null, enCok = 3): Cumle[] {
  const kurulus = olaylar.length > 1 ? olaylar.find((o) => o.odaOlayi?.ne === "kuruldu") : undefined;
  const anlatilan = kurulus
    ? olaylar.filter((o) => {
        const { ne, kisi } = o.odaOlayi!;
        if (o === kurulus || o.gonderen !== kurulus.gonderen) return true;
        if (ne === "katildi" && kisi?.id === kurulus.gonderen) return false;
        return !(ODA.has(ne) && ne !== "sabitlendi" && o.zaman - kurulus.zaman < KURULUM_MS);
      })
    : olaylar;

  const kisininki = new Map<string, ZamanOgesi[]>();
  for (const o of anlatilan) {
    const { ne, kisi } = o.odaOlayi!;
    if (!kisi || ne === "adi_degisti") continue;
    const l = kisininki.get(kisi.id);
    if (l) l.push(o);
    else kisininki.set(kisi.id, [o]);
  }

  /** Same key, same sentence; in the order they first happened · Aynı anahtar, aynı cümle; ilk oluş sırasıyla */
  const cumleler = new Map<string, () => Cumle | null>();
  const kisiler = new Map<string, KisiBilgisi[]>();
  for (const o of anlatilan) {
    const { ne, kisi } = o.odaOlayi!;
    if (ne === "adi_degisti") {
      // The name they came with is the only one people know · Geldikleri ad, insanların bildiği tek ad
      if (!kisi || kisininki.has(kisi.id) || cumleler.has(`ad ${kisi.id}`)) continue;
      const son = anlatilan.filter((x) => x.odaOlayi!.ne === ne && x.odaOlayi!.kisi?.id === kisi.id).pop()!.odaOlayi!.deger ?? "";
      cumleler.set(`ad ${kisi.id}`, () => (son === kisi.ad ? null : adCumlesi(kisi, son, ben)));
    } else if (kisi) {
      const hepsi = kisininki.get(kisi.id)!;
      if (hepsi[0] !== o) continue;
      const son = hepsi[hepsi.length - 1];
      const tur = sonHal(hepsi);
      const anahtar = `${tur} ${BASKASINA.has(tur) ? son.gonderen : ""} ${kisi.id === ben ? ben : ""}`;
      const kim = kisiler.get(anahtar);
      if (kim) kim.push(son.odaOlayi!.kisi!);
      else {
        const l = [son.odaOlayi!.kisi!];
        kisiler.set(anahtar, l);
        cumleler.set(anahtar, () => kisiCumlesi(tur, l, son, ben));
      }
    } else {
      const anahtar = ne === "sabitlendi" ? `${ne} ${o.gonderen}` : ne;
      if (cumleler.has(anahtar)) continue;
      const hepsi = anlatilan.filter((x) => x.odaOlayi!.ne === ne && (ne !== "sabitlendi" || x.gonderen === o.gonderen));
      cumleler.set(anahtar, () => odaCumlesi(hepsi[hepsi.length - 1], ne === "sabitlendi" ? hepsi.length : 1));
    }
  }
  const sonuc = [...cumleler.values()].map((kur) => kur()).filter((c): c is Cumle => c !== null);
  // Everything cancelled out (a name changed back): say what happened anyway · Hepsi birbirini götürdü (ad geri değişti): yine de olanı söyle
  if (sonuc.length === 0) return olaylar.slice(-1).map((o) => ayrinti(o, ben));
  return sonuc.length > enCok ? [...sonuc.slice(0, enCok - 1), cumle("olay.degisiklik", { n: sonuc.length - enCok + 1 })] : sonuc;
}

const adCumlesi = (kisi: KisiBilgisi, yeni: string, ben: string | null) =>
  cumle(kisi.id === ben ? "olay.ben.adi_degisti" : "olay.adi_degisti", { kim: adYaz(kisi.ad), deger: adYaz(yeni) });

/** One event on its own · Tek başına bir olay */
export function ayrinti(o: ZamanOgesi, ben: string | null): Cumle {
  const { ne, kisi, deger } = o.odaOlayi!;
  if (ne === "adi_degisti" && kisi) return adCumlesi(kisi, deger ?? "", ben);
  return kisi ? kisiCumlesi(ne, [kisi], o, ben) : odaCumlesi(o);
}
