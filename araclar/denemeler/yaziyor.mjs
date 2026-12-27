// My "typing…" notice: it must not blink during short pauses, must clear when I stop, and "stopped" always leaves last.
// "Yazıyor…" bildirimim: kısa duraksamada yanıp sönmez, durunca silinir, "durdu" her zaman en son gider.
import assert from "node:assert/strict";
import { mock } from "node:test";

export default async function (t, yukle) {
  const { yaziyorBildirimiKur, YENILE_MS, SESSIZLIK_MS } = await yukle("/src/lib/yaziyorBildirim.ts");
  const bosalt = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
  const kur = async (is) => {
    mock.timers.enable({ apis: ["setTimeout", "Date"], now: 1_000_000 });
    try { await is(async (ms) => { mock.timers.tick(ms); await bosalt(); }); } finally { mock.timers.reset(); }
  };

  await t.test("duraksayarak yazarken hiç sönmez, 10 sn'de bir yenilenir", () => kur(async (gec) => {
    const giden = [];
    const b = yaziyorBildirimiKur(async (y) => { giden.push([Date.now() - 1_000_000, y]); });
    for (let i = 0; i < 20; i++) { b.yazdi(); await gec(3000); }
    assert.ok(giden.every(([, y]) => y), "arada 'durdu' gitmemeli");
    for (let i = 1; i < giden.length; i++) {
      const ara = giden[i][0] - giden[i - 1][0];
      assert.ok(ara >= YENILE_MS && ara < 30_000, `yenileme aralığı ${ara} ms`);
    }
  }));

  await t.test("susunca ve gönderince söner, ikinci kez 'durdu' gitmez", () => kur(async (gec) => {
    const giden = [];
    const b = yaziyorBildirimiKur(async (y) => { giden.push(y); });
    b.yazdi(); await gec(SESSIZLIK_MS);
    assert.deepEqual(giden, [true, false]);
    b.dur(); await gec(0);
    b.yazdi(); await gec(100); b.dur(); await gec(SESSIZLIK_MS * 2);
    assert.deepEqual(giden, [true, false, true, false]);
  }));

  await t.test("yavaş 'yazıyor' bitmeden 'durdu' yola çıkmaz; hata sırayı kilitlemez", () => kur(async (gec) => {
    const giden = []; const bitir = [];
    const b = yaziyorBildirimiKur((y) => { giden.push(y); return new Promise((ok, ret) => bitir.push({ ok, ret })); });
    b.yazdi(); b.dur(); await gec(0);
    assert.deepEqual(giden, [true], "ilki sürerken ikincisi beklemeli");
    bitir[0].ret(new Error("ağ yok")); await gec(0);
    assert.deepEqual(giden, [true, false]);
    b.yazdi(); b.dur(); bitir[1].ok(); await gec(0);
    assert.equal(giden.at(-1), false, "son söz 'durdu' olmalı");
  }));
}
