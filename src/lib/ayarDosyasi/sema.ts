// The settings file, described once: every line config.toml may hold, which store it belongs to and what it may say. Reading the file, its example
// and the messages about mistakes all come from this list, so a new setting is one new line here. Names in the file are English and stay what they
// are: renaming one would silently undo it in everybody's file.
// Never in here: passwords, tokens, keys (the KLIPY key too), and nothing that would let a file run code or load an address.
// Ayar dosyası tek yerde anlatılır: config.toml'da olabilecek her satır, hangi depoya ait olduğu ve ne diyebileceği. Dosyayı okumak, örneği ve
// yanlış iletileri bu listeden çıkar; yeni bir ayar burada tek satırdır. Dosyadaki adlar İngilizcedir ve değişmez: birinin adını değiştirmek onu
// herkesin dosyasında sessizce geri alırdı.
// Buraya asla girmeyenler: parola, belirteç, anahtar (KLIPY anahtarı da) ve bir dosyanın kod çalıştırmasına ya da adres yüklemesine yol açacak şeyler.
import type { Anahtar } from "../i18n";
import type { ayarlar } from "../durum/ayarlar.svelte";
import type { TercihDeger } from "../durum/tercihler.svelte";
import type { OdaGorunumu } from "../durum/sohbetGorunum.svelte";
import { karsitlik, okunakliUstRenk } from "../renk";
import { komboOku, type Kombo } from "./kisayol.svelte";
import { tomlOku, type TomlDeger, type TomlHataTuru } from "./toml";

type Gorunum = Pick<typeof ayarlar, "tema" | "amoled" | "panelSaydamlik" | "panelBirlesim" | "kose" | "vurgu" | "ozelRenk" | "yaziTipi" | "yaziBoyutu" | "azAnimasyon" | "yogunluk" | "mesajBicimi" | "bulanik" | "cam" | "sohbetOlcek" | "gurultuEngelleme">;
/** What the file decides, store by store; everything else stays the person's own choice · Dosyanın karar verdikleri, depo depo; gerisi kişinin kendi seçimi kalır */
export interface Kararlar {
  gorunum: Partial<Gorunum>;
  tercih: Partial<TercihDeger>;
  sohbet: Partial<OdaGorunumu>;
}
type Depo = keyof Kararlar;

type Tur =
  | { t: "evet" }
  /** Word in the file → our value · Dosyadaki sözcük → bizim değerimiz */
  | { t: "secim"; s: Readonly<Record<string, string | boolean>> }
  | { t: "sayi"; en: number; cok: number }
  | { t: "vurgu" }
  | { t: "tema" };

export interface Ayar {
  yol: string;
  depo: Depo;
  alan: string;
  ad: Anahtar;
  tur: Tur;
  /** Only for what protects the person: our values from the safest on. The file may make these stricter, never looser than the person's own choice:
   *  a file copied from somewhere must not quietly switch a protection off.
   *  Yalnızca kişiyi koruyanlarda: değerlerimiz, en güvenliden başlayarak. Dosya bunları sıkılaştırabilir, kişinin kendi seçiminden gevşek yapamaz:
   *  bir yerden kopyalanan dosya bir korumayı sessizce kapatmamalı. */
  koruma?: readonly unknown[];
}

const VURGULAR = { sapphire: "safir", emerald: "zumrut", amber: "kehribar", amethyst: "ametist", ruby: "yakut" } as const;
const TEMALAR = { system: "sistem", dark: "koyu", light: "acik" } as const;
const evet: Tur = { t: "evet" };
const secim = (s: Record<string, string | boolean>): Tur => ({ t: "secim", s });

