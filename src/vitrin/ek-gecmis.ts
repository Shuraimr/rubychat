// A made-up server with a long history, so that loading messages can be watched, measured and broken on purpose without a backend.
// Uzun geçmişi olan uydurma bir sunucu: mesaj yükleme arka uç olmadan izlenebilsin, ölçülebilsin ve bilerek bozulabilsin.
//
//   ?gecmis=400   how many older messages each room has · her odada kaç eski mesaj var
//   ?gecikme=800  how long one request takes, in ms · bir isteğin süresi (ms)
//   ?yerel=1      how many of the newest messages this device already has when a room opens · oda açılırken cihazda hazır duran en yeni mesaj sayısı
//   ?gecmisHata   the next pages fail until the address is opened without it · bu parametre varken eski sayfalar yüklenemez
//
// In the console · konsolda: `__gecmis.gelen()`, `__gecmis.sifirla()`, `__gecmis.uyku(60)` act on the open room · açık odada çalışır.
import type { ZamanOgesi } from "../lib/api/tipler";
import { olaySatiri } from "./ek-odalar";
import type { VitrinVerisi } from "./veri";

const adres = new URLSearchParams(location.search);
const sayi = (ad: string, yedek: number) => {
  const d = Number(adres.get(ad));
  return adres.get(ad) && Number.isFinite(d) ? d : yedek;
};
const GECMIS = sayi("gecmis", 160);
const GECIKME = sayi("gecikme", 700);
/** Sizes the real backend uses around an old place · Gerçek arka ucun eski bir yerin çevresinde kullandığı boylar */
const ODAK_CEVRE = 25;
const ODAK_SAYFA = 50;

/** What the device knows of a room: everything from `bas` on; `odak` = an old place opened by a jump.
 *  Cihazın bir odadan bildiği: `bas`tan sonrası; `odak` = atlamayla açılan eski bir yer. */
interface Yer {
  bas: number;
  nesil: number;
  odak: { olayId: string; bas: number; son: number } | null;
}
const yerler: Record<string, Yer> = {};
let acikOda: string | null = null;
/** Number of the opening `acikOda` belongs to · `acikOda`nın ait olduğu açılışın numarası */
let acilis = 0;
/** A closed room says nothing, as in the real app · Kapalı oda, gerçek uygulamadaki gibi hiçbir şey söylemez */
export const odaAcik = (odaId: string) => acikOda === odaId;

const METINLER: Record<"tr" | "en", string[]> = {
  tr: [
    "Tamam.",
    "Dün akşam toplantıdan sonra notları paylaşmayı unuttum, şimdi ekliyorum.",
    "Bence bunu cuma gününe bırakalım, herkes biraz nefes alsın.",
    "Haklısın! Ben de aynısını düşünüyordum.",
    "Şu son taslakta renkler biraz fazla soluk duruyor, bir de koyu temada bakar mısın? Açıkta güzel görünüyor ama gece okuyunca gözü yoruyor.",
    "Olur, bakarım.",
    "Kahve molası?",
    "Listeyi güncelledim, bir göz atın. Bir iki madde eksik olabilir, aklınıza geleni altına yazın.",
    "Yoldayım, on dakikaya oradayım",
    "Bunu ben hallederim",
    "Geçen haftaki fotoğraflar kimde kalmıştı?",
  ],
  en: [
    "Okay.",
    "I forgot to share the notes after last night's meeting, adding them now.",
    "Let's leave this for Friday so everyone can catch their breath.",
    "You're right! I was thinking the same.",
    "The colours in the last draft look a bit washed out. Could you check it in the dark theme too? It's fine in light, but at night it tires the eyes.",
    "Sure, I'll take a look.",
    "Coffee break?",
    "I updated the list, have a look. A thing or two may be missing, add whatever comes to mind.",
    "On my way, there in ten minutes",
    "I'll take care of this one",
    "Who has the photos from last week?",
  ],
};

const gunu = (ms: number) => new Date(ms).toDateString();
const ayirici = (ornek: ZamanOgesi, id: string, zaman: number): ZamanOgesi => ({
  ...ornek,
  id,
  olayId: null,
  gonderen: "",
  gonderenAd: "",
  kendi: false,
  zaman,
  tur: "tarih_ayirici",
  metin: null,
  html: null,
  tepkiler: [],
  yanit: null,
  okuyanlar: [],
  medya: null,
  arama: null,
  anket: null,
  sabit: false,
  silinebilir: false,
  duzenlenebilir: false,
});

