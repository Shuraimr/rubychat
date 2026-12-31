// What a theme is, shared by the page (site.js) and by the step that puts a sent theme into the store (araclar/tema-al.mjs).
// Temanın ne olduğu; sayfa (site.js) ve gönderilen temayı mağazaya koyan adım (araclar/tema-al.mjs) birlikte kullanır.

/** The twelve colours in the order the address carries them; the same names as RENKLER in sema.ts · Adresteki sırasıyla on iki renk; adlar sema.ts'teki RENKLER ile aynı */
export const SIRA = ["background", "sidebar", "card", "raised", "border", "border_soft", "text", "text_soft", "accent", "error", "success", "warning"];

export const kodYaz = (taban, renk) => `${taban}-${SIRA.map((a) => renk[a].slice(1)).join("")}`;
/** Whatever is not exactly "dark-" or "light-" and twelve colours is refused · Tam olarak "dark-" ya da "light-" ve on iki renk olmayan reddedilir */
export function kodCoz(metin) {
  const [, taban, renkler] = metin.match(/^(dark|light)-([0-9A-Fa-f]{72})$/) ?? [];
  return renkler ? { taban, renk: Object.fromEntries(SIRA.map((a, i) => [a, `#${renkler.slice(i * 6, i * 6 + 6).toUpperCase()}`])) } : null;
}
export function dosyaYaz(bas, taban, renk) {
  const en = Math.max(...SIRA.map((a) => a.length));
  return `${bas}base = "${taban}"\n\n[colors]\n${SIRA.map((a) => `${a.padEnd(en)} = "${renk[a]}"`).join("\n")}\n`;
}

/** Theme file name → the page's variable; the same table as RENKLER in sema.ts · Tema dosyasındaki ad → sayfanın değişkeni; sema.ts'teki RENKLER ile aynı tablo */
export const RENK = {
  background: "--zemin", sidebar: "--yuzey-1", card: "--yuzey-2", raised: "--yuzey-3", border: "--kenar", border_soft: "--kenar-ince",
  text: "--yazi", text_soft: "--yazi-2", accent: "--vurgu", error: "--hata", success: "--cozum", warning: "--bekliyor",
};
/** What a theme may colour on its own, and the colour it follows otherwise · Temanın ayrıca boyayabildiği yerler ve boyamazsa uydukları renk */
export const BOLGE = { rail: "sidebar", list: "sidebar", header: "background", chat: "background", selected: "raised", my_bubble: "accent", my_bubble_text: "accent", other_bubble: "card" };

const HEX = /^#[0-9A-Fa-f]{6}$/;
const YOL = /^[MmLlHhVvCcSsQqTtAaZz\d\s.,-]+$/;
/** Reads a theme for this site: colours, sky, drawings. The app's own reader is sema.ts, which also says what is wrong; this one leaves out whatever it does not know.
    A theme is dark and light at once: `taban` asks for one half, `[light.colors]` and the like are what that half changes.
    Temayı bu site için okur: renkler, gök, çizimler. Uygulamanın kendi okuyucusu sema.ts'tir ve neyin yanlış olduğunu da söyler; bu, tanımadığını atlar.
    Bir tema hem koyu hem açıktır: `taban` hâllerden birini ister, `[light.colors]` gibi bölümler o hâlin değiştirdikleridir. */
