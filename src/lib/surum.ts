// Versions such as "0.1.0-beta.17" and their order, by the same rules as `Surum` in guncelleme.rs.
// "0.1.0-beta.17" gibi sürümler ve sıraları; guncelleme.rs'teki `Surum` ile aynı kurallar. Bir de sürüm notlarının özeti.

interface Surum { sayilar: number[]; onSurum: string | null; onSayi: number }

function coz(metin: string): Surum | null {
  const m = /^\s*v?(\d+)\.(\d+)\.(\d+)(?:-([^.\s]+)(?:\.(\d+))?)?\s*$/i.exec(metin);
  return m && { sayilar: [+m[1], +m[2], +m[3]], onSurum: m[4]?.toLowerCase() ?? null, onSayi: +(m[5] ?? 0) };
}

/** Below 0: `a` is older; 0: the same; above 0: newer; null: one of them is not a version · 0'dan küçük: `a` daha eski; 0: aynı; büyük: daha yeni; null: biri sürüm değil */
export function surumSirala(a: string, b: string): number | null {
  const x = coz(a);
  const y = coz(b);
  if (!x || !y) return null;
  for (let i = 0; i < 3; i++) if (x.sayilar[i] !== y.sayilar[i]) return x.sayilar[i] - y.sayilar[i];
  // The finished version comes after all of its previews. · Bitmiş sürüm, bütün ön sürümlerinden sonra gelir.
  if (x.onSurum === null || y.onSurum === null) return x.onSurum === y.onSurum ? 0 : x.onSurum === null ? 1 : -1;
  if (x.onSurum !== y.onSurum) return x.onSurum < y.onSurum ? -1 : 1;
  return x.onSayi - y.onSayi;
}

/** The first thing the notes really say: a heading such as "What's new" says nothing yet. · Notların gerçekten söylediği ilk şey: "Yenilikler" gibi bir başlık henüz bir şey söylemez. */
export function ilkNotSatiri(notlar: string): string {
  const satirlar = notlar
    .split(/\r?\n/)
    .map((s) => ({ baslik: /^\s*#/.test(s), metin: s.replace(/^[#*\-•>\s]+/, "").replace(/\*\*|`/g, "").trim() }))
    .filter(({ metin }) => metin && !/^sha-?256/i.test(metin) && !/^(apk|flatpak):/i.test(metin));
  return (satirlar.find((s) => !s.baslik) ?? satirlar[0])?.metin ?? "";
}