/** Puts the older messages in front of every room's sample messages. Call it after every other sample-data step.
 *  Eski mesajları her odanın örnek mesajlarının önüne koyar. Öteki örnek veri adımlarının hepsinden sonra çağır. */
export function gecmisKur(veri: VitrinVerisi): void {
  const metinler = METINLER[veri.sunucu === "example.org" ? "en" : "tr"];
  for (const [odaId, liste] of Object.entries(veri.zamanlar)) {
    const ornek = liste.find((o) => o.tur === "metin");
    if (!ornek) {
      yerler[odaId] = { bas: 0, nesil: 0, odak: null };
      continue;
    }
    const uyeler = (veri.uyeler[odaId] ?? []).filter((u) => u.uyelik === "join" && u.kullaniciId !== veri.ben.kullaniciId).slice(0, 4);
    const konusanlar = [
      ...(uyeler.length ? uyeler.map((u) => ({ id: u.kullaniciId, ad: u.ad, mxc: u.avatarMxc })) : [{ id: ornek.gonderen, ad: ornek.gonderenAd, mxc: null }]),
      { id: veri.ben.kullaniciId, ad: veri.ben.gorunenAd ?? "Ece", mxc: null },
    ];
    const eskiler: ZamanOgesi[] = [];
    let zaman = (liste[0]?.zaman ?? Date.now()) - 60_000;
    for (let n = 1; n <= GECMIS; n++) {
      // Runs of a few messages by the same person, like real chats · Gerçek sohbetteki gibi aynı kişiden birkaç mesajlık diziler
      const kisi = konusanlar[Math.floor((n * 7) / 17) % konusanlar.length];
      const id = `$eski-${odaId}-${n}`;
      const kendi = kisi.id === veri.ben.kullaniciId;
      eskiler.push({
        ...ornek,
        id,
        olayId: id,
        gonderen: kisi.id,
        gonderenAd: kisi.ad,
        gonderenAvatarMxc: kisi.mxc,
        kendi,
        zaman,
        metin: metinler[(n * 5 + 3) % metinler.length],
        html: null,
        durum: "gonderildi",
        duzenlendi: false,
        tepkiler: n % 9 === 0 ? [{ anahtar: "👍", sayi: 1, benim: false, kisiler: [{ id: konusanlar[0].id, ad: konusanlar[0].ad, avatarMxc: null }] }] : [],
        yanit: null,
        okuyanlar: [],
        sabit: false,
        silinebilir: kendi,
        duzenlenebilir: kendi,
      });
      zaman -= n % 4 === 0 ? 45_000 + ((n * 37) % 20) * 60_000 : 25_000;
    }
    // A pinned sample without a message behind it gets one of the old ones, so that tapping the pin leads somewhere.
    // Arkasında mesaj olmayan sabit örneğe eski mesajlardan biri verilir; sabite dokunmak bir yere götürsün.
    for (const [i, s] of (veri.sabitler[odaId] ?? []).filter((s) => !liste.some((o) => o.olayId === s.olayId)).entries()) {
      const yerine = eskiler[24 + i * 30];
      if (!yerine) break;
      const kim = (veri.uyeler[odaId] ?? []).find((u) => u.ad === s.gonderenAd);
      const kendi = kim?.kullaniciId === veri.ben.kullaniciId;
      Object.assign(yerine, {
        id: s.olayId, olayId: s.olayId, metin: s.metin, sabit: true, tepkiler: [], gonderenAd: s.gonderenAd ?? yerine.gonderenAd,
        ...(kim && { gonderen: kim.kullaniciId, gonderenAvatarMxc: kim.avatarMxc, kendi, silinebilir: kendi, duzenlenebilir: kendi }),
      });
    }
    // A reply to something far back, so that jumping has a natural way in · Çok eskiye bir yanıt; atlamanın doğal bir girişi olsun
    const hedef = eskiler[Math.floor(GECMIS * 0.8)];
    const yanitlayan = [...liste].reverse().find((o) => o.tur === "metin" && !o.yanit);
    if (hedef && yanitlayan && GECMIS >= 200) {
      yanitlayan.yanit = { olayId: hedef.olayId!, gonderen: hedef.gonderen, gonderenAd: hedef.gonderenAd, metin: hedef.metin, yukleniyor: false };
    }
    const dolu: ZamanOgesi[] = [];
    const gelenler = metinler === METINLER.en ? ["Alex", "Robin", "Sam", "Jamie", "Noa"] : ["Kerem", "Aslı", "Tolga", "Nehir", "Baran"];
    for (const [i, o] of eskiler.reverse().entries()) {
      if (gunu(dolu.at(-1)?.zaman ?? 0) !== gunu(o.zaman)) dolu.push(ayirici(ornek, `gun-${o.id}`, o.zaman));
      dolu.push(o);
      // People come and go in groups; every now and then a flood of them · Gruplarda gelen giden olur; arada bir de sel gibi
      if (i % 23 !== 11 || uyeler.length < 2) continue;
      const kac = i % 115 === 11 ? 60 : 1 + (i % 4);
      for (let k = 0; k < kac; k++) {
        const ad = gelenler[(i + k) % gelenler.length] + (k >= gelenler.length ? ` ${k}` : "");
        const kisi = { id: `@${ad.toLowerCase().replace(" ", "")}:${veri.sunucu}`, ad, avatarMxc: null };
        dolu.push(olaySatiri(`$gelen-${o.id}-${k}`, o.zaman + 1000 * (k + 1), kisi, k % 5 === 4 ? "ayrildi" : "katildi", kisi));
      }
    }
    // One date per day: the samples may begin on the day the older ones end · Gün başına tek tarih: örnekler, eskilerin bittiği günde başlayabilir
    if (liste[0]?.tur === "tarih_ayirici" && dolu.length > 0 && gunu(dolu.at(-1)!.zaman) === gunu(liste[1]?.zaman ?? 0)) liste.shift();
    const ornekSayisi = liste.length;
    liste.unshift(...dolu);
    yerler[odaId] = { bas: Math.max(0, liste.length - (adres.has("yerel") ? sayi("yerel", 1) : ornekSayisi)), nesil: 0, odak: null };
  }
}

