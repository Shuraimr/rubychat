// Which settings the settings file decides right now. The stores ask before they change one: a switch that flipped and then went back by itself at
// the next start would look broken, so the change is refused and the person is told where the setting comes from.
// Hangi ayarlara şu an ayar dosyası karar veriyor. Depolar bir ayarı değiştirmeden önce sorar: dönen, sonraki açılışta kendiliğinden geri gelen bir
// anahtar bozuk görünürdü; bu yüzden değişiklik kabul edilmez ve ayarın nereden geldiği söylenir.
export const kilit: { satirlar: ReadonlyMap<string, number>; uyar: ((satir: number) => void) | null } = { satirlar: new Map(), uyar: null };

/** True = leave it alone; the person has been told · true = dokunma; kişiye söylendi */
export function kilitli(ad: string): boolean {
  const satir = kilit.satirlar.get(ad);
  if (satir === undefined) return false;
  kilit.uyar?.(satir);
  return true;
}
