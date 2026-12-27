// My own "typing…" notice: when to announce it, renew it and take it back. The only place that keeps this time; Rust just passes
// it on with a 30 s lifetime. The lifetime must outlast the renewal by far, otherwise "…" blinks on the other side at every short pause.
// Kendi "yazıyor…" bildirimim: ne zaman duyurulur, yenilenir, geri alınır. Bu süreyi tutan tek yer burası; Rust yalnızca 30 sn ömürle
// iletir. Ömür yenileme aralığından çok uzun olmalı, yoksa her kısa duraksamada karşı tarafta "…" yanıp söner.

/** Renew while I keep typing (the server forgets after 30 s) · Yazmayı sürdürürken yenile (sunucu 30 sn'de unutur) */
export const YENILE_MS = 10_000;
/** Silence that counts as "stopped" · "Durdu" sayılan sessizlik */
export const SESSIZLIK_MS = 5_000;

export function yaziyorBildirimiKur(yolla: (yaziyor: boolean) => Promise<unknown>) {
  let yaziyor = false;
  let duyurulan = false;
  let yenile = false;
  let sonDuyuru = 0;
  let suruyor = false;
  let durZamani: ReturnType<typeof setTimeout> | undefined;

  // One request at a time: a slow "typing" that lands after "stopped" would leave a ghost "…" for 30 s.
  // Aynı anda tek istek: "durdu"dan sonra varan yavaş bir "yazıyor" karşıda 30 sn hayalet "…" bırakırdı.
  async function akit() {
    if (suruyor) return;
    suruyor = true;
    while (yenile || duyurulan !== yaziyor) {
      yenile = false;
      duyurulan = yaziyor;
      await yolla(yaziyor).catch(() => {});
    }
    suruyor = false;
  }

  function dur() {
    clearTimeout(durZamani);
    if (!yaziyor) return;
    yaziyor = false;
    yenile = false;
    void akit();
  }

  function yazdi() {
    const simdi = Date.now();
    if (!yaziyor || simdi - sonDuyuru >= YENILE_MS) {
      yaziyor = true;
      yenile = true;
      sonDuyuru = simdi;
      void akit();
    }
    clearTimeout(durZamani);
    durZamani = setTimeout(dur, SESSIZLIK_MS);
  }

  return { yazdi, dur };
}
