<!--
  A theme as a poster: its own scenery, a small window in its colours before it, and its name in its own lettering on its own ground, so one is told
  from another at a glance. It shows the half that goes with the app's dark or light. Used in the gallery and at the top of Görünüm.
  Afiş olarak tema: kendi manzarası, önünde kendi renklerinde küçük bir pencere ve kendi zemininde, kendi yazısıyla adı; bir bakışta ötekinden
  ayrılır. Uygulamanın koyusuna ya da açığına uyan hâlini gösterir. Galeride ve Görünüm'ün başında kullanılır.
-->
<script lang="ts">
  import { temaHali, type MagazaTemasi } from "../ayarDosyasi/sema";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { temaStili } from "../durum/ayarlar.svelte";
  import { dil, t } from "../i18n";
  import Ikon from "./Ikon.svelte";
  import KartManzarasi from "./KartManzarasi.svelte";

  let { tema: x, kurulu = false, kim = false, sec }: {
    tema: MagazaTemasi;
    kurulu?: boolean;
    /** What it promises, under the name · Vaadi, adın altında */
    kim?: boolean;
    sec: () => void;
  } = $props();
  const tema = $derived(temaHali(x, ayarDosyasi.acikRenk));
  const duz = $derived(tema.gorunum.mesajBicimi === "duz");
  const ayrik = $derived(tema.gorunum.panelBirlesim === "ayrik");
  const resim = $derived({ daire: 4.2, yumusak: 2.4, kare: 0.8 }[tema.tema.tarz.avatar ?? "yumusak"]);
  const kose = $derived({ koseli: 1.5, yumusak: 4, yuvarlak: 6.5 }[tema.gorunum.kose ?? "yumusak"]);
</script>

