<!--
  Editor of one waiting file: crop, rotate, trim, mute. It opens only when a file in the message box is tapped; the quality, writing and sending
  stay in the message box (bilesenler/EkTepsisi.svelte). Full screen on a phone, a card over the chat elsewhere. Every change counts at once.
  Bekleyen tek dosyanın düzenleyicisi: kırp, döndür, kes, sessiz. Yalnızca yazı kutusundaki dosyaya dokununca açılır; kalite, yazmak ve göndermek
  yazı kutusunda kalır (bilesenler/EkTepsisi.svelte). Telefonda tam ekran, ötekilerde sohbetin üstünde bir kart. Her değişiklik hemen geçerlidir.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { duzenlenebilirMi, gonderEkrani, type Tepsi } from "../durum/gonderEkrani.svelte";
  import { medya } from "../durum/medya.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { katmanAc } from "./katman";
  import Kirpma from "./Kirpma.svelte";
  import { boyutYaz, m, sureYaz, type MetinAnahtari } from "./metin";
  import Oynatici from "./Oynatici.svelte";
  import { sesDosyasiMi } from "./oynatici";
  import { duzenlendiMi, type Duzenleme, type MedyaKalitesi } from "./resim";
  import VideoKesme from "./VideoKesme.svelte";

  type Katman = ReturnType<typeof katmanAc>;


  /** Kept for the closing motion, when the store has already let it go · Depo onu bıraktıktan sonraki kapanış hareketi için tutulur */
  const ekran = gonderEkrani.duzenlenen as Tepsi;
  const kapat = () => (gonderEkrani.duzenlenen = null);

  let oynatici = $state<{ sar: (sn: number) => void; duraklat: () => void }>();
  let zaman = $state(0);
  // What stands over the screen; each one is a layer of its own, so back and Escape close only that. · Ekranın üstünde duranlar; her biri ayrı katmandır, geri ve Escape yalnızca onu kapatır.
  let ustte = $state<"kirp" | null>(null);
  let ustKatman: Katman | undefined;

  const oge = $derived(ekran.secilen);
  const v = $derived(oge?.video ?? null);
  const kodlayici = $derived(medya.yetenek.videoSikistirma);
  const not = $derived.by(() => {
    if (!oge?.incelendi || oge.tur === "dosya") return "";
    if (ekran.ustverisiKalir(oge)) return m("ustveriSilinemediNot");
    if (oge.tur === "video" ? !v || !kodlayici : !duzenlenebilirMi(oge)) return m("duzenlenemez");
    return "";
  });

  function ustAc(hangi: typeof ustte) {
    ustKatman?.birak();
    ustte = hangi;
    ustKatman = katmanAc(`medya-${hangi}`, () => {
      ustte = null;
      ustKatman = undefined;
    });
  }
  const ustKapat = () => ustKatman?.kapat();

  onMount(() => {
    const katman = katmanAc("medya-akis", kapat);
    return () => {
      ustKatman?.birak();
      katman.birak();
    };
  });

  function kirpildi(d: Duzenleme) {
    if (oge) {
      oge.duz = d;
      void ekran.yenidenCiz(oge);
    }
    ustKapat();
  }
  function sec(i: number) {
    ekran.secili = i;
    zaman = ekran.ogeler[i]?.video?.basla ?? 0;
  }
  function tus(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || ustte || e.ctrlKey || e.altKey || e.metaKey) return;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && ekran.ogeler.length > 1 && !(e.target as HTMLElement).closest("[role='slider']")) {
      e.preventDefault();
      sec(Math.min(ekran.ogeler.length - 1, Math.max(0, ekran.secili + (e.key === "ArrowLeft" ? -1 : 1))));
    }
  }
</script>

