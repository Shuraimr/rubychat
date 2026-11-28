<!--
  Room Info › Media and files screen (Figma 10 · 42:502): three-tab segmented gallery (Media, Files, Links)
  grouped by month, lazy-loaded per tab with infinite scroll and full-screen viewer integration.
  Oda bilgisi › Medya ve dosyalar ekranı (Figma 10 · 42:502): aya göre gruplanmış üç sekmeli galeri
  (Medya, Dosyalar, Bağlantılar); her sekme ilk açılışta yüklenir, sonsuz kaydırma ve görüntüleyici ile çalışır.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { odaGalerisi } from "../api/komutlar";
  import type { GaleriOgesi, GaleriTuru, Hata, ZamanOgesi } from "../api/tipler";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t, yerel, type Anahtar as I18nAnahtar } from "../i18n";
  import Goruntuleyici from "../medya/Goruntuleyici.svelte";
  import { medyaDosyaIndir } from "../medya/MedyaIcerik.svelte";
  import { boyutYaz, m, sureYaz } from "../medya/metin";
  import { medyaUrl } from "../medya/url";

  let { odaId, onkapat }: { odaId: string; onkapat: () => void } = $props();
  const buOda = untrack(() => odaId);

  interface SekmeDurumu {
    ogeler: GaleriOgesi[];
    sonraki: string | null;
    basladi: boolean;
    /** True only after the backend reports `sonraki === null` (full history scanned). · Yalnızca arka uç `sonraki === null` dönünce true (tüm geçmiş tarandı). */
    tamamlandi: boolean;
    yukleniyor: boolean;
    dahaYukleniyor: boolean;
    hata: Hata | null;
  }

  interface AyGrubu {
    anahtar: string;
    baslik: string;
    ogeler: GaleriOgesi[];
  }

  const bosSekme = (): SekmeDurumu => ({
    ogeler: [],
    sonraki: null,
    basladi: false,
    tamamlandi: false,
    yukleniyor: false,
    dahaYukleniyor: false,
    hata: null,
  });

  const SEKMELER: { id: GaleriTuru; etiket: I18nAnahtar }[] = [
    { id: "medya", etiket: "odaBilgi.medyaSekmeMedya" },
    { id: "dosya", etiket: "odaBilgi.medyaSekmeDosya" },
    { id: "baglanti", etiket: "odaBilgi.medyaSekmeBaglanti" },
  ];

  let katman = 0;
  let kenar = $state(false);
  let aktif = $state<GaleriTuru>("medya");
  let sekmeler = $state<Record<GaleriTuru, SekmeDurumu>>({
    medya: bosSekme(),
    dosya: bosSekme(),
    baglanti: bosSekme(),
  });
  let hataliGorseller = $state<Record<string, boolean>>({});
  let gorAcikId = $state<string | null>(null);
  let iskeletZamani = $state(false);
  let icerikEl = $state<HTMLDivElement | undefined>(undefined);
  let gozcuEl = $state<HTMLDivElement | undefined>(undefined);

  const istekSayaci: Record<GaleriTuru, number> = { medya: 0, dosya: 0, baglanti: 0 };

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    void yukle("medya");
  });
  onDestroy(() => {
    if (katman) gezinme.katmanBirak(katman);
  });

  const mevcut = $derived(sekmeler[aktif]);
  const ilkYukleme = $derived(mevcut.yukleniyor && mevcut.ogeler.length === 0);

  // Delay shimmer skeletons by 400 ms so fast responses do not flash.
  // Hızlı yanıtlarda yanıp sönme olmaması için parıltı iskeletini 400 ms geciktir.
  $effect(() => {
    if (!ilkYukleme) {
      iskeletZamani = false;
      return;
    }
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  // Trigger the next page 600 px before the end of the scroll list while `sonraki` is present.
  // `sonraki` varken listenin sonundan 600 px önce bir sonraki sayfayı yükle.
  $effect(() => {
    const kok = icerikEl;
    const hedef = gozcuEl;
    const tur = aktif;
    const d = sekmeler[tur];
    if (!kok || !hedef || !d.sonraki || d.yukleniyor || d.dahaYukleniyor) return;
    const io = new IntersectionObserver(
      (girdiler) => {
        if (girdiler.some((g) => g.isIntersecting)) {
          void dahaYukle(tur);
        }
      },
      { root: kok, rootMargin: "0px 0px 600px 0px" },
    );
    io.observe(hedef);
    return () => io.disconnect();
  });

  function hataMetni(e: Hata): string {
    return e.tur !== "diger" ? t(`hata.${e.tur}` as I18nAnahtar) : e.mesaj || t("hata.diger");
  }

  async function yukle(tur: GaleriTuru) {
    const d = sekmeler[tur];
    const bu = ++istekSayaci[tur];
    d.basladi = true;
    d.yukleniyor = true;
    d.hata = null;
    try {
      const sayfa = await odaGalerisi(buOda, tur, null);
      if (bu !== istekSayaci[tur]) return;
      d.ogeler = sayfa.ogeler;
      d.sonraki = sayfa.sonraki;
      d.tamamlandi = sayfa.sonraki === null;
    } catch (e) {
      if (bu !== istekSayaci[tur]) return;
      d.hata = e as Hata;
    } finally {
      if (bu === istekSayaci[tur]) d.yukleniyor = false;
    }
  }

  async function dahaYukle(tur: GaleriTuru) {
    const d = sekmeler[tur];
    if (d.yukleniyor || d.dahaYukleniyor || !d.sonraki) return;
    const bu = ++istekSayaci[tur];
    const imlec = d.sonraki;
    d.dahaYukleniyor = true;
    try {
      const sayfa = await odaGalerisi(buOda, tur, imlec);
      if (bu !== istekSayaci[tur]) return;
      d.ogeler = [...d.ogeler, ...sayfa.ogeler];
      d.sonraki = sayfa.sonraki;
      d.tamamlandi = sayfa.sonraki === null;
    } catch (e) {
      if (bu !== istekSayaci[tur]) return;
      bildirim.goster(hataMetni(e as Hata), 4000, { tur: "hata" });
    } finally {
      if (bu === istekSayaci[tur]) d.dahaYukleniyor = false;
    }
  }

  function sekmeSec(tur: GaleriTuru) {
    if (aktif === tur) return;
    aktif = tur;
    kenar = false;
    if (icerikEl) icerikEl.scrollTop = 0;
    if (!sekmeler[tur].basladi) {
      void yukle(tur);
    }
  }

  function ayBasligi(ms: number): string {
    const d = new Date(ms);
    const buYil = new Date().getFullYear();
    const yazi = d.toLocaleDateString(yerel, {
      month: "long",
      year: d.getFullYear() === buYil ? undefined : "numeric",
    });
    return yazi ? yazi.charAt(0).toLocaleUpperCase(yerel) + yazi.slice(1) : yazi;
  }

  function kisaTarih(ms: number): string {
    const d = new Date(ms);
    const buYil = new Date().getFullYear();
    return d.toLocaleDateString(yerel, {
      day: "numeric",
      month: "short",
      year: d.getFullYear() === buYil ? undefined : "numeric",
    });
  }

  function alanAdi(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./i, "");
    } catch {
      return url;
    }
  }

  function aylaraGrupla(ogeler: GaleriOgesi[]): AyGrubu[] {
    const gruplar: AyGrubu[] = [];
    for (const o of ogeler) {
      const d = new Date(o.zaman);
      const anahtar = `${d.getFullYear()}-${d.getMonth()}`;
      const son = gruplar[gruplar.length - 1];
      if (son && son.anahtar === anahtar) {
        son.ogeler.push(o);
      } else {
        gruplar.push({ anahtar, baslik: ayBasligi(o.zaman), ogeler: [o] });
      }
    }
    return gruplar;
  }

  /** Converts a gallery media item into the ZamanOgesi shape that Goruntuleyici reads. */
  /** Bir galeri medya öğesini Goruntuleyici'nin okuduğu ZamanOgesi biçimine çevirir. */
  function galeriZamanOgesi(o: GaleriOgesi): ZamanOgesi {
    return {
      id: o.olayId,
      gonderen: "",
      gonderenAd: o.gonderenAd,
      kendi: false,
      zaman: o.zaman,
      tur: o.medya?.tur === "video" ? "video" : "resim",
      metin: o.metin,
      durum: "gonderildi",
      gonderenAvatarMxc: null,
      arama: null,
      medya: o.medya,
      olayId: o.olayId,
      html: null,
      duzenlendi: false,
      tepkiler: [],
      yanit: null,
      okuyanlar: [],
      anket: null,
      silinebilir: false,
      sabit: false,
      duzenlenebilir: false,
    };
  }

  const gruplar = $derived(aylaraGrupla(mevcut.ogeler));
  const gorListe = $derived(sekmeler.medya.ogeler.filter((o) => o.medya).map(galeriZamanOgesi));

  function bosBaslik(tur: GaleriTuru): string {
    if (tur === "medya") return t("odaBilgi.medyaBosMedyaBaslik");
    if (tur === "dosya") return t("odaBilgi.medyaBosDosyaBaslik");
    return t("odaBilgi.medyaBosBaglantiBaslik");
  }

  function bosAlt(tur: GaleriTuru): string {
    if (tur === "medya") return t("odaBilgi.medyaBosMedyaAlt");
    if (tur === "dosya") return t("odaBilgi.medyaBosDosyaAlt");
    return t("odaBilgi.medyaBosBaglantiAlt");
  }

  function dosyaAltMetin(o: GaleriOgesi): string {
    return [o.medya?.boyut ? boyutYaz(o.medya.boyut) : null, o.gonderenAd, kisaTarih(o.zaman)].filter(Boolean).join(" · ");
  }
