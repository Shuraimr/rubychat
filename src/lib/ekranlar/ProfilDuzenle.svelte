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
    <!-- One card is both what others see and where it is changed: the picture and the name are edited in place
         Tek kart hem başkalarının gördüğü hem de değiştirildiği yer: resim ve ad yerinde düzenlenir -->
    <section class="kimlik-kart ay-tam" aria-label={t("profil.baslik")}>
      <svg class="dalga" viewBox="0 0 400 160" preserveAspectRatio="none" aria-hidden="true"><path d="M0 62c52-34 104-34 160-6s104 30 152 4 66-22 88-16v116H0z" /><path d="M0 104c66-26 118-14 172 2s116 10 160-10 50-12 68-8v72H0z" /></svg>
      <label class="resim" class:kilitli={avatarMesgul} title={t("profil.avatarSec")}>
        <Avatar {harf} boyut={96} mxc={oturum.profil?.avatarMxc ?? null} />
        <span class="degistir">{#if avatarMesgul}<span class="yuklenme"></span>{:else}<Ikon ad="galeri" boyut={18} />{/if}</span>
        <input type="file" accept="image/*" aria-label={t("profil.avatarSec")} disabled={avatarMesgul} onchange={avatarSec} />
      </label>
      <form class="ad-form" onsubmit={(e) => { e.preventDefault(); void adKaydet(); }} novalidate>
        <label class="ad-etiket" for="profil-ad">{t("profil.gorunenAd")}</label>
        <span class="alan-kutu" class:hatali={!!adHata}>
          <input
            id="profil-ad"
            type="text"
            bind:value={ad}
            disabled={adMesgul}
            placeholder={kimlik}
            oninput={() => { adDokunuldu = true; adHata = null; }}
          />
          {#if ad.trim().length > 48}
            <span class="alan-sayac" class:sinir={ad.trim().length > MAKS_AD}>{ad.trim().length}/{MAKS_AD}</span>
          {/if}
        </span>
        {#if degisti || adMesgul}
          <div class="ad-eylem">
            <button type="submit" class="buton birincil" disabled={adMesgul}>{#if adMesgul}<span class="yuklenme"></span>{/if}{t("eylem.kaydet")}</button>
            <button type="button" class="buton metin" disabled={adMesgul} onclick={() => { ad = oturum.profil?.ad ?? ""; adHata = null; }}>{t("eylem.iptal")}</button>
          </div>
        {/if}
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
        <div class="alt-satir">
          <button type="button" class="kimlik-no kucuk-hedef" aria-label={t("kart.kimlikKopyala")} title={t("kart.kimlikKopyala")} onclick={() => void kopyala(kimlik)}>{kimlik}<Ikon ad="kopya" boyut={14} /></button>
          {#if oturum.profil?.avatarMxc}<button type="button" class="kaldir kucuk-hedef" onclick={() => (kaldirOnay = true)} disabled={avatarMesgul}>{t("profil.avatarKaldir")}</button>{/if}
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
      </form>
    </section>

    <section class="ay-bolum ay-tam">
      <h2>{t("profil.hesap")}</h2>
      <div class="ay-kart">
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => void kopyala(`https://matrix.to/#/${encodeURIComponent(kimlik)}`)}>
          <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("profil.baglanti")}</strong><span>{t("profil.baglantiAlt")}</span></span>
          <Ikon ad="kopya" boyut={18} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => void kopyala(oturum.ben?.cihazId ?? "")}>
          <span class="ay-simge"><Ikon ad="cihaz" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ben.cihazId")}</strong><span class="mono">{oturum.ben?.cihazId}</span></span>
          <Ikon ad="kopya" boyut={18} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => gezinme.benAltAc("guvenlik")}>
          <span class="ay-simge"><Ikon ad="kalkan" boyut={20} /></span>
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
  .kimlik-kart { position: relative; isolation: isolate; overflow: hidden; display: flex; flex-wrap: wrap; align-items: flex-start; gap: 1.25rem; padding: 1.25rem; border-radius: var(--kose-3); background: color-mix(in srgb, var(--ton) 34%, var(--yuzey-2)); }
  .dalga { position: absolute; z-index: -1; inset: 0; width: 100%; height: 100%; }
  .dalga path { fill: color-mix(in srgb, var(--ton) 30%, transparent); }
  .resim { position: relative; flex: none; display: inline-flex; cursor: pointer; }
  .resim.kilitli { pointer-events: none; }
  .resim input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .degistir { position: absolute; right: -.625rem; bottom: -.625rem; width: 2rem; height: 2rem; border-radius: var(--kose-2); display: grid; place-items: center; background: var(--vurgu); color: var(--vurgu-ustu); --odak-renk: currentColor; --odak-ic: -4px; border: 3px solid color-mix(in srgb, var(--ton) 55%, var(--yuzey-2)); box-sizing: content-box; }
  .resim:has(input:focus-visible) { outline: none; }
  .resim:has(input:focus-visible) .degistir { outline: 2px solid currentColor; outline-offset: -6px; }
  .ad-form { flex: 1 1 14rem; min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: .5rem; }
  .ad-etiket { font-size: .8125rem; font-weight: 600; color: var(--yazi-2); }
  .ad-eylem { display: flex; flex-wrap: wrap; gap: .5rem; }
  .ad-eylem > .buton { width: auto; min-height: 44px; padding-inline: 1.25rem; }
  .alt-satir { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .375rem 1rem; }
  .kimlik-no { display: inline-flex; align-items: center; gap: .375rem; max-width: 100%; border-radius: var(--kose-0); font-family: var(--mono-tipi); font-size: .8125rem; line-height: 1.4; color: var(--yazi-2); text-align: start; overflow-wrap: anywhere; }
  .kaldir { border-radius: var(--kose-0); font-size: .8125rem; font-weight: 600; color: var(--hata); }
  @media (hover: hover) { .kimlik-no:hover { color: var(--yazi); } .kaldir:hover { text-decoration: underline; } }
  .mono { font-family: var(--mono-tipi); overflow-wrap: anywhere; }
</style>
