<!--
  Drawing of the official community's banner: the raccoon among speech bubbles about code, games and music, on the app's flat tones.
  The bubbles say what is talked about, so the text beside them stays one sentence. Nothing moves.
  Resmî topluluk tanıtımının çizimi: kod, oyun ve müzik konuşulan balonların arasında rakun, uygulamanın düz tonlarında.
  Ne konuşulduğunu balonlar anlatır, yanındaki yazı tek cümlede kalır. Hiçbir şey kımıldamaz.
-->
<script lang="ts">
  import RakunCizimi from "../RakunCizimi.svelte";
</script>

<svg viewBox="0 0 320 148" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
  <path class="zemin" d="M0 148c18-26 62-38 112-34 40 3 66-6 104-4 48 2 88 16 104 38z" />
  <!-- Code · Kod -->
  <path class="balon dolu" d="M34 22h62a14 14 0 0 1 14 14v26a14 14 0 0 1-14 14h-4l4 13-17-13H34a14 14 0 0 1-14-14V36a14 14 0 0 1 14-14z" />
  <path class="cizgi ters" d="M52 40l-9 9 9 9M78 40l9 9-9 9M69 37l-8 24" />
  <!-- Games · Oyun -->
  <path class="balon" d="M226 12h64a14 14 0 0 1 14 14v28a14 14 0 0 1-14 14h-46l-17 13 4-13h-5a14 14 0 0 1-14-14V26a14 14 0 0 1 14-14z" />
  <path class="sekil" d="M245 28h26c7 0 10 5 11 11l1 8c.6 6-6 8-9 4l-4-5h-24l-4 5c-3 4-9.600 2-9-4l1-8c1-6 4-11 11-11z" />
  <path class="cizgi ince" d="M247 33v8M243 37h8" />
  <circle class="nokta" cx="267" cy="39.500" r="2.200" /><circle class="nokta" cx="272.500" cy="34.500" r="2.200" />
  <!-- Music, and whatever else · Müzik ve geri kalan her şey -->
  <path class="balon acik" d="M246 90h32a11 11 0 0 1 11 11v14a11 11 0 0 1-11 11h-26l-13 9 2-10a11 11 0 0 1-6-10v-14a11 11 0 0 1 11-11z" />
  <path class="cizgi" d="M257 116v-15l12-3v14" />
  <circle class="sekil" cx="254" cy="116" r="3.400" /><circle class="sekil" cx="266" cy="112.500" r="3.400" />
  <!-- Someone is typing · Biri yazıyor -->
  <path class="balon acik" d="M56 100h26a10 10 0 0 1 10 10v4a10 10 0 0 1-10 10H56a10 10 0 0 1-10-10v-4a10 10 0 0 1 10-10z" />
  <circle class="sekil" cx="60" cy="112" r="2.600" /><circle class="sekil" cx="69" cy="112" r="2.600" /><circle class="sekil" cx="78" cy="112" r="2.600" />
  <svg x="100" y="34" width="124" height="106" viewBox="1 44 88 75"><RakunCizimi /></svg>
</svg>

<style>
  svg { display: block; width: 100%; height: 100%; }
  .zemin { fill: color-mix(in srgb, var(--vurgu) 14%, var(--ton)); }
  .balon { fill: color-mix(in srgb, var(--vurgu) 26%, var(--ton)); }
  .balon.dolu { fill: var(--vurgu); }
  .balon.acik { fill: var(--yuzey-2); }
  .sekil { fill: var(--ton-ustu); }
  .cizgi { fill: none; stroke: var(--ton-ustu); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
  .cizgi.ters { stroke: var(--vurgu-ustu); stroke-width: 4; }
  .cizgi.ince { stroke: var(--ton); stroke-width: 2.4; }
  .nokta { fill: var(--ton); }
</style>
