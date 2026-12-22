<!--
  The unread badge of a room, the same everywhere a room is listed: "@" when I was mentioned, the message count (grey when the room is
  muted), and a plain dot when I marked the room unread myself, because there is no count to show then.
  Bir odanın okunmamış rozeti, odanın listelendiği her yerde aynı: benden bahsedildiyse "@", mesaj sayısı (oda sessizse gri) ve odayı
  kendim okunmadı yaptıysam düz bir nokta; o zaman gösterilecek sayı yoktur.
-->
<script lang="ts">
  import type { OdaOzeti } from "../api/tipler";
  import { t } from "../i18n";

  let {
    oda,
    sayiYaninda = false,
  }: {
    oda: OdaOzeti;
    /** The count beside the "@" too, where there is room · Yer varsa "@"nin yanında sayı da */
    sayiYaninda?: boolean;
  } = $props();

  const bahis = $derived(oda.bahsedilme > 0);
</script>

{#if bahis}<span class="rozet bahis" role="img" title={t("sohbetler.bahsedildi")} aria-label={t("sohbetler.bahsedildi")}>@</span>{/if}
{#if oda.isaretli}
  <span class="rozet nokta" role="img" title={t("liste.isaretli")} aria-label={t("liste.isaretli")}></span>
{:else if oda.okunmamis > 0 && (!bahis || sayiYaninda)}
  <span class="rozet" class:sessiz={oda.sessiz}>{oda.okunmamis > 99 ? "99+" : oda.okunmamis}</span>
{/if}
