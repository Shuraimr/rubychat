// The introduction site: both languages say the same things, the pages are up to date, every theme in the store opens in the app without a complaint
// Tanıtım sitesi: iki dil aynı şeyleri söyler, sayfalar güncel, mağazadaki her tema uygulamada kusursuz açılır
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { metinler, sayfalar } from "../site.mjs";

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
  await t.test("aydınlık başlangıç renkleri tema dosyasıyla aynı", () => {
    const css = readFileSync(new URL("site.css", site), "utf8").match(/:root\[data-taban="acik"\] \{\n([\s\S]+?)\n\}/)[1];
    const tema = readFileSync(new URL("temalar/rose-pine-dawn.toml", site), "utf8");
    const betik = readFileSync(new URL("site.js", site), "utf8").match(/const RENK = \{([\s\S]+?)\};/)[1];
    const tablo = [...betik.matchAll(/(\w+): "(--[\w-]+)"/g)];
    assert.equal(tablo.length, 12);
    for (const [, ad, degisken] of tablo) assert.equal(css.match(new RegExp(`${degisken}: (#\\w+)`))[1], tema.match(new RegExp(`^${ad}\\s*= "(#\\w+)"`, "m"))[1], ad);
  });
  await t.test("mağazadaki temalar", async () => {
    const { cozumle, RENKLER } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const liste = JSON.parse(readFileSync(new URL("temalar/liste.json", site), "utf8"));
    assert.deepEqual([...liste].sort(), readdirSync(new URL("temalar/", site)).filter((a) => a.endsWith(".toml")).map((a) => a.slice(0, -5)).sort());
    for (const ad of liste) {
      const metin = readFileSync(new URL(`temalar/${ad}.toml`, site), "utf8");
      const c = cozumle(`[appearance]\ntheme = "${ad}"\n`, { [ad]: metin }, {});
      assert.deepEqual(c.hatalar, [], ad);
      for (const r of Object.keys(RENKLER)) assert.match(metin, new RegExp(`^${r}\\s*= "#[0-9A-F]{6}"`, "m"), `${ad}: ${r}`);
    }
  });
};
