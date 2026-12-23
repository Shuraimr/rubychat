// Stress run for the preview (`?vitrin`): fires random clicks, right clicks and keys at the interface, about 35 a second, then closes everything and
// checks that nothing is left behind. In the browser console: `(await import("/araclar/zorla.js")).zorla({ tohum: 1, sure: 20000 })`.
// The same seed repeats the same run, so a failure can be looked at again. Preview only: it presses every button it finds.
// Önizleme (`?vitrin`) için zorlama: arayüze saniyede yaklaşık 35 rastgele tıklama, sağ tıklama ve tuş yollar, sonra her şeyi kapatıp geride bir şey
// kalmış mı diye bakar. Tarayıcı konsolunda yukarıdaki satırla koşar. Aynı tohum aynı koşuyu yineler, çıkan hataya yeniden bakılabilir.
// Yalnızca önizlemede: bulduğu her düğmeye basar.
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
// Leaving the account, reloading or opening an outside window would end the run · Hesaptan çıkmak, yenilemek ya da dış pencere açmak koşuyu bitirirdi
const ATLA = /çıkış|oturumu kapat|hesabı sil|yeniden başlat|yenile|sıfırla|dosya|fotoğraf|galeri|kamera|kaydet ve|sign out|restart|^(türkçe|english)|hesaba geç/i;
const TUSLAR = [
  ["Escape"], ["Escape"], [" ", { ctrlKey: true }], ["k", { ctrlKey: true }], ["l", { ctrlKey: true }], ["b", { ctrlKey: true }], ["f", { ctrlKey: true }],
  ["ArrowDown"], ["ArrowUp"], ["ArrowLeft", { altKey: true }], ["ArrowRight", { altKey: true }], ["Tab"], ["Enter"],
];
const gorunur = (e) => {
  const k = e.getBoundingClientRect();
  if (k.width < 4 || k.height < 4 || k.bottom < 1 || k.right < 1 || k.top > innerHeight - 1 || k.left > innerWidth - 1) return false;
  return !e.closest("[inert]") && !e.disabled && getComputedStyle(e).visibility !== "hidden";
};
const ad = (e) => (e.getAttribute("aria-label") || e.innerText || e.className || e.tagName).toString().trim().replace(/\s+/g, " ").slice(0, 40);
/** Open cards, sheets, menus and curtains · Açık kartlar, sayfalar, menüler ve perdeler */
export const acikKatmanlar = () =>
  [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],[role="menu"],.perde')]
    .filter((e) => gorunur(e) && getComputedStyle(e).pointerEvents !== "none")
    .map((e) => `${e.getAttribute("role") ?? "perde"}:${ad(e)}`);

/** Resting cards and menus that something of the page covers, or that reach past the window: a column can trap what is opened inside it.
 *  Yerine oturmuş kartlardan ve menülerden sayfanın bir şeyinin örttüğü ya da pencereden taşanlar: bir sütun, içinde açılanı hapsedebilir. */
export const ortulenler = () =>
  [...document.querySelectorAll('[role="dialog"],[role="alertdialog"],[role="menu"]')]
    .filter((e) => gorunur(e) && getComputedStyle(e).pointerEvents !== "none" && !e.getAnimations().length)
    .flatMap((e) => {
      const k = e.getBoundingClientRect();
      const ne = [];
      if (k.left < -1 || k.top < -1 || k.right > innerWidth + 1 || k.bottom > innerHeight + 1) ne.push(`taşıyor ${[k.left, k.top, k.right, k.bottom].map(Math.round)}`);
      const p = Math.min(24, k.width / 4, k.height / 4);
      for (const [x, y] of [[k.left + p, k.top + p], [k.right - p, k.top + p], [k.left + p, k.bottom - p], [k.right - p, k.bottom - p]]) {
        const u = document.elementFromPoint(x, y);
        if (u && !e.contains(u) && u.closest(".oda, .liste-sutunu, .serit, .ray, .ayar-paneli, .ekran") && !u.closest(".ekran")?.contains(e)) ne.push(`${ad(u)} (${u.className}) örtüyor`);
      }
      return ne.length ? [`${ad(e)}: ${[...new Set(ne)].join("; ")}`] : [];
    });

