<!--
  "Odaları keşfet" showcase: single-scroll sectioned directory when search is empty (Featured rubychat space, Popular rooms,
  Spaces, Explore other servers, By topic chips, All rooms with infinite scroll), switching cleanly to a filtered results list
  (All / Rooms / Spaces) when searching. Typing a room address (#alias:server or !id) shows that room.
  "Odaları keşfet" vitrini: arama boşken tek kaydırmalı, bölümlü dizin (Öne çıkan rubychat alanı, Popüler odalar, Alanlar,
  Başka sunucuları keşfet, Konulara göre çipler, sonsuz kaydırmalı Tüm odalar); arama yazılınca bölümler kalkar ve
  Hepsi / Odalar / Alanlar süzgeçli sonuç listesi gelir. Oda adresi (#takma:sunucu ya da !kimlik) yazılırsa o oda gösterilir.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { alanIcerigi, odalariKesfet } from "../api/komutlar";
  import type { BulunanOda } from "../api/tipler";
  import { alanlar } from "../durum/alanlar.svelte";
  import { matrisBaglanti } from "../durum/matrisBaglanti.svelte";
  import { bulunanaGir, icerideAc, odaEylemi, odayaGir } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { RUBYCHAT_ALAN_AD, RUBYCHAT_ALAN_ID, rubychatAlanMi, rubychatUyeMi, rubychatVia } from "../durum/rubychatAlan";
  import { tercihler } from "../durum/tercihler.svelte";
  import { hareketVar } from "../hareket";
  import { t } from "../i18n";
  import {
    alanlariSec,
    BILINEN_SUNUCULAR,
    konulariCikar,
    konuylaSuz,
    odaAdi,
    odaHarfi,
    populerSec,
    sayiBicimle,
    sonSunucuKaydet,
    sonSunuculariOku,
    sunucuTemizle,
    type KonuId,
  } from "../kesfet";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import BosDurum from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import OdaOnizlemeSayfasi from "./OdaOnizlemeSayfasi.svelte";
  import KesfetIskelet from "./kesfet/KesfetIskelet.svelte";
  import KesfetKarti from "./kesfet/KesfetKarti.svelte";
  import ToplulukSahnesi from "./kesfet/ToplulukSahnesi.svelte";
  import KesfetSuzgec from "./kesfet/KesfetSuzgec.svelte";
  import SunucuSecici from "./kesfet/SunucuSecici.svelte";

  let {
    onkapat,
    ilkTur = "",
    gomulu = false,
    seciliId = null,
    onsec,
  }: {
    onkapat?: () => void;
    ilkTur?: "" | "oda" | "alan";
    /** Column page mode without AltSayfa (desktop, compact) · AltSayfa olmadan sütun sayfası kipi (masaüstü, kompakt) */
    gomulu?: boolean;
    /** Currently previewed room id to highlight in the list · Listede vurgulanacak önizlenen oda kimliği */
    seciliId?: string | null;
    /** Desktop selection handler: shows preview in the room column · Masaüstü seçim işleyicisi: önizlemeyi oda sütununda gösterir */
    onsec?: (oda: BulunanOda, sunucu: string, dizin: readonly BulunanOda[]) => void;
  } = $props();

  const benimSunucum = oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "";
  let sunucu = $state(benimSunucum || "matrix.org");
  let sonSunucular = $state<string[]>(sonSunuculariOku());
  let sunucuSeciciAcik = $state(false);
  let sunucuCapa = $state<DOMRect | null>(null);
  let sunucuDugmeEl: HTMLButtonElement | undefined = $state();
  let govdeEl: HTMLDivElement | undefined = $state();
  let kesfetKokEl: HTMLDivElement | undefined = $state();

  let kaydi = $state(false);
  /** Scrolled down: title, search and buttons share one slim row · Aşağı kaydırıldı: başlık, arama ve düğmeler tek ince satırda */
  let ince = $state(false);
  let sayfaEn = $state(0);
  let adEn = $state(0);
  let eylemEn = $state(0);
  function kaydirildi(ust: number) {
    kaydi = ust > 2;
    // Two thresholds, so resting near one never makes it flicker · İki eşik; birinin yakınında durmak titretmez
    if (ust > 56) ince = true;
    else if (ust < 12) ince = false;
  }
  // Side by side, the other half opens with the most popular room instead of standing empty; on the full screen nothing opens by itself.
  // Yan yanayken öbür yarı boş durmaz, en popüler odayla açılır; tam ekranda kendiliğinden bir şey açılmaz.
  $effect(() => {
    if (!gomulu || tercihler.d.kesfetTam || seciliId !== null) return;
    const ilk = populerOdalar[0] ?? dizinAlanlar[0];
    if (ilk) untrack(() => onsec?.(ilk, sunucu, odalarListe));
  });
  // Width a classic scrollbar takes from the body (0 where it floats over the content), so the cards keep the search box's right edge.
  // Klasik kaydırma çubuğunun gövdeden aldığı en (içeriğin üstünde yüzdüğü yerde 0); kartların sağ kenarı arama kutusuyla aynı kalır.
  let govdeDis = $state(0);
  let govdeIc = $state(0);
  let sorgu = $state("");
  let tur = $state<"" | "oda" | "alan">("");
  let suzgecCapa = $state<DOMRect | null>(null);
  let suzgecAcik = $state(false);
  // With a filter on, the page is only its results: the cards above ignore the filter and pushed them out of sight. It switches when the
  // menu closes, so nothing moves under the open menu.
  // Filtre varken sayfa yalnızca sonuçlardır: üstteki kartlar filtreye uymuyor, sonuçları gözden uzağa itiyordu. Geçiş menü kapanınca
  // olur; açık menünün altında hiçbir şey kaymaz.
  let suzuluyor = $state(false);
  function suzgecKapandi() {
    suzgecAcik = false;
    suzuluyor = !!suzgecAdi;
    if (suzuluyor) basaKaydir(false);
  }
  let odalarListe = $state<BulunanOda[]>([]);
  let sonraki = $state<string | null>(null);
  let ilkYukleniyor = $state(true);
  let devamYukleniyor = $state(false);
  let hata = $state(false);
  let devamHata = $state(false);
  // The server the shown list really came from: used as the `via` server when joining.
  // Gösterilen listenin gerçekte geldiği sunucu: katılırken `via` olarak kullanılır.
  let listeSunucusu = $state("");

  // Showcase section UI state · Vitrin bölüm durumları
  let seciliKonu = $state<KonuId | null>(null);
  let populerTumu = $state(false);
  let alanlarTumu = $state(false);

  // Official rubychat space card metadata (read from cache or fetched once quietly).
  // Resmi rubychat alanı kartının üst verisi (önbellekten okunur ya da sessizce bir kez çekilir).
  let rubychatOdaSayisi = $state(0);
  let rubychatUyeSayisi = $state(0);
  const rubychatUye = $derived(rubychatUyeMi());
  // The look-up below fills a plain Map, so its answer is counted here to be seen. · Aşağıdaki sorgu düz bir Map doldurur; cevabı görülsün diye burada sayılır.
  let rubychatSoruldu = $state(0);
  const rubychatAlan = $derived(rubychatSoruldu >= 0 && rubychatAlanMi());

  // Room preview modal state (phone mode) · Oda önizleme penceresi durumu (telefon kipi)
  let onizlenen = $state<BulunanOda | null>(null);

  // #alias:server, !id:server, or a Room v12 id (`!hash`, no server part). · #takma:sunucu, !kimlik:sunucu ya da Room v12 kimliği (`!özet`, sunucu kısmı yok).
  const adres = $derived(/^(#[^\s:]+:[^\s]+|![^\s:]+(:[^\s]+)?)$/.test(sorgu.trim()) ? sorgu.trim() : null);
  const aramaModu = $derived(sorgu.trim().length > 0 && !adres);
  // Showcase always fetches "All" (`""`) in a single request; the Rooms/Spaces filter only applies during search.
  // Vitrin her zaman tek istekte "Hepsi" (`""`) çeker; Odalar/Alanlar süzgeci yalnızca arama sonuçlarında geçerlidir.
  const etkinTur = $derived(aramaModu ? tur : "");
  const rubychatKartGorunur = $derived(!tercihler.d.rubychatKartiKapali && !aramaModu && !adres);

  // Derived showcase slices (zero extra requests; Popular and Spaces never overlap).
  // Türetilmiş vitrin dilimleri (ek istek yok; Popüler ile Alanlar asla çakışmaz).
  const populerOdalar = $derived(populerSec(odalarListe, 10));
  const dizinAlanlar = $derived(alanlariSec(odalarListe));
  const konuCipleri = $derived(konulariCikar(odalarListe));
  const aktifKonu = $derived(seciliKonu && konuCipleri.some((k) => k.id === seciliKonu) ? seciliKonu : null);
  /** Topic and kind are filtered here; while searching the server already filtered by kind · Konu ve tür burada süzülür; aramada türü sunucu zaten süzmüştür */
  const suzgecAdi = $derived([aktifKonu ? konuCipleri.find((k) => k.id === aktifKonu)?.etiket : null, tur === "oda" ? "kesfet.odalar" as const : tur === "alan" ? "kesfet.alanlar" as const : null].filter((a) => !!a).map((a) => t(a!)).join(" · "));
  /** Without a filter the list goes on from the cards above instead of repeating them · Filtre yokken liste yukarıdaki kartları tekrarlamaz, oradan devam eder */
  const suzulmusOdalar = $derived.by(() => {
    if (suzgecAdi || aramaModu) return konuylaSuz(odalarListe, aktifKonu).filter((o) => !tur || o.alan === (tur === "alan"));
    const ustte = new Set([...populerOdalar, ...dizinAlanlar].map((o) => o.odaId));
    return odalarListe.filter((o) => !ustte.has(o.odaId));
  });
  /** Which section comes first, for the filter button · Hangi bölüm ilk geliyor; filtre düğmesi için */
  const ilkBolum = $derived.by(() => {
    const p = populerOdalar.length > 0;
    const a = dizinAlanlar.length > 0;
    if (!p && !a) return "liste";
    return a && (ilkTur === "alan" || !p) ? "alan" : "populer";
  });
  const digerSunucular = $derived(
    BILINEN_SUNUCULAR.filter(
      (s) => s.alan.toLowerCase() !== benimSunucum.toLowerCase() && s.alan.toLowerCase() !== sunucu.toLowerCase(),
    ),
  );
  // Narrow desktop column shows 6 popular / 4 spaces initially with an expand toggle so lower sections stay easy to reach.
  // Dar masaüstü sütununda alttaki bölümlere kolay ulaşmak için başta 6 popüler / 4 alan gösterilir; açma düğmesi hepsini açar.
  // On the full screen everything has room · Tam ekranda hepsine yer var
  const tamEkran = $derived(gomulu && tercihler.d.kesfetTam);
  const gorunenPopuler = $derived(gomulu && !tamEkran && !populerTumu && populerOdalar.length > 6 ? populerOdalar.slice(0, 6) : populerOdalar);
  const gorunenAlanlar = $derived(gomulu && !tamEkran && !alanlarTumu && dizinAlanlar.length > 4 ? dizinAlanlar.slice(0, 4) : dizinAlanlar);

  const rubychatMeta = $derived.by(() => {
    if (!rubychatAlan) return rubychatUyeSayisi > 0 ? t("rubychatAlan.metaOdaUye", { uye: sayiBicimle(rubychatUyeSayisi) }) : "";
    if (rubychatOdaSayisi > 0 && rubychatUyeSayisi > 0) {
      return t("rubychatAlan.meta", { oda: sayiBicimle(rubychatOdaSayisi), uye: sayiBicimle(rubychatUyeSayisi) });
    }
    if (rubychatOdaSayisi > 0) return t("rubychatAlan.metaOda", { oda: sayiBicimle(rubychatOdaSayisi) });
    if (rubychatUyeSayisi > 0) return t("rubychatAlan.metaUye", { uye: sayiBicimle(rubychatUyeSayisi) });
    return t("kesfet.alanEtiket");
  });

  onMount(() => {
    if (tercihler.d.rubychatKartiKapali) return;
    const onbellek = alanlar.icerikler.get(RUBYCHAT_ALAN_ID);
    if (onbellek) {
      rubychatOdaSayisi = onbellek.cocuklar.length || onbellek.alan?.altSayisi || 0;
      rubychatUyeSayisi = onbellek.alan?.uyeSayisi ?? 0;
      return;
    }
    void alanIcerigi(RUBYCHAT_ALAN_ID)
      .then((s) => {
        alanlar.icerikler.set(RUBYCHAT_ALAN_ID, s);
        rubychatSoruldu += 1;
        rubychatOdaSayisi = s.cocuklar.length || s.alan?.altSayisi || 0;
        rubychatUyeSayisi = s.alan?.uyeSayisi ?? 0;
      })
      .catch(() => {
        /* Space metadata unavailable before joining: card falls back to "Alan". · Katılmadan alan bilgisi alınamadı: kart "Alan" gösterir. */
      });
  });

  let istekNo = 0;
  let otoSayfa = 0;
  async function yukle(devam: boolean, otomatik = false) {
    if (devam && (ilkYukleniyor || devamYukleniyor || !sonraki)) return;
    if (devam) {
      if (otomatik) otoSayfa += 1;
      else otoSayfa = 0;
    } else {
      otoSayfa = 0;
    }
    const bu = ++istekNo;
    if (devam) {
      devamYukleniyor = true;
      devamHata = false;
    } else {
      ilkYukleniyor = true;
      devamYukleniyor = false;
      hata = false;
      devamHata = false;
    }
    try {
      const s = await odalariKesfet(sunucu, adres ? "" : sorgu.trim(), etkinTur, devam ? sonraki : null);
      if (bu !== istekNo) return;
      odalarListe = devam
        ? [...odalarListe, ...s.odalar.filter((o) => !odalarListe.some((x) => x.odaId === o.odaId))]
        : s.odalar;
      sonraki = s.sonraki;
      listeSunucusu = s.sunucu || sunucu;
    } catch (e) {
      if (bu !== istekNo) return;
      console.error(e);
      if (devam) {
        devamHata = true;
      } else {
        hata = true;
        odalarListe = [];
        sonraki = null;
      }
    } finally {
      if (bu === istekNo) {
        ilkYukleniyor = false;
        devamYukleniyor = false;
      }
    }
  }

  // Trigger fetch on open / server change / search / filter change.
  // Opens immediately without waiting for a macrotask timer; typing debounces 320 ms.
  // Açılışta, sunucu değişiminde ve aramada veri çek: ilk açılış beklemesiz başlar, yazarken 320 ms bekler.
  let oncekiArama = false;
  $effect(() => {
    void sunucu;
    void etkinTur;
    const s = sorgu.trim();
    const simdiArama = aramaModu;
    if (adres) {
      ++istekNo;
      ilkYukleniyor = false;
      devamYukleniyor = false;
      oncekiArama = false;
      return;
    }
    const sunucuDegisti = untrack(() => listeSunucusu) !== "" && untrack(() => listeSunucusu) !== sunucu;
    if (sunucuDegisti || simdiArama !== oncekiArama) {
      odalarListe = [];
      sonraki = null;
      if (sunucuDegisti) {
        suzgecTemizle();
        populerTumu = false;
        alanlarTumu = false;
      }
    }
    oncekiArama = simdiArama;
    if (!s) {
      void yukle(false);
      return;
    }
    const z = setTimeout(() => void yukle(false), 320);
    return () => clearTimeout(z);
  });

  /** Known child room count for a space from local cache (never triggers extra network calls). · Yerel önbellekten alanın bilinen alt oda sayısı (ek ağ isteği yapmaz). */
  function alanAltSayisi(odaId: string): number {
    const onbellek = alanlar.icerikler.get(odaId);
    if (onbellek) return onbellek.cocuklar.length || onbellek.alan?.altSayisi || 0;
    return alanlar.grafik?.find((a) => a.id === odaId)?.altSayisi ?? 0;
  }

  function basaKaydir(yumusak = true) {
    const kap = govdeEl ?? kesfetKokEl?.closest<HTMLElement>(".icerik");
    if (!kap || kap.scrollTop <= 0) return;
    kap.scrollTo({ top: 0, behavior: yumusak && hareketVar() ? "smooth" : "instant" });
  }

  function sunucuSeciciAc(hedef?: HTMLElement | null) {
    sunucuCapa = (hedef ?? sunucuDugmeEl)?.getBoundingClientRect() ?? null;
    sunucuSeciciAcik = true;
  }

  function sunucuSec(yeni: string) {
    const temiz = sunucuTemizle(yeni);
    if (!temiz) return;
    sunucuSeciciAcik = false;
    sonSunucular = sonSunucuKaydet(temiz, [benimSunucum, "matrix.org"]);
    if (temiz !== sunucu) {
      sunucu = temiz;
      suzgecTemizle();
      populerTumu = false;
      alanlarTumu = false;
    }
    basaKaydir();
  }

  function suzgecTemizle() {
    seciliKonu = null;
    tur = "";
    suzuluyor = false;
  }

  function kapatHepsi() {
    onizlenen = null;
    onkapat?.();
  }
  const katil = (o: BulunanOda) => void bulunanaGir(o, listeSunucusu || sunucu, kapatHepsi);

  async function rubychatKatil() {
    const hedef = { kimlik: RUBYCHAT_ALAN_ID, odaId: RUBYCHAT_ALAN_ID, ad: RUBYCHAT_ALAN_AD, via: rubychatVia(oturum.ben?.kullaniciId) };
    const eylem = rubychatUye ? "ac" : odaEylemi({ odaId: RUBYCHAT_ALAN_ID, uye: false, katilim: "acik", bekleyen: null });
    const id = await odayaGir.gir({ ...hedef, eylem }, kapatHepsi);
    if (id) icerideAc(id, RUBYCHAT_ALAN_AD, rubychatAlanMi());
  }

  function onizle(o: BulunanOda) {
    if (gomulu && onsec) onsec(o, listeSunucusu || sunucu, odalarListe);
    else onizlenen = o;
  }

  /** The room is shown first; the button there does what the room allows. · Önce oda gösterilir; oradaki düğme odanın izin verdiğini yapar. */
  function adresiGoster() {
    if (!adres) return;
    const d = adres;
    kapatHepsi();
    void matrisBaglanti.onizle(d, []);
  }

  /** Infinite-scroll sentinel action bound to the nearest vertical scroll container. · En yakın dikey kaydırma kabına bağlı sonsuz kaydırma gözcüsü. */
  function sonsuzGozle(node: HTMLElement) {
    if (typeof IntersectionObserver === "undefined") return;
    const kok = node.closest<HTMLElement>(".gomulu-govde, .icerik") ?? null;
    const gozlemci = new IntersectionObserver(
      (girdiler) => {
        if (girdiler.some((g) => g.isIntersecting) && sonraki && !ilkYukleniyor && !devamYukleniyor && !devamHata && otoSayfa < 5) {
          void yukle(true, true);
        }
      },
      { root: kok, rootMargin: "240px 0px" },
    );
    gozlemci.observe(node);
    return {
      destroy() {
        gozlemci.disconnect();
      },
    };
  }
</script>

{#snippet sunucuDugmesi()}
  <button
    type="button"
    class="sunucu-dugme"
    class:acik={sunucuSeciciAcik}
    bind:this={sunucuDugmeEl}
    aria-haspopup="dialog"
    aria-expanded={sunucuSeciciAcik}
    aria-label="{t('kesfet.sunucu')}: {sunucu}"
    onclick={(e) => sunucuSeciciAc(e.currentTarget)}
  >
    <span class="sunucu-ad">{sunucu}</span>
    <span class="sunucu-ok"><Ikon ad="asagiOk" boyut={16} /></span>
  </button>
{/snippet}

{#snippet aramaKutusu(yerTutucu: string)}
  <form class="alan-kutu ara" onsubmit={(e) => { e.preventDefault(); adresiGoster(); }}>
    <Ikon ad="ara" boyut={20} />
    <input
      type="search"
      bind:value={sorgu}
      placeholder={yerTutucu}
      aria-label={yerTutucu}
      autocapitalize="off"
      autocomplete="off"
      spellcheck="false"
      enterkeyhint="search"
    />
    {#if sorgu.length > 0}
      <button
        type="button"
        class="simge-dugme temizle"
        aria-label={t("kesfet.aramaTemizle")}
        onclick={() => (sorgu = "")}
      >
        <Ikon ad="kapat" boyut={18} />
      </button>
    {/if}
  </form>
{/snippet}

{#snippet rubychatKarti()}
  <section class="rc-kart" aria-label={RUBYCHAT_ALAN_AD}>
    <div class="rc-sahne"><ToplulukSahnesi /></div>
    <div class="rc-bilgi">
      <strong>{t("rubychatAlan.baslik")}</strong>
      <p class="rc-metin">{t("rubychatAlan.aciklama")}</p>
      <div class="rc-alt">
        <button
          class="buton {rubychatUye ? 'tonlu' : 'birincil'} rc-eylem"
          type="button"
          disabled={!!odayaGir.suren[RUBYCHAT_ALAN_ID]}
          onclick={() => void rubychatKatil()}
        >
          {#if odayaGir.suren[RUBYCHAT_ALAN_ID]}<span class="yuklenme"></span>{/if}
          {t(rubychatAlan ? (rubychatUye ? "rubychatAlan.ac" : "rubychatAlan.katil") : rubychatUye ? "rubychatAlan.acOda" : "rubychatAlan.katilOda")}
        </button>
        <span class="rc-meta">{rubychatMeta}</span>
      </div>
    </div>
    <button class="simge-dugme rc-kapat" type="button" onclick={() => tercihler.yaz("rubychatKartiKapali", true)} aria-label={t("rubychatAlan.kapat")}>
      <Ikon ad="kapat" boyut={18} />
    </button>
  </section>
{/snippet}

<!-- One filter button, always in the first heading: under all the cards it was two screens down and nobody found it
     Tek filtre düğmesi, hep ilk başlıkta: bütün kartların altındayken iki ekran aşağıda kalıyor, bulunmuyordu -->
{#snippet suzgecDugmesi()}
  <button type="button" class="suzgec-dugme" class:etkin={!!suzgecAdi} aria-haspopup="dialog" aria-expanded={suzgecAcik} onclick={(e) => { suzgecCapa = e.currentTarget.getBoundingClientRect(); suzgecAcik = true; }}>
    <span>{suzgecAdi || t("kesfet.filtrele")}</span><Ikon ad="asagiOk" boyut={16} />
  </button>
{/snippet}

{#snippet populerBolumu()}
  {#if populerOdalar.length > 0}
    <section class="vitrin-bolum" aria-labelledby="kesfet-populer-baslik">
      <div class="bolum-ust">
        <h3 id="kesfet-populer-baslik">{t("kesfet.populer")}</h3>
        {#if gomulu && !tamEkran && populerOdalar.length > 6}
          <button type="button" class="kucuk-hedef bolum-eylem" onclick={() => (populerTumu = !populerTumu)}>
            {populerTumu ? t("kesfet.dahaAz") : t("kesfet.tumunuGor", { n: populerOdalar.length })}
          </button>
        {/if}
        {#if ilkBolum === "populer"}{@render suzgecDugmesi()}{/if}
      </div>
      <div class:kart-izgara={gomulu} class:kart-serit={!gomulu} data-kaydirma-yok>
        {#each gorunenPopuler as o (o.odaId)}
          <div class="kart-sarici">
            <KesfetKarti
              oda={o}
              uzun={tercihler.d.kesfetUzun}
              mesgul={!!odayaGir.suren[o.odaId]}
              secili={gomulu && seciliId === o.odaId}
              ononizle={() => onizle(o)}
              onkatil={() => katil(o)}
            />
          </div>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet alanlarBolumu()}
  {#if dizinAlanlar.length > 0}
    <section class="vitrin-bolum" aria-labelledby="kesfet-alanlar-baslik">
      <div class="bolum-ust">
        <h3 id="kesfet-alanlar-baslik">{t("kesfet.alanlarBolum")}</h3>
        {#if gomulu && !tamEkran && dizinAlanlar.length > 4}
          <button type="button" class="kucuk-hedef bolum-eylem" onclick={() => (alanlarTumu = !alanlarTumu)}>
            {alanlarTumu ? t("kesfet.dahaAz") : t("kesfet.tumunuGor", { n: dizinAlanlar.length })}
          </button>
        {/if}
        {#if ilkBolum === "alan"}{@render suzgecDugmesi()}{/if}
      </div>
      <div class:kart-izgara={gomulu} class:kart-serit={!gomulu} data-kaydirma-yok>
        {#each gorunenAlanlar as o (o.odaId)}
          <div class="kart-sarici">
            <KesfetKarti
              oda={o}
              uzun={tercihler.d.kesfetUzun}
              altOdaSayisi={alanAltSayisi(o.odaId)}
              mesgul={!!odayaGir.suren[o.odaId]}
              secili={gomulu && seciliId === o.odaId}
              ononizle={() => onizle(o)}
              onkatil={() => katil(o)}
            />
          </div>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet digerSunucularBolumu()}
  {#if digerSunucular.length > 0}
    <section class="vitrin-bolum" aria-labelledby="kesfet-sunucular-baslik">
      <div class="bolum-ust">
        <h3 id="kesfet-sunucular-baslik">{t("kesfet.baskaSunucular")}</h3>
      </div>
      <div class:sunucu-izgara={gomulu} class:sunucu-serit={!gomulu} data-kaydirma-yok>
        {#each digerSunucular as s (s.alan)}
          <button type="button" class="sunucu-kart" onclick={() => sunucuSec(s.alan)}>
            <Avatar harf={s.alan.slice(0, 1).toUpperCase()} boyut={38} anahtar={s.alan} />
            <span class="sunucu-kart-metin">
              <strong>{s.alan}</strong>
              <small>{t(s.aciklama)}</small>
            </span>
          </button>
        {/each}
      </div>
    </section>
  {/if}
{/snippet}

{#snippet odaSatirlari(liste: readonly BulunanOda[])}
  <ul class="liste" class:gomulu-liste={gomulu}>
    {#each liste as o (o.odaId)}
      {@const ad = odaAdi(o)}
      {@const harf = odaHarfi(ad)}
      <li>
        <button
          class="oda-satir"
          class:secili={gomulu && seciliId === o.odaId}
          type="button"
          aria-current={gomulu && seciliId === o.odaId ? "true" : undefined}
          aria-label="{t('kesfet.onizle', { ad })}, {t('kesfet.uye', { n: sayiBicimle(o.uyeSayisi) })}"
          onclick={() => onizle(o)}
        >
          <Avatar {harf} mxc={o.avatarMxc} boyut={44} anahtar={o.odaId} />
          <span class="satir-metin">
            <span class="satir-ust"><b>{ad}</b>{#if o.alan}<span class="etiket">{t("kesfet.alanEtiket")}</span>{/if}</span>
            {#if o.konu}<span class="satir-konu">{o.konu}</span>{/if}
          </span>
          <span class="uye-sayi"><Ikon ad="kisi" boyut={16} />{sayiBicimle(o.uyeSayisi)}</span>
        </button>
      </li>
    {/each}
  </ul>

  {#if devamYukleniyor}
    <KesfetIskelet {gomulu} sadeceSatir />
  {:else if devamHata}
    <div class="hata-satir">
      <span>{t("kesfet.hata")}</span>
      <button class="buton metin hata-dugme" type="button" onclick={() => void yukle(true)}>{t("giris.tekrarDene")}</button>
    </div>
  {:else if sonraki && !hata}
    <div class="devam" use:sonsuzGozle>
      <button class="buton metin devam-dugme" type="button" onclick={() => void yukle(true)}>{t("kesfet.dahaFazla")}</button>
    </div>
  {/if}
{/snippet}

<!-- Heading and the single filter button, the same above search results · Başlık ve tek filtre düğmesi; arama sonuçlarının üstünde de aynısı -->
{#snippet listeBolumu()}
  <section class="vitrin-bolum" aria-labelledby="kesfet-tum-baslik">
    <div class="bolum-ust">
      <h3 id="kesfet-tum-baslik">{t(aramaModu || suzgecAdi ? "kesfet.sonuclar" : "kesfet.digerOdalar")}</h3>
      {#if suzgecAdi}<button type="button" class="kucuk-hedef bolum-eylem temiz" onclick={suzgecTemizle}>{t("kesfet.suzgecKaldir")}</button>{/if}
      {#if aramaModu || suzuluyor || ilkBolum === "liste"}{@render suzgecDugmesi()}{/if}
    </div>
    {#if suzulmusOdalar.length === 0 && !sonraki && !devamYukleniyor}<p class="suzgec-bos">{t("kesfet.yok")}</p>{/if}
    {@render odaSatirlari(suzulmusOdalar)}
  </section>
{/snippet}

{#snippet anaGovde()}
  {#if adres}
    <ul class="liste" class:gomulu-liste={gomulu}>
      <li>
        <button class="satir" type="button" data-dalga onclick={adresiGoster}>
          <span class="yer"><Ikon ad="sohbet" boyut={22} /></span>
          <span class="yazilar"><b>{adres}</b><small>{t("giris.odayiGoster")}</small></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
      </li>
    </ul>
  {:else if aramaModu}
    {#if ilkYukleniyor && odalarListe.length === 0}
      <KesfetIskelet aramaModu {gomulu} />
    {:else if hata}
      <div class="hata-satir" role="alert">
        <span>{t("kesfet.hata")}</span>
        <button class="buton metin hata-dugme" type="button" onclick={() => void yukle(false)}>{t("giris.tekrarDene")}</button>
      </div>
    {:else if odalarListe.length === 0 && !tur}
      <BosDurum
        maskot="arama"
        boyut={84}
        baslik={t("kesfet.yok")}
        eylem={t("kesfet.aramaTemizle")}
        onEylem={() => (sorgu = "")}
      />
    {:else}
      {@render listeBolumu()}
    {/if}
  {:else}
    <!-- Showcase mode (empty search) · Vitrin kipi (arama boş) -->
    {#if rubychatKartGorunur && !(suzuluyor && suzgecAdi)}
      {@render rubychatKarti()}
    {/if}

    {#if ilkYukleniyor && odalarListe.length === 0}
      <KesfetIskelet {gomulu} />
    {:else if hata}
      <div class="hata-satir" role="alert">
        <span>{t("kesfet.hata")}</span>
        <button class="buton metin hata-dugme" type="button" onclick={() => void yukle(false)}>{t("giris.tekrarDene")}</button>
      </div>
      {@render digerSunucularBolumu()}
    {:else if odalarListe.length === 0}
      <BosDurum
        maskot="arama"
        boyut={88}
        baslik={t("kesfet.dizinBosBaslik")}
        metin={t("kesfet.bos")}
        eylem={t("kesfet.baskaSunucuDene")}
        onEylem={() => sunucuSeciciAc(sunucuDugmeEl)}
      />
      {@render digerSunucularBolumu()}
    {:else if suzuluyor && suzgecAdi}
      {@render listeBolumu()}
    {:else}
      {#if ilkTur === "alan"}
        {@render alanlarBolumu()}
        {@render populerBolumu()}
      {:else}
        {@render populerBolumu()}
        {@render alanlarBolumu()}
      {/if}

      {#if suzgecAdi || sonraki || suzulmusOdalar.length > 0 || konuCipleri.length >= 2}
        {@render listeBolumu()}
      {/if}
    {/if}
  {/if}
{/snippet}

{#if gomulu}
  <div class="kesfet-sayfa" class:tekli={sayfaEn >= 760} class:uzun={tercihler.d.kesfetUzun} bind:clientWidth={sayfaEn}>
    <!-- Lies over the list and only ever changes its own box, so slimming down never moves what is being read
         Listenin üstünde durur ve yalnızca kendi kutusunu değiştirir; incelmesi okunan yeri kaydırmaz -->
    <header class="k-ust" class:ince class:dar={sayfaEn < 560} class:tek={sayfaEn >= 760} class:kenar={kaydi} style:--ad-en="{adEn}px" style:--eylem-en="{eylemEn}px">
      <h1 bind:offsetWidth={adEn}>{t("ray.kesfet")}</h1>
      <div class="k-eylem" bind:offsetWidth={eylemEn}>
        {@render sunucuDugmesi()}
        {#snippet tamDugme(ad: string)}<button class="simge-dugme" type="button" aria-label={ad} title={ad} onclick={() => tercihler.yaz("kesfetTam", !tercihler.d.kesfetTam)}><Ikon ad={tamEkran ? "tamEkranCik" : "tamEkran"} boyut={18} /></button>{/snippet}
        {@render tamDugme(t(tamEkran ? "bildirimMerkezi.kucult" : "bildirimMerkezi.tamEkran"))}
      </div>
      <div class="k-ara">{@render aramaKutusu(t(ince && sayfaEn < 560 ? "kesfet.araYer" : "kesfet.dizinAraYer"))}</div>
    </header>

    <div
      class="gomulu-govde"
      bind:this={govdeEl}
      bind:offsetWidth={govdeDis}
      bind:clientWidth={govdeIc}
      style:--cubuk="{Math.max(0, govdeDis - govdeIc)}px"
      onscroll={(e) => kaydirildi((e.currentTarget as HTMLElement).scrollTop)}
    >
      {@render anaGovde()}
    </div>
  </div>
{:else}
  <AltSayfa baslik={t("kesfet.baslik")} enli onkapat={() => onkapat?.()}>
    <div class="kesfet" class:uzun={tercihler.d.kesfetUzun} bind:this={kesfetKokEl}>
      <div class="ust-satir">
        <div class="ust-ara">{@render aramaKutusu(t("kesfet.araYer"))}</div>
        {@render sunucuDugmesi()}
      </div>

      {@render anaGovde()}
    </div>
  </AltSayfa>
{/if}

{#if suzgecAcik}
  <KesfetSuzgec bind:tur bind:konu={seciliKonu} konular={konuCipleri} capa={suzgecCapa} onkapat={suzgecKapandi} />
{/if}

{#if sunucuSeciciAcik}
  <SunucuSecici
    secili={sunucu}
    {benimSunucum}
    {sonSunucular}
    capa={sunucuCapa}
    onsec={sunucuSec}
    onkapat={() => (sunucuSeciciAcik = false)}
  />
{/if}

{#if onizlenen}
  <OdaOnizlemeSayfasi
    oda={onizlenen}
    dizin={odalarListe}
    onsec={(o) => (onizlenen = o)}
    mesgul={!!odayaGir.suren[onizlenen.odaId]}
    onkatil={() => { if (onizlenen) katil(onizlenen); }}
    onkapat={() => (onizlenen = null)}
  />
{/if}

<style>
  .kesfet-sayfa {
    flex: 1;
    min-height: 0;
    min-width: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  /* Compact "server.org ▾" trigger button · Kompakt "sunucu.org ▾" seçici düğmesi */
  .sunucu-dugme {
    flex: 0 1 auto;
    min-height: 44px;
    max-width: 12rem;
    min-width: 0;
    padding: 0 12px 0 14px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    color: var(--yazi);
    font-size: .8125rem;
    font-weight: 600;
    white-space: nowrap;
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .sunucu-dugme:hover {
      background: var(--uzerine-2);
    }
  }
  .sunucu-dugme:active {
    background: var(--basili-2);
  }
  .sunucu-dugme.acik {
    background: var(--ton);
    border-color: var(--ton);
    color: var(--ton-ustu);
  }
  .sunucu-ad {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .sunucu-ok {
    flex: none;
    display: inline-flex;
    color: var(--yazi-2);
    transition: transform var(--sure-hizli) var(--egri-cikis);
  }
  .sunucu-dugme.acik .sunucu-ok {
    color: var(--ton-ustu);
    transform: rotate(180deg);
  }

  .kesfet-sayfa .sunucu-dugme {
    margin-right: 4px;
  }
  .kesfet-sayfa { position: relative; isolation: isolate; --ust-pay: env(safe-area-inset-top, 0px); --ust-tam: calc(var(--ust-pay) + 8.25rem); }
  .k-ust {
    position: absolute; z-index: 2; inset: 0 0 auto; height: var(--ust-tam); overflow: hidden; contain: strict;
    background: var(--zemin); border-bottom: 1px solid transparent;
    transition: height var(--sure-orta) var(--egri-ac), border-color var(--sure-hizli) var(--egri-cikis);
  }
  .k-ust.ince { height: calc(var(--ust-pay) + 3.75rem); }
  .k-ust.kenar { border-bottom-color: var(--kenar-ince); }
  .k-ust h1 {
    position: absolute; top: calc(var(--ust-pay) + 1.125rem); left: 1rem; margin: 0; font-size: 1.625rem; line-height: 2rem; font-weight: 700; letter-spacing: -.01em; white-space: nowrap;
    transform-origin: left center; transition: transform var(--sure-orta) var(--egri-ac), opacity var(--sure-hizli) var(--egri-cikis);
  }
  .k-ust.ince h1 { transform: translate3d(0, -.25rem, 0) scale(.77); }
  .k-ust.ince.dar h1 { opacity: 0; }
  .k-eylem { position: absolute; top: calc(var(--ust-pay) + .625rem); right: .75rem; height: 3rem; display: flex; align-items: center; transition: transform var(--sure-orta) var(--egri-ac); }
  .k-ust.ince .k-eylem { transform: translate3d(0, -.25rem, 0); }
  .k-ara { position: absolute; top: calc(var(--ust-pay) + 4.25rem); left: 1rem; right: 1rem; transition: top var(--sure-orta) var(--egri-ac), left var(--sure-orta) var(--egri-ac), right var(--sure-orta) var(--egri-ac); }
  .k-ara :global(.alan-kutu) { min-height: 3.125rem; transition: min-height var(--sure-orta) var(--egri-ac); }
  .k-ust.ince .k-ara { top: calc(var(--ust-pay) + .375rem); left: calc(var(--ad-en) * .77 + 2rem); right: calc(var(--eylem-en) + 1.25rem); }
  .k-ust.ince.dar .k-ara { left: 1rem; }
  .k-ust.ince .k-ara :global(.alan-kutu) { min-height: 2.75rem; }
  /* Wide page: one row from the start, the search in the middle and no wider than what is typed into it · Geniş sayfa: baştan tek satır; arama ortada, içine yazılandan geniş değil */
  .kesfet-sayfa.tekli { --ust-tam: calc(var(--ust-pay) + 4.5rem); }
  .k-ust.tek .k-ara, .k-ust.tek.ince .k-ara { top: calc(var(--ust-pay) + .875rem); left: 50%; right: auto; width: min(26rem, 100% - 2 * max(var(--ad-en), var(--eylem-en)) - 4rem); translate: -50% 0; transition: transform var(--sure-orta) var(--egri-ac); }
  .k-ust.tek.ince .k-ara { transform: translate3d(0, -.375rem, 0); }
  .k-ust.tek .k-ara :global(.alan-kutu) { min-height: 2.75rem; }
  .k-ust.tek .k-ara :global(input) { height: 2.625rem; }
  .gomulu-govde::-webkit-scrollbar-track { margin-top: var(--ust-tam); }
  .gomulu-govde {
    container-type: inline-size;
    flex: 1;
    min-height: 0;
    min-width: 0;
    width: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
    padding: calc(var(--ust-tam) + 4px) calc(16px - min(var(--cubuk, 0px), 14px)) 24px 16px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }


  /* Phone AltSayfa body: as wide as the sheet itself (it takes back the sheet's 20px side padding), so the strips below can run to the
     sheet's edge; overflow-x clip keeps them from widening it.
     Telefon AltSayfa gövdesi: sayfanın kendisi kadar geniş (sayfanın 20px yan boşluğunu geri alır); böylece alttaki şeritler sayfanın
     kenarına uzanır. overflow-x clip sayfayı taşırmalarını önler. */
  .kesfet {
    min-width: 0;
    margin-inline: -20px;
    padding-inline: 20px;
    overflow-x: clip;
    display: flex;
    flex-direction: column;
    gap: 18px;
  }
  .ust-satir {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .ust-ara {
    flex: 1 1 11rem;
    min-width: 0;
  }
  .ust-satir .sunucu-dugme {
    max-width: 100%;
  }

  .ara {
    min-height: 48px;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 4px 0 14px;
    color: var(--yazi-2);
  }
  .ara input {
    flex: 1;
    min-width: 0;
    height: 46px;
    padding-right: 8px;
    background: none;
    border: 0;
    outline: none;
    color: var(--yazi);
    font-size: .9375rem;
  }
  .temizle {
    color: var(--yazi-2);
  }

  /* Section chrome · Bölüm başlık ve çerçevesi */
  .vitrin-bolum {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    min-width: 0;
  }
  .bolum-ust {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
  }
  .bolum-ust h3 {
    font-family: var(--baslik-tipi);
    font-size: .9375rem;
    font-weight: 700;
    line-height: 1.3;
    color: var(--yazi);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bolum-ust:has(> .suzgec-dugme) { align-items: center; }
  .bolum-ust:has(> .suzgec-dugme) h3 { flex: 1; }
  .bolum-eylem.temiz { margin: 0; }
  .suzgec-dugme {
    flex: none; max-width: 65%; min-height: 44px; padding: 0 10px 0 14px; display: inline-flex; align-items: center; gap: 6px; border-radius: var(--kose-2);
    background: var(--yuzey-2); border: 1px solid var(--kenar-ince); color: var(--yazi); font-size: .875rem; font-weight: 600;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .suzgec-dugme span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .suzgec-dugme.etkin { background: var(--ton); border-color: transparent; color: var(--ton-ustu); }
  @media (hover: hover) { .suzgec-dugme:not(.etkin):hover { background: var(--uzerine-2); } }
  .suzgec-dugme:not(.etkin):active { background: var(--basili-2); }
  .suzgec-bos { margin: 0; padding: 16px 4px; font-size: .875rem; color: var(--yazi-2); }
  .bolum-eylem {
    flex: none;
    margin: -4px -8px;
    padding: 4px 8px;
    border-radius: var(--kose-1);
    font-size: .8125rem;
    font-weight: 600;
    color: var(--vurgu);
    white-space: nowrap;
  }
  @media (hover: hover) {
    .bolum-eylem:hover {
      background: var(--uzerine);
    }
  }
  .bolum-eylem:active {
    background: var(--basili);
  }

  /* Banner of the official rubychat space: the drawing on top, beside the words where there is room · Resmî rubychat alanının tanıtımı: çizim üstte, yer varsa yazının yanında */
  .rc-kart { position: relative; flex: none; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; border-radius: var(--kose-3); background: var(--ton); color: var(--ton-ustu); }
  .rc-sahne { height: min(8.5rem, 38vw); padding: .75rem 2.5rem 0; }
  .rc-bilgi { min-width: 0; display: grid; gap: .375rem; padding: 1rem; background: color-mix(in srgb, var(--vurgu) 14%, var(--ton)); }
  .rc-bilgi strong { font-family: var(--baslik-tipi); font-size: 1.25rem; font-weight: 700; line-height: 1.25; text-wrap: balance; }
  .rc-metin { font-size: .9375rem; line-height: 1.45; text-wrap: pretty; }
  .rc-alt { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem .875rem; margin-top: .5rem; }
  .rc-eylem { width: auto; min-height: 44px; padding-inline: 1.25rem; }
  .rc-meta { font-size: .8125rem; font-variant-numeric: tabular-nums; }
  .rc-kapat { position: absolute; top: .25rem; right: .25rem; color: var(--ton-ustu); }
  :global([data-sekil="yatay"]) .rc-kart { grid-template-columns: minmax(0, 1fr) 15rem; }

  /* Horizontal card strips (phone) · Yatay kart şeritleri (telefon) */
  .kart-serit {
    display: flex;
    gap: 10px;
    min-width: 0;
    margin-inline: -20px;
    padding-inline: 20px;
    scroll-padding-inline: 20px;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .kart-serit::-webkit-scrollbar {
    display: none;
  }
  .kart-serit .kart-sarici {
    flex: 0 0 min(224px, 76%);
    min-width: 0;
    scroll-snap-align: start;
    display: flex;
  }
  .kart-serit .kart-sarici > :global(*) {
    flex: 1;
  }

  /* Responsive card grid (desktop/tablet gomulu): horizontal strip below 21rem (landscape / 1.35x text), 2–4 columns wider. */
  /* Duyarlı kart ızgarası (masaüstü/tablet gömülü): 21rem altında yatay şerit (yatay telefon / 1.35x yazı), genişte 2–4 sütun. */
  .kart-izgara {
    display: flex;
    gap: 10px;
    width: 100%;
    min-width: 0;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .kart-izgara::-webkit-scrollbar {
    display: none;
  }
  .kart-izgara .kart-sarici {
    flex: 0 0 min(216px, 80%);
    min-width: 0;
    scroll-snap-align: start;
    display: flex;
  }
  .kart-izgara .kart-sarici > :global(*) {
    flex: 1;
  }
  @container (min-width: 21rem) {
    .kart-izgara {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      overflow: visible;
      scroll-snap-type: none;
      padding-bottom: 0;
    }
    .kart-izgara .kart-sarici {
      flex: none;
      width: auto;
    }
  }
  @container (min-width: 35rem) {
    .kart-izgara {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @container (min-width: 50rem) {
    .kart-izgara {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  /* Room for both: words on the left, the drawing on the right · İkisine de yer var: solda yazı, sağda çizim */
  @container (min-width: 32rem) {
    .rc-kart { grid-template-columns: minmax(19rem, 1fr) minmax(11rem, 22rem); }
    .rc-sahne { order: 2; height: auto; min-height: 9.5rem; position: relative; padding: 0; }
    .rc-sahne :global(svg) { position: absolute; inset: .625rem 2rem 0 0; width: calc(100% - 2rem); height: calc(100% - .625rem); }
    .rc-bilgi { background: none; align-content: center; padding: 1.25rem 1rem 1.25rem 1.5rem; }
    .rc-bilgi strong { font-size: 1.5rem; }
  }
  @container (min-width: 46rem) {
    .liste.gomulu-liste { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @container (min-width: 80rem) {
    .liste.gomulu-liste { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  }
  @container (min-width: 72rem) {
    .kart-izgara {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }
  @container (min-width: 96rem) {
    .kart-izgara {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }

  /* Whole descriptions · Uzun açıklamalar */
  .uzun .kart-izgara { grid-template-columns: minmax(0, 1fr); }
  .uzun .liste.gomulu-liste { grid-template-columns: minmax(0, 1fr); }
  .uzun .kart-serit > .kart-sarici { flex-basis: 86%; }
  @container (min-width: 38rem) {
    .uzun .kart-izgara { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
  @container (min-width: 64rem) {
    .uzun .kart-izgara { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .uzun .liste.gomulu-liste { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  /* Explore other servers · Başka sunucuları keşfet */
  .sunucu-serit {
    display: flex;
    gap: 8px;
    min-width: 0;
    margin-inline: -20px;
    padding-inline: 20px;
    scroll-padding-inline: 20px;
    overflow-x: auto;
    overflow-y: hidden;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .sunucu-serit::-webkit-scrollbar {
    display: none;
  }
  .sunucu-serit .sunucu-kart {
    flex: 0 0 min(210px, 74%);
    scroll-snap-align: start;
  }
  .sunucu-izgara {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    min-width: 0;
  }
  @container (min-width: 21rem) {
    .sunucu-izgara {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (min-width: 40rem) {
    .sunucu-izgara {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .sunucu-kart {
    min-width: 0;
    min-height: 58px;
    padding: 8px 12px 8px 10px;
    border-radius: var(--kose-3);
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    display: flex;
    align-items: center;
    gap: 10px;
    text-align: left;
    color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .sunucu-kart:hover {
      background: var(--uzerine-2);
      border-color: var(--kenar);
    }
  }
  .sunucu-kart:active {
    background: var(--basili-2);
  }
  .sunucu-kart-metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .sunucu-kart-metin strong {
    font-size: .875rem;
    font-weight: 600;
    line-height: 1.25;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sunucu-kart-metin small {
    font-size: .75rem;
    line-height: 1.3;
    color: var(--yazi-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* All rooms & search result rows · Tüm odalar ve arama sonuç satırları */
  .liste {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
    min-width: 0;
  }
  .satir {
    width: 100%;
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px;
    border-radius: var(--kose-3);
    text-align: left;
    color: var(--yazi);
  }
  @media (hover: hover) {
    .satir:hover {
      background: var(--uzerine);
    }
  }
  .satir:focus-visible {
    background: var(--yuzey-2);
  }
  .yer {
    width: 40px;
    height: 40px;
    border-radius: var(--kose-2);
    display: grid;
    place-items: center;
    background: var(--yuzey-2);
    color: var(--vurgu);
    flex: none;
  }

  /* One card per room: picture, name, one line, members; the rest is in the preview · Oda başına bir kart: resim, ad, tek satır, üye; gerisi önizlemede */
  .oda-satir {
    width: 100%; min-height: 68px; display: flex; align-items: center; gap: 12px; padding: 10px 14px 10px 12px; border-radius: var(--kose-2); text-align: left;
    background: var(--yuzey-2); border: 1px solid var(--kenar-ince); color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .oda-satir:not(.secili):hover { border-color: color-mix(in srgb, var(--vurgu) 45%, var(--kenar-ince)); background: color-mix(in srgb, var(--ton) 22%, var(--yuzey-2)); }
  }
  .oda-satir:not(.secili):active { background: color-mix(in srgb, var(--ton) 42%, var(--yuzey-2)); }
  .oda-satir.secili { border-color: var(--vurgu); background: color-mix(in srgb, var(--ton) 45%, var(--yuzey-2)); }
  .satir-metin { flex: 1; min-width: 0; display: grid; gap: 3px; }
  .satir-ust { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .satir-ust b, .satir-konu { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .satir-ust b { font-size: .9375rem; font-weight: 600; line-height: 1.3; }
  .satir-konu { font-size: .8125rem; line-height: 1.4; color: var(--yazi-2); }
  /* Whole descriptions: larger text and fewer columns, so a line stays easy to follow · Uzun açıklamalar: daha büyük yazı, daha az sütun; satır kolay izlenir */
  .uzun .oda-satir { align-items: flex-start; padding-block: 14px; }
  .uzun .satir-ust b { font-size: 1.0625rem; white-space: normal; }
  .uzun .satir-konu { max-width: 70ch; font-size: .9375rem; line-height: 1.5; white-space: normal; overflow-wrap: anywhere; color: var(--yazi); display: -webkit-box; -webkit-line-clamp: 8; line-clamp: 8; -webkit-box-orient: vertical; }
  .uye-sayi { flex: none; display: inline-flex; align-items: center; gap: 4px; font-size: .875rem; font-weight: 600; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .yazilar {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .yazilar b,
  .yazilar small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .yazilar b {
    font-weight: 600;
    font-size: .9375rem;
  }
  .yazilar small {
    font-size: .8125rem;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
  }
  .etiket {
    flex: none;
    padding: 1px 6px;
    border-radius: var(--kose-0);
    background: var(--yuzey-3);
    font-size: .6875rem;
    font-weight: 600;
    color: var(--yazi-2);
    white-space: nowrap;
  }
  /* Single-line error bar + retry · Tek satır hata çubuğu + tekrar dene */
  .hata-satir {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 10px 14px;
    border-radius: var(--kose-2);
    background: color-mix(in srgb, var(--hata) 12%, var(--zemin));
    border: 1px solid color-mix(in srgb, var(--hata) 35%, transparent);
    color: var(--hata);
    font-size: .875rem;
    line-height: 1.4;
  }
  .hata-dugme {
    width: auto;
    flex: none;
    min-height: 44px;
    padding: 0 12px;
    font-size: .875rem;
  }
  .devam {
    display: flex;
    justify-content: center;
    padding-top: 4px;
  }
  .devam-dugme {
    width: auto;
    min-height: 44px;
    padding: 0 16px;
  }
</style>
