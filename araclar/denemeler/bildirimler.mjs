// The bell: a notice must end with its cause, and nothing private may reach the browser storage.
// Zil: bildirim nedeniyle birlikte bitmeli, özel hiçbir şey tarayıcı deposuna girmemeli.
import assert from "node:assert/strict";

const oda = (id, okunmamis = 0, ek = {}) => ({ id, okunmamis, bahsedilme: 0, ...ek });

export default async function (t, yukle) {
  const { ilkNotSatiri, surumSirala } = await yukle("/src/lib/surum.ts");
  const yazilan = [];
  const eskiYaz = globalThis.localStorage.setItem;
  globalThis.localStorage.setItem = (_, deger) => yazilan.push(deger);
  const { bildirimMerkezi: zil } = await yukle("/src/lib/durum/bildirimMerkezi.svelte.ts");
  const mesaj = (odaId, metin = "gizli söz", ek = {}) => zil.sohbetEkle({ odaId, metin, baslik: "Elif", baglam: "Kulüp", bahsetme: false, ...ek });
  const surum = (s) => zil.ekle({ id: `guncelleme:${s}`, tur: "guncelleme", baslik: "Yeni sürüm", metin: "not", surum: s });
  const durum = () => zil.ogeler.map((o) => `${o.odaId ?? o.surum}${o.sayi > 1 ? `×${o.sayi}` : ""}${o.kurulu ? " kurulu" : ""}${o.okundu ? "" : " yeni"}`);

  await t.test("sürümler sayı sırasıyla, bitmiş sürüm ön sürümlerinden sonra", () => {
    assert.ok(surumSirala("0.1.0-beta.10", "v0.1.0-beta.9") > 0);
    assert.ok(surumSirala("0.1.0-rc.1", "0.1.0-beta.10") > 0);
    assert.ok(surumSirala("0.1.0", "0.1.0-rc.1") > 0);
    assert.ok(surumSirala("0.2.0-alpha.1", "0.1.0") > 0);
    assert.equal(surumSirala("V0.1.0-beta.9", "0.1.0-beta.9"), 0);
    for (const s of ["", "0.1", "0.1.0.1", "0.1.0-beta.abc", "0.1.0-"]) assert.equal(surumSirala(s, "0.1.0"), null, s);
  });

  await t.test("güncelleme kurulunca bildirimi bunu söyler, dikkat istemeyi bırakır; eskiler gider", () => {
    zil.temizle();
    surum("0.1.0-beta.9");
    surum("0.1.0-beta.10");
    surum("0.1.0-beta.11");
    zil.guncellemeleriEsle("0.1.0-beta.8");
    assert.equal(zil.okunmamis, 3, "henüz hiçbiri kurulmadı ve sunucuya sorulmadı");
    zil.guncellemeleriEsle("0.1.0-beta.10");
    assert.deepEqual(durum().sort(), ["0.1.0-beta.10 kurulu", "0.1.0-beta.11 yeni"]);
    const once = zil.ogeler;
    zil.guncellemeleriEsle("0.1.0-beta.10");
    assert.equal(zil.ogeler, once, "ikinci kez bir şey değişmez");
    zil.guncellemeleriEsle("0.1.0-beta.10", null);
    assert.deepEqual(durum(), ["0.1.0-beta.10 kurulu"], "geri çekilen sürüm sunulmaz");
    surum("0.1.0");
    zil.guncellemeleriEsle("0.1.0");
    assert.deepEqual(durum(), ["0.1.0 kurulu"], "beta'dan çıkış da bir güncellemedir");
    zil.guncellemeleriEsle("0.1.0-beta.12", null);
    assert.deepEqual(durum(), []);
  });

  await t.test("sohbet başına tek satır, sayısıyla; bahsetme okunana dek öne çıkar", () => {
    zil.temizle();
    mesaj("a");
    mesaj("b");
    mesaj("a", "x", { bahsetme: true });
    mesaj("a");
    assert.deepEqual(durum(), ["a×3 yeni", "b yeni"]);
    assert.equal(zil.ogeler[0].tur, "bahsetme");
    zil.sohbetOkundu("a");
    mesaj("a");
    assert.deepEqual(durum(), ["a yeni", "b yeni"]);
    assert.equal(zil.ogeler[0].tur, "mesaj");
  });

  await t.test("başka yerde okunan burada da okunur, ayrılınan odanınki gider", () => {
    zil.temizle();
    zil.sohbetleriEsle([oda("a"), oda("b"), oda("c")]);
    mesaj("a");
    zil.sohbetleriEsle([oda("a"), oda("b"), oda("c")]);
    assert.deepEqual(durum(), ["a yeni"], "liste mesajı henüz saymadı: okunmuş değil");
    mesaj("b");
    zil.sohbetleriEsle([oda("a", 1), oda("b", 1), oda("c")]);
    zil.sohbetleriEsle([oda("a"), oda("b", 1), oda("c")]);
    assert.deepEqual(durum(), ["b yeni", "a"]);
    zil.sohbetleriEsle([oda("a"), oda("c")]);
    assert.deepEqual(durum(), ["a"]);
  });

  await t.test("sürüm notunun özeti başlık değil, söylediği ilk şeydir", () => {
    assert.equal(ilkNotSatiri("## Yenilikler\n- **Yeni** `giriş` ekranı\nSHA256: ab"), "Yeni giriş ekranı");
    assert.equal(ilkNotSatiri("# Küçük düzeltmeler\n\nAPK: ab"), "Küçük düzeltmeler");
    assert.equal(ilkNotSatiri(""), "");
  });

  await t.test("mesaj metni depoya yazılmaz", () => {
    zil.temizle();
    yazilan.length = 0;
    mesaj("a");
    assert.equal(zil.ogeler[0].metin, "gizli söz");
    assert.ok(yazilan.length > 0 && yazilan.every((s) => !s.includes("gizli söz")));
  });
  zil.temizle();
  globalThis.localStorage.setItem = eskiYaz;
}
