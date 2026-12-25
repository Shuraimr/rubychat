<!--
  The release's scenery, in the accent's own tones: a moon in the dark theme and a sun in the light one, a far ridge, one snowy mountain and
  the near hill with its pines; `rakun` seats the raccoon ON that hill. It fills the "About rubychat" card, the empty pages and the splash.
  Each depth is a plane of its own: with a mouse the near ones shift a few pixels, the far ones hardly (see derinlik.ts).
  Touch, reduced motion and the splash keep it still.
  Off with one switch in Görünüm (`surumManzarasi`); the caller asks for that, so a page without it keeps its own mascot.
  Sürümün manzarası, vurgu renginin tonlarında: koyu temada ay, açık temada güneş, uzak sırt, karlı tek dağ ve çamlarıyla yakın tepe;
  `rakun`, rakunu o tepenin ÜSTÜNE oturtur. "rubychat hakkında" kartını, boş sayfaları ve açılışı doldurur.
  Her derinlik ayrı bir düzlemdir: fareyle yakındakiler birkaç piksel kayar, uzaktakiler neredeyse hiç (bkz. derinlik.ts).
  Dokunmatikte, az harekette ve açılışta kımıldamaz.
  Görünüm'deki tek anahtarla kapanır (`surumManzarasi`); bunu çağıran sorar, manzarasız sayfa kendi maskotunu gösterir.
-->
<script lang="ts">
  import { derinlik } from "../derinlik";
  import { yilbasiMi } from "../yilbasi";

  let {
    ortu = yilbasiMi(new Date()),
    sayfa = false,
    rakun = false,
    sabit = false,
  }: {
    /** Snow resting on the card's top edge around New Year · Yılbaşı çevresinde kartın üst kenarına oturan kar */
    ortu?: boolean;
    /** Along the bottom of a whole page, on the page's own ground · Bütün bir sayfanın altında, sayfanın kendi zemininde */
    sayfa?: boolean;
    rakun?: boolean;
    /** Never follows the pointer · İmleci hiç izlemez */
    sabit?: boolean;
  } = $props();
</script>

