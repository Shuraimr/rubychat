// Local settings (per device), persisted in localStorage. Storage can be blocked, so every access is wrapped.
// Includes the appearance options (theme, AMOLED, accent, font, text size, reduced motion): they are applied as attributes on <html>
// (CSS in styles/tokens.css reacts to them), and `uygula()` runs at the very top of main.ts so the first paint already has them.
// Yerel ayarlar (cihaza özel), localStorage'da saklanır. Depolama engellenmiş olabilir; her erişim try/catch içindedir.
// Görünüm seçeneklerini (tema, AMOLED, panel saydamlığı, vurgu, yazı tipi, yazı boyutu, azaltılmış hareket) de içerir: <html> üzerinde öznitelik olarak
// uygulanır (styles/tokens.css bunlara tepki verir); `uygula()` main.ts'nin en üstünde çalışır, böylece ilk çizimde hazır olur.

import type { MagazaTemasi, Tema as TemaDosyasi } from "../ayarDosyasi/sema";
import { kilitli } from "../ayarDosyasi/kilit";
import { okunakliUstRenk } from "../renk";

const ANAHTAR = "rubychat.gurultuEngelleme";
const GORUNUM_ANAHTARI = "rubychat.gorunum";

export type Tema = "sistem" | "koyu" | "acik";
export type VurguAdi = "safir" | "zumrut" | "kehribar" | "ametist" | "yakut" | "ozel";
export type YaziTipi = "inter" | "sistem" | "atkinson" | "maple";
export type YaziBoyutu = "kucuk" | "normal" | "buyuk";
export type AzAnimasyon = "sistem" | "acik";
/** Floating panel translucency level applied via `data-panel-saydam` on <html> (styles/tokens.css). · <html> üzerindeki `data-panel-saydam` ile uygulanan yüzen panel saydamlık düzeyi (styles/tokens.css). */
export type PanelSaydamlik = "kapali" | "hafif" | "belirgin";
/** How the panels of a wide window meet: at a hairline, or as separate rounded cards · Geniş pencerede panellerin birleşimi: ince çizgi ya da ayrı yuvarlak kartlar */
export type PanelBirlesim = "bitisik" | "ayrik";
/** Corner radii of the whole app (`data-kose` on <html>, styles/tokens.css) · Bütün uygulamanın köşe yarıçapları (<html> üzerinde `data-kose`, styles/tokens.css) */
export type Kose = "koseli" | "yumusak" | "yuvarlak";
export type Yogunluk = "rahat" | "varsayilan" | "kompakt";
/** Messages in bubbles on two sides, or flat rows from the left with the sender's name (`data-mesaj` on <html>) · Mesajlar iki yanda balonda ya da soldan, gönderenin adıyla düz satırlarda (<html> üzerinde `data-mesaj`) */
export type MesajBicimi = "balon" | "duz";

export const SOHBET_OLCEK_MIN = 0.8;
export const SOHBET_OLCEK_MAKS = 1.5;
export const SOHBET_OLCEK_ADIM = 0.05;

interface Gorunum {
  tema: Tema;
  amoled: boolean;
  /** Floating panel translucency (dock, rail, popovers, folder strip); applied instantly without restart. · Yüzen panel saydamlığı (dock, ray, açılır kartlar, klasör şeridi); yeniden başlatmadan anında uygulanır. */
  panelSaydamlik: PanelSaydamlik;
  panelBirlesim: PanelBirlesim;
  kose: Kose;
  vurgu: VurguAdi;
  ozelRenk: string;
  yaziTipi: YaziTipi;
  yaziBoyutu: YaziBoyutu;
  azAnimasyon: AzAnimasyon;
  yogunluk: Yogunluk;
  mesajBicimi: MesajBicimi;
  /** What lies behind an open card is blurred. On a GTX 1650 it costs 1–2 ms of the opening and nothing while scrolling (WebKitGTK, 2026-12-30);
   *  phones and old graphics chips were not measured, so it is off until the person or the theme asks.
   *  Açık bir kartın arkası bulanıklaşır. GTX 1650'de açılışta 1–2 ms tutar, kaydırırken hiç (WebKitGTK, 2026-12-30); telefonlar ve eski
   *  ekran kartları ölçülmedi, bu yüzden kişi ya da tema isteyene dek kapalıdır. */
  bulanik: boolean;
  /** Glass surfaces (styles/cam.css); a theme or config.toml asks for it, there is no switch · Cam yüzeyler (styles/cam.css); tema ya da config.toml ister, ekranda anahtarı yok */
  cam: boolean;
  /** Desktop-only scale for the chat area (0.8 .. 1.5), independent of global text size · Yalnızca masaüstünde sohbet alanı ölçeği (0.8 .. 1.5), genel yazı boyutundan bağımsız */
  sohbetOlcek: number;
}

