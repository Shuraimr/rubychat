// The ZIP writer against the system's own unpacker, and the reader against archives made to harm. · ZIP yazıcı sistemin kendi açıcısıyla, okuyucu da zarar vermek için yapılmış arşivlerle denenir.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export default async function (t, yukle) {
  const { zipYaz, zipOku, zipDosyasi, ZipHatasi } = await yukle("/src/lib/medya/zip.ts");
  const metin = "fn main() { println!(\"merhaba\"); }\n".repeat(400);
  const girdi = (yol, icerik) => ({ yol, oku: async () => new Blob([icerik]), tarih: new Date(2026, 11, 25, 3, 14, 8) });
  const dosyalar = [girdi("proje/src/main.rs", metin), girdi("proje/boş.txt", ""), girdi("proje/görsel ğüş.png", new Uint8Array([1, 2, 3])), girdi("proje/.gitignore", "target\n")];
  const z = await zipYaz(dosyalar);

  await t.test("yazılan arşiv geri okunur", async () => {
    const l = await zipOku(z);
    assert.deepEqual(l.map((k) => k.yol), dosyalar.map((d) => d.yol));
    assert.equal(l[0].yontem, 8);
    assert.ok(l[0].sikisik < l[0].boyut / 5);
    const { veri, kesildi } = await zipDosyasi(z, l[0], 1e6);
    assert.equal(new TextDecoder().decode(veri), metin);
    assert.equal(kesildi, false);
    assert.equal((await zipDosyasi(z, l[1], 10)).veri.length, 0);
  });

  await t.test("python'un zipfile'ı arşivi sağlam bulur", async (a) => {
    const klasor = mkdtempSync(join(tmpdir(), "rubychat-zip-"));
    try {
      const yol = join(klasor, "a.zip");
      writeFileSync(yol, Buffer.from(await z.arrayBuffer()));
      const betik = "import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps([z.testzip(),[i.filename for i in z.infolist()],z.infolist()[0].date_time]))";
      const cikti = execFileSync("python3", ["-I", "-c", betik, yol], { encoding: "utf8" });
      assert.deepEqual(JSON.parse(cikti), [null, dosyalar.map((d) => d.yol), [2026, 12, 25, 3, 14, 8]]);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      a.skip("python3 yok");
    } finally {
      rmSync(klasor, { recursive: true, force: true });
    }
  });

  await t.test("sınırı aşan klasör yarıda durur", async () => {
    let okunan = 0;
    const buyuk = Array.from({ length: 50 }, (_, i) => ({ yol: `${i}.jpg`, oku: async () => (okunan++, new Blob([new Uint8Array(1000)])) }));
    await assert.rejects(zipYaz(buyuk, 5000), (e) => e instanceof ZipHatasi && e.neden === "sinir");
    assert.ok(okunan <= 5, `${okunan} dosya okundu`);
  });

  await t.test("şişen dosya sınırda kesilir", async () => {
    const bomba = await zipYaz([girdi("bomba.txt", new Uint8Array(5_000_000))]);
    const [k] = await zipOku(bomba);
    const { veri, kesildi } = await zipDosyasi(bomba, { ...k, boyut: 10 }, 100_000);
    assert.equal(veri.length, 100_000);
    assert.equal(kesildi, true);
  });

  await t.test("ZIP olmayan ya da kırpılmış dosya reddedilir", async () => {
    await assert.rejects(zipOku(new Blob(["merhaba"])), ZipHatasi);
    await assert.rejects(zipOku(z.slice(200)), ZipHatasi);
    await assert.rejects(zipOku(new Blob([])), ZipHatasi);
  });
}
