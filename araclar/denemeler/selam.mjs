// The greeting follows the clock, also past midnight · Selam saate uyar, gece yarısından sonra da
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { vakit, gokyuzu } = await yukle("/src/lib/selam.ts");
  await t.test("the edges of the day", () => {
    assert.deepEqual([4, 5, 10, 11, 16, 17, 22, 23, 0].map(vakit), ["gece", "sabah", "sabah", "gun", "gun", "aksam", "aksam", "gece", "gece"]);
  });

  await t.test("manzaranın göğü: 24 saatin hepsi, karanlık 20'de çöker", () => {
    const g = Array.from({ length: 24 }, (_, i) => gokyuzu(i));
    assert.deepEqual([g[4], g[5], g[10], g[11], g[16], g[17], g[19], g[20], g[23]], ["gece", "sabah", "sabah", "gun", "gun", "aksam", "aksam", "gece", "gece"]);
  });
}
