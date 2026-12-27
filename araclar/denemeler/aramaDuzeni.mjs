// Reading and reordering the user's own search · Kullanıcının kendi aramasını okuma ve sıralama
import assert from "node:assert/strict";

export default async (t, yukle) => {
  const { duzenOku, tasi, varsayilanDuzen } = await yukle("/src/lib/aramaDuzeni.ts");
  await t.test("bozuk ya da boş kayıt sade aramayı verir", () => {
    for (const h of [null, "", "{", "null", "[]", "3", '{"acik":"evet","ilk":999,"suzgec":4,"bolum":{"sira":"x"}}']) assert.deepEqual(duzenOku(h), varsayilanDuzen(), String(h));
  });
  await t.test("bilinmeyen atılır, eksik eklenir, Tümü başta ve görünür kalır", () => {
    const d = duzenOku(JSON.stringify({ acik: true, ilk: 12, suzgec: { sira: ["mesajlar", "yok", "tumu", "mesajlar"], gizli: ["tumu", "alanlar"] }, bolum: { sira: ["mesajlar"], gizli: ["sonlar"] } }));
    assert.deepEqual(d.suzgec, { sira: ["tumu", "mesajlar", "okunmamis", "kisiler", "gruplar", "alanlar", "komutlar"], gizli: ["alanlar"] });
    assert.deepEqual(d.bolum, { sira: ["mesajlar", "sohbetler", "sonlar", "komutlar"], gizli: ["sonlar"] });
    assert.equal(d.acik, true);
    assert.equal(d.ilk, 12);
  });
  await t.test("taşıma ekranda olmayanı atlar, uçta durur", () => {
    assert.deepEqual(tasi(["a", "b", "c"], "c", -1, ["a", "c"]), ["c", "b", "a"]);
    assert.deepEqual(tasi(["a", "b"], "b", 1, ["a", "b"]), ["a", "b"]);
    assert.deepEqual(tasi(["a", "b"], "a", -1, ["a", "b"]), ["a", "b"]);
  });
};
