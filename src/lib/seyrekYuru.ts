// Drifting pieces on a touch device. Every step of a petal makes the phone draw the whole screen anew. A CSS animation does that 120 times a second:
// measured (2026-12-31), more than two cores busy with nobody touching the screen. Moving their clocks together 24 times a second still took a whole
// core, and began again for half a minute after every touch, while Element rests at 3 %. So they greet and settle: a screen that opens has its pieces
// drift for a few seconds, then they hang where they are and cost nothing. They also stand still while the finger works (opening, scrolling: all power
// goes there). A device with a mouse keeps the plain CSS animation.
// Dokunmatik cihazda süzülen parçalar. Yaprağın her adımı telefona bütün ekranı yeniden çizdirir. CSS animasyonu bunu saniyede 120 kez yapar: ölçüldü
// (2026-12-31), kimse dokunmazken iki çekirdekten fazlası meşguldü. Saatlerini birlikte saniyede 24 kez ilerletmek yine tam bir çekirdek yiyor ve her
// dokunuştan sonra yarım dakika yeniden başlıyordu; Element ise %3'te dinleniyor. O yüzden karşılar ve durulurlar: açılan ekranda parçalar birkaç
// saniye süzülür, sonra oldukları yerde kalır ve hiçbir şey harcamazlar. Parmak iş görürken de (açılış, kaydırma: bütün güç oraya) dururlar. Faresi
// olan cihazda sade CSS animasyonu kalır.
const ADIM = 1000 / 24;
/** After a touch or a scroll · Dokunuştan ya da kaydırmadan sonra */
const YOL_VER = 700;
/** How long the pieces of an opened screen drift · Açılan ekranın parçaları ne kadar süzülür */
const SUZUL = 6000;

const dokunmatik = window.matchMedia("(any-pointer: coarse)").matches && !window.matchMedia("(any-hover: hover) and (any-pointer: fine)").matches;
let sonIs = performance.now();
/** Each box and the drifting time it has left · Her kutu ve kalan süzülme süresi */
const kaplar = new Map<HTMLElement, number>();
let saat: ReturnType<typeof setTimeout> | undefined;
let son = 0;

function adim() {
  saat = undefined;
  if (document.hidden) return void (son = 0);
  const simdi = performance.now();
  const bekle = YOL_VER - (simdi - sonIs);
  if (bekle > 0) {
    son = 0;
    return void (saat = setTimeout(adim, bekle));
  }
  const gecen = son ? Math.min(simdi - son, 100) : 0;
  son = simdi;
  let yuruyen = false;
  for (const [kap, kalan] of kaplar) {
    // The list under an open chat · Açık sohbetin altındaki liste
    if (kalan <= 0 || kap.closest("[inert], [data-ortulu]") || kap.classList.contains("durgun")) continue;
    yuruyen = true;
    kaplar.set(kap, kalan - gecen);
    for (const a of kap.getAnimations({ subtree: true })) a.currentTime = Number(a.currentTime ?? 0) + gecen;
  }
  if (yuruyen) saat = setTimeout(adim, ADIM);
  else son = 0;
}
const is = () => {
  sonIs = performance.now();
  // A covered screen that comes back still has its time; with none left nothing is woken · Üstü açılan ekranın süresi durur; süresi kalan yoksa hiçbir şey uyandırılmaz
  if (saat === undefined && [...kaplar.values()].some((k) => k > 0)) saat = setTimeout(adim, YOL_VER);
};
if (dokunmatik) {
  for (const o of ["pointerdown", "pointermove", "scroll"] as const) window.addEventListener(o, is, { capture: true, passive: true });
  document.addEventListener("visibilitychange", is);
}

/** `use:seyrekYuru` on the box that holds the pieces; the value only says when they are new · `use:seyrekYuru` parçaların kutusunda; değeri yalnızca yenilendiklerini söyler */
export function seyrekYuru(kap: HTMLElement, _parcalar?: unknown) {
  if (!dokunmatik) return {};
  kap.dataset.seyrek = "";
  const basla = () => {
    kaplar.set(kap, SUZUL);
    is();
  };
  basla();
  return { update: basla, destroy: () => void kaplar.delete(kap) };
}
