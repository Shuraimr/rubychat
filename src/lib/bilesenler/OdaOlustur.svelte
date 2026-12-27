<!--
  Creating a group, a space, a room inside a space, or a sub-space: ONE form. Whatever defines the room (who can enter, its address, whether it
  is listed, encryption) goes out in a single request, so it never exists half-configured. Defaults are the safe ones; a name is enough.
  Grup, alan, alan içinde oda ya da alt alan oluşturma: TEK form. Odayı tanımlayan her şey (kim girer, adresi, listelenir mi, şifreleme) tek
  istekte gider; oda hiçbir an yarım ayarlı durmaz. Varsayılanlar güvenli olanlardır; bir ad yeter.
-->
<script lang="ts">
  import { onDestroy, untrack } from "svelte";
  import { adresUygun, odaAyarlari, odaOlustur } from "../api/komutlar";
  import type { Hata, Katilim, YeniOda } from "../api/tipler";
  import { alanlar } from "../durum/alanlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { icerideAc } from "../durum/odayaGir.svelte";
  import { t } from "../i18n";
  import { adresYap } from "../odaAdresi";
  import AdresAlani, { type AdresDurumu } from "./AdresAlani.svelte";
  import AltSayfa from "./AltSayfa.svelte";
  import Anahtar from "./Anahtar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { hataCoz, zamanAsimli } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";
  import RadyoListe from "./RadyoListe.svelte";

  type Secim = Exclude<Katilim, "diger">;

  const MAKS_AD = 255;
  const MAKS_KONU = 500;
  /** How many addresses made from the name are tried before the person has to pick one · Kişi seçmek zorunda kalmadan önce addan türetilen kaç adres denenir */
  const SON_EK = 5;

  let {
    tur,
    ust,
    onolustu,
    onkapat,
    gomulu = false,
  }: {
    tur: "grup" | "alan";
    /** The space it is created in · İçinde oluşturulduğu alan */
    ust?: { id: string; ad: string };
    /** Runs right after creation, before the new room opens, so the caller can refresh its list · Oluşturulunca, yeni oda açılmadan çağrılır; çağıran listesini yeniler */
    onolustu?: () => void;
    onkapat: () => void;
    /** Only the form with its own footer, for the card of the "New" menu · Yalnızca form ve kendi alt satırı; "Yeni" menüsünün kartı için */
    gomulu?: boolean;
  } = $props();

  const alanMi = $derived(tur === "alan");

  let ad = $state("");
  let konu = $state("");
  let katilim = $state<Secim>(untrack(() => (ust ? "alan" : "davet")));
  let dizinde = $state(false);
  let duyuru = $state(false);
  /** null = follows who can enter, until the switch is touched · null = anahtara dokunulana dek kimin girebildiğini izler */
  let sifreliElle = $state<boolean | null>(null);
  /** null = follows the name, until the address is typed · null = adres yazılana dek adı izler */
  let adresElle = $state<string | null>(null);
  let ek = $state(1);
  let adresDurum = $state<AdresDurumu>("bos");

  let mesgul = $state(false);
  let adHata = $state<string | null>(null);
  let konuHata = $state<string | null>(null);
  let islemHatasi = $state<string | null>(null);
  let formEl: HTMLFormElement | undefined = $state();
  let kapandi = false;
  onDestroy(() => {
    kapandi = true;
  });

  // Public messages can be read by anyone who walks in: encrypting them only hides the past from newcomers. · Herkese açık odada yazılanı giren herkes okur: şifrelemek yalnızca geçmişi yeni gelenden saklar.
  const sifreli = $derived(sifreliElle ?? katilim !== "acik");
  const bulunabilir = $derived(katilim === "acik" || katilim === "istek");
  const adres = $derived.by(() => {
    if (adresElle !== null) return adresElle;
    const oto = adresYap(ad);
    return oto && ek > 1 ? `${oto}-${ek}` : oto;
  });

  const secenekler = $derived.by(() => {
    const hepsi: { id: Secim; baslik: string; alt: string }[] = [
      { id: "davet", baslik: t("alanYonet.yalnizcaDavetle"), alt: t("alanYonet.yalnizcaDavetleAlt") },
      { id: "istek", baslik: t("alanYonet.katilmaIstegiyle"), alt: t("alanYonet.katilmaIstegiyleAlt") },
    ];
    if (ust) hepsi.push({ id: "alan", baslik: t("alanYonet.alanUyeleri"), alt: t("alanYonet.alanUyeleriAlt", { alan: ust.ad }) });
    hepsi.push({ id: "acik", baslik: t("alanYonet.herkeseAcik"), alt: t("alanYonet.herkeseAcikAlt") });
    return hepsi;
  });

  /** A free address close to the taken one, offered beside the button · Dolu adrese yakın boş bir adres; düğmenin yanında önerilir */
  let oneri = $state<string | null>(null);
  /** The server refused to list the room: it can still be created unlisted · Sunucu odayı listelemeyi reddetti: listelenmeden yine oluşturulabilir */
  let dizinRed = $state(false);
  const adresDolu = $derived(bulunabilir && adresDurum === "dolu");
  $effect(() => {
    oneri = null;
    if (!adresDolu) return;
    const taban = adresYap(untrack(() => adres)).replace(/-\d+$/, "");
    let guncel = true;
    void (async () => {
      for (let n = 2; n <= SON_EK + 1; n++) {
        const aday = `${taban}-${n}`;
        try {
          if (await zamanAsimli(adresUygun(aday), 10_000)) {
            if (guncel) oneri = aday;
            return;
          }
        } catch {
          return;
        }
        if (!guncel) return;
      }
    })();
    return () => {
      guncel = false;
    };
  });

  /** The address made from the name is taken: "kedi-2", "kedi-3"… before asking the person to think of one · Addan türetilen adres dolu: kişiye düşündürmeden önce "kedi-2", "kedi-3"… */
  function dolunca(): boolean {
    if (adresElle !== null || ek >= SON_EK) return false;
    ek++;
    return true;
  }

  async function calistir() {
    if (mesgul) return;
    const temizAd = ad.trim();
    const temizKonu = konu.trim();
    adHata = !temizAd ? t("dock.adBos") : temizAd.length > MAKS_AD ? t("ayarlar.hataAdUzun", { n: MAKS_AD }) : null;
    konuHata = temizKonu.length > MAKS_KONU ? t("ayarlar.hataKonuUzun", { n: MAKS_KONU }) : null;
    islemHatasi = null;
    dizinRed = false;
    if (adHata || konuHata) {
      formEl?.querySelector<HTMLElement>(adHata ? "[data-ad]" : "[data-konu]")?.focus();
      return;
    }
    if (bulunabilir && adresDurum === "dolu") {
      formEl?.querySelector<HTMLElement>(".adres input")?.focus();
      return;
    }

    // Closing the sheet clears the props it was opened with, and a new space then opened as an empty chat: they are read once, here.
    // Sayfayı kapatmak onu açan özellikleri siler; yeni alan da bu yüzden boş bir sohbet gibi açılıyordu: bir kez, burada okunurlar.
    const alan = alanMi;
    const icinde = ust;
    const istek: YeniOda = {
      ad: temizAd,
      konu: temizKonu || undefined,
      alan,
      katilim,
      adres: (bulunabilir && adresYap(adres)) || undefined,
      dizinde: bulunabilir && dizinde,
      sifreli: !alan && sifreli,
      duyuru: !alan && duyuru,
      ustAlan: icinde?.id,
    };
    mesgul = true;
    try {
      const id = await zamanAsimli(odaOlustur(istek), 60_000);
      if (istek.dizinde) void listelendiMi(id);
      if (kapandi) return;
      onkapat();
      onolustu?.();
      if (!alan) {
        // From a space: stay on its tab, so back returns to the space. · Alandan: onun sekmesinde kal, geri alana dönsün.
        gezinme.odaAc(id, !!icinde);
        return;
      }
      if (icinde) alanlar.ac(id, temizAd);
      else icerideAc(id, temizAd, true);
      void alanlar.ustYenile();
    } catch (e) {
      if (kapandi) return;
      const h = e as Partial<Hata>;
      if (h.tur === "adres_dolu") {
        adresDurum = "dolu";
        formEl?.querySelector<HTMLElement>(".adres input")?.focus();
      } else if (h.mesaj === "zaman_asimi") islemHatasi = t("olustur.uzun");
      // Some servers let only their admins list rooms, and refuse the whole room for it. · Bazı sunucular odaları listelemeyi yalnız yöneticilerine açar ve bu yüzden odanın tamamını geri çevirir.
      else if (h.tur === "dizin_kapali") {
        islemHatasi = t("olustur.dizinYok");
        dizinRed = true;
      }
      else islemHatasi = hataCoz(e).metin;
    } finally {
      mesgul = false;
    }
  }

  /** Others create the room and leave it out of the directory without a word: look, and say so · Ötekiler odayı kurar ama dizine sessizce koymaz: bakılır ve söylenir */
  async function listelendiMi(id: string) {
    const a = await odaAyarlari(id).catch(() => null);
    if (a && !a.dizinde) bildirim.goster(t("olustur.dizinSonra", { sunucu: oturum.ben?.kullaniciId.split(":").slice(1).join(":") ?? "" }), 7000);
  }

  const baslik = $derived(ust ? t(alanMi ? "alanYonet.altAlanOlusturBaslik" : "alanYonet.odaOlusturBaslik", { alan: ust.ad }) : t(`dock.${tur}`));
