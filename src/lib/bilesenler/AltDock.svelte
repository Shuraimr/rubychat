<!--
  Phone dock (Figma 24 · B, from rubyyard's bottom menu): a floating bar with Sohbetler · Alanlar · Yeni · Ara · Profil.
   - Icons only (64px), always the same size. The Material pill indicator follows the FINGER while the pages are swiped (kabuk.ilerleme), it does not jump after the fact.
   - It never hides or shrinks. A running call is its upper storey.
   - "Yeni" opens four actions above the dock and turns into ✕; "Ara" turns the dock into the search field (SohbetAramasi).
   - Tapping the page you are on scrolls it to the top; long press = quick actions.
   - Landscape phone: the same dock stands upright on the left edge (height is what is short there); everything above turns with it.
  Telefon dock'u (Figma 24 · B, rubyyard alt menüsünden): Sohbetler · Alanlar · Yeni · Ara · Profil taşıyan yüzen çubuk.
   - Yalnızca simgeler (64px), hep aynı boyda. Material hap göstergesi sayfalar kaydırılırken PARMAĞI izler (kabuk.ilerleme), sonradan zıplamaz.
   - Hiç gizlenmez, küçülmez. Süren arama onun üst katıdır.
   - "Yeni" dock'un üstünde dört eylem açar ve ✕ olur; "Ara" dock'u arama alanına çevirir (SohbetAramasi).
   - Bulunduğun sayfaya dokunmak başa kaydırır; uzun basmak = hızlı eylemler.
   - Yatay telefon: aynı dock sol kenarda dik durur (orada kıt olan yüksekliktir); yukarıdaki her şey onunla birlikte döner.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { hareketVar } from "../hareket";
  import { ec } from "../arama-ec/ec.svelte";
  import EcCubuk from "../arama-ec/EcCubuk.svelte";
  import { titret } from "../dokunma";
  import { arama } from "../durum/arama.svelte";
  import { gezinme, type Sekme } from "../durum/gezinme.svelte";
  import { hizli, hizliGecis } from "../durum/hizliGecis.svelte";
  import { kabuk } from "../durum/kabuk.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { t } from "../i18n";
  import AramaCubugu from "./AramaCubugu.svelte";
  import Avatar from "./Avatar.svelte";
  import Ikon from "./Ikon.svelte";
  import { tekMenu } from "../tekMenu";
  import YeniMenusu, { type YeniSayfa } from "./YeniMenusu.svelte";
  import YeniSayfalar from "./YeniSayfalar.svelte";

  let { gizli, onboyut }: { gizli: boolean; /** Reports visible dock height so lists reserve exact bottom clearance · Listelerin tam alt boşluk bırakması için görünür dock yüksekliğini bildirir */ onboyut?: (yukseklik: number) => void } = $props();

  const dik = $derived(gezinme.yatay);
  let kapYuk = $state(0);
  $effect(() => {
    if (!gizli && !dik && kapYuk > 0) onboyut?.(kapYuk);
  });

  const harf = $derived((oturum.ben?.kullaniciId ?? "#").replace(/^@/, "").charAt(0).toUpperCase() || "#");
  const aramaVar = $derived((ec.etkin && !ec.ekranAcik) || (arama.etkin && !arama.ekranAcik));

  // Page position (0..2) → dock column (0, 1, 4): between Alanlar and Profil the indicator glides past Yeni and Ara.
  // Sayfa konumu (0..2) → dock sütunu (0, 1, 4): Alanlar ile Profil arasında gösterge Yeni ve Ara'nın altından süzülür.
  const SUTUN = [0, 1, 4];
  const sutun = $derived.by(() => {
    const f = Math.max(0, Math.min(2, kabuk.ilerleme));
    const i = Math.floor(f);
    return SUTUN[i] + ((SUTUN[i + 1] ?? SUTUN[i]) - SUTUN[i]) * (f - i);
  });
  const yakin = $derived<Sekme>((["sohbetler", "alanlar", "ben"] as const)[Math.max(0, Math.min(2, Math.round(kabuk.ilerleme)))]);

  function dokun(s: Sekme) {
    kabuk.altGizli = false;
    yeniKapat();
    if (gezinme.sekme !== s) {
      titret(6);
      gezinme.sekmeSec(s);
      return;
    }
    // Already here: every visible list of this page goes to its top. · Zaten buradayız: bu sayfanın görünen listeleri başa gider.
    const yumusak = hareketVar();
    for (const l of document.querySelectorAll<HTMLElement>(".ekran .yaprak:not([inert]) .liste, .ekran .yaprak:not([inert]) .icerik")) {
      if (l.scrollTop > 0) l.scrollTo({ top: 0, behavior: yumusak ? "smooth" : "instant" });
    }
  }

  // ---- "Yeni" menu: a layer, so back closes it · "Yeni" menüsü: katman, geri tuşu kapatır ----
  let yeniAcik = $state(false);
  let katman = 0;
  let sayfa = $state<YeniSayfa | null>(null);
  function yeniDegis() {
    if (yeniAcik) return yeniKapat();
    titret(8);
    kabuk.altGizli = false;
    tekMenu(yeniKapat);
    yeniAcik = true;
    katman = gezinme.katmanAc(() => {
      katman = 0;
      yeniAcik = false;
    });
  }
  // Unfolding to the wide layout removes the dock while the menu is open: its layer must not stay on the stack (back would do nothing).
  // Menü açıkken geniş düzene geçmek dock'u kaldırır: katmanı yığında kalmamalı (geri tuşu boşa giderdi).
  onDestroy(() => {
    if (katman) gezinme.katmanBirak(katman);
  });
  function yeniKapat() {
    if (katman) gezinme.katmanKapat(katman);
  }

  // ---- Slide a finger along the dock: the pages go with it, from one end to the other ----
  // It used to jump from icon to icon, and over Yeni and Ara (which are no pages) nothing moved: the drag felt stuck there.
  // ---- Parmağı dock boyunca kaydır: sayfalar bir uçtan ötekine onunla gider ----
  // Eskiden simgeden simgeye atlardı; sayfa olmayan Yeni ile Ara'nın üstünde hiçbir şey kımıldamaz, sürükleme orada takılırdı.
  /** Dock column → page position, the way back from `sutun` · Dock sütunu → sayfa konumu, `sutun`un tersi */
  const konum = (c: number) => (c <= 1 ? Math.max(0, c) : 1 + (Math.min(4, c) - 1) / 3);
  function dockKaydir(node: HTMLElement) {
    // Along the dock and across it: x and y, or y and x when it stands. · Dock boyunca ve enine: x ile y, dik dururken y ile x.
    const boy = (e: PointerEvent) => (dik ? e.clientY : e.clientX);
    const enine = (e: PointerEvent) => (dik ? e.clientX : e.clientY);
    let id = -1;
    let bx = 0;
    let by = 0;
    let sonX = 0;
    let ilkSutun = 0;
    let ilkSayfa = 0;
    let surer = false;
    let yut = false;
    const yer = () => konum(ilkSutun + (sonX - bx) / (((dik ? node.clientHeight : node.clientWidth) - 12) / 5));
    const bas = (e: PointerEvent) => {
      if (id !== -1 || !e.isPrimary) return;
      id = e.pointerId;
      bx = sonX = boy(e);
      by = enine(e);
      surer = yut = false;
    };
    const oyna = (e: PointerEvent) => {
      if (e.pointerId !== id || hizli.acik) return;
      sonX = boy(e);
      if (!surer) {
        if (Math.abs(sonX - bx) < 14 || Math.abs(sonX - bx) < Math.abs(enine(e) - by)) return;
        surer = yut = true;
        yeniKapat();
        kabuk.altGizli = false;
        ilkSutun = sutun;
        ilkSayfa = Math.round(kabuk.ilerleme);
        node.setPointerCapture(id);
      }
      kabuk.sayfalar?.tut(yer());
    };
    const birak = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (!surer) return;
      // The nearest page; a short swipe that did not get halfway still steps to the next one. · En yakın sayfa; yarıya varmayan kısa kaydırma da bitişiğe geçer.
      let hedef = Math.round(yer());
      const dx = sonX - bx;
      if (e.type === "pointerup" && hedef === ilkSayfa && Math.abs(dx) >= 28) hedef += dx > 0 ? 1 : -1;
      kabuk.sayfalar?.birak(e.type === "pointerup" ? Math.max(0, Math.min(2, hedef)) : ilkSayfa);
    };
    const tik = (e: Event) => {
      if (!yut) return;
      yut = false;
      e.stopPropagation();
      e.preventDefault();
    };
    node.addEventListener("pointerdown", bas);
    node.addEventListener("pointermove", oyna);
    node.addEventListener("pointerup", birak);
    node.addEventListener("pointercancel", birak);
    node.addEventListener("click", tik, true);
    return {
      destroy() {
        node.removeEventListener("pointerdown", bas);
        node.removeEventListener("pointermove", oyna);
        node.removeEventListener("pointerup", birak);
        node.removeEventListener("pointercancel", birak);
        node.removeEventListener("click", tik, true);
      },
    };
  }
