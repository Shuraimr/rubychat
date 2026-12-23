<!--
  Folder of the compact strip: the latest chats right under "Sohbetler", in one quiet tray that the small arrow opens and closes (the
  choice is remembered). Which chats and in what order: see `klasorSec`. While closed, the count on "Sohbetler" still says what is unread.
  Kompakt şeridin klasörü: son sohbetler hemen "Sohbetler"in altında, küçük okun açıp kapattığı tek bir sessiz tepside (seçim hatırlanır).
  Hangi sohbetler, hangi sırayla: bkz. `klasorSec`. Kapalıyken neyin okunmadığını yine "Sohbetler"in üstündeki sayı söyler.
-->
<script lang="ts">
  import { tick, untrack } from "svelte";
  import { duzen } from "../durum/duzen.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { klasorSec, odalar } from "../durum/odalar.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { waapiOynat } from "../gecis";
  import { egri, sureMs } from "../hareket";
  import { t } from "../i18n";
  import Avatar from "./Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Ikon from "./Ikon.svelte";
  import OkunmamisRozeti from "./OkunmamisRozeti.svelte";

  let {
    adet,
    gizli = false,
  }: {
    /** The full chat list stands right beside the strip: the same chats are not shown twice · Tam sohbet listesi şeridin hemen yanında: aynı sohbetler iki kez gösterilmez */
    gizli?: boolean;
    /** How many chats fit on the strip · Şeride kaç sohbet sığar */
    adet: number;
  } = $props();

  let kap: HTMLElement | undefined = $state();
  const acik = $derived(tercihler.d.sohbetKlasoru);
  const sohbetVar = $derived(odalar.liste.some((o) => !o.davet && !o.alan));
  const sohbetler = $derived(acik ? klasorSec(odalar.liste, gezinme.acikOdaId, adet) : []);

  function odaSec(id: string) {
    duzen.cekmeceKapat();
    // Leave Explore when picking a recent chat so the room column shows it right away.
    // Son odalardan birini seçince Keşfet'ten çık; oda sütunu hemen odayı göstersin.
    // The settings cover the room's half, so choosing a room leaves them too. · Ayarlar oda yarısını örter; oda seçmek onlardan da çıkarır.
    gezinme.odaAc(id, gezinme.sekme !== "kesfet" && gezinme.sekme !== "ben");
  }

  // The buttons below slide to their new places instead of jumping. Only `transform` moves: the page is laid out once.
  // Alttaki düğmeler yeni yerlerine sıçramak yerine kayar. Yalnızca `transform` oynar: sayfa bir kez dizilir.
  async function kaydir(degistir?: () => void) {
    const alttakiler: HTMLElement[] = [];
    for (let e = kap?.nextElementSibling; e; e = e.nextElementSibling) alttakiler.push(e as HTMLElement);
    const onceki = alttakiler.map((e) => e.getBoundingClientRect().top);
    degistir?.();
    await tick();
    const sure = sureMs("--sure-orta");
    if (sure <= 0) return;
    // A slide that is still running would falsify the new places · Hâlâ süren kayma yeni yerleri yanlış gösterirdi
    for (const e of alttakiler) for (const a of e.getAnimations()) a.cancel();
    const fark = alttakiler.map((e, i) => onceki[i] - e.getBoundingClientRect().top);
    alttakiler.forEach((e, i) => {
      if (Math.abs(fark[i]) < 1) return;
      waapiOynat(e, [{ transform: `translate3d(0, ${fark[i]}px, 0)` }, { transform: "none" }], { duration: sure, easing: egri("--egri-ac"), fill: "backwards" }, "transform");
    });
  }

  const degis = () => kaydir(() => tercihler.yaz("sohbetKlasoru", !acik));
  // Runs before the page changes, so the old places can still be read · Sayfa değişmeden önce çalışır; eski yerler hâlâ okunabilir
  let oncekiGizli: boolean | null = null;
  $effect.pre(() => {
    const g = gizli;
    if (oncekiGizli !== null && oncekiGizli !== g) untrack(() => void kaydir());
    oncekiGizli = g;
  });

  function tepsiGir(node: Element) {
    const el = node as HTMLElement;
    el.style.position = el.style.top = el.style.left = "";
    const sure = sureMs("--sure-orta");
    if (sure > 0) waapiOynat(node, [{ transform: "translate3d(0, -10px, 0) scale(.96)", opacity: 0 }, { opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }], { duration: sure, easing: egri("--egri-ac"), fill: "backwards" }, "transform, opacity");
    return { duration: sure };
  }
  function tepsiCik(node: Element) {
    const el = node as HTMLElement;
    const sure = sureMs("--sure-cikis");
    if (sure > 0) {
      // Out of the flow at once, so what stands below can start sliding up while the tray fades.
      // Hemen akıştan çıkar; altındakiler tepsi solarken yukarı kaymaya başlayabilsin.
      const [ust, sol] = [el.offsetTop, el.offsetLeft];
      el.style.position = "absolute";
      el.style.top = `${ust}px`;
      el.style.left = `${sol}px`;
      waapiOynat(node, [{ transform: "none", opacity: 1 }, { transform: "translate3d(0, -8px, 0) scale(.97)", opacity: 0 }], { duration: sure, easing: "linear", fill: "forwards" }, "transform, opacity");
    }
    return { duration: sure };
  }
