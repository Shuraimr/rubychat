<!--
  Room info (Figma 10 · 35:3192): avatar with inline edit, inline-editable room name, description, encryption chip,
  quick actions (group: Search / Invite / Link; DM: Search / Person), and navigation rows (People, Join requests,
  Pinned messages, Appearance, Room settings, Leave room). Full-screen layer inside the room (Android back closes it).
  Oda bilgisi (Figma 10 · 35:3192): satır içi düzenlemeli avatar, satır içi düzenlenebilir oda adı, açıklama, şifreleme çipi,
  hızlı eylemler (grup: Sohbette ara / Davet et / Bağlantı; DM: Sohbette ara / Kişi) ve satırlar (Kişiler, Katılma istekleri,
  Sabit mesajlar, Görünüm, Oda ayarları, Odadan ayrıl). Oda içinde tam ekran katman (Android geri tuşu kapatır).
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { odaAyarlari, odaAyarlariniYaz, odaAvatarAyarla, odaAyril, odaBildirimModu } from "../api/komutlar";
  import type { Hata, OdaAyarlari as OdaAyarBilgisi, OdaBildirimModu } from "../api/tipler";
  import Avatar from "../bilesenler/Avatar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BildirimSayfasi from "../bilesenler/BildirimSayfasi.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import KareKirp from "../bilesenler/KareKirp.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekler } from "../durum/istekler.svelte";
  import { kullaniciKartiAc } from "../durum/kullaniciKarti.svelte";
  import { odalar } from "../durum/odalar.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { kayCik, kayGir, menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t, type Anahtar as I18nAnahtar } from "../i18n";
  import { dosyaYukle } from "../medya/isleme";
  import { panoyaYaz } from "../pano";
  import MedyaDosyalar from "./MedyaDosyalar.svelte";
  import SabitMesajlar from "./SabitMesajlar.svelte";

  let { odaId, onkapat, uyelerAc, gorunumAc, ara }: { odaId: string; onkapat: () => void; uyelerAc: () => void; gorunumAc: () => void; ara: () => void } = $props();
  const buOda = untrack(() => odaId);

  let katman = 0;
  let kenar = $state(false);
  let ayrilOnay = $state(false);
  let mesgul = $state(false);
  let sabitAcik = $state(false);
  let medyaAcik = $state(false);
  let bildirimAcik = $state(false);
  let bildirimModu = $state<OdaBildirimModu | null>(null);

  // Kept while the page is leaving (see Oda.svelte). · Sayfa giderken tutulur (bkz. Oda.svelte).
  let son: typeof zaman.bilgi = null;
  const b = $derived.by(() => (son = zaman.bilgi?.id === buOda ? zaman.bilgi : son));
  const aranabilir = $derived(!!b && b.uyeSayisi === 2 && !!b.karsiKullanici);

  // One settings fetch provides topic, canonical alias and edit permissions together.
  // Tek ayar çağrısı konuyu, kanonik takma adı ve düzenleme izinlerini bir arada verir.
  let ayar = $state<OdaAyarBilgisi | null>(null);
  const konu = $derived(ayar?.konu.trim() ?? "");

  async function ayarlariYukle() {
    try {
      ayar = await odaAyarlari(buOda);
    } catch {
      // Quietly ignore: room info still renders from timeline metadata.
      // Sessizce yoksay: oda bilgisi zaman çizelgesi üstverisinden yine de çizilir.
    }
  }

  async function bildirimYukle() {
    try {
      bildirimModu = await odaBildirimModu(buOda);
    } catch {
      // Quietly ignore: the Notifications row still shows with an empty value.
      // Sessizce yoksay: Bildirimler satırı yine görünür, değer boş kalır.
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
    if (katman) gezinme.katmanBirak(katman);
  });

  // Inline avatar upload & room name editing state · Satır içi avatar yükleme ve oda adı düzenleme durumu
  let kirpDosya = $state<Blob | null>(null);
  let avatarKaydediliyor = $state(false);
  let dosyaGirdisi = $state<HTMLInputElement | undefined>(undefined);

  let adDuzenle = $state(false);
  let adDeger = $state("");
  let adKaydediliyor = $state(false);
  let adGirdi = $state<HTMLInputElement | undefined>(undefined);
  let adVazgecildi = false;

  const hataMetni = (e: unknown) => {
    const err = e as Hata | undefined;
    return err?.tur && err.tur !== "diger" ? t(`hata.${err.tur}` as I18nAnahtar) : err?.mesaj || t("hata.diger");
  };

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
      const id = await dosyaYukle(blob, mime.includes("webp") ? "webp" : "jpg");
      const mxc = (await odaAvatarAyarla(buOda, id, mime)) || null;
      if (ayar) ayar.avatarMxc = mxc;
      acikOdayiGuncelle({ avatarMxc: mxc });
      bildirim.goster(t("profil.avatarKaydedildi"), 3000, { tur: "tamam" });
    } catch (e) {
      bildirim.goster(hataMetni(e), 4500, { tur: "hata" });
    } finally {
      avatarKaydediliyor = false;
    }
  }

  function adDuzenleBaslat() {
    if (!ayar?.adDegistirebilir || adKaydediliyor) return;
    adVazgecildi = false;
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
      // Save directly: blur() does nothing when the input has already lost focus, which left the field stuck open.
      // Doğrudan kaydet: girdi odağı zaten kaybettiyse blur() hiçbir şey yapmaz ve alan açık kalıyordu.
      void adKaydet();
      (e.currentTarget as HTMLInputElement).blur();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      adVazgecildi = true;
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
    // Never send an empty or unchanged room name. · Boş ya da değişmemiş oda adını asla gönderme.
    if (!yeni || yeni === mevcut) {
      adDuzenle = false;
      return;
    }
    adKaydediliyor = true;
    adDuzenle = false;
    try {
      await odaAyarlariniYaz(buOda, { ad: yeni });
      if (ayar) ayar.ad = yeni;
      acikOdayiGuncelle({ ad: yeni, avatarHarf: yeni.charAt(0).toUpperCase() || "#" });
    } catch (e) {
      bildirim.goster(hataMetni(e), 4500, { tur: "hata" });
    } finally {
      adKaydediliyor = false;
    }
  }

  // The confirm is a back-button layer too · Onay da bir geri tuşu katmanıdır
  let onayKatman = 0;
  $effect(() => {
    if (!ayrilOnay) return;
    onayKatman = gezinme.katmanAc(() => {
      onayKatman = 0;
      ayrilOnay = false;
    });
    return () => {
      if (onayKatman) gezinme.katmanBirak(onayKatman);
    };
  });

  const kapida = $derived(istekler.veri.odalar.find((o) => o.oda.id === buOda)?.kisiler.length ?? 0);

  async function baglantiKopyala() {
    // Prefer canonical alias so shared links stay human-readable; fall back to room id.
    // Paylaşılan bağlantılar okunaklı kalsın diye kanonik takma adı yeğle; yoksa oda kimliğine düş.
    const hedef = ayar?.adres?.trim() || odalar.liste.find((o) => o.id === buOda)?.takmaAd?.trim() || buOda;
    try {
      await panoyaYaz(`https://matrix.to/#/${hedef}`);
      bildirim.goster(t("bildirim.kopyalandi"), 3000, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  async function ayril() {
    mesgul = true;
    try {
      await odaAyril(buOda);
      bildirim.goster(t("bilgi.ayrildi"), 3000, { tur: "tamam" });
      // Close the info layer first, then the room · Önce bilgi katmanını, sonra odayı kapat
      gezinme.katmanKapat(katman);
      gezinme.odaKapat();
    } catch (e) {
      bildirim.goster(t("yasakla.hata", { mesaj: (e as { mesaj?: string }).mesaj ?? "" }), 5000, { tur: "hata" });
    } finally {
      mesgul = false;
      ayrilOnay = false;
    }
  }
</script>

<div class="ekran" in:kayGir|global out:kayCik|global use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}>
  <Baslik baslik={t("bilgi.baslik")} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if b}
      <div class="kimlik">
        <div class="avatar-kutu">
          <Avatar harf={b.avatarHarf} mxc={b.avatarMxc} boyut={96} anahtar={b.id} />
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
          <input
            bind:this={adGirdi}
            class="ad-girdi"
            type="text"
            bind:value={adDeger}
            maxlength={255}
            enterkeyhint="done"
            autocapitalize="sentences"
            aria-label={t("odaBilgi.adDuzenle")}
            onblur={() => void adKaydet()}
            onkeydown={adKlavye}
          />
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
        {#if konu}<p class="konu">{konu}</p>{/if}
        <span class="sifre" class:yok={!b.sifreli}>
          {#if b.sifreli}<Maskot poz="kilit" boyut={28} />{t("bilgi.sifreli")}{:else}{t("bilgi.sifresiz")}{/if}
        </span>
      </div>

      <!-- Design 10: quick actions are things the rows below do not already do (no mute, no call — calls live in the room bar).
           Tasarım 10: hızlı eylemler aşağıdaki satırların zaten yapmadığı işlerdir (sessize al yok, arama oda çubuğunda). -->
      <div class="eylemler">
        <button type="button" class="eylem" data-dalga onclick={ara}>
          <Ikon ad="ara" boyut={22} />{t("odaBilgi.sohbetteAra")}
        </button>
        {#if aranabilir}
          <button type="button" class="eylem" data-dalga onclick={() => b.karsiKullanici && kullaniciKartiAc(b.karsiKullanici, buOda, b.ad, b.avatarMxc)}>
            <Ikon ad="kisi" boyut={22} />{t("bilgi.kisi")}
          </button>
        {:else}
          <button type="button" class="eylem" data-dalga onclick={uyelerAc}>
            <Ikon ad="kisiEkle" boyut={22} />{t("odaBilgi.davetEt")}
          </button>
          <button type="button" class="eylem" data-dalga onclick={() => void baglantiKopyala()}>
            <Ikon ad="baglanti" boyut={22} />{t("odaBilgi.baglanti")}
          </button>
        {/if}
      </div>

      <div class="ay-kart">
        <button type="button" class="ay-satir dugme" data-dalga onclick={uyelerAc}>
          <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="kisi" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("odaBilgi.kisiler")}</strong></span>
          <span class="deger">{b.uyeSayisi}</span>
        </button>
        {#if kapida > 0}
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => istekler.ac()}>
            <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="zil" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("istek.baslik")}</strong><span>{t("istek.bekleyenKisi", { n: kapida })}</span></span>
            <span class="rozet">{kapida}</span>
          </button>
        {/if}
        {#if zaman.sabitler.length > 0}
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => (sabitAcik = true)}>
            <span class="ay-simge" style:--r="var(--tas-zumrut)"><Ikon ad="sabitle" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("odaBilgi.sabitMesajlar")}</strong></span>
            <span class="deger">{zaman.sabitler.length}</span>
          </button>
        {/if}
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => (medyaAcik = true)}>
          <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="galeri" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("odaBilgi.medyaDosyalar")}</strong></span>
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => (bildirimAcik = true)}>
          <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="zil" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("odaBilgi.bildirimler")}</strong></span>
          {#if bildirimDeger}<span class="deger">{bildirimDeger}</span>{/if}
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={gorunumAc}>
          <span class="ay-simge" style:--r="var(--tas-ametist)"><Ikon ad="palet" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("bilgi.gorunum")}</strong></span>
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => gezinme.odaAyarAc({ odaId: buOda, degisti: () => void ayarlariYukle() })}>
          <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="disli" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("alanYonet.odaAyarlari")}</strong></span>
        </button>
      </div>

      <div class="ay-kart">
        <button type="button" class="ay-satir dugme tehlike" data-dalga onclick={() => (ayrilOnay = true)}>
          <span class="ay-simge" style:--r="var(--hata)"><Ikon ad="cikis" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("bilgi.ayril")}</strong></span>
        </button>
      </div>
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

