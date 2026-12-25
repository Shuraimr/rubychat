// Lazily loaded screens. The app was ONE 1.3 MB script, so every start parsed all settings pages, the call screen, the tour... even
// though most sessions never open them. Each screen named here becomes its own small file (Vite splits at `import()`), loaded the first
// time it is needed and then kept. A quiet preload shortly after start makes even that first opening instant on most machines.
// Tembel yüklenen ekranlar. Uygulama TEK bir 1,3 MB'lık betikti; çoğu oturum hiç açmasa da her açılış bütün ayar sayfalarını, arama
// ekranını, turu... ayrıştırıyordu. Burada adı geçen her ekran kendi küçük dosyası olur (Vite `import()`'ta böler), ilk gerektiğinde
// yüklenir ve sonra tutulur. Açılıştan kısa süre sonra sessiz bir ön yükleme, çoğu makinede o ilk açılışı da anında yapar.
import type { Component } from "svelte";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Modul = { default: Component<any> };

const tablo = {
  // Ben (settings) and its sub-pages · Ben (ayarlar) ve alt sayfaları
  ben: () => import("./ekranlar/Ben.svelte"),
  gorunum: () => import("./ekranlar/Gorunum.svelte"),
  sohbet: () => import("./ekranlar/SohbetAyarlari.svelte"),
  bildirimler: () => import("./ekranlar/BildirimAyarlari.svelte"),
  klavye: () => import("./ekranlar/KlavyeAyarlari.svelte"),
  gizlilik: () => import("./ekranlar/GizlilikAyarlari.svelte"),
  guncellemeler: () => import("./ekranlar/Guncellemeler.svelte"),
  hakkinda: () => import("./ekranlar/Hakkinda.svelte"),
  profil: () => import("./ekranlar/ProfilDuzenle.svelte"),
  hesap: () => import("./ekranlar/Hesap.svelte"),
  guvenlik: () => import("./ekranlar/Guvenlik.svelte"),
  // Rarely opened screens · Seyrek açılan ekranlar
  odaAyarlari: () => import("./ekranlar/OdaAyarlari.svelte"),
  arama: () => import("./ekranlar/Arama.svelte"),
  tur: () => import("./bilesenler/Tur.svelte"),
  klavyeYardim: () => import("./bilesenler/KlavyeYardim.svelte"),
  dosyaBakisi: () => import("./dosyabak/DosyaBakisi.svelte"),
  odaPaleti: () => import("./bilesenler/OdaPaleti.svelte"),
} satisfies Record<string, () => Promise<Modul>>;

export type TembelAd = keyof typeof tablo;

const hazir = new Map<TembelAd, Modul>();
const yolda = new Map<TembelAd, Promise<Modul>>();

/** Already loaded? Lets the caller draw in the SAME frame (no skeleton flash) · Zaten yüklü mü? Çağıranın AYNI karede çizmesini sağlar (iskelet titremesi yok) */
export function tembelHazir(ad: TembelAd): Modul | undefined {
  return hazir.get(ad);
}

/** Loads once, every later call gets the same promise · Bir kez yükler, sonraki her çağrı aynı sözü alır */
export function tembelYukle(ad: TembelAd): Promise<Modul> {
  const var_ = yolda.get(ad);
  if (var_) return var_;
  const s = (tablo[ad]() as Promise<Modul>).then(
    (m) => {
      hazir.set(ad, m);
      return m;
    },
    (e) => {
      // A failed load may be retried (e.g. the file was being replaced by an update). · Başarısız yükleme yeniden denenebilir (ör. dosya güncellemeyle değişiyordu).
      yolda.delete(ad);
      throw e;
    },
  );
  yolda.set(ad, s);
  return s;
}

/** Preloads the given screens one at a time while the app is idle, so they never compete with real work.
 *  Verilen ekranları uygulama boştayken birer birer ön yükler; gerçek işle hiç yarışmazlar. */
export function bostaOnYukle(adlar: TembelAd[], gecikmeMs = 2000) {
  // WebKitGTK has no requestIdleCallback; a short timeout is the fallback. · WebKitGTK'de requestIdleCallback yok; yedek kısa bir zamanlayıcı.
  const bosta = (f: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 50));
  let i = 0;
  const sonraki = () => {
    const ad = adlar[i++];
    if (!ad) return;
    bosta(() => void tembelYukle(ad).catch(() => {}).finally(sonraki));
  };
  setTimeout(sonraki, gecikmeMs);
}
