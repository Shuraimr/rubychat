// The theme that paints the page: chosen in the shelf, in an address or by hand. Both pages share it, so a theme goes along from one to the other.
// Sayfayı boyayan tema: raftan, adresten ya da elle seçilir. İki sayfa da bunu kullanır; tema birinden ötekine birlikte gider.
import { afis, manzara, oge } from "./cizim.js";
import { dosyaYaz, kodCoz, kodYaz, murekkep, parlaklik, RENK, renkDegistir, SIRA, tekHal, temaOku, ustRenk } from "./tema.js";

export const $ = (s) => document.querySelector(s);
export const kok = document.documentElement;
// The page's words, written into it by araclar/site.mjs · Sayfanın sözleri; araclar/site.mjs sayfaya yazar
export const M = JSON.parse($("#metin").textContent);
// Not `new URL(".", import.meta.url)`: Vite takes that for a file and rewrites it · O biçimde yazılmaz: Vite onu dosya sanıp değiştirir
export const KOK = import.meta.url.replace(/[^/]*$/, "");
export const ADRES = "https://shuraimr.github.io/rubychat/";
export const azHareket = matchMedia("(prefers-reduced-motion: reduce)");

const duyuru = $("#duyuru");
let duyuruSaati;
export function soyle(metin) {
  duyuru.textContent = metin;
  duyuru.classList.add("acik");
  clearTimeout(duyuruSaati);
  duyuruSaati = setTimeout(() => duyuru.classList.remove("acik"), 2200);
}
export async function kopyala(metin, soz = M.kopyalandi) {
  try {
    await navigator.clipboard.writeText(metin);
    soyle(soz);
  } catch {
    soyle(M.kopyalanmadi);
  }
}

/* ---- the part of the day · günün vakti ---- */
export const VAKITLER = ["sabah", "gun", "aksam", "gece"];
const saat = new Date().getHours();
// The same hours as in the app (selam.ts) · Uygulamadakiyle aynı saatler (selam.ts)
let vakit = saat >= 5 && saat < 11 ? 0 : saat >= 11 && saat < 17 ? 1 : saat >= 17 && saat < 20 ? 2 : 3;
/** Sky, sun and layers for this part of the day; a theme without a scenery leaves them to site.css · Günün bu vaktinin göğü, güneşi ve katmanları; manzarası olmayan tema bunları site.css'e bırakır */
function vaktiYaz() {
  kok.dataset.vakit = VAKITLER[vakit];
  const m = secili.manzara, gok = m?.gok[vakit];
  const deger = { "--hava": gok, "--cisim": m && (vakit === 3 ? m.ay : m.gunes), "--gok-yazi": gok && murekkep(gok), "--gok-aksam": m?.gok[2] };
  for (const [ad, d] of Object.entries(deger)) d ? kok.style.setProperty(ad, d) : kok.style.removeProperty(ad);
  kok.dataset.murekkep = (gok ? murekkep(gok) === "#FFFFFF" : secili.taban === "dark") ? "beyaz" : "koyu";
  $(".deniz")?.style.setProperty("--gok-yazi", m ? murekkep(m.gok[2]) : "");
  kok.toggleAttribute("data-manzara", !!m);
  kok.toggleAttribute("data-kenar", !!m?.kenar.length);
  $("#tema-manzara")?.replaceChildren(...(m ? manzara(m, vakit) : []));
  requestAnimationFrame(() => $('meta[name="theme-color"]').setAttribute("content", getComputedStyle($(".acilis") ?? document.body).backgroundColor));
}
export const vaktiIlerlet = () => ((vakit = (vakit + 1) % 4), vaktiYaz());

