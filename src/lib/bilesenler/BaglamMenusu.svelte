<!--
  Context menu for a message (design section 8): opens at the touch point (scales 0.92 → 1 from there, 180ms), the message stays lit and
  the rest dims 50%. Only actions that really work are listed (the parent decides). It is a LAYER: back / Escape / outside tap close it.
  Bir mesajın bağlam menüsü (tasarım bölüm 8): dokunulan noktada açılır (oradan 0.92 → 1 ölçeklenir, 180ms), mesaj aydınlık kalır,
  gerisi %50 kararır. Yalnızca gerçekten çalışan eylemler listelenir (üst bileşen karar verir). Bir KATMANDIR: geri / Escape / dışa dokunma kapatır.
-->
<script lang="ts" module>
  import type { IkonAdi } from "./Ikon.svelte";
  export interface MenuEylemi {
    ikon: IkonAdi;
    etiket: string;
    calistir: () => void;
    tehlike?: boolean;
    /** Drawn as a tile above the list · Listenin üstünde karo olarak çizilir */
    karo?: boolean;
  }
</script>

<script lang="ts">
  import { onDestroy, onMount, type Snippet } from "svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import Ikon from "./Ikon.svelte";
  import UstKat from "./UstKat.svelte";

  let {
    x,
    y,
    eylemler,
    onkapat,
    ust,
    baslik,
    onizleme,
  }: {
    x: number;
    y: number;
    eylemler: MenuEylemi[];
    onkapat: () => void;
    /** Optional row above the actions (the quick reaction bar); it gets a `kapat` function · Eylemlerin üstünde isteğe bağlı satır (hızlı tepki çubuğu); bir `kapat` işlevi alır */
    ust?: Snippet<[() => void]>;
    /** Optional custom header inside the menu card (e.g. avatar + name + address) · Menü kartı içinde isteğe bağlı özel başlık (ör. avatar + ad + adres) */
    baslik?: Snippet;
    /** Which message this is about · Hangi mesajla ilgili olduğu */
    onizleme?: { ad: string; zaman: string; metin: string; renk?: string };
  } = $props();

  let menuEl: HTMLDivElement | undefined = $state();
  let oncekiOdak: HTMLElement | null = null;
  let katmanId = 0;
  onMount(() => {
    oncekiOdak = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    katmanId = gezinme.katmanAc(() => onkapat());
    // Move focus into the menu without scrolling so frame 0 never triggers a scroll/layout pass. · Odağı kaydırmadan menüye al; 0. karede düzen/kaydırma hesabı zorlanmasın.
    menuEl?.focus({ preventScroll: true });
  });
  onDestroy(() => {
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

  // Place the menu next to the touch, kept inside the screen; open upwards when there is no room below.
  // Measuring once right before starting `menuGir` positions it on frame 0 with no invisible frame or ResizeObserver jump.
  // Menüyü dokunmanın yanına koy, ekranın içinde tut; altta yer yoksa yukarı aç.
  // `menuGir` başlamadan hemen önce tek kez ölçmek onu 0. karede tam yerine oturtur; görünmez kare veya ResizeObserver zıplaması olmaz.
  const karolar = $derived(eylemler.filter((e) => e.karo));
  const satirlar = $derived(eylemler.filter((e) => !e.karo));
  // The menu goes first: an action that opens a new layer must open it on top of the stack, not under the closing menu.
  // Önce menü kapanır: yeni katman açan eylem onu kapanan menünün altına değil, yığının üstüne açmalı.
  function yap(e: MenuEylemi) {
    gezinme.katmanKapat(katmanId);
    e.calistir();
  }

  function konumlaVeGir(node: Element) {
    const el = node as HTMLElement;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const mw = el.offsetWidth;
    const mh = el.offsetHeight;
    // Clear of the camera cut-out and the phone's own buttons, which stand at the sides in landscape. · Yatayda yanlarda duran kamera deliğinden ve telefonun kendi tuşlarından uzak.
    const kok = getComputedStyle(document.documentElement);
    const pay = (ad: string) => Math.max(16, 8 + (parseFloat(kok.getPropertyValue(ad)) || 0));
    const sol = Math.max(pay("--pay-sol"), Math.min(x - 24, vw - mw - pay("--pay-sag")));
    // Above the finger when there is no room below, and never past the bottom edge. · Altta yer yoksa parmağın üstünde, alt kenarı da hiç aşmadan.
    const ustKonum = y + 12 + mh > vh - 8 ? Math.max(8, Math.min(y - mh - 12, vh - mh - 8)) : y + 12;
    el.style.left = `${sol}px`;
    el.style.top = `${ustKonum}px`;
    el.style.transformOrigin = `${x - sol}px ${y - ustKonum}px`;
    return menuGir(node);
  }
</script>

<UstKat>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="perde" onclick={() => gezinme.katmanKapat(katmanId)} oncontextmenu={(e) => e.preventDefault()} in:perdeGir|global out:perdeCik|global></div>
  <div class="menu" class:genis={!!ust} role="menu" tabindex="-1" bind:this={menuEl} onkeydown={klavye} in:konumlaVeGir|global out:menuCik|global onintrostart={(e) => (katmanId = gezinme.katmanTazele(katmanId, () => onkapat(), e))}>
    {#if ust}<div class="ust kart">{@render ust(() => gezinme.katmanKapat(katmanId))}</div>{/if}
    <div class="govde kart">
      {#if baslik}<div class="baslik">{@render baslik()}</div>{/if}
      {#if onizleme}<div class="onizleme"><span class="kim"><b style:color={onizleme.renk}>{onizleme.ad}</b><small>{onizleme.zaman}</small></span><span class="ne">{onizleme.metin}</span></div>{/if}
      {#if karolar.length > 0}
        <div class="karolar" style:--n={karolar.length}>
          {#each karolar as e (e.etiket)}<button role="menuitem" data-dalga onclick={() => yap(e)}><Ikon ad={e.ikon} boyut={22} /><span>{e.etiket}</span></button>{/each}
        </div>
      {/if}
      {#each satirlar as e (e.etiket)}
        <button class="satir" role="menuitem" data-dalga class:tehlike={e.tehlike} onclick={() => yap(e)}>
          <Ikon ad={e.ikon} boyut={20} /><span class="et">{e.etiket}</span>
        </button>
      {/each}
    </div>
  </div>
</UstKat>

<style>
  /* Keep below AltSayfa (30/31) so a sheet opened from the menu always rises cleanly above the closing menu. */
  /* AltSayfa'nın (30/31) altında kalır; menüden açılan sayfa kapanan menünün üstünde temizce açılır. */
  .perde { position: fixed; inset: 0; z-index: 28; contain: layout style; background: color-mix(in srgb, var(--zemin) 55%, transparent); }
  /* Two surfaces: the reactions float above the actions (Material). Only the actions scroll: a scrolling frame around both would cut
     their shadows off.
     İki yüzey: tepkiler eylemlerin üstünde yüzer (Material). Yalnızca eylemler kayar: ikisini saran bir kaydırma çerçevesi gölgelerini keserdi. */
  .menu {
    position: fixed; z-index: 29; contain: layout style; display: flex; flex-direction: column; gap: 8px;
    width: max-content; min-width: min(14.5rem, calc(100vw - 2rem)); max-width: min(20rem, calc(100vw - 2rem)); max-height: calc(var(--gorunen-yukseklik, 100vh) - 1rem);
    outline: none;
  }
  .govde::-webkit-scrollbar { display: none; }
  .menu.genis { width: min(20rem, calc(100vw - 2rem)); }
  /* Landscape phone: the actions of a message in two columns, all of them in sight · Yatay telefon: mesajın eylemleri iki sütun, hepsi göz önünde */
  :global([data-sekil="yatay"]) .menu.genis { width: min(32rem, calc(100vw - 2rem - var(--pay-sol) - var(--pay-sag))); max-width: none; gap: 6px; }
  :global([data-sekil="yatay"]) .genis .govde { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  :global([data-sekil="yatay"]) .genis .govde > :not(.satir) { grid-column: 1 / -1; }
  :global([data-sekil="yatay"]) .genis .karolar button { min-height: 3.25rem; }
  :global([data-sekil="yatay"]) .genis .ust { align-self: flex-start; width: min(22rem, 100%); }
  .kart { background: var(--yuzey-ust); border-radius: 1rem; box-shadow: var(--kat-2); }
  .ust { flex: none; padding: .25rem .5rem; }
  .govde { min-height: 0; overflow-y: auto; scrollbar-width: none; padding: 8px; display: grid; grid-template-columns: minmax(0, 1fr); }
  .baslik { padding: 6px 10px 10px; border-bottom: 1px solid var(--kenar-ince); margin-bottom: 4px; min-width: 0; }
  .onizleme { padding: 6px 10px 10px; display: grid; gap: 2px; min-width: 0; }
  .kim { display: flex; align-items: baseline; gap: 8px; font-size: .8125rem; color: var(--vurgu); }
  .kim b { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kim small { flex: none; margin-left: auto; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .ne { font-size: .875rem; line-height: 1.4; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .karolar { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: 4px; padding-bottom: 6px; }
  .karolar button { position: relative; overflow: hidden; min-height: 4.25rem; padding: 8px 2px; display: grid; align-content: center; justify-items: center; gap: 4px; border-radius: .75rem; background: var(--ton); color: var(--ton-ustu); }
  .karolar span { max-width: 100%; font-size: min(.75rem, 13px); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .satir { position: relative; overflow: hidden; width: 100%; min-height: 3rem; display: flex; align-items: center; gap: .875rem; padding: .25rem .75rem; border-radius: .75rem; text-align: left; font-size: .9375rem; line-height: 1.3; color: var(--yazi); }
  .satir :global(svg) { color: var(--yazi-2); flex: none; }
  .et { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tehlike, .tehlike :global(svg) { color: var(--hata); }
</style>
