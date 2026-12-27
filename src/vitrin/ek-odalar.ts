// A made-up server for everything around rooms: creating, entering, inviting, asking to join, answering, leaving, settings. It remembers what
// was done until the page is reloaded, so a whole path can be walked without a backend (create a room, invite someone, watch them come in).
// Odalarla ilgili her şey için uydurma bir sunucu: oluşturma, girme, davet, katılma isteği, yanıtlama, ayrılma, ayarlar. Yapılanı sayfa
// yenilenene dek hatırlar; böylece bir yolun tamamı arka uçsuz yürünebilir (oda kur, birini davet et, gelişini izle).
//
//   ?istekler   invitations (group, chat, space), a request of mine, people who want to enter a room · davetler, bir isteğim, odaya girmek isteyenler
//   ?olaylar    one line of every kind of room event at the end of the first room · ilk odanın sonunda her tür oda olayından bir satır
//
// Addresses · adresler: "genel" is taken · alınmış.
import type {
  AlanOgesi,
  AyrilmaBilgisi,
  BulunanOda,
  EklenebilirOda,
  Hata,
  IstekOdasi,
  Istekler,
  KisiBilgisi,
  KisiProfili,
  OdaAyarYazimi,
  OdaAyarlari,
  OdaOlayTuru,
  OdaOzeti,
  Uye,
  YeniOda,
  ZamanOgesi,
} from "../lib/api/tipler";
import { ekKesfetOdaBul } from "./ek-kesfet";
import { adresYerel } from "../lib/odaAdresi";
import { SIRADAN_ODA, type VitrinVerisi } from "./veri";

export interface Yayin {
  odalar: () => void;
  zaman: (odaId: string) => void;
  istekler: () => void;
}

