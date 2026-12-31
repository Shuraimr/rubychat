<!--
  The accents of rubychat's own look: five gems and a colour of one's own. Only that look has them; every other theme brings its colours itself
  (user, 2026-12-31). Choosing one while another theme is on means going back to rubychat's own.
  rubychat'in kendi görünümünün vurguları: beş taş ve kişinin kendi rengi. Yalnızca o görünümde vardır; başka her tema rengini kendi getirir
  (kullanıcı, 2026-12-31). Başka bir tema takılıyken birini seçmek rubychat'in kendisine dönmek demektir.
-->
<script lang="ts">
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { ayarlar, type VurguAdi } from "../durum/ayarlar.svelte";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  const taslar = $derived<{ id: Exclude<VurguAdi, "ozel">; ad: string }[]>([
    { id: "safir", ad: t("ayarlar.tasSafir") },
    { id: "zumrut", ad: t("ayarlar.tasZumrut") },
    { id: "kehribar", ad: t("ayarlar.tasKehribar") },
    { id: "ametist", ad: t("ayarlar.tasAmetist") },
    { id: "yakut", ad: t("ayarlar.tasYakut") },
  ]);
  const kendi = $derived(ayarDosyasi.dosyaBelirler || !ayarDosyasi.kurulu);
  const ozel = $derived(kendi && ayarlar.vurgu === "ozel");
  function sec(id: VurguAdi) {
    if (!kendi) ayarDosyasi.kur(null);
    ayarlar.gorunumYaz("vurgu", id);
  }
  function ozelRenkSec(e: Event) {
    if (!kendi) ayarDosyasi.kur(null);
    ayarlar.gorunumYaz("ozelRenk", (e.currentTarget as HTMLInputElement).value);
    ayarlar.gorunumYaz("vurgu", "ozel");
  }
</script>

<div class="kap">
  <div class="taslar" role="radiogroup" aria-label={t("gorunum.vurgu")}>
    {#each taslar as tas (tas.id)}
      <button type="button" class="tas" role="radio" aria-checked={kendi && ayarlar.vurgu === tas.id} aria-label={tas.ad} title={tas.ad} style:background="var(--tas-{tas.id})" onclick={() => sec(tas.id)}>
        {#if kendi && ayarlar.vurgu === tas.id}<Ikon ad="onay" boyut={22} />{/if}
      </button>
    {/each}
    <!-- Custom colour: a native colour picker; --vurgu is the chosen colour, the tones are derived from it -->
    <!-- Özel renk: yerel renk seçici; --vurgu seçilen renktir, tonlar ondan türetilir -->
    <label class="tas ozel" class:secili={ozel} title={t("gorunum.ozelRenk")} style:background={ozel ? ayarlar.ozelRenk : undefined}>
      <input type="color" value={ayarlar.kendisi("ozelRenk")} oninput={ozelRenkSec} aria-label={t("gorunum.ozelRenk")} />
      <span class="isaret"><Ikon ad={ozel ? "onay" : "palet"} boyut={22} /></span>
    </label>
  </div>
</div>

<style>
  .kap { container: taslar / inline-size; min-width: 0; }
  .taslar { display: grid; grid-template-columns: repeat(6, 2.75rem); gap: .5rem; }
  /* Three and three where six do not fit: never five and one · Altısı sığmazsa üç ve üç: hiçbir zaman beş ve bir değil */
  @container taslar (max-width: 18.9rem) { .taslar { grid-template-columns: repeat(3, 2.75rem); } }
  .tas { position: relative; width: 2.75rem; height: 2.75rem; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--zemin); outline: 2px solid transparent; outline-offset: 2px; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .tas[aria-checked="true"], .tas.secili { outline-color: var(--vurgu); }
  .tas:active { transform: scale(.94); }
  .isaret { display: inline-flex; pointer-events: none; color: var(--yazi); }
  .ozel { cursor: pointer; background: var(--yuzey-3); }
  .ozel input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; padding: 0; border: 0; }
  /* The ring inside the stone: outside it would sit on the selected ring · Halka taşın içinde: dışarıda olsa seçili halkasının üstüne binerdi */
  .tas:focus-visible { outline-color: currentColor; outline-offset: -5px; }
  .ozel:has(input:focus-visible) { outline-color: var(--yazi); outline-offset: -5px; }
  .ozel.secili:has(input:focus-visible) { outline-color: var(--vurgu-ustu); }
  .ozel.secili .isaret { color: var(--vurgu-ustu); }
</style>
