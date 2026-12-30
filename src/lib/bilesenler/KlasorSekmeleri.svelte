<!--
  Folder tabs of the chat list (Telegram style): a horizontally scrolling strip. The tinted pill behind the selected tab is ONE element that
  slides and resizes to the new tab with a spring (the left edge moves with transform; the width eases), so switching feels connected. The selected
  tab scrolls into view. Swiping the content left / right switches tabs (done by the parent).
  Sizes are rem and the strip scrolls, so a large system font simply makes the tabs bigger; they never wrap or overlap.
  Sohbet listesinin klasör sekmeleri (Telegram tarzı): yatay kayan şerit. Seçili sekmenin arkasındaki tonlu hap TEK bir öğedir; yeni sekmeye
  yayla kayar ve boyutlanır (sol kenar transform ile, genişlik yumuşakça), böylece geçiş bağlantılı hissedilir. Seçili sekme görünüme kayar.
  İçeriği sola / sağa kaydırmak sekme değiştirir (üst bileşen yapar). Boyutlar rem ve şerit
  kayar; büyük sistem yazı tipi sekmeleri yalnızca büyütür, satır kırmaz ya da üst üste binmez.
-->
<script lang="ts" module>
  export interface Sekme { id: string; ad: string; sayi?: number; acilir?: boolean }
</script>

