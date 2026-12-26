<!--
  Explore filter: one card beside its button (a bottom sheet on phones) holding every choice, so the page itself stays free of chips and tabs.
  There is no sorting on purpose: the server hands the directory out by member count, page by page; sorting a half-loaded list would lie.
  Keşfet filtresi: bütün seçenekler düğmenin yanında açılan tek kartta (telefonda alttan sayfa); sayfanın kendisinde çip ve sekme yığılmaz.
  Sıralama bilerek yok: sunucu dizini üye sayısına göre, sayfa sayfa verir; yarısı yüklenmiş listeyi sıralamak yanıltır.
-->
<script lang="ts">
  import { t } from "../../i18n";
  import type { KonuId, KonuOzeti } from "../../kesfet";
  import { tercihler } from "../../durum/tercihler.svelte";
  import AltSayfa from "../AltSayfa.svelte";
  import Anahtar from "../Anahtar.svelte";

  type Tur = "" | "oda" | "alan";
  let { tur = $bindable(), konu = $bindable(), konular, capa = null, onkapat }: {
    tur: Tur;
    konu: KonuId | null;
    konular: readonly KonuOzeti[];
    capa?: DOMRect | null;
    onkapat: () => void;
  } = $props();

  const TURLER = [["", "kesfet.hepsi"], ["oda", "kesfet.odalar"], ["alan", "kesfet.alanlar"]] as const;
</script>

{#snippet secenek(ad: string, secili: boolean, sec: () => void)}
  <button type="button" class="secenek" role="radio" aria-checked={secili} onclick={sec}>{ad}</button>
{/snippet}

<AltSayfa baslik={t("kesfet.filtrele")} {capa} {onkapat}>
  <div class="suzgec">
    <div class="tur" role="radiogroup" aria-label={t("kesfet.tur")}>
      {#each TURLER as [d, a] (d)}{@render secenek(t(a), tur === d, () => (tur = d))}{/each}
    </div>
    {#if konular.length > 0}
      <h3 id="kesfet-suzgec-konu">{t("kesfet.konu")}</h3>
      <div class="konular" role="radiogroup" aria-labelledby="kesfet-suzgec-konu">
        {@render secenek(t("kesfet.hepsi"), konu === null, () => (konu = null))}
        {#each konular as k (k.id)}{@render secenek(t(k.etiket), konu === k.id, () => (konu = k.id))}{/each}
      </div>
    {/if}
    <div class="uzun">
      <span><strong>{t("kesfet.uzun")}</strong><small>{t("kesfet.uzunAlt")}</small></span>
      <Anahtar acik={tercihler.d.kesfetUzun} degis={(d) => tercihler.yaz("kesfetUzun", d)} etiket={t("kesfet.uzun")} />
    </div>
  </div>
</AltSayfa>

<style>
  .suzgec { display: grid; gap: 10px; min-width: 0; }
  h3 { margin-top: 6px; font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .tur { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .konular { display: flex; flex-wrap: wrap; gap: 6px; }
  .secenek {
    min-width: 0; min-height: 44px; padding: 6px 12px; border-radius: var(--kose-1); background: var(--yuzey-2); color: var(--yazi);
    font-size: .875rem; font-weight: 500; line-height: 1.25; overflow-wrap: anywhere; transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (pointer: fine) { .secenek { min-height: 36px; padding-block: 4px; } }
  @media (hover: hover) { .secenek:hover { background: var(--uzerine-2); } }
  .uzun { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 4px; padding-top: 8px; border-top: 1px solid var(--kenar-ince); }
  .uzun span { min-width: 0; display: grid; gap: 2px; }
  .uzun strong { font-size: .9375rem; font-weight: 600; }
  .uzun small { font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); }
  .secenek:active { background: var(--basili-2); }
  .secenek[aria-checked="true"] { background: var(--ton); color: var(--ton-ustu); font-weight: 600; }
</style>
