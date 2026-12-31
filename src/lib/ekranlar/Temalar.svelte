<!--
  Themes: every one of them on one page, as posters in a grid, like the rooms in Explore. rubychat's own look comes first and is the only one with
  accents to choose from; adjusted over time, one button brings back how it came. Dark, light or system above them turns the app and every poster at once: a theme is both. A poster opens the theme's card
  (TemaAyrinti), where it is looked at and used.
  Temalar: hepsi tek sayfada, Keşfet'teki odalar gibi, ızgarada afişler. En başta rubychat'in kendi görünümü durur; seçilecek vurgusu olan tek odur; zamanla
  değiştirildiyse tek düğme geldiği hâle döndürür.
  Üstlerindeki koyu, açık ya da sistem uygulamayı ve bütün afişleri birlikte çevirir: bir tema ikisi birdendir. Afiş, temanın bakıldığı ve
  kullanıldığı kartı açar (TemaAyrinti).
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { buguneGetir, hazirTemalar, yeniTemalar } from "../ayarDosyasi/magaza";
  import { EN_COK_TEMA, eldenTema, type DosyaHatasi, type MagazaTemasi } from "../ayarDosyasi/sema";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import KartManzarasi from "../bilesenler/KartManzarasi.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import TemaAfis from "../bilesenler/TemaAfis.svelte";
  import TemaAyrinti from "../bilesenler/TemaAyrinti.svelte";
  import VurguSecici from "../bilesenler/VurguSecici.svelte";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { ayarlar, type Tema } from "../durum/ayarlar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { temaGalerisi } from "../durum/temaGalerisi.svelte";
  import { kayCik, kayGir, menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";

  ayarDosyasi.tazele(buguneGetir);
  let yeniler = $state.raw<MagazaTemasi[]>([]);
  const kurulu = $derived(ayarDosyasi.dosyaBelirler ? null : ayarDosyasi.kurulu);
  const kimlik = (x: MagazaTemasi) => (x.elden ? "elden:" : "") + x.dosya;
  // An installed theme that has left the store stays on the page · Mağazadan kalkmış kurulu tema sayfada kalır
  const temalar = $derived.by(() => {
    const hepsi = [...temaGalerisi.eldekiler, ...hazirTemalar, ...yeniler];
    return kurulu && !hepsi.some((x) => kimlik(x) === kimlik(kurulu)) ? [kurulu, ...hepsi] : hepsi;
  });
  const kurulumu = (x: MagazaTemasi) => x.metin === kurulu?.metin && x.elden === kurulu.elden;
  const haller = $derived<{ id: Tema; ad: string }[]>([
    { id: "sistem", ad: t("gorunum.sistem") },
    { id: "koyu", ad: t("gorunum.koyu") },
    { id: "acik", ad: t("gorunum.acik") },
  ]);

  let kenar = $state(false);
  /** The posters come a few at a time: all at once they held the page up for a fifth of a second just as it was opening
   *  Afişler azar azar gelir: hepsi birden, sayfa tam açılırken onu saniyenin beşte biri kadar durduruyordu */
  let adet = $state(4);
  const secilen = $derived(temaGalerisi.ilk ? temalar.find((x) => kimlik(x) === temaGalerisi.ilk) : undefined);
  const birak = () => void (temaGalerisi.ilk = null);
  // The card is a step of its own: back closes it before the page · Kart kendi başına bir adımdır: geri, sayfadan önce onu kapatır
  $effect(() => {
    if (!secilen) return;
    const once = document.activeElement as HTMLElement | null;
    const k = gezinme.katmanAc(birak);
    return () => {
      gezinme.katmanBirak(k);
      if (once?.isConnected) once.focus({ preventScroll: true });
    };
  });
  const odakla = (el: HTMLElement) => el.focus({ preventScroll: true });
  const gir = (el: Element) => (gezinme.genis ? menuGir(el) : kayGir(el));
  const cik = (el: Element) => (gezinme.genis ? menuCik(el) : kayCik(el));

  function ilkHaline() {
    const once = ayarlar.ilkHaline();
    bildirim.goster(t("temalar.ilkHaliOldu"), 6000, { eylem: { etiket: t("oda.geriAl"), calistir: () => ayarlar.gorunusYaz(once) } });
  }

  /** Shown on its card first like any other; only the button keeps it · Önce ötekiler gibi kartında gösterilir; yalnızca düğme saklar */
  async function iceriAktar(e: Event & { currentTarget: HTMLInputElement }) {
    const girdi = e.currentTarget;
    const dosya = girdi.files?.[0];
    if (!dosya) return;
    const hatalar: DosyaHatasi[] = [];
    const metin = dosya.size <= EN_COK_TEMA ? await dosya.text().catch(() => "") : "";
    girdi.value = ""; // the same file again after an edit · düzeltmeden sonra yine aynı dosya
    const x = metin ? eldenTema(dosya.name, metin, hatalar) : null;
    if (!x) return bildirim.goster(t("temalar.degil"), 4000, { tur: "hata" });
    temaGalerisi.eldekiler = [x, ...temaGalerisi.eldekiler.filter((y) => y.dosya !== x.dosya)];
    temaGalerisi.ilk = kimlik(x);
    if (hatalar.length) bildirim.goster(t("temalar.atlandi", { n: hatalar.length }), 5000);
  }

  onMount(() => {
    const z = setInterval(() => (adet += 3) >= temalar.length && !!yeniler && clearInterval(z), 60);
    if (kurulu?.elden && !temaGalerisi.eldekiler.some((x) => x.dosya === kurulu.dosya)) temaGalerisi.eldekiler = [kurulu, ...temaGalerisi.eldekiler];
    void yeniTemalar().then((y) => ((yeniler = y), (adet = Math.max(adet, 99))));
    return () => clearInterval(z);
  });
</script>

<div class="temalar">
  <div class="sayfa" inert={!!secilen}>
    <Baslik baslik={t("temalar.baslik")} geri={() => temaGalerisi.kapat()} {kenar}>
      <!-- No `accept`: Android knows no type for .toml and would grey the file out · `accept` yok: Android .toml için tür bilmez, dosyayı seçilemez gösterirdi -->
      {#snippet eylemler()}<label class="buton metin kucuk aktar"><Ikon ad="dosya" boyut={18} />{t("temalar.iceriAktar")}<input type="file" onchange={iceriAktar} /></label>{/snippet}
    </Baslik>
    <div class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
      <section class="kendi" class:kurulu={!kurulu && !ayarDosyasi.dosyaBelirler}>
        <div class="sahne"><KartManzarasi sabit rakun manzara={null} boy="100cqh" /></div>
        <div class="kendi-alt">
          <div class="ad"><strong>rubychat</strong><span>{t(kurulu ? "temalar.kendiAlt" : "temalar.kullaniliyor")}</span></div>
          <VurguSecici />
          {#if kurulu}<button type="button" class="buton tonlu" onclick={() => ayarDosyasi.kur(null)}>{t("temalar.kullan")}</button>
          {:else if !ayarDosyasi.dosyaBelirler && !ayarlar.ilkHalinde}<button type="button" class="buton tonlu" onclick={ilkHaline}>{t("temalar.ilkHali")}</button>{/if}
        </div>
      </section>
      <div class="hal"><Secici secenekler={haller} deger={ayarlar.tema} sec={(id) => ayarlar.gorunumYaz("tema", id)} etiket={t("gorunum.tema")} /></div>
      <div class="izgara">
        {#each temalar.slice(0, adet) as x (kimlik(x))}<TemaAfis tema={x} kim kurulu={kurulumu(x)} sec={() => (temaGalerisi.ilk = kimlik(x))} />{/each}
      </div>
    </div>
  </div>
  {#if secilen}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="perde" onclick={birak} in:perdeGir out:perdeCik></div>
    <div class="kart" role="dialog" aria-modal="true" aria-label={secilen.ad} tabindex="-1" use:odakla in:gir out:cik use:geriKaydir={{ etkin: () => !gezinme.genis, geri: birak }}>{#key kimlik(secilen)}<TemaAyrinti tema={secilen} kapat={birak} />{/key}</div>
  {/if}
</div>

<style>
  .temalar { container-type: inline-size; position: relative; flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; overflow: hidden; }
  .sayfa { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .icerik { --yan: max(1rem, (100% - 78rem) / 2); flex: 1; min-height: 0; overflow: hidden auto; touch-action: pan-y; overscroll-behavior: contain; padding: .25rem calc(var(--yan) + var(--pay-sag, 0px)) calc(1.5rem + env(safe-area-inset-bottom)) calc(var(--yan) + var(--pay-sol, 0px)); display: grid; align-content: start; gap: 1rem; }
  .aktar { position: relative; gap: .5rem; cursor: pointer; }
  .aktar input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }
  .aktar:has(:focus-visible) { outline: 2px solid var(--vurgu); outline-offset: -2px; }
  .kendi { position: relative; display: grid; border-radius: var(--kose-3); background: var(--yuzey-1); }
  .kendi::after { content: ""; position: absolute; inset: 0; border-radius: inherit; box-shadow: inset 0 0 0 1px var(--kenar-ince); pointer-events: none; }
  .kendi.kurulu::after { inset: -1px; box-shadow: inset 0 0 0 3px var(--vurgu); }
  .sahne { container-type: size; position: relative; isolation: isolate; height: 9rem; overflow: hidden; border-radius: var(--kose-3) var(--kose-3) 0 0; }
  .kendi-alt { padding: .875rem 1rem 1rem; display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.5rem; }
  .kendi-alt > :global(.kap) { flex: 0 1 19.5rem; }
  .kendi-alt .buton { flex: 0 0 auto; width: auto; padding-inline: 1.5rem; }
  .ad { flex: 1 1 10rem; min-width: 0; display: grid; font-size: .8125rem; line-height: 1.4; color: var(--yazi-2); }
  .ad strong { font-family: var(--baslik-tipi); font-size: 1.25rem; font-weight: 600; line-height: 1.3; color: var(--yazi); }
  .hal { justify-self: center; width: min(26rem, 100%); }
  .izgara { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(9.5rem, 100%), 1fr)); gap: .875rem; }
  .perde { display: none; }
  .kart { container-type: inline-size; position: absolute; z-index: 2; inset: 0; display: flex; flex-direction: column; overflow: hidden; outline: none; background: var(--zemin); }

  @container (min-width: 620px) {
    .icerik { --yan: max(1.75rem, (100% - 78rem) / 2); gap: 1.25rem; }
    .sahne { height: 11rem; }
    .izgara { grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1.25rem; }
    .perde { display: block; position: absolute; z-index: 1; inset: 0; background: rgb(0 0 0 / var(--perde-koyu, .28)); -webkit-backdrop-filter: var(--perde-bulanik, none); backdrop-filter: var(--perde-bulanik, none); }
    .kart {
      inset: 0; margin: auto; width: min(62rem, calc(100% - 3rem)); height: min(40rem, calc(100% - 3rem)); transform-origin: center;
      background: var(--yuzey-1); border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent); border-radius: var(--kose-4); box-shadow: var(--kat-2);
    }
  }
</style>
