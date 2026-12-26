<!--
  Add existing rooms to a space (bottom sheet on phones, anchored card on wide screens via AltSayfa).
  Lists joined rooms not already in the space (`eklenebilirOdalar`), filters by name, dims rooms where the user is not an admin,
  and adds selected rooms in one batch (`alanaOdaEkle`), with delayed skeleton loading and inline retry.
  Var olan odaları alana ekleme (telefonda AltSayfa, geniş ekranda açılır kart).
  Alanda henüz olmayan katılınmış odaları listeler (`eklenebilirOdalar`), ada göre süzer, yetkisiz odaları soluk gösterir ve seçilenleri
  tek seferde ekler (`alanaOdaEkle`); gecikmeli iskelet yükleme ve satır içi yeniden dene içerir.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { alanaOdaEkle, eklenebilirOdalar } from "../api/komutlar";
  import type { EklenebilirOda } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import { eklenebilirOdaOnbellekOku, eklenebilirOdaOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { artanSinir } from "../ertele.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import Anahtar from "./Anahtar.svelte";
  import Avatar from "./Avatar.svelte";
  import { sohbetRenk } from "../kisiRenk";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  let {
    alanId,
    oneklendi,
    onkapat,
  }: {
    alanId: string;
    /** Runs after rooms are added so the parent refreshes the space · Odalar eklendikten sonra çağrılır; üst bileşen alanı yeniler */
    oneklendi?: () => void;
    onkapat: () => void;
  } = $props();

  const ilkListe = untrack(() => eklenebilirOdaOnbellekOku(alanId));
  let liste = $state<EklenebilirOda[]>(ilkListe ?? []);
  let yukleniyor = $state(!ilkListe);
  let iskeletGoster = $state(false);
  let hata = $state<FormHata | null>(null);
  let islemHata = $state<FormHata | null>(null);
  let sorgu = $state("");
  let secili = $state<Record<string, true>>({});
  let mesgul = $state(false);
  let kapandi = false;
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  async function yukle() {
    yukleniyor = liste.length === 0;
    iskeletGoster = false;
    hata = null;
    clearTimeout(iskeletTimer);
    if (liste.length === 0) {
      iskeletTimer = setTimeout(() => {
        if (yukleniyor && !kapandi) iskeletGoster = true;
      }, 400);
    }
    try {
      const sonuc = await zamanAsimli(eklenebilirOdalar(alanId));
      eklenebilirOdaOnbellekYaz(alanId, sonuc);
      if (kapandi) return;
      liste = sonuc;
      for (const id of Object.keys(secili)) if (!sonuc.some((o) => o.id === id)) delete secili[id];
    } catch (e) {
      if (!kapandi && liste.length === 0) hata = hataCoz(e);
    } finally {
      clearTimeout(iskeletTimer);
      if (!kapandi) {
        yukleniyor = false;
        iskeletGoster = false;
      }
    }
  }

  onMount(() => {
    void yukle();
  });
  onDestroy(() => {
    kapandi = true;
    clearTimeout(iskeletTimer);
  });

  const suzulen = $derived.by(() => {
    const q = sorgu.trim().toLocaleLowerCase("tr");
    return q ? liste.filter((o) => o.ad.toLocaleLowerCase("tr").includes(q)) : liste;
  });
  const sinir = artanSinir({ toplam: () => suzulen.length, ilk: 18, adim: 40, sure: "--sure-sayfa" });
  const gorunen = $derived(suzulen.slice(0, sinir.deger));
  const seciliIdler = $derived(Object.keys(secili));
  const seciliSayi = $derived(seciliIdler.length);
  /** A closed room in a space's list is a door that does not open: say it, and offer to open it for the members. · Alanın listesindeki kapalı oda açılmayan bir kapıdır: bunu söyle ve üyelere açmayı öner. */
  const kapaliVar = $derived(liste.some((o) => o.kapali && secili[o.id]));
  let uyelereAc = $state(true);

  function degistir(o: EklenebilirOda) {
    if (!o.yetkili || mesgul) return;
    islemHata = null;
    if (secili[o.id]) delete secili[o.id];
    else secili[o.id] = true;
  }

  async function ekle() {
    if (seciliSayi === 0 || mesgul) return;
    mesgul = true;
    islemHata = null;
    try {
      const eklenen = await zamanAsimli(alanaOdaEkle(alanId, seciliIdler, kapaliVar && uyelereAc), 20_000 + seciliSayi * 3_000);
      if (kapandi) return;
      bildirim.goster(
        eklenen === 1 ? t("alanYonet.birOdaEklendi") : t("alanYonet.nOdaEklendi", { n: eklenen }),
        3000,
        { tur: "tamam" },
      );
      oneklendi?.();
      onkapat();
    } catch (e) {
      if (kapandi) return;
      islemHata = hataCoz(e);
      void yukle(); // some may be in already: only the rest stays to try again · bir kısmı eklenmiş olabilir: yeniden denenecek olarak yalnızca kalanlar dursun
    } finally {
      mesgul = false;
    }
  }
</script>

<AltSayfa baslik={t("alanYonet.odaEkleBaslik")} minYukseklik="16rem" {onkapat}>
  <p class="aciklama">{t("alanYonet.odaEkleAciklama")}</p>

  {#if liste.length > 0}
    <label class="alan-kutu ara">
      <Ikon ad="ara" boyut={20} />
      <input bind:value={sorgu} placeholder={t("alanYonet.odaAra")} aria-label={t("alanYonet.odaAra")} autocomplete="off" spellcheck="false" />
      {#if sorgu}
        <button type="button" class="simge-dugme temizle" onclick={() => (sorgu = "")} aria-label={t("eylem.temizle")}>
          <Ikon ad="kapat" boyut={16} />
        </button>
      {/if}
    </label>
  {/if}

  {#if yukleniyor}
    {#if iskeletGoster}
      <div class="ay-kart" aria-busy="true" aria-label={t("alanYonet.yukleniyor")}>
        {#each [0, 1, 2] as i (i)}
          <div class="ay-iskelet">
            <span class="ay-iskelet-daire parilti"></span>
            <span class="ay-iskelet-metin">
              <span class="ay-iskelet-satir parilti" style:width="{55 + i * 12}%"></span>
              <span class="ay-iskelet-satir kisa parilti"></span>
            </span>
          </div>
        {/each}
      </div>
    {/if}
  {:else if hata}
    <BosDurum maskot="hata" boyut={84} baslik={t("alanYonet.yuklenemedi")} metin={hata.metin} eylem={t("eylem.tekrarDene")} onEylem={() => void yukle()} />
  {:else if liste.length === 0}
    <BosDurum maskot="selam" boyut={84} baslik={t("alanYonet.eklenecekYok")} metin={t("alanYonet.eklenecekYokAlt")} />
  {:else if suzulen.length === 0}
    <BosDurum maskot="arama" boyut={84} baslik={t("alanYonet.sonucYok")} />
  {:else}
    <div class="liste" role="group" aria-label={t("alanYonet.odaEkleBaslik")}>
      {#each gorunen as o (o.id)}
        {@const isaretli = !!secili[o.id]}
        <button
          type="button"
          class="satir"
          class:soluk={!o.yetkili}
          role="checkbox"
          aria-checked={isaretli}
          disabled={!o.yetkili || mesgul}
          data-dalga={o.yetkili ? "" : undefined}
          onclick={() => degistir(o)}
        >
          <Avatar harf={o.avatarHarf} mxc={o.avatarMxc} boyut={40} anahtar={sohbetRenk(o)} />
          <span class="yazilar">
            <span class="ust">
              <strong class="ad">{o.ad}</strong>
              {#if o.alan}<span class="cip ton">{t("alanlar.alan")}</span>{/if}
            </span>
            <span class="alt">
              {#if !o.yetkili}
                {t("alanYonet.yetkinYok")}
              {:else if o.sifreli}
                {t("alanYonet.uyeSifreli", { n: o.uyeSayisi })}
              {:else}
                {t("oda.uyeler", { n: o.uyeSayisi })}
              {/if}
            </span>
          </span>
          <span class="kutu" class:secili={isaretli} aria-hidden="true">
            {#if isaretli}<Ikon ad="onay" boyut={16} />{/if}
          </span>
        </button>
      {/each}
    </div>
  {/if}

  {#if kapaliVar}
    <div class="ay-kart">
      <div class="ay-satir">
        <span class="ay-metin"><strong>{t("alanYonet.uyelereAc")}</strong><span>{t("alanYonet.uyelereAcAlt")}</span></span>
        <Anahtar acik={uyelereAc} degis={(v) => (uyelereAc = v)} etiket={t("alanYonet.uyelereAc")} kilitli={mesgul} />
      </div>
    </div>
  {/if}

  {#if islemHata}
    <div class="alan-hata-kutu" role="alert">
      <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHata.metin}</span></span>
      {#if islemHata.tekrarlanabilir}
        <div class="alan-hata-eylem">
          <button type="button" class="buton metin" disabled={mesgul} onclick={() => void ekle()}>{t("eylem.yenidenDene")}</button>
        </div>
      {/if}
    </div>
  {/if}

  {#snippet altlik()}
    <button type="button" class="buton birincil" disabled={seciliSayi === 0 || mesgul} onclick={() => void ekle()}>
      {#if mesgul}
        <span class="yuklenme"></span>{t("alanYonet.ekleniyor")}
      {:else if seciliSayi === 1}
        {t("alanYonet.birOdayiEkle")}
      {:else}
        {t("alanYonet.nOdayiEkle", { n: seciliSayi })}
      {/if}
    </button>
  {/snippet}
</AltSayfa>

<style>
  .aciklama { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .ara { min-height: 48px; padding: 0 4px 0 12px; }
  .temizle { color: var(--yazi-2); }
  .liste { display: grid; gap: 2px; margin: 0 -8px; }
  .satir {
    content-visibility: auto;
    contain-intrinsic-size: auto 56px;
    width: 100%; min-height: 56px; padding: 8px; border-radius: var(--kose-2); display: flex; align-items: center; gap: 12px; text-align: left;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) { .satir:not(:disabled):hover { background: var(--uzerine); } }
  .satir:not(:disabled):active { background: var(--yuzey-2); }
  .satir.soluk { opacity: .45; }
  .yazilar { flex: 1; min-width: 0; display: grid; gap: 2px; }
  .ust { display: flex; align-items: center; gap: 6px; min-width: 0; }
  .ad { font-size: .9375rem; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
  .alt { font-size: .8125rem; color: var(--yazi-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .kutu {
    flex: none; width: 24px; height: 24px; border-radius: var(--kose-0); border: 2px solid var(--kenar);
    display: inline-flex; align-items: center; justify-content: center;
  }
  .kutu.secili { background: var(--vurgu); border-color: var(--vurgu); color: var(--vurgu-ustu); }
</style>
