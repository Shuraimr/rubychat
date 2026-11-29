// Local settings (per device), persisted in localStorage. Storage can be blocked, so every access is wrapped.
// Includes the appearance options (theme, AMOLED, accent, font, text size, reduced motion): they are applied as attributes on <html>
// (CSS in styles/tokens.css reacts to them), and `uygula()` runs at the very top of main.ts so the first paint already has them.
// Yerel ayarlar (cihaza özel), localStorage'da saklanır. Depolama engellenmiş olabilir; her erişim try/catch içindedir.
// Görünüm seçeneklerini (tema, AMOLED, vurgu, yazı tipi, yazı boyutu, azaltılmış hareket) de içerir: <html> üzerinde öznitelik olarak
// uygulanır (styles/tokens.css bunlara tepki verir); `uygula()` main.ts'nin en üstünde çalışır, böylece ilk çizimde hazır olur.
import { masaustuLinux } from "../pano";

const ANAHTAR = "rubychat.gurultuEngelleme";
const GORUNUM_ANAHTARI = "rubychat.gorunum";

export type Tema = "sistem" | "koyu" | "acik";
export type VurguAdi = "safir" | "zumrut" | "kehribar" | "ametist" | "yakut" | "ozel";
export type YaziTipi = "inter" | "sistem" | "atkinson" | "maple";
export type YaziBoyutu = "kucuk" | "normal" | "buyuk";
export type AzAnimasyon = "sistem" | "acik";
/** Base opacity over the wallpaper in percent; 0 = off. · Duvar kâğıdı üstündeki taban opaklığı (yüzde); 0 = kapalı. */
export type Saydamlik = 0 | 95 | 90 | 85;
export type Yogunluk = "rahat" | "varsayilan" | "kompakt";

export const SOHBET_OLCEK_MIN = 0.8;
export const SOHBET_OLCEK_MAKS = 1.5;
export const SOHBET_OLCEK_ADIM = 0.05;

interface Gorunum {
  tema: Tema;
  amoled: boolean;
  /** Experimental: the app's base lets the wallpaper through (Android home screen, Linux desktop). · Deneysel: uygulamanın tabanı duvar kâğıdını gösterir (Android ana ekranı, Linux masaüstü). */
  saydamlik: Saydamlik;
  vurgu: VurguAdi;
  ozelRenk: string;
  yaziTipi: YaziTipi;
  yaziBoyutu: YaziBoyutu;
  azAnimasyon: AzAnimasyon;
  yogunluk: Yogunluk;
  /** Desktop-only scale for the chat area (0.8 .. 1.5), independent of global text size · Yalnızca masaüstünde sohbet alanı ölçeği (0.8 .. 1.5), genel yazı boyutundan bağımsız */
  sohbetOlcek: number;
}

const VARSAYILAN: Gorunum = {
  tema: "sistem",
  amoled: false,
  saydamlik: 0,
  vurgu: "safir",
  ozelRenk: "#9DB4FF",
  yaziTipi: "inter",
  yaziBoyutu: "normal",
  azAnimasyon: "sistem",
  yogunluk: "varsayilan",
  sohbetOlcek: 1,
};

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
    if ([0, 95, 90, 85].includes(ham.saydamlik as number)) g.saydamlik = ham.saydamlik as Saydamlik;
    if (["safir", "zumrut", "kehribar", "ametist", "yakut", "ozel"].includes(ham.vurgu as string)) g.vurgu = ham.vurgu as VurguAdi;
    if (typeof ham.ozelRenk === "string" && /^#[0-9a-f]{6}$/i.test(ham.ozelRenk)) g.ozelRenk = ham.ozelRenk;
    if (["inter", "sistem", "atkinson", "maple"].includes(ham.yaziTipi as string)) g.yaziTipi = ham.yaziTipi as YaziTipi;
    if (ham.yaziBoyutu === "kucuk" || ham.yaziBoyutu === "normal" || ham.yaziBoyutu === "buyuk") g.yaziBoyutu = ham.yaziBoyutu;
    if (ham.azAnimasyon === "sistem" || ham.azAnimasyon === "acik") g.azAnimasyon = ham.azAnimasyon;
    if (ham.yogunluk === "rahat" || ham.yogunluk === "varsayilan" || ham.yogunluk === "kompakt") g.yogunluk = ham.yogunluk;
    if (typeof ham.sohbetOlcek === "number" && Number.isFinite(ham.sohbetOlcek)) g.sohbetOlcek = olcekSinirla(ham.sohbetOlcek);
  } catch {
    /* blocked or corrupt storage: defaults · depolama engelli ya da bozuk: varsayılanlar */
  }
  return g;
}

/** Black or white text, whichever is more readable on this colour (WCAG relative luminance). · Bu renkte hangisi daha okunaklıysa siyah ya da beyaz yazı (WCAG bağıl parlaklık). */
function okunakliUstRenk(hex: string): string {
  const k = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const l = 0.2126 * k(1) + 0.7152 * k(3) + 0.0722 * k(5);
  // contrast with white = 1.05 / (l + .05), with black = (l + .05) / .05 · beyazla karşıtlık = 1.05 / (l + .05), siyahla = (l + .05) / .05
  return 1.05 / (l + 0.05) > (l + 0.05) / 0.05 ? "#FFFFFF" : "#0A0A0A";
}

class Ayarlar {
  gurultuEngelleme = $state(oku());

