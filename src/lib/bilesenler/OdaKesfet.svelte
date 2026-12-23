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
  import { bulunanaGir, girilemez, GIRIS_METNI, icerideAc, odaEylemi, odayaGir } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { RUBYCHAT_ALAN_AD, RUBYCHAT_ALAN_ID, rubychatUyeMi, rubychatVia } from "../durum/rubychatAlan";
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
  import Baslik from "./Baslik.svelte";
  import BosDurum from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import Maskot from "./Maskot.svelte";
  import OdaOnizlemeSayfasi from "./OdaOnizlemeSayfasi.svelte";
  import KesfetIskelet from "./kesfet/KesfetIskelet.svelte";
  import KesfetKarti from "./kesfet/KesfetKarti.svelte";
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
    onsec?: (oda: BulunanOda, sunucu: string) => void;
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
  // Width a classic scrollbar takes from the body (0 where it floats over the content), so the cards keep the search box's right edge.
  // Klasik kaydırma çubuğunun gövdeden aldığı en (içeriğin üstünde yüzdüğü yerde 0); kartların sağ kenarı arama kutusuyla aynı kalır.
  let govdeDis = $state(0);
  let govdeIc = $state(0);
  let sorgu = $state("");
  // svelte-ignore state_referenced_locally
  let tur = $state<"" | "oda" | "alan">(ilkTur);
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

  // Room preview modal state (phone mode) · Oda önizleme penceresi durumu (telefon kipi)
  let onizlenen = $state<BulunanOda | null>(null);

  const ARAMA_TURLERI: [("" | "oda" | "alan"), "kesfet.hepsi" | "kesfet.odalar" | "kesfet.alanlar"][] = [
    ["", "kesfet.hepsi"],
    ["oda", "kesfet.odalar"],
    ["alan", "kesfet.alanlar"],
  ];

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
  const aktifKonuOzeti = $derived(aktifKonu ? konuCipleri.find((k) => k.id === aktifKonu) ?? null : null);
  const suzulmusOdalar = $derived(konuylaSuz(odalarListe, aktifKonu));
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
        seciliKonu = null;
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

  function basaKaydir() {
    const kap = govdeEl ?? kesfetKokEl?.closest<HTMLElement>(".icerik");
    if (!kap || kap.scrollTop <= 0) return;
    kap.scrollTo({ top: 0, behavior: hareketVar() ? "smooth" : "instant" });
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
      seciliKonu = null;
      populerTumu = false;
      alanlarTumu = false;
    }
    basaKaydir();
  }

  function konuDegistir(id: KonuId) {
    seciliKonu = seciliKonu === id ? null : id;
    otoSayfa = 0;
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
    if (id) icerideAc(id, RUBYCHAT_ALAN_AD, true);
  }

  function onizle(o: BulunanOda) {
    if (gomulu && onsec) onsec(o, listeSunucusu || sunucu);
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
    <div class="rc-ust">
      <span class="rc-etiket">{t("kesfet.oneCikan")}</span>
      <button
        class="simge-dugme rc-kapat"
        type="button"
        onclick={() => tercihler.yaz("rubychatKartiKapali", true)}
        aria-label={t("rubychatAlan.kapat")}
      >
        <Ikon ad="kapat" boyut={18} />
      </button>
    </div>
    <div class="rc-govde">
      <div class="rc-maskot">
        <Maskot poz="selam" boyut={56} />
      </div>
      <div class="rc-bilgi">
        <strong>{RUBYCHAT_ALAN_AD}</strong>
        <span class="rc-meta">{rubychatMeta}</span>
        <p class="rc-metin">{t("rubychatAlan.aciklama")}</p>
      </div>
    </div>
    <button
      class="buton {rubychatUye ? 'tonlu' : 'birincil'} rc-eylem"
      type="button"
      disabled={!!odayaGir.suren[RUBYCHAT_ALAN_ID]}
      onclick={() => void rubychatKatil()}
    >
      {#if odayaGir.suren[RUBYCHAT_ALAN_ID]}<span class="yuklenme"></span>{/if}
      {rubychatUye ? t("rubychatAlan.ac") : t("rubychatAlan.katil")}
    </button>
  </section>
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
      </div>
      <div class:kart-izgara={gomulu} class:kart-serit={!gomulu} data-kaydirma-yok>
        {#each gorunenPopuler as o (o.odaId)}
          <div class="kart-sarici">
            <KesfetKarti
              oda={o}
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
      </div>
      <div class:kart-izgara={gomulu} class:kart-serit={!gomulu} data-kaydirma-yok>
        {#each gorunenAlanlar as o (o.odaId)}
          <div class="kart-sarici">
            <KesfetKarti
              oda={o}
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
      {@const eylem = odaEylemi(o)}
      {@const harf = odaHarfi(ad)}
      {#if gomulu}
        <li>
          <button
            class="oda-gomulu"
            class:secili={seciliId === o.odaId}
            type="button"
            aria-current={seciliId === o.odaId ? "true" : undefined}
            aria-label={t("kesfet.onizle", { ad })}
            onclick={() => onizle(o)}
          >
            <Avatar {harf} mxc={o.avatarMxc} boyut={44} anahtar={o.odaId} />
            <div class="gomulu-metin">
              <div class="gomulu-satir-ust">
                <b class="gomulu-ad">{ad}</b>
                {#if o.alan}<span class="etiket">{t("kesfet.alanEtiket")}</span>{/if}
                <span class="uye-sayi">{t("kesfet.uye", { n: sayiBicimle(o.uyeSayisi) })}</span>
              </div>
              {#if o.adres}<span class="adres-mono">{o.adres}</span>{/if}
              {#if o.konu}<p class="konu">{o.konu}</p>{/if}
            </div>
          </button>
        </li>
      {:else}
        <li class="oda">
          <button
            class="oda-bilgi"
            type="button"
            onclick={() => onizle(o)}
            aria-label={t("kesfet.onizle", { ad })}
          >
            <Avatar {harf} mxc={o.avatarMxc} boyut={44} anahtar={o.odaId} />
            <div class="yazilar">
              <span class="satir-ad-kap">
                <b>{ad}</b>
                {#if o.alan}<span class="etiket">{t("kesfet.alanEtiket")}</span>{/if}
              </span>
              <small>{t("kesfet.uye", { n: sayiBicimle(o.uyeSayisi) })}{#if o.adres && o.adres !== ad}{" · "}{o.adres}{/if}</small>
              {#if o.konu}<p class="konu">{o.konu}</p>{/if}
            </div>
          </button>
          <button
            class="buton {eylem === 'ac' ? 'tonlu' : 'birincil'} kucuk katil-dugme"
            type="button"
            disabled={!!odayaGir.suren[o.odaId] || girilemez(eylem)}
            onclick={() => katil(o)}
          >
            {#if odayaGir.suren[o.odaId]}<span class="yuklenme"></span>{/if}{t(GIRIS_METNI[eylem])}
          </button>
        </li>
      {/if}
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
    {:else if odalarListe.length === 0}
      <BosDurum
        maskot="arama"
        boyut={84}
        baslik={t("kesfet.yok")}
        eylem={t("kesfet.aramaTemizle")}
        onEylem={() => (sorgu = "")}
      />
    {:else}
      {@render odaSatirlari(odalarListe)}
    {/if}
  {:else}
    <!-- Showcase mode (empty search) · Vitrin kipi (arama boş) -->
    {#if rubychatKartGorunur}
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
    {:else}
      {#if ilkTur === "alan"}
        {@render alanlarBolumu()}
        {@render populerBolumu()}
      {:else}
        {@render populerBolumu()}
        {@render alanlarBolumu()}
      {/if}

      {@render digerSunucularBolumu()}

      {#if konuCipleri.length >= 2}
        <section class="vitrin-bolum" aria-labelledby="kesfet-konular-baslik">
          <div class="bolum-ust">
            <h3 id="kesfet-konular-baslik">{t("kesfet.konular")}</h3>
            {#if aktifKonu}
              <button type="button" class="kucuk-hedef bolum-eylem" onclick={() => (seciliKonu = null)}>{t("kesfet.suzgecKaldir")}</button>
            {/if}
          </div>
          <div class="konu-cipler" role="group" aria-label={t("kesfet.konular")}>
            {#each konuCipleri as k (k.id)}
              {@const secili = aktifKonu === k.id}
              <button
                type="button"
                class="konu-cip"
                class:secili
                aria-pressed={secili}
                onclick={() => konuDegistir(k.id)}
              >
                <span>{t(k.etiket)}</span>
                <span class="konu-sayi">{k.sayi}</span>
              </button>
            {/each}
          </div>
        </section>
      {/if}

      {#if suzulmusOdalar.length > 0}
        <section class="vitrin-bolum" aria-labelledby="kesfet-tum-baslik">
          <div class="bolum-ust">
            <h3 id="kesfet-tum-baslik">
              {aktifKonuOzeti ? t(aktifKonuOzeti.etiket) : t("kesfet.tumOdalar")}
            </h3>
            <span class="bolum-sayi">{t("kesfet.sonucSayisi", { n: sayiBicimle(suzulmusOdalar.length) })}</span>
          </div>
          {@render odaSatirlari(suzulmusOdalar)}
        </section>
      {/if}
    {/if}
  {/if}
{/snippet}

{#if gomulu}
  <div class="kesfet-sayfa">
    <Baslik baslik={t("ray.kesfet")}>
      {#snippet eylemler()}
        {@render sunucuDugmesi()}
        {@const tamAd = t(tamEkran ? "bildirimMerkezi.kucult" : "bildirimMerkezi.tamEkran")}
        <button class="simge-dugme" type="button" aria-label={tamAd} title={tamAd} onclick={() => tercihler.yaz("kesfetTam", !tercihler.d.kesfetTam)}><Ikon ad={tamEkran ? "tamEkranCik" : "tamEkran"} boyut={18} /></button>
      {/snippet}
    </Baslik>

    <div class="gomulu-ust" class:kenar={kaydi}>
      {@render aramaKutusu(t("kesfet.dizinAraYer"))}

      {#if aramaModu}
        <div class="bolum" role="radiogroup" aria-label={t("kesfet.tur")}>
          {#each ARAMA_TURLERI as [d, a] (d)}
            <button type="button" role="radio" aria-checked={tur === d} class:secili={tur === d} onclick={() => (tur = d)}>
              {t(a)}
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <div
      class="gomulu-govde"
      bind:this={govdeEl}
      bind:offsetWidth={govdeDis}
      bind:clientWidth={govdeIc}
      style:--cubuk="{Math.max(0, govdeDis - govdeIc)}px"
      onscroll={(e) => (kaydi = (e.currentTarget as HTMLElement).scrollTop > 2)}
    >
      {@render anaGovde()}
    </div>
  </div>
{:else}
  <AltSayfa baslik={t("kesfet.baslik")} enli onkapat={() => onkapat?.()}>
    <div class="kesfet" bind:this={kesfetKokEl}>
      <div class="ust-satir">
        <div class="ust-ara">{@render aramaKutusu(t("kesfet.araYer"))}</div>
        {@render sunucuDugmesi()}
      </div>

      {#if aramaModu}
        <div class="bolum" role="radiogroup" aria-label={t("kesfet.tur")}>
          {#each ARAMA_TURLERI as [d, a] (d)}
            <button type="button" role="radio" aria-checked={tur === d} class:secili={tur === d} onclick={() => (tur = d)}>
              {t(a)}
            </button>
          {/each}
        </div>
      {/if}

      {@render anaGovde()}
    </div>
  </AltSayfa>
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
  .gomulu-ust {
    flex: none;
    padding: 0 16px 12px;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    border-bottom: 1px solid transparent;
  }
  .gomulu-ust.kenar {
    border-bottom-color: var(--kenar-ince);
  }
  .gomulu-govde {
    container-type: inline-size;
    flex: 1;
    min-height: 0;
    min-width: 0;
    width: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    overscroll-behavior: contain;
    padding: 12px calc(16px - min(var(--cubuk, 0px), 14px)) 24px 16px;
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

  .bolum {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    padding: 4px;
    gap: 4px;
    border-radius: 16px;
    background: var(--yuzey-2);
  }
  .bolum button {
    min-height: 44px;
    padding: 0 6px;
    border-radius: 12px;
    font-size: .875rem;
    font-weight: 600;
    color: var(--yazi-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bolum button.secili {
    background: var(--yuzey-1);
    color: var(--yazi);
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
  .bolum-sayi {
    flex: none;
    font-size: .75rem;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .bolum-eylem {
    flex: none;
    margin: -4px -8px;
    padding: 4px 8px;
    border-radius: .5rem;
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

  /* Featured official rubychat space card · Öne çıkan resmi rubychat alanı kartı */
  .rc-kart {
    background: var(--yuzey-2);
    border: 1px solid var(--kenar);
    border-radius: .75rem;
    padding: 14px 16px 16px;
    display: grid;
    gap: 12px;
    min-width: 0;
  }
  .rc-ust {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-height: 24px;
  }
  .rc-etiket {
    font-size: .8125rem;
    font-weight: 600;
    color: var(--vurgu);
  }
  .rc-kapat {
    margin: -10px -10px -10px 0;
    color: var(--yazi-2);
  }
  .rc-govde {
    display: flex;
    align-items: flex-start;
    gap: 14px;
    min-width: 0;
  }
  .rc-maskot {
    flex: none;
    width: 64px;
    height: 64px;
    border-radius: 16px;
    background: var(--ton);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .rc-bilgi {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 3px;
  }
  .rc-bilgi strong {
    font-family: var(--baslik-tipi);
    font-size: 1.125rem;
    font-weight: 700;
    line-height: 1.25;
    color: var(--yazi);
  }
  .rc-meta {
    font-size: .8125rem;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
  }
  .rc-metin {
    margin-top: 3px;
    font-size: .875rem;
    line-height: 1.45;
    color: var(--yazi-2);
  }
  .rc-eylem {
    width: 100%;
    min-height: 44px;
    border-radius: 14px;
  }

  /* Landscape phone: the button beside the text, so the rooms below are in sight · Yatay telefon: düğme yazının yanında, alttaki odalar görünür */
  :global([data-sekil="yatay"]) .rc-kart { grid-template-columns: minmax(0, 1fr) auto; column-gap: 16px; row-gap: 4px; padding-bottom: 14px; }
  :global([data-sekil="yatay"]) .rc-ust { grid-column: 1 / -1; }
  :global([data-sekil="yatay"]) .rc-eylem { width: auto; align-self: center; }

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
  @container (min-width: 50rem) {
    .gomulu-govde .rc-eylem { width: auto; min-width: 14rem; justify-self: start; align-self: flex-start; }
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
    border-radius: 16px;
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

  /* Topic chips (plain, no category icons) · Konu çipleri (sade, kategori simgesi yok) */
  .konu-cipler {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    min-width: 0;
  }
  .konu-cip {
    min-height: 44px;
    max-width: 100%;
    padding: 0 14px;
    border-radius: 999px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    color: var(--yazi);
    font-size: .875rem;
    font-weight: 500;
    transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis), color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .konu-cip:hover {
      background: var(--uzerine-2);
    }
  }
  .konu-cip:active {
    background: var(--basili-2);
  }
  .konu-cip.secili {
    background: var(--ton);
    border-color: var(--vurgu);
    color: var(--ton-ustu);
    font-weight: 600;
  }
  .konu-sayi {
    font-size: .75rem;
    color: var(--yazi-2);
    font-variant-numeric: tabular-nums;
  }
  .konu-cip.secili .konu-sayi {
    color: color-mix(in srgb, var(--ton-ustu) 80%, transparent);
  }

  /* All rooms & search result rows · Tüm odalar ve arama sonuç satırları */
  .liste {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    gap: 2px;
    min-width: 0;
  }
  .liste.gomulu-liste {
    margin: 0 -4px;
  }
  .satir {
    width: 100%;
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px;
    border-radius: 16px;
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
    border-radius: 14px;
    display: grid;
    place-items: center;
    background: var(--yuzey-2);
    color: var(--vurgu);
    flex: none;
  }

  .oda-gomulu {
    width: 100%;
    min-height: 56px;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 10px;
    border-radius: 14px;
    text-align: left;
    color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .oda-gomulu:hover {
      background: var(--uzerine);
    }
  }
  .oda-gomulu:active {
    background: var(--basili);
  }
  .oda-gomulu.secili,
  .oda-gomulu.secili:hover {
    background: var(--yuzey-2);
  }
  .gomulu-metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .gomulu-satir-ust {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .gomulu-ad {
    font-weight: 600;
    font-size: .9375rem;
    line-height: 1.3;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
  }
  .uye-sayi {
    margin-left: auto;
    flex: none;
    font-size: .75rem;
    color: var(--yazi-2);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .adres-mono {
    font-family: var(--mono-tipi);
    font-size: .75rem;
    line-height: 1.35;
    color: var(--yazi-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .oda {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .oda-bilgi {
    flex: 1;
    min-width: 0;
    min-height: 56px;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 8px 6px;
    border-radius: 16px;
    text-align: left;
    color: var(--yazi);
  }
  @media (hover: hover) {
    .oda-bilgi:hover {
      background: var(--uzerine);
    }
  }
  .oda-bilgi:active {
    background: var(--basili);
  }
  .yazilar {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .satir-ad-kap {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .satir-ad-kap b {
    font-weight: 600;
    font-size: .9375rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-width: 0;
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
    border-radius: 6px;
    background: var(--yuzey-2);
    font-size: .6875rem;
    font-weight: 600;
    color: var(--yazi-2);
    white-space: nowrap;
  }
  .konu {
    margin: 2px 0 0;
    font-size: .8125rem;
    line-height: 1.4;
    color: var(--yazi-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .katil-dugme {
    flex: none;
    min-width: 72px;
    align-self: center;
  }

  /* Single-line error bar + retry · Tek satır hata çubuğu + tekrar dene */
  .hata-satir {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 10px 14px;
    border-radius: 14px;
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
