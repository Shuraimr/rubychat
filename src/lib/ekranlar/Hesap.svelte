<!--
  Ben › Hesap. What you can do depends on the server:
   - OIDC server (matrix.org + MAS): password, e-mail, sessions and deactivation exist ONLY on the provider's account page. The rows below open it
     with the right `action=` in a browser tab over the app (disAc.ts).
   - Legacy server (password + UIA): the same things are done natively (change password, e-mail addresses with confirmation, deactivate with strong confirmation).
  Plus a "Sunucu bilgisi" card (name, spec versions, sliding sync, OIDC). Rust side: src-tauri/src/matrix/profil.rs (`hesap_bilgisi` ...).
  Ben › Hesap. Yapabileceklerin sunucuya göre değişir:
   - OIDC sunucusu (matrix.org + MAS): şifre, e-posta, oturumlar ve hesap kapatma YALNIZCA sağlayıcının hesap sayfasındadır. Aşağıdaki satırlar onu
     doğru `action=` ile uygulamanın üstünde tarayıcı sekmesinde açar (disAc.ts).
   - Eski sunucu (şifre + UIA): aynı şeyler yerel yapılır (şifre değiştir, onaylı e-posta kaldırma, güçlü onayla hesap kapat).
  Ayrıca "Sunucu bilgisi" kartı (ad, spec sürümleri, sliding sync, OIDC). Rust tarafı: src-tauri/src/matrix/profil.rs (`hesap_bilgisi` ...).
-->
<script lang="ts" module>
  import type { EpostaAdresi, HesapBilgisi } from "../api/tipler";

  // Per-account SWR cache so reopening Hesap renders immediately on frame 0 and refreshes quietly.
  // Hesap başına SWR önbelleği: Hesap yeniden açılınca 0. karede çizilir ve arkada tazelenir.
  let hesapSahip = "";
  let bilgiOnbellek: HesapBilgisi | null = null;
  let epostaOnbellek: EpostaAdresi[] = [];
</script>

