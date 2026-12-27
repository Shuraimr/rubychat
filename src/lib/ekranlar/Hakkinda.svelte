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
  import { alanaKatil, uygulamaSurumu } from "../api/komutlar";
  import AltSayfa from "../bilesenler/AltSayfa.svelte";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum, { hataCoz } from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import Maskot from "../bilesenler/Maskot.svelte";
  import { baglantiAc } from "../durum/baglantiOnay.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { kurulum, kurulumRaporuAc } from "../durum/kurulum.svelte";
  import { guncelleme } from "../durum/guncelleme.svelte";
  import { icerideAc } from "../durum/odayaGir.svelte";
  import { oturum } from "../durum/oturum.svelte";
  import { RUBYCHAT_ALAN_AD, RUBYCHAT_ALAN_ID, rubychatAlanMi, rubychatUyeMi, rubychatVia } from "../durum/rubychatAlan";
  import { acilisOrtalamasi } from "../durum/onYukle.svelte";
  import { t } from "../i18n";

  const DEPO = "https://github.com/Shuraimr/rubychat";
  // `dosya`: the licence text comes with the app (public/lisanslar); otherwise the row opens the project's own page.
  // `dosya`: lisans metni uygulamayla gelir (public/lisanslar); değilse satır projenin kendi sayfasını açar.
  const ESERLER = [
    { ad: "rubychat", ne: "hakkinda.neUygulama", tur: "AGPL-3.0+", adres: `${DEPO}/blob/main/LICENSE` },
    { ad: "matrix-rust-sdk", ne: "hakkinda.neMatrix", tur: "Apache-2.0", adres: "https://github.com/matrix-org/matrix-rust-sdk" },
    { ad: "Element Call 0.28.2", ne: "hakkinda.neArama", tur: "AGPL-3.0", adres: "https://github.com/element-hq/element-call" },
    { ad: "Inter, Space Grotesk, Atkinson, Maple Mono", ne: "hakkinda.neYazi", tur: "OFL-1.1", adres: "https://openfontlicense.org" },
    { ad: "Material Symbols", ne: "hakkinda.neSimge", tur: "Apache-2.0", dosya: "material" },
    { ad: "Unicode Emoji + CLDR", ne: "hakkinda.neEmoji", tur: "Unicode-DFS", dosya: "unicode" },
  ] as const;

  let tesekkur = $state(0);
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

  // rubychat's own community · rubychat'in kendi topluluğu
  const rubychatUye = $derived(rubychatUyeMi());
  let alanKatiliyor = $state(false);
  async function rubychatAlanAc() {
    if (rubychatUye) {
      icerideAc(RUBYCHAT_ALAN_ID, RUBYCHAT_ALAN_AD, rubychatAlanMi());
      return;
    }
    if (alanKatiliyor) return;
    alanKatiliyor = true;
    try {
      const id = await alanaKatil(RUBYCHAT_ALAN_ID, rubychatVia(oturum.ben?.kullaniciId));
      icerideAc(id, RUBYCHAT_ALAN_AD, rubychatAlanMi());
    } catch (e) {
      bildirim.goster(hataCoz(e).metin, 4500, { tur: "hata" });
    } finally {
      alanKatiliyor = false;
    }
  }
</script>