export const AYARLAR: readonly Ayar[] = [
  { yol: "appearance.theme", depo: "gorunum", alan: "tema", ad: "gorunum.tema", tur: { t: "tema" } },
  { yol: "appearance.accent", depo: "gorunum", alan: "vurgu", ad: "gorunum.vurgu", tur: { t: "vurgu" } },
  { yol: "appearance.black", depo: "gorunum", alan: "amoled", ad: "gorunum.amoled", tur: evet },
  { yol: "appearance.corners", depo: "gorunum", alan: "kose", ad: "gorunum.kose", tur: secim({ sharp: "koseli", soft: "yumusak", round: "yuvarlak" }) },
  { yol: "appearance.panels", depo: "gorunum", alan: "panelBirlesim", ad: "gorunum.panelBirlesim", tur: secim({ joined: "bitisik", separate: "ayrik" }) },
  { yol: "appearance.transparency", depo: "gorunum", alan: "panelSaydamlik", ad: "gorunum.panelSaydam", tur: secim({ off: "kapali", light: "hafif", strong: "belirgin" }) },
  { yol: "appearance.blur", depo: "gorunum", alan: "bulanik", ad: "gorunum.bulanik", tur: evet },
  { yol: "appearance.glass", depo: "gorunum", alan: "cam", ad: "gorunum.cam", tur: evet },
  { yol: "appearance.font", depo: "gorunum", alan: "yaziTipi", ad: "gorunum.yaziTipi", tur: secim({ inter: "inter", system: "sistem", atkinson: "atkinson", maple: "maple" }) },
  { yol: "appearance.text_size", depo: "gorunum", alan: "yaziBoyutu", ad: "gorunum.yaziBoyutu", tur: secim({ small: "kucuk", normal: "normal", large: "buyuk" }) },
  { yol: "appearance.density", depo: "gorunum", alan: "yogunluk", ad: "gorunum.yogunluk", tur: secim({ comfortable: "rahat", default: "varsayilan", compact: "kompakt" }) },
  { yol: "appearance.chat_zoom", depo: "gorunum", alan: "sohbetOlcek", ad: "gorunum.sohbetBoyutu", tur: { t: "sayi", en: 0.8, cok: 1.5 } },
  { yol: "appearance.narrow_layout", depo: "tercih", alan: "kompakt", ad: "klavye.kompakt", tur: secim({ auto: "otomatik", on: "acik", off: "kapali" }) },
  { yol: "appearance.scenery", depo: "tercih", alan: "surumManzarasi", ad: "gorunum.manzara", tur: evet },
  { yol: "appearance.theme_scenery", depo: "tercih", alan: "temaManzarasi", ad: "gorunum.manzaraTema", tur: evet },
  { yol: "appearance.animations", depo: "gorunum", alan: "azAnimasyon", ad: "gorunum.animasyon", tur: secim({ system: "sistem", reduced: "acik" }) },
  { yol: "appearance.clock", depo: "tercih", alan: "saat24", ad: "ayar.saatBicimi", tur: secim({ "24h": true, "12h": false }) },

  { yol: "chat.messages", depo: "gorunum", alan: "mesajBicimi", ad: "gorunum.mesajBicimi", tur: secim({ bubbles: "balon", flat: "duz" }) },
  { yol: "chat.background", depo: "sohbet", alan: "zemin", ad: "ozellestir.arkaPlan", tur: secim({ default: "varsayilan", black: "amoled", blue: "mavi", green: "yesil", purple: "mor", red: "kirmizi", sand: "kum", gray: "gri" }) },
  { yol: "chat.text_scale", depo: "sohbet", alan: "yazi", ad: "ozellestir.yazi", tur: { t: "sayi", en: 0.85, cok: 1.3 } },
  { yol: "chat.enter_sends", depo: "tercih", alan: "enterGonder", ad: "ayar.enter", tur: evet },
  { yol: "chat.joins_and_leaves", depo: "tercih", alan: "gelenGiden", ad: "ayar.gelenGiden", tur: evet },
  { yol: "chat.room_colors", depo: "tercih", alan: "odaRenkleri", ad: "ayar.odaRenkleri", tur: evet },
  { yol: "chat.link_previews", depo: "tercih", alan: "baglantiOnizleme", ad: "ayar.onizleme", koruma: ["kapali", "yt-gh", "hepsi"], tur: secim({ all: "hepsi", "youtube-github": "yt-gh", off: "kapali" }) },
  { yol: "chat.previews_in_encrypted", depo: "tercih", alan: "sifreliOnizle", ad: "ayar.sifreliOnizle", koruma: [false, true], tur: evet },
  { yol: "chat.media_quality", depo: "tercih", alan: "resimKalitesi", ad: "ayar.kalite", tur: secim({ low: "dusuk", standard: "standart", high: "yuksek", original: "orijinal" }) },
  { yol: "chat.open_files_in_app", depo: "tercih", alan: "dosyaBakisi", ad: "ayar.dosyaBakisi", tur: evet },
  { yol: "chat.noise_suppression", depo: "gorunum", alan: "gurultuEngelleme", ad: "yerel.gurultu", tur: evet },

  { yol: "notifications.enabled", depo: "tercih", alan: "bildirimAcik", ad: "ayar.bildirimAcik", tur: evet },
  { yol: "notifications.show_message", depo: "tercih", alan: "bildirimOnizleme", ad: "ayar.bildirimOnizleme", koruma: [false, true], tur: evet },

  { yol: "privacy.strip_metadata", depo: "tercih", alan: "gizlilikUstveriSil", ad: "gizlilik.ustveriSil", koruma: [true, false], tur: evet },
  { yol: "privacy.hide_file_names", depo: "tercih", alan: "gizlilikDosyaAdiGizle", ad: "gizlilik.dosyaAdiGizle", koruma: [true, false], tur: evet },
  { yol: "privacy.private_receipts", depo: "tercih", alan: "gizlilikGizliOkundu", ad: "gizlilik.gizliOkundu", koruma: [true, false], tur: evet },
  { yol: "privacy.hide_typing", depo: "tercih", alan: "gizlilikYaziyorKapat", ad: "gizlilik.yaziyorKapat", koruma: [true, false], tur: evet },
  { yol: "privacy.hide_online", depo: "tercih", alan: "gizlilikCevrimiciGizle", ad: "gizlilik.cevrimiciGizle", koruma: [true, false], tur: evet },

  { yol: "updates.check", depo: "tercih", alan: "guncellemeOtomatik", ad: "guncelleme.otomatik", koruma: [true, false], tur: evet },

  { yol: "keys.vim", depo: "tercih", alan: "ctrlKisayol", ad: "klavye.vimBaslik", tur: evet },
  { yol: "keys.hints", depo: "tercih", alan: "kisayolIpucuAcik", ad: "klavye.ipucu", tur: evet },
];

/** [keys]: name → command in klavyeKisayol.svelte.ts and the key it has by itself. Moving about (Ctrl+J, K, H, L) is not here: menus and lists use the
 *  same keys on their own, a changed one would hold in some places only.
 *  [keys]: ad → klavyeKisayol.svelte.ts'teki komut ve kendi tuşu. Gezinme (Ctrl+J, K, H, L) burada yok: menüler ve listeler aynı tuşları kendileri de
 *  kullanır, değişen tuş yalnızca bazı yerlerde geçerli olurdu. */
