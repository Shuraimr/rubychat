<!--
  Modal sheet: a bottom sheet on phones (24px top corners, rises 280ms with a slight spring, drag the handle down >=30% to close)
  and a centred dialog on tablets. It is a LAYER (gezinme.katmanAc): the Android back button / Escape / scrim / ✕ all close it the same way.
  On phones it counts as a fixed bottom bar (`data-alt-cubuk`) so toasts sit above it and nothing overlaps.
  Kipli sayfa: telefonda alttan sayfa (üst köşeler 24px, 280ms hafif yayla çıkar, tutamacı >=%30 aşağı sürüklemek kapatır),
  tablette ortada pencere. Bir KATMANDIR (gezinme.katmanAc): Android geri tuşu / Escape / perde / ✕ hepsi aynı yolla kapatır.
  Telefonda sabit alt çubuk sayılır (`data-alt-cubuk`); bildirimler üstünde durur, hiçbir şey üst üste binmez.
-->
<script lang="ts" module>
  /** The sheets on screen, oldest first; one that is still leaving counts too · Ekrandaki sayfalar, en eskisi başta; ayrılmakta olan da sayılır */
  interface Sayfa {
    kutu: () => HTMLElement | undefined;
    perde: () => HTMLElement | undefined;
    capa: () => CapaAyrinti | null;
    /** On a wide screen it may turn into the next one · Geniş ekranda bir sonrakine dönüşebilir */
    donusur: boolean;
    /** Still open, so there is something to go back to · Hâlâ açık, yani dönülecek bir yer var */
    acik: () => boolean;
    sessizKapat: () => void;
  }
  const yigin: Sayfa[] = [];
</script>

