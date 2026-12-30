// Device preferences that are not "appearance" (those live in ayarlar.svelte.ts): chat, notifications, haptics, link previews, photo quality.
// One JSON blob in localStorage; every key is validated on read so a bad/old value falls back to its default. Only options that are
// really wired somewhere are listed here (see the settings screens).
// Görünüm dışındaki cihaz tercihleri (görünüm ayarlar.svelte.ts'te): sohbet, bildirim, titreşim, bağlantı önizleme, fotoğraf kalitesi.
// localStorage'da tek JSON; her anahtar okunurken doğrulanır, bozuk/eski değer varsayılana düşer. Burada yalnızca gerçekten bir yere
// bağlanmış seçenekler var (ayar ekranlarına bak).
import { kilitli } from "../ayarDosyasi/kilit";
import type { MedyaKalitesi } from "../medya/resim";

/** Side-by-side layout in narrow windows: room strip instead of rail + list · Dar pencerede yan yana düzen: ray + liste yerine oda şeridi */
export type Kompakt = "otomatik" | "acik" | "kapali";
export type OnizlemeKipi = "hepsi" | "yt-gh" | "kapali";

export interface TercihDeger {
  titresim: boolean;
  saat24: boolean;
  enterGonder: boolean;
  /** Lines for people coming and going inside the chat (odaOlaylari.ts) · Sohbetin içinde gelen giden satırları (odaOlaylari.ts) */
  gelenGiden: boolean;
  /** The colours of the room's picture on its button in the chat header (OdaRengi.svelte) · Sohbetin üst çubuğundaki oda butonunda oda resminin renkleri (OdaRengi.svelte) */
  odaRenkleri: boolean;
  baglantiOnizleme: OnizlemeKipi;
  sifreliOnizle: boolean;
  resimKalitesi: MedyaKalitesi;
  /** Experimental: code files, ZIPs and GitHub repositories open in the app, read-only (dosyabak/) · Deneysel: kod dosyaları, ZIP'ler ve GitHub depoları uygulamada salt okunur açılır (dosyabak/) */
  dosyaBakisi: boolean;
  bildirimAcik: boolean;
  bildirimOnizleme: boolean;
  bildirimTitresim: boolean;
  /** The bell's panel shows messages whole instead of two lines · Zil paneli mesajları iki satır yerine bütün gösterir */
  bildirimTamMetin: boolean;
  /** keep the sync alive in the background (Android foreground service) · eşitlemeyi arka planda canlı tut (Android ön plan servisi) */
  arkaPlan: boolean;
  /** desktop: start hidden at login (autostart through the background portal) · masaüstü: oturum açılınca gizli başla (arka plan portalıyla otomatik başlatma) */
  acilistaBaslat: boolean;
  /** KLIPY API key for the GIF tab: stored on this device only, never committed · GIF sekmesi için KLIPY API anahtarı: yalnızca bu cihazda, asla commit'lenmez */
  klipyAnahtar: string;
  kompakt: Kompakt;
  /** Rail and list hidden with Ctrl+B (wide window) · Ray ve liste Ctrl+B ile gizli (geniş pencere) */
  listeGizli: boolean;
  /** The chats under "Sohbetler" on the compact strip are open · Kompakt şeritte "Sohbetler"in altındaki sohbetler açık */
  sohbetKlasoru: boolean;
  /** Right-side People panel open on desktop/tablet · Masaüstü/tablette sağdaki Kişiler paneli açık */
  kisilerPaneli: boolean;
  /** Explore fills the window; a chosen room opens over its right side · Keşfet pencereyi doldurur; seçilen oda sağ tarafının üstünde açılır */
  kesfetTam: boolean;
  /** The release's scenery on empty pages, the About card and the splash · Boş sayfalarda, Hakkında kartında ve açılışta sürümün manzarası */
  surumManzarasi: boolean;
  /** Where the theme brings its own scenery, that one stands there instead · Tema kendi manzarasını getiriyorsa onun yerine o durur */
  temaManzarasi: boolean;
  /** The theme whose scenery was offered last: each is offered once · Manzarası en son önerilen tema: her biri bir kez önerilir */
  manzaraSorulan: string;
  /** Explore shows whole descriptions in larger text · Keşfet açıklamaları kısaltmadan, daha büyük yazıyla gösterir */
  kesfetUzun: boolean;
  /** Modeless Ctrl keyboard shortcuts (lib/klavyeKisayol.svelte.ts) · Kipsiz Ctrl klavye kısayolları */
  ctrlKisayol: boolean;
  /** One-line shortcut hint strip above the composer when a message is selected · Mesaj seçiliyken yazma alanının üstünde tek satırlık kısayol ipucu */
  kisayolIpucuAcik: boolean;
  /** Check GitHub Releases automatically at start and every 12h · Açılışta ve 12 saatte bir GitHub Releases'ı otomatik denetle */
  guncellemeOtomatik: boolean;
  /** Offer beta releases too; a beta build gets them anyway · Beta sürümleri de sun; beta sürüm onları zaten alır */
  guncellemeBeta: boolean;
  /** Release version the user chose to skip until a newer one comes out · Kullanıcının yenisi çıkana dek atlamayı seçtiği sürüm */
  guncellemeAtlanan: string | null;
  /** First-run onboarding tour completed/skipped (always true when upgrading from an older version) · İlk kurulum tanıtım turu görüldü/geçildi (eski sürümden yükseltmede hep true) */
  turGoruldu: boolean;
  /** The raccoon still has to show the menus: set by the first run, cleared by the tour · Rakun menüleri daha gösterecek: ilk açılış koyar, tur kaldırır */
  gezdir: boolean;
  /** Setup report shown once automatically after the tour · Tur bitince kurulum raporu bir kez otomatik gösterildi */
  raporGosterildi: boolean;
  /** Official rubychat space card dismissed in Explore · Keşfet'teki resmi rubychat alanı kartı kapatıldı */
  rubychatKartiKapali: boolean;
  /** Strip EXIF/XMP/IPTC & video metadata on send (default on) · Gönderirken dosya üstverisini sil (varsayılan açık) */
  gizlilikUstveriSil: boolean;
  /** Replace real file names with neutral names like foto.jpg / video.mp4 / dosya.pdf (default on) · Gerçek dosya adlarını gizle (varsayılan açık) */
  gizlilikDosyaAdiGizle: boolean;
  /** Send read receipts as m.read.private so other members do not see them · Okundu bilgisini m.read.private ile gönder */
  gizlilikGizliOkundu: boolean;
  /** Do not send outgoing typing indicators · Giden yazıyor bildirimlerini kapat */
  gizlilikYaziyorKapat: boolean;
  /** Report presence as offline and avoid sharing last-seen · Çevrimiçi durumunu gizle */
  gizlilikCevrimiciGizle: boolean;
}

