<!--
  Tiny avatars of the people whose latest read receipt is on this message (both group rooms and DMs; never the sender or me).
  At most 5 are drawn, the rest become "+N". Tapping opens the list of readers with read times.
  Son okundu bilgisi bu mesajda olan kişilerin minik avatarları (hem grup odalarında hem kişisel sohbetlerde; gönderen ve ben hariç).
  En çok 5 tane çizilir, kalanı "+N" olur. Dokunmak okuma saatleriyle okuyanların listesini açar.
-->
<script lang="ts">
  import type { OkuyanKisi } from "../api/tipler";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";

  let {
    kisiler,
    kendi = false,
    ac,
  }: { kisiler: OkuyanKisi[]; kendi?: boolean; ac: () => void } = $props();
  const gorunen = $derived(kisiler.slice(0, 5));
  const fazla = $derived(kisiler.length - gorunen.length);
</script>

{#if kisiler.length > 0}
  <button
    type="button"
    class="okuyanlar"
    class:kendi
    onclick={ac}
    aria-label={t("okundu.kimler", { n: kisiler.length })}
  >
    <span class="hap">
      {#each gorunen as k (k.id)}
        <span class="kisi-av">
          <Avatar harf={k.ad.charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={16} yaricap={5} anahtar={k.id} />
        </span>
      {/each}
      {#if fazla > 0}<span class="fazla">+{fazla}</span>{/if}
    </span>
  </button>
{/if}

<style>
  /* 16px avatars inside a >=44px hit target without squeezing the bubble above. */
  /* Yukarıdaki balonu sıkıştırmadan >=44px dokunma alanı içinde 16px avatarlar. */
  .okuyanlar {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: flex-start;
    min-width: 44px;
    min-height: 44px;
    margin: -10px 0 -12px;
    padding: 0 2px;
    border-radius: 12px;
  }
  .okuyanlar.kendi { justify-content: flex-end; }
  .hap {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 2px 4px;
    border-radius: 10px;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .okuyanlar:hover .hap { background: var(--yuzey-2); }
  }
  .okuyanlar:active .hap { background: var(--yuzey-3); }
  .kisi-av { display: inline-flex; border-radius: 5px; box-shadow: 0 0 0 1px var(--sohbet-zemin, var(--zemin)); }
  .fazla { font-size: .6875rem; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--yazi-2); padding-left: 2px; }
</style>
