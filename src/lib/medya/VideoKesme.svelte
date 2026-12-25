<!--
  Trim strip of the send screen: frames of the video with a handle at each end; the preview follows the handle being moved (also with the arrow keys).
  Gönderme ekranının kesme şeridi: videonun kareleri ve iki uçta birer tutacak; önizleme oynatılan tutacağı izler (ok tuşlarıyla da).
-->
<script lang="ts">
  import type { VideoAyari } from "../durum/medya.svelte";
  import { m, sureYaz } from "./metin";

  let { video = $bindable(), kareler, zaman, sar, tut }: {
    video: VideoAyari;
    kareler: string[];
    /** Where the preview is, s · Önizlemenin yeri, sn */
    zaman: number;
    sar: (sn: number) => void;
    /** A handle was taken: the preview should stop. · Bir tutacak tutuldu: önizleme durmalı. */
    tut: () => void;
  } = $props();

  type Uc = "basla" | "bitis";
  let serit: HTMLDivElement;
  let tutulan: { uc: Uc; ox: number; deger: number; en: number } | null = null;
  const enKisa = $derived(Math.min(1, video.sure));

  function yaz(uc: Uc, sn: number) {
    video[uc] = uc === "basla" ? Math.min(Math.max(0, sn), video.bitis - enKisa) : Math.max(Math.min(video.sure, sn), video.basla + enKisa);
    sar(uc === "basla" ? video.basla : Math.max(video.basla, video.bitis - 0.05));
  }
  function basla(e: PointerEvent, uc: Uc) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    tutulan = { uc, ox: e.clientX, deger: video[uc], en: serit.getBoundingClientRect().width };
    tut();
  }
  function hareket(e: PointerEvent) {
    if (tutulan) yaz(tutulan.uc, tutulan.deger + ((e.clientX - tutulan.ox) / tutulan.en) * video.sure);
  }
  function birak() {
    if (tutulan) sar(video.basla);
    tutulan = null;
  }
  function tus(e: KeyboardEvent, uc: Uc) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    e.stopPropagation();
    tut();
    yaz(uc, video[uc] + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 5 : 1));
  }
</script>

<div class="kesme">
  <div class="serit" bind:this={serit}>
    <div class="kareler">{#each kareler as k, i (i)}<img src={k} alt="" draggable="false" />{/each}</div>
    <div class="secim" style:left="{(video.basla / video.sure) * 100}%" style:right="{(1 - video.bitis / video.sure) * 100}%">
      {#each ["basla", "bitis"] as const as uc (uc)}
        <div
          class="tutac {uc}"
          role="slider"
          tabindex="0"
          aria-label={m(uc === "basla" ? "kesmeTutacBas" : "kesmeTutacSon")}
          aria-valuenow={Math.round(video[uc])}
          aria-valuemin={0}
          aria-valuemax={Math.round(video.sure)}
          aria-valuetext={sureYaz(video[uc])}
          onpointerdown={(e) => basla(e, uc)}
          onpointermove={hareket}
          onpointerup={birak}
          onpointercancel={birak}
          onkeydown={(e) => tus(e, uc)}
        ><i></i></div>
      {/each}
    </div>
    <span class="yer" style:left="{(Math.min(zaman, video.sure) / video.sure) * 100}%"></span>
  </div>
  <span class="sure">{sureYaz(video.bitis - video.basla)}</span>
</div>

<style>
  .kesme { display: flex; align-items: center; gap: 12px; padding: 8px 12px 0; }
  /* Room for the handles at both ends · İki uçtaki tutacaklara yer */
  .serit { position: relative; flex: 1; min-width: 0; height: 48px; margin: 0 14px; border-radius: var(--kose-1); background: var(--yuzey-3); touch-action: none; }
  .kareler { position: absolute; inset: 0; display: flex; overflow: hidden; border-radius: var(--kose-1); opacity: .55; }
  .kareler img { flex: 1 1 0; min-width: 0; height: 100%; object-fit: cover; }
  .secim { position: absolute; top: 0; bottom: 0; border-block: 2px solid var(--vurgu); }
  /* 44px to grab, 14px to see · Tutmak için 44px, görünen 14px */
  .tutac { position: absolute; top: -2px; bottom: -2px; width: 44px; display: grid; place-items: center; touch-action: none; cursor: ew-resize; }
  .tutac i { width: 14px; height: 100%; background: var(--vurgu); }
  .basla { left: -29px; }
  .basla i { border-radius: var(--kose-1) 0 0 var(--kose-1); }
  .bitis { right: -29px; }
  .bitis i { border-radius: 0 var(--kose-1) var(--kose-1) 0; }
  .yer { position: absolute; top: -4px; bottom: -4px; width: 2px; background: var(--yazi); pointer-events: none; }
  .sure { flex: none; min-width: 2.5rem; text-align: right; font-size: .8125rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
</style>
