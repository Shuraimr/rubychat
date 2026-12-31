<!--
  A theme's card in the gallery: rubychat wearing it on one side; on the other what it changes and what it costs the screen, always both, and the
  button. The preview wears every switch at once. Nothing is saved before the button. Wide: a card over the dimmed gallery, like a room in Explore.
  Phone: a page of its own.
  Galerideki temanın kartı: bir yanda onu giymiş rubychat; öteki yanda neleri değiştirdiği ve ekranı ne kadar yorduğu, hep ikisi birden, ve düğme.
  Önizleme her anahtarı anında giyer. Düğmeye basılmadan hiçbir şey saklanmaz. Geniş ekranda, Keşfet'teki oda gibi, kararan galerinin üstünde bir
  kart; telefonda kendi sayfası.
-->
<script lang="ts">
  import { temaHali, temaKirp, type MagazaTemasi } from "../ayarDosyasi/sema";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { dil, t } from "../i18n";
  import Ikon from "./Ikon.svelte";
  import Secici from "./Secici.svelte";
  import TemaDemo from "./TemaDemo.svelte";
  import TemaSecimi from "./TemaSecimi.svelte";

  let { tema: x, kapat }: { tema: MagazaTemasi; kapat: () => void } = $props();

  const kullanimda = $derived(!ayarDosyasi.dosyaBelirler && ayarDosyasi.kurulu?.metin === x.metin && ayarDosyasi.kurulu.elden === x.elden);
  // Blur may have been switched in Görünüm since; the list shows what holds now · Bulanıklık sonradan Görünüm'den değişmiş olabilir; liste şu an geçerli olanı gösterir
  const kurulan = () => (kullanimda ? ayarDosyasi.birakilan.filter((p) => p !== "bulanik" || !ayarlar.bulanik) : []);
  // svelte-ignore state_referenced_locally (the starting value only)
  let birakilan = $state.raw<string[]>(kurulan());
  const degisti = $derived.by(() => {
    const k = kurulan();
    return k.length !== birakilan.length || birakilan.some((p) => !k.includes(p));
  });

  let kip = $state<"sohbet" | "bos">("sohbet");
  /** The preview's own dark or light; the app keeps its · Önizlemenin kendi koyusu ya da açığı; uygulamanınki değişmez */
  let hal = $state<"koyu" | "acik">(ayarDosyasi.acikRenk ? "acik" : "koyu");
  const tema = $derived(temaHali(x, hal === "acik"));
  const giyilen = $derived.by<MagazaTemasi>(() => {
    if (!birakilan.length) return tema;
    const kirpik = temaKirp(tema.tema, birakilan);
    const benim = Object.fromEntries(birakilan.filter((p) => Object.hasOwn(tema.gorunum, p)).map((p) => [p, p === "bulanik" ? false : ayarlar.kendisi(p as "kose")]));
    return { ...tema, gorunum: { ...tema.gorunum, ...benim }, tema: birakilan.includes("manzara") ? { ...kirpik, manzara: null } : kirpik };
  });
  /** The preview turns to where the change shows · Önizleme, değişikliğin göründüğü yere döner */
  function degis(p: string[], alinsin: boolean) {
    birakilan = alinsin ? birakilan.filter((y) => !p.includes(y)) : [...new Set([...birakilan, ...p])];
    kip = p.includes("manzara") ? "bos" : "sohbet";
  }
  function kullan() {
    ayarDosyasi.kur(x, birakilan);
    kapat();
  }
</script>

