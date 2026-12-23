// Client-side helpers for the Explore showcase: topic classification (TR + EN, case and Turkish-character insensitive),
// recent server history (up to 5 in localStorage), known public directories, and section slicing without extra requests.
// Keşfet vitrini için istemci yardımcıları: konu sınıflandırması (TR + EN, büyük/küçük harf ve Türkçe karakter duyarsız),
// son kullanılan sunucular (localStorage'da en çok 5), bilinen herkese açık dizinler ve ek istek olmadan bölüm dilimleme.

import type { BulunanOda } from "./api/tipler";
import { yerel } from "./i18n";
import type { trKesfet } from "./i18n/tr-kesfet";

export type KesfetMetinAnahtari = keyof typeof trKesfet;

export type KonuId =
  | "yazilim"
  | "linux"
  | "oyun"
  | "muzik"
  | "sanat"
  | "bilim"
  | "fotograf"
  | "kitap"
  | "spor"
  | "dil"
  | "yerel";

export interface KonuTanimi {
  id: KonuId;
  etiket: KesfetMetinAnahtari;
  /** Prefix-matched stems (works with Turkish suffixes like fotoğrafçılık → fotograf). · Önek eşleşen kökler (fotoğrafçılık → fotograf gibi Türkçe eklerle çalışır). */
  kokler: readonly string[];
  /** Whole-word tokens (short or ambiguous words that must not match inside longer words). · Tam sözcükler (uzun sözcüklerin içinde yanlış eşleşmemesi gereken kısa terimler). */
  tam: readonly string[];
}

export interface KonuOzeti {
  id: KonuId;
  etiket: KesfetMetinAnahtari;
  sayi: number;
}

export interface BilinenSunucu {
  alan: string;
  aciklama: KesfetMetinAnahtari;
}

/** Well-known public Matrix room directories shown in "Explore other servers". · "Başka sunucuları keşfet" bölümündeki bilinen herkese açık Matrix dizinleri. */
export const BILINEN_SUNUCULAR: readonly BilinenSunucu[] = [
  { alan: "matrix.org", aciklama: "kesfet.sunucuAciklama.matrix" },
  { alan: "gnome.org", aciklama: "kesfet.sunucuAciklama.gnome" },
  { alan: "kde.org", aciklama: "kesfet.sunucuAciklama.kde" },
  { alan: "mozilla.org", aciklama: "kesfet.sunucuAciklama.mozilla" },
  { alan: "fedora.im", aciklama: "kesfet.sunucuAciklama.fedora" },
];

const SON_SUNUCU_DEPO = "rubychat.kesfet.sonSunucular";
const SON_SUNUCU_SINIR = 5;

