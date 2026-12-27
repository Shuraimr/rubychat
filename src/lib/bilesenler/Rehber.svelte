<!--
  The raccoon says one thing at a time: mascot on the left, its words in a speech bubble. The words are the heading of the step, so a
  screen reader hears them whenever they change.
  Rakun her seferinde tek şey söyler: solda maskot, sözleri konuşma balonunda. Sözler adımın başlığıdır; değiştikçe ekran okuyucu duyar.
-->
<script lang="ts">
  import type { MaskotPozu } from "./Maskot.svelte";
  import RakunYuzu from "./RakunYuzu.svelte";

  let { poz = "selam", soz, boyut = 96 }: { poz?: MaskotPozu; soz: string; boyut?: number } = $props();
</script>

<div class="rehber">
  <RakunYuzu {poz} {boyut} />
  <p class="balon" role="status">{soz}</p>
</div>

<style>
  .rehber { display: flex; align-items: center; gap: 14px; min-width: 0; }
  .balon {
    position: relative; flex: 1; min-width: 0; padding: 14px 16px; border-radius: var(--kose-4);
    background: var(--yuzey-2); color: var(--yazi); font-size: 1rem; line-height: 1.45; font-weight: 500; text-wrap: pretty;
  }
  .balon::before {
    content: ""; position: absolute; left: -7px; top: 50%; width: 14px; height: 14px; border-radius: 3px;
    background: inherit; transform: translateY(-50%) rotate(45deg);
  }
</style>
