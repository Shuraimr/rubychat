// Showcase mode ("vitrin") IPC mock: for local development and README screenshots only, never bundled into release builds.
// Vitrin kipi IPC taklidi: yalnızca geliştirme ve README görselleri içindir, yayına girmez.
import { oturum } from "../lib/durum/oturum.svelte";
import { saat } from "../lib/durum/saat.svelte";
import { tercihler } from "../lib/durum/tercihler.svelte";
import type { InvokeArgs } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import type {
  DogrulamaDurumu,
  GaleriOgesi,
  GaleriSayfasi,
  MesajAramaSonucu,
  MesajGonderIstegi,
  MesajParcasi,
  OdaBildirimModAdi,
  KisiBilgisi,
  OdaBildirimModu,
  OnizlemeMesaji,
  SabitMesaj,
  SifrelemeDurumu,
  ZamanGuncelleme,
  ZamanOgesi,
} from "../lib/api/tipler";
import type { YerelDurum } from "../lib/arama-ec/tipler";
import { SIRADAN_ODA, vitrinVerisiOlustur } from "./veri";
import { ekMesajOlayBilgisi, ekMesajVeriHazirla } from "./ek-mesaj";
import { dosyaOrnekleri, ornekBaytlar } from "./dosya-ornek";
import { ekMedyaVeriHazirla } from "./ek-medya";
import { gecmisDilimi, gecmisKomut, gecmisKonsolu, gecmisKur, engelliler, odaAcik } from "./ek-gecmis";
import { ekGizlilikKomut } from "./ek-gizlilik";
import { ekKesfetOdaBul, ekKesfetSorgula, ekKesfetVeriHazirla } from "./ek-kesfet";
import { ekOda2VeriHazirla, ekOda2YazanlariYayinla } from "./ek-oda2";
import { ekListeCanliBaslat, ekListeOdaSirala, ekListeVeriHazirla } from "./ek-liste";
import { vitrinAyarlarHataDenetle } from "./ek-ayarlar";
import { odaKomut, odaSistemiKur } from "./ek-odalar";
import { bildirimYolla, vitrinGuncelleme, vitrinKurulum } from "./ek-bildirim";

/** `&surum=0.2.0-beta.1` shows the app as that version. · `&surum=0.2.0-beta.1` uygulamayı o sürümmüş gibi gösterir. */
// ?vitrin&saat=12 shows the scenery of that hour · ?vitrin&saat=12 o saatin manzarasını gösterir
const SAAT = new URLSearchParams(location.search).get("saat");
if (SAAT !== null) saat.deneme = Number(SAAT) || 0;
const SURUM = new URLSearchParams(location.search).get("surum") ?? "3.4.0";

const SIFRELEME_HAZIR: SifrelemeDurumu = {
  caprazImza: "hazir",
  cihazDogrulandi: true,
  yedek: "acik",
  kurtarma: "hazir",
  parolaGerekli: false,
};

const DOGRULAMA_YOK: DogrulamaDurumu = {
  asama: "yok",
  digerCihaz: null,
  emojiler: [],
  neden: null,
};

const veri = vitrinVerisiOlustur();
// Extra sample data for the message-info screen. · Mesaj bilgisi ekranı için ek örnek veri.
ekMesajVeriHazirla(veri);
ekOda2VeriHazirla(veri);
ekKesfetVeriHazirla(veri);
ekListeVeriHazirla(veri);
odaSistemiKur(veri);
ekListeOdaSirala(veri);

/** Ensure a showcase room exposes at least two pinned messages backed by timeline events when possible. */
/** Vitrin odasının mümkün olduğunda zaman çizelgesi olaylarına dayanan en az iki sabit mesaj döndürmesini sağlar. */
function vitrinSabitleriniDoldur(odaId: string): SabitMesaj[] {
  const liste = (veri.sabitler[odaId] ??= []);
  if (liste.length >= 2) return liste;
  const mevcut = new Set(liste.map((s) => s.olayId));
  for (const o of veri.zamanlar[odaId] ?? []) {
    if (liste.length >= 2) break;
    if (!o.olayId || !o.metin || mevcut.has(o.olayId)) continue;
    mevcut.add(o.olayId);
    liste.push({ olayId: o.olayId, gonderenAd: o.gonderenAd, metin: o.metin });
    o.sabit = true;
  }
  // Fallback samples if a room has fewer than two text events in showcase data.
  // Vitrin verisinde odanın ikiden az metin olayı varsa yedek örnekler ekle.
  while (liste.length < 2) {
    const n = liste.length + 1;
    liste.push({
      olayId: `$vitrin-sabit-${n}`,
      gonderenAd: veri.ben.gorunenAd ?? "Ece",
      metin: n === 1 ? "Haftalık toplantı bağlantısı burada sabitli." : "Sürüm kontrol listesi güncellendi.",
    });
  }
  return liste;
}

for (const odaId of Object.keys(veri.zamanlar)) {
  vitrinSabitleriniDoldur(odaId);
}

// Per-room notification mode kept in memory for showcase: "Kitap kulübü" starts on mentions, others default to all.
// Vitrin için bellekte tutulan oda başına bildirim modu: "Kitap kulübü" başta bahsetme, diğerleri varsayılan tümü.
const bildirimModlari: Record<string, OdaBildirimModu> = {};
for (const o of veri.odalar) {
  const ad = o.ad.toLowerCase();
  if (ad === "kitap kulübü" || ad === "book club") {
    bildirimModlari[o.id] = { mod: "bahsetme", varsayilan: false, sessizBitis: null };
  }
}

