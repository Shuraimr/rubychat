<!--
  "Leave the room / space?" with what leaving would cost here: nobody left inside, no admin left, or no way back without an invitation.
  The room is asked for it first, but the question never waits for the answer.
  "Odadan / alandan ayrıl?" ve ayrılmanın burada neye mal olacağı: içeride kimsenin kalmaması, yöneticisiz kalması ya da davetsiz dönülememesi.
  Önce odaya sorulur ama soru yanıtı beklemez.
-->
<script lang="ts">
  import { ayrilmaBilgisi } from "../api/komutlar";
  import type { AyrilmaBilgisi } from "../api/tipler";
  import { t } from "../i18n";
  import SilOnay from "./SilOnay.svelte";

  let { odaId, alan = false, onay, onkapat }: { odaId: string; alan?: boolean; onay: () => void; onkapat: () => void } = $props();

  /** A quick answer opens together with the sheet, so its buttons do not move under the finger. · Çabuk gelen yanıt sayfayla birlikte açılır; düğmeler parmağın altında kaymaz. */
  const EN_COK = 250;
  let bilgi = $state<AyrilmaBilgisi | null>(null);
  let acik = $state(false);
  $effect(() => {
    let gecerli = true;
    const z = setTimeout(() => (acik = true), EN_COK);
    ayrilmaBilgisi(odaId)
      .then((b) => gecerli && (bilgi = b))
      .catch(() => {})
      .finally(() => gecerli && (acik = true));
    return () => {
      gecerli = false;
      clearTimeout(z);
    };
  });

  const uyari = $derived(!bilgi ? undefined : bilgi.sonKisi ? t("ayril.sonKisi") : bilgi.tekYonetici ? t("ayril.tekYonetici") : bilgi.davetle ? t("ayril.davetle") : undefined);
</script>

{#if acik}
  <SilOnay baslik={t(alan ? "alanYonet.alandanAyril" : "bilgi.ayril")} metin={t(alan ? "alanYonet.alandanAyrilOnay" : "bilgi.ayrilOnay")} {uyari} eylem={t("bilgi.ayrilEvet")} {onay} {onkapat} />
{/if}
