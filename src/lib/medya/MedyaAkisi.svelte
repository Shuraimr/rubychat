<!--
  Send screen: look at the chosen files, edit them (crop, rotate, trim, mute, quality), write a caption, send. Full screen on a phone, a card over
  the chat elsewhere. What is chosen lives in durum/gonderEkrani.svelte.ts; sending hands it to durum/medya.svelte.ts and closes at once, the
  rest shows as bubbles in the chat (MedyaBekleyenler, then the SDK's local echo).
  Gönderme ekranı: seçilen dosyalara bak, düzenle (kırp, döndür, kes, sessiz, kalite), açıklama yaz, gönder. Telefonda tam ekran, ötekilerde
  sohbetin üstünde bir kart. Seçilenler durum/gonderEkrani.svelte.ts'te durur; göndermek onları durum/medya.svelte.ts'ye verir ve hemen kapatır,
  gerisi sohbette balon olarak görünür (MedyaBekleyenler, sonra SDK'nın yerel yankısı).
-->
<script lang="ts">
  import { onMount } from "svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { EN_COK_OGE, duzenlenebilirMi, gonderEkrani as ekran } from "../durum/gonderEkrani.svelte";
  import { medya } from "../durum/medya.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { masaustuUygulama } from "../pano";
  import { katmanAc } from "./katman";
  import Kirpma from "./Kirpma.svelte";
  import { boyutYaz, m, sureYaz, type MetinAnahtari } from "./metin";
  import Oynatici from "./Oynatici.svelte";
  import { sesDosyasiMi } from "./oynatici";
  import { duzenlendiMi, type Duzenleme, type MedyaKalitesi } from "./resim";
  import VideoKesme from "./VideoKesme.svelte";

  type Katman = ReturnType<typeof katmanAc>;
  const KALITELER: [MedyaKalitesi, MetinAnahtari][] = [["dusuk", "kaliteDusuk"], ["standart", "kaliteStandart"], ["yuksek", "kaliteYuksek"], ["orijinal", "kaliteOrijinal"]];

  /** Opened from the chat's "+", so the chooser opens by itself. · Sohbetin "+"sından açıldı; seçici kendiliğinden açılır. */
  const secerek = ekran.kaynak;
  const odaAdi = odalar.liste.find((o) => o.id === ekran.odaId)?.ad ?? "";

  let girdi: HTMLInputElement;
  let yazi = $state<HTMLTextAreaElement>();
  let oynatici = $state<{ sar: (sn: number) => void; duraklat: () => void }>();
  let zaman = $state(0);
  // What stands over the screen; each one is a layer of its own, so back and Escape close only that. · Ekranın üstünde duranlar; her biri ayrı katmandır, geri ve Escape yalnızca onu kapatır.
  let ustte = $state<"kirp" | "kalite" | "onay" | null>(null);
  let ustKatman: Katman | undefined;

  const oge = $derived(ekran.secilen);
  const v = $derived(oge?.video ?? null);
  const kodlayici = $derived(medya.yetenek.videoSikistirma);
  const sinirMb = $derived(Math.max(1, Math.round(medya.yuklemeSiniri / 1_048_576)));
  const kaliteOlur = $derived(ekran.ogeler.some((o) => duzenlenebilirMi(o) || (!!o.video && kodlayici)));
  const toplam = (k: MedyaKalitesi) => ekran.ogeler.reduce((t, o) => t + ekran.boyut(o, k), 0);
  const boyutMetni = (k: MedyaKalitesi) => (k === "orijinal" && !ekran.ogeler.some((o) => duzenlendiMi(o.duz)) ? boyutYaz(toplam(k)) : m("tahmini", { boyut: boyutYaz(toplam(k)) }));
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
    const katman = katmanAc("medya-akis", () => ekran.kapat());
    // The tap that opened this is still a fresh user gesture, so the chooser may open right away. · Burayı açan dokunma hâlâ taze bir kullanıcı hareketidir; seçici hemen açılabilir.
    if (secerek) girdi.click();
    // Some Android WebViews never fire `cancel` when the picker is dismissed: when the page regains focus with nothing chosen, leave.
    // Bazı Android WebView'leri seçici kapatılınca `cancel` yollamaz: sayfa hiçbir şey seçilmeden odağı geri alınca akıştan çık.
    const odakGeldi = () => setTimeout(secimYok, 1200);
    if (secerek) window.addEventListener("focus", odakGeldi, { once: true });
    return () => {
      window.removeEventListener("focus", odakGeldi);
      ustKatman?.birak();
      katman.birak();
    };
  });

  function secimYok() {
    if (!ekran.ogeler.length && ekran.bekleniyor === null) ekran.kapat();
  }
  function secildi() {
    const d = Array.from(girdi.files ?? []);
    girdi.value = "";
    if (d.length) void ekran.al(d);
    else secimYok();
  }

  // On a computer the caption is ready to type in as soon as there is something to send. · Bilgisayarda gönderilecek bir şey olur olmaz açıklama yazılmaya hazırdır.
  $effect(() => {
    if (masaustuUygulama && oge) yazi?.focus({ preventScroll: true });
  });
  $effect(() => {
    void ekran.aciklama;
    if (!yazi) return;
    yazi.style.height = "auto";
    yazi.style.height = `${Math.min(yazi.scrollHeight, 132)}px`;
  });
  // The real size of the picture on the screen, once the choices have settled. · Seçimler durulunca ekrandaki resmin gerçek boyutu.
  $effect(() => {
    const o = oge;
    void ekran.kalite;
    if (!o?.boyut || ustte === "kirp") return;
    void JSON.stringify(o.duz);
    const t = setTimeout(() => void ekran.olc(o), 300);
    return () => clearTimeout(t);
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
  function gonder(onaylandi = false) {
    if (!ekran.hazir) return;
    if (!onaylandi && ekran.ogeler.some((o) => ekran.ustverisiKalir(o))) ustAc("onay");
    else ekran.gonder();
  }

  function tus(e: KeyboardEvent) {
    if (e.defaultPrevented || e.isComposing || ustte || e.ctrlKey || e.altKey || e.metaKey) return;
    const h = e.target as HTMLElement;
    const yazida = h === yazi;
    if (e.key === "Enter" && !e.shiftKey && !e.repeat && masaustuUygulama && tercihler.d.enterGonder) {
      if (!yazida && h.closest("button, a, input, select, [role='slider']")) return;
      e.preventDefault();
      gonder();
    } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && ekran.ogeler.length > 1 && (!yazida || !ekran.aciklama)) {
      e.preventDefault();
      sec(Math.min(ekran.ogeler.length - 1, Math.max(0, ekran.secili + (e.key === "ArrowLeft" ? -1 : 1))));
    }
  }
</script>

<svelte:window onkeydown={tus} />

<div class="akis" role="dialog" aria-modal="true" aria-label={m("gonder")} data-gonder-ekrani in:perdeGir|global out:perdeCik|global>
  <input bind:this={girdi} type="file" hidden multiple={secerek !== "kamera"} accept={secerek === "galeri" || secerek === "kamera" ? "image/*,video/*" : undefined} capture={secerek === "kamera" ? "environment" : undefined} onchange={secildi} oncancel={secimYok} />

  <div class="kart" in:menuGir|global out:menuCik|global>
    {#if ustte === "kirp" && oge}
      <Kirpma dosya={oge.dosya} duz={oge.duz} onbitti={kirpildi} oniptal={ustKapat} />
    {:else}
      <header>
        <button type="button" class="simge-dugme" onclick={() => ekran.kapat()} aria-label={m("kapat")} title={m("kapat")}><Ikon ad="kapat" /></button>
        <strong dir="auto">{odaAdi}</strong>
        {#if oge && duzenlenebilirMi(oge)}
          <button type="button" class="simge-dugme" onclick={() => ustAc("kirp")} aria-label={m("kirp")} title={m("kirp")}><Ikon ad="kirp" /></button>
          <button type="button" class="simge-dugme" onclick={() => ekran.dondur(oge)} aria-label={m("dondur")} title={m("dondur")}><Ikon ad="yenile" /></button>
        {:else if v && kodlayici}
          <button type="button" class="simge-dugme" onclick={() => (v.sessiz = !v.sessiz)} aria-pressed={v.sessiz} aria-label={m(v.sessiz ? "sesAc" : "sesKapat")} title={m(v.sessiz ? "sesAc" : "sesKapat")}><Ikon ad={v.sessiz ? "sesYok" : "hoparlor"} /></button>
        {/if}
        {#if ekran.ogeler.length > 1}
          <button type="button" class="simge-dugme" onclick={() => ekran.kaldir(ekran.secili)} aria-label={m("kaldir")} title={m("kaldir")}><Ikon ad="cop" /></button>
        {/if}
      </header>

      <div class="sahne">
        {#if !oge}
          {#if ekran.bekleniyor !== null}
            <p class="bekle"><i class="yuklenme"></i>{ekran.bekleniyor ? m("paketleniyor", { ad: ekran.bekleniyor }) : m("hazirlaniyor")}</p>
          {:else}
            <button type="button" class="buton tonlu kucuk" onclick={() => girdi.click()}>{m("dosyaSec")}</button>
          {/if}
        {:else if oge.tur === "resim" && (oge.boyut || !oge.incelendi)}
          <img src={oge.onizlemeUrl} alt={oge.dosya.name} decoding="async" draggable="false" />
        {:else if v}
          {#key oge.id}
            <div class="video">
              <Oynatici bind:this={oynatici} tur="video" kip="onizleme" src={oge.url} dosyaAdi={oge.dosya.name} sureBilgisi={v.sure} anahtar={String(oge.id)} zorlaSessiz={v.sessiz} basla={v.basla} bitis={v.bitis} onZaman={(z) => (zaman = z)} />
            </div>
          {/key}
        {:else if sesDosyasiMi(oge.mime, oge.dosya.name)}
          {#key oge.id}<Oynatici tur="ses" kip="onizleme" src={oge.url} dosyaAdi={oge.dosya.name} anahtar={String(oge.id)} />{/key}
        {:else}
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
            {#if ekran.bekleniyor !== null}
              <span class="kare" title={ekran.bekleniyor}><i class="yuklenme kucuk"></i></span>
            {:else if ekran.ogeler.length < EN_COK_OGE}
              <button type="button" class="kare ekle" onclick={() => girdi.click()} aria-label={m("ekle")} title={m("ekle")}><Ikon ad="artik" boyut={20} /></button>
            {/if}
            {#if kaliteOlur}
              <button type="button" class="kalite" onclick={() => (ustte === "kalite" ? ustKapat() : ustAc("kalite"))} aria-expanded={ustte === "kalite"} aria-haspopup="menu">
                <b>{m(KALITELER.find(([k]) => k === ekran.kalite)![1])}</b><span>{boyutMetni(ekran.kalite)}</span><Ikon ad="asagiOk" boyut={16} />
              </button>
            {:else if oge.tur !== "dosya" || ekran.ogeler.length > 1}
              <span class="toplam">{boyutYaz(toplam("orijinal"))}</span>
            {/if}
            {#if ustte === "kalite"}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
              <div class="menu-disi" onclick={ustKapat}></div>
              <div class="menu" role="menu" aria-label={m("kalite")} style:transform-origin="right bottom" in:menuGir|global out:menuCik|global>
                {#each KALITELER as [k, ad] (k)}
                  <button type="button" role="menuitemradio" aria-checked={ekran.kalite === k} onclick={() => { ekran.kalite = k; ustKapat(); }}><b>{m(ad)}</b><span>{boyutMetni(k)}</span></button>
                {/each}
              </div>
            {/if}
          </div>
        {/if}

        {#if ekran.sinirAsiyor}
          <div class="sinir" role="alert">
            <span>{m("orijinalSinirAsiyor", { mb: sinirMb })}</span>
            <button type="button" class="buton birincil kucuk" onclick={() => (ekran.kalite = "standart")}>{m("sigdir")}</button>
          </div>
        {:else}
          <div class="yaz">
            <textarea bind:this={yazi} rows="1" bind:value={ekran.aciklama} placeholder={m("aciklamaEkle")} maxlength="1000" enterkeyhint={masaustuUygulama && tercihler.d.enterGonder ? "send" : "enter"}></textarea>
            <button type="button" class="gonder" onclick={() => gonder()} disabled={!ekran.hazir} aria-label={m("gonder")} title={m("gonder")}><Ikon ad="yukari" />{#if ekran.ogeler.length > 1}<span>{ekran.ogeler.length}</span>{/if}</button>
          </div>
        {/if}
      </div>
    {/if}
  </div>

  {#if ustte === "onay"}
    <div class="onay" in:perdeGir out:perdeCik>
      <div class="onay-kart" role="alertdialog" aria-modal="true" aria-label={m("ustveriSilinemediBaslik")}>
        <h3>{m("ustveriSilinemediBaslik")}</h3>
        <p>{m("ustveriSilinemediMetin")}</p>
        <div class="form-eylem">
          <button type="button" class="buton cizgili" onclick={ustKapat}>{m("vazgec")}</button>
          <button type="button" class="buton birincil" onclick={() => gonder(true)}>{m("yineDeGonder")}</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .akis { --akis-zemin: var(--zemin); position: fixed; inset: 0; z-index: 150; display: grid; color: var(--yazi); }
  .kart { min-height: 0; min-width: 0; display: flex; flex-direction: column; overflow: hidden; padding: 0 var(--pay-sag) 0 var(--pay-sol); background: var(--akis-zemin); }
  header { display: flex; align-items: center; gap: 4px; padding: calc(8px + env(safe-area-inset-top)) 8px 8px; }
  header strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  header .simge-dugme[aria-pressed="true"] { color: var(--vurgu); }

  /* The one cell is exactly as big as the free space: only then "at most 100% high" means something, and a tall picture is shown whole.
     Tek hücre boş alan kadardır: "en fazla %100 yükseklik" ancak o zaman bir anlam taşır ve uzun resim bütün görünür. */
  .sahne { position: relative; flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); place-items: center; padding: 8px; background: var(--zemin); }
  .sahne > img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 8px; }
  .video { width: 100%; height: 100%; min-height: 0; }
  .bekle { display: flex; align-items: center; gap: 12px; margin: 0; color: var(--yazi-2); overflow-wrap: anywhere; }
  .dosya { display: grid; justify-items: center; gap: 8px; max-width: 24rem; padding: 16px; text-align: center; overflow-wrap: anywhere; color: var(--yazi-2); }
  .dosya strong { color: var(--yazi); font-weight: 600; }
  .dosya span { font-size: .875rem; }
  .not { margin: 0; color: var(--yazi-2); font-size: .8125rem; line-height: 1.4; }

  .alt { display: flex; flex-direction: column; gap: 8px; padding: 8px 12px calc(10px + env(safe-area-inset-bottom)); }
  .satir { position: relative; display: flex; align-items: center; gap: 6px; }
  /* As wide as its pictures and no wider, so "+" follows the last one and stays in sight when they scroll. · Resimleri kadar geniş, daha fazla değil: "+" sonuncunun ardından gelir, kaydırılınca da görünür kalır. */
  .serit { flex: 0 1 auto; min-width: 0; display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding: 2px; }
  .kare { position: relative; flex: none; width: 48px; height: 48px; display: grid; place-items: center; overflow: hidden; border-radius: 10px; background: var(--yuzey-3); color: var(--yazi-2); }
  .kare img { width: 100%; height: 100%; object-fit: cover; }
  .kare[aria-selected="true"] { outline: 2px solid var(--vurgu); }
  .kare[aria-selected="false"] img { opacity: .62; }
  .kare span { position: absolute; right: 2px; bottom: 2px; padding: 0 4px; border-radius: 5px; background: color-mix(in srgb, var(--zemin) 80%, transparent); color: var(--yazi); font-size: .625rem; font-variant-numeric: tabular-nums; }
  .kare.ekle { background: none; border: 1px dashed var(--kenar); }
  .kalite, .toplam { flex: none; margin-left: auto; font-size: .8125rem; font-variant-numeric: tabular-nums; color: var(--yazi-2); }
  .kalite { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 10px; border-radius: 12px; }
  .kalite b, .menu b { font-weight: 600; color: var(--yazi); }
  .kalite[aria-expanded="true"] { background: var(--basili); }
  .menu-disi { position: fixed; inset: 0; z-index: 1; }
  .menu { position: absolute; right: 0; bottom: calc(100% + 6px); z-index: 2; min-width: 13rem; padding: 6px; border-radius: 14px; background: var(--yuzey-ust); box-shadow: var(--kat-2); }
  .menu button { width: 100%; min-height: 44px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; gap: 24px; border-radius: 10px; font-size: .875rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .menu button[aria-checked="true"], .menu button[aria-checked="true"] b { background: var(--ton); color: var(--ton-ustu); }
  @media (hover: hover) {
    .kalite[aria-expanded="false"]:hover, .menu button[aria-checked="false"]:hover, .kare.ekle:hover { background: var(--uzerine); }
    .kare[aria-selected="false"]:hover img { opacity: 1; }
  }
  .sinir { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 44px; font-size: .8125rem; line-height: 1.4; color: var(--bekliyor); }
  .yaz { display: flex; align-items: flex-end; gap: 8px; }
  textarea { flex: 1; min-width: 0; min-height: 44px; max-height: 132px; padding: 10px 14px; border: 1px solid var(--kenar-ince); border-radius: 12px; background: var(--yuzey-2); color: var(--yazi); font: inherit; line-height: 1.4; resize: none; }
  .gonder { flex: none; min-width: 48px; height: 44px; padding: 0 12px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; border-radius: 12px; background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; font-weight: 600; }
  .gonder:disabled { opacity: .38; }

  .onay { position: fixed; inset: 0; z-index: 1; display: grid; place-items: center; padding: 16px; background: color-mix(in srgb, var(--zemin) 60%, transparent); }
  .onay-kart { width: min(25rem, 100%); padding: 20px; display: grid; gap: 12px; border-radius: 20px; background: var(--yuzey-ust); box-shadow: var(--kat-2); }
  .onay-kart h3, .onay-kart p { margin: 0; }
  .onay-kart h3 { font-size: 1.0625rem; font-weight: 600; }
  .onay-kart p { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }

  /* Room beside it: a card, and the chat stays in sight behind. · Yanında yer varsa: bir kart; sohbet arkasında görünür kalır. */
  @media (min-width: 768px) and (min-height: 501px) {
    .akis { --akis-zemin: var(--yuzey-1); place-items: center; padding: 24px; background: color-mix(in srgb, var(--zemin) 62%, transparent); }
    .kart { width: min(52rem, 100%); height: min(46rem, 100%); padding: 0; border-radius: 20px; box-shadow: var(--kat-2); }
  }
  /* A landscape phone is too low for three rows: the picture on the left, everything else beside it. · Yatay telefon üç satır için fazla alçak: resim solda, gerisi yanında. */
  :global(:root[data-sekil="yatay"]) .kart { display: grid; grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) min(22rem, 46%); }
  :global(:root[data-sekil="yatay"]) .sahne { grid-area: 1 / 1 / -1 / 2; }
  :global(:root[data-sekil="yatay"]) header { grid-area: 1 / 2; }
  :global(:root[data-sekil="yatay"]) .alt { grid-area: 2 / 2; justify-content: flex-end; }
</style>
