// The read-only file view: tree, colouring, hidden characters. · Salt okunur dosya görünümü: ağaç, renklendirme, gizli karakterler.
import assert from "node:assert/strict";

const g = (...y) => y.map((yol) => ({ yol, boyut: 1 }));
const duz = (s) => s.map((x) => x.map((p) => p.m).join("")).join("\n");

export default async function (t, yukle) {
  const { agacKur, ilkDosya } = await yukle("/src/lib/dosyabak/agac.ts");
  const { satirlar, temizAd } = await yukle("/src/lib/dosyabak/renk.ts");

  await t.test("ağaç: klasörler önce, tek çocuklu klasörler birleşir", () => {
    const a = agacKur(g("a/b/c/x.ts", "z.md", "a/b/c/y10.ts", "a/b/c/y2.ts"));
    assert.deepEqual(a.map((d) => d.ad), ["a/b/c", "z.md"]);
    assert.deepEqual(a[0].cocuk.map((d) => d.ad), ["x.ts", "y2.ts", "y10.ts"]);
    assert.equal(ilkDosya(g("p/alt/README.md", "p/README.md", "p/x")), "p/README.md");
  });

  await t.test("renklendirme metni hiç değiştirmez", () => {
    const k = 'a = "x" // y\n/* iki\n satır */ `t\n${1}`\nit\'s 0xFF\n\n';
    for (const ad of ["a.ts", "a.py", "a.html", "a.sql", "a.txt", "bilinmeyen"]) assert.equal(duz(satirlar(k, ad).satirlar), k);
  });

  await t.test("çok satırlı yorum bütünüyle yorumdur", () => {
    const { satirlar: s } = satirlar("/* bir\n return new */\nreturn", "a.ts");
    assert.deepEqual(s.map((x) => x.map((p) => p.r)), [["yorum"], ["yorum"], ["sozcuk"]]);
  });

  await t.test("gizli karakterler görünür olur, dosya adında kalmaz", () => {
    const { satirlar: s, gizli } = satirlar('x = "a\u202Eb"', "a.ts");
    assert.equal(gizli, 1);
    assert.ok(s[0].some((p) => p.r === "gizli" && p.m === "U+202E"));
    assert.equal(temizAd("fatura\u202Efdp.exe"), "faturafdp.exe");
  });
}
