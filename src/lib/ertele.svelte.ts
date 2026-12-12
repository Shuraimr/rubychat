// Deferred-mount and progressive-list helpers so heavy content never blocks the opening animation's first frames.
// Under reduced motion everything mounts immediately with zero wait.
// Ağır içeriğin açılış animasyonunun ilk karelerini engellememesi için erteleme ve artımlı liste yardımcıları.
// Azaltılmış harekette her şey beklemeden hemen bağlanır.

import { hareketVar, sureMs } from "./hareket";

type BostaPencere = Window & {
  requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
  cancelIdleCallback?: (id: number) => void;
};

/**
 * Schedules a callback after the opening transition (or one frame + idle), returning a cancel handle.
 * Runs synchronously when reduced motion is active or the computed wait is 0.
 * Bir geri çağırmayı açılış geçişinden (veya bir kare + boşta kalmadan) sonra planlar; iptal işlevi döndürür.
 * Azaltılmış hareket etkinken veya hesaplanan bekleme 0 ise eşzamanlı çalışır.
 */
export function animasyonSonrasi(
  islev: () => void,
  secenek?: { sure?: string; enFazlaMs?: number },
): () => void {
  if (!hareketVar()) {
    islev();
    return () => {};
  }
  const tokenMs = secenek?.sure ? sureMs(secenek.sure) : 0;
  const bekle =
    secenek?.enFazlaMs !== undefined
      ? Math.min(tokenMs > 0 ? tokenMs : secenek.enFazlaMs, secenek.enFazlaMs)
      : tokenMs;

  let iptal = false;
  let rafId = 0;
  let zamanId: ReturnType<typeof setTimeout> | undefined;
  let bostaId = 0;
  const pencere = window as BostaPencere;

  const calistir = () => {
    if (iptal) return;
    islev();
  };

  const bostaPlanla = (timeout: number) => {
    if (iptal) return;
    if (pencere.requestIdleCallback) {
      bostaId = pencere.requestIdleCallback(calistir, { timeout });
    } else {
      zamanId = setTimeout(calistir, 0);
    }
  };

  // Wait one animation frame first so the browser commits the opening shell and starts the WAAPI animation cleanly.
  // Önce bir animasyon karesi bekle; tarayıcı açılış kabuğunu işlesin ve WAAPI animasyonunu temizce başlatsın.
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    if (iptal) return;
    if (bekle > 16) {
      zamanId = setTimeout(() => {
        zamanId = undefined;
        bostaPlanla(40);
      }, bekle - 16);
    } else {
      bostaPlanla(60);
    }
  });

  return () => {
    iptal = true;
    if (rafId) cancelAnimationFrame(rafId);
    if (zamanId !== undefined) clearTimeout(zamanId);
    if (bostaId && pencere.cancelIdleCallback) pencere.cancelIdleCallback(bostaId);
  };
}

/**
 * Progressive list slice rune for large lists: renders the first `ilk` rows on frame 0 (filling the viewport with no jump),
 * then mounts remaining rows in `adim`-sized idle chunks after the enter animation settles.
 * Büyük listeler için artımlı dilimleme rune'u: 0. karede ilk `ilk` satırı çizer (ekranı zıplamadan doldurur),
 * ardından giriş animasyonu bitince kalan satırları boşta `adim` boyutlu parçalarda bağlar.
 */
export function artanSinir(secenek: {
  toplam: () => number;
  ilk?: number;
  adim?: number;
  sure?: string;
}): { readonly deger: number } {
  const ilk = secenek.ilk ?? 20;
  const adim = secenek.adim ?? 40;
  let acilisBitti = !hareketVar();
  let sinir = $state(acilisBitti ? Number.MAX_SAFE_INTEGER : ilk);

  $effect(() => {
    const hedef = secenek.toplam();
    if (!hareketVar()) {
      sinir = Math.max(hedef, ilk);
      acilisBitti = true;
      return;
    }
    if (hedef <= ilk) {
      sinir = Math.max(hedef, ilk);
      // Reset the enter-animation guard when the list empties (e.g. a persistent popover closes) so reopening stays smooth.
      // Liste boşaldığında (örn. kalıcı açılır panel kapandığında) giriş korumasını sıfırla ki yeniden açılış da akıcı kalsın.
      if (hedef === 0) acilisBitti = !hareketVar();
      return;
    }
    if (sinir >= hedef) return;

    let iptal = false;
    let birak: (() => void) | null = null;
    let bostaId = 0;
    let zamanId: ReturnType<typeof setTimeout> | undefined;
    const pencere = window as BostaPencere;

    const sonrakiParca = () => {
      if (iptal) return;
      acilisBitti = true;
      sinir = Math.min(hedef, sinir + adim);
      if (sinir < hedef) {
        if (pencere.requestIdleCallback) {
          bostaId = pencere.requestIdleCallback(sonrakiParca, { timeout: 60 });
        } else {
          zamanId = setTimeout(sonrakiParca, 16);
        }
      }
    };

    if (!acilisBitti) {
      birak = animasyonSonrasi(sonrakiParca, { sure: secenek.sure ?? "--sure-orta" });
    } else if (pencere.requestIdleCallback) {
      bostaId = pencere.requestIdleCallback(sonrakiParca, { timeout: 50 });
    } else {
      zamanId = setTimeout(sonrakiParca, 16);
    }

    return () => {
      iptal = true;
      birak?.();
      if (zamanId !== undefined) clearTimeout(zamanId);
      if (bostaId && pencere.cancelIdleCallback) pencere.cancelIdleCallback(bostaId);
    };
  });

  return {
    get deger() {
      return sinir;
    },
  };
}