const adres = new URLSearchParams(typeof location === "undefined" ? "" : location.search);
const bekle = (ms: number) => new Promise<void>((coz) => setTimeout(coz, ms));
const harf = (ad: string) => ad.replace(/^[#!@]/, "").charAt(0).toUpperCase() || "#";
const hata = (tur: Hata["tur"], mesaj = "vitrin"): Hata => ({ tur, mesaj });
let sira = 0;

/** Who invited me where, and who waits at the door of a room of mine · Beni kim nereye davet etti, benim bir odamın kapısında kim bekliyor */
const davetEden: Record<string, KisiBilgisi> = {};
const giden = new Map<string, IstekOdasi>();
const kapida: Record<string, KisiBilgisi[]> = {};

/** One line about the room itself · Odanın kendisiyle ilgili bir satır */
export function olaySatiri(id: string, zaman: number, yapan: KisiBilgisi, ne: OdaOlayTuru, kisi: KisiBilgisi | null = null, deger: string | null = null, kendi = false): ZamanOgesi {
  return {
    id,
    gonderen: yapan.id,
    gonderenAd: yapan.ad,
    kendi,
    zaman,
    tur: "oda_olayi",
    metin: null,
    durum: "gonderildi",
    gonderenAvatarMxc: yapan.avatarMxc,
    arama: null,
    medya: null,
    olayId: id,
    html: null,
    duzenlendi: false,
    tepkiler: [],
    yanit: null,
    okuyanlar: [],
    anket: null,
    silinebilir: false,
    sabit: false,
    duzenlenebilir: false,
    odaOlayi: { ne, kisi, deger },
  };
}

const kisiOlarak = (u: Uye): KisiBilgisi => ({ id: u.kullaniciId, ad: u.ad, avatarMxc: u.avatarMxc });
const benKisi = (veri: VitrinVerisi): KisiBilgisi => ({ id: veri.ben.kullaniciId, ad: veri.ben.gorunenAd ?? "Ece", avatarMxc: veri.ben.avatarMxc });
const adi = (veri: VitrinVerisi, id: string): KisiBilgisi => {
  const k = veri.kisiler.find((x) => x.kullaniciId === id);
  return { id, ad: k?.ad ?? id.replace(/^@/, "").split(":")[0], avatarMxc: k?.avatarMxc ?? null };
};

const TAM_YETKI = {
  guc: 100, atmaEsigi: 50, yasaklamaEsigi: 50, davetEsigi: 0, yazmaEsigi: 0, varsayilanGuc: 0, gucEsigi: 100,
  atabilir: true, yasaklayabilir: true, davetEdebilir: true, mesajSilebilir: true, gucDegistirebilir: true, odayiBildirebilir: true,
};

function tamAyar(istek: Pick<YeniOda, "ad" | "konu" | "alan" | "katilim" | "istekDe" | "dizinde" | "sifreli" | "duyuru" | "ustAlan">, takma: string | null): OdaAyarlari {
  return {
    ad: istek.ad, konu: istek.konu ?? "", avatarMxc: null, adres: takma,
    katilim: istek.katilim, katilimAlani: istek.katilim === "alan" ? (istek.ustAlan ?? null) : null, istekDe: !!istek.istekDe,
    gecmis: istek.katilim === "acik" ? "uyeler" : "davet",
    dizinde: !!istek.dizinde, duyuru: !!istek.duyuru, aramalar: true, uyeDavet: true, sifreli: !!istek.sifreli, alan: istek.alan,
    istekOlur: true, alanOlur: true, istekDeOlur: true,
    adDegistirebilir: true, konuDegistirebilir: true, avatarDegistirebilir: true, adresDegistirebilir: true, katilimDegistirebilir: true,
    gecmisDegistirebilir: true, sifrelemeAcabilir: !istek.alan && !istek.sifreli, gucDegistirebilir: true,
  };
}

/** Adds a room I am in to every place that knows rooms · İçinde olduğum bir odayı, odaları bilen her yere ekler */
function odaEkle(veri: VitrinVerisi, o: Partial<OdaOzeti> & Pick<OdaOzeti, "id" | "ad">, uyeler: Uye[], uyeSayisi = uyeler.length) {
  const ozet: OdaOzeti = {
    ...SIRADAN_ODA, takmaAd: null, avatarHarf: harf(o.ad), avatarMxc: null, sonMesaj: null, sonZaman: Date.now(), okunmamis: 0, bahsedilme: 0,
    sifreli: false, dm: false, davet: false, alan: false, sabit: false, ...o,
  };
  const i = veri.odalar.findIndex((x) => x.id === o.id);
  if (i >= 0) veri.odalar[i] = { ...ozet, davet: false };
  else veri.odalar.unshift(ozet);
  veri.uyeler[o.id] = uyeler;
  if (!ozet.alan) {
    veri.bilgiler[o.id] = {
      id: o.id, ad: ozet.ad, avatarHarf: ozet.avatarHarf, sifreli: ozet.sifreli, uyeSayisi, avatarMxc: ozet.avatarMxc, dm: ozet.dm, karsiKullanici: ozet.dmKisi,
    };
    veri.zamanlar[o.id] ??= [];
  }
  return ozet;
}

const alanOgesi = (o: OdaOzeti, ek: Partial<AlanOgesi> = {}): AlanOgesi => ({
  id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, konu: null, uyeSayisi: 1, alan: o.alan, altSayisi: 0, katildi: true, katilim: "davet",
  bekleyen: null, dm: o.dm, onerilen: false, via: [], ...ek,
});

function alanaKoy(veri: VitrinVerisi, alanId: string, oge: AlanOgesi) {
  const icerik = (veri.alanIcerikleri[alanId] ??= { alan: veri.alanlar.find((a) => a.id === alanId) ?? null, cocuklar: [] });
  if (icerik.cocuklar.some((c) => c.id === oge.id)) return;
  icerik.cocuklar = [...icerik.cocuklar, oge];
  if (icerik.alan) icerik.alan.altSayisi = icerik.cocuklar.length;
}

function satirEkle(veri: VitrinVerisi, odaId: string, ...satirlar: ZamanOgesi[]) {
  const liste = veri.zamanlar[odaId];
  if (!liste) return;
  if (liste.length === 0) {
    const [ilk] = satirlar;
    liste.push({ ...ilk, id: `gun-${ilk.id}`, tur: "tarih_ayirici", gonderen: "", gonderenAd: "", kendi: false, olayId: null, odaOlayi: null });
  }
  liste.push(...satirlar);
}
const yeniKimlik = () => `$oda-olayi-${++sira}`;

/** Sample invitations and requests (`?istekler`) and one line of each kind (`?olaylar`) · Örnek davetler ve istekler (`?istekler`), her türden bir satır (`?olaylar`) */
export function odaSistemiKur(veri: VitrinVerisi): void {
  const en = veri.sunucu === "example.org";
  const u = (ad: string) => `@${ad}:${veri.sunucu}`;
  const [ilk] = veri.odalar.filter((o) => !o.alan && !o.davet && !o.dm);
  // I run the first room, so that its whole settings screen can be tried. · İlk odayı ben yönetiyorum; ayar ekranının tamamı denenebilsin.
  veri.yetkiler[ilk.id] = { ...TAM_YETKI };
  veri.ayarlar[ilk.id] = {
    ...tamAyar({ ad: ilk.ad, konu: veri.ayarlar[ilk.id].konu, alan: false, katilim: "istek", sifreli: ilk.sifreli }, ilk.takmaAd ?? null),
    dizinde: true,
  };

  if (adres.has("istekler")) {
    const davet = (id: string, ad: string, kim: KisiBilgisi, ek: Partial<OdaOzeti> = {}) => {
      davetEden[id] = kim;
      veri.odalar.unshift({
        ...SIRADAN_ODA, id, takmaAd: null, ad, avatarHarf: harf(ad), avatarMxc: null, sonMesaj: null, sonZaman: Date.now() - 600_000, okunmamis: 0,
        bahsedilme: 0, sifreli: true, dm: false, davet: true, alan: false, sabit: false, ...ek,
      });
    };
    davet(`!davet-kamp:${veri.sunucu}`, en ? "Summer camp 2027" : "Yaz kampı 2027", { id: u("zeynep"), ad: "Zeynep", avatarMxc: null });
    davet(`!davet-dm:${veri.sunucu}`, "Selin Kaya", { id: u("selin"), ad: "Selin Kaya", avatarMxc: null }, { dm: true, dmKisi: u("selin") });
    davet(`!davet-alan:${veri.sunucu}`, en ? "Neighbourhood" : "Mahalle", { id: u("mert"), ad: "Mert", avatarMxc: null }, { alan: true, sifreli: false });
    kapida[ilk.id] = [
      { id: u("emre"), ad: "Emre Aydın", avatarMxc: null },
      { id: u("irem"), ad: "İrem Aksoy", avatarMxc: null },
    ];
    const tasarim = veri.kesifOdalar.find((o) => o.katilim === "kapi");
    if (tasarim) istekKoy(tasarim);
  }

  if (adres.has("olaylar")) {
    const k = (id: string, ad: string): KisiBilgisi => ({ id: u(id), ad, avatarMxc: null });
    const [elif, mert, can, burak, deniz, selin] = [k("elif", "Elif"), k("mert", "Mert"), k("can", "Can Yılmaz"), k("burak", "Burak"), k("deniz", "Deniz"), k("selin", "Selin Kaya")];
    const ben = benKisi(veri);
    const liste = veri.zamanlar[ilk.id];
    const mesaj = [...liste].reverse().find((o) => o.tur === "metin" && !o.kendi)!;
    let z = (liste.at(-1)?.zaman ?? Date.now()) + 60_000;
    const s = (yapan: KisiBilgisi, ne: OdaOlayTuru, kisi: KisiBilgisi | null = null, deger: string | null = null) =>
      olaySatiri(yeniKimlik(), (z += 30_000), yapan, ne, kisi, deger, yapan.id === ben.id);
    const soz = (metin: string) => {
      const id = yeniKimlik();
      liste.push({ ...mesaj, id, olayId: id, zaman: (z += 30_000), metin, html: null, tepkiler: [], okuyanlar: [], yanit: null, sabit: false });
    };
    liste.push(s(can, "katildi", can), s(burak, "katildi", burak), s(deniz, "katildi", deniz), s(selin, "katildi", selin), s(burak, "ayrildi", burak));
    soz(en ? "Welcome everyone!" : "Hepiniz hoş geldiniz!");
    liste.push(s(elif, "davet_edildi", selin));
    soz("1");
    liste.push(s(ben, "davet_edildi", k("ada", "Ada")), s(k("ada", "Ada"), "davet_reddedildi", k("ada", "Ada")));
    soz("2");
    liste.push(s(mert, "cikarildi", burak), s(mert, "yasaklandi", deniz), s(elif, "yasagi_kalkti", deniz));
    soz("3");
    liste.push(s(k("emre", "Emre"), "girmek_istedi", k("emre", "Emre")), s(elif, "istek_reddedildi", k("emre", "Emre")));
    soz("4");
    liste.push(s(can, "adi_degisti", can, "Can Y."), s(elif, "oda_adi", null, en ? "Book Club (Winter)" : "Kitap kulübü (Kış)"), s(elif, "oda_konusu", null, en ? "This month: The Disconnected" : "Bu ay: Tutunamayanlar"));
    soz("5");
    liste.push(s(elif, "oda_resmi", null, "mxc://x/y"), s(elif, "oda_resmi"), s(elif, "sifreleme"), s(elif, "katilma_kurali", null, "istek"), s(elif, "gecmis_kurali", null, "davet"), s(mert, "sabitlendi"));
  }
}

function istekKoy(o: BulunanOda) {
  o.bekleyen = "istek";
  const ad = o.ad ?? o.adres ?? o.odaId;
  giden.set(o.odaId, { id: o.odaId, ad, avatarHarf: harf(ad), avatarMxc: o.avatarMxc, konu: o.konu, uyeSayisi: o.uyeSayisi, alan: o.alan, sifreli: false, dm: false });
}

const istekOdasi = (veri: VitrinVerisi, o: OdaOzeti): IstekOdasi => ({
  id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, konu: null, uyeSayisi: veri.bilgiler[o.id]?.uyeSayisi ?? (o.dm ? 2 : 8), alan: o.alan, sifreli: o.sifreli, dm: o.dm,
});

/** Answers the room commands; `undefined` = not one of them · Oda komutlarını yanıtlar; `undefined` = onlardan biri değil */
export function odaKomut(veri: VitrinVerisi, komut: string, arg: Record<string, unknown>, yayin: Yayin): unknown {
  const odaId = String(arg.odaId ?? "");
  const kisi = String(arg.kullaniciId ?? "");
  const ben = benKisi(veri);
  const odam = () => veri.odalar.find((o) => o.id === odaId);
  const uyeler = () => (veri.uyeler[odaId] ??= []);
  const olay = (ne: OdaOlayTuru, k: KisiBilgisi | null = null, deger: string | null = null, yapan = ben) =>
    satirEkle(veri, odaId, olaySatiri(yeniKimlik(), Date.now(), yapan, ne, k, deger, yapan.id === ben.id));
  const sayiyiYaz = () => {
    const b = veri.bilgiler[odaId];
    if (b) b.uyeSayisi = Math.max(1, b.uyeSayisi);
  };

  switch (komut) {
    case "adres_uygun": {
      const a = String(arg.adres ?? "").toLowerCase();
      return bekle(350).then(() => a !== "genel" && !veri.odalar.some((o) => o.takmaAd === `#${a}:${veri.sunucu}`));
    }
    case "oda_olustur": {
      const istek = arg.istek as YeniOda;
      return bekle(600).then(() => {
        if (istek.adres === "genel") throw hata("adres_dolu");
        const id = `!yeni-${++sira}:${veri.sunucu}`;
        const takma = istek.adres ? `#${istek.adres}:${veri.sunucu}` : null;
        const ozet = odaEkle(veri, { id, ad: istek.ad, takmaAd: takma, sifreli: !!istek.sifreli, alan: istek.alan }, [{ kullaniciId: ben.id, ad: ben.ad, avatarMxc: ben.avatarMxc, guc: 100, uyelik: "join" }]);
        veri.yetkiler[id] = { ...TAM_YETKI };
        veri.ayarlar[id] = tamAyar(istek, takma);
        if (adres.get("dizin") === "kapali") veri.ayarlar[id].dizinde = false;
        const kural = istek.katilim;
        const giris = kural === "acik" ? "acik" : kural === "istek" ? "kapi" : "davet";
        if (istek.alan) {
          const oge = alanOgesi(ozet, { konu: istek.konu ?? null, katilim: giris });
          veri.alanlar.push(oge);
          veri.alanIcerikleri[id] = { alan: oge, cocuklar: [] };
        } else {
          const t = Date.now();
          const s = (ne: OdaOlayTuru, k: KisiBilgisi | null = null, deger: string | null = null) => olaySatiri(yeniKimlik(), t, ben, ne, k, deger, true);
          satirEkle(veri, id, s("kuruldu"), s("katildi", ben), s("katilma_kurali", null, kural), s("gecmis_kurali", null, veri.ayarlar[id].gecmis), s("oda_adi", null, istek.ad));
          if (istek.sifreli) satirEkle(veri, id, s("sifreleme"));
        }
        if (istek.ustAlan) alanaKoy(veri, istek.ustAlan, alanOgesi(ozet, { konu: istek.konu ?? null, katilim: giris }));
        yayin.odalar();
        return id;
      });
    }
    case "ayrilma_bilgisi": {
      const icerdeki = uyeler().filter((u) => u.uyelik === "join");
      const sayi = veri.bilgiler[odaId]?.uyeSayisi ?? icerdeki.length;
      const benim = icerdeki.find((u) => u.kullaniciId === ben.id);
      const yonetici = (veri.yetkiler[odaId]?.guc ?? benim?.guc ?? 0) >= 100;
      return {
        tekYonetici: yonetici && sayi > 1 && !icerdeki.some((u) => u.guc >= 100 && u.kullaniciId !== ben.id),
        sonKisi: sayi <= 1,
        davetle: veri.ayarlar[odaId]?.katilim === "davet",
      } satisfies AyrilmaBilgisi;
    }
    case "oda_ayril":
      veri.odalar = veri.odalar.filter((o) => o.id !== odaId);
      veri.alanlar = veri.alanlar.filter((a) => a.id !== odaId);
      for (const i of Object.values(veri.alanIcerikleri)) i.cocuklar = i.cocuklar.map((c) => (c.id === odaId ? { ...c, katildi: false } : c));
      yayin.odalar();
      return null;
    case "oda_baglantisi": {
      const hedef = veri.ayarlar[odaId]?.adres ?? odaId;
      return `https://matrix.to/#/${encodeURIComponent(hedef)}${hedef.startsWith("!") ? `?via=${veri.sunucu}` : ""}`;
    }
    case "oda_ayarlari": {
      const o = odam();
      const a = veri.ayarlar[odaId] ?? tamAyar({ ad: o?.ad ?? odaId, alan: !!o?.alan, katilim: "davet", sifreli: !!o?.sifreli }, o?.takmaAd ?? null);
      // Name and picture can be tried in every room · Ad ve resim her odada denenebilir
      return { ...a, avatarDegistirebilir: true, adDegistirebilir: true, konuDegistirebilir: true };
    }
    case "oda_ayarlarini_yaz": {
      const i = arg.istek as OdaAyarYazimi;
      return bekle(300).then(() => {
        const a = veri.ayarlar[odaId];
        const o = odam();
        if (!a) return null;
        // The app may send "#oda:sunucu", "#oda" or "oda", as the backend takes all three · Uygulama üç biçimi de yollayabilir, arka uç üçünü de kabul eder
        const yerel = i.adres === undefined ? undefined : adresYerel(String(i.adres));
        if (yerel === "genel") throw hata("adres_dolu");
        if (i.ad !== undefined && i.ad !== a.ad) {
          a.ad = i.ad;
          for (const x of [o, veri.bilgiler[odaId], veri.alanlar.find((l) => l.id === odaId)]) if (x) Object.assign(x, { ad: i.ad, avatarHarf: harf(i.ad) });
          olay("oda_adi", null, i.ad || null);
        }
        if (i.konu !== undefined && i.konu !== a.konu) {
          a.konu = i.konu;
          olay("oda_konusu", null, i.konu || null);
        }
        if (yerel !== undefined) {
          a.adres = yerel ? `#${yerel}:${veri.sunucu}` : null;
          if (o) o.takmaAd = a.adres;
          if (!a.adres) a.dizinde = false;
        }
        if (i.katilim && i.katilim !== a.katilim) {
          a.katilim = i.katilim;
          a.katilimAlani = i.katilim === "alan" ? (i.katilimAlani ?? a.katilimAlani) : null;
          if (i.katilim === "davet" || i.katilim === "alan") a.dizinde = false;
          olay("katilma_kurali", null, i.katilim);
        }
        if (i.gecmis && i.gecmis !== a.gecmis) {
          a.gecmis = i.gecmis;
          olay("gecmis_kurali", null, i.gecmis);
        }
        if (i.sifrele) {
          a.sifreli = true;
          a.sifrelemeAcabilir = false;
          if (o) o.sifreli = true;
          olay("sifreleme");
        }
        // ?dizin=kapali: a server whose directory is closed, as matrix.org's is · dizini kapalı sunucu, matrix.org'unki gibi
        const kapali = !!i.dizinde && !a.dizinde && adres.get("dizin") === "kapali";
        if (kapali) delete i.dizinde;
        for (const k of ["istekDe", "dizinde", "duyuru", "aramalar", "uyeDavet"] as const) if (i[k] !== undefined) a[k] = i[k];
        yayin.odalar();
        yayin.zaman(odaId);
        if (kapali) throw hata("dizin_kapali", veri.sunucu);
        return null;
      });
    }

    // ---- Spaces · Alanlar ----
    case "alan_yetkim": {
      const benimki = (veri.yetkiler[String(arg.alanId ?? "")]?.guc ?? 0) >= 100;
      return { cocukYonetebilir: benimki, ayarDegistirebilir: benimki, davetEdebilir: true };
    }
    case "eklenebilir_odalar": {
      const alanId = String(arg.alanId ?? "");
      const icinde = new Set((veri.alanIcerikleri[alanId]?.cocuklar ?? []).map((c) => c.id));
      return veri.odalar
        .filter((o) => !o.dm && !o.davet && o.id !== alanId && !icinde.has(o.id))
        .map((o): EklenebilirOda => {
          const yetkili = (veri.yetkiler[o.id]?.guc ?? 0) >= 50;
          return {
            id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, uyeSayisi: veri.bilgiler[o.id]?.uyeSayisi ?? 1, sifreli: o.sifreli, alan: o.alan,
            yetkili, kapali: yetkili && ["davet", "istek"].includes(veri.ayarlar[o.id]?.katilim ?? ""),
          };
        });
    }
    case "alana_oda_ekle": {
      const alanId = String(arg.alanId ?? "");
      const idler = (arg.odaIdler as string[] | undefined) ?? [];
      return bekle(400).then(() => {
        for (const id of idler) {
          const o = veri.odalar.find((x) => x.id === id);
          if (!o) continue;
          if (arg.uyelereAc && veri.ayarlar[id]) Object.assign(veri.ayarlar[id], { katilim: "alan", katilimAlani: alanId });
          alanaKoy(veri, alanId, alanOgesi(o, { uyeSayisi: veri.bilgiler[id]?.uyeSayisi ?? 1 }));
        }
        yayin.odalar();
        return idler.length;
      });
    }
    case "alandan_cikar": {
      const i = veri.alanIcerikleri[String(arg.alanId ?? "")];
      if (i) i.cocuklar = i.cocuklar.filter((c) => c.id !== odaId);
      return null;
    }
    case "alan_one_cikar": {
      const i = veri.alanIcerikleri[String(arg.alanId ?? "")];
      if (i) i.cocuklar = i.cocuklar.map((c) => (c.id === odaId ? { ...c, onerilen: !!arg.onerilen } : c));
      return null;
    }

    // ---- Members · Üyeler ----
    case "uye_davet_et": {
      if (kisi.includes("yasakli")) throw hata("yetki");
      const k = adi(veri, kisi);
      veri.uyeler[odaId] = [...uyeler().filter((u) => u.kullaniciId !== kisi), { kullaniciId: kisi, ad: k.ad, avatarMxc: k.avatarMxc, guc: 0, uyelik: "invite" }];
      olay("davet_edildi", k);
      yayin.zaman(odaId);
      // They come in by themselves a little later, unless taken back · Geri çekilmezse az sonra kendiliğinden gelir
      setTimeout(() => {
        const u = uyeler().find((x) => x.kullaniciId === kisi && x.uyelik === "invite");
        if (!u) return;
        veri.uyeler[odaId] = uyeler().map((x) => (x === u ? { ...u, uyelik: "join" } : x));
        const b = veri.bilgiler[odaId];
        if (b) b.uyeSayisi++;
        olay("katildi", k, null, k);
        yayin.zaman(odaId);
      }, 4000);
      return bekle(300).then(() => null);
    }
    case "uye_cikar":
    case "uye_yasakla": {
      const u = uyeler().find((x) => x.kullaniciId === kisi);
      const k = u ? kisiOlarak(u) : adi(veri, kisi);
      const yasak = komut === "uye_yasakla";
      veri.uyeler[odaId] = uyeler().filter((x) => x.kullaniciId !== kisi);
      if (yasak) veri.uyeler[odaId].push({ kullaniciId: kisi, ad: k.ad, avatarMxc: k.avatarMxc, guc: 0, uyelik: "ban" });
      const b = veri.bilgiler[odaId];
      if (b && u?.uyelik === "join") b.uyeSayisi--;
      sayiyiYaz();
      olay(yasak ? "yasaklandi" : u?.uyelik === "invite" ? "davet_geri_alindi" : "cikarildi", k);
      yayin.zaman(odaId);
      return null;
    }
    case "mesajlarini_sil":
      return bekle(2500).then(() => 3);
    case "yasak_kaldir":
      veri.uyeler[odaId] = uyeler().filter((x) => x.kullaniciId !== kisi);
      olay("yasagi_kalkti", adi(veri, kisi));
      yayin.zaman(odaId);
      return null;
    case "guc_ayarla":
      veri.uyeler[odaId] = uyeler().map((x) => (x.kullaniciId === kisi ? { ...x, guc: Number(arg.guc) || 0 } : x));
      return null;
    case "kullanici_profili": {
      const dm = Object.values(veri.bilgiler).find((b) => b.karsiKullanici === kisi);
      const davet = veri.odalar.find((o) => o.davet && o.dmKisi === kisi);
      return { kullaniciId: kisi, ad: veri.kisiler.find((k) => k.kullaniciId === kisi)?.ad ?? null, avatarMxc: null, dmOda: dm?.id ?? null, davetOda: davet?.id ?? null, engellendi: false } satisfies KisiProfili;
    }
    case "ortak_odalar":
      return Object.entries(veri.uyeler)
        .filter(([id, l]) => l.some((u) => u.kullaniciId === kisi && u.uyelik === "join") && veri.odalar.some((o) => o.id === id && !o.dm && !o.alan && !o.davet))
        .map(([id]) => id);
    case "dm_ac": {
      const dm = Object.values(veri.bilgiler).find((b) => b.karsiKullanici === kisi);
      if (dm) return dm.id;
      const davet = veri.odalar.find((o) => o.davet && o.dmKisi === kisi);
      const k = adi(veri, kisi);
      const id = davet?.id ?? `!dm-${++sira}:${veri.sunucu}`;
      return bekle(500).then(() => {
        const uye = (x: KisiBilgisi, uyelik: Uye["uyelik"]): Uye => ({ kullaniciId: x.id, ad: x.ad, avatarMxc: x.avatarMxc, guc: 100, uyelik });
        odaEkle(veri, { id, ad: k.ad, sifreli: true, dm: true, dmKisi: kisi }, [uye(ben, "join"), uye(k, davet ? "join" : "invite")], davet ? 2 : 1);
        delete davetEden[id];
        yayin.odalar();
        yayin.istekler();
        return id;
      });
    }

    // ---- Invitations and requests · Davetler ve istekler ----
    case "istekleri_al":
      return {
        gelen: veri.odalar.filter((o) => o.davet).map((o) => ({ oda: istekOdasi(veri, o), davetEden: davetEden[o.id] ?? null })),
        giden: [...giden.values()],
        odalar: Object.entries(kapida)
          .filter(([, k]) => k.length > 0)
          .flatMap(([id, kisiler]) => veri.odalar.filter((o) => o.id === id).map((o) => ({ oda: istekOdasi(veri, o), kisiler: [...kisiler] }))),
      } satisfies Istekler;
    case "davet_kabul":
      return bekle(900).then(() => {
        const o = odam();
        if (!o?.davet) throw hata("davet_bitti");
        const eden = davetEden[odaId];
        const uye = (x: KisiBilgisi, guc: number): Uye => ({ kullaniciId: x.id, ad: x.ad, avatarMxc: x.avatarMxc, guc, uyelik: "join" });
        odaEkle(veri, { ...o, davet: false }, [...(eden ? [uye(eden, 100)] : []), uye(ben, o.dm ? 100 : 0)], o.dm ? 2 : 8);
        if (o.alan) {
          const oge = alanOgesi(o, { uyeSayisi: 8 });
          veri.alanlar.push(oge);
          veri.alanIcerikleri[odaId] = { alan: oge, cocuklar: [] };
        } else satirEkle(veri, odaId, olaySatiri(yeniKimlik(), Date.now() - 600_000, eden ?? ben, "davet_edildi", ben), olaySatiri(yeniKimlik(), Date.now(), ben, "katildi", ben, null, true));
        delete davetEden[odaId];
        yayin.odalar();
        yayin.istekler();
        return null;
      });
    case "davet_reddet":
      veri.odalar = veri.odalar.filter((o) => o.id !== odaId || !o.davet);
      delete davetEden[odaId];
      giden.delete(odaId);
      {
        const o = ekKesfetOdaBul(veri, odaId);
        if (o?.bekleyen === "istek") o.bekleyen = null;
      }
      yayin.odalar();
      yayin.istekler();
      return bekle(400).then(() => null);
    case "katilma_istegi": {
      const o = ekKesfetOdaBul(veri, String(arg.kimlik ?? ""));
      return bekle(500).then(() => {
        if (o) istekKoy(o);
        yayin.istekler();
        return null;
      });
    }
    case "katilma_yanitla": {
      const k = (kapida[odaId] ?? []).find((x) => x.id === kisi);
      kapida[odaId] = (kapida[odaId] ?? []).filter((x) => x.id !== kisi);
      if (k) {
        const b = veri.bilgiler[odaId];
        if (arg.kabul) {
          veri.uyeler[odaId] = [...uyeler().filter((x) => x.kullaniciId !== kisi), { kullaniciId: kisi, ad: k.ad, avatarMxc: null, guc: 0, uyelik: "join" }];
          if (b) b.uyeSayisi++;
          olay("davet_edildi", k);
          olay("katildi", k, null, k);
        } else olay("istek_reddedildi", k);
        yayin.zaman(odaId);
      }
      yayin.istekler();
      return bekle(400).then(() => null);
    }
    case "baglanti_onizle": {
      const kimlik = String(arg.kimlik ?? "");
      const bulunan = ekKesfetOdaBul(veri, kimlik);
      if (bulunan) return bekle(300).then(() => ({ ...bulunan }));
      const o = veri.odalar.find((x) => x.id === kimlik || x.takmaAd === kimlik);
      // An address nobody has, and an id the server says nothing about · Kimsenin olmayan adres ve sunucunun bir şey söylemediği kimlik
      if (!o) return bekle(300).then(() => { throw hata(kimlik.startsWith("#") ? "oda_bulunamadi" : "matrix"); });
      return bekle(300).then(
        (): BulunanOda => ({
          odaId: o.id, adres: o.takmaAd ?? null, ad: o.ad, konu: null, avatarMxc: null, uyeSayisi: veri.bilgiler[o.id]?.uyeSayisi ?? 1,
          katilim: "acik", bekleyen: o.davet ? "davet" : null, alan: !!o.alan, uye: !o.davet,
        }),
      );
    }
  }
  return undefined;
}
