<!--
  The seated raccoon of the scenery (maskot/tepede.svg) with one arm raised: waving, or holding a spyglass to its eye. A piece of a drawing,
  in that file's own units; the scene or portrait around it says how large it is.
  Manzaradaki oturan rakun (maskot/tepede.svg), bir kolu havada: el sallar ya da gözüne dürbün tutar. Bir çizimin parçasıdır, birimleri o
  dosyanınkidir; ne kadar büyük olacağını çevresindeki sahne ya da portre söyler.
-->
<svelte:options namespace="svg" />

<script lang="ts">
  let { durbun = false, kol = true }: { durbun?: boolean; kol?: boolean } = $props();
</script>

<image href="{import.meta.env.BASE_URL}maskot/tepede.svg" x="1" y="46" width="88" height="72" />
{#if durbun}
  <g transform="translate(61.500 66.500) rotate(-25)">
    <path class="durbun" d="M0-2.600H6V2.600H0z" /><path class="durbun-govde" d="M5-2.100H19V2.100H5z" /><path class="durbun-govde" d="M17-3H31V3H17z" /><path class="durbun" d="M29.500-3.900H33.500V3.900H29.500z" /><path class="durbun-isik" d="M7-1H17M19-1.700H29" />
  </g>
{/if}
{#if kol || durbun}
  <path class="kol" d="M60.500 86C59.500 82.500 63 80.200 67 81 71.500 81.800 75.500 80.500 77 77 78.300 74 78.300 70 77.300 65.500L83.500 64C85.200 69 85.800 74.500 84 79.500 81.500 86.500 74 90 67.500 89.800 64 89.700 61.200 88.500 60.500 86z" />
  <path class="kol-hat" d="M67 81C71.500 81.800 75.500 80.500 77 77 78.300 74 78.300 70 77.300 65.500M83.500 64C85.200 69 85.800 74.500 84 79.500 81.500 86.500 74 90 67.500 89.800 64 89.700 61.200 88.500 60.500 86" />
  <path class="pati" d="M76 61.500C75 57.500 77.500 54.500 81 54.300 84.500 54.200 87 57 86.500 60.500 86 64 83.800 66.500 81 66.700 78.500 66.800 76.700 64.500 76 61.500z" />
  <path class="pati-cizgi" d="M79.500 55.500 80.600 58.800M83 55.300 83.600 58.500" />
{/if}

<style>
  path { --hat: #161A30; stroke-linejoin: round; }
  .durbun { fill: #E3A94E; stroke: var(--hat); stroke-width: 1; }
  .durbun-govde { fill: #8A5B45; stroke: var(--hat); stroke-width: 1; }
  .durbun-isik { fill: none; stroke: #C08A6C; stroke-width: .9; stroke-linecap: round; }
  .kol { fill: #A3A9C0; }
  .kol-hat { fill: none; stroke: var(--hat); stroke-width: 1.100; stroke-linecap: round; }
  .pati { fill: #51556F; stroke: var(--hat); stroke-width: 1.100; }
  .pati-cizgi { fill: none; stroke: var(--hat); stroke-width: 1; stroke-linecap: round; }
</style>
