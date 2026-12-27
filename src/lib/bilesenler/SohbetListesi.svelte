<!--
  The rows of one folder. Only what fits the screen is drawn at first; the rest is added while scrolling, well before it comes into view, and
  until then an empty block of the same height stands in for it, so the scrollbar never jumps. Every folder used to draw all its rooms at the
  start: with 300 rooms that was over 600 rows nobody had looked at.
  Bir klasörün satırları. Önce yalnızca ekrana sığan çizilir; kalanı kaydırdıkça, görünmesinden epey önce eklenir. O ana dek yerini aynı
  boyda boş bir alan tutar, kaydırma çubuğu hiç sıçramaz. Eskiden her klasör açılışta bütün odalarını çiziyordu: 300 odada kimsenin
  bakmadığı 600'den çok satır.
-->
<script lang="ts">
  import type { OdaOzeti } from "../api/tipler";
  import { odalar } from "../durum/odalar.svelte";
  import SohbetSatiri from "./SohbetSatiri.svelte";

  let { satirlar, seciliId, sec, uzun }: {
    satirlar: OdaOzeti[];
    seciliId: string | null;
    sec: (odaId: string) => void;
    uzun: (odaId: string, x: number, y: number) => void;
  } = $props();

  // No density has rows under 40px, so this always fills the first screen. · Hiçbir yoğunlukta satır 40px'ten kısa değil; ilk ekran hep dolar.
  let cizilen = $state(Math.ceil(innerHeight / 40));
  const kalan = $derived(Math.max(0, satirlar.length - cizilen));

  function yaklasinca(bosluk: HTMLElement) {
    const gozcu = new IntersectionObserver(
      ([g]) => {
        if (!g.isIntersecting || !g.rootBounds) return;
        // As many as the approached part holds, also after a drag of the scrollbar far down · Yaklaşılan kısmın aldığı kadar; çubuk çok aşağı sürüklenince de
        const pay = (g.rootBounds.bottom - g.boundingClientRect.top) / g.boundingClientRect.height;
        cizilen += Math.max(10, Math.ceil(kalan * Math.min(1, pay)));
      },
      { root: bosluk.closest(".liste"), rootMargin: "1000px 0px" },
    );
    gozcu.observe(bosluk);
    return { destroy: () => gozcu.disconnect() };
  }
</script>

{#each satirlar.slice(0, cizilen) as oda (oda.id)}
  <SohbetSatiri {oda} secili={seciliId === oda.id} taslak={odalar.taslaklar[oda.id] ?? ""} {sec} {uzun} />
{/each}
{#if kalan > 0}
  <!-- Anew after every step: an observer only speaks when something changes, and the block may still be near. · Her adımda yeniden: gözcü yalnızca değişince konuşur, alan ise hâlâ yakında olabilir. -->
  {#key cizilen}<div class="kalan" style:--kalan={kalan} use:yaklasinca></div>{/key}
{/if}

<style>
  .kalan { height: calc(var(--kalan) * var(--liste-satir-boy, 4.5rem)); }
  /* Two columns on a landscape phone (Sohbetler.svelte) · Yatay telefonda iki sütun (Sohbetler.svelte) */
  @container (min-width: 32rem) { :global([data-sekil="yatay"]) .kalan { height: calc(var(--kalan) * var(--liste-satir-boy, 4.5rem) / 2); } }
</style>
