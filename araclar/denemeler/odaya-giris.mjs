// What a room card offers: the one button that can work, or the reason there is none.
// Oda kartının sunduğu: işe yarayabilecek tek düğme ya da neden düğme olmadığı.
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { girisEylemi, GIRIS_METNI, GIRIS_NEDENI, girilemez } = await yukle("/src/lib/durum/odayaGir.svelte.ts");
  const dene = (icinde, katilim, bekleyen = null) => girisEylemi(icinde, { katilim, bekleyen });

  await t.test("içerideysem açılır, davetliysem kabul edilir", () => {
    assert.equal(dene(true, "acik"), "ac");
    assert.equal(dene(true, "kapali", "yasak"), "ac");
    assert.equal(dene(false, "acik", "davet"), "kabul");
    assert.equal(dene(false, "kapali", "davet"), "kabul");
  });
  await t.test("kapıya göre katıl, iste ya da kapalı", () => {
    assert.equal(dene(false, "acik"), "katil");
    assert.equal(dene(false, "kapi"), "iste");
    assert.equal(dene(false, "kapali"), "kapali");
  });
  await t.test("isteğim beklerken yeniden istenmez; oda herkese açıldıysa beklenmez", () => {
    assert.equal(dene(false, "kapi", "istek"), "istendi");
    assert.equal(dene(false, "acik", "istek"), "katil");
    assert.equal(dene(false, "acik", "yasak"), "yasak");
  });
  await t.test("önizleme yoksa nedeni ayrılır: olmayan adres, susan sunucu, bağlantı yok", async () => {
    const { onizlemeSorunu } = await yukle("/src/lib/durum/matrisBaglanti.svelte.ts");
    assert.equal(onizlemeSorunu({ tur: "oda_bulunamadi", mesaj: "" }).tur, "yok");
    assert.equal(onizlemeSorunu({ tur: "matrix", mesaj: "M_UNRECOGNIZED" }).tur, "gizli");
    assert.equal(onizlemeSorunu({ tur: "yetki", mesaj: "" }).tur, "gizli");
    assert.ok(onizlemeSorunu({ tur: "ag", mesaj: "zaman_asimi" }).metin);
  });
  await t.test("her hâlin düğme yazısı, basılamayanın nedeni var", () => {
    for (const e of ["ac", "kabul", "katil", "iste", "istendi", "yasak", "kapali"]) {
      assert.ok(GIRIS_METNI[e], e);
      if (girilemez(e)) assert.ok(GIRIS_NEDENI[e], e);
    }
  });
}
