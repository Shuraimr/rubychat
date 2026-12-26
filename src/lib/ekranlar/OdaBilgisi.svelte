<!--
  Room info (Figma 10 · 35:3192): avatar with inline edit, inline-editable room name, description, encryption chip,
  quick actions (group: Search / Invite / Link; DM: Search / Person), and navigation rows (People, Join requests,
  Pinned messages, Media & files, Notifications, Appearance, Room settings, Leave room).
  Uses the same `.ay-icerik` / `.ay-bolum` / `.ay-kart` / `.ay-satir` / `.ay-simge` system and `<SilOnay>` for leaving.
  Oda bilgisi (Figma 10 · 35:3192): satır içi düzenlemeli avatar, satır içi düzenlenebilir oda adı, açıklama, şifreleme çipi,
  hızlı eylemler (grup: Sohbette ara / Davet et / Bağlantı; DM: Sohbette ara / Kişi) ve satırlar (Kişiler, Katılma istekleri,
  Sabit mesajlar, Medya ve dosyalar, Bildirimler, Görünüm, Oda ayarları, Odadan ayrıl).
  Aynı `.ay-icerik` / `.ay-bolum` / `.ay-kart` / `.ay-satir` / `.ay-simge` sistemini ve ayrılma için `<SilOnay>` kullanır.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { odaAyarlari, odaAyarlariniYaz, odaAvatarAyarla, odaAyril, odaBaglantisi, odaBildirimModu } from "../api/komutlar";
  import type { OdaAyarlari as OdaAyarBilgisi, OdaBildirimModu } from "../api/tipler";
  import Aciklama from "../bilesenler/Aciklama.svelte";
  import AyrilOnay from "../bilesenler/AyrilOnay.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BildirimSayfasi from "../bilesenler/BildirimSayfasi.svelte";
  import { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import DavetEt from "../bilesenler/DavetEt.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import KareKirp from "../bilesenler/KareKirp.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import ProfilAvatar from "../bilesenler/ProfilAvatar.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import {
    odaAyarOnbellekOku,
    odaAyarOnbellekYaz,
    odaBildirimOnbellekOku,
    odaBildirimOnbellekYaz,
  } from "../durum/odaAyarOnbellek";
  import { zaman } from "../durum/zaman.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t } from "../i18n";
  import { dosyaYukle } from "../medya/isleme";
  import { panoyaYaz } from "../pano";
  import MedyaDosyalar from "./MedyaDosyalar.svelte";
  import SabitMesajlar from "./SabitMesajlar.svelte";

  const MAKS_AD = 255;

  let { odaId, onkapat, uyelerAc, gorunumAc, ara }: { odaId: string; onkapat: () => void; uyelerAc: () => void; gorunumAc: () => void; ara: () => void } = $props();
  const buOda = untrack(() => odaId);

  let katman = 0;
  let kenar = $state(false);
  let ayrilOnay = $state(false);
  let davetAcik = $state(false);
  let mesgul = $state(false);
  let sabitAcik = $state(false);
  let medyaAcik = $state(false);
  let bildirimAcik = $state(false);
  let bildirimModu = $state<OdaBildirimModu | null>(odaBildirimOnbellekOku(buOda));
  let kapandi = false;

  // Kept while the page is leaving (see Oda.svelte). · Sayfa giderken tutulur (bkz. Oda.svelte).
  let son: typeof zaman.bilgi = null;
  const b = $derived.by(() => (son = zaman.bilgi?.id === buOda ? zaman.bilgi : son));
  const aranabilir = $derived(!!b && b.dm && !!b.karsiKullanici);

  // One settings fetch provides topic, canonical alias and edit permissions together; seed from SWR cache for frame-0 paint.
  // Tek ayar çağrısı konuyu, kanonik takma adı ve düzenleme izinlerini verir; 0. kare çizimi için SWR önbellekten başlar.
  let ayar = $state<OdaAyarBilgisi | null>(odaAyarOnbellekOku(buOda));
  const konu = $derived(ayar?.konu.trim() ?? "");

  async function ayarlariYukle() {
    try {
      const sonuc = await odaAyarlari(buOda);
      odaAyarOnbellekYaz(buOda, sonuc);
      if (!kapandi) ayar = sonuc;
    } catch {
      // Quietly ignore: room info still renders from timeline metadata. · Sessizce yoksay: oda bilgisi zaman çizelgesi üstverisinden yine de çizilir.
    }
  }

  async function bildirimYukle() {
    try {
      const sonuc = await odaBildirimModu(buOda);
      odaBildirimOnbellekYaz(buOda, sonuc);
      if (!kapandi) bildirimModu = sonuc;
    } catch {
      // Quietly ignore: the Notifications row still shows with an empty value. · Sessizce yoksay: Bildirimler satırı yine görünür, değer boş kalır.
    }
  }

  const bildirimDeger = $derived.by(() => {
    if (!bildirimModu) return "";
    if (bildirimModu.mod === "tum") return t("odaBilgi.bildirimKisaTum");
    if (bildirimModu.mod === "bahsetme") return t("odaBilgi.bildirimKisaBahsetme");
    const bitis = bildirimModu.sessizBitis;
    if (bitis !== null && bitis > Date.now()) {
      const d = new Date(bitis);
      const saat = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const simdi = new Date();
      const yarin = d.getFullYear() !== simdi.getFullYear() || d.getMonth() !== simdi.getMonth() || d.getDate() !== simdi.getDate();
      return yarin ? t("odaBilgi.bildirimKisaSessizYarin", { saat }) : t("odaBilgi.bildirimKisaSessizBitis", { saat });
    }
    return t("odaBilgi.bildirimKisaSessiz");
  });

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
    void ayarlariYukle();
    void bildirimYukle();
  });
  onDestroy(() => {
    kapandi = true;
    if (katman) gezinme.katmanBirak(katman);
  });

  // Inline avatar upload & room name editing state · Satır içi avatar yükleme ve oda adı düzenleme durumu
  let kirpDosya = $state<Blob | null>(null);
  let avatarKaydediliyor = $state(false);
  let dosyaGirdisi = $state<HTMLInputElement | undefined>(undefined);

  let adDuzenle = $state(false);
  let adDeger = $state("");
  let adKaydediliyor = $state(false);
  let adHata = $state<FormHata | null>(null);
  let adGirdi = $state<HTMLInputElement | undefined>(undefined);
  let adVazgecildi = false;

  /** Keep the open room header and this view in sync after inline edits. · Satır içi düzenlemelerden sonra açık oda başlığını ve bu ekranı güncel tut. */
  function acikOdayiGuncelle(parca: Partial<{ ad: string; avatarHarf: string; avatarMxc: string | null }>) {
    if (zaman.bilgi && zaman.bilgi.id === buOda) {
      zaman.bilgi = { ...zaman.bilgi, ...parca };
    }
  }

  function avatarSec(e: Event) {
    const girdi = e.currentTarget as HTMLInputElement;
    const f = girdi.files?.[0];
    girdi.value = "";
    if (f) kirpDosya = f;
  }

  async function avatarYukle(blob: Blob, _g: number, _y: number, mime: string) {
    kirpDosya = null;
    if (avatarKaydediliyor) return;
    avatarKaydediliyor = true;
    try {
      const id = await zamanAsimli(dosyaYukle(blob, mime.includes("webp") ? "webp" : "jpg"));
      const mxc = (await zamanAsimli(odaAvatarAyarla(buOda, id, mime))) || null;
      if (kapandi) return;
      if (ayar) {
        ayar.avatarMxc = mxc;
        odaAyarOnbellekYaz(buOda, { ...ayar });
      }
      acikOdayiGuncelle({ avatarMxc: mxc });
      bildirim.goster(t("profil.avatarKaydedildi"), 3000, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      avatarKaydediliyor = false;
    }
  }

  function adDuzenleBaslat() {
    if (!ayar?.adDegistirebilir || adKaydediliyor) return;
    adVazgecildi = false;
    adHata = null;
    adDeger = ayar.ad || b?.ad || "";
    adDuzenle = true;
  }

  // Keep the inline name input visible and centred when the mobile keyboard resizes visualViewport.
  // Mobil klavye visualViewport boyutunu değiştirince satır içi ad alanını ortada görünür tut.
  $effect(() => {
    if (!adDuzenle || !adGirdi) return;
    const el = adGirdi;
    el.focus();
    el.select();
    const gorunurTut = () => {
      requestAnimationFrame(() => {
        el.scrollIntoView({ block: "center" });
      });
    };
    gorunurTut();
    const vv = window.visualViewport;
    vv?.addEventListener("resize", gorunurTut);
    return () => vv?.removeEventListener("resize", gorunurTut);
  });

  function adKlavye(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      void adKaydet();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      adVazgecildi = true;
      adHata = null;
      adDuzenle = false;
    }
  }

  async function adKaydet() {
    if (adVazgecildi) {
      adVazgecildi = false;
      return;
    }
    if (!adDuzenle || adKaydediliyor) return;
    const mevcut = (ayar?.ad || b?.ad || "").trim();
    const yeni = adDeger.trim();
    if (!yeni) {
      adHata = { metin: t("dock.adBos"), tekrarlanabilir: false };
      return;
    }
    if (yeni.length > MAKS_AD) {
      adHata = { metin: t("ayarlar.hataAdUzun", { n: MAKS_AD }), tekrarlanabilir: false };
      return;
    }
    if (yeni === mevcut) {
      adHata = null;
      adDuzenle = false;
      return;
    }
    adKaydediliyor = true;
    adHata = null;
    try {
      await zamanAsimli(odaAyarlariniYaz(buOda, { ad: yeni }));
      if (kapandi) return;
      if (ayar) {
        ayar.ad = yeni;
        odaAyarOnbellekYaz(buOda, { ...ayar });
      }
      acikOdayiGuncelle({ ad: yeni, avatarHarf: yeni.charAt(0).toUpperCase() || "#" });
      adDuzenle = false;
      bildirim.goster(t("ayarlar.degisiklikKaydedildi"), 2500, { tur: "tamam" });
    } catch (e) {
      // Keep the editor open with the user's text and an inline retry banner · Düzenleyiciyi kullanıcının metni ve satır içi yeniden dene ile açık tut
      if (!kapandi) adHata = hataCoz(e);
    } finally {
      adKaydediliyor = false;
    }
  }

  const kapida = $derived(istekler.kapidakiler(buOda).length);

  async function baglantiKopyala() {
    try {
      await panoyaYaz(await zamanAsimli(odaBaglantisi(buOda), 10_000));
      bildirim.goster(t("bildirim.kopyalandi"), 3000, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  async function ayril() {
    if (mesgul) return;
    mesgul = true;
    try {
      await zamanAsimli(odaAyril(buOda));
      if (kapandi) return;
      bildirim.goster(t("bilgi.ayrildi"), 3000, { tur: "tamam" });
      // Close the info layer first, then the room · Önce bilgi katmanını, sonra odayı kapat
      gezinme.katmanKapat(katman);
      gezinme.odaKapat();
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 5000, { tur: "hata" });
    } finally {
      mesgul = false;
    }
  }
</script>

<div class="ekran tus-ortu" in:kayGir|global out:kayCik|global onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))} use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik={t("bilgi.baslik")} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="ay-icerik bilgi" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if b}
      <div class="kimlik">
        <div class="avatar-kutu">
          <ProfilAvatar harf={b.avatarHarf} mxc={b.avatarMxc} ad={b.ad} boyut={96} anahtar={b.karsiKullanici ?? b.id} />
          {#if ayar?.avatarDegistirebilir}
            <button
              type="button"
              class="avatar-dugme"
              aria-label={t("alanYonet.resmiDegistir")}
              disabled={avatarKaydediliyor}
              onclick={() => dosyaGirdisi?.click()}
            >
              <span class="avatar-daire" aria-hidden="true">
                {#if avatarKaydediliyor}<span class="yuklenme kucuk"></span>{:else}<Ikon ad="kamera" boyut={18} />{/if}
              </span>
            </button>
            <input
              bind:this={dosyaGirdisi}
              class="gizli-dosya"
              type="file"
              accept="image/*"
              tabindex={-1}
              aria-hidden="true"
              disabled={avatarKaydediliyor}
              onchange={avatarSec}
            />
          {/if}
        </div>

        {#if adDuzenle}
          <div class="ad-duzenle-kutu">
            <input
              bind:this={adGirdi}
              class="ad-girdi"
              class:hatali={!!adHata}
              type="text"
              bind:value={adDeger}
              disabled={adKaydediliyor}
              enterkeyhint="done"
              autocapitalize="sentences"
              aria-label={t("odaBilgi.adDuzenle")}
              oninput={() => (adHata = null)}
              onkeydown={adKlavye}
            />
            <div class="ad-duzenle-eylem">
              <button type="button" class="buton cizgili kucuk" disabled={adKaydediliyor} onclick={() => { adVazgecildi = true; adHata = null; adDuzenle = false; }}>{t("eylem.iptal")}</button>
              <button type="button" class="buton birincil kucuk" disabled={adKaydediliyor} onclick={() => void adKaydet()}>
                {#if adKaydediliyor}<span class="yuklenme"></span>{/if}{t("ayarlar.odaAdiKaydet")}
              </button>
            </div>
            {#if adHata}
              <div class="alan-hata-kutu" role="alert">
                <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{adHata.metin}</span></span>
                {#if adHata.tekrarlanabilir}
                  <div class="alan-hata-eylem">
                    <button type="button" class="buton metin" disabled={adKaydediliyor} onclick={() => void adKaydet()}>{t("eylem.yenidenDene")}</button>
                  </div>
                {/if}
              </div>
            {/if}
          </div>
        {:else if ayar?.adDegistirebilir}
          <button
            type="button"
            class="ad-dugme"
            disabled={adKaydediliyor}
            aria-label={t("odaBilgi.adDuzenle")}
            onclick={adDuzenleBaslat}
          >
            <h2>{b.ad}</h2>
            <span class="ad-kalem" aria-hidden="true">
              {#if adKaydediliyor}<span class="yuklenme kucuk"></span>{:else}<Ikon ad="kalem" boyut={18} />{/if}
            </span>
          </button>
        {:else}
          <h2>{b.ad}</h2>
        {/if}

        <!-- The description belongs to the name, right under it. · Açıklama isme aittir, hemen altında durur. -->
        {#if konu}<div class="konu"><Aciklama metin={konu} satir={4} /></div>
        {:else if ayar?.konuDegistirebilir}<button type="button" class="buton metin kucuk" onclick={() => gezinme.odaAyarAc({ odaId: buOda, degisti: () => void ayarlariYukle() })}>{t("kesfet.aciklamaEkle")}</button>{/if}
        {#if b.sifreli}<span class="sifre"><Maskot poz="kilit" boyut={28} />{t("bilgi.sifreli")}</span>{:else}<span class="cip">{t("bilgi.sifresiz")}</span>{/if}
      </div>

      <!-- Design 10: quick actions are things the rows below do not already do (no mute, no call — calls live in the room bar).
           Tasarım 10: hızlı eylemler aşağıdaki satırların zaten yapmadığı işlerdir (sessize al yok, arama oda çubuğunda). -->
      <div class="eylemler">
        <button aria-label={t("odaBilgi.sohbetteAra")} type="button" class="eylem" data-dalga onclick={ara}>
          <Ikon ad="ara" boyut={22} /><span>{t("odaBilgi.ara")}</span>
        </button>
        {#if aranabilir}
          <button type="button" class="eylem" data-dalga onclick={() => b.karsiKullanici && kullaniciKartiAc(b.karsiKullanici, buOda, b.ad, b.avatarMxc)}>
            <Ikon ad="kisi" boyut={22} /><span>{t("bilgi.kisi")}</span>
          </button>
        {:else}
          {#if zaman.davetEdebilir}
            <button type="button" class="eylem" data-dalga onclick={() => (davetAcik = true)}>
              <Ikon ad="kisiEkle" boyut={22} /><span>{t("odaBilgi.davetEt")}</span>
            </button>
          {/if}
          <button type="button" class="eylem" data-dalga onclick={() => void baglantiKopyala()}>
            <Ikon ad="baglanti" boyut={22} /><span>{t("odaBilgi.baglanti")}</span>
          </button>
        {/if}
      </div>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumGenel")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme" data-dalga onclick={uyelerAc}>
            <span class="ay-simge"><Ikon ad="kisi" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("odaBilgi.kisiler")}</strong></span>
            <span class="deger">{b.uyeSayisi}</span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          {#if kapida > 0}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => istekler.ac()}>
              <span class="ay-simge"><Ikon ad="kapi" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("istek.baslik")}</strong><span>{t("istek.bekleyenKisi", { n: kapida })}</span></span>
              <span class="rozet">{kapida}</span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          {#if zaman.sabitler.length > 0}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => (sabitAcik = true)}>
              <span class="ay-simge"><Ikon ad="sabitle" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("odaBilgi.sabitMesajlar")}</strong></span>
              <span class="deger">{zaman.sabitler.length}</span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => (medyaAcik = true)}>
            <span class="ay-simge"><Ikon ad="galeri" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("odaBilgi.medyaDosyalar")}</strong></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => (bildirimAcik = true)}>
            <span class="ay-simge"><Ikon ad="zil" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("odaBilgi.bildirimler")}</strong></span>
            {#if bildirimDeger}<span class="deger">{bildirimDeger}</span>{/if}
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga onclick={gorunumAc}>
            <span class="ay-simge"><Ikon ad="palet" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("bilgi.gorunum")}</strong></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => gezinme.odaAyarAc({ odaId: buOda, degisti: () => void ayarlariYukle() })}>
            <span class="ay-simge"><Ikon ad="disli" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("alanYonet.odaAyarlari")}</strong></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumTehlike")}</h2>
        <div class="ay-kart">
          <button type="button" class="ay-satir dugme tehlike" data-dalga disabled={mesgul} onclick={() => (ayrilOnay = true)}>
            <span class="ay-simge"><Ikon ad="cikis" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("bilgi.ayril")}</strong></span>
            {#if mesgul}<span class="yuklenme"></span>{/if}
          </button>
        </div>
      </section>
    {:else}
      <div class="kimlik" aria-busy="true" aria-label={t("ayarlar.bilgiYukleniyor")}>
        <span class="isk-avatar parilti"></span>
        <span class="isk-baslik parilti"></span>
        <span class="isk-cip parilti"></span>
      </div>
      <section class="ay-bolum" aria-hidden="true">
        <div class="ay-kart">
          {#each [0, 1, 2, 3] as i (i)}
            <div class="ay-iskelet">
              <span class="ay-iskelet-daire parilti"></span>
              <span class="ay-iskelet-metin">
                <span class="ay-iskelet-satir parilti" style:width="{46 + i * 11}%"></span>
              </span>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

{#if bildirimAcik}
  <BildirimSayfasi
    odaId={buOda}
    baslangic={bildirimModu}
    ondegisti={(yeni) => (bildirimModu = yeni)}
    onkapat={() => {
      bildirimAcik = false;
      void bildirimYukle();
    }}
  />
{/if}

{#if medyaAcik}
  <MedyaDosyalar odaId={buOda} onkapat={() => (medyaAcik = false)} />
{/if}

{#if sabitAcik}
  <SabitMesajlar
    odaId={buOda}
    onkapat={() => (sabitAcik = false)}
    onGit={() => {
      sabitAcik = false;
      gezinme.katmanKapat(katman);
    }}
  />
{/if}

{#if kirpDosya}
  <KareKirp dosya={kirpDosya} cikti={512} onbitti={avatarYukle} onkapat={() => (kirpDosya = null)} />
{/if}

{#if davetAcik}<DavetEt odaId={buOda} onkapat={() => (davetAcik = false)} />{/if}

{#if ayrilOnay}<AyrilOnay odaId={buOda} onay={() => void ayril()} onkapat={() => (ayrilOnay = false)} />{/if}

<style>
  .ekran { container-type: inline-size; touch-action: pan-y; position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; background: var(--zemin); }
  .kimlik { display: grid; justify-items: center; gap: 8px; padding-top: 8px; text-align: center; min-width: 0; width: 100%; }
  .avatar-kutu { position: relative; display: inline-flex; }
  /* 44px touch target around a 36px circle separated from the avatar by a 3px background ring. */
  /* Avatar'dan 3px zemin halkasıyla ayrılan 36px dairenin çevresinde 44px dokunma hedefi. */
  .avatar-dugme { position: absolute; right: -6px; bottom: -6px; width: 44px; height: 44px; padding: 0; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
  .avatar-dugme:disabled { opacity: .6; }
  .avatar-daire { width: 36px; height: 36px; border-radius: 50%; background: var(--yuzey-2); color: var(--yazi); box-shadow: 0 0 0 3px var(--zemin); display: inline-flex; align-items: center; justify-content: center; transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) { .avatar-dugme:hover .avatar-daire { background: var(--uzerine-2); } }
  .avatar-dugme:active .avatar-daire { background: var(--basili-2); }
  .gizli-dosya { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; overflow: hidden; }
  /* The room's name only: the section titles below keep the settings size. · Yalnızca odanın adı: aşağıdaki bölüm başlıkları ayar boyunda kalır. */
  .kimlik h2 { font-size: 1.5rem; line-height: 1.25; margin: 0; max-width: 100%; overflow-wrap: anywhere; }
  .ad-dugme { min-height: 44px; max-width: 100%; padding: 4px 10px; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; gap: 8px; color: var(--yazi); transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) { .ad-dugme:hover { background: var(--uzerine); } }
  .ad-dugme:active { background: var(--basili); }
  .ad-dugme:disabled { opacity: .55; }
  .ad-kalem { flex: none; display: inline-flex; color: var(--yazi-2); }
  .ad-duzenle-kutu { width: min(100%, 24rem); display: grid; gap: 8px; justify-items: center; }
  .ad-girdi { width: 100%; min-width: 0; min-height: 44px; padding: 6px 12px; box-sizing: border-box; font-family: var(--baslik-tipi); font-size: 1.375rem; font-weight: 700; line-height: 1.25; text-align: center; color: var(--yazi); background: var(--yuzey-2); border: 1px solid var(--vurgu); border-radius: var(--kose-2); outline: none; }
  .ad-girdi.hatali { border-color: var(--hata); }
  .ad-duzenle-eylem { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
  .konu { max-width: 32rem; margin: -2px 0 4px; }
  .sifre { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px 0 6px; border-radius: var(--kose-3); background: color-mix(in srgb, var(--cozum) 16%, var(--zemin)); color: var(--cozum); font-size: .8125rem; font-weight: 600; }
  .eylemler { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 10px; min-width: 0; }
  .eylem {
    min-width: 0; min-height: 72px; border-radius: var(--kose-3); background: var(--yuzey-2);
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 8px 6px;
    font-size: min(.8125rem, 14px); font-weight: 600; text-align: center; line-height: 1.4; overflow: hidden;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  .eylem > :global(svg) { color: var(--yazi-2); }
  .eylem > span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  @media (hover: hover) { .eylem:hover { background: var(--uzerine-2); } }
  .eylem:active { background: var(--basili-2); }
  /* Landscape phone: who it is on the left, what can be set on the right; stacked, the picture and the name alone filled the screen.
     Yatay telefon: solda kim olduğu, sağda ayarlanabilenler; alt alta iken yalnızca resim ve ad ekranı dolduruyordu. */
  @container (min-width: 38rem) {
    :global([data-sekil="yatay"]) .bilgi { grid-template-columns: minmax(0, 5fr) minmax(0, 6fr); column-gap: 1.25rem; padding-left: calc(1rem + var(--pay-sol)); padding-right: calc(1rem + var(--pay-sag)); }
    :global([data-sekil="yatay"]) .bilgi > .kimlik, :global([data-sekil="yatay"]) .bilgi > .eylemler { grid-column: 1; }
    :global([data-sekil="yatay"]) .bilgi > .ay-bolum { grid-column: 2; }
    :global([data-sekil="yatay"]) .bilgi > .kimlik { grid-row: 1; }
    :global([data-sekil="yatay"]) .bilgi > .eylemler { grid-row: 2; }
    :global([data-sekil="yatay"]) .bilgi > .kimlik ~ .ay-bolum { grid-row: 1 / span 3; }
    :global([data-sekil="yatay"]) .bilgi > .ay-bolum ~ .ay-bolum { grid-row: 4; }
  }
  .isk-avatar { width: 96px; height: 96px; border-radius: var(--kose-3); }
  .isk-baslik { width: 10rem; height: 1.5rem; border-radius: var(--kose-2); }
  .isk-cip { width: 11rem; height: 2rem; border-radius: var(--kose-3); }
</style>