</script>

{#if sohbetVar}
  <div class="klasor" class:gizli bind:this={kap}>
    <button
      class="ac"
      type="button"
      aria-label={t(acik ? "serit.klasorKapat" : "serit.klasorAc")}
      title={t(acik ? "serit.klasorKapat" : "serit.klasorAc")}
      aria-expanded={acik}
      aria-controls="serit-klasoru"
      onclick={degis}
    >
      <span class="ok" class:acik><Ikon ad="asagiOk" boyut={16} /></span>
    </button>
    {#if acik}
      <div class="tepsi" id="serit-klasoru" role="group" aria-label={t("serit.klasor")} in:tepsiGir out:tepsiCik>
        {#each sohbetler as o (o.id)}
          <button
            class="oda"
            class:secili={gezinme.acikOdaId === o.id}
            type="button"
            title={o.ad}
            aria-label={o.okunmamis > 0 ? `${o.ad}, ${t("sohbetler.okunmamisSayi", { n: o.okunmamis })}` : o.ad}
            aria-current={gezinme.acikOdaId === o.id ? "page" : undefined}
            onclick={() => odaSec(o.id)}
          >
            <Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={36} anahtar={sohbetRenk(o)} />
            <span class="oda-rozet"><OkunmamisRozeti oda={o} /></span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
{/if}

<style>
  .klasor.gizli { display: none; }
  .klasor {
    position: relative;
    flex: none;
    width: 100%;
    display: grid;
    justify-items: center;
    gap: 2px;
    /* The arrow belongs to the word above it · Ok, üstündeki söze aittir */
    margin-top: -4px;
  }
  .ac {
    position: relative;
    width: 44px;
    height: 22px;
    border-radius: 11px;
    display: grid;
    place-items: center;
    color: var(--yazi-2);
  }
  /* Easier to hit than it looks · Göründüğünden kolay basılır */
  .ac::before { content: ""; position: absolute; inset: -2px -14px -6px; }
  @media (hover: hover) { .ac:hover { background: var(--uzerine); color: var(--yazi); } }
  .ac:active { background: var(--basili); }
  .ok { display: inline-flex; transition: transform var(--sure-orta) var(--egri-ac); }
  .ok.acik { transform: rotate(180deg); }

  .tepsi {
    display: grid;
    gap: 2px;
    padding: 4px;
    border-radius: .75rem;
    background: var(--yuzey-2);
  }
  .oda {
    contain: layout style;
    position: relative;
    width: 44px;
    height: 44px;
    border-radius: 14px;
    display: grid;
    place-items: center;
  }
  /* Fixed size: a large text setting must not burst the 76px strip · Sabit boy: büyük yazı ayarı 76px şeridi taşırmasın */
  .oda :global(.avatar) {
    width: 36px !important;
    height: 36px !important;
    border-radius: 10px !important;
    font-size: 15px !important;
  }
  @media (hover: hover) { .oda:hover { background: var(--uzerine); } }
  .oda:active { background: var(--basili); }
  .oda.secili { background: var(--ton); }
  /* The open chat also has its mark on the strip's edge · Açık sohbetin şeridin kenarında da işareti var */
  .oda.secili::before {
    content: "";
    position: absolute;
    left: -16px;
    top: 10px;
    bottom: 10px;
    width: 3px;
    border-radius: 0 2px 2px 0;
    background: var(--vurgu);
  }
  .oda:focus-visible, .ac:focus-visible { outline-offset: -2px; }
  /* Top-right corner, so the chat's letter stays readable · Sağ üst köşe; sohbetin harfi okunur kalsın */
  .oda-rozet { position: absolute; right: -2px; top: -2px; display: inline-flex; }
  .oda-rozet :global(.rozet) { min-width: 18px; height: 18px; padding: 0 5px; font-size: .6875rem; box-shadow: 0 0 0 2px var(--yuzey-2); }
  .oda-rozet :global(.rozet.nokta) { min-width: 0; width: 12px; height: 12px; padding: 0; margin: 1px; }
</style>
