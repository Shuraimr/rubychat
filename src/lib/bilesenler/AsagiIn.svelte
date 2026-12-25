<!--
  "To the newest message" button above the bottom bar of a room, with the number of messages that arrived meanwhile.
  Odanın alt çubuğunun üstündeki "en yeni mesaja in" düğmesi; bu arada gelen mesaj sayısıyla.
-->
<script lang="ts">
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let { yeniSayi, enAlta }: { yeniSayi: number; enAlta: () => void } = $props();
</script>

<!-- Counted as a bottom bar, so toasts stay above it. mousedown is cancelled: the focus (and the keyboard) stays. · Alt çubuk sayılır, bildirimler üstünde durur. mousedown iptal: odak (ve klavye) kalır. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="inis" data-alt-cubuk onmousedown={(e) => e.preventDefault()}>
  <button class="in" class:var={yeniSayi > 0} onclick={enAlta} aria-label={yeniSayi > 0 ? t("oda.asagiInSayi", { n: yeniSayi }) : t("oda.asagiIn")}><Ikon ad="asagiOk" boyut={24} />{#if yeniSayi > 0}<span class="rozet sayi">{yeniSayi > 99 ? "99+" : yeniSayi}</span>{/if}</button>
</div>

<style>
  /* Outside the flow: the bar (and the timeline padding measured from it) keeps its height · Akışın dışında: çubuğun (ve ondan ölçülen boşluğun) boyu değişmez */
  .inis { position: absolute; right: calc(14px + var(--pay-sag)); bottom: 100%; height: 48px; font-size: 1rem; pointer-events: none; }
  /* Landscape phone: over the end of the composer, in the same column (--yan, YazmaAlani) · Yatay telefon: yazma alanının ucunun üstünde, aynı sütunda (--yan, YazmaAlani) */
  :global([data-sekil="yatay"]) .inis { right: var(--yan, calc(14px + var(--pay-sag))); }
  .in { position: relative; pointer-events: auto; width: 44px; height: 44px; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-2); color: var(--yazi); box-shadow: var(--kat-2); animation: in-gel var(--sure-orta) var(--egri-ac) backwards; }
  .in.var { color: var(--vurgu); }
  @keyframes in-gel { from { transform: translate3d(0, 12px, 0) scale(.75); opacity: 0; } }
  .sayi { position: absolute; top: -6px; right: -4px; border: 2px solid var(--zemin); }
</style>
