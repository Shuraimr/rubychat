<!--
  Room Info › Media and files screen (Figma 10 · 42:502): three-tab segmented gallery (Media, Files, Links)
  grouped by month, lazy-loaded per tab with swipeable pager (Sayfalayici), per-tab vertical scroll memory,
  finger-tracking capsule pill, infinite scroll, and full-screen viewer integration.
  Oda bilgisi › Medya ve dosyalar ekranı (Figma 10 · 42:502): aya göre gruplanmış üç sekmeli galeri
  (Medya, Dosyalar, Bağlantılar); Sayfalayici ile yatay kaydırma, sekme başına dikey kaydırma konumu,
  parmağı izleyen kapsül göstergesi, ilk açılışta yükleme, sonsuz kaydırma ve görüntüleyici ile çalışır.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { odaGalerisi } from "../api/komutlar";
  import type { GaleriOgesi, GaleriTuru, Hata, ZamanOgesi } from "../api/tipler";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Sayfalayici from "../bilesenler/Sayfalayici.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t, yerel, type Anahtar as I18nAnahtar } from "../i18n";
  import Goruntuleyici from "../medya/Goruntuleyici.svelte";
  import { boyutYaz, m, sureYaz } from "../medya/metin";
  import { medyaUrl } from "../medya/url";
  import { medyaDosyaIndir } from "../medya/video";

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
  const SAYFALAR: GaleriTuru[] = SEKMELER.map((s) => s.id);
  /** Left-edge zone reserved for the screen back-swipe gesture (owned by geriKaydir). · Geri kaydırma hareketine ayrılan sol kenar bölgesi (geriKaydir yönetir). */
  const SOL_KENAR_ESIK = 24;

  let katman = 0;
  let ekranEl = $state<HTMLDivElement | undefined>(undefined);
  let aktif = $state<GaleriTuru>("medya");
  /** Fractional tab index (0..2) reported by Sayfalayici so the capsule pill tracks the finger 1:1. · Sayfalayici'nın bildirdiği kesirli sekme konumu (0..2); kapsül hapı parmağı birebir izler. */
  let ilerleme = $state(0);
  /** Locks the pager while a touch started inside the left ~24px back-swipe edge zone. · Dokunuş sol ~24px geri kaydırma bölgesinden başladıysa sayfalayıcıyı kilitler. */
  let kenarKilit = $state(false);
  let sekmeKaydi = $state<Record<GaleriTuru, boolean>>({ medya: false, dosya: false, baglanti: false });
  let sekmeler = $state<Record<GaleriTuru, SekmeDurumu>>({
    medya: bosSekme(),
    dosya: bosSekme(),
    baglanti: bosSekme(),
  });
  let iskeletZamani = $state<Record<GaleriTuru, boolean>>({ medya: false, dosya: false, baglanti: false });
  let hataliGorseller = $state<Record<string, boolean>>({});
  let gorAcikId = $state<string | null>(null);

  const istekSayaci: Record<GaleriTuru, number> = { medya: 0, dosya: 0, baglanti: 0 };
  const iskeletZamanlayicilar: Partial<Record<GaleriTuru, ReturnType<typeof setTimeout>>> = {};

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    void yukle("medya");
  });
  onDestroy(() => {
    for (const tur of SAYFALAR) clearTimeout(iskeletZamanlayicilar[tur]);
    if (katman) gezinme.katmanBirak(katman);
  });

  const kenar = $derived(sekmeKaydi[aktif]);
  const aktifVurguIdx = $derived(Math.max(0, Math.min(SEKMELER.length - 1, Math.round(ilerleme))));

  /**
   * Wrapper action around Sayfalayici: leaves touches starting within the left ~24px edge untouched so the
   * screen back-swipe gesture keeps priority, without modifying Sayfalayici itself.
   * Sayfalayici çevresindeki sarmalayıcı eylem: sol ~24px kenardan başlayan dokunuşları Sayfalayici'ya
   * vermeyerek ekran geri kaydırmasına öncelik tanır; Sayfalayici bileşenine dokunmaz.
   */
  function solKenarKoru(node: HTMLElement) {
    let kenarDokunus = false;
    const basla = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        kenarDokunus = false;
        kenarKilit = false;
        return;
      }
      const sol = ekranEl?.getBoundingClientRect().left ?? 0;
      kenarDokunus = e.touches[0].clientX - sol <= SOL_KENAR_ESIK;
      if (kenarDokunus) kenarKilit = true;
    };
    const oyna = (e: TouchEvent) => {
      if (kenarDokunus) e.stopPropagation();
    };
    const bitir = () => {
      if (!kenarDokunus && !kenarKilit) return;
      kenarDokunus = false;
      kenarKilit = false;
    };
    node.addEventListener("touchstart", basla, { capture: true, passive: true });
    node.addEventListener("touchmove", oyna, { capture: true, passive: true });
    node.addEventListener("touchend", bitir, { capture: true, passive: true });
    node.addEventListener("touchcancel", bitir, { capture: true, passive: true });
    return {
      destroy() {
        node.removeEventListener("touchstart", basla, { capture: true });
        node.removeEventListener("touchmove", oyna, { capture: true });
        node.removeEventListener("touchend", bitir, { capture: true });
        node.removeEventListener("touchcancel", bitir, { capture: true });
      },
    };
  }

  interface SonsuzSecenek {
    tur: GaleriTuru;
    etkin: boolean;
  }

  /** Per-tab infinite-scroll sentinel observed against that tab's own `.icerik` scroll container. */
  /** Sekme başına sonsuz kaydırma gözcüsü; o sekmenin kendi `.icerik` kaydırma kabına göre gözlemler. */
  function sonsuzIzle(hedef: HTMLElement, ilk: SonsuzSecenek) {
    let ayar = ilk;
    let io: IntersectionObserver | undefined;
    const bagla = () => {
      io?.disconnect();
      io = undefined;
      if (!ayar.etkin) return;
      const kok = hedef.closest(".icerik");
      if (!kok) return;
      const tur = ayar.tur;
      io = new IntersectionObserver(
        (girdiler) => {
          if (girdiler.some((g) => g.isIntersecting)) {
            void dahaYukle(tur);
          }
        },
        { root: kok, rootMargin: "0px 0px 600px 0px" },
      );
      io.observe(hedef);
    };
    bagla();
    return {
      update(yeni: SonsuzSecenek) {
        if (yeni.tur === ayar.tur && yeni.etkin === ayar.etkin) return;
        ayar = yeni;
        bagla();
      },
      destroy() {
        io?.disconnect();
      },
    };
  }

  function hataMetni(e: Hata): string {
    return e.tur !== "diger" ? t(`hata.${e.tur}` as I18nAnahtar) : e.mesaj || t("hata.diger");
  }

  async function yukle(tur: GaleriTuru) {
    const d = sekmeler[tur];
    const bu = ++istekSayaci[tur];
    d.basladi = true;
    d.yukleniyor = true;
    d.hata = null;
    clearTimeout(iskeletZamanlayicilar[tur]);
    iskeletZamani[tur] = false;
    // Delay shimmer skeletons by 400 ms so fast responses do not flash.
    // Hızlı yanıtlarda yanıp sönme olmaması için parıltı iskeletini 400 ms geciktir.
    if (d.ogeler.length === 0) {
      iskeletZamanlayicilar[tur] = setTimeout(() => {
        if (sekmeler[tur].yukleniyor && sekmeler[tur].ogeler.length === 0) {
          iskeletZamani[tur] = true;
        }
      }, 400);
    }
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
      if (bu === istekSayaci[tur]) {
        clearTimeout(iskeletZamanlayicilar[tur]);
        iskeletZamani[tur] = false;
        d.yukleniyor = false;
      }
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
    kenarKilit = false;
    if (aktif !== tur) aktif = tur;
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
      odaOlayi: null,
    };
  }

  const gruplarHarita = $derived<Record<GaleriTuru, AyGrubu[]>>({
    medya: aylaraGrupla(sekmeler.medya.ogeler),
    dosya: aylaraGrupla(sekmeler.dosya.ogeler),
    baglanti: aylaraGrupla(sekmeler.baglanti.ogeler),
  });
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
  bind:this={ekranEl}
  class="ekran tus-ortu"
  in:kayGir|global
  out:kayCik|global
  onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))}
  use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman) && !gorAcikId, geri: () => gezinme.katmanKapat(katman) }}
