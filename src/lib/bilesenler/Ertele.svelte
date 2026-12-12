<!--
  Defers mounting heavy child content until after the layer's opening transition finishes (or immediately under reduced motion),
  rendering an optional same-height skeleton in the meantime so the enter animation never drops its first frames or jumps.
  Katmanın açılış geçişi bitene kadar ağır alt içeriğin bağlanmasını erteler (azaltılmış harekette hemen bağlar);
  bu sürede aynı yükseklikte isteğe bağlı bir iskelet çizerek giriş animasyonunun ilk karelerini ve zıplamaları korur.
-->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { animasyonSonrasi } from "../ertele.svelte";
  import { hareketVar } from "../hareket";

  let {
    etkin = true,
    sure = "--sure-orta",
    enFazlaMs,
    minYukseklik,
    iskelet,
    children,
  }: {
    /** Set false to mount children immediately · false verildiğinde children ertelemeden hemen bağlanır */
    etkin?: boolean;
    /** CSS duration token of the enclosing transition · Kapsayan geçişin CSS süre değişkeni */
    sure?: string;
    /** Optional upper bound in ms · Milisaniye cinsinden isteğe bağlı üst sınır */
    enFazlaMs?: number;
    /** Optional fallback height when no custom skeleton snippet is provided · Özel iskelet verilmediğinde isteğe bağlı yer tutucu yüksekliği */
    minYukseklik?: string;
    /** Optional same-height skeleton shown while the transition runs · Geçiş sürerken gösterilen aynı yükseklikte isteğe bağlı iskelet */
    iskelet?: Snippet;
    children: Snippet;
  } = $props();

  let hazir = $state(untrack(() => !etkin || !hareketVar()));

  $effect(() => {
    if (!etkin || !hareketVar()) {
      hazir = true;
      return;
    }
    if (hazir) return;
    return animasyonSonrasi(
      () => {
        hazir = true;
      },
      { sure, enFazlaMs },
    );
  });
</script>

{#if hazir}
  {@render children()}
{:else if iskelet}
  {@render iskelet()}
{:else if minYukseklik}
  <div class="ertele-yer" style:min-height={minYukseklik} aria-hidden="true"></div>
{/if}

<style>
  .ertele-yer {
    width: 100%;
    pointer-events: none;
  }
</style>
