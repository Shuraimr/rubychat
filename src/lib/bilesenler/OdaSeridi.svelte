<!--
  Compact window strip (~76px): Search (OdaPaleti beside the button), "+" New menu (to its right), Chats (toggles the drawer) with the
  latest chats in a folder right under it (SohbetKlasoru), Spaces, Explore, spacer, Notifications, Appearance and Profile.
  Kompakt pencere şeridi (~76px): Ara (OdaPaleti düğmenin yanında), "+" Yeni menüsü (sağında), Sohbetler (çekmeceyi aç/kapat) ve hemen
  altında son sohbetlerin klasörü (SohbetKlasoru), Alanlar, Keşfet, boşluk, Bildirimler, Görünüm ve Profil.
-->
<script lang="ts">
  import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
  import { onDestroy } from "svelte";
  import { titret } from "../dokunma";
  import { duzen } from "../durum/duzen.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { gezinme, KAL, type Sekme } from "../durum/gezinme.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { t } from "../i18n";
  import { klavye } from "../klavyeKisayol.svelte";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";
  import SohbetKlasoru from "./SohbetKlasoru.svelte";
  import { tekMenu } from "../tekMenu";
  import YeniMenusu from "./YeniMenusu.svelte";
  import Zil from "./Zil.svelte";

  // What the strip holds besides the folder takes about 490px; every chat needs 46px of the rest.
  // Şeridin klasör dışında taşıdıkları yaklaşık 490px tutar; kalandan her sohbet 46px ister.
  let boy = $state(0);
  const klasorAdet = $derived(Math.max(2, Math.min(6, Math.floor((boy - 490) / 46))));
  const harf = $derived((oturum.ben?.kullaniciId ?? "#").replace(/^@/, "").charAt(0).toUpperCase() || "#");
  /** The list area is what the user looks at · Kullanıcının baktığı yer liste alanı */
  const acik = $derived(duzen.cekmece || (!gezinme.acikOdaId && !gezinme.odaAyar) || gezinme.sekme === "ben");

  let seritEl: HTMLElement | undefined = $state();
  let yeniDugme: HTMLButtonElement | undefined = $state();
  let yeniMenu = $state<{ geriAl: () => boolean }>();
  let yeniAcik = $state(false);
  let yeniKatman = 0;
  let zorlaKapat = false;
  let yeniUst = $state(60);

  function yeniKapat() {
    if (!yeniKatman) return;
    zorlaKapat = true;
    gezinme.katmanKapat(yeniKatman);
  }
  function yeniDegis() {
    if (yeniAcik) return yeniKapat();
    if (yeniDugme && seritEl) {
      yeniUst = Math.max(8, Math.round(yeniDugme.getBoundingClientRect().top - seritEl.getBoundingClientRect().top));
    }
    titret(8);
    zorlaKapat = false;
    tekMenu(yeniKapat);
    yeniAcik = true;
    yeniKatman = gezinme.katmanAc(() => {
      // On Escape/back while showing an inline form, return to the menu first instead of dismissing the card.
      // Gömülü formdayken Escape/geri tuşu kartı kapatmak yerine önce menüye döner.
      if (!zorlaKapat && yeniMenu?.geriAl()) return KAL;
      zorlaKapat = false;
      yeniKatman = 0;
      yeniAcik = false;
    });
  }
  onDestroy(() => {
    if (yeniKatman) gezinme.katmanBirak(yeniKatman);
  });

  function ac(s: Sekme) {
    // The same button again closes the drawer. · Aynı düğme yine basılınca çekmeceyi kapatır.
    // Requests stand in the list's place: its button brings the list back first · İstekler listenin yerinde duruyor: düğmesi önce listeyi geri getirir
    if (duzen.cekmece && gezinme.sekme === s && istekler.acik) return istekler.kapat();
    if (duzen.cekmece && gezinme.sekme === s && !gezinme.benAlt) return duzen.cekmeceKapat();
    gezinme.sekmeSec(s);
    duzen.cekmeceAc();
  }

  function kesfetSec() {
    duzen.cekmeceKapat();
    gezinme.sekmeSec("kesfet");
  }

  function gorunumAc() {
    gezinme.benAltAc("gorunum");
  }
</script>

