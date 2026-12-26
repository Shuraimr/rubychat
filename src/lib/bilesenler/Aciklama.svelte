<!--
  What a room or a space is about, wherever it is told (Explore, room info, space page): links can be opened, line breaks are kept and a long
  text is folded to a few lines until asked for.
  Bir odanın ya da alanın ne hakkında olduğu, anlatıldığı her yerde (Keşfet, oda bilgisi, alan sayfası): bağlantılar açılır, satır sonları
  korunur ve uzun yazı istenene dek birkaç satıra katlanır.
-->
<script lang="ts">
  import { parcala } from "../baglanti/bul";
  import { baglantiAc, baglantiBas } from "../durum/baglantiOnay.svelte";
  import { t } from "../i18n";

  let { metin, satir = 5 }: { metin: string; satir?: number } = $props();
  const parcalar = $derived(parcala(metin.trim()));

  let acik = $state(false);
  let tasiyor = $state(false);
  let kutu: HTMLParagraphElement | undefined = $state();
  $effect(() => {
    metin;
    if (!kutu || acik) return;
    const el = kutu;
    const olc = () => (tasiyor = el.scrollHeight > el.clientHeight + 2);
    const g = new ResizeObserver(olc);
    g.observe(el);
    return () => g.disconnect();
  });
</script>

<div class="aciklama">
  <p bind:this={kutu} class:kisa={!acik} style:--satir={satir}>{#each parcalar as p, i (i)}{#if p.url}{@const adres = p.url}<button type="button" class="bag" use:baglantiBas={adres} onclick={() => baglantiAc(adres)}>{p.m}</button>{:else}{p.m}{/if}{/each}</p>
  {#if tasiyor || acik}<button type="button" class="devam kucuk-hedef" aria-expanded={acik} onclick={() => (acik = !acik)}>{t(acik ? "kesfet.dahaAz" : "bildirimMerkezi.devami")}</button>{/if}
</div>

<style>
  .aciklama { display: grid; gap: .25rem; justify-items: start; min-width: 0; max-width: 34rem; text-align: start; }
  p { font-size: .9375rem; line-height: 1.5; color: var(--yazi); white-space: pre-line; overflow-wrap: anywhere; }
  .kisa { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--satir); line-clamp: var(--satir); overflow: hidden; }
  .bag { display: inline; padding: 0; font: inherit; color: var(--vurgu); text-align: start; text-decoration: underline; text-underline-offset: 2px; overflow-wrap: anywhere; }
  .devam { padding: .125rem .25rem; margin-left: -.25rem; border-radius: var(--kose-0); font-size: .8125rem; font-weight: 600; color: var(--vurgu); }
  @media (hover: hover) { .devam:hover { background: var(--uzerine); } }
</style>
