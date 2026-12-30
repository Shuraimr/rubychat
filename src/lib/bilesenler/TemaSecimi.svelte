<!--
  What a theme is about to change, asked on the Temalar page itself, under the preview that wears every choice at once; no window opens over it.
  Two steps: what it changes, one line each, then Performance with what costs the screen something. "Install" stands on the second, so it is seen
  before anything is saved. Off on Performance means off, whatever the person's own setting says. What the theme cannot do without (`required` in
  its file) is shown locked.
  Bir temanın değiştireceği şeyler, Temalar sayfasının kendi içinde, her seçimi anında giyen önizlemenin altında sorulur; üstüne pencere açılmaz.
  İki adım: satır satır değişecekler, sonra ekranı yoranlarla Performans. "Kur" ikincidedir, yani bir şey saklanmadan önce görülür. Performans'ta
  kapalı, kişinin kendi ayarı ne derse desin kapalı demektir. Temanın onsuz olamadıkları (dosyasındaki `required`) kilitli gösterilir.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { temaParcalari, type MagazaTemasi } from "../ayarDosyasi/sema";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t, type Anahtar as Metin } from "../i18n";
  import Anahtar from "./Anahtar.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import Secici from "./Secici.svelte";

  let { tema, kurulu, birakilan, degis, kur, onkapat }: {
    tema: MagazaTemasi;
    /** Already installed: the button only saves · Zaten kurulu: düğme yalnızca kaydeder */
    kurulu: boolean;
    birakilan: readonly string[];
    degis: (parcalar: string[], alinsin: boolean) => void;
    kur: () => void;
    onkapat: () => void;
  } = $props();

  const AD: Record<string, [IkonAdi, Metin]> = {
    bolge: ["yanPanel", "temalar.pBolge"], desen: ["galeri", "temalar.pDesen"], manzara: ["galeri", "temalar.pManzara"],
    kose: ["izgara", "gorunum.kose"], mesajBicimi: ["sohbet", "gorunum.mesajBicimi"], panelBirlesim: ["yanPanel", "gorunum.panelBirlesim"], yogunluk: ["izgara", "gorunum.yogunluk"],
    panelSaydamlik: ["palet", "gorunum.panelSaydam"], yaziTipi: ["yazi", "gorunum.yaziTipi"],
  };
  const DEGER: Record<string, Metin | string> = {
    koseli: "gorunum.koseli", yumusak: "gorunum.yumusak", yuvarlak: "gorunum.yuvarlak", balon: "gorunum.mesajBalon", duz: "gorunum.mesajDuz", bitisik: "gorunum.panelBitisik", ayrik: "gorunum.panelAyrik",
    rahat: "gorunum.yogunlukRahat", varsayilan: "gorunum.yogunlukVarsayilan", kompakt: "gorunum.yogunlukKompakt", kapali: "gorunum.panelKapali", hafif: "gorunum.panelHafif", belirgin: "gorunum.panelBelirgin",
    true: "temalar.acik", false: "temalar.kapali", sistem: "gorunum.fontSistem",
  };
  const FONT: Record<string, string> = { inter: "Inter", atkinson: "Atkinson Hyperlegible", maple: "Maple Mono" };
  const soz = (d: unknown) => FONT[String(d)] ?? t(DEGER[String(d)] as Metin);
  const parcalar = $derived(temaParcalari(tema));
  let sekme = $state<"degisen" | "performans">("degisen");
  /** The glass a theme cannot do without stays as a still picture; only the blur under it goes · Temanın onsuz olamadığı cam durağan resim olarak kalır; yalnızca altındaki bulanıklık gider */
  const camKalir = $derived(tema.zorunlu.includes("cam"));
  const efektler = $derived<{ ikon: IkonAdi; ad: string; alt: string; var: boolean; p: string[] }[]>([
    { ikon: "yildiz", ad: t("temalar.pParcacik"), alt: t("temalar.pParcacikAlt"), var: parcalar.includes("parcacik"), p: ["parcacik"] },
    { ikon: "palet", ad: t("temalar.pBulanik"), alt: t(camKalir ? "temalar.pBulanikCam" : "temalar.pBulanikAlt"), var: parcalar.includes("bulanik") || parcalar.includes("cam") || ayarlar.kendisi("bulanik"), p: camKalir ? ["bulanik"] : ["bulanik", "cam"] },
  ]);
  let kok = $state<HTMLElement>();
  let govde = $state<HTMLElement>();
  function gec(id: "degisen" | "performans") {
    sekme = id;
    govde?.scrollTo(0, 0);
  }
  // Back and Escape leave the questions first, then the page · Geri ve Escape önce sorulardan, sonra sayfadan çıkar
  onMount(() => {
    const k = gezinme.katmanAc(() => void onkapat());
    kok?.focus({ preventScroll: true });
    return () => gezinme.katmanBirak(k);
  });
  const satirlar = $derived(
    parcalar.filter((p) => AD[p]).map((p) => {
      const [ikon, ad] = AD[p];
      const onun = tema.gorunum[p as keyof typeof tema.gorunum];
      const benim = onun === undefined ? undefined : ayarlar.kendisi(p as "kose");
      return { p, ikon, ad: t(ad), kilitli: tema.zorunlu.includes(p), alt: onun === undefined ? "" : (benim as unknown) === onun ? t("temalar.ayni", { deger: soz(onun) }) : t("temalar.simdi", { deger: soz(onun), simdi: soz(benim) }) };
    }),
  );
