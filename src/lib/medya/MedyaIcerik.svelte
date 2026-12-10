<!--
  The inside of a media bubble:
  - Photos: thumbnail first (full resolution opens in Goruntuleyici), aspect-ratio fitted with zero blur filter.
  - Videos: our unified inline <Oynatici kip="satirici"> (lightweight poster until played; expands seamlessly into Goruntuleyici
    preserving currentTime; pauses and releases memory when scrolled off-screen).
  - Audio / voice notes: our unified compact <Oynatici tur="ses"> (play/pause, waveform bar, duration, speed, download).
  - Other files: clean download card. Uploading local echoes show the progress ring with cancel.
  Medya balonunun içi:
  - Fotoğraflar: önce küçük resim (tam çözünürlük Goruntuleyici'de açılır), oran korunur, blur filtresi yok.
  - Videolar: ortak satır içi <Oynatici kip="satirici"> (oynatılana dek hafif poster; geçen süreyi koruyarak Goruntuleyici'ye büyür;
    görünüm dışına çıkınca durur ve belleği bırakır).
  - Ses / sesli mesajlar: aynı dilde küçük <Oynatici tur="ses"> (oynat/duraklat, dalga çubuğu, süre, hız, indir).
  - Diğer dosyalar: indirme kartı. Yüklenen yerel yankılar iptalli ilerleme halkası gösterir.
-->
<script lang="ts" module>
  import { medyaKaydet } from "../api/komutlar";
  import { bildirim } from "../durum/bildirim.svelte";
  import { m } from "./metin";

  /** Downloads a received media file to Downloads / gallery and shows the result toast; shared with MedyaDosyalar. */
  /** Alınan medya dosyasını İndirilenler / galeriye kaydeder ve sonuç bildirimini gösterir; MedyaDosyalar ile paylaşılır. */
  export async function medyaDosyaIndir(kaynakId: string): Promise<void> {
    try {
      const ad = await medyaKaydet(kaynakId);
      bildirim.goster(m("kaydedildi", { ad: ad.split("/").pop() ?? ad }), 3500, { tur: "tamam" });
    } catch {
      bildirim.goster(m("kaydedilemedi"), 4000, { tur: "hata" });
    }
  }
</script>

<script lang="ts">
  import { medyaGonderimiIptal } from "../api/komutlar";
  import type { ZamanOgesi } from "../api/tipler";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { yerel } from "../i18n";
  import Goruntuleyici from "./Goruntuleyici.svelte";
  import IlerlemeHalkasi from "./IlerlemeHalkasi.svelte";
  import { boyutYaz } from "./metin";
  import Oynatici from "./Oynatici.svelte";
  import { sesMedyasiMi } from "./oynatici";
  import { medyaUrl } from "./url";

  let { oge }: { oge: ZamanOgesi } = $props();

  const md = $derived(oge.medya);
  const resim = $derived(md?.tur === "resim");
  const video = $derived(md?.tur === "video");
  const ses = $derived(md ? sesMedyasiMi(md) : false);
  // Thumbnail first; a plain image without one falls back to the file itself. · Önce küçük resim; küçük resmi olmayan düz resim dosyanın kendisine düşer.
  const kucukSrc = $derived(md ? (md.kucukId ? medyaUrl(md.kucukId) : md.tur === "resim" ? medyaUrl(md.kaynakId) : null) : null);

  // Box size: fitted into 280 × 340 px (videos get at least 240 × 150 px so controls never crowd on narrow phones).
  // Kutu boyutu: 280 × 340 px'e sığar (videolar en az 240 × 150 px olur, böylece denetimler dar telefonlarda sıkışmaz).
  let dogal = $state<{ g: number; y: number } | null>(null);
  const resimG = $derived(dogal?.g || md?.genislik || 0);
  const resimY = $derived(dogal?.y || md?.yukseklik || 0);
  const kutu = $derived.by(() => {
    const maksG = video ? 288 : 260;
    const maksY = 340;
    const minG = video ? 240 : 120;
    const minY = video ? 150 : 80;
    if (!resimG || !resimY) return { g: maksG, y: video ? 176 : 180 };
    const s = Math.min(maksG / resimG, maksY / resimY, md?.mime === "image/svg+xml" ? Infinity : 2);
    return { g: Math.max(minG, Math.round(resimG * s)), y: Math.max(minY, Math.round(resimY * s)) };
  });
  const sigdir = $derived(!resimG || !resimY || Math.abs(kutu.g / kutu.y - resimG / resimY) > 0.03 * (resimG / resimY));
  const vektor = $derived(md?.mime === "image/svg+xml");

  function resimYuklendi(e: Event) {
    const i = e.currentTarget as HTMLImageElement;
    if (i.naturalWidth && i.naturalHeight) {
      const olayOrani = md?.genislik && md.yukseklik ? md.genislik / md.yukseklik : 0;
      const gercek = i.naturalWidth / i.naturalHeight;
      if (!olayOrani || Math.abs(olayOrani - gercek) > 0.02 * gercek) dogal = { g: i.naturalWidth, y: i.naturalHeight };
    }
    yuklendi = true;
  }

  let yuklendi = $state(false);
  let hatali = $state(false);
  let gorAcik = $state(false);
  let gorBaslangicZamani = $state(0);

  const oran = $derived(md?.ilerleme && md.ilerleme.toplam > 0 ? Math.min(1, md.ilerleme.gecerli / md.ilerleme.toplam) : null);
  const yukleniyor = $derived(!!md?.ilerleme);

  function iptalEt() {
    if (zaman.bilgi) void medyaGonderimiIptal(zaman.bilgi.id, oge.id).catch(() => {});
  }

  async function indir(e?: Event) {
    e?.stopPropagation();
    if (!md) return;
    await medyaDosyaIndir(md.kaynakId);
  }

  function tamEkranAc(gecerliZaman = 0) {
    gorBaslangicZamani = gecerliZaman;
    gorAcik = true;
  }
</script>

{#if md}
  {#if resim}
    <button
      type="button"
      class="kutu"
      style:width="{kutu.g}px"
      style:height="{kutu.y}px"
      onclick={() => tamEkranAc(0)}
      aria-label={m("gorsel")}
    >
      {#if kucukSrc && !hatali}
        <img
          src={kucukSrc}
          alt={md.dosyaAdi}
          loading="lazy"
          decoding="async"
          class:hazir={yuklendi}
          class:soluk-yuk={yukleniyor}
          class:sigdir
          class:vektor
          draggable="false"
          onload={resimYuklendi}
          onerror={() => (hatali = true)}
        />
      {/if}
      {#if hatali}<span class="yedek"><Ikon ad="galeri" boyut={28} /></span>{/if}
      {#if yukleniyor}
        <span class="katman">
          <IlerlemeHalkasi {oran} iptal={iptalEt} />
          <span class="durum">
            {#if md.ilerleme && md.ilerleme.toplam > 0}
              {m("yukleniyor", {
                gecerli: (md.ilerleme.gecerli / 1048576).toLocaleString(yerel, { maximumFractionDigits: 2 }),
                toplam: (md.ilerleme.toplam / 1048576).toLocaleString(yerel, { maximumFractionDigits: 2 }),
              })}
            {:else}
              {m("yukleniyorKisa")}
            {/if}
          </span>
        </span>
      {/if}
    </button>
  {:else if video}
    <div class="video-sar" style:width="{kutu.g}px" style:height="{kutu.y}px">
      {#if yukleniyor}
        <div class="kutu video-yuk">
          {#if kucukSrc && !hatali}
            <img
              src={kucukSrc}
              alt={md.dosyaAdi}
              class:hazir={yuklendi}
              class="soluk-yuk"
              draggable="false"
              onload={resimYuklendi}
              onerror={() => (hatali = true)}
            />
          {/if}
          <span class="katman">
            <IlerlemeHalkasi {oran} iptal={iptalEt} />
            <span class="durum">
              {#if md.ilerleme && md.ilerleme.toplam > 0}
                {m("yukleniyor", {
                  gecerli: (md.ilerleme.gecerli / 1048576).toLocaleString(yerel, { maximumFractionDigits: 2 }),
                  toplam: (md.ilerleme.toplam / 1048576).toLocaleString(yerel, { maximumFractionDigits: 2 }),
                })}
              {:else}
                {m("yukleniyorKisa")}
              {/if}
            </span>
          </span>
        </div>
      {:else}
        <Oynatici
          tur="video"
          kip="satirici"
          src={medyaUrl(md.kaynakId)}
          poster={kucukSrc}
          dosyaAdi={md.dosyaAdi}
          sureBilgisi={md.sureMs ? md.sureMs / 1000 : null}
          anahtar={md.kaynakId}
          onTamEkran={tamEkranAc}
        />
      {/if}
    </div>
  {:else if ses && !yukleniyor}
    <Oynatici
      tur="ses"
      kip="satirici"
      src={medyaUrl(md.kaynakId)}
      dosyaAdi={md.dosyaAdi}
      sureBilgisi={md.sureMs ? md.sureMs / 1000 : null}
      anahtar={md.kaynakId}
      onIndir={() => void indir()}
    />
  {:else}
    <div class="dosya">
      <span class="dosya-ikon"><Ikon ad="dosya" boyut={24} /></span>
      <span class="dosya-metin">
        <span class="dosya-ad">{md.dosyaAdi}</span>
        <span class="dosya-alt">{md.boyut ? boyutYaz(md.boyut) : m("dosya")}</span>
      </span>
      {#if yukleniyor}
        <IlerlemeHalkasi {oran} iptal={iptalEt} />
      {:else}
        <button type="button" class="indir" onclick={indir} aria-label={m("indir")}><Ikon ad="indir" boyut={20} /></button>
      {/if}
    </div>
  {/if}
  {#if oge.metin}<p class="aciklama">{oge.metin}</p>{/if}
  {#if gorAcik}
    <Goruntuleyici
      baslangicId={oge.id}
      baslangicZamani={gorBaslangicZamani}
      onkapat={() => {
        gorAcik = false;
        gorBaslangicZamani = 0;
      }}
    />
  {/if}
{:else if oge.metin}
  <span>{oge.metin}</span>
{/if}

<style>
  .kutu,
  .video-sar {
    position: relative;
    display: block;
    max-width: 100%;
    border-radius: 12px;
    overflow: hidden;
  }
  .kutu {
    padding: 0;
    border: 0;
    background: var(--yuzey-3);
    color: var(--yazi);
    cursor: pointer;
  }
  .video-yuk {
    width: 100%;
    height: 100%;
    cursor: default;
  }
  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
    opacity: 0;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  img.hazir {
    opacity: 1;
  }
  img.sigdir {
    object-fit: contain;
  }
  /* Keep dark-ink SVG drawings readable in dark themes using only theme variables.
     Koyu çizgili SVG çizimlerini yalnızca tema değişkenleriyle koyu temada okunur tut. */
  img.vektor {
    object-fit: contain;
    background: var(--yazi);
  }
  :global([data-tema="acik"]) img.vektor {
    background: var(--yuzey-2);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) img.vektor {
      background: var(--yuzey-2);
    }
  }
  /* Uploading local echo uses opacity + translucent scrim (never expensive filter: blur on phones).
     Yüklenen yerel yankı saydamlık + yarı saydam perde kullanır (telefonda pahalı filter: blur yok). */
  img.hazir.soluk-yuk {
    opacity: 0.45;
  }
  .yedek {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--yazi-2);
  }
  .katman {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    background: color-mix(in srgb, var(--zemin) 48%, transparent);
  }
  .durum {
    padding: 2px 8px;
    border-radius: 8px;
    background: var(--zemin);
    color: var(--yazi);
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }
  .dosya {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 200px;
    max-width: min(280px, 100%);
    min-height: 52px;
  }
  .dosya-ikon {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    display: grid;
    place-items: center;
    background: var(--yuzey-3);
    color: var(--vurgu);
  }
  .dosya-metin {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .dosya-ad {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }
  .dosya-alt {
    font-size: 0.75rem;
    color: var(--yazi-2);
  }
  .indir {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 12px;
    border: 0;
    display: grid;
    place-items: center;
    background: var(--yuzey-3);
    color: var(--yazi);
    cursor: pointer;
  }
  .aciklama {
    margin: 6px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
