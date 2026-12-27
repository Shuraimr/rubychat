<!--
  The welcome drawing: the raccoon sails out with a spyglass, and what it finds is Matrix. Every island is a server with its own houses,
  the bubbles are what is said there, and the dotted line says that the islands talk to each other.
  Same raccoon, same sky by the clock and same tones as KartManzarasi. The boat sails in once and then rests.
  Karşılama çizimi: rakun dürbünüyle denize açılır, bulduğu şey Matrix'tir. Her ada kendi evleri olan bir sunucudur, balonlar orada
  konuşulanlardır, noktalı çizgi adaların birbiriyle konuştuğunu söyler.
  Rakun, saate göre gök ve tonlar KartManzarasi ile aynıdır. Tekne bir kez süzülüp gelir, sonra durur.
-->
<script lang="ts">
  import { saat } from "../durum/saat.svelte";
  import { gokyuzu } from "../selam";
  import RakunCizimi from "./RakunCizimi.svelte";

  const vakit = $derived(gokyuzu(saat.simdi));
  const YILDIZLAR = [[24, 30, 1], [62, 58, 0.8], [150, 22, 0.9], [196, 52, 0.8], [232, 26, 1], [282, 18, 0.8], [330, 40, 0.8], [384, 78, 0.9], [18, 92, 0.8]];
</script>