<nav class="serit" bind:this={seritEl} bind:clientHeight={boy} aria-label={t("gezinme.baslik")}>
  <div class="serit-ic">
    <button
      class="ara-dugme"
      class:aktif={klavye.palet}
      type="button"
      aria-label={t("basla.ara")}
      aria-expanded={klavye.palet}
      aria-haspopup="dialog"
      title="{t("basla.ara")} ({kisayollar.yazi("palet", "Ctrl+Space")})"
      onclick={() => (klavye.palet = !klavye.palet)}
    >
      <Ikon ad="ara" boyut={20} />
    </button>

    <button
      bind:this={yeniDugme}
      class="yeni-dugme"
      data-tanit="yeni"
      class:acik={yeniAcik}
      type="button"
      aria-label={yeniAcik ? t("dock.yeniKapat") : t("dock.yeni")}
      aria-expanded={yeniAcik}
      aria-haspopup="menu"
      title={yeniAcik ? t("dock.yeniKapat") : t("dock.yeni")}
      onclick={yeniDegis}
    >
      <span class="cevir"><Ikon ad="artik" boyut={22} /></span>
    </button>

    <button
      class="oge"
      class:aktif={acik && gezinme.sekme === "sohbetler" && !gezinme.benAlt}
      type="button"
      aria-label={t("gezinme.sohbetler")}
      data-tanit="sohbetler"
      aria-current={acik && gezinme.sekme === "sohbetler" && !gezinme.benAlt ? "page" : undefined}
      aria-expanded={duzen.cekmece && gezinme.sekme === "sohbetler"}
      title="{t("gezinme.sohbetler")} ({kisayollar.yazi("liste", "Ctrl+B")})"
      onclick={() => ac("sohbetler")}
    >
      <span class="hap">
        <span class="zemin-hap"></span>
        <span class="simge"><Ikon ad="sohbet" boyut={22} dolu={acik && gezinme.sekme === "sohbetler" && !gezinme.benAlt} /></span>
        {#if odalar.okunmamisOda > 0}<span class="rozet kose" aria-label={t("sohbetler.okunmamisSayi", { n: odalar.okunmamisOda })}>{odalar.okunmamisOda > 99 ? "99+" : odalar.okunmamisOda}</span>{/if}
      </span>
      <span class="etiket">{t("gezinme.sohbetler")}</span>
    </button>
    <SohbetKlasoru adet={klasorAdet} gizli={acik && gezinme.sekme === "sohbetler" && !gezinme.benAlt} />

    <button
      class="oge"
      class:aktif={acik && gezinme.sekme === "alanlar" && !gezinme.benAlt}
      type="button"
      aria-label={t("gezinme.alanlar")}
      data-tanit="alanlar"
      aria-current={acik && gezinme.sekme === "alanlar" && !gezinme.benAlt ? "page" : undefined}
      title={t("gezinme.alanlar")}
      onclick={() => ac("alanlar")}
    >
      <span class="hap">
        <span class="zemin-hap"></span>
        <span class="simge"><Ikon ad="izgara" boyut={22} dolu={acik && gezinme.sekme === "alanlar" && !gezinme.benAlt} /></span>
      </span>
      <span class="etiket">{t("gezinme.alanlar")}</span>
    </button>

    <button
      class="oge"
      class:aktif={gezinme.sekme === "kesfet" && !gezinme.benAlt}
      type="button"
      aria-label={t("dock.kesfet")}
      data-tanit="kesfet"
      aria-current={gezinme.sekme === "kesfet" && !gezinme.benAlt ? "page" : undefined}
      title={t("dock.kesfet")}
      onclick={kesfetSec}
    >
      <span class="hap">
        <span class="zemin-hap"></span>
        <span class="simge"><Ikon ad="pusula" boyut={22} dolu={gezinme.sekme === "kesfet" && !gezinme.benAlt} /></span>
      </span>
      <span class="etiket">{t("ray.kesfet")}</span>
    </button>

    <div class="bosluk" aria-hidden="true"></div>

    <div class="alt">
      <Zil ray kompakt />
      <button
        class="oge"
        class:aktif={acik && gezinme.benAlt === "gorunum"}
        type="button"
        aria-label={t("gorunum.baslik")}
        title={t("gorunum.baslik")}
        onclick={gorunumAc}
      >
        <span class="hap">
          <span class="zemin-hap"></span>
          <span class="simge"><Ikon ad="palet" boyut={22} dolu={acik && gezinme.benAlt === "gorunum"} /></span>
        </span>
        <span class="etiket">{t("ray.gorunum")}</span>
      </button>
      <button
        class="oge"
        class:aktif={acik && gezinme.sekme === "ben" && gezinme.benAlt !== "gorunum"}
        type="button"
        aria-label={t("profil.baslik")}
        data-tanit="ayarlar"
        aria-current={acik && gezinme.sekme === "ben" && gezinme.benAlt !== "gorunum" ? "page" : undefined}
        title={t("profil.baslik")}
        onclick={() => ac("ben")}
      >
        <span class="hap">
          <span class="zemin-hap"></span>
          <span class="yuz"><Avatar {harf} boyut={26} mxc={oturum.profil?.avatarMxc ?? null} /></span>
          {#if sifreleme.noktaVar}<span class="nokta" role="img" aria-label={t("guvenlik.baslik")}></span>{/if}
        </span>
        <span class="etiket">{t("profil.baslik")}</span>
      </button>
    </div>
  </div>
</nav>

<!-- Mounted outside <nav class="serit"> so scrolling never clips the menu and sheets escape the strip's stacking context. -->
<!-- <nav class="serit"> dışında bağlanır; kaydırma menüyü kırpmaz ve açılan sayfalar şeridin yığın bağlamına hapsolmaz. -->
{#if yeniAcik}
  <button class="yeni-perde" type="button" tabindex="-1" aria-label={t("dock.yeniKapat")} data-bas="yok" onclick={yeniKapat}></button>
{/if}
<div class="yeni-menu-kap" style:top="{yeniUst}px" style:--ust="{yeniUst}px">
  <YeniMenusu bind:this={yeniMenu} acik={yeniAcik} onkapat={yeniKapat} konum="sag" />
</div>

<style>
  .serit {
    position: relative;
    z-index: 25;
    width: var(--serit-en, 76px);
    flex: none;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--yuzey-1);
  }
  .serit-ic {
    flex: 1;
    min-height: 0;
    width: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 12px 0 calc(8px + env(safe-area-inset-bottom));
  }
  .serit-ic::-webkit-scrollbar { display: none; }

  .ara-dugme {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--yuzey-2);
    color: var(--yazi-2);
    margin-bottom: 8px; /* with round corners the two buttons read as one lump · yuvarlak köşelerde iki düğme birbirine yapışık duruyordu */
    transition: opacity var(--sure-hizli) var(--egri-cikis);
  }
  .ara-dugme.aktif { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) { .ara-dugme:not(.aktif):hover { background: var(--uzerine-2); color: var(--yazi); } }
  .ara-dugme:active { background: var(--basili-2); }

  .yeni-dugme {
    flex: none;
    width: 48px;
    height: 48px;
    border-radius: var(--kose-3);
    display: grid;
    place-items: center;
    background: var(--vurgu);
    color: var(--vurgu-ustu);
    --odak-renk: currentColor;
    --odak-ic: -4px;
    margin-bottom: 8px;
    transition: opacity var(--sure-hizli) var(--egri-cikis);
  }
  .yeni-dugme:active { opacity: .82; }
  .cevir { display: inline-flex; transition: transform var(--sure-orta) var(--egri-ac); }
  .yeni-dugme.acik .cevir { transform: rotate(135deg); }

  .oge {
    flex: none;
    width: 100%;
    min-height: 50px;
    padding: 0 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    color: var(--yazi-2);
  }
  .hap {
    position: relative;
    width: 56px;
    height: 32px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .zemin-hap {
    position: absolute;
    inset: 0;
    border-radius: var(--kose-1);
    background: var(--ton);
    opacity: 0;
    transition: opacity var(--sure-hizli) linear;
  }
  .aktif .zemin-hap { opacity: 1; }
  @media (hover: hover) { .oge:not(.aktif):hover .zemin-hap { opacity: 1; background: var(--uzerine); } }
  .simge, .yuz { position: relative; display: inline-flex; }
  .aktif .simge { color: var(--ton-ustu); }
  .etiket {
    font-size: var(--ray-yazi);
    line-height: 1.2;
    max-width: 100%;
    text-align: center;
    white-space: nowrap;
  }
  .aktif { color: var(--yazi); }
  .aktif .etiket { font-weight: 600; }

  .nokta {
    position: absolute;
    top: -1px;
    right: 12px;
    width: 8px;
    height: 8px;
    border-radius: 4px;
    background: var(--vurgu);
    border: 2px solid var(--yuzey-1);
    box-sizing: content-box;
  }

  .bosluk { flex: 1; min-height: 4px; }
  .alt {
    flex: none;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  .yeni-perde {
    position: fixed;
    inset: 0;
    z-index: 25;
    background: transparent;
  }
  .yeni-menu-kap {
    position: absolute;
    left: 0;
    width: var(--serit-en, 76px);
    height: 0;
    z-index: 26;
    pointer-events: none;
  }
</style>
