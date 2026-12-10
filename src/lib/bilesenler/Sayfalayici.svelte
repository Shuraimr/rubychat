<!--
  Horizontal pager on native scroll-snap: the page follows the finger 1:1, flicks, and never drops frames because the browser scrolls it.
  Pagers can be nested: at the inner pager's last page the swipe continues in the outer one. Pages are drawn when first needed (current ± 1).
  Yerel scroll-snap üzerinde yatay sayfalayıcı: sayfa parmağı birebir izler, savrulur ve tarayıcı kaydırdığı için kare kaçırmaz.
  Sayfalayıcılar iç içe olabilir: içtekinin son sayfasında kaydırma dıştakinde sürer. Sayfalar ilk gerektiğinde çizilir (şimdiki ± 1).
-->
<script lang="ts">
  import { onDestroy, untrack, type Snippet } from "svelte";
  import { hareketVar } from "../hareket";

  let { sayfalar, secili, sec, ilerle, kaydirmaDegis, kilitli = false, sinirli = false, sayfa }: {
    sayfalar: string[];
    secili: string;
    sec: (id: string) => void;
    /** fractional page position, on every scroll frame · kesirli sayfa konumu, her kaydırma karesinde */
    ilerle?: (f: number) => void;
    /** Reports true while a user-driven horizontal swipe is in progress and false once settled · Kullanıcı yatay kaydırırken true, oturunca false bildirir */
    kaydirmaDegis?: (aktif: boolean) => void;
    kilitli?: boolean;
    /** Contain horizontal overscroll inside this pager so edges do not chain out · Yatay taşmayı bu sayfalayıcıda tut, kenarlarda dışarı sızmasın */
    sinirli?: boolean;
    sayfa: Snippet<[string]>;
  } = $props();

  let el: HTMLDivElement | undefined = $state();
  let yakin = $state(0);
  let cizilen = $state<Record<string, true>>({});
  let ilk = true;
  let parmakta = false;
  let baslangicSol = 0;
  let surukleniyor = false;
  let programli = false;
  let yedekZ: ReturnType<typeof setTimeout> | undefined;
  let bitisZ: ReturnType<typeof setTimeout> | undefined;
  let programliZ: ReturnType<typeof setTimeout> | undefined;

  function kaydirmaAyarla(aktif: boolean) {
    if (surukleniyor === aktif) return;
    surukleniyor = aktif;
    kaydirmaDegis?.(aktif);
  }

  $effect(() => {
    for (let i = yakin - 1; i <= yakin + 1; i++) {
      const id = sayfalar[i];
      if (id && !untrack(() => cizilen[id])) cizilen[id] = true;
    }
  });

  // The remaining pages are built quietly, so the first swipe to them is only movement. · Kalan sayfalar sessizce kurulur; oraya ilk kaydırma yalnızca harekettir.
  $effect(() => {
    const l = sayfalar;
    const z = setTimeout(() => {
      for (const id of l.slice(0, 4)) if (!untrack(() => cizilen[id])) cizilen[id] = true;
    }, 1200);
    return () => clearTimeout(z);
  });

  // Locking the pager or dropping to a single page immediately dismisses any active swipe indicator.
  // Sayfalayıcı kilitlenince ya da tek sayfaya inince etkin kaydırma göstergesi hemen kapanır.
  $effect(() => {
    if (kilitli || sayfalar.length <= 1) {
      clearTimeout(bitisZ);
      kaydirmaAyarla(false);
    }
  });

  function git(yumusak: boolean) {
    const i = sayfalar.indexOf(secili);
    if (!el || i < 0 || !el.clientWidth) return;
    const hedef = i * el.clientWidth;
    if (Math.abs(el.scrollLeft - hedef) < 2) {
      ilerle?.(i);
      return;
    }
    programli = true;
    clearTimeout(programliZ);
    const akici = yumusak && hareketVar();
    el.scrollTo({ left: hedef, behavior: akici ? "smooth" : "instant" });
    // Safety clear when instant scrolling or interrupted smooth scrolling skips scrollend · Anlık ya da kesilen yumuşak kaydırma scrollend üretmezse güvenlik temizliği
    programliZ = setTimeout(() => (programli = false), akici ? 500 : 60);
  }
  // A tab was chosen from outside, or the page list changed. · Sekme dışarıdan seçildi ya da sayfa listesi değişti.
  let oncekiSecili = "";
  $effect(() => {
    void sayfalar.length;
    const yumusak = !ilk && oncekiSecili !== secili;
    oncekiSecili = secili;
    ilk = false;
    untrack(() => git(yumusak));
  });
  // Rotation / font size: stay on the same page. · Döndürme / yazı boyutu: aynı sayfada kal.
  $effect(() => {
    if (!el) return;
    const g = new ResizeObserver(() => git(false));
    g.observe(el);
    return () => {
      g.disconnect();
      clearTimeout(yedekZ);
    };
  });

  onDestroy(() => {
    clearTimeout(yedekZ);
    clearTimeout(bitisZ);
    clearTimeout(programliZ);
    kaydirmaAyarla(false);
  });

  function dokunBasla() {
    if (kilitli || !el) return;
    parmakta = true;
    programli = false;
    clearTimeout(programliZ);
    clearTimeout(bitisZ);
    baslangicSol = el.scrollLeft;
  }

  function dokunBitti() {
    if (!parmakta) return;
    parmakta = false;
    kaydi();
    // If released already snapped to a page (no further scroll events), trigger settle cleanly.
    // Parmak zaten oturmuş bir sayfada bırakıldıysa (ek scroll gelmeyecekse) bitişi temizce tetikle.
    if (surukleniyor && el && el.clientWidth) {
      const f = el.scrollLeft / el.clientWidth;
      if (Math.abs(f - Math.round(f)) < 0.01) {
        clearTimeout(yedekZ);
        yedekZ = setTimeout(durdu, 40);
      }
    }
  }

  // ---- Folder mode (`sinirli`): the finger is tracked in JS ----
  // A horizontal pager whose pages are vertical lists relied on the WebView handing a sideways drag that started on the list over to
  // the outer horizontal scroller. On Android that hand-over was unreliable (the swipe did nothing), so in folder mode a clearly
  // sideways drag is taken over here: native scrolling is stopped, the strip follows the finger 1:1, and on release it settles on the
  // next / previous page (distance or flick speed). Vertical drags are left alone, so the list still scrolls natively.
  // ---- Klasör kipi (`sinirli`): parmak JS ile izlenir ----
  // Sayfaları dikey liste olan yatay sayfalayıcı, listede başlayan yana sürüklemenin WebView tarafından dıştaki yatay kaydırıcıya
  // devredilmesine güveniyordu. Android'de bu devir güvenilmezdi (kaydırma hiçbir şey yapmıyordu); bu yüzden klasör kipinde açıkça
  // yana olan sürüklemeyi burada üstleniyoruz: yerel kaydırma durur, şerit parmağı birebir izler, bırakınca (mesafe ya da savurma
  // hızına göre) sonraki / önceki sayfaya oturur. Dikey sürüklemelere dokunulmaz; liste yine yerel olarak kayar.
  $effect(() => {
    const kap = el;
    if (!kap || !sinirli) return;
    let x0 = 0;
    let y0 = 0;
    let sol0 = 0;
    let yon: "x" | "y" | null = null;
    let sonX = 0;
    let sonT = 0;
    let hiz = 0;
    const basla = (e: TouchEvent) => {
      if (kilitli || e.touches.length !== 1) {
        yon = "y";
        return;
      }
      const t = e.touches[0];
      x0 = sonX = t.clientX;
      y0 = t.clientY;
      sonT = e.timeStamp;
      hiz = 0;
      sol0 = kap.scrollLeft;
      yon = null;
    };
    const oyna = (e: TouchEvent) => {
      if (yon === "y" || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (yon === null) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        yon = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
        if (yon === "y") return;
        kap.style.scrollSnapType = "none";
      }
      if (e.cancelable) e.preventDefault();
      const dt = e.timeStamp - sonT;
      if (dt > 0) hiz = 0.7 * ((t.clientX - sonX) / dt) + 0.3 * hiz;
      sonX = t.clientX;
      sonT = e.timeStamp;
      const enCok = (sayfalar.length - 1) * kap.clientWidth;
      kap.scrollLeft = Math.max(0, Math.min(enCok, sol0 - dx));
    };
    const bitir = () => {
      if (yon !== "x") {
        yon = null;
        return;
      }
      yon = null;
      const w = kap.clientWidth;
      const taban = Math.round(sol0 / w);
      const gidilen = sol0 - kap.scrollLeft;
      let hedef = taban;
      // A quarter of the width, or a flick (px/ms), moves one page; never more than one per swipe.
      // Genişliğin dörtte biri ya da bir savurma (px/ms) bir sayfa götürür; bir kaydırmada asla birden fazla değil.
      if (Math.abs(gidilen) > w * 0.25 || Math.abs(hiz) > 0.35) hedef = taban + (gidilen > 0 || (Math.abs(gidilen) <= w * 0.25 && hiz > 0) ? -1 : 1);
      hedef = Math.max(0, Math.min(sayfalar.length - 1, hedef));
      kap.scrollTo({ left: hedef * w, behavior: hareketVar() ? "smooth" : "instant" });
      // Snap comes back once the strip has settled (it would fight the smooth scroll). · Şerit oturunca yapışma geri gelir (yumuşak kaydırmayla çatışırdı).
      const geri = () => {
        kap.style.scrollSnapType = "";
        kap.removeEventListener("scrollend", geri);
      };
      kap.addEventListener("scrollend", geri);
      setTimeout(geri, 600);
    };
    kap.addEventListener("touchstart", basla, { passive: true });
    kap.addEventListener("touchmove", oyna, { passive: false });
    kap.addEventListener("touchend", bitir, { passive: true });
    kap.addEventListener("touchcancel", bitir, { passive: true });
    return () => {
      kap.removeEventListener("touchstart", basla);
      kap.removeEventListener("touchmove", oyna);
      kap.removeEventListener("touchend", bitir);
      kap.removeEventListener("touchcancel", bitir);
      kap.style.scrollSnapType = "";
    };
  });

  function kaydi() {
    if (!el || !el.clientWidth) return;
    const f = el.scrollLeft / el.clientWidth;
    yakin = Math.max(0, Math.min(sayfalar.length - 1, Math.round(f)));
    ilerle?.(f);
    // Activate swipe indicator only for real user-driven horizontal swipes (not tab clicks or vertical list scrolls).
    // Kaydırma göstergesini yalnızca kullanıcı kaynaklı yatay kaydırmalarda aç (sekme tıklaması veya dikey liste kaydırmasında değil).
    const hareketEtti = parmakta ? Math.abs(el.scrollLeft - baslangicSol) > 4 : Math.abs(f - Math.round(f)) > 0.015;
    if (!programli && !kilitli && sayfalar.length > 1 && hareketEtti) {
      clearTimeout(bitisZ);
      kaydirmaAyarla(true);
    }
    // Fallback for WebViews without `scrollend`, or after finger lift · `scrollend`i olmayan WebView'lar veya parmak kalktıktan sonrası için yedek
    clearTimeout(yedekZ);
    if (!("onscrollend" in window) || !parmakta) {
      yedekZ = setTimeout(durdu, 140);
    }
  }
  function durdu(e?: Event) {
    // scrollend of a nested pager / list bubbles up: only ours counts. · İçteki sayfalayıcının / listenin scrollend'i yukarı çıkar: yalnızca bizimki sayılır.
    if (!el || parmakta || (e && e.target !== el)) return;
    clearTimeout(yedekZ);
    programli = false;
    clearTimeout(programliZ);
    const f = el.scrollLeft / el.clientWidth;
    const hedef = Math.round(f);
    const id = sayfalar[hedef];
    if (Math.abs(f - hedef) < 0.02) {
      ilerle?.(hedef);
      if (id && id !== secili) sec(id);
      if (surukleniyor) {
        // Brief beat after settling so the active pill visibly lands on the new dot before morphing back to chips.
        // Yerine oturduktan sonra kısa bekleme: etkin hap çiplere dönmeden önce yeni noktaya yerleştiği görünsün.
        clearTimeout(bitisZ);
        bitisZ = setTimeout(() => kaydirmaAyarla(false), 180);
      }
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions (only tracks the finger) -->
<div class="sayfalayici" class:kilitli class:sinirli bind:this={el} onscroll={kaydi} onscrollend={durdu} ontouchstart={dokunBasla} ontouchend={dokunBitti} ontouchcancel={dokunBitti}>
  {#each sayfalar as id (id)}
    <div class="yaprak" inert={id !== secili && sayfalar[yakin] !== id}>
      {#if cizilen[id] || id === secili}{@render sayfa(id)}{/if}
    </div>
  {/each}
</div>

<style>
  .sayfalayici { flex: 1; min-height: 0; min-width: 0; display: flex; overflow-x: auto; overflow-y: hidden; scroll-snap-type: x mandatory; scrollbar-width: none; overscroll-behavior-y: contain; }
  .sayfalayici.sinirli { overscroll-behavior-x: contain; }
  .sayfalayici::-webkit-scrollbar { display: none; }
  .sayfalayici.kilitli { overflow-x: hidden; }
  .yaprak { flex: 0 0 100%; width: 100%; min-width: 0; min-height: 0; display: flex; flex-direction: column; scroll-snap-align: start; scroll-snap-stop: always; }
  /* Pages beside the visible one must not spin their loaders (frames spent there show here). Only the looping classes are named: a
     universal `*` here made every inert toggle at a swipe's start and end restyle the whole page (hundreds of rows), a visible hitch.
     Yandaki sayfalar yükleme simgelerini döndürmemeli (orada harcanan kare burada görünür). Yalnızca döngülü sınıflar yazılı: buradaki
     evrensel `*`, kaydırmanın başında ve sonunda her inert değişiminde bütün sayfayı (yüzlerce satır) yeniden stillendiriyor, takılma yapıyordu. */
  .yaprak[inert] :global(.yuklenme) { animation-play-state: paused; }
</style>
