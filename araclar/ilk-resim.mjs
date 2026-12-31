// After `npm run build`: what does the app read before it can draw anything? It fails when the first picture falls apart into many files again or the
// splash slips behind the style sheets (see vite.config.ts); on a phone each of those files is a trip of its own.
// `npm run build`den sonra: uygulama bir şey çizebilmek için önce neleri okuyor? İlk resim yine çok dosyaya bölünürse ya da açılış ekranı stillerin
// arkasına düşerse hata verir (bkz. vite.config.ts); telefonda bu dosyaların her biri ayrı bir gidiştir.
import { readFileSync, statSync } from "node:fs";

const kok = process.argv[2] ?? "dist";
const html = readFileSync(`${kok}/index.html`, "utf8");
const bul = (r) => [...html.matchAll(r)].map((m) => m[1]);
const betik = [...bul(/<script[^>]*src="([^"]+)"/g), ...bul(/<link rel="modulepreload"[^>]*href="([^"]+)"/g)];
const stil = bul(/<link rel="stylesheet"[^>]*href="([^"]+)"/g);
const kb = (l) => Math.round(l.reduce((t, y) => t + statSync(kok + y.replace(/^.*?(?=\/assets\/)/, "")).size, 0) / 1024);
console.log(`betik: ${betik.length} dosya, ${kb(betik)} KB · stil: ${stil.length} dosya, ${kb(stil)} KB`);
const hata = [];
if (betik.length > 6) hata.push(`ilk resim ${betik.length} betik istiyor (en çok 6)`);
if (stil.length > 3) hata.push(`ilk resim ${stil.length} stil dosyası istiyor (en çok 3)`);
if (html.indexOf('id="on-acilis"') > html.indexOf('<link rel="stylesheet"')) hata.push("açılış ekranı stillerin arkasında kalmış");
for (const h of hata) console.log(`::error::${h}`);
process.exit(hata.length ? 1 : 0);
