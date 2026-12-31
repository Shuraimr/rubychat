<!--
  Wide start page, while no chat is open: four ways on and one tip at a time. The chats themselves stand in the list on the left, so
  they are not shown a second time here. On a short window the tip goes first, then the scenery keeps only its foot.
  Geniş başlangıç sayfası, açık sohbet yokken: devam etmenin dört yolu ve her seferinde tek ipucu. Sohbetlerin kendisi soldaki listede
  durur, burada ikinci kez gösterilmez. Alçak pencerede önce ipucu çekilir.
-->
<script lang="ts">
  import { donanim } from "../durum/donanim.svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { saat } from "../durum/saat.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { t, type Anahtar } from "../i18n";
  import { oturum } from "../durum/oturum.svelte";
  import { vakit } from "../selam";
  import { klavye } from "../klavyeKisayol.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import Parcaciklar from "./Parcaciklar.svelte";
  import KartManzarasi from "./KartManzarasi.svelte";
  import Maskot from "./Maskot.svelte";

  const YOLLAR: { ad: Anahtar; ikon: IkonAdi; tus?: string; ac: () => void }[] = [
    { ad: "basla.yeni", ikon: "kalem", ac: () => { duzen.listeGoster(); klavye.yeniSohbetBekleyen = true; } },
    { ad: "basla.ara", ikon: "ara", tus: "Ctrl Space", ac: () => (klavye.palet = true) },
    { ad: "ray.kesfet", ikon: "pusula", ac: () => gezinme.sekmeSec("kesfet") },
    { ad: "basla.kisayol", ikon: "klavye", tus: "?", ac: () => (klavye.yardim = true) },
  ];
  const IPUCLARI: Anahtar[] = ["basla.ipucu1", "basla.ipucu2", "basla.ipucu3", "basla.ipucu4", "basla.ipucu5"];
  // A different one on each visit; it never changes by itself while being read · Her gelişte başkası; okunurken kendiliğinden değişmez
  let sira = $state(Math.floor(Math.random() * IPUCLARI.length));

  // The raccoon greets by the clock · Rakun saate göre selam verir
  const simdi = $derived(vakit(saat.simdi));
  const ad = $derived(oturum.profil?.ad?.trim() || (oturum.ben?.kullaniciId ?? "").replace(/^@/, "").split(":")[0]);
  const soz = Math.random() < 0.5 ? 1 : 2;
  const selam = $derived(t(`selam.${simdi}`, { ad }));
  const cumle = $derived(t(`selam.${simdi}${soz}`));
  const manzarali = $derived(tercihler.d.surumManzarasi);
</script>

<div class="basla" class:manzarali>
  {#if manzarali}
    <KartManzarasi sayfa rakun />
    <Parcaciklar p={ayarDosyasi.tema?.parcacik} arkada />
    <p class="balon"><strong>{selam}</strong><span>{cumle}</span></p>
    <h2>{t("oda.sec")}</h2>
  {:else}
    <Maskot poz="selam" boyut={104} />
    <div class="selam"><h2>{selam}</h2><p>{cumle}</p></div>
  {/if}
  <div class="yollar">
    {#each YOLLAR.filter((y) => donanim.var || y.ad !== "basla.kisayol") as y (y.ad)}
      <button type="button" onclick={y.ac}>
        <Ikon ad={y.ikon} boyut={20} />
        <span>{t(y.ad)}</span>
        {#if y.tus}<kbd>{y.tus}</kbd>{/if}
      </button>
    {/each}
  </div>
  <p class="ipucu">
    <span aria-live="polite"><b>{t("basla.ipucu")}</b> {t(IPUCLARI[sira])}</span>
    <button type="button" class="kucuk-hedef" aria-label={t("basla.ipucuSonraki")} title={t("basla.ipucuSonraki")} onclick={() => (sira = (sira + 1) % IPUCLARI.length)}><Ikon ad="sagOk" boyut={18} /></button>
  </p>
</div>

<style>
  .basla { container-type: size; position: relative; isolation: isolate; flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1rem; padding: 1.5rem; }
  /* The scene's own height, see KartManzarasi; the bubble stands on the raccoon's head · Sahnenin kendi boyu, bkz. KartManzarasi; balon rakunun başının üstünde durur */
  .manzarali { --sahne: clamp(9rem, 38vh, 22rem); padding-bottom: calc(var(--sahne) * .66 + 7.5rem); }
  .balon { position: absolute; bottom: calc(var(--sahne) * .63 + .75rem); left: 26%; max-width: min(16rem, 66%); display: grid; gap: .125rem; padding: .75rem 1rem; border-radius: var(--kose-3) var(--kose-3) var(--kose-3) .25rem; background: var(--yuzey-2); color: var(--yazi); }
  .balon strong { font-family: var(--baslik-tipi); font-size: 1.125rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .balon span { text-wrap: balance; }
  .balon span, .selam p { font-size: .9375rem; line-height: 1.4; color: var(--yazi-2); }
  .selam { display: grid; gap: .25rem; text-align: center; overflow-wrap: anywhere; }
  h2 { font-size: 1.25rem; font-weight: 600; }
  .yollar { width: min(28rem, 100%); display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
  .yollar button { display: flex; align-items: center; gap: .625rem; min-height: 3rem; padding: 0 .875rem; border-radius: var(--kose-2); background: var(--yuzey-2); color: var(--yazi); font-size: .9375rem; font-weight: 600; text-align: start; }
  .yollar button > :global(svg) { color: var(--vurgu); }
  .yollar span { flex: 1; min-width: 0; }
  kbd { flex: none; font-size: .75rem; font-weight: 500; color: var(--yazi-2); }
  @media (hover: hover) { .yollar button:hover { background: var(--uzerine-zemin); } .ipucu button:hover { color: var(--yazi); } }
  .ipucu { display: flex; align-items: center; gap: .25rem; max-width: min(28rem, 100%); font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .ipucu b { font-weight: 600; color: var(--yazi); }
  .ipucu button { flex: none; display: inline-flex; padding: .25rem; border-radius: var(--kose-1); color: var(--yazi-2); }
  /* Heights here are what is left above the scene and the bubble · Buradaki boylar, sahne ve balonun üstünde kalan yerdir */
  @container (max-height: 13rem) { .ipucu { display: none; } }
  @container (max-height: 9.5rem) { .balon { display: none; } }
  @container (max-width: 26rem) { .yollar { grid-template-columns: minmax(0, 1fr); } kbd { display: none; } }
</style>
