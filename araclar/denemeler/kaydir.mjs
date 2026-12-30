// The list moves one row before its edge · Liste kenarından bir satır önce kayar
import assert from "node:assert/strict";

export default async (t, yukle) => {
  globalThis.MutationObserver ??= class { observe() {} };
  globalThis.document ??= { documentElement: {} };
  const { kaymaYolu } = await yukle("/src/lib/kaydir.ts");
  // 50px rows in a 300px list · 300 piksellik listede 50 piksellik satırlar
  await t.test("ortadayken kaymaz", () => assert.equal(kaymaYolu(100, 150, 50, 300), 0));
  await t.test("sondan bir önceki satır son yerinde durur", () => {
    assert.equal(kaymaYolu(200, 250, 50, 300), 0);
    assert.equal(kaymaYolu(250, 300, 50, 300), 50);
  });
  await t.test("baştan ikinci satır son yerinde durur", () => {
    assert.equal(kaymaYolu(50, 100, 50, 300), 0);
    assert.equal(kaymaYolu(0, 50, 50, 300), -50);
  });
  await t.test("listeden yüksek satır başından", () => assert.equal(kaymaYolu(40, 500, 50, 300), 40));
  await t.test("alçak listede satırı ortalar", () => assert.equal(kaymaYolu(0, 50, 50, 80), -15));
};
