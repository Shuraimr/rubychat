// Swipe-down-to-dismiss Svelte action for bottom-rising sheets and full-screen overlays on phones.
// Works from a handle selector at any scroll position, or from anywhere inside the content when every scrollable ancestor
// under the finger starts at the top (scrollTop <= 1). Tracks the finger 1:1, closes past distance/velocity thresholds,
// or returns smoothly without overshoot. Completely inactive on desktop (`etkin() === false`).
// Telefonda alttan açılan sayfalar ve tam ekran katmanlar için aşağı kaydırıp kapatma Svelte eylemi.
// Tutamak seçicisinden her konumda, içerikten ise parmağın altındaki tüm kaydırılabilir üst öğeler en üstteyken (scrollTop <= 1)
// çalışır. Parmağı birebir izler; eşik/hıza göre kapatır ya da yaylanmadan geri döner. Masaüstünde tamamen kapalıdır (`etkin() === false`).
import { titret } from "./dokunma";
import { egri, hareketVar, sureMs } from "./hareket";

export interface AsagiKaydirSecenek {
  /** Whether swipe-down dismissal is currently allowed (false on desktop or non-dismissible sheets). · Aşağı kaydırıp kapatmanın şu an etkin olup olmadığı (masaüstünde veya kapatılamaz sayfalarda false). */
  etkin: boolean | (() => boolean);
  /** Called once the sheet has finished sliding out (or immediately when reduced motion is on). · Sayfa aşağıdan tamamen çıkınca (veya azaltılmış harekette hemen) çağrılır. */
  kapat: () => void;
  /** Optional backdrop scrim element faded proportionally with the drag distance. · Sürükleme mesafesiyle orantılı soldurulan isteğe bağlı perde öğesi. */
  perde?: () => HTMLElement | null | undefined;
  /** Optional handle/header selector where downward dragging is allowed regardless of inner scroll position. · İç kaydırma konumundan bağımsız olarak aşağı sürüklemeye izin verilen isteğe bağlı tutamak/başlık seçicisi. */
  tutamakSecici?: string;
}

/** Interactive controls that own vertical drags (range sliders, crop canvases, opt-out zones) must not dismiss the sheet. · Dikey sürüklemeye sahip etkileşimli öğeler (kaydırıcılar, kırpma tuvalleri, dışlanan alanlar) sayfayı kapatmamalı. */
function engelMi(hedef: EventTarget | null, kok: HTMLElement): boolean {
  for (let e = hedef instanceof Element ? hedef : null; e && e !== kok; e = e.parentElement) {
    if (e.matches('input[type="range"], [role="slider"], canvas, [data-asagi-kaydir-yok]')) return true;
  }
  return false;
}

/** True when every vertically scrollable container between the touched target and `kok` is at the top. · Dokunulan hedef ile `kok` arasındaki her dikey kaydırılabilir kap en üstteyse true. */
function icerikEnUstteMi(hedef: EventTarget | null, kok: HTMLElement): boolean {
  for (let e = hedef instanceof Element ? hedef : null; e; e = e.parentElement) {
    const stil = getComputedStyle(e);
    if (/(auto|scroll)/.test(stil.overflowY) && e.scrollHeight > e.clientHeight + 1 && e.scrollTop > 1) {
      return false;
    }
    if (e === kok) break;
  }
  return true;
}

/** Whether the touch started inside a handle area (excluding interactive controls like buttons/links inside it). · Dokunuşun tutamak alanında başlayıp başlamadığı (içindeki düğme/bağlantı gibi etkileşimli öğeler hariç). */
function tutamaktaMi(hedef: EventTarget | null, kok: HTMLElement, secici?: string): boolean {
  if (!secici || !(hedef instanceof Element)) return false;
  const tutamak = hedef.closest(secici);
  if (!tutamak || !kok.contains(tutamak)) return false;
  return !hedef.closest("button, a, input, select, textarea");
}

const TUTAMAK_ESIK = 6;
const ICERIK_ESIK = 8;

