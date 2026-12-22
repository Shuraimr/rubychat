<!--
  The sheet behind each entry of the "New" menu. The menu lives in three places (dock, list bar, compact strip); the sheets are listed only here.
  "Yeni" menüsündeki her satırın arkasındaki sayfa. Menü üç yerde durur (dock, liste altı, kompakt şerit); sayfalar yalnızca burada sıralanır.
-->
<script lang="ts">
  import AdresleKatil from "./AdresleKatil.svelte";
  import OdaKesfet from "./OdaKesfet.svelte";
  import OdaOlustur from "./OdaOlustur.svelte";
  import type { YeniSayfa } from "./YeniMenusu.svelte";
  import YeniSohbet from "./YeniSohbet.svelte";

  let { sayfa, onkapat }: { sayfa: YeniSayfa | null; onkapat: () => void } = $props();
</script>

{#if sayfa === "kisi"}
  <YeniSohbet {onkapat} />
{:else if sayfa === "kesfet"}
  <OdaKesfet {onkapat} />
{:else if sayfa === "katil"}
  <AdresleKatil {onkapat} />
{:else if sayfa}
  <OdaOlustur tur={sayfa} {onkapat} />
{/if}