<div class="ayrinti">
  <header>
    <button type="button" class="simge-dugme geri" onclick={kapat} aria-label={t("oda.geri")}><Ikon ad="geri" /></button>
    <div class="ad"><h2>{x.ad}</h2>{#if x.soz}<p class="soz">{x.soz[dil]}</p>{/if}<p>{x.elden ? `${x.dosya}.toml` : `${x.kim} · ${x.lisans}`}{#if kullanimda}<span class="kullanimda"><Ikon ad="onay" boyut={16} />{t("temalar.kullaniliyor")}</span>{/if}</p></div>
    <button type="button" class="simge-dugme kapa" onclick={kapat} aria-label={t("eylem.kapat")}><Ikon ad="kapat" /></button>
  </header>
  <div class="onizleme">
    <div class="demo"><TemaDemo tema={giyilen} bos={kip === "bos"} /></div>
    <div class="kipler">
      <Secici secenekler={[{ id: "sohbet", ad: t("temalar.sohbet") }, { id: "bos", ad: t("temalar.bosSayfa") }]} deger={kip} sec={(id) => (kip = id)} etiket={t("temalar.goster")} />
      {#if x.es}<Secici secenekler={[{ id: "koyu", ad: t("gorunum.koyu") }, { id: "acik", ad: t("gorunum.acik") }]} deger={hal} sec={(id) => (hal = id)} etiket={t("gorunum.tema")} />{/if}
    </div>
  </div>
  <div class="secim">
    {#if x.elden}<p class="risk"><Ikon ad="uyari" boyut={18} />{t("temalar.risk")}</p>{/if}
    {#if !x.es}<p class="risk"><Ikon ad="bilgi" boyut={18} />{t(x.acik ? "temalar.yalnizAcik" : "temalar.yalnizKoyu")}</p>{/if}
    <TemaSecimi {tema} {birakilan} {degis} />
  </div>
  <footer>
    {#if ayarDosyasi.dosyaBelirler}
      <p>{t("temalar.dosyada")}</p><button type="button" class="buton tonlu" onclick={() => void ayarDosyasi.goster()}>{t("ayarDosyasi.goster")}</button>
    {:else if kullanimda}
      <button type="button" class="buton tonlu" onclick={() => { ayarDosyasi.kur(null); kapat(); }}>{t("temalar.kaldir")}</button>
      <button type="button" class="buton birincil" disabled={!degisti} onclick={kullan}>{t("temalar.kaydet")}</button>
    {:else}
      <button type="button" class="buton birincil" onclick={kullan}>{t("temalar.kullan")}</button>
    {/if}
  </footer>
</div>

<style>
  /* Phone first, the wide card below · Önce telefon, geniş kart aşağıda */
  .ayrinti { flex: 1; min-height: 0; display: grid; grid: "bas" auto "oniz" auto "sec" minmax(0, 1fr) "ayak" auto / minmax(0, 1fr); }
  header { grid-area: bas; min-height: 4.25rem; padding: calc(.75rem + env(safe-area-inset-top)) calc(.75rem + var(--pay-sag, 0px)) .75rem calc(.5rem + var(--pay-sol, 0px)); display: flex; align-items: center; gap: .25rem; }
  .ad { flex: 1; min-width: 0; }
  h2 { font-family: var(--baslik-tipi); font-size: 1.25rem; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ad p { display: flex; flex-wrap: wrap; gap: 0 .75rem; font-size: .8125rem; line-height: 1.4; color: var(--yazi-2); }
  .ad .soz { font-size: .9375rem; color: var(--yazi); }
  .kullanimda { display: inline-flex; align-items: center; gap: .25rem; font-weight: 600; color: var(--cozum); }
  .kapa { display: none; }
  .onizleme { grid-area: oniz; min-width: 0; padding: 0 1rem .75rem; display: grid; gap: .75rem; }
  .demo { display: grid; height: clamp(9rem, 30vh, 17rem); }
  .kipler { display: grid; grid-auto-columns: minmax(0, 1fr); grid-auto-flow: column; gap: .5rem; }
  .secim { grid-area: sec; min-height: 0; overflow: hidden auto; touch-action: pan-y; overscroll-behavior: contain; padding: .875rem 1rem 1rem; border-top: 1px solid var(--kenar-ince); }
  .risk { margin-bottom: .75rem; display: flex; align-items: center; gap: .5rem; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .risk :global(svg) { flex: none; color: var(--bekliyor); }
  footer { grid-area: ayak; padding: .75rem 1rem calc(.75rem + env(safe-area-inset-bottom)); display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; border-top: 1px solid var(--kenar-ince); }
  footer .buton { flex: 1; }
  footer p { flex: 1 0 100%; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }

  @container (min-width: 620px) {
    .ayrinti { grid: "bas bas" auto "oniz sec" minmax(0, 1fr) "oniz ayak" auto / minmax(0, 1.3fr) minmax(18rem, 1fr); }
    header { padding: 1rem .75rem .75rem 1.25rem; align-items: flex-start; }
    .geri { display: none; }
    .kapa { display: inline-flex; }
    .onizleme { padding: 0 1.25rem 1.25rem; grid-template-rows: minmax(0, 1fr) auto; }
    .demo { height: auto; min-height: 0; }
    .secim { margin-right: 1.25rem; padding: .25rem .25rem 1rem 0; border-top: 0; }
    footer { margin-right: 1.25rem; padding: .75rem 0 1.25rem; }
  }
</style>
