// The address of a room is made from its name: "Kedi Sevenler" → "kedi-sevenler". Pure, so `npm test` can run it.
// Odanın adresi adından yapılır: "Kedi Sevenler" → "kedi-sevenler". Saftır; `npm test` çalıştırabilir.

/** Letters that do not come apart into a base letter and a mark · Temel harf ve işarete ayrılmayan harfler */
const AYRILMAYAN: Record<string, string> = { ı: "i", ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ł: "l", þ: "th" };
const EN_UZUN = 80;

/**
 * `yazarken`: the person is still typing, so the dash they just wrote stays ("kedi-" on the way to "kedi-sevenler").
 * Letters of other scripts are kept: Matrix allows them, and a Cyrillic name would otherwise leave an empty address.
 * `yazarken`: kişi hâlâ yazıyor, az önce yazdığı tire kalır ("kedi-sevenler"e giderken "kedi-"). Başka alfabelerin harfleri kalır: Matrix izin
 * verir, yoksa Kiril bir addan boş adres çıkardı.
 */
export function adresYap(ham: string, yazarken = false): string {
  const s = ham
    .toLowerCase()
    .replace(/[ıßæœøđłþ]/g, (h) => AYRILMAYAN[h])
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .replace(/[^\p{L}\p{N}._]+/gu, "-")
    .replace(/^[-._]+/, "")
    .slice(0, EN_UZUN);
  return yazarken ? s : s.replace(/[-._]+$/, "");
}

/** "#kedi:ornek.org" → "kedi" · "#kedi:ornek.org" → "kedi" */
export const adresYerel = (adres: string) => adres.replace(/^#/, "").split(":")[0];

/**
 * What a person types to name a room → what the server understands. The "#" and my own server may be left out. Room ids of the newest rooms
 * carry no server, so an id is taken as it is.
 * Kişinin odayı anlatmak için yazdığı → sunucunun anladığı. "#" ve kendi sunucum yazılmayabilir. En yeni odaların kimliği sunucu taşımaz;
 * kimlik olduğu gibi alınır.
 */
export function adresCoz(ham: string, sunucum: string): { kimlik: string; via: string[] } | null {
  const s = ham.trim();
  if (!s || /\s/.test(s) || s.startsWith("@")) return null;
  if (s.startsWith("!")) {
    if (s.length < 2) return null;
    const i = s.indexOf(":");
    return { kimlik: s, via: i > 0 && s.slice(i + 1) ? [s.slice(i + 1)] : [] };
  }
  const [yerel, ...gerisi] = s.replace(/^#/, "").split(":");
  const sunucu = gerisi.join(":") || sunucum;
  return yerel && sunucu ? { kimlik: `#${yerel}:${sunucu}`, via: [] } : null;
}
