<!--
  Ben › Güvenlik (design section 12d): device verification, recovery key, key backup, where secrets are kept, and active sessions.
  Uses unified Material settings groups, confirmed destructive actions (recovery key reset, session sign-out), and inline error recovery.
  Ben › Güvenlik (tasarım bölüm 12d): cihaz doğrulama, kurtarma anahtarı, anahtar yedeği, gizli bilgilerin yeri ve etkin oturumlar.
  Ortak Material ayar gruplarını, onaylı tehlikeli eylemleri (anahtar yenileme, oturum kapatma) ve satır içi hata kurtarmayı kullanır.
-->
<script lang="ts" module>
  import type { HesapBilgisi, OturumCihazi } from "../api/tipler";

  // Per-account SWR cache so reopening Güvenlik renders known devices on frame 0 and refreshes quietly.
  // Hesap başına SWR önbelleği: Güvenlik yeniden açılınca bilinen cihazlar 0. karede çizilir ve arkada tazelenir.
  let cihazSahip = "";
  let cihazOnbellek: OturumCihazi[] | null = null;
</script>

<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { cihazCikis, cihazYenidenAdlandir, hesapBilgisi, kurtarmaSifirla, oturumlarListele, yedekAyarla } from "../api/komutlar";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz, zamanAsimli, type FormHata } from "../bilesenler/BosDurum.svelte";
  import GuvenlikSatiri from "../bilesenler/GuvenlikSatiri.svelte";
  import Gelismis from "../bilesenler/Gelismis.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { disariAc } from "../disAc";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { sifreleme } from "../durum/sifreleme.svelte";
  import { oturumKapatmaSayfasi } from "../hesapSayfasi";
  import { t } from "../i18n";
  import { panoyaYaz } from "../pano";
  import { goreliZaman } from "../zaman-bicim";

  const g = $derived(sifreleme.durum);
  let kenar = $state(false);
  let kapandi = false;

  // ---- Key backup toggle, recovery key reset · Anahtar yedeği anahtarı, kurtarma anahtarı sıfırlama ----
  let yedekMesgul = $state(false);
  async function yedekDegis(acik: boolean) {
    if (yedekMesgul) return;
    yedekMesgul = true;
    try {
      await zamanAsimli(yedekAyarla(acik));
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      yedekMesgul = false;
    }
  }

  let sifirlaOnay = $state(false);
  let sifirlaMesgul = $state(false);
  let yeniAnahtar = $state<string | null>(null);
  async function anahtarSifirla() {
    if (sifirlaMesgul) return;
    sifirlaMesgul = true;
    try {
      const sonuc = await zamanAsimli(kurtarmaSifirla());
      if (!kapandi) yeniAnahtar = sonuc;
    } catch (e) {
      if (!kapandi) bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      sifirlaMesgul = false;
    }
  }

  async function kopyala(m: string) {
    try {
      await panoyaYaz(m);
      bildirim.goster(t("bildirim.kopyalandi"), 2500, { tur: "tamam" });
    } catch {
      bildirim.goster(t("bildirim.kopyalanamadi"), 4000, { tur: "hata" });
    }
  }

  // ---- My sessions (devices) · Oturumlarım (cihazlar) ----
  const hesapId = untrack(() => oturum.ben?.kullaniciId ?? "");
  if (cihazSahip !== hesapId) {
    cihazSahip = hesapId;
    cihazOnbellek = null;
  }
  let cihazlar = $state<OturumCihazi[] | null>(cihazOnbellek);
  let cihazYukleniyor = $state(!cihazOnbellek);
  let cihazIskelet = $state(false);
  let cihazHata = $state<FormHata | null>(null);
  let iskeletTimer: ReturnType<typeof setTimeout> | undefined;

  async function cihazlariYukle() {
    cihazYukleniyor = true;
    cihazHata = null;
    if (!cihazlar) {
      clearTimeout(iskeletTimer);
      iskeletTimer = setTimeout(() => {
        if (cihazYukleniyor && !kapandi) cihazIskelet = true;
      }, 400);
    }
    try {
      const sonuc = await zamanAsimli(oturumlarListele());
      if (cihazSahip === hesapId) cihazOnbellek = sonuc;
      if (!kapandi) cihazlar = sonuc;
    } catch (e) {
      if (!kapandi && !cihazlar) cihazHata = hataCoz(e);
    } finally {
      clearTimeout(iskeletTimer);
      if (!kapandi) {
        cihazYukleniyor = false;
        cihazIskelet = false;
      }
    }
  }
  // An OAuth server (matrix.org) signs sessions out only on its own account page. Not known (offline)? Then the old way is tried and says what went wrong.
  // OAuth sunucusu (matrix.org) oturumları yalnızca kendi hesap sayfasında kapatır. Bilinmiyorsa (çevrimdışı) eski yol denenir, ters giden söylenir.
  let hesap = $state<HesapBilgisi | null>(null);
  onMount(() => {
    void cihazlariYukle();
    hesapBilgisi().then((b) => (hesap = b), () => {});
  });
  onDestroy(() => {
    kapandi = true;
    clearTimeout(iskeletTimer);
  });

  let adDegisen = $state<OturumCihazi | null>(null);
  let yeniAd = $state("");
  let adHata = $state<FormHata | null>(null);
  let cikisHedef = $state<OturumCihazi | null>(null);
  let parola = $state("");
  let parolaIste = $state(false);
  let cikisHata = $state<FormHata | null>(null);
  let islemMesgul = $state(false);

  const kapatmaSayfasi = $derived(cikisHedef && hesap?.oidc ? oturumKapatmaSayfasi(hesap, cikisHedef.cihazId) : null);
  // The page cannot tell the app that it is done: the list is asked again each time the user comes back, until the session is gone.
  // Sayfa bittiğini uygulamaya söyleyemez: oturum listeden düşene dek, kullanıcı her döndüğünde liste yeniden sorulur.
  let sayfadaKapanan: string | null = null;
  async function sayfadaKapat() {
    if (!cikisHedef || !kapatmaSayfasi) return;
    const id = cikisHedef.cihazId;
    try {
      await disariAc(kapatmaSayfasi, "sekme");
      sayfadaKapanan = id;
      cikisHedef = null;
    } catch {
      cikisHata = { metin: t("baglanti.acilamadi"), tekrarlanabilir: false };
    }
  }
  async function donunceTazele() {
    if (!sayfadaKapanan || cihazYukleniyor || document.visibilityState !== "visible") return;
    await cihazlariYukle();
    if (!cihazlar?.some((c) => c.cihazId === sayfadaKapanan)) sayfadaKapanan = null;
  }

  async function adKaydet() {
    if (!adDegisen || islemMesgul) return;
    const temiz = yeniAd.trim();
    if (!temiz) {
      adHata = { metin: t("ayarlar.hataCihazAdBos"), tekrarlanabilir: false };
      return;
    }
    if (temiz.length > 64) {
      adHata = { metin: t("ayarlar.hataAdUzun", { n: 64 }), tekrarlanabilir: false };
      return;
    }
    islemMesgul = true;
    adHata = null;
    try {
      await zamanAsimli(cihazYenidenAdlandir(adDegisen.cihazId, temiz));
      if (kapandi) return;
      adDegisen = null;
      bildirim.goster(t("ayarlar.degisiklikKaydedildi"), 2500, { tur: "tamam" });
      await cihazlariYukle();
    } catch (e) {
      if (!kapandi) adHata = hataCoz(e);
    } finally {
      islemMesgul = false;
    }
  }

  async function cikisYap() {
    if (!cikisHedef || islemMesgul) return;
    if (parolaIste && !parola) {
      cikisHata = { metin: t("ayarlar.hataSifreBos"), tekrarlanabilir: false };
      return;
    }
    islemMesgul = true;
    cikisHata = null;
    try {
      await zamanAsimli(cihazCikis(cikisHedef.cihazId, parolaIste ? parola : null));
      if (kapandi) return;
      cikisHedef = null;
      parola = "";
      parolaIste = false;
      await cihazlariYukle();
    } catch (e) {
      if (kapandi) return;
      // The server wants the password (UIA): ask for it and call again. · Sunucu şifre ister (UIA): sor ve yeniden çağır.
      if ((e as { mesaj?: string })?.mesaj === "parola_gerekli") {
        parolaIste = true;
        cikisHata = null;
      } else {
        cikisHata = hataCoz(e);
      }
    } finally {
      islemMesgul = false;
    }
  }
