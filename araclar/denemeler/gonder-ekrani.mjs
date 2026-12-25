// What may enter a chat's tray: files, folders as one ZIP, never something empty; every chat has its own; emptying throws away what was on its way.
// Bir sohbetin tepsisine ne girebilir: dosyalar, tek ZIP olarak klasörler, asla boş bir şey; her sohbetinki ayrıdır; boşaltmak yolda olanı atar.
import assert from "node:assert/strict";

const dosyaOgesi = (d) => ({ kind: "file", webkitGetAsEntry: () => ({ isDirectory: false }), getAsFile: () => d });
const girdi = (ad, icerik) => ({ name: ad, isDirectory: false, file: (coz) => coz(new File([icerik], ad)) });
const klasorGirdisi = (ad, icindekiler) => ({
  name: ad,
  isDirectory: true,
  createReader: () => {
    let kalan = [...icindekiler];
    // like the browser: a few at a time, then an empty list · tarayıcı gibi: azar azar, sonunda boş liste
    return { readEntries: (coz) => coz(kalan.splice(0, 2)) };
  },
});
// What a folder looks like when read as a file on Windows · Windows'ta dosya gibi okunan klasör böyle görünür
const klasorOgesi = (g) => ({ kind: "file", webkitGetAsEntry: () => g, getAsFile: () => new File([], g.name) });

export default async function (t, yukle) {
  globalThis.document ??= { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
  globalThis.window ??= globalThis;
  const onceki = globalThis.__TAURI_INTERNALS__;
  globalThis.__TAURI_INTERNALS__ = { transformCallback: () => 1, invoke: async (ad) => ({ yukleme_siniri: 100_000_000, medya_yetenekleri: { videoSikistirma: true, sistemBildirimi: false } })[ad] ?? null };
  const { gonderEkrani, EN_COK_OGE } = await yukle("/src/lib/durum/gonderEkrani.svelte.ts");
  const { aktarilanlar } = await yukle("/src/lib/medya/gelen.ts");
  const { zipOku } = await yukle("/src/lib/medya/zip.ts");
  const ekran = gonderEkrani.tepsi("!oda");
  const ver = (...items) => ekran.getir(aktarilanlar({ items, files: [] }));
  const adlar = () => ekran.ogeler.map((o) => o.dosya.name);

  await t.test("bırakılan klasör boş dosya değil, içindekilerle bir ZIP olur", async () => {
    await ver(klasorOgesi(klasorGirdisi("proje", [girdi("a.txt", "bir"), klasorGirdisi("src", [girdi("b.txt", "iki")]), girdi("c.txt", "üç")])));
    assert.deepEqual(adlar(), ["proje.zip"]);
    const kayitlar = await zipOku(ekran.ogeler[0].dosya);
    assert.deepEqual(kayitlar.map((k) => k.yol).sort(), ["proje/a.txt", "proje/c.txt", "proje/src/b.txt"]);
    ekran.bosalt();
  });

  await t.test("boş dosya alınmaz, tepsi boş yere durmaz", async () => {
    await ver(dosyaOgesi(new File([], "bos.txt")), klasorOgesi(klasorGirdisi("bos", [])));
    assert.equal(ekran.dolu, false);
  });

  await t.test("dolu tepsiye eklenir, sınırda durur", async () => {
    await ver(dosyaOgesi(new File(["x"], "ilk.txt")));
    await ver(...Array.from({ length: 12 }, (_, i) => dosyaOgesi(new File(["x"], `${i}.txt`))));
    assert.equal(ekran.ogeler.length, EN_COK_OGE);
    assert.equal(adlar()[0], "ilk.txt");
    ekran.bosalt();
  });

  await t.test("okunamayan dosya geri çıkarılır", async () => {
    const d = new File(["x"], "yetkisiz.txt");
    d.slice = () => ({ arrayBuffer: () => Promise.reject(new Error("NotReadable")) });
    await ver(dosyaOgesi(new File(["x"], "iyi.txt")), dosyaOgesi(d));
    await new Promise((r) => setTimeout(r, 5));
    assert.deepEqual(adlar(), ["iyi.txt"]);
    ekran.bosalt();
  });

  await t.test("paketlenirken boşaltılan tepsi sonradan dolmaz", async () => {
    let birak;
    const yavas = { name: "yavas.txt", isDirectory: false, file: (coz) => (birak = () => coz(new File(["x"], "yavas.txt"))) };
    const is = ver(klasorOgesi(klasorGirdisi("buyuk", [yavas])));
    await new Promise((r) => setTimeout(r, 5));
    assert.equal(ekran.bekleniyor, "buyuk");
    ekran.bosalt();
    birak();
    await is;
    assert.equal(ekran.ogeler.length, 0);
    assert.equal(ekran.dolu, false);
  });

  await t.test("her sohbetin tepsisi ayrıdır, dönünce yerinde durur", async () => {
    await ver(dosyaOgesi(new File(["x"], "a.txt")));
    assert.equal(gonderEkrani.tepsi("!baska").dolu, false);
    assert.equal(gonderEkrani.tepsi("!oda").ogeler[0].dosya.name, "a.txt");
    gonderEkrani.kapat();
    assert.equal(gonderEkrani.tepsi("!oda").dolu, false);
  });
  globalThis.__TAURI_INTERNALS__ = onceki;
}