// ?medya: sample pictures of awkward shapes in the first room (tall phone shot without a size, 21:9, 16:10 with a wrong size,
// a tiny icon, an SVG drawing sent as a plain file), to check the bubble and the viewer.
// ?medya: ilk odaya zor biçimli örnek resimler (boyutsuz uzun telefon çekimi, 21:9, yanlış boyutlu 16:10, minik simge, düz dosya
// olarak gönderilmiş SVG çizim); balonu ve görüntüleyiciyi denemek için.
if (new URLSearchParams(location.search).has("medya")) {
  const [odaId] = Object.keys(veri.zamanlar);
  const liste = veri.zamanlar[odaId];
  const ornek = liste[liste.length - 1];
  const resimler: [string, string, number | null, number | null][] = [
    ["uzun.png", "image/png", null, null],
    ["genis.png", "image/png", 2560, 1080],
    ["onaltion.png", "image/png", 1000, 1000],
    ["kucuk.png", "image/png", 64, 64],
    ["cizim.svg", "image/svg+xml", null, null],
  ];
  resimler.forEach(([ad, mime, g, y], i) =>
    liste.push({
      ...ornek,
      id: `$medya-${i}`,
      olayId: `$medya-${i}`,
      tur: "resim",
      metin: "",
      html: null,
      zaman: ornek.zaman + (i + 1) * 60000,
      tepkiler: [],
      yanit: null,
      medya: { tur: "resim", kaynakId: ad, kucukId: null, genislik: g, yukseklik: y, sureMs: null, boyut: 12000, dosyaAdi: ad, mime, ilerleme: null },
    }),
  );
  // An 8 s test pattern with sound, to try the built-in video player. · Yerleşik video oynatıcıyı denemek için 8 sn sesli deneme deseni.
  liste.push({
    ...ornek,
    id: "$medya-video",
    olayId: "$medya-video",
    tur: "video",
    metin: "",
    html: null,
    zaman: ornek.zaman + (resimler.length + 1) * 60000,
    tepkiler: [],
    yanit: null,
    medya: { tur: "video", kaynakId: "ornek.webm", kucukId: null, genislik: 640, yukseklik: 360, sureMs: 8000, boyut: 261_424, dosyaAdi: "ornek.webm", mime: "video/webm", ilerleme: null },
  });
  liste.push(...dosyaOrnekleri(ornek));
}
ekMedyaVeriHazirla(veri);
// Last: the older messages go in front of everything above. · En son: eski mesajlar yukarıdakilerin hepsinin önüne girer.
gecmisKur(veri);
gecmisKonsolu(veri, (odaId) => zamanYayinla(odaId));
let yerelSira = 1;

type VitrinAramaKipi = "izgara" | "izleme" | "paylasim" | "koptu";

// Optional showcase call preview (?vitrin&arama=izgara|izleme|paylasim|koptu) to verify call layouts without a backend.
// Arka uç olmadan arama düzenlerini doğrulamak için isteğe bağlı vitrin arama önizlemesi.
const vitrinAramaKipi: VitrinAramaKipi | null = (() => {
  if (typeof location === "undefined") return null;
  const v = new URLSearchParams(location.search).get("arama");
  return v === "izgara" || v === "izleme" || v === "paylasim" || v === "koptu" ? v : null;
})();

let sonYerelDurum: YerelDurum | null = null;

/** Build one static 64x36 I420 dark frame so YerelVideo renders cleanly without spinning in showcase mode. */
/** YerelVideo'nun vitrinde boş döngüye girmeden temiz çizmesi için tek bir sabit 64x36 I420 koyu kare üretir. */
function vitrinKareUret(): ArrayBuffer {
  const g = 64;
  const h = 36;
  const cg = g >> 1;
  const ch = h >> 1;
  const buf = new ArrayBuffer(12 + g * h + 2 * cg * ch);
  const dv = new DataView(buf);
  dv.setUint32(0, 1, true);
  dv.setUint32(4, g, true);
  dv.setUint32(8, h, true);
  const y = new Uint8Array(buf, 12, g * h);
  y.fill(38);
  // Subtle top bar so the shared screen looks like an application window. · Paylaşılan ekran bir uygulama penceresi gibi görünsün diye hafif üst çubuk.
  y.fill(54, 0, g * 4);
  new Uint8Array(buf, 12 + g * h, cg * ch).fill(132);
  new Uint8Array(buf, 12 + g * h + cg * ch, cg * ch).fill(126);
  return buf;
}

function vitrinAramaDurumuOlustur(odaId: string, kip: VitrinAramaKipi): YerelDurum {
  const izleme = kip === "izleme";
  const paylasim = kip === "paylasim";
  return {
    odaId,
    asama: kip === "koptu" ? "koptu" : "acik",
    neden: null,
    mikrofonKapali: false,
    paylasim: paylasim ? "acik" : "yok",
    paylasilan: paylasim ? ["Helium"] : [],
    paylasimHatasi: false,
    onizleme: paylasim ? "ben|ekran-onizleme" : null,
    yayin: paylasim ? { durum: "yayinda", kbps: 1400, kareHizi: 30, genislik: 1920, yukseklik: 1080 } : null,
    katilimcilar: [
      {
        uye: "vitrin-ben",
        kullaniciId: veri.ben.kullaniciId,
        ad: "Sen",
        avatarMxc: null,
        ben: true,
        susturulmus: false,
        konusuyor: false,
        ekran: null,
        kamera: null,
        sesler: [{ anahtar: "ben|mik", tur: "mikrofon", ad: null, duzey: 1 }],
        sorun: null,
      },
      {
        uye: "vitrin-ece",
        kullaniciId: `@ece2:${veri.sunucu}`,
        ad: "Ece",
        avatarMxc: null,
        ben: false,
        susturulmus: false,
        konusuyor: true,
        ekran: izleme ? "vitrin|ekran" : null,
        kamera: null,
        sesler: [
          { anahtar: "ece|mik", tur: "mikrofon", ad: null, duzey: 1 },
          ...(izleme ? [{ anahtar: "ece|helium", tur: "uygulama" as const, ad: "Helium", duzey: 0.8 }] : []),
        ],
        sorun: null,
      },
      {
        uye: "vitrin-mert",
        kullaniciId: `@mert:${veri.sunucu}`,
        ad: "Mert",
        avatarMxc: null,
        ben: false,
        susturulmus: true,
        konusuyor: false,
        ekran: null,
        kamera: null,
        sesler: [{ anahtar: "mert|mik", tur: "mikrofon", ad: null, duzey: 1 }],
        sorun: null,
      },
      {
        uye: "vitrin-deniz",
        kullaniciId: `@deniz:${veri.sunucu}`,
        ad: "Deniz",
        avatarMxc: null,
        ben: false,
        susturulmus: false,
        konusuyor: false,
        ekran: null,
        kamera: null,
        sesler: [{ anahtar: "deniz|mik", tur: "mikrofon", ad: null, duzey: 1 }],
        sorun: "dogrulanmamis",
      },
    ],
  };
}

function yerelDurumYayinla(durum: YerelDurum) {
  sonYerelDurum = durum;
  queueMicrotask(() => {
    void emit("yerel-arama", durum);
  });
}

function argNesne(payload?: InvokeArgs): Record<string, unknown> {
  if (!payload || typeof payload !== "object" || Array.isArray(payload) || payload instanceof ArrayBuffer || payload instanceof Uint8Array) {
    return {};
  }
  return payload as Record<string, unknown>;
}

