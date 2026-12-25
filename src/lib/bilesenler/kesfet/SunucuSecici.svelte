<!--
  Server selector sheet / popover for Explore: own homeserver, matrix.org, up to 5 recently used servers (localStorage),
  and a custom server entry field. Uses AltSayfa with `capa` so desktop opens an anchored popover card and phone opens a bottom sheet.
  Keşfet sunucu seçici sayfası / açılır kartı: kendi sunucum, matrix.org, son kullanılan en çok 5 sunucu (localStorage)
  ve başka sunucu yazma alanı. `capa` ile AltSayfa kullanır: masaüstünde düğmenin yanında açılır kart, telefonda alttan sayfa.
-->
<script lang="ts">
  import { t } from "../../i18n";
  import { BILINEN_SUNUCULAR, sunucuGecerliMi, sunucuTemizle } from "../../kesfet";
  import AltSayfa from "../AltSayfa.svelte";
  import Ikon from "../Ikon.svelte";

  let {
    secili,
    benimSunucum,
    sonSunucular,
    capa = null,
    onsec,
    onkapat,
  }: {
    secili: string;
    benimSunucum: string;
    sonSunucular: readonly string[];
    capa?: DOMRect | null;
    onsec: (sunucu: string) => void;
    onkapat: () => void;
  } = $props();

  let baska = $state("");
  let hata = $state(false);

  const sabitler = $derived.by(() => {
    const liste: { alan: string; alt: string }[] = [];
    if (benimSunucum) {
      liste.push({ alan: benimSunucum, alt: t("kesfet.benimSunucum") });
    }
    if (benimSunucum.toLowerCase() !== "matrix.org") {
      liste.push({ alan: "matrix.org", alt: t("kesfet.genelDizin") });
    }
    return liste;
  });

  const gecmis = $derived.by(() => {
    const sabitSet = new Set(sabitler.map((s) => s.alan.toLowerCase()));
    const adaylar = sonSunucular.filter((s) => !sabitSet.has(s.toLowerCase()));
    // Keep an active custom server visible at the top even if storage was blocked. · Depo engelliyse bile etkin özel sunucuyu üstte göster.
    const temizSecili = sunucuTemizle(secili);
    if (temizSecili && !sabitSet.has(temizSecili) && !adaylar.some((s) => s.toLowerCase() === temizSecili)) {
      return [temizSecili, ...adaylar].slice(0, 5);
    }
    return adaylar.slice(0, 5);
  });

  /** Known public servers not already listed above · Yukarıda zaten yazmayan bilinen sunucular */
  const bilinenler = $derived.by(() => {
    const var_ = new Set([...sabitler.map((s) => s.alan), ...gecmis].map((a) => a.toLowerCase()));
    return BILINEN_SUNUCULAR.filter((s) => !var_.has(s.alan.toLowerCase()));
  });

  function uygula(e: SubmitEvent) {
    e.preventDefault();
    const temiz = sunucuTemizle(baska);
    if (!temiz || !sunucuGecerliMi(temiz)) {
      hata = true;
      return;
    }
    hata = false;
    onsec(temiz);
  }
</script>

