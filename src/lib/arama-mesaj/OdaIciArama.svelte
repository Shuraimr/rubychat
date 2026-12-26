<!--
  In-chat search bar: stands exactly where the composer does, in its shape and height, so opening it moves nothing (user, 2026-12-26: "too crude").
  One row where there is room: back, the words, the filters (Kimden: who wrote it, Medya: media in the loaded history), then "3/17", ˄ ˅ and Liste
  (the results as a list). In a narrow room the filters and the steps float in a row above the field. The steps appear only with results to walk
  through. Results come from the instant message index limited to this room (MesajAramasi); stepping uses the same jump as search results (atlama).
  It is a back-button layer: back closes it and the composer returns.
  Sohbet içi arama çubuğu: yazma alanının tam yerinde, onun biçiminde ve yüksekliğinde durur; açılınca hiçbir şey yerinden oynamaz (kullanıcı,
  2026-12-26: "aşırı kaba"). Yer varsa tek satır: geri, aranan sözcük, süzgeçler (Kimden: kim yazmış, Medya: yüklenen geçmişteki medya), sonra
  "3/17", ˄ ˅ ve Liste (sonuçlar liste olarak). Dar odada süzgeçler ve oklar alanın üstünde bir satırda yüzer. Oklar yalnızca gezilecek sonuç
  varken görünür. Sonuçlar bu odayla sınırlı anlık mesaj dizininden gelir (MesajAramasi); adımlama arama sonuçlarıyla aynı atlamayı kullanır (atlama).
  Geri tuşu katmanıdır: geri kapatır ve yazma alanı döner.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import Avatar from "../bilesenler/Avatar.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { menuCik, menuGir } from "../gecis";
  import { t } from "../i18n";
  import { atlama, EN_AZ_KARAKTER, MesajAramasi } from "./durum.svelte";
  import MesajAramaSonuclari from "./MesajAramaSonuclari.svelte";

  let {
    odaId,
    onkapat,
    aktifOlay = $bindable(null),
    sorgu = $bindable(""),
    vimKipi = false,
    adimBagla,
    durumDegis,
    vurguDegis,
    yukseklik = $bindable(0),
  }: {
    odaId: string;
    onkapat: () => void;
    aktifOlay?: string | null;
    sorgu?: string;
    /** Opened via Vim "/" or ":ara": Enter confirms and leaves focus for n/N · Vim "/" veya ":ara" ile açıldı: Enter onaylar ve n/N için odağı bırakır */
    vimKipi?: boolean;
    /** Exposes step/focus/close helpers to keyboard shortcuts · Klavye kısayollarına adımlama/odak/kapatma yardımcılarını verir */
    adimBagla?: (api: { adim: (yon: -1 | 1) => string | null; odakla: () => void; kapat: () => void } | null) => void;
    /** Reports match index/total for the mode indicator · Kip göstergesi için eşleşme sırası/toplamını bildirir */
    durumDegis?: (d: { sira: number; toplam: number }) => void;
    /** The words of the current results and the events they matched (the room highlights only those bubbles)
     *  Güncel sonuçların kelimeleri ve eşleştikleri olaylar (oda yalnızca o balonları vurgular) */
    vurguDegis?: (v: { sorgu: string; idler: Set<string> }) => void;
    /** Height of the bar; the messages leave that much room under them · Çubuğun yüksekliği; mesajlar altında o kadar yer bırakır */
    yukseklik?: number;
  } = $props();

  const motor = new MesajAramasi();
  let alan: HTMLInputElement | undefined = $state();
  let kimden = $state<string | null>(null);
  let kimdenAcik = $state(false);
  let kimdenKatmani = 0;
  let liste = $state(false);
  let medyaKipi = $state(false);
  let sira = $state(0);
  let katman = 0;
  let listeKatmani = 0;

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    adimBagla?.({
      adim,
      odakla: () => {
        alan?.focus();
        alan?.select();
      },
      kapat: () => {
        if (katman) gezinme.katmanKapat(katman);
        else onkapat();
      },
    });
    // Prefilled ":ara text" starts ready for n/N; empty "/" or Ctrl+F focuses the input. · Ön dolgulu ":ara metin" n/N için hazır başlar; boş "/" veya Ctrl+F girdiyi odaklar.
    if (!vimKipi || !sorgu.trim()) queueMicrotask(() => alan?.focus());
  });
  onDestroy(() => {
    clearTimeout(atlaZamanlayici);
    vurguDegis?.({ sorgu: "", idler: new Set() });
    adimBagla?.(null);
    durumDegis?.({ sira: 0, toplam: 0 });
    // Top one first, so each history entry can be removed. · Önce üstteki; her history girdisi silinebilsin.
    if (listeKatmani) gezinme.katmanBirak(listeKatmani);
    if (kimdenKatmani) gezinme.katmanBirak(kimdenKatmani);
    if (katman) gezinme.katmanBirak(katman);
    motor.temizle();
    aktifOlay = null;
    sorgu = "";
  });

  // One room: ask for more than the global search does, so "3/17" counts the whole room. · Tek oda: genel aramadan çok iste; "3/17" bütün odayı saysın.
  $effect(() => motor.ara(sorgu, odaId, 200));

  // Oldest first so ˄ goes back in time; start at the NEWEST match · En eski başta: ˄ geçmişe gider; EN YENİ eşleşmeden başla
  const eslesmeler = $derived.by(() => {
    const k = kimden?.toLocaleLowerCase("tr");
    return motor.sonuclar
      .filter((s) => !k || `${s.gonderenAd ?? ""} ${s.gonderen}`.toLocaleLowerCase("tr").includes(k))
      .sort((a, b) => a.zaman - b.zaman);
  });
  // Media in the already loaded history (the text index has no media) · Yüklenmiş geçmişteki medya (metin dizininde medya yok)
  const medyalar = $derived(
    zaman.ogeler.filter((o) => ["resim", "video", "dosya"].includes(o.tur) && o.olayId && (!kimden || `${o.gonderenAd} ${o.gonderen}`.toLocaleLowerCase("tr").includes(kimden.toLocaleLowerCase("tr")))),
  );
  const toplam = $derived(medyaKipi ? medyalar.length : eslesmeler.length);
  const gecerli = $derived([...sorgu.trim()].length >= EN_AZ_KARAKTER);

  // New results: jump to the newest one, but only once the typing settles. Every jump may load history and scroll the room, so jumping
  // on each letter made the chat jerk around while typing; the count still updates at once. Enter / ˄ ˅ jump immediately.
  // Yeni sonuçlar: en yenisine atla, ama yalnızca yazma durulunca. Her atlama geçmiş yükleyip odayı kaydırabilir; her harfte atlamak
  // yazarken sohbeti sarsıyordu. Sayaç yine anında güncellenir. Enter / ˄ ˅ hemen atlar.
  const ATLAMA_BEKLEME = 450;
  let atlaZamanlayici: ReturnType<typeof setTimeout> | undefined;
  let sonAnahtar = "";
  let atlanacak = false;
  $effect(() => {
    const anahtar = `${medyaKipi}|${kimden}|${motor.sorgu}`;
    const liste: { olayId: string | null }[] = medyaKipi ? medyalar : eslesmeler;
    if (anahtar !== sonAnahtar) atlanacak = true;
    sonAnahtar = anahtar;
    untrack(() => {
      if (!atlanacak) {
        // The same search found more (older pages, a slower source): stay on the match being looked at. · Aynı arama daha fazlasını buldu (eski sayfalar, yavaş kaynak): bakılan eşleşmede kal.
        const i = liste.findIndex((o) => o.olayId === aktifOlay);
        sira = i >= 0 ? i : Math.min(sira, Math.max(0, liste.length - 1));
        return;
      }
      sira = Math.max(0, liste.length - 1);
      clearTimeout(atlaZamanlayici);
      atlaZamanlayici = setTimeout(git, ATLAMA_BEKLEME);
    });
  });

  // Only the matched bubbles highlight, with the words their results were found for. · Yalnızca eşleşen balonlar, sonuçlarının bulunduğu kelimelerle vurgulanır.
  $effect(() => {
    const idler = new Set<string>(medyaKipi ? [] : eslesmeler.map((s) => s.olayId));
    vurguDegis?.({ sorgu: medyaKipi ? "" : motor.sorgu, idler });
  });

  $effect(() => {
    durumDegis?.({ sira: toplam > 0 ? sira + 1 : 0, toplam });
  });

  function git(): string | null {
    clearTimeout(atlaZamanlayici);
    const o = medyaKipi ? medyalar[sira]?.olayId : eslesmeler[sira]?.olayId;
    aktifOlay = o ?? null;
    if (o) {
      atlanacak = false;
      atlama.git(odaId, o);
    }
    return o ?? null;
  }
  function adim(yon: -1 | 1): string | null {
    if (!toplam) return null;
    sira = (sira + yon + toplam) % toplam;
    return git();
  }

  /** Enter = confirm in Vim "/" mode (blur for n/N), or older match in Ctrl+F mode; Shift+Enter = newer (Ctrl+K / Ctrl+J too)
   *  Enter = Vim "/" kipinde onaylar (n/N için odağı bırakır), Ctrl+F kipinde önceki eşleşme; Shift+Enter = sonraki (Ctrl+K / Ctrl+J de) */
  function tus(e: KeyboardEvent) {
    if (vimKipi && e.key === "Enter" && !e.shiftKey && !e.ctrlKey && !e.isComposing) {
      e.preventDefault();
      alan?.blur();
      return;
    }
    const k = e.key.toLowerCase();
    const yon = e.key === "Enter" && !e.isComposing ? (e.shiftKey ? 1 : -1) : e.ctrlKey && k === "k" ? -1 : e.ctrlKey && k === "j" ? 1 : 0;
    if (!yon) return;
    e.preventDefault();
    adim(yon as -1 | 1);
  }

  // The list view covers the room; it is a layer of its own · Liste görünümü odayı örter; kendi katmanı var
  function listeAc() {
    liste = true;
    listeKatmani = gezinme.katmanAc(() => {
      listeKatmani = 0;
      liste = false;
    });
  }
  function listeKapat() {
    if (listeKatmani) gezinme.katmanKapat(listeKatmani);
  }

  // The names open beside their button, like the "+" menu · Adlar, "+" menüsü gibi kendi düğmesinin yanında açılır
  function kimdenDegis() {
    if (kimdenAcik) return kimdenKapat();
    kimdenAcik = true;
    kimdenKatmani = gezinme.katmanAc(() => {
      kimdenKatmani = 0;
      kimdenAcik = false;
    });
  }
  function kimdenKapat() {
    if (kimdenKatmani) gezinme.katmanKapat(kimdenKatmani);
  }
  function kimdenSec(ad: string | null) {
    kimden = ad;
    kimdenKapat();
  }

  // Senders seen in the loaded history, for the Kimden filter · Kimden süzgeci için yüklenen geçmişte görülen göndericiler
  const gondericiler = $derived.by(() => {
    const m = new Map<string, { id: string; ad: string; mxc: string | null }>();
    for (const o of zaman.ogeler) if (!o.kendi && o.gonderen && o.gonderenAd) m.set(o.gonderen, { id: o.gonderen, ad: o.gonderenAd, mxc: o.gonderenAvatarMxc });
    return [...m.values()].sort((a, b) => a.ad.localeCompare(b.ad, "tr"));
  });
