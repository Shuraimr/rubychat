<!--
  The files waiting in the message box: small pictures over the text, the chat stays in sight. A tap opens one in the editor
  (medya/MedyaAkisi.svelte), ✕ takes it out. One quality for the whole message is chosen here, under the pictures; what stands in the way of sending is said here in one line, not in a window.
  Yazı kutusunda bekleyen dosyalar: yazının üstünde küçük resimler, sohbet görünür kalır. Dokununca düzenleyicide açılır
  (medya/MedyaAkisi.svelte), ✕ çıkarır. Bütün mesaj için tek kalite burada, resimlerin altında seçilir; göndermenin önünde ne duruyorsa pencerede değil burada tek satırda söylenir.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { duzenlenebilirMi, gonderEkrani, type Tepsi } from "../durum/gonderEkrani.svelte";
  import { medya } from "../durum/medya.svelte";
  import { menuCik, menuGir } from "../gecis";
  import { katmanAc } from "../medya/katman";
  import { boyutYaz, m, sureYaz, type MetinAnahtari } from "../medya/metin";
  import { duzenlendiMi, type MedyaKalitesi } from "../medya/resim";
  import Ikon from "./Ikon.svelte";

  let { tepsi, ustveriSor, yineDeGonder }: { tepsi: Tepsi; ustveriSor: boolean; yineDeGonder: () => void } = $props();

  let serit: HTMLDivElement;
  const sayi = $derived(tepsi.ogeler.length);
  // The newest one is the one just added: show it. · En yenisi az önce eklenendir: görünsün.
  $effect(() => {
    void sayi;
    serit.scrollLeft = serit.scrollWidth;
  });
  // ---- One quality for everything in this message · Bu mesajdaki her şey için tek kalite ----
  const KALITELER: [MedyaKalitesi, MetinAnahtari][] = [["dusuk", "kaliteDusuk"], ["standart", "kaliteStandart"], ["yuksek", "kaliteYuksek"], ["orijinal", "kaliteOrijinal"]];
  // Documents have no quality, and neither does a video where nothing can write it anew. · Belgenin kalitesi olmaz; yeniden yazılamadığı yerde videonun da.
  const kaliteOlur = $derived(tepsi.ogeler.some((o) => duzenlenebilirMi(o) || (!!o.video && medya.yetenek.videoSikistirma)));
  function boyutMetni(k: MedyaKalitesi) {
    const boyut = boyutYaz(tepsi.ogeler.reduce((toplam, o) => toplam + tepsi.boyut(o, k), 0));
    return k === "orijinal" && !tepsi.ogeler.some((o) => duzenlendiMi(o.duz)) ? boyut : m("tahmini", { boyut });
  }
  let menuAcik = $state(false);
  let katman: ReturnType<typeof katmanAc> | undefined;
  function menuDegistir() {
    if (menuAcik) return katman?.kapat();
    menuAcik = true;
    katman = katmanAc("kalite", () => (menuAcik = false));
  }
  onDestroy(() => katman?.birak());

  function duzenle(i: number) {
    tepsi.secili = i;
    gonderEkrani.duzenlenen = tepsi;
  }
</script>

