<!--
  Read-receipt avatars of the people whose latest read receipt is on this message (both group rooms and DMs; never the sender or me).
  A few small overlapping avatars are drawn, the rest become "+N". Tapping/clicking opens the readers list with read times.
  Son okundu bilgisi bu mesajda olan kişilerin avatarları (hem grup odalarında hem kişisel sohbetlerde; gönderen ve ben hariç).
  Hafif üst üste binen birkaç küçük avatar çizilir, kalanı "+N" olur. Dokunmak/tıklamak okuma saatleriyle okuyanların listesini açar.
-->
<script lang="ts">
  import type { OkuyanKisi } from "../api/tipler";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";

  let {
    kisiler,
    kendi = false,
    ac,
  }: { kisiler: OkuyanKisi[]; kendi?: boolean; ac: (capa: DOMRect) => void } = $props();
  // Two marks fit beside the widest bubble of a phone, four on a wide screen; the last one counts the rest.
  // Telefonda en geniş balonun yanına iki, geniş ekranda dört işaret sığar; sonuncusu kalanları sayar.
  const yer = $derived(gezinme.genis ? 4 : 2);
  const gorunen = $derived(kisiler.slice(0, kisiler.length > yer ? yer - 1 : yer));
  const fazla = $derived(kisiler.length - gorunen.length);
</script>

{#if kisiler.length > 0}
  <button
    type="button"
    class="okuyanlar kucuk-hedef"
    class:kendi
    onclick={(e) => ac(e.currentTarget.getBoundingClientRect())}
    aria-label={t("okundu.kimler", { n: kisiler.length })}
  >
    <span class="yigin">
      {#each gorunen as k (k.id)}
        <span><Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={18} yaricap={6} anahtar={k.id} /></span>
      {/each}
      {#if fazla > 0}<span class="fazla">+{Math.min(fazla, 99)}</span>{/if}
    </span>
  </button>
{/if}

<style>
  /* Beside the bubble at the height of its time, on the side away from the tail. It is fastened to the bubble, not a line under it: a line
     pushed the next message down whenever somebody read and pulled the sender's picture off the bubble's corner. */
  /* Balonun yanında, saatinin hizasında, kuyruğun karşı tarafında. Balona tutturulur, altında satır değildir: satır, biri okudukça sonraki
     mesajı aşağı itiyor ve gönderenin resmini balonun köşesinden koparıyordu. */
  .okuyanlar.kucuk-hedef { position: absolute; z-index: 1; bottom: .125rem; left: calc(100% + .25rem); padding: .1875rem; border-radius: .5625rem; transition: background-color var(--sure-hizli) linear; }
  .okuyanlar.kendi { left: auto; right: calc(100% + .25rem); }
  @media (hover: hover) { .okuyanlar:hover { background: var(--uzerine); } }
  .okuyanlar:active { background: var(--basili); }
  .okuyanlar:focus-visible { outline-offset: 0; }
  .yigin { display: flex; align-items: center; }
  .yigin > * { display: flex; border-radius: .375rem; box-shadow: 0 0 0 1.5px var(--sohbet-zemin, var(--zemin)); }
  .yigin > * + * { margin-left: -.3125rem; }
  .fazla {
    min-width: 1.125rem; height: 1.125rem; padding: 0 .1875rem; align-items: center; justify-content: center;
    background: var(--yuzey-3); color: var(--yazi-2); font-size: .5625rem; line-height: 1; font-weight: 700; font-variant-numeric: tabular-nums;
  }
</style>
