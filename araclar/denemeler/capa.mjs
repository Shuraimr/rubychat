import assert from "node:assert/strict";

// A card opened by a button must end up on the screen, with room for its own buttons, wherever that button is.
// Düğmeyle açılan kart, düğme nerede olursa olsun ekranda ve kendi düğmelerine yer kalacak biçimde durmalı.
export default async function (t, yukle) {
  const { capaKonumla } = await yukle("/src/lib/capa.ts");
  const dugme = (left, top, width = 120, height = 44) => ({ dikdortgen: { left, top, width, height, right: left + width, bottom: top + height }, oge: null, yanda: false });

  await t.test("kart her zaman ekranın içinde kalır", () => {
    for (const [vw, vh] of [[1440, 900], [1075, 760], [900, 480], [820, 360]])
      for (let y = 0; y <= vh - 44; y += 20)
        for (const x of [0, 200, vw - 130]) {
          const k = capaKonumla(dugme(x, y), 420, vw, vh);
          const ust = k.ust ?? vh - k.alt - k.maxYukseklik;
          assert.ok(ust >= 8 && ust + k.maxYukseklik <= vh - 8 + 1e-6, `${vw}x${vh} düğme ${x},${y}: ${ust}..${ust + k.maxYukseklik}`);
          assert.ok(k.sol >= 8 && k.sol + Math.min(420, vw - 16) <= vw - 8 + 1e-6, `${vw}x${vh} düğme ${x},${y}: sol ${k.sol}`);
        }
  });
  await t.test("iki yanda da yer yoksa kart düğmenin üstüne kayar, sıkışmaz", () => {
    assert.equal(capaKonumla(dugme(500, 360), 420, 1075, 760).maxYukseklik, 440);
    assert.equal(capaKonumla(dugme(300, 150), 420, 820, 360).maxYukseklik, 344);
  });
  await t.test("sayfadaki satırın kartı o sayfanın içinde kalır: başlığa ve yan sütuna taşmaz", () => {
    for (const [vw, vh, left] of [[1300, 800, 460], [926, 880, 76], [891, 660, 76]]) {
      const sayfa = { left, top: 70, right: vw, bottom: vh, width: vw - left, height: vh - 70 };
      const en = Math.min(700, sayfa.width - 32);
      for (let y = 80; y <= vh - 70; y += 15) {
        const k = capaKonumla({ ...dugme(left + (sayfa.width - en) / 2, y, en, 68), sayfa }, 420, vw, vh);
        const ust = k.ust ?? vh - k.alt - k.maxYukseklik;
        assert.ok(ust >= 70 && ust + k.maxYukseklik <= vh - 8 + 1e-6 && k.maxYukseklik >= 280, `${vw}x${vh} satır ${y}: ${ust}..${ust + k.maxYukseklik}`);
        assert.ok(k.sol >= left && k.sol + 420 <= vw - 8, `${vw}x${vh} satır ${y}: sol ${k.sol}`);
      }
    }
  });
  await t.test("yer varsa kart düğmenin altında açılır", () => {
    assert.equal(capaKonumla(dugme(500, 100), 420, 1440, 900).ust, 152);
  });
}