const VARSAYILAN: TercihDeger = {
  titresim: true, saat24: true, enterGonder: true, gelenGiden: true, odaRenkleri: true, baglantiOnizleme: "hepsi", sifreliOnizle: false, resimKalitesi: "standart", dosyaBakisi: false,
  bildirimAcik: true, bildirimOnizleme: true, bildirimTitresim: true, bildirimTamMetin: false, arkaPlan: true, acilistaBaslat: false,
  klipyAnahtar: "", kompakt: "otomatik", listeGizli: false, sohbetKlasoru: true, kisilerPaneli: false, kesfetTam: false, surumManzarasi: true, temaManzarasi: false, manzaraSorulan: "", kesfetUzun: false, ctrlKisayol: false, kisayolIpucuAcik: false,
  guncellemeOtomatik: true, guncellemeBeta: false, guncellemeAtlanan: null,
  turGoruldu: false, gezdir: false, raporGosterildi: false, rubychatKartiKapali: false,
  gizlilikUstveriSil: true, gizlilikDosyaAdiGizle: true, gizlilikGizliOkundu: false, gizlilikYaziyorKapat: false, gizlilikCevrimiciGizle: false,
};
const ANAHTAR = "rubychat.tercihler";

function oku(): TercihDeger {
  const g = { ...VARSAYILAN };
  try {
    const ham = localStorage.getItem(ANAHTAR);
    const h = JSON.parse(ham ?? "{}") as Record<string, unknown>;
    for (const k of ["titresim", "saat24", "enterGonder", "gelenGiden", "odaRenkleri", "sifreliOnizle", "dosyaBakisi", "bildirimAcik", "bildirimOnizleme", "bildirimTitresim", "bildirimTamMetin", "arkaPlan", "acilistaBaslat", "listeGizli", "sohbetKlasoru", "kisilerPaneli", "kesfetTam", "surumManzarasi", "temaManzarasi", "kesfetUzun", "ctrlKisayol", "kisayolIpucuAcik", "guncellemeOtomatik", "guncellemeBeta", "raporGosterildi", "gezdir", "rubychatKartiKapali", "gizlilikUstveriSil", "gizlilikDosyaAdiGizle", "gizlilikGizliOkundu", "gizlilikYaziyorKapat", "gizlilikCevrimiciGizle"] as const) {
      if (typeof h[k] === "boolean") g[k] = h[k] as boolean;
    }
    if (typeof h.turGoruldu === "boolean") {
      g.turGoruldu = h.turGoruldu;
    } else {
      // Upgrading from an earlier version (saved preferences or any existing rubychat.* storage key): skip the first-run tour.
      // Önceki bir sürümden yükseltme (kayıtlı tercih ya da herhangi bir rubychat.* anahtarı varsa): ilk kurulum turunu gösterme.
      let oncekiVar = ham !== null;
      if (!oncekiVar) {
        for (let i = 0; i < localStorage.length; i++) {
          const anahtar = localStorage.key(i);
          if (anahtar && anahtar.startsWith("rubychat.")) {
            oncekiVar = true;
            break;
          }
        }
      }
      if (oncekiVar) g.turGoruldu = true;
    }
    if (["hepsi", "yt-gh", "kapali"].includes(h.baglantiOnizleme as string)) g.baglantiOnizleme = h.baglantiOnizleme as OnizlemeKipi;
    if (["dusuk", "standart", "yuksek", "orijinal"].includes(h.resimKalitesi as string)) g.resimKalitesi = h.resimKalitesi as MedyaKalitesi;
    if (["otomatik", "acik", "kapali"].includes(h.kompakt as string)) g.kompakt = h.kompakt as Kompakt;
    if (typeof h.klipyAnahtar === "string" && h.klipyAnahtar.length < 200) g.klipyAnahtar = h.klipyAnahtar.trim();
    if (typeof h.manzaraSorulan === "string" && h.manzaraSorulan.length <= 64) g.manzaraSorulan = h.manzaraSorulan;
    if (typeof h.guncellemeAtlanan === "string" && h.guncellemeAtlanan.trim().length > 0 && h.guncellemeAtlanan.length < 64) {
      g.guncellemeAtlanan = h.guncellemeAtlanan.trim();
    } else if (h.guncellemeAtlanan === null) {
      g.guncellemeAtlanan = null;
    }
  } catch {
    /* blocked or corrupt storage: defaults · depolama engelli ya da bozuk: varsayılanlar */
  }
  return g;
}

