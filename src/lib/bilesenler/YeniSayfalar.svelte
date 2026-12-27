<!--
  The sheet behind each entry of the "New" menu. The menu lives in three places (dock, list bar, compact strip); the sheets are listed only here.
  "Yeni" menüsündeki her satırın arkasındaki sayfa. Menü üç yerde durur (dock, liste altı, kompakt şerit); sayfalar yalnızca burada sıralanır.
-->
<script lang="ts">
  import AdresleKatil from "./AdresleKatil.svelte";
  import OdaOlustur from "./OdaOlustur.svelte";
  import TembelKatman from "./TembelKatman.svelte";
  import type { YeniSayfa } from "./YeniMenusu.svelte";
  import YeniSohbet from "./YeniSohbet.svelte";

  let { sayfa, kisi = "", onkapat }: { sayfa: YeniSayfa | null; kisi?: string; onkapat: () => void } = $props();
</script>

{#if sayfa === "kisi"}
  <YeniSohbet {onkapat} ara={kisi} />
{:else if sayfa === "kesfet"}
  <TembelKatman ad="kesfet" {onkapat} />
{:else if sayfa === "katil"}
  <AdresleKatil {onkapat} />
{:else if sayfa}
  <OdaOlustur tur={sayfa} {onkapat} />
{/if}
