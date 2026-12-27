// What a theme is, shared by the page (site.js) and by the step that puts a sent theme into the store (araclar/tema-al.mjs).
// Temanın ne olduğu; sayfa (site.js) ve gönderilen temayı mağazaya koyan adım (araclar/tema-al.mjs) birlikte kullanır.

/** The twelve colours in the order the address carries them; the same names as RENKLER in sema.ts · Adresteki sırasıyla on iki renk; adlar sema.ts'teki RENKLER ile aynı */
export const SIRA = ["background", "sidebar", "card", "raised", "border", "border_soft", "text", "text_soft", "accent", "error", "success", "warning"];

export const kodYaz = (taban, renk) => `${taban}-${SIRA.map((a) => renk[a].slice(1)).join("")}`;
/** Whatever is not exactly "dark-" or "light-" and twelve colours is refused · Tam olarak "dark-" ya da "light-" ve on iki renk olmayan reddedilir */
export function kodCoz(metin) {
  const [, taban, renkler] = metin.match(/^(dark|light)-([0-9A-Fa-f]{72})$/) ?? [];
  return renkler ? { taban, renk: Object.fromEntries(SIRA.map((a, i) => [a, `#${renkler.slice(i * 6, i * 6 + 6).toUpperCase()}`])) } : null;
}
export function dosyaYaz(bas, taban, renk) {
  const en = Math.max(...SIRA.map((a) => a.length));
  return `${bas}base = "${taban}"\n\n[colors]\n${SIRA.map((a) => `${a.padEnd(en)} = "${renk[a]}"`).join("\n")}\n`;
}

export const parlaklik = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const karsitlik = (a, b) => {
  const [koyu, acik] = [parlaklik(a), parlaklik(b)].sort((x, y) => x - y);
  return (acik + 0.05) / (koyu + 0.05);
};
/** The first pair that is hard to read, [what, on what], or null · Zor okunan ilk çift, [ne, neyin üstünde], ya da null */
export function zorOkunan(renk) {
  for (const [ne, en] of [["text", 4.5], ["text_soft", 3], ["accent", 3]])
    for (const zemin of ["background", "sidebar", "card"]) if (karsitlik(renk[ne], renk[zemin]) < en) return [ne, zemin];
  return null;
}