export const KISAYOLLAR: Readonly<Record<string, { id: string; tus: string; ad: Anahtar }>> = {
  search: { id: "palet", tus: "Ctrl+Space", ad: "klavye.kPalet" },
  toggle_list: { id: "liste", tus: "Ctrl+B", ad: "klavye.kListe" },
  toggle_people: { id: "kisilerPaneli", tus: "Ctrl+Shift+L", ad: "klavye.kKisiler" },
  next_chat: { id: "sonrakiOda", tus: "Ctrl+Shift+J", ad: "klavye.kSonrakiOda" },
  previous_chat: { id: "oncekiOda", tus: "Ctrl+Shift+K", ad: "klavye.kOncekiOda" },
  find_in_chat: { id: "ara", tus: "Ctrl+F", ad: "klavye.kAra" },
  newest_message: { id: "enYeni", tus: "Ctrl+G", ad: "klavye.kEnYeni" },
  jump_back: { id: "geriDon", tus: "Ctrl+O", ad: "klavye.kGeriDon" },
  jump_forward: { id: "ileriGit", tus: "Ctrl+I", ad: "klavye.kIleriGit" },
  help: { id: "yardim", tus: "Ctrl+/", ad: "klavye.kYardim" },
  reply: { id: "yanitla", tus: "Ctrl+R", ad: "klavye.kYanit" },
  react: { id: "tepki", tus: "Ctrl+T", ad: "klavye.kTepki" },
  copy: { id: "kopyala", tus: "Ctrl+Y", ad: "klavye.kKopya" },
  edit: { id: "duzenle", tus: "Ctrl+E", ad: "klavye.kDuzenle" },
  pin: { id: "sabitle", tus: "Ctrl+S", ad: "klavye.kSabitle" },
  forward: { id: "ilet", tus: "Ctrl+Shift+F", ad: "klavye.kIlet" },
  profile: { id: "profil", tus: "Ctrl+P", ad: "klavye.kProfil" },
  delete: { id: "sil", tus: "Ctrl+Shift+D", ad: "klavye.kSil" },
  message_menu: { id: "menu", tus: "Ctrl+Enter", ad: "klavye.kMenu" },
};

/** [colors] of a theme file → the tokens it sets · Tema dosyasının [colors] bölümü → verdiği değişkenler */
export const RENKLER: Readonly<Record<string, readonly string[]>> = {
  background: ["--zemin"],
  sidebar: ["--yuzey-1"],
  card: ["--yuzey-2"],
  raised: ["--yuzey-3", "--yuzey-ust"],
  border: ["--kenar"],
  border_soft: ["--kenar-ince"],
  text: ["--yazi"],
  text_soft: ["--yazi-2"],
  error: ["--hata"],
  success: ["--cozum"],
  warning: ["--bekliyor"],
  accent: [],
};

/** [colors] a theme may leave out: without them they follow the twelve above · Temanın yazmayabileceği [colors]: yazılmazsa yukarıdaki on ikiyi izler */
export const EK_RENKLER: Readonly<Record<string, readonly string[]>> = {
  my_bubble: ["--giden-dolgu"],
  my_bubble_text: ["--giden-yazi"],
  other_bubble: ["--gelen-dolgu"],
  // Regions that may wear a colour of their own (styles/bolge.css) · Kendi rengini giyebilen bölgeler (styles/bolge.css)
  rail: ["--cubuk"],
  list: ["--liste-zemin"],
  header: ["--baslik-zemin"],
  chat: ["--sohbet-tema"],
  selected: ["--secili"],
};
/** Regions whose words may need another colour than the page's; the app picks it, so no theme can make them unreadable.
 *  Yazısı sayfanınkinden başka bir renk isteyebilecek bölgeler; rengi uygulama seçer, hiçbir tema onları okunmaz kılamaz. */
const YAZILI = ["--cubuk", "--baslik-zemin", "--secili"];

/** [look]: how the theme would like the app to be. Each is a line of config.toml under another roof, and that line goes before it.
 *  [look]: temanın uygulamayı nasıl görmek istediği. Her biri config.toml'daki bir satırın aynısıdır; o satır yazılmışsa o geçerlidir. */
const BICIM: Readonly<Record<string, string>> = {
  messages: "chat.messages",
  corners: "appearance.corners",
  panels: "appearance.panels",
  density: "appearance.density",
  transparency: "appearance.transparency",
  blur: "appearance.blur",
  glass: "appearance.glass",
  font: "appearance.font",
};

/** [scenery]: the sky behind the empty pages at the four times of the day, and what stands in it · [scenery]: boş sayfaların arkasındaki göğün günün dört vaktindeki rengi ve içindekiler */
const GOK = { sky_morning: "sabah", sky_day: "gun", sky_evening: "aksam", sky_night: "gece", sun: "gunes", moon: "ay" } as const;
export interface Katman {
  /** Drawing commands only, checked against CIZIM; it lands in a `d` attribute, never in markup · Yalnızca çizim komutları, CIZIM ile denetlenir; bir `d` özniteliğine girer, işaretlemeye asla */
  yol: string;
  renk: string;
  /** 0 = far, stands still … 5 = near, follows the pointer most · 0 = uzak, durur … 5 = yakın, imleci en çok izler */
  derinlik: number;
  /** The path is small and set down at each of these: x, y, size, turn · Yol küçüktür ve bunların her birine konur: x, y, boy, dönüş */
  yerler?: [number, number, number, number][];
}
export interface TemaManzarasi extends Partial<Record<(typeof GOK)[keyof typeof GOK], string>> {
  /** From the back to the front; empty = the release's own mountain in the theme's colours · Arkadan öne; boş = sürümün dağı, temanın renkleriyle */
  katmanlar: Katman[];
  /** [edge.name]: a drawing of its own, 620 x 800, standing on the near hill at the right edge of a whole page · [edge.ad]: bütün sayfanın sağ kenarında, yakın tepenin üstünde duran 620 x 800'lük ayrı çizim */
  kenar: Katman[];
}
const CIZIM = /^[MmLlHhVvCcSsQqTtAaZz0-9 ,.-]{4,6000}$/;
const EN_COK_KATMAN = 24;
const EN_COK_YER = 240;
/** "x y size turn, x y size turn, …"; null = not that · "x y boy dönüş, …"; null = öyle değil */
function yerleriOku(d: unknown): Katman["yerler"] | null {
  if (typeof d !== "string" || !/^[0-9 ,.-]{7,6000}$/.test(d)) return null;
  const l = d.split(",").map((s) => s.trim().split(/ +/).map(Number));
  return l.length <= EN_COK_YER && l.every((q) => q.length === 4 && q.every(Number.isFinite)) ? (l as Katman["yerler"]) : null;
}
/** [pattern]: one tile, 240 x 240, repeated behind the messages · [pattern]: mesajların arkasında yinelenen 240 x 240'lık tek karo */
export interface Desen {
  yol: string;
  renk: string;
  /** Its side on the screen, px · Ekrandaki kenarı, px */
  boy: number;
}

