<!--
  Chat look sheet, like WhatsApp: scope, a tall live preview, wallpaper tiles (solid colours + own photo), dimming and message text size.
  Everything is saved at once (localStorage via sohbetGorunum) and applied to the room.
  Sohbet görünümü sayfası, WhatsApp gibi: kapsam, uzun canlı önizleme, duvar kâğıdı karoları (düz renkler + kendi fotoğrafın), karartma ve
  mesaj yazı boyutu. Her şey anında kaydedilir (sohbetGorunum ile localStorage) ve odaya uygulanır.
-->
<script lang="ts">
  import { gorunumStili, sohbetGorunumu, ZEMINLER, ZEMIN_RENKLERI } from "../durum/sohbetGorunum.svelte";
  import { zeminKaydet, zeminSil, zeminUrl } from "../durum/zeminResmi";
  import { dil, t, type Anahtar as TrAnahtar } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import Ikon from "./Ikon.svelte";
  import Secici from "./Secici.svelte";
  import SohbetZemini from "./SohbetZemini.svelte";

  /** odaId null = global only; gomulu = in the page itself, not a sheet (Ayarlar › Görünüm) · odaId null = yalnızca genel; gomulu = ayrı sayfa değil, sayfanın içinde (Ayarlar › Görünüm) */
  let { odaId = null, gomulu = false, onkapat = () => {} }: { odaId?: string | null; gomulu?: boolean; onkapat?: () => void } = $props();

  // Scope: "bu sohbet" is on while the room has its own override · Kapsam: odanın kendi ayarı varken "bu sohbet" açık
  const buSohbet = $derived(!!odaId && sohbetGorunumu.ozelMi(odaId));
  const g = $derived(sohbetGorunumu.al(odaId));
  const hedef = $derived(buSohbet ? odaId : null);

  const yaz = <K extends keyof typeof g>(k: K, v: (typeof g)[K]) => sohbetGorunumu.yaz(hedef, k, v);
  function kapsamSec(bu: boolean) {
    if (!odaId) return;
    if (bu) sohbetGorunumu.odaOzellestir(odaId);
    else sohbetGorunumu.odaSifirla(odaId);
  }

  const kapsamlar = $derived<{ id: "bu" | "tum"; ad: string }[]>([
    { id: "bu", ad: t("ozellestir.kapsamBu") },
    { id: "tum", ad: t("ozellestir.kapsamTum") },
  ]);
  /** The picked photo, shown in its tile and kept while a colour is chosen: going back to it needs no second pick · Seçilen fotoğraf; karosunda görünür, renk seçilince de durur: geri dönmek için yeniden seçilmez */
  let foto = $state<string | null>(null);
  let silinen = $state(0);
  $effect(() => {
    const anahtar = hedef ?? "genel";
    void g.surum;
    void silinen;
    let iptal = false;
    void (async () => {
      const u = (await zeminUrl(anahtar)) ?? (await zeminUrl("genel"));
      if (!iptal) foto = u;
    })();
    return () => (iptal = true);
  });
  let girdi: HTMLInputElement | undefined = $state();
  let fotoMesgul = $state(false);
  let fotoHata = $state<string | null>(null);

  const yaziYuzde = $derived(Math.round(g.yazi * 100));
  const yuzdeMetin = (n: number) => (dil === "en" ? `${n}%` : `%${n}`);

  // Photo background: picked from the device, compressed and kept ONLY on this device (IndexedDB), never uploaded.
  // Fotoğraf arka planı: cihazdan seçilir, sıkıştırılır ve YALNIZCA bu cihazda (IndexedDB) durur, asla yüklenmez.
  async function fotoSec(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = "";
    if (!f || fotoMesgul) return;
    fotoMesgul = true;
    fotoHata = null;
    try {
      if (await zeminKaydet(hedef ?? "genel", f)) {
        yaz("surum", Date.now());
        yaz("resim", true);
      } else {
        fotoHata = t("kirp.hata");
      }
    } catch {
      fotoHata = t("kirp.hata");
    } finally {
      fotoMesgul = false;
    }
  }
  async function fotoKaldir() {
    if (fotoMesgul) return;
    fotoMesgul = true;
    fotoHata = null;
    try {
      await zeminSil(hedef ?? "genel");
      yaz("resim", false);
      silinen++;
    } finally {
      fotoMesgul = false;
    }
  }