</script>

{#snippet govde()}
  <form class="form" bind:this={formEl} onsubmit={(e) => { e.preventDefault(); void calistir(); }} novalidate>
    {#if alanMi}<p class="aciklama">{t("dock.alanAlt")}</p>{/if}

    <label class="alan">
      <span class="alan-ust">
        <span class="etiket">{t(ust ? (alanMi ? "alanYonet.altAlanAdi" : "alanYonet.odaAdi") : "dock.ad")}</span>
        {#if ad.trim().length > 200}<span class="alan-sayac" class:sinir={ad.trim().length > MAKS_AD}>{ad.trim().length}/{MAKS_AD}</span>{/if}
      </span>
      <span class="alan-kutu" class:hatali={!!adHata}>
        <input data-ad bind:value={ad} disabled={mesgul} autocapitalize="sentences" autocomplete="off" enterkeyhint="done" oninput={() => { adHata = null; islemHatasi = null; ek = 1; }} />
      </span>
      {#if adHata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{adHata}</span></span>{/if}
    </label>

    <label class="alan">
      <span class="alan-ust">
        <span class="etiket">{t("alanYonet.konuIstegeBagli")}</span>
        {#if konu.trim().length > 400}<span class="alan-sayac" class:sinir={konu.trim().length > MAKS_KONU}>{konu.trim().length}/{MAKS_KONU}</span>{/if}
      </span>
      <span class="alan-kutu" class:hatali={!!konuHata}>
        <input data-konu bind:value={konu} disabled={mesgul} autocapitalize="sentences" autocomplete="off" enterkeyhint="done" oninput={() => { konuHata = null; islemHatasi = null; }} />
      </span>
      {#if konuHata}<span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{konuHata}</span></span>{/if}
    </label>

    <section class="bolum">
      <h3 id="olustur-katilim">{t("alanYonet.kimKatilabilir")}</h3>
      <RadyoListe {secenekler} deger={katilim} sec={(k) => { katilim = k; islemHatasi = null; }} etiketId="olustur-katilim" kilitli={mesgul} />
    </section>

    {#if bulunabilir}
      <div class="adres">
        <AdresAlani deger={adres} degis={(a) => (adresElle = a)} bind:durum={adresDurum} {dolunca} bosNot={t("oda.adresYok")} kilitli={mesgul} gonder={() => void calistir()} />
      </div>
    {/if}

    {#if bulunabilir || !alanMi}
      <div class="ay-kart">
        {#if bulunabilir}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="pusula" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("alanYonet.kesfetteListele")}</strong><span>{t("alanYonet.kesfetteListeleAlt")}</span></span>
            <Anahtar acik={dizinde} degis={(v) => { dizinde = v; islemHatasi = null; }} etiket={t("alanYonet.kesfetteListele")} kilitli={mesgul} />
          </div>
        {/if}
        {#if !alanMi}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="kilit" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("alanYonet.e2ee")}</strong><span>{t("alanYonet.e2eeAlt")}</span></span>
            <Anahtar acik={sifreli} degis={(v) => (sifreliElle = v)} etiket={t("alanYonet.e2ee")} kilitli={mesgul} />
          </div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="zil" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("alanYonet.duyuruOdasi")}</strong><span>{t("alanYonet.duyuruOdasiAlt")}</span></span>
            <Anahtar acik={duyuru} degis={(v) => (duyuru = v)} etiket={t("alanYonet.duyuruOdasi")} kilitli={mesgul} />
          </div>
        {/if}
      </div>
    {/if}

    <!-- Enter in any field sends the form; the visible button sits in the footer. · Her alanda Enter formu gönderir; görünen düğme alt satırda. -->
    <button type="submit" hidden disabled={mesgul} aria-hidden="true" tabindex="-1"></button>
  </form>
{/snippet}

<!-- Beside the button, not at the end of a scrolled form where nobody would see it. · Kaydırılmış formun sonunda görülmeyeceği için düğmenin yanında. -->
{#snippet eylem()}
  {#if adresDolu}
    <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{t("olustur.adresDolu", { adres: adresYap(adres) })}</span></p>
    {#if oneri}
      <button type="button" class="oneri" disabled={mesgul} onclick={() => { adresElle = oneri; }}>{t("olustur.adresKullan", { adres: oneri })}</button>
    {/if}
  {:else if islemHatasi}
    <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{islemHatasi}</span></p>
    {#if dizinRed}
      <button type="button" class="oneri" disabled={mesgul} onclick={() => { dizinde = false; void calistir(); }}>{t("olustur.listelemeden")}</button>
    {/if}
  {/if}
  <button type="button" class="buton birincil" disabled={mesgul} onclick={() => void calistir()}>
    {#if mesgul}<span class="yuklenme"></span>{t("alanYonet.olusturuluyor")}{:else}{t("dock.olustur")}{/if}
  </button>
{/snippet}

{#if gomulu}
  <div class="gomulu">{@render govde()}</div>
  <footer>{@render eylem()}</footer>
{:else}
  <AltSayfa {baslik} {onkapat} altlik={eylem}>{@render govde()}</AltSayfa>
{/if}

<style>
  .form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
  .aciklama { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .bolum { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
  .bolum > h3 { font-family: var(--yazi-tipi); font-size: .8125rem; font-weight: 500; color: var(--yazi-2); }
  .gomulu { flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 10px 16px 12px; }
  /* In the card beside the "+" the whole form is to be seen without scrolling: the same rows, less air (used with a mouse there). */
  /* "+"nın yanındaki kartta form kaydırmadan bütünüyle görülsün: aynı satırlar, daha az boşluk (orada fareyle kullanılır). */
  .gomulu .form { gap: 12px; }
  .gomulu .aciklama { font-size: .8125rem; }
  .gomulu :global(.alan-kutu) { min-height: 46px; }
  .gomulu :global(:is(.ay-satir, .secenek)) { min-height: 0; padding-block: 8px; }
  .oneri { min-height: 44px; padding: 8px 16px; border-radius: var(--kose-2); background: var(--ton); color: var(--ton-ustu); font-size: .9375rem; font-weight: 500; overflow-wrap: anywhere; }
  footer { flex: none; display: grid; gap: 8px; padding: 8px 16px 16px; border-top: 1px solid var(--kenar-ince); }
</style>
