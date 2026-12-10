<!--
  Floating horizontal page-dot indicator shown while swiping between chat folders on portrait phones.
  The active folder is an elongated pill that stretches and flows toward the next dot as the finger drags, then settles cleanly.
  Uses ONLY compositor transform and opacity (zero layout/width animations, zero idle loops); completely hidden under reduced motion.
  Dikey telefonda sohbet klasörleri arasında kaydırırken görünen yüzen yatay sayfa noktası göstergesi.
  Etkin klasör, parmak ilerledikçe bir sonraki noktaya doğru uzayıp akan bir haptır; bırakınca temizce yerine oturur.
  YALNIZCA birleştirici transform ve opacity kullanır (düzen/genişlik animasyonu ve boşta döngü yok); azaltılmış harekette hiç görünmez.
-->
<script lang="ts">
  let {
    toplam,
    ilerleme,
    gorunur = false,
  }: {
    /** Total number of folder pages · Toplam klasör sayfası sayısı */
    toplam: number;
    /** Fractional folder position in [0, toplam - 1] following the finger · Parmağı izleyen [0, toplam - 1] aralığındaki kesirli klasör konumu */
    ilerleme: number;
    /** Whether the floating capsule is visible (true only during an active swipe) · Yüzen kapsülün görünür olup olmadığı (yalnızca etkin kaydırmada true) */
    gorunur?: boolean;
  } = $props();

  const CAP = 8; // Dot diameter (px) · Nokta çapı (px)
  const HAP = 24; // Resting active pill length (px) · Durgun etkin hap uzunluğu (px)
  const ARA = 7; // Gap between items (px) · Öğeler arası boşluk (px)
  const EK = HAP - CAP; // Extra width occupied by the active pill · Etkin hapın kapladığı ek genişlik
  const ADIM = CAP + ARA; // Distance between consecutive dot slots · Ardışık nokta yuvaları arası mesafe
  const MAKS_EN = 216; // Caps viewport width so many spaces never overflow a 320px phone · Çok alan olsa bile 320px telefonda taşmayı önleyen görünüm sınırı

  const izEn = $derived(toplam > 0 ? toplam * CAP + Math.max(0, toplam - 1) * ARA + EK : 0);
  const gorunumEn = $derived(Math.min(izEn, MAKS_EN));

  const durum = $derived.by(() => {
    const son = Math.max(0, toplam - 1);
    const f = Math.max(0, Math.min(son, Number.isFinite(ilerleme) ? ilerleme : 0));
    const i = Math.floor(f);
    const k = f - i;
    // Symmetrical liquid-pill easing: leading edge surges toward the next dot while trailing edge catches up cleanly.
    // Simetrik akan hap eğrisi: ön uç sonraki noktaya doğru uzar, arka uç ardından temizce toplanır.
    const on = 1 - Math.pow(1 - k, 2.2);
    const arka = Math.pow(k, 2.2);
    const l0 = i * ADIM;
    const l1 = Math.min(son, i + 1) * ADIM;
    const sol = l0 + (l1 - l0) * arka;
    const sag = l0 + HAP + (l1 - l0) * on;
    // +1px overlap into the circular caps prevents sub-pixel hairline seams at fractional DPRs.
    // Dairesel uçlara +1px bindirme kesirli DPR değerlerinde alt piksel çizgi boşluğunu önler.
    const ortaEn = Math.max(0, sag - sol - CAP + 1);
    const ortaMerkez = (sol + sag) / 2;
    const kayma = izEn > MAKS_EN ? -Math.max(0, Math.min(izEn - MAKS_EN, ortaMerkez - MAKS_EN / 2)) : 0;

    const noktalar: { j: number; x: number; opak: number; olcek: number }[] = [];
    for (let j = 0; j < toplam; j++) {
      const x = j <= i ? j * ADIM : j * ADIM + EK;
      const uzaklik = Math.abs(j - f);
      const uzakOran = Math.max(0, Math.min(1, (uzaklik - 1.8) / 0.8));
      const tabanOpak = 0.72 - uzakOran * 0.34;
      let gor = 1;
      if (j === i) gor = Math.max(0, Math.min(1, (k - 0.15) / 0.6));
      else if (j === i + 1) gor = Math.max(0, Math.min(1, (0.85 - k) / 0.6));
      noktalar.push({ j, x, opak: gor * tabanOpak, olcek: 0.55 + 0.45 * gor });
    }

    return { sol, sag, ortaEn, kayma, noktalar };
  });
