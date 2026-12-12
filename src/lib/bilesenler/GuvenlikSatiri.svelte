<!--
  One row of the Security card / setup sheet (design section 12d): a neutral 40px round icon (matching .ay-simge), title, short help,
  a status chip and an optional action button underneath. Chip colours carry the status: done = green, waiting = yellow, neutral = grey.
  Güvenlik kartının / kurulum sayfasının bir satırı (tasarım bölüm 12d): nötr 40px yuvarlak simge (.ay-simge ile uyumlu), başlık,
  kısa yardım, durum çipi ve altında isteğe bağlı eylem düğmesi. Durumu çip renkleri taşır: tamam = yeşil, bekliyor = sarı, nötr = gri.
-->
<script lang="ts">
  import Ikon from "./Ikon.svelte";

  let {
    baslik,
    alt,
    durum,
    ton,
    eylem,
    onEylem,
    eylemKilitli = false,
  }: {
    baslik: string;
    alt?: string;
    durum: string;
    ton: "tamam" | "bekliyor" | "notr";
    eylem?: string;
    onEylem?: () => void;
    eylemKilitli?: boolean;
  } = $props();
</script>

<div class="satir">
  <div class="ust">
    <span class="ay-simge">
      <Ikon ad={ton === "tamam" ? "onay" : ton === "bekliyor" ? "uyari" : "bilgi"} boyut={20} />
    </span>
    <div class="ay-metin"><strong>{baslik}</strong>{#if alt}<span>{alt}</span>{/if}</div>
    <span class="cip {ton}">{durum}</span>
  </div>
  {#if eylem && onEylem}
    <button type="button" class="buton tonlu" onclick={onEylem} disabled={eylemKilitli}>{eylem}</button>
  {/if}
</div>

<style>
  .satir { display: grid; gap: .75rem; padding: .75rem 1rem; min-height: 4.25rem; align-content: center; }
  .ust { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; }
  .ust > .ay-metin { flex: 1 1 9rem; min-width: 0; display: grid; gap: .125rem; }
  .ust > .ay-metin strong { font-size: 1rem; font-weight: 500; line-height: 1.3; overflow-wrap: anywhere; }
  .ust > .ay-metin span { font-size: .8125rem; line-height: 1.35; color: var(--yazi-2); overflow-wrap: anywhere; }
</style>
