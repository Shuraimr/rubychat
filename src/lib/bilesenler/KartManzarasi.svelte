<!--
  The release's scenery: snow-capped ridges in the accent's own tones, a moon in the dark theme and a sun in the light one. It fills the
  "About rubychat" card, the empty pages and the splash; `rakun` puts the raccoon ON the hill, so it never floats beside the drawing.
  Nothing moves. Off with one switch in Görünüm (`surumManzarasi`); the caller asks for that, so a page without it keeps its own mascot.
  Sürümün manzarası: vurgu renginin tonlarında karlı sırtlar; koyu temada ay, açık temada güneş. "rubychat hakkında" kartını, boş sayfaları
  ve açılışı doldurur; `rakun`, rakunu tepenin ÜSTÜNE koyar, böylece çizimin yanında havada durmaz. Hiçbir şey kımıldamaz.
  Görünüm'deki tek anahtarla kapanır (`surumManzarasi`); bunu çağıran sorar, manzarasız sayfa kendi maskotunu gösterir.
-->
<script lang="ts">
  import { yilbasiMi } from "../yilbasi";
  import Maskot from "./Maskot.svelte";

  let {
    ortu = yilbasiMi(new Date()),
    sayfa = false,
    rakun = false,
  }: {
    /** Snow resting on the card's top edge around New Year · Yılbaşı çevresinde kartın üst kenarına oturan kar */
    ortu?: boolean;
    /** Along the bottom of a whole page: larger and fainter, on the page's own ground · Bütün bir sayfanın altında: daha büyük ve soluk, sayfanın kendi zemininde */
    sayfa?: boolean;
    rakun?: boolean;
  } = $props();

  // The middle 230 units show on the narrowest card, so the pines stand at both its edges and further out.
  // En dar kartta ortadaki 230 birim görünür; bu yüzden çamlar hem onun iki kenarında hem daha dışarıda durur.
  const CAMLAR = [[70, 66, 1.1], [92, 70, .8], [222, 70, 1.15], [240, 73, .8], [402, 72, .85], [421, 69, 1.2], [548, 68, 1], [568, 71, .75]] as const;
  // The raccoon stands where the card's left pines would be · Kartın soldaki çamlarının yerinde rakun durur
  const camlar = $derived(rakun && !sayfa ? CAMLAR.filter(([x]) => x > 300) : CAMLAR);
</script>