</script>

<div class="arama" data-alt-cubuk bind:clientHeight={yukseklik}>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  {#if kimdenAcik}<div class="disari" onclick={kimdenKapat}></div>{/if}
  <div class="satir">
    <div class="dizi">
      <button class="yan" type="button" aria-label={t("aramaOda.kapat")} onclick={() => gezinme.katmanKapat(katman)}><Ikon ad="geri" boyut={22} /></button>
      <div class="alan">
        <div class="yazi">
          <Ikon ad="ara" boyut={20} />
          <input bind:this={alan} bind:value={sorgu} type="search" enterkeyhint="search" placeholder={t("aramaOda.yer")} aria-label={t("aramaOda.yer")} autocomplete="off" autocapitalize="off" spellcheck="false" onkeydown={tus} />
          {#if sorgu}
            <button type="button" class="sil" aria-label={t("eylem.temizle")} onmousedown={(e) => e.preventDefault()} onclick={() => { sorgu = ""; alan?.focus(); }}><Ikon ad="kapat" boyut={18} /></button>
          {/if}
        </div>
        <div class="suz">
          <div class="kim">
            <button type="button" class="hap" class:aktif={!!kimden} aria-haspopup="menu" aria-expanded={kimdenAcik} onclick={kimdenDegis}><span>{kimden ?? t("aramaOda.kimden")}</span><Ikon ad="asagiOk" boyut={14} /></button>
            {#if kimdenAcik}
              <div class="kisiler acilir acik" role="menu" aria-label={t("aramaOda.kimdenBaslik")} in:menuGir|global out:menuCik|global>
                <button type="button" class="acilir-satir" role="menuitemradio" aria-checked={!kimden} onclick={() => kimdenSec(null)}><span class="herkes"><Ikon ad="kisi" boyut={18} /></span><span>{t("aramaOda.herkes")}</span>{#if !kimden}<Ikon ad="onay" boyut={18} />{/if}</button>
                {#each gondericiler as g (g.id)}
                  <button type="button" class="acilir-satir" role="menuitemradio" aria-checked={kimden === g.ad} onclick={() => kimdenSec(g.ad)}><Avatar harf={g.ad.charAt(0).toUpperCase()} mxc={g.mxc} boyut={32} anahtar={g.id} /><span>{g.ad}</span>{#if kimden === g.ad}<Ikon ad="onay" boyut={18} />{/if}</button>
                {/each}
              </div>
            {/if}
          </div>
          <button type="button" class="hap" class:aktif={medyaKipi} aria-pressed={medyaKipi} onclick={() => (medyaKipi = !medyaKipi)}>{t("aramaOda.medya")}</button>
        </div>
        {#if gecerli || medyaKipi}
          <div class="adim">
            <span class="sayac" aria-live="polite">{toplam ? `${sira + 1}/${toplam}` : "0"}</span>
            {#if toplam}
              <button type="button" class="ok" aria-label={t("aramaOda.onceki")} onmousedown={(e) => e.preventDefault()} onclick={() => adim(-1)}><Ikon ad="yukari" boyut={20} /></button>
              <button type="button" class="ok" aria-label={t("aramaOda.sonraki")} onmousedown={(e) => e.preventDefault()} onclick={() => adim(1)}><Ikon ad="asagi" boyut={20} /></button>
              <button type="button" class="hap" onclick={listeAc}>{t("aramaOda.liste")}</button>
            {/if}
          </div>
        {/if}
      </div>
    </div>
  </div>
</div>

{#if liste}
  <div class="liste-katman">
    <div class="liste-ust">
      <button class="ikon" aria-label={t("oda.geri")} onclick={listeKapat}><Ikon ad="geri" boyut={20} /></button>
      <strong>{sorgu || t("aramaOda.liste")}</strong>
    </div>
    <div class="liste-icerik">
      {#if medyaKipi}
        {#if medyalar.length === 0}<p class="bos">{t("aramaOda.medyaYok")}</p>{/if}
        {#each medyalar as o (o.id)}
          <button class="medya-satir" data-dalga onclick={() => { listeKapat(); if (o.olayId) atlama.git(odaId, o.olayId); }}><Ikon ad={o.tur === "dosya" ? "dosya" : "galeri"} boyut={22} /><span>{o.gonderenAd}</span><small>{o.metin ?? t(`aramaOda.medya`)}</small></button>
        {/each}
      {:else}
        <MesajAramaSonuclari {sorgu} {odaId} {kimden} odaAdiGoster={false} sec={(s) => { listeKapat(); atlama.git(odaId, s.olayId); }} />
      {/if}
    </div>
  </div>
{/if}

<style>
  /* Same place, height, corners and fade as the composer (YazmaAlani.svelte) · Yazma alanıyla aynı yer, yükseklik, köşe ve solma (YazmaAlani.svelte) */
  .arama { position: absolute; z-index: 2; left: 0; right: 0; bottom: 0; font-size: calc(1rem * var(--sohbet-olcek, 1)); padding-bottom: max(0px, calc(env(safe-area-inset-bottom) - var(--klavye-simdi, 0px))); pointer-events: none; }
  .arama::before { content: ""; position: absolute; z-index: -1; inset: -16px 0 0; background: linear-gradient(transparent, var(--sohbet-zemin, var(--zemin)) 60%); }
  .arama :is(button, input, .yazi, .kisiler, .disari) { pointer-events: auto; }
  .disari { position: fixed; inset: 0; z-index: -1; }
  .satir { container-type: inline-size; margin: var(--alt-satir-pay) .75rem; }
  :global([data-yogunluk="kompakt"]) .satir { margin-inline: .5rem; }
  :global([data-sekil="yatay"]) .satir { margin: .25em max(12px, env(safe-area-inset-left), env(safe-area-inset-right), calc((100% - var(--yatay-sutun)) / 2)) .375em; }

  /* Narrow room: filters left, steps right, the field under them · Dar oda: süzgeçler solda, oklar sağda, alan altlarında */
  .dizi { display: grid; grid-template-columns: var(--alt-satir) minmax(0, 1fr) auto; gap: .5em; align-items: center; }
  .alan { display: contents; }
  .suz { grid-area: 1 / 1 / 2 / 3; min-width: 0; display: flex; gap: 6px; }
  .adim { grid-area: 1 / 3; }
  .yan { grid-area: 2 / 1; width: var(--alt-satir); height: var(--alt-satir); display: inline-flex; align-items: center; justify-content: center; border-radius: calc(1em * var(--kose-oran)); background: var(--ton); color: var(--ton-ustu); }
  .yazi { grid-area: 2 / 2 / 3 / 4; }
  .yazi { min-width: 0; min-height: var(--alt-satir); display: flex; align-items: center; gap: .625em; padding-left: clamp(12px, 1em, 20px); border-radius: calc(1em * var(--kose-oran)); background: var(--yuzey-ust); }
  .yazi > :global(svg) { flex: none; color: var(--yazi-2); }
  input { flex: 1; min-width: 0; align-self: stretch; background: none; border: 0; outline: none; color: var(--yazi); font-size: 1em; }
  input::-webkit-search-cancel-button { display: none; }
  .sil { flex: none; width: 44px; height: 44px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--kose-2); color: var(--yazi-2); }

  /* 36px to look at, 44px to touch · Göze 36px, parmağa 44px */
  .hap, .ok { position: relative; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--kose-1); font-size: .875rem; font-weight: 500; }
  .hap::after, .ok::after { content: ""; position: absolute; inset: -4px 0; }
  .hap { min-width: 0; gap: 4px; padding: 0 10px; white-space: nowrap; }
  .suz > .hap, .adim > .hap { flex: none; }
  .hap > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .hap > :global(svg) { flex: none; }
  .ok { flex: none; width: 36px; }
  .suz > .hap, .kim > .hap { background: var(--yuzey-ust); }
  .suz .hap.aktif { background: var(--ton); color: var(--ton-ustu); font-weight: 600; }
  .adim { flex: none; display: flex; align-items: center; padding-left: 10px; border-radius: var(--kose-1); background: var(--yuzey-ust); }
  .sayac { height: 36px; display: inline-flex; align-items: center; padding-right: 6px; font-size: .8125rem; color: var(--yazi-2); font-variant-numeric: tabular-nums; }
  @media (hover: hover) { .hap:hover:not(.aktif), .ok:hover, .sil:hover { background-image: linear-gradient(var(--uzerine), var(--uzerine)); } }

  .kim { position: relative; min-width: 0; display: flex; }
  .kisiler { position: absolute; z-index: 4; left: 0; bottom: calc(100% + 10px); width: max-content; min-width: 13rem; max-width: 17rem; max-height: min(24rem, calc(var(--gorunen-yukseklik, 100vh) - var(--tepe-yer, 88px) - var(--yazma-yer, 72px) - 20px)); overflow-y: auto; overscroll-behavior: contain; padding: 6px; font-size: 1rem; transform-origin: 1.5rem 100%; }
  .kisiler .acilir-satir { min-height: 2.75rem; padding: 4px 10px; gap: .625rem; }
  .kisiler .acilir-satir > span:not(.herkes) { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kisiler .acilir-satir > :global(svg) { color: var(--vurgu); }
  .herkes { flex: none; width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--kose-1); background: var(--yuzey-3); color: var(--yazi-2); }

  /* Room enough: everything inside one field · Yer varsa: her şey tek alanın içinde */
  @container (min-width: 36rem) {
    .dizi { display: flex; align-items: stretch; }
    .yan { flex: none; }
    .alan { flex: 1; min-width: 0; display: flex; align-items: center; gap: 2px; padding-right: 8px; border-radius: calc(1em * var(--kose-oran)); background: var(--yuzey-ust); }
    .yazi { flex: 1; background: none; }
    .suz { flex: 0 1 auto; gap: 2px; }
    .hap { padding: 0 12px; }
    .ok { width: 40px; }
    .suz > .hap, .kim > .hap { background-color: transparent; color: var(--yazi-2); }
    .suz .hap.aktif { background-color: var(--ton); color: var(--ton-ustu); }
    .adim { position: relative; margin-left: 9px; padding-left: 12px; background: none; }
    .adim::before { content: ""; position: absolute; left: 0; top: 8px; bottom: 8px; width: 1px; background: var(--kenar-ince); }
    .kisiler { left: auto; right: 0; bottom: calc(100% + 18px); transform-origin: calc(100% - 1.5rem) 100%; }
  }

  .liste-katman { position: absolute; inset: 0; bottom: 0; z-index: 15; display: flex; flex-direction: column; background: var(--zemin); }
  .liste-ust { flex: none; display: flex; align-items: center; gap: 4px; padding: calc(env(safe-area-inset-top) + 4px) calc(12px + var(--pay-sag)) 4px calc(4px + var(--pay-sol)); min-height: 56px; }
  .liste-icerik { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding-bottom: 8px; }
  .bos { padding: 24px 16px; text-align: center; color: var(--yazi-2); font-size: .875rem; }
  .medya-satir { width: 100%; min-height: 56px; padding: 0 16px; display: flex; align-items: center; gap: 12px; text-align: left; }
  .medya-satir span { font-weight: 600; }
  .medya-satir small { color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
</style>
