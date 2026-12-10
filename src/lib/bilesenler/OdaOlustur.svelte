<!--
  "Grup oluştur" / "Alan oluştur" / "Adresle odaya katıl" sheet: one field, one button, full validation and inline error recovery.
  "Grup oluştur" / "Alan oluştur" / "Adresle odaya katıl" sayfası: tek alan, tek düğme, eksiksiz doğrulama ve satır içi hata kurtarma.
-->
<script lang="ts">
  import { onDestroy } from "svelte";
  import { alanaKatil, odaOlustur } from "../api/komutlar";
  import { alanlar } from "../durum/alanlar.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { istekAc } from "../durum/istekler.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import { hataCoz, zamanAsimli, type FormHata } from "./BosDurum.svelte";
  import Ikon from "./Ikon.svelte";

  const MAKS_AD = 255;

  let {
    tur,
    onkapat,
    gomulu = false,
  }: {
    tur: "grup" | "alan" | "katil";
    onkapat: () => void;
    /** Render only the form body without AltSayfa (used inside the desktop New menu card) · AltSayfa olmadan yalnızca form gövdesini çizer (masaüstü Yeni menüsü kartı içinde kullanılır) */
    gomulu?: boolean;
  } = $props();

  let deger = $state("");
  let mesgul = $state(false);
  let alanHatasi = $state<string | null>(null);
  let islemHatasi = $state<FormHata | null>(null);
  let kapandi = false;

  onDestroy(() => {
    kapandi = true;
  });

  function dogrula(ham: string): string | null {
    const d = ham.trim();
    if (tur === "katil") {
      if (!d) return t("ayarlar.hataAdresBos");
      if (!d.startsWith("#") && !d.startsWith("!")) return t("ayarlar.hataAdresBaslangic");
      if (/\s/.test(d)) return t("dock.adresGecersiz");
      if (!/^[#!][^:\s]+:[^\s]+$/.test(d)) return t("ayarlar.hataAdresSunucu");
      return null;
    }
    if (!d) return t("dock.adBos");
    if (d.length > MAKS_AD) return t("ayarlar.hataAdUzun", { n: MAKS_AD });
    return null;
  }

  async function calistir() {
    if (mesgul) return;
    const d = deger.trim();
    const dogrulama = dogrula(deger);
    alanHatasi = dogrulama;
    islemHatasi = null;
    if (dogrulama) return;

    mesgul = true;
    try {
      // A room id needs a server to ask; an alias carries its own. · Oda kimliği sorulacak bir sunucu ister; takma ad kendininkini taşır.
      const via = d.startsWith("!") && d.includes(":") ? [d.slice(d.indexOf(":") + 1)] : [];
      const id = await zamanAsimli(tur === "katil" ? alanaKatil(d, via) : odaOlustur(d, tur === "alan"));
      if (kapandi) return;
      onkapat();
      if (tur === "alan") {
        gezinme.sekmeSec("alanlar");
        alanlar.ac(id, d);
      } else gezinme.odaAc(id);
    } catch (err) {
      if (kapandi) return;
      // Not open to everyone: offer to ask for permission. · Herkese açık değil: izin istemeyi öner.
      if (tur === "katil" && (err as { tur?: string })?.tur === "giris") {
        onkapat();
        istekAc({ kimlik: d, ad: d, via: d.startsWith("!") && d.includes(":") ? [d.slice(d.indexOf(":") + 1)] : [] });
        return;
      }
      islemHatasi = hataCoz(err);
    } finally {
      mesgul = false;
    }
  }

  function gonder(e: SubmitEvent) {
    e.preventDefault();
    void calistir();
  }
</script>

{#snippet govde()}
  <form class="form" onsubmit={gonder} novalidate>
    <p class="alt">{t(`dock.${tur}Alt`)}</p>
    <label class="alan">
      <span class="alan-ust">
        <span class="etiket">{tur === "katil" ? t("dock.adres") : t("dock.ad")}</span>
        {#if tur !== "katil" && deger.trim().length > 200}
          <span class="alan-sayac" class:sinir={deger.trim().length > MAKS_AD}>{deger.trim().length}/{MAKS_AD}</span>
        {/if}
      </span>
      <span class="alan-kutu" class:hatali={!!alanHatasi || !!islemHatasi}>
        <input
          bind:value={deger}
          disabled={mesgul}
          placeholder={tur === "katil" ? t("dock.adresYer") : ""}
          autocapitalize={tur === "katil" ? "off" : "sentences"}
          autocomplete="off"
          spellcheck="false"
          oninput={() => { alanHatasi = null; islemHatasi = null; }}
        />
      </span>
      {#if alanHatasi}
        <span class="alan-hata" role="alert"><Ikon ad="uyari" boyut={16} /><span>{alanHatasi}</span></span>
      {/if}
    </label>

    {#if islemHatasi}
      <div class="alan-hata-kutu" role="alert">
        <!-- No separate "Try again" here: the main button right below does exactly that, so it would be the same action twice.
             Burada ayrıca "Yeniden dene" yok: hemen alttaki ana düğme tam olarak bunu yapar, aynı eylem iki kez dururdu. -->
        <span class="alan-hata-metin"><Ikon ad="uyari" boyut={16} /><span>{islemHatasi.metin}</span></span>
      </div>
    {/if}

    <button class="buton birincil" type="submit" disabled={mesgul}>
      {#if mesgul}<span class="yuklenme"></span>{/if}
      {tur === "katil" ? t("dock.katilEylem") : t("dock.olustur")}
    </button>
  </form>
{/snippet}

{#if gomulu}
  {@render govde()}
{:else}
  <AltSayfa baslik={t(`dock.${tur}`)} {onkapat}>
    {@render govde()}
  </AltSayfa>
{/if}

<style>
  .form { display: grid; gap: 16px; }
  .alt { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); }
</style>