/** [particles]: small things that drift behind the messages and on the empty page (Parcaciklar.svelte) · [particles]: mesajların arkasında ve boş sayfada süzülen küçük şeyler (Parcaciklar.svelte) */
const HAREKET = { fall: "dusen", rise: "yukselen", twinkle: "parlayan" } as const;
export interface Parcacik {
  hareket: (typeof HAREKET)[keyof typeof HAREKET];
  /** Drawn in 24 x 24 · 24 x 24 içinde çizilir */
  yol: string;
  /** Drawn over it in a darker tone: a fold, a vein · Üstüne koyu tonda çizilen: kıvrım, damar */
  golge?: string;
  renkler: string[];
  adet: number;
  /** The nearest one's side, px · En yakındakinin kenarı, px */
  boy: number;
  /** Seconds from one edge to the other · Bir kenardan ötekine saniye */
  sure: number;
  /** Turns over as it goes, like a petal · Giderken yaprak gibi döner */
  takla: boolean;
  /** How far the wind carries it aside while it falls: 1 = as far as it falls, minus = to the left · Düşerken rüzgârın yana taşıması: 1 = düştüğü kadar, eksi = sola */
  ruzgar: number;
}
/** So that no theme turns the page into a storm, or keeps a phone busy · Hiçbir tema sayfayı fırtınaya çeviremesin, telefonu yormasın diye */
const PARCACIK_SINIRI = { count: ["adet", 1, 30], size: ["boy", 4, 40], seconds: ["sure", 6, 90], wind: ["ruzgar", -1, 1] } as const;

export interface Tarz {
  /** Shape of people's and rooms' pictures; null = the app's own · Kişi ve oda resimlerinin biçimi; null = uygulamanınki */
  avatar: "daire" | "yumusak" | "kare" | null;
  /** The room's own colours flow behind its name · Odanın kendi renkleri adının arkasında akar */
  odaRengi: boolean;
}
const AVATARLAR: Readonly<Record<string, Tarz["avatar"]>> = { circle: "daire", soft: "yumusak", square: "kare" };
export interface Tema {
  ad: string;
  manzara: TemaManzarasi | null;
  desen: Desen | null;
  parcacik: Parcacik | null;
  /** Style only a theme has; config.toml and Görünüm know nothing of it · Yalnızca temanın sahip olduğu tarz; config.toml ve Görünüm bunu bilmez */
  tarz: Tarz;
  /** CSS variables on <html>; names from RENKLER, values #RRGGBB, nothing else · <html> üzerindeki CSS değişkenleri; adlar RENKLER'den, değerler #RRGGBB */
  renkler: Record<string, string>;
}
export type HataTuru = TomlHataTuru | "bilinmeyen" | "deger" | "sayi" | "evet" | "temaYok" | "renk" | "tus" | "ayniTus" | "koruma" | "cizim";
export interface DosyaHatasi {
  dosya: string;
  satir: number;
  tur: HataTuru;
  ad: string;
  /** What it may be · Ne olabileceği */
  olur: string;
}
export interface Cozum extends Kararlar {
  tema: Tema | null;
  tuslar: Record<string, Kombo>;
  /** "gorunum.tema" → line, for the lock · "gorunum.tema" → satır, kilit için */
  satirlar: Map<string, number>;
  hatalar: DosyaHatasi[];
  /** The file with nothing but the lines that hold, each on its own line number: what is remembered for the next start. Comments, mistakes and
   *  whatever else somebody wrote into it are not copied anywhere.
   *  Dosyanın yalnızca geçerli satırları, her biri kendi satır numarasında: sonraki açılış için hatırlanan budur. Yorumlar, yanlışlar ve içine
   *  yazılmış başka ne varsa hiçbir yere kopyalanmaz. */
  ozet: string;
}

/** More would only make the list unreadable · Fazlası listeyi okunmaz kılardı */
const EN_COK_HATA = 50;
export const DOSYA = "config.toml";
const RENK = /^#[0-9a-f]{6}$/i;
const sozler = (o: object) => Object.keys(o).join(", ");

type Hal = "koyu" | "acik";
interface OkunanHal { tema: Tema; taban: Hal; vurgu: string | null; bicim: [Ayar, string | boolean][] }
/** What a theme promises, in one line · Temanın vaadi, tek satırda */
export interface Soz { tr: string; en: string }
interface Girdi { tam: string; yol: string; hal: Hal | null; deger: TomlDeger; satir: number }
const HALLER: Readonly<Record<string, Hal>> = { dark: "koyu", light: "acik" };

/** A theme is dark AND light: the file writes one half out (`base` says which) and the other as `[light.colors]`, `[dark.scenery.hill]`…, only where it
 *  differs. A file with no such section has one half.
 *  Bir tema hem koyu HEM açıktır: dosya bir hâli baştan sona yazar (hangisi olduğunu `base` söyler), ötekini `[light.colors]`, `[dark.scenery.hill]`…
 *  altında, yalnızca değiştiği yerde. Böyle bir bölümü olmayan dosyanın tek hâli vardır. */
