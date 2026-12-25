<!--
  Directory card for Popular Rooms and Spaces in the Explore showcase.
  Layout keeps the avatar, title (up to 2 lines), member count (+ sub-room count for spaces when known), 2-line clamped topic,
  and a single Join / Open / Request action button cleanly separated (no nested buttons).
  Keşfet vitrininde Popüler Odalar ve Alanlar için dizin kartı.
  Resim ile ad yan yana, altında konu; üye sayısı düğmenin solunda durur, böylece kartta boş köşe kalmaz.
  Ad (en çok 2 satır), üye sayısı (biliniyorsa alan için alt oda sayısı), 2 satır kırpılan konu ve tek Katıl / Aç / İste
  düğmesini iç içe düğme olmadan temiz biçimde ayırır.
-->
<script lang="ts">
  import type { BulunanOda } from "../../api/tipler";
  import { girilemez, GIRIS_METNI, odaEylemi } from "../../durum/odayaGir.svelte";
  import { t } from "../../i18n";
  import { odaAdi, odaHarfi, odaSunucusu, sayiBicimle } from "../../kesfet";
  import Avatar from "../Avatar.svelte";
  import Ikon from "../Ikon.svelte";

  let {
    oda,
    altOdaSayisi = 0,
    mesgul = false,
    secili = false,
    uzun = false,
    ononizle,
    onkatil,
  }: {
    oda: BulunanOda;
    /** Known child room count for spaces (from local space cache, no extra request) · Alanlar için bilinen alt oda sayısı (yerel önbellekten, ek istek yok) */
    altOdaSayisi?: number;
    mesgul?: boolean;
    secili?: boolean;
    /** Whole description in larger text · Açıklamanın tamamı, daha büyük yazıyla */
    uzun?: boolean;
    ononizle: () => void;
    onkatil: () => void;
  } = $props();

  const ad = $derived(odaAdi(oda));
  const harf = $derived(odaHarfi(ad));
  const eylem = $derived(odaEylemi(oda));
  const sunucu = $derived(odaSunucusu(oda));
</script>

<article class="kart" class:secili class:uzun>
  <button
    type="button"
    class="govde"
    aria-current={secili ? "true" : undefined}
    aria-label={t("kesfet.onizle", { ad })}
    onclick={ononizle}
  >
    <div class="ust">
      <Avatar {harf} mxc={oda.avatarMxc} boyut={44} anahtar={oda.odaId} />
      <strong class="ad">{ad}</strong>
    </div>
    <p class="konu">{oda.konu?.trim() || (sunucu ? t(oda.alan ? "kesfet.kartAlan" : "kesfet.kartOda", { sunucu }) : "")}</p>
  </button>
  <div class="alt">
    <span class="meta" role="img" aria-label={t("kesfet.uye", { n: sayiBicimle(oda.uyeSayisi) })}><Ikon ad="kisi" boyut={18} />{sayiBicimle(oda.uyeSayisi)}</span>
    {#if oda.alan && altOdaSayisi > 0}<span class="oda-sayi">{t("alanlar.odaSayisi", { n: sayiBicimle(altOdaSayisi) })}</span>{/if}
    <button
      type="button"
      class="kart-dugme"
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
    border-radius: var(--kose-2);
    overflow: hidden;
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis);
  }
  /* The whole card answers, not only its upper half · Kartın yalnızca üst yarısı değil, tamamı tepki verir */
  @media (hover: hover) {
    .kart:not(.secili):has(> .govde:hover) { border-color: color-mix(in srgb, var(--vurgu) 45%, var(--kenar-ince)); background: color-mix(in srgb, var(--ton) 22%, var(--yuzey-2)); }
  }
  .kart:not(.secili):has(> .govde:active) { background: color-mix(in srgb, var(--ton) 42%, var(--yuzey-2)); }
  .kart.secili {
    border-color: var(--vurgu);
    background: color-mix(in srgb, var(--ton) 45%, var(--yuzey-2));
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
    border-radius: calc(var(--kose-2) - 1px) calc(var(--kose-2) - 1px) .25rem .25rem;
  }
  .ust { width: 100%; display: flex; align-items: center; gap: 10px; min-height: 2.75rem; }
  .ad {
    flex: 1;
    min-width: 0;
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
  .konu {
    width: 100%;
    margin: 8px 0 0;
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
  .uzun .ad { font-size: 1.0625rem; }
  .uzun .konu { font-size: .9375rem; line-height: 1.5; color: var(--yazi); -webkit-line-clamp: 8; line-clamp: 8; }
  .alt { flex: none; display: flex; align-items: center; gap: 8px; padding: 2px 8px 8px 12px; }
  /* The number weighs as much as the button beside it · Sayı, yanındaki düğme kadar ağırlık taşır */
  .meta { flex: none; display: inline-flex; align-items: center; gap: 5px; font-size: .9375rem; font-weight: 600; color: var(--yazi); font-variant-numeric: tabular-nums; }
  .meta :global(svg) { color: var(--yazi-2); }
  .oda-sayi { min-width: 0; font-size: .8125rem; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Quiet until the card is pointed at: a wall of filled buttons drowns the names · Kart gösterilene dek sessiz: dolu düğme duvarı adları boğar */
  .kart-dugme {
    margin-left: auto; flex: none; min-height: 44px; padding: 0 14px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: var(--kose-1);
    font-size: .875rem; font-weight: 600; color: var(--vurgu); transition: background-color var(--sure-hizli) var(--egri-cikis), color var(--sure-hizli) var(--egri-cikis);
  }
  .kart-dugme:disabled { color: var(--yazi-2); }
  .kart-dugme:active { background: var(--basili); }
  @media (hover: hover) and (pointer: fine) {
    .kart-dugme { min-height: 36px; }
    .kart:hover .kart-dugme:not(:disabled) { background: var(--ton); color: var(--ton-ustu); }
  }
</style>
