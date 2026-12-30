<!--
  The inside of a media bubble:
  - Photos: thumbnail first (full resolution opens in Goruntuleyici), smart aspect-ratio sizing with zero blur filter.
  - Videos: our unified inline <Oynatici kip="satirici"> (lightweight poster until played; expands seamlessly into Goruntuleyici
    preserving currentTime; pauses and releases memory when scrolled off-screen; download button in controls).
  - Audio / voice notes: our unified compact <Oynatici tur="ses"> (play/pause, waveform bar, duration, speed, download).
  - Other files: clean download card. Uploading local echoes show the progress ring with cancel.
  Medya balonunun içi:
  - Fotoğraflar: önce küçük resim (tam çözünürlük Goruntuleyici'de açılır), akıllı en-boy oranı boyutlaması, blur filtresi yok.
  - Videolar: ortak satır içi <Oynatici kip="satirici"> (oynatılana dek hafif poster; geçen süreyi koruyarak Goruntuleyici'ye büyür;
    görünüm dışına çıkınca durur ve belleği bırakır; denetimlerde indir düğmesi).
  - Ses / sesli mesajlar: aynı dilde küçük <Oynatici tur="ses"> (oynat/duraklat, dalga çubuğu, süre, hız, indir).
  - Diğer dosyalar: indirme kartı. Yüklenen yerel yankılar iptalli ilerleme halkası gösterir.
-->
<script lang="ts" module>
  export { medyaDosyaIndir } from "./video";

  /** Pictures already shown once: coming back to a room must not fade them in again · Bir kez gösterilmiş resimler: odaya dönünce yeniden belirerek gelmemeli */
  const gorulenler = new Set<string>();
</script>

<script lang="ts">
  import { untrack, type Snippet } from "svelte";
  import { medyaGonderimiIptal } from "../api/komutlar";
  import type { ZamanOgesi } from "../api/tipler";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { dosyaBakisi } from "../dosyabak/durum.svelte";
  import { bakilabilirMi, dosyaKaynagi } from "../dosyabak/kaynak";
  import { t, yerel } from "../i18n";
  import TembelKatman from "../bilesenler/TembelKatman.svelte";
  import { calmaUrl } from "./calma.svelte";
  import IlerlemeHalkasi from "./IlerlemeHalkasi.svelte";
  import { boyutYaz, m } from "./metin";
  import Oynatici from "./Oynatici.svelte";
  import { medyaKutuOlcusu, sesMedyasiMi } from "./oynatici";
  import { medyaUrl } from "./url";
  import { medyaDosyaIndir } from "./video";

  /** `aciklama`: the caption, drawn by the bubble as it draws any message · `aciklama`: açıklama; balon onu her mesajı çizdiği gibi çizer */
  let { oge, aciklama }: { oge: ZamanOgesi; aciklama: Snippet } = $props();

  const md = $derived(oge.medya);
  const resim = $derived(md?.tur === "resim");
  const video = $derived(md?.tur === "video");
  const ses = $derived(md ? sesMedyasiMi(md) : false);
  // Thumbnail first; a plain image without one falls back to the file itself. · Önce küçük resim; küçük resmi olmayan düz resim dosyanın kendisine düşer.
  const kucukSrc = $derived(md ? (md.kucukId ? medyaUrl(md.kucukId) : md.tur === "resim" ? medyaUrl(md.kaynakId) : null) : null);

  // Natural dimensions locked once per media source so unknown / mismatched aspect ratios update cleanly without repeated jumps.
  // Doğal ölçüler kaynak başına bir kez kilitlenir; bilinmeyen veya tutarsız oranlar tekrarlı zıplama olmadan tek seferde güncellenir.
  let dogal = $state<{ kaynak: string; g: number; y: number } | null>(null);
  const gecerliDogal = $derived(dogal && md && dogal.kaynak === md.kaynakId ? dogal : null);
  const vektor = $derived(md?.mime === "image/svg+xml");

  const kutu = $derived.by(() => {
    const kaynakG = resim ? (gecerliDogal?.g ?? md?.genislik ?? null) : (md?.genislik || gecerliDogal?.g || null);
    const kaynakY = resim ? (gecerliDogal?.y ?? md?.yukseklik ?? null) : (md?.yukseklik || gecerliDogal?.y || null);
    return medyaKutuOlcusu(video ? "video" : "resim", kaynakG, kaynakY, vektor);
  });

  function resimYuklendi(e: Event) {
    const i = e.currentTarget as HTMLImageElement;
    if (md && !gecerliDogal && i.naturalWidth > 0 && i.naturalHeight > 0) {
      const olayOrani = md.genislik && md.yukseklik ? md.genislik / md.yukseklik : 0;
      const gercek = i.naturalWidth / i.naturalHeight;
      // Update once when Matrix info.w/h is absent or disagrees with the decoded image (e.g. EXIF orientation mismatch).
      // Matrix info.w/h yoksa ya da çözülen görselle uyuşmuyorsa (ör. EXIF yön farkı) bir kez güncelle.
      if (!olayOrani || Math.abs(olayOrani - gercek) > 0.02 * gercek) {
        dogal = { kaynak: md.kaynakId, g: i.naturalWidth, y: i.naturalHeight };
      }
    }
    if (kucukSrc) gorulenler.add(kucukSrc);
    yuklendi = true;
  }

  function videoBoyutGeldi(g: number, y: number) {
    if (!md || gecerliDogal || (md.genislik && md.yukseklik)) return;
    if (g > 0 && y > 0) {
      dogal = { kaynak: md.kaynakId, g, y };
    }
  }

  let yuklendi = $state(untrack(() => !!kucukSrc && gorulenler.has(kucukSrc)));
  let hatali = $state(false);
  let gorAcik = $state(false);
  let gorBaslangicZamani = $state(0);
  let indiriliyor = $state(false);

  const oran = $derived(md?.ilerleme && md.ilerleme.toplam > 0 ? Math.min(1, md.ilerleme.gecerli / md.ilerleme.toplam) : null);
  const yukleniyor = $derived(!!md?.ilerleme);

  function iptalEt() {
    if (zaman.bilgi) void medyaGonderimiIptal(zaman.bilgi.id, oge.id).catch(() => {});
  }

  async function indir(e?: Event) {
    e?.stopPropagation();
    if (!md || indiriliyor) return;
    await medyaDosyaIndir(md.kaynakId, (durum) => (indiriliyor = durum), md.dosyaAdi);
  }

  const dosyaBoyutu = $derived(md?.boyut ? boyutYaz(md.boyut) : m("dosya"));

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
      style:width={kutu.genislik}
      style:aspect-ratio={kutu.oran}
      style:min-height={kutu.minYukseklik}
      style:max-height={kutu.maksYukseklik}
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
          class:kapla={kutu.kapla && !vektor}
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
    <div
      class="video-sar"
      style:width={kutu.genislik}
      style:aspect-ratio={kutu.oran}
      style:min-height={kutu.minYukseklik}
      style:max-height={kutu.maksYukseklik}
    >
      {#if yukleniyor}
        <div class="kutu video-yuk">
          {#if kucukSrc && !hatali}
            <img
              src={kucukSrc}
              alt={md.dosyaAdi}
              class:hazir={yuklendi}
              class:kapla={kutu.kapla}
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
          src={calmaUrl(md.kaynakId)}
          poster={kucukSrc}
          dosyaAdi={md.dosyaAdi}
          sureBilgisi={md.sureMs ? md.sureMs / 1000 : null}
          anahtar={md.kaynakId}
          kapla={kutu.kapla}
          {indiriliyor}
          onTamEkran={tamEkranAc}
          onIndir={() => void indir()}
          onBoyut={videoBoyutGeldi}
        />
      {/if}
    </div>
  {:else if ses && !yukleniyor}
    <Oynatici
      tur="ses"
      kip="satirici"
      src={calmaUrl(md.kaynakId)}
      dosyaAdi={md.dosyaAdi}
      sureBilgisi={md.sureMs ? md.sureMs / 1000 : null}
      anahtar={md.kaynakId}
      {indiriliyor}
      onIndir={() => void indir()}
    />
  {:else}
    <div class="dosya">
      {#snippet bilgi(alt: string)}
        <span class="dosya-ikon"><Ikon ad="dosya" boyut={24} /></span>
        <span class="dosya-metin">
          <span class="dosya-ad">{md.dosyaAdi}</span>
          <span class="dosya-alt">{alt}</span>
        </span>
      {/snippet}
      {#if tercihler.d.dosyaBakisi && bakilabilirMi(md)}
        <button type="button" class="bak" onclick={() => dosyaBakisi.ac(dosyaKaynagi(md))}>{@render bilgi(`${dosyaBoyutu} · ${t("dosyabak.ac")}`)}</button>
      {:else}
        {@render bilgi(dosyaBoyutu)}
      {/if}
      {#if yukleniyor}
        <IlerlemeHalkasi {oran} iptal={iptalEt} />
      {:else}
        <button
          type="button"
          class="indir"
          disabled={indiriliyor}
          aria-busy={indiriliyor}
          onclick={indir}
          aria-label={indiriliyor ? t("medya.indiriliyor") : m("indir")}
        >
          {#if indiriliyor}
            <span class="yuklenme indir-yuklenme" aria-hidden="true"></span>
          {:else}
            <Ikon ad="indir" boyut={20} />
          {/if}
        </button>
      {/if}
    </div>
  {/if}
  {#if oge.metin}<div class="aciklama">{@render aciklama()}</div>{/if}
  {#if gorAcik}
    <TembelKatman
      ad="goruntuleyici"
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
    --medya-r: var(--medya-kose, var(--kose-2));
    position: relative;
    display: block;
    max-width: 100%;
    border-radius: var(--medya-r);
  }
  /* At the top of the bubble (no name or quote above it) each corner follows the bubble's own · Balonun tepesindeyken (üstünde ad ya da alıntı yokken) her köşe balonunkini izler */
  .kutu:first-child,
  .video-sar:first-child {
    --medya-r: var(--medya-sol, var(--medya-kose, var(--kose-2))) var(--medya-sag, var(--medya-kose, var(--kose-2))) var(--medya-kose, var(--kose-2)) var(--medya-kose, var(--kose-2));
  }
  .kutu {
    overflow: hidden;
    padding: 0;
    border: 0;
    background: var(--yuzey-3);
    color: var(--yazi);
    cursor: pointer;
  }
  /* Fill the aspect-ratio box absolutely so WebKitGTK/WebView2 never collapse height: 100% children. */
  /* WebKitGTK/WebView2'de aspect-ratio kutusundaki height: 100% çocuklar çökmesin diye mutlak konumla doldur. */
  .video-sar > :global(.video-oynatici),
  .video-yuk {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .video-yuk {
    cursor: default;
  }
  .kutu img {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
    opacity: 0;
    transition: opacity var(--sure-orta) var(--egri-cikis);
  }
  .kutu img.hazir {
    opacity: 1;
  }
  /* Mild cover crop with upper-center focus keeps portraits framed without cutting off faces. */
  /* Üst-orta odaklı hafif cover kırpması dikey görselleri yüzleri kesmeden çerçeveler. */
  .kutu img.kapla {
    object-fit: cover;
    object-position: center 30%;
  }
  /* Keep dark-ink SVG drawings readable in dark themes using only theme variables.
     Koyu çizgili SVG çizimlerini yalnızca tema değişkenleriyle koyu temada okunur tut. */
  .kutu img.vektor {
    object-fit: contain;
    background: var(--yazi);
  }
  :global([data-tema="acik"]) .kutu img.vektor {
    background: var(--yuzey-2);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) .kutu img.vektor {
      background: var(--yuzey-2);
    }
  }
  /* Uploading local echo uses opacity + translucent scrim (never expensive filter: blur on phones).
     Yüklenen yerel yankı saydamlık + yarı saydam perde kullanır (telefonda pahalı filter: blur yok). */
  .kutu img.hazir.soluk-yuk {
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
    border-radius: var(--kose-1);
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
  .bak {
    flex: 1;
    min-width: 0;
    min-height: 52px;
    display: flex;
    align-items: center;
    gap: 12px;
    border-radius: var(--kose-2);
    text-align: left;
    color: inherit;
  }
  .dosya-ikon {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: var(--kose-2);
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
    border-radius: var(--kose-2);
    border: 0;
    display: grid;
    place-items: center;
    background: var(--yuzey-3);
    color: var(--yazi);
    cursor: pointer;
  }
  .indir:disabled {
    opacity: 0.6;
    cursor: default;
  }
  .indir-yuklenme {
    width: 18px;
    height: 18px;
  }
  .aciklama {
    margin: 6px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