const VARSAYILAN: Gorunum = {
  tema: "sistem",
  amoled: false,
  panelSaydamlik: "hafif",
  panelBirlesim: "bitisik",
  kose: "yumusak",
  vurgu: "safir",
  ozelRenk: "#9DB4FF",
  yaziTipi: "inter",
  yaziBoyutu: "normal",
  azAnimasyon: "sistem",
  yogunluk: "varsayilan",
  mesajBicimi: "balon",
  bulanik: false,
  cam: false,
  sohbetOlcek: 1,
};

/** What makes up rubychat's look. Dark or light, text size, motion and scale are about the person and their screen, not the look, and stay.
 *  rubychat'in görünümünü oluşturanlar. Koyu/açık, yazı boyutu, hareket ve ölçek görünümle değil kişi ve ekranıyla ilgilidir; onlara dokunulmaz. */
const GORUNUS = ["amoled", "panelSaydamlik", "panelBirlesim", "kose", "yaziTipi", "yogunluk", "mesajBicimi", "bulanik", "cam"] as const;

/** Clamp and snap the desktop chat scale to 5% steps between 80% and 150%. · Masaüstü sohbet ölçeğini %80–%150 arasında %5 adımlara yuvarlar. */
function olcekSinirla(v: number): number {
  const sinirli = Math.min(SOHBET_OLCEK_MAKS, Math.max(SOHBET_OLCEK_MIN, v));
  return Math.round(sinirli * 20) / 20;
}

function oku(): boolean {
  try {
    return localStorage.getItem(ANAHTAR) !== "0"; // default ON · varsayılan AÇIK
  } catch {
    return true;
  }
}

/** Read the saved appearance, accepting only known values (a bad/old value falls back to the default). · Kayıtlı görünümü oku; yalnızca bilinen değerler kabul edilir (bozuk/eski değer varsayılana düşer). */
function gorunumOku(): Gorunum {
  const g = { ...VARSAYILAN };
  try {
    const ham = JSON.parse(localStorage.getItem(GORUNUM_ANAHTARI) ?? "{}") as Partial<Gorunum>;
    if (ham.tema === "sistem" || ham.tema === "koyu" || ham.tema === "acik") g.tema = ham.tema;
    if (typeof ham.amoled === "boolean") g.amoled = ham.amoled;
    if (ham.panelSaydamlik === "kapali" || ham.panelSaydamlik === "hafif" || ham.panelSaydamlik === "belirgin") {
      g.panelSaydamlik = ham.panelSaydamlik;
    }
    if (ham.panelBirlesim === "bitisik" || ham.panelBirlesim === "ayrik") g.panelBirlesim = ham.panelBirlesim;
    if (ham.kose === "koseli" || ham.kose === "yumusak" || ham.kose === "yuvarlak") g.kose = ham.kose;
    if (["safir", "zumrut", "kehribar", "ametist", "yakut", "ozel"].includes(ham.vurgu as string)) g.vurgu = ham.vurgu as VurguAdi;
    if (typeof ham.ozelRenk === "string" && /^#[0-9a-f]{6}$/i.test(ham.ozelRenk)) g.ozelRenk = ham.ozelRenk;
    if (["inter", "sistem", "atkinson", "maple"].includes(ham.yaziTipi as string)) g.yaziTipi = ham.yaziTipi as YaziTipi;
    if (ham.yaziBoyutu === "kucuk" || ham.yaziBoyutu === "normal" || ham.yaziBoyutu === "buyuk") g.yaziBoyutu = ham.yaziBoyutu;
    if (ham.azAnimasyon === "sistem" || ham.azAnimasyon === "acik") g.azAnimasyon = ham.azAnimasyon;
    if (ham.yogunluk === "rahat" || ham.yogunluk === "varsayilan" || ham.yogunluk === "kompakt") g.yogunluk = ham.yogunluk;
    if (ham.mesajBicimi === "balon" || ham.mesajBicimi === "duz") g.mesajBicimi = ham.mesajBicimi;
    if (typeof ham.bulanik === "boolean") g.bulanik = ham.bulanik;
    if (typeof ham.cam === "boolean") g.cam = ham.cam;
    if (typeof ham.sohbetOlcek === "number" && Number.isFinite(ham.sohbetOlcek)) g.sohbetOlcek = olcekSinirla(ham.sohbetOlcek);
  } catch {
    /* blocked or corrupt storage: defaults · depolama engelli ya da bozuk: varsayılanlar */
  }
  return g;
}

/** An accent of one's own (or a theme's): the tones are derived with color-mix, the text colour is picked by luminance.
 *  Kişinin (ya da temanın) kendi vurgusu: tonlar color-mix ile türetilir, yazı rengi parlaklığa göre seçilir. */
export const vurguDegiskenleri = (renk: string): Record<string, string> => ({
  "--vurgu": renk,
  "--vurgu-ustu": okunakliUstRenk(renk),
  "--ton": "color-mix(in srgb, var(--vurgu) 22%, var(--zemin))",
  "--ton-ustu": "color-mix(in srgb, var(--vurgu) 28%, var(--yazi))",
});

/** Its colours and its pattern, as CSS variables. The path has passed CIZIM and the colour RENK: nothing in them can leave the picture.
 *  Renkleri ve deseni, CSS değişkenleri olarak. Yol CIZIM'den, renk RENK'ten geçti: içlerindeki hiçbir şey resmin dışına çıkamaz. */
export function temaDegiskenleri(x: TemaDosyasi | null): Record<string, string> {
  if (!x?.desen) return x?.renkler ?? {};
  const { yol, renk, boy } = x.desen;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><path fill='${renk}' d='${yol}'/></svg>`;
  return { ...x.renkler, "--desen": `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}")`, "--desen-boy": `${boy}px` };
}
/** Which regions the theme paints: "cubuk liste baslik secili" · Temanın boyadığı bölgeler */
export const temaBolgeleri = (x: TemaDosyasi | null): string | undefined =>
  Object.entries({ cubuk: "--cubuk", liste: "--liste-zemin", baslik: "--baslik-zemin", secili: "--secili" }).filter(([, d]) => x?.renkler[d]).map(([ad]) => ad).join(" ") || undefined;

