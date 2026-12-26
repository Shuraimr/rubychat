<!--
  Crop view of the send screen: rotate, mirror, and a rectangle dragged over the whole picture (free or with a fixed ratio). The rectangle is kept as
  fractions of the picture, so resizing the window does not move it. Nothing changes until "Bitti".
  Gönderme ekranının kırpma görünümü: döndür, aynala ve bütün resmin üstünde sürüklenen dikdörtgen (serbest ya da sabit oranlı). Dikdörtgen resmin
  oranları olarak tutulur; pencere boyutu değişince yerinden oynamaz. "Bitti"ye kadar hiçbir şey değişmez.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { m } from "./metin";
  import { bosDuzenleme, type Duzenleme, type KirpAlani } from "./resim";
  import { resimIsi } from "./resimIsi";

  let { dosya, duz, onbitti, oniptal }: { dosya: Blob; duz: Duzenleme; onbitti: (d: Duzenleme) => void; oniptal: () => void } = $props();

  const TAM: KirpAlani = { x: 0, y: 0, w: 1, h: 1 };
  /** Smallest side in px: the two corner grips must not meet. · En küçük kenar (px): iki köşe tutamacı birleşmemeli. */
  const EN_AZ = 48;
  const ORANLAR = [null, 1, 4 / 3, 16 / 9, 9 / 16];
  const ORAN_ADI = [m("serbest"), m("kare"), "4:3", "16:9", "9:16"];
  type Tutulan = "tasi" | "nw" | "ne" | "sw" | "se";

  let taslak = $state<Duzenleme>(untrack(() => structuredClone($state.snapshot(duz))));
  let alan = $state<KirpAlani>(untrack(() => duz.kirp ?? TAM));
  let oran = $state<number | null>(null);
  let taban = $state<string | null>(null);
  let resim = $state<HTMLImageElement>();
  let surukle = $state.raw<{ tur: Tutulan; ox: number; oy: number; r: KirpAlani; g: number; y: number } | null>(null);

  // The whole picture as it is turned now; the rectangle lies on top of it. · Şu an döndürüldüğü hâliyle bütün resim; dikdörtgen onun üstündedir.
  $effect(() => {
    const d: Duzenleme = { dondur: taslak.dondur, cevir: taslak.cevir, kirp: null };
    let gecerli = true;
    void resimIsi("ciz", dosya, { duz: d, kenar: 1600 }, true).then((b) => {
      if (!gecerli || !b) return;
      if (taban) URL.revokeObjectURL(taban);
      taban = URL.createObjectURL(b);
    });
    return () => (gecerli = false);
  });
  onDestroy(() => taban && URL.revokeObjectURL(taban));

  function dondur() {
    taslak.dondur = ((taslak.dondur + 90) % 360) as Duzenleme["dondur"];
    alan = TAM;
  }
  function aynala() {
    taslak.cevir = !taslak.cevir;
    alan = { ...alan, x: 1 - alan.x - alan.w };
  }
  function sifirla() {
    taslak = bosDuzenleme();
    alan = TAM;
    oran = null;
  }

  /** Largest centred rectangle with the ratio · Bu orandaki en büyük ortalı dikdörtgen */
  function oranUygula() {
    if (!oran || !resim?.naturalHeight) return;
    const resimOrani = resim.naturalWidth / resim.naturalHeight;
    const w = Math.min(1, oran / resimOrani);
    const h = (w * resimOrani) / oran;
    alan = { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }
  function oranSec(o: number | null) {
    oran = o;
    oranUygula();
  }

  const sinirla = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

  function basla(e: PointerEvent, tur: Tutulan) {
    if (!resim) return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const k = resim.getBoundingClientRect();
    surukle = { tur, ox: e.clientX, oy: e.clientY, r: { ...alan }, g: k.width, y: k.height };
  }

  function hareket(e: PointerEvent) {
    if (!surukle) return;
    const { r, tur, g, y } = surukle;
    const dx = (e.clientX - surukle.ox) / g;
    const dy = (e.clientY - surukle.oy) / y;
    if (tur === "tasi") {
      alan = { ...r, x: sinirla(r.x + dx, 0, 1 - r.w), y: sinirla(r.y + dy, 0, 1 - r.h) };
      return;
    }
    // The corner opposite to the dragged one stays fixed. · Sürüklenenin karşısındaki köşe sabit kalır.
    const bat = tur.includes("w");
    const kuzey = tur.includes("n");
    const fx = bat ? r.x + r.w : r.x;
    const fy = kuzey ? r.y + r.h : r.y;
    const yerG = bat ? fx : 1 - fx;
    const yerY = kuzey ? fy : 1 - fy;
    let w = sinirla(bat ? r.w - dx : r.w + dx, EN_AZ / g, yerG);
    let h = sinirla(kuzey ? r.h - dy : r.h + dy, EN_AZ / y, yerY);
    if (oran) {
      const k = (oran * y) / g; // width per height, in fractions · oran cinsinden yükseklik başına genişlik
      w = Math.min(Math.max(w, h * k), yerG, yerY * k);
      h = w / k;
    }
    alan = { x: bat ? fx - w : fx, y: kuzey ? fy - h : fy, w, h };
  }

  function bitti() {
    // An (almost) full rectangle means "no crop". · (Neredeyse) tam dikdörtgen "kırpma yok" demektir.
    onbitti({ ...$state.snapshot(taslak), kirp: alan.w > 0.99 && alan.h > 0.99 ? null : $state.snapshot(alan) });
  }
</script>

<div class="kirpma">
  <header>
    <button type="button" class="buton metin kucuk" onclick={oniptal}>{m("iptal")}</button>
    <strong>{m("kirp")}</strong>
    <button type="button" class="buton birincil kucuk" onclick={bitti}>{m("bitti")}</button>
  </header>
  <div class="sahne">
    {#if taban}
      <div class="kutu">
        <img bind:this={resim} src={taban} alt="" draggable="false" onload={oranUygula} />
        <div class="alan" class:surukleniyor={surukle} style:left="{alan.x * 100}%" style:top="{alan.y * 100}%" style:width="{alan.w * 100}%" style:height="{alan.h * 100}%">
          {#each ["tasi", "nw", "ne", "sw", "se"] as const as tur (tur)}
            <div class={tur} role="presentation" onpointerdown={(e) => basla(e, tur)} onpointermove={hareket} onpointerup={() => (surukle = null)} onpointercancel={() => (surukle = null)}></div>
          {/each}
        </div>
      </div>
    {/if}
  </div>
  <div class="alt">
    <div class="oranlar" role="group" aria-label={m("kirp")}>
      {#each ORANLAR as o, i (i)}
        <button type="button" aria-pressed={oran === o} onclick={() => oranSec(o)}>{ORAN_ADI[i]}</button>
      {/each}
    </div>
    <div class="araclar">
      <button type="button" class="simge-dugme" onclick={dondur} aria-label={m("dondur")} title={m("dondur")}><Ikon ad="yenile" /></button>
      <button type="button" class="simge-dugme" onclick={aynala} aria-label={m("cevir")} title={m("cevir")}><Ikon ad="aynala" /></button>
      <button type="button" class="simge-dugme" onclick={sifirla} aria-label={m("sifirla")} title={m("sifirla")}><Ikon ad="sifirla" /></button>
    </div>
  </div>
</div>

<style>
  .kirpma { grid-area: 1 / 1 / -1 / -1; min-height: 0; display: flex; flex-direction: column; flex: 1; }
  /* Above the shade around the rectangle, or the buttons look switched off · Dikdörtgenin çevresindeki gölgenin üstünde; yoksa düğmeler kapalı gibi görünür */
  header, .alt { position: relative; z-index: 1; background: var(--akis-zemin); }
  header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: calc(8px + env(safe-area-inset-top)) 12px 8px; }
  .sahne { flex: 1; min-height: 0; display: grid; place-items: center; overflow: hidden; container-type: size; background: var(--zemin); touch-action: none; }
  .kutu { position: relative; line-height: 0; }
  .kutu img { display: block; max-width: calc(100cqw - 48px); max-height: calc(100cqh - 48px); user-select: none; -webkit-user-drag: none; }
  .alan { position: absolute; outline: 2px solid var(--yazi); box-shadow: 0 0 0 9999px color-mix(in srgb, var(--zemin) 65%, transparent); }
  .alan > div { position: absolute; touch-action: none; }
  /* The rectangle itself moves it; thirds show only while something is dragged. · Dikdörtgenin kendisi onu taşır; üçte bir çizgileri yalnızca sürüklerken görünür. */
  .tasi {
    inset: 0; cursor: move; opacity: 0; transition: opacity var(--sure-hizli) var(--egri-cikis);
    background:
      linear-gradient(var(--yazi), var(--yazi)) 33.333% 0 / 1px 100% no-repeat, linear-gradient(var(--yazi), var(--yazi)) 66.666% 0 / 1px 100% no-repeat,
      linear-gradient(var(--yazi), var(--yazi)) 0 33.333% / 100% 1px no-repeat, linear-gradient(var(--yazi), var(--yazi)) 0 66.666% / 100% 1px no-repeat;
  }
  .surukleniyor .tasi { opacity: .5; }
  /* 44px to grab, the visible corner is the 22px drawn inside · Tutmak için 44px, görünen köşe içine çizilen 22px'tir */
  .nw, .ne, .sw, .se { width: 44px; height: 44px; }
  :is(.nw, .ne, .sw, .se)::after { content: ""; position: absolute; width: 22px; height: 22px; border: 4px solid var(--yazi); }
  .nw { left: -22px; top: -22px; cursor: nwse-resize; }
  .nw::after { left: 18px; top: 18px; border-right: 0; border-bottom: 0; }
  .ne { right: -22px; top: -22px; cursor: nesw-resize; }
  .ne::after { right: 18px; top: 18px; border-left: 0; border-bottom: 0; }
  .sw { left: -22px; bottom: -22px; cursor: nesw-resize; }
  .sw::after { left: 18px; bottom: 18px; border-right: 0; border-top: 0; }
  .se { right: -22px; bottom: -22px; cursor: nwse-resize; }
  .se::after { right: 18px; bottom: 18px; border-left: 0; border-top: 0; }
  .alt { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 12px; padding: 8px 12px calc(8px + env(safe-area-inset-bottom)); }
  .oranlar { display: flex; flex-wrap: wrap; gap: 4px; }
  .oranlar button { min-height: 44px; padding: 0 12px; border-radius: var(--kose-2); font-size: .875rem; color: var(--yazi-2); }
  .oranlar button[aria-pressed="true"] { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) { .oranlar button[aria-pressed="false"]:hover { background: var(--uzerine); color: var(--yazi); } }
  .araclar { display: flex; margin-left: auto; }
</style>
