<!--
  Skeleton of a settings page while its file loads (src/lib/tembel.ts): a header bar, then grouped cards whose rows have the round
  coloured icon and two text lines of the real rows. Row heights match the real ones (KARARLAR: grouped cards + round icon), so nothing
  jumps when the page replaces it. Static: the global `.parilti` colour only, no looping shimmer (no idle animation).
  Dosyası yüklenirken bir ayar sayfasının iskeleti (src/lib/tembel.ts): bir başlık çubuğu, sonra satırlarında gerçek satırların yuvarlak
  renkli simgesi ve iki metin çizgisi olan gruplu kartlar. Satır yükseklikleri gerçeklerle aynı (KARARLAR: gruplu kartlar + yuvarlak simge);
  sayfa yerine geçince hiçbir şey zıplamaz. Durağan: yalnızca global `.parilti` rengi, döngülü parıltı yok (boşta animasyon yok).
-->
<script lang="ts">
  let { kartlar = [3, 4, 2], baslik = true }: { kartlar?: number[]; baslik?: boolean } = $props();
</script>

<!-- The real pages' own classes (.ay-icerik / .ay-bolum / .ay-kart / .ay-satir / .ay-simge) give the exact same sizes. -->
<!-- Gerçek sayfaların kendi sınıfları (.ay-icerik / .ay-bolum / .ay-kart / .ay-satir / .ay-simge) birebir aynı ölçüleri verir. -->
<div class="ayar-iskeleti" aria-hidden="true">
  {#if baslik}
    <div class="ust"><span class="geri cizgi"></span><span class="ad cizgi"></span></div>
  {/if}
  <div class="ay-icerik">
    {#each kartlar as satir, k (k)}
      <section class="ay-bolum">
        <span class="grup-ad cizgi" style:width="{28 + ((k * 17) % 30)}%"></span>
        <div class="ay-kart">
          {#each { length: satir } as _, i (i)}
            <div class="ay-satir">
              <span class="ay-simge"></span>
              <span class="ay-metin">
                <span class="cizgi uzun" style:width="{42 + ((i * 23 + k * 11) % 38)}%"></span>
                <span class="cizgi kisa" style:width="{30 + ((i * 31 + k * 7) % 40)}%"></span>
              </span>
            </div>
          {/each}
        </div>
      </section>
    {/each}
  </div>
</div>

<style>
  .ayar-iskeleti { display: flex; flex-direction: column; min-height: 0; flex: 1; }
  /* Lines sit on the tile colour (--yuzey-2), so they take the next tone up. · Çizgiler karo renginin (--yuzey-2) üstünde; bir üst tonu alırlar. */
  .cizgi { display: block; border-radius: 999px; background: var(--yuzey-3); }
  .ust { height: 3.5rem; display: flex; align-items: center; gap: 1rem; padding: 0 1rem; }
  .ust .cizgi { background: var(--yuzey-2); }
  .geri { width: 1.5rem; height: 1.5rem; }
  .ad { width: 40%; height: 1.25rem; }
  .grup-ad { height: .75rem; margin: .25rem 1rem; background: var(--yuzey-2); }
  .uzun { height: 1rem; }
  .kisa { height: .8125rem; }
  .ay-metin { gap: .375rem !important; }
</style>