function temaOku(ad: string, metin: string, hatalar: DosyaHatasi[]): { hal: OkunanHal; es: OkunanHal | null; zorunlu: string[]; soz: Soz | null } {
  const dosya = `themes/${ad}.toml`;
  const o = tomlOku(metin);
  for (const h of o.hatalar) hatalar.push({ dosya, ...h, olur: "" });
  let taban: Hal = "koyu";
  const zorunlu: string[] = [];
  const soz: Partial<Soz> = {};
  const girdiler: Girdi[] = [];
  for (const [tam, { deger, satir }] of o.degerler) {
    const hata = (olur: string) => hatalar.push({ dosya, satir, tur: "deger", ad: tam, olur });
    if (tam === "base") {
      if (deger === "dark" || deger === "light") taban = HALLER[deger];
      else hata("dark, light");
    } else if (tam === "required") {
      const olur = [...Object.keys(PARCA), ...Object.keys(BICIM)];
      for (const d of Array.isArray(deger) ? deger : [deger]) {
        if (typeof d !== "string" || !olur.includes(d)) hata(olur.join(", "));
        else zorunlu.push(PARCA[d] ?? AYARLAR.find((x) => x.yol === BICIM[d])!.alan);
      }
    } else if (tam === "about.tr" || tam === "about.en") {
      if (typeof deger === "string" && deger.length <= 60) soz[tam === "about.tr" ? "tr" : "en"] = deger;
      else hata("1 – 60");
    } else {
      const on = /^(dark|light)\./.exec(tam)?.[1];
      girdiler.push({ tam, yol: on ? tam.slice(on.length + 1) : tam, hal: on ? HALLER[on] : null, deger, satir });
    }
  }
  // The half's own lines come last, so they win; a mistake in the shared lines is told once · Hâlin kendi satırları sonda gelir, üstün olurlar; ortak satırdaki yanlış bir kez söylenir
  const halin = (h: Hal) => [...girdiler.filter((g) => !g.hal), ...girdiler.filter((g) => g.hal === h)];
  const oteki: Hal = taban === "koyu" ? "acik" : "koyu";
  const hal = halOku(ad, dosya, halin(taban), taban, hatalar, false);
  return { hal, es: girdiler.some((g) => g.hal === oteki) ? halOku(ad, dosya, halin(oteki), oteki, hatalar, true) : null, zorunlu, soz: soz.tr || soz.en ? { tr: soz.tr ?? soz.en!, en: soz.en ?? soz.tr! } : null };
}

function halOku(ad: string, dosya: string, girdiler: readonly Girdi[], taban: Hal, hatalar: DosyaHatasi[], yalnizKendi: boolean): OkunanHal {
  const renkler: Record<string, string> = {};
  let vurgu: string | null = null;
  const bicim = new Map<Ayar, string | boolean>();
  const tarz: Tarz = { avatar: null, odaRengi: true };
  const gok: Partial<TemaManzarasi> = {};
  // The two drawings are written alike: [scenery.name] and [edge.name] · İki çizim aynı biçimde yazılır: [scenery.ad] ve [edge.ad]
  const cizimler = { scenery: new Map<string, Partial<Katman>>(), edge: new Map<string, Partial<Katman>>() };
  const desen: Partial<Desen> = {};
  const parca: Partial<Parcacik> & { ikinci?: string } = {};
  for (const { tam, yol, hal, deger, satir } of girdiler) {
    const hata = (tur: HataTuru, olur = "") => {
      if (hal || !yalnizKendi) hatalar.push({ dosya, satir, tur, ad: tam, olur });
    };
    const [bolum, alan, ic, fazla] = yol.split(".");
    if (bolum === "look" && ic === undefined && Object.hasOwn(BICIM, alan ?? "")) {
      const a = AYARLAR.find((x) => x.yol === BICIM[alan])!;
      if (a.tur.t === "secim") {
        if (typeof deger === "string" && Object.hasOwn(a.tur.s, deger)) bicim.set(a, a.tur.s[deger]);
        else hata("deger", sozler(a.tur.s));
      } else if (typeof deger === "boolean") bicim.set(a, deger);
      else hata("evet", "true, false");
      continue;
    }
    if (bolum === "look" && ic === undefined && alan === "avatars") {
      if (typeof deger === "string" && Object.hasOwn(AVATARLAR, deger)) tarz.avatar = AVATARLAR[deger];
      else hata("deger", sozler(AVATARLAR));
      continue;
    }
    if (bolum === "look" && ic === undefined && alan === "room_colors") {
      if (typeof deger === "boolean") tarz.odaRengi = deger;
      else hata("evet", "true, false");
      continue;
    }
    if ((bolum === "scenery" || bolum === "edge") && ic !== undefined && fazla === undefined) {
      const katmanlar = cizimler[bolum];
      if (!katmanlar.has(alan) && katmanlar.size >= EN_COK_KATMAN) {
        hata("sayi", `0 – ${EN_COK_KATMAN}`);
        continue;
      }
      const k = katmanlar.get(alan) ?? {};
      katmanlar.set(alan, k);
      if (ic === "path") {
        if (typeof deger === "string" && CIZIM.test(deger)) k.yol = deger;
        else hata("cizim");
      } else if (ic === "color") {
        if (typeof deger === "string" && RENK.test(deger)) k.renk = deger;
        else hata("renk");
      } else if (ic === "depth") {
        if (typeof deger === "number" && deger >= 0 && deger <= 5) k.derinlik = deger;
        else hata("sayi", "0 – 5");
      } else if (ic === "at") {
        const y = yerleriOku(deger);
        if (y) k.yerler = y;
        else hata("cizim");
      } else hata("bilinmeyen");
      continue;
    }
    if (bolum === "pattern" && ic === undefined && (alan === "path" || alan === "color" || alan === "size")) {
      if (alan === "path") {
        if (typeof deger === "string" && CIZIM.test(deger)) desen.yol = deger;
        else hata("cizim");
      } else if (alan === "color") {
        if (typeof deger === "string" && RENK.test(deger)) desen.renk = deger;
        else hata("renk");
      } else if (typeof deger === "number" && deger >= 4 && deger <= 600) desen.boy = deger;
      else hata("sayi", "4 – 600");
      continue;
    }
    if (bolum === "particles" && ic === undefined) {
      if (alan === "motion") {
        if (typeof deger === "string" && Object.hasOwn(HAREKET, deger)) parca.hareket = HAREKET[deger as keyof typeof HAREKET];
        else hata("deger", sozler(HAREKET));
      } else if (alan === "path" || alan === "shade") {
        if (typeof deger === "string" && CIZIM.test(deger)) parca[alan === "path" ? "yol" : "golge"] = deger;
        else hata("cizim");
      } else if (alan === "color" || alan === "color2") {
        if (typeof deger !== "string" || !RENK.test(deger)) hata("renk");
        else if (alan === "color") parca.renkler = [deger];
        else parca.ikinci = deger;
      } else if (alan === "tumble") {
        if (typeof deger === "boolean") parca.takla = deger;
        else hata("evet", "true, false");
      } else if (Object.hasOwn(PARCACIK_SINIRI, alan ?? "")) {
        const [ad_, en, cok] = PARCACIK_SINIRI[alan as keyof typeof PARCACIK_SINIRI];
        if (typeof deger === "number" && deger >= en && deger <= cok) parca[ad_] = deger;
        else hata("sayi", `${en} – ${cok}`);
      } else hata("bilinmeyen");
      continue;
    }
    const gokMu = bolum === "scenery" && ic === undefined && Object.hasOwn(GOK, alan ?? "");
    const degiskenler = bolum !== "colors" || ic !== undefined ? undefined : Object.hasOwn(RENKLER, alan) ? RENKLER[alan] : Object.hasOwn(EK_RENKLER, alan) ? EK_RENKLER[alan] : undefined;
    if (!degiskenler && !gokMu) hata("bilinmeyen");
    else if (typeof deger !== "string" || !RENK.test(deger)) hata("renk");
    else if (gokMu) gok[GOK[alan as keyof typeof GOK]] = deger;
    else if (alan === "accent") vurgu = deger;
    else for (const d of degiskenler!) renkler[d] = deger;
  }
  // A layer without a drawing or a colour shows nothing · Çizimi ya da rengi olmayan katman bir şey göstermez
  const tamlar = (m: Map<string, Partial<Katman>>) => [...m.values()].filter((k) => k.yol && k.renk).map((k) => ({ derinlik: 0, ...k }) as Katman);
  const tam = tamlar(cizimler.scenery);
  const kenar = tamlar(cizimler.edge);
  const manzara = tam.length || kenar.length || Object.keys(gok).length ? { ...gok, katmanlar: tam, kenar } : null;
  // These two keep the theme's own text on them, so one it cannot be read on is left out · Bu ikisinin üstünde temanın kendi yazısı kalır; onun okunmadığı renk dışarıda kalır
  for (const d of ["--liste-zemin", "--sohbet-tema"]) if (renkler[d] && renkler["--yazi"] && karsitlik(renkler["--yazi"], renkler[d]) < 4.5) delete renkler[d];
  for (const d of YAZILI) if (renkler[d]) renkler[`${d}-yazi`] = renkler["--yazi"] && karsitlik(renkler["--yazi"], renkler[d]) >= 7 ? renkler["--yazi"] : okunakliUstRenk(renkler[d]);
  const { ikinci, ...p } = parca;
  const parcacik = p.yol && p.renkler ? { hareket: "dusen" as const, adet: 12, boy: 14, sure: 24, takla: false, ruzgar: 0, ...p, yol: p.yol, renkler: ikinci ? [...p.renkler, ikinci] : p.renkler } : null;
  return { tema: { ad, tarz, renkler, manzara, desen: desen.yol && desen.renk ? ({ boy: 240, ...desen } as Desen) : null, parcacik }, taban, vurgu, bicim: [...bicim] };
}