export function temaOku(dosya, metin, istenen) {
  const bolum = {};
  let ad = "";
  for (const satir of metin.split(/\r?\n/)) {
    const baslik = satir.match(/^\s*\[([\w.-]+)\]/);
    if (baslik) { ad = baslik[1]; continue; }
    const [, k, yazi, oteki] = satir.match(/^\s*(\w+)\s*=\s*(?:"([^"]*)"|([-\w.]+))/) ?? [];
    if (k) (bolum[ad] ??= {})[k] = yazi ?? oteki;
  }
  const kendi = bolum[""]?.base === "light" ? "light" : "dark";
  const taban = istenen && Object.keys(bolum).some((b) => b.startsWith(`${istenen}.`)) ? istenen : kendi;
  if (taban !== kendi) for (const [b, k] of Object.entries(bolum)) if (b.startsWith(`${taban}.`)) Object.assign((bolum[b.slice(taban.length + 1)] ??= {}), k);
  const renkleri = (adlar) => Object.fromEntries(adlar.map((a) => [a, bolum.colors?.[a]]).filter(([, d]) => HEX.test(d ?? "")).map(([a, d]) => [a, d.toUpperCase()]));
  const al = (on) => Object.entries(bolum).filter(([b, k]) => b.startsWith(on) && YOL.test(k.path ?? "") && HEX.test(k.color ?? "")).map(([, k]) => ({ renk: k.color, yol: k.path, derinlik: Math.min(5, Math.max(0, Number(k.depth ?? 5) || 0)), yerler: k.at?.split(",").map((y) => y.trim().split(/\s+/).map(Number)).filter((y) => y.length > 1 && y.every(Number.isFinite)) }));
  const s = bolum.scenery ?? {}, p = bolum.particles ?? {}, d = bolum.pattern ?? {};
  const gok = [s.sky_morning, s.sky_day, s.sky_evening, s.sky_night];
  const kunye = metin.match(/^# (.+?)\. Colours by (.+?), /) ?? [];
  return {
    dosya, metin, ad: (kunye[1] ?? dosya).replace(" (dark, medium)", ""), kim: kunye[2] ?? "", taban, hal: taban,
    renk: renkleri(SIRA), bolge: renkleri(Object.keys(BOLGE)), cam: bolum.look?.glass === "true",
    manzara: gok.every((r) => HEX.test(r ?? "")) ? { gok, gunes: HEX.test(s.sun ?? "") ? s.sun : "#FFF0BF", ay: HEX.test(s.moon ?? "") ? s.moon : "#F3ECD2", katmanlar: al("scenery."), kenar: al("edge.") } : null,
    parcacik: YOL.test(p.path ?? "") && HEX.test(p.color ?? "") ? { yol: p.path, renk: [p.color, HEX.test(p.color2 ?? "") ? p.color2 : p.color], hareket: p.motion, boy: Number(p.size) || 12, sure: Number(p.seconds) || 24, sayi: Math.min(24, Number(p.count) || 12) } : null,
    desen: YOL.test(d.path ?? "") && HEX.test(d.color ?? "") ? { yol: d.path, renk: d.color, boy: Number(d.size) || 240 } : null,
  };
}
/** The file of one half only: what a hand-edited theme starts from, since the colours under the hand are that half's · Yalnızca bir hâlin dosyası: elle değiştirilen tema bundan başlar, eldeki renkler o hâlindir */
export function tekHal(metin, taban) {
  const kendi = metin.match(/^base\s*=\s*"light"/m) ? "light" : "dark", fark = {}, satirlar = [];
  let ad = "";
  for (const s of metin.split("\n")) {
    const b = s.match(/^\[([\w.-]+)\]/)?.[1];
    if (b !== undefined) ad = b;
    const oteki = /^(?:dark|light)\./.test(ad), [, k] = s.match(/^(\w+)\s*=/) ?? [];
    if (!oteki) satirlar.push([ad, k, s]);
    else if (k && ad.startsWith(`${taban}.`)) fark[`${ad.slice(taban.length + 1)} ${k}`] = s;
  }
  const govde = satirlar.filter(([, , s]) => !s.startsWith("# ----")).map(([b, k, s]) => (k === "base" && !b ? `base = "${taban}"` : (taban !== kendi && k && fark[`${b} ${k}`]) || s));
  return `${govde.join("\n").trimEnd()}\n`;
}
/** The same theme with some colours changed: its drawings stay. A place it had coloured on its own follows the changed colour again.
    Aynı tema, birkaç rengi değişmiş: çizimleri kalır. Ayrıca boyadığı yer, değişen renge yeniden uyar. */
export function renkDegistir(metin, ad, taban, renk, degisen) {
  const eski = metin.match(/^# (.+?)\. Colours by (.+?), /);
  let s = metin.replace(/^(?:#.*\n)+/, `# ${ad}${eski ? `, after ${eski[1]} by ${eski[2]}, MIT` : ""}\n`).replace(/^base\s*=.*$/m, `base = "${taban}"`);
  for (const a of SIRA) s = s.replace(new RegExp(`^(${a}\\s*=\\s*)"#[0-9A-Fa-f]{6}"`, "m"), `$1"${renk[a]}"`);
  for (const [yer, asil] of Object.entries(BOLGE)) if (degisen.has(asil)) s = s.replace(new RegExp(`^${yer}\\s*=.*\\n`, "m"), "");
  return s;
}

/** Ink on the accent · Vurgunun üstündeki yazı */
export const ustRenk = (h) => (parlaklik(h) > 0.2 ? "#10131F" : "#FFFFFF");
/** Dark or white, whichever reads better on this sky · Bu gökte hangisi daha iyi okunuyorsa: koyu ya da beyaz */
export const murekkep = (gok) => (parlaklik(gok) > 0.19 ? "#14182B" : "#FFFFFF");
/** The wanted colour, or a readable one where the theme painted the ground the other way · İstenen renk; tema zemini ters boyadıysa okunan bir renk */
export const ustYazi = (zemin, renk) => (karsitlik(zemin, renk) < 3 ? ustRenk(zemin) : renk);

export const parlaklik = (h) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const karsitlik = (a, b) => {
  const [koyu, acik] = [parlaklik(a), parlaklik(b)].sort((x, y) => x - y);
  return (acik + 0.05) / (koyu + 0.05);
};
/** The first pair that is hard to read, [what, on what], or null · Zor okunan ilk çift, [ne, neyin üstünde], ya da null */
export function zorOkunan(renk) {
  for (const [ne, en] of [["text", 4.5], ["text_soft", 3], ["accent", 3]])
    for (const zemin of ["background", "sidebar", "card"]) if (karsitlik(renk[ne], renk[zemin]) < en) return [ne, zemin];
  return null;
}