export function asagiKaydir(node: HTMLElement, secenek: AsagiKaydirSecenek) {
  let ayar = secenek;
  let dokunmaId: number | null = null;
  let fareId: number | null = null;
  let bx = 0;
  let by = 0;
  let dy = 0;
  let sonY = 0;
  let sonT = 0;
  let hiz = 0;
  let tutamak = false;
  let suruyor = false;
  let reddedildi = false;
  let kapaniyor = false;
  let perdeEl: HTMLElement | null = null;
  let cikAnim: Animation | null = null;
  let perdeAnim: Animation | null = null;
  let geriZ: ReturnType<typeof setTimeout> | undefined;

  const etkinMi = () => (typeof ayar.etkin === "function" ? ayar.etkin() : ayar.etkin);

  const temizle = () => {
    clearTimeout(geriZ);
    node.style.removeProperty("transform");
    node.style.removeProperty("transition");
    node.style.removeProperty("will-change");
    if (perdeEl) {
      perdeEl.style.removeProperty("opacity");
      perdeEl.style.removeProperty("transition");
      perdeEl.style.removeProperty("will-change");
      perdeEl = null;
    }
  };

  const uygula = (y: number) => {
    node.style.transform = `translate3d(0, ${y}px, 0)`;
    if (perdeEl) {
      const h = Math.max(node.offsetHeight, 1);
      perdeEl.style.opacity = String(Math.max(0, 1 - y / h));
    }
  };

  const suruklemeBaslat = () => {
    clearTimeout(geriZ);
    suruyor = true;
    perdeEl = ayar.perde?.() ?? null;
    node.style.transition = "none";
    node.style.willChange = "transform";
    if (perdeEl) {
      perdeEl.style.transition = "none";
      perdeEl.style.willChange = "opacity";
    }
  };

  const suruklemeBitir = (iptal: boolean) => {
    if (!suruyor) return;
    suruyor = false;
    const h = Math.max(node.offsetHeight, 1);
    const mesafeEsigi = Math.min(h * 0.28, 180);
    const cik = !iptal && (dy >= mesafeEsigi || (hiz > 0.5 && dy > 24));

    if (!hareketVar()) {
      temizle();
      if (cik) ayar.kapat();
      return;
    }

    if (cik) {
      kapaniyor = true;
      titret(8);
      // Finish from the finger's release position straight off the bottom without hesitation.
      // Parmağın bıraktığı yerden duraksamadan aşağı doğru çıkışı tamamla.
      const sure = Math.max(100, Math.min(sureMs("--sure-hizli") * 1.6 || 200, (h - dy) / Math.max(hiz, 1.4)));
      let bitti = false;
      const bitir = () => {
        if (bitti) return;
        bitti = true;
        node.style.visibility = "hidden";
        if (perdeEl) perdeEl.style.visibility = "hidden";
        cikAnim?.cancel();
        perdeAnim?.cancel();
        cikAnim = null;
        perdeAnim = null;
        temizle();
        ayar.kapat();
      };
      if (perdeEl) {
        perdeAnim = perdeEl.animate([{ opacity: perdeEl.style.opacity || "1" }, { opacity: "0" }], {
          duration: sure,
          easing: "linear",
          fill: "forwards",
        });
      }
      cikAnim = node.animate([{ transform: `translate3d(0, ${dy}px, 0)` }, { transform: "translate3d(0, 100%, 0)" }], {
        duration: sure,
        easing: egri("--egri-giris"),
        fill: "forwards",
      });
      cikAnim.onfinish = bitir;
      cikAnim.oncancel = bitir;
      return;
    }

    // Snap back smoothly WITHOUT overshoot (--egri-cikis is critically damped). · Yaylanmadan yumuşakça geri dön (--egri-cikis taşmasızdır).
    const sure = sureMs("--sure-orta") || 200;
    const egr = egri("--egri-cikis");
    node.style.transition = `transform ${sure}ms ${egr}`;
    node.style.transform = "translate3d(0, 0, 0)";
    if (perdeEl) {
      perdeEl.style.transition = `opacity ${sure}ms linear`;
      perdeEl.style.opacity = "1";
    }
    geriZ = setTimeout(temizle, sure + 40);
  };

  // ---- Touch events: handle both grab handle and scrolled-to-top content without WebView pointercancel drops ----
  // ---- Dokunma olayları: WebView pointercancel kesintisi olmadan hem tutamak hem en üstteki içerikte çalışır ----
  const dokunBasla = (e: TouchEvent) => {
    if (kapaniyor || dokunmaId !== null || e.touches.length !== 1 || !etkinMi()) return;
    if (engelMi(e.target, node)) return;
    const t = e.touches[0];
    tutamak = tutamaktaMi(e.target, node, ayar.tutamakSecici);
    if (!tutamak && !icerikEnUstteMi(e.target, node)) return;
    dokunmaId = t.identifier;
    bx = t.clientX;
    by = sonY = t.clientY;
    sonT = e.timeStamp;
    dy = hiz = 0;
    suruyor = false;
    reddedildi = false;
  };

  const dokunOynat = (e: TouchEvent) => {
    if (dokunmaId === null || reddedildi || kapaniyor) return;
    let t: Touch | null = null;
    for (let i = 0; i < e.touches.length; i++) {
      if (e.touches[i].identifier === dokunmaId) {
        t = e.touches[i];
        break;
      }
    }
    if (!t) return;
    const mx = t.clientX - bx;
    const my = t.clientY - by;
    if (!suruyor) {
      const esik = tutamak ? TUTAMAK_ESIK : ICERIK_ESIK;
      if (Math.abs(mx) < esik && Math.abs(my) < esik) return;
      // Reject upward scrolls, horizontal swipes, or content that scrolled away before crossing the threshold.
      // Yukarı kaydırmaları, yatay kaydırmaları veya eşik geçilmeden kayan içeriği reddet.
      if (my <= 0 || Math.abs(my) < Math.abs(mx) * 1.25 || (!tutamak && !icerikEnUstteMi(e.target, node))) {
        reddedildi = true;
        return;
      }
      suruklemeBaslat();
    }
    // Block native scroll / pull-to-refresh once sheet dismissal has locked in. · Kapatma sürüklemesi kilitlenince yerel kaydırmayı engelle.
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - sonT;
    if (dt > 0) hiz = 0.7 * ((t.clientY - sonY) / dt) + 0.3 * hiz;
    sonY = t.clientY;
    sonT = e.timeStamp;
    const esik = tutamak ? TUTAMAK_ESIK : ICERIK_ESIK;
    dy = Math.max(0, my - esik);
    if (hareketVar()) uygula(dy);
  };

  const dokunBitir = (e: TouchEvent) => {
    if (dokunmaId === null) return;
    let bitti = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === dokunmaId) {
        bitti = true;
        break;
      }
    }
    if (!bitti) return;
    dokunmaId = null;
    reddedildi = false;
    suruklemeBitir(e.type === "touchcancel");
  };

  // ---- Mouse fallback strictly on the handle when a narrow window renders the mobile sheet (never runs on desktop layouts) ----
  // ---- Dar pencere mobil sayfayı çizdiğinde yalnızca tutamakta fare yedeği (masaüstü düzeninde hiç çalışmaz) ----
  const fareBasla = (e: PointerEvent) => {
    if (kapaniyor || e.pointerType !== "mouse" || e.button !== 0 || fareId !== null || !etkinMi()) return;
    if (!tutamaktaMi(e.target, node, ayar.tutamakSecici)) return;
    fareId = e.pointerId;
    bx = e.clientX;
    by = sonY = e.clientY;
    sonT = e.timeStamp;
    dy = hiz = 0;
    tutamak = true;
    suruyor = false;
    reddedildi = false;
    try {
      node.setPointerCapture(e.pointerId);
    } catch {
      /* ignore · yoksay */
    }
  };

  const fareOynat = (e: PointerEvent) => {
    if (e.pointerId !== fareId || reddedildi || kapaniyor) return;
    const mx = e.clientX - bx;
    const my = e.clientY - by;
    if (!suruyor) {
      if (Math.abs(mx) < TUTAMAK_ESIK && Math.abs(my) < TUTAMAK_ESIK) return;
      if (my <= 0 || Math.abs(my) < Math.abs(mx)) {
        reddedildi = true;
        return;
      }
      suruklemeBaslat();
    }
    const dt = e.timeStamp - sonT;
    if (dt > 0) hiz = 0.7 * ((e.clientY - sonY) / dt) + 0.3 * hiz;
    sonY = e.clientY;
    sonT = e.timeStamp;
    dy = Math.max(0, my - TUTAMAK_ESIK);
    if (hareketVar()) uygula(dy);
  };

  const fareBitir = (e: PointerEvent) => {
    if (e.pointerId !== fareId) return;
    fareId = null;
    reddedildi = false;
    suruklemeBitir(e.type === "pointercancel");
  };

  node.addEventListener("touchstart", dokunBasla, { passive: true });
  node.addEventListener("touchmove", dokunOynat, { passive: false });
  node.addEventListener("touchend", dokunBitir, { passive: true });
  node.addEventListener("touchcancel", dokunBitir, { passive: true });
  node.addEventListener("pointerdown", fareBasla);
  node.addEventListener("pointermove", fareOynat);
  node.addEventListener("pointerup", fareBitir);
  node.addEventListener("pointercancel", fareBitir);

  return {
    update(yeni: AsagiKaydirSecenek) {
      ayar = yeni;
      // Persistent layers (e.g. minimised call overlays) stay mounted when hidden; reset dismissal state when reopened.
      // Kalıcı katmanlar (ör. küçültülmüş arama ekranları) gizliyken bağlı kalır; yeniden açılınca kapatma durumunu sıfırla.
      if (kapaniyor && etkinMi()) {
        kapaniyor = false;
        cikAnim?.cancel();
        perdeAnim?.cancel();
        cikAnim = null;
        perdeAnim = null;
        node.style.removeProperty("visibility");
        temizle();
      }
    },
    destroy() {
      clearTimeout(geriZ);
      if (cikAnim) {
        cikAnim.onfinish = null;
        cikAnim.oncancel = null;
        cikAnim.cancel();
        cikAnim = null;
      }
      if (perdeAnim) {
        perdeAnim.cancel();
        perdeAnim = null;
      }
      node.removeEventListener("touchstart", dokunBasla);
      node.removeEventListener("touchmove", dokunOynat);
      node.removeEventListener("touchend", dokunBitir);
      node.removeEventListener("touchcancel", dokunBitir);
      node.removeEventListener("pointerdown", fareBasla);
      node.removeEventListener("pointermove", fareOynat);
      node.removeEventListener("pointerup", fareBitir);
      node.removeEventListener("pointercancel", fareBitir);
    },
  };
}
