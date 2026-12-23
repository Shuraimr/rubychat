<!--
  The drawing behind the "About rubychat" card: two faceted ridges with a few pines (the room header has waves, this one has edges).
  Around New Year a snow cap sits on the card's top edge with a few still flakes. Nothing moves: a card that is read should stay quiet.
  "rubychat hakkında" kartının arkasındaki çizim: iki kırık yüzeyli sırt ve birkaç çam (oda başlığında dalga var, burada köşeli hatlar).
  Yılbaşı çevresinde kartın üst kenarına kar oturur, birkaç tane de durur. Hiçbir şey kımıldamaz: okunan kart sakin kalmalı.
-->
<script lang="ts">
  import { yilbasiMi } from "../yilbasi";

  let {
    kar = yilbasiMi(new Date()),
    sayfa = false,
  }: {
    kar?: boolean;
    /** Along the bottom of an empty page instead of a card: larger, fainter, on the page's own ground · Kart yerine boş bir sayfanın altında: daha büyük, daha soluk, sayfanın kendi zemininde */
    sayfa?: boolean;
  } = $props();

  // The middle 230 units show on the narrowest card, so the pines stand at both its edges and further out.
  // En dar kartta ortadaki 230 birim görünür; bu yüzden çamlar hem onun iki kenarında hem daha dışarıda durur.
  const CAMLAR = [[70, 66, 1.1], [92, 70, .8], [222, 70, 1.15], [240, 73, .8], [402, 72, .85], [421, 69, 1.2], [548, 68, 1], [568, 71, .75]] as const;
</script>

<div class="manzara" class:sayfa aria-hidden="true">
  <svg class="sirt" viewBox="0 0 640 96" preserveAspectRatio="xMidYMax slice">
    <path class="uzak" d="M0 58l48-22 40 18 62-34 52 30 34-16 44 22 48-32 40 24 34-14 46 26 58-36 50 28 40-18 44 20v42H0z" />
    <path class="yuz" d="M150 20l52 30-30 4-12-14zM328 24l40 24-24 2-8-12zM506 24l50 28-28 3-12-13z" />
    <path class="yakin" d="M0 74l80-12 72 14 84-10 76 12 88-14 72 10 82-12 86 12v22H0z" />
    {#each CAMLAR as [x, y, o] (x)}
      <path class="cam" transform="translate({x} {y}) scale({o})" d="M0-22 7-11H4l6 9H1.500V3h-3v-5H-10l6-9h-3z" />
    {/each}
    {#if kar}<path class="kar" d="M150 20l15 9-7 0-6 5-5-5-9 2zM328 24l13 8-6 0-5 4-5-4-8 1zM506 24l14 8-7 0-5 4-5-4-9 2z" />{/if}
  </svg>
  {#if kar && !sayfa}
    <!-- The cap keeps its height and is cut, not stretched, on wide cards · Örtü geniş kartta esnemez, yüksekliğini korur -->
    <svg class="ortu" width="100%" height="32">
      <defs>
        <pattern id="kar-ortusu" width="240" height="40" patternUnits="userSpaceOnUse">
          <path class="kar" d="M0 0h240v11c-9 0-12 5-20 5s-10-6-19-6-13 11-24 11-13-9-23-9-12 5-21 5-11-7-21-7-13 9-24 9-13-8-22-8-11 4-19 4-9-4-17-4S9 11 0 11z" />
          <!-- Still flakes stay above the text · Duran taneler yazının üstünde kalır -->
          <path class="kar" d="M34 21a1.500 1.500 0 1 0 .01 0zM86 25a1.200 1.200 0 1 0 .01 0zM133 21a1.600 1.600 0 1 0 .01 0zM178 26a1.200 1.200 0 1 0 .01 0zM219 22a1.500 1.500 0 1 0 .01 0z" />
        </pattern>
      </defs>
      <rect width="100%" height="32" fill="url(#kar-ortusu)" />
    </svg>
  {/if}
</div>

<style>
  .manzara {
    position: absolute; z-index: -1; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none;
    background: color-mix(in srgb, var(--ton) 42%, var(--yuzey-2));
  }
  .sirt { position: absolute; inset: auto 0 0; width: 100%; height: 96px; }
  .ortu { position: absolute; inset: 0 0 auto; display: block; }
  .uzak { fill: color-mix(in srgb, var(--ton) 72%, var(--yuzey-2)); }
  .yuz { fill: color-mix(in srgb, var(--ton) 88%, var(--yuzey-2)); }
  .yakin { fill: color-mix(in srgb, var(--vurgu) 9%, var(--ton)); }
  .cam { fill: color-mix(in srgb, var(--vurgu) 26%, var(--ton)); }
  .kar { fill: color-mix(in srgb, #FFFFFF 92%, var(--ton)); }
  .sayfa { background: none; }
  .sayfa .sirt { height: clamp(8rem, 30vh, 17rem); }
  .sayfa .uzak { fill: color-mix(in srgb, var(--ton) 30%, var(--zemin)); }
  .sayfa .yuz { fill: color-mix(in srgb, var(--ton) 46%, var(--zemin)); }
  .sayfa .yakin { fill: color-mix(in srgb, var(--ton) 58%, var(--zemin)); }
  .sayfa .cam { fill: color-mix(in srgb, var(--vurgu) 16%, color-mix(in srgb, var(--ton) 70%, var(--zemin))); }
  .sayfa .kar { fill: color-mix(in srgb, #FFFFFF 70%, var(--zemin)); }
</style>