<script lang="ts">
  import { onMount, tick } from "svelte";
  import { hareketVar } from "../hareket";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";
  import { uzunBasma } from "../dokunma";

  let { sekmeler, secili, ilerleme, kayiyor = false, sec, duzenle }: {
    sekmeler: Sekme[];
    secili: string;
    /** fractional index, follows the finger · kesirli sıra, parmağı izler */
    ilerleme: number;
    /** True while the finger drags the folder pages: the strip scrolls with the pill · Parmak klasör sayfalarını sürüklerken true: şerit hapla birlikte kayar */
    kayiyor?: boolean;
    sec: (id: string) => void;
    /** Opens the folder editor; holding a tab opens it too (as in Telegram) · Klasör düzenleyiciyi açar; bir sekmeyi basılı tutmak da açar (Telegram'daki gibi) */
    duzenle?: () => void;
  } = $props();

  let serit: HTMLDivElement | undefined = $state();
  // Reactive map so `bind:this={dugmeler[s.id]}` never emits Svelte 5's binding_property_non_reactive warning · Svelte 5'in binding_property_non_reactive uyarısı vermemesi için tepkisel harita
  let dugmeler = $state<Record<string, HTMLButtonElement>>({});
  let olculer = $state<{ x: number; w: number }[]>([]);
  // The pill is interpolated between the two tabs the finger is between. · Hap, parmağın arasında olduğu iki sekme arasında oranlanır.
  const gosterge = $derived.by(() => {
    const i = Math.max(0, Math.min(olculer.length - 1, Math.floor(ilerleme)));
    const a = olculer[i];
    if (!a) return { x: 0, w: 0, hazir: false };
    const b = olculer[i + 1] ?? a;
    const k = Math.max(0, Math.min(1, ilerleme - i));
    return { x: a.x + (b.x - a.x) * k, w: a.w + (b.w - a.w) * k, hazir: true };
  });

  // How close each tab is to the finger position (1 = under the pill, 0 = one tab or more away); the label colour blends with it,
  // so the highlight visibly travels from tab to tab instead of snapping at the end of the swipe.
  // Her sekmenin parmak konumuna yakınlığı (1 = hapın altında, 0 = bir sekme ya da daha uzak); yazı rengi buna göre karışır,
  // böylece vurgu kaydırmanın sonunda birden atlamaz, sekmeden sekmeye görünür biçimde akar.
  const yakinlik = (i: number) => Math.max(0, 1 - Math.abs(ilerleme - i));

  // While dragging, keep the moving pill inside the strip: scroll the strip directly (no smooth scroll, it would lag behind the finger).
  // Sürüklerken hareket eden hapı şeridin içinde tut: şeridi doğrudan kaydır (yumuşak kaydırma parmağın gerisinde kalırdı).
  $effect(() => {
    const g = gosterge;
    if (!kayiyor || !serit || !g.hazir) return;
    const pay = 16;
    if (g.x - pay < serit.scrollLeft) serit.scrollLeft = Math.max(0, g.x - pay);
    else if (g.x + g.w + pay > serit.scrollLeft + serit.clientWidth) serit.scrollLeft = g.x + g.w + pay - serit.clientWidth;
  });

  // Arrows for the mouse: one on each side that hides folders. Touch screens slide the strip itself, so they never see them.
  // Fare için oklar: hangi yanda gizli klasör varsa orada biri. Dokunmatik ekran şeridin kendisini kaydırdığından okları hiç görmez.
  let solda = $state(false);
  let sagda = $state(false);
  function kenarlar() {
    if (!serit) return;
    solda = serit.scrollLeft > 4;
    sagda = serit.scrollLeft + serit.clientWidth < serit.scrollWidth - 4;
  }
  /** On to the folders just out of sight, keeping one that was seen as a landmark · Hemen dışarıda kalan klasörlere; görünenlerden biri iz olarak kalır */
  function okla(yon: 1 | -1) {
    serit?.scrollBy({ left: yon * serit.clientWidth * 0.65, behavior: hareketVar() ? "smooth" : "auto" });
  }

  /** Bring a tab clear of the faded edge and its arrow (52px), or its ring is cut there · Sekmeyi solan kenardan ve okundan (52px) kurtar; yoksa halkası orada kesilir */
  function gorunur(d: HTMLElement) {
    if (!serit) return;
    const sol = d.offsetLeft - 52;
    const sag = d.offsetLeft + d.offsetWidth + 52;
    const behavior = hareketVar() ? "smooth" : "auto";
    if (sol < serit.scrollLeft) serit.scrollTo({ left: Math.max(0, sol), behavior });
    else if (sag > serit.scrollLeft + serit.clientWidth) serit.scrollTo({ left: sag - serit.clientWidth, behavior });
  }

  function olc() {
    kenarlar();
    olculer = sekmeler.map((x) => ({ x: dugmeler[x.id]?.offsetLeft ?? 0, w: dugmeler[x.id]?.offsetWidth ?? 0 }));
    const d = dugmeler[secili];
    // Bring the selected tab fully into view. · Seçili sekmeyi tamamen görünüme getir.
    if (d) gorunur(d);
  }
  $effect(() => {
    secili;
    sekmeler;
    tick().then(olc);
  });
  // Desktop: the strip is wider than the column once there are more than ~4 folders, and a mouse wheel only scrolls vertically, so the
  // last folders could not be reached. The wheel now scrolls the strip sideways (only when it overflows), and a left-button drag moves it
  // like a finger (the click after a drag is swallowed so it does not switch folders by accident).
  // Masaüstü: ~4'ten fazla klasörde şerit sütundan geniştir ve fare tekerleği yalnızca dikey kaydırır; son klasörlere ulaşılamıyordu.
  // Tekerlek artık şeridi yana kaydırır (yalnızca taşıyorsa); sol tuşla sürükleme onu parmak gibi taşır (sürüklemenin ardından gelen
  // tıklama yutulur, yanlışlıkla klasör değişmesin).
  let surukluyor = $state(false);
  function tekerlek(e: WheelEvent) {
    if (!serit || serit.scrollWidth <= serit.clientWidth + 1) return;
    // A trackpad's own sideways scroll stays native. · Dokunmatik yüzeyin kendi yatay kaydırması yerel kalır.
    if (Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
    e.preventDefault();
    const satir = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? serit.clientWidth : 1;
    serit.scrollLeft += e.deltaY * satir;
  }
  let surukle: { id: number; x0: number; sol0: number; gecti: boolean } | null = null;
  function tikYut(e: MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
  }
  function basla(e: PointerEvent) {
    if (e.pointerType !== "mouse" || e.button !== 0 || !serit || serit.scrollWidth <= serit.clientWidth + 1) return;
    surukle = { id: e.pointerId, x0: e.clientX, sol0: serit.scrollLeft, gecti: false };
  }
  function oyna(e: PointerEvent) {
    if (!surukle || e.pointerId !== surukle.id || !serit) return;
    const dx = e.clientX - surukle.x0;
    if (!surukle.gecti) {
      if (Math.abs(dx) < 5) return;
      surukle.gecti = true;
      surukluyor = true;
      serit.setPointerCapture(e.pointerId);
    }
    serit.scrollLeft = surukle.sol0 - dx;
  }
  function birak(e: PointerEvent) {
    if (!surukle || e.pointerId !== surukle.id) return;
    const gecti = surukle.gecti;
    surukle = null;
    surukluyor = false;
    if (gecti && serit) {
      serit.addEventListener("click", tikYut, { capture: true, once: true });
      setTimeout(() => serit?.removeEventListener("click", tikYut, { capture: true }), 0);
    }
  }

  onMount(() => {
    // Wheel must be non-passive to stop the page scrolling vertically. · Sayfanın dikey kaymasını durdurmak için tekerlek pasif olmamalı.
    serit?.addEventListener("wheel", tekerlek, { passive: false });
    // Font size / window size changes move the tabs: measure again. · Yazı boyutu / pencere değişimi sekmeleri kaydırır: yeniden ölç.
    const g = new ResizeObserver(() => olc());
    if (serit) g.observe(serit);
    for (const d of Object.values(dugmeler)) if (d) g.observe(d);
    window.addEventListener("resize", olc);
    return () => {
      g.disconnect();
      window.removeEventListener("resize", olc);
      serit?.removeEventListener("wheel", tekerlek);
    };
  });
</script>

<div class="sekme-kap" class:solda class:sagda>
<!-- svelte-ignore a11y_interactive_supports_focus (pointer handlers only drag-scroll the strip; the tabs inside are the focusable controls) -->
<div class="sekmeler" class:surukluyor role="tablist" aria-label={t("sohbetler.suzgec")} bind:this={serit} onscroll={kenarlar} onpointerdown={basla} onpointermove={oyna} onpointerup={birak} onpointercancel={birak}>
  <span class="gosterge" class:hazir={gosterge.hazir} style:transform="translate3d({gosterge.x}px, 0, 0)" style:width="{gosterge.w}px" aria-hidden="true"></span>
  {#each sekmeler as s, i (s.id)}
    <button class="sekme" class:aktif={secili === s.id} style:--yakin={yakinlik(i)} role="tab" aria-selected={secili === s.id} bind:this={dugmeler[s.id]} onfocus={(e) => gorunur(e.currentTarget)} onclick={() => sec(s.id)} use:uzunBasma={{ ac: () => duzenle?.(), etkin: !!duzenle, sure: 450 }}>
      <span class="ad">{s.ad}</span>
      {#if s.acilir}<Ikon ad="asagiOk" boyut={14} />{/if}
      {#if s.sayi && s.sayi > 0}<span class="sayi">{s.sayi > 99 ? "99+" : s.sayi}</span>{/if}
    </button>
  {/each}
</div>
<!-- Only for the mouse; keyboard and screen readers reach the tabs themselves · Yalnızca fare için; klavye ve ekran okuyucu sekmelerin kendisine ulaşır -->
{#if solda}<button type="button" class="ok sol" tabindex="-1" aria-hidden="true" onclick={() => okla(-1)}><Ikon ad="sagOk" boyut={18} /></button>{/if}
{#if sagda}<button type="button" class="ok sag" tabindex="-1" aria-hidden="true" onclick={() => okla(1)}><Ikon ad="sagOk" boyut={18} /></button>{/if}
</div>

<style>
  .sekme-kap { --sol-pay: 0px; --sag-pay: 0px; position: relative; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); }
  /* Folders fade out where more of them follow · Devamı olan yanda klasörler solar */
  .sekme-kap.solda { --sol-pay: 20px; }
  .sekme-kap.sagda { --sag-pay: 20px; }
  .sekme-kap:is(.solda, .sagda) .sekmeler { mask-image: linear-gradient(to right, transparent var(--ok-yeri-sol, 0px), #000 calc(var(--ok-yeri-sol, 0px) + var(--sol-pay)), #000 calc(100% - var(--ok-yeri-sag, 0px) - var(--sag-pay)), transparent calc(100% - var(--ok-yeri-sag, 0px))); }
  .ok { display: none; }
  @media (hover: hover) and (pointer: fine) {
    .sekme-kap.solda { --ok-yeri-sol: 30px; }
    .sekme-kap.sagda { --ok-yeri-sag: 30px; }
    .ok { position: absolute; top: 50%; width: 28px; height: 36px; margin-top: -18px; border-radius: var(--kose-1); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi-2); }
    .ok:hover { background: var(--uzerine); color: var(--yazi); }
    .ok.sol { left: 4px; }
    .ok.sol :global(svg) { transform: scaleX(-1); }
    .ok.sag { right: 2px; }
  }
  .sekmeler { position: relative; display: flex; align-items: center; gap: 2px; padding: 4px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; contain: content; }
  .sekmeler::-webkit-scrollbar { display: none; }
  .sekmeler.surukluyor { cursor: grabbing; user-select: none; }
  /* The pill: a tonal rounded rectangle behind the selected tab; no permanent will-change so idle layers stay free. */
  /* Hap: seçili sekmenin arkasında tonlu yuvarlak dikdörtgen; boşta katman tutulmasın diye kalıcı will-change yok. */
  .gosterge { contain: layout style; position: absolute; left: 0; top: 4px; bottom: 4px; border-radius: var(--kose-2); background: var(--ton); pointer-events: none; opacity: 0; }
  .gosterge.hazir { opacity: 1; transition: opacity var(--sure-hizli) var(--egri-cikis); }
  .sekme { position: relative; flex: none; display: inline-flex; align-items: center; gap: .375rem; min-height: max(44px, 2.75rem); padding: 0 .9375rem; border-radius: var(--kose-2); font-size: .9375rem; font-weight: 500; color: var(--yazi-2); white-space: nowrap; }
  /* Label colour follows the pill: --yakin (0..1) mixes the muted and the on-tone colour. Weight stays fixed so widths never jump mid-swipe. */
  /* Yazı rengi hapı izler: --yakin (0..1) soluk renkle ton-üstü rengi karıştırır. Kalınlık sabit kalır; kaydırma ortasında genişlik zıplamaz. */
  .sekme { color: color-mix(in srgb, var(--ton-ustu) calc(var(--yakin, 0) * 100%), var(--yazi-2)); }
  .sayi { min-width: 1.125rem; height: 1.125rem; padding: 0 .3125rem; border-radius: var(--kose-1); display: inline-flex; align-items: center; justify-content: center; background: var(--vurgu); color: var(--vurgu-ustu); font-size: .6875rem; font-weight: 700; line-height: 1; }
  .aktif .sayi { background: color-mix(in srgb, var(--vurgu) 85%, transparent); }
  @media (hover: hover) { .sekme:not(.aktif):hover { color: var(--yazi); } }
  /* Phone: a lower strip. The finger still gets 44px, only the pill inside is smaller (user, 2026-12-30).
     Telefon: daha alçak şerit. Parmağa yine 44px kalır, yalnızca içindeki hap küçülür (kullanıcı, 2026-12-30). */
  :global(:is([data-sekil="telefon"], [data-sekil="yatay"])) .sekmeler { padding: 0 4px; gap: 0; }
  :global(:is([data-sekil="telefon"], [data-sekil="yatay"])) .sekme { padding-inline: .75rem; font-size: .875rem; }
</style>
