<!--
  Context menu (design section 8): opens at the touch point, the rest dims. Only actions that really work are listed (the parent decides). It is a LAYER:
  back / Escape / outside tap close it.
  Kept small (user, 2026-12-31: the message menu was far too big): the few actions marked `once` stand first, the others wait behind "Daha fazla". The finger
  that opened it by holding can slide on without lifting: the row or reaction under it is marked, letting go picks it, letting go outside closes.
  Bağlam menüsü (tasarım bölüm 8): dokunulan noktada açılır, gerisi kararır. Yalnızca gerçekten çalışan eylemler listelenir (üst bileşen karar verir). Bir
  KATMANDIR: geri / Escape / dışa dokunma kapatır.
  Küçük tutulur (kullanıcı, 2026-12-31: mesaj menüsü çok büyüktü): `once` işaretli birkaç eylem önde durur, ötekiler "Daha fazla"nın ardında bekler. Menüyü
  basılı tutarak açan parmak kaldırmadan kayabilir: altındaki satır ya da tepki işaretlenir, bırakmak onu seçer, dışarıda bırakmak kapatır.
-->
<script lang="ts" module>
  import type { IkonAdi } from "./Ikon.svelte";
  export interface MenuEylemi {
    ikon: IkonAdi;
    etiket: string;
    calistir: () => void;
    tehlike?: boolean;
    /** Used often: shown at once, the unmarked ones wait behind "Daha fazla" · Sık kullanılan: hemen görünür, işaretsizler "Daha fazla"nın ardında bekler */
    once?: boolean;
  }
</script>

