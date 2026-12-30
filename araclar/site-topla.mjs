// Puts together what is published of the introduction site: the pages, the files they use and the app as a demo under dene/. The page sources
// (sablon*.html, parca/, metin/, kapak.html) stay out. Stops if a page or the style asks for a file that is not there.
// Tanıtım sitesinin yayınlanan kısmını toplar: sayfalar, kullandıkları dosyalar ve dene/ altında deneme olarak uygulama. Sayfaların kaynakları
// (sablon*.html, parca/, metin/, kapak.html) girmez. Bir sayfa ya da stil olmayan bir dosya isterse durur.
//
//   node araclar/site-topla.mjs <hedef klasör> <sürüm> [<vitrin derlemesi, ör. dist>]
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { sayfalar as yazilan } from "./site.mjs";

const [hedef, surum, vitrin] = process.argv.slice(2);
if (!hedef || !/^\d+\.\d+\.\d+$/.test(surum ?? "")) throw new Error("kullanım: node araclar/site-topla.mjs <hedef> <sürüm> [<vitrin>]");
const site = new URL("../site/", import.meta.url).pathname;
mkdirSync(hedef, { recursive: true });
const al = (ad) => cpSync(join(site, ad), join(hedef, ad), { recursive: true, dereference: true });

const sayfalar = yazilan().map((s) => s.yol);
["site.css", "tema.js", "cizim.js", "palet.js", "atolye.js", "temalar", "rakun", "kapak-tr.png", "kapak-en.png", ...sayfalar].forEach(al);
// The download links point at the release that is out, whatever the source says. · İndirme bağlantıları, kaynakta ne yazarsa yazsın yayındaki sürümü gösterir.
const betik = readFileSync(join(site, "site.js"), "utf8");
if (!/^const SURUM = ".*";$/m.test(betik)) throw new Error("site.js içinde SURUM yok");
writeFileSync(join(hedef, "site.js"), betik.replace(/^const SURUM = ".*";$/m, `const SURUM = "${surum}";`));

// Only the pictures and fonts in use: maskot/, fonts/ and marka/ belong to the app and hold more. · Yalnızca kullanılan resimler ve yazı tipleri: maskot/, fonts/ ve marka/ uygulamanındır, içlerinde fazlası var.
const eksik = [];
for (const dosya of [...sayfalar, "site.css"]) {
  const metin = readFileSync(join(site, dosya), "utf8");
  for (const [, , yol] of metin.matchAll(/(href="|src="|url\(["']?)([^"')#?\s]+)/g)) {
    if (/^(https?:|data:|mailto:)/.test(yol) || yol.endsWith("/")) continue;
    const ad = join(dirname(dosya), yol);
    if (existsSync(join(hedef, ad))) continue;
    if (existsSync(join(site, ad))) al(ad);
    else eksik.push(`${dosya} → ${yol}`);
  }
}
for (const ad of JSON.parse(readFileSync(join(site, "temalar/liste.json"), "utf8"))) if (!existsSync(join(hedef, `temalar/${ad}.toml`))) eksik.push(`temalar/${ad}.toml`);
if (vitrin) cpSync(resolve(vitrin), join(hedef, "dene"), { recursive: true });
if (eksik.length) throw new Error(`eksik dosya:\n${eksik.join("\n")}`);
