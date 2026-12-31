// How far a menu may reach: the window without the clock above, the phone's own buttons below, the camera cut-out, and the on-screen keyboard.
// Bir menünün uzanabileceği yer: üstteki saat, alttaki telefon tuşları, kamera deliği ve ekran klavyesi dışındaki pencere.
const KENAR = 8;

export function menuSiniri(): { ust: number; alt: number; sol: number; sag: number } {
  const kok = getComputedStyle(document.documentElement);
  const px = (ad: string) => parseFloat(kok.getPropertyValue(ad)) || 0;
  return {
    ust: KENAR + px("--pay-ust"),
    // An open keyboard already covers the buttons. · Açık klavye tuşları zaten örter.
    alt: (window.visualViewport?.height ?? window.innerHeight) - KENAR - Math.max(0, px("--pay-alt") - px("--klavye-simdi")),
    sol: Math.max(16, KENAR + px("--pay-sol")),
    sag: window.innerWidth - Math.max(16, KENAR + px("--pay-sag")),
  };
}
