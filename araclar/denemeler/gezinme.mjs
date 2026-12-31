// Back button / Escape layers: one layer per card, and a closed one never blocks the next press.
// Geri tuşu / Escape katmanları: her kart tek katman açar, kapanmış olan sonraki basışı tutmaz.
import assert from "node:assert/strict";

/** A browser history that answers back() a little later, like the real one · back()'e gerçeği gibi az sonra cevap veren tarayıcı geçmişi */
function sahteTarayici() {
  const dinleyen = { popstate: [], keydown: [] };
  const girdiler = [null];
  let yer = 0;
  const eski = { window: globalThis.window, history: globalThis.history, document: globalThis.document };
  globalThis.window = { innerWidth: 400, matchMedia: globalThis.matchMedia, addEventListener: (ad, f) => dinleyen[ad]?.push(f) };
  globalThis.document = { activeElement: null, documentElement: { dataset: {} } };
  const eskiKare = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 1);
  globalThis.HTMLTextAreaElement ??= class {};
  globalThis.HTMLInputElement ??= class {};
  globalThis.history = {
    get state() { return girdiler[yer]; },
    pushState(s) { girdiler.splice(yer + 1); girdiler.push(s); yer++; },
    replaceState(s) { girdiler[yer] = s; },
    back() { setTimeout(() => { if (yer > 0) { yer--; dinleyen.popstate.forEach((f) => f()); } }, 1); },
  };
  return {
    derinlik: () => yer,
    esc: () => dinleyen.keydown.forEach((f) => f({ key: "Escape", preventDefault() {} })),
    bekle: () => new Promise((r) => setTimeout(r, 30)),
    birak: () => Object.assign(globalThis, eski, { requestAnimationFrame: eskiKare }),
  };
}

export default async function (t, yukle) {
  const { gezinme, KAL } = await yukle("/src/lib/durum/gezinme.svelte.ts");
  const w = sahteTarayici();
  try {
    gezinme.baslat();
    const olay = { currentTarget: { inert: false } };

    await t.test("ilk açılış tek katman açar, tek basışla kapanır", async () => {
      let acik = true;
      const kapat = () => (acik = false);
      let id = gezinme.katmanTazele(0, kapat, olay); // onintrostart
      assert.equal(id, 0);
      id = gezinme.katmanAc(kapat); // onMount
      // The entry waits for the first picture · Girdi ilk görüntüyü bekler
      assert.equal(w.derinlik(), 0);
      await w.bekle();
      assert.equal(w.derinlik(), 1);
      w.esc();
      await w.bekle();
      assert.equal(acik, false);
      assert.equal(w.derinlik(), 0, "geçmişte girdi kalmamalı");
      assert.equal(gezinme.katmanUstteMi(id), false, "kapanan katman yığında kalmamalı");
    });

    await t.test("girdisi eklenmeden kapanan katman geçmişte iz bırakmaz", async () => {
      const alt = gezinme.katmanAc(() => {});
      await w.bekle();
      const id = gezinme.katmanAc(() => {});
      gezinme.katmanKapat(id);
      await w.bekle();
      assert.deepEqual([w.derinlik(), gezinme.katmanUstteMi(alt)], [1, true]);
      // One closes and another opens in the same breath · Biri kapanırken aynı anda öteki açılır
      gezinme.katmanKapat(alt);
      const yeni = gezinme.katmanAc(() => {});
      await w.bekle();
      assert.deepEqual([w.derinlik(), gezinme.katmanUstteMi(yeni)], [1, true]);
      w.esc();
      await w.bekle();
      assert.equal(w.derinlik(), 0);
    });

    await t.test("kapanırken yeniden açılan kart katmanını geri alır", async () => {
      let id = gezinme.katmanAc(() => {});
      w.esc();
      id = gezinme.katmanTazele(id, () => {}, olay);
      await w.bekle();
      assert.equal(gezinme.katmanUstteMi(id), true);
      w.esc();
      await w.bekle();
      assert.equal(w.derinlik(), 0);
    });

    await t.test("yalnızca KAL diyen katman açık kalır", async () => {
      let izin = false;
      const id = gezinme.katmanAc(() => (izin ? undefined : KAL));
      w.esc();
      await w.bekle();
      assert.equal(gezinme.katmanUstteMi(id), true);
      izin = true;
      w.esc();
      await w.bekle();
      assert.equal(gezinme.katmanUstteMi(id), false);
      assert.equal(w.derinlik(), 0);
    });
  } finally {
    w.birak();
  }
}
