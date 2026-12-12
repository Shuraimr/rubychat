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

  function olc() {
    olculer = sekmeler.map((x) => ({ x: dugmeler[x.id]?.offsetLeft ?? 0, w: dugmeler[x.id]?.offsetWidth ?? 0 }));
    const d = dugmeler[secili];
    if (!d) return;
    // Bring the selected tab fully into view. · Seçili sekmeyi tamamen görünüme getir.
    if (serit) {
      const sol = d.offsetLeft - 16;
      const sag = d.offsetLeft + d.offsetWidth + 16;
      const yumusak = hareketVar();
      if (sol < serit.scrollLeft) serit.scrollTo({ left: Math.max(0, sol), behavior: yumusak ? "smooth" : "auto" });
      else if (sag > serit.scrollLeft + serit.clientWidth) serit.scrollTo({ left: sag - serit.clientWidth, behavior: yumusak ? "smooth" : "auto" });
    }
  }
  $effect(() => {
    secili;
    sekmeler;
    tick().then(olc);
  });
  onMount(() => {
    // Font size / window size changes move the tabs: measure again. · Yazı boyutu / pencere değişimi sekmeleri kaydırır: yeniden ölç.
    const g = new ResizeObserver(() => olc());
    if (serit) g.observe(serit);
    for (const d of Object.values(dugmeler)) if (d) g.observe(d);
    window.addEventListener("resize", olc);
    return () => {
      g.disconnect();
      window.removeEventListener("resize", olc);
    };
  });
</script>

<div class="sekmeler" role="tablist" aria-label={t("sohbetler.suzgec")} bind:this={serit}>
  <span class="gosterge" class:hazir={gosterge.hazir} style:transform="translate3d({gosterge.x}px, 0, 0)" style:width="{gosterge.w}px" aria-hidden="true"></span>
  {#each sekmeler as s, i (s.id)}
    <button class="sekme" class:aktif={secili === s.id} style:--yakin={yakinlik(i)} role="tab" aria-selected={secili === s.id} bind:this={dugmeler[s.id]} onclick={() => sec(s.id)} use:uzunBasma={{ ac: () => duzenle?.(), etkin: !!duzenle, sure: 450 }}>
      <span class="ad">{s.ad}</span>
      {#if s.acilir}<Ikon ad="asagiOk" boyut={14} />{/if}
      {#if s.sayi && s.sayi > 0}<span class="sayi">{s.sayi > 99 ? "99+" : s.sayi}</span>{/if}
    </button>
  {/each}
</div>

<style>
  .sekmeler { position: relative; display: flex; align-items: center; gap: 2px; padding: 4px; overflow-x: auto; scrollbar-width: none; overscroll-behavior-x: contain; contain: content; }
  .sekmeler::-webkit-scrollbar { display: none; }
  /* The pill: a tonal rounded rectangle behind the selected tab; no permanent will-change so idle layers stay free. */
  /* Hap: seçili sekmenin arkasında tonlu yuvarlak dikdörtgen; boşta katman tutulmasın diye kalıcı will-change yok. */
  .gosterge { contain: layout style; position: absolute; left: 0; top: 4px; bottom: 4px; border-radius: 24px; background: var(--ton); pointer-events: none; opacity: 0; }
  .gosterge.hazir { opacity: 1; transition: opacity var(--sure-hizli) var(--egri-cikis); }
  .sekme { position: relative; flex: none; display: inline-flex; align-items: center; gap: .375rem; min-height: max(44px, 2.75rem); padding: 0 1rem; border-radius: 24px; font-size: .9375rem; font-weight: 500; color: var(--yazi-2); white-space: nowrap; }
  /* Label colour follows the pill: --yakin (0..1) mixes the muted and the on-tone colour. Weight stays fixed so widths never jump mid-swipe. */
  /* Yazı rengi hapı izler: --yakin (0..1) soluk renkle ton-üstü rengi karıştırır. Kalınlık sabit kalır; kaydırma ortasında genişlik zıplamaz. */
  .sekme { color: color-mix(in srgb, var(--ton-ustu) calc(var(--yakin, 0) * 100%), var(--yazi-2)); }
  .sayi { min-width: 1.125rem; height: 1.125rem; padding: 0 .3125rem; border-radius: .5625rem; display: inline-flex; align-items: center; justify-content: center; background: var(--vurgu); color: var(--vurgu-ustu); font-size: .6875rem; font-weight: 700; line-height: 1; }
  .aktif .sayi { background: color-mix(in srgb, var(--vurgu) 85%, transparent); }
  @media (hover: hover) { .sekme:not(.aktif):hover { color: var(--yazi); } }
</style>
