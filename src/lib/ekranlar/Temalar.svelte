<!--
  Temalar page (Görünüm › Temalar): every theme as a card, and the chosen one worn by a small rubychat before it is installed. Wide: cards on the
  left, the preview beside them. Phone: the preview on top, the cards in one row under it and the button at the thumb.
  Temalar sayfası (Görünüm › Temalar): her tema bir kart, seçileni kurulmadan önce küçük bir rubychat giyer. Geniş ekranda kartlar solda, önizleme
  yanlarında. Telefonda önizleme üstte, kartlar altında tek sırada, düğme başparmakta.
-->
<script lang="ts">
  import { onMount, tick } from "svelte";
  import { hazirTemalar, yeniTemalar } from "../ayarDosyasi/magaza";
  import { EN_COK_TEMA, eldenTema, temaKirp, type DosyaHatasi, type MagazaTemasi } from "../ayarDosyasi/sema";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import TemaDemo from "../bilesenler/TemaDemo.svelte";
  import TemaKarti from "../bilesenler/TemaKarti.svelte";
  import TemaSecimi from "../bilesenler/TemaSecimi.svelte";
  import { ayarDosyasi } from "../durum/ayarDosyasi.svelte";
  import { ayarlar } from "../durum/ayarlar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { t } from "../i18n";

  let { ilk = null, geri }: { /** The one to show first · İlk gösterilecek olan */ ilk?: string | null; geri: () => void } = $props();

  let yeniler = $state.raw<MagazaTemasi[]>([]);
  // An installed theme that has left the store stays on the page · Mağazadan kalkmış kurulu tema sayfada kalır
  const kurulu = $derived(ayarDosyasi.dosyaBelirler ? null : ayarDosyasi.kurulu);
  // Picked files stay as long as the page is open, an installed one as long as it is installed · Seçilen dosyalar sayfa açık kaldıkça, kurulan kurulu kaldıkça durur
  let eldekiler = $state.raw<MagazaTemasi[]>(ayarDosyasi.kurulu?.elden ? [ayarDosyasi.kurulu] : []);
  const kimlik = (x: MagazaTemasi) => (x.elden ? "elden:" : "") + x.dosya;
  const temalar = $derived.by(() => {
    const hepsi = [...eldekiler, ...hazirTemalar, ...yeniler];
    return kurulu && !hepsi.some((x) => kimlik(x) === kimlik(kurulu)) ? [kurulu, ...hepsi] : hepsi;
  });
  const gruplar = $derived(
    [
      { ad: t("temalar.senin"), liste: temalar.filter((x) => x.elden) },
      { ad: t("temalar.karanlik"), liste: temalar.filter((x) => !x.elden && !x.acik) },
      { ad: t("temalar.aydinlik"), liste: temalar.filter((x) => !x.elden && x.acik) },
    ].filter((x) => x.liste.length),
  );

  // svelte-ignore state_referenced_locally (the starting value only)
  let secilen = $state<string | null>(ilk);
  let kip = $state<"sohbet" | "bos">("sohbet");
  const acikMi = getComputedStyle(document.documentElement).colorScheme === "light";
  const tema = $derived(temalar.find((x) => kimlik(x) === (secilen ?? (kurulu && kimlik(kurulu)))) ?? temalar.find((x) => x.acik === acikMi) ?? temalar[0]);
  const kullanimda = $derived(kurulu?.metin === tema.metin && kurulu.elden === tema.elden);

  // Before installing, the list of what would change; the preview wears just what is chosen in it · Kurmadan önce değişeceklerin listesi; önizleme yalnızca orada seçileni giyer
  let secim = $state<string[] | null>(null);
  function seciminiAc() {
    // Blur may have been switched in Görünüm since; the list shows what holds now · Bulanıklık sonradan Görünüm'den değişmiş olabilir; liste şu an geçerli olanı gösterir
    secim = kullanimda ? ayarDosyasi.birakilan.filter((p) => p !== "bulanik" || !ayarlar.bulanik) : [];
  }
  /** The preview turns to where the change shows · Önizleme, değişikliğin göründüğü yere döner */
  function degis(b: string[], p: string[], al: boolean) {
    secim = al ? b.filter((x) => !p.includes(x)) : [...new Set([...b, ...p])];
    kip = p.includes("manzara") ? "bos" : "sohbet";
  }
  function secileniKur(b: string[]) {
    ayarDosyasi.kur(tema, b);
    // Off on the Performance tab is off: the person's own blur would take its place otherwise · Performans'ta kapalı kapalıdır: yoksa yerini kişinin kendi bulanıklığı alırdı
    if (b.includes("bulanik") && ayarlar.kendisi("bulanik")) ayarlar.gorunumYaz("bulanik", false);
    secim = null;
  }
  const giyilen = $derived.by<MagazaTemasi>(() => {
    const b = secim ?? (kullanimda ? ayarDosyasi.birakilan : []);
    if (!b.length) return tema;
    const kirpik = temaKirp(tema.tema, b);
    const benim = Object.fromEntries(b.filter((p) => Object.hasOwn(tema.gorunum, p)).map((p) => [p, p === "bulanik" ? false : ayarlar.kendisi(p as "kose")]));
    return { ...tema, gorunum: { ...tema.gorunum, ...benim }, tema: b.includes("manzara") ? { ...kirpik, manzara: null } : kirpik };
  });

  let raf = $state<HTMLElement>();
  // Only the shelf moves: scrollIntoView also scrolls the page that is still sliding in, and it ended up a screen to the left, empty.
  // Yalnızca raf kayar: scrollIntoView henüz içeri kayan sayfayı da kaydırıyordu; sayfa bir ekran solda, boş kalıyordu.
  const secileniGoster = () => tick().then(() => {
    const k = raf?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!raf || !k) return;
    const a = raf.getBoundingClientRect(), b = k.getBoundingClientRect();
    raf.scrollLeft += b.left + b.width / 2 - (a.left + a.width / 2);
  });

  /** Shown first like any other; only the button installs it · Önce ötekiler gibi gösterilir; yalnızca düğme kurar */
  async function iceriAktar(e: Event & { currentTarget: HTMLInputElement }) {
    const girdi = e.currentTarget;
    const dosya = girdi.files?.[0];
    if (!dosya) return;
    const hatalar: DosyaHatasi[] = [];
    const metin = dosya.size <= EN_COK_TEMA ? await dosya.text().catch(() => "") : "";
    girdi.value = ""; // the same file again after an edit · düzeltmeden sonra yine aynı dosya
    const x = metin ? eldenTema(dosya.name, metin, hatalar) : null;
    if (!x) return bildirim.goster(t("temalar.degil"), 4000, { tur: "hata" });
    eldekiler = [x, ...eldekiler.filter((y) => y.dosya !== x.dosya)];
    secilen = kimlik(x);
    if (hatalar.length) bildirim.goster(t("temalar.atlandi", { n: hatalar.length }), 5000);
    await secileniGoster();
  }

  onMount(() => {
    void yeniTemalar().then((y) => (yeniler = y));
    void secileniGoster();
  });
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("temalar.baslik")} {geri}>
    <!-- No `accept`: Android knows no type for .toml and would grey the file out · `accept` yok: Android .toml için tür bilmez, dosyayı seçilemez gösterirdi -->
    {#snippet eylemler()}<label class="buton metin kucuk aktar"><Ikon ad="dosya" boyut={18} />{t("temalar.iceriAktar")}<input type="file" onchange={iceriAktar} /></label>{/snippet}
  </Baslik>
  <div class="icerik" class:iki={kullanimda} class:soruyor={!!secim}>
    <div class="raf" bind:this={raf}>
      {#each gruplar as g (g.ad)}
        <section>
          <h2>{g.ad}</h2>
          <div class="kartlar">
            {#each g.liste as x (kimlik(x))}<TemaKarti tema={x} secili={x === tema} kurulu={x.metin === kurulu?.metin && x.elden === kurulu.elden} sec={() => { secilen = kimlik(x); secim = null; }} />{/each}
          </div>
        </section>
      {/each}
    </div>
    {#if !secim}<div class="kip"><Secici secenekler={[{ id: "sohbet", ad: t("temalar.sohbet") }, { id: "bos", ad: t("temalar.bosSayfa") }]} deger={kip} sec={(id) => (kip = id)} etiket={t("temalar.goster")} /></div>{/if}
    <div class="demo"><TemaDemo tema={giyilen} bos={kip === "bos"} /></div>
    {#if secim}
      {@const b = secim}
      <div class="sorular"><TemaSecimi {tema} kurulu={kullanimda} birakilan={b} degis={(p, al) => degis(b, p, al)} kur={() => secileniKur(b)} onkapat={() => (secim = null)} /></div>
    {:else}
    <div class="ad" aria-live="polite">
      <strong>{tema.ad}</strong><span>{tema.kim ? `${tema.kim} · ${tema.lisans}` : `${tema.dosya}.toml`}</span>
      {#if kullanimda}<span class="kullanimda"><Ikon ad="onay" boyut={18} />{t("temalar.kullaniliyor")}</span>{/if}
    </div>
    <div class="dugme">
      {#if ayarDosyasi.dosyaBelirler}
        <button type="button" class="buton tonlu" onclick={() => void ayarDosyasi.goster()}>{t("ayarDosyasi.goster")}</button>
      {:else if kullanimda}
        <button type="button" class="buton metin" onclick={() => ayarDosyasi.kur(null)}>{t("temalar.kaldir")}</button>
        <button type="button" class="buton tonlu" onclick={seciminiAc}>{t("temalar.sec")}</button>
      {:else}
        <button type="button" class="buton birincil" onclick={seciminiAc}>{t("temalar.kur")}</button>
      {/if}
    </div>
    <div class="not">
      {#if ayarDosyasi.dosyaBelirler}<p>{t("temalar.dosyada")}</p>{:else if tema.elden}<p class="risk"><Ikon ad="uyari" boyut={18} />{t("temalar.risk")}</p>{/if}
    </div>
    {/if}
  </div>
</div>

<style>
  /* Phone first, the wide layout below · Önce telefon, geniş düzen aşağıda */
  .icerik {
    flex: 1; min-height: 0; overflow: hidden auto; display: grid; gap: .75rem;
    grid: "kip" auto "demo" minmax(12rem, 1fr) "ad" auto "not" auto "raf" max-content "dugme" auto / minmax(0, 1fr);
    padding: 0 calc(1rem + var(--pay-sag)) calc(1rem + env(safe-area-inset-bottom)) calc(1rem + var(--pay-sol));
  }
  /* While it asks: the preview stays in sight above, the questions take the rest · Sorarken: önizleme üstte görünür kalır, kalan yer soruların */
  .icerik.soruyor { overflow: hidden; grid: "demo" minmax(9rem, 2fr) "sorular" minmax(0, 23rem) / minmax(0, 1fr); }
  .soruyor .raf { display: none; }
  .sorular { grid-area: sorular; min-height: 0; display: grid; }
  .kip { grid-area: kip; }
  .demo { grid-area: demo; min-height: 0; display: grid; }
  .ad { grid-area: ad; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 1rem; }
  .ad strong { font-family: var(--baslik-tipi); font-size: 1.125rem; font-weight: 600; line-height: 1.3; }
  .ad > span:not(.kullanimda) { grid-column: 1; font-size: .875rem; color: var(--yazi-2); }
  .kullanimda { grid-area: 1 / 2 / 3; display: inline-flex; align-items: center; gap: .375rem; font-size: .875rem; font-weight: 600; color: var(--cozum); }
  .dugme { grid-area: dugme; display: flex; gap: .5rem; }
  .dugme .buton { flex: 1; }
  .not { grid-area: not; display: grid; gap: .75rem; }
  .not p { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .risk { display: flex; align-items: center; gap: .5rem; }
  .risk :global(svg) { flex: none; color: var(--bekliyor); }
  .aktar { position: relative; gap: .5rem; cursor: pointer; }
  .aktar input { position: absolute; inset: 0; opacity: 0; cursor: pointer; font-size: 0; }
  .aktar:has(:focus-visible) { outline: 2px solid var(--vurgu); outline-offset: -2px; }
  .raf { grid-area: raf; min-width: 0; display: flex; gap: .625rem; overflow: auto hidden; margin-inline: calc(-1rem - var(--pay-sol)) calc(-1rem - var(--pay-sag)); padding: .25rem 1rem; }
  .raf section, .raf .kartlar { display: contents; }
  .raf h2 { display: none; }
  .raf :global(.tema) { flex: 0 0 7rem; }

  /* The settings list beside a page makes its arrow needless; this page lies over another one · Yandaki ayar listesi sayfanın okunu gereksiz kılar; bu sayfa ise başka bir sayfanın üstündedir */
  .ay-sayfa > :global(header.baslik > .geri) { display: inline-flex; }
  @container (max-width: 619.9px) { .raf { scrollbar-width: none; } }
  @container (min-width: 620px) {
    .icerik {
      gap: .75rem 1.5rem; overflow: hidden; padding: 0 max(1.5rem, (100% - 58rem) / 2) 1.5rem;
      grid: "raf kip kip" auto "raf demo demo" minmax(12rem, 31rem) "raf ad dugme" auto "raf not not" auto "raf . ." 1fr / minmax(9.5rem, 19rem) minmax(0, 1fr) auto;
    }
    /* Two buttons do not fit beside the name · İki düğme adın yanına sığmaz */
    .icerik.iki { grid-template-areas: "raf kip kip" "raf demo demo" "raf ad ad" "raf dugme dugme" "raf not not" "raf . ."; grid-template-rows: auto minmax(12rem, 31rem) auto auto auto 1fr; }
    .icerik.soruyor { grid: "raf demo" minmax(9rem, 1fr) "raf sorular" minmax(0, 24rem) / minmax(9.5rem, 19rem) minmax(0, 1fr); }
    .soruyor .raf { display: grid; }
    .ay-sayfa > :global(header.baslik) { --yan: max(1.5rem, (100% - 58rem) / 2); padding-inline: calc(var(--yan) + .5rem) calc(var(--yan) - 1rem); }
    .raf { display: grid; align-content: start; gap: 1rem; overflow: hidden auto; margin: 0; padding: .25rem .375rem 1rem .25rem; }
    .raf section { display: block; }
    .raf h2 { display: block; padding-bottom: .5rem; font-size: .875rem; font-weight: 600; color: var(--vurgu); }
    .raf .kartlar { display: grid; grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr)); gap: .75rem; }
    .dugme { align-self: center; }
    .dugme .buton { width: auto; padding-inline: 1.25rem; }
  }
</style>