<div class="manzara" class:sayfa aria-hidden="true">
  {#if !sayfa}<span class="gokyuzu"></span>{/if}
  <span class="gok"></span>
  <svg class="sirt" viewBox="0 0 640 96" preserveAspectRatio="xMidYMax slice">
    <path class="uzak" d="M0 58l48-22 40 18 62-34 52 30 34-16 44 22 48-32 40 24 34-14 46 26 58-36 50 28 40-18 44 20v42H0z" />
    <path class="yuz" d="M150 20l52 30-30 4-12-14zM328 24l40 24-24 2-8-12zM506 24l50 28-28 3-12-13z" />
    <path class="kar" d="M150 20l34 19.600-9-1-6 7-8-5-7 8-8-9-9 6-6-5-13-3zM328 24l26 15.600-8-1-5 7-7-5-6 8-7-7-7 5-12-2.800zM506 24l30 16.800-9-1-6 7-7-6-7 8-8-8-8 5-15-3.200z" />
    <path class="yakin" d="M0 74l80-12 72 14 84-10 76 12 88-14 72 10 82-12 86 12v22H0z" />
    <path class="kiragi" d="M0 74l80-12 72 14 84-10 76 12 88-14 72 10 82-12 86 12" />
    {#each camlar as [x, y, o] (x)}
      <g transform="translate({x} {y}) scale({o})">
        <path class="cam" d="M0-22 7-11H4l6 9H1.500V3h-3v-5H-10l6-9h-3z" />
        <path class="kar" d="M0-22l4 6.300-2.200-.6-1.800 1.500-1.800-1.500-2.200.6zM4-11l3.300 5-2.400-.7-1.700 1.300-2-3z" />
      </g>
    {/each}
  </svg>
  {#if rakun}<span class="rakun"><Maskot poz="selam" boyut={120} /></span>{/if}
  {#if ortu && !sayfa}
    <!-- The cap keeps its height and is cut, not stretched, on wide cards · Örtü geniş kartta esnemez, yüksekliğini korur -->
    <svg class="ortu" width="100%" height="32">
      <defs>
        <pattern id="kar-ortusu" width="240" height="40" patternUnits="userSpaceOnUse">
          <path class="kar" d="M0 0h240v11c-9 0-12 5-20 5s-10-6-19-6-13 11-24 11-13-9-23-9-12 5-21 5-11-7-21-7-13 9-24 9-13-8-22-8-11 4-19 4-9-4-17-4S9 11 0 11z" />
        </pattern>
      </defs>
      <rect width="100%" height="32" fill="url(#kar-ortusu)" />
    </svg>
  {/if}
</div>

<style>
  /* Card: sky and ridges on top; the near hill has the ground's colour and runs on under the words · Kart: üstte gök ve sırtlar; yakın tepe zeminin rengindedir ve yazıların altında sürer */
  .manzara {
    --boy: 6rem; --zemini: color-mix(in srgb, var(--ton) 42%, var(--yuzey-2));
    position: absolute; z-index: -1; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; background: var(--zemini);
  }
  .gokyuzu { position: absolute; inset: 0 0 auto; height: 7.5rem; background: var(--ton); }
  /* The moon hangs high; the sun (--gunes: 1) is a pale winter one, half behind the ridge, with one flat ring of light
     Ay yüksekte durur; güneş (--gunes: 1) soluk bir kış güneşidir: yarısı sırtın arkasında, çevresinde tek düz ışık halkası */
  .gok {
    --en: 1.625rem; --ay-ust: 2rem; --gunes-ust: 3.5rem;
    position: absolute; top: calc(var(--ay-ust) * (1 - var(--gunes)) + var(--gunes-ust) * var(--gunes)); right: 1.375rem; width: var(--en); height: var(--en); border-radius: 50%;
    background: var(--gok-cismi); box-shadow: 0 0 0 calc(var(--en) * .3 * var(--gunes)) color-mix(in srgb, var(--gok-cismi) 42%, transparent);
  }
  .sirt { position: absolute; top: 2.25rem; left: 0; width: 100%; height: var(--boy); }
  .ortu { position: absolute; inset: 0 0 auto; display: block; }
  .uzak { fill: color-mix(in srgb, var(--vurgu) 13%, var(--ton)); }
  .yuz { fill: color-mix(in srgb, var(--vurgu) 21%, var(--ton)); }
  .yakin { fill: var(--zemini); }
  .cam { fill: color-mix(in srgb, var(--vurgu) 36%, var(--ton)); }
  .kar { fill: color-mix(in srgb, #FFFFFF 88%, var(--ton)); }
  .kiragi { fill: none; stroke: color-mix(in srgb, #FFFFFF 40%, var(--ton)); stroke-width: 1.5; }
  /* Feet on the near hill · Ayakları yakın tepede */
  .rakun { position: absolute; left: 1rem; top: 2.75rem; width: 5.5rem; height: 5.5rem; }
  .rakun :global(.maskot) { width: 100% !important; height: 100% !important; }

  .sayfa { --boy: clamp(9rem, 34vh, 19rem); background: none; }
  .sayfa .gok { --en: 3.25rem; --ay-ust: 12%; --gunes-ust: calc(100% - var(--boy) * .86); right: 14%; }
  .sayfa .sirt { top: auto; bottom: 0; }
  .sayfa .rakun { left: 34%; top: auto; bottom: calc(var(--boy) * .08); width: calc(var(--boy) * .7); height: calc(var(--boy) * .7); translate: -50% 0; }
  .sayfa .uzak { fill: color-mix(in srgb, var(--ton) 44%, var(--zemin)); }
  .sayfa .yuz { fill: color-mix(in srgb, var(--ton) 62%, var(--zemin)); }
  .sayfa .yakin { fill: color-mix(in srgb, var(--ton) 78%, var(--zemin)); }
  .sayfa .cam { fill: color-mix(in srgb, var(--vurgu) 22%, var(--ton)); }
</style>