<script lang="ts">
  import { onDestroy, onMount, tick, type Snippet } from "svelte";
  import { parmagiDevral, titret } from "../dokunma";
  import { gezinme } from "../durum/gezinme.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { t } from "../i18n";
  import { menuSiniri } from "../pay";
  import Ikon from "./Ikon.svelte";
  import UstKat from "./UstKat.svelte";

  let {
    x,
    y,
    eylemler,
    onkapat,
    ust,
    baslik,
    tavan = 0,
  }: {
    x: number;
    y: number;
    eylemler: MenuEylemi[];
    onkapat: () => void;
    /** Optional row above the actions (the quick reaction bar); it gets a `kapat` function · Eylemlerin üstünde isteğe bağlı satır (hızlı tepki çubuğu); bir `kapat` işlevi alır */
    ust?: Snippet<[() => void]>;
    /** Optional custom header inside the menu card (e.g. avatar + name + address) · Menü kartı içinde isteğe bağlı özel başlık (ör. avatar + ad + adres) */
    baslik?: Snippet;
    /** Highest line the menu may reach: the bottom of the bar above · Menünün çıkabileceği en üst çizgi: üstteki çubuğun altı */
    tavan?: number;
  } = $props();

  let menuEl: HTMLDivElement | undefined = $state();
  let oncekiOdak: HTMLElement | null = null;
  let katmanId = 0;
  onMount(() => {
    oncekiOdak = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    katmanId = gezinme.katmanAc(() => onkapat());
    // Move focus into the menu without scrolling so frame 0 never triggers a scroll/layout pass. · Odağı kaydırmadan menüye al; 0. karede düzen/kaydırma hesabı zorlanmasın.
    menuEl?.focus({ preventScroll: true });
    durak = { x, y };
    parmagiDevral({ oyna: parmakOyna, birak: parmakBirak });
  });
  onDestroy(() => {
    clearTimeout(bekleme);
    gezinme.katmanBirak(katmanId);
    if (oncekiOdak?.isConnected) oncekiOdak.focus({ preventScroll: true });
  });

  /** Keyboard navigation across menu items (ArrowDown / ArrowUp / Home / End) · Menü öğeleri arasında klavye gezintisi (Aşağı/Yukarı/Home/End) */
  function klavye(e: KeyboardEvent) {
    if (!menuEl) return;
    const ogeler = Array.from(menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)'));
    if (ogeler.length === 0) return;
    const suan = ogeler.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      ogeler[(suan + 1) % ogeler.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      ogeler[(suan - 1 + ogeler.length) % ogeler.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      ogeler[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      ogeler[ogeler.length - 1]?.focus();
    }
  }

  let hepsi = $state(false);
  const sik = $derived(eylemler.filter((e) => e.once));
  const kalan = $derived(eylemler.filter((e) => !e.once));
  // One more row is no longer than the "Daha fazla" that would hide it · Tek bir satır, onu saklayacak "Daha fazla"dan uzun değildir
  const bolunur = $derived(sik.length > 0 && kalan.length > 1);
  const satirlar = $derived(!bolunur ? eylemler : hepsi ? kalan : sik);
  /** The others take the place of the first few, so the menu stays small · Ötekiler ilk birkaçının yerine gelir; menü küçük kalır */
  async function hepsiniAc() {
    const klavyeden = document.activeElement?.matches(":focus-visible") ?? false;
    hepsi = true;
    await tick();
    if (!menuEl) return;
    yerlestir(menuEl);
    (klavyeden ? menuEl.querySelector<HTMLElement>('[role="menuitem"]') : menuEl)?.focus({ preventScroll: true });
  }

  // ---- The finger that opened the menu slides on · Menüyü açan parmak kaymayı sürdürür ----
  let isaretli: HTMLElement | null = null;
  let oynadi = false;
  /** Where the finger stood when the menu came or its rows changed: until it moves on from there nothing is marked · Menü geldiğinde ya da satırları değiştiğinde parmağın yeri: oradan kımıldamadan bir şey işaretlenmez */
  let durak: { x: number; y: number } | null = null;
  let son = { x: 0, y: 0 };
  let bekleme: ReturnType<typeof setTimeout> | undefined;
  function isaretle(el: HTMLElement | null) {
    if (el === isaretli) return;
    clearTimeout(bekleme);
    isaretli?.removeAttribute("data-parmakta");
    isaretli = el;
    if (!el) return;
    el.setAttribute("data-parmakta", "");
    titret("tik");
    // Resting on "Daha fazla" opens it, the finger stays down · "Daha fazla"da beklemek onu açar, parmak kalkmaz
    if (el.hasAttribute("data-daha")) {
      bekleme = setTimeout(() => {
        isaretle(null);
        durak = son;
        void hepsiniAc();
      }, 350);
    }
  }
  function parmakOyna(px: number, py: number) {
    son = { x: px, y: py };
    if (durak && Math.hypot(px - durak.x, py - durak.y) < 12) return;
    durak = null;
    oynadi = true;
    // A thumb sliding up or down drifts sideways: beside a surface its nearest edge still counts. · Yukarı aşağı kayan başparmak yana kaçar: yüzeyin yanında en yakın kenarı yine sayılır.
    const yuzey = [...(menuEl?.children ?? [])].map((c) => c.getBoundingClientRect()).find((r) => py >= r.top && py <= r.bottom && px > r.left - 72 && px < r.right + 72);
    const hx = yuzey ? Math.max(yuzey.left + 14, Math.min(yuzey.right - 14, px)) : px;
    const el = yuzey ? document.elementFromPoint(hx, py)?.closest<HTMLElement>("button") : null;
    isaretle(el && menuEl?.contains(el) ? el : null);
  }
  function parmakBirak(alindi: boolean) {
    const el = isaretli;
    isaretle(null);
    if (alindi || !oynadi) return;
    if (el) {
      titret("dokunus");
      el.click();
      return;
    }
    const k = menuEl?.getBoundingClientRect();
    if (k && (son.y < k.top - 8 || son.y > k.bottom + 8)) gezinme.katmanKapat(katmanId);
  }
  // The menu goes first: an action that opens a new layer must open it on top of the stack, not under the closing menu.
  // Önce menü kapanır: yeni katman açan eylem onu kapanan menünün altına değil, yığının üstüne açmalı.
  function yap(e: MenuEylemi) {
    gezinme.katmanKapat(katmanId);
    e.calistir();
  }

  /** Where it was opened. Kept here: while the menu fades out its owner has already forgotten the place, and a window resized just then asked for it.
   *  Açıldığı yer. Burada tutulur: menü solarken sahibi yeri çoktan unutmuştur; tam o anda boyutu değişen pencere onu soruyordu. */
  let yer = { x: 0, y: 0 };
  /** Beside the touch, never over the bar above (`tavan`) or past an edge. Too little room: the menu first takes a smaller shape (tighter
   *  rows, then two columns); only when that is not enough either may it cover the bar, and only then does it scroll. Which shape it takes
   *  depends on the window, not on the message, so it does not change from one message to the next.
   *  Dokunulan yerin yanında; üstteki çubuğu (`tavan`) örtmez, kenardan taşmaz. Yer azsa menü önce küçülür (sık satırlar, sonra iki sütun);
   *  ancak o da yetmezse çubuğun üstüne çıkar, en son çare kayar. Biçimi mesaja değil pencereye bağlıdır; mesajdan mesaja değişmez. */
  function yerlestir(el: HTMLElement) {
    const { x, y } = yer;
    const sinir = menuSiniri();
    const boylar = window.innerWidth >= 560 ? ["", "sik", "iki"] : ["", "sik"];
    let bas = 0;
    let mh = 0;
    ara: for (bas of [Math.max(tavan, sinir.ust), sinir.ust]) {
      for (const boy of boylar) {
        el.dataset.boy = boy;
        mh = el.offsetHeight;
        if (mh <= sinir.alt - bas) break ara;
      }
    }
    const mw = el.offsetWidth;
    const sol = Math.max(sinir.sol, Math.min(x - 24, sinir.sag - mw));
    const alttan = y + 12;
    const ustten = y - 12 - mh;
    const ustKonum = alttan + mh <= sinir.alt ? Math.max(bas, alttan) : ustten >= bas ? ustten : Math.max(bas, sinir.alt - mh);
    el.style.left = `${sol}px`;
    el.style.top = `${ustKonum}px`;
    el.style.transformOrigin = `${x - sol}px ${y - ustKonum}px`;
  }
  // Measured once right before `menuGir` starts: it is in place on frame 0. · `menuGir` başlamadan hemen önce tek kez ölçülür: 0. karede yerindedir.
  function konumlaVeGir(node: Element) {
    yer = { x, y };
    yerlestir(node as HTMLElement);
    return menuGir(node);
  }
  /** The window changed: an open menu moves only when it no longer fits · Pencere değişti: açık menü ancak artık sığmıyorsa yer değiştirir */
  function sigdir() {
    const k = menuEl?.getBoundingClientRect();
    const sinir = menuSiniri();
    if (k && (k.right > sinir.sag + 1 || k.bottom > sinir.alt + 1)) yerlestir(menuEl!);
  }
</script>

<svelte:window onresize={sigdir} />
<UstKat>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="perde" onclick={() => gezinme.katmanKapat(katmanId)} oncontextmenu={(e) => e.preventDefault()} in:perdeGir|global out:perdeCik|global></div>
  <div class="menu" class:genis={!!ust && !hepsi} class:kisa={bolunur} role="menu" tabindex="-1" bind:this={menuEl} onkeydown={klavye} in:konumlaVeGir|global out:menuCik|global onintrostart={(e) => (katmanId = gezinme.katmanTazele(katmanId, () => onkapat(), e))}>
    {#if ust && !hepsi}<div class="ust kart">{@render ust(() => gezinme.katmanKapat(katmanId))}</div>{/if}
    <div class="govde kart">
      {#if baslik}<div class="baslik">{@render baslik()}</div>{/if}
      {#each satirlar as e (e.etiket)}
        <button class="satir" role="menuitem" data-dalga class:tehlike={e.tehlike} onclick={() => yap(e)}>
          <Ikon ad={e.ikon} boyut={20} /><span class="et">{e.etiket}</span>
        </button>
      {/each}
      {#if bolunur && !hepsi}
        <button class="satir daha" role="menuitem" data-dalga data-daha onclick={hepsiniAc}>
          <Ikon ad="ucNokta" boyut={20} /><span class="et">{t("yerel.dahaFazla")}</span><Ikon ad="sagOk" boyut={16} />
        </button>
      {/if}
    </div>
  </div>
</UstKat>

<style>
  /* Keep below AltSayfa (30/31) so a sheet opened from the menu always rises cleanly above the closing menu. */
  /* AltSayfa'nın (30/31) altında kalır; menüden açılan sayfa kapanan menünün üstünde temizce açılır. */
  .perde { position: fixed; inset: 0; z-index: 28; contain: layout style; background: var(--perde-renk); }
  /* Two surfaces: the reactions float above the actions (Material). Only the actions scroll: a scrolling frame around both would cut
     their shadows off.
     İki yüzey: tepkiler eylemlerin üstünde yüzer (Material). Yalnızca eylemler kayar: ikisini saran bir kaydırma çerçevesi gölgelerini keserdi. */
  .menu {
    position: fixed; z-index: 29; contain: layout style; display: flex; flex-direction: column; gap: 8px;
    width: max-content; min-width: min(14.5rem, calc(100vw - 2rem)); max-width: min(20rem, calc(100vw - 2rem)); max-height: calc(var(--gorunen-yukseklik, 100vh) - 16px - var(--pay-ust) - max(0px, var(--pay-alt) - var(--klavye-simdi, 0px)));
    outline: none;
  }
  .govde::-webkit-scrollbar { display: none; }
  .menu.genis { width: min(20rem, calc(100vw - 2rem)); }
  /* The seven reactions need the width, the actions do not · Genişlik yedi tepkiye gerekir, eylemlere değil */
  .menu.genis .govde { width: min(16.5rem, 100%); }
  /* A few short words: no wider than they need · Birkaç kısa söz: gerektiğinden geniş değil */
  .menu.kisa { min-width: 0; }
  .menu.kisa .govde, .menu.kisa.genis .govde { width: max-content; min-width: 11.5rem; max-width: 100%; }
  .kart { background: var(--menu-zemin); -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none); border-radius: var(--kose-3); box-shadow: var(--kat-2); }
  .ust { flex: none; padding: 0 .375rem; }
  .govde { min-height: 0; overflow-y: auto; scrollbar-width: none; padding: 4px; display: grid; grid-template-columns: minmax(0, 1fr); }
  .baslik { padding: 6px 10px 10px; border-bottom: 1px solid var(--kenar-ince); margin-bottom: 4px; min-width: 0; }
  .satir { position: relative; overflow: hidden; width: 100%; min-height: 2.75rem; display: flex; align-items: center; gap: .75rem; padding: .25rem .625rem; border-radius: var(--kose-2); text-align: left; font-size: .9375rem; line-height: 1.3; color: var(--yazi); }
  .satir :global(svg) { color: var(--yazi-2); flex: none; }
  .et { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .daha { color: var(--yazi-2); }
  .daha .et { flex: 1; }
  @media (pointer: fine) { .satir { min-height: 2.375rem; } }
  /* Under the finger that is still down · Hâlâ basılı olan parmağın altında */
  .menu :global(button[data-parmakta]) { background: var(--ton); color: var(--ton-ustu); }
  .menu :global(button[data-parmakta] svg) { color: inherit; }
  .menu :global(.emoji[data-parmakta]) { transform: scale(1.2); }
  .tehlike, .tehlike :global(svg) { color: var(--hata); }
  /* Smaller shapes, chosen in `yerlestir` · Küçük biçimler; `yerlestir` seçer */
  .menu:global(:is([data-boy="sik"], [data-boy="iki"])) { gap: 6px; }
  .menu:global([data-boy="iki"]) { width: min(32rem, calc(100vw - 2rem - var(--pay-sol) - var(--pay-sag))); max-width: none; }
  .menu:global([data-boy="iki"]) .govde { width: auto; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  :global([data-boy="iki"]) .govde > :not(.satir) { grid-column: 1 / -1; }
  :global([data-boy="iki"]) .ust { align-self: flex-start; width: min(22rem, 100%); }
</style>
