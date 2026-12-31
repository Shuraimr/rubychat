<!--
  What a theme lets drift behind the messages and on the empty page: petals, snow, bubbles (Tema.parcacik). Pure decoration, nothing can be pressed.
  Each piece is one small drawing moved by CSS alone (translate, transform, opacity), so the page itself does no work while they drift. Their places
  come from their number and not from chance: opening a chat again does not shuffle them. They stand still while the window is in the background or
  covered, and are not there at all with reduced motion. On a touch device CSS only holds the paths and `seyrekYuru` walks them: see there.
  Temanın mesajların arkasında ve boş sayfada süzdürdüğü şeyler: yaprak, kar, baloncuk (Tema.parcacik). Yalnızca süs, hiçbirine basılmaz.
  Her parça yalnızca CSS ile kayan (translate, transform, opacity) tek küçük çizimdir; süzülürlerken sayfa iş yapmaz. Yerleri rastgele değil
  sıralarından gelir: sohbeti yeniden açmak onları karıştırmaz. Pencere arkadayken ya da üstü örtülüyken dururlar, az harekette hiç yokturlar.
  Dokunmatik cihazda yolları CSS tutar, onları `seyrekYuru` yürütür: bkz. orası.
-->
<script lang="ts">
  import type { Parcacik } from "../ayarDosyasi/sema";
  import { seyrekYuru } from "../seyrekYuru";

  let { p, oran = 1, arkada = false, soluk = false }: {
    p: Parcacik | null | undefined;
    /** Of the theme's number, how many fit here · Temanın sayısından kaçının buraya sığdığı */
    oran?: number;
    /** Under everything in a box that is `isolation: isolate`; otherwise under what is positioned after it · `isolation: isolate` olan kutuda her şeyin altında; değilse kendinden sonra konumlananların altında */
    arkada?: boolean;
    /** Words stand right on them, without a bubble between · Yazılar arada balon olmadan doğrudan üstlerinde durur */
    soluk?: boolean;
  } = $props();

  let onde = $state(document.hasFocus());
  /** Spread evenly without a visible order (golden ratio) · Sırası belli olmadan eşit dağılım (altın oran) */
  const pay = (i: number, k: number) => ((i + 1) * k) % 1;
  /** With wind they also start beyond the edge it blows from, or that corner stays empty · Rüzgârda estiği kenarın ötesinden de başlarlar, yoksa o köşe boş kalır */
  const bas = (x: number, r: number) => `calc(${(x * 100).toFixed(1)}% + ${(x * Math.abs(r) * 100 - Math.max(0, r) * 100).toFixed(1)}cqh)`;
  const parcalar = $derived(
    Array.from({ length: p ? Math.max(1, Math.round(p.adet * oran)) : 0 }, (_, i) => {
      // Few are near and big, most are far and small · Azı yakın ve büyük, çoğu uzak ve küçüktür
      const uzak = pay(i, 0.7549) ** 0.6;
      return {
        renk: p!.renkler[i % p!.renkler.length],
        // The small ones are far: slower and paler · Küçükler uzaktadır: daha yavaş ve soluk
        stil: `left:${bas(pay(i, 0.618), p!.ruzgar)};--yol:${(p!.ruzgar * 100).toFixed(0)}cqh;--y:${(pay(i, 0.4142) * 92).toFixed(1)}cqh;--boy:${(p!.boy * (1 - uzak * 0.62)).toFixed(1)}px;--sure:${(p!.sure * (1 + uzak * 0.6)).toFixed(1)}s;--an:${(-pay(i, 0.5698) * p!.sure * 1.6).toFixed(1)}s;--sal:${(3 + pay(i, 0.3247) * 4).toFixed(1)}s;--donus:${Math.round(pay(i, 0.8191) * 360)}deg;opacity:${(0.95 - uzak * 0.5).toFixed(2)}`,
      };
    }),
  );
</script>

<svelte:window onfocus={() => (onde = true)} onblur={() => (onde = false)} />

{#if p}
  <div class="parcaciklar {p.hareket}" class:arkada class:soluk class:durgun={!onde} class:takla={p.takla} aria-hidden="true" use:seyrekYuru={parcalar}>
    <!-- The <i> swings, not the drawing: Chromium moves only HTML boxes without the page's help · Çizim değil <i> salınır: Chromium yalnızca HTML kutularını sayfayı uğraştırmadan oynatır -->
    {#each parcalar as x, i (i)}<span style={x.stil}><i><svg viewBox="0 0 24 24"><path d={p.yol} fill={x.renk} />{#if p.golge}<path class="golge" d={p.golge} />{/if}</svg></i></span>{/each}
  </div>
{/if}

<style>
  .parcaciklar { position: absolute; inset: 0; z-index: 0; overflow: hidden; pointer-events: none; container-type: size; }
  .arkada { z-index: -1; }
  .soluk { opacity: .4; }
  span { position: absolute; top: 0; width: var(--boy); height: var(--boy); animation: dus var(--sure) linear var(--an) infinite; }
  i, svg { display: block; width: 100%; height: 100%; }
  i { rotate: var(--donus); }
  svg { overflow: visible; }
  .yukselen span { animation-direction: reverse; }
  .dusen:not(.takla) i, .yukselen:not(.takla) i { rotate: none; animation: salin var(--sal) ease-in-out var(--an) infinite alternate; }
  .takla i { animation: takla var(--sal) linear var(--an) infinite alternate; }
  .parlayan span { translate: 0 var(--y); animation: none; }
  .parlayan i { rotate: none; animation: parla var(--sal) ease-in-out var(--an) infinite alternate; }
  /* Walked by hand on touch devices (seyrekYuru.ts) · Dokunmatikte elle yürütülür (seyrekYuru.ts) */
  .parcaciklar:global([data-seyrek]) :is(span, i) { animation-play-state: paused; will-change: transform, translate; }
  .durgun :is(span, i), :global(:is([inert], [data-ortulu])) .parcaciklar :is(span, i) { animation-play-state: paused; }
  .golge { fill: #000000; opacity: .16; }
  @keyframes dus { from { translate: 0 -3rem; } to { translate: var(--yol) calc(100cqh + 1rem); } }
  @keyframes salin { from { transform: translateX(-60%); } to { transform: translateX(60%); } }
/* A petal swings like a pendulum: quickest and lowest in the middle, turned over by the air at the ends · Yaprak sarkaç gibi salınır: ortada en hızlı ve en alçak, uçlarda hava onu çevirir */
  @keyframes takla {
    from { transform: translate(-150%, -30%) rotate(-55deg) rotateX(12deg) rotateY(8deg); animation-timing-function: cubic-bezier(.5, 0, .8, .6); }
    45% { transform: translate(0, 40%) rotate(8deg) rotateX(58deg) rotateY(-28deg); animation-timing-function: cubic-bezier(.2, .4, .5, 1); }
    to { transform: translate(150%, -30%) rotate(75deg) rotateX(20deg) rotateY(64deg); }
  }
  @keyframes parla { from { transform: scale(.4); opacity: .1; } to { transform: scale(1); opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .parcaciklar { display: none; } }
  :global(:root[data-az-animasyon]) .parcaciklar { display: none; }
</style>
