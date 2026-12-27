<!--
  The raccoon shows the menus on the real app, right after the first sign-in (and again from Ben › About). The app dims, one real button
  stays lit, and a card beside it says in a line what it is for; the light then glides to the next button. The buttons are found by their
  `data-tanit` mark, so a layout that lacks one (phones have no Explore) simply skips it, and nothing here knows where anything stands.
  Rakun menüleri gerçek uygulamanın üstünde gösterir; ilk girişten hemen sonra (Ben › Hakkında'dan yeniden). Uygulama kararır, gerçek bir
  düğme aydınlık kalır, yanındaki kart ne işe yaradığını bir cümleyle söyler; sonra ışık öteki düğmeye kayar. Düğmeler `data-tanit`
  işaretiyle bulunur: birinin olmadığı düzen (telefonda Keşfet yok) onu atlar, burada hiçbir şeyin yeri yazılı değildir.
-->
<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { titret } from "../dokunma";
  import { gezinme } from "../durum/gezinme.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { perdeCik, perdeGir } from "../gecis";
  import { t, type Anahtar } from "../i18n";
  import { klavye } from "../klavyeKisayol.svelte";
  import type { MaskotPozu } from "./Maskot.svelte";
  import RakunYuzu from "./RakunYuzu.svelte";

  let { onbitir }: { onbitir: () => void } = $props();

  type Durak = "selam" | "sohbetler" | "zil" | "yeni" | "ara" | "baslatici" | "alanlar" | "kesfet" | "ayarlar" | "son";
  const DURAKLAR: { ad: Durak; poz: MaskotPozu }[] = [
    { ad: "selam", poz: "selam" },
    { ad: "sohbetler", poz: "selam" },
    { ad: "yeni", poz: "selam" },
    { ad: "ara", poz: "arama" },
    { ad: "baslatici", poz: "arama" },
    { ad: "zil", poz: "selam" },
    { ad: "alanlar", poz: "selam" },
    { ad: "kesfet", poz: "arama" },
    { ad: "ayarlar", poz: "selam" },
    { ad: "son", poz: "selam" },
  ];

  /** The launcher is a key press, not a button, so it is only shown where there is a keyboard (a mouse gives it away, as elsewhere in the app)
   *  Başlatıcı düğme değil tuştur; bu yüzden yalnızca klavye olan yerde gösterilir (uygulamanın başka yerindeki gibi fareden anlaşılır) */
  const klavyeVar = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
  /** Something of the app itself is open above the tour, which waits under it · Turun üstünde uygulamanın kendi penceresi açık; tur altında bekler */
  const bekliyor = $derived(!!sifreleme.katman || klavye.palet);

  let duraklar = $state(DURAKLAR.slice(0, 1));
  let sira = $state(0);
  const durak = $derived(duraklar[sira]);
  const ortada = $derived(durak.ad === "selam" || durak.ad === "son");
  let delik = $state<{ x: number; y: number; en: number; boy: number; kose: string } | null>(null);
  let kart = $state<HTMLElement>();
  let ileriDugme = $state<HTMLButtonElement>();
  let yer = $state<{ x: number; y: number; yon: "alt" | "ust" | "sol" | "yok"; ok: number }>({ x: 0, y: 0, yon: "yok", ok: 0 });

  /** The one on screen among the layouts' buttons (hidden ones have no size) · Düzenlerin düğmeleri arasında ekranda olanı (gizlinin boyu yok) */
  function bul(ad: Durak): HTMLElement | null {
    for (const e of document.querySelectorAll<HTMLElement>(`[data-tanit="${ad}"]`)) {
      const r = e.getBoundingClientRect();
      if (r.width > 8 && r.height > 8 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== "hidden") return e;
    }
    return null;
  }

  function yerlestir() {
    if (!kart) return;
    const W = innerWidth, H = innerHeight, en = kart.offsetWidth, boy = kart.offsetHeight, ara = 20, pay = 12;
    const sinirla = (v: number, ust: number) => Math.max(pay, Math.min(v, ust - pay));
    const e = ortada ? null : bul(durak.ad);
    if (!e) {
      delik = null;
      yer = { x: (W - en) / 2, y: (H - boy) / 2, yon: "yok", ok: 0 };
      return;
    }
    const r = e.getBoundingClientRect();
    const x = Math.max(4, r.left - 4), y = Math.max(4, r.top - 4);
    delik = { x, y, en: Math.min(W - 4, r.right + 4) - x, boy: Math.min(H - 4, r.bottom + 4) - y, kose: getComputedStyle(e).borderRadius === "0px" ? "var(--kose-2)" : `calc(${getComputedStyle(e).borderTopLeftRadius} + 4px)` };
    const ox = x + delik.en / 2, oy = y + delik.boy / 2;
    // Beside a rail, above a dock, below a header: wherever there is room without covering the button.
    // Rayın yanında, dock'un üstünde, başlığın altında: düğmeyi örtmeden yer neredeyse.
    if (ox < 140 && x + delik.en + ara + en + pay < W) {
      const ky = sinirla(oy - boy / 2, H - boy);
      yer = { x: x + delik.en + ara, y: ky, yon: "sol", ok: Math.max(24, Math.min(oy - ky, boy - 24)) };
    } else {
      const kx = sinirla(ox - en / 2, W - en);
      const ok = Math.max(28, Math.min(ox - kx, en - 28));
      yer = oy > H / 2 ? { x: kx, y: Math.max(pay, y - ara - boy), yon: "alt", ok } : { x: kx, y: y + delik.boy + ara, yon: "ust", ok };
    }
  }

  async function git(n: number) {
    if (n < 0) return;
    if (n >= duraklar.length) return bitir();
    sira = n;
    titret("tik");
    await tick();
    yerlestir();
    ileriDugme?.focus({ preventScroll: true });
  }
  function ileri() {
    // What this layout has is looked up when the walk starts, so the count is right from the first stop.
    // Bu düzende neler olduğuna yürüyüş başlarken bakılır; sayı ilk duraktan itibaren doğru olur.
    if (sira === 0) duraklar = DURAKLAR.filter((d) => d.ad === "selam" || d.ad === "son" || (d.ad === "baslatici" ? klavyeVar : bul(d.ad)));
    void git(sira + 1);
  }
  function bitir() {
    onbitir();
  }

  function tus(e: KeyboardEvent) {
    if (bekliyor) return;
    // The real launcher opens. Elsewhere the shortcut is held back while a dialog is up, and this card is one.
    // Gerçek başlatıcı açılır. Başka yerde kısayol, bir pencere açıkken bekletilir; bu kart da bir penceredir.
    if (durak.ad === "baslatici" && e.ctrlKey && !e.altKey && !e.metaKey && e.code === "Space") {
      if (!e.repeat) klavye.palet = true;
    } else if (e.ctrlKey || e.altKey || e.metaKey) return;
    else if (e.key === "ArrowRight") ileri();
    else if (e.key === "ArrowLeft" && sira > 1) void git(sira - 1);
    else if (e.key === "Tab") {
      // The keys stay on the card while the app beneath is only being shown. · Alttaki uygulama yalnızca gösterilirken odak kartta kalır.
      const d = [...(kart?.querySelectorAll<HTMLElement>("button") ?? [])];
      if (!d.length) return;
      d[(d.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? d.length - 1 : 1)) % d.length].focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }

  let katman = 0;
  onMount(() => {
    if (gezinme.sekme !== "sohbetler" || gezinme.benAlt) gezinme.sekmeSec("sohbetler");
    katman = gezinme.katmanAc(bitir);
    yerlestir();
    ileriDugme?.focus({ preventScroll: true });
    window.addEventListener("resize", yerlestir);
    window.addEventListener("keydown", tus, true);
    return () => {
      window.removeEventListener("resize", yerlestir);
      window.removeEventListener("keydown", tus, true);
    };
  });
  onDestroy(() => gezinme.katmanBirak(katman));
  // Tried it and closed it: on to the next stop · Denedi ve kapattı: sıradaki durağa
  let denendi = false;
  $effect(() => {
    if (klavye.palet) denendi = true;
    else if (denendi) {
      denendi = false;
      void git(untrack(() => sira) + 1);
    }
  });
  // Texts differ in height, and a turned phone changes everything · Metinlerin boyu farklı, döndürülen telefonda her şey değişir
  $effect(() => {
    if (!kart) return;
    const g = new ResizeObserver(() => yerlestir());
    g.observe(kart);
    return () => g.disconnect();
  });
</script>

<!-- A sheet of the app itself (the recovery key) goes first; the tour waits under it. · Uygulamanın kendi penceresi (kurtarma anahtarı) önce gelir; tur altında bekler. -->
<div class="kat" class:bekler={bekliyor} inert={bekliyor} in:perdeGir|global out:perdeCik|global>
  {#if delik}
    <button
      class="delik" type="button" tabindex="-1" aria-hidden="true" onclick={ileri}
      style:transform="translate3d({delik.x}px, {delik.y}px, 0)" style:width="{delik.en}px" style:height="{delik.boy}px" style:border-radius={delik.kose}
    ></button>
  {:else}<div class="dolu"></div>{/if}

  <div bind:this={kart} class="kart" class:ortada role="dialog" aria-modal="true" aria-labelledby="gezdir-ad" aria-describedby="gezdir-alt" style:transform="translate3d({yer.x}px, {yer.y}px, 0)">
    {#if yer.yon !== "yok"}<span class="ok {yer.yon}" style:--ok="{yer.ok}px"></span>{/if}
    {#key durak.ad}
      <div class="icerik">
        <RakunYuzu poz={durak.poz} boyut={ortada ? 132 : 80} />
        <div class="yazi">
          <h2 id="gezdir-ad">{t(`gezdir.${durak.ad}` as Anahtar)}</h2>
          <p id="gezdir-alt">{t(`gezdir.${durak.ad}Alt` as Anahtar)}</p>
          {#if durak.ad === "baslatici"}<div class="tuslar"><kbd>Ctrl</kbd>+<kbd>Space</kbd></div>{/if}
        </div>
      </div>
    {/key}
    <div class="eylemler">
      {#if durak.ad === "selam"}
        <button class="buton metin" type="button" onclick={bitir}>{t("gezdir.gerekYok")}</button>
      {:else if durak.ad !== "son"}
        <span class="sayi">{t("gezdir.sayi", { n: sira, toplam: duraklar.length - 2 })}</span>
        <button class="buton metin" type="button" onclick={bitir}>{t("gezdir.gec")}</button>
      {/if}
      <button bind:this={ileriDugme} class="buton birincil" type="button" onclick={ileri}>{t(durak.ad === "selam" ? "gezdir.goster" : durak.ad === "son" ? "gezdir.basla" : "gezdir.ileri")}</button>
    </div>
  </div>
</div>

<style>
  .kat { position: fixed; inset: 0; z-index: 34; overflow: hidden; }
  .kat.bekler { visibility: hidden; }
  /* One element is both the light and the dark: its shadow covers the rest of the screen. · Tek öğe hem ışık hem karanlık: gölgesi ekranın kalanını örter. */
  .delik {
    position: absolute; left: 0; top: 0; box-shadow: 0 0 0 3px var(--vurgu), 0 0 0 200vmax rgb(0 0 0 / .58);
    transition: transform var(--sure-yavas) var(--egri-vurgulu), width var(--sure-yavas) var(--egri-vurgulu), height var(--sure-yavas) var(--egri-vurgulu), border-radius var(--sure-yavas) linear;
    animation: ac var(--sure-orta) linear;
  }
  .dolu { position: absolute; inset: 0; background: rgb(0 0 0 / .58); }
  @keyframes ac { from { opacity: .6; } }

  .kart {
    position: absolute; left: 0; top: 0; width: min(360px, calc(100vw - 24px)); padding: 16px; display: grid; gap: 12px;
    border-radius: var(--kose-4); background: var(--yuzey-ust); color: var(--yazi); box-shadow: var(--kat-2);
    transition: transform var(--sure-yavas) var(--egri-vurgulu);
  }
  .ok { position: absolute; width: 18px; height: 18px; border-radius: 4px; background: inherit; }
  .ok.alt { bottom: -7px; left: var(--ok); transform: translateX(-50%) rotate(45deg); }
  .ok.ust { top: -7px; left: var(--ok); transform: translateX(-50%) rotate(45deg); }
  .ok.sol { left: -7px; top: var(--ok); transform: translateY(-50%) rotate(45deg); }

  .icerik { position: relative; display: flex; align-items: center; gap: 14px; animation: gel var(--sure-ekran) var(--egri-ac); }
  @keyframes gel { from { opacity: 0; transform: translate3d(0, 8px, 0); } }
  .yazi { flex: 1; min-width: 0; display: grid; gap: 4px; }
  h2 { font-size: 1.1875rem; font-weight: 600; }
  p { line-height: 1.45; color: var(--yazi-2); text-wrap: pretty; }
  /* The same keys as in Ben › Keyboard shortcuts, larger · Ben › Klavye kısayolları'ndaki tuşların büyüğü */
  .tuslar { display: flex; align-items: center; gap: 8px; margin-top: 6px; color: var(--yazi-2); }
  kbd {
    padding: 6px 14px; border: 1px solid var(--kenar); border-bottom-width: 3px; border-radius: var(--kose-1);
    background: var(--yuzey-1); color: var(--yazi); font-family: var(--yazi-tipi); font-size: 1rem; font-weight: 600; line-height: 1.25;
  }
  .eylemler { position: relative; display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
  .eylemler .buton { min-height: 44px; width: auto; flex: none; }
  .sayi { margin-right: auto; white-space: nowrap; font-size: .875rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }

  .ortada .icerik { flex-direction: column; text-align: center; }
  .ortada .eylemler { justify-content: center; }
  .ortada .eylemler .buton { flex: 1 1 0; }
</style>
