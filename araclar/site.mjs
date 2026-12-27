// Writes the site's two pages from one template: site/index.html (English) and site/tr/index.html. Two real pages, because the services that
// draw a link's preview run no script. After changing sablon.html or metin/*.json: `node araclar/site.mjs`; `npm test` notices when it was forgotten.
// Sitenin iki sayfasını tek şablondan yazar: site/index.html (İngilizce) ve site/tr/index.html. İki gerçek sayfa, çünkü bağlantı önizlemesini
// çizen hizmetler betik çalıştırmaz. sablon.html ya da metin/*.json değişince: `node araclar/site.mjs`; unutulursa `npm test` fark eder.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = new URL("../site/", import.meta.url);
const YAYIN = "https://shuraimr.github.io/rubychat/";
const oku = (yol) => readFileSync(new URL(yol, SITE), "utf8");
// Only the English address chooses for the reader, and only until they choose themselves; the theme in the address travels along.
// Okur yerine yalnızca İngilizce adres seçer, o da okur kendisi seçene dek; adresteki tema birlikte gider.
const YONLENDIR = `  <script>try{var d=localStorage.getItem("site.dil")}catch(e){}if((d||navigator.language||"").slice(0,2)==="tr")location.replace("tr/"+location.search+location.hash)</script>\n`;
// Before the first paint: a light browser starts on Rosé Pine Dawn, whose colours site.css holds; otherwise the page would flash dark first.
// İlk çizimden önce: aydınlık tarayıcı, renkleri site.css'te duran Rosé Pine Dawn ile başlar; yoksa sayfa önce karanlık görünüp değişirdi.
const ILK_TEMA = `  <script>try{var t=localStorage.getItem("site.tema")}catch(e){}if(location.hash.indexOf("#tema=")===0)t=location.hash.slice(6);if(t?t==="rose-pine-dawn":matchMedia("(prefers-color-scheme: light)").matches)document.documentElement.dataset.taban="acik"</script>\n`;

export const metinler = () => ({ en: JSON.parse(oku("metin/en.json")), tr: JSON.parse(oku("metin/tr.json")) });
export function sayfalar() {
  const sablon = oku("sablon.html");
  return Object.entries(metinler()).map(([dil, m]) => {
    const deger = {
      ...m, dil, yayin: YAYIN, kok: dil === "en" ? "" : "../", adres: YAYIN + (dil === "en" ? "" : "tr/"),
      otekiYol: dil === "en" ? "tr/" : "../", yonlendir: dil === "en" ? YONLENDIR : "", ilkTema: ILK_TEMA, js: JSON.stringify(m.js).replaceAll("<", "\\u003c"),
    };
    const html = sablon.replace(/\{\{(\w+)\}\}/g, (_, ad) => {
      if (typeof deger[ad] !== "string") throw new Error(`${dil}: "${ad}" yok`);
      return deger[ad];
    });
    return { yol: dil === "en" ? "index.html" : "tr/index.html", html: html.replace("<!doctype html>", "<!doctype html>\n<!-- Written by araclar/site.mjs from sablon.html; do not edit here · araclar/site.mjs yazar, burada düzenleme -->") };
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(new URL("tr/", SITE), { recursive: true });
  for (const { yol, html } of sayfalar()) writeFileSync(new URL(yol, SITE), html);
  console.log("site/index.html, site/tr/index.html");
}
