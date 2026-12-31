<!--
  Pinned messages screen opened from Room Info (Figma 10 · 35:3192): lists every pinned message fetched via `sabitMesajlar(odaId)`.
  Tapping a card closes both this screen and Room Info, then jumps straight to that event in the room timeline.
  Oda bilgisinden açılan sabit mesajlar ekranı (Figma 10 · 35:3192): `sabitMesajlar(odaId)` ile gelen tüm sabit mesajları listeler.
  Bir karta dokunmak hem bu ekranı hem oda bilgisini kapatır ve doğrudan zaman çizelgesindeki o olaya atlar.
-->
<script lang="ts">
  import { onDestroy, onMount, untrack } from "svelte";
  import { sabitMesajlar } from "../api/komutlar";
  import type { Hata, SabitMesaj } from "../api/tipler";
  import { mesajaGit } from "../arama-mesaj/atla";
  import Baslik from "../bilesenler/Baslik.svelte";
  import BosDurum from "../bilesenler/BosDurum.svelte";
  import Ikon from "../bilesenler/Ikon.svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { sabitMesajOnbellekOku, sabitMesajOnbellekYaz } from "../durum/odaAyarOnbellek";
  import { zaman } from "../durum/zaman.svelte";
  import { kayCik, kayGir } from "../gecis";
  import { geriKaydir } from "../geriKaydir";
  import { t, type Anahtar as I18nAnahtar } from "../i18n";

  let { odaId, onkapat, onGit }: { odaId: string; onkapat: () => void; onGit: () => void } = $props();
  const buOda = untrack(() => odaId);

  let katman = 0;
  let kenar = $state(false);
  const onbellek = sabitMesajOnbellekOku(buOda);
  let liste = $state<SabitMesaj[]>(onbellek ?? []);
  let yukleniyor = $state(!onbellek);
  let hata = $state<Hata | null>(null);
  let iskeletZamani = $state(false);

  onMount(() => {
    katman = gezinme.katmanAc(() => onkapat());
  });
  onDestroy(() => {
    if (katman) gezinme.katmanBirak(katman);
  });

  // Show shimmer skeletons only after 400 ms so quick loads do not flash.
  // Hızlı yüklemelerde yanıp sönme olmaması için parıltı iskeletini yalnızca 400 ms sonra göster.
  $effect(() => {
    if (!yukleniyor) {
      iskeletZamani = false;
      return;
    }
    const z = setTimeout(() => (iskeletZamani = true), 400);
    return () => clearTimeout(z);
  });

  let istek = 0;
  async function yukle() {
    const bu = ++istek;
    yukleniyor = true;
    hata = null;
    try {
      const sonuc = await sabitMesajlar(buOda);
      sabitMesajOnbellekYaz(buOda, sonuc);
      if (bu === istek) liste = sonuc;
    } catch (e) {
      if (bu === istek) hata = e as Hata;
    } finally {
      if (bu === istek) yukleniyor = false;
    }
  }

  // Re-fetch when the room's pinned event set changes while this layer is open (not on every message).
  // Bu katman açıkken odanın sabit olay kümesi değişirse yeniden getir (her mesajda değil).
  const sabitAnahtar = $derived(zaman.sabitler.join(","));
  $effect(() => {
    sabitAnahtar;
    untrack(() => void yukle());
  });

  function hataMetni(e: Hata): string {
    return e.tur !== "diger" ? t(`hata.${e.tur}` as I18nAnahtar) : e.mesaj || t("hata.diger");
  }

  function git(olayId: string) {
    // Release this layer before closing room info so the back-button stack unwinds cleanly.
    // Geri tuşu yığınının temiz çözülmesi için oda bilgisini kapatmadan önce bu katmanı bırak.
    if (katman) {
      gezinme.katmanBirak(katman);
      katman = -1; // gone, not "never opened" · gitti, "hiç açılmadı" değil
    }
    onGit();
    void mesajaGit(buOda, olayId);
  }
