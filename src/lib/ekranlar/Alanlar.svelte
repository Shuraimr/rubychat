<!--
  Spaces tab. Lists the spaces I have joined that are not inside another joined space (sub-spaces are reached through their parent);
  tapping one opens the space view (child rooms, sub-spaces, "Katıl" for rooms I am not in). A space is NOT a chat: it has no message
  timeline, so it never opens in the room view. The list is first drawn from the room list the app already has, then refined with the
  space graph from the backend (names, child counts); if that call fails the first version simply stays.
  Alanlar sekmesi. Katıldığım ve başka bir katılmış alanın içinde olmayan alanları listeler (alt alanlara ebeveynleri üzerinden ulaşılır);
  birine dokunmak alan görünümünü açar (çocuk odalar, alt alanlar, içinde olmadığım odalar için "Katıl"). Alan bir sohbet DEĞİLDİR: mesaj
  çizelgesi yoktur, bu yüzden oda görünümünde asla açılmaz. Liste önce uygulamanın zaten sahip olduğu oda listesinden çizilir, sonra
  arka uçtaki alan grafiğiyle (adlar, çocuk sayıları) inceltilir; o çağrı başarısız olursa ilk sürüm olduğu gibi kalır.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import type { AlanOgesi } from "../api/tipler";
  import AlanSatiri from "../bilesenler/AlanSatiri.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OdaKesfet from "../bilesenler/OdaKesfet.svelte";
  import { alanlar } from "../durum/alanlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { altKaydirma } from "../durum/kabuk.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";
  import AlanGorunumu from "./AlanGorunumu.svelte";

  /** gomulu = shown inside a folder tab of the chat list (no big header) · gomulu = sohbet listesinin bir klasör sekmesinin içinde (büyük başlık yok) */
  let { gomulu = false }: { gomulu?: boolean } = $props();
  let kesfetAcik = $state(false);
  let kesfetTur = $state<"" | "alan">("");
  let kenar = $state(false);
  let iskeletGoster = $state(false);
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  function kesfetAc(tur: "" | "alan" = "") {
    // Wide screens use the dedicated Explore tab; phones keep the modal sheet.
    // Geniş ekranda ayrı Keşfet sekmesine geçilir; telefonda bugünkü pencere açılır.
    if (gezinme.genis) {
      gezinme.sekmeSec("kesfet");
      return;
    }
    kesfetTur = tur;
    kesfetAcik = true;
  }

  // The graph lives in the state module (memory): coming back draws it at once. · Grafik durum modülünde (bellekte): geri gelince hemen çizilir.
  const grafik = $derived(alanlar.grafik);
  let kok: HTMLDivElement | undefined = $state();
  const katmanlar: (HTMLDivElement | null)[] = $state([]);

  // Refresh the graph whenever the room list changes (a space joined / left). Debounced: the list emits often.
  // Oda listesi değişince grafiği yenile (alana katılındı / ayrılındı). Bekletmeli: liste sık yayınlanır.
  $effect(() => {
    const l = odalar.liste;
    const z = setTimeout(() => alanlar.listeDegisti(l), 250);
    return () => clearTimeout(z);
  });

  // First version: straight from the room list (only fields it carries). · İlk sürüm: doğrudan oda listesinden (taşıdığı alanlarla).
  const yedek = $derived<AlanOgesi[]>(
    odalar.alanlar.map((o) => ({
      id: o.id, ad: o.ad, avatarHarf: o.avatarHarf, avatarMxc: o.avatarMxc, konu: null, uyeSayisi: 0, alan: true, altSayisi: 0, katildi: true, katilim: "davet", bekleyen: null, dm: false, onerilen: false, via: [],
    })),
  );
  const liste = $derived(grafik ?? yedek);
  const ilkYukleme = $derived(!odalar.ilkListeGeldi && liste.length === 0);

  $effect(() => {
    clearTimeout(iskeletTimer);
    if (!ilkYukleme) {
      iskeletGoster = false;
      return;
    }
    iskeletTimer = setTimeout(() => {
      iskeletGoster = true;
    }, 400);
    return () => clearTimeout(iskeletTimer);
  });
  onDestroy(() => clearTimeout(iskeletTimer));
</script>

