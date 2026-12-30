// Keeps the selected row of a list in view while the keys walk through it, gliding instead of jumping. One place for it: the launcher, the chat list,
// the panels and the messages.
// Gliding: keys add to one distance that is worked off frame by frame. Held keys feed the same glide, so ten steps are one movement and not ten jumps
// (`behavior: "smooth"` starts a new animation with every press, and they pile up). The distance is relative: rows drawn above meanwhile may move the
// view without disturbing it.
// Tuşlarla gezerken listenin seçili satırını göz önünde tutar; sıçramadan, kayarak. Tek yerdedir: launcher, sohbet listesi, paneller ve mesajlar.
// Süzülme: tuşlar, kare kare tüketilen tek bir mesafeye eklenir. Basılı tutulan tuş aynı süzülmeyi besler; on adım on sıçrama değil tek harekettir
// (`behavior: "smooth"` her basışta yeni animasyon başlatır, üst üste binerler). Mesafe görelidir: bu sırada yukarıda çizilen satırlar görünümü
// kaydırsa da onu bozmaz.
import { hareketVar } from "./hareket";

/** Stiffness of the spring, 1/s: settled after about 5 / YAY seconds · Yayın sertliği, 1/sn: yaklaşık 5 / YAY saniyede oturur */
const YAY = 42;

/** One step of a critically damped spring, exact for any length of frame: starts softly, keeps its speed while keys keep coming, ends without swinging.
 *  A plain slowing-down started every step at full speed: with a held key the list jerked at each repeat (user, 2026-12-30).
 *  Kritik sönümlü yayın bir adımı, her kare uzunluğunda kesin: yumuşak başlar, tuş geldikçe hızını korur, sallanmadan durur.
 *  Düz yavaşlama her adıma tam hızla başlıyordu: basılı tuşta liste her yinelemede silkeleniyordu (kullanıcı, 2026-12-30). */
export function yayAdimi(uzaklik: number, hiz: number, sn: number): [uzaklik: number, hiz: number] {
  const c = hiz + YAY * uzaklik;
  const e = Math.exp(-YAY * sn);
  return [(uzaklik + c * sn) * e, (hiz - YAY * c * sn) * e];
}

let suzulenKutu: HTMLElement | null = null;
/** Way still to go, and how fast it grows (negative while it shrinks) · Kalan yol ve büyüme hızı (kısalırken eksi) */
let suzulmeKalan = 0;
let suzulmeHizi = 0;
/** What whole pixels could not show yet: WebKit keeps no fractions of a scroll position · Tam piksele sığmayan artık: WebKit kaydırma yerinde küsurat tutmaz */
let artik = 0;
let kare = 0;
let an = 0;

/** The one box behind the chosen row of a list (`secimKutusu`). It has a place in the VIEW and glides there while the rows glide under it: at the edge the box stands and the list moves.
 *  Bir listede seçili satırın arkasındaki tek kutu (`secimKutusu`). Yeri GÖRÜNÜMDEDİR, satırlar altından kayarken o oraya süzülür: kenarda kutu durur, liste kayar. */
let kutu_: { el: HTMLElement; liste: HTMLElement; satir: HTMLElement; uzaklik: number; hiz: number } | null = null;

export function kaydirmaDurdur() {
  suzulmeKalan = suzulmeHizi = artik = 0;
}

const satirYeri = (liste: HTMLElement, satir: HTMLElement) => satir.getBoundingClientRect().top - liste.getBoundingClientRect().top - liste.clientTop + liste.scrollTop;

function kutuCiz() {
  if (!kutu_) return;
  const { el, liste, satir, uzaklik } = kutu_;
  // The row's place in the list, plus how far the box is from it in the view while both move · Satırın listedeki yeri, artı ikisi de kayarken kutunun görünümde ona uzaklığı
  el.style.transform = `translate3d(0, ${(satirYeri(liste, satir) + uzaklik - (suzulenKutu === liste ? suzulmeKalan : 0)).toFixed(2)}px, 0)`;
}

function don(simdi: number) {
  kare = 0;
  // The real time since the last frame: on a slow computer the view keeps up with the selection. · Son kareden beri geçen gerçek süre: yavaş bilgisayarda görünüm seçimin gerisinde kalmaz.
  const sn = Math.min(0.2, Math.max(4, simdi - an) / 1000);
  an = simdi;
  const kutu = suzulenKutu;
  if (kutu && suzulmeKalan) {
    if (!kutu.isConnected) kaydirmaDurdur();
    else {
      const [yeni, hiz] = yayAdimi(suzulmeKalan, suzulmeHizi, sn);
      const istenen = suzulmeKalan - yeni + artik;
      const adim = Math.round(istenen);
      const once = kutu.scrollTop;
      if (adim) kutu.scrollTop = once + adim;
      artik = istenen - adim;
      suzulmeKalan = yeni;
      suzulmeHizi = hiz;
      // Arrived, or the end of the list: nothing left to glide over · Varış ya da listenin sonu: süzülecek yer kalmadı
      if (adim && Math.abs(kutu.scrollTop - once) < 0.5) kaydirmaDurdur();
      else if (Math.abs(yeni) < 0.5 && Math.abs(hiz) < 20) {
        kutu.scrollTop += Math.round(yeni + artik);
        kaydirmaDurdur();
      }
    }
  }
  if (kutu_) {
    if (!kutu_.satir.isConnected) kutu_ = null;
    else {
      [kutu_.uzaklik, kutu_.hiz] = yayAdimi(kutu_.uzaklik, kutu_.hiz, sn);
      if (Math.abs(kutu_.uzaklik) < 0.3 && Math.abs(kutu_.hiz) < 20) kutu_.uzaklik = kutu_.hiz = 0;
      kutuCiz();
    }
  }
  if (suzulmeKalan || kutu_?.uzaklik) kare = requestAnimationFrame(don);
}
function basla() {
  if (kare) return;
  an = performance.now();
  kare = requestAnimationFrame(don);
}

