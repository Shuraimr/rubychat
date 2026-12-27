// Finding a chat by its name · Sohbeti adıyla bulma
import assert from "node:assert/strict";

export default async (t, yukle) => {
  const { eslesen, katla } = await yukle("/src/lib/adEslesme.ts");
  const ara = (s, ...adlar) => eslesen(adlar.map((ad) => ({ ad })), katla(s)).map((x) => x.ad);
  await t.test("baştan tutan önce, işaret ve büyük harf önemsiz", () => {
    assert.deepEqual(ara("ay", "Dolunay", "Can Aydın", "Ayşe", "Mert"), ["Ayşe", "Can Aydın", "Dolunay"]);
    assert.deepEqual(ara("INONU", "İnönü Kulübü"), ["İnönü Kulübü"]);
  });
  await t.test("harf atlama yalnızca başka eşleşme yokken", () => {
    assert.deepEqual(ara("ktp", "Kitap kulübü", "Mert"), ["Kitap kulübü"]);
    assert.deepEqual(ara("ki", "Kitap", "Kedili"), ["Kitap"]);
    assert.deepEqual(ara("", "B", "A"), ["B", "A"]);
  });
};
