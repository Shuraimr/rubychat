<!--
  The themes at the top of Görünüm: a small rubychat wearing the installed theme (or one worth trying), a few others beside it, and the way to
  all of them. Nothing is installed from here; a theme opens on the Temalar page, where it is tried first. Loaded on its own, for it carries the
  store's themes with it.
  Görünüm'ün başındaki temalar: kurulu temayı (ya da denemeye değer birini) giymiş küçük bir rubychat, yanında birkaçı daha ve hepsine giden yol.
  Buradan bir şey kurulmaz; tema, önce denendiği Temalar sayfasında açılır. Mağazanın temalarını da getirdiği için ayrı yüklenir.
-->
<script lang="ts">
  import { hazirTemalar } from "../ayarDosyasi/magaza";
  import type { MagazaTemasi } from "../ayarDosyasi/sema";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { t } from "../i18n";
  import { tembelYukle } from "../tembel";
  import Ikon from "./Ikon.svelte";
  import TemaDemo from "./TemaDemo.svelte";
  import TemaKarti from "./TemaKarti.svelte";

  let { acikTema, ac }: { acikTema: boolean; ac: (tema: string | null) => void } = $props();

  const kurulu = $derived(ayarDosyasi.dosyaBelirler ? null : ayarDosyasi.kurulu);
  // Suggested: one with a scenery and something drifting in it, as light or dark as the app is now · Önerilen: manzarası ve içinde süzüleni olan, uygulamanın şu anki açıklığında biri
  const tema = $derived<MagazaTemasi>(kurulu ?? hazirTemalar.find((x) => x.acik === acikTema && x.tema.parcacik && x.tema.manzara) ?? hazirTemalar[0]);
  const otekiler = $derived.by(() => {
    const kalan = hazirTemalar.filter((x) => x.dosya !== tema.dosya);
    return [...kalan.filter((x) => x.acik === acikTema).slice(0, 4), ...kalan.filter((x) => x.acik !== acikTema).slice(0, 2)];
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (only a head start for the page it leads to) -->
<div class="vitrin" onpointerenter={() => void tembelYukle("temalar").catch(() => {})}>
  <button type="button" class="demo" aria-label={t("temalar.incele", { ad: tema.ad })} onclick={() => ac(kurulu ? null : tema.dosya)}><TemaDemo {tema} bos /></button>
  <div class="ad">
    <strong>{tema.ad}</strong>
    {#if kurulu}<span class="kullanimda"><Ikon ad="onay" boyut={18} />{t("temalar.kullaniliyor")}</span>{:else}<span>{t("temalar.satirAlt")}</span>{/if}
  </div>
  <div class="raf">{#each otekiler as x (x.dosya)}<TemaKarti tema={x} kurulu={false} sec={() => ac(x.dosya)} />{/each}</div>
  <button type="button" class="buton tonlu hepsi" onclick={() => ac(null)}><Ikon ad="palet" boyut={20} />{t("temalar.hepsi")}</button>
</div>

<style>
  .vitrin { display: grid; gap: .75rem; padding: .75rem; border-radius: var(--kose-3); background: var(--yuzey-1); }
  .demo { position: relative; display: grid; height: 13rem; min-width: 0; border-radius: var(--kose-4); }
  .demo:focus-visible { outline: none; }
  .demo:focus-visible::after { content: ""; position: absolute; inset: 0; border: 3px solid var(--vurgu); border-radius: inherit; }
  .ad { min-width: 0; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .125rem 1rem; padding-inline: .25rem; font-size: .875rem; color: var(--yazi-2); }
  .ad strong { font-family: var(--baslik-tipi); font-size: 1.125rem; font-weight: 600; line-height: 1.3; color: var(--yazi); overflow-wrap: anywhere; }
  .kullanimda { display: inline-flex; align-items: center; gap: .375rem; font-weight: 600; color: var(--cozum); }
  /* One row that runs on past the edge, so it is seen to go on · Kenardan taşan tek sıra; devamı olduğu görülür */
  .raf { min-width: 0; display: flex; gap: .625rem; overflow: auto hidden; scrollbar-width: none; margin-inline: -.75rem; padding: .1875rem .75rem; }
  .raf :global(.tema) { flex: 0 0 6.5rem; }
  @container (min-width: 620px) {
    .vitrin { grid: "demo ad" auto "demo raf" 1fr "demo hepsi" auto / minmax(0, 1.2fr) minmax(0, 1fr); gap: .75rem 1.25rem; padding: 1rem; }
    .demo { grid-area: demo; height: auto; min-height: 17.5rem; }
    .raf { display: grid; align-content: center; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .75rem; overflow: visible; margin: 0; padding: 0; }
  }
</style>
