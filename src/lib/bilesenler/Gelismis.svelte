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
  /* In two columns the short and tall sections pack closely; as grid rows every short one left a hole beside the tall one.
     İki sütunda kısa ve uzun bölümler sıkıca dizilir; ızgara satırıyken her kısa bölüm uzunun yanında boşluk bırakıyordu. */
  @container (min-width: 920px) {
    :global(.ay-iki) > .acilan { display: block; grid-column: 1 / -1; columns: 2; column-gap: 1.25rem; }
    :global(.ay-iki) > .acilan > :global(*) { break-inside: avoid; margin-bottom: 1.25rem; }
    /* The columns above drop their last margin at the break · Üstteki sütunlar son boşluklarını kırılmada yitirir */
    :global(.ay-iki) > .acilan > :global(.ay-tam) { column-span: all; margin-top: 1.25rem; }
  }
  .acilan > :global(*) { animation: gelismis-gel var(--sure-orta) var(--egri-ac); }
  @keyframes gelismis-gel { from { opacity: 0; transform: translate3d(0, -8px, 0); } }
</style>
