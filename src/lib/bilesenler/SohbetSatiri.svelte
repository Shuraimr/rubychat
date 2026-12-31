<!--
  One 72px row in the chat list (design section 5). States: unread (bold name + preview, accent time, count badge), mention ("@" badge),
  muted (crossed bell, grey count, never bold unless it mentions me), draft (red "Taslak:" prefix), selected on wide layouts (surface-3 +
  3px accent bar on the left), invite ("Davet bekliyor"), pressed (surface-2). The preview says who wrote it ("Ayşe: …", "Sen: …") and
  shows when my last message is still waiting or could not be sent.
  Sohbet listesindeki 72px'lik bir satır (tasarım bölüm 5). Haller: okunmamış (kalın ad + önizleme, vurgu zaman, sayı rozeti), bahsedilme
  ("@" rozeti), sessiz (üstü çizili zil, gri sayı; benden bahsetmedikçe kalınlaşmaz), taslak (kırmızı "Taslak:" öneki), geniş düzende
  seçili (yuzey-3 + solda 3px vurgu çubuğu), davet ("Davet bekliyor"), basılı (yuzey-2). Önizleme kimin yazdığını söyler ("Ayşe: …",
  "Sen: …") ve son mesajım hâlâ bekliyorsa ya da gönderilemediyse bunu gösterir.
-->
<script lang="ts">
  import type { OdaOzeti } from "../api/tipler";
  import { uzunBasma } from "../dokunma";
  import { dikkatIster } from "../durum/odalar.svelte";
  import { yazanlar, yazanMetniKur } from "../durum/yazanlar.svelte";
  import { t } from "../i18n";
  import { goreliZaman } from "../zaman-bicim";
  import Avatar from "./Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Ikon from "./Ikon.svelte";
  import OkunmamisRozeti from "./OkunmamisRozeti.svelte";

  let {
    oda,
    secili = false,
    taslak = "",
    sec,
    uzun,
  }: {
    oda: OdaOzeti;
    secili?: boolean;
    taslak?: string;
    sec: (odaId: string) => void;
    sira?: number;
    uzun?: (odaId: string, x: number, y: number) => void;
  } = $props();

  const okunmamisMi = $derived(dikkatIster(oda));
  const odaYazanlar = $derived(oda.davet ? [] : yazanlar.al(oda.id));
  const yaziyorMetni = $derived(yazanMetniKur(odaYazanlar, oda.dm));
  const onizleme = $derived(oda.davet ? t("sohbetler.davetli") : taslak || (oda.sonMesaj ?? t("sohbetler.mesajYok")));
  // The first name is enough here, but not a bare title or initial ("Dr.", "M."). · Burada ilk ad yeter; tek başına unvan ya da baş harf ("Dr.", "M.") yetmez.
  const ilkAd = (ad: string) => {
    const ilk = ad.trim().split(/\s+/)[0];
    return ilk.length > 1 && !ilk.endsWith(".") ? ilk : ad.trim();
  };
  const kimden = $derived(oda.davet || taslak || !oda.sonMesaj ? "" : oda.sonBenden ? t("liste.sen") : oda.sonGonderen ? ilkAd(oda.sonGonderen) : "");
  const durum = $derived(oda.davet || taslak ? null : oda.sonDurum);
</script>

<button
  class="satir"
  data-dalga
  data-oda-id={oda.id}
  class:secili
  class:okunmamis={okunmamisMi}
  onclick={() => sec(oda.id)}
  use:uzunBasma={{ ac: (x, y) => uzun?.(oda.id, x, y), sure: 400 }}
