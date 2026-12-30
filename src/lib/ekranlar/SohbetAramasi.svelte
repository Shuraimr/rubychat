<!--
  Bottom bar of the chat list. On phones (`dock`) it is the search itself: the field stays hidden and grows out of the dock when "Ara" is
  tapped, with its results panel over the list. On wide screens the field is always there, next to the "+" New menu button; what it does
  to the list (the folder strip comes down to it, the rows narrow as you type) is Sohbetler's work.
  Sohbet listesinin alt çubuğu. Telefonda (`dock`) aramanın kendisidir: alan gizli durur, "Ara"ya basınca dock'un içinden büyür ve sonuç
  paneli listeyi örter. Geniş ekranda alan hep oradadır, "+" Yeni menüsü düğmesinin yanında; listeye ne yaptığı (klasör şeridi yanına iner,
  satırlar yazdıkça azalır) Sohbetler'in işidir.
-->
<script lang="ts">
  import { asagiKaydir } from "../asagiKaydir";
  import { flushSync, onDestroy } from "svelte";
  import MesajAramaSonuclari from "../arama-mesaj/MesajAramaSonuclari.svelte";
  import type { OdaOzeti } from "../api/tipler";
  import Avatar from "../bilesenler/Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon, { type IkonAdi } from "../bilesenler/Ikon.svelte";
  import OkunmamisRozeti from "../bilesenler/OkunmamisRozeti.svelte";
  import { titret } from "../dokunma";
  import SohbetSatiri from "../bilesenler/SohbetSatiri.svelte";
  import YeniMenusu, { type YeniSayfa } from "../bilesenler/YeniMenusu.svelte";
  import type { Suzgec } from "../aramaDuzeni";
  import { aramaDuzeni } from "../durum/aramaDuzeni.svelte";
  import { gezinme, KAL } from "../durum/gezinme.svelte";
  import { kabuk } from "../durum/kabuk.svelte";
  import { dikkatIster, odalar } from "../durum/odalar.svelte";
  import { sonAramaEkle, sonAramalariOku, sonAramaSil, sonAramalariTemizle, sorguAyir } from "../durum/sonAramalar";
  import { t, type Anahtar } from "../i18n";

  let { dock = false, tek = false, onsec, ham = $bindable(""), araniyor = false, etkin, onara, onbirak, ontus }: {
    dock?: boolean;
    /** Narrow side-by-side windows: only the field; "+" is in the strip · Dar yan yana pencere: yalnızca alan; "+" şeritte */
    tek?: boolean;
    onsec?: (sayfa: YeniSayfa) => void;
    ham?: string;
    /** Wide screens: the list is being searched · Geniş ekran: listede aranıyor */
    araniyor?: boolean;
    /** Id of the row Enter would open · Enter'ın açacağı satırın kimliği */
    etkin?: string;
    onara?: () => void;
    /** Focus left the field, or another menu opens · Odak alandan çıktı ya da başka bir menü açılıyor */
    onbirak?: (kesin: boolean) => void;
    ontus?: (e: KeyboardEvent) => void;
  } = $props();

  // ---- Smart search · Akıllı arama ----
  let aramaModu = $state(false);
  let alan: HTMLInputElement | undefined = $state();
  let sonlar = $state<string[]>(sonAramalariOku());
  let aramaKatmani = 0;

  // ---- "+" New menu (wide desktop) · "+" Yeni menüsü (geniş masaüstü) ----
  let yeniAcik = $state(false);
  let yeniKatman = 0;
  let zorlaKapat = false;
  let menuKap: HTMLDivElement | undefined = $state();
  let yeniMenu = $state<{ geriAl: () => boolean; icinde: (hedef: Node | null) => boolean }>();
  let yeniDugme: HTMLButtonElement | undefined = $state();
  let yeniPerde: HTMLButtonElement | undefined = $state();

  function yeniKapat() {
    if (!yeniKatman) return;
    zorlaKapat = true;
    gezinme.katmanKapat(yeniKatman);
  }
  function yeniDegis() {
    if (yeniAcik) return yeniKapat();
    onbirak?.(true);
    titret(8);
    kabuk.altGizli = false;
    zorlaKapat = false;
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
  // Close the New menu on outside pointerdown anywhere in the window (including the rail or room column outside Sohbetler's stacking context).
  // Pencerenin herhangi bir yerine dışarı tıklandığında (Sohbetler yığın bağlamı dışındaki ray ya da oda sütunu dahil) Yeni menüsünü kapat.
  $effect(() => {
    if (!yeniAcik || dock) return;
    const disTik = (e: PointerEvent) => {
      const hedef = e.target as Node | null;
      if (!hedef) return;
      if (menuKap?.contains(hedef) || yeniMenu?.icinde(hedef) || yeniDugme?.contains(hedef) || yeniPerde?.contains(hedef)) return;
      yeniKapat();
    };
    document.addEventListener("pointerdown", disTik, true);
    return () => document.removeEventListener("pointerdown", disTik, true);
  });
  const ayri = $derived(sorguAyir(ham));
  const yazi = $derived(ayri.sorgu.trim());
  // ---- What to search in: chips above the field, at the thumb · Nerede aranacağı: alanın üstünde, başparmakta çipler ----
  type Kapsam = Exclude<Suzgec, "komutlar">;
  let kapsam = $state<Kapsam>("tumu");
  const KAPSAMLAR: Record<Kapsam, { ad: Anahtar; ikon: IkonAdi }> = {
    tumu: { ad: "sohbetler.tumu", ikon: "ara" },
    mesajlar: { ad: "mesajAra.baslik", ikon: "dosya" },
    okunmamis: { ad: "sohbetler.okunmamis", ikon: "zil" },
    kisiler: { ad: "sohbetler.kisiler", ikon: "kisi" },
    gruplar: { ad: "sohbetler.gruplar", ikon: "sohbet" },
    alanlar: { ad: "alanlar.baslik", ikon: "izgara" },
  };
  const kapsamlar = $derived<Kapsam[]>(
    aramaDuzeni.acik ? aramaDuzeni.gorunenSuzgec.filter((x) => x !== "komutlar") : ["tumu", "mesajlar", "kisiler", "gruplar", "alanlar"],
  );
  const bolumVar = (b: "mesajlar" | "sohbetler" | "sonlar") => aramaDuzeni.gorunenBolum.includes(b);
  function kapsamda(o: OdaOzeti): boolean {
    if (kapsam === "mesajlar" || (kapsam === "tumu" && !bolumVar("sohbetler"))) return false;
    if (kapsam === "alanlar") return o.alan;
    if (o.alan) return false;
    return kapsam === "tumu" || (kapsam === "okunmamis" ? dikkatIster(o) : (kapsam === "kisiler") === o.dm);
  }
  function alanaGit() {
    aramaKapat();
    gezinme.sekmeSec("alanlar");
  }
  const odaEslesmeleri = $derived.by(() => {
    const a = yazi.toLocaleLowerCase("tr");
    if (!a) return [];
    const l = odalar.liste.filter((o) => !o.davet && kapsamda(o) && o.ad.toLocaleLowerCase("tr").includes(a));
    return l.slice(0, kapsam !== "tumu" ? 40 : aramaDuzeni.acik ? aramaDuzeni.ilk : 5);
  });
  // Hidden while scrolling down (never while searching or while the New menu is open). · Aşağı kaydırırken gizli (arama ya da Yeni menüsü açıkken asla).
  const gizli = $derived(dock ? !aramaModu : kabuk.altGizli && !aramaModu && !yeniAcik && !araniyor);

  function aramaAc() {
    if (aramaModu) return;
    yeniKapat();
    aramaModu = true;
    kabuk.aramaOdakta = true;
    kabuk.altGizli = false;
    aramaKatmani = gezinme.katmanAc(() => {
      aramaKatmani = 0;
      aramaModu = false;
      kabuk.aramaOdakta = false;
      ham = "";
      kapsam = "tumu";
      alan?.blur();
    });
  }
  /** The dock's "Ara": open and focus in the same tap (Android shows the keyboard only then). · Dock'taki "Ara": aynı dokunuşta aç ve odakla (Android klavyeyi yalnızca o zaman gösterir). */
  $effect(() => {
    if (!dock) return;
    kabuk.aramaAc = (metin) => {
      flushSync(aramaAc);
      if (metin) ham = metin;
      alan?.focus();
    };
    return () => (kabuk.aramaAc = null);
  });
  function aramaKapat() {
    if (aramaKatmani) gezinme.katmanKapat(aramaKatmani);
  }
  onDestroy(() => {
    if (aramaKatmani) gezinme.katmanBirak(aramaKatmani);
    if (yeniKatman) gezinme.katmanBirak(yeniKatman);
    kabuk.aramaOdakta = false;
  });

  function gonder(e: SubmitEvent) {
    e.preventDefault();
    sonlar = sonAramaEkle(ham);
    alan?.blur();
  }
  function sonSec(s: string) {
    ham = s;
    alan?.focus();
  }
  const hatirla = () => (sonlar = sonAramaEkle(ham));

  function aramaOdaSec(odaId: string) {
    hatirla();
    const o = odalar.liste.find((x) => x.id === odaId);
    if (o?.alan) alanaGit();
    else gezinme.odaAc(odaId);
  }
</script>

<!-- Smart search results cover the list while the search field is focused · Arama alanı odaktayken akıllı arama sonuçları listeyi örter -->
{#if aramaModu}
  <div class="arama-paneli" role="region" aria-label={t("sohbetler.ara")} use:asagiKaydir={{ etkin: () => dock && aramaModu, kapat: aramaKapat }}>
    <div class="panel-kayan">
      {#if ayri.kimden}
        <div class="op-cipleri"><button class="hap aktif" onclick={() => (ham = ayri.sorgu)}>{t("sohbetler.kimdenCip", { ad: ayri.kimden })}<Ikon ad="kapat" boyut={16} /></button></div>
      {/if}
      <h1>{t("sohbetler.aramaBaslik")}</h1>
      {#if !ham.trim()}
        {#if odalar.hizli.length > 0}
          <div class="bolum-baslik"><span>{t(odalar.hizli.some((o) => o.sabit) ? "hizli.baslik" : "hizli.son")}</span></div>
          <div class="kisayollar">
            {#each odalar.hizli as o (o.id)}
              <button class="kisayol" onclick={() => gezinme.odaAc(o.id)}><span class="k-yuz"><Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={56} anahtar={sohbetRenk(o)} /><span class="k-sayi"><OkunmamisRozeti oda={o} /></span></span><span class="k-ad">{o.ad}</span></button>
            {/each}
          </div>
        {/if}
        {#if sonlar.length > 0 && bolumVar("sonlar")}
          <div class="bolum-baslik"><span>{t("sohbetler.sonAramalar")}</span><button onclick={() => (sonlar = sonAramalariTemizle())}>{t("sohbetler.sonAramaTemizle")}</button></div>
          <div class="ay-kart kenarli">
            {#each sonlar as s (s)}
              <div class="son-satir">
                <button class="son" data-dalga onclick={() => sonSec(s)}><Ikon ad="saat" boyut={20} /><span>{s}</span></button>
                <button class="simge-dugme" aria-label={t("sohbetler.sonAramaSil", { s })} onclick={() => (sonlar = sonAramaSil(s))}><Ikon ad="kapat" boyut={18} /></button>
              </div>
            {/each}
          </div>
        {:else}
          <p class="ipucu">{t("sohbetler.aramaBosAlt")}</p>
        {/if}
      {:else}
        {#each aramaDuzeni.bolumler as b (b)}
          {#if b === "sohbetler"}
            {#if odaEslesmeleri.length > 0}
              <div class="bolum-baslik"><span>{t("sohbetler.bolumSohbetler")}</span></div>
              {#each odaEslesmeleri as oda (oda.id)}
                <SohbetSatiri {oda} sec={aramaOdaSec} />
              {/each}
            {:else if kapsam !== "tumu" && kapsam !== "mesajlar"}
              <BosDurum maskot="arama" boyut={96} baslik={t("sohbetler.sonucYok")} />
            {/if}
          {:else if b === "mesajlar" && (kapsam === "mesajlar" || (kapsam === "tumu" && bolumVar("mesajlar")))}
            <MesajAramaSonuclari sorgu={yazi} kimden={ayri.kimden} />
          {/if}
        {/each}
      {/if}
    </div>
  </div>
{/if}

<!-- Transparent list scrim while the New menu is open so clicking a chat row closes the menu without opening the chat. -->
<!-- Yeni menüsü açıkken liste üstünde saydam perde: bir sohbet satırına tıklamak sohbeti açmadan menüyü kapatır. -->
{#if !dock && yeniAcik}
  <button bind:this={yeniPerde} class="yeni-perde" type="button" tabindex="-1" aria-label={t("dock.yeniKapat")} data-bas="yok" onclick={yeniKapat}></button>
{/if}

<!-- Bottom bar: ONLY the search pill + the round "+" button; a fixed bottom bar (data-alt-cubuk) while visible. -->
<!-- Alt çubuk: YALNIZCA arama hapı + yuvarlak "+" düğmesi; görünürken sabit alt çubuk (data-alt-cubuk). -->
<div class="alt-cubuk" class:gizli class:aramada={aramaModu} class:dockta={dock} inert={dock && !aramaModu} data-alt-cubuk={gizli ? undefined : ""}>
  {#if !dock}
    <div class="yeni-menu-kap" bind:this={menuKap}>
      <YeniMenusu bind:this={yeniMenu} acik={yeniAcik} onkapat={yeniKapat} konum="sol" onsec={gezinme.genis ? undefined : onsec} />
    </div>
  {/if}
  {#if aramaModu && kapsamlar.length > 1}
    <div class="kapsamlar" role="radiogroup" aria-label={t("sohbetler.kapsam")}>
      {#each kapsamlar as k (k)}
        <button class="cip-k" class:secili={kapsam === k} role="radio" aria-checked={kapsam === k} type="button" onmousedown={(e) => e.preventDefault()} onclick={() => { titret("tik"); kapsam = k; }}><Ikon ad={kapsam === k ? "onay" : KAPSAMLAR[k].ikon} boyut={18} />{t(KAPSAMLAR[k].ad)}</button>
      {/each}
    </div>
  {/if}
  {#if !dock}
  <div class="arama-hapi" data-tanit="ara" role="search">
    <span class="ara-simge"><Ikon ad="ara" boyut={20} /></span>
    <input
      bind:this={alan}
      bind:value={ham}
      class:dolu={!!ham}
      type="text"
      enterkeyhint="search"
      placeholder={t(araniyor ? "sohbetler.araKisi" : "sohbetler.aramaBaslik")}
      aria-label={t("sohbetler.ara")}
      role="combobox"
      aria-expanded={araniyor}
      aria-controls="sohbet-listesi"
      aria-activedescendant={etkin}
      onfocus={() => { yeniKapat(); onara?.(); }}
      onblur={() => onbirak?.(false)}
      onkeydown={ontus}
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
    />
    {#if ham}
      <button class="temizle" type="button" aria-label={t("gezinti.yaziTemizle")} onmousedown={(e) => e.preventDefault()} onclick={() => { ham = ""; alan?.focus(); }}><Ikon ad="kapat" boyut={18} /></button>
    {/if}
  </div>
  {:else}
  <form class="arama-hapi" class:odakta={aramaModu} onsubmit={gonder} role="search">
    <button class="ara-simge" type="button" aria-label={aramaModu ? t("sohbetler.aramaKapat") : t("sohbetler.ara")} onclick={aramaModu ? aramaKapat : () => alan?.focus()}>
      <Ikon ad={aramaModu ? "geri" : "ara"} boyut={20} />
    </button>
    <input bind:this={alan} bind:value={ham} class:dolu={!!ham} type="search" enterkeyhint="search" placeholder={t("sohbetler.aramaYer")} aria-label={t("sohbetler.ara")} onfocus={aramaAc} autocomplete="off" autocapitalize="off" spellcheck="false" />
    {#if ham}
      <button class="temizle" type="button" aria-label={t("gezinti.yaziTemizle")} onmousedown={(e) => e.preventDefault()} onclick={() => { ham = ""; alan?.focus(); }}><Ikon ad="kapat" boyut={18} /></button>
    {/if}
  </form>
  {/if}
  {#if !dock && !tek}<span class="fab-yer">
    <button
      bind:this={yeniDugme}
      class="fab"
      data-tanit="yeni"
      class:acik={yeniAcik}
      type="button"
      aria-label={yeniAcik ? t("dock.yeniKapat") : t("dock.yeni")}
      aria-expanded={yeniAcik}
      aria-haspopup="menu"
      onclick={yeniDegis}
    ><span class="cevir">{#if yeniAcik}<Ikon ad="kapat" boyut={22} />{:else}<Ikon ad="kalem" boyut={22} />{/if}</span></button>
  </span>{/if}
</div>

<style>
  .hap { flex: none; display: inline-flex; align-items: center; gap: .5rem; min-height: 2.75rem; padding: 0 .875rem; border-radius: var(--kose-2); background: var(--yuzey-2); font-size: .875rem; font-weight: 500; color: var(--yazi); }
  .hap.aktif { background: color-mix(in srgb, var(--vurgu) 18%, var(--zemin)); color: var(--vurgu); font-weight: 600; }
  /* Search results panel · Arama sonuç paneli */
  .arama-paneli { position: absolute; inset: 0; z-index: 3; contain: layout style; background: var(--zemin); display: flex; flex-direction: column; animation: belir var(--sure-orta) var(--egri-ac); }
  @keyframes belir { from { opacity: 0; transform: translate3d(0, 8px, 0); } }
  .panel-kayan { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: calc(env(safe-area-inset-top) + .75rem) 0 8.5rem; }
  h1 { padding: .25rem 1rem .5rem; font-size: 1.75rem; }
  .op-cipleri { display: flex; gap: .5rem; padding: 0 1rem .5rem; }
  .bolum-baslik { display: flex; align-items: center; justify-content: space-between; padding: .75rem 1rem .5rem; font-size: .875rem; font-weight: 600; color: var(--vurgu); }
  .bolum-baslik button { min-height: 2.75rem; padding: 0 .5rem; margin: -.75rem -.5rem; color: var(--vurgu); text-transform: none; letter-spacing: 0; font-size: .8125rem; }
  .kisayollar { display: flex; gap: .25rem; overflow-x: auto; scrollbar-width: none; padding: 0 .625rem .25rem; }
  .kisayol { flex: none; width: 5rem; padding: .375rem .125rem; display: grid; justify-items: center; gap: .375rem; border-radius: var(--kose-3); }
  .k-yuz { position: relative; display: inline-flex; }
  .k-sayi { position: absolute; right: -6px; top: -4px; display: inline-flex; }
  .k-sayi :global(.rozet) { box-shadow: 0 0 0 2px var(--zemin); }
  .k-ad { max-width: 100%; font-size: .75rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kenarli { margin: 0 .75rem; }
  .ipucu { padding: .75rem 1rem; font-size: .875rem; line-height: 1.5; color: var(--yazi-2); }
  .son-satir { display: flex; align-items: center; padding-right: .375rem; }
  .son-satir .simge-dugme { flex: none; color: var(--yazi-2); }
  .son { position: relative; overflow: hidden; flex: 1; min-width: 0; min-height: 3.5rem; padding: 0 1rem; display: flex; align-items: center; gap: 1rem; text-align: left; color: var(--yazi); }
  .son span { min-width: 0; overflow-wrap: anywhere; }
  .son :global(svg) { color: var(--yazi-2); }

  /* Bottom bar: pill (flexible) + FAB. Scrolling down slides it away with a spring. · Alt çubuk: hap (esnek) + FAB. Aşağı kaydırmak yayla uzaklaştırır. */
  .alt-cubuk { position: absolute; z-index: 4; left: 0; right: 0; bottom: 0; display: flex; align-items: center; gap: .75rem; padding: .5rem .75rem calc(.75rem + env(safe-area-inset-bottom)); pointer-events: none; transition: transform var(--sure-orta) var(--egri-ac), opacity var(--sure-cikis) linear; }
  .alt-cubuk.aramada { flex-wrap: wrap; row-gap: .5rem; }
  .kapsamlar { pointer-events: auto; flex: 0 0 calc(100% + 1.5rem); margin: 0 -.75rem; padding: 0 .75rem; box-sizing: border-box; display: flex; gap: .5rem; overflow-x: auto; scrollbar-width: none; animation: belir var(--sure-orta) var(--egri-ac); }
  .cip-k { flex: none; min-height: 2.75rem; padding: 0 1rem 0 .75rem; display: inline-flex; align-items: center; gap: .5rem; border-radius: var(--kose-2); background: var(--yuzey-3); color: var(--yazi-2); font-size: .875rem; font-weight: 500; }
  .cip-k.secili { background: var(--ton); color: var(--ton-ustu); border-radius: var(--kose-2); }
  .alt-cubuk.gizli { transform: translate3d(0, calc(100% + 1rem), 0); opacity: 0; }
  .alt-cubuk.gizli > * { pointer-events: none; }
  .yeni-perde { position: absolute; inset: 0; z-index: 3; background: transparent; }
  .yeni-menu-kap { display: contents; }
  /* Next to an open room this bar sat beside the composer's own round "+" and pill: two identical pairs side by side (user,
     2026-12-17). So "new chat" is a rounded-square pencil (compose, not attach) and the search field is outlined, not filled.
     Açık bir odanın yanında bu çubuk yazma alanının kendi yuvarlak "+"sı ve hapının yanında duruyordu: yan yana iki aynı ikili
     (kullanıcı, 2026-12-17). Bu yüzden "yeni sohbet" köşeli kalemdir (ekle değil, yaz) ve arama alanı dolgulu değil çerçevelidir. */
  .fab { width: 48px; height: 48px; border-radius: var(--kose-3); display: inline-flex; align-items: center; justify-content: center; background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; box-shadow: var(--kat-2); transition: opacity var(--sure-hizli) var(--egri-cikis); }
  .fab:active { opacity: .82; }
  .cevir { display: inline-flex; transition: transform var(--sure-orta) var(--egri-ac); }
  .fab.acik .cevir { animation: fab-don var(--sure-orta) var(--egri-ac); }
  @keyframes fab-don { from { transform: rotate(-90deg); opacity: 0; } }
  .arama-hapi { background: var(--zemin); box-shadow: inset 0 0 0 1px var(--kenar); pointer-events: auto; flex: 1; min-width: 0; min-height: 3rem; display: flex; align-items: center; border-radius: var(--kose-2); overflow: hidden; }
  .arama-hapi:not(.odakta):focus-within { box-shadow: inset 0 0 0 2px var(--vurgu); }
  .arama-hapi.odakta { box-shadow: inset 0 0 0 2px var(--vurgu); }
  .ara-simge { flex: none; width: 3rem; min-height: 3rem; border-radius: inherit; display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
  .arama-hapi input { flex: 1; min-width: 0; min-height: 3rem; padding-right: .875rem; background: none; border: 0; outline: none; color: var(--yazi); font-size: 1rem; text-overflow: ellipsis; }
  .arama-hapi input.dolu { padding-right: 0; }
  .arama-hapi input::placeholder { color: var(--yazi-2); }
  .temizle { flex: none; width: 2.75rem; height: 2.75rem; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
  /* Beside a room: level with the composer · Odanın yanında: yazma alanıyla aynı hizada */
  .alt-cubuk:not(.dockta) { padding-block: var(--alt-satir-pay) max(var(--alt-satir-pay), env(safe-area-inset-bottom)); }
  .alt-cubuk:not(.dockta) :is(.arama-hapi, .ara-simge, input) { min-height: var(--alt-satir); }
  /* The same card as the folder tray above the list, and the rows fade out under it: a thin outline on the background colour looked unfinished and
     showed half a row below (user, 2026-12-30).
     Listenin üstündeki klasör tepsisiyle aynı kart; satırlar altında solar: zemin rengindeki ince çerçeve yarım kalmış duruyor, altından yarım satır
     çıkıyordu (kullanıcı, 2026-12-30). */
  .alt-cubuk:not(.dockta) .arama-hapi { background: var(--yuzey-2); box-shadow: var(--kat-2); border-radius: var(--kose-3); }
  .alt-cubuk:not(.dockta) .arama-hapi:is(.odakta, :focus-within) { box-shadow: inset 0 0 0 2px var(--vurgu), var(--kat-2); }
  .alt-cubuk:not(.dockta)::before { content: ""; position: absolute; z-index: -1; inset: -16px 0 0; background: linear-gradient(transparent, var(--zemin) 1.5rem); pointer-events: none; }
  .alt-cubuk:not(.dockta) .fab { width: var(--alt-satir); height: var(--alt-satir); }
  .fab-yer { pointer-events: auto; flex: none; display: inline-flex; }
  /* Phone: the field grows out of the dock (same floating translucent capsule style, no blur) · Telefon: alan dock'un içinden büyür (aynı yüzen yarı saydam kapsül, bulanıklık yok) */
  .alt-cubuk.dockta.gizli { transform: scale(.94, 1.15); opacity: 0; transform-origin: 50% 100%; }
  .alt-cubuk.dockta .arama-hapi {
    --yuzen-parlak: color-mix(in srgb, var(--yazi) 12%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yazi) 5%, transparent);
    min-height: 3.5rem;
    border-radius: var(--kose-3);
    background: var(--panel-zemin-3);
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent);
    box-shadow: inset 0 1px 0 var(--yuzen-parlak), inset 0 0 0 1px var(--yuzen-ic), var(--kat-1), var(--kat-2);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) .alt-cubuk.dockta .arama-hapi {
      --yuzen-parlak: color-mix(in srgb, var(--yuzey-ust) 90%, transparent);
      --yuzen-ic: color-mix(in srgb, var(--yuzey-ust) 60%, transparent);
    }
  }
  :global(:root[data-tema="acik"]) .alt-cubuk.dockta .arama-hapi {
    --yuzen-parlak: color-mix(in srgb, var(--yuzey-ust) 90%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yuzey-ust) 60%, transparent);
  }
  .alt-cubuk.dockta .ara-simge, .alt-cubuk.dockta .arama-hapi input { min-height: 3.5rem; }
  .aramada { background: linear-gradient(to top, var(--zemin) 60%, transparent); }

  /* Landscape phone: the keyboard leaves little height, so the scope chips stand beside the field and the big title goes.
     Yatay telefon: klavye az yükseklik bırakır; kapsam çipleri alanın yanında durur, büyük başlık kalkar. */
  :global([data-sekil="yatay"]) .alt-cubuk.dockta { padding: .25rem calc(.75rem + env(safe-area-inset-right)) calc(.5rem + env(safe-area-inset-bottom)) calc(.75rem + env(safe-area-inset-left)); }
  :global([data-sekil="yatay"]) .alt-cubuk.dockta.aramada { flex-wrap: nowrap; }
  :global([data-sekil="yatay"]) .alt-cubuk.dockta .arama-hapi { order: -1; flex: 1 1 40%; }
  :global([data-sekil="yatay"]) .alt-cubuk.dockta .arama-hapi, :global([data-sekil="yatay"]) .alt-cubuk.dockta .ara-simge, :global([data-sekil="yatay"]) .alt-cubuk.dockta .arama-hapi input { min-height: 3rem; }
  :global([data-sekil="yatay"]) .kapsamlar { flex: 0 1 auto; min-width: 0; margin: 0; padding: 0; }
  :global([data-sekil="yatay"]) .panel-kayan { padding: calc(env(safe-area-inset-top) + .5rem) env(safe-area-inset-right) 4.5rem env(safe-area-inset-left); }
  :global([data-sekil="yatay"]) .panel-kayan > h1 { display: none; }

</style>