<script lang="ts">
  import { onDestroy, onMount, untrack, type Snippet } from "svelte";
  import { asagiKaydir } from "../asagiKaydir";
  import { capaKonumla, sonCapaAyrinti, type CapaAyrinti } from "../capa";
  import { menuCik, menuGir, perdeCik, perdeGir, sayfaCik, sayfaGir } from "../gecis";
  import { gezinme, KAL } from "../durum/gezinme.svelte";
  import { waapiOynat } from "../gecis";
  import { egri, sureMs } from "../hareket";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";
  import UstKat from "./UstKat.svelte";

  let {
    baslik,
    onkapat,
    kapatilabilir = true,
    yerlesim = "otomatik",
    capa,
    minYukseklik,
    enli = false,
    tamEkran = false,
    ustEylem,
    children,
    altlik,
  }: {
    baslik: string;
    onkapat: () => void;
    /** false = no backdrop/Escape/back/✕/drag close (a step the user must finish) · false = arka plan/Escape/geri/✕/sürükleme ile kapanmaz (kullanıcının bitirmesi gereken adım) */
    kapatilabilir?: boolean;
    /** "otomatik" opens beside the anchor button on wide screens; "orta" stays centred · "otomatik" geniş ekranda düğmenin yanında açılır; "orta" ortada kalır */
    yerlesim?: "otomatik" | "orta";
    /** Optional anchor rect; defaults to the last triggered button · İsteğe bağlı çapa dikdörtgeni; varsayılanı son etkinleşen düğmedir */
    capa?: DOMRect | null;
    /** Optional min-height for the content body so sheets with async data keep a steady height during the opening slide · Eşzamansız içerikli sayfalarda açılış kayması sırasında yükseklik zıplamasını önleyen isteğe bağlı en küçük gövde yüksekliği */
    minYukseklik?: string;
    /** Content that fills columns (a gallery) may use most of a landscape phone; forms stay narrow · Sütun dolduran içerik (galeri) yatay telefonun çoğunu kullanabilir; formlar dar kalır */
    enli?: boolean;
    /** Fills the whole phone screen · Telefon ekranının bütününü doldurur */
    tamEkran?: boolean;
    /** Optional action rendered in the header beside the close button · Başlıkta kapatma düğmesinin yanında isteğe bağlı eylem */
    ustEylem?: Snippet;
    children: Snippet;
    /** Buttons row pinned under the content · İçeriğin altına sabit düğme satırı */
    altlik?: Snippet;
  } = $props();

  let kutu: HTMLDivElement | undefined = $state();
  let perdeEl: HTMLDivElement | undefined = $state();
  let katmanId = 0;
  let gizli = $state(false);
  let ekranW = $state(typeof window !== "undefined" ? window.innerWidth : 1280);
  let ekranH = $state(typeof window !== "undefined" ? window.innerHeight : 800);
  let yenidenOlc = $state(false);
  let icerikEl: HTMLDivElement | undefined = $state();
  let istenen = $state(0);

  // A card whose content has to scroll asks for a place with more room. Watched, not measured at mount: the observer speaks after the layout
  // that happens anyway and before the paint, so nothing is computed twice and the card is not seen moving.
  // İçeriği kaymak zorunda kalan kart daha geniş bir yer ister. Açılırken ölçülmez, gözlenir: gözlemci zaten yapılan yerleşimden sonra,
  // boyamadan önce konuşur; hiçbir şey iki kez hesaplanmaz, kartın yer değiştirdiği görülmez.
  $effect(() => {
    if (!acilirMi || !kutu || !icerikEl) return;
    const k = kutu;
    const i = icerikEl;
    const go = new ResizeObserver(() => {
      if (i.scrollHeight > i.clientHeight + 1) istenen = Math.max(istenen, k.offsetHeight + i.scrollHeight - i.clientHeight);
    });
    go.observe(k);
    return () => go.disconnect();
  });

  // A second sheet does not pile up on the first: the first one TURNS INTO it. It starts at the first one's height in its place and grows or
  // shrinks to its own; going back (←, Escape, back button, side mouse button) turns it into the first again, a click on the backdrop closes them all.
  // On wide screens only cards that open beside a button do so; a centred dialog still stands over the page it asks about.
  // İkinci sayfa birincinin üstüne yığılmaz: birincisi ONA DÖNÜŞÜR. Onun yerinde, onun yüksekliğiyle başlar ve kendi boyuna uzar ya da kısalır;
  // geri gitmek (←, Escape, geri tuşu, farenin yan tuşu) onu yeniden birincisi yapar, arka plana dokunmak hepsini kapatır.
  // Geniş ekranda yalnızca düğme yanında açılan kartlar böyledir; ortada duran pencere sorduğu sayfanın üstünde kalır.
  const alttaki = untrack(() => {
    const s = yigin.at(-1);
    return s && gezinme.genis && !(s.donusur && yerlesim === "otomatik") ? undefined : s;
  });
  const alttakiBoy = alttaki?.kutu()?.offsetHeight ?? 0;
  const oncekiOdak = document.activeElement;
  let acik = $state(true);
  let hepsi = false;
  const geriVar = $derived(!!alttaki?.acik());

  // Capture the anchor once at creation so the opening transition starts beside the button.
  // Çapayı oluşturma anında bir kez yakala; açılış geçişi düğmenin yanında başlasın.
  const yakalananCapa: CapaAyrinti | null = untrack(() => {
    if (yerlesim !== "otomatik") return null;
    if (alttaki && gezinme.genis) return alttaki.capa();
    if (capa) return { dikdortgen: capa, oge: null, yanda: capa.right < 140 };
    return sonCapaAyrinti();
  });

  const acilirMi = $derived(gezinme.genis && yerlesim === "otomatik" && !!yakalananCapa);
  const konum = $derived(acilirMi && yakalananCapa ? capaKonumla(yakalananCapa, 420, ekranW, ekranH, yenidenOlc, istenen) : null);

  function birak() {
    if (!kapatilabilir) return KAL;
    onkapat();
  }

  onMount(() => {
    // Refusing (KAL) when the step cannot be dismissed keeps the sheet and restores the history entry. · Adım kapatılamıyorsa reddetmek (KAL) sayfayı tutar ve history girdisini yeniler.
    katmanId = gezinme.katmanAc(birak);
    // Focus without scrolling so the opening frame never forces a layout/scroll pass. · Açılış karesinde kaydırma/düzen hesabı zorlamamak için preventScroll ile odakla.
    if (kutu && !kutu.contains(document.activeElement)) kutu.focus({ preventScroll: true });
    const boyutYenile = () => {
      yenidenOlc = true;
      ekranW = window.innerWidth;
      ekranH = window.innerHeight;
    };
    window.addEventListener("resize", boyutYenile);
    return () => window.removeEventListener("resize", boyutYenile);
  });

  const ben: Sayfa = {
    kutu: () => kutu,
    perde: () => perdeEl,
    capa: () => yakalananCapa,
    donusur: untrack(() => yerlesim === "otomatik"),
    acik: () => acik,
    sessizKapat: () => {
      if (!kapatilabilir) return;
      hepsi = gizli = true;
      gezinme.katmanKapat(katmanId);
    },
  };
  yigin.push(ben);
  function alttakiniGoster(goster: boolean) {
    for (const e of [alttaki?.kutu(), alttaki?.perde()]) if (e) e.style.visibility = goster ? "" : "hidden";
  }
  onDestroy(() => {
    yigin.splice(yigin.indexOf(ben), 1);
    if (!hepsi) alttakiniGoster(true);
    gezinme.katmanBirak(katmanId);
    // Back on the row it was opened from, so the keyboard goes on where it was · Açıldığı satıra geri; klavye kaldığı yerden sürer
    if (!hepsi && oncekiOdak instanceof HTMLElement && alttaki?.kutu()?.contains(oncekiOdak)) oncekiOdak.focus({ preventScroll: true });
  });
  /** One card turning into another: from the other's height to its own while the content comes up. The way back is the same movement.
   *  Bir kartın ötekine dönüşmesi: içerik belirirken ötekinin boyundan kendi boyuna. Dönüş yolu da aynı harekettir. */
  function donus(n: HTMLElement, eskiBoy: number) {
    const sure = sureMs("--sure-orta");
    if (sure > 0) {
      const boy = n.offsetHeight;
      n.animate([{ height: `${eskiBoy}px` }, { height: `${boy}px` }], { duration: sure, easing: egri("--egri-ac") });
      for (const c of n.children) waapiOynat(c, [{ opacity: 0 }, { opacity: 1 }], { duration: sure, easing: "linear", fill: "backwards" }, "opacity");
    }
    return { duration: sure };
  }

  const geri = () => kapatilabilir && gezinme.katmanKapat(katmanId);
  const kapat = () => {
    if (!kapatilabilir) return;
    hepsi = geriVar;
    gezinme.katmanKapat(katmanId);
  };

  const giris = (n: HTMLElement) => (alttakiBoy ? (alttakiniGoster(false), donus(n, alttakiBoy)) : gezinme.genis ? menuGir(n) : sayfaGir(n));
  const cikis = (n: Element) => {
    acik = false;
    // Once this one's closing is through · Bunun kapanışı işlendikten sonra
    if (hepsi) queueMicrotask(() => alttaki?.sessizKapat());
    else {
      alttakiniGoster(true);
      const onceki = alttaki?.kutu();
      if (!gizli && onceki && geriVar) {
        donus(onceki, (n as HTMLElement).offsetHeight);
        return { duration: 0 };
      }
    }
    return gizli ? { duration: 0 } : gezinme.genis ? menuCik(n) : sayfaCik(n);
  };
  const perdeGiris = (n: Element) => (alttakiBoy ? { duration: 0 } : perdeGir(n));
  const perdeCikis = (n: Element) => (gizli || (alttakiBoy && alttaki?.kutu()?.isConnected) ? { duration: 0 } : perdeCik(n));
