// A component must not redefine a shared modifier on its own: `.kucuk { width: 16px }`, written for a spinner, also squeezed the
// `.buton.kucuk` buttons of the same screen to 16px. Reads every component with Svelte's own parser and compares it with temel.css.
// Bileşen, ortak bir niteleyiciyi tek başına yeniden tanımlamamalı: dönen simge için yazılan `.kucuk { width: 16px }` aynı ekranın
// `.buton.kucuk` düğmelerini de 16 piksele sıkıştırmıştı. Bütün bileşenleri Svelte'in kendi ayrıştırıcısıyla okuyup temel.css ile karşılaştırır.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parse } from "svelte/compiler";

const KOK = new URL("../../src/", import.meta.url);
const oku = (ad) => readFileSync(new URL(ad, KOK), "utf8");

/** Class names of the element a selector ends on: `.a .b.c:hover` → [b, c] · Seçicinin bittiği öğenin sınıfları */
const hedefSiniflar = (secici) => (secici.children.at(-1)?.selectors ?? []).filter((s) => s.type === "ClassSelector").map((s) => s.name);

function* kurallar(dugum) {
  for (const c of dugum?.children ?? []) {
    if (c.type === "Rule") {
      for (const s of c.prelude.children) yield s;
      yield* kurallar(c.block);
    } else if (c.type === "Atrule" && c.name !== "keyframes" && c.block) yield* kurallar(c.block);
  }
}

/** Every element of a template with all the classes it can carry · Şablondaki her öğe, alabileceği bütün sınıflarla */
function ogeler(kok) {
  const sonuc = [];
  const sozler = (d, k) => {
    if (!d || typeof d !== "object") return;
    if (Array.isArray(d)) return d.forEach((x) => sozler(x, k));
    if (d.type === "Text") d.data.split(/\s+/).forEach((s) => s && k.add(s));
    if (d.type === "Literal" && typeof d.value === "string") d.value.split(/\s+/).forEach((s) => s && k.add(s));
    for (const [ad, v] of Object.entries(d)) if (ad !== "test") sozler(v, k);
  };
  const yuru = (d) => {
    if (!d || typeof d !== "object") return;
    if (Array.isArray(d)) return d.forEach(yuru);
    if (d.type === "RegularElement") {
      const k = new Set();
      for (const a of d.attributes) {
        if (a.type === "ClassDirective") k.add(a.name);
        else if (a.type === "Attribute" && a.name === "class") sozler(a.value, k);
      }
      if (k.size) sonuc.push({ ad: d.name, siniflar: k, bas: d.start });
    }
    for (const [ad, v] of Object.entries(d)) if (ad !== "attributes" && ad !== "metadata") yuru(v);
  };
  yuru(kok);
  return sonuc;
}

export default async function (t) {
  const ortak = parse(`<style>${oku("styles/temel.css")}</style>`, { modern: true }).css;
  /** modifier → the shared families it belongs to: kucuk → buton, yuklenme · niteleyici → ait olduğu ortak aileler */
  const niteleyici = new Map();
  for (const s of kurallar(ortak)) {
    for (const r of s.children) {
      const [aile, ...ek] = r.selectors.filter((x) => x.type === "ClassSelector").map((x) => x.name);
      for (const e of ek) niteleyici.set(e, (niteleyici.get(e) ?? new Set()).add(aile));
    }
  }

  await t.test("ortak sınıfların niteleyicileri bulunur", () => {
    assert.ok(niteleyici.get("kucuk")?.has("buton"));
    assert.ok(niteleyici.get("metin")?.has("buton"));
  });

  await t.test("bileşen kuralları ortak düğme ve etiketleri yanlışlıkla değiştirmez", () => {
    const hatalar = [];
    for (const ad of readdirSync(KOK, { recursive: true }).filter((a) => a.endsWith(".svelte"))) {
      const kaynak = oku(ad);
      const agac = parse(kaynak, { modern: true });
      if (!agac.css) continue;
      const liste = ogeler(agac.fragment);
      for (const s of kurallar(agac.css)) {
        const hedef = hedefSiniflar(s);
        if (hedef.length === 0 || !hedef.every((c) => niteleyici.has(c))) continue;
        for (const o of liste) {
          if (!hedef.every((c) => o.siniflar.has(c))) continue;
          const aile = hedef.flatMap((c) => [...niteleyici.get(c)]).find((a) => o.siniflar.has(a));
          if (aile) hatalar.push(`${ad}:${kaynak.slice(0, o.bas).split("\n").length} .${hedef.join(".")} → .${aile}`);
        }
      }
    }
    assert.deepEqual([...new Set(hatalar)], []);
  });
}