</script>

<section class="secim" bind:this={kok} tabindex="-1" aria-label={t("temalar.neler", { ad: tema.ad })}>
  <h2>{t("temalar.neler", { ad: tema.ad })}</h2>
  <Secici secenekler={[{ id: "degisen", ad: t("temalar.degisen") }, { id: "performans", ad: t("temalar.performans") }]} deger={sekme} sec={gec} etiket={t("temalar.sec")} />
  <div class="govde" bind:this={govde}>
  {#if sekme === "performans"}
  <p class="aciklama">{t(efektler.some((e) => e.var) ? "temalar.performansAlt" : "temalar.performansYok")}</p>
  <div class="ay-kart liste">
    {#each efektler as e (e.ad)}
      <div class="ay-satir" class:yok={!e.var}>
        <span class="ay-simge"><Ikon ad={e.ikon} boyut={20} /></span>
        <div class="ay-metin"><strong>{e.ad}</strong><span>{e.var ? e.alt : t("temalar.efektYok")}</span></div>
        {#if e.var}<Anahtar acik={!birakilan.includes(e.p[0])} degis={(v) => degis(e.p, v)} etiket={e.ad} />{/if}
      </div>
    {/each}
  </div>
  {:else}
  <p class="aciklama">{t("temalar.nelerAlt")}</p>
  <div class="ay-kart liste">
    <div class="ay-satir">
      <span class="ay-simge"><Ikon ad="palet" boyut={20} /></span>
      <div class="ay-metin"><strong>{t("temalar.pRenk")}</strong><span>{t("temalar.pRenkAlt")}</span></div>
      <span class="kilit"><Ikon ad="kilit" boyut={20} /></span>
    </div>
    {#each satirlar as s (s.p)}
      <div class="ay-satir">
        <span class="ay-simge"><Ikon ad={s.ikon} boyut={20} /></span>
        <div class="ay-metin"><strong>{s.ad}</strong>{#if s.alt}<span>{s.alt}</span>{/if}{#if s.kilitli}<span class="neden">{t("temalar.zorunlu")}</span>{/if}</div>
        {#if s.kilitli}<span class="kilit"><Ikon ad="kilit" boyut={20} /></span>{:else}<Anahtar acik={!birakilan.includes(s.p)} degis={(v) => degis([s.p], v)} etiket={s.ad} />{/if}
      </div>
    {/each}
  </div>
  {/if}
  </div>
  <div class="dugmeler">
    <button type="button" class="buton metin" onclick={onkapat}>{t("eylem.iptal")}</button>
    {#if sekme === "degisen"}<button type="button" class="buton birincil" onclick={() => gec("performans")}>{t("temalar.devam")}</button>
    {:else}<button type="button" class="buton birincil" onclick={kur}>{t(kurulu ? "temalar.kaydet" : "temalar.kurSecili")}</button>{/if}
  </div>
</section>

<style>
  .secim { min-height: 0; display: flex; flex-direction: column; gap: .75rem; outline: none; }
  h2 { font-family: var(--baslik-tipi); font-size: 1.125rem; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
  .govde { flex: 1; min-height: 0; overflow: hidden auto; }
  .dugmeler { flex: none; display: flex; justify-content: flex-end; gap: .5rem; }
  .dugmeler .buton { flex: 1; width: auto; }
  .aciklama { margin-bottom: .75rem; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .yok .ay-simge, .yok strong { opacity: .6; }
  .kilit { flex: none; width: 52px; display: grid; place-items: center; color: var(--yazi-2); }
  .ay-metin .neden { color: var(--vurgu); }
</style>
