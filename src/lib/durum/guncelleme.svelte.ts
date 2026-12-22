// In-app update store: checks GitHub Releases, handles Android unknown-sources permission and return resume,
// streams download progress, verifies SHA-256 (in Rust), then installs. A command is shown only where the system gives the app no way to do it.
// Uygulama içi güncelleme deposu: GitHub Releases'ı denetler, Android bilinmeyen kaynak izni ve dönüşünü yönetir,
// indirme ilerlemesini izler, SHA-256 doğrulamasını (Rust'ta) bekler, sonra kurar. Komut yalnızca sistem uygulamaya başka yol bırakmazsa gösterilir.
import type { UnlistenFn } from "@tauri-apps/api/event";
import {
  guncellemeDenetle,
  guncellemeIndir,
  guncellemeIptal,
  guncellemeIzinAc,
  guncellemeIzinVar,
  guncellemeKur,
  guncellemePortaldan,
  uygulamaSurumu,
} from "../api/komutlar";
import { guncellemeIlerlemesiniDinle } from "../api/olaylar";
import type { GuncellemeBilgisi, GuncellemeIlerleme, Hata, Varlik, YayimlananSurum } from "../api/tipler";
import { androidMi } from "../arama-ec/ses";
import { t } from "../i18n";
import { ilkNotSatiri, surumSirala } from "../surum";
import { bildirimMerkezi } from "./bildirimMerkezi.svelte";
import { tercihler } from "./tercihler.svelte";
import { ustBildirim } from "./ustBildirim.svelte";

export type GuncellemeDurumu = "bos" | "denetleniyor" | "guncel" | "var" | "izin" | "indiriliyor" | "dogrulaniyor" | "hazir" | "hata";

const SON_DENETIM_ANAHTARI = "rubychat.sonGuncellemeDenetimi";
const ILK_GECIKME_MS = 8_000;
const ARALIK_MS = 12 * 60 * 60 * 1000;

