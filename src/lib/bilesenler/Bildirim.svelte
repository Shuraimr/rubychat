<!--
  Toast (design section 8): sits above the fixed bottom bars (--alt-yer), 4 s, Material snackbar: grows up from the bottom, fades out.
  Kind icon on the left (info / done / error) and an optional action on the right.
  Bildirim (tasarım bölüm 8): sabit alt çubukların (--alt-yer) üstünde durur, 4 sn, Material snackbar: alttan büyüyerek gelir, solarak gider.
  Solda tür simgesi (bilgi / tamam / hata), sağda isteğe bağlı eylem.
-->
<script lang="ts">
  import { altYer } from "../alt-yer";
  import { bildirimCik, bildirimGir } from "../gecis";
  import { bildirim } from "../durum/bildirim.svelte";
  import Ikon from "./Ikon.svelte";

  // A toast replaced by a newer one leaves at once: fading the old one out in the very spot the new one grows into drew two toasts
  // over each other for a moment (the "rough" opening). Only the last toast fades out normally. Its number is written on the node when
  // it enters, because transition params are read lazily (at exit time they would already be the new toast's).
  // Yenisiyle değiştirilen bildirim hemen gider: eskisini yenisinin büyüdüğü yerde soldurmak bir an iki bildirimi üst üste çiziyordu
  // ("kaba" açılış). Yalnızca son bildirim normal şekilde solar. Sırası girerken düğüme yazılır; geçiş parametreleri geç okunur
  // (çıkış anında yeni bildirimin olurdu).
  function giris(node: Element) {
    (node as HTMLElement).dataset.sira = String(bildirim.sira);
    return bildirimGir(node);
  }
  function cikis(node: Element) {
    return bildirim.metin && String(bildirim.sira) !== (node as HTMLElement).dataset.sira ? { duration: 0 } : bildirimCik(node);
  }
</script>

{#if bildirim.metin}{#key bildirim.sira}
  <div class="bildirim {bildirim.tur}" use:altYer role="status" in:giris|global out:cikis|global>
    <span class="simge"><Ikon ad={bildirim.tur === "tamam" ? "onay" : bildirim.tur === "hata" ? "uyari" : "bilgi"} boyut={20} /></span>
    <span class="metin">{bildirim.metin}</span>
    {#if bildirim.eylem}
      <button class="eylem" onclick={() => { bildirim.eylem?.calistir(); bildirim.kapat(); }}>{bildirim.eylem.etiket}</button>
    {/if}
  </div>
{/key}{/if}

<style>
  /* Inverse surface, like a Material snackbar: it must read as "above the app" in both themes. · Ters yüzey, Material snackbar gibi: iki temada da "uygulamanın üstünde" okunmalı. */
  .bildirim {
    position: fixed; left: 1rem; right: 1rem; z-index: 50; transform-origin: 50% 100%;
    /* The bars already include the safe area; only with no bar does the toast need it itself.
       Çubuklar güvenli alanı zaten içerir; çubuk yokken bildirim onu kendisi ister. */
    bottom: calc(max(var(--alt-yer), env(safe-area-inset-bottom)) + 12px);
    max-width: 26rem; min-height: 3.25rem; margin: 0 auto; padding: .25rem .5rem .25rem 1rem; border-radius: var(--kose-3);
    display: flex; align-items: center; gap: .75rem; background: var(--yazi); color: var(--zemin); box-shadow: var(--kat-2); font-size: .875rem;
  }
  .simge { display: inline-flex; flex: none; opacity: .75; }
  .metin { flex: 1; min-width: 0; padding: .625rem 0; line-height: 1.35; max-height: 6.5rem; overflow-y: auto; }
  .eylem { flex: none; max-width: 45%; min-height: 2.75rem; padding: 0 .75rem; border-radius: var(--kose-2); font-weight: 700; text-decoration: underline; text-underline-offset: 3px; }
</style>
