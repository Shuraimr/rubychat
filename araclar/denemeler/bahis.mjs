import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { trKatla, tetikBul, bahisUygula, bahisleriGuncelle, bahisleriTopla } = await yukle("/src/lib/bicim/bahis.ts");

  await t.test("Türkçe harfler aramada katlanır", () => {
    for (const s of ["Işık", "ISIK", "işık", "İsık", "isik"]) assert.equal(trKatla(s), "isik");
  });

  await t.test("@ yalnızca sözcük başında öneri açar", () => {
    assert.equal(tetikBul("selam @ay", 9)?.sorgu, "ay");
    assert.equal(tetikBul("posta@ay", 8), null);
  });

  await t.test("aynı adlı iki kişi karışmaz, silinen düşer", () => {
    const ali = (kullaniciId) => ({ tur: "kisi", kullaniciId, ad: "Ali", avatarMxc: null });
    let d = bahisUygula("@a", [], { bas: 0, son: 2, sorgu: "a" }, ali("@ali1:x"));
    d = bahisUygula(`${d.metin}@a`, d.bahisler, { bas: 5, son: 7, sorgu: "a" }, ali("@ali2:x"));
    assert.equal(d.metin, "@Ali @Ali ");
    assert.deepEqual(bahisleriTopla(d.metin, d.bahisler).kullanicilar, ["@ali1:x", "@ali2:x"]);
    // The first one is deleted (caret at the start) · İlki silinir (imleç başta)
    const kalan = bahisleriGuncelle(d.metin, "@Ali ", d.bahisler, 0);
    assert.deepEqual(bahisleriTopla("@Ali ", kalan).kullanicilar, ["@ali2:x"]);
  });
}
