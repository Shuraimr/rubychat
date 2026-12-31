// One menu at a time (src/lib/tekMenu.ts): opening one closes the other, and never itself.
// Aynı anda tek menü (src/lib/tekMenu.ts): biri açılınca öteki kapanır, kendisi asla.
import assert from "node:assert/strict";

export default async (t, yukle) => {
  const { tekMenu } = await yukle("/src/lib/tekMenu.ts");

  /** A menu that makes a new `kapat` at each opening, as an $effect does · Bir $effect gibi her açılışta yeni bir `kapat` yapan menü */
  const menu = () => {
    const m = { acik: false, birak: () => {} };
    m.ac = () => {
      m.acik = true;
      m.birak = tekMenu(() => {
        m.acik = false;
        m.birak();
      });
    };
    m.kapat = () => {
      m.acik = false;
      m.birak();
    };
    return m;
  };

  await t.test("ikinci açılışta kendini kapatmaz", () => {
    const a = menu();
    for (let i = 0; i < 3; i++) {
      a.ac();
      assert.equal(a.acik, true, `${i + 1}. açılış`);
      a.kapat();
    }
  });

  await t.test("biri açılınca öteki kapanır, sonra yine açılabilir", () => {
    const a = menu();
    const b = menu();
    a.ac();
    b.ac();
    assert.deepEqual([a.acik, b.acik], [false, true]);
    a.ac();
    assert.deepEqual([a.acik, b.acik], [true, false]);
  });

  await t.test("eskisinin geç gelen 'kapandı'sı yenisinin kaydını silmez", () => {
    const a = menu();
    const b = menu();
    const c = menu();
    a.ac();
    const gec = a.birak;
    b.ac();
    gec();
    c.ac();
    assert.deepEqual([b.acik, c.acik], [false, true]);
  });
};