</script>

{#snippet icerik()}
  {#if odaId}<Secici secenekler={kapsamlar} deger={buSohbet ? "bu" : "tum"} sec={(id) => kapsamSec(id === "bu")} etiket={t("ozellestir.baslik")} />{/if}

  <!-- Live preview: the same variables the room uses · Canlı önizleme: odanın kullandığı aynı değişkenler -->
  <div class="onizleme" style={gorunumStili(g)} style:background={ZEMIN_RENKLERI[g.zemin]}>
    <SohbetZemini {g} resimAnahtari={hedef ?? "genel"} />
    <div class="o-gelen" style:font-size="calc(.9375rem * {g.yazi})">{t("ozellestir.onizGelen")}</div>
    <div class="o-giden" style:font-size="calc(.9375rem * {g.yazi})">{t("ozellestir.onizGiden")}</div>
  </div>

  <section class="bolum">
    <div class="bolum-ust">
      <h3>{t("ozellestir.arkaPlan")}</h3>
      {#if g.resim && foto}
        <span class="foto-is">
          <button type="button" class="buton metin kucuk" disabled={fotoMesgul} onclick={() => girdi?.click()}>{t("ozellestir.fotoDegistir")}</button>
          <button type="button" class="buton metin kucuk kirmizi" disabled={fotoMesgul} onclick={() => void fotoKaldir()}>{t("ozellestir.fotoKaldir")}</button>
        </span>
      {/if}
    </div>
    <div class="karolar" role="radiogroup" aria-label={t("ozellestir.arkaPlan")}>
      <button type="button" class="karo foto" class:dolu={!!foto} class:aktif={g.resim && !!foto} class:kilitli={fotoMesgul} role="radio" aria-checked={g.resim && !!foto} aria-label={t(foto ? "ozellestir.foto" : "ozellestir.fotoSec")} onclick={() => (foto && !g.resim ? yaz("resim", true) : girdi?.click())}>
        {#if foto}<img src={foto} alt="" draggable="false" />{/if}
        {#if fotoMesgul}<span class="yuklenme"></span>{:else if !foto}<Ikon ad="galeri" boyut={24} />{:else if g.resim}<span class="tik"><Ikon ad="onay" boyut={20} /></span>{/if}
      </button>
      {#each ZEMINLER as z (z)}
        {@const secili = !(g.resim && foto) && g.zemin === z}
        <button type="button" class="karo" class:aktif={secili} class:siyah={z === "amoled"} role="radio" aria-checked={secili} aria-label={t(`ozellestir.zemin.${z}` as TrAnahtar)} style:background={ZEMIN_RENKLERI[z]} onclick={() => { yaz("resim", false); yaz("zemin", z); }}>
          {#if secili}<Ikon ad="onay" boyut={22} />{/if}
        </button>
      {/each}
    </div>
    <input bind:this={girdi} type="file" accept="image/*" hidden disabled={fotoMesgul} onchange={fotoSec} aria-label={t("ozellestir.fotoSec")} />
    {#if fotoHata}
      <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{fotoHata}</span></p>
    {/if}
    {#if g.resim && foto}
      <label class="kaydirici">
        <span class="kaydirici-ust"><span>{t("ozellestir.bulanik")}</span><span class="deger mono">{yuzdeMetin(g.bulanik)}</span></span>
        <input type="range" min="0" max="100" step="10" value={g.bulanik} aria-label={t("ozellestir.bulanik")} oninput={(e) => yaz("bulanik", Number(e.currentTarget.value))} />
      </label>
      <label class="kaydirici">
        <span class="kaydirici-ust"><span>{t("ozellestir.karart")}</span><span class="deger mono">{yuzdeMetin(g.karart)}</span></span>
        <input type="range" min="0" max="80" step="5" value={g.karart} aria-label={t("ozellestir.karart")} oninput={(e) => yaz("karart", Number(e.currentTarget.value))} />
      </label>
    {/if}
    <p class="not">{t("ozellestir.fotoNot")}</p>
  </section>

  <section class="bolum">
    <div class="bolum-ust">
      <h3>{t("ozellestir.yazi")}</h3>
      <span class="deger mono">{yuzdeMetin(yaziYuzde)}</span>
    </div>
    <input type="range" min="0.85" max="1.3" step="0.05" value={g.yazi} aria-label={t("ozellestir.yazi")} oninput={(e) => yaz("yazi", Number(e.currentTarget.value))} />
    {#if g.yazi !== 1}
      <button type="button" class="buton metin kucuk sifirla" onclick={() => yaz("yazi", 1)}>{t("gorunum.varsayilan")}</button>
    {/if}
  </section>
{/snippet}

{#if gomulu}{@render icerik()}{:else}<AltSayfa baslik={t("ozellestir.baslik")} {onkapat}>{@render icerik()}</AltSayfa>{/if}

<style>
  .onizleme { position: relative; overflow: hidden; isolation: isolate; min-height: 12rem; display: grid; align-content: end; gap: var(--grup-aralik, .5rem); padding: 1rem; border-radius: var(--kose-3); border: 1px solid var(--kenar-ince); }
  .o-gelen, .o-giden { position: relative; z-index: 1; max-width: 78%; padding: var(--balon-dolgu); border-radius: var(--balon-r); }
  .o-gelen { background: var(--gelen-dolgu); justify-self: start; border-bottom-left-radius: var(--kose-0); }
  .o-giden { background: var(--giden-dolgu); justify-self: end; border-bottom-right-radius: var(--kose-0); }
  .bolum { display: grid; gap: .5rem; }
  .bolum-ust { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  h3 { font-family: var(--yazi-tipi); font-size: .875rem; font-weight: 600; color: var(--vurgu); }
  .deger { padding: .125rem .5rem; border-radius: var(--kose-1); background: var(--ton); color: var(--ton-ustu); font-size: .75rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  /* Nine tiles: five and four · Dokuz karo: beş ve dört */
  .karolar { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: .5rem; }
  .karo { position: relative; aspect-ratio: 1; border-radius: var(--kose-3); border: 1px solid var(--kenar); display: inline-flex; align-items: center; justify-content: center; color: var(--yazi); outline: 2px solid transparent; outline-offset: 2px; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .karo.aktif { outline-color: var(--vurgu); border-radius: var(--kose-3); }
  /* Chosen = the ring outside, keyboard = the ring inside · Seçili = dıştaki halka, klavye = içteki halka */
  .karo:focus-visible { outline-color: currentColor; outline-offset: -4px; }
  /* Black in both themes, so its tick and ring are always light · İki temada da siyah; tiki ve halkası hep açık renkli */
  .siyah { color: white; }
  .karo.kilitli { opacity: .55; pointer-events: none; }
  .foto { background: var(--ton); color: var(--ton-ustu); border-color: transparent; cursor: pointer; }
  .foto.dolu { overflow: hidden; }
  .foto img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .foto > .yuklenme { position: relative; }
  .tik { position: relative; display: inline-flex; padding: 6px; border-radius: var(--kose-2); background: var(--vurgu); color: var(--vurgu-ustu); }
  .foto-is { display: inline-flex; }
  .kaydirici { display: grid; gap: .25rem; margin-top: .25rem; font-size: .8125rem; color: var(--yazi-2); }
  .kaydirici-ust { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .not { font-size: .75rem; line-height: 1.4; color: var(--yazi-2); }
  .sifirla { justify-self: end; }
  input[type="range"] { width: 100%; height: 2.75rem; accent-color: var(--vurgu); }
  @media (hover: hover) and (pointer: fine) { input[type="range"] { height: 2rem; } }
</style>