<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { epostaSil, epostalarListele, hesapBilgisi, hesapKapat, sifreDegistir } from "../api/komutlar";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import Ikon, { type IkonAdi } from "../bilesenler/Ikon.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { disariAc } from "../disAc";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { t, type Anahtar } from "../i18n";

  const hesapId = untrack(() => oturum.ben?.kullaniciId ?? "");
  if (hesapSahip !== hesapId) {
    hesapSahip = hesapId;
    bilgiOnbellek = null;
    epostaOnbellek = [];
  }

  let bilgi = $state<HesapBilgisi | null>(bilgiOnbellek);
  let yukleniyor = $state(!bilgiOnbellek);
  let iskeletGoster = $state(false);
  let yuklemeHata = $state<FormHata | null>(null);
  let kenar = $state(false);
  let kapandi = false;
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  async function yukle() {
    yukleniyor = !bilgi;
    iskeletGoster = false;
    yuklemeHata = null;
    clearTimeout(iskeletTimer);
    if (!bilgi) {
      iskeletTimer = setTimeout(() => {
        if (yukleniyor && !kapandi) iskeletGoster = true;
      }, 400);
    }
    try {
      const sonuc = await zamanAsimli(hesapBilgisi());
      if (hesapSahip === hesapId) bilgiOnbellek = sonuc;
      if (kapandi) return;
      bilgi = sonuc;
      if (!sonuc.oidc) {
        const adresler = await epostalarListele().catch(() => epostalar);
        if (hesapSahip === hesapId) epostaOnbellek = adresler;
        if (!kapandi) epostalar = adresler;
      }
    } catch (e) {
      if (!kapandi && !bilgi) yuklemeHata = hataCoz(e);
    } finally {
      clearTimeout(iskeletTimer);
      if (!kapandi) {
        yukleniyor = false;
        iskeletGoster = false;
      }
    }
  }
  onMount(() => void yukle());
  onDestroy(() => {
    kapandi = true;
    clearTimeout(iskeletTimer);
  });

  /** `base?action=…` (keeps an existing query string) · `base?action=…` (var olan sorgu dizesini korur) */
  function eylemAdresi(eylem: string | null): string | null {
    if (!bilgi?.hesapUrl) return null;
    if (!eylem) return bilgi.hesapUrl;
    return `${bilgi.hesapUrl}${bilgi.hesapUrl.includes("?") ? "&" : "?"}action=${encodeURIComponent(eylem)}`;
  }
  const destekli = (...adaylar: string[]) => adaylar.find((a) => bilgi?.eylemler.includes(a)) ?? adaylar[0];

  const oidcSatirlari = $derived<{ ikon: IkonAdi; ad: Anahtar; alt: Anahtar; eylem: string | null; tehlike?: boolean }[]>([
    { ikon: "anahtar", ad: "hesap.sifre", alt: "hesap.sifreAltWeb", eylem: "org.matrix.profile" },
    { ikon: "kisi", ad: "hesap.eposta", alt: "hesap.epostaAltWeb", eylem: "org.matrix.profile" },
    { ikon: "cihaz", ad: "hesap.oturumlar", alt: "hesap.oturumlarAltWeb", eylem: destekli("org.matrix.devices_list", "org.matrix.sessions_list") },
    { ikon: "cop", ad: "hesap.kapat", alt: "hesap.kapatAltWeb", eylem: "org.matrix.account_deactivate", tehlike: true },
  ]);
  function webAc(eylem: string | null) {
    const u = eylemAdresi(eylem);
    // The provider forbids framing (ERR_BLOCKED_BY_RESPONSE), so the page opens in a browser tab over the app. · Sağlayıcı çerçevelenmeyi yasaklar; sayfa uygulamanın üstünde tarayıcı sekmesinde açılır.
    if (u) disariAc(u, "sekme").catch(() => bildirim.goster(t("baglanti.acilamadi"), 4000, { tur: "hata" }));
  }

  // ---- Legacy native flows · Eski sunucu yerel akışları ----
  let sifreAcik = $state(false);
  let eski = $state("");
  let yeni = $state("");
  let yeni2 = $state("");
  let mesgul = $state(false);
  let sifreHata = $state<FormHata | null>(null);
  let epostalar = $state<EpostaAdresi[]>(epostaOnbellek);
  let silinenEposta = $state<string | null>(null);
  let epostaOnay = $state<string | null>(null);
  let kapatAcik = $state(false);
  let kapatParola = $state("");
  let kapatOnay = $state("");
  let kapatSil = $state(false);
  let kapatHata = $state<FormHata | null>(null);

  const kullanici = $derived((oturum.ben?.kullaniciId ?? "").replace(/^@/, "").split(":")[0]);

  async function sifreKaydet() {
    if (mesgul) return;
    sifreHata = null;
    if (!eski || !yeni) {
      sifreHata = { metin: t("ayarlar.hataSifreBos"), tekrarlanabilir: false };
      return;
    }
    if (yeni.length < 8) {
      sifreHata = { metin: t("hesap.sifreKisa"), tekrarlanabilir: false };
      return;
    }
    if (yeni === eski) {
      sifreHata = { metin: t("ayarlar.hataSifreAyni"), tekrarlanabilir: false };
      return;
    }
    if (yeni !== yeni2) {
      sifreHata = { metin: t("hesap.sifreFarkli"), tekrarlanabilir: false };
      return;
    }
    mesgul = true;
    try {
      await zamanAsimli(sifreDegistir(eski, yeni));
      if (kapandi) return;
      sifreAcik = false;
      eski = yeni = yeni2 = "";
      bildirim.goster(t("hesap.sifreDegisti"), 3500, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) sifreHata = hataCoz(e);
    } finally {
      mesgul = false;
    }
  }

  async function epostaKaldir(a: string) {
    if (silinenEposta) return;
    silinenEposta = a;
    try {
      await zamanAsimli(epostaSil(a));
      if (kapandi) return;
      epostalar = await epostalarListele().catch(() => epostalar.filter((x) => x.adres !== a));
      if (hesapSahip === hesapId) epostaOnbellek = epostalar;
      bildirim.goster(t("ayarlar.epostaSilindi"), 3000, { tur: "tamam" });
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      silinenEposta = null;
    }
  }

  async function hesabiKapat() {
    if (mesgul) return;
    kapatHata = null;
    if (kapatOnay.trim() !== kullanici) {
      kapatHata = { metin: t("ayarlar.hataOnayEslesmiyor", { ad: kullanici }), tekrarlanabilir: false };
      return;
    }
    if (!kapatParola) {
      kapatHata = { metin: t("ayarlar.hataSifreBos"), tekrarlanabilir: false };
      return;
    }
    mesgul = true;
    try {
      await zamanAsimli(hesapKapat(kapatParola, kapatSil));
      if (kapandi) return;
      kapatAcik = false;
      // The account is gone: the local session is no use any more. · Hesap gitti: yerel oturumun artık işi yok.
      await oturum.cikis();
    } catch (e) {
      if (!kapandi) kapatHata = hataCoz(e);
    } finally {
      mesgul = false;
    }
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("hesap.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if yuklemeHata}
      <BosDurum maskot="hata" baslik={t("hesap.yuklenemedi")} metin={yuklemeHata.metin} eylem={t("eylem.tekrarDene")} onEylem={() => void yukle()} />
    {:else if yukleniyor || !bilgi}
      {#if iskeletGoster}
        <section class="ay-bolum ay-tam" aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
          <div class="ay-kart">
            {#each [0, 1, 2] as i (i)}
              <div class="ay-iskelet">
                <span class="ay-iskelet-daire parilti"></span>
                <span class="ay-iskelet-metin">
                  <span class="ay-iskelet-satir parilti" style:width="{50 + i * 15}%"></span>
                  <span class="ay-iskelet-satir kisa parilti"></span>
                </span>
              </div>
            {/each}
          </div>
        </section>
      {/if}
    {:else}
      <section class="ay-bolum">
        <h2>{bilgi.oidc ? t("hesap.webHesap") : t("hesap.hesabin")}</h2>
        <div class="ay-kart">
          {#if bilgi.oidc}
            {#if !bilgi.hesapUrl}
              <p class="ay-not">{t("hesap.webYok")}</p>
            {:else}
              {#each oidcSatirlari as s (s.ad)}
                <button type="button" class="ay-satir dugme" class:tehlike={s.tehlike} data-dalga onclick={() => webAc(s.eylem)}>
                  <span class="ay-simge"><Ikon ad={s.ikon} boyut={20} /></span>
                  <span class="ay-metin"><strong>{t(s.ad)}</strong><span>{t(s.alt)}</span></span>
                  <Ikon ad="sagOk" boyut={20} />
                </button>
              {/each}
            {/if}
          {:else}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => { sifreHata = null; sifreAcik = true; }}>
              <span class="ay-simge"><Ikon ad="anahtar" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("hesap.sifre")}</strong><span>{t("hesap.sifreAlt")}</span></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
        </div>
        {#if bilgi.oidc}<p class="ay-not">{t("hesap.webNot")}</p>{/if}
      </section>

      {#if !bilgi.oidc}
        <section class="ay-bolum">
          <h2>{t("hesap.eposta")}</h2>
          <div class="ay-kart">
            {#each epostalar as e (e.adres)}
              <div class="ay-satir">
                <span class="ay-simge"><Ikon ad="kisi" boyut={20} /></span>
                <span class="ay-metin"><strong class="mono">{e.adres}</strong></span>
                <button
                  type="button"
                  class="simge-dugme kirmizi"
                  disabled={silinenEposta === e.adres}
                  aria-label={t("hesap.epostaKaldir")}
                  onclick={() => (epostaOnay = e.adres)}
                >
                  {#if silinenEposta === e.adres}<span class="yuklenme"></span>{:else}<Ikon ad="cop" boyut={20} />{/if}
                </button>
              </div>
            {:else}
              <p class="ay-not">{t("hesap.epostaYok")}</p>
            {/each}
          </div>
          <p class="ay-not">{t("hesap.epostaEkleNot")}</p>
        </section>
      {/if}

      <section class="ay-bolum">
        <h2>{t("hesap.sunucuBilgisi")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="bulut" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ben.sunucu")}</strong><span class="mono">{bilgi.sunucu}</span></span>
          </div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="kilit" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("hesap.girisTuru")}</strong><span>{bilgi.oidc ? t("hesap.oidc") : t("hesap.klasikGiris")}</span></span>
          </div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="yenile" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("hesap.slidingSync")}</strong><span>{bilgi.slidingSync ? t("hesap.var") : t("hesap.yok")}</span></span>
          </div>
          {#if bilgi.surumler.length > 0}
            <div class="ay-satir">
              <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("hesap.surumler")}</strong><span class="mono">{bilgi.surumler.slice(-3).join(", ")}</span></span>
            </div>
          {/if}
        </div>
      </section>

      {#if !bilgi.oidc}
        <section class="ay-bolum ay-tam">
          <h2>{t("ayarlar.bolumTehlike")}</h2>
          <div class="ay-kart">
            <button type="button" class="ay-satir dugme tehlike" data-dalga onclick={() => { kapatHata = null; kapatAcik = true; }}>
              <span class="ay-simge"><Ikon ad="cop" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("hesap.kapat")}</strong><span>{t("hesap.kapatAlt")}</span></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          </div>
        </section>
      {/if}
    {/if}
  </div>
</div>

{#if sifreAcik}
  <AltSayfa baslik={t("hesap.sifre")} onkapat={() => !mesgul && (sifreAcik = false)}>
    <form class="form" onsubmit={(e) => { e.preventDefault(); void sifreKaydet(); }} novalidate>
      <label class="alan">
        <span class="etiket">{t("hesap.eskiSifre")}</span>
        <span class="alan-kutu"><input type="password" bind:value={eski} disabled={mesgul} autocomplete="current-password" oninput={() => (sifreHata = null)} /></span>
      </label>
      <label class="alan">
        <span class="etiket">{t("hesap.yeniSifre")}</span>
        <span class="alan-kutu"><input type="password" bind:value={yeni} disabled={mesgul} autocomplete="new-password" oninput={() => (sifreHata = null)} /></span>
      </label>
      <label class="alan">
        <span class="etiket">{t("hesap.yeniSifre2")}</span>
        <span class="alan-kutu"><input type="password" bind:value={yeni2} disabled={mesgul} autocomplete="new-password" oninput={() => (sifreHata = null)} /></span>
      </label>
      {#if sifreHata}
        <div class="alan-hata-kutu" role="alert">
          <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{sifreHata.metin}</span></span>
          {#if sifreHata.tekrarlanabilir}
            <div class="alan-hata-eylem">
              <button type="button" class="buton metin" disabled={mesgul} onclick={() => void sifreKaydet()}>{t("eylem.yenidenDene")}</button>
            </div>
          {/if}
        </div>
      {/if}
      <div class="form-eylem">
        <button type="button" class="buton cizgili" disabled={mesgul} onclick={() => (sifreAcik = false)}>{t("eylem.iptal")}</button>
        <button type="submit" class="buton birincil" disabled={mesgul}>
          {#if mesgul}<span class="yuklenme"></span>{/if}{t("eylem.kaydet")}
        </button>
      </div>
    </form>
  </AltSayfa>
{/if}

{#if kapatAcik}
  <AltSayfa baslik={t("hesap.kapat")} onkapat={() => !mesgul && (kapatAcik = false)}>
    <form class="form" onsubmit={(e) => { e.preventDefault(); void hesabiKapat(); }} novalidate>
      <p class="uyari-metin">{t("hesap.kapatUyari")}</p>
      <label class="onay-satir"><input type="checkbox" bind:checked={kapatSil} disabled={mesgul} /><span>{t("hesap.veriyiSil")}</span></label>
      <label class="alan">
        <span class="etiket">{t("hesap.kapatOnayYer", { ad: kullanici })}</span>
        <span class="alan-kutu"><input type="text" bind:value={kapatOnay} disabled={mesgul} autocomplete="off" autocapitalize="off" oninput={() => (kapatHata = null)} /></span>
      </label>
      <label class="alan">
        <span class="etiket">{t("giris.sifre")}</span>
        <span class="alan-kutu"><input type="password" bind:value={kapatParola} disabled={mesgul} autocomplete="current-password" oninput={() => (kapatHata = null)} /></span>
      </label>
      {#if kapatHata}
        <div class="alan-hata-kutu" role="alert">
          <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{kapatHata.metin}</span></span>
          {#if kapatHata.tekrarlanabilir}
            <div class="alan-hata-eylem">
              <button type="button" class="buton metin" disabled={mesgul} onclick={() => void hesabiKapat()}>{t("eylem.yenidenDene")}</button>
            </div>
          {/if}
        </div>
      {/if}
      <div class="form-eylem">
        <button type="button" class="buton cizgili" disabled={mesgul} onclick={() => (kapatAcik = false)}>{t("eylem.iptal")}</button>
        <button type="submit" class="buton tehlike" disabled={mesgul || kapatOnay.trim() !== kullanici || !kapatParola}>
          {#if mesgul}<span class="yuklenme"></span>{/if}{t("hesap.kapatDugme")}
        </button>
      </div>
    </form>
  </AltSayfa>
{/if}

{#if epostaOnay}
  {@const adres = epostaOnay}
  <SilOnay
    baslik={t("ayarlar.epostaSilBaslik")}
    metin={t("ayarlar.epostaSilOnay", { adres })}
    eylem={t("hesap.epostaKaldir")}
    onay={() => void epostaKaldir(adres)}
    onkapat={() => (epostaOnay = null)}
  />
{/if}

<style>
  .mono { font-family: var(--mono-tipi); overflow-wrap: anywhere; }
  .kirmizi { color: var(--hata); }
  .form { display: grid; gap: 12px; }
  .form-eylem { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr)); gap: 8px; margin-top: 4px; }
  .uyari-metin { color: var(--hata); font-size: .9375rem; line-height: 1.5; }
  .onay-satir { display: flex; align-items: center; gap: .75rem; min-height: 2.75rem; font-size: .9375rem; }
  .onay-satir input { width: 1.5rem; height: 1.5rem; flex: none; accent-color: var(--vurgu); }
</style>
