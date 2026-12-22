// The tiles of a call: they fit, never cover each other and nobody sits alone without a reason.
// Arama kutuları: sığar, birbirini örtmez, kimse nedensiz yere tek başına oturmaz.
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { ARALIK, dizilim } = await yukle("/src/lib/arama-ec/izgara.ts");
  const boyut = (n, d) => {
    const sira = Math.ceil(n / d.sutun);
    return { en: d.sutun * d.kutu + (d.sutun - 1) * ARALIK, boy: (sira * d.kutu * 3) / 4 + (sira - 1) * ARALIK };
  };

  await t.test("bilinen ekranlarda beklenen dizilim", () => {
    const sutun = (n, en, boy) => dizilim(n, en, boy).sutun;
    assert.equal(sutun(2, 343, 630), 1, "dik telefonda iki kişi alt alta");
    assert.equal(sutun(3, 343, 630), 2);
    assert.equal(sutun(4, 343, 630), 2);
    assert.equal(sutun(4, 780, 210), 4, "yan telefonda dört kişi yan yana");
    assert.equal(sutun(2, 1408, 740), 2, "geniş pencerede iki kişi yan yana");
    assert.equal(sutun(3, 1043, 604), 3);
    assert.equal(sutun(4, 1043, 604), 2, "dört kişi ikişer ikişer");
    assert.equal(sutun(4, 1800, 900), 2);
    assert.equal(sutun(5, 1043, 604), 3);
  });

  await t.test("yatay taşma hiç yok, kutular okunur boydayken dikeyde de sığar", () => {
    for (const [en, boy] of [[288, 420], [343, 630], [780, 210], [1043, 604], [1408, 740], [2400, 1200]])
      for (let n = 1; n <= 40; n++) {
        const d = dizilim(n, en, boy);
        const b = boyut(n, d);
        assert.ok(d.kutu > 0 && b.en <= en, `${n} kişi ${en}x${boy}: en ${b.en}`);
        assert.ok(b.boy <= boy + 1 || d.kutu <= 120, `${n} kişi ${en}x${boy}: boy ${b.boy}`);
      }
  });

  await t.test("ölçü gelmeden de geçerli bir dizilim verir", () => {
    const d = dizilim(4, 0, 0);
    assert.ok(d.sutun >= 1 && Number.isFinite(d.kutu));
  });
}
