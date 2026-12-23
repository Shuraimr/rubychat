<!--
  The room's colours on its own button in the chat header, nowhere else (switch: Ayarlar › Sohbet › "Oda renkleri").
  Two flat Material curves behind the picture that fade out under the name; nothing is blurred. The parent button clips them.
  On a change of chat the colours flow over from the last room's and the curves settle once; at rest nothing moves.
  Oda renkleri yalnızca sohbetin üst çubuğundaki kendi butonunda, başka hiçbir yerde (anahtar: Ayarlar › Sohbet › "Oda renkleri").
  Resmin arkasında, adın altında sönen iki düz Material eğrisi; bulanıklık yok. Taşanı üst buton kırpar.
  Sohbet değişince renkler önceki odanınkinden akar, eğriler bir kez yerine oturur; boşta hiçbir şey oynamaz.
-->
<script module lang="ts">
  import type { RenkCifti as Cift } from "../odaRenk";
  /** The colours last on screen: the next room starts from them · Ekrandaki son renkler: sonraki oda onlardan başlar */
  let son: Cift | null = null;
</script>

<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { RenkCifti } from "../odaRenk";

  let { renkler }: { renkler: RenkCifti } = $props();
  const id = $props.id();
  let gorunen = $state.raw<RenkCifti>(untrack(() => son ?? renkler));
  let kuruldu = $state(false);
  // One painted frame with the old colours, so there is something to flow from · Akacak bir başlangıç olsun diye eski renklerle bir kare çizilir
  onMount(() => {
    let k = requestAnimationFrame(() => (k = requestAnimationFrame(() => (kuruldu = true))));
    return () => cancelAnimationFrame(k);
  });
  $effect(() => {
    if (!kuruldu) return;
    gorunen = renkler;
    son = renkler;
  });
</script>

<svg class="oda-rengi" viewBox="0 0 320 48" preserveAspectRatio="none" aria-hidden="true" style:--r1={gorunen[0]} style:--r2={gorunen[1]}>
  <defs>
    <linearGradient id="{id}-1" x1="0" y1="0" x2="1" y2="0"><stop class="a1" offset="0" /><stop class="a0" offset="1" /></linearGradient>
    <linearGradient id="{id}-2" x1="0" y1="0" x2="1" y2="0"><stop class="b1" offset="0" /><stop class="b0" offset="1" /></linearGradient>
  </defs>
  <path class="d1" fill="url(#{id}-1)" d="M0 0H320V10C270 34 220 6 165 24C125 37 95 48 60 48H0Z" />
  <path class="d2" fill="url(#{id}-2)" d="M0 30C45 14 85 40 135 30C185 20 235 30 270 48H0Z" />
</svg>

<style>
  .oda-rengi { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; transition: --r1 var(--sure-ekran) linear, --r2 var(--sure-ekran) linear; }
  .d1 { transform-origin: 0 0; animation: otur 600ms var(--egri-cikis); }
  .d2 { transform-origin: 0 100%; animation: otur 600ms var(--egri-cikis); }
  @keyframes otur { from { transform: translateX(-28px) scaleY(.6); } }
  :global([data-az-animasyon]) :is(.d1, .d2) { animation: none; }
  @media (prefers-reduced-motion: reduce) { .d1, .d2 { animation: none; } }
  .a1 { stop-color: var(--r1); stop-opacity: .3; }
  .a0 { stop-color: var(--r1); stop-opacity: .04; }
  .b1 { stop-color: var(--r2); stop-opacity: .18; }
  .b0 { stop-color: var(--r2); stop-opacity: 0; }
</style>
