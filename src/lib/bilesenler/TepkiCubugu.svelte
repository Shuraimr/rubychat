<!--
  Quick reaction bar shown above the message context menu (❤️ 😂 👍 😮 😢 🙏 and "+" for the full emoji picker). The reactions I already
  gave are tinted; tapping one toggles it. Fits down to 320px even at 1.35x text scale while keeping >=44px touch height.
  Mesaj bağlam menüsünün üstünde çıkan hızlı tepki çubuğu (❤️ 😂 👍 😮 😢 🙏 ve tam emoji seçici için "+"). Verdiğim tepkiler tonlu;
  birine dokunmak aç/kapat yapar. 1.35x yazı ölçeğinde bile 320px ekrana sığar, >=44px dokunma yüksekliğini korur.
-->
<script lang="ts">
  import { t } from "../i18n";
  import Ikon from "./Ikon.svelte";

  let { benim, sec, dahaFazla }: { benim: Set<string>; sec: (emoji: string) => void; dahaFazla: () => void } = $props();
  const HIZLI = ["❤️", "😂", "👍", "😮", "😢", "🙏"];
</script>

<div class="cubuk" role="group" aria-label={t("tepki.hizli")}>
  {#each HIZLI as e (e)}
    <button type="button" class="emoji" class:benim={benim.has(e)} aria-pressed={benim.has(e)} aria-label={e} onclick={() => sec(e)}>{e}</button>
  {/each}
  <button type="button" class="daha" aria-label={t("tepki.dahaFazla")} onclick={dahaFazla}><Ikon ad="artik" boyut={22} /></button>
</div>

<style>
  .cubuk { display: flex; align-items: center; justify-content: space-between; gap: 2px; padding: 0 .25rem; min-height: 3.25rem; min-width: 0; }
  button {
    flex: 1 1 0;
    min-width: 0;
    max-width: 2.75rem;
    min-height: 44px;
    height: 2.75rem;
    border-radius: var(--kose-2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: min(1.5rem, 6.2vw);
    line-height: 1;
    transition: transform var(--sure-hizli) var(--egri-ac);
  }
  button:active { background: var(--yuzey-2); transform: scale(1.15); }
  .benim { background: var(--ton); }
  .daha { color: var(--yazi-2); background: var(--yuzey-2); }
</style>
