// Readable text on any colour (WCAG relative luminance). · Her renkte okunur yazı (WCAG bağıl parlaklık).
const parlaklik = (hex: string): number => {
  const k = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * k(1) + 0.7152 * k(3) + 0.0722 * k(5);
};

/** 1 = the same, 21 = black on white; words need 4.5 · 1 = aynı, 21 = beyazda siyah; yazıya 4.5 gerekir */
export function karsitlik(a: string, b: string): number {
  const [x, y] = [parlaklik(a), parlaklik(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Black or white, whichever is more readable on this colour · Bu renkte hangisi daha okunaklıysa siyah ya da beyaz */
export const okunakliUstRenk = (hex: string): string => (karsitlik("#FFFFFF", hex) > karsitlik("#000000", hex) ? "#FFFFFF" : "#0A0A0A");
