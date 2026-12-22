/**
 * How the tiles of a call share the free space: the arrangement with the largest tiles that all fit. Tiles used to follow the width
 * alone, so on a phone held sideways the second row covered the first.
 * Arama kutularının boş yeri nasıl paylaştığı: hepsi sığarken kutuların en büyük olduğu dizilim. Kutular önceden yalnızca genişliğe
 * uyuyordu; yan tutulan telefonda ikinci sıra birincinin üstüne biniyordu.
 */
export const ARALIK = 12;
const EN_COK = 360;
/** Below this a face says nothing any more: the grid scrolls instead · Bundan küçüğünde yüz seçilmez: ızgara bunun yerine kayar */
const EN_AZ = 120;
const ORAN = 4 / 3;
/** What an empty place in the last row costs: three in a row look better than two and one alone · Son sıradaki boş yerin bedeli: yan yana üç kişi, iki kişi ve altta tek kişiden iyi durur */
const BOSLUK_BEDELI = 0.1;

export function dizilim(kisi: number, en: number, boy: number): { sutun: number; kutu: number } {
  const n = Math.max(1, kisi);
  let iyi = { sutun: 1, kutu: EN_AZ };
  let enIyi = -Infinity;
  for (let sutun = 1; sutun <= n; sutun++) {
    // On an upright phone one long column leaves both sides empty. · Dik telefonda tek uzun sütun iki yanı boş bırakır.
    if (n > 2 && sutun === 1 && en < boy) continue;
    const sira = Math.ceil(n / sutun);
    const enden = (en - (sutun - 1) * ARALIK) / sutun;
    const boydan = ((boy - (sira - 1) * ARALIK) / sira) * ORAN;
    const kutu = Math.min(EN_COK, enden, boydan);
    // Equally large tiles: the block shaped like the free space wins, so two sit side by side on a wide window and four sit two by two.
    // Kutular eşit büyükse blok boş yere benzeyen kazanır: geniş pencerede iki kişi yan yana, dört kişi ikişer ikişer oturur.
    const bicim = Math.abs(Math.log((sutun * ORAN) / sira / (en / Math.max(1, boy))));
    const puan = kutu * (1 - BOSLUK_BEDELI * (sutun * sira - n)) - bicim * 0.01;
    if (puan > enIyi) {
      enIyi = puan;
      iyi = { sutun, kutu: Math.floor(Math.max(kutu, Math.min(EN_AZ, enden))) };
    }
  }
  return iyi;
}
