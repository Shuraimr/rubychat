<!--
  The chat wallpaper: an own photo (this device only), blurred and dimmed as asked. Solid colours come from --sohbet-zemin, so this renders nothing then.
  Sohbet duvar kâğıdı: kendi fotoğrafın (yalnızca bu cihazda), istenen bulanıklık ve karartmayla. Düz renkler --sohbet-zemin'den gelir; o zaman bir şey çizmez.
-->
<script lang="ts">
  import type { OdaGorunumu } from "../durum/sohbetGorunum.svelte";
  import { zeminUrl } from "../durum/zeminResmi";

  let {
    g,
    resimAnahtari,
    fotolu = $bindable(false),
  }: {
    g: OdaGorunumu;
    /** IndexedDB key: "genel" or a room id · IndexedDB anahtarı: "genel" ya da oda kimliği */
    resimAnahtari: string;
    /** A photo is really on screen, not only asked for · Fotoğraf yalnızca istenmiş değil, gerçekten ekranda */
    fotolu?: boolean;
  } = $props();

  let url = $state<string | null>(null);
  const { resim, surum, bulanik } = $derived(g);
  $effect(() => {
    const anahtar = resimAnahtari;
    const b = bulanik;
    void surum;
    if (!resim) {
      url = null;
      return;
    }
    let iptal = false;
    // A room can have its own photo; if it has none the global one is used. · Odanın kendi fotoğrafı olabilir; yoksa genel olan kullanılır.
    void (async () => {
      const u = (await zeminUrl(anahtar, b)) ?? (await zeminUrl("genel", b));
      if (!iptal) url = u;
    })();
    return () => (iptal = true);
  });
  $effect(() => {
    fotolu = !!url;
  });
</script>

{#if url}
  <div class="foto" aria-hidden="true"><img src={url} alt="" draggable="false" /><span style:opacity={g.karart / 100}></span></div>
{/if}

<style>
  .foto { position: absolute; inset: 0; overflow: hidden; pointer-events: none; z-index: 0; contain: strict; background: var(--zemin); }
  img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  /* Black in both themes: the page's own light colour turned the photo into fog · İki temada da siyah: sayfanın açık rengi fotoğrafı sise çeviriyordu */
  span { position: absolute; inset: 0; background: black; }
</style>
