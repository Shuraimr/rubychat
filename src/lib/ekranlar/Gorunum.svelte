<!--
  Görünüm (appearance) page: live preview, theme, AMOLED black, accent (rubyyard gems + a custom colour), font, text size, density,
  chat zoom (desktop), language, time format, haptics, and reduced motion.
  Every choice is saved on the device and applied at once (ayarlar.svelte.ts writes attributes on <html>; styles/tokens.css reacts).
  Görünüm sayfası: canlı önizleme, tema, AMOLED siyah, vurgu (rubyyard taşları + özel renk), yazı tipi, yazı boyutu, yoğunluk,
  sohbet boyutu (masaüstü), dil, saat biçimi, titreşim ve azaltılmış hareket.
  Her seçim cihazda saklanır ve hemen uygulanır (ayarlar.svelte.ts <html> üzerine öznitelik yazar; styles/tokens.css bunlara tepki verir).
-->
<script lang="ts">
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OzellestirSayfasi from "../bilesenler/OzellestirSayfasi.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import { masaustuLinux } from "../pano";
  import { tercihler, type Kompakt } from "../durum/tercihler.svelte";
  import {
    ayarlar,
    SOHBET_OLCEK_ADIM,
    SOHBET_OLCEK_MAKS,
    SOHBET_OLCEK_MIN,
    type AzAnimasyon,
    type Saydamlik,
    type Tema,
    type VurguAdi,
    type YaziBoyutu,
    type YaziTipi,
    type Yogunluk,
  } from "../durum/ayarlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { dil, dilSecimi, dilYaz, t } from "../i18n";

  let kenar = $state(false);
  let sohbetGorunumuAcik = $state(false);
  const saatler = $derived<{ id: "24" | "12"; ad: string }[]>([
    { id: "24", ad: t("ayar.saat24") },
    { id: "12", ad: t("ayar.saat12") },
  ]);

  // Transparency is chosen here and applied only on "confirm and restart". · Saydamlık burada seçilir, yalnızca "onayla ve yeniden başlat" ile uygulanır.
  let bekleyenSaydam = $state(String(ayarlar.saydamlik));
  let baslatiliyor = $state(false);
  let saydamHata = $state<string | null>(null);
  async function saydamOnayla() {
    if (baslatiliyor) return;
    baslatiliyor = true;
    saydamHata = null;
    try {
      await ayarlar.saydamlikUygula(Number(bekleyenSaydam) as Saydamlik);
    } catch {
      saydamHata = t("ayarlar.saydamHata");
    } finally {
      // Still here = no restart (browser preview, or the new copy could not be started). · Hâlâ buradaysak yeniden başlamadı (tarayıcı önizlemesi ya da yeni kopya başlatılamadı).
      baslatiliyor = false;
    }
  }
  // Base opacity over the wallpaper; "0" = off. · Duvar kâğıdı üstündeki taban opaklığı; "0" = kapalı.
  const saydamliklar = $derived([
    { id: "0", ad: t("gorunum.saydamKapali") },
    { id: "95", ad: dil === "en" ? "95%" : "%95" },
    { id: "90", ad: dil === "en" ? "90%" : "%90" },
    { id: "85", ad: dil === "en" ? "85%" : "%85" },
  ]);
  const temalar = $derived<{ id: Tema; ad: string }[]>([
    { id: "sistem", ad: t("gorunum.sistem") },
    { id: "koyu", ad: t("gorunum.koyu") },
    { id: "acik", ad: t("gorunum.acik") },
  ]);
  const taslar = $derived<{ id: Exclude<VurguAdi, "ozel">; ad: string }[]>([
    { id: "safir", ad: t("ayarlar.tasSafir") },
    { id: "zumrut", ad: t("ayarlar.tasZumrut") },
    { id: "kehribar", ad: t("ayarlar.tasKehribar") },
    { id: "ametist", ad: t("ayarlar.tasAmetist") },
    { id: "yakut", ad: t("ayarlar.tasYakut") },
  ]);
  const fontlar = $derived<{ id: YaziTipi; ad: string; not: string }[]>([
    { id: "inter", ad: "Inter", not: t("gorunum.fontVarsayilan") },
    { id: "sistem", ad: t("gorunum.fontSistem"), not: t("gorunum.fontSistemNot") },
    { id: "atkinson", ad: "Atkinson Hyperlegible", not: t("gorunum.fontOkunakli") },
    { id: "maple", ad: "Maple Mono", not: t("gorunum.fontMono") },
  ]);
  const diller = $derived<{ id: "sistem" | "tr" | "en"; ad: string }[]>([
    { id: "sistem", ad: t("gorunum.sistem") },
    { id: "tr", ad: "Türkçe" },
    { id: "en", ad: "English" },
  ]);
  const boyutlar = $derived<{ id: YaziBoyutu; ad: string }[]>([
    { id: "kucuk", ad: t("gorunum.kucuk") },
    { id: "normal", ad: t("gorunum.normal") },
    { id: "buyuk", ad: t("gorunum.buyuk") },
  ]);
  const yogunluklar = $derived<{ id: Yogunluk; ad: string }[]>([
    { id: "rahat", ad: t("gorunum.yogunlukRahat") },
    { id: "varsayilan", ad: t("gorunum.yogunlukVarsayilan") },
    { id: "kompakt", ad: t("gorunum.yogunlukKompakt") },
  ]);
  const hareketler = $derived<{ id: AzAnimasyon; ad: string }[]>([
    { id: "sistem", ad: t("gorunum.sistem") },
    { id: "acik", ad: t("gorunum.acikHareket") },
  ]);

  // Only where there is a mouse: a phone has neither windows nor these keys. · Yalnızca fare olan yerde: telefonda pencere de bu tuşlar da yok.
  const masaustu = window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
  const sohbetYuzde = $derived(Math.round(ayarlar.sohbetOlcek * 100));
  const kompaktlar = $derived<{ id: Kompakt; ad: string }[]>([
    { id: "otomatik", ad: t("klavye.otomatik") },
    { id: "acik", ad: t("klavye.acik") },
    { id: "kapali", ad: t("klavye.kapali") },
  ]);

  function ozelRenkSec(e: Event) {
    ayarlar.gorunumYaz("ozelRenk", (e.currentTarget as HTMLInputElement).value);
    ayarlar.gorunumYaz("vurgu", "ozel");
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("gorunum.baslik")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <!-- Live preview: an incoming and an outgoing bubble in the chosen theme, accent, font and size -->
    <!-- Canlı önizleme: seçilen tema, vurgu, yazı tipi ve boyutta bir gelen ve bir giden balon -->
    <div class="onizleme ay-tam" aria-label={t("gorunum.onizleme")}>
      <div class="gelen">{t("gorunum.onizlemeGelen")}</div>
      <div class="giden">{t("gorunum.onizlemeGiden")}</div>
    </div>

    <section class="ay-bolum">
      <h2>{t("gorunum.tema")}</h2>
      <div class="ay-kart">
        <div class="ay-secici"><Secici secenekler={temalar} deger={ayarlar.tema} sec={(id) => ayarlar.gorunumYaz("tema", id)} etiket={t("gorunum.tema")} /></div>
        <div class="ay-satir">
          <span class="ay-simge" style:--r="var(--tas-ametist)"><Ikon ad="gunes" boyut={20} /></span>
          <div class="ay-metin"><strong>{t("gorunum.amoled")}</strong><span>{t("gorunum.amoledAlt")}</span></div>
          <Anahtar acik={ayarlar.amoled} degis={(v) => ayarlar.gorunumYaz("amoled", v)} etiket={t("gorunum.amoled")} />
        </div>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.vurgu")}</h2>
      <div class="ay-kart govde">
        <div class="taslar" role="radiogroup" aria-label={t("gorunum.vurgu")}>
          {#each taslar as tas (tas.id)}
            <button type="button" class="tas" role="radio" aria-checked={ayarlar.vurgu === tas.id} aria-label={tas.ad} style:background="var(--tas-{tas.id})" onclick={() => ayarlar.gorunumYaz("vurgu", tas.id)}>
              {#if ayarlar.vurgu === tas.id}<span class="isaret"><Ikon ad="onay" boyut={22} /></span>{/if}
            </button>
          {/each}
          <!-- Custom colour: a native colour picker; --vurgu is the chosen colour, the tones are derived from it -->
          <!-- Özel renk: yerel renk seçici; --vurgu seçilen renktir, tonlar ondan türetilir -->
          <label class="tas ozel" class:secili={ayarlar.vurgu === "ozel"} style:background={ayarlar.ozelRenk}>
            <input type="color" value={ayarlar.ozelRenk} oninput={ozelRenkSec} aria-label={t("gorunum.ozelRenk")} />
            {#if ayarlar.vurgu === "ozel"}<span class="isaret"><Ikon ad="onay" boyut={22} /></span>{:else}<span class="isaret"><Ikon ad="palet" boyut={22} /></span>{/if}
          </label>
        </div>
      </div>
      <p class="ay-not">{taslar.find((x) => x.id === ayarlar.vurgu)?.ad ?? t("gorunum.ozelRenk")}</p>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.yaziTipi")}</h2>
      <div class="ay-kart" role="radiogroup" aria-label={t("gorunum.yaziTipi")}>
        {#each fontlar as f (f.id)}
          <button type="button" class="ay-satir dugme" role="radio" aria-checked={ayarlar.yaziTipi === f.id} onclick={() => ayarlar.gorunumYaz("yaziTipi", f.id)}>
            <span class="ay-metin" data-f={f.id}><strong>{f.ad}</strong><span>{f.not}</span></span>
            {#if ayarlar.yaziTipi === f.id}<span class="secili-ikon"><Ikon ad="onay" boyut={20} /></span>{/if}
          </button>
        {/each}
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.yaziBoyutu")}</h2>
      <div class="ay-kart">
        <div class="ay-secici"><Secici secenekler={boyutlar} deger={ayarlar.yaziBoyutu} sec={(id) => ayarlar.gorunumYaz("yaziBoyutu", id)} etiket={t("gorunum.yaziBoyutu")} /></div>
      </div>
      <div class="ay-kart">
        <div class="ay-secici"><Secici secenekler={yogunluklar} deger={ayarlar.yogunluk} sec={(id) => ayarlar.gorunumYaz("yogunluk", id)} etiket={t("gorunum.yogunluk")} /></div>
      </div>
      <p class="ay-not">{t("gorunum.yogunlukAlt")}</p>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumSohbet")}</h2>
      <div class="ay-kart">
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => (sohbetGorunumuAcik = true)}>
          <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="galeri" boyut={20} /></span>
          <div class="ay-metin"><strong>{t("ayar.sohbetGorunumu")}</strong><span>{t("ayar.sohbetGorunumuAlt")}</span></div>
          <Ikon ad="sagOk" boyut={20} />
        </button>
      </div>
    </section>

    {#if masaustuLinux}
      <section class="ay-bolum">
        <h2>{t("gorunum.deneysel")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="pencere" boyut={20} /></span>
            <div class="ay-metin"><strong>{t("gorunum.saydam")}</strong><span>{t("gorunum.saydamAlt")}</span></div>
          </div>
          <div class="ay-secici"><Secici secenekler={saydamliklar} deger={bekleyenSaydam} sec={(id) => { bekleyenSaydam = id; saydamHata = null; }} etiket={t("gorunum.saydam")} /></div>
          {#if bekleyenSaydam !== String(ayarlar.saydamlik)}
            <!-- The window can only change its transparency when it is created, so the choice waits for an explicit restart. -->
            <!-- Pencere saydamlığını ancak oluşturulurken değiştirebilir; bu yüzden seçim açık bir yeniden başlatmayı bekler. -->
            <div class="onay" role="status">
              <p>{t("gorunum.saydamOnayAlt")}</p>
              {#if saydamHata}
                <p class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{saydamHata}</span></p>
              {/if}
              <div class="onay-eylem">
                <button type="button" class="buton metin" disabled={baslatiliyor} onclick={() => { bekleyenSaydam = String(ayarlar.saydamlik); saydamHata = null; }}>{t("gorunum.saydamVazgec")}</button>
                <button type="button" class="buton birincil" disabled={baslatiliyor} onclick={() => void saydamOnayla()}>
                  {#if baslatiliyor}<span class="yuklenme"></span>{/if}
                  {baslatiliyor ? t("gorunum.saydamBaslatiliyor") : t("gorunum.saydamOnay")}
                </button>
              </div>
            </div>
          {/if}
        </div>
      </section>
    {/if}

    {#if masaustu}
      <section class="ay-bolum ay-tam">
        <h2>{t("gorunum.sohbetBoyutu")}</h2>
        <div class="ay-kart">
          <div class="ay-satir olcek-ust">
            <span class="ay-simge" style:--r="var(--tas-safir)"><Ikon ad="yazi" boyut={20} /></span>
            <div class="ay-metin"><strong>{t("gorunum.sohbetBoyutu")}</strong><span>{t("gorunum.sohbetBoyutuAlt")}</span></div>
            <span class="olcek-deger mono">{dil === "en" ? `${sohbetYuzde}%` : `%${sohbetYuzde}`}</span>
          </div>
          <div class="olcek-denetim">
            <button
              type="button"
              class="olcek-adim"
              aria-label={t("gorunum.sohbetBoyutuKucult")}
              disabled={ayarlar.sohbetOlcek <= SOHBET_OLCEK_MIN}
              onclick={() => ayarlar.sohbetOlcekAdim(-1, SOHBET_OLCEK_ADIM)}
            >−</button>
            <input
              type="range"
              min={Math.round(SOHBET_OLCEK_MIN * 100)}
              max={Math.round(SOHBET_OLCEK_MAKS * 100)}
              step={Math.round(SOHBET_OLCEK_ADIM * 100)}
              value={sohbetYuzde}
              aria-label={t("gorunum.sohbetBoyutu")}
              oninput={(e) => ayarlar.sohbetOlcekYaz(Number(e.currentTarget.value) / 100)}
            />
            <button
              type="button"
              class="olcek-adim"
              aria-label={t("gorunum.sohbetBoyutuBuyut")}
              disabled={ayarlar.sohbetOlcek >= SOHBET_OLCEK_MAKS}
              onclick={() => ayarlar.sohbetOlcekAdim(1, SOHBET_OLCEK_ADIM)}
            >+</button>
          </div>
          <!-- Live preview scaled only by --sohbet-olcek (em-based, no zoom/transform) so the rest of the settings stays unchanged -->
          <!-- Yalnızca --sohbet-olcek ile ölçeklenen canlı önizleme (em tabanlı, zoom/transform yok); ayarların geri kalanı değişmez -->
          <div class="olcek-onizleme" aria-label={t("gorunum.onizleme")}>
            <div class="sohbet-ornek">
              <div class="gelen">{t("gorunum.onizlemeGelen")}</div>
              <div class="giden">{t("gorunum.onizlemeGiden")}</div>
              <div class="ornek-yazma" aria-hidden="true"><span>{t("oda.yazi")}</span></div>
            </div>
            <button type="button" class="buton metin sifirla" disabled={ayarlar.sohbetOlcek === 1} onclick={() => ayarlar.sohbetOlcekSifirla()}>{t("gorunum.varsayilan")}</button>
          </div>
        </div>
        <p class="ay-not">{t("gorunum.sohbetBoyutuNot")}</p>
      </section>

      <section class="ay-bolum">
        <h2>{t("klavye.masaustu")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge" style:--r="var(--tas-zumrut)"><Ikon ad="yanPanel" boyut={20} /></span>
            <div class="ay-metin"><strong>{t("klavye.kompakt")}</strong><span>{t("klavye.kompaktAlt")}</span></div>
          </div>
          <div class="ay-secici"><Secici secenekler={kompaktlar} deger={tercihler.d.kompakt} sec={(id) => tercihler.yaz("kompakt", id)} etiket={t("klavye.kompakt")} /></div>
        </div>
      </section>
    {/if}

    <section class="ay-bolum">
      <h2>{t("gorunum.dil")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={diller} deger={dilSecimi()} sec={dilYaz} etiket={t("gorunum.dil")} /></div></div>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayar.saatBicimi")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={saatler} deger={tercihler.d.saat24 ? "24" : "12"} sec={(id) => tercihler.yaz("saat24", id === "24")} etiket={t("ayar.saatBicimi")} /></div></div>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumGeriBildirim")}</h2>
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge" style:--r="var(--tas-kehribar)"><Ikon ad="telefonCihaz" boyut={20} /></span>
          <div class="ay-metin"><strong>{t("ayar.titresim")}</strong><span>{t("ayar.titresimAlt")}</span></div>
          <Anahtar acik={tercihler.d.titresim} degis={(v) => tercihler.yaz("titresim", v)} etiket={t("ayar.titresim")} />
        </div>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.animasyon")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={hareketler} deger={ayarlar.azAnimasyon} sec={(id) => ayarlar.gorunumYaz("azAnimasyon", id)} etiket={t("gorunum.animasyon")} /></div></div>
      <p class="ay-not">{t("gorunum.animasyonAlt")}</p>
    </section>
  </div>
</div>

{#if sohbetGorunumuAcik}<OzellestirSayfasi onkapat={() => (sohbetGorunumuAcik = false)} />{/if}

<style>
  .onizleme { display: grid; gap: var(--grup-aralik, .5rem); padding: 1rem; border-radius: 1.5rem; background: var(--yuzey-1); border: 1px solid var(--kenar-ince); }
  .gelen, .giden { max-width: 78%; padding: var(--balon-dolgu, .5em .75em); border-radius: var(--balon-r, 1.25em); font-size: .9375em; line-height: var(--sohbet-satir-yukseklik, 1.45); }
  .gelen { background: var(--gelen-dolgu); border-bottom-left-radius: .375em; justify-self: start; }
  .giden { background: var(--giden-dolgu); border-bottom-right-radius: .375em; justify-self: end; }
  .olcek-ust { gap: .75rem; }
  .olcek-deger { flex: none; padding: .25rem .625rem; border-radius: .75rem; background: var(--ton); color: var(--ton-ustu); font-size: .875rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .olcek-denetim { display: flex; align-items: center; gap: .5rem; padding: .375rem .75rem; }
  .olcek-denetim input[type="range"] { flex: 1; min-width: 0; height: 2.75rem; accent-color: var(--vurgu); }
  .olcek-adim { flex: none; width: 2.75rem; min-width: 44px; height: 2.75rem; min-height: 44px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-3); color: var(--yazi); font-size: 1.25rem; font-weight: 600; transition: opacity var(--sure-hizli) var(--egri-cikis); }
  .olcek-adim:disabled { opacity: .38; }
  .olcek-onizleme { padding: .75rem 1rem .5rem; display: grid; gap: .5rem; }
  /* Isolated chat-size preview: font-size scales via --sohbet-olcek while surrounding settings keep 1rem. */
  /* Yalıtılmış sohbet boyutu önizlemesi: font-size --sohbet-olcek ile ölçeklenir, çevredeki ayarlar 1rem kalır. */
  .sohbet-ornek { display: grid; gap: var(--grup-aralik, .5em); padding: .75rem; border-radius: 1.125rem; background: var(--zemin); border: 1px solid var(--kenar-ince); font-size: calc(1rem * var(--sohbet-olcek, 1)); overflow: hidden; }
  .ornek-yazma { margin-top: .25em; padding: .5em .875em; border-radius: 1.5em; background: var(--yuzey-3); color: var(--yazi-2); font-size: .9375em; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sifirla { justify-self: end; width: auto; min-height: 2.75rem; padding: 0 .875rem; }
  .secili-ikon { color: var(--vurgu); display: inline-flex; }
  .taslar { display: grid; grid-template-columns: repeat(auto-fit, minmax(2.75rem, 1fr)); gap: .5rem; justify-items: center; }
  /* 44px touch-safe round accent swatches · 44px dokunma güvenli yuvarlak vurgu örnekleri */
  .tas { position: relative; width: 2.75rem; height: 2.75rem; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: var(--zemin); outline: 2px solid transparent; outline-offset: 3px; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .tas[aria-checked="true"], .tas.secili { outline-color: var(--yazi); }
  .isaret { display: inline-flex; }
  .ozel { cursor: pointer; }
  .ozel input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; padding: 0; border: 0; }
  .ozel:focus-within { outline-color: var(--vurgu); }
  .ozel .isaret { pointer-events: none; color: var(--vurgu-ustu); }

  /* Each row is drawn in its own family so the choice previews itself. · Her satır kendi ailesiyle çizilir; seçenek kendini önizler. */
  [data-f="inter"] { font-family: "Inter", system-ui, sans-serif; }
  [data-f="sistem"] { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  [data-f="atkinson"] { font-family: "Atkinson Hyperlegible", system-ui, sans-serif; }
  [data-f="maple"] { font-family: "Maple Mono", ui-monospace, monospace; }
  .onay { display: grid; gap: .75rem; padding: .75rem 1rem 1rem; }
  .onay p { margin: 0; font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
  .onay-eylem { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .5rem; }
  .onay-eylem .buton { width: auto; }
</style>
