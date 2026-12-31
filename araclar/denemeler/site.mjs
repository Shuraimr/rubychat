// The introduction site: both languages say the same things, the pages are up to date, every theme in the store opens in the app without a complaint
// Tanıtım sitesi: iki dil aynı şeyleri söyler, sayfalar güncel, mağazadaki her tema uygulamada kusursuz açılır
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { metinler, sayfalar } from "../site.mjs";
import { BASLIK, coz } from "../tema-al.mjs";
import { kodYaz, RENK, SIRA, tekHal, temaOku } from "../../site/tema.js";

const site = new URL("../../site/", import.meta.url);
const anahtarlar = (n, on = "") => Object.entries(n).flatMap(([a, d]) => (typeof d === "object" ? anahtarlar(d, `${on}${a}.`) : [on + a])).sort();

export default async (t, yukle) => {
  await t.test("iki dilde aynı anahtarlar", () => {
    const { tr, en } = metinler();
    assert.deepEqual(anahtarlar(tr), anahtarlar(en));
  });
  await t.test("sayfalar şablonla aynı", () => {
    for (const { yol, html } of sayfalar()) assert.ok(readFileSync(new URL(yol, site), "utf8") === html, `${yol} eski: node araclar/site.mjs`);
  });
  await t.test("başlangıç renkleri tema dosyalarıyla aynı", () => {
    const css = readFileSync(new URL("site.css", site), "utf8");
    assert.deepEqual(Object.keys(RENK), SIRA);
    for (const [secici, taban] of [[":root", "dark"], [':root[data-taban="acik"]', "light"]]) {
      const blok = css.split(`${secici} {\n`)[1].split("\n}")[0];
      const tema = temaOku("sakura", readFileSync(new URL("temalar/sakura.toml", site), "utf8"), taban).renk;
      for (const [ad, degisken] of Object.entries(RENK)) assert.equal(blok.match(new RegExp(`${degisken}: (#\\w+)`))[1], tema[ad], `${taban}: ${ad}`);
    }
  });
  await t.test("çizimlerin yolları tam", () => {
    // A path cut short still opens in the app, only without its end; browsers say so in the console alone · Yarım yazılmış yol uygulamada yine açılır, yalnızca sonu çizilmez; tarayıcı bunu sadece konsola yazar
    const SAYI = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
    for (const ad of readdirSync(new URL("temalar/", site)).filter((a) => a.endsWith(".toml")))
      for (const [, yol] of readFileSync(new URL(`temalar/${ad}`, site), "utf8").matchAll(/^path\s*=\s*"([^"]+)"/gm))
        for (const [, komut, sayilar] of yol.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
          const n = (sayilar.match(/-?(?:\d*\.\d+|\d+)/g) ?? []).length, en = SAYI[komut.toLowerCase()];
          // Arc flags may stand without a space ("0 01") · Yay bayrakları bitişik yazılabilir ("0 01")
          if (komut.toLowerCase() !== "a") assert.ok(en ? n > 0 && n % en === 0 : n === 0, `${ad}: ${komut}${sayilar}`);
        }
  });
  await t.test("mağazadaki temalar", async () => {
    const { cozumle, RENKLER } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const liste = JSON.parse(readFileSync(new URL("temalar/liste.json", site), "utf8"));
    assert.deepEqual([...liste].sort(), readdirSync(new URL("temalar/", site)).filter((a) => a.endsWith(".toml")).map((a) => a.slice(0, -5)).sort());
    for (const ad of liste) {
      const metin = readFileSync(new URL(`temalar/${ad}.toml`, site), "utf8");
      const c = cozumle(`[appearance]\ntheme = "${ad}"\n`, { [ad]: metin }, {});
      assert.deepEqual(c.hatalar, [], ad);
      // The page and the app read the same two halves, and a half taken out alone says the same · Sayfa ile uygulama aynı iki hâli okur, tek başına çıkarılan hâl de aynısını söyler
      for (const taban of ["dark", "light"]) {
        const o = temaOku(ad, metin, taban), tek = temaOku(ad, tekHal(metin, taban)), u = cozumle(`[appearance]\ntheme = "${ad}"\n`, { [ad]: metin }, {}, taban === "light");
        assert.equal(o.taban, taban, ad);
        for (const [r, [d]] of Object.entries(RENKLER)) assert.equal(o.renk[r], (d === "--vurgu" ? u.gorunum.ozelRenk : u.tema.renkler[d]) ?? u.gorunum.ozelRenk, `${ad} ${taban}: ${r}`);
        assert.deepEqual([tek.renk, tek.bolge, tek.manzara, tek.desen], [o.renk, o.bolge, o.manzara, o.desen], `${ad} ${taban}`);
      }
      for (const r of Object.keys(RENKLER)) assert.match(metin, new RegExp(`^${r}\\s*= "#[0-9A-F]{6}"`, "m"), `${ad}: ${r}`);
    }
  });
  await t.test("gönderilen tema", async () => {
    const { cozumle } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const nord = readFileSync(new URL("temalar/nord.toml", site), "utf8");
    const renk = Object.fromEntries(SIRA.map((a) => [a, nord.match(new RegExp(`^${a}\\s*= "(#\\w+)"`, "m"))[1]]));
    const istek = (ad, r = {}, asil = "_No response_") => `### ${BASLIK.ad} · x\r\n\r\n${ad}\n\n### ${BASLIK.baglanti} · x\n\nhttps://shuraimr.github.io/rubychat/#tema=${kodYaz("dark", { ...renk, accent: "#99CCDD", ...r })}\n\n### ${BASLIK.asil}\n\n${asil}`;
    const s = coz(istek("Gece Işığı", {}, "https://example.org/tema"), "biri", { nord });
    assert.equal(s.dosya, "gece-isigi");
    assert.match(s.metin, /^# Gece Işığı\. Colours by biri, MIT, after https:\/\/example\.org\/tema\n/);
    assert.deepEqual(cozumle(`[appearance]\ntheme = "${s.dosya}"\n`, { [s.dosya]: s.metin }, {}).hatalar, []);
    const kotu = [istek("Nord"), istek("dark"), istek("a\"; rm"), istek("../../x"), istek("$(id)"), istek("Yeni", { accent: renk.accent }), istek("Yeni", { text: "#2E3440" }), istek("Yeni", {}, "javascript:1"), istek("Yeni", {}, "https://a.b/\nbase = 1"), istek("Yeni").replace(/tema=dark-../, "tema=dark-"), ""];
    for (const k of kotu) assert.ok(coz(k, "biri", { nord }).sorun, k);
    const form = readFileSync(new URL("../.github/ISSUE_TEMPLATE/tema.yml", site), "utf8");
    for (const [ad, bas] of Object.entries(BASLIK)) assert.match(form, new RegExp(`id: ${ad}\\n    attributes:\\n      label: "${bas} ·`));
  });
};