<div class="alanlar">
  <div class="kok" class:itildi={alanlar.yigin.length > 0} inert={alanlar.yigin.length > 0} bind:this={kok}>
    {#if !gomulu}<Baslik baslik={t("alanlar.baslik")} {kenar} />{/if}
    {#if ilkYukleme}
      {#if iskeletGoster}
        <div class="ay-icerik" aria-busy="true" aria-label={t("alanlar.yukleniyor")}>
          <section class="ay-bolum">
            <div class="ay-kart">
              {#each [0, 1, 2] as i (i)}
                <div class="ay-iskelet">
                  <span class="ay-iskelet-daire parilti"></span>
                  <span class="ay-iskelet-metin">
                    <span class="ay-iskelet-satir parilti" style:width="{50 + i * 12}%"></span>
                    <span class="ay-iskelet-satir kisa parilti"></span>
                  </span>
                </div>
              {/each}
            </div>
          </section>
        </div>
      {/if}
    {:else if liste.length === 0}
      <div class="bos-kap">
        <BosDurum maskot="selam" baslik={t("alanlar.bosBaslik")} metin={t("alanlar.aciklama")} eylem={t("alanlar.kesfet")} onEylem={() => kesfetAc("alan")} />
      </div>
    {:else}
      <div class="liste" use:altKaydirma onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
        <div class="liste-ic">
          {#if !gezinme.genis}
            <button type="button" class="kesfet-satir" data-dalga onclick={() => kesfetAc("")}>
              <span class="ay-simge"><Ikon ad="pusula" boyut={20} /></span>
              <span class="kesfet-ad">{t("dock.kesfet")}</span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          {#each liste as a (a.id)}
            <AlanSatiri oge={a} turGoster={false} ac={() => alanlar.ac(a.id, a.ad)} />
          {/each}
        </div>
      </div>
    {/if}
  </div>
  <!-- Every level is its own page: it slides over the one below and a swipe to the right takes it back. · Her düzey kendi sayfasıdır: alttakinin üstüne kayar, sağa kaydırınca geri gider. -->
  {#each alanlar.yigin as adim, i (i + adim.id)}
    <div class="katman" class:itildi={i < alanlar.yigin.length - 1} inert={i < alanlar.yigin.length - 1} bind:this={katmanlar[i]} in:kayGir out:kayCik use:geriKaydir={{ etkin: () => i === alanlar.yigin.length - 1 && alanlar.enUstte(), geri: () => alanlar.geri(), altta: () => (i === 0 ? kok : katmanlar[i - 1]) }}>
      <AlanGorunumu {adim} />
    </div>
  {/each}
</div>

{#if kesfetAcik}<OdaKesfet ilkTur={kesfetTur} onkapat={() => (kesfetAcik = false)} />{/if}

<style>
  .alanlar { container-type: inline-size; position: relative; overflow: hidden; flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .kok { flex: 1; min-height: 0; display: flex; flex-direction: column; }
  .katman { position: absolute; inset: 0; display: flex; flex-direction: column; background: var(--zemin); box-shadow: -8px 0 24px rgb(0 0 0 / .25); touch-action: pan-y; }
  .kok, .katman { transition: transform var(--sure-ekran) var(--egri-ac); }
  .itildi { transform: translate3d(-25%, 0, 0); }
  .bos-kap { flex: 1; display: flex; align-items: center; justify-content: center; }
  .liste { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: calc(var(--dock-yer, 16px) + 8px); }
  .liste-ic { width: 100%; }
  @container (min-width: 760px) {
    .liste-ic { max-width: 45rem; margin: 0 auto; padding: 12px 1.5rem 0; }
  }
  /* Landscape phone: two columns like the chat list · Yatay telefon: sohbet listesi gibi iki sütun */
  @container (min-width: 32rem) {
    :global([data-sekil="yatay"]) .liste-ic { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 4px; max-width: none; padding: 0; }
  }
  .kesfet-satir {
    /* The same inset card as a chat row · Sohbet satırıyla aynı içerlek kart */
    width: calc(100% - 16px); margin: 0 8px; border-radius: 12px;
    min-height: var(--liste-satir-boy, 4.5rem); padding: var(--liste-satir-py, .5rem) .5rem var(--liste-satir-py, .5rem) calc(var(--liste-satir-px, 1rem) - 8px);
    display: flex; align-items: center; gap: var(--liste-satir-ara, .75rem); text-align: left; color: var(--yazi);
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .kesfet-satir:hover { background: var(--uzerine-zemin); } }
  .kesfet-satir:active { background: var(--yuzey-2); }
  .kesfet-satir:focus-visible { outline-offset: -2px; }
  /* As wide as the avatars below, so that the names line up · Alttaki avatarlar kadar geniş; adlar aynı hizada başlar */
  .kesfet-satir .ay-simge { width: 3rem; height: 3rem; }
  .kesfet-satir > :global(svg) { color: var(--yazi-2); flex: none; }
  .kesfet-ad { flex: 1; min-width: 0; font-weight: 600; font-size: 1rem; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