/** A theme for the gallery: from the store, or a file the person has picked · Galerinin teması: mağazadan ya da kişinin seçtiği dosyadan */
export interface MagazaTemasi {
  /** Its name in the store and in config.toml; of a picked file, the file's · Mağazadaki ve config.toml'daki adı; seçilen dosyada dosyanın adı */
  dosya: string;
  /** Picked by the person: nobody has looked at it · Kişi kendi seçti: kimse gözden geçirmedi */
  elden: boolean;
  ad: string;
  kim: string;
  lisans: string;
  acik: boolean;
  metin: string;
  soz: Soz | null;
  /** Base, accent and [look]: what lies over the person's own choices while it is installed · Taban, vurgu ve [look]: kuruluyken kişinin kendi seçimlerinin üstünde duranlar */
  gorunum: Partial<Gorunum>;
  /** `required`: what it would break without · `required`: onsuz bozulacakları */
  zorunlu: string[];
  tema: Tema;
  /** The same theme's other half: dark's light, light's dark; null = it has one half only · Aynı temanın öteki hâli: koyunun açığı, açığın koyusu; null = tek hâli var */
  es: MagazaTemasi | null;
}
/** The half that goes with a dark or a light app; a theme of one half has no choice · Koyu ya da açık uygulamaya uyan hâl; tek hâlli temanın seçeneği yoktur */
export const temaHali = (x: MagazaTemasi, acik: boolean): MagazaTemasi => (x.acik === acik ? x : (x.es ?? x));
/** The first line of every theme in the store says whose colours these are · Mağazadaki her temanın ilk satırı renklerin kime ait olduğunu söyler */
const KUNYE = /^# (.{1,60}?)(?: \([^)]*\))?\. Colours by (.{1,60}?), ([\w .-]{2,30})(?::|\s*$)/m;
/** What the person may take from a theme or leave: the lines of [look] under the app's names, and these four. Its colours are the theme itself.
 *  Kişinin temadan alabileceği ya da bırakabileceği şeyler: uygulamadaki adlarıyla [look] satırları ve bu dördü. Renkler temanın kendisidir. */
