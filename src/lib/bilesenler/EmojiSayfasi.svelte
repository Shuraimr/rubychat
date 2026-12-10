<!--
  Reaction picker: full emoji panel (search + categories + recently used) inside AltSayfa.
  Phone: bottom sheet that shrinks cleanly above the on-screen keyboard (`--gorunen-yukseklik`).
  Desktop: anchored popover card sized to the available viewport room so it never overflows or double-scrolls.
  Tepki seçici: AltSayfa içinde tam emoji paneli (arama + kategoriler + son kullanılanlar).
  Telefon: ekran klavyesinin üstünde temizce daralan alt sayfa (`--gorunen-yukseklik`).
  Masaüstü: kullanılabilir ekran alanına göre boyutlanan açılır kart; taşmaz ve çift kaydırma oluşturmaz.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { t } from "../i18n";
  import AltSayfa from "./AltSayfa.svelte";
  import EmojiPaneli from "./EmojiPaneli.svelte";

  let {
    ekle,
    onkapat,
    capa = null,
    benim,
  }: {
    ekle: (emoji: string) => void;
    onkapat: () => void;
    capa?: DOMRect | null;
    benim?: Set<string>;
  } = $props();

  let ekranH = $state(typeof window !== "undefined" ? window.innerHeight : 800);
  onMount(() => {
    const yenile = () => (ekranH = window.innerHeight);
    window.addEventListener("resize", yenile);
    return () => window.removeEventListener("resize", yenile);
  });

  // Fit inside AltSayfa's desktop popover max-height without forcing a second scrollbar.
  // Masaüstü açılır kartının en büyük yüksekliğine sığ; ikinci kaydırma çubuğu çıkmasın.
  const masaustuYuk = $derived.by(() => {
    if (!gezinme.genis) return undefined;
    if (!capa) return Math.max(220, Math.min(384, ekranH - 160));
    const altBosluk = ekranH - capa.bottom - 16;
    const ustBosluk = capa.top - 16;
    const secilen = altBosluk >= 320 || altBosluk >= ustBosluk ? altBosluk : ustBosluk;
    return Math.max(200, Math.min(368, secilen - 84, ekranH - 120));
  });
</script>

<AltSayfa baslik={t("tepki.sec")} {capa} {onkapat}>
  <div class="govde" style:height={masaustuYuk ? `${masaustuYuk}px` : undefined}>
    <EmojiPaneli tepki {benim} {ekle} />
  </div>
</AltSayfa>

<style>
  /* Phone: follows --gorunen-yukseklik so opening the search keyboard keeps results above the keyboard. */
  /* Telefon: --gorunen-yukseklik değerini izler; arama klavyesi açılınca sonuçlar klavyenin üstünde kalır. */
  .govde {
    height: min(24rem, calc(var(--gorunen-yukseklik, 100vh) - 9rem));
    min-height: 11.5rem;
    margin: 0 -12px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: hidden;
  }
</style>