/** Normalise a user-entered homeserver address (strip scheme, path, whitespace). · Kullanıcının girdiği sunucu adresini temizle (şema, yol, boşluk kaldır). */
export function sunucuTemizle(ham: string): string {
  return ham
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/.*$/, "")
    .replace(/^[@#]/, "")
    .toLowerCase();
}

/** Basic hostname check (allows optional :port) before sending to the directory endpoint. · Dizin isteğinden önce temel sunucu adı doğrulaması (isteğe bağlı :port destekler). */
export function sunucuGecerliMi(alan: string): boolean {
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?$/.test(alan);
}

/** Read up to 5 recently used custom servers from localStorage. · localStorage'dan son kullanılan en çok 5 sunucuyu oku. */
export function sonSunuculariOku(): string[] {
  try {
    const ham = localStorage.getItem(SON_SUNUCU_DEPO);
    if (!ham) return [];
    const liste = JSON.parse(ham);
    if (!Array.isArray(liste)) return [];
    return liste
      .filter((x): x is string => typeof x === "string")
      .map(sunucuTemizle)
      .filter((x) => sunucuGecerliMi(x))
      .slice(0, SON_SUNUCU_SINIR);
  } catch {
    return [];
  }
}

/** Save a chosen server at the head of the recent list (excluding pinned defaults like own server / matrix.org). · Seçilen sunucuyu son kullanılanların başına ekle (sabit varsayılanlar hariç). */
export function sonSunucuKaydet(sunucu: string, haricTut: readonly string[]): string[] {
  const temiz = sunucuTemizle(sunucu);
  const haric = new Set(haricTut.map(sunucuTemizle).filter(Boolean));
  const mevcut = sonSunuculariOku().filter((s) => s !== temiz && !haric.has(s));
  const yeni = temiz && sunucuGecerliMi(temiz) && !haric.has(temiz) ? [temiz, ...mevcut].slice(0, SON_SUNUCU_SINIR) : mevcut.slice(0, SON_SUNUCU_SINIR);
  try {
    localStorage.setItem(SON_SUNUCU_DEPO, JSON.stringify(yeni));
  } catch {
    /* Storage may be blocked in private/restricted webviews. · Gizli/kısıtlı WebView'de depo engelli olabilir. */
  }
  return yeni;
}

/**
 * Fold Turkish and Latin diacritics and case to plain ASCII lowercase so keyword matching works identically
 * across Turkish ("Fotoğrafçılık", "İSTANBUL", "Yazılım") and English ("Photography", "Software").
 * Türkçe ve Latin aksanları ile büyük/küçük harfi düz küçük ASCII'ye indirger; anahtar kelime eşleşmesi
 * Türkçe ve İngilizce metinlerde tutarlı çalışır.
 */
export function normMetin(s: string): string {
  return s
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ç/g, "c")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u");
}

