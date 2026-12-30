// Draws a theme: its layers, a small picture of it, and the sample window that wears it. Used by both pages.
// Temayı çizer: katmanlarını, küçük resmini ve onu giyen örnek pencereyi. İki sayfa da kullanır.
import { ustRenk, ustYazi } from "./tema.js";

const SVG = "http://www.w3.org/2000/svg";
export const oge = (ad, ozellik = {}, ...icerik) => {
  const o = Object.assign(document.createElement(ad), ozellik);
  o.append(...icerik);
  return o;
};
export const svgOge = (ad, ozellik, ...icerik) => {
  const o = document.createElementNS(SVG, ad);
  for (const [k, v] of Object.entries(ozellik)) o.setAttribute(k, v);
  o.append(...icerik);
  return o;
};

/** Far things take more of the sky's colour, as in the app (KartManzarasi.svelte) · Uzaktakiler göğün renginden daha çok alır, uygulamadaki gibi (KartManzarasi.svelte) */
const havali = (k, m, vakit) => `color-mix(in srgb, ${k.renk} ${(vakit === 3 ? 60 : 72) + k.derinlik * 5}%, ${m.gok[vakit]})`;
/** One layer: its path once, or the same small path at many places · Tek katman: yolu bir kez ya da aynı küçük yol birçok yerde */
function katman(k, m, vakit) {
  const g = svgOge("g", {}, ...(k.yerler
    ? k.yerler.map(([x, y, boy = 1, aci = 0]) => svgOge("path", { d: k.yol, transform: `translate(${x} ${y}) rotate(${aci}) scale(${boy})` }))
    : [svgOge("path", { d: k.yol })]));
  g.style.fill = havali(k, m, vakit);
  return g;
}
/** The layers from back to front, each its own picture so that near ones can move more · Arkadan öne katmanlar; yakındakiler daha çok kaysın diye her biri ayrı resim */
export const manzara = (m, vakit) => [
  ...m.katmanlar.map((k) => svgOge("svg", { class: "kat", viewBox: "0 0 1200 130", preserveAspectRatio: "xMidYMax slice", "data-kayma": k.derinlik * 3, style: `--d:${k.derinlik}` }, katman(k, m, vakit))),
  ...(m.kenar.length ? [svgOge("svg", { class: "kenar", viewBox: "0 0 620 800", "data-kayma": 16, style: "--d:6" }, ...m.kenar.map((k) => katman(k, m, vakit)))] : []),
];

// The app's own mountain, for the one theme that brings no drawing · Çizimi olmayan tek tema için uygulamanın kendi dağı
const DAG = {
  gok: ["#77607F", "#4A6FA8", "#7C4660", "#232A4A"], gunes: "#FFF0BF", ay: "#F3ECD2", kenar: [],
  katmanlar: [
    ["#4A5384", 1, "M0 66C40 56 74 60 112 70S196 76 236 64S318 58 352 70S430 78 476 68S536 66 568 74S650 74 682 60S730 66 760 60S836 76 878 70S960 56 1004 66S1130 72 1200 60V140H0z"],
    ["#5E6AA6", 3, "M600 28L540 84 512 130H700L654 86 644 80 624 54 616 48z"],
    ["#E6EAFB", 5, "M600 28L580 52 570 60 566 64.600 575 63 580 68 586 60 592 69 597 66 606 60 612 69 619 60 627 66 635 68.300 624 54 616 48z"],
    ["#2C3357", 5, "M-20 98C60 90 130 104 210 100S340 90 420 95S540 104 596 104S700 94 760 95S880 106 950 101S1100 92 1220 98V150H-20z"],
  ].map(([renk, derinlik, yol]) => ({ renk, derinlik, yol })),
};

const bolgeler = ({ renk: r, bolge: b = {} }) => ({ rail: b.rail ?? r.sidebar, liste: b.list ?? r.sidebar, bas: b.header ?? r.background, sohbet: b.chat ?? r.background, secim: b.selected ?? r.raised, benim: b.my_bubble ?? r.accent, benimYazi: b.my_bubble_text ?? (b.my_bubble ? ustYazi(b.my_bubble, r.text) : ustRenk(r.accent)), onun: b.other_bubble ?? r.card });

