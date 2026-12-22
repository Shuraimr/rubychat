import assert from "node:assert/strict";

const oda = (ek) => ({ id: "!a:x", takmaAd: null, ad: "A", avatarHarf: "A", avatarMxc: null, sonMesaj: null, sonZaman: 0, sonBenden: false, sonGonderen: null, sonDurum: null, sessiz: false, okunmamis: 0, isaretli: false, bahsedilme: 0, sifreli: false, dm: false, davet: false, alan: false, sabit: false, ...ek });

export default async function (t, yukle) {
  // The backend, as far as the drafts need it · Taslakların gerektirdiği kadar arka uç
  const cagrilar = [];
  let kayitli = {};
  let bekle = null;
  globalThis.document ??= { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
  globalThis.window ??= globalThis;
  globalThis.__TAURI_INTERNALS__ = {
    transformCallback: () => 0,
    async invoke(ad, arg) {
      if (ad === "taslak_yaz") {
        cagrilar.push([arg.kullaniciId, arg.odaId, arg.taslak.metin]);
        return null;
      }
      if (ad === "taslaklari_al") {
        await bekle;
        return kayitli;
      }
      return ad === "odalari_al" ? [] : null;
    },
  };
  globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };
  const { dikkatIster, dikkatSayisi, klasorSec, odaSirala, odalar } = await yukle("/src/lib/durum/odalar.svelte.ts");
  const { paylas } = await yukle("/src/lib/paylas.ts");
  const biraz = () => new Promise((r) => setTimeout(r, 5));

  await t.test("sessiz oda yalnızca bahsedilince ya da işaretlenince dikkat ister", () => {
    assert.equal(dikkatIster(oda({ okunmamis: 3 })), true);
    assert.equal(dikkatIster(oda({ okunmamis: 3, sessiz: true })), false);
    assert.equal(dikkatIster(oda({ okunmamis: 3, sessiz: true, bahsedilme: 1 })), true);
    assert.equal(dikkatIster(oda({ okunmamis: 1, sessiz: true, isaretli: true })), true);
    assert.equal(dikkatSayisi(oda({ okunmamis: 40, sessiz: true, bahsedilme: 2 })), 2);
    assert.equal(dikkatSayisi(oda({ okunmamis: 40, sessiz: true })), 0);
  });

  await t.test("sıra: davetler üstte, sonra yeniden eskiye; mesajsız oda en altta", () => {
    const sirali = [oda({ id: "bos", sonZaman: null }), oda({ id: "eski", sonZaman: 1 }), oda({ id: "davet", davet: true }), oda({ id: "yeni", sonZaman: 2 })].sort((a, b) => odaSirala(a, b, "son"));
    assert.deepEqual(sirali.map((o) => o.id), ["davet", "yeni", "eski", "bos"]);
  });

  await t.test("şerit klasörü: açık, dikkat isteyen ve sabitli sohbet yer bulur; gösterim listedeki sıradır", () => {
    const l = [oda({ id: "yeni" }), oda({ id: "ikinci" }), oda({ id: "sessiz", okunmamis: 9, sessiz: true }), oda({ id: "sabit", sabit: true }), oda({ id: "alan", alan: true, okunmamis: 4 }), oda({ id: "davet", davet: true }), oda({ id: "eski", okunmamis: 2 }), oda({ id: "acik" })];
    const idler = (acik, adet, kaynak = l) => klasorSec(kaynak, acik, adet).map((o) => o.id);
    assert.deepEqual(idler("acik", 4), ["sabit", "yeni", "eski", "acik"]);
    assert.deepEqual(idler(null, 1), ["eski"]);
    // Read while open: it keeps its place · Açıkken okundu: yerinde kalır
    const okundu = l.map((o) => (o.id === "eski" ? { ...o, okunmamis: 0 } : o));
    assert.deepEqual(idler("eski", 3, okundu), idler("eski", 3));
    assert.equal(idler(null, 99).length, 6);
  });

  await t.test("değişmeyen satır eski nesnesini korur", () => {
    const eski = [oda({ id: "1" }), oda({ id: "2" })];
    assert.equal(paylas(eski, eski.map((o) => ({ ...o })), (o) => o.id), eski);
    const yeni = paylas(eski, [{ ...eski[0] }, { ...eski[1], okunmamis: 1 }], (o) => o.id);
    assert.equal(yeni[0], eski[0]);
    assert.notEqual(yeni[1], eski[1]);
  });

  await t.test("taslak: yükleme, araya yazma, gönderince hemen silme", async () => {
    kayitli = { "!a:x": { metin: "eski a", bahisler: [] }, "!b:x": { metin: "eski b", bahisler: [] } };
    let birak;
    bekle = new Promise((r) => (birak = r));
    void odalar.baslat("@ben:x");
    await biraz();
    odalar.taslakYaz("!a:x", "yeni a", []);
    birak();
    await biraz();
    assert.deepEqual({ ...odalar.taslaklar }, { "!a:x": "yeni a", "!b:x": "eski b" });

    odalar.taslakYaz("!a:x", "", []);
    await biraz();
    assert.deepEqual(cagrilar, [["@ben:x", "!a:x", ""]]);
  });

  await t.test("taslak: çıkışta bekleyen kayıt yazıldığı hesaba gider", async () => {
    cagrilar.length = 0;
    odalar.taslakYaz("!b:x", "yarım", []);
    odalar.durdur();
    await biraz();
    assert.deepEqual(cagrilar, [["@ben:x", "!b:x", "yarım"]]);
    assert.deepEqual({ ...odalar.taslaklar }, {});
  });
}
