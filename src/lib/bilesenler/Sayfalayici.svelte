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
  let yapisZ: ReturnType<typeof setTimeout> | undefined;
  /** Where the strip is going by itself, null when it is not · Şeridin kendi gittiği yer; gitmiyorsa null */
  let gidilenSol: number | null = null;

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

  // Snapping pauses while the strip scrolls by itself. WebKit (Linux) snaps again on every layout on the way, so pressing Profil from
  // Sohbetler turned back halfway and stayed on Alanlar.
  // Şerit kendi kayarken yapışma durur. WebKit (Linux) yoldaki her yerleşimde yeniden yapıştırıyordu: Sohbetler'den Profil'e basınca
  // yarı yoldan dönüp Alanlar'da kalıyordu.
  function yapisGeri() {
    clearTimeout(yapisZ);
    gidilenSol = null;
    if (el) el.style.scrollSnapType = "";
  }
  function yumusakKay(kap: HTMLDivElement, left: number) {
    kap.style.scrollSnapType = "none";
    gidilenSol = left;
    kap.scrollTo({ left, behavior: "smooth" });
    // Where `scrollend` never comes or the device stalls: go straight there, or snapping would pull it to the page it is passing.
    // `scrollend` hiç gelmezse ya da cihaz takılırsa: doğrudan oraya git, yoksa yapışma o an geçtiği sayfaya çekerdi.
    clearTimeout(yapisZ);
    yapisZ = setTimeout(() => {
      if (Math.abs(kap.scrollLeft - left) > 1) kap.scrollTo({ left, behavior: "instant" });
      yapisGeri();
    }, 700);
  }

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
    if (akici) yumusakKay(el, hedef);
    else el.scrollTo({ left: hedef, behavior: "instant" });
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
    clearTimeout(yapisZ);
    kaydirmaAyarla(false);
  });

  function dokunBasla() {
    if (kilitli || !el) return;
    yapisGeri();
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
  // Nested pagers share one drag: the inner one hears it first and takes it with preventDefault; past its first / last page it leaves the
  // drag alone, so the outer one carries on (last folder → Alanlar). It used to stop there, as if the page were locked.
  // İç içe sayfalayıcılar tek sürüklemeyi paylaşır: önce içteki duyar ve preventDefault ile üstlenir; ilk / son sayfasının ötesinde
  // karışmaz, dıştaki sürdürür (son klasör → Alanlar). Eskiden sayfa kilitliymiş gibi orada dururdu.
  /** Can this pager, or a strip inside it, not take a drag in this direction? · Bu sayfalayıcı bu yöne sürüklemeyi üstlenemez mi, ya da içindeki bir şerit mi üstlenir? */
  function baskasinin(kap: HTMLElement, e: Event, sol0: number, dx: number): boolean {
    if (e.defaultPrevented) return true;
    if (dx > 0 ? sol0 < 1 : sol0 > (sayfalar.length - 1) * kap.clientWidth - 1) return true;
    for (let n = e.target as HTMLElement | null; n && n !== kap; n = n.parentElement) {
      if (n instanceof HTMLInputElement && n.type === "range") return true;
      const bos = n.scrollWidth - n.clientWidth;
      if (bos < 2 || n.classList.contains("sayfalayici")) continue;
      if (/auto|scroll/.test(getComputedStyle(n).overflowX) && (dx > 0 ? n.scrollLeft > 0 : n.scrollLeft < bos - 1)) return true;
    }
    return false;
  }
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
        if (yon === "x" && baskasinin(kap, e, sol0, dx)) yon = "y";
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
      otur(kap, sol0, kap.scrollLeft, hiz);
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

  // ---- Mouse drag (desktop) · Fareyle sürükleme (masaüstü) ----
  // A mouse cannot "swipe", and a wheel only scrolls vertically, so on desktop the folder pages could not be changed by hand. A clearly
  // sideways drag with the left button now moves the strip exactly like a finger: 1:1, then it settles on one page (a quarter of the
  // width or a flick). Vertical drags and text selection are untouched; a drag never ends in a click on the row under the pointer.
  // Fare "kaydıramaz", tekerlek de yalnızca dikey kaydırır; bu yüzden masaüstünde klasör sayfaları elle değiştirilemiyordu. Sol tuşla
  // açıkça yana sürükleme artık şeridi parmak gibi taşır: birebir, sonra bir sayfaya oturur (genişliğin dörtte biri ya da savurma).
  // Dikey sürükleme ve metin seçimi etkilenmez; sürükleme hiçbir zaman imlecin altındaki satıra tıklamayla bitmez.
  let fareSurukluyor = $state(false);
  $effect(() => {
    const kap = el;
    if (!kap) return;
    let id = -1;
    let x0 = 0;
    let y0 = 0;
    let sol0 = 0;
    let yon: "x" | "y" | null = null;
    let sonX = 0;
    let sonT = 0;
    let hiz = 0;
    const tikYut = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
    };
    const basla = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0 || kilitli || sayfalar.length <= 1) return;
      // Inputs, sliders and the like keep their own drag. · Giriş alanları, kaydırıcılar vb. kendi sürüklemesini korur.
      if ((e.target as Element | null)?.closest("input, textarea, select, [contenteditable], [data-surukleme-yok]")) return;
      id = e.pointerId;
      x0 = sonX = e.clientX;
      y0 = e.clientY;
      sonT = e.timeStamp;
      hiz = 0;
      sol0 = kap.scrollLeft;
      yon = null;
    };
    const oyna = (e: PointerEvent) => {
      if (e.pointerId !== id || yon === "y") return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (yon === null) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        yon = Math.abs(dx) > Math.abs(dy) * 1.2 ? "x" : "y";
        if (yon === "x" && baskasinin(kap, e, sol0, dx)) yon = "y";
        if (yon === "y") return;
        kap.setPointerCapture(id);
        yapisGeri();
        kap.style.scrollSnapType = "none";
        window.getSelection()?.removeAllRanges();
        fareSurukluyor = true;
        parmakta = true;
        baslangicSol = sol0;
        programli = false;
        clearTimeout(programliZ);
        clearTimeout(bitisZ);
      }
      e.preventDefault();
      const dt = e.timeStamp - sonT;
      if (dt > 0) hiz = 0.7 * ((e.clientX - sonX) / dt) + 0.3 * hiz;
      sonX = e.clientX;
      sonT = e.timeStamp;
      const enCok = (sayfalar.length - 1) * kap.clientWidth;
      kap.scrollLeft = Math.max(0, Math.min(enCok, sol0 - dx));
    };
    const bitir = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1;
      if (yon !== "x") {
        yon = null;
        return;
      }
      yon = null;
      fareSurukluyor = false;
      parmakta = false;
      // The click that follows this pointerup would open the row under the pointer: swallow exactly that one.
      // Bu pointerup'ın ardından gelen tıklama imlecin altındaki satırı açardı: yalnızca o birini yut.
      kap.addEventListener("click", tikYut, { capture: true, once: true });
      setTimeout(() => kap.removeEventListener("click", tikYut, { capture: true }), 0);
      otur(kap, sol0, kap.scrollLeft, hiz);
    };
    kap.addEventListener("pointerdown", basla);
    kap.addEventListener("pointermove", oyna);
    kap.addEventListener("pointerup", bitir);
    kap.addEventListener("pointercancel", bitir);
    return () => {
      kap.removeEventListener("pointerdown", basla);
      kap.removeEventListener("pointermove", oyna);
      kap.removeEventListener("pointerup", bitir);
      kap.removeEventListener("pointercancel", bitir);
    };
  });

  /** Settles on one page after a hand-driven drag (finger or mouse) · Elle sürüklemeden (parmak ya da fare) sonra bir sayfaya oturur */
  function otur(kap: HTMLDivElement, sol0: number, simdi: number, hiz: number) {
    const w = kap.clientWidth;
    const taban = Math.round(sol0 / w);
    const gidilen = sol0 - simdi;
    let hedef = taban;
    // A quarter of the width, or a flick (px/ms), moves one page; never more than one per swipe.
    // Genişliğin dörtte biri ya da bir savurma (px/ms) bir sayfa götürür; bir kaydırmada asla birden fazla değil.
    if (Math.abs(gidilen) > w * 0.25 || Math.abs(hiz) > 0.35) hedef = taban + (gidilen > 0 || (Math.abs(gidilen) <= w * 0.25 && hiz > 0) ? -1 : 1);
    sayfayaOtur(kap, Math.max(0, Math.min(sayfalar.length - 1, hedef)));
  }

  function sayfayaOtur(kap: HTMLDivElement, hedef: number) {
    const w = kap.clientWidth;
    if (hareketVar()) yumusakKay(kap, hedef * w);
    else {
      kap.scrollTo({ left: hedef * w, behavior: "instant" });
      yapisGeri();
    }
    // Without further scroll events (already on a page) settle now. · Başka kaydırma olayı gelmeyecekse (zaten sayfadaysa) hemen otur.
    if (Math.abs(kap.scrollLeft - hedef * w) < 1) {
      clearTimeout(yedekZ);
      yedekZ = setTimeout(durdu, 40);
    }
  }

  // ---- Held from outside: the dock under the pages is dragged and the pages go with it ----
  // ---- Dışarıdan tutma: sayfaların altındaki dock sürüklenir, sayfalar onunla gider ----
  export function tut(konum: number) {
    if (!el) return;
    if (!parmakta) {
      dokunBasla();
      parmakta = true;
      el.style.scrollSnapType = "none";
    }
    el.scrollLeft = konum * el.clientWidth;
  }
  export function birak(hedef: number) {
    if (!el) return;
    parmakta = false;
    sayfayaOtur(el, hedef);
  }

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
    // Still on its way: a page it only passes must not be chosen. · Hâlâ yolda: yalnızca geçtiği sayfa seçilmemeli.
    if (gidilenSol !== null && Math.abs(el.scrollLeft - gidilenSol) > 1) return;
    clearTimeout(yedekZ);
    programli = false;
    clearTimeout(programliZ);
    const f = el.scrollLeft / el.clientWidth;
    const hedef = Math.round(f);
    const id = sayfalar[hedef];
    if (Math.abs(f - hedef) < 0.02) {
      yapisGeri();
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
<div class="sayfalayici" class:kilitli class:sinirli class:fare-surukluyor={fareSurukluyor} bind:this={el} onscroll={kaydi} onscrollend={durdu} ontouchstart={dokunBasla} ontouchend={dokunBitti} ontouchcancel={dokunBitti}>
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
  .sayfalayici.fare-surukluyor { cursor: grabbing; user-select: none; }
  .yaprak { flex: 0 0 100%; width: 100%; min-width: 0; min-height: 0; display: flex; flex-direction: column; scroll-snap-align: start; scroll-snap-stop: always; }
  /* Pages beside the visible one must not spin their loaders (frames spent there show here). Only the looping classes are named: a
     universal `*` here made every inert toggle at a swipe's start and end restyle the whole page (hundreds of rows), a visible hitch.
     Yandaki sayfalar yükleme simgelerini döndürmemeli (orada harcanan kare burada görünür). Yalnızca döngülü sınıflar yazılı: buradaki
     evrensel `*`, kaydırmanın başında ve sonunda her inert değişiminde bütün sayfayı (yüzlerce satır) yeniden stillendiriyor, takılma yapıyordu. */
  .yaprak[inert] :global(.yuklenme) { animation-play-state: paused; }
</style>
