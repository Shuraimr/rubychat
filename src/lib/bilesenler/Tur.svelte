<!--
  First run, before signing in: the language, then the look. Both start as the device has them, so a person in a hurry just presses on.
  The menus are shown after signing in, on the real app (Gezdirme.svelte).
  İlk açılış, girişten önce: dil, sonra görünüm. İkisi de cihazdaki gibi başlar; acelesi olan yalnızca ilerler.
  Menüler girişten sonra, gerçek uygulamanın üstünde gösterilir (Gezdirme.svelte).
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { ayarlar, type Tema, type VurguAdi } from "../durum/ayarlar.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { perdeCik, perdeGir } from "../gecis";
  import { dil, dilSecimi, dilYaz, t } from "../i18n";
  import Ikon from "./Ikon.svelte";
  import Rehber from "./Rehber.svelte";
  import Secici from "./Secici.svelte";

  let { onbitir }: { onbitir: () => void } = $props();

  const ADIMLAR = ["dil", "gorunum"] as const;
  let adim = $state<(typeof ADIMLAR)[number]>("dil");
  const sira = $derived(ADIMLAR.indexOf(adim));

  const diller = [
    { id: "tr", ad: "Türkçe" },
    { id: "en", ad: "English" },
  ] as const;
  const temalar = $derived<{ id: Tema; ad: string }[]>([
    { id: "sistem", ad: t("kurulum.sistem") },
    { id: "acik", ad: t("gorunum.acik") },
    { id: "koyu", ad: t("gorunum.koyu") },
  ]);
  const taslar = $derived<{ id: Exclude<VurguAdi, "ozel">; ad: string }[]>([
    { id: "safir", ad: t("ayarlar.tasSafir") },
    { id: "zumrut", ad: t("ayarlar.tasZumrut") },
    { id: "kehribar", ad: t("ayarlar.tasKehribar") },
    { id: "ametist", ad: t("ayarlar.tasAmetist") },
    { id: "yakut", ad: t("ayarlar.tasYakut") },
  ]);

  function dilSec(id: "tr" | "en") {
    // Writing it reloads the page; the same language needs neither. · Yazmak sayfayı yeniler; aynı dil için ikisi de gerekmez.
    if (id !== dil) dilYaz(id);
  }
  function ileri() {
    if (adim === "gorunum") onbitir();
    else adim = ADIMLAR[sira + 1];
  }

  onMount(() => {
    // Said out loud, because any saved choice (language, colour) otherwise counts as "came from an older version" and ends the setup at the
    // next load. · Açıkça yazılır; yoksa kaydedilen her seçim (dil, renk) "eski sürümden geldi" sayılır, sonraki açılışta kurulum biterdi.
    tercihler.yaz("turGoruldu", false);
  });
</script>