const yer = (odaId: string): Yer => (yerler[odaId] ??= { bas: 0, nesil: 0, odak: null });

/** A server sends nothing of the people I blocked, in no page of the history · Sunucu engellediğim kişilerden hiçbir şey yollamaz, geçmişin hiçbir sayfasında */
export const engelliler = new Set<string>();

/** What the backend would publish now. Ids are per timeline, like the SDK's: they start over when it is rebuilt.
 *  Arka ucun şimdi yayınlayacağı. Kimlikler SDK'daki gibi çizelgeye özeldir: yeniden kurulunca baştan başlar. */
export function gecmisDilimi(veri: VitrinVerisi, odaId: string): { ogeler: ZamanOgesi[]; basaUlasildi: boolean; odak: string | null } {
  const liste = veri.zamanlar[odaId] ?? [];
  const y = yer(odaId);
  const [bas, son] = y.odak ? [y.odak.bas, y.odak.son] : [y.bas, liste.length];
  // A deep copy, like the real IPC: the mock edits its items in place, and `paylas` would take a mutated object for an unchanged one.
  // Gerçek IPC gibi derin kopya: sahte veri öğelerini yerinde değiştirir, `paylas` da değişmiş nesneyi değişmemiş sanırdı.
  const ogeler = structuredClone(liste.slice(bas, son)).map((o, i) => ({ ...o, id: `${y.odak ? "o" : ""}${y.nesil}-${bas + i}` })).filter((o) => !engelliler.has(o.gonderen));
  // The SDK always starts a list with the date · SDK listeyi hep tarihle başlatır
  if (ogeler[0] && ogeler[0].tur !== "tarih_ayirici") ogeler.unshift(ayirici(ogeler[0], `${y.nesil}-gun-${bas}`, ogeler[0].zaman));
  return { ogeler, basaUlasildi: bas === 0, odak: y.odak?.olayId ?? null };
}

const bekle = (ms: number) => new Promise<void>((coz) => setTimeout(coz, ms));

