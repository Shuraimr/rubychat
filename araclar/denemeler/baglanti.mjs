// Links that lead into the app: matrix.to and matrix:, for rooms by address and by id, for messages and for people.
// Uygulamaya açılan bağlantılar: matrix.to ve matrix:; adresiyle ve kimliğiyle odalar, mesajlar ve kişiler.
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { matrisBaglantiCoz: coz } = await yukle("/src/lib/matrisBaglanti.ts");
  const oda = (kimlik, ek = {}) => ({ tur: "oda", kimlik, via: [], ...ek });

  await t.test("oda adresi: şifrelenmiş, açık ve matrix: biçiminde", () => {
    for (const b of ["https://matrix.to/#/%23kedi:ornek.org", "https://matrix.to/#/#kedi:ornek.org", "matrix:r/kedi:ornek.org", " https://matrix.to/#/%23kedi%3Aornek.org/ "])
      assert.deepEqual(coz(b), oda("#kedi:ornek.org"), b);
  });
  await t.test("oda kimliği, sunucularıyla; 12. sürüm odaların sunucusu yoktur", () => {
    assert.deepEqual(coz("https://matrix.to/#/!abc:ornek.org?via=ornek.org&via=b.org"), oda("!abc:ornek.org", { via: ["ornek.org", "b.org"] }));
    assert.deepEqual(coz("matrix:roomid/abc123?via=ornek.org"), oda("!abc123", { via: ["ornek.org"] }));
  });
  await t.test("bir mesaja giden bağlantı", () => {
    assert.deepEqual(coz("https://matrix.to/#/%23kedi:ornek.org/$olay"), oda("#kedi:ornek.org", { olay: "$olay" }));
    assert.deepEqual(coz("matrix:r/kedi:ornek.org/e/olay"), oda("#kedi:ornek.org", { olay: "$olay" }));
  });
  await t.test("kişi", () => {
    assert.deepEqual(coz("https://matrix.to/#/@ayse:ornek.org"), { tur: "kullanici", kimlik: "@ayse:ornek.org" });
    assert.deepEqual(coz("matrix:u/ayse:ornek.org?action=chat"), { tur: "kullanici", kimlik: "@ayse:ornek.org", sohbet: true });
  });
  await t.test("mesajdaki adresler: web, oda ve kişi; noktalama dışarıda kalır", async () => {
    const { parcala, baglantilar } = await yukle("/src/lib/baglanti/bul.ts");
    const baglar = (m) => parcala(m).filter((p) => p.url).map((p) => p.m);
    const metin = "Gel: #kedi:ornek.org, sonra (@ayse:ornek.org) yaz. https://ornek.org/a?b=1.";
    assert.deepEqual(baglar(metin), ["#kedi:ornek.org", "@ayse:ornek.org", "https://ornek.org/a?b=1"]);
    assert.equal(parcala(metin).map((p) => p.m).join(""), metin);
    assert.deepEqual(coz(parcala("#kedi:ornek.org")[0].url), oda("#kedi:ornek.org"));
    assert.deepEqual(baglar("#a:x.org #b:x.org\n#c:x.org:8448"), ["#a:x.org", "#b:x.org", "#c:x.org:8448"]);
    for (const m of ["ayse@ornek.org:25", "#1:30", "#3:12.5", "renk #fff:", "@Ayşe: merhaba", "C#:net.org"]) assert.deepEqual(baglar(m), [], m);
    assert.deepEqual(baglantilar("#kedi:ornek.org https://matrix.to/#/%23kedi:ornek.org https://github.com/a/b").map((b) => b.tur), ["github"]);
  });
  await t.test("bozuk ya da başka yere giden bağlantı açılmaz", () => {
    for (const b of ["", "https://ornek.org/#/#kedi:ornek.org", "https://matrix.to/#/", "https://matrix.to/#/%23kedi", "https://matrix.to/#/%23ke%20di:ornek.org", "https://matrix.to/#/%23a%23b:ornek.org", "matrix:x/kedi:ornek.org", "https://matrix.to/#/%E0%A4%A"])
      assert.equal(coz(b), null, b);
  });
}
