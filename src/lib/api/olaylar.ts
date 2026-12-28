// The ONLY place that calls listen(). Each backend event gets a typed subscription that returns an unsubscribe function.
// listen() çağrısının YAPILDIĞI TEK yer. Her arka uç olayının tipli bir aboneliği var; abonelikten çıkma fonksiyonu döner.
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AramaOlayi,
  DogrulamaDurumu,
  EsitlemeDurumu,
  GuncellemeIlerleme,
  MedyaIlerlemeOlayi,
  OdaListeFarki,
  OdaOzeti,
  SifrelemeDurumu,
  UygulamaIciBildirim,
  YaziyorGuncelleme,
  ZamanFark,
  ZamanGuncelleme,
  ZamanHazir,
} from "./tipler";
import type { EcAramaDurumu, YerelDurum, EcBitti, EcGelen } from "../arama-ec/tipler";

export const odalarGuncellendi = (isle: (odalar: OdaOzeti[]) => void): Promise<UnlistenFn> =>
  listen<OdaOzeti[]>("odalar-guncellendi", (e) => isle(e.payload));

/** Incremental room-list updates: only changed/removed rooms · Artımlı oda listesi güncellemeleri: yalnızca değişen/silinen odalar */
export const odalarFark = (isle: (fark: OdaListeFarki) => void): Promise<UnlistenFn> =>
  listen<OdaListeFarki>("odalar-fark", (e) => isle(e.payload));

/** The server no longer knows this device's session (signed out elsewhere). · Sunucu bu cihazın oturumunu artık tanımıyor (başka yerden çıkış yapıldı). */
export const oturumGecersiz = (isle: () => void): Promise<UnlistenFn> => listen("oturum-gecersiz", () => isle());

export const esitlemeDurumu = (isle: (d: EsitlemeDurumu) => void): Promise<UnlistenFn> =>
  listen<EsitlemeDurumu>("esitleme-durumu", (e) => isle(e.payload));

export const zamanGuncellendi = (isle: (g: ZamanGuncelleme) => void): Promise<UnlistenFn> =>
  listen<ZamanGuncelleme>("zaman-guncellendi", (e) => isle(e.payload));

/** Incremental timeline updates: ordered id list plus only new/changed items · Artımlı zaman çizelgesi güncellemeleri: sıralı kimlik listesi ve yalnızca yeni/değişen öğeler */
export const zamanFark = (isle: (fark: ZamanFark) => void): Promise<UnlistenFn> =>
  listen<ZamanFark>("zaman-fark", (e) => isle(e.payload));

export const zamanHazir = (isle: (g: ZamanHazir) => void): Promise<UnlistenFn> =>
  listen<ZamanHazir>("zaman-hazir", (e) => isle(e.payload));

export const aramaOlayi = (isle: (o: AramaOlayi) => void): Promise<UnlistenFn> =>
  listen<AramaOlayi>("arama-olayi", (e) => isle(e.payload));

export const sifrelemeDurumuOlayi = (isle: (d: SifrelemeDurumu) => void): Promise<UnlistenFn> =>
  listen<SifrelemeDurumu>("sifreleme-durumu", (e) => isle(e.payload));

export const dogrulamaGuncellendi = (isle: (d: DogrulamaDurumu) => void): Promise<UnlistenFn> =>
  listen<DogrulamaDurumu>("dogrulama-guncellendi", (e) => isle(e.payload));

export const medyaIlerleme = (isle: (o: MedyaIlerlemeOlayi) => void): Promise<UnlistenFn> =>
  listen<MedyaIlerlemeOlayi>("medya-ilerleme", (e) => isle(e.payload));

/** A message arrived in a room that is not open and the app is visible: show an in-app banner. · Açık olmayan odaya mesaj geldi ve uygulama görünür: uygulama içi şerit göster. */
export const uygulamaIciBildirim = (isle: (b: UygulamaIciBildirim) => void): Promise<UnlistenFn> =>
  listen<UygulamaIciBildirim>("uygulama-ici-bildirim", (e) => isle(e.payload));

/** An invitation or a request to join came, went or was answered: ask again (`istekleriAl`) · Bir davet ya da katılma isteği geldi, gitti ya da yanıtlandı: yeniden sor (`istekleriAl`) */
export const isteklerDegisti = (isle: () => void): Promise<UnlistenFn> => listen("istekler-degisti", () => isle());

/** Who is typing in a room changed · Bir odada kimlerin yazdığı değişti */
export const yaziyorGuncellendi = (isle: (g: YaziyorGuncelleme) => void): Promise<UnlistenFn> =>
  listen<YaziyorGuncelleme>("yaziyor-guncellendi", (e) => isle(e.payload));

// ---- Native calls · Yerel aramalar ----
export const yerelAramaDurumu = (isle: (d: YerelDurum) => void): Promise<UnlistenFn> => listen<YerelDurum>("yerel-arama", (e) => isle(e.payload));
export const yerelAramaSeviye = (isle: (s: number) => void): Promise<UnlistenFn> =>
  listen<number>("yerel-arama-seviye", (e) => isle(e.payload));

// ---- Element Call ----
export const ecGelen = (isle: (g: EcGelen) => void): Promise<UnlistenFn> => listen<EcGelen>("ec-gelen", (e) => isle(e.payload));
export const ecBitti = (isle: (b: EcBitti) => void): Promise<UnlistenFn> => listen<EcBitti>("ec-bitti", (e) => isle(e.payload));
export const ecAramaDurumu = (isle: (d: EcAramaDurumu) => void): Promise<UnlistenFn> =>
  listen<EcAramaDurumu>("ec-arama-durumu", (e) => isle(e.payload));
/** The in-app sign-up window was closed by hand (desktop). · Uygulama içi kayıt penceresi elle kapatıldı (masaüstü). */
export const kayitKapandi = (isle: () => void): Promise<UnlistenFn> => listen("kayit-kapandi", () => isle());

/** The sign-up page is done; carries the address it returned with (desktop). · Kayıt sayfası bitti; döndüğü adresi taşır (masaüstü). */
export const kayitDondu = (isle: (adres: string) => void): Promise<UnlistenFn> => listen<string>("kayit-dondu", (o) => isle(o.payload));

/** Download progress of an in-app update (`guncelleme-ilerleme`). · Uygulama içi güncelleme indirme ilerlemesi (`guncelleme-ilerleme`). */
export const guncellemeIlerlemesiniDinle = (isle: (o: GuncellemeIlerleme) => void): Promise<UnlistenFn> =>
  listen<GuncellemeIlerleme>("guncelleme-ilerleme", (e) => isle(e.payload));

/** Incoming Matrix link opened by the OS (desktop D-Bus Open / cold-start argv). · İşletim sisteminden gelen Matrix bağlantısı (masaüstü D-Bus Open). */
export const matrisBaglantiGeldi = (isle: (url: string) => void): Promise<UnlistenFn> =>
  listen<string>("rubychat-baglanti", (e) => isle(e.payload));

/** config.toml or a theme beside it was saved (`ayar-dosyasi-degisti`). · config.toml ya da yanındaki bir tema kaydedildi (`ayar-dosyasi-degisti`). */
export const ayarDosyasiDegisti = (isle: () => void): Promise<UnlistenFn> => listen("ayar-dosyasi-degisti", () => isle());

/** Linux: something with addresses came over the window; are they files? · Linux: pencerenin üstüne adres taşıyan bir şey geldi; dosya mı? */
export const dosyaSurukleniyor = (isle: (dosya: boolean) => void): Promise<UnlistenFn> =>
  listen<boolean>("dosya-surukleniyor", (e) => isle(e.payload));
