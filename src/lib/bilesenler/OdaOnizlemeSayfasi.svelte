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
  import { odaSunucusu, sayiBicimle } from "../kesfet";
  import { panoyaYaz } from "../pano";
  import { goreliZaman } from "../zaman-bicim";
  import Aciklama from "./Aciklama.svelte";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import BosDurum from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    oda,
    kimlik = "",
    yukleniyor = false,
    sorun = null,
    mesgul = false,
    gomulu = false,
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
  const bilgiler = $derived.by(() => {
    if (!oda) return [];
    const b: [string, string][] = [];
    if (oda.uyeSayisi > 0) b.push([t("kesfet.uyeler"), sayi(oda.uyeSayisi)]);
    b.push([t("kesfet.giris"), t(oda.katilim === "acik" ? "kesfet.girisAcik" : oda.katilim === "kapi" ? "kesfet.girisIstek" : "kesfet.girisDavet")]);
    if (!oda.alan && !mesajYukleniyor) b.push([t("kesfet.gecmis"), t(mesajlar.length > 0 ? "kesfet.gecmisAcik" : "kesfet.gecmisKapali")]);
    if (sunucu && gomulu) b.push([t("kesfet.sunucu"), sunucu]);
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
  <section class="bolum">
    <h3>{t("kesfet.hakkinda")}</h3>
    <div class="oniz-kutu">
      <div class="yazi">
        {#if o.konu?.trim()}<Aciklama metin={o.konu} satir={8} />{:else}<p class="bos-yazi">{t("kesfet.aciklamaYok")}</p>{/if}
      </div>
      <dl>
        {#each bilgiler as [ad, deger] (ad)}<div><dt>{ad}</dt><dd>{deger}</dd></div>{/each}
      </dl>
    </div>
  </section>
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
  <div class="oniz-gomulu">
    <button type="button" class="simge-dugme oniz-kapat" aria-label={t("eylem.kapat")} title={t("eylem.kapat")} onclick={() => onkapat?.()}><Ikon ad="kapat" boyut={20} /></button>
    <div class="oniz-gomulu-ic">
      <header class="gomulu-ust">
        <Avatar {harf} mxc={oda.avatarMxc} boyut={72} anahtar={oda.odaId} />
        <div class="gomulu-baslik">
          <h2>{ad}</h2>
          <span class="gomulu-adres">{#if oda.alan}{t("kesfet.alanEtiket")}{adres ? " · " : ""}{/if}{adres ?? ""}</span>
        </div>
      </header>
      <div class="gomulu-eylemler">
        <button
          class="buton {eylem === 'ac' ? 'tonlu' : 'birincil'} gomulu-katil"
          type="button"
          disabled={mesgul || yukleniyor || girilemez(eylem)}
          onclick={() => void onkatil()}
        >
          {#if mesgul}<span class="yuklenme"></span>{/if}
          {dugmeMetin}
        </button>
        <button class="buton cizgili gomulu-kopya" type="button" onclick={() => void adresiKopyala()}>
          <Ikon ad="kopya" boyut={18} />
          {t("oda.adresKopyala")}
        </button>
      </div>
      {#if neden}<p class="oniz-not">{t(neden)}</p>{/if}
      {@render hakkinda(oda)}
      {#if oda.alan}{@render icindekiler()}{:else}{@render sonMesajlar()}{/if}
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
  .oniz-gomulu { position: relative; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 2rem 1.5rem; }
  .oniz-kapat { position: absolute; z-index: 1; top: .5rem; right: .5rem; }
  .oniz-gomulu-ic { width: 100%; max-width: 34rem; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.125rem; }
  .gomulu-ust { display: flex; align-items: center; gap: 1rem; padding-right: 2rem; }
  .gomulu-baslik { flex: 1; min-width: 0; display: grid; gap: .25rem; }
  .gomulu-baslik h2 { font-family: var(--baslik-tipi); font-size: 1.375rem; font-weight: 700; line-height: 1.25; color: var(--yazi); overflow-wrap: anywhere; }
  .gomulu-adres { font-size: .875rem; line-height: 1.35; color: var(--yazi-2); overflow-wrap: anywhere; }
  .gomulu-eylemler { display: flex; flex-wrap: wrap; gap: .5rem; }
  .gomulu-eylemler > .buton { width: auto; min-height: 44px; }
  .gomulu-katil { flex: 1 1 9rem; }
  .gomulu-kopya { flex: 0 1 auto; }
  .bolum { display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
  .bolum h3 { font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .yazi { padding: .75rem .875rem; }
  .bos-yazi { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  dl { margin: 0; padding: .375rem .875rem; border-top: 1px solid var(--kenar-ince); }
  dl > div { display: flex; align-items: baseline; justify-content: space-between; gap: 1rem; padding: .3125rem 0; font-size: .875rem; line-height: 1.4; }
  dt { flex: none; color: var(--yazi-2); }
  dd { margin: 0; min-width: 0; color: var(--yazi); text-align: end; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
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
    border-radius: .75rem;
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
    border-radius: 6px;
  }
  .oniz-iskelet .satir-2 {
    height: 14px;
    width: 60%;
    border-radius: 6px;
  }
</style>