const YAZMA = new URLSearchParams(location.search).get("yazma");
let kayitSayfasi: ReturnType<typeof setTimeout> | undefined;
let kayitKalan: object[] = [];
/** An answer that takes its time, like a server's · Bir sunucununki gibi zaman alan cevap */
const gecikmeli = <T>(ms: number, deger: T): Promise<T> => new Promise((r) => setTimeout(() => r(deger), ms));
// Written through the module: the imports above have already read the storage. · Modül üzerinden yazılır: yukarıdaki içe aktarmalar depoyu çoktan okudu.
// `&gezdir=1`: signed in, and the raccoon shows the menus · oturum açık, rakun menüleri gösterir
if (new URLSearchParams(location.search).has("gezdir")) {
  tercihler.yaz("turGoruldu", true);
  tercihler.yaz("gezdir", true);
}
// `&oturum=yok`: nothing of the last try is remembered either, or the app would open with it first · önceki denemeden de iz kalmaz, yoksa uygulama önce onunla açılırdı
if (new URLSearchParams(location.search).get("oturum") === "yok") {
  oturum.ben = null;
  for (const a of ["rubychat.sonBen", "rubychat.profil", "rubychat.odaOnbellek"]) localStorage.removeItem(a);
}
// `&kurulum=1`: the first run again on every load · her yüklemede yeniden ilk açılış
if (new URLSearchParams(location.search).has("kurulum")) tercihler.yaz("turGoruldu", false);
function zamanYuk(odaId: string): ZamanGuncelleme {
  return {
    odaId,
    ...gecmisDilimi(veri, odaId),
    sabitler: (veri.sabitler[odaId] ?? []).map((s) => s.olayId),
    sabitleyebilir: true,
    // ?yazma=kapali | ?yazma=tasindi: a room where I may not write, or one that was replaced · yazamadığım ya da yeri değiştirilen oda
    yazabilir: YAZMA !== "kapali",
    davetEdebilir: veri.yetkiler[odaId]?.davetEdebilir ?? true,
    yeniOda: YAZMA === "tasindi" ? (veri.odalar.find((o) => !o.dm && o.id !== odaId)?.id ?? null) : null,
  };
}

function zamanYayinla(odaId: string) {
  queueMicrotask(() => {
    if (!odaAcik(odaId)) return;
    void emit("zaman-guncellendi", zamanYuk(odaId));
    const yazan = veri.yazanlar[odaId] ?? [];
    if (yazan.length > 0) void emit("yaziyor-guncellendi", { odaId, kisiler: yazan });
  });
}

/** Fresh objects like the real backend sends: the list keeps a row as it is when it gets the very same object again. */
/** Gerçek arka ucun yolladığı gibi yeni nesneler: aynı nesneyi yeniden alan liste satırı olduğu gibi bırakır. */
function odalariYayinla() {
  queueMicrotask(() => {
    void emit("odalar-guncellendi", veri.odalar.map((o) => ({ ...o })));
  });
}

function odaBul(odaId: string) {
  return veri.odalar.find((o) => o.id === odaId);
}

/** People blocked in this showcase run · Bu vitrin çalışmasında engellenen kişiler */
const engellenenler: KisiBilgisi[] = [{ id: `@ucuz-takipci:${veri.sunucu}`, ad: "Ucuz Takipçi", avatarMxc: null }];

function sessizYaz(odaId: string, sessiz: boolean) {
  const o = odaBul(odaId);
  if (!o || o.sessiz === sessiz) return;
  o.sessiz = sessiz;
  odalariYayinla();
}

/** Builds showcase data for Room Info › Media, files and links (`oda_galerisi`). */
/** Oda bilgisi › Medya, dosyalar ve bağlantılar (`oda_galerisi`) için vitrin verisini kurar. */
function vitrinGaleri(tur: string, sonraki: string | null): GaleriSayfasi {
  const simdi = new Date();
  // Anchor to the current calendar month and the previous month so two month headers always appear.
  // İki farklı ay başlığının her zaman görünmesi için geçerli takvim ayına ve önceki aya sabitle.
  const buAy = new Date(simdi.getFullYear(), simdi.getMonth(), Math.max(1, simdi.getDate()), 14, 0).getTime();
  const gecenAy = new Date(simdi.getFullYear(), simdi.getMonth() - 1, 18, 16, 30).getTime();
  const saat = 3_600_000;

  if (tur === "medya") {
    const resim = (
      sira: number,
      dosya: string,
      mime: string,
      g: number | null,
      y: number | null,
      zaman: number,
      gonderenAd: string,
    ): GaleriOgesi => ({
      olayId: `$vitrin-galeri-m-${sira}`,
      zaman,
      gonderenAd,
      medya: {
        tur: "resim",
        kaynakId: dosya,
        kucukId: dosya,
        genislik: g,
        yukseklik: y,
        sureMs: null,
        boyut: 185_000,
        dosyaAdi: dosya,
        mime,
        ilerleme: null,
      },
      baglanti: null,
      metin: null,
    });

    const video = (sira: number, ad: string, sureMs: number, zaman: number, gonderenAd: string): GaleriOgesi => ({
      olayId: `$vitrin-galeri-v-${sira}`,
      zaman,
      gonderenAd,
      medya: {
        tur: "video",
        kaynakId: "onaltion.png",
        kucukId: "onaltion.png",
        genislik: 1280,
        yukseklik: 720,
        sureMs,
        boyut: 4_820_000,
        dosyaAdi: ad,
        mime: "video/mp4",
        ilerleme: null,
      },
      baglanti: null,
      metin: null,
    });

    const tumu: GaleriOgesi[] = [
      resim(1, "uzun.png", "image/png", 900, 1950, buAy - 1 * saat, "Ece"),
      resim(2, "genis.png", "image/png", 2560, 1080, buAy - 2 * saat, "Mert"),
      video(3, "demo-akis.mp4", 42_000, buAy - 3 * saat, "Deniz"),
      resim(4, "onaltion.png", "image/png", 1600, 1000, buAy - 5 * saat, "Ece"),
      resim(5, "kucuk.png", "image/png", 64, 64, buAy - 7 * saat, "Ayşe"),
      resim(6, "cizim.svg", "image/svg+xml", null, null, buAy - 9 * saat, "Mert"),
      resim(7, "genis.png", "image/png", 2560, 1080, buAy - 11 * saat, "Deniz"),
      resim(8, "onaltion.png", "image/png", 1600, 1000, gecenAy - 1 * saat, "Ece"),
      resim(9, "uzun.png", "image/png", 900, 1950, gecenAy - 2 * saat, "Ayşe"),
      resim(10, "cizim.svg", "image/svg+xml", null, null, gecenAy - 4 * saat, "Mert"),
      resim(11, "kucuk.png", "image/png", 64, 64, gecenAy - 6 * saat, "Deniz"),
      video(12, "ekran-kaydi.mp4", 125_000, gecenAy - 8 * saat, "Ece"),
      resim(13, "genis.png", "image/png", 2560, 1080, gecenAy - 10 * saat, "Mert"),
    ];

    if (!sonraki) return { ogeler: tumu.slice(0, 9), sonraki: "2" };
    if (sonraki === "2") return { ogeler: tumu.slice(9), sonraki: null };
    return { ogeler: [], sonraki: null };
  }

  if (tur === "dosya") {
    return {
      ogeler: [
        {
          olayId: "$vitrin-galeri-d-1",
          zaman: buAy - 2 * saat,
          gonderenAd: "Ece",
          medya: {
            tur: "dosya",
            kaynakId: "surum-notlari.pdf",
            kucukId: null,
            genislik: null,
            yukseklik: null,
            sureMs: null,
            boyut: 1_450_000,
            dosyaAdi: "surum-notlari.pdf",
            mime: "application/pdf",
            ilerleme: null,
          },
          baglanti: null,
          metin: null,
        },
        {
          olayId: "$vitrin-galeri-d-2",
          zaman: buAy - 8 * saat,
          gonderenAd: "Mert",
          medya: {
            tur: "dosya",
            kaynakId: "tasarim-varliklari.zip",
            kucukId: null,
            genislik: null,
            yukseklik: null,
            sureMs: null,
            boyut: 8_920_000,
            dosyaAdi: "tasarim-varliklari.zip",
            mime: "application/zip",
            ilerleme: null,
          },
          baglanti: null,
          metin: null,
        },
        {
          olayId: "$vitrin-galeri-d-3",
          zaman: gecenAy - 3 * saat,
          gonderenAd: "Deniz",
          medya: {
            tur: "dosya",
            kaynakId: "toplanti-kaydi.mp3",
            kucukId: null,
            genislik: null,
            yukseklik: null,
            sureMs: 185_000,
            boyut: 3_120_000,
            dosyaAdi: "toplanti-kaydi.mp3",
            mime: "audio/mpeg",
            ilerleme: null,
          },
          baglanti: null,
          metin: null,
        },
      ],
      sonraki: null,
    };
  }

  return {
    ogeler: [
      {
        olayId: "$vitrin-galeri-b-1",
        zaman: buAy - 4 * saat,
        gonderenAd: "Ece",
        medya: null,
        baglanti: "https://github.com/rubyyard/rubychat",
        metin: "Yeni sürüm notları ve kaynak kodu burada: https://github.com/rubyyard/rubychat",
      },
      {
        olayId: "$vitrin-galeri-b-2",
        zaman: gecenAy - 5 * saat,
        gonderenAd: "Mert",
        medya: null,
        baglanti: "https://matrix.org/docs/chat_basics/matrix-for-im/",
        metin: "Matrix protokolü özeti için https://matrix.org/docs/chat_basics/matrix-for-im/",
      },
    ],
    sonraki: null,
  };
}

