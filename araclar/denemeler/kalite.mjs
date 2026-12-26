// The quality menu: a better quality never weighs less than a worse one, and nothing weighs more than the file itself.
// Kalite menüsü: daha iyi kalite asla daha kötüsünden hafif olmaz, hiçbiri dosyanın kendisinden ağır olmaz.
import assert from "node:assert/strict";

const SIRA = ["dusuk", "standart", "yuksek", "orijinal"];
const artiyor = (l, ne) => l.forEach((x, i) => assert.ok(i === 0 || x >= l[i - 1], `${ne}: ${SIRA.map((k, j) => `${k} ${l[j]}`).join(", ")}`));

export default async function (t, yukle) {
  const { tahminiResimBoyutu, bosDuzenleme } = await yukle("/src/lib/medya/resim.ts");
  const { videoPlani } = await yukle("/src/lib/medya/video.ts");

  await t.test("resim: Düşük en hafif, ölçüm varken de yokken de", () => {
    const olcumler = [null, { piksel: 1280 * 720, dusuk: 80_000, standart: 110_000 }, { piksel: 300 * 200, dusuk: 9_000, standart: 9_000 }];
    const kirp = { ...bosDuzenleme(), kirp: { x: 0.2, y: 0, w: 0.3, h: 0.9 } };
    for (const [width, height] of [[1600, 900], [4000, 3000], [900, 6000], [300, 200], [1, 1]])
      for (const o of olcumler)
        for (const d of [bosDuzenleme(), kirp]) artiyor(SIRA.map((k) => tahminiResimBoyutu({ width, height }, d, k, o)), `${width}x${height}`);
  });

  await t.test("resim: ölçülen boyutta gidecekse ölçülen sayı yazılır", () => {
    const o = { piksel: 1280 * 720, dusuk: 80_000, standart: 110_000 };
    assert.equal(tahminiResimBoyutu({ width: 1600, height: 900 }, bosDuzenleme(), "dusuk", o), 80_000);
    assert.equal(tahminiResimBoyutu({ width: 1280, height: 720 }, bosDuzenleme(), "standart", o), 110_000);
  });

  await t.test("video: Düşük en hafif, hiçbiri dosyadan ağır değil", () => {
    for (const [g, y] of [[1280, 720], [1920, 1080], [640, 360], [3840, 2160], [0, 0]])
      for (const bps of [200_000, 500_000, 1_100_000, 2_600_000, 8_000_000, 40_000_000])
        for (const sure of [1, 30, 900])
          for (const sessiz of [false, true]) {
            const boyut = Math.round((bps * sure) / 8);
            const l = SIRA.map((k) => videoPlani(sure, sure, boyut, k, sessiz, 95_000_000, g, y).tahminiBoyut);
            artiyor(boyut > 95_000_000 ? l.slice(0, 3) : l, `${g}x${y} ${bps} bps ${sure} sn`);
            assert.ok(l.every((x) => x <= boyut), `dosyadan ağır: ${l} > ${boyut}`);
          }
  });
}