<div class="tepsi">
  <div class="serit" role="list" aria-label={m("secili", { n: sayi })} bind:this={serit}>
    {#each tepsi.ogeler as o, i (o.id)}
      {@const kucuk = o.kucukUrl ?? o.kareler[0]}
      <div class="oge" role="listitem">
        <button type="button" class="kare" class:dosya={o.incelendi && !kucuk} onclick={() => duzenle(i)} aria-label={o.dosya.name} title={o.dosya.name}>
          {#if kucuk}
            <img src={kucuk} alt="" draggable="false" />
            {#if o.video}<span class="sure"><Ikon ad="oynat" boyut={12} />{sureYaz(o.video.bitis - o.video.basla)}</span>{/if}
          {:else if !o.incelendi}
            <i class="yuklenme kucuk"></i>
          {:else}
            <Ikon ad={o.tur === "video" ? "oynat" : "dosya"} boyut={22} />
            <span class="ad"><b>{o.dosya.name}</b><small>{boyutYaz(o.dosya.size)}</small></span>
          {/if}
        </button>
        <button type="button" class="cikar" onclick={() => tepsi.kaldir(i)} aria-label="{m('kaldir')}: {o.dosya.name}" title={m("kaldir")}><Ikon ad="kapat" boyut={14} /></button>
      </div>
    {/each}
    {#if tepsi.bekleniyor !== null}
      <span class="kare dosya" role="status"><i class="yuklenme kucuk"></i>{#if tepsi.bekleniyor}<span class="ad"><b>{m("paketleniyor", { ad: tepsi.bekleniyor })}</b></span>{/if}</span>
    {/if}
  </div>
  {#if kaliteOlur}
    <div class="kalite-yer">
      <button type="button" class="kalite" onmousedown={(e) => e.preventDefault()} onclick={menuDegistir} aria-expanded={menuAcik} aria-haspopup="menu" aria-label="{m('kalite')}: {m(KALITELER.find(([k]) => k === tepsi.kalite)![1])}">
        <b>{m(KALITELER.find(([k]) => k === tepsi.kalite)![1])}</b><span>{boyutMetni(tepsi.kalite)}</span><Ikon ad="asagiOk" boyut={16} />
      </button>
      {#if menuAcik}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
        <div class="menu-disi" onmousedown={(e) => e.preventDefault()} onclick={menuDegistir}></div>
        <div class="menu" role="menu" aria-label={m("kalite")} style:transform-origin="left bottom" in:menuGir|global out:menuCik|global>
          {#each KALITELER as [k, ad] (k)}
            <button type="button" role="menuitemradio" aria-checked={tepsi.kalite === k} onmousedown={(e) => e.preventDefault()} onclick={() => { tepsi.kalite = k; menuDegistir(); }}><b>{m(ad)}</b><span>{boyutMetni(k)}</span></button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
  {#if tepsi.sinirAsiyor}
    <div class="uyari" role="alert">
      <span>{m("orijinalSinirAsiyor", { mb: Math.max(1, Math.round(medya.yuklemeSiniri / 1_048_576)) })}</span>
      <button type="button" class="buton tonlu kucuk" onclick={() => (tepsi.kalite = "standart")}>{m("sigdir")}</button>
    </div>
  {:else if ustveriSor}
    <div class="uyari" role="alert">
      <span>{m("ustveriSilinemediMetin")}</span>
      <button type="button" class="buton tonlu kucuk" onclick={yineDeGonder}>{m("yineDeGonder")}</button>
    </div>
  {/if}
</div>

<style>
  .tepsi { flex: 1 0 100%; min-width: 0; font-size: 1rem; }
  .serit { display: flex; gap: 10px; padding: 12px 12px 2px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; }
  .oge { position: relative; flex: none; animation: gel var(--sure-hizli) linear; }
  @keyframes gel { from { opacity: 0; } }
  .kare { position: relative; flex: none; width: 72px; height: 72px; display: grid; place-items: center; overflow: hidden; border-radius: var(--kose-2); background: color-mix(in srgb, var(--yazi) 8%, transparent); color: var(--yazi-2); }
  .kare img { width: 100%; height: 100%; object-fit: cover; }
  .kare.dosya { width: auto; min-width: 72px; max-width: 14rem; padding: 0 14px; display: flex; align-items: center; justify-content: center; gap: 10px; }
  .ad { min-width: 0; display: grid; text-align: left; }
  .ad b, .ad small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ad b { font-size: .875rem; font-weight: 500; color: var(--yazi); }
  .ad small { font-size: .75rem; }
  .sure { position: absolute; left: 4px; bottom: 4px; display: inline-flex; align-items: center; gap: 2px; padding: 1px 5px 1px 3px; border-radius: var(--kose-0); background: color-mix(in srgb, var(--zemin) 80%, transparent); color: var(--yazi); font-size: .6875rem; font-variant-numeric: tabular-nums; }
  /* On the corner; the finger's 44px reach mostly outwards, so the middle of the picture still opens it. · Köşede; parmağın 44px'i daha çok dışa uzanır, resmin ortası yine onu açar. */
  .cikar { position: absolute; top: -7px; right: -7px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: var(--yazi); color: var(--zemin); --odak-renk: var(--vurgu); }
  .cikar::before { content: ""; position: absolute; inset: -8px -6px -12px -14px; }
  @media (hover: hover) { .kare:not([role]):hover img { opacity: .86; } }
  .kalite-yer { position: relative; display: flex; padding: 4px 6px 0; }
  .kalite { position: relative; display: flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 8px; border-radius: var(--kose-1); font-size: .8125rem; font-variant-numeric: tabular-nums; color: var(--yazi-2); }
  .kalite::before { content: ""; position: absolute; inset: -2px 0 -10px; }
  .kalite b, .menu b { font-weight: 600; color: var(--yazi); }
  .kalite[aria-expanded="true"] { background: var(--basili); }
  .menu-disi { position: fixed; inset: 0; z-index: 3; }
  .menu { position: absolute; left: 6px; bottom: calc(100% + 2px); z-index: 4; min-width: 14rem; padding: 6px; border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent); border-radius: var(--kose-3); background: var(--menu-zemin); -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none); box-shadow: var(--kat-2); }
  .menu button { width: 100%; min-height: 44px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; gap: 24px; border-radius: var(--kose-2); font-size: .875rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .menu button[aria-checked="true"], .menu button[aria-checked="true"] b { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) { .kalite[aria-expanded="false"]:hover, .menu button[aria-checked="false"]:hover { background: var(--uzerine); } }
  .uyari { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 12px 0 14px; font-size: .8125rem; line-height: 1.4; color: var(--bekliyor); }
  .uyari .buton { flex: none; }
</style>