function metinAra(sorgu: string, odaId: string | null, sinir: number): MesajAramaSonucu[] {
  const aranan = sorgu.trim().toLowerCase();
  if (!aranan) return [];
  const sonuclar: MesajAramaSonucu[] = [];
  const odalar = odaId ? [odaId] : Object.keys(veri.zamanlar);
  for (const id of odalar) {
    for (const o of veri.zamanlar[id] ?? []) {
      if (!o.metin || !o.olayId) continue;
      const i = o.metin.toLowerCase().indexOf(aranan);
      if (i < 0) continue;
      const parcalar: MesajParcasi[] = [];
      if (i > 0) parcalar.push({ metin: o.metin.slice(0, i), vurgu: false });
      parcalar.push({ metin: o.metin.slice(i, i + aranan.length), vurgu: true });
      if (i + aranan.length < o.metin.length) parcalar.push({ metin: o.metin.slice(i + aranan.length), vurgu: false });
      sonuclar.push({
        olayId: o.olayId,
        odaId: id,
        gonderen: o.gonderen,
        gonderenAd: o.gonderenAd,
        zaman: o.zaman,
        parcalar,
      });
      if (sonuclar.length >= sinir) return sonuclar;
    }
  }
  return sonuclar;
}

let ayarDosyasi: { icerik: string | null; temalar: { ad: string; icerik: string }[] } = { icerik: null, temalar: [] };
Object.assign(window, {
  ayarDosyasiYaz: (icerik: string | null, tema?: string) => {
    ayarDosyasi = { icerik, temalar: tema === undefined ? ayarDosyasi.temalar : [{ ad: "deneme", icerik: tema }] };
    void emit("ayar-dosyasi-degisti");
  },
});