</script>

<svelte:window onfocus={() => void donunceTazele()} />
<svelte:document onvisibilitychange={() => void donunceTazele()} />

<div class="ay-sayfa">
  <Baslik baslik={t("guvenlik.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <!-- The lock mascot: encryption / recovery / verification live here (design 22/13) · Kilit maskotu: şifreleme / kurtarma / doğrulama burada (tasarım 22/13) -->
    <div class="maskot-yer ay-tam"><Maskot poz="kilit" boyut={104} /></div>

    <section class="ay-bolum">
      <h2>{t("guvenlik.baslikAnahtarlar")}</h2>
      <div class="ay-kart">
        {#if g}
          <GuvenlikSatiri
            baslik={t("guvenlik.cihazDogrulama")}
            alt={t("guvenlik.cihazDogrulamaAlt")}
            durum={g.cihazDogrulandi ? t("durum.dogrulandi") : g.caprazImza === "bekliyor" ? t("durum.bekliyor") : t("durum.dogrulanmadi")}
            ton={g.cihazDogrulandi ? "tamam" : g.caprazImza === "bekliyor" ? "notr" : "bekliyor"}
            eylem={!g.cihazDogrulandi && g.caprazImza !== "bekliyor" ? t("eylem.dogrula") : undefined}
            onEylem={() => sifreleme.ac("kurulum")}
          />
          <GuvenlikSatiri
            baslik={t("guvenlik.kurtarma")}
            alt={t("guvenlik.kurtarmaAlt")}
            durum={g.kurtarma === "hazir" ? t("durum.hazir") : g.kurtarma === "eksik" ? t("durum.gerekli") : g.kurtarma === "kapali" ? t("durum.kurulmadi") : t("durum.bekliyor")}
            ton={g.kurtarma === "hazir" ? "tamam" : g.kurtarma === "bilinmiyor" ? "notr" : "bekliyor"}
            eylem={g.kurtarma === "kapali" ? t("eylem.olustur") : g.kurtarma === "eksik" ? t("eylem.anahtariGir") : undefined}
            onEylem={() => (g.kurtarma === "kapali" ? sifreleme.ac("kurtarma-olustur") : sifreleme.ac("kurtarma-gir"))}
            eylemKilitli={g.kurtarma === "kapali" && g.caprazImza !== "hazir"}
          />
        {:else}
          <GuvenlikSatiri baslik={t("guvenlik.cihazDogrulama")} durum={t("durum.bekliyor")} ton="notr" />
        {/if}
      </div>
      {#if oturum.ben?.gizliDepo === "dosya"}<p class="uyari-not">{t("guvenlik.gizliDosyaNotu")}</p>{/if}
    </section>

    <section class="ay-bolum">
      <h2>{t("guvenlik.oturumlar")}</h2>
      <div class="ay-kart">
        {#if cihazHata}
          <BosDurum maskot="hata" boyut={80} baslik={t("guvenlik.oturumlarYuklenemedi")} metin={cihazHata.metin} eylem={t("eylem.tekrarDene")} onEylem={() => void cihazlariYukle()} />
        {:else if !cihazlar}
          {#if cihazIskelet}
            {#each [0, 1, 2] as i (i)}
              <div class="ay-iskelet" aria-busy="true">
                <span class="ay-iskelet-daire parilti"></span>
                <span class="ay-iskelet-metin">
                  <span class="ay-iskelet-satir parilti" style:width="{52 + i * 14}%"></span>
                  <span class="ay-iskelet-satir kisa parilti"></span>
                </span>
              </div>
            {/each}
          {:else}
            <div class="cihaz-yer" aria-busy="true" aria-label={t("guvenlik.oturumlarYukleniyor")}></div>
          {/if}
        {:else if cihazlar.length === 0}
          <BosDurum maskot="kilit" boyut={80} baslik={t("ayarlar.oturumlarBos")} metin={t("ayarlar.oturumlarBosAlt")} />
        {:else}
          {#each cihazlar as c (c.cihazId)}
            <div class="cihaz">
              <span class="ay-simge" class:etkin={c.buCihaz}><Ikon ad="cihaz" boyut={20} /></span>
              <div class="cihaz-metin">
                <strong>{c.ad ?? c.cihazId}{#if c.buCihaz} <span class="cip ton">{t("guvenlik.buCihaz")}</span>{/if}</strong>
                <small class="mono">{c.cihazId}</small>
                <small>{c.sonGorulme ? t("guvenlik.sonGorulme", { zaman: goreliZaman(c.sonGorulme) }) : t("guvenlik.sonGorulmeYok")}</small>
                <span class="cip {c.dogrulandi ? 'tamam' : 'bekliyor'}">{c.dogrulandi ? t("durum.dogrulandi") : t("durum.dogrulanmadi")}</span>
              </div>
              <div class="cihaz-eylem">
                <button type="button" class="simge-dugme" aria-label={t("guvenlik.yenidenAdlandir")} onclick={() => { adDegisen = c; yeniAd = c.ad ?? ""; adHata = null; }}><Ikon ad="kalem" boyut={20} /></button>
                {#if !c.buCihaz}
                  <button type="button" class="simge-dugme kirmizi" aria-label={t("guvenlik.cikisYap")} onclick={() => { cikisHedef = c; parola = ""; parolaIste = false; cikisHata = null; }}><Ikon ad="cikis" boyut={20} /></button>
                {/if}
              </div>
            </div>
          {/each}
        {/if}
      </div>
    </section>

    <Gelismis alt={t("gelismis.guvenlik")}>
      <section class="ay-bolum">
        <div class="ay-kart">
          {#if g}
            <!-- The switch says on or off by itself; only the download needs words. · Anahtar açık mı kapalı mı kendisi söyler; yalnızca indirme söz ister. -->
            <div class="ay-satir">
              <span class="ay-simge"><Ikon ad="bulut" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("guvenlik.yedek")}</strong><span>{g.yedek === "yukleniyor" ? t("durum.indiriliyor") : t("guvenlik.yedekAcAlt")}</span></span>
              <Anahtar acik={g.yedek !== "kapali"} degis={(v) => void yedekDegis(v)} etiket={t("guvenlik.yedek")} kilitli={yedekMesgul || g.kurtarma === "kapali"} />
            </div>
            <GuvenlikSatiri
              baslik={t("guvenlik.caprazImza")}
              durum={g.caprazImza === "hazir" ? t("durum.hazir") : g.caprazImza === "bekliyor" ? t("durum.bekliyor") : t("durum.kurulmadi")}
              ton={g.caprazImza === "hazir" ? "tamam" : g.caprazImza === "bekliyor" ? "notr" : "bekliyor"}
            />
            {#if g.kurtarma === "hazir"}
              <div class="ay-satir">
                <span class="ay-simge"><Ikon ad="anahtar" boyut={20} /></span>
                <span class="ay-yan">
                  <span class="ay-metin"><strong>{t("guvenlik.anahtarSifirla")}</strong><span>{t("guvenlik.anahtarSifirlaAlt")}</span></span>
                  <button type="button" class="buton cizgili kucuk" disabled={sifirlaMesgul} onclick={() => (sifirlaOnay = true)}>
                    {#if sifirlaMesgul}<span class="yuklenme"></span>{/if}{t("guvenlik.sifirla")}
                  </button>
                </span>
              </div>
            {/if}
          {/if}
          <GuvenlikSatiri
            baslik={t("guvenlik.gizliDepo")}
            alt={t(`guvenlik.gizli.${oturum.ben?.gizliDepo ?? "dosya"}`)}
            durum={oturum.ben?.gizliDepo === "dosya" ? t("durum.korunmuyor") : t("durum.korunuyor")}
            ton={oturum.ben?.gizliDepo === "dosya" ? "bekliyor" : "tamam"}
          />
        </div>
      </section>
    </Gelismis>
  </div>

  {#if sifirlaOnay}
    <SilOnay
      baslik={t("ayarlar.anahtarSifirlaBaslik")}
      metin={t("ayarlar.anahtarSifirlaOnay")}
      eylem={t("guvenlik.sifirla")}
      onay={() => void anahtarSifirla()}
      onkapat={() => (sifirlaOnay = false)}
    />
  {/if}

  {#if yeniAnahtar}
    <AltSayfa baslik={t("guvenlik.yeniAnahtar")} kapatilabilir={false} onkapat={() => (yeniAnahtar = null)}>
      <p class="nrm">{t("guvenlik.yeniAnahtarAlt")}</p>
      <code class="anahtar-kod">{yeniAnahtar}</code>
      <button type="button" class="buton tonlu" onclick={() => yeniAnahtar && void kopyala(yeniAnahtar)}><Ikon ad="kopya" boyut={20} />{t("kurtarmaOlustur.kopyala")}</button>
      <button type="button" class="buton birincil" onclick={() => (yeniAnahtar = null)}>{t("guvenlik.kaydettim")}</button>
    </AltSayfa>
  {/if}

  {#if adDegisen}
    <AltSayfa baslik={t("guvenlik.yenidenAdlandir")} onkapat={() => !islemMesgul && (adDegisen = null)}>
      <form class="form" onsubmit={(e) => { e.preventDefault(); void adKaydet(); }} novalidate>
        <label class="alan">
          <span class="etiket">{t("guvenlik.cihazAdi")}</span>
          <span class="alan-kutu" class:hatali={!!adHata}>
            <input type="text" bind:value={yeniAd} maxlength="64" disabled={islemMesgul} placeholder={adDegisen.cihazId} oninput={() => (adHata = null)} />
          </span>
        </label>
        {#if adHata}
          <div class="alan-hata-kutu" role="alert">
            <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{adHata.metin}</span></span>
            {#if adHata.tekrarlanabilir}
              <div class="alan-hata-eylem">
                <button type="button" class="buton metin" disabled={islemMesgul} onclick={() => void adKaydet()}>{t("eylem.yenidenDene")}</button>
              </div>
            {/if}
          </div>
        {/if}
        <div class="form-eylem">
          <button type="button" class="buton cizgili" disabled={islemMesgul} onclick={() => (adDegisen = null)}>{t("eylem.iptal")}</button>
          <button type="submit" class="buton birincil" disabled={islemMesgul}>
            {#if islemMesgul}<span class="yuklenme"></span>{/if}{t("eylem.kaydet")}
          </button>
        </div>
      </form>
    </AltSayfa>
  {/if}

  {#if cikisHedef}
    <AltSayfa baslik={t("guvenlik.cikisYap")} onkapat={() => !islemMesgul && (cikisHedef = null)}>
      <form class="form" onsubmit={(e) => { e.preventDefault(); void (kapatmaSayfasi ? sayfadaKapat() : cikisYap()); }} novalidate>
        <p class="nrm">{t(kapatmaSayfasi ? "guvenlik.cikisSayfada" : "guvenlik.cikisAlt", { ad: cikisHedef.ad ?? cikisHedef.cihazId })}</p>
        {#if parolaIste}
          <p class="uyari-not">{t("ayarlar.parolaGerekli")}</p>
          <label class="alan">
            <span class="etiket">{t("giris.sifre")}</span>
            <span class="alan-kutu" class:hatali={!!cikisHata}>
              <input type="password" bind:value={parola} disabled={islemMesgul} autocomplete="current-password" oninput={() => (cikisHata = null)} />
            </span>
          </label>
        {/if}
        {#if cikisHata}
          <div class="alan-hata-kutu" role="alert">
            <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{cikisHata.metin}</span></span>
            {#if cikisHata.tekrarlanabilir}
              <div class="alan-hata-eylem">
                <button type="button" class="buton metin" disabled={islemMesgul} onclick={() => void cikisYap()}>{t("eylem.yenidenDene")}</button>
              </div>
            {/if}
          </div>
        {/if}
        <div class="form-eylem">
          <button type="button" class="buton cizgili" disabled={islemMesgul} onclick={() => (cikisHedef = null)}>{t("eylem.iptal")}</button>
          <button type="submit" class="buton" class:tehlike={!kapatmaSayfasi} class:birincil={!!kapatmaSayfasi} disabled={islemMesgul || (parolaIste && !parola)}>
            {#if islemMesgul}<span class="yuklenme"></span>{/if}{t(kapatmaSayfasi ? "hesap.kapatDugme" : "guvenlik.cikisYap")}
          </button>
        </div>
      </form>
    </AltSayfa>
  {/if}
</div>

<style>
  .cihaz { display: flex; align-items: flex-start; gap: 1rem; padding: .875rem 1rem; }
  .cihaz-yer { min-height: 12.75rem; }
  .cihaz-metin { flex: 1; min-width: 0; display: grid; gap: 3px; justify-items: start; }
  .cihaz-metin strong { font-size: .9375rem; font-weight: 600; overflow-wrap: anywhere; }
  .cihaz-metin strong .cip { margin-left: .25rem; vertical-align: .0625rem; }
  .cihaz-metin small { font-size: .8125rem; color: var(--yazi-2); }
  .cihaz-eylem { flex: none; display: flex; }
  .mono { font-family: var(--mono-tipi); overflow-wrap: anywhere; }
  .nrm { font-size: .9375rem; line-height: 1.45; color: var(--yazi-2); }
  .anahtar-kod { display: block; padding: .875rem 1rem; border-radius: var(--kose-2); background: var(--yuzey-2); font-family: var(--mono-tipi); font-size: .9375rem; line-height: 1.6; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
  .maskot-yer { display: flex; justify-content: center; }
  .uyari-not { font-size: .8125rem; line-height: 1.45; color: var(--bekliyor); padding: 0 .375rem; }
  .form { display: grid; gap: 12px; }
</style>