{#if ayrilOnay}
  <!-- A small confirm: leaving cannot be undone without a new invite · Küçük bir onay: ayrılmak yeni davet olmadan geri alınamaz -->
  <div class="onay-perde" role="presentation" onclick={() => !mesgul && (ayrilOnay = false)} in:perdeGir out:perdeCik></div>
  <div class="onay" role="alertdialog" aria-label={t("bilgi.ayril")} in:menuGir out:menuCik>
    <p>{t("bilgi.ayrilOnay")}</p>
    <div class="dugmeler">
      <button type="button" class="buton tonlu-yuzey" onclick={() => (ayrilOnay = false)} disabled={mesgul}>{t("yasakla.vazgec")}</button>
      <button type="button" class="buton tehlike" onclick={ayril} disabled={mesgul}>{t("bilgi.ayrilEvet")}</button>
    </div>
  </div>
{/if}

<style>
  .ekran { touch-action: pan-y; position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column; background: var(--zemin); }
  /* Scroll inside the flex child (no fixed 100vh) so the mobile on-screen keyboard keeps the header fixed in place. */
  /* Esnek çocuğun içinde kaydır (sabit 100vh yok); böylece mobil ekran klavyesi açıldığında başlık yerinde kalır. */
  .icerik { flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 8px 16px calc(24px + env(safe-area-inset-bottom)); display: grid; grid-auto-rows: max-content; gap: 20px; align-content: start; }
  .kimlik { display: grid; justify-items: center; gap: 8px; padding-top: 8px; text-align: center; min-width: 0; width: 100%; }
  .avatar-kutu { position: relative; display: inline-flex; }
  /* 44px touch target around a 36px circle separated from the avatar by a 3px background ring. */
  /* Avatar'dan 3px zemin halkasıyla ayrılan 36px dairenin çevresinde 44px dokunma hedefi. */
  .avatar-dugme { position: absolute; right: -6px; bottom: -6px; width: 44px; height: 44px; padding: 0; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; }
  .avatar-dugme:disabled { opacity: .6; }
  .avatar-daire { width: 36px; height: 36px; border-radius: 50%; background: var(--yuzey-2); color: var(--yazi); box-shadow: 0 0 0 3px var(--zemin); display: inline-flex; align-items: center; justify-content: center; transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) {
    .avatar-dugme:hover .avatar-daire { background: var(--yuzey-3); }
  }
  .avatar-dugme:active .avatar-daire { background: var(--yuzey-3); }
  .gizli-dosya { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; overflow: hidden; }
  h2 { font-size: 1.5rem; line-height: 1.25; margin: 0; max-width: 100%; overflow-wrap: anywhere; }
  .ad-dugme { min-height: 44px; max-width: 100%; padding: 4px 10px; border-radius: 12px; display: inline-flex; align-items: center; justify-content: center; gap: 8px; color: var(--yazi); transition: background-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) {
    .ad-dugme:hover { background: var(--yuzey-2); }
  }
  .ad-dugme:active { background: var(--yuzey-3); }
  .ad-dugme:disabled { opacity: .55; }
  .ad-kalem { flex: none; display: inline-flex; color: var(--yazi-2); }
  .ad-girdi { width: min(100%, 20rem); min-width: 0; min-height: 44px; padding: 4px 10px; box-sizing: border-box; font-family: var(--baslik-tipi); font-size: 1.5rem; font-weight: 700; line-height: 1.25; text-align: center; color: var(--yazi); background: var(--yuzey-2); border: 1px solid var(--vurgu); border-radius: 12px; outline: none; }
  .kucuk { width: 16px; height: 16px; color: var(--yazi-2); }
  .konu { max-width: 32rem; margin: -2px 0 4px; font-size: .9375rem; line-height: 1.45; color: var(--yazi-2); white-space: pre-line; overflow-wrap: anywhere; }
  .sifre { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; padding: 0 12px 0 6px; border-radius: 16px; background: color-mix(in srgb, var(--cozum) 16%, var(--zemin)); color: var(--cozum); font-size: .8125rem; font-weight: 600; }
  .sifre.yok { background: var(--yuzey-3); color: var(--yazi-2); padding-left: 12px; }
  .eylemler { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 12px; min-width: 0; }
  .eylem { min-width: 0; min-height: 72px; border-radius: 1.5rem; background: var(--yuzey-2); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; padding: 8px 6px; font-size: min(.8125rem, 14px); font-weight: 600; text-align: center; line-height: 1.2; overflow: hidden; }
  .deger { flex: none; max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .875rem; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--yazi-2); }
  .onay-perde { position: fixed; inset: 0; z-index: 40; background: color-mix(in srgb, var(--zemin) 70%, transparent); }
  .onay { position: fixed; z-index: 41; left: 16px; right: 16px; top: 50%; transform: translateY(-50%); max-width: 360px; margin: 0 auto; padding: 20px; border-radius: 24px; background: var(--yuzey-1); border: 1px solid var(--kenar-ince); box-shadow: var(--kat-2); display: grid; gap: 16px; text-align: center; }
  .dugmeler { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .buton { border-radius: 24px; }
  .tonlu-yuzey { background: var(--yuzey-2); color: var(--yazi); }
  .buton.tehlike { background: var(--hata); color: var(--zemin); }
</style>
