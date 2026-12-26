<!--
  Room / space preview: modal sheet (AltSayfa) on phones & Matrix links, or embedded in the desktop room column (`gomulu`)
  when browsing the Explore section. Shows avatar, name, alias, chips, topic, Join / Copy actions and recent cached messages.
  Oda / alan önizleme: telefonlarda ve Matrix bağlantılarında alt sayfa (AltSayfa), Keşfet bölümünde masaüstü oda sütununda
  gömülü (`gomulu`). Avatar, ad, takma ad, çipler, konu, Katıl / Kopyala düğmeleri ve son mesajları gösterir.
-->
<script lang="ts">
  import { alanIcerigi, odaOnizleme } from "../api/komutlar";
  import type { AlanOgesi, BulunanOda, OnizlemeMesaji } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import type { OnizlemeSorunu } from "../durum/matrisBaglanti.svelte";
  import { girilemez, GIRIS_METNI, GIRIS_NEDENI, odaEylemi } from "../durum/odayaGir.svelte";
  import { t } from "../i18n";
  import { benzerSec, odaAdi, odaHarfi, odaSunucusu, sayiBicimle } from "../kesfet";
  import { kisiRenk } from "../kisiRenk";
  import { panoyaYaz } from "../pano";
  import { goreliZaman } from "../zaman-bicim";
  import Aciklama from "./Aciklama.svelte";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import BosDurum from "./BosDurum.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";

  let {
    oda,
    kimlik = "",
    yukleniyor = false,
    sorun = null,
    mesgul = false,
    gomulu = false,
    dizin = [],
    onsec,
    onkatil,
    onkapat,
    onyeniden,
  }: {
    oda: BulunanOda | null;
    /** Fallback room id or alias while preview is loading or unavailable · Önizleme yüklenirken ya da alınamadığında yedek oda kimliği veya takma ad */
    kimlik?: string;
    /** Fetching summary from the server · Sunucudan oda özeti getiriliyor */
    yukleniyor?: boolean;
    /** Why there is nothing to show of the room · Odadan neden gösterecek bir şey yok */
    sorun?: OnizlemeSorunu | null;
    /** Join / open action in progress · Katılma işlemi sürüyor */
    mesgul?: boolean;
    /** Render embedded in the room column instead of an AltSayfa modal · AltSayfa penceresi yerine oda sütununda gömülü çiz */
    gomulu?: boolean;
    /** The directory it was opened from: rooms on the same topic come from it · Açıldığı dizin: aynı konudaki odalar buradan gelir */
    dizin?: readonly BulunanOda[];
    onsec?: (oda: BulunanOda) => void;
    onkatil: () => void | Promise<void>;
    onkapat?: () => void;
    onyeniden?: () => void;
  } = $props();

  let mesajlar = $state<OnizlemeMesaji[]>([]);
  let mesajYukleniyor = $state(false);
  let iskeletGoster = $state(false);
  let mesajIskelet = $state(false);
  let istekNo = 0;

  // Show the shimmer skeleton only after 400 ms so fast responses never flash · Hızlı yanıtlar parlamasın diye parıltı iskeleti 400 ms sonra görünür
  $effect(() => {
    if (!yukleniyor) {
      iskeletGoster = false;
      return;
    }
    const z = setTimeout(() => (iskeletGoster = true), 400);
    return () => clearTimeout(z);
  });

  // Same 400 ms shimmer guard for recent preview messages · Son önizleme mesajları için aynı 400 ms parıltı koruması
  $effect(() => {
    if (!mesajYukleniyor) {
      mesajIskelet = false;
      return;
    }
    const z = setTimeout(() => (mesajIskelet = true), 400);
    return () => clearTimeout(z);
  });

  // Fetch cached recent messages for non-space rooms (same behaviour OdaKesfet had) · Alan olmayan odalarda önbellekteki son mesajları getir
  $effect(() => {
    const id = oda?.odaId ?? null;
    const alan = oda?.alan ?? false;
    const bu = ++istekNo;
    mesajlar = [];
    if (!id || alan) {
      mesajYukleniyor = false;
      return;
    }
    mesajYukleniyor = true;
    void odaOnizleme(id, 3)
      .then((m) => {
        if (bu === istekNo) mesajlar = m.slice(-3);
      })
      .catch(() => {
        if (bu === istekNo) mesajlar = [];
      })
      .finally(() => {
        if (bu === istekNo) mesajYukleniyor = false;
      });
  });

  /** What a space holds; asked for only when its page is opened · Bir alanın içindekiler; yalnızca sayfası açılınca sorulur */
  let icindeki = $state<AlanOgesi[]>([]);
  const ICINDEKI_SINIR = 8;
  $effect(() => {
    const id = oda?.alan ? oda.odaId : null;
    icindeki = [];
    if (!id) return;
    let gecerli = true;
    alanIcerigi(id)
      .then((i) => gecerli && (icindeki = i.cocuklar))
      .catch(() => {}); // Its server may not tell strangers: the rest of the page stands · Sunucusu yabancıya söylemeyebilir: sayfanın gerisi durur
    return () => (gecerli = false);
  });

  const sayi = (n: number) => new Intl.NumberFormat(undefined, { notation: n >= 10000 ? "compact" : "standard" }).format(n);
  const ad = $derived(oda ? (oda.ad ?? oda.adres ?? oda.odaId) : kimlik);
  const harf = $derived(ad.replace(/^[#!]/, "").slice(0, 1).toUpperCase() || "#");
  /** Left out when it already stands as the name · Zaten ad olarak yazıyorsa çıkarılır */
  const adres = $derived.by(() => {
    const a = oda?.adres ?? (kimlik.startsWith("#") ? kimlik : null);
    return a === ad ? null : a;
  });
  const eylem = $derived(oda ? odaEylemi(oda) : "katil");
  const dugmeMetin = $derived(t(GIRIS_METNI[eylem]));
  const neden = $derived(GIRIS_NEDENI[eylem]);
  const sunucu = $derived(oda ? odaSunucusu(oda) : null);
  const benzerler = $derived(oda && onsec ? benzerSec(dizin, oda, 4) : []);
  const bilgiler = $derived.by((): [IkonAdi, string][] => {
    if (!oda) return [];
    const b: [IkonAdi, string][] = [];
    if (oda.uyeSayisi > 0) b.push(["kisi", t("kesfet.uye", { n: sayi(oda.uyeSayisi) })]);
    b.push([oda.katilim === "acik" ? "onay" : "kilit", t(oda.katilim === "acik" ? "kesfet.girisAcik" : oda.katilim === "kapi" ? "kesfet.girisIstek" : "kesfet.girisDavet")]);
    if (!oda.alan) b.push(["saat", t(mesajlar.length > 0 ? "kesfet.gecmisAcik" : "kesfet.gecmisKapali")]);
    return b;
  });

  async function adresiKopyala() {
    const hedef = oda?.adres ?? (kimlik || oda?.odaId);
    if (!hedef) return;
    try {
      await panoyaYaz(hedef);
      bildirim.goster(t("bildirim.kopyalandi"));
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"));
    }
  }
</script>

{#snippet hakkinda(o: BulunanOda)}
  {#if o.konu?.trim()}<Aciklama metin={o.konu} satir={8} />{:else}<p class="bos-yazi">{t("kesfet.aciklamaYok")}</p>{/if}
  <ul class="bilgiler">
    {#each bilgiler as [simge, yazi] (simge)}<li class:bekler={simge === "saat" && mesajYukleniyor}><Ikon ad={simge} boyut={18} />{yazi}</li>{/each}
  </ul>
{/snippet}

{#snippet benzerOdalar()}
  {#if benzerler.length > 0}
    <section class="bolum">
      <h3>{t("kesfet.benzer")}</h3>
      <div class="oniz-kutu benzer">
        {#each benzerler as b (b.odaId)}
          {@const bAd = odaAdi(b)}
          <button type="button" onclick={() => onsec?.(b)}>
            <Avatar harf={odaHarfi(bAd)} mxc={b.avatarMxc} boyut={36} anahtar={b.odaId} />
            <span class="oda-yazi"><b>{bAd}</b>{#if b.konu}<small>{b.konu}</small>{/if}</span>
            <Ikon ad="sagOk" boyut={18} />
          </button>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet icindekiler()}
  {#if icindeki.length > 0}
    <section class="bolum">
      <h3>{t("kesfet.icindekiler")}</h3>
      <ul class="oniz-kutu odalar">
        {#each icindeki.slice(0, ICINDEKI_SINIR) as c (c.id)}
          <li>
            <Avatar harf={c.avatarHarf} mxc={c.avatarMxc} boyut={36} anahtar={c.id} />
            <span class="oda-yazi"><b>{c.ad}</b>{#if c.konu}<small>{c.konu}</small>{/if}</span>
            {#if c.uyeSayisi > 0}<span class="oda-uye">{t("kesfet.uye", { n: sayiBicimle(c.uyeSayisi) })}</span>{/if}
          </li>
        {/each}
        {#if icindeki.length > ICINDEKI_SINIR}<li class="gerisi">{t("kesfet.dahaOda", { n: icindeki.length - ICINDEKI_SINIR })}</li>{/if}
      </ul>
    </section>
  {/if}
{/snippet}

{#snippet sonMesajlar()}
  {#if mesajYukleniyor}
    {#if mesajIskelet}
      <div class="oniz-iskelet" aria-hidden="true">
        <div class="parilti satir-1"></div>
        <div class="parilti satir-2"></div>
      </div>
    {/if}
  {:else if mesajlar.length > 0}
    <section class="bolum">
      <h3>{t("kesfet.sonMesajlar")}</h3>
      <div class="oniz-kutu">
        {#each mesajlar as m (m.olayId)}
          <div class="oniz-satir">
            <div class="oniz-meta">
              <strong>{m.gonderenAd}</strong>
              <span>{goreliZaman(m.zaman)}</span>
            </div>
            <p>{m.metin}</p>
          </div>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#if gomulu && oda}
  <div class="oniz-gomulu" class:sutun={!onkapat}>
    {#if onkapat}<button type="button" class="simge-dugme oniz-kapat" aria-label={t("eylem.kapat")} title={t("eylem.kapat")} onclick={() => onkapat?.()}><Ikon ad="kapat" boyut={20} /></button>{/if}
    <!-- The room's own colour runs through its card, as on a person's · Odanın kendi rengi kartına işler; kişi kartındaki gibi -->
    <section class="kunye" aria-label={ad} style:--kisi="var(--kisi-{kisiRenk(oda.odaId)}-zemin)">
      <svg class="dalga" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 62c52-34 104-34 160-6s104 30 152 4 66-22 88-16v116H0z" /><path d="M0 104c66-26 118-14 172 2s116 10 160-10 50-12 68-8v72H0z" /></svg>
      <header class="gomulu-ust">
        <Avatar {harf} mxc={oda.avatarMxc} boyut={72} anahtar={oda.odaId} />
        <div class="gomulu-baslik">
          <h2>{ad}</h2>
          {#if adres}<button type="button" class="gomulu-adres kucuk-hedef" aria-label="{t('oda.adresKopyala')}: {adres}" title={t("oda.adresKopyala")} onclick={() => void adresiKopyala()}>{adres}<Ikon ad="kopya" boyut={14} /></button>{/if}
        </div>
      </header>
      {@render hakkinda(oda)}
      <button
        class="buton {eylem === 'ac' ? 'tonlu' : 'birincil'}"
        type="button"
        disabled={mesgul || yukleniyor || girilemez(eylem)}
        onclick={() => void onkatil()}
      >
        {#if mesgul}<span class="yuklenme"></span>{/if}
        {dugmeMetin}
      </button>
      {#if neden}<p class="oniz-not">{t(neden)}</p>{/if}
    </section>
    <div class="oniz-gerisi">
      {#if oda.alan}{@render icindekiler()}{:else}{@render sonMesajlar()}{/if}
      {@render benzerOdalar()}
    </div>
  </div>
{:else}
  <!-- The title says the name; below it stands only what is new · Adı başlık söyler; altında yalnızca yeni olan durur -->
  <AltSayfa baslik={ad} onkapat={() => onkapat?.()} altlik={sorun && sorun.tur !== "gizli" ? undefined : altlik}>
    {#if sorun?.tur === "yok"}
      <BosDurum maskot="hata" baslik={t("matrisBaglanti.yokBaslik")} metin={t("matrisBaglanti.yokAlt")} />
    {:else if sorun?.tur === "sorulamadi"}
      <BosDurum maskot="hata" baslik={t("matrisBaglanti.sorulamadi")} metin={sorun.metin} eylem={t("eylem.yenidenDene")} onEylem={() => onyeniden?.()} />
    {:else if oda}
      <div class="oniz-ust">
        <Avatar {harf} mxc={oda.avatarMxc} boyut={56} anahtar={oda.odaId} />
        <div class="oniz-kimlik">
          {#if adres}<strong>{adres}</strong>{/if}
          <span>{t(oda.alan ? "kesfet.kartAlan" : "kesfet.kartOda", { sunucu: sunucu ?? "Matrix" })}</span>
        </div>
      </div>

      {#if neden}<p class="oniz-not">{t(neden)}</p>{/if}
      {@render hakkinda(oda)}
      {#if oda.alan}{@render icindekiler()}{:else}{@render sonMesajlar()}{/if}
    {:else}
      <div class="oniz-ust">
        <Avatar {harf} boyut={56} anahtar={kimlik} />
        <div class="oniz-kimlik"><span>{t(yukleniyor ? "matrisBaglanti.yukleniyor" : "matrisBaglanti.onizlemeYok")}</span></div>
      </div>
      {#if yukleniyor && iskeletGoster}
        <div class="oniz-iskelet" aria-hidden="true">
          <div class="parilti satir-1"></div>
          <div class="parilti satir-2"></div>
        </div>
      {/if}
    {/if}
  </AltSayfa>
{/if}

{#snippet altlik()}
  <button
    class="buton {eylem === 'ac' ? 'tonlu' : 'birincil'}"
    type="button"
    disabled={mesgul || yukleniyor || girilemez(eylem)}
    onclick={() => void onkatil()}
  >
    {#if mesgul}<span class="yuklenme"></span>{/if}
    {dugmeMetin}
  </button>
{/snippet}

<style>
  .oniz-gomulu { position: relative; flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }
  /* In the room column it is a page: the same card with air around it · Oda sütununda bir sayfadır: aynı kart, çevresinde boşlukla */
  .sutun { flex: 1; padding: 1.25rem; }
  .sutun > * { max-width: 38rem; margin-inline: auto; }
  .sutun > .kunye { border-radius: var(--kose-3); }
  .sutun > .oniz-gerisi { padding: 1.25rem 0 0; }
  /* A scrollbar beside it cut a strip off the coloured card · Yanındaki kaydırma çubuğu renkli karttan bir şerit kesiyordu */
  .oniz-gomulu:not(.sutun) { scrollbar-width: none; }
  .oniz-gomulu:not(.sutun)::-webkit-scrollbar { display: none; }
  .oniz-kapat { position: absolute; z-index: 1; top: .5rem; right: .5rem; }
  .kunye, .oniz-gerisi { display: grid; grid-template-columns: minmax(0, 1fr); gap: 1rem; }
  .kunye { position: relative; isolation: isolate; overflow: hidden; padding: 1.25rem; background: color-mix(in srgb, var(--kisi) 34%, var(--yuzey-2)); }
  .dalga { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; }
  .dalga path { fill: color-mix(in srgb, var(--kisi) 30%, transparent); }
  .oniz-gerisi { gap: 1.25rem; padding: 1rem 1.25rem 1.25rem; }
  .oniz-gerisi:empty, .oniz-gerisi:not(:has(> *)) { display: none; }
  .gomulu-ust { display: flex; align-items: center; gap: 1rem; padding-right: 2rem; }
  .gomulu-baslik { flex: 1; min-width: 0; display: grid; gap: .25rem; justify-items: start; }
  .gomulu-baslik h2 { font-family: var(--baslik-tipi); font-size: 1.375rem; font-weight: 700; line-height: 1.25; color: var(--yazi); overflow-wrap: anywhere; }
  .gomulu-adres { display: inline-flex; align-items: center; gap: .375rem; max-width: 100%; border-radius: var(--kose-0); font-family: var(--mono-tipi); font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); text-align: start; overflow-wrap: anywhere; }
  @media (hover: hover) { .gomulu-adres:hover { color: var(--yazi); } }
  .bilgiler { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: .5rem 1.125rem; }
  .bilgiler li { display: inline-flex; align-items: center; gap: .4375rem; font-size: .875rem; line-height: 1.35; color: var(--yazi); }
  .bilgiler li :global(svg) { flex: none; color: var(--yazi-2); }
  /* Keeps its place until the server has answered · Sunucu yanıtlayana dek yerini tutar */
  .bilgiler .bekler { visibility: hidden; }
  .benzer > button { border-radius: var(--kose-2); width: 100%; display: flex; align-items: center; gap: .75rem; min-height: 3.25rem; padding: .4375rem .625rem .4375rem .875rem; text-align: start; color: var(--yazi); transition: background-color var(--sure-hizli) var(--egri-cikis); }
  .benzer > button > :global(svg) { flex: none; color: var(--yazi-2); }
  @media (hover: hover) { .benzer > button:hover { background: var(--uzerine-2); } }
  .benzer > button:active { background: var(--basili-2); }
  .bolum { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
  .bolum h3 { font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .bos-yazi { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .odalar { list-style: none; margin: 0; padding: .25rem 0; }
  .odalar li { display: flex; align-items: center; gap: .75rem; padding: .4375rem .875rem; }
  .oda-yazi { flex: 1; min-width: 0; display: grid; }
  .oda-yazi > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .oda-yazi b { font-size: .875rem; font-weight: 600; color: var(--yazi); }
  .oda-yazi small { font-size: .8125rem; color: var(--yazi-2); }
  .oda-uye { flex: none; font-size: .75rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .odalar .gerisi { font-size: .8125rem; color: var(--yazi-2); }
  .oniz-ust {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .oniz-kimlik {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 4px;
  }
  .oniz-kimlik strong {
    font-size: .9375rem;
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .oniz-kimlik span {
    font-size: .8125rem;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }
  .oniz-kutu {
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    border-radius: var(--kose-2);
    overflow: hidden;
  }
  .oniz-satir {
    padding: 10px 14px;
    display: grid;
    gap: 4px;
  }
  .oniz-satir + .oniz-satir {
    border-top: 1px solid var(--kenar-ince);
  }
  .oniz-meta {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
  }
  .oniz-meta strong {
    font-size: .8125rem;
    font-weight: 600;
    color: var(--yazi);
  }
  .oniz-meta span {
    font-size: .75rem;
    color: var(--yazi-2);
    flex: none;
  }
  .oniz-satir p {
    font-size: .875rem;
    line-height: 1.4;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }
  .oniz-not {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: .875rem;
    color: var(--yazi-2);
  }
  .oniz-iskelet {
    display: grid;
    gap: 8px;
  }
  .oniz-iskelet .satir-1 {
    height: 14px;
    width: 85%;
    border-radius: var(--kose-0);
  }
  .oniz-iskelet .satir-2 {
    height: 14px;
    width: 60%;
    border-radius: var(--kose-0);
  }
</style>