/* ---- the theme · tema ---- */
const KENDI = {
  dosya: "", ad: "rubychat", kim: M.kendiTema, taban: "dark",
  renk: { background: "#1A1A1D", sidebar: "#212124", card: "#28282C", raised: "#333338", border: "#4A4A51", border_soft: "#36363B", text: "#EDEDED", text_soft: "#B2B2B8", accent: "#9DB4FF", error: "#F7A0B0", success: "#4FD08A", warning: "#F5C46B" },
};
export let temalar = [KENDI];
// Until someone chooses, the page wears Sakura, light or dark as the browser is. The page is already painted in them (site.css),
// so the first colours are read back and nothing flashes while the themes load.
// Biri seçene dek sayfa Sakura giyer, tarayıcı nasılsa öyle açık ya da koyu. Sayfa zaten onlarla boyalıdır (site.css);
// ilk renkler oradan okunur, temalar yüklenirken görüntü zıplamaz.
const aydinlik = matchMedia("(prefers-color-scheme: light)");
const VARSAYILAN = "sakura";
const varsayilan = () => temalar.find((t) => t.dosya === VARSAYILAN) ?? KENDI;
/** Every theme is shown in the half that goes with the browser · Her tema, tarayıcıya uyan hâliyle gösterilir */
const hal = () => (aydinlik.matches ? "light" : "dark");
/** Themes that were two until 4.0; old links still find them · 4.0'a dek iki ayrı olan temalar; eski bağlantılar onları yine bulur */
const ESKI = { "sakura-night": "sakura", "everforest-light": "everforest", "rose-pine-dawn": "rose-pine", "catppuccin-mocha": "catppuccin", "catppuccin-latte": "catppuccin" };
const ilkRenkler = () => {
  const s = getComputedStyle(kok);
  return Object.fromEntries(Object.entries(RENK).map(([ad, degisken]) => [ad, s.getPropertyValue(degisken).trim().toUpperCase()]));
};
export let secili = { dosya: "", ad: "", kim: "", taban: kok.dataset.taban === "acik" ? "light" : "dark", renk: ilkRenkler() };
export let ozgun = true; // not edited by hand · elle değiştirilmedi
let degisen = new Set();
export const dosyaAdi = () => (ozgun && secili.dosya ? secili.dosya : M.dosyaAdi);
/** The file the reader downloads and the app above wears · Okurun indirdiği ve yukarıdaki uygulamanın giydiği dosya */
export function dosyaMetni() {
  if (!secili.metin) return dosyaYaz(ozgun && secili.dosya ? `# ${secili.ad}. Colours by ${secili.kim}, MIT\n` : "", secili.taban, secili.renk);
  return ozgun ? secili.metin : renkDegistir(tekHal(secili.metin, secili.hal), M.dosyaAdi, secili.taban, secili.renk, degisen);
}

// A theme in an address: a store theme by its name, any other as "dark-" and its twelve colours (tema.js). It stands behind the #, so
// the server never sees it. Whatever is not exactly that is refused.
// Adresteki tema: mağazadaki adıyla, ötekiler "dark-" ve on iki renk olarak (tema.js). # işaretinin ardındadır, sunucu onu hiç görmez.
// Tam bu biçimde olmayan reddedilir.
export const kod = () => (ozgun ? secili.dosya || "rubychat" : kodYaz(secili.taban, secili.renk));
function kodOku(kod) {
  const metin = ESKI[kod] ?? kod;
  const hazir = temalar.find((t) => (t.dosya || "rubychat") === metin);
  if (hazir) return { tema: hazir, ozgun: true };
  const tema = kodCoz(metin);
  return tema && { tema: { dosya: "", ad: "", kim: "", ...tema }, ozgun: false };
}
export function sakla() {
  try {
    localStorage.setItem("site.tema", kod());
    // The code holds twelve colours; the drawings of an edited theme are only in its text · Kod on iki rengi taşır; değiştirilmiş temanın çizimleri yalnızca metnindedir
    if (!ozgun && secili.metin) localStorage.setItem("site.tema.metin", dosyaMetni());
    else localStorage.removeItem("site.tema.metin");
  } catch { /* private window · gizli pencere */ }
  // The address no longer tells the truth once another theme is on · Başka tema açılınca adresteki artık doğru değildir
  if (location.hash.startsWith("#tema=")) history.replaceState(null, "", location.pathname + location.search);
}

/** What else each page does when the colours change · Renkler değişince her sayfanın ayrıca yaptığı */
let sonra = () => {};
export function boya() {
  for (const [ad, degisken] of Object.entries(RENK)) kok.style.setProperty(degisken, secili.renk[ad]);
  kok.style.setProperty("--vurgu-ustu", ustRenk(secili.renk.accent));
  kok.dataset.taban = secili.taban === "light" ? "acik" : "koyu";
  delete kok.dataset.ilk;
  for (const k of document.querySelectorAll(".tema")) k.setAttribute("aria-pressed", String(ozgun && k.dataset.dosya === secili.dosya));
  vaktiYaz();
  sonra();
}
export function temaSec(tema, kaynak, hazir = true) {
  secili = { ...tema, renk: { ...tema.renk } };
  ozgun = hazir;
  degisen = new Set();
  if (!kaynak || !document.startViewTransition || azHareket.matches) return boya();
  const k = kaynak.getBoundingClientRect();
  kok.style.setProperty("--ox", `${k.left + k.width / 2}px`);
  kok.style.setProperty("--oy", `${k.top + k.height / 2}px`);
  document.startViewTransition(boya);
}
export function renkSec(ad, deger) {
  ozgun = false;
  degisen.add(ad);
  secili.renk[ad] = deger.toUpperCase();
  if (ad === "background") secili.taban = parlaklik(secili.renk[ad]) > 0.3 ? "light" : "dark";
  if (secili.metin) Object.assign(secili, (({ bolge }) => ({ bolge }))(temaOku("", dosyaMetni())));
  boya();
  sakla();
}
/** A file from the reader's own disk; nothing is sent anywhere. False = no theme in it. · Okurun kendi diskinden bir dosya; hiçbir yere gönderilmez. false = içinde tema yok. */
export function dosyaAc(ad, metin) {
  const t = temaOku(ad, metin);
  if (SIRA.some((r) => !t.renk[r])) return false;
  temaSec({ ...t, dosya: "" }, null, false);
  sakla();
  return true;
}

