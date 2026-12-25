import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "svelte/compiler";

// Svelte drops the spaces at the two ends of a tag or a block: `{#if x} · {y}{/if}` reads "12 members· #address" on screen. A separator
// that stands at such an end must be written `{" · "}`.
// Svelte bir etiketin ya da bloğun iki ucundaki boşluğu atar: `{#if x} · {y}{/if}` ekranda "12 üye· #adres" olur. Böyle bir uçta duran ayraç
// `{" · "}` diye yazılmalı.
const KOK = new URL("../../src/", import.meta.url);

function dolas(dugum, bul) {
  if (!dugum || typeof dugum !== "object") return;
  if (Array.isArray(dugum)) return dugum.forEach((d) => dolas(d, bul));
  if (dugum.type === "Fragment") bul(dugum.nodes);
  for (const [ad, deger] of Object.entries(dugum)) if (ad !== "metadata" && ad !== "parent") dolas(deger, bul);
}

export default async function (t) {
  await t.test("ayraçların yanındaki boşluk ekranda kaybolmaz", () => {
    const bulunan = [];
    for (const ad of readdirSync(KOK, { recursive: true })) {
      if (!ad.endsWith(".svelte")) continue;
      const kaynak = readFileSync(new URL(ad, KOK), "utf8");
      dolas(parse(kaynak, { modern: true }).fragment, (dugumler) => {
        if (dugumler.length < 2) return; // a lone "·" is decoration · tek başına "·" süstür
        const bas = dugumler[0];
        const son = dugumler.at(-1);
        const satir = (d) => `${ad}:${kaynak.slice(0, d.start).split("\n").length}`;
        if (bas.type === "Text" && /^\s+[·•|/–—]/.test(bas.data)) bulunan.push(satir(bas));
        if (son.type === "Text" && /[·•|/–—]\s+$/.test(son.data)) bulunan.push(satir(son));
      });
    }
    assert.deepEqual(bulunan, []);
  });
}