<button type="button" class="afis" class:kurulu aria-label="{tema.ad}{kurulu ? `, ${t('temalar.kullaniliyor')}` : ''}" onclick={sec}>
  <span class="tema-demo" class:acik={tema.acik} data-kose={tema.gorunum.kose} data-font={tema.gorunum.yaziTipi} style={temaStili(tema)}>
    <span class="gorus">
      <KartManzarasi sabit manzara={tema.tema.manzara} boy="100cqh" />
      <!-- rail, list, title, bubbles, field; the same window for every theme · çubuk, liste, başlık, balonlar, alan; her temada aynı pencere -->
      <svg viewBox="0 0 140 86" aria-hidden="true">
        <path fill={ayrik ? "color-mix(in srgb, var(--vurgu) 22%, var(--zemin))" : "var(--sohbet-tema, var(--zemin))"} d="M0 0H140V86H0z" />
        <rect x={ayrik ? 2 : 0} y={ayrik ? 2 : 0} width={ayrik ? 10 : 12} height="90" rx={ayrik ? 3 : 0} fill="var(--cubuk, var(--yuzey-1))" />
        <rect x={ayrik ? 14 : 12} y={ayrik ? 2 : 0} width={ayrik ? 42 : 45} height="90" rx={ayrik ? 3 : 0} fill="var(--liste-zemin, var(--zemin))" />
        {#if ayrik}<rect x="58" y="2" width="80" height="90" rx="3" fill="var(--sohbet-tema, var(--zemin))" />{/if}
        <path fill="var(--baslik-zemin, var(--zemin))" d={ayrik ? "M58 13V5a3 3 0 0 1 3-3H135a3 3 0 0 1 3 3V13z" : "M57 0H140V13H57z"} />
        <rect x={ayrik ? 15 : 14} y="21" width={ayrik ? 40 : 41} height="16" rx={kose} fill="var(--secili, var(--yuzey-3))" />
        {#each [8, 29, 47, 63, 79] as y, i (y)}
          <rect x="17" y={y - 4.2} width="8.4" height="8.4" rx={resim} fill="var(--kisi-{[1, 5, 2, 3, 6][i]}-isim)" />
          <path stroke={i === 1 ? "var(--secili-yazi, var(--yazi))" : "var(--yazi)"} stroke-width="2.6" stroke-linecap="round" opacity=".8" d="M30 {y}H{[49, 46, 51, 44, 48][i]}" />
        {/each}
        <path stroke="var(--baslik-zemin-yazi, var(--yazi))" stroke-width="2.6" stroke-linecap="round" d="M64 7.500H92" />
        {#if duz}
          {#each [[22, 5, 26, 58], [41, 2, 20, 46], [60, 3, 30, 52]] as [y, k, ad, soz] (y)}
            <rect x="63" y={y - 4} width="8.4" height="8.4" rx={resim} fill="var(--kisi-{k}-isim)" />
            <path stroke="var(--kisi-{k}-isim)" stroke-width="2.4" stroke-linecap="round" d="M76 {y - 2.5}h{ad - 12}" /><path stroke="var(--yazi)" stroke-width="2.4" stroke-linecap="round" opacity=".7" d="M76 {y + 3.5}h{soz}" />
          {/each}
        {:else}
          <rect x="63" y="20" width="44" height="13" rx={kose} fill="var(--gelen-dolgu)" /><rect x="84" y="37" width="50" height="13" rx={kose} fill="var(--giden-dolgu)" /><rect x="63" y="54" width="54" height="13" rx={kose} fill="var(--gelen-dolgu)" />
          <path stroke="var(--yazi)" stroke-width="2.4" stroke-linecap="round" opacity=".7" d="M69 26.500H97M69 60.500H104" /><path stroke="var(--giden-yazi, var(--yazi))" stroke-width="2.4" stroke-linecap="round" opacity=".8" d="M91 43.500H122" />
        {/if}
        <rect x="63" y="72" width="60" height="9" rx={Math.min(kose, 4.5)} fill="var(--yuzey-ust)" /><circle cx="131" cy="76.500" r="4.500" fill="var(--vurgu)" />
      </svg>
    </span>
    <span class="kunye"><span class="metin"><b>{tema.ad}</b>{#if kim}<small>{tema.soz?.[dil] ?? (tema.elden ? `${tema.dosya}.toml` : tema.kim)}</small>{/if}</span>{#if kurulu}<span class="isaret"><Ikon ad="onay" boyut={16} /></span>{/if}</span>
  </span>
</button>

<style>
  .afis { position: relative; min-width: 0; display: grid; border-radius: var(--kose-3); text-align: start; contain: layout style; transition: transform var(--sure-orta) var(--egri-ac); }
  .tema-demo { min-width: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; overflow: hidden; border-radius: inherit; background: var(--liste-zemin, var(--zemin)); color: var(--yazi); font-family: var(--yazi-tipi); }
  /* Drawn over the picture: an outline of its own would be cut by the rounded corner · Resmin üstüne çizilir: kendi çerçevesini yuvarlak köşe keserdi */
  .afis::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--kenar-ince); pointer-events: none; }
  .kurulu::after { inset: -4px; border-radius: calc(var(--kose-3) + 4px); box-shadow: inset 0 0 0 3px var(--vurgu); }
  .afis:focus-visible { outline: none; }
  .afis:focus-visible::after { inset: -4px; border-radius: calc(var(--kose-3) + 4px); box-shadow: inset 0 0 0 3px var(--yazi); }
  @media (hover: hover) { .afis:not(.kurulu, :focus-visible):hover::after { box-shadow: inset 0 0 0 2px var(--kenar); } .afis:hover { transform: translate3d(0, -2px, 0); } }
  .gorus { container-type: size; position: relative; isolation: isolate; min-height: 0; aspect-ratio: 16 / 10; display: block; overflow: hidden; }
  svg { position: absolute; left: 50%; bottom: 0; width: 68%; translate: -50% 0; border-radius: calc(8px * var(--kose-oran)) calc(8px * var(--kose-oran)) 0 0; box-shadow: 0 0 0 1px rgb(0 0 0 / .14), 0 4px 14px rgb(0 0 0 / .22); }
  .kunye { min-width: 0; padding: .625rem .875rem; display: flex; align-items: center; gap: .5rem; }
  .metin { flex: 1; min-width: 0; display: grid; }
  .metin > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  b { font-size: .9375rem; font-weight: 600; line-height: 1.3; }
  small { font-size: .75rem; line-height: 1.35; color: var(--yazi-2); }
  .isaret { flex: none; display: inline-flex; padding: .1875rem; border-radius: 50%; background: var(--vurgu); color: var(--vurgu-ustu); }
</style>
