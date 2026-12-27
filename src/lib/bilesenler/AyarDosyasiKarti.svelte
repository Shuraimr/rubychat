<!--
  "Settings file" at the end of Görünüm › Gelişmiş: make config.toml or open its folder, how many settings come from it, and which lines are wrong.
  Only for those who look for it: nothing else in the app points here until there is a file.
  Görünüm › Gelişmiş'in sonundaki "Ayar dosyası": config.toml'u oluştur ya da klasörünü aç, kaç ayarın ondan geldiği ve hangi satırların yanlış
  olduğu. Yalnızca arayanlar için: dosya olana dek uygulamada buraya işaret eden başka bir şey yok.
-->
<script lang="ts">
  import { ayarDosyasi, DOSYA, hataMetni } from "../durum/ayarDosyasi.svelte";
  import { bildirim } from "../durum/bildirim.svelte";
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let mesgul = $state(false);
  async function olustur() {
    mesgul = true;
    await ayarDosyasi.olustur().catch(() => bildirim.goster(t("hata.diger"), 4000, { tur: "hata" }));
    mesgul = false;
  }
  const durum = $derived(
    ayarDosyasi.okunamadi ? t("ayarDosyasi.okunamadi") : !ayarDosyasi.acik ? t("ayarDosyasi.yokAlt") : ayarDosyasi.sayi ? t("ayarDosyasi.sayi", { n: ayarDosyasi.sayi }) : t("ayarDosyasi.sifir"),
  );
</script>

{#if ayarDosyasi.yol}
  <section class="ay-bolum ay-tam">
    <h2>{t("ayarDosyasi.baslik")}</h2>
    <div class="ay-kart">
      <div class="ay-satir">
        <span class="ay-simge notr"><Ikon ad="dosya" boyut={20} /></span>
        <span class="ay-metin"><strong>{DOSYA}</strong><span>{durum}</span></span>
        {#if ayarDosyasi.acik || ayarDosyasi.okunamadi}
          <button type="button" class="buton cizgili kucuk" onclick={() => void ayarDosyasi.goster()}>{t("ayarDosyasi.goster")}</button>
        {:else}
          <button type="button" class="buton cizgili kucuk" disabled={mesgul} onclick={olustur}>{t("ayarDosyasi.olustur")}</button>
        {/if}
      </div>
      {#each ayarDosyasi.hatalar as h, i (i)}
        <div class="ay-satir hata">
          <span class="yer mono">{h.dosya === DOSYA ? "" : `${h.dosya}, `}{t("ayarDosyasi.satir", { n: h.satir })}</span>
          <span class="ne">{hataMetni(h)}</span>
        </div>
      {/each}
    </div>
    {#if ayarDosyasi.acik || ayarDosyasi.okunamadi}<p class="ay-not yol">{ayarDosyasi.yol}</p>{/if}
  </section>
{/if}

<style>
  .hata { flex-wrap: wrap; gap: .125rem .75rem; min-height: 0; padding-block: .625rem; font-size: .875rem; line-height: 1.4; }
  .yer { flex: none; color: var(--hata); font-size: .8125rem; }
  .ne { flex: 1 1 14rem; min-width: 0; overflow-wrap: anywhere; }
  /* To be copied into a terminal · Terminale kopyalanabilsin */
  .yol { user-select: text; overflow-wrap: anywhere; }
</style>
