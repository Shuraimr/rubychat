// Anchor tracker and popover positioning for desktop sheets and palettes.
// Records the last clicked/keyboard-activated trigger button so modals open beside it on wide screens.
// Masaüstü sayfaları ve paletler için çapa izleyici ve açılır kart konumlandırma.
// Son tıklanan veya klavyeyle etkinleştirilen tetikleyici düğmeyi tutar; pencereler geniş ekranda onun yanında açılır.

const CAPA_SECICI = "button, a, [role=button], [role=menuitem], [data-capa]";
const KENAR_PAY = 8;
const YAN_ESIK = 140;
const ALT_YETERLI = 320;
const EN_AZ_YUKSEKLIK = 120;
/** Less than this on either side squeezes a form until its list shows two rows · İki yanda da bundan azı, formu listesi iki satır gösterene dek sıkıştırır */
const RAHAT_YUKSEKLIK = 440;
/** A row as wide as its page has no "beside": above or below is where its card goes, from this height on · Sayfası kadar geniş satırın "yanı" yoktur: kartı bu yükseklikten itibaren üstüne ya da altına gelir */
const SATIR_YUKSEKLIK = 280;
/** A card may cover its button only when less than this share of its content would be seen otherwise · Kart düğmesinin üstüne ancak içeriğinin bundan azı görünecekse gelir */
const GORUNEN_PAY = 0.75;
/** The scrolling part of a page, under its header · Sayfanın başlığının altında kayan bölümü */
const SAYFA_SECICI = ".ay-icerik";

interface CapaKaydi {
  oge: Element | null;
  dikdortgen: DOMRect;
  x: number;
  y: number;
  zaman: number;
  yanda: boolean;
  sayfa: DOMRect | null;
}

export interface CapaAyrinti {
  /** Snapshot rect at capture time · Yakalama anındaki dikdörtgen */
  dikdortgen: DOMRect;
  /** Trigger element while still in the DOM · Hâlâ DOM'daysa tetikleyici öğe */
  oge: Element | null;
  /** Whether the anchor belongs to the left rail or compact strip · Çapa sol rayda veya kompakt şeritte mi */
  yanda: boolean;
  /** The page the trigger is in; its card stays inside · Tetikleyicinin bulunduğu sayfa; kartı onun içinde kalır */
  sayfa?: DOMRect | null;
}

export interface AcilirKonum {
  sol: number;
  ust?: number;
  alt?: number;
  maxYukseklik: number;
  kok: string;
}

let kayit: CapaKaydi | null = null;

/** Never anchor popovers to text inputs or editable fields · Açılır kartları asla yazı alanlarına çapalama */
function yaziAlaniMi(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  const yakin = el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], [role='textbox'], [role='searchbox'], [role='combobox']");
  if (!yakin) return false;
  if (yakin instanceof HTMLInputElement) {
    return !["button", "submit", "reset", "checkbox", "radio", "file"].includes(yakin.type);
  }
  return true;
}

function yandaMi(oge: Element | null, r: DOMRect): boolean {
  return r.right < YAN_ESIK || !!oge?.closest("nav.ray, nav.serit");
}

const sayfasi = (oge: Element | null): DOMRect | null => oge?.closest(SAYFA_SECICI)?.getBoundingClientRect() ?? null;

function isaretciBas(e: PointerEvent) {
  const hedef = e.target instanceof Element ? e.target : e.target instanceof Node ? e.target.parentElement : null;
  if (!hedef || yaziAlaniMi(hedef)) {
    kayit = null;
    return;
  }
  const oge = hedef.closest(CAPA_SECICI);
  if (!oge || yaziAlaniMi(oge)) {
    kayit = null;
    return;
  }
  const r = oge.getBoundingClientRect();
  // Cache the rect at pointerdown so opening a sheet on click does not force a synchronous layout pass before frame 0.
  // Dikdörtgeni pointerdown anında sakla; tıklamada sayfa açılırken 0. kare öncesi senkron düzen hesabı zorlanmasın.
  kayit = {
    oge,
    dikdortgen: r,
    x: e.clientX,
    y: e.clientY,
    zaman: Date.now(),
    yanda: yandaMi(oge, r),
    sayfa: sayfasi(oge),
  };
}