<div class="ay-sayfa">
  <Baslik baslik={t("ayar.hakkinda")} geri={() => gezinme.benAltKapat()} {kenar} />
  <div class="ay-icerik ay-iki" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    <div class="ust ay-tam">
      <!-- Tapping the mascot thanks the person: it hops and says so · Maskota dokununca teşekkür eder: zıplar ve söyler -->
      <button type="button" class="maskot-dugme" class:sevindi={tesekkur > 0} aria-label={t("hakkinda.maskot")} onclick={() => (tesekkur += 1)}>
        {#key tesekkur}<span class="zipla"><Maskot poz="selam" boyut={132} /></span>{/key}
      </button>
      <div class="soz" role="status">{#if tesekkur > 0}<p>{t("hakkinda.tesekkur")}</p>{/if}</div>
      <h2>rubychat</h2>
      <p class="ay-not">{t("ayar.hakkindaAlt")}</p>
      {#if surum}<span class="surum">{t("ayar.surum")} {surum}</span>{/if}
    </div>

    <section class="ay-bolum">
      <h2>{t("ayarlar.bolumBilgi")}</h2>
      <div class="ay-kart">
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => gezinme.benAltAc("guncellemeler")}>
          <span class="ay-simge"><Ikon ad="indir" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("hakkinda.yenilikler")}</strong><span>{t("hakkinda.yeniliklerAlt")}</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => kurulum.turAc()}>
          <span class="ay-simge"><Ikon ad="oynat" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("benHakkinda.turuIzle")}</strong></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => kurulumRaporuAc()}>
          <span class="ay-simge"><Ikon ad="kalkanOnay" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("kurulumRaporu.baslik")}</strong><span>{t("kurulumRaporu.benAlt")}</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga disabled={alanKatiliyor} onclick={() => void rubychatAlanAc()}>
          <span class="ay-simge"><Ikon ad="izgara" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("rubychatAlan.baslik")}</strong><span>{t(rubychatAlanMi() ? (rubychatUye ? "rubychatAlan.ac" : "rubychatAlan.katil") : rubychatUye ? "rubychatAlan.acOda" : "rubychatAlan.katilOda")}</span></span>
          {#if alanKatiliyor}<span class="yuklenme"></span>{:else}<Ikon ad="sagOk" boyut={20} />{/if}
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => baglantiAc(DEPO)}>
          <span class="ay-simge"><Ikon ad="baglanti" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("ayar.github")}</strong><span>github.com/Shuraimr/rubychat</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        <button type="button" class="ay-satir dugme" data-dalga onclick={() => baglantiAc(`${DEPO}/issues`)}>
          <span class="ay-simge"><Ikon ad="bilgi" boyut={20} /></span>
          <span class="ay-metin"><strong>{t("hakkinda.sorun")}</strong><span>{t("hakkinda.sorunAlt")}</span></span>
          <Ikon ad="sagOk" boyut={20} />
        </button>
        {#if olcum.hazir !== null || olcum.soguk !== null}
          <div class="ay-satir">
            <span class="ay-simge"><Ikon ad="saat" boyut={20} /></span>
            <span class="ay-metin"><strong>{t("ayar.odaAcilisi")}</strong><span>{t("ayar.odaAcilisiAlt", { hazir: olcum.hazir ?? "–", soguk: olcum.soguk ?? "–" })}</span></span>
          </div>
        {/if}
      </div>
    </section>

    <section class="ay-bolum">
      <h2>{t("ayar.lisanslar")}</h2>
      <!-- One line per work: what it is, and its licence · Her eser bir satır: ne olduğu ve lisansı -->
      <div class="ay-kart">
        {#each ESERLER as e (e.ad)}
          <button type="button" class="ay-satir dugme eser" data-dalga onclick={() => ("dosya" in e ? void lisansYukle(e.dosya, e.ad) : baglantiAc(e.adres))}>
            <span class="ay-metin"><strong>{e.ad}</strong><span>{t(e.ne)}</span></span>
            <span class="tur">{e.tur}</span>
          </button>
        {/each}
      </div>
      <p class="ay-not">{t("hakkinda.lisansNot")}</p>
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
  .lisans-satir { height: 12px; border-radius: var(--kose-0); }
  .ay-bolum { align-self: start; }
  .ust { display: grid; justify-items: center; gap: 4px; text-align: center; padding-top: 8px; }
  .ust h2 { font-size: 1.5rem; }
  .maskot-dugme { position: relative; isolation: isolate; border-radius: calc(2rem * var(--kose-oran)); line-height: 0; }
  /* Under the keyboard ring · Klavye halkasının altında */
  .maskot-dugme .zipla { position: relative; z-index: -1; }
  .sevindi .zipla { display: inline-block; animation: zipla var(--sure-yay-uzun) var(--egri-yay); }
  @keyframes zipla { from { transform: translateY(6px) scale(.94); } }
  .soz p { position: relative; margin: 6px 0 8px; padding: .625rem 1rem; max-width: 20rem; border-radius: var(--kose-3); background: var(--ton); color: var(--ton-ustu); font-size: .9375rem; font-weight: 600; line-height: 1.4; animation: soz-gel var(--sure-orta) var(--egri-cikis); }
  /* Its point looks up at the mascot · Ucu maskota bakar */
  .soz p::before { content: ""; position: absolute; top: -5px; left: calc(50% - 6px); width: 12px; height: 12px; border-radius: 3px; background: inherit; transform: rotate(45deg); }
  @keyframes soz-gel { from { opacity: 0; transform: translateY(-6px); } }
  .surum { margin-top: 8px; padding: .125rem .625rem; border: 1px solid var(--kenar); border-radius: var(--kose-3); color: var(--yazi-2); font-size: .8125rem; font-variant-numeric: tabular-nums; }
  .eser .tur { flex: none; color: var(--yazi-2); font-family: var(--mono-tipi); font-size: .75rem; }
</style>
