<!--
  Quick reaction popover opened from the keyboard (Ctrl+T): reuses TepkiCubugu inside a lightweight dialog layer.
  Klavyeden açılan hızlı tepki penceresi (Ctrl+T): TepkiCubugu'nu hafif bir pencere katmanında yeniden kullanır.
-->
<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import { gezinme } from "../durum/gezinme.svelte";
  import { menuCik, menuGir, perdeCik, perdeGir } from "../gecis";
  import { t } from "../i18n";
  import TepkiCubugu from "./TepkiCubugu.svelte";
  import UstKat from "./UstKat.svelte";

  let {
    x,
    y,
    benim,
    sec,
    dahaFazla,
    onkapat,
  }: {
    x: number;
    y: number;
    benim: Set<string>;
    sec: (emoji: string) => void;
    dahaFazla: () => void;
    onkapat: () => void;
  } = $props();

  let kutu: HTMLDivElement | undefined = $state();
  let katmanId = 0;

  onMount(() => {
    katmanId = gezinme.katmanAc(() => onkapat());
    queueMicrotask(() => kutu?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }));
  });
  onDestroy(() => gezinme.katmanBirak(katmanId));

  /** Position synchronously once right before starting `menuGir` so frame 0 is already visible and placed. · `menuGir` başlamadan hemen önce tek kez konumla; 0. karede görünür ve yerinde olsun. */
  function konumlaVeGir(node: Element) {
    const el = node as HTMLElement;
    const vw = window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const mw = el.offsetWidth;
    const mh = el.offsetHeight;
    const sol = Math.max(16, Math.min(x - 24, vw - mw - 16));
    const ust = y + 12 + mh > vh - 8 ? Math.max(8, y - mh - 12) : y + 12;
    el.style.left = `${sol}px`;
    el.style.top = `${ust}px`;
    el.style.transformOrigin = `${x - sol}px ${y - ust}px`;
    return menuGir(node);
  }

  function kapat() {
    gezinme.katmanKapat(katmanId);
  }

  /** Left/right arrows move across the quick reactions and "+". · Sol/sağ oklar hızlı tepkiler ve "+" arasında gezer. */
  function tus(e: KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    const dugmeler = [...(kutu?.querySelectorAll<HTMLElement>("button") ?? [])];
    if (dugmeler.length === 0) return;
    e.preventDefault();
    const i = dugmeler.indexOf(document.activeElement as HTMLElement);
    const adim = e.key === "ArrowRight" ? 1 : -1;
    dugmeler[(i < 0 ? 0 : i + adim + dugmeler.length) % dugmeler.length].focus();
  }
</script>

<UstKat>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="perde" onclick={kapat} oncontextmenu={(e) => e.preventDefault()} in:perdeGir|global out:perdeCik|global></div>
  <div
    class="pencere"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    aria-label={t("tepki.hizli")}
    bind:this={kutu}
    onkeydown={tus}
    in:konumlaVeGir|global
    out:menuCik|global
    onintrostart={(e) => (katmanId = gezinme.katmanTazele(katmanId, () => onkapat(), e))}
  >
    <TepkiCubugu
      {benim}
      sec={(e) => { sec(e); kapat(); }}
      dahaFazla={() => {
        // Hand over first: the parent reads this menu's target, which closing clears (closing first threw and the picker never opened).
        // Önce devret: üst bileşen bu menünün hedefini okur, kapatmak onu siler (önce kapatmak hata fırlatıyor, seçici açılmıyordu).
        dahaFazla();
        kapat();
      }}
    />
  </div>
</UstKat>

<style>
  .perde { position: fixed; inset: 0; z-index: 28; contain: layout style; background: var(--perde-renk); }
  .pencere {
    position: fixed;
    z-index: 29;
    contain: layout style;
    width: min(20rem, calc(100vw - 2rem));
    padding: .25rem .5rem;
    border-radius: var(--kose-3);
    background: var(--menu-zemin);
    -webkit-backdrop-filter: var(--bulanik, none); backdrop-filter: var(--bulanik, none);
    box-shadow: var(--kat-2);
  }
</style>