>
  <Avatar harf={oda.avatarHarf} mxc={oda.avatarMxc} boyut={52} anahtar={sohbetRenk(oda)} />
  <span class="orta">
    <span class="ust">
      <span class="ad">{oda.ad}</span>
      {#if oda.sifreli}<span class="kilit sifreli" title={t("sohbetler.sifreli")}><Ikon ad="kilit" boyut={14} /></span>{/if}
      {#if oda.sabit}<span class="kilit" title={t("sohbetler.sabitli")}><Ikon ad="sabitle" boyut={14} /></span>{/if}
      {#if oda.sessiz}<span class="kilit" role="img" title={t("liste.sessiz")} aria-label={t("liste.sessiz")}><Ikon ad="zilKapali" boyut={14} /></span>{/if}
      <span class="zaman">{goreliZaman(oda.sonZaman)}</span>
    </span>
    <span class="alt">
      {#if odaYazanlar.length > 0}
        <span class="onizleme yaziyor">{yaziyorMetni}</span>
      {:else}
        {#if durum === "hata"}<span class="gidis hata" role="img" title={t("liste.gonderilemedi")} aria-label={t("liste.gonderilemedi")}><Ikon ad="uyari" boyut={16} /></span>
        {:else if durum}<span class="gidis" role="img" title={t("liste.gonderiliyor")} aria-label={t("liste.gonderiliyor")}><Ikon ad="saat" boyut={14} /></span>{/if}
        <span class="onizleme">{#if taslak && !oda.davet}<span class="taslak">{t("sohbetler.taslak")}</span>{/if}{#if kimden}<span class="kimden">{kimden}:</span>{/if}{onizleme}</span>
      {/if}
      <OkunmamisRozeti {oda} sayiYaninda />
    </span>
  </span>
</button>

<style>
  .satir {
    /* Rows outside the screen are not laid out or painted; containment isolates every row in long lists. */
    /* Ekran dışındaki satırlar düzenlenmez, boyanmaz; containment uzun listelerde her satırı yalıtır. */
    /* The size is that of the content alone: with the padding added, a row not yet seen counted as 88px instead of 72 and the scrollbar slipped. */
    /* Boyut yalnızca içeriğindir: dolgu üstüne eklenince henüz görülmemiş satır 72 yerine 88px sayılıyor, kaydırma çubuğu kayıyordu. */
    content-visibility: auto; contain-intrinsic-size: auto calc(var(--liste-satir-boy, 4.5rem) - 2 * var(--liste-satir-py, .5rem)); contain: layout style paint;
    /* One shape for every state: hover, press, focus and selection all fill the same inset card, so they never disagree. */
    /* Her durumda tek biçim: üzerine gelme, basma, odak ve seçim aynı içerlek kartı doldurur; birbirini tutmamaları biter. */
    position: relative; width: calc(100% - 16px); margin: 0 8px; border-radius: var(--kose-2);
    min-height: var(--liste-satir-boy, 4.5rem); padding: var(--liste-satir-py, .5rem) calc(var(--liste-satir-px, 1rem) - 8px);
    display: flex; align-items: center; gap: var(--liste-satir-ara, 1rem); text-align: left;
  }
  /* Avatar size follows the active density token so compact/default/comfortable stay proportional without clipping. */
  /* Avatar boyutu etkin yoğunluk değişkenini izler; kompakt/varsayılan/rahat kırpılmadan orantılı kalır. */
  .satir :global(.avatar) {
    width: var(--liste-avatar, 3.25rem) !important;
    height: var(--liste-avatar, 3.25rem) !important;
    border-radius: var(--avatar-kose, calc(var(--liste-avatar, 3.25rem) * 0.25 * var(--kose-oran))) !important;
    font-size: calc(var(--liste-avatar, 3.25rem) * 0.42) !important;
  }
  @media (hover: hover) { .satir:hover { background: var(--uzerine-zemin); } }
  .satir:active { background: var(--yuzey-2); }
  /* Selected: only where the list and the room sit side by side. */
  /* Seçili: yalnızca liste ile oda yan yana dururken. */
  .satir.secili { background: var(--yuzey-ust); }
  .satir.secili::before { content: ""; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 2px; background: var(--vurgu); }
  /* The focus ring already marks the row; ring and bar together collided at the left edge · Odak halkası satırı zaten gösterir; halka ile çubuk sol kenarda çakışıyordu */
  .satir.secili:focus-visible::before { display: none; }
  .orta { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .ust, .alt { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ad { font-weight: 600; font-size: 1rem; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .kilit { color: var(--yazi-2); display: inline-flex; flex: none; }
  .kilit.sifreli { color: var(--cozum); }
  .okunmamis .ad, .okunmamis .onizleme { font-weight: 700; color: var(--yazi); }
  .okunmamis .zaman { color: var(--vurgu); font-weight: 600; }
  .zaman { margin-left: auto; flex: none; font-size: .8125rem; color: var(--yazi-2); }
  .onizleme { flex: 1; min-width: 0; font-size: .875rem; line-height: 1.4; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  /* Typing status replaces the preview in accent colour, even on unread rows. · Yazıyor durumu önizleme yerine vurgu renginde görünür, okunmamış satırlarda bile. */
  .onizleme.yaziyor { color: var(--vurgu); font-weight: 500; }
  .okunmamis .onizleme.yaziyor { color: var(--vurgu); font-weight: 600; }
  .zaman { font-variant-numeric: tabular-nums; }
  .taslak { color: var(--hata); font-weight: 600; }
  .kimden { color: var(--yazi); }
  /* A space here would be trimmed at the end of the block · Buradaki boşluk, blok sonunda kırpılırdı */
  .taslak, .kimden { margin-inline-end: .3em; }
  /* A message that goes out at once must not flash a clock: it shows only when the wait is worth telling. */
  /* Hemen giden mesajda saat yanıp sönmemeli: yalnızca bekleyiş söylemeye değince görünür. */
  .gidis { flex: none; display: inline-flex; color: var(--yazi-2); animation: gidis-gel var(--sure-gecis) linear 1.2s backwards; }
  .gidis.hata { color: var(--hata); animation: none; }
  @keyframes gidis-gel { from { opacity: 0; } }
  :global([data-yogunluk="kompakt"]) .orta { gap: 1px; }
  :global([data-yogunluk="kompakt"]) .ad { font-size: .9375rem; line-height: 1.25; }
  :global([data-yogunluk="kompakt"]) .onizleme { font-size: .8125rem; line-height: 1.3; }
  :global([data-yogunluk="kompakt"]) .zaman { font-size: .75rem; }
</style>
