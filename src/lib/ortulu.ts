// For a big layer that stays in the page under another one (the open chat under the settings, the chat list under Explore or, on phones, under a chat). `inert` does the
// same job, but every element inside inherits it, so WebKit restyles the whole layer: with 200 chats a switch took 50 ms instead of 32. Here
// only the layer itself is marked. The layer on top takes the clicks; the focus is kept out below.
// Sayfada başka bir katmanın altında duran büyük katmanlar için (ayarların altındaki sohbet, Keşfet'in ya da telefonda sohbetin altındaki liste). `inert` de
// aynı işi görür ama içindeki her öğeye geçer, WebKit de bütün katmanı yeniden stillendirir: 200 sohbetle bir geçiş 32 yerine 50 ms sürüyordu.
// Burada yalnızca katmanın kendisi işaretlenir. Tıklamayı üstteki katman alır; odağı aşağısı uzak tutar.

/** Finds what cannot be used right now, whichever way it was put aside · Hangi yolla kenara alınmış olursa olsun, şu an kullanılamayanı bulur */
export const ORTULU = "[inert], [data-ortulu]";

const DURAK = 'button, a[href], summary, select, input, textarea, [tabindex]:not([tabindex="-1"])';

/** `use:ortulu={covered}` */
export function ortulu(el: HTMLElement, acik: boolean) {
  /** The Tab being pressed right now, if any · Şu an basılan Tab, varsa */
  let sekme: "ileri" | "geri" | null = null;
  const tus = (e: KeyboardEvent) => {
    if (e.key !== "Tab") return;
    sekme = e.shiftKey ? "geri" : "ileri";
    setTimeout(() => (sekme = null));
  };
  const odak = (e: FocusEvent) => {
    const yon = sekme;
    (e.target as HTMLElement).blur();
    if (!yon) return;
    // Tab walks on to the first stop behind the layer, Shift+Tab to the last one before it · Tab katmanın arkasındaki ilk durağa, Shift+Tab önündeki son durağa geçer
    const taraf = yon === "ileri" ? Node.DOCUMENT_POSITION_FOLLOWING : Node.DOCUMENT_POSITION_PRECEDING;
    const l = [...document.querySelectorAll<HTMLElement>(DURAK)].filter(
      (d) => !el.contains(d) && el.compareDocumentPosition(d) & taraf && !d.matches(":disabled") && !d.closest(ORTULU) && d.checkVisibility({ visibilityProperty: true }),
    );
    (yon === "ileri" ? l[0] : l[l.length - 1])?.focus();
  };
  const yaz = (yeni: boolean) => {
    el.toggleAttribute("data-ortulu", yeni);
    if (yeni) {
      if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
      el.setAttribute("aria-hidden", "true");
      window.addEventListener("keydown", tus, true);
      el.addEventListener("focusin", odak);
    } else {
      el.removeAttribute("aria-hidden");
      window.removeEventListener("keydown", tus, true);
      el.removeEventListener("focusin", odak);
    }
  };
  if (acik) yaz(true);
  return { update: yaz, destroy: () => yaz(false) };
}
