<!--
  Slim bar under the room header while somebody asks to join and I may let them in; it opens the requests. Before it, a request was only
  visible to whoever happened to open the room's info.
  Biri katılmak isterken ve onu içeri alabiliyorken oda başlığının altındaki ince çubuk; istekleri açar. Eskiden isteği yalnızca oda
  bilgisini açan görürdü.
-->
<script lang="ts">
  import { istekler } from "../durum/istekler.svelte";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let { odaId }: { odaId: string } = $props();
  const kapidakiler = $derived(istekler.kapidakiler(odaId));
</script>

{#if kapidakiler.length > 0}
  <button type="button" class="cubuk kapi" data-dalga onclick={() => istekler.ac()}>
    <span class="simge" aria-hidden="true"><Ikon ad="kapi" boyut={18} /></span>
    <span class="metin">{kapidakiler.length === 1 ? t("istek.kapidaTek", { ad: kapidakiler[0].ad }) : t("istek.bekleyenKisi", { n: kapidakiler.length })}</span>
    <span class="gor">{t("istek.gor")}</span>
  </button>
{/if}

<style>
  .kapi { flex: none; width: 100%; min-height: 44px; padding: 0 14px; display: flex; align-items: center; gap: 8px; text-align: left; border-top: 1px solid var(--kenar-ince); color: var(--yazi); transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) { .kapi:hover { background: var(--uzerine); } }
  .kapi:active { background: var(--yuzey-3); }
  .simge { flex: none; display: inline-flex; color: var(--vurgu); }
  .metin { flex: 1; min-width: 0; font-size: .8125rem; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gor { flex: none; font-size: .8125rem; font-weight: 600; color: var(--vurgu); }
</style>
