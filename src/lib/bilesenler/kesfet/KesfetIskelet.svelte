<!--
  Real-size calm tonal skeletons for Explore loading states (no gradients or idle loops).
  Matches the dimensions of showcase cards, topic chips, and directory rows so content settles without layout jump.
  Keşfet yüklenme durumları için gerçek boyutlu sakin tonlu iskeletler (gradyan ya da boşta döngü yok).
  Vitrin kartları, konu çipleri ve dizin satırlarının boyutlarıyla eşleşir; veri gelince zıplama olmaz.
-->
<script lang="ts">
  import { t } from "../../i18n";

  let {
    aramaModu = false,
    gomulu = false,
    sadeceSatir = false,
  }: {
    aramaModu?: boolean;
    gomulu?: boolean;
    /** Compact rows only (used while appending the next infinite-scroll page) · Yalnızca satırlar (sonsuz kaydırmada yeni sayfa eklenirken) */
    sadeceSatir?: boolean;
  } = $props();
</script>

{#if sadeceSatir}
  <div class="satir-grup" aria-busy="true" aria-label={t("kesfet.yukleniyor")}>
    {#each [0, 1] as i (i)}
      <div class="satir-iskelet">
        <span class="kutu-avatar parilti"></span>
        <span class="satir-metin">
          <span class="cubuk parilti" style:width="{58 - i * 12}%"></span>
          <span class="cubuk kisa parilti" style:width="{74 - i * 10}%"></span>
        </span>
      </div>
    {/each}
  </div>
{:else if aramaModu}
  <div class="satir-grup" aria-busy="true" aria-label={t("kesfet.yukleniyor")}>
    {#each [0, 1, 2, 3, 4] as i (i)}
      <div class="satir-iskelet">
        <span class="kutu-avatar parilti"></span>
        <span class="satir-metin">
          <span class="cubuk parilti" style:width="{52 + (i % 3) * 14}%"></span>
          <span class="cubuk kisa parilti" style:width="{70 - (i % 2) * 16}%"></span>
        </span>
        {#if !gomulu}<span class="dugme-yer parilti"></span>{/if}
      </div>
    {/each}
  </div>
{:else}
  <div class="vitrin-iskelet" aria-busy="true" aria-label={t("kesfet.yukleniyor")}>
    <div class="bolum-iskelet">
      <span class="baslik-yer parilti"></span>
      <div class:izgara={gomulu} class:serit={!gomulu}>
        {#each (gomulu ? [0, 1, 2, 3] : [0, 1, 2]) as i (i)}
          <div class="kart-iskelet">
            <span class="kart-avatar parilti"></span>
            <span class="cubuk parilti" style:width="{66 + (i % 2) * 14}%"></span>
            <span class="cubuk kisa parilti" style:width="44%"></span>
            <span class="cubuk kisa parilti" style:width="92%"></span>
            <span class="cubuk kisa parilti" style:width="72%"></span>
            <span class="kart-dugme-yer parilti"></span>
          </div>
        {/each}
      </div>
    </div>

    <div class="bolum-iskelet">
      <span class="baslik-yer kisa-baslik parilti"></span>
      <div class="cip-serit">
        {#each [72, 64, 88, 68, 78] as w, i (i)}
          <span class="cip-yer parilti" style:width="{w}px"></span>
        {/each}
      </div>
    </div>

    <div class="bolum-iskelet">
      <span class="baslik-yer kisa-baslik parilti"></span>
      <div class="satir-grup">
        {#each [0, 1, 2, 3] as i (i)}
          <div class="satir-iskelet">
            <span class="kutu-avatar parilti"></span>
            <span class="satir-metin">
              <span class="cubuk parilti" style:width="{48 + (i % 3) * 14}%"></span>
              <span class="cubuk kisa parilti" style:width="{76 - (i % 2) * 18}%"></span>
            </span>
            {#if !gomulu}<span class="dugme-yer parilti"></span>{/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
{/if}

<style>
  .vitrin-iskelet {
    display: grid;
    gap: 20px;
    min-width: 0;
  }
  .bolum-iskelet {
    display: grid;
    gap: 10px;
    min-width: 0;
  }
  .baslik-yer {
    height: 16px;
    width: 128px;
    border-radius: var(--kose-1);
  }
  .baslik-yer.kisa-baslik {
    width: 104px;
  }
  .serit {
    display: flex;
    gap: 10px;
    overflow: hidden;
  }
  .serit .kart-iskelet {
    flex: 0 0 min(224px, 72%);
  }
  .izgara {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  @container (min-width: 21rem) {
    .izgara {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
  @container (min-width: 35rem) {
    .izgara {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  @container (min-width: 50rem) {
    .izgara {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }
  .kart-iskelet {
    padding: 12px;
    border-radius: var(--kose-2);
    background: var(--yuzey-2);
    border: 1px solid var(--kenar-ince);
    display: grid;
    gap: 8px;
  }
  .kart-avatar {
    width: 44px;
    height: 44px;
    border-radius: var(--kose-1);
    background: var(--yuzey-3);
  }
  .kart-dugme-yer {
    height: 44px;
    width: 5.5rem;
    justify-self: end;
    margin-top: 4px;
    border-radius: var(--kose-1);
    background: var(--yuzey-3);
  }
  .cip-serit {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .cip-yer {
    height: 44px;
    border-radius: 999px;
  }
  .satir-grup {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .satir-iskelet {
    min-height: 68px;
    padding: 10px 8px;
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .kutu-avatar {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: var(--kose-1);
  }
  .satir-metin {
    flex: 1;
    min-width: 0;
    display: grid;
    gap: 8px;
  }
  .cubuk {
    height: 14px;
    border-radius: var(--kose-0);
    background: var(--yuzey-3);
  }
  .cubuk.kisa {
    height: 11px;
  }
  .dugme-yer {
    flex: none;
    width: 72px;
    height: 44px;
    border-radius: var(--kose-2);
  }
</style>
