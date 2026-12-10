<!--
  Create a room or sub-space inside a space (bottom sheet on phones, anchored card on wide screens via AltSayfa).
  Links the new room/sub-space both ways in one backend call (`alandaOdaOlustur`), refreshes the space, and opens it.
  Uses the same `.ay-kart`, `.ay-radyo`, `.ay-satir` building blocks as settings pages, with full validation and inline retry.
  Bir alanın içinde oda ya da alt alan oluşturma (telefonda AltSayfa, geniş ekranda açılır kart).
  Yeni odayı/alt alanı tek arka uç çağrısıyla (`alandaOdaOlustur`) iki yönde bağlar, alanı yeniler ve açar.
  Ayar sayfalarıyla aynı `.ay-kart`, `.ay-radyo`, `.ay-satir` yapı taşlarını kullanır; tam doğrulama ve satır içi yeniden dene sunar.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { alandaOdaOlustur } from "../api/komutlar";
  import { alanlar } from "../durum/alanlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import Anahtar from "./Anahtar.svelte";
  import { hataCoz, zamanAsimli, type FormHata } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  type KatilimSecimi = "alan" | "acik" | "davet";

  const MAKS_AD = 255;
  const MAKS_KONU = 500;

  let {
    alanId,
    alanAd,
    altAlan = false,
    onolustu,
    onkapat,
  }: {
    alanId: string;
    alanAd: string;
    /** true = create a sub-space (hides announcement & encryption switches) · true = alt alan oluştur (duyuru ve şifreleme anahtarlarını gizler) */
    altAlan?: boolean;
    /** Runs right after creation so the parent refreshes its list · Oluşturmadan hemen sonra çağrılır; üst bileşen listesini yeniler */
    onolustu?: (yeniId: string, ad: string) => void;
    onkapat: () => void;
  } = $props();

  let ad = $state("");
  let konu = $state("");
  let katilim = $state<KatilimSecimi>("alan");
  let duyuru = $state(false);
  let sifreli = $state(true);
  let mesgul = $state(false);
  let adHata = $state<string | null>(null);
  let konuHata = $state<string | null>(null);
  let islemHatasi = $state<FormHata | null>(null);
  let formEl: HTMLFormElement | undefined = $state();
  let kapandi = false;

  onDestroy(() => {
    kapandi = true;
  });

  const katilimSecenekleri: { id: KatilimSecimi; baslik: string; alt: string }[] = $derived([
    { id: "alan", baslik: t("alanYonet.alanUyeleri"), alt: t("alanYonet.alanUyeleriAlt", { alan: alanAd }) },
    { id: "acik", baslik: t("alanYonet.herkeseAcik"), alt: t("alanYonet.herkeseAcikAlt") },
    { id: "davet", baslik: t("alanYonet.yalnizcaDavetle"), alt: t("alanYonet.yalnizcaDavetleAlt") },
  ]);

  function katilimSec(yeni: KatilimSecimi) {
    if (mesgul) return;
    katilim = yeni;
    // Public rooms default encryption off (recommended); the user may still switch it back on · Herkese açık odada şifreleme kendiliğinden kapanır (önerilir); kullanıcı yine açabilir
    if (yeni === "acik") sifreli = false;
  }

  /** Arrow-key navigation inside the join-rule radiogroup · Katılma kuralı radyo grubunda ok tuşlarıyla gezinme */
  function radyoKlavye(e: KeyboardEvent, i: number) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const sonraki = (i + (e.key === "ArrowDown" ? 1 : -1) + katilimSecenekleri.length) % katilimSecenekleri.length;
    katilimSec(katilimSecenekleri[sonraki].id);
    const grup = (e.currentTarget as HTMLElement).closest('[role="radiogroup"]');
    const dugmeler = grup?.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    dugmeler?.[sonraki]?.focus();
  }

  async function calistir() {
    if (mesgul) return;
    const temizAd = ad.trim();
    const temizKonu = konu.trim();
    adHata = !temizAd ? t("dock.adBos") : temizAd.length > MAKS_AD ? t("ayarlar.hataAdUzun", { n: MAKS_AD }) : null;
    konuHata = temizKonu.length > MAKS_KONU ? t("ayarlar.hataKonuUzun", { n: MAKS_KONU }) : null;
    islemHatasi = null;
    if (adHata || konuHata) return;

    mesgul = true;
    try {
      const yeniId = await zamanAsimli(
        alandaOdaOlustur(
          alanId,
          temizAd,
          temizKonu || null,
          katilim,
          altAlan ? false : duyuru,
          altAlan ? false : sifreli,
          altAlan,
        ),
      );
      if (kapandi) return;
      onkapat();
      onolustu?.(yeniId, temizAd);
      if (altAlan) {
        void alanlar.ustYenile();
        alanlar.ac(yeniId, temizAd);
      } else {
        // Stay on the Spaces tab so back returns to this space · Alanlar sekmesinde kal; geri bu alana döner
        gezinme.odaAc(yeniId, true);
      }
    } catch (err) {
      if (kapandi) return;
      islemHatasi = hataCoz(err);
    } finally {
      mesgul = false;
    }
  }

  function gonder(e: SubmitEvent) {
    e.preventDefault();
    void calistir();
  }
