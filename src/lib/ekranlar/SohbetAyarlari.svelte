<!--
  Ben › Sohbet: Enter to send and photo quality; the rest (join notices, name colours, links, previews, calls, file view, KLIPY key) waits under
  "Gelişmiş". Every option here is read by real code.
  Ben › Sohbet: Enter ile gönder ve fotoğraf kalitesi; gerisi (giriş çıkış satırları, ad renkleri, bağlantılar, önizlemeler, aramalar, dosya bakışı,
  KLIPY anahtarı) "Gelişmiş"in altında. Buradaki her seçeneği gerçek kod okur.
-->
<script lang="ts">
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import Gelismis from "../bilesenler/Gelismis.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Secici from "../bilesenler/Secici.svelte";
  import { arama } from "../durum/arama.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { baglantiTercihi, type GenelYol } from "../durum/baglantiTercihi.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { tercihler, type OnizlemeKipi } from "../durum/tercihler.svelte";
  import { zaman } from "../durum/zaman.svelte";
  import { matrisLinkAcikMi, matrisLinkAyariAc, matrisLinkAyariVar } from "../disAc";
  import { t } from "../i18n";
  import type { MedyaKalitesi } from "../medya/resim";

  let kenar = $state(false);
  let anahtarGoster = $state(false);
  // Android 12+: row to open "Open by default" settings for matrix.to links · Android 12+: matrix.to bağlantıları için "Varsayılan olarak aç" satırı
  const matrisLinkVar = matrisLinkAyariVar();
  let matrisLinkAcik = $state(matrisLinkVar ? matrisLinkAcikMi() : false);
  $effect(() => {
    if (!matrisLinkVar) return;
    const bak = () => (matrisLinkAcik = matrisLinkAcikMi());
    document.addEventListener("visibilitychange", bak);
    return () => document.removeEventListener("visibilitychange", bak);
  });

  const acma = $derived<{ id: GenelYol; ad: string }[]>([
    { id: "sekme", ad: t("ayar.acSekme") },
    { id: "tarayici", ad: t("ayar.acTarayici") },
    { id: "sor", ad: t("ayar.acSor") },
  ]);
  const onizlemeler = $derived<{ id: OnizlemeKipi; ad: string }[]>([
    { id: "hepsi", ad: t("ayar.onizlemeHepsi") },
    { id: "yt-gh", ad: t("ayar.onizlemeYtGh") },
    { id: "kapali", ad: t("ayar.onizlemeKapali") },
  ]);
  const kaliteler = $derived<{ id: MedyaKalitesi; ad: string }[]>([
    { id: "dusuk", ad: t("ayar.kaliteDusuk") },
    { id: "standart", ad: t("ayar.kaliteStandart") },
    { id: "yuksek", ad: t("ayar.kaliteYuksek") },
    { id: "orijinal", ad: t("ayar.kaliteOrijinal") },
  ]);

  function kuralSil(site: string) {
    baglantiTercihi.siteYaz(site, null);
    bildirim.goster(t("ayarlar.kuralSilindi"), 2500, { tur: "tamam" });
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("ayar.sohbet")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumGenel")}</h2>
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="sohbet" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ayar.enter")}</strong><span>{t("ayar.enterAlt")}</span></span>
          <Anahtar acik={tercihler.d.enterGonder} degis={(v) => tercihler.yaz("enterGonder", v)} etiket={t("ayar.enter")} />
        </div>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayar.kalite")}</h2>
      <div class="ay-kart"><div class="ay-secici"><Secici secenekler={kaliteler} deger={tercihler.d.resimKalitesi} sec={(id) => tercihler.yaz("resimKalitesi", id)} etiket={t("ayar.kalite")} /></div></div>
      <p class="ay-not">{t("ayar.kaliteAlt")}</p>
    </section>

    <Gelismis alt={t("gelismis.sohbet")}>
      <section class="ay-bolum">
        <h2>{t("ayarlar.bolumSohbet")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="kisiEkle" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.gelenGiden")}</strong><span>{t("ayar.gelenGidenAlt")}</span></span>
            <Anahtar acik={tercihler.d.gelenGiden} degis={(v) => { tercihler.yaz("gelenGiden", v); zaman.yenidenDiz(); }} etiket={t("ayar.gelenGiden")} />
          </div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="palet" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.odaRenkleri")}</strong><span>{t("ayar.odaRenkleriAlt")}</span></span>
            <Anahtar acik={tercihler.d.odaRenkleri} degis={(v) => tercihler.yaz("odaRenkleri", v)} etiket={t("ayar.odaRenkleri")} />
          </div>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayar.baglantilar")}</h2>
        <div class="ay-kart">
          <div class="ay-secici"><Secici secenekler={acma} deger={baglantiTercihi.genel} sec={(id) => baglantiTercihi.genelYaz(id)} etiket={t("ayar.baglantilar")} /></div>
          {#each Object.entries(baglantiTercihi.siteler) as [site, k] (site)}
            <div class="ay-satir">
              <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
              <span class="ay-metin"><strong>{site}</strong><span>{k.ad}</span></span>
              <button type="button" class="simge-dugme kirmizi" aria-label={t("baglanti.kuralSil")} onclick={() => kuralSil(site)}>
                <Ikon ad="cop" boyut={20} />
              </button>
            </div>
          {/each}
          {#if matrisLinkVar}
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => matrisLinkAyariAc()}>
              <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("matrisBaglanti.ayarBaslik")}</strong><span>{matrisLinkAcik ? t("durum.acik") : t("durum.kapali")}</span></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
        </div>
        <p class="ay-not">{t("ayar.baglantilarAlt")}</p>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayar.onizleme")}</h2>
        <div class="ay-kart">
          <div class="ay-secici"><Secici secenekler={onizlemeler} deger={tercihler.d.baglantiOnizleme} sec={(id) => tercihler.yaz("baglantiOnizleme", id)} etiket={t("ayar.onizleme")} /></div>
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="kilit" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.sifreliOnizle")}</strong><span>{t("ayar.sifreliOnizleAlt")}</span></span>
            <Anahtar acik={tercihler.d.sifreliOnizle} degis={(v) => tercihler.yaz("sifreliOnizle", v)} etiket={t("ayar.sifreliOnizle")} kilitli={tercihler.d.baglantiOnizleme === "kapali"} />
          </div>
        </div>
        <p class="ay-not">{t("ayar.onizlemeAlt")}</p>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayar.aramalar")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="mikrofon" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ben.gurultu")}</strong><span>{t("ben.gurultuAlt")}</span></span>
            <Anahtar acik={arama.gurultuAcik} degis={(v) => arama.gurultuAyarla(v)} etiket={t("ben.gurultu")} />
          </div>
        </div>
      </section>

      <section class="ay-bolum">
        <h2>{t("ayar.dosyaBakisi")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="klasor" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.dosyaBakisiAc")}</strong><span>{t("ayar.dosyaBakisiAlt")}</span></span>
            <Anahtar acik={tercihler.d.dosyaBakisi} degis={(v) => tercihler.yaz("dosyaBakisi", v)} etiket={t("ayar.dosyaBakisiAc")} />
          </div>
        </div>
        <p class="ay-not">{t("ayar.dosyaBakisiNot")}</p>
      </section>

      <section class="ay-bolum ay-tam">
        <h2>{t("ayar.gif")}</h2>
        <div class="ay-kart govde">
          <label class="alan">
            <span class="etiket">{t("ayar.klipyAnahtar")}</span>
            <span class="alan-kutu">
              <input
                type={anahtarGoster ? "text" : "password"}
                value={tercihler.d.klipyAnahtar}
                oninput={(e) => tercihler.yaz("klipyAnahtar", e.currentTarget.value.trim())}
                placeholder={t("ayar.klipyAnahtar")}
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
              />
              {#if tercihler.d.klipyAnahtar}
                <button type="button" class="buton metin kucuk" onclick={() => (anahtarGoster = !anahtarGoster)}>
                  {anahtarGoster ? t("giris.gizle") : t("giris.goster")}
                </button>
              {/if}
            </span>
          </label>
          <div class="gif-eylem">
            <button type="button" class="buton tonlu kucuk" onclick={() => baglantiAc("https://partner.klipy.com")}>{t("ayar.klipyAl")}</button>
            {#if tercihler.d.klipyAnahtar}
              <button type="button" class="buton cizgili kucuk kirmizi" onclick={() => tercihler.yaz("klipyAnahtar", "")}>{t("eylem.temizle")}</button>
            {/if}
          </div>
        </div>
        <p class="ay-not">{t("ayar.klipyNot")}</p>
      </section>
    </Gelismis>
  </div>
</div>

<style>
  .gif-eylem { display: flex; flex-wrap: wrap; gap: 8px; }
</style>
