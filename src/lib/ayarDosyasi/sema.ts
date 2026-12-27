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
import { komboOku, type Kombo } from "./kisayol.svelte";
import { tomlOku, type TomlDeger, type TomlHataTuru } from "./toml";

type Gorunum = Pick<typeof ayarlar, "tema" | "amoled" | "panelSaydamlik" | "panelBirlesim" | "kose" | "vurgu" | "ozelRenk" | "yaziTipi" | "yaziBoyutu" | "azAnimasyon" | "yogunluk" | "sohbetOlcek" | "gurultuEngelleme">;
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
  { yol: "appearance.font", depo: "gorunum", alan: "yaziTipi", ad: "gorunum.yaziTipi", tur: secim({ inter: "inter", system: "sistem", atkinson: "atkinson", maple: "maple" }) },
  { yol: "appearance.text_size", depo: "gorunum", alan: "yaziBoyutu", ad: "gorunum.yaziBoyutu", tur: secim({ small: "kucuk", normal: "normal", large: "buyuk" }) },
  { yol: "appearance.density", depo: "gorunum", alan: "yogunluk", ad: "gorunum.yogunluk", tur: secim({ comfortable: "rahat", default: "varsayilan", compact: "kompakt" }) },
  { yol: "appearance.chat_zoom", depo: "gorunum", alan: "sohbetOlcek", ad: "gorunum.sohbetBoyutu", tur: { t: "sayi", en: 0.8, cok: 1.5 } },
  { yol: "appearance.narrow_layout", depo: "tercih", alan: "kompakt", ad: "klavye.kompakt", tur: secim({ auto: "otomatik", on: "acik", off: "kapali" }) },
  { yol: "appearance.scenery", depo: "tercih", alan: "surumManzarasi", ad: "gorunum.manzara", tur: evet },
  { yol: "appearance.animations", depo: "gorunum", alan: "azAnimasyon", ad: "gorunum.animasyon", tur: secim({ system: "sistem", reduced: "acik" }) },
  { yol: "appearance.clock", depo: "tercih", alan: "saat24", ad: "ayar.saatBicimi", tur: secim({ "24h": true, "12h": false }) },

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

export interface Tema {
  ad: string;
  /** CSS variables on <html>; names from RENKLER, values #RRGGBB, nothing else · <html> üzerindeki CSS değişkenleri; adlar RENKLER'den, değerler #RRGGBB */
  renkler: Record<string, string>;
}
export type HataTuru = TomlHataTuru | "bilinmeyen" | "deger" | "sayi" | "evet" | "temaYok" | "renk" | "tus" | "ayniTus" | "koruma";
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

function temaOku(ad: string, metin: string, hatalar: DosyaHatasi[]): { tema: Tema; taban: "koyu" | "acik"; vurgu: string | null } {
  const dosya = `themes/${ad}.toml`;
  const o = tomlOku(metin);
  for (const h of o.hatalar) hatalar.push({ dosya, ...h, olur: "" });
  const renkler: Record<string, string> = {};
  let taban: "koyu" | "acik" = "koyu";
  let vurgu: string | null = null;
  for (const [yol, { deger, satir }] of o.degerler) {
    const hata = (tur: HataTuru, olur = "") => hatalar.push({ dosya, satir, tur, ad: yol, olur });
    if (yol === "base") {
      if (deger === "dark" || deger === "light") taban = deger === "dark" ? "koyu" : "acik";
      else hata("deger", "dark, light");
      continue;
    }
    const renk = yol.startsWith("colors.") ? yol.slice(7) : "";
    if (!Object.hasOwn(RENKLER, renk)) hata("bilinmeyen");
    else if (typeof deger !== "string" || !RENK.test(deger)) hata("renk");
    else if (renk === "accent") vurgu = deger;
    else for (const d of RENKLER[renk]) renkler[d] = deger;
  }
  return { tema: { ad, renkler }, taban, vurgu };
}

/** Reads the file into decisions. Whatever is wrong is left out and listed; the rest holds. · Dosyayı kararlara çevirir. Yanlış olan dışarıda kalır ve listelenir; gerisi geçerlidir. */
export function cozumle(metin: string, temalar: Readonly<Record<string, string>>, kendi: Readonly<Partial<TercihDeger>>): Cozum {
  const s: Cozum = { gorunum: {}, tercih: {}, sohbet: {}, tema: null, tuslar: {}, satirlar: new Map(), hatalar: [], ozet: "" };
  const gecerli: string[] = [];
  const o = tomlOku(metin);
  for (const h of o.hatalar) s.hatalar.push({ dosya: DOSYA, ...h, olur: "" });
  const koy = (depo: Depo, alan: string, deger: unknown, satir: number) => {
    (s[depo] as Record<string, unknown>)[alan] = deger;
    s.satirlar.set(`${depo}.${alan}`, satir);
  };
  let temaVurgusu: { renk: string; satir: number } | null = null;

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
      const tema = temaOku(deger, temalar[deger], s.hatalar);
      s.tema = tema.tema;
      koy("gorunum", "tema", tema.taban, satir);
      if (tema.vurgu) temaVurgusu = { renk: tema.vurgu, satir };
    } else hata("temaYok", [sozler(TEMALAR), ...Object.keys(temalar)].join(", "));
    if (tamam) gecerli[satir - 1] = `${yol} = ${JSON.stringify(deger)}`;
  }
  // The theme's own accent, unless the file names one · Temanın kendi vurgusu; dosya bir vurgu söylüyorsa o geçerli
  if (temaVurgusu && !s.satirlar.has("gorunum.vurgu")) {
    koy("gorunum", "vurgu", "ozel", temaVurgusu.satir);
    koy("gorunum", "ozelRenk", temaVurgusu.renk, temaVurgusu.satir);
  }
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
