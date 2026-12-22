// Tiny translation helper: t("anahtar", { n: 3 }). Language is read once at load (reload to switch). Falls back tr → key.
// Küçük çeviri yardımcısı: t("anahtar", { n: 3 }). Dil açılışta bir kez okunur (değişince yeniden yüklenir). tr → anahtar yedeği.
import { emojiAdlari } from "./emoji-tr";
import { en } from "./en";
import { tr, type Anahtar } from "./tr";

export type Dil = "tr" | "en";
export type DilSecimi = "sistem" | "tr" | "en";

const DEPO = "rubychat.dil";

/** Saved choice ("sistem" by default). · Kayıtlı seçim (varsayılan "sistem"). */
export function dilSecimi(): DilSecimi {
  try {
    const v = localStorage.getItem(DEPO);
    if (v === "tr" || v === "en") return v;
  } catch { /* storage may be blocked · depo engelli olabilir */ }
  return "sistem";
}

function coz(): Dil {
  // Demo mode only (?vitrin&dil=en|tr, or ?dil= in the web demo): overrides the UI language without touching saved preferences.
  // Yalnızca vitrin kipi (?vitrin&dil=en|tr ya da web denemesinde ?dil=): kayıtlı tercihe dokunmadan arayüz dilini belirler.
  if ((import.meta.env.DEV || import.meta.env.MODE === "vitrin") && typeof location !== "undefined") {
    const p = new URLSearchParams(location.search);
    if (import.meta.env.MODE === "vitrin" || p.has("vitrin")) {
      const d = p.get("dil");
      if (d === "tr" || d === "en") return d;
    }
  }
  const s = dilSecimi();
  if (s !== "sistem") return s;
  const nav = typeof navigator !== "undefined" ? navigator.language || "" : "";
  return nav.toLowerCase().startsWith("tr") ? "tr" : "en";
}

/** Active language, fixed for this page load. · Etkin dil, bu sayfa yüklemesi için sabit. */
export const dil: Dil = coz();
/** Locale for dates and numbers. · Tarih ve sayılar için yerel ayar. */
export const yerel: string = dil === "tr" ? "tr-TR" : "en-GB";

if (typeof document !== "undefined") document.documentElement.lang = dil;

/** Save the choice and reload so every string switches. · Seçimi kaydet, tüm metinler değişsin diye yeniden yükle. */
export function dilYaz(secim: DilSecimi): void {
  try { localStorage.setItem(DEPO, secim); } catch { /* ignore · yoksay */ }
  location.reload();
}

const tr_: Record<string, string> = tr;
const sozluk: Record<string, string> = dil === "en" ? en : tr_;

export function t(anahtar: Anahtar, degiskenler?: Record<string, string | number>): string {
  const metin = sozluk[anahtar] ?? tr_[anahtar] ?? anahtar;
  if (!degiskenler) return metin;
  // In one pass and through a function: a person called "$&" or "{n}" keeps their name. · Tek geçişte ve işlevle: adı "$&" ya da "{n}" olan kişinin adı bozulmaz.
  return metin.replace(/\{(\w+)\}/g, (tam, k: string) => (Object.hasOwn(degiskenler, k) ? String(degiskenler[k]) : tam));
}

export type { Anahtar };

/** Name of a SAS emoji from its English description (English stays as is). · SAS emojisinin adı (İngilizce olduğu gibi kalır). */
export const emojiAdi = (ad: string): string => (dil === "en" ? ad : emojiAdlari[ad] ?? ad);
