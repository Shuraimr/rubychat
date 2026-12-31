// Writes the site's pages from two templates: the first page (sablon.html) and the one for making a theme (sablon-tema.html), each in English and
// Turkish. Real pages, because the services that draw a link's preview run no script. After changing a template, parca/ or metin/*.json:
// `node araclar/site.mjs`; `npm test` notices when it was forgotten.
// Sitenin sayfalarını iki şablondan yazar: ilk sayfa (sablon.html) ve tema yapma sayfası (sablon-tema.html), ikisi de İngilizce ve Türkçe.
// Gerçek sayfalar, çünkü bağlantı önizlemesini çizen hizmetler betik çalıştırmaz. Şablon, parca/ ya da metin/*.json değişince:
// `node araclar/site.mjs`; unutulursa `npm test` fark eder.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = new URL("../site/", import.meta.url);
const YAYIN = "https://shuraimr.github.io/rubychat/";
const oku = (yol) => readFileSync(new URL(yol, SITE), "utf8");
// Only the English address chooses for the reader, and only until they choose themselves; the theme in the address travels along.
// Okur yerine yalnızca İngilizce adres seçer, o da okur kendisi seçene dek; adresteki tema birlikte gider.
const yonlendir = (yol) => `  <script>try{var d=localStorage.getItem("site.dil")}catch(e){}if((d||navigator.language||"").slice(0,2)==="tr")location.replace("${yol}"+location.search+location.hash)</script>\n`;
// Before the first paint: the page starts on Sakura, light or dark as the browser is, at the right hour; site.css holds the first colours of both.
// İlk çizimden önce: sayfa Sakura ile, tarayıcı nasılsa öyle açık ya da koyu, doğru saatte başlar; ikisinin ilk renkleri site.css'te durur.
const ILK_TEMA = `  <script>(function(k,s){if(matchMedia("(prefers-color-scheme: light)").matches)k.taban="acik";k.vakit=s>4&&s<11?"sabah":s>10&&s<17?"gun":s>16&&s<20?"aksam":"gece"})(document.documentElement.dataset,new Date().getHours())</script>\n`;

export const metinler = () => ({ en: JSON.parse(oku("metin/en.json")), tr: JSON.parse(oku("metin/tr.json")) });
export function sayfalar() {
  const m = metinler();
  const kokYol = { en: "", tr: "tr/" };
  return ["en", "tr"].flatMap((dil) => ["ana", "tema"].map((sayfa) => {
    const tema = sayfa === "tema", oteki = dil === "en" ? "tr" : "en", yol = (d) => kokYol[d] + (tema ? m[d].yYol : "");
    const kok = "../".repeat(yol(dil).split("/").length - 1);
    const deger = {
      ...m[dil], dil, kok, yayin: YAYIN, adres: YAYIN + yol(dil), adresEn: YAYIN + yol("en"), adresTr: YAYIN + yol("tr"), otekiYol: kok + yol(oteki) || "./",
      ev: tema ? "../" : "", temaYol: tema ? "#" : m[dil].yYol, temaBurada: tema ? ' aria-current="page"' : "", betik: tema ? "atolye.js" : "site.js",
      baslik: tema ? m[dil].yBaslik : m[dil].h1, ...(tema && { baslikSekme: m[dil].yBaslikSekme, tanim: m[dil].yTanim }),
      yonlendir: dil === "en" ? yonlendir(kok + yol("tr")) : "", ilkTema: ILK_TEMA, js: JSON.stringify(m[dil].js).replaceAll("<", "\\u003c"),
    };
    const html = oku(tema ? "sablon-tema.html" : "sablon.html").replace(/\{\{>(\w+)\}\}/g, (_, ad) => oku(`parca/${ad}.html`)).replace(/\{\{(\w+)\}\}/g, (_, ad) => {
      if (typeof deger[ad] !== "string") throw new Error(`${dil}: "${ad}" yok`);
      return deger[ad];
    });
    return { yol: `${yol(dil)}index.html`, html: html.replace("<!doctype html>", "<!doctype html>\n<!-- Written by araclar/site.mjs from site/sablon*.html; do not edit here · araclar/site.mjs yazar, burada düzenleme -->") };
  }));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const { yol, html } of sayfalar()) {
    mkdirSync(new URL("./", new URL(yol, SITE)), { recursive: true });
    writeFileSync(new URL(yol, SITE), html);
    console.log(`site/${yol}`);
  }
}