function sonDenetimOku(): number | null {
  try {
    const v = Number(localStorage.getItem(SON_DENETIM_ANAHTARI));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function sonDenetimYaz(ms: number) {
  try {
    localStorage.setItem(SON_DENETIM_ANAHTARI, String(ms));
  } catch {
    /* ignore · yoksay */
  }
}

function androidPlatform(): boolean {
  return androidMi() || /android/i.test(navigator.userAgent);
}

function hataMetni(e: unknown): string {
  const h = e as Partial<Hata> | undefined;
  // "GitHub HTTP 503" helps nobody; the other messages are written for people. · "GitHub HTTP 503" kimseye yaramaz; öteki iletiler insan için yazılmıştır.
  if (h?.tur !== "ag" && typeof h?.mesaj === "string" && h.mesaj.trim()) return h.mesaj;
  return h?.tur === "ag" ? t("guncelleme.ulasilamadi") : t("hata.diger");
}

class Guncelleme {
  durum = $state<GuncellemeDurumu>("bos");
  mevcutSurum = $state("");
  bilgi = $state<GuncellemeBilgisi | null>(null);
  ilerleme = $state<GuncellemeIlerleme>({ indirilen: 0, toplam: 0 });
  hata = $state<string | null>(null);
  sonDenetim = $state<number | null>(sonDenetimOku());
  indirilenYol = $state<string | null>(null);
  sayfaAcik = $state(false);

  #izinBirak: (() => void) | null = null;
  #izinDenetleniyor = false;
  /** The check that is running, and whether somebody waits for its answer · Süren denetim ve yanıtını bekleyen biri olup olmadığı */
  #denetim: Promise<void> | null = null;
  #elle = false;

  /** Android asks for a permission first and has its own installer screen. · Android önce izin ister ve kendi yükleme ekranı vardır. */
  readonly android = androidPlatform();
  /** Flatpak installs from its own address; betas are not there, only on GitHub. · Flatpak kendi adresinden kurar; betalar orada değil, yalnızca GitHub'da. */
  portaldan = $derived(this.bilgi?.paket === "flatpak" && !this.bilgi.yeni?.surum.includes("-"));
  /** The system asks for the password in its own window. · Sistem parolayı kendi penceresinde sorar. */
  parolali = $derived(this.bilgi?.paket === "deb" || this.bilgi?.paket === "rpm");
  /** This system left the app no way to install: the command is shown. · Bu sistem uygulamaya kurma yolu bırakmadı: komut gösterilir. */
  #yolYok = $state(false);
  komutla = $derived(this.#yolYok || (this.bilgi?.paket === "flatpak" && !this.portaldan));
  /** Somebody else's package: only its maker can update it. · Başkasının paketi: yalnızca yapan güncelleyebilir. */
  yabanci = $derived(this.bilgi?.paket === "diger");
  kuruluyor = $state(false);

  /** Beta releases stay forced on as long as the running build itself is a prerelease (contains "-"). · Çalışan sürüm ön sürüm ("-") olduğu sürece beta kapatılamaz. */
  betaZorunlu = $derived(this.mevcutSurum.includes("-"));

  /** Downloadable asset for the current platform · Bu platform için indirilebilir sürüm varlığı */
  varlik = $derived<Varlik | null>(this.bilgi?.yeni?.dosya ?? null);

  async surumYukle() {
    if (this.mevcutSurum) return;
    try {
      this.mevcutSurum = await uygulamaSurumu();
      this.#kuruluyaUydur();
    } catch {
      /* plain browser dev mode · sade tarayıcı geliştirme kipi */
    }
  }

  /** What was said about a version ends once it is installed: the notice in the bell, and "skipped". · Bir sürüm için söylenenler o kurulunca biter: zildeki bildirim ve "atlandı". */
  #kuruluyaUydur() {
    if (!this.mevcutSurum) return;
    bildirimMerkezi.guncellemeleriEsle(this.mevcutSurum, this.bilgi ? (this.bilgi.yeni?.surum ?? null) : undefined);
    const atlanan = tercihler.d.guncellemeAtlanan;
    if (atlanan && (surumSirala(atlanan, this.mevcutSurum) ?? 0) <= 0) this.atlananGeriAl();
  }

  /** Checks GitHub Releases. `elle = true` reports errors; automatic checks fail silently. A second call joins the one that is running. · GitHub Releases'ı denetler. `elle = true` hataları gösterir; otomatik denetim sessiz kalır. İkinci çağrı sürene katılır. */
  denetle(elle = false): Promise<void> {
    if (this.durum === "indiriliyor" || this.durum === "dogrulaniyor") return Promise.resolve();
    // Waiting for the permission or for the installer: an automatic check must not take that away. · İzin ya da yükleyici bekleniyor: otomatik denetim bunu elinden almamalı.
    if (!elle && (this.durum === "izin" || this.durum === "hazir")) return Promise.resolve();
    this.#elle ||= elle;
    return (this.#denetim ??= this.#denetle().finally(() => {
      this.#denetim = null;
      this.#elle = false;
    }));
  }

  async #denetle() {
    const oncekiDurum = this.durum;
    this.durum = "denetleniyor";
    this.hata = null;
    try {
      if (!this.mevcutSurum) await this.surumYukle();
      const b = await guncellemeDenetle(this.betaZorunlu || tercihler.d.guncellemeBeta);
      this.bilgi = b;
      this.mevcutSurum = b.mevcut;
      const simdi = Date.now();
      this.sonDenetim = simdi;
      sonDenetimYaz(simdi);
      this.#kuruluyaUydur();
      this.durum = b.yeni ? "var" : "guncel";
      if (b.yeni && (this.#elle || tercihler.d.guncellemeAtlanan !== b.yeni.surum)) this.#haberVer(b.mevcut, b.yeni);
    } catch (e) {
      if (this.#elle) {
        this.durum = "hata";
        this.hata = hataMetni(e);
      } else {
        this.durum = this.bilgi?.yeni ? "var" : oncekiDurum;
      }
    }
  }

  /** What is on offer depends on this, so it is asked again at once; a check that already runs still carries the old answer. · Sunulan sürüm buna bağlı olduğundan hemen yeniden sorulur; o an süren denetim hâlâ eski yanıtı taşır. */
  async betaYaz(v: boolean) {
    tercihler.yaz("guncellemeBeta", v);
    await this.#denetim;
    await this.denetle(true);
  }

  /** A version is announced once; after that its row in the bell and on the Me tab is enough. Whoever asked is already looking at the answer. · Bir sürüm bir kez duyurulur; sonrasında zildeki ve Ben sekmesindeki satırı yeter. Soran kişi yanıta zaten bakıyor. */
  #haberVer(mevcut: string, yeni: YayimlananSurum) {
    const id = `guncelleme:${yeni.surum}`;
    if (bildirimMerkezi.ogeler.some((o) => o.id === id)) return;
    bildirimMerkezi.ekle({
      id,
      tur: "guncelleme",
      baslik: t("guncelleme.yeniVar", { surum: yeni.surum }),
      metin: ilkNotSatiri(yeni.notlar) || t("guncelleme.bildirimMetin", { mevcut, yeni: yeni.surum }),
      baglam: t("bildirimMerkezi.guncellemeBaglam"),
      surum: yeni.surum,
      okundu: this.#elle,
    });
    if (!this.#elle) ustBildirim.guncellemeGoster(yeni.surum);
  }

  /** Starts automatic checks (8 s after login, then every 12 h) and returns a stop function. · Otomatik denetimi başlatır (girişten 8 sn sonra, sonra 12 saatte bir) ve durdurma işlevi döndürür. */
  otomatikBaslat(): () => void {
    void this.surumYukle();
    const ilk = setTimeout(() => {
      if (tercihler.d.guncellemeOtomatik) void this.denetle(false);
    }, ILK_GECIKME_MS);
    const dongu = setInterval(() => {
      if (tercihler.d.guncellemeOtomatik) void this.denetle(false);
    }, ARALIK_MS);
    return () => {
      clearTimeout(ilk);
      clearInterval(dongu);
      this.#izinIzlemeyiDurdur();
    };
  }

  sayfaAc() {
    this.sayfaAcik = true;
    if (ustBildirim.kart?.tur === "guncelleme") ustBildirim.kapat();
    void this.surumYukle();
    // Opened from an older notice, before anything was checked in this run: the page has nothing to show without asking. · Eski bir bildirimden, bu çalışmada henüz denetim yapılmadan açıldı: sormadan sayfada gösterilecek bir şey yok.
    if (!this.bilgi) void this.denetle(true);
  }

  sayfaKapat() {
    this.sayfaAcik = false;
    if (this.durum === "izin") {
      this.#izinIzlemeyiDurdur();
      this.durum = this.bilgi?.yeni ? "var" : "bos";
    }
  }

  /** Starts update installation: checks unknown-sources permission on Android first, then downloads and verifies. · Güncellemeyi başlatır: Android'de önce yükleme iznine bakar, sonra indirir ve doğrular. */
  async baslat() {
    if (this.durum === "indiriliyor" || this.durum === "dogrulaniyor") return;
    if (!this.bilgi) await this.denetle(true);
    // Up to date, or the check failed: the page says which. · Güncel ya da denetim başarısız: hangisi olduğunu sayfa söyler.
    if (!this.bilgi?.yeni) return;
    const v = this.varlik;
    if (!v) {
      this.durum = "hata";
      this.hata = t("guncelleme.varlikYok");
      return;
    }
    this.hata = null;
    if (this.android) {
      try {
        const izin = await guncellemeIzinVar();
        if (!izin) {
          this.durum = "izin";
          this.#izinIzle(v);
          return;
        }
      } catch (e) {
        this.durum = "hata";
        this.hata = hataMetni(e);
        return;
      }
    }
    await this.#indir(v);
  }

  async izinAc() {
    const v = this.varlik;
    if (v) this.#izinIzle(v);
    try {
      await guncellemeIzinAc();
    } catch (e) {
      this.#izinIzlemeyiDurdur();
      this.durum = "hata";
      this.hata = hataMetni(e);
    }
  }

  /** Watches app resume after opening Android settings so the download begins automatically once permission is granted. · Android ayarlarından dönüşü izler; izin verildiyse indirme kendiliğinden başlar. */
  #izinIzle(v: Varlik) {
    this.#izinIzlemeyiDurdur();
    const denetle = async () => {
      if (this.durum !== "izin" || document.hidden || this.#izinDenetleniyor) return;
      this.#izinDenetleniyor = true;
      try {
        const izin = await guncellemeIzinVar();
        if (izin && this.durum === "izin") {
          this.#izinIzlemeyiDurdur();
          await this.#indir(v);
        }
      } catch {
        /* stay on permission step · izin adımında kal */
      } finally {
        this.#izinDenetleniyor = false;
      }
    };
    const vis = () => {
      if (!document.hidden) void denetle();
    };
    const odak = () => void denetle();
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("focus", odak);
    this.#izinBirak = () => {
      document.removeEventListener("visibilitychange", vis);
      window.removeEventListener("focus", odak);
    };
  }

  #izinIzlemeyiDurdur() {
    this.#izinBirak?.();
    this.#izinBirak = null;
  }

  async #indir(v: Varlik) {
    this.#izinIzlemeyiDurdur();
    this.durum = "indiriliyor";
    this.hata = null;
    this.indirilenYol = null;
    this.#yolYok = false;
    this.ilerleme = { indirilen: 0, toplam: this.portaldan ? 100 : v.boyut };

    let dinlemeBirak: UnlistenFn | null = null;
    try {
      dinlemeBirak = await guncellemeIlerlemesiniDinle((o) => {
        const toplam = o.toplam > 0 ? o.toplam : v.boyut;
        this.ilerleme = { indirilen: o.indirilen, toplam };
        if (!this.portaldan && toplam > 0 && o.indirilen >= toplam && this.durum === "indiriliyor") {
          this.durum = "dogrulaniyor";
        }
      });

      if (this.portaldan) {
        this.#yolYok = (await guncellemePortaldan()) === "komutla";
        this.durum = "hazir";
        return;
      }
      const yol = await guncellemeIndir(v.url, v.ad, v.sha256);
      this.indirilenYol = yol;
      this.durum = "hazir";

      if (this.android) {
        await guncellemeKur(yol);
      }
    } catch (e) {
      const h = e as Partial<Hata> | undefined;
      if (h?.mesaj === "iptal") {
        this.durum = this.bilgi?.yeni ? "var" : "bos";
        this.hata = null;
      } else {
        this.durum = "hata";
        this.hata = hataMetni(e);
      }
    } finally {
      dinlemeBirak?.();
    }
  }

  /** Android: opens the installer again. Elsewhere the app closes here and the new version opens. · Android: yükleyiciyi yeniden açar. Başka yerde uygulama burada kapanır, yeni sürüm açılır. */
  async kur() {
    if (this.komutla || !(this.indirilenYol || this.portaldan) || this.kuruluyor) return;
    this.kuruluyor = true;
    try {
      // "vazgecildi": the button stays, for another try. · "vazgecildi": düğme yeniden denemek için durur.
      this.#yolYok = (await guncellemeKur(this.indirilenYol ?? "")) === "komutla";
    } catch (e) {
      this.durum = "hata";
      this.hata = hataMetni(e);
    } finally {
      this.kuruluyor = false;
    }
  }

  iptal() {
    this.#izinIzlemeyiDurdur();
    if (this.durum === "indiriliyor" || this.durum === "dogrulaniyor") {
      void guncellemeIptal().catch(() => {});
      return;
    }
    this.durum = this.bilgi?.yeni ? "var" : "bos";
    this.hata = null;
  }

  surumuAtla() {
    if (this.bilgi?.yeni) {
      tercihler.yaz("guncellemeAtlanan", this.bilgi.yeni.surum);
    }
    this.sayfaAcik = false;
  }

  atlananGeriAl() {
    tercihler.yaz("guncellemeAtlanan", null);
  }
}

export const guncelleme = new Guncelleme();
