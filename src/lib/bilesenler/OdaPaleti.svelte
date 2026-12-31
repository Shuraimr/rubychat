<!--
  Ctrl+Space, the launcher: one field for everything (chats, commands, messages) from anywhere in the app. The search under the chat list
  only finds chats and people. The results are AramaSonuclari; this file is the card, its field and the preview.
  It stands in the same place however it was opened: beside the strip's button it ended up in the far left corner of the window.
  Ctrl+I toggles the right-hand preview of the selected chat's cached messages without opening the room.
  Ctrl+Space, launcher: uygulamanın her yerinden her şey için tek alan (sohbetler, komutlar, mesajlar). Sohbet listesinin altındaki arama
  yalnızca sohbet ve kişi bulur. Sonuçlar AramaSonuclari'dır; bu dosya kart, alanı ve önizlemedir.
  Nasıl açılırsa açılsın aynı yerde durur: şeritteki düğmenin yanında pencerenin en sol köşesine kaçıyordu.
  Ctrl+I odayı açmadan seçili sohbetin önbellekteki mesajlarını gösteren sağ önizlemeyi açıp kapatır.
-->
<script lang="ts" module>
  import type { OnizlemeMesaji } from "../api/tipler";

  interface OnizlemeKaydi {
    sonZaman: number | null;
    alinma: number;
    mesajlar: OnizlemeMesaji[];
  }

  // Small in-memory preview cache (per account, short TTL) to avoid re-reading SQLite on rapid arrow movement.
  // Hızlı ok tuşu hareketinde SQLite'ı tekrar okumamak için küçük bellek önbelleği (hesap başına, kısa ömürlü).
  const ONIZLEME_EN_COK = 24;
  const ONIZLEME_OMUR_MS = 30_000;
  let onbellekSahibi = "";
  const onizlemeOnbellek = new Map<string, OnizlemeKaydi>();

  function onbellekYaz(odaId: string, kayit: OnizlemeKaydi) {
    onizlemeOnbellek.delete(odaId);
    onizlemeOnbellek.set(odaId, kayit);
    if (onizlemeOnbellek.size > ONIZLEME_EN_COK) {
      const ilk = onizlemeOnbellek.keys().next().value;
      if (ilk !== undefined) onizlemeOnbellek.delete(ilk);
    }
  }

  const ONIZLEME_ANAHTARI = "rubychat.paletOnizleme";
  function onizlemeTercihOku(): boolean {
    try {
      return localStorage.getItem(ONIZLEME_ANAHTARI) === "1";
    } catch {
      return false;
    }
  }
  function onizlemeTercihYaz(acik: boolean) {
    try {
      localStorage.setItem(ONIZLEME_ANAHTARI, acik ? "1" : "0");
    } catch {
      /* storage blocked: kept for this session · depolama engelli: bu oturum için tutulur */
    }
  }
</script>

