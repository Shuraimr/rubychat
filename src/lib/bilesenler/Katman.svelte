<!--
  One layer of a theme's drawing: its path once, or the same small path set down at many places (`at`), as flowers on a branch.
  Bir temanın çiziminden tek katman: yolu bir kez ya da aynı küçük yol birçok yerde (`at`), daldaki çiçekler gibi.
-->
<script lang="ts">
  import type { Katman } from "../ayarDosyasi/sema";

  let { k, renk }: { k: Pick<Katman, "yol" | "yerler">; renk: string } = $props();
</script>

{#if k.yerler}
  <g fill={renk}>{#each k.yerler as [x, y, boy, aci], i (i)}<path d={k.yol} transform="translate({x} {y}) rotate({aci}) scale({boy})" />{/each}</g>
{:else}<path d={k.yol} fill={renk} />{/if}
