<!--
  Ben › Hakkında: the mascot, version, licenses (AGPL app, OFL fonts, matrix-rust-sdk, Element Call, icons) and the source link.
  Ben › Hakkında: maskot, sürüm, lisanslar (AGPL uygulama, OFL yazı tipleri, matrix-rust-sdk, Element Call, simgeler) ve kaynak kodu bağlantısı.
-->
<script lang="ts" module>
  // Cache app version and static license files for instant reopening without height jumps.
  // Yükseklik zıplaması olmadan anında yeniden açılış için sürüm ve statik lisans dosyalarını önbellekle.
  let surumOnbellek = "";
  const lisansOnbellek = new Map<string, string>();
</script>

<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { uygulamaSurumu } from "../api/komutlar";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { guncelleme } from "../durum/guncelleme.svelte";
  import { acilisOrtalamasi } from "../durum/onYukle.svelte";
  import { t } from "../i18n";

  // Vendored icon packs and their license texts (public/lisanslar) · Alınan simge paketleri ve lisans metinleri (public/lisanslar)
  const LISANSLAR = [
    { dosya: "material", ad: "Material Symbols", tur: "Apache-2.0 · Google" },
    { dosya: "unicode", ad: "Unicode Emoji + CLDR", tur: "Unicode-DFS-2016" },
  ];

  let kenar = $state(false);
  let lisansHedef = $state<{ dosya: string; ad: string } | null>(null);
  let lisansMetni = $state<string | null>(null);
  let lisansYukleniyor = $state(false);
  let lisansIskelet = $state(false);
  let lisansHata = $state(false);
  let lisansTimer: ReturnType<typeof setTimeout> | undefined;

  async function lisansYukle(dosya: string, ad: string) {
    lisansHedef = { dosya, ad };
    lisansHata = false;
    clearTimeout(lisansTimer);
    const hazir = lisansOnbellek.get(dosya);
    if (hazir !== undefined) {
      lisansMetni = hazir;
      lisansYukleniyor = false;
      lisansIskelet = false;
      return;
    }
    lisansMetni = null;
    lisansYukleniyor = true;
    lisansIskelet = false;
    lisansTimer = setTimeout(() => {
      if (lisansYukleniyor) lisansIskelet = true;
    }, 400);
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}lisanslar/${dosya}.txt`);
      if (!res.ok) throw new Error(String(res.status));
      const metin = await res.text();
      lisansOnbellek.set(dosya, metin);
      if (lisansHedef?.dosya === dosya) lisansMetni = metin;
    } catch {
      if (lisansHedef?.dosya === dosya) lisansHata = true;
    } finally {
      clearTimeout(lisansTimer);
      if (lisansHedef?.dosya === dosya) {
        lisansYukleniyor = false;
        lisansIskelet = false;
      }
    }
  }

  const olcum = acilisOrtalamasi();
  let surum = $state(untrack(() => guncelleme.mevcutSurum || surumOnbellek));
  onMount(() => {
    if (!surum) {
      void uygulamaSurumu()
        .then((v) => {
          surumOnbellek = v;
          surum = v;
        })
        .catch(() => {});
    }
  });
  onDestroy(() => clearTimeout(lisansTimer));
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("ayar.hakkinda")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <div class="ust ay-tam">
      <Maskot poz="selam" boyut={132} />
      <h2>rubychat</h2>
      <p class="ay-not">{t("ayar.hakkindaAlt")}</p>
    </div>

    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumBilgi")}</h2>
      <div class="ay-kart">
        {#if olcum.hazir !== null || olcum.soguk !== null}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="saat" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.odaAcilisi")}</strong><span>{t("ayar.odaAcilisiAlt", { hazir: olcum.hazir ?? "–", soguk: olcum.soguk ?? "–" })}</span></span>
          </div>
        {/if}
        {#if surum}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.surum")}</strong></span>
            <span class="deger mono">{surum}</span>
          </div>
        {/if}
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => baglantiAc("https://github.com/Shuraimr/rubychat")}>
          <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ayar.github")}</strong><span>github.com/Shuraimr/rubychat</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayar.lisanslar")}</h2>
      <div class="ay-kart govde lisans">
        <p>{t("ayar.lisansUygulama")}</p>
        <p>{t("ayar.lisansYazi")}</p>
        <p>{t("ayar.lisansSdk")}</p>
        <p>{t("ayar.lisansEc")}</p>
        <p>{t("ayar.lisansSimgeler")}</p>
        <div class="lisans-liste">
          {#each LISANSLAR as l (l.dosya)}
            <button type="button" class="lisans-baglanti" data-dalga onclick={() => void lisansYukle(l.dosya, l.ad)}>
              <strong>{l.ad}</strong><span>{l.tur}</span>
            </button>
          {/each}
        </div>
        <button type="button" class="ec-kaynak" data-dalga onclick={() => baglantiAc("https://github.com/element-hq/element-call")}>
          github.com/element-hq/element-call
        </button>
      </div>
    </section>
  </div>
</div>

{#if lisansHedef}
  {@const hedef = lisansHedef}
  <AltSayfa baslik={hedef.ad} minYukseklik="16rem" onkapat={() => (lisansHedef = null)}>
    {#if lisansYukleniyor}
      {#if lisansIskelet}
        <div class="lisans-iskelet" aria-busy="true" aria-label={t("ayarlar.yukleniyor")}>
          {#each [88, 72, 94, 60, 82, 54] as w, i (i)}
            <span class="lisans-satir parilti" style:width="{w}%"></span>
          {/each}
        </div>
      {/if}
    {:else if lisansHata}
      <BosDurum maskot="hata" boyut={84} baslik={t("ayarlar.lisansYuklenemedi")} eylem={t("eylem.tekrarDene")} onEylem={() => void lisansYukle(hedef.dosya, hedef.ad)} />
    {:else if lisansMetni !== null}
      <pre class="lisans-metin">{lisansMetni}</pre>
    {/if}
  </AltSayfa>
{/if}

<style>
  .lisans-metin { margin: 0; font-family: var(--mono-tipi); font-size: .75rem; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--yazi-2); user-select: text; -webkit-user-select: text; }
  .lisans-iskelet { display: grid; gap: 10px; padding: 6px 0; }
  .lisans-satir { height: 12px; border-radius: 6px; }
  .ust { display: grid; justify-items: center; gap: 4px; text-align: center; padding-top: 8px; }
  .ust h2 { font-size: 1.5rem; }
  .deger { color: var(--yazi-2); font-size: .875rem; }
  .lisans-liste { display: grid; gap: .25rem; }
  .lisans-baglanti { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .25rem .75rem; min-height: 2.75rem; padding: .25rem .5rem; margin: 0 -.5rem; border-radius: .75rem; align-items: center; color: var(--vurgu); text-decoration: none; text-align: left; }
  @media (hover: hover) { .lisans-baglanti:hover { background: var(--yuzey-3); } }
  .lisans-baglanti span { color: var(--yazi-2); font-size: .8125rem; }
  .lisans { gap: .625rem; font-size: .875rem; color: var(--yazi-2); line-height: 1.5; }
  .lisans p { margin: 0; }
  .ec-kaynak { justify-self: start; min-height: 44px; color: var(--vurgu); font-size: .875rem; text-align: left; }
</style>
