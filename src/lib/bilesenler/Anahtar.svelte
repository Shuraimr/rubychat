<!--
  Switch (design section 3): 52x32 track inside a 52x48 hit area. Used by Ben, Görünüm and room settings.
  Anahtar (tasarım bölüm 3): 52x48 dokunma alanı içinde 52x32 ray. Ben, Görünüm ve oda ayarları kullanır.
-->
<script lang="ts">
  import { titret } from "../dokunma";

  let { acik, degis, etiket, kilitli = false }: { acik: boolean; degis: (deger: boolean) => void; etiket: string; kilitli?: boolean } = $props();
</script>

<!-- type="button" prevents toggling a switch inside a <form> from accidentally submitting it. -->
<!-- type="button", bir <form> içindeki anahtarı değiştirirken formun yanlışlıkla gönderilmesini önler. -->
<button type="button" class="anahtar" class:acik role="switch" aria-checked={acik} aria-label={etiket} disabled={kilitli} data-bas="yok" onclick={() => { titret("dokunus"); degis(!acik); }}>
  <span class="ray"><span class="top"></span></span>
</button>

<style>
  .anahtar { flex: none; width: 52px; height: 48px; display: inline-flex; align-items: center; justify-content: center; border-radius: var(--kose-4); }
  .anahtar:disabled { opacity: .38; }
  .ray { position: relative; width: 52px; height: 32px; border-radius: var(--kose-3); background: var(--yuzey-3); border: 2px solid var(--kenar); transition: background-color var(--sure-hizli) var(--egri-cikis), border-color var(--sure-hizli) var(--egri-cikis); }
  @media (hover: hover) {
    .anahtar:not(:disabled):hover .ray { border-color: var(--yazi-2); }
    .anahtar.acik:not(:disabled):hover .ray { border-color: var(--vurgu); opacity: .92; }
  }
  /* Material 3: the thumb glides via transform only (compositor-only) · Material 3: top yalnızca transform ile kayar (yalnızca birleştirici) */
  .top { position: absolute; top: 2px; left: 2px; width: 24px; height: 24px; border-radius: var(--kose-2); background: var(--yazi-2); transform: scale(.67); transition: transform var(--sure-orta) var(--egri-ac); }
  .acik .ray { background: var(--vurgu); border-color: var(--vurgu); }
  .acik .top { background: var(--vurgu-ustu); transform: translate3d(20px, 0, 0); }
  .anahtar:not(:disabled):active .top { transform: scale(1.08); }
  .acik:not(:disabled):active .top { transform: translate3d(20px, 0, 0) scale(1.08); }
</style>