const PARCA: Readonly<Record<string, string>> = { regions: "bolge", pattern: "desen", particles: "parcacik", scenery: "manzara" };
const BOLGE = ["--cubuk", "--liste-zemin", "--baslik-zemin", "--secili"];
export function temaParcalari(x: MagazaTemasi): string[] {
  const { renkler, desen, parcacik, manzara } = x.tema;
  const olan = { bolge: BOLGE.some((d) => renkler[d]), desen: !!desen || !!renkler["--sohbet-tema"], parcacik: !!parcacik, manzara: !!manzara };
  return [...Object.entries(olan).filter(([, v]) => v).map(([p]) => p), ...Object.values(BICIM).map((yol) => AYARLAR.find((a) => a.yol === yol)!.alan).filter((a) => Object.hasOwn(x.gorunum, a))];
}
/** The theme without what was left out; the scenery has a switch of its own (`temaManzarasi`) · Bırakılanlar olmadan tema; manzaranın kendi anahtarı var (`temaManzarasi`) */
export function temaKirp(x: Tema, birakilan: readonly string[]): Tema {
  const atilan = [...(birakilan.includes("bolge") ? BOLGE : []), ...(birakilan.includes("desen") ? ["--sohbet-tema"] : [])];
  if (!atilan.length && !birakilan.includes("parcacik")) return x;
  return { ...x, parcacik: birakilan.includes("parcacik") ? null : x.parcacik, desen: birakilan.includes("desen") ? null : x.desen, renkler: Object.fromEntries(Object.entries(x.renkler).filter(([d]) => !atilan.some((a) => d === a || d === `${a}-yazi`))) };
}
/** As much as the app reads from a file, too · Uygulamanın dosyadan da okuduğu kadar (ayar_dosyasi.rs) */
export const EN_COK_TEMA = 64 * 1024;

function temaYap(dosya: string, metin: string, elden: boolean, hatalar: DosyaHatasi[]) {
  const o = temaOku(dosya, metin, hatalar);
  const kunye = KUNYE.exec(metin);
  const ad = kunye?.[1] ?? dosya;
  const yap = (h: OkunanHal): MagazaTemasi => {
    // With two halves dark or light stays the person's choice · İki hâli varsa koyu mu açık mı, kişinin seçimi olarak kalır
    const gorunum: Partial<Gorunum> = { ...(!o.es && { tema: h.taban }), ...(h.vurgu && { vurgu: "ozel" as const, ozelRenk: h.vurgu }) };
    for (const [a, deger] of h.bicim) (gorunum as Record<string, unknown>)[a.alan] = deger;
    return { dosya, elden, ad, kim: kunye?.[2] ?? "", lisans: kunye?.[3].trim() ?? "", acik: h.taban === "acik", metin, soz: o.soz, gorunum, zorunlu: o.zorunlu, tema: { ...h.tema, ad }, es: null };
  };
  const x = yap(o.hal);
  // Each knows the other, so either can be handed around · Her biri ötekini bilir; hangisi elden ele geçerse geçsin fark etmez
  if (o.es) (x.es = yap(o.es)).es = x;
  return x;
}

/** null = not a theme the app can show whole: too big, unsigned or with a colour missing. Lines a newer app would know are only skipped.
 *  null = uygulamanın eksiksiz gösterebileceği bir tema değil: çok büyük, künyesiz ya da bir rengi eksik. Daha yeni bir uygulamanın bileceği satırlar yalnızca atlanır. */
export function magazaTemasi(dosya: string, metin: string): MagazaTemasi | null {
  if (metin.length > EN_COK_TEMA) return null;
  const x = temaYap(dosya, metin, false, []);
  return x.kim && x.gorunum.ozelRenk && Object.values(RENKLER).flat().every((d) => Object.hasOwn(x.tema.renkler, d)) ? x : null;
}

/** A file from the person's own disk may leave colours out, like one in the themes folder; without a single one it is no theme.
 *  Kişinin kendi diskindeki dosya, temalar klasöründeki gibi renk atlayabilir; tek bir rengi bile yoksa tema değildir. */
export function eldenTema(dosya: string, metin: string, hatalar: DosyaHatasi[] = []): MagazaTemasi | null {
  if (metin.length > EN_COK_TEMA) return null;
  const x = temaYap(dosya.replace(/\.toml$/i, "").slice(0, 48) || "tema", metin, true, hatalar);
  return Object.keys(x.tema.renkler).length ? x : null;
}