function tusBas(e: KeyboardEvent) {
  if (e.key === "Control" || e.key === "Shift" || e.key === "Alt" || e.key === "Meta") return;
  if ((e.key === "Enter" || e.key === " ") && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const etkin = document.activeElement;
    if (etkin instanceof Element && !yaziAlaniMi(etkin)) {
      const dugme = etkin.closest(CAPA_SECICI);
      if (dugme && !yaziAlaniMi(dugme)) {
        const r = dugme.getBoundingClientRect();
        kayit = {
          oge: dugme,
          dikdortgen: r,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          zaman: Date.now(),
          yanda: yandaMi(dugme, r),
          sayfa: sayfasi(dugme),
        };
        return;
      }
    }
  }
  // Keyboard shortcuts (Ctrl+Space, ?, etc.) are not button activations, so clear any stale pointer anchor.
  // Klavye kısayolları (Ctrl+Space, ? vb.) düğme etkinleştirmesi değildir; eski işaretçi çapasını temizle.
  kayit = null;
}

/**
 * Returns the detailed anchor record within `enFazlaMs`, or null if expired.
 * Reuses the rect captured on pointerdown/keydown to avoid synchronous reflow on modal mount.
 * `enFazlaMs` süresi içindeki ayrıntılı çapa kaydını döndürür; süre geçtiyse null döner.
 * Açılışta senkron düzen hesabını önlemek için pointerdown/keydown anında yakalanan dikdörtgeni kullanır.
 */
export function sonCapaAyrinti(enFazlaMs = 1000): CapaAyrinti | null {
  if (!kayit || Date.now() - kayit.zaman > enFazlaMs) return null;
  const r = kayit.dikdortgen;
  if (r.width > 0 && r.height > 0) {
    return {
      dikdortgen: r,
      oge: kayit.oge && kayit.oge.isConnected ? kayit.oge : null,
      yanda: kayit.yanda,
      sayfa: kayit.sayfa,
    };
  }
  const nokta = new DOMRect(kayit.x, kayit.y, 0, 0);
  return { dikdortgen: nokta, oge: null, yanda: kayit.yanda || nokta.right < YAN_ESIK };
}

/**
 * Computes fixed coordinates, max-height and transform-origin for an anchored popover card.
 * Çapaya tutunan açılır kart için sabit koordinatları, en büyük yüksekliği ve transform-origin değerini hesaplar.
 */