<svelte:window onkeydown={tus} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<div class="akis" role="dialog" tabindex="-1" aria-modal="true" aria-label={oge?.dosya.name} data-gonder-ekrani in:perdeGir|global out:perdeCik|global onclick={(e) => e.target === e.currentTarget && kapat()}>
  <div class="kart" in:menuGir|global out:menuCik|global>
    {#if ustte === "kirp" && oge}
      <Kirpma dosya={oge.dosya} duz={oge.duz} onbitti={kirpildi} oniptal={ustKapat} />
    {:else}
      <header>
        <strong dir="auto">{oge?.dosya.name ?? ""}</strong>
        {#if oge && duzenlenebilirMi(oge)}
          <button type="button" class="simge-dugme" onclick={() => ustAc("kirp")} aria-label={m("kirp")} title={m("kirp")}><Ikon ad="kirp" /></button>
          <button type="button" class="simge-dugme" onclick={() => ekran.dondur(oge)} aria-label={m("dondur")} title={m("dondur")}><Ikon ad="yenile" /></button>
        {:else if v && kodlayici}
          <button type="button" class="simge-dugme" onclick={() => (v.sessiz = !v.sessiz)} aria-pressed={v.sessiz} aria-label={m(v.sessiz ? "sesAc" : "sesKapat")} title={m(v.sessiz ? "sesAc" : "sesKapat")}><Ikon ad={v.sessiz ? "sesYok" : "hoparlor"} /></button>
        {/if}
        {#if oge}
          <button type="button" class="simge-dugme" onclick={() => ekran.kaldir(ekran.secili)} aria-label={m("kaldir")} title={m("kaldir")}><Ikon ad="cop" /></button>
        {/if}
      </header>

      <div class="sahne">
        {#if oge?.tur === "resim" && (oge.boyut || !oge.incelendi)}
          <img src={oge.onizlemeUrl} alt={oge.dosya.name} decoding="async" draggable="false" />
        {:else if oge && v}
          {#key oge.id}
            <div class="video">
              <!-- Android draws no frame before the first play, so the small picture stands in · Android ilk oynatmadan önce kare çizmez; yerinde küçük resim durur -->
              <Oynatici bind:this={oynatici} tur="video" kip="onizleme" src={oge.url} poster={oge.kucukUrl} dosyaAdi={oge.dosya.name} sureBilgisi={v.sure} anahtar={String(oge.id)} zorlaSessiz={v.sessiz} basla={v.basla} bitis={v.bitis} onZaman={(z) => (zaman = z)} />
            </div>
          {/key}
        {:else if oge && sesDosyasiMi(oge.mime, oge.dosya.name)}
          {#key oge.id}<Oynatici tur="ses" kip="onizleme" src={oge.url} dosyaAdi={oge.dosya.name} anahtar={String(oge.id)} />{/key}
        {:else if oge}
          <div class="dosya">
            <Ikon ad={oge.tur === "video" ? "oynat" : "dosya"} boyut={40} />
            <strong dir="auto">{oge.dosya.name}</strong>
            <span>{boyutYaz(oge.dosya.size)}</span>
          </div>
        {/if}
      </div>

      <div class="alt" data-alt-cubuk>
        {#if not}<p class="not">{not}</p>{/if}
        {#if oge?.video && oge.video.sure > 0 && kodlayici}
          <VideoKesme bind:video={oge.video} kareler={oge.kareler} {zaman} tut={() => oynatici?.duraklat()} sar={(sn) => { zaman = sn; oynatici?.sar(sn); }} />
        {/if}
        {#if oge}
          <div class="satir">
            <div class="serit" role="listbox" aria-label={m("secili", { n: ekran.ogeler.length })}>
              {#if ekran.ogeler.length > 1}
                {#each ekran.ogeler as o, i (o.id)}
                  <button type="button" class="kare" role="option" aria-selected={i === ekran.secili} onclick={() => sec(i)} aria-label={o.dosya.name} title={o.dosya.name}>
                    {#if o.kucukUrl || o.kareler[0]}<img src={o.kucukUrl ?? o.kareler[0]} alt="" draggable="false" />{:else if o.incelendi}<Ikon ad={o.tur === "video" ? "oynat" : "dosya"} boyut={20} />{/if}
                    {#if o.video}<span>{sureYaz(o.video.bitis - o.video.basla)}</span>{/if}
                  </button>
                {/each}
              {/if}
            </div>
            <button type="button" class="buton birincil kucuk bitti" onclick={kapat}>{m("bitti")}</button>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

<style>
  .akis { --akis-zemin: var(--zemin); position: fixed; inset: 0; z-index: 150; display: grid; color: var(--yazi); }
  .kart { min-height: 0; min-width: 0; display: flex; flex-direction: column; overflow: hidden; padding: 0 var(--pay-sag) 0 var(--pay-sol); background: var(--akis-zemin); }
  header { display: flex; align-items: center; gap: 4px; min-height: 60px; padding: calc(8px + env(safe-area-inset-top)) 8px 8px 16px; }
  header strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  header .simge-dugme[aria-pressed="true"] { color: var(--vurgu); }

  /* The one cell is exactly as big as the free space: only then "at most 100% high" means something, and a tall picture is shown whole.
     Tek hücre boş alan kadardır: "en fazla %100 yükseklik" ancak o zaman bir anlam taşır ve uzun resim bütün görünür. */
  .sahne { position: relative; flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: 8px; background: var(--zemin); }
  .sahne > img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: var(--kose-1); }
  .video { width: 100%; height: 100%; min-height: 0; }
  .dosya { display: grid; justify-items: center; gap: 8px; max-width: 24rem; padding: 16px; text-align: center; overflow-wrap: anywhere; color: var(--yazi-2); }
  .dosya strong { color: var(--yazi); font-weight: 600; }
  .dosya span { font-size: .875rem; }
  .not { margin: 0; color: var(--yazi-2); font-size: .8125rem; line-height: 1.4; }

  .alt { display: flex; flex-direction: column; gap: 8px; padding: 8px 12px calc(10px + env(safe-area-inset-bottom)); }
  .satir { position: relative; display: flex; align-items: center; gap: 6px; }
  .serit { flex: 0 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .kare { position: relative; flex: none; width: 48px; height: 48px; display: grid; place-items: center; overflow: hidden; border-radius: var(--kose-1); background: var(--yuzey-3); color: var(--yazi-2); }
  .kare img { width: 100%; height: 100%; object-fit: cover; }
  .kare[aria-selected="true"] { outline: 2px solid var(--vurgu); }
  .kare[aria-selected="false"] img { opacity: .62; }
  .kare span { position: absolute; right: 2px; bottom: 2px; padding: 0 4px; border-radius: var(--kose-0); background: color-mix(in srgb, var(--zemin) 80%, transparent); color: var(--yazi); font-size: .625rem; font-variant-numeric: tabular-nums; }
  .bitti { flex: none; margin-left: auto; }
  @media (hover: hover) {
    .kare[aria-selected="false"]:hover img { opacity: 1; }
  }
  /* Room beside it: a card, and the chat stays in sight behind. · Yanında yer varsa: bir kart; sohbet arkasında görünür kalır. */
  @media (min-width: 768px) and (min-height: 501px) {
    .akis { --akis-zemin: var(--kart-zemin); place-items: center; padding: 24px; background: var(--perde-renk); }
    .kart { width: min(42rem, 100%); height: min(36rem, 100%); padding: 0; border-radius: var(--kose-4); box-shadow: var(--kat-2); }
  }
  /* A landscape phone is too low for three rows: the picture on the left, everything else beside it. · Yatay telefon üç satır için fazla alçak: resim solda, gerisi yanında. */
  :global(:root[data-sekil="yatay"]) .kart { display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) min(22rem, 46%); }
  :global(:root[data-sekil="yatay"]) .sahne { grid-area: 1 / 1 / -1 / 2; }
  :global(:root[data-sekil="yatay"]) header { grid-area: 1 / 2; }
  :global(:root[data-sekil="yatay"]) .alt { grid-area: 2 / 2; justify-content: flex-end; }
</style>
