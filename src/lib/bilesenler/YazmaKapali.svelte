<!--
  Stands where the composer would when nothing can be written: only some people may write in this room, or the room was replaced by a new
  one and the conversation goes on there (then a button leads to it). Before this, the text went out and came back as an error.
  Yazılamayan odada yazma alanının yerinde durur: odaya yalnızca bazı kişiler yazabilir ya da odanın yerini yenisi almıştır ve sohbet
  orada sürer (o zaman bir düğme oraya götürür). Önceden yazı gider, hata olarak dönerdi.
-->
<script lang="ts">
  import { yeniOdayaGec } from "../api/komutlar";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t } from "../i18n";
  import { hataBildir } from "../mesaj/eylemler";
  import AsagiIn from "./AsagiIn.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    odaId,
    tasindi,
    altta,
    yeniSayi,
    enAlta,
    yukseklik = $bindable(0),
  }: { odaId: string; tasindi: boolean; altta: boolean; yeniSayi: number; enAlta: () => void; yukseklik?: number } = $props();

  let mesgul = $state(false);
  async function gec() {
    if (mesgul) return;
    mesgul = true;
    try {
      gezinme.odaAc(await yeniOdayaGec(odaId));
    } catch (e) {
      hataBildir(e);
    } finally {
      mesgul = false;
    }
  }
</script>

<div class="kapali" data-alt-cubuk bind:clientHeight={yukseklik}>
  {#if !altta}<AsagiIn {yeniSayi} {enAlta} />{/if}
  <div class="kutu" role="note">
    <span class="metin"><Ikon ad={tasindi ? "bilgi" : "kilit"} boyut={20} /><span>{t(tasindi ? "oda.tasindi" : "oda.yazamazsin")}</span></span>
    {#if tasindi}
      <button class="buton tonlu" disabled={mesgul} onclick={() => void gec()}>{#if mesgul}<span class="yuklenme"></span>{/if}{t("oda.yeniOdayaGec")}</button>
    {/if}
  </div>
</div>

<style>
  .kapali { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; font-size: calc(1rem * var(--sohbet-olcek, 1)); padding: var(--alt-satir-pay) .75rem max(var(--alt-satir-pay), env(safe-area-inset-bottom)); }
  .kapali::before { content: ""; position: absolute; z-index: -1; inset: -16px 0 0; background: linear-gradient(transparent, var(--sohbet-zemin, var(--zemin)) 60%); pointer-events: none; }
  .kutu { min-height: var(--alt-satir); display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: .5rem 1rem; padding: .5rem 1rem; border-radius: calc(1em * var(--kose-oran)); background: var(--yuzey-2); color: var(--yazi-2); }
  .metin { flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; gap: .625rem; font-size: .9375em; line-height: 1.35; }
  .metin > :global(svg) { flex: none; }
  .buton { flex: none; width: auto; min-height: 44px; }
</style>