</script>

<UstKat>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="perde" class:saydam={acilirMi} bind:this={perdeEl} style:visibility={gizli ? "hidden" : undefined} onclick={kapat} in:perdeGiris|global out:perdeCikis|global></div>
  <div class="kap" class:dialog={gezinme.genis && !acilirMi}>
    <div
      class="sayfa"
      class:acilir-kart={acilirMi}
      class:enli
      class:tam={tamEkran && !gezinme.genis}
      role="dialog"
      aria-modal="true"
      aria-label={baslik}
      tabindex="-1"
      bind:this={kutu}
      use:asagiKaydir={{
        etkin: () => !gezinme.genis && kapatilabilir,
        kapat: () => {
          gizli = true;
          geri();
        },
        perde: () => perdeEl,
        tutamakSecici: ".tutamak-alani",
      }}
      data-alt-cubuk={gezinme.genis ? undefined : ""}
      style:left={konum ? `${konum.sol}px` : undefined}
      style:top={konum?.ust !== undefined ? `${konum.ust}px` : undefined}
      style:bottom={konum?.alt !== undefined ? `${konum.alt}px` : undefined}
      style:--en-cok={konum ? `${konum.maxYukseklik}px` : undefined}
      style:--en-az={minYukseklik ? `calc(${minYukseklik} + ${altlik ? "9.5rem" : "4rem"})` : undefined}
      style:transform-origin={konum?.kok}
      style:visibility={gizli ? "hidden" : undefined}
      in:giris|global
      out:cikis|global
      onintrostart={(e) => {
        katmanId = gezinme.katmanTazele(katmanId, birak, e);
        acik = true;
        hepsi = gizli = false;
      }}
    >
      <div class="tutamak-alani">
        {#if !gezinme.genis && kapatilabilir}<span class="tutamak"></span>{/if}
        <header>
          {#if geriVar && kapatilabilir}<button class="simge-dugme geri" data-geri onclick={geri} aria-label={t("oda.geri")}><Ikon ad="geri" boyut={20} /></button>{/if}
          <h2>{baslik}</h2>
          <div class="baslik-sag">
            {#if ustEylem}{@render ustEylem()}{/if}
            <!-- One way out in the header: ← when there is a sheet to go back to, × otherwise. The backdrop still closes them all.
                 Başlıkta tek çıkış: dönülecek sayfa varsa ←, yoksa ×. Arka plana dokunmak yine hepsini kapatır. -->
            {#if kapatilabilir && !geriVar}
              <button class="simge-dugme" onclick={kapat} aria-label={t("eylem.kapat")}><Ikon ad="kapat" boyut={20} /></button>
            {/if}
          </div>
        </header>
      </div>
      <div class="icerik" bind:this={icerikEl}>{@render children()}</div>
      {#if altlik}<footer>{@render altlik()}</footer>{/if}
    </div>
  </div>
</UstKat>

<style>
  /* Scrim = the page background at 50% (design section 8; no separate colour token). · Perde = sayfa zemini %50 (tasarım bölüm 8; ayrı renk değişkeni yok). */
  .perde { position: fixed; inset: 0; z-index: 30; contain: layout style; background: var(--perde-renk); }
  .perde.saydam { background: transparent; }
  /* The wrapper centres/bottom-aligns the sheet, so the sheet's own transform stays free for the animations. */
  /* Kapsayıcı sayfayı ortalar/alta hizalar; böylece sayfanın kendi transform'u animasyonlara serbest kalır. */
  .kap { position: fixed; inset: 0; z-index: 31; display: flex; align-items: flex-end; justify-content: center; pointer-events: none; }
  .kap.dialog { align-items: center; }
  .sayfa {
    contain: layout style;
    overflow: hidden;
    pointer-events: auto; display: flex; flex-direction: column; outline: none; width: 100%;
    background: var(--yuzey-1); box-shadow: var(--kat-2); color: var(--yazi);
    /* The steady height asked for (--en-az) gives way on a low screen: put on the content it pushed the buttons under it off the screen.
       İstenen sabit yükseklik (--en-az) alçak ekranda geri çekilir: içeriğe verilince altındaki düğmeleri ekranın dışına itiyordu. */
    --en-cok: min(88%, calc(var(--gorunen-yukseklik, 100vh) - 24px));
    max-height: var(--en-cok); min-height: min(var(--en-cok), var(--en-az, 0px));
    border-radius: var(--kose-4) var(--kose-4) 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .sayfa.tam { --en-cok: var(--gorunen-yukseklik, 100vh); min-height: var(--en-cok); border-radius: 0; padding-top: env(safe-area-inset-top); }
  .dialog .sayfa { width: min(480px, calc(100% - 32px)); --en-cok: min(92%, 860px); border-radius: var(--kose-3); padding-bottom: 0; }
  /* Anchored popover card on desktop: fixed beside its trigger button, follows panel translucency. · Masaüstünde açılır kart: tetikleyici düğmenin yanında sabitlenir, panel saydamlığını izler. */
  .sayfa.acilir-kart {
    position: fixed;
    width: min(420px, calc(100vw - 16px));
    background: var(--kart-zemin);
    -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none);
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent);
    border-radius: var(--kose-3);
    padding-bottom: 0;
    transition: none;
  }
  /* Landscape phone: a sheet this wide would be too long a line, so it is capped and centred. · Yatay telefon: bu kadar geniş sayfa çok uzun satır olurdu; sınırlanır ve ortalanır. */
  :global([data-sekil="yatay"]) .sayfa { width: min(35rem, 100% - env(safe-area-inset-left) - env(safe-area-inset-right) - 24px); --en-cok: calc(var(--gorunen-yukseklik, 100vh) - 12px - env(safe-area-inset-top)); }
  :global([data-sekil="yatay"]) .sayfa.enli { width: min(50rem, 100% - env(safe-area-inset-left) - env(safe-area-inset-right) - 24px); }
  :global([data-sekil="yatay"]) header { min-height: 48px; }
  .tutamak-alani { flex: none; touch-action: none; }
  .tutamak { display: block; width: 32px; height: 4px; border-radius: 2px; background: var(--kenar); margin: 8px auto 0; }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 8px 4px 20px; min-height: 56px; }
  .baslik-sag { display: flex; align-items: center; gap: 4px; flex: none; }
  .geri { flex: none; margin: 0 -4px 0 -12px; }
  h2 { flex: 1; min-width: 0; font-size: 1.25rem; line-height: 1.3; font-weight: 600; }
  .icerik { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 20px 16px; display: grid; grid-auto-rows: max-content; gap: 16px; align-content: start; }
  footer { flex: none; display: grid; gap: 8px; padding: 8px 20px 16px; border-top: 1px solid var(--kenar-ince); }
</style>
