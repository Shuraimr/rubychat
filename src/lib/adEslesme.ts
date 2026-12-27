// Matching a typed word against a name, shared by the launcher and the search in the chat list, so both find the same chats.
// Yazılan sözcüğü adla eşleştirme; launcher ile sohbet listesindeki arama paylaşır, ikisi de aynı sohbetleri bulur.

/** "İnönü" = "inonu": case and accents do not matter · "İnönü" = "inonu": büyük küçük harf ve işaretler önemsiz */
export const katla = (s: string) => s.toLocaleLowerCase("tr").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ı", "i");

/** Smaller = better, -1 = no match: start, word start, inside, letters in order · Küçük = iyi, -1 = yok: baş, kelime başı, içinde, harfler sırayla */
export function puan(ad: string, s: string): number {
  if (!s) return 0;
  const a = katla(ad);
  if (a.startsWith(s)) return 0;
  if (a.includes(` ${s}`)) return 1;
  if (a.includes(s)) return 2;
  let i = 0;
  for (const h of a) if (h === s[i]) i++;
  return i >= s.length ? 3 : -1;
}

/** The matching ones, best first; equals keep the order they came in · Eşleşenler, en iyisi başta; eşitler geldikleri sırada kalır */
export function eslesen<T extends { ad: string }>(l: T[], s: string): T[] {
  const p = l.map((o) => ({ o, p: puan(o.ad, s) })).filter((x) => x.p >= 0);
  // "Letters in order" is a guess for typos: it only speaks when nothing really matches. · "Harfler sırayla" yazım hatası için bir tahmindir: yalnızca gerçek eşleşme yokken konuşur.
  const kesin = p.some((x) => x.p < 3);
  return p.filter((x) => !kesin || x.p < 3).sort((a, b) => a.p - b.p).map((x) => x.o);
}