export const KONULAR: readonly KonuTanimi[] = [
  {
    id: "yazilim",
    etiket: "kesfet.konu.yazilim",
    kokler: [
      "yazilim",
      "software",
      "programla",
      "programming",
      "developer",
      "gelistirici",
      "gelistirme",
      "rust",
      "svelte",
      "typescript",
      "javascript",
      "python",
      "golang",
      "kotlin",
      "swift",
      "tauri",
      "react",
      "webdev",
      "frontend",
      "backend",
      "devops",
      "acik kaynak",
      "open source",
      "opensource",
      "ozgur yazilim",
      "free software",
      "matrix",
      "protokol",
      "protocol",
      "github",
      "gitlab",
      "compiler",
      "derleyici",
      "veritabani",
      "database",
      "yapay zeka",
      "machine learning",
      "kripto",
      "sifreleme",
      "encryption",
      "guvenlik",
      "security",
      "selfhost",
      "homelab",
      "docker",
      "kubernetes",
      "firefox",
      "gecko",
      "servo",
      "webassembly",
      "wasm",
    ],
    tam: ["kod", "code", "coding", "dev", "foss", "floss", "api", "sdk", "git", "sql", "css", "html", "vue", "zig", "nix", "ai", "ml", "llm", "c++", "go", "php", "ruby", "java"],
  },
  {
    id: "linux",
    etiket: "kesfet.konu.linux",
    kokler: [
      "linux",
      "ubuntu",
      "fedora",
      "debian",
      "nixos",
      "gnome",
      "plasma",
      "wayland",
      "flatpak",
      "pipewire",
      "kernel",
      "cekirdek",
      "distro",
      "dagitim",
      "freebsd",
      "openbsd",
      "hyprland",
      "systemd",
      "pardus",
      "gentoo",
      "opensuse",
      "manjaro",
      "archlinux",
      "silverblue",
      "ostree",
      "libadwaita",
      "gtk",
      "kwin",
    ],
    tam: ["arch", "kde", "gnu", "bsd", "sway", "mint", "unix", "shell", "bash", "zsh", "vim", "neovim", "emacs"],
  },
  {
    id: "oyun",
    etiket: "kesfet.konu.oyun",
    kokler: [
      "oyun",
      "game",
      "gaming",
      "gamer",
      "espor",
      "esports",
      "steam",
      "proton",
      "minecraft",
      "godot",
      "unreal",
      "retro",
      "emulat",
      "konsol",
      "console",
      "mmorpg",
      "strateji",
      "strategy",
      "satranc",
      "chess",
      "masa oyunu",
      "boardgame",
      "tabletop",
      "nintendo",
      "playstation",
      "xbox",
      "roguelike",
      "speedrun",
      "minetest",
      "luanti",
      "veloren",
    ],
    tam: ["rpg", "fps", "mmo", "dnd", "indie", "unity", "vr"],
  },
  {
    id: "muzik",
    etiket: "kesfet.konu.muzik",
    kokler: [
      "muzik",
      "music",
      "album",
      "plak",
      "vinyl",
      "konser",
      "concert",
      "gitar",
      "guitar",
      "piyano",
      "piano",
      "synth",
      "sentez",
      "elektronik",
      "electronic",
      "hiphop",
      "sarki",
      "song",
      "produksiyon",
      "production",
      "playlist",
      "orchestra",
      "orkestra",
      "beste",
      "enstruman",
      "instrument",
      "audiophile",
      "kulaklik",
      "headphone",
      "podcast",
      "radyo",
      "radio",
    ],
    tam: ["caz", "jazz", "rock", "metal", "rap", "pop", "folk", "daw", "hifi", "midi", "dj"],
  },
  {
    id: "sanat",
    etiket: "kesfet.konu.sanat",
    kokler: [
      "sanat",
      "tasarim",
      "design",
      "tipografi",
      "typography",
      "cizim",
      "drawing",
      "illustrasyon",
      "illustration",
      "painting",
      "grafik",
      "graphic",
      "figma",
      "blender",
      "animasyon",
      "animation",
      "mimari",
      "architecture",
      "heykel",
      "seramik",
      "estetik",
      "pixel art",
      "inkscape",
      "krita",
      "gimp",
      "font",
      "simge",
      "icon",
      "arayuz",
      "karikatur",
    ],
    tam: ["art", "arts", "ui", "ux", "3d", "svg", "resim"],
  },
  {
    id: "bilim",
    etiket: "kesfet.konu.bilim",
    kokler: [
      "bilim",
      "science",
      "fizik",
      "physics",
      "matematik",
      "math",
      "astronomi",
      "astronomy",
      "uzay",
      "biyoloji",
      "biology",
      "kimya",
      "chemistry",
      "evrim",
      "evolution",
      "felsefe",
      "philosophy",
      "tarih",
      "history",
      "akademi",
      "academic",
      "arastirma",
      "research",
      "donanim",
      "hardware",
      "robotik",
      "robotics",
      "muhendis",
      "engineering",
      "teleskop",
      "telescope",
      "mikrodenet",
      "arduino",
      "raspberry",
    ],
    tam: ["stem", "space", "lab", "pcb", "fpga", "diy"],
  },
  {
    id: "fotograf",
    etiket: "kesfet.konu.fotograf",
    kokler: [
      "fotograf",
      "photo",
      "kamera",
      "camera",
      "analog",
      "objektif",
      "darktable",
      "lightroom",
      "sokak foto",
      "street photo",
      "portre",
      "portrait",
      "manzara",
      "landscape",
      "sinema",
      "cinema",
      "filmmak",
      "kurgulama",
      "film cekim",
      "banyo",
      "karanlik oda",
      "darkroom",
    ],
    tam: ["film", "lens", "raw", "35mm", "dslr", "fujifilm", "leica", "canon", "nikon", "sony"],
  },
  {
    id: "kitap",
    etiket: "kesfet.konu.kitap",
    kokler: [
      "kitap",
      "book",
      "edebiyat",
      "literature",
      "okuma",
      "reading",
      "roman",
      "novel",
      "siir",
      "poetry",
      "yazar",
      "author",
      "kutuphane",
      "library",
      "cizgi roman",
      "comic",
      "manga",
      "dergi",
      "magazine",
      "bilimkurgu",
      "scifi",
      "fantastik",
      "fantasy",
      "deneme",
      "oyku",
    ],
    tam: ["epub", "read", "poem"],
  },
  {
    id: "spor",
    etiket: "kesfet.konu.spor",
    kokler: [
      "spor",
      "sport",
      "bisiklet",
      "cycling",
      "kosu",
      "running",
      "yuruyus",
      "hiking",
      "trekking",
      "kamp",
      "camping",
      "doga",
      "outdoor",
      "dagcilik",
      "climbing",
      "futbol",
      "football",
      "basketbol",
      "basketball",
      "voleybol",
      "tenis",
      "tennis",
      "yuzme",
      "swimming",
      "fitness",
      "antrenman",
      "maraton",
      "marathon",
    ],
    tam: ["bike", "yoga", "gym", "run", "mtb", "trail"],
  },
  {
    id: "dil",
    etiket: "kesfet.konu.dil",
    kokler: [
      "ceviri",
      "translat",
      "ingilizce",
      "english",
      "almanca",
      "german",
      "deutsch",
      "fransizca",
      "french",
      "francais",
      "japonca",
      "japanese",
      "ispanyolca",
      "spanish",
      "espanol",
      "turkce",
      "turkish",
      "esperanto",
      "dilbilim",
      "linguist",
      "language",
      "yerellestir",
      "localiz",
      "l10n",
      "i18n",
      "yabanci dil",
    ],
    tam: ["dil", "diller", "lang", "polyglot"],
  },
  {
    id: "yerel",
    etiket: "kesfet.konu.yerel",
    kokler: [
      "yerel",
      "local",
      "sehir",
      "turkiye",
      "turkey",
      "istanbul",
      "ankara",
      "izmir",
      "bursa",
      "antalya",
      "eskisehir",
      "kadikoy",
      "besiktas",
      "berlin",
      "munich",
      "london",
      "paris",
      "amsterdam",
      "vienna",
      "bulusma",
      "meetup",
      "mahalle",
      "semt",
      "anadolu",
      "trakya",
      "ege",
    ],
    tam: ["city", "tr", "eu", "de", "uk", "fr", "nl", "nyc"],
  },
];

