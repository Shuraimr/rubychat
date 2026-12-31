<!--
  What a theme changes, one line each, and under it what it costs the screen; both always stand on the theme's card (TemaAyrinti), so they are seen
  before it is used. Off under Performance means off, whatever the person's own setting says. What the theme cannot do without (`required` in its
  file) is shown locked.
  Temanın değiştirdikleri, satır satır, altında da ekranı ne kadar yorduğu; ikisi de temanın kartında (TemaAyrinti) hep durur, yani kullanılmadan
  önce görülür. Performans'ta kapalı, kişinin kendi ayarı ne derse desin kapalı demektir. Temanın onsuz olamadıkları (dosyasındaki `required`)
  kilitli gösterilir.
-->
<script lang="ts">
  import { temaParcalari, type MagazaTemasi } from "../ayarDosyasi/sema";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { t, type Anahtar as Metin } from "../i18n";
  import Anahtar from "./Anahtar.svelte";
  import Ikon, { type IkonAdi } from "./Ikon.svelte";

  let { tema, birakilan, degis }: {
    tema: MagazaTemasi;
    birakilan: readonly string[];
    degis: (parcalar: string[], alinsin: boolean) => void;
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
  /** The glass a theme cannot do without stays as a still picture; only the blur under it goes · Temanın onsuz olamadığı cam durağan resim olarak kalır; yalnızca altındaki bulanıklık gider */
  const camKalir = $derived(tema.zorunlu.includes("cam"));
  const efektler = $derived<{ ikon: IkonAdi; ad: string; alt: string; var: boolean; p: string[] }[]>([
    { ikon: "yildiz", ad: t("temalar.pParcacik"), alt: t("temalar.pParcacikAlt"), var: parcalar.includes("parcacik"), p: ["parcacik"] },
    { ikon: "palet", ad: t("temalar.pBulanik"), alt: t(camKalir ? "temalar.pBulanikCam" : "temalar.pBulanikAlt"), var: !!tema.gorunum.bulanik || !!tema.gorunum.cam, p: camKalir ? ["bulanik"] : ["bulanik", "cam"] },
  ]);
  const satirlar = $derived(
    parcalar.filter((p) => AD[p]).map((p) => {
      const [ikon, ad] = AD[p];
      const onun = tema.gorunum[p as keyof typeof tema.gorunum];
      const benim = onun === undefined ? undefined : ayarlar.kendisi(p as "kose");
      return { p, ikon, ad: t(ad), kilitli: tema.zorunlu.includes(p), alt: onun === undefined ? "" : (benim as unknown) === onun ? t("temalar.ayni", { deger: soz(onun) }) : t("temalar.simdi", { deger: soz(onun), simdi: soz(benim) }) };
    }),
  );
</script>

<h3>{t("temalar.sec")}</h3>
<p>{t("temalar.nelerAlt")}</p>
<div class="ay-kart liste">
  {#each satirlar as s (s.p)}
    <div class="ay-satir">
      <span class="ay-simge"><Ikon ad={s.ikon} boyut={20} /></span>
      <div class="ay-metin"><strong>{s.ad}</strong>{#if s.alt}<span>{s.alt}</span>{/if}{#if s.kilitli}<span class="neden">{t("temalar.zorunlu")}</span>{/if}</div>
      {#if s.kilitli}<span class="kilit"><Ikon ad="kilit" boyut={20} /></span>{:else}<Anahtar acik={!birakilan.includes(s.p)} degis={(v) => degis([s.p], v)} etiket={s.ad} />{/if}
    </div>
  {/each}
</div>
<h3>{t("temalar.performans")}</h3>
<p>{t(efektler.some((e) => e.var) ? "temalar.performansAlt" : "temalar.performansYok")}</p>
<div class="ay-kart liste">
  {#each efektler as e (e.ad)}
    <div class="ay-satir" class:yok={!e.var}>
      <span class="ay-simge"><Ikon ad={e.ikon} boyut={20} /></span>
      <div class="ay-metin"><strong>{e.ad}</strong><span>{e.var ? e.alt : t("temalar.efektYok")}</span></div>
      {#if e.var}<Anahtar acik={!birakilan.includes(e.p[0])} degis={(v) => degis(e.p, v)} etiket={e.ad} />{/if}
    </div>
  {/each}
</div>

<style>
  h3 { font-size: .9375rem; font-weight: 600; color: var(--vurgu); }
  .liste + h3 { margin-top: 1.25rem; }
  p { margin: .125rem 0 .625rem; font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); }
  .yok .ay-simge, .yok strong { opacity: .6; }
  .kilit { flex: none; width: 52px; display: grid; place-items: center; color: var(--yazi-2); }
  .ay-metin .neden { color: var(--vurgu); }
</style>