/** A theme's values for one element, over the defaults of `.tema-demo` (tokens.css) · Bir temanın tek bir öğe için değerleri, `.tema-demo` varsayılanlarının üstüne (tokens.css) */
export const temaStili = (x: MagazaTemasi) =>
  Object.entries({ ...(x.gorunum.ozelRenk && vurguDegiskenleri(x.gorunum.ozelRenk)), ...temaDegiskenleri(x.tema) }).map(([d, v]) => `${d}:${v}`).join(";");


class Ayarlar {
  /** Told after the person has changed an option themselves; an installed theme gives way (ayarDosyasi.svelte.ts).
   *  Kişi bir seçeneği kendisi değiştirince söylenir; kurulu tema ona yol verir (ayarDosyasi.svelte.ts). */
  kisiSecti: ((anahtar: string) => void) | null = null;
  /** The person's own choices; only these are saved. What the settings file decides lies over them and goes when its line goes.
   *  Kişinin kendi seçimleri; yalnızca bunlar saklanır. Ayar dosyasının kararları bunların üstünde durur, satırı gidince gider. */
  #kendi: Gorunum & { gurultuEngelleme: boolean } = { ...gorunumOku(), gurultuEngelleme: oku() };
  /** Colours of a theme file · Bir tema dosyasının renkleri */
  #temaRenkleri: Readonly<Record<string, string>> = {};

  gurultuEngelleme = $state(true);

  tema = $state<Tema>(VARSAYILAN.tema);
  amoled = $state(VARSAYILAN.amoled);
  panelSaydamlik = $state<PanelSaydamlik>(VARSAYILAN.panelSaydamlik);
  panelBirlesim = $state<PanelBirlesim>(VARSAYILAN.panelBirlesim);
  kose = $state<Kose>(VARSAYILAN.kose);
  vurgu = $state<VurguAdi>(VARSAYILAN.vurgu);
  ozelRenk = $state(VARSAYILAN.ozelRenk);
  yaziTipi = $state<YaziTipi>(VARSAYILAN.yaziTipi);
  yaziBoyutu = $state<YaziBoyutu>(VARSAYILAN.yaziBoyutu);
  azAnimasyon = $state<AzAnimasyon>(VARSAYILAN.azAnimasyon);
  yogunluk = $state<Yogunluk>(VARSAYILAN.yogunluk);
  mesajBicimi = $state<MesajBicimi>(VARSAYILAN.mesajBicimi);
  bulanik = $state(VARSAYILAN.bulanik);
  cam = $state(VARSAYILAN.cam);
  sohbetOlcek = $state<number>(VARSAYILAN.sohbetOlcek);