  tema = $state<Tema>(VARSAYILAN.tema);
  amoled = $state(VARSAYILAN.amoled);
  saydamlik = $state<Saydamlik>(VARSAYILAN.saydamlik);
  vurgu = $state<VurguAdi>(VARSAYILAN.vurgu);
  ozelRenk = $state(VARSAYILAN.ozelRenk);
  yaziTipi = $state<YaziTipi>(VARSAYILAN.yaziTipi);
  yaziBoyutu = $state<YaziBoyutu>(VARSAYILAN.yaziBoyutu);
  azAnimasyon = $state<AzAnimasyon>(VARSAYILAN.azAnimasyon);
  yogunluk = $state<Yogunluk>(VARSAYILAN.yogunluk);
  sohbetOlcek = $state<number>(VARSAYILAN.sohbetOlcek);

  constructor() {
    const g = gorunumOku();
    this.tema = g.tema;
    this.amoled = g.amoled;
    // In the desktop app the level the window was really built with wins (lib.rs sets it before any script; see arka_plan.rs).
    // Masaüstü uygulamasında pencerenin gerçekte kurulduğu seviye geçerlidir (lib.rs her betikten önce yazar; bkz. arka_plan.rs).
    const pencere = (window as unknown as { __rubySaydam?: number }).__rubySaydam;
    this.saydamlik = typeof pencere === "number" && [0, 95, 90, 85].includes(pencere) ? (pencere as Saydamlik) : g.saydamlik;
    this.vurgu = g.vurgu;
    this.ozelRenk = g.ozelRenk;
    this.yaziTipi = g.yaziTipi;
    this.yaziBoyutu = g.yaziBoyutu;
    this.azAnimasyon = g.azAnimasyon;
    this.yogunluk = g.yogunluk;
    this.sohbetOlcek = g.sohbetOlcek;
  }

  gurultuYaz(deger: boolean) {
    this.gurultuEngelleme = deger;
    try {
      localStorage.setItem(ANAHTAR, deger ? "1" : "0");
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
  }

  /** Change one appearance option, save and apply at once. · Bir görünüm seçeneğini değiştir, kaydet ve hemen uygula. */
  gorunumYaz<K extends keyof Gorunum>(anahtar: K, deger: Gorunum[K]) {
    (this as unknown as Gorunum)[anahtar] = deger;
    try {
      const g: Gorunum = {
        tema: this.tema,
        amoled: this.amoled,
        saydamlik: this.saydamlik,
        vurgu: this.vurgu,
        ozelRenk: this.ozelRenk,
        yaziTipi: this.yaziTipi,
        yaziBoyutu: this.yaziBoyutu,
        azAnimasyon: this.azAnimasyon,
        yogunluk: this.yogunluk,
        sohbetOlcek: this.sohbetOlcek,
      };
      localStorage.setItem(GORUNUM_ANAHTARI, JSON.stringify(g));
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
    this.uygula();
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

  /**
   * Save a new transparency level and restart: the window can only change its transparency when it is created (arka_plan.rs). Outside
   * the desktop app (vitrin, browser) it just applies the CSS.
   * Yeni saydamlık seviyesini kaydet ve yeniden başlat: pencere saydamlığını ancak oluşturulurken değiştirebilir (arka_plan.rs).
   * Masaüstü uygulaması dışında (vitrin, tarayıcı) yalnızca CSS'i uygular.
   */
  async saydamlikUygula(seviye: Saydamlik) {
    this.gorunumYaz("saydamlik", seviye);
    if (!("__TAURI_INTERNALS__" in window)) return;
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("pencere_saydam_uygula", { seviye });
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
    // Experimental transparency is desktop-only (user decision 2026-11-29); a value left over on a phone is ignored.
    // Deneysel saydamlık yalnızca masaüstünde (kullanıcı kararı 2026-11-29); telefonda kalmış bir değer yok sayılır.
    ayarla("data-saydam", masaustuLinux && this.saydamlik ? String(this.saydamlik) : null);
    ayarla("data-vurgu", this.vurgu === "safir" ? null : this.vurgu);
    ayarla("data-font", this.yaziTipi === "inter" ? null : this.yaziTipi);
    ayarla("data-boyut", this.yaziBoyutu === "normal" ? null : this.yaziBoyutu);
    ayarla("data-az-animasyon", this.azAnimasyon === "acik" ? "" : null);
    ayarla("data-yogunluk", this.yogunluk === "varsayilan" ? null : this.yogunluk);
    // Desktop-only chat zoom: phones always stay at 1 so a phone layout is never scaled unexpectedly.
    // Yalnızca masaüstü sohbet ölçeği: telefonlarda hep 1 kalır, böylece mobil yerleşim beklenmedik şekilde büyümez.
    const masaustu = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
    if (masaustu && this.sohbetOlcek !== 1) kok.style.setProperty("--sohbet-olcek", String(this.sohbetOlcek));
    else kok.style.removeProperty("--sohbet-olcek");
    const ozel = ["--vurgu", "--vurgu-ustu", "--ton", "--ton-ustu"];
    if (this.vurgu === "ozel") {
      // Custom colour: tones are derived from it with color-mix, the text colour is picked by luminance.
      // Özel renk: tonlar color-mix ile ondan türetilir, yazı rengi parlaklığa göre seçilir.
      kok.style.setProperty("--vurgu", this.ozelRenk);
      kok.style.setProperty("--vurgu-ustu", okunakliUstRenk(this.ozelRenk));
      kok.style.setProperty("--ton", "color-mix(in srgb, var(--vurgu) 22%, var(--zemin))");
      kok.style.setProperty("--ton-ustu", "color-mix(in srgb, var(--vurgu) 28%, var(--yazi))");
    } else {
      for (const d of ozel) kok.style.removeProperty(d);
    }
  }
}
export const ayarlar = new Ayarlar();
