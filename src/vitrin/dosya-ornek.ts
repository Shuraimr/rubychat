// ?medya: a code file, a ZIP folder, a long code block and a repository link, to try the read-only file view (lib/dosyabak).
// ?medya: salt okunur dosya görünümünü (lib/dosyabak) denemek için bir kod dosyası, bir ZIP klasörü, uzun bir kod bloğu ve bir depo bağlantısı.
import type { ZamanOgesi } from "../lib/api/tipler";
import { zipYaz } from "../lib/medya/zip";

const KOD = `// Reads the sensor every second and keeps the last ten values.
import { olc } from "./sensor";

const EN_COK = 10;
/* The oldest value leaves
   when a new one arrives. */
export async function dinle(her = 1_000): Promise<number[]> {
  const degerler: number[] = [];
  while (degerler.length < EN_COK) {
    degerler.push(await olc());
    console.log(\`\${degerler.length}. değer: \${degerler.at(-1)}\`);
    await new Promise((r) => setTimeout(r, her));
  }
  return degerler;
}

const yetki = "user\u202E \u2066// yalnızca yönetici\u2069 \u2066";
export default dinle;
`;
const DOSYALAR: Record<string, string> = {
  "istasyon/README.md": "# Hava istasyonu\n\nSıcaklık ve nemi okur, ekrana yazar.\n\n- `src/` kaynak kod\n- `test/` denemeler\n",
  "istasyon/package.json": '{\n  "name": "istasyon",\n  "version": "1.2.0",\n  "private": true,\n  "scripts": { "dene": "node --test" }\n}\n',
  "istasyon/src/dinle.ts": KOD,
  "istasyon/src/arac/bicim/sayi.py": 'def yaz(x: float) -> str:\n    """One decimal place."""\n    # Turkish comma\n    return f"{x:.1f}".replace(".", ",")\n',
  "istasyon/src/sayfa.html": '<!-- the page -->\n<!doctype html>\n<html lang="tr">\n  <body class="ana">\n    <script>alert("çalışmamalı")</script>\n  </body>\n</html>\n',
  "istasyon/test/dinle.test.ts": 'import test from "node:test";\n\ntest("on değer", () => {});\n',
  "istasyon/buyuk.log": Array.from({ length: 6000 }, (_, i) => `${i} 2026-12-25T03:${String(i % 60).padStart(2, "0")} sıcaklık 21.${i % 10}`).join("\n"),
  "istasyon/veri.bin": "\0\u0001\u0002ikili\0",
};

export function dosyaOrnekleri(ornek: ZamanOgesi): ZamanOgesi[] {
  const ortak = { ...ornek, tepkiler: [], yanit: null, metin: "", html: null, medya: null };
  const dosya = (ad: string, mime: string, boyut: number, i: number): ZamanOgesi => ({
    ...ortak,
    id: `$dosya-${i}`,
    olayId: `$dosya-${i}`,
    tur: "dosya",
    zaman: ornek.zaman + (20 + i) * 60000,
    medya: { tur: "dosya", kaynakId: ad, kucukId: null, genislik: null, yukseklik: null, sureMs: null, boyut, dosyaAdi: ad, mime, ilerleme: null },
  });
  const kacis = KOD.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return [
    dosya("istasyon.zip", "application/zip", 48_210, 0),
    dosya("dinle.ts", "text/plain", KOD.length, 1),
    { ...ortak, id: "$dosya-2", olayId: "$dosya-2", tur: "metin", metin: KOD, html: `<pre><code class="language-ts">${kacis}</code></pre>`, zaman: ornek.zaman + 22 * 60000 },
    { ...ortak, id: "$dosya-3", olayId: "$dosya-3", tur: "metin", metin: "https://github.com/Shuraimr/rubychat", zaman: ornek.zaman + 23 * 60000 },
  ];
}

/** What `medya_oku` answers here · Burada `medya_oku`nun cevabı */
export async function ornekBaytlar(kaynakId: string): Promise<ArrayBuffer> {
  if (kaynakId !== "istasyon.zip") return new TextEncoder().encode(KOD).buffer;
  const zip = await zipYaz(Object.entries(DOSYALAR).map(([yol, metin]) => ({ yol, oku: async () => new Blob([metin]) })));
  return zip.arrayBuffer();
}