/** A small poster: the theme's own scenery and a window in its colours · Küçük bir afiş: temanın kendi manzarası ve onun renklerinde bir pencere */
export function afis(tema) {
  const m = tema.manzara ?? DAG, r = tema.renk, b = bolgeler(tema), vakit = tema.taban === "light" ? 1 : 3;
  const d = (x, y, w, h, f, rx = 2) => svgOge("rect", { x, y, width: w, height: h, rx, fill: f });
  const satir = (y, f, w, z) => [svgOge("circle", { cx: 72, cy: y, r: 4.5, fill: f }), d(80, y - 3.5, w, 3, ustYazi(z, r.text), 1.5), d(80, y + 1.5, w - 7, 2.5, ustYazi(z, r.text_soft), 1.25)];
  const kes = `k-${tema.dosya || "rubychat"}`;
  return svgOge("svg", { viewBox: "0 0 240 168", "aria-hidden": "true" },
    svgOge("clipPath", { id: kes }, svgOge("rect", { x: 50, y: 28, width: 140, height: 92, rx: 9 })),
    d(0, 0, 240, 168, m.gok[vakit], 0), svgOge("circle", { cx: 212, cy: 28, r: 12, fill: vakit === 3 ? m.ay : m.gunes }),
    ...m.katmanlar.map((k) => svgOge("svg", { x: 0, y: 48, width: 240, height: 122, viewBox: "0 0 1200 130", preserveAspectRatio: "xMidYMax slice" }, katman(k, m, vakit))),
    svgOge("rect", { x: 50, y: 33, width: 140, height: 92, rx: 9, fill: "#000000", opacity: ".22" }),
    svgOge("g", { "clip-path": `url(#${kes})` }, d(50, 28, 140, 92, b.sohbet, 0), d(50, 28, 12, 92, b.rail, 0), d(62, 28, 46, 92, b.liste, 0), d(108, 28, 82, 13, b.bas, 0),
      d(53, 33, 6, 6, r.accent, 2), ...[45, 54, 63].map((y) => d(54, y, 4, 4, ustYazi(b.rail, r.text_soft), 1.5)), d(64, 49, 42, 17, b.secim, 4),
      ...satir(40, r.warning, 21, b.liste), ...satir(57.5, r.accent, 22, b.secim), ...satir(75, r.success, 18, b.liste), ...satir(92, r.error, 21, b.liste), ...satir(109, r.border, 17, b.liste),
      d(114, 33, 30, 3, ustYazi(b.bas, r.text), 1.5),
      d(114, 47, 46, 15, b.onun, 5), d(119, 51, 33, 2.800, ustYazi(b.onun, r.text), 1.4), d(119, 55.500, 22, 2.500, ustYazi(b.onun, r.text_soft), 1.25),
      d(134, 66, 50, 13, b.benim, 5), d(140, 71, 34, 2.800, b.benimYazi, 1.4),
      d(114, 83, 56, 15, b.onun, 5), d(119, 87, 43, 2.800, ustYazi(b.onun, r.text), 1.4), d(119, 91.500, 28, 2.500, ustYazi(b.onun, r.text_soft), 1.25),
      d(114, 103, 70, 12, r.card, 6), svgOge("circle", { cx: 178, cy: 109, r: 3.5, fill: r.accent })));
}

/** The sample window: the same words everywhere, only the theme differs · Örnek pencere: sözler her yerde aynı, yalnızca tema başka */
export function pencere(tema, { sohbetler, mesajlar }) {
  const r = tema.renk, b = bolgeler(tema);
  const RENKLER = [r.warning, r.accent, r.success, r.error, r.accent];
  const harf = (ad, i) => { const h = oge("i", { className: "harf" }, [...ad][0]); h.style.cssText = `background:${RENKLER[i % 5]};color:${ustRenk(RENKLER[i % 5])}`; return h; };
  const p = oge("div", { className: "ornek" },
    oge("div", { className: "o-rail" }, oge("b"), oge("i"), oge("i"), oge("i")),
    oge("div", { className: "o-liste" }, ...sohbetler.map(([ad, son], i) => oge("div", { className: i ? "o-satir" : "o-satir secili" }, harf(ad, i), oge("span", {}, oge("strong", {}, ad), oge("small", {}, son))))),
    oge("div", { className: "o-sohbet" }, oge("div", { className: "o-bas" }, harf(sohbetler[0][0], 0), oge("strong", {}, sohbetler[0][0])),
      oge("div", { className: "o-akis" }, ...mesajlar.map(([kim, soz]) => oge("div", { className: kim ? "o-balon" : "o-balon benim" }, ...(kim ? [oge("strong", {}, kim)] : []), soz))),
      oge("div", { className: "o-yaz" }, oge("i"))));
  p.setAttribute("aria-hidden", "true");
  p.toggleAttribute("data-cam", !!tema.cam);
  const deger = { rail: b.rail, "rail-yazi": ustYazi(b.rail, r.text_soft), liste: b.liste, "liste-yazi": ustYazi(b.liste, r.text), "liste-soluk": ustYazi(b.liste, r.text_soft), secim: b.secim, "secim-yazi": ustYazi(b.secim, r.text), "secim-soluk": ustYazi(b.secim, r.text_soft), bas: b.bas, "bas-yazi": ustYazi(b.bas, r.text), sohbet: b.sohbet, onun: b.onun, "onun-yazi": ustYazi(b.onun, r.text), benim: b.benim, "benim-yazi": b.benimYazi, kart: r.card, kenar: r.border_soft, vurgu: r.accent };
  for (const [ad, d] of Object.entries(deger)) p.style.setProperty(`--o-${ad}`, d);
  if (tema.desen) p.style.setProperty("--o-desen", `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="${SVG}" width="${tema.desen.boy}" height="${tema.desen.boy}" viewBox="0 0 240 240"><path fill="${tema.desen.renk}" d="${tema.desen.yol}"/></svg>`)}")`);
  return p;
}

/** Petals, sparks, stars: the theme's own shape · Yapraklar, kıvılcımlar, yıldızlar: temanın kendi biçimi */
export function parcaciklar({ parcacik: p }) {
  const kap = oge("div", { className: `parca ${p?.hareket ?? ""}` });
  if (p) for (let i = 0; i < p.sayi; i++) {
    // Spread by the golden ratio: even, yet never in rows · Altın oranla dağılır: dengeli ama sıra sıra değil
    const s = oge("span", {}, svgOge("svg", { viewBox: "0 0 24 24" }, svgOge("path", { d: p.yol, fill: p.renk[i % 2] })));
    s.style.cssText = `left:${((i * 61.8) % 100).toFixed(1)}%;--y:${((i * 38.2 + 7) % 74).toFixed(1)}vh;width:${(p.boy * (0.7 + ((i * 7) % 5) / 8)).toFixed(1)}px;--sure:${(p.sure * (0.8 + ((i * 3) % 4) / 8)).toFixed(1)}s;--an:${(-p.sure * ((i * 0.618) % 1)).toFixed(1)}s`;
    kap.append(s);
  }
  return kap;
}
