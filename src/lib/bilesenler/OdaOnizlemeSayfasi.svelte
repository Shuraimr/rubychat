<!--
  Room / space preview: modal sheet (AltSayfa) on phones & Matrix links, or embedded in the desktop room column (`gomulu`)
  when browsing the Explore section. Shows avatar, name, alias, chips, topic, Join / Copy actions and recent cached messages.
  Oda / alan önizleme: telefonlarda ve Matrix bağlantılarında alt sayfa (AltSayfa), Keşfet bölümünde masaüstü oda sütununda
  gömülü (`gomulu`). Avatar, ad, takma ad, çipler, konu, Katıl / Kopyala düğmeleri ve son mesajları gösterir.
-->
<script lang="ts">
  import { odaOnizleme } from "../api/komutlar";
  import type { BulunanOda, OnizlemeMesaji } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import type { OnizlemeSorunu } from "../durum/matrisBaglanti.svelte";
  import { girilemez, GIRIS_METNI, GIRIS_NEDENI, odaEylemi } from "../durum/odayaGir.svelte";
  import { t } from "../i18n";
  import { panoyaYaz } from "../pano";
  import { goreliZaman } from "../zaman-bicim";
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

  const sayi = (n: number) => new Intl.NumberFormat(undefined, { notation: n >= 10000 ? "compact" : "standard" }).format(n);
  const ad = $derived(oda ? (oda.ad ?? oda.adres ?? oda.odaId) : kimlik);
  const harf = $derived(ad.replace(/^[#!]/, "").slice(0, 1).toUpperCase() || "#");
  /** Left out when it already stands as the name · Zaten ad olarak yazıyorsa çıkarılır */
  const adres = $derived.by(() => {
    const a = oda?.adres ?? (kimlik.startsWith("#") ? kimlik : null);
    return a === ad ? null : a;
  });
  /** The server may not know how many are inside · Sunucu içeride kaç kişi olduğunu bilmeyebilir */
  const uyeMetin = $derived(oda && oda.uyeSayisi > 0 ? t("kesfet.uye", { n: sayi(oda.uyeSayisi) }) : null);
  const eylem = $derived(oda ? odaEylemi(oda) : "katil");
  const dugmeMetin = $derived(t(GIRIS_METNI[eylem]));
  const neden = $derived(GIRIS_NEDENI[eylem]);
  const girisCipi = $derived(t(oda?.katilim === "acik" ? "kesfet.herkeseAcik" : oda?.katilim === "kapi" ? "istek.gonderBaslik" : "giris.kapali"));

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

{#if gomulu && oda}
  <div class="oniz-gomulu">
    <div class="oniz-gomulu-ic">
      <Avatar {harf} mxc={oda.avatarMxc} boyut={80} anahtar={oda.odaId} />
      <div class="gomulu-baslik">
        <h2>{ad}</h2>
        {#if adres}
          <span class="gomulu-adres">{adres}</span>
        {/if}
      </div>

      <div class="gomulu-cipler">
        {#if uyeMetin}<span class="cip">{uyeMetin}</span>{/if}
        <span class="cip">{girisCipi}</span>
        {#if oda.alan}
          <span class="cip">{t("kesfet.alanEtiket")}</span>
        {:else if mesajlar.length > 0}
          <span class="cip">{t("kesfet.gecmisGorulur")}</span>
        {/if}
      </div>

      {#if oda.konu}
        <p class="gomulu-konu">{oda.konu}</p>
      {/if}
      {#if neden}<p class="oniz-not">{t(neden)}</p>{/if}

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
        <button
          class="buton cizgili gomulu-kopya"
          type="button"
          aria-label={t("bilgi.adres")}
          title={t("bilgi.adres")}
          onclick={() => void adresiKopyala()}
        >
          <Ikon ad="kopya" boyut={18} />
          {t("menu.kopyala")}
        </button>
      </div>

      {#if !oda.alan}
        {#if mesajYukleniyor}
          {#if mesajIskelet}
            <div class="oniz-iskelet gomulu-iskelet" aria-hidden="true">
              <div class="parilti satir-1"></div>
              <div class="parilti satir-2"></div>
            </div>
          {/if}
        {:else if mesajlar.length > 0}
          <section class="oniz-mesajlar gomulu-mesajlar">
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
        {:else}
          <p class="oniz-not">{t("kesfet.onizlemeKapali")}</p>
        {/if}
      {/if}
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
          <span>{[oda.alan && t("kesfet.alanEtiket"), uyeMetin, girisCipi].filter(Boolean).join(" · ")}</span>
        </div>
      </div>

      {#if oda.konu}
        <p class="oniz-konu">{oda.konu}</p>
      {/if}
      {#if neden}<p class="oniz-not">{t(neden)}</p>{/if}

      {#if !oda.alan}
        {#if mesajYukleniyor}
          {#if mesajIskelet}
            <div class="oniz-iskelet" aria-hidden="true">
              <div class="parilti satir-1"></div>
              <div class="parilti satir-2"></div>
            </div>
          {/if}
        {:else if mesajlar.length > 0}
          <section class="oniz-mesajlar">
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
        {:else}
          <p class="oniz-not">{t("kesfet.onizlemeKapali")}</p>
        {/if}
      {/if}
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
  .oniz-gomulu {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    justify-content: center;
    padding: 32px 24px;
  }
  .oniz-gomulu-ic {
    width: 100%;
    max-width: 520px;
    margin: auto 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 16px;
  }
  .gomulu-baslik {
    display: grid;
    gap: 4px;
    justify-items: center;
    max-width: 100%;
  }
  .gomulu-baslik h2 {
    font-family: var(--baslik-tipi);
    font-size: 1.5rem;
    font-weight: 700;
    line-height: 1.25;
    color: var(--yazi);
    overflow-wrap: anywhere;
  }
  .gomulu-adres {
    font-family: var(--mono-tipi);
    font-size: .875rem;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }
  .gomulu-cipler {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .gomulu-konu {
    font-size: .9375rem;
    line-height: 1.55;
    color: var(--yazi-2);
    max-width: 46ch;
    overflow-wrap: anywhere;
  }
  .gomulu-eylemler {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
    width: 100%;
  }
  .gomulu-katil,
  .gomulu-kopya {
    width: auto;
    min-height: 44px;
    white-space: nowrap;
  }
  .gomulu-katil {
    min-width: 140px;
    padding: 0 24px;
  }
  .gomulu-kopya {
    padding: 0 18px;
  }
  .gomulu-mesajlar {
    width: 100%;
    text-align: left;
    margin-top: 8px;
  }
  .gomulu-iskelet {
    width: 100%;
    margin-top: 8px;
  }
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
  .oniz-konu {
    font-size: .9375rem;
    line-height: 1.5;
    color: var(--yazi);
    overflow-wrap: anywhere;
  }
  .oniz-mesajlar {
    display: grid;
    gap: 8px;
  }
  .oniz-mesajlar h3 {
    font-family: var(--yazi-tipi);
    font-size: .8125rem;
    font-weight: 600;
    color: var(--yazi-2);
  }
  .oniz-kutu {
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    border-radius: 16px;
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