</script>

<div
  class="ekran"
  in:kayGir|global
  out:kayCik|global
  use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman) && !gorAcikId, geri: () => gezinme.katmanKapat(katman) }}
>
  <Baslik baslik={t("odaBilgi.medyaDosyalar")} geri={() => gezinme.katmanKapat(katman)} />

  <div class="sekmeler" class:kenar>
    <div class="kapsul" role="tablist" aria-label={t("odaBilgi.medyaSekmeler")}>
      {#each SEKMELER as s (s.id)}
        {@const d = sekmeler[s.id]}
        <button
          type="button"
          class="sekme"
          class:secili={aktif === s.id}
          role="tab"
          aria-selected={aktif === s.id}
          onclick={() => sekmeSec(s.id)}
        >
          <span class="sekme-ad">{t(s.etiket)}</span>
          {#if d.tamamlandi && d.sonraki === null}
            <span class="sekme-sayi">{d.ogeler.length}</span>
          {/if}
        </button>
      {/each}
    </div>
  </div>

  <div bind:this={icerikEl} class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if ilkYukleme}
      {#if iskeletZamani}
        {#if aktif === "medya"}
          <div class="izgara" aria-hidden="true">
            {#each [0, 1, 2, 3, 4, 5, 6, 7, 8] as i (i)}
              <div class="kare-iskelet parilti"></div>
            {/each}
          </div>
        {:else}
          <div class="satir-liste" aria-hidden="true">
            {#each [0, 1, 2, 3] as i (i)}
              <div class="satir-iskelet parilti"></div>
            {/each}
          </div>
        {/if}
      {/if}
    {:else if mevcut.hata && mevcut.ogeler.length === 0}
      <BosDurum
        maskot="hata"
        baslik={t("odaBilgi.medyaHata")}
        metin={hataMetni(mevcut.hata)}
        eylem={t("odaBilgi.medyaYenidenDene")}
        onEylem={() => void yukle(aktif)}
      />
    {:else if mevcut.basladi && mevcut.ogeler.length === 0}
      <BosDurum maskot="selam" baslik={bosBaslik(aktif)} metin={bosAlt(aktif)} />
    {:else}
      <div class="gruplar">
        {#each gruplar as grup (grup.anahtar)}
          <section class="grup">
            <h3 class="ay-baslik">{grup.baslik}</h3>

            {#if aktif === "medya"}
              <div class="izgara">
                {#each grup.ogeler as o, i (`${o.olayId}:${i}`)}
                  {#if o.medya}
                    {@const md = o.medya}
                    <button
                      type="button"
                      class="kare"
                      data-dalga
                      aria-label={md.tur === "video" ? t("odaBilgi.medyaVideo") : t("odaBilgi.medyaGorsel")}
                      onclick={() => (gorAcikId = o.olayId)}
                    >
                      {#if !hataliGorseller[o.olayId]}
                        <img
                          src={medyaUrl(md.kucukId ?? md.kaynakId)}
                          alt={md.dosyaAdi}
                          loading="lazy"
                          draggable="false"
                          onerror={() => (hataliGorseller[o.olayId] = true)}
                        />
                      {:else}
                        <span class="kare-yedek" aria-hidden="true"><Ikon ad="galeri" boyut={24} /></span>
                      {/if}
                      {#if md.tur === "video" && md.sureMs !== null && md.sureMs > 0}
                        <span class="sure">{sureYaz(md.sureMs / 1000)}</span>
                      {/if}
                    </button>
                  {/if}
                {/each}
              </div>
            {:else if aktif === "dosya"}
              <div class="satir-liste">
                {#each grup.ogeler as o, i (`${o.olayId}:${i}`)}
                  {#if o.medya}
                    {@const md = o.medya}
                    <button
                      type="button"
                      class="satir"
                      data-dalga
                      aria-label={`${md.dosyaAdi || m("dosya")} — ${t("odaBilgi.medyaDosyaIndir")}`}
                      onclick={() => void medyaDosyaIndir(md.kaynakId)}
                    >
                      <span class="ikon-kutu" aria-hidden="true"><Ikon ad="dosya" boyut={20} /></span>
                      <span class="satir-metin">
                        <span class="satir-baslik">{md.dosyaAdi || m("dosya")}</span>
                        <span class="satir-alt">{dosyaAltMetin(o)}</span>
                      </span>
                    </button>
                  {/if}
                {/each}
              </div>
            {:else}
              <div class="satir-liste">
                {#each grup.ogeler as o, i (`${o.olayId}:${i}`)}
                  {#if o.baglanti}
                    {@const url = o.baglanti}
                    <button
                      type="button"
                      class="satir"
                      data-dalga
                      aria-label={`${alanAdi(url)} — ${t("odaBilgi.medyaBaglantiAc")}`}
                      onclick={() => baglantiAc(url)}
                    >
                      <span class="ikon-kutu" aria-hidden="true"><Ikon ad="baglanti" boyut={20} /></span>
                      <span class="satir-metin">
                        <span class="satir-baslik">{alanAdi(url)}</span>
                        <span class="satir-alt baglanti-alt">
                          <span class="adres">{url}</span>
                          <span class="ayirici" aria-hidden="true">·</span>
                          <span class="gonderen">{o.gonderenAd}</span>
                        </span>
                      </span>
                    </button>
                  {/if}
                {/each}
              </div>
            {/if}
          </section>
        {/each}

        {#if mevcut.dahaYukleniyor}
          <div class="alt-yuklenme" role="status" aria-label={t("odaBilgi.medyaYukleniyor")}>
            <span class="yuklenme"></span>
          </div>
        {/if}

        <div bind:this={gozcuEl} class="gozcu" aria-hidden="true"></div>
      </div>
    {/if}
  </div>
</div>

{#if gorAcikId}
  <Goruntuleyici baslangicId={gorAcikId} liste={gorListe} onkapat={() => (gorAcikId = null)} />
{/if}

<style>
  .ekran {
    touch-action: pan-y;
    position: absolute;
    inset: 0;
    z-index: 21;
    display: flex;
    flex-direction: column;
    background: var(--zemin);
    overflow: hidden;
  }
  .sekmeler {
    flex: none;
    padding: 4px 16px 12px;
    border-bottom: 1px solid transparent;
    transition: border-color var(--sure-hizli) var(--egri-cikis);
  }
  .sekmeler.kenar {
    border-bottom-color: var(--kenar-ince);
  }
  /* Figma 42:524 segmented capsule: 45px tall, --yuzey-2 track, --yuzey-3 active tab; 3px transparent border keeps >=44px hit height. */
  /* Figma 42:524 bölmeli kapsül: 45px yüksek, --yuzey-2 zemin, --yuzey-3 seçili sekme; 3px saydam kenarlık ≥44px dokunma yüksekliğini korur. */
  .kapsul {
    height: 45px;
    border-radius: 999px;
    background: var(--yuzey-2);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    min-width: 0;
  }
  .sekme {
    height: 45px;
    min-height: 44px;
    min-width: 0;
    padding: 0 6px;
    border: 3px solid transparent;
    border-radius: 999px;
    background: transparent;
    background-clip: padding-box;
    color: var(--yazi-2);
    font-size: .8125rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    transition: background-color var(--sure-hizli) var(--egri-cikis), color var(--sure-hizli) var(--egri-cikis);
  }
  .sekme.secili {
    background-color: var(--yuzey-3);
    color: var(--yazi);
    box-shadow: var(--kat-1);
  }
  .sekme-ad {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sekme-sayi {
    flex: none;
    font-size: .75rem;
    font-weight: 500;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
  }
  .icerik {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
    padding: 8px 16px calc(24px + env(safe-area-inset-bottom));
  }
  .gruplar {
    display: grid;
    gap: 20px;
    min-width: 0;
  }
  .grup {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .ay-baslik {
    margin: 0;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.3;
    color: var(--yazi-2);
  }
  .izgara {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
    min-width: 0;
  }
  /* Wide panels: as many ~150px columns as fit, so a desktop pane does not show four huge tiles.
     Geniş panellerde: sığdığı kadar ~150px sütun; masaüstü panelinde dört dev kare görünmesin. */
  @media (min-width: 601px) {
    .izgara {
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    }
  }
  .kare {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    min-height: 44px;
    padding: 0;
    border: 0;
    border-radius: 4px;
    overflow: hidden;
    background: var(--yuzey-2);
    color: var(--yazi-2);
    display: block;
  }
  .kare img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .kare-yedek {
    position: absolute;
    inset: 0;
    display: grid;
    place-items: center;
    color: var(--yazi-2);
  }
  .sure {
    position: absolute;
    left: 4px;
    bottom: 4px;
    padding: 2px 6px;
    border-radius: 4px;
    background: color-mix(in srgb, var(--zemin) 70%, transparent);
    color: var(--yazi);
    font-size: 11px;
    font-weight: 500;
    line-height: 1.25;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
  }
  .satir-liste {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .satir {
    width: 100%;
    min-width: 0;
    min-height: 64px;
    padding: 8px 4px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--yazi);
    display: flex;
    align-items: center;
    gap: 12px;
    text-align: left;
    box-sizing: border-box;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .satir:hover {
      background: var(--yuzey-2);
    }
  }
  .satir:active {
    background: var(--yuzey-3);
  }
  .ikon-kutu {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    background: var(--yuzey-2);
    color: var(--yazi-2);
    display: grid;
    place-items: center;
  }
  .satir-metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .satir-baslik {
    font-size: .9375rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--yazi);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .satir-alt {
    font-size: .8125rem;
    line-height: 1.3;
    color: var(--yazi-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .baglanti-alt {
    display: flex;
    align-items: center;
    gap: 4px;
    min-width: 0;
  }
  .adres {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ayirici {
    flex: none;
  }
  .gonderen {
    flex: none;
    max-width: 38%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .kare-iskelet {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 4px;
  }
  .satir-iskelet {
    height: 64px;
    border-radius: 12px;
  }
  .alt-yuklenme {
    display: flex;
    justify-content: center;
    padding: 8px 0 4px;
    color: var(--yazi-2);
  }
  .alt-yuklenme .yuklenme {
    width: 20px;
    height: 20px;
  }
  .gozcu {
    height: 1px;
  }
</style>