class Tercihler {
  /** The person's own choices; only these are saved. `d` is them with the settings file's decisions on top.
   *  Kişinin kendi seçimleri; yalnızca bunlar saklanır. `d`, bunların üstünde ayar dosyasının kararlarıdır. */
  #kendi = oku();
  #dosya: Partial<TercihDeger> = {};
  d = $state<TercihDeger>({ ...this.#kendi });

  /** Without what the settings file decides · Ayar dosyasının kararları olmadan */
  get kendi(): Readonly<TercihDeger> {
    return this.#kendi;
  }

  /** Lays the settings file's decisions over the person's own · Ayar dosyasının kararlarını kişinin kendi seçimlerinin üstüne koyar */
  dosyaUygula(kararlar: Partial<TercihDeger>) {
    const degisen = new Set([...Object.keys(this.#dosya), ...Object.keys(kararlar)]) as Set<keyof TercihDeger>;
    this.#dosya = kararlar;
    for (const k of degisen) this.d[k] = (kararlar[k] ?? this.#kendi[k]) as never;
  }

  yaz<K extends keyof TercihDeger>(anahtar: K, deger: TercihDeger[K]) {
    if (kilitli(`tercih.${anahtar}`)) return;
    this.#kendi[anahtar] = deger;
    this.d[anahtar] = deger;
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify(this.#kendi));
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
  }
}
export const tercihler = new Tercihler();