export async function zorla({ tohum = 1, sure = 15000, aralik = 28 } = {}) {
  let s = tohum >>> 0;
  const rast = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  const hatalar = [];
  const iz = [];
  const not = (m) => hatalar.push({ m: String(m).slice(0, 300), iz: iz.slice(-6).join(" > ") });
  const e1 = (e) => not(e.message);
  const e2 = (e) => not(`söz: ${e.reason?.stack ?? e.reason}`);
  addEventListener("error", e1);
  addEventListener("unhandledrejection", e2);
  const [eskiHata, eskiAc, eskiSec] = [console.error, window.open, HTMLInputElement.prototype.click];
  console.error = (...a) => { not(`konsol: ${a.join(" ")}`); eskiHata(...a); };
  window.open = () => null;
  // Our pointer is not a real one, the browser refuses to capture it · Bizim parmağımız gerçek değil, tarayıcı onu yakalamayı reddeder
  const eskiYakala = Element.prototype.setPointerCapture;
  Element.prototype.setPointerCapture = () => {};
  HTMLInputElement.prototype.click = function () { if (this.type !== "file") eskiSec.call(this); };
  // The page itself went away (a reload, or back past the first entry): leave the last steps for the runner · Sayfanın kendisi gitti (yenileme ya da ilk girdinin gerisi): son adımları koşturana bırak
  addEventListener("pagehide", () => (sessionStorage.zorlaGitti = JSON.stringify({ iz: iz.slice(-12), gecmis: history.state })), { once: true });
  const linkler = (e) => e.target.closest?.("a[href]") && e.preventDefault();
  addEventListener("click", linkler, true);

  const bas = performance.now();
  let adet = 0;
  let enCok = 0;
  let enCokNe = [];
  let enUzun = 0;
  let son = bas;
  while (performance.now() - bas < sure) {
    const z = rast();
    if (z < 0.2) {
      const [key, ek = {}] = TUSLAR[Math.floor(rast() * TUSLAR.length)];
      iz.push((ek.ctrlKey ? "Ctrl+" : ek.altKey ? "Alt+" : "") + key);
      const o = { key, code: key === " " ? "Space" : key.length === 1 ? `Key${key.toUpperCase()}` : key, bubbles: true, cancelable: true, ...ek };
      const h = document.activeElement ?? document.body;
      h.dispatchEvent(new KeyboardEvent("keydown", o));
      h.dispatchEvent(new KeyboardEvent("keyup", o));
    } else {
      const l = [...document.querySelectorAll('button,[role="button"],[role="menuitem"],[role="tab"],[role="switch"],.balon')].filter((e) => gorunur(e) && !ATLA.test(ad(e)));
      // One vote per name, or thirty message avatars would take most of the clicks · Ad başına bir oy; yoksa otuz mesaj avatarı tıklamaların çoğunu alırdı
      const adlar = [...new Set(l.map(ad))];
      const secilen = adlar[Math.floor(rast() * adlar.length)];
      const e = l.find((x) => ad(x) === secilen);
      if (e) {
        const k = e.getBoundingClientRect();
        const x = Math.min(innerWidth - 2, Math.max(1, k.left + k.width / 2));
        const y = Math.min(innerHeight - 2, Math.max(1, k.top + k.height / 2));
        // Press what is really on top at that point, as a finger would · O noktada gerçekten üstte olana bas, parmak gibi
        const ust = document.elementFromPoint(x, y) ?? e;
        const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 1, pointerType: "mouse", isPrimary: true };
        const sag = z > 0.92;
        iz.push((sag ? "sağ:" : "") + ad(ust.closest("button,[role]") ?? ust));
        if (sag) ust.dispatchEvent(new MouseEvent("contextmenu", { ...o, button: 2 }));
        else {
          ust.dispatchEvent(new PointerEvent("pointerdown", o));
          ust.dispatchEvent(new MouseEvent("mousedown", o));
          ust.dispatchEvent(new PointerEvent("pointerup", o));
          ust.dispatchEvent(new MouseEvent("mouseup", o));
          ust.dispatchEvent(new MouseEvent("click", { ...o, detail: 1 }));
        }
      }
    }
    adet++;
    if (adet % 6 === 0) {
      const a = acikKatmanlar();
      if (a.length > enCok) [enCok, enCokNe] = [a.length, [...a, `iz: ${iz.slice(-5).join(" > ")}`]];
      // Two cards or menus of the same kind can only be a leftover · Aynı türden iki kart ya da menü ancak artık olabilir
      const cift = a.filter((x, i) => a.indexOf(x) !== i && !x.startsWith("perde"));
      if (cift.length) not(`çift: ${cift.join(", ")}`);
      for (const o of ortulenler()) not(`örtülü: ${o}`);
    }
    await bekle(aralik);
    const simdi = performance.now();
    enUzun = Math.max(enUzun, simdi - son);
    son = simdi;
  }
  const gecen = performance.now() - bas;
  await bekle(1500);
  const bitince = acikKatmanlar();
  // Now close everything the calm way · Şimdi her şeyi sakince kapat
  let esc = 0;
  for (; esc < 25 && (acikKatmanlar().length || history.state?.kat); esc++) {
    (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    await bekle(350);
  }
  await bekle(600);
  // Closed but still in the page: rooms, sheets, the splash. The three hidden `.acilir` menus are kept ready on purpose.
  // Kapanmış ama hâlâ sayfada: odalar, sayfalar, açılış ekranı. Üç gizli `.acilir` menü bilerek hazır tutulur.
  const artik = [...document.querySelectorAll('[role="dialog"][inert],.sayfa[inert]')].map((e) => e.className);
  const odalar = [...document.querySelectorAll(".oda-yuva > .oda, .oda-katman > .oda")];
  if (odalar.length > 1)
    artik.push(`${odalar.length} oda`, ...odalar.slice(0, -1).map((o) => `${ad(o.querySelector("header") ?? o)}: ` + [...o.querySelectorAll("[inert]")].filter((e) => !e.matches(".acilir,.eylemler")).map((e) => `${e.className}|${e.getAnimations().map((a) => `${a.playState} ${a.currentTime}`)}`).join(" ; ")));
  removeEventListener("error", e1);
  removeEventListener("unhandledrejection", e2);
  removeEventListener("click", linkler, true);
  console.error = eskiHata;
  window.open = eskiAc;
  Element.prototype.setPointerCapture = eskiYakala;
  HTMLInputElement.prototype.click = eskiSec;
  const tekil = new Map();
  for (const h of hatalar) tekil.set(h.m, { ...h, kez: (tekil.get(h.m)?.kez ?? 0) + 1 });
  return { tohum, adet, hiz: Math.round((adet * 1000) / gecen), enUzunMs: Math.round(enUzun), enCok, enCokNe, bitince, esc, kalan: acikKatmanlar(), artik, gecmis: history.state, govde: document.body.innerText.length, hatalar: [...tekil.values()].slice(0, 8), son: iz.slice(-25) };
}