</script>

<div
  class="ekran tus-ortu"
  in:kayGir|global
  out:kayCik|global
  onintrostart={(e) => (katman = gezinme.katmanTazele(katman, () => onkapat(), e))}
  use:geriKaydir={{ etkin: () => gezinme.katmanUstteMi(katman), geri: () => gezinme.katmanKapat(katman) }}
>
  <Baslik baslik={t("odaBilgi.sabitMesajlar")} geri={() => gezinme.katmanKapat(katman)} {kenar} />
  <div class="icerik" onscroll={(e) => (kenar = e.currentTarget.scrollTop > 0)}>
    {#if yukleniyor && liste.length === 0}
      {#if iskeletZamani}
        <div class="liste" aria-hidden="true">
          {#each [0, 1, 2] as i (i)}
            <div class="iskelet-kart parilti"></div>
          {/each}
        </div>
      {/if}
    {:else if hata && liste.length === 0}
      <BosDurum
        maskot="hata"
        baslik={t("odaBilgi.sabitHata")}
        metin={hataMetni(hata)}
        eylem={t("eylem.tekrarDene")}
        onEylem={() => void yukle()}
      />
    {:else if liste.length === 0}
      <BosDurum
        maskot="selam"
        baslik={t("odaBilgi.sabitBosBaslik")}
        metin={t("odaBilgi.sabitBosAlt")}
      />
    {:else}
      <p class="aciklama">{t("odaBilgi.sabitAciklama")}</p>
      <div class="liste">
        {#each liste as m (m.olayId)}
          <button type="button" class="kart" data-dalga onclick={() => git(m.olayId)}>
            <span class="ust">
              <span class="igne" aria-hidden="true"><Ikon ad="sabitle" boyut={16} /></span>
              {#if m.gonderenAd}<span class="gonderen">{m.gonderenAd}</span>{/if}
            </span>
            <span class="metin">{m.metin ?? t("sabit.mesaj")}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .ekran {
    touch-action: pan-y;
    position: absolute;
    inset: 0;
    z-index: 21;
    display: flex;
    flex-direction: column;
    background: var(--zemin);
  }
  /* Scroll inside the flex child so mobile keyboard/viewport resizing never pushes the header off-screen. */
  /* Esnek çocuğun içinde kaydır; mobil klavye/görünüm boyutu değişimi başlığı asla ekran dışına itmez. */
  .icerik {
    flex: 1;
    min-height: 0;
    overflow-y: auto; touch-action: pan-y;
    overflow-x: hidden;
    overscroll-behavior: contain;
    padding: 8px calc(16px + var(--pay-sag)) calc(24px + env(safe-area-inset-bottom)) calc(16px + var(--pay-sol));
    display: grid;
    grid-auto-rows: max-content;
    gap: 12px;
    align-content: start;
  }
  .aciklama {
    margin: 0;
    padding: 0 2px;
    font-size: .8125rem;
    line-height: 1.4;
    color: var(--yazi-2);
  }
  .liste {
    display: grid;
    gap: 10px;
    min-width: 0;
  }
  .kart {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    padding: 12px 14px;
    border-radius: var(--kose-3);
    background: var(--yuzey-2);
    display: grid;
    gap: 6px;
    text-align: left;
    transition: background-color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    .kart:hover { background: var(--uzerine-2); }
  }
  .kart:active { background: var(--basili-2); }
  .ust {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
  }
  .igne {
    flex: none;
    display: inline-flex;
    color: var(--vurgu);
  }
  .gonderen {
    min-width: 0;
    font-size: .875rem;
    font-weight: 600;
    color: var(--vurgu);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .metin {
    font-size: .9375rem;
    line-height: 1.4;
    color: var(--yazi);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
  .iskelet-kart {
    height: 76px;
    border-radius: var(--kose-3);
  }
</style>