<div class="kap" role="region" aria-label="rubychat" in:perdeGir|global out:perdeCik|global>
  <div class="ust">
    <button class="simge-dugme" class:yok={sira === 0} type="button" aria-label={t("kurulum.geri")} disabled={sira === 0} onclick={() => (adim = ADIMLAR[sira - 1])}><Ikon ad="geri" /></button>
    <span class="cubuk" role="img" aria-label={t("kurulum.adim", { n: sira + 1, toplam: ADIMLAR.length })}>{#each ADIMLAR as a, i (a)}<i class:dolu={i <= sira}></i>{/each}</span>
  </div>

  <div class="orta">
    <div class="sutun">
      {#if adim === "dil"}
        <Rehber poz="selam" soz={t("kurulum.dilBaslik")} boyut={112} />
        <div class="diller" role="radiogroup" aria-label={t("gorunum.dil")}>
          {#each diller as d (d.id)}
            <button type="button" role="radio" aria-checked={dil === d.id} lang={d.id} onclick={() => dilSec(d.id)}><span>{d.ad}</span>{#if dil === d.id}<Ikon ad="onay" boyut={22} />{/if}</button>
          {/each}
        </div>
        {#if dilSecimi() === "sistem"}<p class="not">{t("kurulum.dilAlt")}</p>{/if}
        <button class="buton birincil buyuk" type="button" onclick={ileri}>{t("kurulum.devam")}</button>
      {:else}
        <Rehber poz="selam" soz={t("kurulum.gorunumBaslik")} boyut={112} />
        <div class="onizleme" aria-hidden="true">
          <span class="gelen">{t("gorunum.onizlemeGelen")}</span>
          <span class="giden">{t("gorunum.onizlemeGiden")}</span>
        </div>
        <Secici secenekler={temalar} deger={ayarlar.tema} sec={(id) => ayarlar.gorunumYaz("tema", id)} etiket={t("gorunum.tema")} />
        <div class="taslar" role="radiogroup" aria-label={t("gorunum.vurgu")}>
          {#each taslar as tas (tas.id)}
            <button type="button" role="radio" aria-checked={ayarlar.vurgu === tas.id} aria-label={tas.ad} onclick={() => ayarlar.gorunumYaz("vurgu", tas.id)}>
              <span class="tas" style:background="var(--tas-{tas.id})">{#if ayarlar.vurgu === tas.id}<Ikon ad="onay" boyut={22} />{/if}</span>
              <span class="ad">{tas.ad}</span>
            </button>
          {/each}
        </div>
        <p class="not">{t("kurulum.gorunumAlt")}</p>
        <button class="buton birincil buyuk" type="button" onclick={ileri}>{t("kurulum.bitir")}</button>
      {/if}
    </div>
  </div>
</div>

<style>
  .kap {
    position: fixed; inset: 0; z-index: 35; background: var(--zemin); color: var(--yazi); display: flex; flex-direction: column; min-height: 0;
    padding: env(safe-area-inset-top) var(--pay-sag) env(safe-area-inset-bottom) var(--pay-sol);
  }
  .ust { flex: none; min-height: 52px; padding: 4px 8px; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
  .ust > :first-child { justify-self: start; }
  .ust .yok { visibility: hidden; }
  .cubuk { display: flex; gap: 6px; }
  .cubuk i { width: 28px; height: 5px; border-radius: 3px; background: var(--yuzey-3); transition: background-color var(--sure-orta) linear; }
  .cubuk i.dolu { background: var(--vurgu); }

  .orta { flex: 1; min-height: 0; overflow-y: auto; padding: 8px 20px 20px; display: flex; }
  .sutun { width: 100%; max-width: 440px; margin: auto; display: flex; flex-direction: column; gap: 18px; }
  .buyuk { min-height: 56px; font-size: 1rem; }
  .not { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); text-align: center; text-wrap: balance; }

  .diller { display: grid; gap: 8px; }
  .diller button { min-height: 60px; padding: 0 18px; display: flex; align-items: center; justify-content: space-between; border-radius: var(--kose-3); background: var(--yuzey-2); font-size: 1.0625rem; font-weight: 600; text-align: left; }
  .diller button[aria-checked="true"] { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) { .diller button[aria-checked="false"]:hover { background: var(--uzerine-2); } }

  .onizleme { display: grid; gap: 8px; padding: 16px; border-radius: var(--kose-3); background: var(--yuzey-1); border: 1px solid var(--kenar-ince); }
  .gelen, .giden { max-width: 80%; padding: var(--balon-dolgu); border-radius: var(--balon-r); line-height: 1.45; }
  .gelen { background: var(--gelen-dolgu); justify-self: start; }
  .giden { background: var(--giden-dolgu); justify-self: end; }
  .taslar { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 4px; }
  .taslar button { display: grid; justify-items: center; gap: 6px; padding: 6px 0; min-width: 0; border-radius: var(--kose-2); }
  .tas { width: 48px; height: 48px; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--zemin); outline: 2px solid transparent; outline-offset: 2px; }
  [aria-checked="true"] > .tas { outline-color: var(--vurgu); }
  .ad { font-size: .8125rem; color: var(--yazi-2); max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
  [aria-checked="true"] > .ad { color: var(--yazi); font-weight: 600; }

  @media (max-height: 560px) { .ust { min-height: 44px; padding-block: 0; } }
</style>
