// The scenery's depth, as from a train window: when the mouse moves, near things shift a few pixels and far ones hardly at all; the sky stands
// still. Only while the pointer is over the page the scene belongs to; leaving it brings everything back to rest. Ready pictures are only moved
// by the graphics card, nothing is laid out or painted again, and the loop stops by itself once the scene has arrived.
// Without a mouse, or with reduced motion, nothing moves.
// Manzaranın derinliği, tren penceresinden bakar gibi: fare gezince yakındakiler birkaç piksel kayar, uzaktakiler neredeyse hiç; gök durur.
// Yalnızca imleç manzaranın ait olduğu sayfanın üstündeyken çalışır, çıkınca her şey yerine döner. Hazır resimleri ekran kartı kaydırır,
// hiçbir şey yeniden yerleştirilmez ya da boyanmaz; döngü varınca kendiliğinden durur. Fare yoksa ya da az harekette hiçbir şey kımıldamaz.
import { hareketVar } from "./hareket";

// One listener for the whole life of the app, not one per scene. The start page comes and goes with every chat, and the engine (WebKit) restyles
// the entire document when a listener like `pointerleave` is added to it or taken away: closing a chat waited 25 ms for a drawing.
// Uygulamanın ömrü boyunca tek dinleyici, sahne başına bir tane değil. Başlangıç sayfası her sohbetle gelip gider; motor (WebKit) belgeye
// `pointerleave` gibi bir dinleyici takılıp çıkarılınca bütün belgeyi yeniden stillendirir: sohbet kapanışı bir çizim yüzünden 25 ms bekliyordu.
const sahneler = new Set<{ gez: (e: PointerEvent) => void; cik: () => void }>();
let dinliyor = false;
function dinle() {
  if (dinliyor) return;
  dinliyor = true;
  addEventListener("pointermove", (e) => sahneler.forEach((s) => s.gez(e)), { passive: true });
  // The pointer left the window: it goes to nothing · İmleç pencereden çıktı: gittiği bir öğe yok
  addEventListener("pointerout", (e) => e.relatedTarget || sahneler.forEach((s) => s.cik()), { passive: true });
}

const YUMUSAMA = 220; // ms to cover about two thirds of the way · yolun yaklaşık üçte ikisini alma süresi

export function derinlik(kap: HTMLElement, sabit = false) {
  if (sabit || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  // data-kayma: the widest shift of that plane in px · o düzlemin en büyük kayması, px
  const duzlemler = [...kap.querySelectorAll<HTMLElement>("[data-kayma]")].map((el) => ({ el, en: Number(el.dataset.kayma) }));
  let x = 0, y = 0, hedefX = 0, hedefY = 0, kare = 0, son = 0;

  function ciz(an: number) {
    // Same speed on every screen: the step follows the time passed, not the frame count · Her ekranda aynı hız: adım kare sayısına değil geçen süreye bağlı
    const pay = 1 - Math.exp(-Math.min(an - son, 64) / YUMUSAMA);
    son = an;
    x += (hedefX - x) * pay;
    y += (hedefY - y) * pay;
    const vardi = Math.abs(hedefX - x) + Math.abs(hedefY - y) < 0.01;
    if (vardi) (x = hedefX), (y = hedefY);
    // Away from the pointer, and mostly sideways: the ground does not bounce · İmlecin tersine ve çoğunlukla yana: zemin zıplamaz
    for (const { el, en } of duzlemler) el.style.transform = x || y ? `translate3d(${(-x * en).toFixed(2)}px, ${(-y * en * 0.3).toFixed(2)}px, 0)` : "";
    kare = vardi ? 0 : requestAnimationFrame(ciz);
  }
  function gez(e: PointerEvent) {
    if (e.pointerType !== "mouse") return;
    const k = kap.getBoundingClientRect();
    const nx = ((e.clientX - k.left) / k.width) * 2 - 1, ny = ((e.clientY - k.top) / k.height) * 2 - 1;
    const icinde = Math.abs(nx) <= 1 && Math.abs(ny) <= 1 && hareketVar();
    yonel(icinde ? nx : 0, icinde ? ny : 0);
  }
  function yonel(yeniX: number, yeniY: number) {
    if (yeniX === hedefX && yeniY === hedefY) return;
    hedefX = yeniX;
    hedefY = yeniY;
    if (!kare) (son = performance.now()), (kare = requestAnimationFrame(ciz));
  }
  const cik = () => yonel(0, 0);
  dinle();
  const sahne = { gez, cik };
  sahneler.add(sahne);
  return {
    destroy() {
      cancelAnimationFrame(kare);
      sahneler.delete(sahne);
    },
  };
}
