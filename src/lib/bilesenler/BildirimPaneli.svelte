<!--
  Notification center panel (mounted once in App.svelte):
   - Phone (!gezinme.genis): bottom sheet via AltSayfa
   - Wide screen (gezinme.genis): 380px popover positioned beside the bell button via capaKonumla, with outside-click, Escape and focus trap.
  Bildirim merkezi paneli (App.svelte'te bir kez bağlanır):
   - Telefon (!gezinme.genis): AltSayfa ile alt sayfa
   - Geniş ekran (gezinme.genis): capaKonumla ile zil düğmesinin yanına hizalanan 380px açılır panel; dışarı tıklama, Esc ve odak tuzağı ile.
-->
<script lang="ts">
  import { tekMenu } from "../tekMenu";
  import { untrack } from "svelte";
  import { capaKonumla, sonCapaAyrinti, type AcilirKonum } from "../capa";
  import { bildirimMerkezi, type BildirimOgesi } from "../durum/bildirimMerkezi.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { guncelleme } from "../durum/guncelleme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { kurulumRaporuAc } from "../durum/kurulum.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { artanSinir } from "../ertele.svelte";
  import { menuCik, menuGir } from "../gecis";
  import { t } from "../i18n";
  import { goreliZaman } from "../zaman-bicim";
  import AltSayfa from "./AltSayfa.svelte";
  import Avatar from "./Avatar.svelte";
  import BosDurum from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  const okunmamislar = $derived(bildirimMerkezi.ogeler.filter((o) => !o.okundu));
  const okunmuslar = $derived(bildirimMerkezi.ogeler.filter((o) => o.okundu));
  const sinir = artanSinir({ toplam: () => (bildirimMerkezi.acik ? bildirimMerkezi.ogeler.length : 0), ilk: 12, adim: 30, sure: "--sure-menu" });
  const gorunenOkunmamis = $derived(okunmamislar.slice(0, sinir.deger));
  const gorunenOkunmus = $derived(okunmuslar.slice(0, Math.max(0, sinir.deger - gorunenOkunmamis.length)));

  // Full screen lasts until the panel closes; Esc / back first returns to the small panel. · Tam ekran panel kapanana dek sürer; Esc / geri önce küçük panele döndürür.
  let tam = $state(false);
  $effect(() => {
    if (!bildirimMerkezi.acik) {
      tam = false;
      acilan = {};
      return;
    }
    if (!tam) return;
    const k = untrack(() => gezinme.katmanAc(() => void (tam = false)));
    return () => gezinme.katmanBirak(k);
  });

  // A message is shown in two lines or whole: for all of them (header button, remembered) or for one row.
  // Mesaj iki satır ya da bütün gösterilir: hepsi için (başlıktaki düğme, hatırlanır) ya da tek satır için.
  let acilan = $state<Record<string, boolean>>({});
  let uzun = $state<Record<string, boolean>>({});
  const butunMu = (o: BildirimOgesi) => acilan[o.id] ?? tercihler.d.bildirimTamMetin;
  function hepsiniDegistir() {
    acilan = {};
    tercihler.yaz("bildirimTamMetin", !tercihler.d.bildirimTamMetin);
  }
  // Only a text that really is cut gets "show more"; an observer reports after layout, so nothing is measured by force.
  // Yalnızca gerçekten kesilen yazıya "devamı" düğmesi çıkar; gözlemci yerleşimden sonra bildirir, zorla ölçüm yapılmaz.
  function kesikMi(n: HTMLElement, id: string) {
    const g = new ResizeObserver(() => {
      if (!n.classList.contains("butun")) uzun[id] = n.scrollHeight > n.clientHeight + 1;
    });
    g.observe(n);
    return { destroy: () => g.disconnect() };
  }

  let panelEl: HTMLDivElement | undefined = $state();
  let ekranW = $state(typeof window !== "undefined" ? window.innerWidth : 1280);
  let ekranH = $state(typeof window !== "undefined" ? window.innerHeight : 800);
  let yenidenOlc = $state(false);

  function konumOlc(vw = ekranW, vh = ekranH, tazele = false): AcilirKonum {
    const en = Math.min(380, vw - 24);
    const kaynak =
      (bildirimMerkezi.tetik?.isConnected ? bildirimMerkezi.tetik : null) ??
      document.querySelector<HTMLElement>('[data-zil-hedef="zil"]');
    // Prefer the pointerdown anchor cached by capa.ts on initial open so frame 0 avoids synchronous getBoundingClientRect().
    // İlk açılışta 0. karede senkron getBoundingClientRect() kaçınmak için capa.ts'in pointerdown'da yakaladığı çapayı yeğle.
    const onbellek = !tazele ? sonCapaAyrinti() : null;
    if (onbellek && (!kaynak || onbellek.oge === kaynak)) {
      const k = capaKonumla(onbellek, en, vw, vh, false);
      return { ...k, maxYukseklik: Math.min(720, k.maxYukseklik) };
    }
    const r = kaynak?.getBoundingClientRect();
    if (r && r.width > 0 && r.height > 0) {
      const k = capaKonumla(
        {
          dikdortgen: r,
          oge: kaynak,
          yanda: r.right < 140 || !!kaynak?.closest("nav.ray, nav.serit"),
        },
        en,
        vw,
        vh,
        false,
      );
      return { ...k, maxYukseklik: Math.min(720, k.maxYukseklik) };
    }
    return {
      sol: 12,
      ust: 64,
      maxYukseklik: Math.max(220, Math.min(720, vh - 80)),
      kok: "left top",
    };
  }

  const konum = $derived.by<AcilirKonum>(() => {
    if (!bildirimMerkezi.acik || !gezinme.genis) {
      return { sol: 12, ust: 64, maxYukseklik: 480, kok: "left top" };
    }
    return konumOlc(ekranW, ekranH, yenidenOlc);
  });

  // Wide-screen popover lifecycle: layer stack (Esc/back), anchor measurement, focus management & restoration.
  // Geniş ekran açılır panel yaşam döngüsü: katman yığını (Esc/geri), konum ölçümü, odak yönetimi ve odağı geri verme.
  $effect(() => {
    if (!bildirimMerkezi.acik || !gezinme.genis) return;
    const kapandi = untrack(() => tekMenu(() => bildirimMerkezi.kapat()));
    // Untracked: a window resized since the last opening must not run this whole effect a second time. · İzlenmez: son açılıştan beri boyu değişen pencere bütün bu etkiyi ikinci kez çalıştırmamalı.
    untrack(() => {
      yenidenOlc = false;
      if (ekranW !== window.innerWidth) ekranW = window.innerWidth;
      if (ekranH !== window.innerHeight) ekranH = window.innerHeight;
    });
    const oncekiOdak = bildirimMerkezi.tetik ?? (document.activeElement as HTMLElement | null);
    const katmanId = gezinme.katmanAc(() => {
      bildirimMerkezi.kapat();
    });
    const yeniden = () => {
      yenidenOlc = true;
      ekranW = window.innerWidth;
      ekranH = window.innerHeight;
    };
    window.addEventListener("resize", yeniden);
    window.addEventListener("keydown", tus);
    queueMicrotask(() => panelEl?.focus({ preventScroll: true }));
    return () => {
      kapandi();
      window.removeEventListener("resize", yeniden);
      window.removeEventListener("keydown", tus);
      gezinme.katmanBirak(katmanId);
      if (oncekiOdak && document.contains(oncekiOdak)) oncekiOdak.focus({ preventScroll: true });
    };
  });

  // Keep Tab focus inside the wide popover while it is open. · Açıkken Tab odağını geniş açılır panelin içinde tut.
  function tus(e: KeyboardEvent) {
    if (e.key !== "Tab" || !panelEl) return;
    const hedefler = Array.from(
      panelEl.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input:not(:disabled), [tabindex]:not([tabindex="-1"])'),
    ).filter((el) => el.offsetParent !== null);
    if (hedefler.length === 0) {
      e.preventDefault();
      panelEl.focus();
      return;
    }
    const ilk = hedefler[0];
    const son = hedefler[hedefler.length - 1];
    if (e.shiftKey && (document.activeElement === ilk || document.activeElement === panelEl)) {
      e.preventDefault();
      son.focus();
    } else if (!e.shiftKey && document.activeElement === son) {
      e.preventDefault();
      ilk.focus();
    }
  }

  function baglamMetni(o: BildirimOgesi): string {
    if (o.tur === "guncelleme") return t("bildirimMerkezi.guncellemeBaglam");
    if (o.tur === "kurulum") return t("bildirimMerkezi.kurulumBaglam");
    if (o.tur === "davet") return t("bildirimMerkezi.davetBaglam");
    // A direct chat is named after the person: once is enough. · İkili sohbetin adı kişinin adıdır: bir kez yeter.
    const oda = o.baglam === o.baslik ? "" : (o.baglam ?? "");
    return o.tur === "bahsetme" ? [oda, t("bildirimMerkezi.bahsetme")].filter(Boolean).join(" · ") : oda;
  }

  // Said in today's language and by what is true now, not by what was stored. · Saklanana göre değil, bugünkü dilde ve şu an doğru olana göre söylenir.
  const baslikMetni = (o: BildirimOgesi) => (o.tur === "guncelleme" && o.surum ? t(o.kurulu ? "guncelleme.kuruldu" : "guncelleme.yeniVar", { surum: o.surum }) : o.baslik);
  const altMetin = (o: BildirimOgesi) => (o.kurulu ? t("guncelleme.kurulduAlt") : o.metin || (o.odaId && o.tur !== "davet" ? t("ustBildirim.yeni") : ""));

  function satiraDokun(o: BildirimOgesi) {
    bildirimMerkezi.okunduSay(o.id);
    bildirimMerkezi.kapat();
    if (o.tur === "mesaj" || o.tur === "bahsetme") {
      if (o.odaId) gezinme.odaAc(o.odaId);
    } else if (o.tur === "davet") {
      istekler.ac();
    } else if (o.tur === "guncelleme") {
      guncelleme.sayfaAc();
    } else if (o.tur === "kurulum") {
      kurulumRaporuAc();
    }
  }

  function guncellemeBaslat(o: BildirimOgesi) {
    bildirimMerkezi.okunduSay(o.id);
    bildirimMerkezi.kapat();
    guncelleme.sayfaAc();
    void guncelleme.baslat();
  }

  function guncellemeNotlari(o: BildirimOgesi) {
    bildirimMerkezi.okunduSay(o.id);
    bildirimMerkezi.kapat();
    guncelleme.sayfaAc();
  }
</script>

{#snippet satir(o: BildirimOgesi)}
  {@const baglam = baglamMetni(o)}
  {@const alt = altMetin(o)}
  <div class="satir-kutu" class:okunmamis={!o.okundu}>
    <button class="satir" type="button" data-dalga onclick={() => satiraDokun(o)}>
      {#if o.tur === "guncelleme"}
        <span class="simge-kutu {o.kurulu ? 'tamam' : 'ton'}" aria-hidden="true"><Ikon ad={o.kurulu ? "onay" : "indir"} boyut={20} /></span>
      {:else if o.tur === "kurulum"}
        <span class="simge-kutu" class:uyari={!!o.uyari} class:ton={!o.uyari} aria-hidden="true"><Ikon ad="kalkan" boyut={20} /></span>
      {:else}
        <Avatar harf={o.harf || o.baslik.charAt(0).toUpperCase() || "#"} mxc={o.avatarMxc ?? null} boyut={40} anahtar={o.odaId ? odalar.renk(o.odaId) : null} />
      {/if}
      <span class="govde">
        {#if baglam}<span class="baglam" class:vurgulu={o.tur === "bahsetme"}>{baglam}</span>{/if}
        <strong class="satir-baslik">{baslikMetni(o)}</strong>
        {#if alt}<span class="satir-metin" class:butun={butunMu(o)} use:kesikMi={o.id}>{alt}</span>{/if}
      </span>
      <span class="sag">
        <span class="zaman">{goreliZaman(o.zaman)}</span>
        {#if !o.okundu}
          {#if (o.sayi ?? 1) > 1}<span class="rozet">{o.sayi! > 99 ? "99+" : o.sayi}</span>{:else}<span class="nokta" aria-hidden="true"></span>{/if}
        {/if}
      </span>
    </button>
    {#if alt && (uzun[o.id] || butunMu(o)) && (uzun[o.id] !== false)}
      <button class="devam" type="button" aria-expanded={butunMu(o)} onclick={() => (acilan[o.id] = !butunMu(o))}>{t(butunMu(o) ? "bildirimMerkezi.kisalt" : "bildirimMerkezi.devami")}</button>
    {/if}
    {#if gezinme.genis && o.tur === "guncelleme" && !o.kurulu}
      <div class="guncelle-eylemler">
        <button class="kucuk-dugme vurgu" type="button" onclick={() => guncellemeBaslat(o)}>{t("guncelleme.guncelle")}</button>
        {#if !o.okundu}<button class="kucuk-dugme" type="button" onclick={() => bildirimMerkezi.okunduSay(o.id)}>{t("bildirimMerkezi.sonra")}</button>{/if}
        <button class="kucuk-dugme" type="button" onclick={() => guncellemeNotlari(o)}>{t("bildirimMerkezi.notlar")}</button>
      </div>
    {/if}
  </div>
{/snippet}

{#snippet tumunuOku()}
  {#if bildirimMerkezi.okunmamis > 0}
    <button class="tumunu-oku" type="button" onclick={() => bildirimMerkezi.tumunuOkunduSay()}>{t("bildirimMerkezi.tumunuOkundu")}</button>
  {/if}
{/snippet}

{#snippet listeIcerigi()}
  {#if bildirimMerkezi.ogeler.length === 0}
    <BosDurum maskot="selam" boyut={96} baslik={t("bildirimMerkezi.bos")} metin={t("bildirimMerkezi.bosAlt")} />
  {:else}
    <div class="liste">
      {#if gorunenOkunmamis.length > 0}
        <!-- On a phone the header has no room for it beside the title · Telefonda başlıkta, adın yanında yeri yok -->
        <div class="yeni-satiri">
          <div class="ayrac" role="heading" aria-level="3">{t("bildirimMerkezi.yeni")}</div>
          {#if !gezinme.genis}{@render tumunuOku()}{/if}
        </div>
        {#each gorunenOkunmamis as o (o.id)}
          {@render satir(o)}
        {/each}
      {/if}
      {#if gorunenOkunmus.length > 0}
        {#if gorunenOkunmamis.length > 0}
          <div class="ayrac eski" role="heading" aria-level="3">{t("bildirimMerkezi.onceki")}</div>
        {/if}
        {#each gorunenOkunmus as o (o.id)}
          {@render satir(o)}
        {/each}
      {/if}
    </div>
  {/if}
{/snippet}

{#snippet ustDugmeler()}
  {#if gezinme.genis}{@render tumunuOku()}{/if}
  {#if bildirimMerkezi.ogeler.length > 0}
    <button class="simge-dugme" class:secik={tercihler.d.bildirimTamMetin} type="button" aria-pressed={tercihler.d.bildirimTamMetin} aria-label={t("bildirimMerkezi.tamMetin")} title={t("bildirimMerkezi.tamMetin")} onclick={hepsiniDegistir}><Ikon ad="satirlar" boyut={18} /></button>
  {/if}
  <button class="simge-dugme" type="button" aria-label={t(tam ? "bildirimMerkezi.kucult" : "bildirimMerkezi.tamEkran")} title={t(tam ? "bildirimMerkezi.kucult" : "bildirimMerkezi.tamEkran")} onclick={() => (tam = !tam)}><Ikon ad={tam ? "tamEkranCik" : "tamEkran"} boyut={18} /></button>
{/snippet}

{#if bildirimMerkezi.acik}
  {#if !gezinme.genis}
    <AltSayfa baslik={t("bildirimMerkezi.baslik")} tamEkran={tam} onkapat={() => bildirimMerkezi.kapat()}>
      {#snippet ustEylem()}{@render ustDugmeler()}{/snippet}
      {@render listeIcerigi()}
    </AltSayfa>
  {:else}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="dis-perde" onclick={() => bildirimMerkezi.kapat()}></div>
    <div
      bind:this={panelEl}
      class="panel"
      class:tam
      role="dialog"
      aria-modal="true"
      aria-label={t("bildirimMerkezi.baslik")}
      tabindex="-1"
      style:top={!tam && konum.ust !== undefined ? `${konum.ust}px` : undefined}
      style:bottom={!tam && konum.alt !== undefined ? `${konum.alt}px` : undefined}
      style:left={tam ? undefined : `${konum.sol}px`}
      style:max-height={tam ? undefined : `${konum.maxYukseklik}px`}
      style:transform-origin={konum.kok}
      in:menuGir|global
      out:menuCik|global
    >
      <header class="panel-ust">
        <h2>{t("bildirimMerkezi.baslik")}</h2>
        <div class="ust-dugmeler">
          {@render ustDugmeler()}
          {#if tam}<button class="simge-dugme" type="button" aria-label={t("eylem.kapat")} onclick={() => bildirimMerkezi.kapat()}><Ikon ad="kapat" boyut={20} /></button>{/if}
        </div>
      </header>
      <div class="panel-govde">
        {@render listeIcerigi()}
      </div>
    </div>
  {/if}
{/if}

<style>
  .dis-perde {
    position: fixed;
    inset: 0;
    z-index: 34;
    background: transparent;
  }
  /* While the card fades out this layer must not swallow the next click. · Kart kapanırken bu katman sonraki tıklamayı yutmasın. */
  .dis-perde:has(+ :global(.panel[inert])) { pointer-events: none; }
  .panel {
    position: fixed;
    z-index: 35;
    contain: layout style;
    width: min(380px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
    /* Solid like every menu: the list behind it must not be readable through the text. · Her menü gibi dolu: arkasındaki liste yazıların içinden okunmamalı. */
    background: var(--kart-zemin);
    -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none);
    color: var(--yazi);
    border-radius: var(--kose-3);
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent);
    box-shadow: var(--kat-2);
    outline: none;
    overflow: hidden;
  }
  /* Full screen: the whole window, with the list in a column that stays readable · Tam ekran: bütün pencere; liste okunur genişlikte bir sütunda */
  .panel.tam { inset: 0; width: auto; border: 0; border-radius: 0; }
  .panel.tam .panel-ust, .panel.tam .panel-govde { padding-inline: max(16px, calc((100% - 760px) / 2)); }
  .ust-dugmeler { display: flex; align-items: center; margin-left: auto; }
  .simge-dugme.secik { background: var(--ton); color: var(--ton-ustu); }
  .panel-ust {
    flex: none;
    min-height: 56px;
    padding: 6px 8px 6px 18px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    border-bottom: 1px solid var(--kenar-ince);
  }
  .panel-ust h2 {
    font-size: 1.125rem;
    line-height: 1.3;
    font-weight: 600;
  }
  .panel-govde {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 8px;
  }
  .tumunu-oku {
    min-height: 44px;
    padding: 0 10px;
    border-radius: var(--kose-2);
    font-size: .8125rem;
    font-weight: 600;
    color: var(--vurgu);
    white-space: nowrap;
  }
  @media (hover: hover) {
    .tumunu-oku:hover {
      background: var(--uzerine);
    }
  }
  .tumunu-oku:active {
    background: var(--basili);
  }

  .liste {
    display: grid;
    gap: 4px;
  }
  .ayrac {
    padding: 6px 10px 4px;
    font-size: .8125rem;
    font-weight: 600;
    color: var(--vurgu);
  }
  .yeni-satiri { display: flex; align-items: center; justify-content: space-between; }
  .ayrac.eski {
    margin-top: 6px;
    padding-top: 10px;
    border-top: 1px solid var(--kenar-ince);
    color: var(--yazi-2);
  }

  .satir-kutu {
    border-radius: var(--kose-2);
    overflow: hidden;
  }
  .satir-kutu.okunmamis {
    background: color-mix(in srgb, var(--ton) 35%, transparent);
  }
  .satir {
    width: 100%;
    min-height: 60px;
    padding: 10px 12px;
    display: flex;
    align-items: flex-start;
    gap: 12px;
    text-align: left;
    color: var(--yazi);
    border-radius: var(--kose-2);
  }
  @media (hover: hover) {
    .satir:hover {
      background: var(--uzerine);
    }
  }
  .satir:active {
    background: var(--basili);
  }

  .simge-kutu {
    flex: none;
    width: 40px;
    height: 40px;
    border-radius: var(--kose-2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .simge-kutu.ton {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  .simge-kutu.tamam {
    background: color-mix(in srgb, var(--cozum) 18%, var(--zemin));
    color: var(--cozum);
  }
  .simge-kutu.uyari {
    background: color-mix(in srgb, var(--bekliyor) 18%, var(--zemin));
    color: var(--bekliyor);
  }

  .govde {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .baglam {
    font-size: .75rem;
    line-height: 1.3;
    color: var(--yazi-2);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .baglam.vurgulu {
    color: var(--vurgu);
    font-weight: 600;
  }
  .satir-baslik {
    font-size: .9375rem;
    line-height: 1.3;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .satir-metin {
    font-size: .8125rem;
    line-height: 1.35;
    color: var(--yazi-2);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .satir-metin.butun { display: block; overflow: visible; white-space: pre-wrap; overflow-wrap: anywhere; }
  .devam { min-height: 32px; margin: -6px 0 4px 56px; padding: 0 8px; border-radius: var(--kose-1); font-size: .8125rem; font-weight: 600; color: var(--vurgu); }
  @media (pointer: coarse) { .devam { min-height: 44px; } }
  @media (hover: hover) { .devam:hover { background: var(--uzerine); } }

  .sag {
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
    padding-top: 2px;
  }
  .zaman {
    font-size: .75rem;
    color: var(--yazi-2);
    white-space: nowrap;
  }
  .nokta {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--vurgu);
  }

  .guncelle-eylemler {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 12px 8px 64px;
    flex-wrap: wrap;
  }
  .kucuk-dugme {
    min-height: 44px;
    padding: 0 12px;
    border-radius: var(--kose-2);
    font-size: .8125rem;
    font-weight: 600;
    color: var(--yazi-2);
  }
  .kucuk-dugme.vurgu {
    background: var(--ton);
    color: var(--ton-ustu);
  }
  @media (hover: hover) {
    .kucuk-dugme:not(.vurgu):hover {
      background: var(--uzerine);
      color: var(--yazi);
    }
  }
  .kucuk-dugme:active {
    opacity: .82;
  }
</style>
