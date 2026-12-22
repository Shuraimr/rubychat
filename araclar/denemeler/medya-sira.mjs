// Two chats sending videos at the same time: one encoder, so one line, and the stop button stops the right one.
// Aynı anda video yollayan iki sohbet: kodlayıcı tek, öyleyse sıra tek; durdur düğmesi de doğru olanı durdurur.
import assert from "node:assert/strict";

export default async function (t, yukle) {
  globalThis.document ??= { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
  globalThis.window ??= globalThis;
  const onceki = globalThis.__TAURI_INTERNALS__;
  const kodlanan = [];
  const giden = [];
  let durdurma = 0;
  globalThis.__TAURI_INTERNALS__ = {
    transformCallback: () => 1,
    invoke: async (ad, arg) => {
      if (ad === "medya_yetenekleri") return { videoSikistirma: true, sistemBildirimi: false };
      if (ad === "yukleme_siniri") return 100_000_000;
      if (ad === "medya_parca_yaz") return `ham${Math.random()}`;
      if (ad === "video_akilli_sikistir") return new Promise((bitir, dus) => kodlanan.push({ id: arg.istek.yerelId, bitir: () => bitir({ kimlik: "yeni", mime: "video/mp4" }), dus }));
      if (ad === "video_sikistirmayi_iptal") return void durdurma++;
      if (ad === "medya_gonder") return void giden.push(arg.istek.odaId);
      return null;
    },
  };
  const { medya } = await yukle("/src/lib/durum/medya.svelte.ts");
  await medya.baslat();
  const otur = () => new Promise((r) => setTimeout(r, 15));
  const video = (ad) => ({ dosya: new File([], ad, { type: "video/mp4" }), tur: "video", bitmap: null, duz: {}, kalite: "standart", videoEl: null, onizlemeUrl: null, video: { basla: 0, bitis: 9, sure: 9, kalite: "standart", sessiz: false, genislik: 1920, yukseklik: 1080 } });
  const asama = (oda) => medya.oda(oda)[0]?.asama;

  await t.test("ikinci sohbetin videosu birinciyi bekler", async () => {
    medya.gonder("!a", [video("a.mp4")], "");
    medya.gonder("!b", [video("b.mp4")], "");
    await otur();
    assert.equal(kodlanan.length, 1);
    assert.equal(asama("!a"), "sikistiriliyor");
    assert.equal(asama("!b"), "hazirlaniyor");
    kodlanan[0].bitir();
    await otur();
    assert.deepEqual(giden, ["!a"]);
    assert.equal(kodlanan.length, 2);
    assert.equal(asama("!b"), "sikistiriliyor");
  });

  await t.test("bekleyeni iptal etmek süreni durdurmaz ve bekleyen hiç gitmez", async () => {
    medya.gonder("!c", [video("c.mp4")], "");
    await otur();
    medya.iptalEt(medya.oda("!c")[0].yerelId);
    assert.equal(medya.oda("!c").length, 0);
    assert.equal(durdurma, 0);
    kodlanan[1].bitir();
    await otur();
    assert.deepEqual(giden, ["!a", "!b"]);
    assert.equal(kodlanan.length, 2);
  });

  await t.test("sürenin iptali onu durdurur; düşen video sırayı tıkamaz", async () => {
    medya.gonder("!d", [video("d.mp4")], "");
    medya.gonder("!e", [video("e.mp4")], "");
    await otur();
    medya.iptalEt(medya.oda("!d")[0].yerelId);
    assert.equal(durdurma, 1);
    kodlanan[2].dus({ tur: "diger", mesaj: "iptal edildi" });
    await otur();
    assert.equal(medya.oda("!d").length, 0);
    assert.equal(asama("!e"), "sikistiriliyor");
    kodlanan[3].bitir();
    await otur();
    assert.deepEqual(giden, ["!a", "!b", "!e"]);
    assert.equal(medya.bekleyenler.length, 0);
  });

  globalThis.__TAURI_INTERNALS__ = onceki;
}