export function kaydirmaEkle(kutu: HTMLElement, fark: number) {
  if (suzulenKutu !== kutu) {
    kaydirmaDurdur();
    suzulenKutu = kutu;
  }
  if (Math.abs(fark) < 0.5) return;
  if (!hareketVar()) {
    kutu.scrollTop += fark;
    return;
  }
  suzulmeKalan += fark;
  basla();
}

/** How far the content still has to move: subtract it from a measured place to know where it will be.
 *  İçeriğin daha ne kadar kayacağı: ölçülen yerden çıkarınca varacağı yer bulunur. */
export const kalanYol = (kutu: HTMLElement) => (suzulenKutu === kutu ? suzulmeKalan : 0);

/** The most that is kept free beyond the selected row; a tall row in a panel does not need all of its own height · Seçili satırın ötesinde bırakılan en çok yer; paneldeki yüksek satıra kendi boyu kadarı gerekmez */
const EN_COK_PAY = 64;

/** How far the list must move so that the row `ust`..`alt` stands inside it with `pay` to spare: the list starts to move one row BEFORE its edge, so what
 *  comes next is always seen (user, 2026-12-30).
 *  `ust`..`alt` satırı iki kenardan `pay` kadar içeride dursun diye listenin ne kadar kayacağı: liste kenara varmadan BİR satır önce kaymaya başlar,
 *  sıradaki hep görünür (kullanıcı, 2026-12-30). */
export function kaymaYolu(ust: number, alt: number, pay: number, boy: number): number {
  // Higher than the list itself: from its beginning · Listeden yüksek satır: başından
  if (alt - ust > boy) return ust;
  const p = Math.min(pay, (boy - (alt - ust)) / 2);
  return ust < p ? ust - p : alt > boy - p ? alt - boy + p : 0;
}

export function kaydirarakGoster(kutu: HTMLElement, satir: HTMLElement) {
  const k = kutu.getBoundingClientRect();
  const s = satir.getBoundingClientRect();
  if (!s.height || !k.height) return;
  const stil = getComputedStyle(kutu);
  const ustPay = parseFloat(stil.scrollPaddingTop) || 0;
  const ust = k.top + kutu.clientTop + ustPay;
  const boy = kutu.clientHeight - ustPay - (parseFloat(stil.scrollPaddingBottom) || 0);
  // Never past the ends: the way that is left over would hold back the next step · Uçların ötesine değil: artan yol sonraki adımı geciktirirdi
  const yol = Math.max(-kutu.scrollTop, Math.min(kutu.scrollHeight - kutu.clientHeight - kutu.scrollTop, kaymaYolu(s.top - ust, s.bottom - ust, Math.min(s.height, EN_COK_PAY), boy)));
  // From the last row to the first is not travelled in full: at most half a view of it is seen · Sondan başa bütün yol gezilmez: en çok yarım görünümü görülür
  const kayarak = Math.sign(yol) * Math.min(Math.abs(yol), boy / 2);
  if (yol !== kayarak) kutu.scrollTop += yol - kayarak;
  kaydirmaEkle(kutu, kayarak - kalanYol(kutu));
}

/** Brings the box to a row. Call it BEFORE the list is told to move, so it knows where the box stands now; `aninda` = without a way (mouse, a new list).
 *  Kutuyu bir satıra getirir. Liste kaymaya başlamadan ÖNCE çağrılır ki kutunun şu an nerede durduğunu bilsin; `aninda` = yolsuz (fare, yeni liste). */
export function secimKutusu(el: HTMLElement, liste: HTMLElement, satir: HTMLElement | null, aninda = false) {
  if (!satir) {
    el.style.opacity = "0";
    kutu_ = null;
    return () => {};
  }
  // The same row, the list was only drawn anew: go on from here · Aynı satır, liste yalnızca yeniden çizilmiş: kaldığı yerden
  if (kutu_?.el === el && kutu_.satir === satir) {
    el.style.height = `${satir.offsetHeight}px`;
    return kutuCiz;
  }
  // Where it is seen now, in the view · Şu an görünümde nerede görüldüğü
  const once = kutu_?.el === el && !aninda && hareketVar() ? el.getBoundingClientRect().top : null;
  const hiz = kutu_?.hiz ?? 0;
  el.style.opacity = "1";
  el.style.height = `${satir.offsetHeight}px`;
  return () => {
    // …and where it will be once the list has arrived · …ve liste varınca nerede olacağı
    const uzaklik = once === null ? 0 : once - (satir.getBoundingClientRect().top - kalanYol(liste));
    kutu_ = { el, liste, satir, uzaklik, hiz: once === null ? 0 : hiz };
    // A long way (from the last row to the first) is a jump: a box flying through the list says nothing · Uzun yol (sondan başa) sıçramadır: listenin içinden uçan kutu bir şey anlatmaz
    if (Math.abs(uzaklik) > satir.offsetHeight * 3.5) kutu_.uzaklik = kutu_.hiz = 0;
    if (once === null && kalanYol(liste)) kaydirmaDurdur();
    kutuCiz();
    if (kutu_.uzaklik || kalanYol(liste)) basla();
  };
}
