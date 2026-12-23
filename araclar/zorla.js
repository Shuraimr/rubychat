// Stress run for the preview (`?vitrin`): fires random clicks, right clicks and keys at the interface, about 35 a second, then closes everything and
// checks that nothing is left behind. In the browser console: `(await import("/araclar/zorla.js")).zorla({ tohum: 1, sure: 20000 })`.
// The same seed repeats the same run, so a failure can be looked at again. Preview only: it presses every button it finds.
// Önizleme (`?vitrin`) için zorlama: arayüze saniyede yaklaşık 35 rastgele tıklama, sağ tıklama ve tuş yollar, sonra her şeyi kapatıp geride bir şey
// kalmış mı diye bakar. Tarayıcı konsolunda yukarıdaki satırla koşar. Aynı tohum aynı koşuyu yineler, çıkan hataya yeniden bakılabilir.
// Yalnızca önizlemede: bulduğu her düğmeye basar.
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
// Leaving the account, reloading or opening an outside window would end the run · Hesaptan çıkmak, yenilemek ya da dış pencere açmak koşuyu bitirirdi
const ATLA = /çıkış|oturumu kapat|hesabı sil|yeniden başlat|yenile|sıfırla|dosya|fotoğraf|galeri|kamera|kaydet ve|sign out|restart|^(türkçe|english)|hesaba geç|hesap ekle|add account/i;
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

/** The keyboard ring of every control on the screen, as the style sheets would draw it: it has to stay inside the control, have the control's corners,
 *  stand out from what is under it, and not lie beneath the control's own picture. Focus is only imitated (each `:focus-visible` rule gets a twin that
 *  listens to an attribute), so it also works in a window that has no focus.
 *  Ekrandaki her öğenin klavye halkası, stillerin çizeceği hâliyle: öğenin içinde kalmalı, onun köşelerini almalı, altındakinden ayırt edilmeli ve
 *  öğenin kendi resminin altında kalmamalı. Odak yalnızca taklit edilir (her `:focus-visible` kuralının, bir özniteliği dinleyen ikizi eklenir);
 *  böylece odağı olmayan pencerede de çalışır. */
