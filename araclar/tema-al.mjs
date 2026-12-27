// Puts a theme sent through .github/ISSUE_TEMPLATE/tema.yml into the store. The request is a stranger's text: only a name, twelve colours and
// an address are taken out of it, each checked, and the file is written anew from them. Run by .github/workflows/tema.yml.
// .github/ISSUE_TEMPLATE/tema.yml ile gönderilen temayı mağazaya koyar. İstek bir yabancının yazısıdır: içinden yalnızca bir ad, on iki renk ve
// bir adres alınır, her biri denetlenir, dosya onlardan yeniden yazılır. .github/workflows/tema.yml çalıştırır.
//
//   ISTEK="$(cat istek.md)" ACAN=kullanici node araclar/tema-al.mjs
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dosyaYaz, kodCoz, SIRA, zorOkunan } from "../site/tema.js";

const TEMALAR = new URL("../site/temalar/", import.meta.url);
/** The form's headings start with these; `npm test` compares them · Formun başlıkları bunlarla başlar; `npm test` karşılaştırır */
export const BASLIK = { ad: "Theme name", baglanti: "Theme link", asil: "Original theme" };
const AYRILMIS = ["system", "dark", "light", "rubychat", "my-theme", "benim-temam", "deneme"];
const sorun = (en, tr) => ({ sorun: `${en}\n\n${tr}` });

export const dosyaAdi = (ad) => ad.toLocaleLowerCase("tr").replaceAll("ı", "i").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** The file to add, or what is wrong with the request · Eklenecek dosya ya da istekte neyin yanlış olduğu */
export function coz(istek, acan, magaza) {
  const bolum = Object.fromEntries(istek.replaceAll("\r", "").split(/^### /m).slice(1).reverse().map((b) => {
    const [bas, ...govde] = b.split("\n");
    return [Object.keys(BASLIK).find((a) => bas.startsWith(BASLIK[a])), govde.join("\n").trim().replace(/^_No response_$/, "")];
  }));
  const ad = (bolum.ad ?? "").replace(/\s+/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '&+-]{1,29}$/u.test(ad)) return sorun("The name must be 2 to 30 letters, digits or spaces.", "Ad 2 ile 30 arası harf, rakam ya da boşluktan oluşmalı.");
  const dosya = dosyaAdi(ad);
  if (dosya.length < 2) return sorun("The name needs at least two Latin letters or digits.", "Adda en az iki Latin harfi ya da rakam olmalı.");
  if (AYRILMIS.includes(dosya) || Object.hasOwn(magaza, dosya)) return sorun(`The name “${ad}” is taken.`, `“${ad}” adı alınmış.`);
  const tema = kodCoz((bolum.baglanti ?? "").match(/^https:\/\/shuraimr\.github\.io\/rubychat\/(?:tr\/)?#tema=([\w-]+)$/)?.[1] ?? "");
  if (!tema) return sorun("The theme link is not complete. Send it again with the button on the site.", "Temanın bağlantısı eksik. Sitedeki düğmeyle yeniden gönder.");
  const zor = zorOkunan(tema.renk);
  if (zor) return sorun(`\`${zor[0]}\` is hard to read on \`${zor[1]}\`.`, `\`${zor[0]}\`, \`${zor[1]}\` üstünde zor okunuyor.`);
  const ayni = Object.keys(magaza).find((d) => SIRA.every((a) => magaza[d].includes(`"${tema.renk[a]}"`)));
  if (ayni) return sorun(`The store already has these colours: ${ayni}.`, `Mağazada bu renkler zaten var: ${ayni}.`);
  if (bolum.asil && !/^https:\/\/[\w./~%+-]{4,200}$/.test(bolum.asil)) return sorun("The original theme's address must start with https://.", "Asıl temanın adresi https:// ile başlamalı.");
  if (!/^[A-Za-z0-9-]{1,39}$/.test(acan)) throw new Error("ACAN geçersiz");
  return { ad, dosya, metin: dosyaYaz(`# ${ad}. Colours by ${acan}, MIT${bolum.asil ? `, after ${bolum.asil}` : ""}\n# config.toml:  theme = "${dosya}"\n\n`, tema.taban, tema.renk) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const liste = JSON.parse(readFileSync(new URL("liste.json", TEMALAR), "utf8"));
  const s = coz(process.env.ISTEK ?? "", process.env.ACAN ?? "", Object.fromEntries(liste.map((d) => [d, readFileSync(new URL(`${d}.toml`, TEMALAR), "utf8")])));
  if (!s.sorun) {
    if (existsSync(new URL(`${s.dosya}.toml`, TEMALAR))) throw new Error(`${s.dosya}.toml var ama liste.json'da yok`);
    writeFileSync(new URL(`${s.dosya}.toml`, TEMALAR), s.metin);
    writeFileSync(new URL("liste.json", TEMALAR), `[${[...liste, s.dosya].map((d) => JSON.stringify(d)).join(", ")}]\n`);
  }
  console.log(s.sorun ?? s.metin);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, s.sorun ? `sorun<<__SON__\n${s.sorun}\n__SON__\n` : `ad=${s.ad}\ndosya=${s.dosya}\n`);
}
