<!--
  The themes at the top of Görünüm: what the app wears now, a few others, and the way to all of them (ekranlar/Temalar.svelte). A poster opens the
  gallery on that theme's card. Loaded on its own, for it carries the store's themes with it.
  Görünüm'ün başındaki temalar: uygulamanın şu an giydiği, birkaçı daha ve hepsine giden yol (ekranlar/Temalar.svelte). Afiş, galeriyi o temanın
  kartında açar. Mağazanın temalarını da getirdiği için ayrı yüklenir.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { buguneGetir, hazirTemalar } from "../ayarDosyasi/magaza";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { temaGalerisi } from "../durum/temaGalerisi.svelte";
  import { t } from "../i18n";
  import { tembelYukle } from "../tembel";
  import Ikon from "./Ikon.svelte";
  import KartManzarasi from "./KartManzarasi.svelte";
  import TemaAfis from "./TemaAfis.svelte";

  ayarDosyasi.tazele(buguneGetir);
  const kurulu = $derived(ayarDosyasi.dosyaBelirler ? null : ayarDosyasi.kurulu);
  const ad = $derived(ayarDosyasi.dosyaBelirler ? (ayarDosyasi.tema?.ad ?? "rubychat") : (kurulu?.ad ?? "rubychat"));
  // After the page has come in: four drawings in the same frame made its entrance stumble · Sayfa geldikten sonra: aynı karede dört çizim girişini takıyordu
  let hazir = $state(false);
  onMount(() => {
    const z = setTimeout(() => (hazir = true), 260);
    return () => clearTimeout(z);
  });
  const otekiler = $derived(hazirTemalar.filter((x) => x.dosya !== kurulu?.dosya).slice(0, 4));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (only a head start for the page it leads to) -->
<div class="vitrin" onpointerenter={() => void tembelYukle("temalar").catch(() => {})}>
  <div class="simdi">
    <KartManzarasi sabit boy="100cqh" />
    <div class="kunye">
      <div class="ad"><strong>{ad}</strong><span>{t("temalar.vitrinAlt")}</span></div>
      <button type="button" class="buton birincil" onclick={() => temaGalerisi.ac()}><Ikon ad="palet" boyut={20} />{t("temalar.goz")}</button>
    </div>
  </div>
  <div class="otekiler">{#each hazir ? otekiler : [] as x (x.dosya)}<TemaAfis tema={x} sec={() => temaGalerisi.ac(x.dosya)} />{/each}</div>
</div>

<style>
  .vitrin { display: grid; gap: .75rem; padding: .75rem; border-radius: var(--kose-3); background: var(--yuzey-1); }
  .simdi { container-type: size; position: relative; isolation: isolate; height: 13rem; min-width: 0; display: flex; align-items: flex-end; overflow: hidden; border-radius: var(--kose-2); }
  .kunye { flex: 1; min-width: 0; margin: .625rem; padding: .625rem .625rem .625rem 1rem; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem 1rem; border-radius: var(--kose-2); background: color-mix(in srgb, var(--yuzey-ust) 88%, transparent); -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none); }
  .ad { min-width: 0; display: grid; font-size: .8125rem; color: var(--yazi-2); }
  .ad strong { font-family: var(--baslik-tipi); font-size: 1.125rem; font-weight: 600; line-height: 1.3; color: var(--yazi); overflow-wrap: anywhere; }
  .kunye .buton { flex: 0 0 auto; width: auto; padding-inline: 1rem; }
  .otekiler { min-height: 22rem; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .75rem; }
  
  @container (min-width: 620px) {
    .simdi { height: 14rem; }
    .otekiler { min-height: 10.5rem; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
</style>