<!-- One drawing unit is 1/130 of the scene's height; the wide drawings are cut at the sides, never stretched. · Bir çizim birimi sahne boyunun 1/130'udur; geniş çizimler yanlardan kesilir, esnemez. -->
<div class="manzara" class:sayfa aria-hidden="true" use:derinlik={sabit}>
  <div class="sahne">
    <div class="duzlem">
      <svg class="yildizlar" viewBox="0 0 1200 130" preserveAspectRatio="xMidYMax slice">
        {#each [[74, 30, 0.7], [168, 14, 0.6], [262, 42, 0.8], [342, 20, 0.7], [418, 36, 0.6], [498, 20, 0.8], [534, 34, 0.6], [560, 13, 0.8], [622, 16, 0.6], [648, 38, 0.7], [742, 12, 0.7], [820, 34, 0.6], [906, 18, 0.8], [1010, 40, 0.6], [1108, 22, 0.8]] as [x, y, r] (x)}<circle cx={x} cy={y} {r} />{/each}
      </svg>
      <span class="gok"></span>
    </div>
    <div class="duzlem" data-kayma="1">
      <svg class="genis" viewBox="0 0 1200 130" preserveAspectRatio="xMidYMax slice">
        <path class="uzak" d="M0 66C40 56 74 60 112 70S196 76 236 64S318 58 352 70S430 78 476 68S536 66 568 74S650 74 682 60S730 66 760 60S836 76 878 70S960 56 1004 66S1130 72 1200 60V140H0z" />
      </svg>
    </div>
    <div class="duzlem" data-kayma="2">
      <svg class="dag" viewBox="58 28 148 102">
        <path class="kaya-golge" d="M128 28 108 52 98 60 78 84 40 130H128L132 82 125 66 131 52 124 41z" />
        <path class="kaya" d="M128 28 124 41 131 52 125 66 132 82 128 130H228L182 86 172 80 152 54 144 48z" />
        <path class="kar-golge" d="M128 28 108 52 98 60 94 64.600 103 63 108 68 114 60 120 69 125 66 131 52 124 41z" />
        <path class="kar" d="M128 28 124 41 131 52 125 66 134 60 140 69 147 60 155 66 163 68.300 152 54 144 48z" />
      </svg>
    </div>
    <div class="duzlem" data-kayma="5">
      <svg class="genis" viewBox="0 0 1200 130" preserveAspectRatio="xMidYMax slice">
        <path class="yakin" d="M-20 98C60 90 130 104 210 100S340 90 420 95S540 104 596 104S700 94 760 95S880 106 950 101S1100 92 1220 98V150H-20z" />
        <path class="kiragi" d="M-20 98C60 90 130 104 210 100S340 90 420 95S540 104 596 104S700 94 760 95S880 106 950 101S1100 92 1220 98" />
      </svg>
      <svg class="camlar" viewBox="0 0 56 50">
        {#each [[25, 35, 0.92], [42, 35.5, 1.22], [9, 38, 0.62]] as [x, y, o] (x)}
          <g transform="translate({x} {y}) scale({o})">
            <path class="cam-golge" d="M0-34 7-22H4L10-11H6L12.500 1H1.600V6H-1.600V1H-12.500L-6-11H-10L-4-22H-7z" />
            <path class="cam" d="M0-34 7-22H4L10-11H6L12.500 1H2.500L1-11 1.800-22z" />
          </g>
        {/each}
      </svg>
      {#if rakun}<img class="rakun" src="{import.meta.env.BASE_URL}maskot/tepede.svg" alt="" draggable="false" />{/if}
    </div>
  </div>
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
  /* Card: the near hill has the ground's colour and runs on under the words · Kart: yakın tepe zeminin rengindedir ve yazıların altında sürer */
  .manzara {
    --boy: 8.75rem; --birim: calc(var(--boy) / 130); --zemini: color-mix(in srgb, var(--vurgu) 9%, var(--ton)); --gokyuzu: color-mix(in srgb, var(--zemin) 34%, var(--ton));
    position: absolute; z-index: -1; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none;
    background: linear-gradient(var(--gokyuzu) calc(var(--boy) - 1rem), var(--zemini) 0);
  }
  .sahne { position: absolute; inset: 0 0 auto; height: var(--boy); }
  .duzlem { position: absolute; inset: 0; }
  .duzlem > * { position: absolute; display: block; overflow: visible; }
  .genis, .yildizlar { inset: 0; width: 100%; height: 100%; }
  .yildizlar { fill: color-mix(in srgb, var(--vurgu) 62%, var(--ton)); opacity: calc(1 - var(--gunes)); }
  /* The sun (--gunes: 1) is a pale winter one with one flat ring of light · Güneş (--gunes: 1), çevresinde tek düz ışık halkası olan soluk bir kış güneşidir */
  .gok {
    top: calc(var(--birim) * 14); right: 7%; width: calc(var(--birim) * 22); height: calc(var(--birim) * 22); border-radius: 50%;
    background: var(--gok-cismi); box-shadow: 0 0 0 calc(var(--birim) * 6 * var(--gunes)) color-mix(in srgb, var(--gok-cismi) 42%, transparent);
  }
  .dag { left: calc(50% - var(--birim) * 56); bottom: 0; width: calc(var(--birim) * 148); height: calc(var(--birim) * 102); }
  .camlar { right: 2%; bottom: calc(var(--birim) * 15); width: calc(var(--birim) * 56); height: calc(var(--birim) * 50); }
  .rakun { left: .5rem; bottom: calc(var(--birim) * 11); width: calc(var(--birim) * 88); height: calc(var(--birim) * 72); }
  .ortu { position: absolute; inset: 0 0 auto; display: block; }

  .uzak { fill: color-mix(in srgb, var(--vurgu) 6%, var(--ton)); }
  .kaya-golge { fill: color-mix(in srgb, var(--vurgu) 14%, var(--ton)); }
  .kaya { fill: color-mix(in srgb, var(--vurgu) 30%, var(--ton)); }
  .kar-golge { fill: color-mix(in srgb, #FFFFFF 42%, color-mix(in srgb, var(--vurgu) 50%, var(--ton))); }
  .kar { fill: color-mix(in srgb, #FFFFFF 90%, var(--ton)); }
  .yakin { fill: var(--zemini); }
  .kiragi { fill: none; stroke: color-mix(in srgb, var(--vurgu) 48%, var(--ton)); stroke-width: 1.4; }
  .cam { fill: color-mix(in srgb, var(--vurgu) 36%, var(--ton)); }
  .cam-golge { fill: color-mix(in srgb, #000000 26%, color-mix(in srgb, var(--vurgu) 8%, var(--ton))); }

  .sayfa { --boy: clamp(9rem, 38vh, 22rem); background: none; }
  .sayfa .sahne { inset: auto 0 0; }
  .sayfa .gok { right: 12%; }
  /* Clear of the raccoon's speech bubble on a narrow page · Dar sayfada rakunun konuşma balonuna değmez */
  .sayfa .dag { left: max(50% - var(--birim) * 18, 26% + 17.5rem - var(--birim) * 70); }
  .sayfa .camlar { right: 6%; }
  .sayfa .rakun { left: calc(30% - var(--birim) * 44); }
</style>