/** Reads the file into decisions. Whatever is wrong is left out and listed; the rest holds. · Dosyayı kararlara çevirir. Yanlış olan dışarıda kalır ve listelenir; gerisi geçerlidir. */
export function cozumle(metin: string, temalar: Readonly<Record<string, string>>, kendi: Readonly<Partial<TercihDeger>>, /** The system is light; a theme file with two halves goes with it · Sistem açık renkli; iki hâlli tema dosyası ona uyar */ acik = false): Cozum {
  const s: Cozum = { gorunum: {}, tercih: {}, sohbet: {}, tema: null, tuslar: {}, satirlar: new Map(), hatalar: [], ozet: "" };
  const gecerli: string[] = [];
  const o = tomlOku(metin);
  for (const h of o.hatalar) s.hatalar.push({ dosya: DOSYA, ...h, olur: "" });
  const koy = (depo: Depo, alan: string, deger: unknown, satir: number) => {
    (s[depo] as Record<string, unknown>)[alan] = deger;
    s.satirlar.set(`${depo}.${alan}`, satir);
  };
  let temaVurgusu: { renk: string; satir: number } | null = null;
  let temaBicimi: { bicim: [Ayar, string | boolean][]; satir: number } | null = null;

  for (const [yol, { deger, satir }] of o.degerler) {
    let tamam = true;
    const hata = (tur: HataTuru, olur = "") => {
      tamam = false;
      s.hatalar.push({ dosya: DOSYA, satir, tur, ad: yol, olur });
    };
    const kisa = yol.startsWith("keys.") ? yol.slice(5) : "";
    if (Object.hasOwn(KISAYOLLAR, kisa)) {
      const kombo = typeof deger === "string" ? komboOku(deger) : null;
      if (!kombo) hata("tus");
      else if (Object.values(s.tuslar).some((k) => k.yazi === kombo.yazi)) hata("ayniTus", kombo.yazi);
      else s.tuslar[KISAYOLLAR[kisa].id] = kombo;
      if (tamam) gecerli[satir - 1] = `${yol} = ${JSON.stringify(deger)}`;
      continue;
    }
    const a = AYARLAR.find((x) => x.yol === yol);
    /** The file would loosen what the person has tighter · Dosya, kişinin daha sıkı tuttuğunu gevşetirdi */
    const gevsetir = (yeni: unknown) => !!a?.koruma && a.koruma.indexOf(yeni) > a.koruma.indexOf(kendi[a.alan as keyof TercihDeger]);
    if (!a) hata("bilinmeyen");
    else if (a.tur.t === "evet") {
      if (typeof deger !== "boolean") hata("evet", "true, false");
      else if (gevsetir(deger)) hata("koruma");
      else koy(a.depo, a.alan, deger, satir);
    } else if (a.tur.t === "sayi") {
      if (typeof deger === "number" && deger >= a.tur.en && deger <= a.tur.cok) koy(a.depo, a.alan, deger, satir);
      else hata("sayi", `${a.tur.en} – ${a.tur.cok}`);
    } else if (a.tur.t === "secim") {
      if (typeof deger !== "string" || !Object.hasOwn(a.tur.s, deger)) hata("deger", sozler(a.tur.s));
      else if (gevsetir(a.tur.s[deger])) hata("koruma");
      else koy(a.depo, a.alan, a.tur.s[deger], satir);
    } else if (a.tur.t === "vurgu") {
      if (typeof deger === "string" && Object.hasOwn(VURGULAR, deger)) koy("gorunum", "vurgu", VURGULAR[deger as keyof typeof VURGULAR], satir);
      else if (typeof deger === "string" && RENK.test(deger)) {
        koy("gorunum", "vurgu", "ozel", satir);
        koy("gorunum", "ozelRenk", deger, satir);
      } else hata("deger", `${sozler(VURGULAR)}, "#9DB4FF"`);
    } else if (typeof deger === "string" && Object.hasOwn(TEMALAR, deger)) koy("gorunum", "tema", TEMALAR[deger as keyof typeof TEMALAR], satir);
    else if (typeof deger === "string" && Object.hasOwn(temalar, deger)) {
      const okunan = temaOku(deger, temalar[deger], s.hatalar);
      const tema = okunan.es && (okunan.es.taban === "acik") === acik ? okunan.es : okunan.hal;
      s.tema = tema.tema;
      koy("gorunum", "tema", tema.taban, satir);
      if (tema.vurgu) temaVurgusu = { renk: tema.vurgu, satir };
      temaBicimi = { bicim: tema.bicim, satir };
    } else hata("temaYok", [sozler(TEMALAR), ...Object.keys(temalar)].join(", "));
    if (tamam) gecerli[satir - 1] = `${yol} = ${JSON.stringify(deger)}`;
  }
  // The theme's own accent, unless the file names one · Temanın kendi vurgusu; dosya bir vurgu söylüyorsa o geçerli
  if (temaVurgusu && !s.satirlar.has("gorunum.vurgu")) {
    koy("gorunum", "vurgu", "ozel", temaVurgusu.satir);
    koy("gorunum", "ozelRenk", temaVurgusu.renk, temaVurgusu.satir);
  }
  // So with the theme's look · Temanın biçimi için de böyle
  if (temaBicimi) for (const [a, deger] of temaBicimi.bicim) if (!s.satirlar.has(`${a.depo}.${a.alan}`)) koy(a.depo, a.alan, deger, temaBicimi.satir);
  // A colour chosen in the file would lie unseen under the person's own photo · Dosyada seçilen renk, kişinin kendi fotoğrafının altında görünmeden kalırdı
  if (s.sohbet.zemin !== undefined) s.sohbet.resim = false;
  s.hatalar = s.hatalar.sort((a, b) => (a.dosya === b.dosya ? a.satir - b.satir : a.dosya < b.dosya ? -1 : 1)).slice(0, EN_COK_HATA);
  s.ozet = Array.from(gecerli, (x) => x ?? "").join("\n");
  return s;
}

/** The value as the file would say it · Değerin dosyadaki yazılışı */
function yaz(a: Ayar, d: Record<string, unknown>): string {
  const deger = d[a.alan];
  if (a.tur.t === "evet" || a.tur.t === "sayi") return String(deger);
  if (a.tur.t === "vurgu" && deger === "ozel") return JSON.stringify(d.ozelRenk);
  const s: Record<string, unknown> = a.tur.t === "secim" ? a.tur.s : a.tur.t === "vurgu" ? VURGULAR : TEMALAR;
  return JSON.stringify(Object.keys(s).find((k) => s[k] === deger) ?? Object.keys(s)[0]);
}
const secenekler = (a: Ayar): string =>
  a.tur.t === "secim" ? sozler(a.tur.s) : a.tur.t === "sayi" ? `${a.tur.en} – ${a.tur.cok}` : a.tur.t === "vurgu" ? `${sozler(VURGULAR)}, "#RRGGBB"` : a.tur.t === "tema" ? `${sozler(TEMALAR)}, themes/*.toml` : "true, false";

/** The first config.toml: everything there is, with today's values, every line switched off. Nothing changes until the person opens a line.
 *  İlk config.toml: olan her şey, bugünkü değerleriyle, her satırı kapalı. Kişi bir satırı açana dek hiçbir şey değişmez. */
export function ornekYaz(suan: { [D in Depo]: object }, t: (a: Anahtar) => string, bas: string): string {
  const cikti = bas.split("\n").map((x) => `# ${x}`.trimEnd());
  let bolum = "";
  const satirlar: [yol: string, satir: string, not: string][] = [
    ...AYARLAR.map((a): [string, string, string] => [a.yol, yaz(a, suan[a.depo] as Record<string, unknown>), `${t(a.ad)}: ${secenekler(a)}`]),
    ...Object.entries(KISAYOLLAR).map(([ad, k]): [string, string, string] => [`keys.${ad}`, JSON.stringify(k.tus), t(k.ad)]),
  ];
  for (const [yol, deger, not] of satirlar) {
    const [b, ad] = yol.split(".");
    if (b !== bolum) cikti.push("", `[${(bolum = b)}]`);
    cikti.push(`${`# ${ad} = ${deger}`.padEnd(40)} # ${not}`);
  }
  return cikti.join("\n") + "\n";
}
export type { TomlDeger };
