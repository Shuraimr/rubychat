<!--
  Görünüm (appearance) page: live preview, theme, accent (rubyyard gems + a custom colour), corners, text size, language. Everything else (chat
  background, font, density, panels, chat zoom, time format, haptics, motion) waits under "Gelişmiş".
  Every choice is saved on the device and applied at once (ayarlar.svelte.ts writes attributes on <html>; styles/tokens.css reacts).
  Görünüm sayfası: canlı önizleme, tema, vurgu (rubyyard taşları + özel renk), köşeler, yazı boyutu, dil. Gerisi (sohbet arka planı, yazı
  tipi, yoğunluk, paneller, sohbet boyutu, saat biçimi, titreşim, hareket) "Gelişmiş"in altında bekler.
  Her seçim cihazda saklanır ve hemen uygulanır (ayarlar.svelte.ts <html> üzerine öznitelik yazar; styles/tokens.css bunlara tepki verir).
-->
<script lang="ts">
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import AyarDosyasiKarti from "../bilesenler/AyarDosyasiKarti.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Gelismis from "../bilesenler/Gelismis.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import OzellestirSayfasi from "../bilesenler/OzellestirSayfasi.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import { MediaQuery } from "svelte/reactivity";
  import { tercihler, type Kompakt } from "../durum/tercihler.svelte";
  import {
    ayarlar,
    SOHBET_OLCEK_ADIM,
    SOHBET_OLCEK_MAKS,
    SOHBET_OLCEK_MIN,
    type AzAnimasyon,
    type Kose, type PanelBirlesim, type PanelSaydamlik,
    type Tema,
    type VurguAdi,
    type YaziBoyutu,
    type YaziTipi,
    type Yogunluk,
  } from "../durum/ayarlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { dil, dilSecimi, dilYaz, t } from "../i18n";

  let kenar = $state(false);
  const saatler = $derived<{ id: "24" | "12"; ad: string }[]>([
    { id: "24", ad: t("ayar.saat24") },
    { id: "12", ad: t("ayar.saat12") },
  ]);

  const panelSaydamliklar = $derived<{ id: PanelSaydamlik; ad: string }[]>([
    { id: "kapali", ad: t("gorunum.panelKapali") },
    { id: "hafif", ad: t("gorunum.panelHafif") },
    { id: "belirgin", ad: t("gorunum.panelBelirgin") },
  ]);
  const birlesimler = $derived<{ id: PanelBirlesim; ad: string }[]>([
    { id: "bitisik", ad: t("gorunum.panelBitisik") },
    { id: "ayrik", ad: t("gorunum.panelAyrik") },
  ]);
  const koseler = $derived<{ id: Kose; ad: string }[]>([
    { id: "koseli", ad: t("gorunum.koseli") },
    { id: "yumusak", ad: t("gorunum.yumusak") },
    { id: "yuvarlak", ad: t("gorunum.yuvarlak") },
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

  // Pure black does nothing in the light theme, so it is not offered there · Saf siyah açık temada hiçbir şey yapmaz; orada sunulmaz
  const sistemKoyu = new MediaQuery("(prefers-color-scheme: dark)");
  const koyu = $derived(ayarlar.tema === "koyu" || (ayarlar.tema !== "acik" && sistemKoyu.current));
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
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.vurgu")}<span class="tas-ad">{taslar.find((x) => x.id === ayarlar.vurgu)?.ad ?? t("gorunum.ozelRenk")}</span></h2>
      <div class="ay-kart govde tas-kart">
        <div class="taslar" role="radiogroup" aria-label={t("gorunum.vurgu")}>
          {#each taslar as tas (tas.id)}
            <button type="button" class="tas" role="radio" aria-checked={ayarlar.vurgu === tas.id} aria-label={tas.ad} style:background="var(--tas-{tas.id})" onclick={() => ayarlar.gorunumYaz("vurgu", tas.id)}>
              {#if ayarlar.vurgu === tas.id}<span class="isaret"><Ikon ad="onay" boyut={22} /></span>{/if}
            </button>
          {/each}
          <!-- Custom colour: a native colour picker; --vurgu is the chosen colour, the tones are derived from it -->
          <!-- Özel renk: yerel renk seçici; --vurgu seçilen renktir, tonlar ondan türetilir -->
          <label class="tas ozel" class:secili={ayarlar.vurgu === "ozel"} style:background={ayarlar.vurgu === "ozel" ? ayarlar.ozelRenk : undefined}>
            <input type="color" value={ayarlar.ozelRenk} oninput={ozelRenkSec} aria-label={t("gorunum.ozelRenk")} />
            {#if ayarlar.vurgu === "ozel"}<span class="isaret"><Ikon ad="onay" boyut={22} /></span>{:else}<span class="isaret"><Ikon ad="palet" boyut={22} /></span>{/if}
          </label>
        </div>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.kose")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={koseler} deger={ayarlar.kose} sec={(id) => ayarlar.gorunumYaz("kose", id)} etiket={t("gorunum.kose")} /></div></div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.yaziBoyutu")}</h2>
      <div class="ay-kart">
        <div class="ay-secici"><Secici secenekler={boyutlar} deger={ayarlar.yaziBoyutu} sec={(id) => ayarlar.gorunumYaz("yaziBoyutu", id)} etiket={t("gorunum.yaziBoyutu")} /></div>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("gorunum.dil")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={diller} deger={dilSecimi()} sec={dilYaz} etiket={t("gorunum.dil")} /></div></div>
    </section>

    <!-- Only a wide window has panels side by side · Yan yana panel yalnızca geniş pencerede var -->
    {#if gezinme.genis}
      <section class="ay-bolum">
        <h2>{t("gorunum.panelBirlesim")}</h2>
        <div class="ay-kart">
          <div class="ay-secici">
            <Secici secenekler={birlesimler} deger={ayarlar.panelBirlesim} sec={(id) => ayarlar.gorunumYaz("panelBirlesim", id)} etiket={t("gorunum.panelBirlesim")} />
          </div>
        </div>
        <p class="ay-not">{t("gorunum.panelBirlesimAlt")}</p>
      </section>
    {/if}

    <Gelismis alt={t("gelismis.gorunum")}>
      <section class="ay-bolum">
        <h2>{t("ayar.sohbetGorunumu")}</h2>
        <div class="ay-kart govde"><OzellestirSayfasi gomulu /></div>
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
        <h2>{t("gorunum.yogunluk")}</h2>
        <div class="ay-kart">
          <div class="ay-secici"><Secici secenekler={yogunluklar} deger={ayarlar.yogunluk} sec={(id) => ayarlar.gorunumYaz("yogunluk", id)} etiket={t("gorunum.yogunluk")} /></div>
        </div>
        <p class="ay-not">{t("gorunum.yogunlukAlt")}</p>
      </section>

      <section class="ay-bolum">
        <h2>{t("gorunum.tema")}</h2>
        <div class="ay-kart">
          {#if koyu}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="gunes" boyut={20} /></span>
            <div class="ay-metin"><strong>{t("gorunum.amoled")}</strong><span>{t("gorunum.amoledAlt")}</span></div>
            <Anahtar acik={ayarlar.amoled} degis={(v) => ayarlar.gorunumYaz("amoled", v)} etiket={t("gorunum.amoled")} />
          </div>
          {/if}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="galeri" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("gorunum.manzara")}</strong><span>{t("gorunum.manzaraAlt")}</span></span>
            <Anahtar acik={tercihler.d.surumManzarasi} degis={(v) => tercihler.yaz("surumManzarasi", v)} etiket={t("gorunum.manzara")} />
          </div>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("gorunum.panelSaydam")}</h2>
        <div class="ay-kart">
          <div class="ay-secici">
            <Secici
              secenekler={panelSaydamliklar}
              deger={ayarlar.panelSaydamlik}
              sec={(id) => ayarlar.gorunumYaz("panelSaydamlik", id)}
              etiket={t("gorunum.panelSaydam")}
            />
          </div>
        </div>
        <p class="ay-not">{t("gorunum.panelSaydamAlt")}</p>
      </section>

      {#if masaustu}
        <section class="ay-bolum ay-tam">
          <h2>{t("gorunum.sohbetBoyutu")}</h2>
          <div class="ay-kart">
            <div class="ay-satir olcek-ust">
              <span class="ay-simge"><Ikon ad="yazi" boyut={20} /></span>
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
                oninput={(e) => {
                  ayarlar.sohbetOlcekYaz(Number(e.currentTarget.value) / 100);
                  // Refused when the settings file decides: the knob goes back too · Ayar dosyası karar veriyorsa kabul edilmez: topuz da geri döner
                  e.currentTarget.value = String(Math.round(ayarlar.sohbetOlcek * 100));
                }}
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
              <span class="ay-simge"><Ikon ad="yanPanel" boyut={20} /></span>
              <div class="ay-metin"><strong>{t("klavye.kompakt")}</strong><span>{t("klavye.kompaktAlt")}</span></div>
            </div>
            <div class="ay-secici"><Secici secenekler={kompaktlar} deger={tercihler.d.kompakt} sec={(id) => tercihler.yaz("kompakt", id)} etiket={t("klavye.kompakt")} /></div>
          </div>
        </section>
      {/if}

      <section class="ay-bolum">
        <h2>{t("ayar.saatBicimi")}</h2>
        <div class="ay-kart"><div class="ay-secici"><Secici secenekler={saatler} deger={tercihler.d.saat24 ? "24" : "12"} sec={(id) => tercihler.yaz("saat24", id === "24")} etiket={t("ayar.saatBicimi")} /></div></div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumGeriBildirim")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="telefonCihaz" boyut={20} /></span>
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
      <AyarDosyasiKarti />
    </Gelismis>
  </div>
</div>

<style>
  .onizleme { display: grid; gap: var(--grup-aralik, .5rem); padding: 1rem; border-radius: var(--kose-3); background: var(--yuzey-1); border: 1px solid var(--kenar-ince); }
  .gelen, .giden { max-width: 78%; padding: var(--balon-dolgu, .5em .75em); border-radius: var(--balon-r, calc(1.25em * var(--kose-oran))); font-size: .9375em; line-height: var(--sohbet-satir-yukseklik, 1.45); }
  .gelen { background: var(--gelen-dolgu); border-bottom-left-radius: calc(.375em * var(--kose-oran)); justify-self: start; }
  .giden { background: var(--giden-dolgu); border-bottom-right-radius: calc(.375em * var(--kose-oran)); justify-self: end; }
  .olcek-ust { gap: .75rem; }
  .olcek-deger { flex: none; padding: .25rem .625rem; border-radius: var(--kose-2); background: var(--ton); color: var(--ton-ustu); font-size: .875rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .olcek-denetim { display: flex; align-items: center; gap: .5rem; padding: .375rem .75rem; }
  .olcek-denetim input[type="range"] { flex: 1; min-width: 0; height: 2.75rem; accent-color: var(--vurgu); }
  .olcek-adim { flex: none; width: 2.75rem; min-width: 44px; height: 2.75rem; min-height: 44px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; background: var(--yuzey-3); color: var(--yazi); font-size: 1.25rem; font-weight: 600; transition: opacity var(--sure-hizli) var(--egri-cikis); }
  .olcek-adim:disabled { opacity: .38; }
  .olcek-onizleme { padding: .75rem 1rem .5rem; display: grid; gap: .5rem; }
  /* Isolated chat-size preview: font-size scales via --sohbet-olcek while surrounding settings keep 1rem. */
  /* Yalıtılmış sohbet boyutu önizlemesi: font-size --sohbet-olcek ile ölçeklenir, çevredeki ayarlar 1rem kalır. */
  .sohbet-ornek { display: grid; gap: var(--grup-aralik, .5em); padding: .75rem; border-radius: var(--kose-3); background: var(--zemin); border: 1px solid var(--kenar-ince); font-size: calc(1rem * var(--sohbet-olcek, 1)); overflow: hidden; }
  .ornek-yazma { margin-top: .25em; padding: .5em .875em; border-radius: calc(.875em * var(--kose-oran)); background: var(--yuzey-ust); color: var(--yazi-2); font-size: .9375em; line-height: 1.4; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .sifirla { justify-self: end; width: auto; min-height: 2.75rem; padding: 0 .875rem; }
  .secili-ikon { color: var(--vurgu); display: inline-flex; }
  /* Six in a row, or three and three where six do not fit (narrow phone, large text): never five and one.
     Altısı bir sırada; sığmadığı yerde (dar telefon, büyük yazı) üç ve üç: hiçbir zaman beş ve bir değil. */
  .taslar { display: grid; grid-template-columns: repeat(6, 2.75rem); gap: .5rem; }
  .tas-kart { container: taslar / inline-size; }
  /* As tall as the choosers beside it, so the rows of the page line up · Yanındaki seçicilerle aynı boyda; sayfanın satırları hizalı kalır */
  .ay-kart.tas-kart { padding: .875rem .75rem; }
  .tas-ad { margin-left: .5rem; font-weight: 400; color: var(--yazi-2); }
  @container taslar (max-width: 18.9rem) { .taslar { grid-template-columns: repeat(3, 2.75rem); } }
  /* 44px touch-safe swatches with the corners of the buttons around them · 44px dokunma güvenli örnekler, köşeleri çevredeki düğmelerle aynı */
  .tas { position: relative; width: 2.75rem; height: 2.75rem; border-radius: var(--kose-2); display: inline-flex; align-items: center; justify-content: center; color: var(--zemin); outline: 2px solid transparent; outline-offset: 2px; transition: transform var(--sure-hizli) var(--egri-cikis); }
  .tas[aria-checked="true"], .tas.secili { outline-color: var(--vurgu); }
  .isaret { display: inline-flex; }
  /* Neutral until chosen: a pale sample colour looked like a sixth gem · Seçilene kadar nötr: soluk örnek renk altıncı taş gibi duruyordu */
  .ozel { cursor: pointer; background: var(--yuzey-3); }
  .ozel input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; padding: 0; border: 0; }
  /* Chosen = the ring outside, keyboard = the ring inside · Seçili = dıştaki halka, klavye = içteki halka */
  .tas:focus-visible { outline-color: currentColor; outline-offset: -5px; }
  .ozel:has(input:focus-visible) { outline-color: var(--yazi); outline-offset: -5px; }
  .ozel.secili:has(input:focus-visible) { outline-color: var(--vurgu-ustu); }
  .ozel .isaret { pointer-events: none; color: var(--yazi); }
  .ozel.secili .isaret { color: var(--vurgu-ustu); }

  /* Each row is drawn in its own family so the choice previews itself. · Her satır kendi ailesiyle çizilir; seçenek kendini önizler. */
  [data-f="inter"] { font-family: "Inter", system-ui, sans-serif; }
  [data-f="sistem"] { font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  [data-f="atkinson"] { font-family: "Atkinson Hyperlegible", system-ui, sans-serif; }
  [data-f="maple"] { font-family: "Maple Mono", ui-monospace, monospace; }
</style>
