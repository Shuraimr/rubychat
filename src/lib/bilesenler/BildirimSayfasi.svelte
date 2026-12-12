<!--
  Per-room notification mode sheet (Figma 10 · 42:585): All messages / Mentions only / Muted, with timed-mute duration chips
  (1 hour, 8 hours, 1 day, Until I turn it on). Saves immediately on selection; shows a small spinner in the selected row while
  saving and rolls back with a toast on error. Uses AltSayfa (bottom sheet on phones, anchored popover / dialog on wide screens).
  Oda başına bildirim modu sayfası (Figma 10 · 42:585): Tüm mesajlar / Yalnızca bahsedilince / Sessiz ve süreli sessiz çipleri
  (1 saat, 8 saat, 1 gün, Ben açana dek). Seçim anında kaydedilir; kaydederken seçili satırda küçük yüklenme gösterir, hata olursa
  önceki seçime döner ve bildirim gösterir. AltSayfa kalıbını kullanır (telefonda alttan, geniş ekranda kendi davranışı).
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { odaBildirimModu, odaBildirimModuYaz } from "../api/komutlar";
  import type { Hata, OdaBildirimModAdi, OdaBildirimModu } from "../api/tipler";
  import { bildirim } from "../durum/bildirim.svelte";
  import { odaBildirimOnbellekOku, odaBildirimOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { t, type Anahtar as I18nAnahtar } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";

  type SureSecenegi = 60 | 480 | 1440 | null;

  let {
    odaId,
    baslangic = null,
    ondegisti,
    onkapat,
  }: {
    odaId: string;
    /** Optional initial value already loaded by OdaBilgisi · OdaBilgisi'nin önceden yüklediği isteğe bağlı başlangıç değeri */
    baslangic?: OdaBildirimModu | null;
    /** Notifies the parent as soon as a change is saved · Değişiklik kaydedilir kaydedilmez üst bileşene bildirir */
    ondegisti?: (durum: OdaBildirimModu) => void;
    onkapat: () => void;
  } = $props();

  const buOda = untrack(() => odaId);
  const ilkDurum = untrack(() => baslangic ?? odaBildirimOnbellekOku(buOda));

  function suredenChipTahmini(d: OdaBildirimModu | null): SureSecenegi {
    if (!d || d.mod !== "sessiz" || d.sessizBitis === null) return null;
    const kalanDk = (d.sessizBitis - Date.now()) / 60_000;
    if (kalanDk <= 0) return null;
    if (kalanDk <= 65) return 60;
    if (kalanDk <= 485) return 480;
    return 1440;
  }

  let durum = $state<OdaBildirimModu | null>(ilkDurum);
  let seciliMod = $state<OdaBildirimModAdi>(ilkDurum?.mod ?? "tum");
  let seciliSure = $state<SureSecenegi>(suredenChipTahmini(ilkDurum));
  let yukleniyor = $state(ilkDurum === null);
  let pariltiGoster = $state(false);
  let kaydediliyorMod = $state<OdaBildirimModAdi | null>(null);

  let pariltiZamanlayici: ReturnType<typeof setTimeout> | null = null;
  let acik = true;

  const hataMetni = (e: unknown) => {
    const err = e as Hata | undefined;
    return err?.tur && err.tur !== "diger" ? t(`hata.${err.tur}` as I18nAnahtar) : err?.mesaj || t("hata.diger");
  };

  function pariltiyiTemizle() {
    if (pariltiZamanlayici !== null) {
      clearTimeout(pariltiZamanlayici);
      pariltiZamanlayici = null;
    }
    pariltiGoster = false;
  }

  function sessizAltMetni(): string {
    const bitis = durum?.mod === "sessiz" ? durum.sessizBitis : null;
    if (bitis !== null && bitis > Date.now()) {
      const d = new Date(bitis);
      const saat = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      const simdi = new Date();
      const yarin = d.getFullYear() !== simdi.getFullYear() || d.getMonth() !== simdi.getMonth() || d.getDate() !== simdi.getDate();
      return yarin ? t("odaBilgi.bildirimSessizYarin", { saat }) : t("odaBilgi.bildirimSessizBitis", { saat });
    }
    return t("odaBilgi.bildirimSessizAlt");
  }

  const modSecenekleri: { mod: OdaBildirimModAdi; baslik: I18nAnahtar; alt: I18nAnahtar }[] = [
    { mod: "tum", baslik: "odaBilgi.bildirimTum", alt: "odaBilgi.bildirimTumAlt" },
    { mod: "bahsetme", baslik: "odaBilgi.bildirimBahsetme", alt: "odaBilgi.bildirimBahsetmeAlt" },
    { mod: "sessiz", baslik: "odaBilgi.bildirimSessiz", alt: "odaBilgi.bildirimSessizAlt" },
  ];

  const sureSecenekleri: { dk: SureSecenegi; anahtar: I18nAnahtar }[] = [
    { dk: 60, anahtar: "odaBilgi.bildirimSure1s" },
    { dk: 480, anahtar: "odaBilgi.bildirimSure8s" },
    { dk: 1440, anahtar: "odaBilgi.bildirimSure1g" },
    { dk: null, anahtar: "odaBilgi.bildirimSureKalici" },
  ];

  onMount(() => {
    if (yukleniyor) {
      // Delay the skeleton 400ms so fast local reads never flash shimmer rows.
      // Hızlı yerel okumalarda parıltı yanıp sönmesin diye iskeleti 400 ms geciktir.
      pariltiZamanlayici = setTimeout(() => {
        if (yukleniyor) pariltiGoster = true;
      }, 400);
    }
    void (async () => {
      try {
        const gelen = await odaBildirimModu(buOda);
        odaBildirimOnbellekYaz(buOda, gelen);
        if (!acik || kaydediliyorMod !== null) return;
        durum = gelen;
        seciliMod = gelen.mod;
        seciliSure = suredenChipTahmini(gelen);
        ondegisti?.(gelen);
      } catch (e) {
        if (acik && !durum) {
          bildirim.goster(hataMetni(e), 4500, { tur: "hata" });
        }
      } finally {
        if (acik) {
          yukleniyor = false;
          pariltiyiTemizle();
        }
      }
    })();
  });

  onDestroy(() => {
    acik = false;
    pariltiyiTemizle();
  });

  async function kaydet(hedefMod: OdaBildirimModAdi, hedefSure: SureSecenegi) {
    if (kaydediliyorMod !== null) return;
    const oncekiDurum = durum;
    const oncekiMod = seciliMod;
    const oncekiSure = seciliSure;

    // Optimistic update so the radio and chip respond immediately; roll back on error.
    // Radyo ve çip anında tepki versin diye iyimser güncelle; hata olursa geri al.
    seciliMod = hedefMod;
    seciliSure = hedefMod === "sessiz" ? hedefSure : null;
    kaydediliyorMod = hedefMod;

    try {
      const sonuc = await odaBildirimModuYaz(buOda, hedefMod, hedefMod === "sessiz" ? hedefSure : null);
      odaBildirimOnbellekYaz(buOda, sonuc);
      if (!acik) return;
      durum = sonuc;
      seciliMod = sonuc.mod;
      seciliSure = sonuc.mod === "sessiz" ? hedefSure : null;
      ondegisti?.(sonuc);
    } catch (e) {
      if (!acik) return;
      durum = oncekiDurum;
      seciliMod = oncekiMod;
      seciliSure = oncekiSure;
      bildirim.goster(hataMetni(e), 4500, { tur: "hata" });
    } finally {
      if (acik) kaydediliyorMod = null;
    }
  }

  function modSec(hedef: OdaBildirimModAdi) {
    if (hedef === seciliMod && durum?.mod === hedef) return;
    // Switching to "Muted" defaults to "Until I turn it on" (sure = null).
    // "Sessiz"e geçerken varsayılan süre "Ben açana dek"tir (sure = null).
    void kaydet(hedef, null);
  }

  function sureSec(dk: SureSecenegi) {
    if (dk === null && seciliSure === null && durum?.mod === "sessiz" && durum.sessizBitis === null) return;
    void kaydet("sessiz", dk);
  }
</script>

<AltSayfa baslik={t("odaBilgi.bildirimler")} {onkapat}>
  <p class="aciklama">{t("odaBilgi.bildirimAciklama")}</p>

  {#if yukleniyor && !durum}
    {#if pariltiGoster}
      <div class="iskelet-liste" aria-busy="true">
        {#each [0, 1, 2] as n (n)}
          <div class="iskelet-satir">
            <span class="iskelet-daire parilti"></span>
            <span class="iskelet-metin">
              <span class="iskelet-cubuk parilti"></span>
              <span class="iskelet-cubuk kisa parilti"></span>
            </span>
          </div>
        {/each}
      </div>
    {:else}
      <div class="iskelet-yer" aria-busy="true"></div>
    {/if}
  {:else}
    <div class="grup">
      <div class="secenekler" role="radiogroup" aria-label={t("odaBilgi.bildirimler")}>
        {#each modSecenekleri as o (o.mod)}
          <button
            type="button"
            class="satir"
            role="radio"
            aria-checked={seciliMod === o.mod}
            disabled={kaydediliyorMod !== null}
            data-dalga
            onclick={() => modSec(o.mod)}
          >
            <span class="radyo" class:secili={seciliMod === o.mod} aria-hidden="true"></span>
            <span class="metin">
              <strong>{t(o.baslik)}</strong>
              <span>{o.mod === "sessiz" ? sessizAltMetni() : t(o.alt)}</span>
            </span>
            {#if kaydediliyorMod === o.mod}
              <span class="yuklenme kucuk" aria-hidden="true"></span>
            {/if}
          </button>
        {/each}
      </div>

      {#if seciliMod === "sessiz"}
        <div class="cipler" role="radiogroup" aria-label={t("odaBilgi.bildirimSureGrup")}>
          {#each sureSecenekleri as s (s.anahtar)}
            <button
              type="button"
              class="sure-cip"
              class:secili={seciliSure === s.dk}
              role="radio"
              aria-checked={seciliSure === s.dk}
              disabled={kaydediliyorMod !== null}
              onclick={() => sureSec(s.dk)}
            >
              <span class="cip-ic">{t(s.anahtar)}</span>
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</AltSayfa>

<style>
  .aciklama {
    margin: -6px 0 0;
    font-size: 0.8125rem;
    line-height: 1.4;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }

  .grup {
    display: grid;
    gap: 4px;
    min-width: 0;
  }

  .secenekler {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .satir {
    width: 100%;
    min-height: 56px;
    min-width: 0;
    padding: 10px 8px;
    border-radius: 14px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 14px;
    text-align: left;
    color: var(--yazi);
    background: transparent;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .satir:hover:not(:disabled) {
      background: var(--yuzey-2);
    }
  }
  .satir:active:not(:disabled) {
    background: var(--yuzey-3);
  }
  .satir:disabled {
    cursor: default;
  }

  .radyo {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    border: 2px solid var(--kenar);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    transition: border-color var(--sure-hizli) var(--egri-cikis);
  }
  .radyo.secili {
    border-color: var(--vurgu);
  }
  .radyo.secili::after {
    content: "";
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--vurgu);
  }

  .metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 2px;
  }
  .metin strong {
    font-size: 0.9375rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--yazi);
    overflow-wrap: anywhere;
  }
  .metin span {
    font-size: 0.8125rem;
    line-height: 1.35;
    color: var(--yazi-2);
    overflow-wrap: anywhere;
  }

  .kucuk {
    flex: none;
    width: 16px;
    height: 16px;
    color: var(--yazi-2);
  }

  /* 44px touch target around a 36px visible pill so chips stay easy to tap without growing tall. */
  /* Çiplerin dokunması kolay olsun ama görsel olarak şişmesin diye 36px görünür hapın çevresinde 44px dokunma hedefi. */
  .cipler {
    display: flex;
    flex-wrap: wrap;
    gap: 0 8px;
    padding: 0 8px 4px 42px;
    min-width: 0;
    max-width: 100%;
    box-sizing: border-box;
  }
  .sure-cip {
    min-height: 44px;
    min-width: 44px;
    padding: 4px 0;
    background: transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sure-cip:disabled {
    opacity: 0.65;
    cursor: default;
  }
  .cip-ic {
    height: 36px;
    padding: 0 14px;
    border-radius: 18px;
    background: var(--yuzey-3);
    border: 1.5px solid transparent;
    color: var(--yazi);
    font-size: 0.875rem;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    white-space: nowrap;
    box-sizing: border-box;
    transition: border-color var(--sure-hizli) var(--egri-cikis);
  }
  .sure-cip.secili .cip-ic {
    border-color: var(--vurgu);
  }

  .iskelet-liste {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .iskelet-yer {
    min-height: 176px;
  }
  .iskelet-satir {
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 10px 0;
  }
  .iskelet-daire {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
  }
  .iskelet-metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 8px;
  }
  .iskelet-cubuk {
    display: block;
    height: 14px;
    width: 55%;
    border-radius: 7px;
  }
  .iskelet-cubuk.kisa {
    height: 12px;
    width: 78%;
  }
</style>
