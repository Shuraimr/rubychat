// Turkish puts the ending on the name itself: "Ali'yi", "Can'ı". It follows the last vowel; a name that does not end in a letter we know takes a word instead.
// Türkçe, eki adın kendisine koyar: "Ali'yi", "Can'ı". Ek son ünlüye uyar; bildiğimiz bir harfle bitmeyen ad, ek yerine bir sözcük alır.

const EK: Record<string, string> = { a: "ı", ı: "ı", e: "i", i: "i", o: "u", u: "u", ö: "ü", ü: "ü" };

/** What follows `ad` when something is done to them: "'yi", "'ı"; " adlı kişiyi" for "neo_99" · `ad`a bir şey yapılınca ardından gelen: "'yi", "'ı"; "neo_99" için " adlı kişiyi" */
export function belirtmeEki(ad: string): string {
  // Accents that only mark length or come from other languages · Yalnızca uzunluk gösteren ya da başka dillerden gelen işaretler
  const harfler = ad.trim().toLocaleLowerCase("tr").replace(/[âàáãå]/g, "a").replace(/[êèéë]/g, "e").replace(/[îìíï]/g, "i").replace(/[ôòóõ]/g, "o").replace(/[ûùú]/g, "u");
  const son = harfler.at(-1) ?? "";
  if (!/[a-zçğıöşü]/.test(son)) return " adlı kişiyi";
  const unlu = harfler.match(/[aeıioöuü](?=[^aeıioöuü]*$)/)?.[0];
  if (!unlu) return " adlı kişiyi";
  return `'${son === unlu ? "y" : ""}${EK[unlu]}`;
}
