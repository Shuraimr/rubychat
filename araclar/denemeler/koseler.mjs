// Every corner follows Görünüm › Köşe yarıçapı: no radius written by hand slips back in. · Her köşe Görünüm › Köşe yarıçapı'nı izler: elle yazılmış yarıçap geri sızmaz.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export default async function (t) {
  await t.test("elle yazılmış köşe yarıçapı yok (python3 araclar/koseler.py --yaz)", () => {
    const s = spawnSync("python3", [fileURLToPath(new URL("../koseler.py", import.meta.url))], { encoding: "utf8" });
    assert.equal(s.status, 0, s.stdout + s.stderr);
  });
}
