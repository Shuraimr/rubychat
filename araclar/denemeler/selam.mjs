// The greeting follows the clock, also past midnight · Selam saate uyar, gece yarısından sonra da
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { vakit } = await yukle("/src/lib/selam.ts");
  await t.test("the edges of the day", () => {
    assert.deepEqual([4, 5, 10, 11, 16, 17, 22, 23, 0].map(vakit), ["gece", "sabah", "sabah", "gun", "gun", "aksam", "aksam", "gece", "gece"]);
  });
}
