/** Snow season for decorations: 15 December to 7 January, by the device's own calendar.
 *  Süslerin kar mevsimi: cihazın takvimiyle 15 Aralık – 7 Ocak. */
export function yilbasiMi(gun: Date): boolean {
  const ay = gun.getMonth();
  return (ay === 11 && gun.getDate() >= 15) || (ay === 0 && gun.getDate() <= 7);
}