export function capaKonumla(
  ayrinti: CapaAyrinti,
  hedefGenislik: number,
  vw = window.innerWidth,
  vh = window.innerHeight,
  yenidenOlc = false,
  /** Height its content asks for, once known: a card that would scroll looks for a roomier place · Biliniyorsa içeriğin istediği boy: kayacak olan kart daha geniş bir yer arar */
  istenen = 0,
): AcilirKonum {
  // Only re-measure on window resize so initial open never forces a synchronous layout pass before the enter animation.
  // Yalnızca pencere boyutu değişince yeniden ölç; ilk açılışta giriş animasyonu öncesi senkron düzen hesabı zorlanmasın.
  let r = ayrinti.dikdortgen;
  let sayfa = ayrinti.sayfa ?? null;
  if (yenidenOlc && ayrinti.oge && ayrinti.oge.isConnected) {
    const taze = ayrinti.oge.getBoundingClientRect();
    if (taze.width > 0 && taze.height > 0) r = taze;
    sayfa = sayfasi(ayrinti.oge);
  }

  const w = Math.min(hedefGenislik, Math.max(0, vw - KENAR_PAY * 2));
  const yanda = ayrinti.yanda || r.right < YAN_ESIK || (!!ayrinti.oge?.isConnected && !!ayrinti.oge.closest("nav.ray, nav.serit"));

  if (yanda) {
    const sol = Math.max(KENAR_PAY, Math.min(r.right + KENAR_PAY, vw - w - KENAR_PAY));
    const ustYari = (r.top + r.bottom) / 2 <= vh / 2;
    if (ustYari) {
      const ust = Math.max(KENAR_PAY, Math.min(r.top, vh - KENAR_PAY - Math.max(EN_AZ_YUKSEKLIK, istenen)));
      const maxYukseklik = Math.max(EN_AZ_YUKSEKLIK, vh - ust - KENAR_PAY);
      return { sol, ust, maxYukseklik, kok: "left top" };
    }
    const alt = Math.max(KENAR_PAY, Math.min(vh - r.bottom, vh - KENAR_PAY - Math.max(EN_AZ_YUKSEKLIK, istenen)));
    const maxYukseklik = Math.max(EN_AZ_YUKSEKLIK, vh - alt - KENAR_PAY);
    return { sol, alt, maxYukseklik, kok: "left bottom" };
  }

  // The card belongs to the page its button is in: over that page's header it hid the title and the way back, over the next column it
  // covered something it has nothing to do with (user, 2026-12-26). A page too narrow for it leaves only the window as the limit.
  // Kart, düğmesinin bulunduğu sayfaya aittir: sayfanın başlığına çıkınca adı ve geri yolunu, yan sütuna geçince ilgisi olmayan bir şeyi
  // örtüyordu (kullanıcı, 2026-12-26). Karta dar gelen sayfada sınır yalnızca penceredir.
  // A page still sliding in reaches past the window: a quick click would have put the card out there with it. · Daha kayarak giren sayfa pencereden taşar: hızlı bir tıklama kartı da onunla dışarı koyardı.
  const icinde = sayfa && sayfa.width >= w + KENAR_PAY * 2 && sayfa.height >= SATIR_YUKSEKLIK && sayfa.left + w + KENAR_PAY * 2 <= vw ? sayfa : null;
  const solSinir = Math.max(KENAR_PAY, icinde ? icinde.left + KENAR_PAY : 0);
  const sagSinir = Math.min(vw - KENAR_PAY, icinde ? icinde.right - KENAR_PAY : vw);
  const ustSinir = Math.max(KENAR_PAY, icinde ? icinde.top + KENAR_PAY / 2 : 0);
  const altSinir = Math.min(vh - KENAR_PAY, icinde ? icinde.bottom - KENAR_PAY : vh);
  const boy = altSinir - ustSinir;

  const altKalan = altSinir - r.bottom - KENAR_PAY;
  const ustKalan = r.top - KENAR_PAY - ustSinir;
  const asagi = istenen > altKalan && ustKalan > altKalan ? false : altKalan >= ALT_YETERLI || altKalan >= ustKalan;

  const sol = r.left + w <= sagSinir ? Math.max(solSinir, r.left) : Math.max(solSinir, Math.min(r.right - w, sagSinir - w));

  const ox = Math.round(Math.max(0, Math.min(w, (r.left + r.right) / 2 - sol)));

  const sagda = r.right + KENAR_PAY + w <= sagSinir;
  const yaninda = sagda || r.left - KENAR_PAY - w >= solSinir;
  const rahat = icinde && !yaninda ? SATIR_YUKSEKLIK : RAHAT_YUKSEKLIK;
  const enCok = Math.max(altKalan, ustKalan);
  const dar = enCok < rahat || (yaninda ? enCok < istenen : enCok < istenen * GORUNEN_PAY);
  const enUst = dar ? altSinir - Math.min(Math.max(RAHAT_YUKSEKLIK, istenen), boy) : Infinity;
  // Neither above nor below has room: the card stands to the right or left of its button, so the button stays in sight. Only where there
  // is no room for that either does it move up over the button.
  // Ne altta ne üstte yer var: kart düğmesinin sağında ya da solunda durur, düğme görünür kalır. Yalnızca buna da yer yoksa düğmenin üstüne kayar.
  if (enUst < r.bottom + KENAR_PAY && yaninda) {
    const ust = Math.max(ustSinir, Math.min(r.top, enUst));
    return { sol: sagda ? r.right + KENAR_PAY : r.left - KENAR_PAY - w, ust, maxYukseklik: Math.max(EN_AZ_YUKSEKLIK, altSinir - ust), kok: `${sagda ? "left" : "right"} top` };
  }
  if (asagi || enUst !== Infinity) {
    const ust = Math.max(ustSinir, Math.min(r.bottom + KENAR_PAY, altSinir - EN_AZ_YUKSEKLIK, enUst));
    return { sol, ust, maxYukseklik: Math.max(EN_AZ_YUKSEKLIK, altSinir - ust), kok: `${ox}px top` };
  }

  const alt = Math.max(KENAR_PAY, Math.min(vh - r.top + KENAR_PAY, vh - ustSinir - EN_AZ_YUKSEKLIK));
  return { sol, alt, maxYukseklik: Math.max(EN_AZ_YUKSEKLIK, vh - alt - ustSinir), kok: `${ox}px bottom` };
}

/**
 * Starts document-level capture listeners for pointer and keyboard triggers; returns the cleanup callback.
 * İşaretçi ve klavye tetikleyicileri için belge düzeyinde yakalama dinleyicilerini başlatır; kaldırma işlevini döndürür.
 */
export function capaBaslat(): () => void {
  document.addEventListener("pointerdown", isaretciBas, true);
  document.addEventListener("keydown", tusBas, true);
  return () => {
    document.removeEventListener("pointerdown", isaretciBas, true);
    document.removeEventListener("keydown", tusBas, true);
  };
}
