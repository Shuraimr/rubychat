<!--
  A theme in the list: a small drawing of rubychat in its colours, and its name.
  Listedeki tema: rubychat'in onun renkleriyle küçük bir çizimi ve adı.
-->
<script lang="ts">
  import type { MagazaTemasi } from "../ayarDosyasi/sema";
  import { t } from "../i18n";
  import { temaStili } from "../durum/ayarlar.svelte";
  import Ikon from "./Ikon.svelte";

  let { tema, secili, kurulu, sec }: { tema: MagazaTemasi; /** Left out where a card only leads somewhere · Kart yalnızca bir yere götürüyorsa verilmez */ secili?: boolean; kurulu: boolean; sec: () => void } = $props();

  // The same scope as the preview's, so a colour the theme leaves out is the app's own here, too · Önizlemeyle aynı kapsam; temanın atladığı renk burada da uygulamanınkidir
  const stil = $derived(temaStili(tema));
</script>

<button type="button" class="tema" class:secili aria-pressed={secili} onclick={sec}>
  <span class="resim">
    <svg class="tema-demo" class:acik={tema.acik} style={stil} viewBox="0 0 144 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <path fill="var(--zemin)" d="M0 0H144V84H0z" />
      <path fill="var(--liste-zemin, var(--yuzey-1))" d="M0 0H48V84H0z" />
      {#each [1, 2, 5] as k, i (k)}
        <rect x="8" y={10 + i * 22} width="14" height="14" rx="5" fill="var(--kisi-{k}-isim)" />
        <rect x="26" y={15 + i * 22} width={i === 1 ? 14 : 18} height="4" rx="2" fill="var({i ? "--yazi-2" : "--yazi"})" />
      {/each}
      <rect x="56" y="10" width="52" height="18" rx="7" fill="var(--gelen-dolgu)" />
      <rect x="84" y="34" width="52" height="18" rx="7" fill="var(--giden-dolgu)" />
      <path fill="none" stroke="var(--yazi)" stroke-width="4" stroke-linecap="round" d="M65 19H95M93 43H119" />
      <rect x="56" y="62" width="80" height="14" rx="7" fill="var(--yuzey-2)" />
      <circle cx="128" cy="69" r="4" fill="var(--vurgu)" />
    </svg>
    {#if kurulu}<span class="isaret" title={t("temalar.kullaniliyor")}><Ikon ad="onay" boyut={16} /></span>{/if}
  </span>
  <span class="ad">{tema.ad}{#if kurulu}<span class="sr">, {t("temalar.kullaniliyor")}</span>{/if}</span>
</button>

<style>
  .tema { min-width: 0; display: grid; gap: .375rem; text-align: start; color: var(--yazi); }
  .resim { position: relative; display: block; border-radius: var(--kose-2); outline: 1px solid var(--kenar-ince); outline-offset: -1px; }
  .resim svg { display: block; width: 100%; aspect-ratio: 144 / 84; border-radius: inherit; }
  .secili .resim { outline: 3px solid var(--vurgu); outline-offset: 0; }
  .tema:focus-visible { outline: none; }
  .tema:focus-visible .resim { outline: 3px solid var(--yazi); outline-offset: -3px; }
  @media (hover: hover) { .tema:not(.secili):hover .resim { outline: 2px solid var(--kenar); } }
  .isaret { position: absolute; right: .375rem; bottom: .375rem; display: inline-flex; padding: .125rem; border-radius: 50%; background: var(--vurgu); color: var(--vurgu-ustu); }
  .ad { font-size: .8125rem; font-weight: 500; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .secili .ad { color: var(--vurgu); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