</script>

{#if toplam > 1}
  <div class="kapsul" class:gorunur aria-hidden="true">
    <div class="pencere" style:width="{gorunumEn}px">
      <div class="iz" style:width="{izEn}px" style:transform={durum.kayma ? `translate3d(${durum.kayma}px, 0, 0)` : undefined}>
        {#each durum.noktalar as n (n.j)}
          <span
            class="nokta"
            style:transform="translate3d({n.x}px, 0, 0) scale({n.olcek})"
            style:opacity={n.opak}
          ></span>
        {/each}
        <span class="hap-grup">
          <span class="hap-uc" style:transform="translate3d({durum.sol}px, 0, 0)"></span>
          <span class="hap-orta" style:transform="translate3d({durum.sol + CAP / 2 - 0.5}px, 0, 0) scaleX({durum.ortaEn})"></span>
          <span class="hap-uc" style:transform="translate3d({durum.sag - CAP}px, 0, 0)"></span>
        </span>
      </div>
    </div>
  </div>
{/if}

<style>
  .kapsul {
    --yuzen-parlak: color-mix(in srgb, var(--yazi) 12%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yazi) 5%, transparent);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--yuzey-2) 88%, transparent);
    border: 1px solid color-mix(in srgb, var(--kenar) 65%, transparent);
    box-shadow: inset 0 1px 0 var(--yuzen-parlak), inset 0 0 0 1px var(--yuzen-ic), var(--kat-1), var(--kat-2);
    opacity: 0;
    transform: scale(.86);
    pointer-events: none;
    transition: opacity var(--sure-cikis) linear, transform var(--sure-cikis) var(--egri-cikis);
  }
  .kapsul.gorunur {
    opacity: 1;
    transform: scale(1);
    transition: opacity var(--sure-orta) var(--egri-cikis), transform var(--sure-orta) var(--egri-ac);
  }
  @media (prefers-color-scheme: light) {
    :global(:root:not([data-tema="koyu"])) .kapsul {
      --yuzen-parlak: color-mix(in srgb, var(--yuzey-3) 90%, transparent);
      --yuzen-ic: color-mix(in srgb, var(--yuzey-3) 60%, transparent);
    }
  }
  :global(:root[data-tema="acik"]) .kapsul {
    --yuzen-parlak: color-mix(in srgb, var(--yuzey-3) 90%, transparent);
    --yuzen-ic: color-mix(in srgb, var(--yuzey-3) 60%, transparent);
  }

  .pencere {
    position: relative;
    height: 8px;
    overflow: hidden;
  }
  .iz {
    position: relative;
    height: 8px;
  }
  .nokta {
    position: absolute;
    left: 0;
    top: 0;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--yazi-2);
  }
  .hap-grup {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .hap-uc {
    position: absolute;
    left: 0;
    top: 0;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--vurgu);
  }
  .hap-orta {
    position: absolute;
    left: 0;
    top: 0;
    width: 1px;
    height: 8px;
    transform-origin: 0 50%;
    background: var(--vurgu);
  }

  /* Reduced motion: no swipe indicator, switch folders directly. · Azaltılmış hareket: kaydırma göstergesi yok, doğrudan geçiş. */
  @media (prefers-reduced-motion: reduce) {
    .kapsul { display: none; }
  }
  :global(:root[data-az-animasyon]) .kapsul {
    display: none;
  }
</style>
