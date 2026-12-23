<!--
  Directory card for Popular Rooms and Spaces in the Explore showcase.
  Layout keeps the avatar, title (up to 2 lines), member count (+ sub-room count for spaces when known), 2-line clamped topic,
  and a single Join / Open / Request action button cleanly separated (no nested buttons).
  Keşfet vitrininde Popüler Odalar ve Alanlar için dizin kartı.
  Avatar, ad (en çok 2 satır), üye sayısı (biliniyorsa alan için alt oda sayısı), 2 satır kırpılan konu ve tek Katıl / Aç / İste
  düğmesini iç içe düğme olmadan temiz biçimde ayırır.
-->
<script lang="ts">
  import type { BulunanOda } from "../../api/tipler";
  import { girilemez, GIRIS_METNI, odaEylemi } from "../../durum/odayaGir.svelte";
  import { t } from "../../i18n";
  import { odaAdi, odaHarfi, sayiBicimle } from "../../kesfet";
  import Avatar from "../Avatar.svelte";

  let {
    oda,
    altOdaSayisi = 0,
    mesgul = false,
    secili = false,
    ononizle,
    onkatil,
  }: {
    oda: BulunanOda;
    /** Known child room count for spaces (from local space cache, no extra request) · Alanlar için bilinen alt oda sayısı (yerel önbellekten, ek istek yok) */
    altOdaSayisi?: number;
    mesgul?: boolean;
    secili?: boolean;
    ononizle: () => void;
    onkatil: () => void;
  } = $props();

  const ad = $derived(odaAdi(oda));
  const harf = $derived(odaHarfi(ad));
  const meta = $derived.by(() => {
    const uye = t("kesfet.uye", { n: sayiBicimle(oda.uyeSayisi) });
    if (oda.alan && altOdaSayisi > 0) {
      return `${uye} · ${t("alanlar.odaSayisi", { n: sayiBicimle(altOdaSayisi) })}`;
    }
    return uye;
  });
  const eylem = $derived(odaEylemi(oda));
</script>

<article class="kart" class:secili>
  <button
    type="button"
    class="govde"
    aria-current={secili ? "true" : undefined}
    aria-label={t("kesfet.onizle", { ad })}
    onclick={ononizle}
  >
    <div class="ust">
      <Avatar {harf} mxc={oda.avatarMxc} boyut={50} anahtar={oda.odaId} />
      {#if oda.alan}
        <span class="alan-etiket">{t("kesfet.alanEtiket")}</span>
      {/if}
    </div>
    <strong class="ad">{ad}</strong>
    <span class="meta">{meta}</span>
    <p class="konu" class:soluk={!oda.konu}>{oda.konu ?? oda.adres ?? ""}</p>
  </button>
  <div class="alt">
    <button
      type="button"
      class="buton {eylem === 'ac' ? 'tonlu' : 'birincil'} kart-dugme"
      disabled={mesgul || girilemez(eylem)}
      onclick={onkatil}
    >
      {#if mesgul}<span class="yuklenme"></span>{/if}
      {t(GIRIS_METNI[eylem])}
    </button>
  </div>
</article>

<style>
  .kart {
    min-width: 0;
    display: flex;
    flex-direction: column;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    border-radius: .75rem;
    overflow: hidden;
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis);
  }
  .kart.secili {
    border-color: var(--vurgu);
    background: var(--yuzey-3);
  }
  .govde {
    flex: 1;
    min-width: 0;
    width: 100%;
    padding: 12px 12px 8px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    text-align: left;
    color: var(--yazi);
  }
  @media (hover: hover) {
    .govde:hover {
      background: color-mix(in srgb, var(--yazi) 4%, transparent);
    }
  }
  .govde:active {
    background: color-mix(in srgb, var(--yazi) 8%, transparent);
  }
  .ust {
    width: 100%;
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 6px;
  }
  .alan-etiket {
    flex: none;
    padding: 2px 7px;
    border-radius: 8px;
    background: var(--yuzey-3);
    color: var(--yazi-2);
    font-size: .6875rem;
    font-weight: 600;
    line-height: 1.4;
    white-space: nowrap;
  }
  .ad {
    width: 100%;
    font-family: var(--baslik-tipi);
    font-size: .9375rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--yazi);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .meta {
    width: 100%;
    font-size: .75rem;
    line-height: 1.35;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .konu {
    width: 100%;
    margin: 4px 0 0;
    font-size: .8125rem;
    line-height: 1.4;
    color: var(--yazi-2);
    min-height: calc(1.4em * 2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .konu.soluk {
    font-family: var(--mono-tipi);
    font-size: .75rem;
    opacity: .8;
  }
  .alt {
    flex: none;
    padding: 4px 12px 12px;
  }
  .kart-dugme {
    width: 100%;
    min-height: 44px;
    padding: 0 12px;
    border-radius: 14px;
    font-size: .875rem;
  }
</style>
