<!--
  Segmented selector (design section 3: "Sistem · Koyu · Açık"). Single choice, >=48px tall segments, arrow-key navigation.
  Bölümlü seçici (tasarım bölüm 3: "Sistem · Koyu · Açık"). Tek seçim, >=48px yüksek bölümler, ok tuşuyla gezinme.
-->
<script lang="ts" generics="T extends string">
  import { titret } from "../dokunma";

  let { secenekler, deger, sec, etiket, kilitli = false }: { secenekler: { id: T; ad: string }[]; deger: T; sec: (id: T) => void; etiket: string; kilitli?: boolean } = $props();

  function klavye(e: KeyboardEvent, i: number) {
    if (kilitli || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    e.preventDefault();
    const sonraki = (i + (e.key === "ArrowRight" ? 1 : -1) + secenekler.length) % secenekler.length;
    titret("tik");
    sec(secenekler[sonraki].id);
    const grup = (e.currentTarget as HTMLElement).closest('[role="radiogroup"]');
    grup?.querySelectorAll<HTMLButtonElement>('[role="radio"]')?.[sonraki]?.focus();
  }
</script>

<div class="secici" role="radiogroup" aria-label={etiket}>
  {#each secenekler as s, i (s.id)}
    <button
      type="button"
      role="radio"
      aria-checked={deger === s.id}
      class:aktif={deger === s.id}
      disabled={kilitli}
      onclick={() => { titret("tik"); sec(s.id); }}
      onkeydown={(e) => klavye(e, i)}
    >{s.ad}</button>
  {/each}
</div>

<style>
  /* One line always: with large text the padding and the size give way before the words do. · Hep tek satır: büyük yazıda sözcüklerden önce boşluk ve boyut küçülür. */
  .secici { display: flex; gap: 2px; border-radius: var(--kose-3); overflow: hidden; }
  button {
    flex: 1 1 auto; min-width: 0; min-height: 3rem; padding: .375rem min(.75rem, 2.4vw);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    border-radius: var(--kose-0); background: var(--yuzey-3);
    font-size: min(.875rem, 3.9vw); line-height: 1.25; color: var(--yazi-2);
    transition: background-color var(--sure-hizli) var(--egri-cikis), color var(--sure-hizli) var(--egri-cikis);
  }
  @media (hover: hover) {
    button:not(.aktif):not(:disabled):hover { background: color-mix(in srgb, var(--yazi) 8%, var(--yuzey-3)); color: var(--yazi); }
  }
  button.aktif { background: var(--vurgu); color: var(--vurgu-ustu); font-weight: 600; border-radius: var(--kose-3); --odak-renk: currentColor; --odak-ic: -4px; }
  button:disabled:not(.aktif) { opacity: .45; }
</style>
