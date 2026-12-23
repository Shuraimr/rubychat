// The colours taken from a room's picture · Oda resminden alınan renkler
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { renkleriBul } = await yukle("/src/lib/odaRenk.ts");
  const px = (...l) => l.flatMap(([n, r, g, b, a = 255]) => Array.from({ length: n }, () => [r, g, b, a]).flat());
  const ton = (s) => Number(s.match(/^hsl\((\d+)/)[1]);

  await t.test("beyaz zemindeki logonun rengi alınır", () => assert.equal(ton(renkleriBul(px([500, 255, 255, 255], [76, 220, 20, 60]))[0]), 348));
  await t.test("belirgin ikinci renk bulunur", () => {
    const [a, b] = renkleriBul(px([300, 0, 0, 255], [150, 255, 160, 0]));
    assert.equal(ton(a), 240);
    assert.equal(ton(b), 38);
  });
  await t.test("tek renkte ikincisi komşu tondur", () => assert.equal(ton(renkleriBul(px([576, 0, 0, 255]))[1]), 268));
  await t.test("gri ve saydam resim renk vermez", () => {
    assert.equal(renkleriBul(px([576, 128, 128, 128])), null);
    assert.equal(renkleriBul(px([576, 255, 0, 0, 0])), null);
  });
}