<AltSayfa baslik={t("kesfet.sunucuSecBaslik")} {capa} {onkapat}>
  <div class="secici">
    <div class="grup" role="radiogroup" aria-label={t("kesfet.sunucu")}>
      {#each sabitler as s (s.alan)}
        {@const etkin = secili.toLowerCase() === s.alan.toLowerCase()}
        <button
          type="button"
          class="satir"
          class:etkin
          role="radio"
          aria-checked={etkin}
          onclick={() => onsec(s.alan)}
        >
          <span class="metin">
            <strong>{s.alan}</strong>
            <small>{s.alt}</small>
          </span>
          {#if etkin}<span class="isaret"><Ikon ad="onay" boyut={18} /></span>{/if}
        </button>
      {/each}
    </div>

    {#if gecmis.length > 0}
      <section class="bolum" aria-label={t("kesfet.sonSunucular")}>
        <h3>{t("kesfet.sonSunucular")}</h3>
        <div class="grup">
          {#each gecmis as s (s)}
            {@const etkin = secili.toLowerCase() === s.toLowerCase()}
            <button
              type="button"
              class="satir tek"
              class:etkin
              aria-pressed={etkin}
              onclick={() => onsec(s)}
            >
              <span class="metin"><strong>{s}</strong></span>
              {#if etkin}<span class="isaret"><Ikon ad="onay" boyut={18} /></span>{/if}
            </button>
          {/each}
        </div>
      </section>
    {/if}

    {#if bilinenler.length > 0}
      <section class="bolum" aria-label={t("kesfet.baskaSunucular")}>
        <h3>{t("kesfet.baskaSunucular")}</h3>
        <div class="grup">
          {#each bilinenler as s (s.alan)}
            <button type="button" class="satir" onclick={() => onsec(s.alan)}>
              <span class="metin"><strong>{s.alan}</strong><small>{t(s.aciklama)}</small></span>
            </button>
          {/each}
        </div>
      </section>
    {/if}

    <section class="bolum">
      <h3>{t("kesfet.baskaSunucuEkle")}</h3>
      <form class="baska-form" onsubmit={uygula} novalidate>
        <span class="alan-kutu" class:hatali={hata}>
          <input
            bind:value={baska}
            oninput={() => { if (hata) hata = false; }}
            placeholder={t("kesfet.baskaYer")}
            aria-label={t("kesfet.baskaSunucuEkle")}
            inputmode="url"
            autocapitalize="off"
            autocomplete="off"
            spellcheck="false"
          />
        </span>
        <button class="buton birincil ekle-dugme" type="submit">{t("kesfet.goster")}</button>
      </form>
      {#if hata}
        <p class="alan-hata" role="alert">
          <Ikon ad="uyari" boyut={16} />
          <span>{t("kesfet.sunucuGecersiz")}</span>
        </p>
      {/if}
    </section>
  </div>
</AltSayfa>

<style>
  .secici {
    display: grid;
    gap: 16px;
    min-width: 0;
  }
  .bolum {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  h3 {
    font-family: var(--yazi-tipi);
    font-size: .8125rem;
    font-weight: 600;
    color: var(--yazi-2);
    padding: 0 4px;
  }
  .grup {
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .satir {
    width: 100%;
    min-height: 52px;
    padding: 8px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
    background: var(--yuzey-2);
    border-radius: var(--kose-0);
    color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .satir.tek {
    min-height: 46px;
  }
  .satir:first-child {
    border-top-left-radius: var(--kose-3);
    border-top-right-radius: var(--kose-3);
  }
  .satir:last-child {
    border-bottom-left-radius: var(--kose-3);
    border-bottom-right-radius: var(--kose-3);
  }
  @media (hover: hover) {
    .satir:hover {
      background: var(--uzerine-2);
    }
  }
  .satir:active {
    background: var(--basili-2);
  }
  .satir.etkin {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  .metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .metin strong {
    font-size: .9375rem;
    font-weight: 600;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .metin small {
    font-size: .75rem;
    color: var(--yazi-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .satir.etkin .metin small {
    color: color-mix(in srgb, var(--ton-ustu) 80%, transparent);
  }
  .isaret {
    flex: none;
    display: inline-flex;
    color: var(--vurgu);
  }
  .satir.etkin .isaret {
    color: var(--ton-ustu);
  }
  .baska-form {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }
  .baska-form .alan-kutu {
    flex: 1 1 10rem;
    min-height: 46px;
    padding: 0 12px;
  }
  .baska-form input {
    min-height: 44px;
    font-size: .9375rem;
  }
  .ekle-dugme {
    width: auto;
    flex: none;
    min-height: 46px;
    padding: 0 18px;
  }
</style>
