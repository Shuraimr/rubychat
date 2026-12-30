// Lazily loaded screens. The app was ONE 1.3 MB script, so every start parsed all settings pages, the call screen, the tour... even
// though most sessions never open them. Each screen named here becomes its own small file (Vite splits at `import()`), loaded the first
// time it is needed and then kept. A quiet preload shortly after start makes even that first opening instant on most machines.
// Tembel yüklenen ekranlar. Uygulama TEK bir 1,3 MB'lık betikti; çoğu oturum hiç açmasa da her açılış bütün ayar sayfalarını, arama
// ekranını, turu... ayrıştırıyordu. Burada adı geçen her ekran kendi küçük dosyası olur (Vite `import()`'ta böler), ilk gerektiğinde
// yüklenir ve sonra tutulur. Açılıştan kısa süre sonra sessiz bir ön yükleme, çoğu makinede o ilk açılışı da anında yapar.
import type { Component, ComponentProps } from "svelte";
import { SvelteMap } from "svelte/reactivity";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Modul = { default: Component<any> };

const tablo = {
  // Ben (settings) and its sub-pages · Ben (ayarlar) ve alt sayfaları
  ben: () => import("./ekranlar/Ben.svelte"),
  gorunum: () => import("./ekranlar/Gorunum.svelte"),
  temalar: () => import("./ekranlar/Temalar.svelte"),
  temaVitrini: () => import("./bilesenler/TemaVitrini.svelte"),
  sohbet: () => import("./ekranlar/SohbetAyarlari.svelte"),
  aramaAyar: () => import("./ekranlar/AramaAyarlari.svelte"),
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
  gezdirme: () => import("./bilesenler/Gezdirme.svelte"),
  klavyeYardim: () => import("./bilesenler/KlavyeYardim.svelte"),
  dosyaBakisi: () => import("./dosyabak/DosyaBakisi.svelte"),
  odaPaleti: () => import("./bilesenler/OdaPaleti.svelte"),
  // Layers opened on top of a page (TembelKatman.svelte): a start needs none of them, and the emoji table alone is 150 KB.
  // Sayfanın üstüne açılan katmanlar (TembelKatman.svelte): açılışın hiçbirine ihtiyacı yok; yalnızca emoji tablosu 150 KB.
  emojiPaneli: () => import("./bilesenler/EmojiPaneli.svelte"),
  emojiSayfasi: () => import("./bilesenler/EmojiSayfasi.svelte"),
  odaBilgisi: () => import("./ekranlar/OdaBilgisi.svelte"),
  uyeler: () => import("./ekranlar/Uyeler.svelte"),
  mesajBilgisi: () => import("./bilesenler/MesajBilgisi.svelte"),
  ilet: () => import("./bilesenler/IletSayfasi.svelte"),
  ozellestir: () => import("./bilesenler/OzellestirSayfasi.svelte"),
  davetEt: () => import("./bilesenler/DavetEt.svelte"),
  sikayet: () => import("./bilesenler/SikayetSayfasi.svelte"),
  kamera: () => import("./medya/KameraCekim.svelte"),
  medyaAkisi: () => import("./medya/MedyaAkisi.svelte"),
  goruntuleyici: () => import("./medya/Goruntuleyici.svelte"),
  kesfet: () => import("./bilesenler/OdaKesfet.svelte"),
  odaOnizleme: () => import("./bilesenler/OdaOnizlemeSayfasi.svelte"),
  yerelArama: () => import("./arama-ec/YerelArama.svelte"),
  sifreleme: () => import("./bilesenler/SifrelemeKatmani.svelte"),
  guncelleme: () => import("./bilesenler/GuncellemeSayfasi.svelte"),
  kurulumRaporu: () => import("./bilesenler/KurulumRaporu.svelte"),
} satisfies Record<string, () => Promise<Modul>>;

export type TembelAd = keyof typeof tablo;
/** Props of the component behind a name, so a lazy use is type-checked like a direct one · Adın arkasındaki bileşenin özellikleri; tembel kullanım da doğrudan kullanım gibi denetlenir */
export type TembelOzellik<A extends TembelAd> = Ozellik<ComponentProps<Awaited<ReturnType<(typeof tablo)[A]>>["default"]>>;
// Svelte types "takes no props" as an index of `never`, which would refuse `ad` as well · Svelte "özellik almaz"ı `never` diziniyle yazar; o, `ad`ı da reddederdi
type Ozellik<P> = string extends keyof P ? object : P;

// Reactive: a layer waiting for its file appears by itself when the file is in. · Reaktif: dosyasını bekleyen katman, dosya gelince kendiliğinden belirir.
const hazir = new SvelteMap<TembelAd, Modul>();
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
