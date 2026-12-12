<!--
  Read-receipt avatars of the people whose latest read receipt is on this message (both group rooms and DMs; never the sender or me).
  Up to 4 overlapping ~20px avatars are drawn, the rest become "+N". Tapping/clicking opens the readers list with read times.
  Son okundu bilgisi bu mesajda olan kişilerin avatarları (hem grup odalarında hem kişisel sohbetlerde; gönderen ve ben hariç).
  En çok 4 adet hafif üst üste binen ~20px avatar çizilir, kalanı "+N" olur. Dokunmak/tıklamak okuma saatleriyle okuyanların listesini açar.
-->
<script lang="ts">
  import type { OkuyanKisi } from "../api/tipler";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";

  let {
    kisiler,
    kendi = false,
    ac,
  }: { kisiler: OkuyanKisi[]; kendi?: boolean; ac: (capa: DOMRect) => void } = $props();
  const gorunen = $derived(kisiler.slice(0, 4));
  const fazla = $derived(kisiler.length - gorunen.length);
</script>

{#if kisiler.length > 0}
  <button
    type="button"
    class="okuyanlar"
    class:kendi
    onclick={(e) => ac(e.currentTarget.getBoundingClientRect())}
    aria-label={t("okundu.kimler", { n: kisiler.length })}
  >
    <span class="hap">
      <span class="yigin">
        {#each gorunen as k (k.id)}
          <span class="kisi-av">
            <Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={20} yaricap={6} anahtar={k.id} />
          </span>
        {/each}
      </span>
      {#if fazla > 0}<span class="fazla">+{fazla}</span>{/if}
    </span>
  </button>
{/if}

<style>
  /* ~20px overlapping avatars inside a >=44px hit target (padding + negative margin keep visual spacing tight). */
  /* >=44px dokunma alanı içinde hafif üst üste binen ~20px avatarlar (dolgu + negatif boşluk görsel aralığı sıkı tutar). */
  .okuyanlar {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    min-width: 44px;
    min-height: 44px;
    margin: -8px 0 -10px;
    padding: 0 2px;
    border-radius: 12px;
  }
  .okuyanlar.kendi { justify-content: flex-end; }
  .hap {
    display: inline-flex;
    align-items: center;
    padding: 3px 5px;
    border-radius: 10px;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .okuyanlar:hover .hap { background: var(--yuzey-2); }
  }
  .okuyanlar:active .hap { background: var(--yuzey-3); }
  .yigin { display: inline-flex; align-items: center; }
  .kisi-av {
    display: inline-flex;
    border-radius: .375rem;
    box-shadow: 0 0 0 2px var(--sohbet-zemin, var(--zemin));
  }
  .kisi-av + .kisi-av { margin-left: -5px; }
  .fazla {
    margin-left: 5px;
    font-size: .75rem;
    line-height: 1;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--yazi-2);
  }
</style>
