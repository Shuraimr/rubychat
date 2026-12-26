<!--
  Search box + list of people, shared by "New chat" (a row opens the person) and "Invite" (a row ticks the person).
  Arama kutusu + kişi listesi; "Yeni sohbet" (satır kişiyi açar) ve "Davet et" (satır kişiyi işaretler) paylaşır.
-->
<script lang="ts">
  import type { BulunanKisi } from "../api/tipler";
  import { kimlikAdi, type KisiArama } from "../durum/kisiArama.svelte";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    arama,
    sec,
    isaret,
    oneriler = [],
    oneriBaslik = "",
    oneriSec,
    hata = null,
    yazildi,
    kilitli = false,
  }: {
    arama: KisiArama;
    sec: (kisi: BulunanKisi) => void;
    /** Only when several people are picked: is this one picked, or why can it not be · Yalnızca birden çok kişi seçilirken: bu seçili mi, ya da neden seçilemez */
    isaret?: (kimlik: string) => { secili: boolean; neden?: string | null };
    /** People offered while nothing is typed · Hiçbir şey yazılmamışken önerilen kişiler */
    oneriler?: BulunanKisi[];
    oneriBaslik?: string;
    oneriSec?: (kisi: BulunanKisi) => void;
    /** What is wrong with the typed text · Yazılanın nesi yanlış */
    hata?: string | null;
    yazildi?: () => void;
    kilitli?: boolean;
  } = $props();

  const kimlik = $props.id();
  const bos = $derived(!arama.sorgu.trim());
</script>

{#snippet satir(k: BulunanKisi, tikla: (k: BulunanKisi) => void, dogrudan = false)}
  {@const i = isaret?.(k.kullaniciId)}
  <li>
    <button
      class="satir"
      class:secili={i?.secili}
      type="button"
      role={i ? "checkbox" : undefined}
      aria-checked={i ? i.secili : undefined}
      disabled={kilitli || !!i?.neden}
      data-dalga
      onclick={() => tikla(k)}
    >
      {#if dogrudan}
        <span class="yer"><Ikon ad="kisi" boyut={22} /></span>
      {:else}
        <Avatar harf={(k.ad ?? kimlikAdi(k.kullaniciId)).charAt(0).toUpperCase() || "#"} mxc={k.avatarMxc} boyut={40} anahtar={k.kullaniciId} />
      {/if}
      <span class="yazilar">
        <b>{k.ad ?? k.kullaniciId}</b>
        {#if i?.neden}<small>{i.neden}</small>{:else if dogrudan}<small>{t(isaret ? "davet.dogrudan" : "yeniSohbet.dogrudan")}</small>{:else if k.ad}<small>{k.kullaniciId}</small>{/if}
      </span>
      {#if i && !i.neden}<span class="kutu" class:dolu={i.secili} aria-hidden="true">{#if i.secili}<Ikon ad="onay" boyut={16} />{/if}</span>{/if}
    </button>
  </li>
{/snippet}

<div class="alan">
  <label class="alan-kutu ara" class:hatali={!!hata}>
    <Ikon ad="ara" boyut={20} />
    <input
      bind:value={arama.sorgu}
      placeholder={t("yeniSohbet.araYer")}
      aria-label={t("yeniSohbet.araYer")}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="go"
      disabled={kilitli}
      oninput={() => yazildi?.()}
    />
    {#if arama.araniyor}
      <span class="yuklenme"></span>
    {:else if arama.sorgu}
      <button type="button" class="simge-dugme" aria-label={t("eylem.temizle")} onclick={() => { arama.sorgu = ""; yazildi?.(); }}><Ikon ad="kapat" boyut={16} /></button>
    {/if}
  </label>
  {#if hata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{hata}</span></span>{/if}
</div>

{#if arama.hata && !arama.dogrudan}
  <div class="alan-hata-kutu" role="alert">
    <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{arama.hata.metin}</span></span>
    {#if arama.hata.tekrarlanabilir}
      <div class="alan-hata-eylem"><button type="button" class="buton metin" onclick={arama.yeniden}>{t("eylem.yenidenDene")}</button></div>
    {/if}
  </div>
{/if}

{#if bos}
  {#if oneriler.length}
    <h3 id="{kimlik}-oneri">{oneriBaslik}</h3>
    <ul class="liste" aria-labelledby="{kimlik}-oneri">
      {#each oneriler as k (k.kullaniciId)}{@render satir(k, oneriSec ?? sec)}{/each}
    </ul>
  {/if}
{:else}
  <ul class="liste">
    {#if arama.kendim}<li class="bos">{t("ayarlar.hataKendin")}</li>{/if}
    {#if arama.dogrudanSatir}{@render satir({ kullaniciId: arama.dogrudanSatir, ad: null, avatarMxc: null }, sec, true)}{/if}
    {#each arama.sonuclar as k (k.kullaniciId)}{@render satir(k, sec)}{/each}
    {#if arama.iskelet && arama.sonuclar.length === 0}
      {#each [0, 1, 2] as i (i)}
        <li class="iskelet" aria-hidden="true">
          <span class="isk-av parilti"></span>
          <span class="isk-metin"><span class="isk-ad parilti" style:width="{46 + i * 14}%"></span><span class="isk-alt parilti" style:width="{60 - i * 8}%"></span></span>
        </li>
      {/each}
    {/if}
    {#if arama.bulunamadi}<li class="bos">{t("yeniSohbet.yok")}</li>{/if}
  </ul>
{/if}

<style>
  .ara { padding: 0 4px 0 14px; }
  h3 { font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 600; color: var(--yazi-2); margin-bottom: -4px; }
  .liste { list-style: none; margin: 0 -8px; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
  .satir {
    width: 100%; min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: var(--kose-3); text-align: left; color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .satir:not(:disabled):hover { background: var(--uzerine); } }
  .satir:focus-visible { background: var(--yuzey-2); }
  .satir:disabled { opacity: .55; }
  .yer { width: 40px; height: 40px; border-radius: 50%; display: grid; place-items: center; background: var(--ton); color: var(--ton-ustu); flex: none; }
  .yazilar { flex: 1; min-width: 0; display: grid; }
  .yazilar b, .yazilar small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .yazilar b { font-weight: 600; font-size: .9375rem; }
  .yazilar small { font-size: .8125rem; color: var(--yazi-2); }
  .kutu { flex: none; width: 1.375rem; height: 1.375rem; margin-right: 4px; display: grid; place-items: center; border: 2px solid var(--kenar); border-radius: var(--kose-0); }
  .kutu.dolu { background: var(--vurgu); border-color: var(--vurgu); color: var(--vurgu-ustu); }
  .bos { padding: 16px 8px; font-size: .875rem; color: var(--yazi-2); text-align: center; }
  .iskelet { min-height: 56px; display: flex; align-items: center; gap: 12px; padding: 8px; }
  .isk-av { width: 40px; height: 40px; border-radius: var(--kose-2); flex: none; }
  .isk-metin { flex: 1; min-width: 0; display: grid; gap: 6px; }
  .isk-ad { height: 13px; border-radius: var(--kose-0); }
  .isk-alt { height: 11px; border-radius: var(--kose-0); }
</style>
