<!--
  What the panels of the window are glass IN FRONT OF: the chat's own photo if there is one, else the scenery (the theme's, or the release's).
  It is drawn already blurred, once, and nothing on it moves; the rail, the list and the People panel only have to be thin. A real
  backdrop blur is left to the few bars that messages pass behind (styles/buzlu.css).
  Pencerenin panellerinin ÖNÜNDE durduğu şey: varsa sohbetin kendi fotoğrafı, yoksa manzara (temanınki ya da sürümünki). Baştan bulanık
  çizilir, bir kez; üstünde hiçbir şey kımıldamaz, çubuğun, listenin ve Kişiler panelinin yalnızca ince olması yeter. Gerçek arka plan
  bulanıklığı, arkasından mesaj geçen birkaç çubuğa kalır (styles/buzlu.css).
-->
<script lang="ts">
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { sohbetGorunumu } from "../durum/sohbetGorunum.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import KartManzarasi from "./KartManzarasi.svelte";
  import SohbetZemini from "./SohbetZemini.svelte";

  let fotolu = $state(false);
  const g = $derived(sohbetGorunumu.al(gezinme.acikOdaId));
</script>

{#if ayarlar.buzlu}
  <div class="zemin" aria-hidden="true">
    <div class="resim">
      {#if !fotolu && tercihler.d.surumManzarasi}<KartManzarasi sabit boy="100vh" />{/if}
      <SohbetZemini {g} resimAnahtari={gezinme.acikOdaId ?? "genel"} bind:fotolu />
    </div>
  </div>
{/if}

<style>
  .zemin { position: absolute; z-index: -1; inset: 0; overflow: hidden; pointer-events: none; contain: strict; background: color-mix(in srgb, var(--vurgu) 22%, var(--zemin)); }
  /* A veil of the theme's own ground: a low sun behind a list must not outshine its words · Temanın kendi zemininden bir tül: listenin arkasındaki güneş yazıları bastırmamalı */
  .zemin::after { content: ""; position: absolute; inset: 0; background: var(--zemin); opacity: .28; }
  /* Drawn past the edges, or the blur would pull the ground in from outside · Kenarların dışına taşar, yoksa bulanıklık dışarıdaki zemini içeri çekerdi */
  .resim { position: absolute; inset: -64px; isolation: isolate; filter: blur(28px) saturate(1.3); }
</style>
