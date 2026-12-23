// Did the hand move the mouse, or did the list move under a mouse that lies still? Browsers send a pointermove for both. Lists that
// select what the pointer is on ask here first; otherwise Ctrl+J scrolls the list and the selection jumps to the row under the pointer.
// Fareyi el mi oynattı, yoksa duran farenin altındaki liste mi kaydı? Tarayıcı ikisinde de pointermove yollar. İmlecin altındakini seçen
// listeler önce buraya sorar; sorulmazsa Ctrl+J listeyi kaydırınca seçim, farenin altına gelen satıra zıplıyordu.

let x = NaN;
let y = NaN;
let oynadi = false;

/** Notes a pointer position and tells whether it is a new one · İmlecin yerini not eder, yeni olup olmadığını söyler */
export function yerNot(yeniX: number, yeniY: number): boolean {
  // The very first position is only learned: a list that opens under the pointer must not select by itself.
  // İlk konum yalnızca öğrenilir: imlecin altında açılan liste kendiliğinden seçim yapmamalı.
  oynadi = !Number.isNaN(x) && (yeniX !== x || yeniY !== y);
  x = yeniX;
  y = yeniY;
  return oynadi;
}

if (typeof window !== "undefined") {
  // Capture phase: runs before the rows' own handlers · Yakalama aşaması: satırların kendi dinleyicilerinden önce çalışır
  window.addEventListener("pointermove", (e) => yerNot(e.clientX, e.clientY), { capture: true, passive: true });
}

/** For `onpointermove` of a row: true only for a mouse that really moved · Satırın `onpointermove`'u için: yalnızca gerçekten oynayan farede true */
export const fareOynadi = (e: PointerEvent): boolean => e.pointerType === "mouse" && oynadi;