  constructor() {
    const g = this.#kendi;
    this.gurultuEngelleme = g.gurultuEngelleme;
    this.tema = g.tema;
    this.amoled = g.amoled;
    this.panelSaydamlik = g.panelSaydamlik;
    this.panelBirlesim = g.panelBirlesim;
    this.kose = g.kose;
    this.vurgu = g.vurgu;
    this.ozelRenk = g.ozelRenk;
    this.yaziTipi = g.yaziTipi;
    this.yaziBoyutu = g.yaziBoyutu;
    this.azAnimasyon = g.azAnimasyon;
    this.yogunluk = g.yogunluk;
    this.mesajBicimi = g.mesajBicimi;
    this.bulanik = g.bulanik;
    this.cam = g.cam;
    this.sohbetOlcek = g.sohbetOlcek;
  }

  /** Lays the settings file's decisions over the person's own · Ayar dosyasının kararlarını kişinin kendi seçimlerinin üstüne koyar */
  dosyaUygula(kararlar: Partial<Gorunum & { gurultuEngelleme: boolean }>, tema: TemaDosyasi | null) {
    const kok = document.documentElement;
    for (const d of Object.keys(this.#temaRenkleri)) kok.style.removeProperty(d);
    this.#temaRenkleri = temaDegiskenleri(tema);
    const bolge = temaBolgeleri(tema);
    if (bolge) kok.dataset.bolge = bolge;
    else delete kok.dataset.bolge;
    if (tema?.tarz.avatar) kok.dataset.avatar = tema.tarz.avatar;
    else delete kok.dataset.avatar;
    const sonuc = { ...this.#kendi, ...kararlar };
    if (kararlar.sohbetOlcek !== undefined) sonuc.sohbetOlcek = olcekSinirla(kararlar.sohbetOlcek);
    Object.assign(this, sonuc);
    this.uygula();
  }

  /** What the person has chosen themselves, whatever lies over it now · Üstünde şu an ne durursa dursun, kişinin kendi seçtiği */
  kendisi<K extends keyof Gorunum>(anahtar: K): Gorunum[K] {
    return this.#kendi[anahtar];
  }

  /** Is the person's own look the one rubychat came with? The accent is theirs to choose and does not count
   *  Kişinin kendi görünümü rubychat'in geldiği hâl mi? Vurgu rengi zaten kişinindir, sayılmaz */
  get ilkHalinde(): boolean {
    return GORUNUS.every((a) => this[a] === VARSAYILAN[a] || kilitli(`gorunum.${a}`));
  }

  /** Back to the look rubychat came with; gives what was there, to undo · rubychat'in geldiği görünüme dön; geri almak için öncekini verir */
  ilkHaline(): Partial<Gorunum> {
    const once = Object.fromEntries(GORUNUS.map((a) => [a, this.#kendi[a]])) as Partial<Gorunum>;
    this.gorunusYaz(VARSAYILAN);
    return once;
  }
  gorunusYaz(g: Partial<Gorunum>) {
    for (const a of GORUNUS) if (g[a] !== undefined && g[a] !== this.#kendi[a]) this.gorunumYaz(a, g[a] as never);
  }

  gurultuYaz(deger: boolean) {
    if (kilitli("gorunum.gurultuEngelleme")) return;
    this.#kendi.gurultuEngelleme = this.gurultuEngelleme = deger;
    try {
      localStorage.setItem(ANAHTAR, deger ? "1" : "0");
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
  }

  /** Change one appearance option, save and apply at once. · Bir görünüm seçeneğini değiştir, kaydet ve hemen uygula. */
  gorunumYaz<K extends keyof Gorunum>(anahtar: K, deger: Gorunum[K]) {
    if (kilitli(`gorunum.${anahtar}`)) return;
    (this as unknown as Gorunum)[anahtar] = deger;
    this.#kendi[anahtar] = deger as never;
    try {
      const { gurultuEngelleme: _, ...g } = this.#kendi;
      localStorage.setItem(GORUNUM_ANAHTARI, JSON.stringify(g));
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
    this.uygula();
    this.kisiSecti?.(anahtar);
  }

  /** Set the desktop-only chat scale (clamped to 80%–150%, 5% steps). · Yalnızca masaüstü sohbet ölçeğini ayarla (%80–%150 arası, %5 adımlar). */
  sohbetOlcekYaz(deger: number) {
    this.gorunumYaz("sohbetOlcek", olcekSinirla(deger));
  }

  /** Step the desktop-only chat scale up or down. · Masaüstü sohbet ölçeğini bir adım büyüt ya da küçült. */
  sohbetOlcekAdim(yon: -1 | 1, adim = 0.1) {
    this.sohbetOlcekYaz(this.sohbetOlcek + yon * adim);
  }

  /** Reset the desktop-only chat scale to 100%. · Masaüstü sohbet ölçeğini %100'e sıfırla. */
  sohbetOlcekSifirla() {
    this.gorunumYaz("sohbetOlcek", 1);
  }

  /** The panels are frosted (styles/buzlu.css); a glass theme paints its own · Paneller buzludur (styles/buzlu.css); cam tema kendininkini boyar */
  get buzlu(): boolean {
    return this.panelSaydamlik !== "kapali" && (this.bulanik || this.panelSaydamlik === "belirgin") && !this.cam;
  }

  /** Write the options as attributes / variables on <html>; CSS does the rest. · Seçenekleri <html> üzerine öznitelik / değişken olarak yaz; gerisini CSS yapar. */
  uygula() {
    const kok = document.documentElement;
    kok.dataset.tema = this.tema;
    // Android font size: applied to the root, so boxes (rem) grow together with the letters. Capped, or a phone would fit three rows.
    // Android yazı boyutu: köke uygulanır; kutular (rem) harflerle birlikte büyür. Üst sınırı var, yoksa telefona üç satır sığardı.
    const sistem = (window as unknown as { RubyArkaPlan?: { yaziOlcegi?(): number } }).RubyArkaPlan?.yaziOlcegi?.() ?? 1;
    kok.style.setProperty("--sistem-olcegi", String(Math.min(1.35, Math.max(0.85, sistem || 1))));
    // Attributes that mean "default" are removed so the base CSS rules apply. · "Varsayılan" anlamındaki öznitelikler kaldırılır; temel CSS kuralları geçerli olur.
    const ayarla = (ad: string, deger: string | null) => (deger === null ? kok.removeAttribute(ad) : kok.setAttribute(ad, deger));
    ayarla("data-amoled", this.amoled ? "" : null);
    kok.dataset.panelSaydam = this.panelSaydamlik;
    ayarla("data-panel-birlesim", this.panelBirlesim === "bitisik" ? null : this.panelBirlesim);
    ayarla("data-kose", this.kose === "yumusak" ? null : this.kose);
    ayarla("data-vurgu", this.vurgu === "safir" ? null : this.vurgu);
    ayarla("data-font", this.yaziTipi === "inter" ? null : this.yaziTipi);
    ayarla("data-boyut", this.yaziBoyutu === "normal" ? null : this.yaziBoyutu);
    ayarla("data-az-animasyon", this.azAnimasyon === "acik" ? "" : null);
    ayarla("data-yogunluk", this.yogunluk === "varsayilan" ? null : this.yogunluk);
    ayarla("data-mesaj", this.mesajBicimi === "balon" ? null : this.mesajBicimi);
    ayarla("data-bulanik", this.bulanik ? "" : null);
    ayarla("data-cam", this.cam ? "" : null);
    ayarla("data-buzlu", this.buzlu ? "" : null);
    // Desktop-only chat zoom: phones always stay at 1 so a phone layout is never scaled unexpectedly.
    // Yalnızca masaüstü sohbet ölçeği: telefonlarda hep 1 kalır, böylece mobil yerleşim beklenmedik şekilde büyümez.
    const masaustu = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
    if (masaustu && this.sohbetOlcek !== 1) kok.style.setProperty("--sohbet-olcek", String(this.sohbetOlcek));
    else kok.style.removeProperty("--sohbet-olcek");
    for (const [d, deger] of Object.entries(vurguDegiskenleri(this.ozelRenk))) {
      if (this.vurgu === "ozel") kok.style.setProperty(d, deger);
      else kok.style.removeProperty(d);
    }
    for (const [d, renk] of Object.entries(this.#temaRenkleri)) kok.style.setProperty(d, renk);
  }
}
export const ayarlar = new Ayarlar();