</script>

<button class="perde" class:acik={yeniAcik} inert={!yeniAcik} aria-label={t("dock.yeniKapat")} data-bas="yok" tabindex="-1" onclick={yeniKapat}></button>

<div class="kap" class:dik class:gizli inert={gizli} bind:clientHeight={kapYuk} data-alt-cubuk={gizli ? undefined : ""}>
  <YeniMenusu acik={yeniAcik} onkapat={yeniKapat} konum="orta" onsec={(s) => (sayfa = s)} />

  <div class="govde">
    {#if aramaVar && !gizli && !dik}<div class="kat"><AramaCubugu /><EcCubuk /></div>{/if}
    <nav class="dock" aria-label={t("gezinme.baslik")} use:dockKaydir>
      <span class="iz" aria-hidden="true"><span class="gosterge" style:transform={dik ? `translate3d(0,${sutun * 100}%,0)` : `translate3d(${sutun * 100}%,0,0)`}><span class="hap"></span></span></span>

      <button class="oge" class:aktif={yakin === "sohbetler"} aria-current={gezinme.sekme === "sohbetler" ? "page" : undefined} aria-label={t("gezinme.sohbetler")} data-tanit="sohbetler" data-bas="yok" onclick={() => dokun("sohbetler")}>
        <span class="simge"><Ikon ad="sohbet" boyut={24} dolu={yakin === "sohbetler"} />
          {#if odalar.okunmamisOda > 0}{#key odalar.okunmamisOda}<span class="sayac" aria-label={t("sohbetler.okunmamisSayi", { n: odalar.okunmamisOda })}>{odalar.okunmamisOda > 99 ? "99+" : odalar.okunmamisOda}</span>{/key}{/if}
        </span>
      </button>

      <button class="oge" class:aktif={yakin === "alanlar"} aria-current={gezinme.sekme === "alanlar" ? "page" : undefined} aria-label={t("gezinme.alanlar")} data-tanit="alanlar" data-bas="yok" onclick={() => dokun("alanlar")}>
        <span class="simge"><Ikon ad="izgara" boyut={24} dolu={yakin === "alanlar"} /></span>
      </button>

      <button class="oge yeni" class:acik={yeniAcik} aria-label={yeniAcik ? t("dock.yeniKapat") : t("dock.yeni")} aria-expanded={yeniAcik} data-tanit="yeni" data-bas="yok" onclick={yeniDegis}>
        <span class="fab"><span class="cevir"><Ikon ad="artik" boyut={26} /></span></span>
      </button>

      <button class="oge" aria-label={t("dock.ara")} data-tanit="ara" data-bas="yok" use:hizliGecis onclick={() => { titret("tik"); yeniKapat(); kabuk.aramaAc?.(); }}>
        <span class="simge"><Ikon ad="ara" boyut={24} /></span>
      </button>

      <button class="oge" class:aktif={yakin === "ben"} aria-current={gezinme.sekme === "ben" ? "page" : undefined} aria-label={t("profil.baslik")} data-tanit="ayarlar" data-bas="yok" onclick={() => dokun("ben")} use:hizliGecis={"profil"}>
        <span class="simge"><span class="yuz"><Avatar {harf} boyut={26} mxc={oturum.profil?.avatarMxc ?? null} yaricap={10} /></span>
          {#if sifreleme.noktaVar}<span class="nokta" role="img" aria-label={t("guvenlik.baslik")}></span>{/if}
        </span>
      </button>
    </nav>
  </div>
</div>

<YeniSayfalar {sayfa} onkapat={() => (sayfa = null)} />

<style>
  .perde { position: absolute; inset: 0; z-index: 5; background: var(--perde-renk); opacity: 0; visibility: hidden; transition: opacity var(--sure-cikis) linear, visibility 0s var(--sure-cikis); }
  .perde.acik { opacity: 1; visibility: visible; transition: opacity var(--sure-orta) linear; }
  .kap { position: absolute; z-index: 6; left: 0; right: 0; bottom: 0; padding: 0 14px calc(14px + env(safe-area-inset-bottom)); pointer-events: none; transition: transform var(--sure-orta) var(--egri-cikis); }
  /* The dock fades itself, not the box around it: the blur of a thing inside something that fades goes out until the fade is over (user, 2026-12-31)
     Çevresindeki kutu değil dock'un kendisi solar: solan bir şeyin içindekinin bulanıklığı, solma bitene dek söner (kullanıcı, 2026-12-31) */
  .kap > * { pointer-events: auto; transition: opacity var(--sure-orta) var(--egri-cikis); }
  .kap.gizli { transform: translate3d(0, 8px, 0) scale(.96); }
  .kap.gizli > * { opacity: 0; pointer-events: none; }
  /* Floating translucent dock: detached, rounded, 1px bright inner rim and layered shadows (no blur). */
  /* Yüzen yarı saydam dock: kenarlardan ayrık, köşeli, 1px iç parlak çizgi ve katmanlı gölge (bulanıklık yok). */
  .govde {
    --yuzen-parlak: color-mix(in srgb, var(--yazi) 12%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yazi) 5%, transparent);
    position: relative;
    border-radius: var(--kose-4);
    background: var(--panel-zemin);
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent);
    box-shadow: inset 0 1px 0 var(--yuzen-parlak), inset 0 0 0 1px var(--yuzen-ic), var(--kat-1), var(--kat-2);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) .govde {
      --yuzen-parlak: color-mix(in srgb, var(--yuzey-ust) 90%, transparent);
      --yuzen-ic: color-mix(in srgb, var(--yuzey-ust) 60%, transparent);
    }
  }
  :global(:root[data-tema="acik"]) .govde {
    --yuzen-parlak: color-mix(in srgb, var(--yuzey-ust) 90%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yuzey-ust) 60%, transparent);
  }
  /* The upper storey (running call) shares the dock's outline · Üst kat (süren arama) dock'un çizgisini paylaşır */
  .kat { overflow: hidden; border-radius: var(--kose-4) var(--kose-4) 0 0; }
  .kat :global(.cubuk) { padding-top: 0; min-height: 52px; background: transparent; border-bottom: 1px solid var(--kenar-ince); color: var(--yazi); }
  .kat :global(.cubuk > svg), .kat :global(.don > svg) { color: var(--cozum); }
  .kat :global(.kapat) { color: var(--hata); }
  /* px on purpose: five columns must fit 320px at any text size · Bilerek px: beş sütun her yazı boyutunda 320px'e sığmalı */
  .dock { touch-action: none; position: relative; height: 64px; padding: 0 6px; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); }
  .iz { position: absolute; inset: 0 6px; pointer-events: none; }
  .gosterge { position: absolute; left: 0; top: 14px; width: 20%; height: 36px; display: flex; justify-content: center; }
  .hap { width: min(60px, 100%); height: 36px; border-radius: var(--kose-2); background: var(--ton); }
  .oge { position: relative; min-width: 0; display: flex; align-items: center; justify-content: center; color: var(--yazi-2); -webkit-tap-highlight-color: transparent; }
  /* Material state layer: the same pill as the indicator, only while pressed · Material durum katmanı: göstergeyle aynı hap, yalnızca basılıyken */
  .oge::before { content: ""; position: absolute; left: 50%; top: 14px; width: min(60px, 100%); height: 36px; border-radius: var(--kose-2); transform: translateX(-50%); background: currentColor; opacity: 0; transition: opacity var(--sure-yavas) var(--egri-cikis), transform var(--sure-yavas) var(--egri-cikis); }
  .oge:active::before { opacity: .12; transform: translateX(-50%); transition-duration: calc(60ms * var(--hareket)), var(--sure-orta); }
  .simge { position: relative; display: inline-flex; align-items: center; }
  .simge :global(svg) { width: 28px !important; height: 28px !important; }
  .yuz :global(.avatar) { width: 30px !important; height: 30px !important; font-size: 13px !important; }
  .sayac { font-size: 11px !important; }
  .aktif { color: var(--ton-ustu); }
  .yeni::before { display: none; }
  /* The keyboard ring takes the shape seen, the pill or the filled button, not the bare column around it · Klavye halkası görünen biçimi alır: hapı ya da dolu düğmeyi; çevresindeki çıplak sütunu değil */
  .oge:focus-visible { outline: none; }
  .oge:focus-visible::after { content: ""; position: absolute; left: 50%; top: 14px; width: min(60px, 100%); height: 36px; border-radius: var(--kose-2); transform: translateX(-50%); outline: 2px solid var(--vurgu); outline-offset: -2px; pointer-events: none; }
  .yeni:focus-visible::after { display: none; }
  .yeni:focus-visible .fab { outline: 2px solid currentColor; outline-offset: -4px; }
  .fab { position: relative; overflow: hidden; width: 52px; height: 48px; border-radius: var(--kose-3); display: inline-flex; align-items: center; justify-content: center; background: var(--vurgu); color: var(--vurgu-ustu); }
  .fab::after { content: ""; position: absolute; inset: 0; background: currentColor; opacity: 0; transition: opacity var(--sure-orta) var(--egri-cikis); }
  .yeni:active .fab::after { opacity: .14; transition-duration: calc(60ms * var(--hareket)); }
  .acik .fab { border-radius: var(--kose-3); }
  .fab :global(svg) { width: 28px !important; height: 28px !important; }
  .cevir { display: inline-flex; transition: transform var(--sure-yavas) var(--egri-ac); }
  .acik .cevir { transform: rotate(135deg); }
  .sayac { position: absolute; left: 16px; top: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: var(--kose-1); display: inline-flex; align-items: center; justify-content: center; background: var(--vurgu); color: var(--vurgu-ustu); font-weight: 700; line-height: 1; font-variant-numeric: tabular-nums; animation: pop var(--sure-pop) var(--egri-cikis); }
  @keyframes pop { from { transform: scale(.4); } }
  /* Active profile ring fades with opacity on a pseudo-element instead of animating box-shadow. */
  /* Etkin profil halkası box-shadow canlandırmak yerine sözde öğede opaklıkla belirir. */
  .yuz { position: relative; display: inline-flex; border-radius: var(--kose-1); }
  .yuz::after { content: ""; position: absolute; inset: -2px; border-radius: var(--kose-2); border: 2px solid var(--vurgu); opacity: 0; pointer-events: none; transition: opacity var(--sure-orta) var(--egri-cikis); }
  .aktif .yuz::after { opacity: 1; }
  .nokta { position: absolute; right: -4px; top: -3px; width: 8px; height: 8px; border-radius: 4px; background: var(--bekliyor); border: 2px solid var(--yuzey-2); }

  /* Upright, on the left edge of a landscape phone. Five rows of 60px, less on a very low screen, never under the 44px a finger needs.
     Yatay telefonun sol kenarında dik. 60px'lik beş satır; çok alçak ekranda daha az, ama parmağın istediği 44px'in altında değil. */
  .kap.dik { right: auto; top: 0; padding: env(safe-area-inset-top) 0 env(safe-area-inset-bottom) calc(12px + env(safe-area-inset-left)); display: flex; align-items: center; }
  .kap.dik.gizli { transform: translate3d(-8px, 0, 0) scale(.96); }
  .dik .dock { width: 60px; height: clamp(232px, calc(var(--gorunen-yukseklik, 100vh) - 24px), 312px); padding: 6px 0; grid-template-columns: none; grid-template-rows: repeat(5, minmax(0, 1fr)); }
  .dik .iz { inset: 6px 0; }
  .dik .gosterge { top: 0; width: 100%; height: 20%; align-items: center; }
  .dik .hap { width: 48px; }
  .dik .oge::before, .dik .oge:focus-visible::after { top: calc(50% - 18px); width: 48px; }
  .dik .fab { width: 48px; height: 44px; }
</style>