/** The theme in the address, if there is one · Varsa adresteki tema */
function adrestenAc() {
  if (!location.hash.startsWith("#tema=")) return false;
  const gelen = kodOku(location.hash.slice(6));
  soyle(gelen ? M.baglantiyla : M.baglantiBozuk);
  if (gelen) temaSec(gelen.tema, null, gelen.ozgun);
  return !!gelen;
}
const kayitli = () => {
  try {
    const o = kodOku(localStorage.getItem("site.tema") ?? ""), metin = !o?.ozgun && localStorage.getItem("site.tema.metin");
    const tam = metin && temaOku("", metin);
    return tam && SIRA.every((r) => tam.renk[r]) ? { tema: { ...tam, dosya: "" }, ozgun: false } : o;
  } catch { return null; /* private window · gizli pencere */ }
};
const getir = (ad) => fetch(`${KOK}temalar/${ad}.toml`).then((y) => (y.ok ? y.text() : Promise.reject())).then((m) => temaOku(ad, m, hal())).catch(() => null);

/** Loads the store, fills the shelf and puts on the theme of the address, of the last visit or of the browser · Mağazayı yükler, rafı doldurur; adresteki, son ziyaretteki ya da tarayıcıya uyan temayı giydirir */
export async function baslat(boyaninca) {
  sonra = boyaninca ?? sonra;
  const adlar = await fetch(`${KOK}temalar/liste.json`).then((y) => y.json()).catch(() => []);
  // The one to wear comes first, the rest of the shelf after it · Giyilecek olan önce gelir, rafın kalanı ardından
  let istenen = "";
  try { istenen = location.hash.startsWith("#tema=") ? location.hash.slice(6) : localStorage.getItem("site.tema") ?? ""; } catch { /* private window · gizli pencere */ }
  istenen = ESKI[istenen] ?? istenen;
  const ilk = await getir(adlar.includes(istenen) ? istenen : VARSAYILAN);
  if (ilk) temalar = [KENDI, ilk];
  addEventListener("hashchange", adrestenAc);
  if (!adrestenAc()) {
    const o = kayitli();
    temaSec(o?.tema ?? varsayilan(), null, o?.ozgun ?? true);
  }
  temalar = [KENDI, ...(await Promise.all(adlar.map((a) => (a === ilk?.dosya ? ilk : getir(a))))).filter(Boolean)];
  const rafiDoldur = () => $("#raf").replaceChildren(...temalar.map((t) => {
    const kart = oge("button", { type: "button", className: "tema" }, afis(t), oge("span", {}, t.ad), oge("small", {}, t.kim));
    kart.dataset.dosya = t.dosya;
    kart.setAttribute("aria-pressed", String(ozgun && t.dosya === secili.dosya));
    kart.onclick = () => (temaSec(t, kart), sakla());
    return kart;
  }));
  rafiDoldur();
  aydinlik.addEventListener("change", () => {
    temalar = temalar.map((t) => (t.metin ? temaOku(t.dosya, t.metin, hal()) : t));
    rafiDoldur();
    if (ozgun) temaSec(temalar.find((t) => t.dosya === secili.dosya) ?? varsayilan());
  });
}
$("#dil").onclick = (e) => {
  try { localStorage.setItem("site.dil", $("#dil").hreflang); } catch { /* private window · gizli pencere */ }
  // A theme that came with a link goes along; a chosen one is remembered anyway · Bağlantıyla gelen tema birlikte gider; seçilen zaten hatırlanır
  e.currentTarget.hash = location.hash.startsWith("#tema=") ? `tema=${kod()}` : "";
};
