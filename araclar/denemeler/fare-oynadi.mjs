// The list sliding under a still mouse must not count as a mouse move · Duran farenin altında kayan liste, fare hareketi sayılmamalı
import assert from "node:assert/strict";

export default async function (t, yukle) {
  const { yerNot } = await yukle("/src/lib/fareOynadi.ts");
  await t.test("only a new position counts", () => {
    assert.equal(yerNot(10, 10), false);
    assert.equal(yerNot(10, 10), false);
    assert.equal(yerNot(10, 12), true);
    assert.equal(yerNot(10, 12), false);
  });
}