</script>

<AltSayfa baslik={altAlan ? t("alanYonet.altAlanOlusturBaslik", { alan: alanAd }) : t("alanYonet.odaOlusturBaslik", { alan: alanAd })} {onkapat}>
  <form class="form" bind:this={formEl} onsubmit={gonder} novalidate>
    <label class="alan">
      <span class="alan-ust">
        <span class="etiket">{altAlan ? t("alanYonet.altAlanAdi") : t("alanYonet.odaAdi")}</span>
        {#if ad.trim().length > 200}
          <span class="alan-sayac" class:sinir={ad.trim().length > MAKS_AD}>{ad.trim().length}/{MAKS_AD}</span>
        {/if}
      </span>
      <span class="alan-kutu" class:hatali={!!adHata}>
        <input
          bind:value={ad}
          disabled={mesgul}
          autocomplete="off"
          enterkeyhint="next"
          oninput={() => { adHata = null; islemHatasi = null; }}
        />
      </span>
      {#if adHata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{adHata}</span></span>{/if}
    </label>

    <label class="alan">
      <span class="alan-ust">
        <span class="etiket">{t("alanYonet.konuIstegeBagli")}</span>
        {#if konu.trim().length > 400}
          <span class="alan-sayac" class:sinir={konu.trim().length > MAKS_KONU}>{konu.trim().length}/{MAKS_KONU}</span>
        {/if}
      </span>
      <span class="alan-kutu" class:hatali={!!konuHata}>
        <input
          bind:value={konu}
          disabled={mesgul}
          autocomplete="off"
          enterkeyhint="done"
          oninput={() => { konuHata = null; islemHatasi = null; }}
        />
      </span>
      {#if konuHata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{konuHata}</span></span>{/if}
    </label>

    <section class="form-bolum">
      <h3 id="katilim-baslik">{t("alanYonet.kimKatilabilir")}</h3>
      <div class="ay-kart" role="radiogroup" aria-labelledby="katilim-baslik">
        {#each katilimSecenekleri as s, i (s.id)}
          <button
            type="button"
            class="ay-satir ay-radyo"
            class:secili={katilim === s.id}
            role="radio"
            aria-checked={katilim === s.id}
            disabled={mesgul}
            data-dalga
            onclick={() => katilimSec(s.id)}
            onkeydown={(e) => radyoKlavye(e, i)}
          >
            <span class="ay-radyo-daire" aria-hidden="true"><span class="ay-radyo-nokta"></span></span>
            <span class="ay-metin">
              <strong>{s.baslik}</strong>
              <span>{s.alt}</span>
            </span>
          </button>
        {/each}
      </div>
    </section>

    {#if !altAlan}
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="zil" boyut={20} /></span>
          <span class="ay-metin">
            <strong>{t("alanYonet.duyuruOdasi")}</strong>
            <span>{t("alanYonet.duyuruOdasiAlt")}</span>
          </span>
          <Anahtar acik={duyuru} degis={(v) => (duyuru = v)} etiket={t("alanYonet.duyuruOdasi")} kilitli={mesgul} />
        </div>
        <div class="ay-satir">
          <span class="ay-simge" style:--r="var(--tas-ametist)"><Ikon ad="kilit" boyut={20} /></span>
          <span class="ay-metin">
            <strong>{t("alanYonet.e2ee")}</strong>
            <span>{t("alanYonet.e2eeAlt")}</span>
          </span>
          <Anahtar acik={sifreli} degis={(v) => (sifreli = v)} etiket={t("alanYonet.e2ee")} kilitli={mesgul} />
        </div>
      </div>
    {/if}

    {#if islemHatasi}
      <div class="alan-hata-kutu" role="alert">
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHatasi.metin}</span></span>
        {#if islemHatasi.tekrarlanabilir}
          <div class="alan-hata-eylem">
            <button type="button" class="buton metin" disabled={mesgul} onclick={() => void calistir()}>{t("eylem.yenidenDene")}</button>
          </div>
        {/if}
      </div>
    {/if}

    <!-- Hidden submit button so pressing Enter inside any input submits the form on desktop · Herhangi bir girdide Enter'a basınca masaüstünde formu göndersin -->
    <button type="submit" hidden disabled={mesgul} aria-hidden="true" tabindex="-1"></button>
  </form>

  {#snippet altlik()}
    <button type="button" class="buton birincil" disabled={mesgul} onclick={() => formEl?.requestSubmit()}>
      {#if mesgul}<span class="yuklenme"></span>{t("alanYonet.olusturuluyor")}{:else}{t("eylem.olustur")}{/if}
    </button>
  {/snippet}
</AltSayfa>

<style>
  .form { display: grid; gap: 16px; }
  .form-bolum { display: grid; gap: 8px; }
  .form-bolum > h3 { font-family: var(--yazi-tipi); font-size: .875rem; font-weight: 600; color: var(--vurgu); padding: 0 .5rem; }
</style>
