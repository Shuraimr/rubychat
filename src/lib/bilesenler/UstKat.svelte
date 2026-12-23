<!--
  Draws cards, menus and their curtains at the top of the window instead of inside the column that opened them. A column that is still sliding in, or
  has a container query, keeps everything inside it to itself: the card then lay UNDER the open chat and was cut at the column's edge (user, 2026-12-24).
  Kartları, menüleri ve perdelerini, onları açan sütunun içinde değil pencerenin en üstünde çizer. Hâlâ kayarak gelen ya da kapsayıcı sorgusu olan bir
  sütun içindekini kendine saklar: kart açık sohbetin ALTINDA kalıyor, sütunun kenarında kesiliyordu (kullanıcı, 2026-12-24).
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();

  /** Sheets stand at 31; only what is higher (photo viewer, call screen, notification panel) keeps its own cards inside.
   *  Alt sayfalar 31'dedir; yalnızca daha yüksekte duran (resim izleyici, arama ekranı, bildirim paneli) kendi kartını içinde tutar. */
  const SAYFA_KATI = 31;

  // The marker stands BEFORE the cards so that they are moved before their opening motion measures them.
  // İşaret kartlardan ÖNCE durur; böylece kartlar açılış hareketi onları ölçmeden taşınmış olur.
  function tasi(isaret: HTMLElement) {
    const kat = isaret.nextElementSibling as HTMLElement;
    let hedef: Element = document.body;
    for (let e = isaret.parentElement; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.position !== "static" && Number(s.zIndex) > SAYFA_KATI) hedef = e;
    }
    hedef.append(kat);
    return { destroy: () => kat.remove() };
  }
</script>

<div class="yuva"><i hidden use:tasi></i><div class="kat">{@render children()}</div></div>

<style>
  .yuva, .kat { display: contents; }
</style>