export function halkaHatalari(gorulen = new Set()) {
  const ikizle = (kap) => {
    for (let i = kap.cssRules.length - 1; i >= 0; i--) {
      const k = kap.cssRules[i];
      if (k.selectorText?.includes(":focus-visible") && !k.selectorText.includes("data-odak-deneme")) kap.insertRule(k.cssText.replaceAll(":focus-visible", "[data-odak-deneme]"), i + 1);
      else if (k.cssRules?.length && !k.selectorText) ikizle(k);
    }
  };
  for (const s of document.styleSheets) if (!s.odakIkizi) { try { ikizle(s); s.odakIkizi = true; } catch { /* another site's sheet · başka sitenin stili */ } }
  const cizim = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const renk = (r, alt = [0, 0, 0]) => {
    cizim.clearRect(0, 0, 1, 1);
    cizim.fillStyle = r;
    cizim.fillRect(0, 0, 1, 1);
    const [a, b, c, o] = cizim.getImageData(0, 0, 1, 1).data;
    return { o: o / 255, r: [a, b, c].map((x, i) => x * (o / 255) + alt[i] * (1 - o / 255)) };
  };
  const parlak = (r) => r.map((x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((t, x, i) => t + x * [0.2126, 0.7152, 0.0722][i], 0);
  const zemin = (e) => {
    const y = [];
    for (let x = e; x; x = x.parentElement) y.push(getComputedStyle(x).backgroundColor);
    return y.reverse().reduce((alt, r) => renk(r, alt).r, [255, 255, 255]);
  };
  const sonuc = [];
  for (const e of document.querySelectorAll('button:not([tabindex="-1"]),a[href],summary,[tabindex]:not([tabindex="-1"]),input:is([type=checkbox],[type=radio],[type=range],[type=color],[type=file])')) {
    const imza = `${e.tagName}.${e.className}|${e.parentElement?.className}|${document.documentElement.dataset.tema}`;
    if (gorulen.has(imza) || !gorunur(e)) continue;
    gorulen.add(imza);
    e.setAttribute("data-odak-deneme", "");
    // The ring may belong to the shape inside, or to the box around a hidden input · Halka içteki biçimin ya da gizli girdinin çevresindeki kutunun olabilir
    const aday = [e, ...e.querySelectorAll("*"), e.parentElement, ...(e.matches("input") ? e.parentElement.querySelectorAll("*") : [])];
    const cizen = (x, ne) => { const c = getComputedStyle(x, ne); return c.display !== "none" && c.outlineStyle !== "none" && parseFloat(c.outlineWidth) > 0 && renk(c.outlineColor).o > 0.5 && c.opacity !== "0" && (!ne || c.content !== "none"); };
    const ustte = aday.find((x) => cizen(x, "::after"));
    /** Drawn below the control's own ring, itself or with the box it is in · Kendisi ya da içinde durduğu kutu, öğenin halkasının altında çizilir */
    const altta = (x, ust) => { for (let y = x; y && y !== ust; y = y.parentElement) if (parseInt(getComputedStyle(y).zIndex) < 0) return true; return false; };
    const sahip = ustte ?? aday.find((x) => cizen(x));
    const kim = `${ad(e)} (${e.tagName.toLowerCase()}.${String(e.className).replace(/ ?svelte-\w+/g, "")})`;
    if (!sahip) sonuc.push(`${kim}: halka yok`);
    else {
      const c = getComputedStyle(sahip, ustte ? "::after" : null);
      const k = sahip.getBoundingClientRect();
      const [en, ic] = [parseFloat(c.outlineWidth), parseFloat(c.outlineOffset)];
      const ne = [];
      if (ic + en > 0.5) ne.push(`dışarı taşıyor ${ic + en}px`);
      const kose = [c.borderTopLeftRadius, c.borderTopRightRadius, c.borderBottomLeftRadius, c.borderBottomRightRadius].map(parseFloat);
      if (kose.every((x) => x === 0) && k.width < innerWidth - 2) ne.push("köşesiz");
      const [a, b] = [parlak(renk(c.outlineColor, zemin(sahip)).r), parlak(zemin(sahip))].sort((x, y) => y - x);
      if ((a + 0.05) / (b + 0.05) < 3) ne.push(`seçilmiyor ${((a + 0.05) / (b + 0.05)).toFixed(1)}`);
      // A positioned child that fills the control is painted over the ring · Öğeyi dolduran konumlu çocuk halkanın üstüne boyanır
      if (!ustte) for (const x of sahip.querySelectorAll("*")) {
        const s = getComputedStyle(x);
        const r = x.getBoundingClientRect();
        const dolu = x.matches("img,video,canvas") || renk(s.backgroundColor).o > 0.5;
        if (s.position !== "static" && !altta(x, sahip) && s.opacity !== "0" && dolu && r.width >= k.width - 4 && r.height >= k.height - 4) ne.push(`üstünü örtüyor: ${x.tagName.toLowerCase()}.${String(x.className).replace(/ ?svelte-\w+/g, "")}`);
      }
      if (ne.length) sonuc.push(`${kim}: ${ne.join("; ")}`);
    }
    e.removeAttribute("data-odak-deneme");
  }
  return sonuc;
}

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
  // Each step is also told to the runner, so a page that freezes still shows where · Her adım koşturana da söylenir; donan sayfa da nerede donduğunu gösterir
  iz.push = (...a) => { console.debug(`zorla: ${a.join(" ")}`); return Array.prototype.push.apply(iz, a); };
  const halkaGorulen = new Set();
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
      for (const o of halkaHatalari(halkaGorulen)) not(`halka: ${o}`);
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
