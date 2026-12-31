// Drifting pieces on a touch device. A CSS animation is drawn anew at every refresh, 120 times a second, for petals that need twenty seconds to fall:
// measured on a phone (2026-12-31) that kept more than two cores busy with nobody touching the screen, and a tapped chat had to share what was left.
// Here their clocks are moved on together, 24 times a second. They stand still while the finger works (opening, scrolling: all power goes there) and
// rest after a while without a touch. A device with a mouse keeps the plain CSS animation.
// Dokunmatik cihazda süzülen parçalar. CSS animasyonu her ekran yenilenişinde, saniyede 120 kez yeniden çizilir; oysa yaprağın düşmesi yirmi saniye
// sürer: telefonda ölçüldü (2026-12-31), kimse dokunmazken iki çekirdekten fazlasını meşgul ediyor, dokunulan sohbet kalanla yetiniyordu.
// Burada saatleri birlikte, saniyede 24 kez ilerletilir. Parmak iş görürken (açılış, kaydırma: bütün güç oraya) dururlar, bir süre dokunulmayınca
// dinlenirler. Faresi olan cihazda sade CSS animasyonu kalır.
const ADIM = 1000 / 24;
/** After a touch or a scroll · Dokunuştan ya da kaydırmadan sonra */
const YOL_VER = 700;
/** Nobody has touched the screen for this long · Ekrana bu kadar süredir kimse dokunmadı */
const DINLEN = 30_000;

const dokunmatik = window.matchMedia("(any-pointer: coarse)").matches && !window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
let sonIs = performance.now();
const kaplar = new Set<HTMLElement>();
let saat: ReturnType<typeof setTimeout> | undefined;
let son = 0;

function adim() {
  saat = undefined;
  const simdi = performance.now();
  const bos = simdi - sonIs;
  if (!kaplar.size || document.hidden || bos > DINLEN) return void (son = 0);
  if (bos >= YOL_VER) {
    const gecen = son ? Math.min(simdi - son, 100) : 0;
    son = simdi;
    for (const kap of kaplar) {
      // The list under an open chat · Açık sohbetin altındaki liste
      if (kap.closest("[inert], [data-ortulu]") || kap.classList.contains("durgun")) continue;
      for (const a of kap.getAnimations({ subtree: true })) a.currentTime = Number(a.currentTime ?? 0) + gecen;
    }
  } else son = 0;
  saat = setTimeout(adim, ADIM);
}
const is = () => {
  sonIs = performance.now();
  saat ??= setTimeout(adim, YOL_VER);
};
if (dokunmatik) {
  for (const o of ["pointerdown", "pointermove", "scroll"] as const) window.addEventListener(o, is, { capture: true, passive: true });
  document.addEventListener("visibilitychange", is);
}

/** `use:seyrekYuru` on the box that holds the pieces; the value only says when they are new · `use:seyrekYuru` parçaların kutusunda; değeri yalnızca yenilendiklerini söyler */
export function seyrekYuru(kap: HTMLElement, _parcalar?: unknown) {
  if (!dokunmatik) return {};
  kap.dataset.seyrek = "";
  kaplar.add(kap);
  is();
  return { destroy: () => void kaplar.delete(kap) };
}
