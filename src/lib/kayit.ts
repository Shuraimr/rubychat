// Creating an account: the rules of a name and a password, and the script that carries what was typed here into the server's own page.
// Hesap açma: adın ve şifrenin kuralları, bir de burada yazılanı sunucunun kendi sayfasına taşıyan betik.
import type { Hata } from "./api/tipler";
import type { Anahtar } from "./i18n";

const HARF: Record<string, string> = { ı: "i", ş: "s", ğ: "g", ü: "u", ö: "o", ç: "c", â: "a", î: "i", û: "u" };

/** What a Matrix name may hold: small letters, digits and . _ - (letters of Turkish become their plain twin, a space becomes _)
 *  Matrix adında olabilenler: küçük harf, rakam ve . _ - (Türkçe harfler düz karşılığına, boşluk _ işaretine döner) */
export function adiDuzelt(yazi: string): string {
  return yazi
    .replace(/^@/, "")
    .replace(/:.*$/, "")
    // "I" is the capital of both i and ı; plain lower-casing keeps names the same on every device. · "I" hem i'nin hem ı'nın büyüğüdür; düz küçültme adı her cihazda aynı tutar.
    .replace(/İ/g, "i")
    .toLowerCase()
    .replace(/[ışğüöçâîû]/g, (h) => HARF[h])
    .replace(/\s+/g, "_")
    .replace(/[^a-z0-9._-]/g, "")
    .slice(0, 64);
}

/** Null = fine · Null = uygun */
export function adSorunu(ad: string): Anahtar | null {
  if (!ad) return "hesapAc.adBos";
  // Servers keep all-digit names for themselves. · Sunucular yalnızca rakamlı adları kendilerine ayırır.
  if (/^\d+$/.test(ad)) return "hesapAc.adRakam";
  return null;
}

export const epostaMi = (e: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());

/** 0 short · 1 weak · 2 good · 3 strong. Length counts most: that is what makes a password hard to guess.
 *  0 kısa · 1 zayıf · 2 iyi · 3 güçlü. En çok uzunluk sayılır: tahmini zorlaştıran odur. */
export function sifreGucu(s: string, ad = ""): 0 | 1 | 2 | 3 {
  if (s.length < 8) return 0;
  const cesit = [/[a-zçğıöşü]/, /[A-ZÇĞİÖŞÜ]/, /\d/, /[^\p{L}\d]/u].filter((r) => r.test(s)).length;
  const farkli = new Set(s.toLowerCase()).size;
  const kolay = farkli < 5 || /^(.{1,4})\1+$/.test(s) || /12345|qwert|asdfg|password|parola|sifre|şifre/i.test(s) || (ad.length > 2 && s.toLowerCase().includes(ad.toLowerCase()));
  if (kolay) return 1;
  if (s.length >= 16 || (s.length >= 12 && cesit >= 3)) return 3;
  return s.length >= 10 || cesit >= 3 ? 2 : 1;
}

/** The sentence for a failure of matrix/kayit.rs ("kayit:<code>") · matrix/kayit.rs hatasının cümlesi ("kayit:<kod>") */
const KODLAR: Record<string, Anahtar> = {
  ad_alinmis: "hesapAc.hata.adAlinmis",
  ad_gecersiz: "hesapAc.hata.adGecersiz",
  sifre_zayif: "hesapAc.hata.sifreZayif",
  eposta_alinmis: "hesapAc.hata.epostaAlinmis",
  eposta_kabul_yok: "hesapAc.hata.epostaKabulYok",
  eposta_gerek: "hesapAc.hata.epostaGerek",
  davet_gerek: "hesapAc.hata.davetGerek",
  davet_yanlis: "hesapAc.hata.davetYanlis",
  cok_sik: "hesapAc.hata.cokSik",
  kapali: "hesapAc.hata.kapali",
};
export type KayitAdi = "yol" | "ad" | "eposta" | "sifre" | "son";
export function kayitHatasi(e: unknown): { metin: Anahtar; adim: KayitAdi | null } {
  const h = e as Partial<Hata> | undefined;
  const kod = /^kayit:(\w+)$/.exec(h?.mesaj ?? "")?.[1] ?? "";
  // Where it can be put right · Nerede düzeltilir
  const adim: KayitAdi | null = kod.startsWith("ad_") ? "ad" : kod.startsWith("eposta_") ? "eposta" : kod === "sifre_zayif" ? "sifre" : kod.startsWith("davet_") || kod === "kapali" ? "yol" : null;
  if (KODLAR[kod]) return { metin: KODLAR[kod], adim };
  if (h?.mesaj === "ret") return { metin: "hesapAc.hata.ret", adim };
  if (h?.tur === "ag") return { metin: "giris.hataAgAlt", adim };
  if (h?.tur === "sunucu_bulunamadi") return { metin: "giris.hataSunucuAlt", adim: "yol" };
  return { metin: "hesapAc.hata.sunucu", adim };
}

/**
 * Runs inside the account page and puts name, e-mail and password into its empty fields. It never sends anything: the terms, the robot
 * check and the button stay with the person. The page builds its form a moment after loading and hides the e-mail fields behind a
 * button, hence the short repeat. If the page looks different one day nothing breaks: the person types there.
 * Hesap sayfasının içinde çalışır; adı, e-postayı, şifreyi boş alanlara koyar. Hiçbir şey yollamaz: şartlar, robot kontrolü ve düğme
 * kişide kalır. Sayfa formunu yüklendikten az sonra kurar, e-posta alanlarını bir düğmenin arkasında tutar; kısa tekrar bundandır. Sayfa
 * bir gün değişirse bir şey bozulmaz: kişi orada yazar.
 */
export function doldurBetigi(b: { kullanici: string; eposta: string; sifre: string }): string {
  // "</" and the two line separators are the only things JSON may hold that a script may not. · JSON'da olup betikte olamayan yalnızca bunlardır.
  const veri = JSON.stringify(b).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `(() => {
  if (!/^\\/register(\\/|$)/.test(location.pathname) || window.__rubychat) return;
  window.__rubychat = true;
  const b = ${veri};
  const al = (ad) => document.querySelector('input[name="' + ad + '"]');
  const yaz = (ad, deger) => {
    const e = al(ad);
    if (!e || e.value || !deger) return;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(e, deger);
    e.dispatchEvent(new Event("input", { bubbles: true }));
    e.dispatchEvent(new Event("change", { bubbles: true }));
  };
  let kalan = 60;
  const zaman = setInterval(() => {
    if (!--kalan) return clearInterval(zaman);
    const ad = al("username");
    if (!ad) return;
    yaz("username", b.kullanici);
    if (!al("password")) {
      const dugme = ad.form && ad.form.querySelector('button[type="button"]');
      if (dugme) dugme.click();
      return;
    }
    clearInterval(zaman);
    yaz("email", b.eposta);
    yaz("password", b.sifre);
    yaz("password_confirm", b.sifre);
  }, 150);
})();`;
}