/** Answers the paging commands; `undefined` = not one of them · Sayfalama komutlarını yanıtlar; `undefined` = onlardan biri değil */
export function gecmisKomut(veri: VitrinVerisi, komut: string, arg: Record<string, unknown>, yayinla: (odaId: string) => void): unknown {
  const odaId = String(arg.odaId ?? "");
  const y = yer(odaId);
  const uzunluk = () => (veri.zamanlar[odaId] ?? []).length;
  switch (komut) {
    case "odayi_ac":
      if (acikOda === odaId && Number(arg.acilis) < acilis) return undefined;
      acikOda = odaId;
      acilis = Number(arg.acilis);
      y.odak = null;
      yayinla(odaId);
      return undefined;
    case "odayi_kapat":
      if (acikOda === odaId && Number(arg.acilis) >= acilis) acikOda = null;
      return null;
    case "geri_sayfala":
      return bekle(GECIKME).then(() => {
        if (adres.has("gecmisHata")) throw { tur: "ag", mesaj: "vitrin" };
        const adet = Number(arg.adet) || ODAK_SAYFA;
        if (y.odak) y.odak.bas = Math.max(0, y.odak.bas - adet);
        else y.bas = Math.max(0, y.bas - adet);
        yayinla(odaId);
        return null;
      });
    case "ileri_sayfala":
      return bekle(GECIKME).then(() => {
        if (!y.odak) return null;
        y.odak.son = Math.min(uzunluk(), y.odak.son + ODAK_SAYFA);
        // The old place has grown into what the device already has · Eski yer, cihazda zaten duranla birleşti
        if (y.odak.son > y.bas) y.odak = null;
        yayinla(odaId);
        return null;
      });
    case "olaya_git": {
      const olayId = String(arg.olayId ?? "");
      const i = (veri.zamanlar[odaId] ?? []).findIndex((o) => o.olayId === olayId);
      if (i >= y.bas) {
        y.odak = null;
        yayinla(odaId);
        return true;
      }
      return bekle(GECIKME).then(() => {
        if (i < 0) return false;
        y.odak = { olayId, bas: Math.max(0, i - ODAK_CEVRE), son: Math.min(uzunluk(), i + ODAK_CEVRE + 1) };
        yayinla(odaId);
        return true;
      });
    }
    case "canliya_don":
      y.odak = null;
      yayinla(odaId);
      return null;
    // What I send goes to the end of the room, so the old place is left first · Yolladığım odanın sonuna gider; önce eski yerden ayrılınır
    case "mesaj_gonder":
    case "anket_olustur":
    case "cikartma_gonder":
    case "medya_gonder":
      yer(String((arg.istek as { odaId?: string } | undefined)?.odaId ?? "")).odak = null;
      return undefined;
  }
  return undefined;
}

/** Things that happen by themselves in real life, on demand · Gerçekte kendiliğinden olan şeyler, istenince */
export function gecmisKonsolu(veri: VitrinVerisi, yayinla: (odaId: string) => void): void {
  let sira = 0;
  const gelen = (odaId: string, metin: string) => {
    const liste = veri.zamanlar[odaId];
    const ornek = [...liste].reverse().find((o) => o.tur === "metin" && !o.kendi) ?? liste.find((o) => o.tur === "metin")!;
    const id = `$gelen-${++sira}`;
    liste.push({ ...ornek, id, olayId: id, kendi: false, zaman: Date.now(), metin, html: null, tepkiler: [], yanit: null, okuyanlar: [], sabit: false });
  };
  const konsol = {
    /** One new message · Tek yeni mesaj */
    gelen(metin = "Yeni mesaj") {
      if (!acikOda) return;
      gelen(acikOda, metin);
      yayinla(acikOda);
    },
    /** The timeline is rebuilt and keeps only its newest part · Çizelge yeniden kurulur, yalnızca en yeni kısmı kalır */
    sifirla(kalan = 20) {
      if (!acikOda) return;
      const y = yer(acikOda);
      y.nesil++;
      y.bas = Math.max(0, veri.zamanlar[acikOda].length - kalan);
      yayinla(acikOda);
    },
    /** The phone woke up: `n` messages came, only the last `bilinen` are here · Telefon uyandı: `n` mesaj gelmiş, yalnızca son `bilinen` tanesi burada */
    uyku(n = 60, bilinen = 20) {
      if (!acikOda) return;
      for (let i = 1; i <= n; i++) gelen(acikOda, `${i}/${n}`);
      konsol.sifirla(bilinen);
    },
  };
  (window as unknown as { __gecmis: object }).__gecmis = konsol;
}