<script lang="ts">
  import { onDestroy, onMount, tick } from "svelte";
  import { ayniGrup } from "../gruplama";
  import { odaOnizleme } from "../api/komutlar";
  import { aramaDuzeni } from "../durum/aramaDuzeni.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { paletCik, paletGir, perdeCik, perdeGir } from "../gecis";
  import { t } from "../i18n";
  import { klavye } from "../klavyeKisayol.svelte";
  import { matrisBaglantiCoz } from "../matrisBaglanti";
  import { gunEtiketi, saatYaz } from "../zaman-bicim";
  import AramaSonuclari, { type Oge } from "./AramaSonuclari.svelte";
  import Avatar from "./Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import Ikon from "./Ikon.svelte";

  const ONIZLEME_ESIK = "(min-width: 760px)";

  /** What was already typed in the chat list comes along · Sohbet listesinde yazılmış olan da gelir */
  let sorgu = $state(klavye.paletSorgu);
  let secili = $state.raw<Oge>();
  let sonuclar = $state<{ tus: (e: KeyboardEvent) => void; etkin: () => string | undefined }>();
  let genislet = $state(onizlemeTercihOku());
  let genisEkran = $state(typeof window !== "undefined" ? window.matchMedia(ONIZLEME_ESIK).matches : true);

  let alan: HTMLInputElement | undefined = $state();
  let onizListe: HTMLDivElement | undefined = $state();

  let onizlemeMesajlar = $state.raw<OnizlemeMesaji[]>([]);
  let onizlemeYukleniyor = $state(false);
  let onizlemeHata = $state(false);
  let onizlemeIstek = 0;

  let katman = 0;

  const onizlemeAktif = $derived(genislet && genisEkran);
  const birak = () => void (klavye.palet = false);

  onMount(() => {
    klavye.paletSorgu = "";
    katman = gezinme.katmanAc(birak);
    const mq = window.matchMedia(ONIZLEME_ESIK);
    genisEkran = mq.matches;
    const guncelle = (e: MediaQueryListEvent) => (genisEkran = e.matches);
    mq.addEventListener("change", guncelle);
    alan?.focus({ preventScroll: true });
    return () => {
      mq.removeEventListener("change", guncelle);
    };
  });
  onDestroy(() => {
    onizlemeIstek++;
    gezinme.katmanBirak(katman);
  });

  // Selected room for the side preview: the selected chat, or the room of the selected message.
  // Yan önizleme için seçili oda: seçili sohbet ya da seçili mesajın odası.
  const seciliBaglanti = $derived(secili?.tur === "baglanti" ? matrisBaglantiCoz(sorgu.trim()) : null);
  const mesajOdasi = $derived(secili?.tur === "mesaj" ? secili.m.odaId : null);
  const seciliOda = $derived(secili?.tur === "sohbet" && !secili.o.alan ? secili.o : secili?.tur === "mesaj" ? (odalar.liste.find((o) => o.id === mesajOdasi) ?? null) : null);
  const seciliMesajId = $derived(secili?.tur === "mesaj" ? secili.m.olayId : null);
  const seciliAlan = $derived(secili?.tur === "sohbet" && secili.o.alan ? secili.o : null);
  const seciliKomut = $derived(secili?.tur === "komut" ? secili.k : null);

  // Debounced (120 ms) room preview fetch with request-id race guard and small memory cache.
  // 120 ms bekletmeli oda önizleme yüklemesi: istek kimliğiyle yarış koruması ve küçük bellek önbelleği.
  $effect(() => {
    const aktif = onizlemeAktif;
    const oda = seciliOda;
    const odaId = oda?.id ?? null;
    const sonZaman = oda?.sonZaman ?? null;
    if (!aktif || !odaId) {
      onizlemeIstek++;
      onizlemeYukleniyor = false;
      onizlemeHata = false;
      onizlemeMesajlar = [];
      return;
    }
    const sahip = oturum.ben?.kullaniciId ?? "";
    if (sahip !== onbellekSahibi) {
      onizlemeOnbellek.clear();
      onbellekSahibi = sahip;
    }
    const kayit = onizlemeOnbellek.get(odaId);
    const taze = !!kayit && kayit.sonZaman === sonZaman && Date.now() - kayit.alinma < ONIZLEME_OMUR_MS;
    if (taze && kayit) {
      onizlemeIstek++;
      onizlemeMesajlar = kayit.mesajlar;
      onizlemeYukleniyor = false;
      onizlemeHata = false;
      void tick().then(() => {
        if (onizListe) onizListe.scrollTop = onizListe.scrollHeight;
      });
      return;
    }
    const bu = ++onizlemeIstek;
    onizlemeMesajlar = kayit ? kayit.mesajlar : [];
    onizlemeYukleniyor = !kayit;
    onizlemeHata = false;
    const z = setTimeout(async () => {
      try {
        const sonuc = await odaOnizleme(odaId, 20);
        if (bu !== onizlemeIstek) return;
        onbellekYaz(odaId, { sonZaman, alinma: Date.now(), mesajlar: sonuc });
        onizlemeMesajlar = sonuc;
        onizlemeHata = false;
        await tick();
        if (bu === onizlemeIstek && onizListe) onizListe.scrollTop = onizListe.scrollHeight;
      } catch (e) {
        if (bu !== onizlemeIstek) return;
        console.error(e);
        onizlemeHata = true;
        onizlemeMesajlar = [];
      } finally {
        if (bu === onizlemeIstek) onizlemeYukleniyor = false;
      }
    }, 120);
    return () => clearTimeout(z);
  });

  function genisletDegistir() {
    genislet = !genislet;
    onizlemeTercihYaz(genislet);
    alan?.focus();
  }

  function tus(e: KeyboardEvent) {
    // Ctrl+I toggles the side preview panel without clashing with global shortcuts or Turkish layouts.
    // Ctrl+I genel kısayollarla ve Türkçe klavyeyle çakışmadan yan önizleme panelini açıp kapatır.
    if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey && (e.code === "KeyI" || e.key.toLowerCase() === "i" || e.key === "ı")) {
      e.preventDefault();
      e.stopPropagation();
      if (genisEkran) genisletDegistir();
    } else sonuclar?.tus(e);
  }

  /** Continues the previous preview message's group (same rule as the room timeline) · Önceki önizleme mesajının grubunu sürdürür (oda akışıyla aynı kural) */
  function grupDevam(i: number): boolean {
    return i > 0 && ayniGrup(onizlemeMesajlar[i - 1], onizlemeMesajlar[i]);
  }
  function gunFarkli(i: number): boolean {
    const m = onizlemeMesajlar[i];
    if (!m) return false;
    if (i === 0) return new Date(m.zaman).toDateString() !== new Date().toDateString();
    return new Date(m.zaman).toDateString() !== new Date(onizlemeMesajlar[i - 1].zaman).toDateString();
  }

  // ---- Height ---- · ---- Boy ----
  const BOY_ANAHTARI = "rubychat.paletBoyu";
  const EN_AZ_BOY = 160;
  let govde: HTMLElement | undefined = $state();
  /** px; null = the usual height · px; null = olağan boy */
  let boy = $state<number | null>(null);
  let cekis = $state.raw<{ y: number; boy: number } | null>(null);
  try {
    const n = Number(localStorage.getItem(BOY_ANAHTARI));
    if (n >= EN_AZ_BOY && n < 5000) boy = n;
  } catch {
    /* blocked storage: the usual height · depolama engelli: olağan boy */
  }
  function boyVer(n: number) {
    if (!govde) return;
    // As far as the window goes · Pencerenin yettiği kadar
    const yer = window.innerHeight - 16 - govde.getBoundingClientRect().top - (govde.parentElement!.getBoundingClientRect().bottom - govde.getBoundingClientRect().bottom);
    boy = Math.round(Math.max(EN_AZ_BOY, Math.min(yer, n)));
  }
  function boyYaz() {
    try {
      if (boy === null) localStorage.removeItem(BOY_ANAHTARI);
      else localStorage.setItem(BOY_ANAHTARI, String(boy));
    } catch {
      /* not kept, holds until the app closes · saklanamadı, uygulama kapanana dek geçerli */
    }
  }
  function cekBasla(e: PointerEvent) {
    if (e.button || !govde) return;
    // The search field keeps the keyboard · Klavye arama alanında kalır
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    cekis = { y: e.clientY, boy: govde.offsetHeight };
  }
  function cekBitir() {
    if (!cekis) return;
    cekis = null;
    boyYaz();
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="perde" onclick={() => gezinme.katmanKapat(katman)} in:perdeGir|global out:perdeCik|global></div>
<div
  class="palet"
  class:genis={onizlemeAktif}
  role="dialog"
  aria-modal="true"
  aria-label={t("klavye.kPalet")}
  in:paletGir|global
  out:paletCik|global
  onintrostart={(e) => (katman = gezinme.katmanTazele(katman, birak, e))}
>
  <div class="alan">
    <Ikon ad="ara" boyut={20} />
    <input
      bind:this={alan}
      bind:value={sorgu}
      onkeydown={tus}
      placeholder={t("palet.yer")}
      aria-label={t("palet.yer")}
      role="combobox"
      aria-expanded="true"
      aria-controls="palet-liste"
      aria-activedescendant={sonuclar?.etkin()}
      autocomplete="off"
      spellcheck="false"
    />
    {#if genisEkran}
      <button
        type="button"
        class="genislet-dugme"
        class:acik={genislet}
        aria-pressed={genislet}
        aria-label={t(genislet ? "palet.onizlemeKapat" : "palet.onizlemeAc")}
        title={t(genislet ? "palet.onizlemeKapat" : "palet.onizlemeAc")}
        onmousedown={(e) => e.preventDefault()}
        onclick={genisletDegistir}
      >
        <Ikon ad="yanPanel" boyut={18} />
        <span>{t("palet.onizlemeDugme")}</span>
      </button>
    {/if}
    <!-- Same height as "Önizle", and it really closes: it reads like a button · "Önizle" ile aynı boy ve gerçekten kapatır: düğme gibi duruyor -->
    <button type="button" class="genislet-dugme kapat" aria-label={t("eylem.kapat")} onmousedown={(e) => e.preventDefault()} onclick={() => gezinme.katmanKapat(katman)}>Esc</button>
  </div>

  <div class="govde" bind:this={govde} style:--boy={boy === null ? undefined : `${boy}px`}>
    <div class="sonuc-yeri">
      <AramaSonuclari bind:this={sonuclar} bind:sorgu bind:secili {alan} onkapat={() => gezinme.katmanKapat(katman)} />
    </div>
    {#if onizlemeAktif}
      <aside class="onizleme" aria-label={t("palet.onizlemeBaslik")}>
        {#if seciliBaglanti}
          <div class="oniz-ozet">
            <span class="komut-ikon"><Ikon ad="baglanti" boyut={22} /></span>
            <strong>{t("matrisBaglanti.paletAc")}</strong>
            <p class="bos">{seciliBaglanti.kimlik}</p>
          </div>
        {:else if seciliOda}
          <div class="oniz-ust">
            <Avatar harf={seciliOda.avatarHarf} mxc={seciliOda.avatarMxc} boyut={28} anahtar={sohbetRenk(seciliOda)} />
            <div class="oniz-baslik">
              <span class="oniz-ad">
                <span class="oniz-ad-metin">{seciliOda.ad}</span>
                {#if seciliOda.sifreli}<span class="kilit" title={t("oda.sifreli")}><Ikon ad="kilit" boyut={13} /></span>{/if}
              </span>
              <span class="oniz-not">{t("palet.onizlemeAcilmadan")}</span>
            </div>
          </div>
          <div class="oniz-liste" bind:this={onizListe}>
            {#if onizlemeYukleniyor}
              <p class="bos">{t("palet.onizlemeYukleniyor")}</p>
            {:else if onizlemeHata}
              <p class="bos hata">{t("palet.onizlemeHata")}</p>
            {:else if onizlemeMesajlar.length === 0}
              <p class="bos">{t("palet.onizlemeBos")}</p>
            {:else}
              {#each onizlemeMesajlar as m, i (m.olayId)}
                {#if gunFarkli(i)}
                  <div class="gun-ayirici"><span>{gunEtiketi(m.zaman)}</span></div>
                {/if}
                <div class="oniz-mesaj" class:kendi={m.kendi} class:devam={grupDevam(i)} class:vurgulu={seciliMesajId === m.olayId}>
                  <div class="oniz-mesaj-ust">
                    {#if !grupDevam(i)}<span class="oniz-kim">{m.kendi ? t("yerel.ben") : m.gonderenAd}</span>{/if}
                    <span class="oniz-saat">{saatYaz(m.zaman)}</span>
                  </div>
                  {#if m.tur === "sifreli"}
                    <p class="oniz-metin sifreli"><Ikon ad="kilit" boyut={13} /><span>{t("palet.sifreliNot")}</span></p>
                  {:else if m.tur === "medya"}
                    <p class="oniz-metin medya"><Ikon ad="galeri" boyut={13} /><span>{m.metin}</span></p>
                  {:else}
                    <p class="oniz-metin">{m.metin}</p>
                  {/if}
                </div>
              {/each}
            {/if}
          </div>
        {:else if seciliAlan}
          <div class="oniz-ozet">
            <Avatar harf={seciliAlan.avatarHarf} mxc={seciliAlan.avatarMxc} boyut={44} anahtar={seciliAlan.id} />
            <strong>{seciliAlan.ad}</strong>
            <p class="bos">{t("palet.onizlemeAlanNot")}</p>
          </div>
        {:else if seciliKomut}
          <div class="oniz-ozet">
            <span class="komut-ikon"><Ikon ad={seciliKomut.ikon} boyut={22} /></span>
            <strong>{seciliKomut.etiket}</strong>
            {#if seciliKomut.alt}<p class="bos">{seciliKomut.alt}</p>{/if}
            {#if seciliKomut.kisayol}<kbd>{seciliKomut.kisayol}</kbd>{/if}
            <p class="bos kucuk">{t("palet.onizlemeKomutNot")}</p>
          </div>
        {:else}
          <div class="oniz-ozet">
            <p class="bos">{t("palet.onizlemeSec")}</p>
          </div>
        {/if}
      </aside>
    {/if}
  </div>

  <div class="altlik">
    {#each t(aramaDuzeni.gorunenSuzgec.length > 1 ? "palet.ipucuSuzgec" : "palet.ipucu").split(" · ") as parca (parca)}
      {@const bosluk = parca.indexOf(" ")}
      <span class="tus" data-tus-ipucu><kbd>{parca.slice(0, bosluk)}</kbd>{parca.slice(bosluk + 1)}</span>
    {/each}
    <!-- Pull it down for a longer list; a double click brings the usual height back · Uzun liste için aşağı çek; çift tık olağan boya döndürür -->
    <div
      class="tutamak"
      class:cekiliyor={!!cekis}
      role="separator"
      aria-orientation="horizontal"
      aria-label={t("palet.uzat")}
      title={t("palet.uzat")}
      onpointerdown={cekBasla}
      onpointermove={(e) => { if (cekis) boyVer(cekis.boy + e.clientY - cekis.y); }}
      onpointerup={cekBitir}
      onpointercancel={cekBitir}
      ondblclick={() => { boy = null; boyYaz(); }}
    ></div>
  </div>
</div>

<style>
  .perde { position: fixed; inset: 0; z-index: 46; background: var(--perde-renk); }
  .palet {
    position: fixed; z-index: 47; top: min(14vh, 120px); left: 50%; translate: -50% 0;
    width: min(560px, calc(100vw - 32px)); max-height: calc(100vh - min(14vh, 120px) - 16px);
    display: flex; flex-direction: column; border-radius: var(--kose-3);
    background: color-mix(in srgb, var(--yuzey-2) var(--palet-oran, 100%), transparent); box-shadow: var(--kat-2); overflow: hidden;
    -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none);
  }
  .palet.genis { width: min(920px, calc(100vw - 32px)); }

  .alan {
    flex: none; display: flex; align-items: center; gap: .625rem;
    height: 3.25rem; padding: 0 .75rem 0 1.25rem;
    color: var(--yazi-2);
  }
  input { flex: 1; min-width: 0; height: 100%; background: none; border: 0; outline: none; color: var(--yazi); font-size: 1rem; }
  input::placeholder { color: var(--yazi-2); }
  kbd { font: inherit; font-size: .75rem; padding: .125rem .5rem; border-radius: var(--kose-0); background: var(--yuzey-3); color: var(--yazi-2); flex: none; }

  .genislet-dugme {
    flex: none; display: inline-flex; align-items: center; gap: .375rem;
    height: 2rem; padding: 0 .625rem; border-radius: var(--kose-2);
    background: var(--yuzey-3); color: var(--yazi-2); font-size: .8125rem; font-weight: 500;
    transition: opacity var(--sure-hizli) var(--egri-cikis);
  }
  .genislet-dugme:hover { color: var(--yazi); }
  .genislet-dugme.acik { background: var(--ton); color: var(--ton-ustu); }

  .alan { border-bottom: 1px solid var(--kenar-ince); }

  /* A fixed height, about six rows: the card neither runs down the window nor changes its size with every letter. The handle under it makes it longer.
     Sabit boy, yaklaşık altı satır: kart ne pencere boyunca uzar ne de her harfte boy değiştirir. Altındaki tutamak uzatır. */
  .govde { flex: 0 1 var(--boy, 20.5rem); min-height: 0; display: flex; overflow: hidden; }
  .palet.genis .govde { flex-basis: max(var(--boy, 0px), 26rem); }
  .sonuc-yeri { flex: 1; min-width: 0; min-height: 0; display: flex; }
  .palet.genis .sonuc-yeri { flex: 0 0 46%; max-width: 420px; }

  .komut-ikon { width: 2.75rem; height: 2.75rem; border-radius: var(--kose-2); display: grid; place-items: center; background: var(--yuzey-3); color: var(--vurgu); }
  .bos { margin: 0; padding: 1.5rem 1rem; text-align: center; font-size: .875rem; color: var(--yazi-2); }
  .bos.hata { color: var(--hata); }
  .bos.kucuk { padding-top: .25rem; font-size: .75rem; }

  /* Side preview panel · Yan önizleme paneli */
  .onizleme {
    flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column;
    border-left: 1px solid var(--kenar-ince); background: var(--yuzey-1);
    animation: oniz-gir var(--sure-gecis) var(--egri-ac);
  }
  @keyframes oniz-gir { from { opacity: 0; transform: translate3d(8px, 0, 0); } }
  /* Another kind of preview (a chat, then a command) fades in; going from chat to chat keeps the frame still.
     Başka türden önizleme (sohbetten komuta) belirir; sohbetten sohbete geçerken çerçeve yerinde durur. */
  .oniz-ust, .oniz-liste, .oniz-ozet { animation: oniz-belir var(--sure-orta) linear; }
  @keyframes oniz-belir { from { opacity: 0; } }
  .oniz-ust {
    flex: none; display: flex; align-items: center; gap: .625rem;
    padding: .625rem .875rem; border-bottom: 1px solid var(--kenar-ince);
  }
  .oniz-baslik { flex: 1; min-width: 0; display: grid; gap: 1px; }
  .oniz-ad {
    display: flex; align-items: center; gap: .375rem; min-width: 0;
    font-size: .875rem; font-weight: 600; color: var(--yazi);
  }
  .oniz-ad-metin { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kilit { flex: none; display: inline-flex; color: var(--yazi-2); }
  .oniz-not { font-size: .75rem; color: var(--yazi-2); }

  .oniz-liste {
    flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain;
    padding: .625rem .75rem; display: flex; flex-direction: column; gap: .375rem;
  }
  .gun-ayirici { display: flex; justify-content: center; padding: .25rem 0; }
  .gun-ayirici span {
    font-size: .6875rem; font-weight: 500; color: var(--yazi-2);
    padding: .125rem .5rem; border-radius: 999px; background: var(--yuzey-2);
  }
  .oniz-mesaj {
    padding: .375rem .625rem; border-radius: var(--kose-2); background: var(--yuzey-2);
    display: grid; gap: 2px;
  }
  .oniz-mesaj.kendi { background: var(--yuzey-3); }
  /* A group reads as one block: small gap, no repeated name, time pushed right · Grup tek blok okunur: küçük aralık, tekrar eden ad yok, saat sağda */
  .oniz-mesaj.devam { margin-top: -.25rem; }
  .oniz-mesaj.devam { grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; column-gap: .5rem; }
  .oniz-mesaj.devam .oniz-mesaj-ust { order: 2; }
  .oniz-mesaj.vurgulu { outline: 1px solid var(--vurgu); }
  .oniz-mesaj-ust { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; min-width: 0; }
  .oniz-kim {
    flex: 1; min-width: 0; font-size: .75rem; font-weight: 600; color: var(--vurgu);
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .oniz-mesaj.kendi .oniz-kim { color: var(--yazi); }
  .oniz-saat { flex: none; font-size: .6875rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  .oniz-metin {
    margin: 0; font-size: .8125rem; line-height: 1.38; color: var(--yazi);
    overflow: hidden; overflow-wrap: anywhere;
    display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical;
  }
  .oniz-metin.medya, .oniz-metin.sifreli {
    display: inline-flex; align-items: center; gap: .375rem;
    color: var(--yazi-2); font-style: italic;
  }

  .oniz-ozet {
    flex: 1; display: grid; align-content: center; justify-items: center; gap: .5rem;
    padding: 1.5rem; text-align: center;
  }
  .oniz-ozet strong { font-size: .9375rem; color: var(--yazi); }
  .oniz-ozet .bos { padding: 0; }

  .altlik {
    position: relative; flex: none; display: flex; flex-wrap: wrap; gap: .25rem 1rem; padding: .5rem 1.25rem .875rem; border-top: 1px solid var(--kenar-ince);
    font-size: .75rem; color: var(--yazi-2);
  }
  .tus { display: inline-flex; align-items: center; gap: .375rem; }
  /* The whole lower edge can be held, the small bar only shows where · Alt kenarın tamamı tutulur, küçük çubuk yalnızca yerini gösterir */
  .tutamak { position: absolute; left: 0; right: 0; bottom: 0; height: .875rem; cursor: ns-resize; touch-action: none; }
  .tutamak::after {
    content: ""; position: absolute; left: 50%; bottom: 5px; width: 2.25rem; height: 4px; margin-left: -1.125rem; border-radius: 2px;
    background: var(--yazi-2); opacity: .45; transition: opacity var(--sure-hizli) linear;
  }
  .tutamak.cekiliyor::after { opacity: 1; background: var(--vurgu); }
  @media (hover: hover) { .tutamak:hover::after { opacity: 1; } }

  /* Separate panels (Ben › Görünüm › Paneller): only the field floats on its own; the chats, the preview beside them and the bottom row stay one
     card (user, 2026-12-27). · Ayrık paneller (Ben › Görünüm › Paneller): yalnızca arama alanı ayrı yüzer; sohbetler, yanlarındaki önizleme ve alt
     satır tek kart kalır (kullanıcı, 2026-12-27). */
  :global(:root[data-panel-birlesim="ayrik"]) .palet { background: none; box-shadow: none; border-radius: 0; overflow: visible; }
  :global(:root[data-panel-birlesim="ayrik"]) :is(.alan, .govde, .altlik) { background: var(--yuzey-2); box-shadow: var(--kat-2); }
  :global(:root[data-panel-birlesim="ayrik"]) .alan { margin-bottom: 8px; border: 0; border-radius: var(--kose-3); }
  :global(:root[data-panel-birlesim="ayrik"]) .govde { border-radius: var(--kose-3) var(--kose-3) 0 0; }
  /* Its shadow must not fall on the part above it · Gölgesi üstündeki parçaya düşmesin */
  :global(:root[data-panel-birlesim="ayrik"]) .altlik { border-radius: 0 0 var(--kose-3) var(--kose-3); clip-path: inset(0 -40px -40px); }

  @media (max-width: 759px) {
    .genislet-dugme:not(.kapat), .onizleme { display: none; }
    .palet.genis { width: min(560px, calc(100vw - 32px)); }
    .palet.genis .sonuc-yeri { flex: 1; max-width: none; }
  }
</style>