function isleyici(komut: string, payload?: InvokeArgs): unknown {
  const arg = argNesne(payload);
  const giz = ekGizlilikKomut(komut, arg);
  if (giz.yakalandi) return giz.sonuc;
  // Form error paths (e.g. a room name containing "hata" fails) so error states can be tried here. · Form hata yolları (ör. adında "hata" geçen oda başarısız olur); hata hâlleri burada denenebilsin.
  const ayarHata = vitrinAyarlarHataDenetle(komut, arg);
  if (ayarHata) throw ayarHata;
  const gecmis = gecmisKomut(veri, komut, arg, zamanYayinla);
  if (gecmis !== undefined) return gecmis;
  const oda = odaKomut(veri, komut, arg, { odalar: odalariYayinla, zaman: zamanYayinla, istekler: () => queueMicrotask(() => void emit("istekler-degisti")) });
  if (komut === "kullanici_profili") return { ...(oda as object), engellendi: engellenenler.some((k) => k.id === arg.kullaniciId) };
  if (oda !== undefined) return oda;

  switch (komut) {
    case "olay_bilgisi":
      return ekMesajOlayBilgisi(veri, String(arg.odaId ?? ""), String(arg.olayId ?? ""));
    // ---- Session & account · Oturum ve hesap ----
    case "oturumu_geri_yukle":
      // `&oturum=hata`: the screen for a saved session that cannot be opened · kayıtlı oturumun açılamadığı ekran
      if (new URLSearchParams(location.search).get("oturum") === "hata") throw { tur: "depolama", mesaj: "vitrin" };
      // `&oturum=yok`: signed out · oturum kapalı
      if (new URLSearchParams(location.search).get("oturum") === "yok") return null;
      return veri.ben;
    case "giris":
    case "cihaz_girisi_bekle":
      // `&giris=var`: the account signed in to is on this device already · girilen hesap bu cihazda zaten var
      if (new URLSearchParams(location.search).get("giris") === "var") throw { tur: "hesap_var", mesaj: "vitrin-ece" };
      return veri.ben;
    case "ben":
      return veri.ben;
    // The settings file: kept in memory; `ayarDosyasiYaz("[appearance]…")` in the console stands for saving it in an editor
    // Ayar dosyası: bellekte durur; konsolda `ayarDosyasiYaz("[appearance]…")`, onu düzenleyicide kaydetmenin yerine geçer
    case "ayar_dosyasi_oku":
      return { yol: "/home/ece/.config/rubychat/config.toml", okunamadi: ayarDosyasi.icerik === "okunamaz", ...ayarDosyasi };
    case "ayar_dosyasi_olustur":
      ayarDosyasi = { icerik: String(arg.icerik), temalar: [{ ad: "everforest", icerik: String(arg.tema) }] };
      return null;
    case "klasorde_goster":
      return null;
    case "hesaplari_al":
      return {
        aktif: "vitrin-ece",
        liste: [
          {
            id: "vitrin-ece",
            kullaniciId: veri.ben.kullaniciId,
            sunucu: veri.ben.sunucu,
            ad: veri.ben.gorunenAd,
            avatarMxc: null,
          },
        ],
      };
    case "hesap_degistir":
    case "cikis":
    case "profil_ad_ayarla":
    case "profil_avatar_kaldir":
    case "cihaz_yeniden_adlandir":
    case "cihaz_cikis":
    case "yedek_ayarla":
    case "sifre_degistir":
    case "eposta_sil":
    case "cihaz_girisi_iptal":
      return null;
    // ---- Creating an account · Hesap açma ----
    // The server's name picks the case: matrix.org has a page, kapali.* takes nobody, davet.* wants a code, the rest have a form.
    // Durumu sunucunun adı seçer: matrix.org'un sayfası var, kapali.* üye almaz, davet.* kod ister, ötekilerin formu var.
    case "kayit_yolu": {
      const s = String(arg.sunucu);
      return gecikmeli(500, s === "matrix.org" ? { tur: "sayfa", eposta: "gerekli", davetKodu: false } : { tur: s.startsWith("kapali") ? "kapali" : "form", eposta: "istege_bagli", davetKodu: s.startsWith("davet") });
    }
    case "kayit_adi_dolu":
      return gecikmeli(400, arg.ad === "rakun");
    case "kayit_sayfasi_baslat":
      return "https://account.matrix.org/register";
    case "kayit_penceresi_ac":
      // The demo has no second window: the page "comes back" by itself. · Vitrinin ikinci penceresi yok: sayfa kendiliğinden "döner".
      kayitSayfasi = setTimeout(() => void emit("kayit-dondu", "com.github.shuraimr.rubychat:/giris?code=vitrin"), 5000);
      return null;
    case "kayit_penceresi_kapat":
      clearTimeout(kayitSayfasi);
      return null;
    case "kayit_sayfasi_bitir":
      return gecikmeli(900, veri.ben);
    case "kayit_formu_baslat": {
      const i = (arg.istek ?? {}) as { kullanici?: string; eposta?: string | null };
      if (i.kullanici === "rakun") throw { tur: "diger", mesaj: "kayit:ad_alinmis" };
      kayitKalan = [{ tur: "bitti", kullanici: i.kullanici ?? "ece" }];
      if (i.eposta) kayitKalan.unshift({ tur: "eposta" });
      return gecikmeli(700, { tur: "sartlar", belgeler: [{ ad: "Privacy Policy", adres: "https://example.org/privacy" }] });
    }
    case "kayit_formu_devam":
      return gecikmeli(700, kayitKalan.shift());
    case "kayit_iptal":
      return null;
    case "profil_avatar_ayarla":
    case "kurtarma_sifirla":
    case "cikartma_paketine_ekle":
      return "";
    case "oturumlar_listele":
      return veri.cihazlar;
    case "hesap_bilgisi":
      return veri.hesapBilgisi;
    case "epostalar_listele":
      return [{ adres: `ece@${veri.sunucu}`, dogrulandi: true }];
    case "cihaz_girisi_baslat":
      return { kod: "VITR-2026", adres: `https://${veri.sunucu}`, kodYazilir: false, saniye: 300 };

    // ---- Room list & sync · Oda listesi ve eşitleme ----
    case "odalari_al":
      ekOda2YazanlariYayinla(veri);
      return veri.odalar.map((o) => ({ ...o }));
    case "esitleme_durumu":
      return veri.esitleme;
    case "oda_sabitle": {
      const o = odaBul(String(arg.odaId ?? ""));
      if (o) {
        o.sabit = Boolean(arg.sabit);
        odalariYayinla();
      }
      return null;
    }
    case "okundu_isaretle": {
      const o = odaBul(String(arg.odaId ?? ""));
      if (o && (o.okunmamis > 0 || o.bahsedilme > 0)) {
        o.okunmamis = 0;
        o.bahsedilme = 0;
        o.isaretli = false;
        odalariYayinla();
      }
      return null;
    }
    case "okunmadi_isaretle": {
      const o = odaBul(String(arg.odaId ?? ""));
      if (o && o.okunmamis === 0) {
        o.okunmamis = 1;
        o.isaretli = true;
        odalariYayinla();
      }
      return null;
    }
    case "kullanici_engelle": {
      const kisi = String(arg.kullaniciId ?? "");
      const i = engellenenler.findIndex((k) => k.id === kisi);
      if (arg.engelle && i < 0) engellenenler.push({ id: kisi, ad: kisi.replace(/^@/, "").split(":")[0], avatarMxc: null });
      if (!arg.engelle && i >= 0) engellenenler.splice(i, 1);
      if (arg.engelle) engelliler.add(kisi);
      else engelliler.delete(kisi);
      for (const o of veri.odalar) zamanYayinla(o.id);
      return null;
    }
    case "taslaklari_al": {
      const dm = veri.odalar.find((o) => o.dm && o.okunmamis === 0);
      return dm ? { [dm.id]: { metin: veri.sunucu === "example.org" ? "I will call you tomorrow, right now I" : "Yarın ararım seni, şu an", bahisler: [] } } : {};
    }
    case "taslak_yaz":
      return null;
    case "yeni_odaya_gec":
      return veri.odalar.find((o) => !o.dm && o.id !== arg.odaId)?.id ?? null;
    case "engellenenler":
      return engellenenler.map((k) => ({ ...k }));
    case "mesaj_sikayet":
      return null;
    case "odalari_hazirla":
      return null;

    // ---- Timeline · Zaman akışı ----
    case "odayi_ac": {
      const odaId = String(arg.odaId ?? "");
      const bilgi = veri.bilgiler[odaId] ?? {
        id: odaId,
        ad: odaBul(odaId)?.ad ?? odaId,
        avatarHarf: (odaBul(odaId)?.ad ?? "#").charAt(0).toUpperCase(),
        sifreli: false,
        uyeSayisi: 2,
        avatarMxc: null,
        dm: false,
        karsiKullanici: null,
      };
      return { ...bilgi };
    }
    case "yaziyor_bildir":
    case "mesaj_yeniden_dene":
    case "anket_olustur":
    case "anket_oy_ver":
    case "anket_bitir":
    case "mesaj_ilet":
    case "cikartma_gonder":
      return null;
    case "oda_onizleme": {
      const odaId = String(arg.odaId ?? "");
      const adet = typeof arg.adet === "number" ? arg.adet : 20;
      const ogeler = veri.zamanlar[odaId];
      if (!ogeler) return (veri.kesifOnizlemeler[odaId] ?? []).slice(-adet);
      const sonuc: OnizlemeMesaji[] = ogeler
        .filter((o) => o.olayId && o.metin)
        .slice(-adet)
        .map((o) => ({
          olayId: o.olayId!,
          gonderen: o.gonderen,
          gonderenAd: o.gonderenAd,
          kendi: o.kendi,
          zaman: o.zaman,
          metin: o.metin!,
          tur: "metin",
        }));
      return sonuc;
    }
    case "mesaj_gonder": {
      const istek = arg.istek as MesajGonderIstegi | undefined;
      if (!istek?.odaId) return null;
      const yeniId = `$vitrin-${++yerelSira}`;
      const simdi = Date.now();
      const liste = (veri.zamanlar[istek.odaId] ??= []);
      const yanitHedef = istek.yanitOlayId ? liste.find((o) => o.olayId === istek.yanitOlayId) : null;
      const yeni: ZamanOgesi = {
        id: yeniId,
        gonderen: veri.ben.kullaniciId,
        gonderenAd: veri.ben.gorunenAd ?? "Ece",
        kendi: true,
        zaman: simdi,
        tur: "metin",
        metin: istek.metin,
        durum: "gonderildi",
        gonderenAvatarMxc: null,
        arama: null,
        medya: null,
        olayId: yeniId,
        html: istek.html,
        duzenlendi: false,
        tepkiler: [],
        yanit: yanitHedef
          ? {
              olayId: yanitHedef.olayId!,
              gonderen: yanitHedef.gonderen,
              gonderenAd: yanitHedef.gonderenAd,
              metin: yanitHedef.metin,
              yukleniyor: false,
            }
          : null,
        okuyanlar: [],
        anket: null,
        silinebilir: true,
        sabit: false,
        duzenlenebilir: true,
        odaOlayi: null,
      };
      liste.push(yeni);
      const o = odaBul(istek.odaId);
      if (o) {
        o.sonMesaj = istek.metin;
        o.sonBenden = true;
        o.sonGonderen = null;
        o.sonZaman = simdi;
        odalariYayinla();
      }
      zamanYayinla(istek.odaId);
      return null;
    }
    case "tepki_degistir": {
      const odaId = String(arg.odaId ?? "");
      const olayId = String(arg.olayId ?? "");
      const anahtar = String(arg.anahtar ?? "");
      const oge = (veri.zamanlar[odaId] ?? []).find((x) => x.olayId === olayId);
      if (!oge || !anahtar) return false;
      const mevcut = oge.tepkiler.find((t) => t.anahtar === anahtar);
      let eklendi = false;
      if (mevcut?.benim) {
        mevcut.benim = false;
        mevcut.sayi = Math.max(0, mevcut.sayi - 1);
        mevcut.kisiler = mevcut.kisiler.filter((k) => k.id !== veri.ben.kullaniciId);
        oge.tepkiler = oge.tepkiler.filter((t) => t.sayi > 0);
      } else if (mevcut) {
        mevcut.benim = true;
        mevcut.sayi += 1;
        mevcut.kisiler = [...mevcut.kisiler, { id: veri.ben.kullaniciId, ad: veri.ben.gorunenAd ?? "Ece", avatarMxc: null }];
        eklendi = true;
      } else {
        oge.tepkiler = [
          ...oge.tepkiler,
          {
            anahtar,
            sayi: 1,
            benim: true,
            kisiler: [{ id: veri.ben.kullaniciId, ad: veri.ben.gorunenAd ?? "Ece", avatarMxc: null }],
          },
        ];
        eklendi = true;
      }
      zamanYayinla(odaId);
      return eklendi;
    }
    case "mesaj_sil": {
      const odaId = String(arg.odaId ?? "");
      const olayId = String(arg.olayId ?? "");
      const oge = (veri.zamanlar[odaId] ?? []).find((x) => x.olayId === olayId);
      if (oge) {
        oge.tur = "silindi";
        oge.metin = null;
        oge.html = null;
        oge.silinebilir = false;
        oge.duzenlenebilir = false;
        zamanYayinla(odaId);
      }
      return null;
    }
    case "mesaj_duzenle": {
      const odaId = String(arg.odaId ?? "");
      const olayId = String(arg.olayId ?? "");
      const oge = (veri.zamanlar[odaId] ?? []).find((x) => x.olayId === olayId);
      if (oge) {
        oge.metin = String(arg.metin ?? "");
        oge.html = typeof arg.html === "string" ? arg.html : null;
        oge.duzenlendi = true;
        zamanYayinla(odaId);
      }
      return null;
    }
    case "mesaj_sabitle": {
      const odaId = String(arg.odaId ?? "");
      const olayId = String(arg.olayId ?? "");
      const sabitle = Boolean(arg.sabitle);
      const liste = (veri.sabitler[odaId] ??= []);
      const oge = (veri.zamanlar[odaId] ?? []).find((x) => x.olayId === olayId);
      if (sabitle && !liste.some((s) => s.olayId === olayId)) {
        liste.push({ olayId, gonderenAd: oge?.gonderenAd ?? null, metin: oge?.metin ?? null });
      } else if (!sabitle) {
        veri.sabitler[odaId] = liste.filter((s) => s.olayId !== olayId);
      }
      if (oge) oge.sabit = sabitle;
      zamanYayinla(odaId);
      return null;
    }
    case "sabit_mesajlar":
      return [...vitrinSabitleriniDoldur(String(arg.odaId ?? ""))];

    // ---- Search · Arama ----
    case "mesaj_ara":
      return metinAra(
        String(arg.sorgu ?? ""),
        typeof arg.odaId === "string" ? arg.odaId : null,
        typeof arg.sinir === "number" ? arg.sinir : 40,
      );
    case "dizin_durumu": {
      const belgeSayisi = Object.values(veri.zamanlar).reduce((n, l) => n + l.filter((o) => o.olayId).length, 0);
      return { belgeSayisi, dolduruluyor: false };
    }

    // ---- Members, presence & room settings · Üyeler, varlık ve oda ayarları ----
    case "uyeleri_listele":
      return [...(veri.uyeler[String(arg.odaId ?? "")] ?? [])];
    case "benim_yetkilerim":
      return veri.yetkiler[String(arg.odaId ?? "")] ?? {
        guc: 0,
        atmaEsigi: 50,
        yasaklamaEsigi: 50,
        davetEsigi: 0,
        yazmaEsigi: 0,
        varsayilanGuc: 0,
        gucEsigi: 100,
        atabilir: false,
        yasaklayabilir: false,
        davetEdebilir: true,
        mesajSilebilir: false,
        gucDegistirebilir: false,
        odayiBildirebilir: false,
      };
    case "varlik_durumu": {
      const id = String(arg.kullaniciId ?? "");
      return veri.varliklar[id] ?? { durum: "cevrimdisi", sonEtkinlikMs: 3 * 3_600_000 };
    }
    case "emoji_paketleri":
      return [];
    case "oda_avatar_kaldir":
      return null;
    case "oda_avatar_ayarla":
      return "";

    // ---- Spaces & directory · Alanlar ve keşfet ----
    case "alanlari_al":
      return [...veri.alanlar];
    case "alan_icerigi": {
      const alanId = String(arg.alanId ?? "");
      return veri.alanIcerikleri[alanId] ?? { alan: null, cocuklar: [] };
    }
    case "alana_katil": {
      const kimlik = String(arg.kimlik ?? "");
      const kesif = ekKesfetOdaBul(veri, kimlik);
      if (kesif) {
        kesif.uye = true;
        const ad = kesif.ad ?? kesif.adres ?? kesif.odaId;
        const harf = ad.replace(/^[#!]/, "").charAt(0).toUpperCase() || "#";
        const oniz = veri.kesifOnizlemeler[kesif.odaId] ?? [];
        const son = oniz.at(-1);
        if (!odaBul(kesif.odaId)) {
          veri.odalar.unshift({
            ...SIRADAN_ODA,
            id: kesif.odaId,
            takmaAd: kesif.adres,
            ad,
            avatarHarf: harf,
            avatarMxc: kesif.avatarMxc,
            sonMesaj: son?.metin ?? null,
            sonGonderen: son?.gonderenAd ?? null,
            sonZaman: son?.zaman ?? Date.now(),
            okunmamis: 0,
            bahsedilme: 0,
            sifreli: false,
            dm: false,
            davet: false,
            alan: kesif.alan,
            sabit: false,
          });
        }
        if (!kesif.alan && !veri.bilgiler[kesif.odaId]) {
          veri.bilgiler[kesif.odaId] = {
            id: kesif.odaId,
            ad,
            avatarHarf: harf,
            sifreli: false,
            uyeSayisi: kesif.uyeSayisi + 1,
            avatarMxc: kesif.avatarMxc,
            dm: false,
            karsiKullanici: null,
          };
        }
        if (!kesif.alan && !veri.zamanlar[kesif.odaId] && oniz.length > 0) {
          veri.zamanlar[kesif.odaId] = oniz.map((m) => ({
            id: m.olayId,
            gonderen: m.gonderen,
            gonderenAd: m.gonderenAd,
            kendi: m.kendi,
            zaman: m.zaman,
            tur: "metin",
            metin: m.metin,
            durum: "gonderildi",
            gonderenAvatarMxc: null,
            arama: null,
            medya: null,
            olayId: m.olayId,
            html: null,
            duzenlendi: false,
            tepkiler: [],
            yanit: null,
            okuyanlar: [],
            anket: null,
            silinebilir: false,
            sabit: false,
            duzenlenebilir: false,
            odaOlayi: null,
          }));
        }
        odalariYayinla();
        return kesif.odaId;
      }
      return kimlik || veri.odalar[0]?.id || `!yeni:${veri.sunucu}`;
    }
    case "bekleyen_baglantilari_al":
      return [];
    case "kullanici_ara": {
      const q = String(arg.sorgu ?? "").trim().toLowerCase();
      if (!q) return veri.kisiler.slice(0, 8);
      return veri.kisiler.filter(
        (k) => k.kullaniciId.toLowerCase().includes(q) || (k.ad ?? "").toLowerCase().includes(q),
      );
    }
    case "odalari_kesfet":
      return ekKesfetSorgula(veri, arg);

    // ---- Requests, encryption, notifications, updates, calls, media ----
    // ---- İstekler, şifreleme, bildirimler, güncellemeler, aramalar, medya ----
    case "dil_ayarla":
      return null;
    case "sifreleme_durumu":
      return SIFRELEME_HAZIR;
    case "dogrulama_durumu":
      return DOGRULAMA_YOK;
    case "kurtarma_olustur":
      return "EsTt V1TR 1N00 K0D0 0000 0000";
    case "capraz_imza_kur":
    case "kurtarma_kurtar":
    case "dogrulama_baslat":
    case "dogrulama_kabul_et":
    case "dogrulama_onayla":
    case "dogrulama_eslesmiyor":
    case "dogrulama_iptal":
      return null;
    case "medya_yetenekleri":
      return { videoSikistirma: false, sistemBildirimi: false };
    case "medya_parca_yaz":
      return `vitrin-dosya-${++yerelSira}`;
    case "medya_temizle":
    case "medya_gonder":
    case "medya_gonderimi_iptal":
    case "video_sikistirmayi_iptal":
      return null;
    case "medya_sunucusu":
    case "medya_oynatilamadi":
      return null;
    case "medya_kaydet":
      return "";
    case "medya_oku":
      return ornekBaytlar(String(arg.kaynakId));
    case "medya_birlikte_ac":
      return `/home/ece/İndirilenler/${String(arg.kaynakId)}`;
    case "oda_galerisi":
      return vitrinGaleri(
        String(arg.tur ?? "medya"),
        typeof arg.sonraki === "string" && arg.sonraki ? arg.sonraki : null,
      );
    case "bildirim_izni_durumu":
    case "bildirim_izni_iste":
      return "verildi";
    case "oda_bildirim_modu": {
      const odaId = String(arg.odaId ?? "");
      const mevcut = bildirimModlari[odaId];
      if (!mevcut) return { mod: "tum", varsayilan: true, sessizBitis: null } satisfies OdaBildirimModu;
      if (mevcut.mod === "sessiz" && mevcut.sessizBitis !== null && mevcut.sessizBitis <= Date.now()) {
        delete bildirimModlari[odaId];
        return { mod: "tum", varsayilan: true, sessizBitis: null } satisfies OdaBildirimModu;
      }
      return { ...mevcut };
    }
    case "oda_bildirim_modu_yaz": {
      const odaId = String(arg.odaId ?? "");
      const ham = String(arg.kip ?? arg.mod ?? "tum");
      const mod: OdaBildirimModAdi = ham === "bahsetme" || ham === "sessiz" ? ham : "tum";
      const sureDk = typeof arg.sureDk === "number" && arg.sureDk > 0 ? arg.sureDk : null;
      const yeni: OdaBildirimModu = {
        mod,
        varsayilan: false,
        sessizBitis: mod === "sessiz" && sureDk !== null ? Date.now() + sureDk * 60_000 : null,
      };
      bildirimModlari[odaId] = yeni;
      sessizYaz(odaId, mod === "sessiz");
      return { ...yeni };
    }
    case "oda_sesini_ac": {
      const odaId = String(arg.odaId ?? "");
      delete bildirimModlari[odaId];
      sessizYaz(odaId, false);
      return null;
    }
    case "bildirim_bekleyen_oda":
    case "bildirim_ayarlarini_ac":
    case "uygulama_arka_planda":
    case "masaustu_arka_plan":
    case "uygulamadan_cik":
    case "kamera_penceresi":
      return null;
    case "arama_turn_sunuculari":
      return [];
    case "ec_aktif_aramalar": {
      // ?vitrin&katil: a call running in the first room (header "Katıl") and a ringing DM (floating strip on the phone).
      // ?vitrin&katil: ilk odada süren arama (başlıkta "Katıl") ve çalan DM (telefonda yüzen şerit).
      if (!new URLSearchParams(location.search).has("katil")) return [];
      const [ilk, ...digerleri] = veri.odalar.filter((o) => !o.alan);
      const dm = digerleri.find((o) => o.dm);
      return [
        { odaId: ilk.id, aktif: true, katilimcilar: ["@ece:ornek.org", "@mert:ornek.org", "@deniz:ornek.org"], benIcinde: false },
        ...(dm ? [{ odaId: dm.id, aktif: true, katilimcilar: ["@ayse:ornek.org"], benIcinde: false }] : []),
      ];
    }
    case "yerel_arama_uygulamalar":
      return vitrinAramaKipi ? ["Helium", "Firefox"] : [];
    case "yerel_arama_aygitlar":
      return {
        girisler: [
          { ad: "alsa_input.pci-0000_00_1f.3.analog-stereo", aciklama: "Dahili mikrofon" },
          { ad: "alsa_input.usb-Blue_Microphones-00.mono-fallback", aciklama: "USB Masaüstü Mikrofonu" },
        ],
        cikislar: [
          { ad: "alsa_output.pci-0000_00_1f.3.analog-stereo", aciklama: "Dahili hoparlör" },
          { ad: "bluez_output.00_11_22_33_44_55.1", aciklama: "Bluetooth Kulaklık" },
        ],
        varsayilanGiris: "alsa_input.pci-0000_00_1f.3.analog-stereo",
        varsayilanCikis: "alsa_output.pci-0000_00_1f.3.analog-stereo",
      };
    case "yerel_arama_var":
    case "ec_sunucu_destekliyor":
      // ec.ara checks ec_sunucu_destekliyor before yerel_arama_var, so both must be true for showcase calls.
      // ec.ara, yerel_arama_var'dan önce ec_sunucu_destekliyor'u yoklar; vitrin araması için ikisi de true olmalı.
      return vitrinAramaKipi !== null;
    case "pano_dosyalari":
      return [];
    case "pano_yaz":
    case "guncelleme_izin_var":
      return false;
    case "guncelleme_portaldan":
    case "guncelleme_kur":
      return vitrinKurulum(komut === "guncelleme_portaldan", (y) => void emit("guncelleme-ilerleme", { indirilen: y, toplam: 100 }));
    case "yerel_arama_kare": {
      if (!vitrinAramaKipi) return new ArrayBuffer(0);
      const sonra = typeof arg.sonra === "number" ? arg.sonra : 0;
      if (sonra === 0) return vitrinKareUret();
      return new Promise<ArrayBuffer>((coz) => setTimeout(() => coz(new ArrayBuffer(4)), 1000));
    }
    case "pano_resim":
      return new ArrayBuffer(0);
    case "ec_ac":
      return { widgetId: "vitrin-ec", url: "about:blank" };
    case "yerel_arama_baslat": {
      if (vitrinAramaKipi) {
        const odaId = String(arg.odaId ?? "");
        yerelDurumYayinla(vitrinAramaDurumuOlustur(odaId, vitrinAramaKipi));
      }
      return null;
    }
    case "yerel_arama_sustur": {
      if (sonYerelDurum) {
        const kapali = Boolean(arg.kapali);
        yerelDurumYayinla({
          ...sonYerelDurum,
          mikrofonKapali: kapali,
          katilimcilar: sonYerelDurum.katilimcilar.map((k) => (k.ben ? { ...k, susturulmus: kapali } : k)),
        });
      }
      return null;
    }
    case "yerel_arama_paylas": {
      if (sonYerelDurum) {
        const paylasilan = Array.isArray(arg.uygulamalar) ? arg.uygulamalar.map(String) : [];
        yerelDurumYayinla({
          ...sonYerelDurum,
          paylasim: "acik",
          paylasilan,
          onizleme: "ben|ekran-onizleme",
          yayin: { durum: "yayinda", kbps: 1400, kareHizi: 30, genislik: 1920, yukseklik: 1080 },
        });
      }
      return null;
    }
    case "yerel_arama_paylasilan_sesler": {
      if (sonYerelDurum) {
        const paylasilan = Array.isArray(arg.uygulamalar) ? arg.uygulamalar.map(String) : [];
        yerelDurumYayinla({ ...sonYerelDurum, paylasilan });
      }
      return null;
    }
    case "yerel_arama_paylasimi_durdur": {
      if (sonYerelDurum) {
        yerelDurumYayinla({
          ...sonYerelDurum,
          paylasim: "yok",
          paylasilan: [],
          onizleme: null,
          yayin: null,
        });
      }
      return null;
    }
    case "yerel_arama_kapat":
      sonYerelDurum = null;
      return null;
    case "arama_olayi_gonder":
    case "yerel_arama_duzey":
    case "yerel_arama_ses_ayarla":
    case "ec_gonder":
    case "ec_kapat":
    case "guncelleme_iptal":
    case "guncelleme_izin_ac":
    case "kurulum_duzelt":
      return null;
    case "uygulama_surumu":
      return SURUM;
    case "guncelleme_denetle":
      return vitrinGuncelleme(SURUM);
    case "guncelleme_indir":
      return `/home/elif/İndirilenler/${arg.ad}`;
    case "kurulum_raporu":
      return [];

    default:
      console.warn(`[vitrin] komut: ${komut}`);
      return null;
  }
}

mockWindows("main");
mockIPC(isleyici, { shouldMockEvents: true });
ekListeCanliBaslat(veri, (f) => void emit("odalar-fark", f));
bildirimYolla(veri, (b) => void emit("uygulama-ici-bildirim", b), (f) => void emit("odalar-fark", f));

if (vitrinAramaKipi) {
  const grup = veri.odalar.find((o) => !o.dm && !o.alan);
  if (grup) {
    // Wait until App.svelte restores the mock session and ec.baslat() subscribes to "yerel-arama".
    // App.svelte taklit oturumu geri yükleyip ec.baslat() "yerel-arama" olayına abone olana dek bekle.
    setTimeout(() => {
      void import("../lib/arama-ec/ec.svelte").then(({ ec }) => {
        void ec.ara({
          id: grup.id,
          ad: grup.ad,
          avatarHarf: grup.avatarHarf || grup.ad.charAt(0).toUpperCase(),
          avatarMxc: null,
          dm: false,
          sesli: false,
        });
      });
    }, 1500);
  }
}
