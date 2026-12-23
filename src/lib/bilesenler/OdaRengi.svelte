<!--
  The room's colours on its own button in the chat header, nowhere else (switch: Ayarlar › Sohbet › "Oda renkleri").
  Two flat Material curves behind the picture that fade out under the name; nothing moves, nothing is blurred. The parent button clips them.
  Oda renkleri yalnızca sohbetin üst çubuğundaki kendi butonunda, başka hiçbir yerde (anahtar: Ayarlar › Sohbet › "Oda renkleri").
  Resmin arkasında, adın altında sönen iki düz Material eğrisi; hiçbir şey oynamaz, bulanıklık yok. Taşanı üst buton kırpar.
-->
<script lang="ts">
  import type { RenkCifti } from "../odaRenk";

  let { renkler }: { renkler: RenkCifti } = $props();
  const id = $props.id();
</script>

<svg class="oda-rengi" viewBox="0 0 320 48" preserveAspectRatio="none" aria-hidden="true" style:--r1={renkler[0]} style:--r2={renkler[1]}>
  <defs>
    <linearGradient id="{id}-1" x1="0" y1="0" x2="1" y2="0"><stop class="a1" offset="0" /><stop class="a0" offset="1" /></linearGradient>
    <linearGradient id="{id}-2" x1="0" y1="0" x2="1" y2="0"><stop class="b1" offset="0" /><stop class="b0" offset="1" /></linearGradient>
  </defs>
  <path fill="url(#{id}-1)" d="M0 0H320V10C270 34 220 6 165 24C125 37 95 48 60 48H0Z" />
  <path fill="url(#{id}-2)" d="M0 30C45 14 85 40 135 30C185 20 235 30 270 48H0Z" />
</svg>

<style>
  .oda-rengi { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .a1 { stop-color: var(--r1); stop-opacity: .3; }
  .a0 { stop-color: var(--r1); stop-opacity: .04; }
  .b1 { stop-color: var(--r2); stop-opacity: .18; }
  .b0 { stop-color: var(--r2); stop-opacity: 0; }
</style>
