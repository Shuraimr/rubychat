<!--
  Read-only view of code, a received ZIP or a GitHub repository: the folder tree and one file with line numbers and colours. Files are drawn
  as text and pictures only; nothing in them runs. "Open with" saves the file and lets the system ask for the program, after a yes here.
  On a phone the tree and the file are two steps; back leads from the file to the tree.
  Kodun, gelen ZIP'in ya da GitHub deposunun salt okunur görünümü: klasör ağacı ve satır numaralı, renkli tek dosya. Dosyalar yalnızca metin ve
  resim olarak çizilir; içlerindeki hiçbir şey çalışmaz. "Birlikte aç", buradaki onaydan sonra dosyayı kaydeder ve programı sisteme sordurur.
  Telefonda ağaç ve dosya iki adımdır; geri, dosyadan ağaca götürür.
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { medyaBirlikteAc } from "../api/komutlar";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { t, yerel, type Anahtar } from "../i18n";
  import { katmanAc } from "../medya/katman";
  import { boyutYaz } from "../medya/metin";
  import { medyaDosyaIndir } from "../medya/video";
  import { masaustuUygulama, panoyaYaz } from "../pano";
  import { agacKur, ilkDosya, type Dal } from "./agac";
  import { dosyaBakisi } from "./durum.svelte";
  import { hataNedeni, metinCoz, resimTuru, type Kaynak } from "./kaynak";
  import { satirlar, temizAd, type Parca } from "./renk";

  /** Lines are drawn in blocks; blocks out of sight cost nothing (content-visibility). · Satırlar bloklar hâlinde çizilir; görünmeyen blok bedelsizdir (content-visibility). */
  const BLOK = 200;
  const EN_COK_DAL = 5000;

  let { kaynak }: { kaynak: Kaynak } = $props();
  // The view is made anew for every source (App keys it). · Görünüm her kaynak için yeniden kurulur (App anahtarlar).
  const k = untrack(() => kaynak);
  const ad = temizAd(k.ad);

  type Icerik = { tur: "metin"; metin: string; bloklar: Parca[][][]; satir: number; gizli: number; kesildi: boolean } | { tur: "resim"; url: string } | { tur: "hata"; neden: string };

  let agac = $state.raw<Dal[] | null>(null);
  let eksik = $state(false);
  let listeHata = $state<string | null>(null);
  let acik = $state.raw<ReadonlySet<string>>(new Set());
  let secili = $state<string | null>(k.listele ? null : k.ad);
  let icerik = $state.raw<Icerik | null>(null);
  let onay = $state(false);
  let mesgul = $state(false);
  let genis = $state(true);
  let istek = 0;

  type Katman = ReturnType<typeof katmanAc>;
  let ana: Katman | undefined;
  let dosyaKatmani: Katman | undefined;
  let onayKatmani: Katman | undefined;

  const gosterilen = $derived.by(() => {
    const out: { d: Dal; derinlik: number }[] = [];
    const yuru = (dallar: Dal[], derinlik: number) => {
      for (const d of dallar) {
        if (out.length >= EN_COK_DAL) return;
        out.push({ d, derinlik });
        if (d.cocuk && acik.has(d.yol)) yuru(d.cocuk, derinlik + 1);
      }
    };
    yuru(agac ?? [], 0);
    return out;
  });
  const hataMetni = (neden: string) => t(`dosyabak.hata.${neden}` as Anahtar);

  async function listele() {
    if (!k.listele) return;
    listeHata = null;
    try {
      const { girdiler, eksik: e } = await k.listele();
      eksik = e;
      const a = agacKur(girdiler);
      // A small project is open at once, in a large one only its outer folder. · Küçük proje baştan açıktır, büyüğünde yalnızca dış klasör.
      const acilacak = new Set<string>();
      const yuru = (dallar: Dal[]) => dallar.forEach((d) => d.cocuk && (acilacak.add(d.yol), yuru(d.cocuk)));
      if (girdiler.length <= 40) yuru(a);
      else if (a.length === 1) acilacak.add(a[0].yol);
      acik = acilacak;
      agac = a;
      const ilk = ilkDosya(girdiler);
      if (ilk && genis) void sec(ilk);
    } catch (e) {
      listeHata = hataNedeni(e);
    }
  }

  function birak() {
    if (icerik?.tur === "resim") URL.revokeObjectURL(icerik.url);
    icerik = null;
  }

  async function sec(yol: string) {
    const bu = ++istek;
    birak();
    secili = yol;
    if (!genis && k.listele) dosyaKatmani ??= katmanAc("dosya", dosyadanDon);
    try {
      const { veri, kesildi } = await k.oku(yol);
      if (bu !== istek) return;
      const tur = resimTuru(yol);
      if (tur) {
        icerik = kesildi ? { tur: "hata", neden: "sinir" } : { tur: "resim", url: URL.createObjectURL(new Blob([veri], { type: tur })) };
        return;
      }
      const metin = metinCoz(veri);
      if (metin === null) {
        icerik = { tur: "hata", neden: "ikili" };
        return;
      }
      const s = satirlar(metin, yol);
      const bloklar = Array.from({ length: Math.ceil(s.satirlar.length / BLOK) }, (_, i) => s.satirlar.slice(i * BLOK, (i + 1) * BLOK));
      icerik = { tur: "metin", metin, bloklar, satir: s.satirlar.length, gizli: s.gizli, kesildi };
    } catch (e) {
      if (bu === istek) icerik = { tur: "hata", neden: hataNedeni(e) };
    }
  }

  function dosyadanDon() {
    dosyaKatmani = undefined;
    istek++;
    birak();
    secili = null;
  }
  /** No layer when the file was opened while the window was still wide · Dosya pencere henüz genişken açıldıysa katmanı yoktur */
  const listeyeDon = () => (dosyaKatmani ? dosyaKatmani.kapat() : dosyadanDon());
  function dal(d: Dal) {
    if (!d.cocuk) return void sec(d.yol);
    const s = new Set(acik);
    if (!s.delete(d.yol)) s.add(d.yol);
    acik = s;
  }

  function onayAc() {
    onay = true;
    onayKatmani = katmanAc("dosya-onay", () => {
      onay = false;
      onayKatmani = undefined;
    });
  }
  async function birlikteAc() {
    if (!k.kaynakId || mesgul) return;
    onayKatmani?.kapat();
    mesgul = true;
    try {
      const yol = await medyaBirlikteAc(k.kaynakId);
      bildirim.goster(t("dosyabak.kaydedildi", { ad: yol.split(/[\\/]/).pop() ?? yol }), 3500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("dosyabak.acilamadi"), 4000, { tur: "hata" });
    }
    mesgul = false;
  }
  async function kopyala() {
    if (icerik?.tur !== "metin") return;
    await panoyaYaz(icerik.metin).then(
      () => bildirim.goster(t("dosyabak.kopyalandi"), 2000, { tur: "tamam" }),
      () => bildirim.goster(t("dosyabak.kopyalanamadi"), 3000, { tur: "hata" }),
    );
  }

  const kapat = () => ana?.kapat();
  function tus(e: KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const hepsi = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>("button")];
    const i = hepsi.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    hepsi[Math.min(Math.max(0, i + (e.key === "ArrowDown" ? 1 : -1)), hepsi.length - 1)].focus();
  }

  let kart: HTMLElement;
  onMount(() => {
    const sorgu = matchMedia("(min-width: 768px)");
    const olc = () => (genis = sorgu.matches);
    olc();
    sorgu.addEventListener("change", olc);
    ana = katmanAc("dosya-bakisi", () => dosyaBakisi.kapat());
    kart.focus();
    if (k.listele) void listele();
    else void sec(k.ad);
    return () => {
      sorgu.removeEventListener("change", olc);
      istek++;
      birak();
      onayKatmani?.birak();
      dosyaKatmani?.birak();
      ana?.birak();
    };
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="perde" in:perdeGir|global out:perdeCik|global onclick={(e) => e.target === e.currentTarget && kapat()}>
  <div class="kart" class:tek={!k.listele} class:dosyada={!!secili} role="dialog" aria-modal="true" aria-label={ad} tabindex="-1" bind:this={kart} in:menuGir|global out:menuCik|global>
    <header>
      <button type="button" class="simge-dugme" aria-label={t(secili && !genis && k.listele ? "dosyabak.geri" : "eylem.kapat")} onclick={() => (secili && !genis && k.listele ? listeyeDon() : kapat())}>
        <Ikon ad={secili && !genis && k.listele ? "geri" : "kapat"} boyut={22} />
      </button>
      <span class="baslik">
        <strong>{secili && k.listele ? temizAd(secili.slice(secili.lastIndexOf("/") + 1)) : ad}</strong>
        {#if secili && k.listele && secili.includes("/")}<small>{temizAd(secili.slice(0, secili.lastIndexOf("/")))}</small>
        {:else if icerik?.tur === "metin"}<small>{t("dosyabak.satir", { n: icerik.satir.toLocaleString(yerel) })}</small>{/if}
      </span>
      {#if icerik?.tur === "metin"}
        <button type="button" class="simge-dugme" aria-label={t("dosyabak.kopyala")} title={t("dosyabak.kopyala")} onclick={kopyala}><Ikon ad="kopya" boyut={20} /></button>
      {/if}
      {#if k.url}
        {@const url = k.url}
        <button type="button" class="simge-dugme" aria-label={t("dosyabak.github")} title={t("dosyabak.github")} onclick={() => baglantiAc(url)}><Ikon ad="baglanti" boyut={20} /></button>
      {/if}
      {#if k.kaynakId}
        {@const id = k.kaynakId}
        {#if masaustuUygulama}
          <span class="onay-yeri">
            <button type="button" class="simge-dugme" aria-label={t("dosyabak.birlikteAc")} title={t("dosyabak.birlikteAc")} aria-expanded={onay} aria-busy={mesgul} disabled={mesgul} onclick={onayAc}><Ikon ad="disariAc" boyut={20} /></button>
            {#if onay}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="onay-disi" onclick={() => onayKatmani?.kapat()}></div>
              <div class="onay" role="dialog" aria-label={t("dosyabak.birlikteAc")} in:menuGir|global out:menuCik|global>
                <strong>{t("dosyabak.birlikteAc")}</strong>
                <p>{t("dosyabak.onay")}</p>
                <button type="button" class="buton birincil kucuk" onclick={birlikteAc}>{t("dosyabak.onayla")}</button>
              </div>
            {/if}
          </span>
        {/if}
        <button type="button" class="simge-dugme" aria-label={t("medya.indir")} title={t("medya.indir")} onclick={() => medyaDosyaIndir(id, undefined, k.ad)}><Ikon ad="indir" boyut={20} /></button>
      {/if}
    </header>

    {#if k.listele}
      <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
      <nav class="agac" aria-label={t("dosyabak.dosyalar")} onkeydown={tus}>
        {#if listeHata}
          <div class="bos" role="alert">
            <p>{hataMetni(listeHata)}</p>
            <button type="button" class="buton tonlu kucuk" onclick={listele}>{t("eylem.yenidenDene")}</button>
          </div>
        {:else if !agac}
          <div class="bos"><span class="yuklenme" aria-label={t("medya.yukleniyor")}></span></div>
        {:else if !agac.length}
          <p class="bos">{t("dosyabak.bos")}</p>
        {:else}
          {#each gosterilen as { d, derinlik } (d.cocuk ? `${d.yol}/` : d.yol)}
            <button type="button" class="dal" style:--derin={derinlik} aria-expanded={d.cocuk ? acik.has(d.yol) : undefined} aria-current={!d.cocuk && secili === d.yol ? "true" : undefined} title={temizAd(d.yol)} onclick={() => dal(d)}>
              <span class="ok" class:donuk={d.cocuk && acik.has(d.yol)}>{#if d.cocuk}<Ikon ad="sagOk" boyut={14} />{/if}</span>
              <Ikon ad={d.cocuk ? "klasor" : resimTuru(d.yol) ? "galeri" : "dosya"} boyut={16} />
              <span class="dal-ad">{d.ad}</span>
              {#if !d.cocuk}<small>{boyutYaz(d.boyut)}</small>{/if}
            </button>
          {/each}
          {#if eksik || gosterilen.length >= EN_COK_DAL}<p class="not">{t("dosyabak.eksik")}</p>{/if}
        {/if}
      </nav>
    {/if}

    {#if secili || genis}
      <!-- Focusable, so the keys scroll it. · Odaklanabilir; tuşlar onu kaydırır. -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <main tabindex="0" aria-label={secili ? temizAd(secili) : ad}>
        {#if !secili}
          <p class="bos">{agac?.length ? t("dosyabak.sec") : ""}</p>
        {:else if !icerik}
          <div class="bos"><span class="yuklenme" aria-label={t("medya.yukleniyor")}></span></div>
        {:else if icerik.tur === "hata"}
          <p class="bos" role="alert">{hataMetni(icerik.neden)}</p>
        {:else if icerik.tur === "resim"}
          <div class="resim"><img src={icerik.url} alt={temizAd(secili)} /></div>
        {:else}
          {#if icerik.gizli}<p class="uyari"><Ikon ad="uyari" boyut={18} />{t("dosyabak.gizli", { n: icerik.gizli })}</p>{/if}
          <div class="kod" style:--hane={String(icerik.satir).length}>
            {#each icerik.bloklar as blok, b (b)}
              <div class="blok" style:--satir={blok.length}>{#each blok as satir, i (i)}<div class="satir" data-no={b * BLOK + i + 1}>{#each satir as p, j (j)}{#if p.r}<span class={p.r}>{p.m}</span>{:else}{p.m}{/if}{/each}</div>{/each}</div>
            {/each}
          </div>
          {#if icerik.kesildi}<p class="not">{t("dosyabak.kesildi")}</p>{/if}
        {/if}
      </main>
    {/if}
  </div>
</div>

<style>
  .perde { position: fixed; inset: 0; z-index: 150; display: grid; background: var(--zemin); color: var(--yazi); }
  .kart { min-width: 0; min-height: 0; display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr); padding: 0 var(--pay-sag) env(safe-area-inset-bottom) var(--pay-sol); outline: none; }
  header { display: flex; align-items: center; gap: 4px; padding: calc(8px + env(safe-area-inset-top)) 8px 8px; border-bottom: 1px solid var(--kenar-ince); }
  .baslik { flex: 1; min-width: 0; display: grid; }
  .baslik strong, .baslik small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .baslik strong { font-weight: 600; }
  .baslik small { color: var(--yazi-2); font-size: .75rem; }

  .onay-yeri { position: relative; flex: none; }
  .onay-disi { position: fixed; inset: 0; z-index: 1; }
  .onay { position: absolute; top: calc(100% + 6px); right: 0; z-index: 2; width: 17rem; padding: 14px; display: grid; gap: 8px; justify-items: start; border-radius: var(--kose-2); background: var(--yuzey-ust); box-shadow: var(--kat-2); }
  .onay strong { font-weight: 600; }
  .onay p { margin: 0; font-size: .8125rem; line-height: 1.45; color: var(--yazi-2); }

  .agac, main { grid-row: 2; grid-column: 1; min-width: 0; overflow: auto; overscroll-behavior: contain; }
  .agac { padding: 6px; }
  .dal { width: 100%; min-height: 44px; padding: 0 10px 0 calc(6px + var(--derin) * 14px); display: flex; align-items: center; gap: 7px; border-radius: var(--kose-1); text-align: left; font-size: .875rem; color: var(--yazi-2); --odak-ic: -2px; }
  .dal-ad { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--yazi); }
  .dal small { flex: none; font-size: .75rem; font-variant-numeric: tabular-nums; }
  .dal[aria-current] { background: var(--ton); }
  .dal[aria-current], .dal[aria-current] .dal-ad { color: var(--ton-ustu); }
  .ok { flex: none; width: 14px; display: grid; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .ok.donuk { transform: rotate(90deg); }
  @media (hover: hover) { .dal:not([aria-current]):hover { background: var(--uzerine); } }

  main { background: var(--zemin); --odak-ic: -2px; }
  .kart.dosyada .agac { visibility: hidden; }
  .bos { height: 100%; margin: 0; padding: 32px 24px; display: grid; gap: 12px; place-content: center; justify-items: center; text-align: center; font-size: .875rem; line-height: 1.5; color: var(--yazi-2); }
  .bos p { margin: 0; max-width: 24rem; }
  .not { margin: 0; padding: 12px 16px; font-size: .8125rem; color: var(--yazi-2); }
  .uyari { position: sticky; left: 0; margin: 0; padding: 10px 14px; display: flex; gap: 8px; font-size: .8125rem; line-height: 1.4; color: var(--bekliyor); }
  .resim { min-height: 100%; padding: 16px; display: grid; place-items: center; }
  .resim img { max-width: 100%; border-radius: var(--kose-1); }

  .kod { --boy: 1.6em; width: max-content; min-width: 100%; padding: 8px 0 24px; font: .8125rem / var(--boy) var(--mono-tipi); tab-size: 4; font-variant-ligatures: none; user-select: text; -webkit-user-select: text; }
  .blok { content-visibility: auto; contain-intrinsic-size: auto calc(var(--satir) * 1.6 * .8125rem); }
  .satir { min-height: var(--boy); white-space: pre; padding-right: 24px; }
  /* The numbers are drawn, not written: they are never part of a selection. · Numaralar yazılı değil çizilidir: seçimin parçası olmazlar. */
  .satir::before { content: attr(data-no); position: sticky; left: 0; display: inline-block; width: calc(var(--hane) * 1ch + 28px); margin-right: 12px; padding-right: 12px; text-align: right; color: var(--yazi-2); background: var(--zemin); }
  .kod { --k-sozcuk: #C9A7F5; --k-dize: #9ED49B; --k-sayi: #F0B884; --k-etiket: #8FBCF5; }
  :global(:root[data-tema="acik"]) .kod { --k-sozcuk: #6B3FA8; --k-dize: #2B6A2C; --k-sayi: #8F4A0B; --k-etiket: #1F56A8; }
  @media (prefers-color-scheme: light) { :global(:root[data-tema="sistem"]) .kod { --k-sozcuk: #6B3FA8; --k-dize: #2B6A2C; --k-sayi: #8F4A0B; --k-etiket: #1F56A8; } }
  .yorum { color: var(--yazi-2); font-style: italic; }
  .sozcuk { color: var(--k-sozcuk); }
  .dize { color: var(--k-dize); }
  .sayi { color: var(--k-sayi); }
  .etiket { color: var(--k-etiket); }
  .gizli { margin: 0 1px; padding: 0 4px; border-radius: 4px; background: var(--hata); color: var(--zemin); font-size: .85em; }

  /* Room for both: a card with the tree beside the file. · İkisine de yer varsa: ağacı dosyanın yanında olan bir kart. */
  @media (min-width: 768px) {
    .perde { place-items: center; padding: 24px; background: var(--perde-renk); }
    .kart { width: min(76rem, 100%); height: 100%; max-height: 56rem; grid-template-columns: minmax(13rem, 17rem) minmax(0, 1fr); padding: 0; overflow: hidden; border-radius: var(--kose-4); background: var(--yuzey-1); box-shadow: var(--kat-2); }
    .kart.tek { width: min(60rem, 100%); grid-template-columns: minmax(0, 1fr); }
    header { grid-column: 1 / -1; }
    .kart.dosyada .agac { visibility: visible; }
    .kart:not(.tek) main { grid-column: 2; border-left: 1px solid var(--kenar-ince); }
    .dal { min-height: 34px; }
  }
</style>
