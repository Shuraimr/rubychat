<!--
  Ben › Profil: change my display name, change / remove my avatar (pick a photo → square crop → upload → set as avatar, confirmed removal),
  see my mxid and device id. Preserves form data on error with inline retry. Server calls live in src-tauri/src/matrix/profil.rs.
  Ben › Profil: görünen adımı değiştir, avatarımı değiştir / kaldır (fotoğraf seç → kare kırp → yükle → avatar yap, onaylı kaldırma),
  mxid'imi ve cihaz kimliğimi gör. Hatada form verisini korur ve satır içi yeniden dene sunar. Sunucu çağrıları src-tauri/src/matrix/profil.rs içinde.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { profilAdAyarla, profilAvatarAyarla, profilAvatarKaldir } from "../api/komutlar";
  import Avatar from "../bilesenler/Avatar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import KareKirp from "../bilesenler/KareKirp.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t } from "../i18n";
  import { dosyaYukle } from "../medya/isleme";
  import { panoyaYaz } from "../pano";

  const MAKS_AD = 64;

  let kenar = $state(false);
  let ad = $state(oturum.profil?.ad ?? "");
  let adDokunuldu = false;
  let adMesgul = $state(false);
  let adHata = $state<FormHata | null>(null);

  let avatarMesgul = $state(false);
  let avatarHata = $state<FormHata | null>(null);
  let kirpDosya = $state<Blob | null>(null);
  let sonKirp = $state<{ blob: Blob; mime: string } | null>(null);
  let kaldirOnay = $state(false);
  let kapandi = false;

  onDestroy(() => {
    kapandi = true;
  });

  // Sync display name if profile arrives asynchronously while untouched · Profil eşzamansız gelirse dokunulmamış alanı güncelle
  $effect(() => {
    const gelen = oturum.profil?.ad;
    if (!adDokunuldu && typeof gelen === "string") {
      ad = gelen;
    }
  });

  const kimlik = $derived(oturum.ben?.kullaniciId ?? "");
  const harf = $derived((ad.trim() || kimlik).replace(/^@/, "").charAt(0).toUpperCase() || "#");
  const degisti = $derived(ad.trim() !== (oturum.profil?.ad ?? "").trim());

  async function adKaydet() {
    if (adMesgul || !degisti) return;
    const temiz = ad.trim();
    if (temiz.length > MAKS_AD) {
      adHata = { metin: t("ayarlar.hataAdUzun", { n: MAKS_AD }), tekrarlanabilir: false };
      return;
    }
    adMesgul = true;
    adHata = null;
    try {
      await zamanAsimli(profilAdAyarla(temiz || null));
      if (kapandi) return;
      oturum.profilYaz({ ad: temiz || null });
      ad = temiz;
      bildirim.goster(t("profil.adKaydedildi"), 3000, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) adHata = hataCoz(e);
    } finally {
      adMesgul = false;
    }
  }

  function avatarSec(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = "";
    if (f) {
      avatarHata = null;
      kirpDosya = f;
    }
  }

  async function avatarYukle(blob: Blob, _g: number, _y: number, mime: string) {
    kirpDosya = null;
    if (avatarMesgul) return;
    sonKirp = { blob, mime };
    avatarMesgul = true;
    avatarHata = null;
    try {
      const id = await zamanAsimli(dosyaYukle(blob, mime.includes("webp") ? "webp" : "jpg"));
      const mxc = await zamanAsimli(profilAvatarAyarla(id, mime));
      if (kapandi) return;
      sonKirp = null;
      oturum.profilYaz({ avatarMxc: mxc });
      bildirim.goster(t("profil.avatarKaydedildi"), 3000, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) avatarHata = hataCoz(e);
    } finally {
      avatarMesgul = false;
    }
  }

  async function avatarKaldir() {
    if (avatarMesgul) return;
    avatarMesgul = true;
    avatarHata = null;
    try {
      await zamanAsimli(profilAvatarKaldir());
      if (kapandi) return;
      oturum.profilYaz({ avatarMxc: null });
      bildirim.goster(t("ayarlar.avatarKaldirildi"), 3000, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) avatarHata = hataCoz(e);
    } finally {
      avatarMesgul = false;
    }
  }

  async function kopyala(m: string) {
    try {
      await panoyaYaz(m);
      bildirim.goster(t("kart.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("profil.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <!-- What others see · Başkalarının gördüğü -->
    <div class="onizleme ay-tam">
      <Avatar {harf} boyut={104} mxc={oturum.profil?.avatarMxc ?? null} />
      <strong>{oturum.profil?.ad ?? kimlik}</strong>
      {#if oturum.profil?.ad}<span class="mono alt-kimlik">{kimlik}</span>{/if}
    </div>

    <section class="ay-bolum">
      <h2>{t("profil.avatar")}</h2>
      <div class="ay-kart govde">
        <div class="eylem-satir">
          <label class="buton tonlu dosya" class:kilitli={avatarMesgul}>
            {#if avatarMesgul}<span class="yuklenme"></span>{:else}<Ikon ad="galeri" boyut={20} />{/if}
            {t("profil.avatarSec")}
            <input type="file" accept="image/*" disabled={avatarMesgul} onchange={avatarSec} />
          </label>
          {#if oturum.profil?.avatarMxc}
            <button type="button" class="buton cizgili kirmizi" onclick={() => (kaldirOnay = true)} disabled={avatarMesgul}>
              {t("profil.avatarKaldir")}
            </button>
          {/if}
        </div>
        {#if avatarHata}
          <div class="alan-hata-kutu" role="alert">
            <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{avatarHata.metin}</span></span>
            {#if avatarHata.tekrarlanabilir && sonKirp}
              <div class="alan-hata-eylem">
                <button type="button" class="buton metin" disabled={avatarMesgul} onclick={() => sonKirp && void avatarYukle(sonKirp.blob, 512, 512, sonKirp.mime)}>
                  {t("eylem.yenidenDene")}
                </button>
              </div>
            {/if}
          </div>
        {/if}
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("profil.gorunenAd")}</h2>
      <form class="ay-kart govde" onsubmit={(e) => { e.preventDefault(); void adKaydet(); }} novalidate>
        <label class="alan">
          <span class="alan-ust">
            <span class="etiket">{t("profil.gorunenAd")}</span>
            {#if ad.trim().length > 48}
              <span class="alan-sayac" class:sinir={ad.trim().length > MAKS_AD}>{ad.trim().length}/{MAKS_AD}</span>
            {/if}
          </span>
          <span class="alan-kutu" class:hatali={!!adHata}>
            <input
              type="text"
              bind:value={ad}
              disabled={adMesgul}
              placeholder={kimlik}
              oninput={() => { adDokunuldu = true; adHata = null; }}
            />
          </span>
        </label>
        {#if adHata}
          <div class="alan-hata-kutu" role="alert">
            <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{adHata.metin}</span></span>
            {#if adHata.tekrarlanabilir}
              <div class="alan-hata-eylem">
                <button type="button" class="buton metin" disabled={adMesgul} onclick={() => void adKaydet()}>{t("eylem.yenidenDene")}</button>
              </div>
            {/if}
          </div>
        {/if}
        <button type="submit" class="buton birincil" disabled={!degisti || adMesgul}>
          {#if adMesgul}<span class="yuklenme"></span>{/if}{t("eylem.kaydet")}
        </button>
      </form>
    </section>

    <section class="ay-bolum ay-tam">
      <h2>{t("profil.hesap")}</h2>
      <div class="ay-kart">
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => void kopyala(kimlik)}>
          <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="kisi" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ben.kullaniciId")}</strong><span class="mono">{kimlik}</span></span>
          <Ikon ad="kopya" boyut={18} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => void kopyala(oturum.ben?.cihazId ?? "")}>
          <span class="ay-simge" style:--r="var(--tas-zumrut)"><Ikon ad="cihaz" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ben.cihazId")}</strong><span class="mono">{oturum.ben?.cihazId}</span></span>
          <Ikon ad="kopya" boyut={18} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => gezinme.benAltAc("guvenlik")}>
          <span class="ay-simge" style:--r="var(--tas-ametist)"><Ikon ad="kalkan" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("profil.cihazlarim")}</strong><span>{t("profil.cihazlarimAlt")}</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
      </div>
    </section>
  </div>
</div>

{#if kirpDosya}<KareKirp dosya={kirpDosya} cikti={512} onbitti={avatarYukle} onkapat={() => (kirpDosya = null)} />{/if}

{#if kaldirOnay}
  <SilOnay
    baslik={t("ayarlar.avatarKaldirBaslik")}
    metin={t("ayarlar.avatarKaldirOnay")}
    eylem={t("profil.avatarKaldir")}
    onay={() => void avatarKaldir()}
    onkapat={() => (kaldirOnay = false)}
  />
{/if}

<style>
  .onizleme { display: grid; justify-items: center; gap: .5rem; padding: .5rem 0; text-align: center; }
  .onizleme strong { font-family: var(--baslik-tipi); font-size: 1.375rem; line-height: 1.25; overflow-wrap: anywhere; }
  .alt-kimlik { font-size: .8125rem; color: var(--yazi-2); }
  .eylem-satir { display: flex; flex-wrap: wrap; gap: .5rem; }
  .eylem-satir .buton { width: auto; flex: 1 1 9rem; }
  .dosya { cursor: pointer; position: relative; }
  .dosya.kilitli { opacity: .5; pointer-events: none; }
  .dosya input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
  .mono { font-family: var(--mono-tipi); overflow-wrap: anywhere; }
</style>