>
  <Baslik baslik={t("odaBilgi.medyaDosyalar")} geri={() => gezinme.katmanKapat(katman)} />

  <div class="sekmeler" class:kenar>
    <div class="kapsul" role="tablist" aria-label={t("odaBilgi.medyaSekmeler")}>
      <span
        class="kapsul-hap"
        style:transform="translate3d({Math.max(0, Math.min(SEKMELER.length - 1, ilerleme)) * 100}%, 0, 0)"
        aria-hidden="true"
      ></span>
      {#each SEKMELER as s, i (s.id)}
        {@const d = sekmeler[s.id]}
        <button
          type="button"
          class="sekme"
          class:secili={aktifVurguIdx === i}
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

  <div class="sayfalayici-sar" use:solKenarKoru>
    <Sayfalayici
      sayfalar={SAYFALAR}
      secili={aktif}
      sec={(id) => sekmeSec(id as GaleriTuru)}
      ilerle={(f) => (ilerleme = f)}
      kilitli={kenarKilit}
      sinirli={true}
    >
      {#snippet sayfa(id)}
        {@const tur = id as GaleriTuru}
        {@const d = sekmeler[tur]}
        {@const ilkYukleme = d.yukleniyor && d.ogeler.length === 0}
        {@const gruplar = gruplarHarita[tur]}
        <div class="icerik" onscroll={(e) => (sekmeKaydi[tur] = e.currentTarget.scrollTop > 0)}>
          {#if ilkYukleme}
            {#if iskeletZamani[tur]}
              {#if tur === "medya"}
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
          {:else if d.hata && d.ogeler.length === 0}
            <BosDurum
              maskot="hata"
              baslik={t("odaBilgi.medyaHata")}
              metin={hataMetni(d.hata)}
              eylem={t("odaBilgi.medyaYenidenDene")}
              onEylem={() => void yukle(tur)}
            />
          {:else if d.basladi && d.ogeler.length === 0}
            <BosDurum maskot="selam" baslik={bosBaslik(tur)} metin={bosAlt(tur)} />
          {:else if d.ogeler.length > 0}
            <div class="gruplar">
              {#each gruplar as grup (grup.anahtar)}
                <section class="grup">
                  <h3 class="ay-baslik">{grup.baslik}</h3>

                  {#if tur === "medya"}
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
                  {:else if tur === "dosya"}
                    <div class="satir-liste">
                      {#each grup.ogeler as o, i (`${o.olayId}:${i}`)}
                        {#if o.medya}
                          {@const md = o.medya}
                          <button
                            type="button"
                            class="satir"
                            data-dalga
                            aria-label={`${md.dosyaAdi || m("dosya")} — ${t("odaBilgi.medyaDosyaIndir")}`}
                            onclick={() => void medyaDosyaIndir(md.kaynakId, undefined, md.dosyaAdi)}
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

              {#if d.dahaYukleniyor}
                <div class="alt-yuklenme" role="status" aria-label={t("odaBilgi.medyaYukleniyor")}>
                  <span class="yuklenme"></span>
                </div>
              {/if}

              <div
                class="gozcu"
                aria-hidden="true"
                use:sonsuzIzle={{ tur, etkin: Boolean(d.sonraki && !d.yukleniyor && !d.dahaYukleniyor) }}
              ></div>
            </div>
          {/if}
        </div>
      {/snippet}
    </Sayfalayici>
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
    padding: 4px calc(16px + var(--pay-sag)) 12px calc(16px + var(--pay-sol));
    border-bottom: 1px solid transparent;
    transition: border-color var(--sure-hizli) var(--egri-cikis);
  }
  .sekmeler.kenar {
    border-bottom-color: var(--kenar-ince);
  }
  /* Figma 42:524 segmented capsule: 45px tall, --yuzey-2 track, sliding --yuzey-3 pill tracks the finger 1:1. */
  /* Figma 42:524 bölmeli kapsül: 45px yüksek, --yuzey-2 zemin, kayan --yuzey-3 hap parmağı birebir izler. */
  .kapsul {
    position: relative;
    height: 45px;
    border-radius: 999px;
    background: var(--yuzey-2);
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    min-width: 0;
  }
  .kapsul-hap {
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    width: calc((100% - 6px) / 3);
    border-radius: 999px;
    background: var(--yuzey-3);
    box-shadow: var(--kat-1);
    pointer-events: none;
  }
  .sekme {
    position: relative;
    z-index: 1;
    height: 45px;
    min-height: 44px;
    min-width: 0;
    padding: 0 6px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--yazi-2);
    font-size: .8125rem;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    cursor: pointer;
    transition: color var(--sure-hizli) var(--egri-cikis);
  }
  .sekme.secili {
    color: var(--yazi);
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
  .sayfalayici-sar {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .icerik {
    flex: 1;
    min-height: 0;
    overflow-y: auto; touch-action: pan-y;
    overflow-x: hidden;
    overscroll-behavior-y: contain;
    padding: 8px calc(16px + var(--pay-sag)) calc(24px + env(safe-area-inset-bottom)) calc(16px + var(--pay-sol));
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
    background: var(--panel-zemin);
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
    border-radius: var(--kose-2);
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
      background: var(--uzerine);
    }
  }
  .satir:active {
    background: var(--basili);
  }
  .ikon-kutu {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: var(--kose-1);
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
    border-radius: var(--kose-2);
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
