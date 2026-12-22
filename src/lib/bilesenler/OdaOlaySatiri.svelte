<!--
  A quiet line between the messages about the room itself: who came and went, its new name (odaOlaylari.ts). One person: a tap opens their card.
  Several events on one line: a tap tells them one by one, with their times.
  Mesajların arasında, odanın kendisini anlatan sessiz satır: kim geldi kim gitti, yeni adı (odaOlaylari.ts). Tek kişiyse dokununca kartı açılır.
  Tek satırda birkaç olay varsa dokununca hepsini saatleriyle tek tek anlatır.
-->
<script lang="ts">
  import type { ZamanOgesi } from "../api/tipler";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import { ayrinti, ozetle, type Cumle } from "../odaOlaylari";
  import { saatYaz } from "../zaman-bicim";
  import Ikon from "./Ikon.svelte";

  let { oge, odaId }: { oge: ZamanOgesi; odaId: string } = $props();
  /** Lines in the opened list: a flood of joins is not drawn whole · Açılan listedeki satır: katılma seli bütün çizilmez */
  const EN_COK = 40;

  const ben = $derived(oturum.ben?.kullaniciId ?? null);
  const olaylar = $derived(oge.odaOlaylari ?? [oge]);
  const cumleler = $derived(ozetle(olaylar, ben));
  const kisi = $derived(olaylar.length === 1 ? (oge.odaOlayi?.kisi ?? null) : null);
  let acik = $state(false);
</script>

{#snippet yaz(c: Cumle)}{#each c as p, i (i)}{#if p.ad}<bdi>{p.m}</bdi>{:else}{p.m}{/if}{/each}{/snippet}

{#snippet ozet()}
  <span class="soz">{#each cumleler as c, i (i)}{#if i > 0}<span class="ara" aria-hidden="true">{" · "}</span>{/if}<span>{@render yaz(c)}</span>{/each}{#if olaylar.length > 1}<span class="ok" class:acik><Ikon ad="asagiOk" boyut={14} /></span>{/if}</span>
{/snippet}

<div class="olay" data-olay-id={oge.olayId}>
  {#if olaylar.length > 1}
    <button type="button" class="baslik" aria-expanded={acik} onclick={() => (acik = !acik)}>
      {@render ozet()}
    </button>
    {#if acik}
      <ol>
        {#if olaylar.length > EN_COK}<li class="eski">{t("olay.dahaEski", { n: olaylar.length - EN_COK })}</li>{/if}
        {#each olaylar.slice(-EN_COK) as o (o.id)}
          <li><span>{@render yaz(ayrinti(o, ben))}</span><time>{saatYaz(o.zaman)}</time></li>
        {/each}
      </ol>
    {/if}
  {:else if kisi}
    <button type="button" class="baslik" title={saatYaz(oge.zaman)} onclick={() => kullaniciKartiAc(kisi.id, odaId, kisi.ad, kisi.avatarMxc)}>{@render ozet()}</button>
  {:else}
    <p class="baslik" title={saatYaz(oge.zaman)}>{@render ozet()}</p>
  {/if}
</div>

<style>
  /* No bubble: nobody said this. It keeps its em sizes, so the chat zoom moves it along. · Balon yok: bunu kimse söylemedi. Ölçüleri em, sohbet ölçeğiyle büyür. */
  .olay { contain: layout style; display: grid; justify-items: center; font-size: .75em; line-height: 1.45; color: var(--yazi-2); text-align: center; }
  /* The faces of those who read reach 10px below their own box; this line must not lie under that touch area.
     Okuyan yüzlerin dokunma alanı kendi kutusundan 10px aşağı taşar; bu satır onun altında kalmasın. */
  :global([data-olay-id]:has(.okuyanlar)) + .olay { margin-top: 10px; }
  .baslik { display: inline-flex; align-items: center; justify-content: center; max-width: min(100%, 44em); padding: .75em 1em .5em; border-radius: 1em; font: inherit; color: inherit; }
  button.baslik { min-height: 44px; transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) { button.baslik:hover { color: var(--yazi); } }
  button.baslik:active { background: var(--yuzey-2); }
  .soz { min-width: 0; text-wrap: balance; overflow-wrap: anywhere; }
  bdi { font-weight: 600; color: var(--yazi); }
  .ara { opacity: .6; }
  /* Right behind the last word, on its line · Son sözcüğün hemen ardında, onun satırında */
  .ok { display: inline-flex; vertical-align: middle; margin-left: .25em; transition: transform var(--sure-menu) var(--egri-ac); }
  .ok.acik { transform: rotate(180deg); }
  ol { list-style: none; display: grid; gap: .25em; width: min(100%, 30em); margin: 0 0 .5em; padding: .625em 1em; border-radius: 1.25em; background: var(--yuzey-1); text-align: start; animation: belir var(--sure-menu) var(--egri-ac) backwards; }
  li { display: flex; align-items: baseline; justify-content: space-between; gap: 1em; }
  li > span { min-width: 0; overflow-wrap: anywhere; }
  li.eski { color: var(--yazi-2); opacity: .8; }
  time { flex: none; font-variant-numeric: tabular-nums; opacity: .8; }
  @keyframes belir { from { opacity: 0; transform: translateY(-4px); } }
</style>
