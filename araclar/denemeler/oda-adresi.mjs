import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { adresCoz, adresYap, adresYerel } = await yukle("/src/lib/odaAdresi.ts");

  await t.test("Türkçe ad sade harflere iner", () => {
    assert.equal(adresYap("Kedi Sevenler"), "kedi-sevenler");
    assert.equal(adresYap("  ÇİĞ KÖFTE & Şalgam!! "), "cig-kofte-salgam");
    assert.equal(adresYap("IĞDIR ışığı"), "igdir-isigi");
  });
  await t.test("başka alfabeler kaybolmaz, yalnız işaretten oluşan ad boş kalır", () => {
    assert.equal(adresYap("Котики 2"), "котики-2");
    assert.equal(adresYap("!!! ???"), "");
  });
  await t.test("yazarken sondaki tire durur, bitince gider", () => {
    assert.equal(adresYap("kedi ", true), "kedi-");
    assert.equal(adresYap("kedi "), "kedi");
    assert.equal(adresYap("-_.kedi"), "kedi");
  });
  await t.test("sunucu ve kare işareti ayrılır", () => {
    assert.equal(adresYerel("#kedi:ornek.org"), "kedi");
  });
  await t.test("elle yazılan adres: kare ve kendi sunucum yazılmayabilir", () => {
    const coz = (s) => adresCoz(s, "benim.org");
    for (const s of ["#kedi:benim.org", "kedi:benim.org", "#kedi", " kedi "]) assert.deepEqual(coz(s), { kimlik: "#kedi:benim.org", via: [] });
    assert.deepEqual(coz("#kedi:ornek.org:8448"), { kimlik: "#kedi:ornek.org:8448", via: [] });
    assert.deepEqual(coz("!abc:ornek.org"), { kimlik: "!abc:ornek.org", via: ["ornek.org"] });
    assert.deepEqual(coz("!yeniSurumOdaKimligi"), { kimlik: "!yeniSurumOdaKimligi", via: [] });
    for (const s of ["", "iki kelime", "@ali:ornek.org", "#", "!", ":ornek.org"]) assert.equal(coz(s), null);
  });
}
