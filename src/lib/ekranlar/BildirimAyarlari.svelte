<!--
  Ben › Bildirimler: the system permission (card + link to Android settings), background mode, and the in-app banner options
  (on/off, preview, vibration). System notifications themselves are managed by Android, so the screen says so instead of faking switches.
  Ben › Bildirimler: sistem izni (kart + Android ayarlarına bağlantı), arka plan kipi ve uygulama içi şerit seçenekleri
  (aç/kapa, önizleme, titreşim). Sistem bildirimlerini Android yönetir; ekran onlar için sahte anahtarlar koymak yerine bunu söyler.
-->
<script lang="ts" module>
  import type { BildirimIzni } from "../api/tipler";

  // Keep the last known permission state so reopening Bildirimler never flashes "Bekliyor" or shifts layout.
  // Son bilinen izin durumunu sakla; Bildirimler yeniden açılınca "Bekliyor" yanıp sönmesin ve düzen zıplamasın.
  let sonIzin: BildirimIzni | null = null;
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import { bildirimAyarlariniAc, uygulamadanCik } from "../api/komutlar";
  import { androidMi } from "../arama-ec/ses";
  import Anahtar from "../bilesenler/Anahtar.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import { hataCoz } from "../bilesenler/BosDurum.svelte";
  import Gelismis from "../bilesenler/Gelismis.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import SilOnay from "../bilesenler/SilOnay.svelte";
  import { masaustuWindows } from "../pano";
  import { arkaPlanAyarla, arkaPlanVar, bildirimIzni, bildirimIzniAc, pilAyariAc, pilMuafMi } from "../bildirim-sistem";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { tercihler } from "../durum/tercihler.svelte";
  import { t } from "../i18n";

  let kenar = $state(false);
  let izin = $state<BildirimIzni | null>(sonIzin);
  let izinHata = $state(false);
  let izinMesgul = $state(false);
  let cikOnay = $state(false);

  // Only Android has a settings page to open and the note about it; on the desktop the row did nothing.
  // Açılacak ayar sayfası ve onunla ilgili not yalnızca Android'de var; masaüstünde satır hiçbir şey yapmıyordu.
  const android = androidMi();
  let pilMuaf = $state(pilMuafMi());

  // Coming back from the system page: the answer may have changed. · Sistem sayfasından dönüşte cevap değişmiş olabilir.
  $effect(() => {
    const bak = () => (pilMuaf = pilMuafMi());
    document.addEventListener("visibilitychange", bak);
    return () => document.removeEventListener("visibilitychange", bak);
  });

  async function izinYukle() {
    izinHata = false;
    try {
      const sonuc = await bildirimIzni();
      sonIzin = sonuc;
      izin = sonuc;
    } catch {
      if (izin === null) izinHata = true;
    }
  }
  onMount(() => {
    void izinYukle();
  });

  async function izinVer() {
    if (izinMesgul) return;
    izinMesgul = true;
    try {
      const sonuc = await bildirimIzniAc();
      sonIzin = sonuc;
      izin = sonuc;
      izinHata = false;
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4000, { tur: "hata" });
    } finally {
      izinMesgul = false;
    }
  }

  async function sistemAyarlariAc() {
    try {
      await bildirimAyarlariniAc();
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4000, { tur: "hata" });
    }
  }

  async function cikisOnayla() {
    try {
      await uygulamadanCik();
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4000, { tur: "hata" });
    }
  }

  const izinAd = $derived(
    izinHata
      ? t("ayarlar.izinYuklenemedi")
      : izin === null
        ? t("durum.bekliyor")
        : izin === "verildi"
          ? t("ayar.bildirimIzinVerildi")
          : izin === "verilmedi"
            ? t("ayar.bildirimIzinYok")
            : t("ayar.bildirimIzinDesteklenmiyor"),
  );
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("ayar.bildirimler")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumIzin")}</h2>
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge">
            <Ikon ad="zil" boyut={20} />
          </span>
          <span class="ay-yan">
            <span class="ay-metin"><strong>{t("ayar.bildirimIzin")}</strong><span>{izinAd}</span></span>
            {#if izinHata}
              <button type="button" class="buton cizgili kucuk" onclick={() => void izinYukle()}>{t("eylem.tekrarDene")}</button>
            {:else if izin === "verilmedi"}
              <button type="button" class="buton birincil kucuk" disabled={izinMesgul} onclick={() => void izinVer()}>
                {#if izinMesgul}<span class="yuklenme"></span>{/if}{t("ayar.bildirimIzinAc")}
              </button>
            {/if}
          </span>
        </div>
        {#if android && izin !== "desteklenmiyor"}
          <button type="button" class="ay-satir dugme" data-dalga onclick={() => void sistemAyarlariAc()}>
            <span class="ay-simge"><Ikon ad="disli" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.sistemAyarlari")}</strong></span>
            <Ikon ad="sagOk" boyut={20} />
          </button>
        {/if}
      </div>
      {#if android}<p class="ay-not">{t("ayar.notBildirim")}</p>{/if}
    </section>

    <section class="ay-bolum">
      <h2>{t("ayar.uygulamaIci")}</h2>
      <div class="ay-kart">
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="sohbet" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ayar.bildirimAcik")}</strong><span>{t("ayar.uygulamaIciAlt")}</span></span>
          <Anahtar acik={tercihler.d.bildirimAcik} degis={(v) => tercihler.yaz("bildirimAcik", v)} etiket={t("ayar.bildirimAcik")} />
        </div>
        <div class="ay-satir">
          <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ayar.bildirimOnizleme")}</strong></span>
          <Anahtar acik={tercihler.d.bildirimOnizleme} degis={(v) => tercihler.yaz("bildirimOnizleme", v)} etiket={t("ayar.bildirimOnizleme")} kilitli={!tercihler.d.bildirimAcik} />
        </div>
      </div>
    </section>

    {#if arkaPlanVar()}
      <section class="ay-bolum">
        <h2>{t("ayar.arkaPlan")}</h2>
        <div class="ay-kart">
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="yenile" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.arkaPlanAcik")}</strong><span>{t(android ? "ayar.arkaPlanAlt" : "ayar.arkaPlanAltMasaustu")}</span></span>
            <Anahtar acik={tercihler.d.arkaPlan} degis={(v) => { tercihler.yaz("arkaPlan", v); arkaPlanAyarla(v); }} etiket={t("ayar.arkaPlanAcik")} />
          </div>
          {#if tercihler.d.arkaPlan && !pilMuaf}
            <button type="button" class="ay-satir dugme" data-dalga onclick={pilAyariAc}>
              <span class="ay-simge"><Ikon ad="uyari" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("ayar.pil")}</strong><span>{t("ayar.pilAlt")}</span></span>
              <Ikon ad="sagOk" boyut={20} />
            </button>
          {/if}
          {#if !android}
            <!-- It ends the program, not the session: calm, and beside the switch it belongs to. · Oturumu değil programı kapatır: sakin ve ait olduğu anahtarın yanında. -->
            <button type="button" class="ay-satir dugme" data-dalga onclick={() => (cikOnay = true)}>
              <span class="ay-simge"><Ikon ad="kapat" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("ayar.uygulamadanCik")}</strong><span>{t(masaustuWindows ? "ayar.arkaPlanNotWindows" : "ayar.arkaPlanNotMasaustu")}</span></span>
            </button>
          {/if}
        </div>
        {#if android}<p class="ay-not">{t("ayar.arkaPlanNot")}</p>{/if}
      </section>
    {/if}

    {#if arkaPlanVar() || android}
      <Gelismis alt={t("gelismis.bildirim")}>
        <section class="ay-bolum">
          <h2>{t("ayar.bildirimler")}</h2>
          <div class="ay-kart">
            <div class="ay-satir">
              <span class="ay-simge"><Ikon ad="telefonCihaz" boyut={20} /></span>
              <span class="ay-metin"><strong>{t("ayar.bildirimTitresim")}</strong></span>
              <Anahtar acik={tercihler.d.bildirimTitresim} degis={(v) => tercihler.yaz("bildirimTitresim", v)} etiket={t("ayar.bildirimTitresim")} kilitli={!tercihler.d.bildirimAcik} />
            </div>
            {#if arkaPlanVar() && !android}
              <div class="ay-satir">
                <span class="ay-simge"><Ikon ad="saat" boyut={20} /></span>
                <span class="ay-metin"><strong>{t("ayar.acilistaBaslat")}</strong><span>{t("ayar.acilistaBaslatAlt")}</span></span>
                <Anahtar acik={tercihler.d.acilistaBaslat} degis={(v) => { tercihler.yaz("acilistaBaslat", v); arkaPlanAyarla(tercihler.d.arkaPlan); }} etiket={t("ayar.acilistaBaslat")} kilitli={!tercihler.d.arkaPlan} />
              </div>
            {/if}
          </div>
        </section>
      </Gelismis>
    {/if}
  </div>
</div>

{#if cikOnay}
  <SilOnay
    baslik={t("ayarlar.uygulamaCikBaslik")}
    metin={t("ayarlar.uygulamaCikOnay")}
    eylem={t("ayar.uygulamadanCik")}
    onay={() => void cikisOnayla()}
    onkapat={() => (cikOnay = false)}
  />
{/if}
