<!--
  Portrait of the scenery's raccoon, for the places where it speaks: setup, sign-up, the menu tour. `poz` changes what it does: it waves
  (selam), looks through its spyglass (arama), sits under the moon (uyku), or holds up a small gem with a lock, three dots or an exclamation mark.
  Manzaradaki rakunun portresi; konuştuğu yerler için: kurulum, hesap açma, menü turu. `poz` ne yaptığını değiştirir: el sallar (selam),
  dürbünle bakar (arama), ayın altında oturur (uyku) ya da üstünde kilit, üç nokta veya ünlem olan küçük bir taş gösterir.
-->
<script lang="ts">
  import type { MaskotPozu } from "./Maskot.svelte";
  import RakunCizimi from "./RakunCizimi.svelte";

  let { poz = "selam", boyut = 96 }: { poz?: MaskotPozu; boyut?: number } = $props();
  const kesim = `rakun-${Math.random().toString(36).slice(2, 8)}`;
</script>

<svg width={boyut} height={boyut} viewBox="30 40 64 64" aria-hidden="true">
  <!-- Cut only below, by the circle: ears and spyglass reach out of it. · Yalnızca altta, daireyle kesilir; kulaklar ve dürbün dışına taşar. -->
  <clipPath id={kesim}><path d="M20 30H104V74H89.500A28.500 28.500 0 0 1 32.500 74H20z" /></clipPath>
  <circle class="zemin" class:gece={poz === "uyku"} cx="61" cy="74" r="28.500" />
  {#if poz === "uyku"}<path class="ay" d="M80 49.500A8 8 0 1 0 86.500 61.500 9.500 9.500 0 0 1 80 49.500z" /><circle class="ay" cx="41" cy="58" r="1.100" /><circle class="ay" cx="67" cy="50" r=".9" />{/if}
  <g clip-path="url(#{kesim})"><RakunCizimi durbun={poz === "arama"} kol={poz === "selam"} /></g>
  {#if poz === "kilit" || poz === "hata" || poz === "yukleniyor"}
    <g transform="translate(80 90)">
      <path class="tas-kenar" d="M-8-10H8L14-1 8 8H1L-5 14V8H-8L-14-1z" /><path class="tas" d="M-8-10H8L14-1 8 8H1L-5 14V8H-8L-14-1z" /><path class="tas-isik" d="M-8-10H8L5.500-6.800H-5.500z" />
      {#if poz === "kilit"}<path class="dolu" d="M-4.500-1.500H4.500V5H-4.500z" /><path class="cizgi" d="M-2.700-1.500V-3A2.700 2.700 0 0 1 2.700-3V-1.500" />
      {:else if poz === "hata"}<path class="cizgi kalin" d="M0-4V.8M0 4.600V4.700" />
      {:else}<path class="cizgi kalin" d="M-5 .200V.300M0 .200V.300M5 .200V.300" />{/if}
    </g>
  {/if}
</svg>

<style>
  svg { flex: none; display: block; overflow: visible; }
  .zemin { fill: color-mix(in srgb, var(--vurgu) 20%, var(--ton)); }
  .zemin.gece { fill: var(--gok-gece); }
  .ay { fill: #F3ECD2; }
  .tas { fill: #E0314F; }
  .tas-kenar { fill: none; stroke: var(--yuzey-ust); stroke-width: 4; stroke-linejoin: round; }
  .tas-isik { fill: #FF9AA9; }
  .dolu { fill: #FFFFFF; stroke: #FFFFFF; stroke-width: 1; stroke-linejoin: round; }
  .cizgi { fill: none; stroke: #FFFFFF; stroke-width: 1.8; stroke-linecap: round; }
  .kalin { stroke-width: 3; }
</style>
