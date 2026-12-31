<!--
  Draws a lazily loaded screen (src/lib/tembel.ts). Already loaded: drawn at once, in the same frame. Not yet: the skeleton that mimics
  the screen is shown (YouTube style) and the real screen fades in over it when its file arrives. A failed load offers "try again".
  Tembel yüklenen bir ekranı çizer (src/lib/tembel.ts). Zaten yüklüyse: hemen, aynı karede çizilir. Değilse: ekranı taklit eden iskelet
  gösterilir (YouTube tarzı) ve dosyası gelince gerçek ekran onun yerine solarak gelir. Yükleme başarısız olursa "yeniden dene" sunar.
-->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { t } from "../i18n";
  import { tembelHazir, tembelYukle, type TembelAd } from "../tembel";

  let { ad, iskelet, ...props }: { ad: TembelAd; iskelet?: Snippet; [k: string]: unknown } = $props();

  // svelte-ignore state_referenced_locally (the starting value only; the effect below follows `ad`)
  let modul = $state(tembelHazir(ad));
  let hata = $state(false);
  // Fade only when the skeleton was really on screen; a ready module appears without any animation. · Yalnızca iskelet gerçekten ekrandaysa sol; hazır modül animasyonsuz belirir.
  let soldur = $state(false);

  $effect(() => {
    const a = ad;
    const m = tembelHazir(a);
    if (m) {
      modul = m;
      return;
    }
    let gecerli = true;
    modul = undefined;
    soldur = true;
    hata = false;
    tembelYukle(a).then(
      (y) => gecerli && (modul = y),
      () => gecerli && (hata = true),
    );
    return () => (gecerli = false);
  });

  function tekrar() {
    hata = false;
    tembelYukle(ad).then((y) => (modul = y), () => (hata = true));
  }
</script>

{#if modul}
  {@const Bilesen = modul.default}
  {#if soldur}
    <div class="tembel-belir"><Bilesen {...props} /></div>
  {:else}
    <Bilesen {...props} />
  {/if}
{:else if hata}
  <div class="tembel-hata" role="alert">
    <p>{t("tembel.hata")}</p>
    <button type="button" class="buton tonlu" onclick={tekrar}>{t("eylem.yenidenDene")}</button>
  </div>
{:else if iskelet}
  {@render iskelet()}
{/if}

<style>
  /* `display: contents` keeps the screen's own layout (flex children, full height) exactly as without the wrapper. */
  /* `display: contents` ekranın kendi düzenini (flex çocukları, tam yükseklik) sarmalayıcı yokmuş gibi korur. */
  /* `backwards`, never `both`: an opacity animation that goes on holding its end cuts the blur of everything inside it off from what lies behind. */
  /* `both` değil `backwards`: sonunu tutmayı sürdüren opaklık animasyonu, içindeki her şeyin bulanıklığını arkadakinden koparır. */
  .tembel-belir { display: contents; }
  .tembel-belir > :global(*) { animation: tembel-belir var(--sure-hizli) var(--egri-ac) backwards; }
  :global(:root[data-bulanik]) .tembel-belir > :global(*) { animation: none; }
  @keyframes tembel-belir { from { opacity: 0; } }
  .tembel-hata { display: grid; justify-items: center; gap: 12px; padding: 48px 16px; text-align: center; color: var(--yazi-2); }
</style>
