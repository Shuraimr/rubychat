// A Svelte transition without `|global` plays only with the block it stands in. In a block that is created together with its parent
// (`{#if open}{#if wide}<div in:…>`, `{#if text}{#key id}<div in:…>`), and at the root of a lazily loaded screen, it NEVER plays, silently:
// the bell card, the search palette, toasts and the in-app message banner all opened without the motion that was written for them.
// `|global` olmayan bir Svelte geçişi yalnızca içinde durduğu blokla oynar. Üst bloğuyla birlikte kurulan blokta
// (`{#if acik}{#if genis}<div in:…>`, `{#if metin}{#key id}<div in:…>`) ve tembel yüklenen ekranın kökünde HİÇ oynamaz, sessizce: zil
// kartı, arama paleti, kısa bildirimler ve uygulama içi mesaj şeridi kendileri için yazılmış hareket olmadan açılıyordu.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parse } from "svelte/compiler";

const KOK = "src";
/** Here the outer block is the page layout: its creation must NOT play the motion · Burada dış blok sayfa düzenidir: onun kuruluşu hareketi oynatMAMALI */
const BILEREK = new Set(["App.svelte", "SohbetKlasoru.svelte", "YeniMenusu.svelte"]);

const dosyalar = readdirSync(KOK, { recursive: true }).filter((d) => d.endsWith(".svelte")).map((d) => join(KOK, d));
const tembel = new Set([...readFileSync("src/lib/tembel.ts", "utf8").matchAll(/import\("[^"]*\/(\w+\.svelte)"\)/g)].map((m) => m[1]));

/** Local transitions of a file with the number of blocks around each · Dosyadaki yerel geçişler ve her birini saran blok sayısı */
function yereller(kaynak) {
  const sonuc = [];
  const gez = (d, blok) => {
    if (!d || typeof d !== "object") return;
    if (Array.isArray(d)) return d.forEach((x) => gez(x, blok));
    if (d.type === "TransitionDirective" && !d.modifiers.includes("global")) sonuc.push({ blok, satir: kaynak.slice(0, d.start).split("\n").length });
    // `{:else if}` belongs to its `{#if}` · `{:else if}` kendi `{#if}`ine aittir
    const yeni = (d.type === "IfBlock" && !d.elseif) || d.type === "KeyBlock" || d.type === "EachBlock" || d.type === "AwaitBlock";
    for (const [ad, v] of Object.entries(d)) if (ad !== "metadata" && ad !== "parent") gez(v, blok + (yeni ? 1 : 0));
  };
  gez(parse(kaynak, { modern: true }).fragment, 0);
  return sonuc;
}

export default async function (t) {
  await t.test("iç içe bloktaki geçiş oynamayan bir yerel geçiş değil", () => {
    assert.equal(yereller("{#if a}{#key b}<div in:x out:y></div>{/key}{/if}").filter((g) => g.blok > 1).length, 2);
    assert.equal(yereller("{#if a}<div in:x|global></div>{:else if b}<div in:x></div>{/if}").filter((g) => g.blok > 1).length, 0);
    const hatali = dosyalar.filter((d) => !BILEREK.has(basename(d))).flatMap((d) => yereller(readFileSync(d, "utf8")).filter((g) => g.blok > 1).map((g) => `${d}:${g.satir}`));
    assert.deepEqual(hatali, []);
  });

  await t.test("tembel yüklenen ekranın kökünde yerel geçiş yok", () => {
    assert.ok(tembel.size > 5, "tembel.ts okunamadı");
    const hatali = dosyalar.filter((d) => tembel.has(basename(d))).flatMap((d) => yereller(readFileSync(d, "utf8")).filter((g) => g.blok === 0).map((g) => `${d}:${g.satir}`));
    assert.deepEqual(hatali, []);
  });
}
