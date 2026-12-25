<!--
  "Gelişmiş" at the end of a settings page: one row that says what is inside. Its sections unfold right there, in the page's own grid;
  no window, no other page. Until then they are not even built.
  Ayar sayfasının sonundaki "Gelişmiş": içinde ne olduğunu söyleyen tek satır. Bölümleri olduğu yerde, sayfanın kendi ızgarasında açılır;
  pencere ya da başka sayfa yok. Açılana kadar kurulmazlar bile.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let { alt, children }: { alt: string; children: Snippet } = $props();
  let acik = $state(false);
</script>

<div class="ay-kart ay-tam">
  <button type="button" class="ay-satir dugme" data-dalga aria-expanded={acik} onclick={() => (acik = !acik)}>
    <span class="ay-metin"><strong>{t("gelismis.baslik")}</strong><span>{alt}</span></span>
    <span class="ok" class:acik><Ikon ad="asagiOk" boyut={20} /></span>
  </button>
</div>
{#if acik}<div class="acilan">{@render children()}</div>{/if}

<style>
  .ok { flex: none; display: inline-flex; color: var(--yazi-2); transition: transform var(--sure-orta) var(--egri-ac); }
  .ok.acik { transform: rotate(180deg); }
  /* The sections stay cells of the page's grid · Bölümler sayfa ızgarasının hücreleri olarak kalır */
  .acilan { display: contents; }
  .acilan > :global(*) { animation: gelismis-gel var(--sure-orta) var(--egri-ac); }
  @keyframes gelismis-gel { from { opacity: 0; transform: translate3d(0, -8px, 0); } }
</style>