<svg class="gemi {vakit}" viewBox="0 0 400 230" aria-hidden="true">
  <rect class="hava" width="400" height="230" />
  {#if vakit === "gece"}{#each YILDIZLAR as [x, y, r] (x)}<circle class="yildiz" cx={x} cy={y} {r} />{/each}{/if}
  {#if vakit !== "gece"}<circle class="halka" cx="352" cy={vakit === "gun" ? 44 : 128} r="27" />{/if}
  <circle class="cisim" cx="352" cy={vakit === "gun" || vakit === "gece" ? 44 : 128} r="17" />
  {#if vakit === "gun"}
    {#each [[46, 44, 1], [232, 30, 0.8]] as [x, y, o] (x)}<path class="bulut" transform="translate({x} {y}) scale({o})" d="M-22 6a6 6 0 0 1 1-11.900A10 10 0 0 1-2-9 8 8 0 0 1 12-4.500 5.300 5.300 0 0 1 20 6z" />{/each}
  {/if}

  <!-- The islands · Adalar -->
  <path class="uzak" d="M196 152C202 140 212 133 222 134S236 142 243 143 252 148 256 152z" />
  <path class="ev" d="M215 126h13v10h-13z" /><path class="cati" d="M212.500 127 221.500 119 230.500 127z" /><path class="cam-isik" d="M219.500 129h4v4h-4z" />
  <path class="uzak" d="M352 152C360 137 374 128 390 130S412 144 420 152z" />
  <path class="ev" d="M376 120h15v11h-15z" /><path class="cati" d="M373 121 383.500 112 394 121z" /><path class="cam-isik" d="M381.500 123.500h4.500v4.500h-4.500z" />
  <path class="ada" d="M252 156C258 138 272 122 290 118S316 126 326 134 344 146 350 156z" />
  <path class="ada-isik" d="M290 118C305 115 316 126 326 134S344 146 350 156H312C318 142 306 128 290 118z" />
  {#each [[268, 131, 0.62], [336, 143, 0.5]] as [x, y, o] (x)}
    <g transform="translate({x} {y}) scale({o})"><path class="agac-golge" d="M0-34 7-22H4L10-11H6L12.500 1H1.600V8H-1.600V1H-12.500L-6-11H-10L-4-22H-7z" /><path class="agac" d="M0-34 7-22H4L10-11H6L12.500 1H2.500L1-11 1.800-22z" /></g>
  {/each}
  <path class="ev" d="M283 102h22v18h-22z" /><path class="cati" d="M279 103.500 294 91 309 103.500z" />
  <path class="cam-isik" d="M287.500 107h5v5h-5zM296 107h5v5h-5z" />
  <path class="ev" d="M306 111h13v14h-13z" /><path class="cati" d="M303.500 112 312.500 104 321.500 112z" /><path class="cam-isik" d="M310.500 115h4v4h-4z" />

  <!-- They talk · Konuşuyorlar -->
  <path class="hat" d="M232 98C246 78 262 70 276 68M316 68C332 70 346 77 358 88" />
  <g class="balon"><path d="M213 92h20a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6h-8l-5 5v-5h-7a6 6 0 0 1-6-6v-6a6 6 0 0 1 6-6z" /><path class="satir" d="M214 99h18M214 104h11" /></g>
  <g class="balon" transform="translate(-6 0)"><path d="M372 84h20a6 6 0 0 1 6 6v6a6 6 0 0 1-6 6h-7l-5 5v-5h-8a6 6 0 0 1-6-6v-6a6 6 0 0 1 6-6z" /><path class="satir" d="M373 91h11M373 96h18" /></g>
  <g class="tas"><path class="tas-koyu" d="M284 52h24l9 12-9 12h-9l-8 8v-8h-7l-9-12z" /><path class="tas-acik" d="M284 52h24l-4 6h-16z" /><path class="tas-orta" d="M288 58h16l5 6-5 6h-16l-5-6z" /></g>

  <!-- The sea behind · Arkadaki deniz -->
  <path class="deniz-uzak" d="M0 152H400V230H0z" />
  <path class="isilti" d="M262 162h52M276 167h24M212 160h26M370 161h30" />
  <path class="deniz-orta" d="M0 178C14 171 28 171 42 178S70 185 84 178 112 171 126 178 154 185 168 178 196 171 210 178 238 185 252 178 280 171 294 178 322 185 336 178 364 171 378 178 392 182 400 181V230H0z" />

  <!-- The boat, in the raccoon drawing's own units · Tekne, rakun çiziminin kendi birimlerinde -->
  <g class="tekne">
    <g transform="translate(32 34) scale(1.38)">
      <path class="direk" d="M32.500 -8H36V100H32.500z" />
      <g transform="translate(0 -11)">
      <path class="flama" d="M36 -6 54 -1.500 36 3.500z" /><path class="direk" d="M32.500 -8H36V4H32.500z" />
      <path class="yelken" d="M4 8C24 5 46 5 68 8 63 20 63 32 68 45 46 41 24 41 4 45 10 32 10 20 4 8z" />
      <path class="yelken-golge" d="M4 8C10 20 10 32 4 45 9 44.200 14 43.500 19 43 24 31 24 18 19 6.600 14 7 9 7.400 4 8z" />
      <path class="amblem" d="M32 15.500H46L51.500 23 46 30.500H40L35 35.500V30.500H32L26.500 23z" /><path class="amblem-isik" d="M32 15.500H46L43.500 19H34.500z" />
      <path class="yelken-hat" d="M4 8C24 5 46 5 68 8 63 20 63 32 68 45 46 41 24 41 4 45 10 32 10 20 4 8z" />
      <path class="seren" d="M1 6.500C24 3.500 48 3.500 71 6.500" />
      </g>
      <g transform="translate(2 -9)">
        <RakunCizimi durbun />
      </g>
      <!-- Hull · Gövde -->
      <path class="govde" d="M-10 95C22 101 70 101 106 91 103 108 95 122 82 128H14C2 122-6 110-10 95z" />
      <path class="govde-golge" d="M-5 107C26 112 70 111 101.500 104 97 115 90.500 124 82 128H14C5 123.500-1 116-5 107z" />
      <path class="serit" d="M-10 95C22 101 70 101 106 91L105 96.500C70 106 22 106-8.400 100.500z" />
      <path class="hat-koyu" d="M-10 95C22 101 70 101 106 91 103 108 95 122 82 128H14C2 122-6 110-10 95z" />
    </g>
  </g>

  <!-- The sea in front · Öndeki deniz -->
  <path class="deniz-yakin" d="M0 194C16 186 32 186 48 194S80 202 96 194 128 186 144 194 176 202 192 194 224 186 240 194 272 202 288 194 320 186 336 194 368 202 384 194 396 190 400 189V230H0z" />
  <path class="kopuk" d="M0 194C16 186 32 186 48 194S80 202 96 194 128 186 144 194 176 202 192 194 224 186 240 194 272 202 288 194 320 186 336 194 368 202 384 194 396 190 400 189" />
</svg>

<style>
  .gemi {
    --hava: var(--gok-gece); --cisim: #F3ECD2; --deniz: color-mix(in srgb, var(--vurgu) 34%, var(--hava));
    --uzakta: color-mix(in srgb, var(--hava) 62%, var(--ton)); --hat: #161A30;
    display: block; width: 100%; height: auto; aspect-ratio: 400 / 230; border-radius: var(--kose-4);
  }
  .sabah { --hava: var(--gok-sabah); --cisim: #FFD692; }
  .gun { --hava: var(--gok-gun); --cisim: #FFF0BF; }
  .aksam { --hava: var(--gok-aksam); --cisim: #FFC48A; }
  .hava { fill: var(--hava); }
  .yildiz { fill: color-mix(in srgb, #FFFFFF 62%, var(--hava)); }
  .bulut { fill: color-mix(in srgb, #FFFFFF 60%, var(--hava)); }
  .cisim { fill: var(--cisim); }
  .halka { fill: color-mix(in srgb, var(--cisim) 34%, transparent); }

  .uzak { fill: color-mix(in srgb, var(--vurgu) 26%, var(--uzakta)); }
  .ada { fill: color-mix(in srgb, #000000 18%, color-mix(in srgb, var(--vurgu) 34%, var(--uzakta))); }
  .ada-isik { fill: color-mix(in srgb, var(--vurgu) 42%, var(--uzakta)); }
  .agac { fill: color-mix(in srgb, #000000 22%, color-mix(in srgb, var(--vurgu) 40%, var(--uzakta))); }
  .agac-golge { fill: color-mix(in srgb, #000000 44%, color-mix(in srgb, var(--vurgu) 34%, var(--uzakta))); }
  .ev { fill: #F8EEE4; }
  .cati { fill: #B3203B; }
  .cam-isik { fill: #FFC766; }
  .hat { fill: none; stroke: color-mix(in srgb, var(--yazi) 62%, var(--hava)); stroke-width: 2; stroke-linecap: round; stroke-dasharray: .1 6; }
  .balon path:first-child { fill: #F8EEE4; }
  .satir { fill: none; stroke: #7D82A3; stroke-width: 2; stroke-linecap: round; }
  .tas-koyu { fill: #B3203B; } .tas-orta { fill: #E0314F; } .tas-acik { fill: #FF9AA9; }

  .deniz-uzak { fill: color-mix(in srgb, #FFFFFF 10%, var(--deniz)); }
  .deniz-orta { fill: var(--deniz); }
  .deniz-yakin { fill: color-mix(in srgb, #000000 24%, var(--deniz)); }
  .isilti { fill: none; stroke: color-mix(in srgb, #FFFFFF 38%, var(--deniz)); stroke-width: 2; stroke-linecap: round; }
  .kopuk { fill: none; stroke: color-mix(in srgb, #FFFFFF 46%, var(--deniz)); stroke-width: 2; }

  .direk { fill: #8A5B45; stroke: var(--hat); stroke-width: 1; stroke-linejoin: round; }
  .seren { fill: none; stroke: #8A5B45; stroke-width: 3; stroke-linecap: round; }
  .flama { fill: #E0314F; stroke: var(--hat); stroke-width: 1; stroke-linejoin: round; }
  .yelken { fill: #F8EEE4; }
  .yelken-golge { fill: #E3D6CE; }
  .yelken-hat, .hat-koyu { fill: none; stroke: var(--hat); stroke-width: 1.2; stroke-linejoin: round; }
  .amblem { fill: #E0314F; } .amblem-isik { fill: #FF9AA9; }
  .govde { fill: #E0314F; } .govde-golge { fill: #B3203B; } .serit { fill: #F8EEE4; }

  .tekne { animation: gel calc(var(--sure-yavas) * 3) var(--egri-vurgulu) both; }
  @keyframes gel { from { transform: translate3d(-46px, 5px, 0) rotate(-2deg); } }
</style>