/** Build a padded ASCII token string from a room's name, topic and alias localpart (excluding the server domain). */
/** Odanın adı, konusu ve takma adının sunucu öncesi parçasından boşlukla ayrılmış düz ASCII metin üretir. */
function odaAramaMetni(oda: BulunanOda): string {
  const takmaYerel = oda.adres ? oda.adres.replace(/^#/, "").split(":")[0] ?? "" : "";
  const birlesik = `${oda.ad ?? ""} ${oda.konu ?? ""} ${takmaYerel}`;
  return ` ${normMetin(birlesik).replace(/[^a-z0-9+]+/g, " ").trim()} `;
}

/** Return all topic IDs matched by a directory room. · Bir dizin odasının eşleştiği tüm konu kimliklerini döndürür. */
export function odaKonulari(oda: BulunanOda): KonuId[] {
  const metin = odaAramaMetni(oda);
  if (metin.length <= 2) return [];
  const bulunan: KonuId[] = [];
  for (const konu of KONULAR) {
    let eslesti = false;
    for (const kok of konu.kokler) {
      if (metin.includes(` ${kok}`)) {
        eslesti = true;
        break;
      }
    }
    if (!eslesti) {
      for (const sozcuk of konu.tam) {
        if (metin.includes(` ${sozcuk} `)) {
          eslesti = true;
          break;
        }
      }
    }
    if (eslesti) bulunan.push(konu.id);
  }
  return bulunan;
}

/**
 * Extract topic chips with match counts from the current room list.
 * Drops 0-match topics and returns an empty list if fewer than 2 topics match (hides the section completely).
 * Mevcut oda listesinden eşleşme sayılarıyla konu çiplerini çıkarır.
 * 0 eşleşenleri eler; 2'den az konu varsa boş dizi döndürür (bölüm hiç görünmez).
 */
export function konulariCikar(odalar: readonly BulunanOda[]): KonuOzeti[] {
  const sayac = new Map<KonuId, number>();
  for (const oda of odalar) {
    for (const id of odaKonulari(oda)) {
      sayac.set(id, (sayac.get(id) ?? 0) + 1);
    }
  }
  const sonuc: KonuOzeti[] = [];
  for (const k of KONULAR) {
    const n = sayac.get(k.id) ?? 0;
    if (n > 0) sonuc.push({ id: k.id, etiket: k.etiket, sayi: n });
  }
  if (sonuc.length < 2) return [];
  sonuc.sort((a, b) => b.sayi - a.sayi);
  return sonuc;
}

/** Filter rooms by an active topic chip (or return all when null). · Etkin konu çipine göre odaları süzer (null ise hepsini döndürür). */
export function konuylaSuz(odalar: readonly BulunanOda[], konuId: KonuId | null): BulunanOda[] {
  if (!konuId) return [...odalar];
  return odalar.filter((o) => odaKonulari(o).includes(konuId));
}

/** Top N non-space rooms ordered strictly by member count (already-joined rooms are not boosted). · Üye sayısına göre ilk N oda (alanlar hariç; zaten katılınanlar başa itilmez). */
export function populerSec(odalar: readonly BulunanOda[], sinir = 10): BulunanOda[] {
  return [...odalar]
    .filter((o) => !o.alan)
    .sort((a, b) => b.uyeSayisi - a.uyeSayisi)
    .slice(0, sinir);
}

/** Directory spaces ordered by member count (never overlaps with Popular rooms). · Üye sayısına göre dizin alanları (Popüler odalarla asla çakışmaz). */
export function alanlariSec(odalar: readonly BulunanOda[]): BulunanOda[] {
  return [...odalar]
    .filter((o) => o.alan)
    .sort((a, b) => b.uyeSayisi - a.uyeSayisi);
}

/** Rooms on the same topics, most shared topics first · Aynı konulardaki odalar; ortak konusu çok olan önce */
export function benzerSec(odalar: readonly BulunanOda[], oda: BulunanOda, sinir: number): BulunanOda[] {
  const konular = new Set(odaKonulari(oda));
  if (konular.size === 0) return [];
  return odalar
    .filter((o) => o.odaId !== oda.odaId)
    .map((o) => ({ o, ortak: odaKonulari(o).filter((k) => konular.has(k)).length }))
    .filter((x) => x.ortak > 0)
    .sort((a, b) => b.ortak - a.ortak || b.o.uyeSayisi - a.o.uyeSayisi)
    .slice(0, sinir)
    .map((x) => x.o);
}

/** Best display name for a directory entry. · Dizin öğesi için en uygun görünen ad. */
export function odaAdi(oda: BulunanOda): string {
  return oda.ad ?? oda.adres ?? oda.odaId;
}

/** Single-letter monogram fallback for an avatar. · Avatar için tek harflik baş harf yedeği. */
export function odaHarfi(ad: string): string {
  return ad.replace(/^[#!]/, "").slice(0, 1).toUpperCase() || "#";
}

/** Locale-aware member/room count formatter (compact above 10,000). · Yerel ayara duyarlı üye/oda sayısı biçimleyici (10.000 üstünde kısaltılır). */
export function sayiBicimle(n: number): string {
  return new Intl.NumberFormat(yerel, { notation: n >= 10000 ? "compact" : "standard" }).format(n);
}

/** The server a room lives on, read from its address or id (new room ids carry none) · Odanın bulunduğu sunucu; adresinden ya da kimliğinden okunur (yeni oda kimlikleri taşımaz) */
export function odaSunucusu(oda: Pick<BulunanOda, "adres" | "odaId">): string | null {
  return (oda.adres ?? oda.odaId).split(":").slice(1).join(":") || null;
}
