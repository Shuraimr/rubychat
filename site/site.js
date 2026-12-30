// The site's only script. Without it the page is still readable; it adds the living app, the themes and the small experiments.
// Sitenin tek betiği. O olmadan da sayfa okunur; canlı uygulamayı, temaları ve küçük denemeleri ekler.
import { dosyaYaz, kodCoz, kodYaz, parlaklik, zorOkunan } from "./tema.js";

const $ = (s) => document.querySelector(s);
const kok = document.documentElement;
// The page's words, written into it by araclar/site.mjs · Sayfanın sözleri; araclar/site.mjs sayfaya yazar
const M = JSON.parse($("#metin").textContent);
// Not `new URL(".", import.meta.url)`: Vite takes that for a file and rewrites it · O biçimde yazılmaz: Vite onu dosya sanıp değiştirir
const KOK = import.meta.url.replace(/[^/]*$/, "");
const DIL = kok.lang;
const azHareket = matchMedia("(prefers-reduced-motion: reduce)");
const SURUM = "4.0.0";
const DEPO = "https://github.com/Shuraimr/rubychat/releases/";
// The form is .github/ISSUE_TEMPLATE/tema.yml · Form: .github/ISSUE_TEMPLATE/tema.yml
const ISTEK = "https://github.com/Shuraimr/rubychat/issues/new?template=tema.yml&baglanti=";
const ADRES = "https://shuraimr.github.io/rubychat/";
// While developing, the app comes from the same Vite server; once published it lies in dene/ · Geliştirirken uygulama aynı Vite sunucusundan gelir; yayında dene/ klasöründedir
const DENE = KOK.endsWith("/site/") ? `/?vitrin&dil=${DIL}` : `${KOK}dene/?dil=${DIL}`;

const duyuru = $("#duyuru");
let duyuruSaati;
function soyle(metin) {
  duyuru.textContent = metin;
  duyuru.classList.add("acik");
  clearTimeout(duyuruSaati);
  duyuruSaati = setTimeout(() => duyuru.classList.remove("acik"), 2200);
}
async function kopyala(metin, soz = M.kopyalandi) {
  try {
    await navigator.clipboard.writeText(metin);
    soyle(soz);
  } catch {
    soyle(M.kopyalanmadi);
  }
}
const oge = (ad, ozellik = {}, ...icerik) => {
  const o = Object.assign(document.createElement(ad), ozellik);
  o.append(...icerik);
  return o;
};

/* ---- the sky · gökyüzü ---- */
const YILDIZ = [[40, 30], [300, 40], [342, 80], [418, 236], [498, 60], [560, 133], [648, 38], [742, 112], [820, 204], [906, 58], [1010, 160], [1108, 82], [940, 268], [700, 250], [220, 330], [1060, 330]];
for (const s of document.querySelectorAll(".yildizlar")) s.innerHTML = YILDIZ.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.4}"/>`).join("");
const VAKITLER = ["sabah", "gun", "aksam", "gece"];
const saat = new Date().getHours();
// The same hours as in the app (selam.ts) · Uygulamadakiyle aynı saatler (selam.ts)
let vakit = saat >= 5 && saat < 11 ? 0 : saat >= 11 && saat < 17 ? 1 : saat >= 17 && saat < 20 ? 2 : 3;
function vaktiYaz() {
  kok.dataset.vakit = VAKITLER[vakit];
  requestAnimationFrame(() => $('meta[name="theme-color"]').setAttribute("content", getComputedStyle($(".acilis")).backgroundColor));
}
vaktiYaz();
$(".gok").onclick = () => ((vakit = (vakit + 1) % 4), vaktiYaz());

// Depth by the mouse: near things shift, far ones hardly · Fareyle derinlik: yakındaki kayar, uzaktaki neredeyse hiç
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  const duzlem = [...document.querySelectorAll("[data-kayma]")].map((el) => [el, +el.dataset.kayma]);
  let x = 0, hedef = 0, kare = 0;
  const ciz = () => {
    x += (hedef - x) * 0.09;
    const vardi = Math.abs(hedef - x) < 0.002;
    if (vardi) x = hedef;
    for (const [el, en] of duzlem) el.style.transform = `translate3d(${(-x * en).toFixed(2)}px,0,0)`;
    kare = vardi ? 0 : requestAnimationFrame(ciz);
  };
  $(".acilis").addEventListener("pointermove", (e) => {
    if (azHareket.matches) return;
    hedef = (e.clientX / innerWidth) * 2 - 1;
    kare ||= requestAnimationFrame(ciz);
  }, { passive: true });
}

const el = $(".el");
const salla = () => (el.classList.remove("salla"), void el.getBoundingClientRect(), el.classList.add("salla"));
$(".rakun").onclick = salla;
setTimeout(salla, 900);

/* ---- themes · temalar ---- */
// Theme file name → the page's variable; the same table as RENKLER in sema.ts · Tema dosyasındaki ad → sayfanın değişkeni; sema.ts'teki RENKLER ile aynı tablo
const RENK = {
  background: "--zemin", sidebar: "--yuzey-1", card: "--yuzey-2", raised: "--yuzey-3", border: "--kenar", border_soft: "--kenar-ince",
  text: "--yazi", text_soft: "--yazi-2", accent: "--vurgu", error: "--hata", success: "--cozum", warning: "--bekliyor",
};
const KENDI = {
  dosya: "", ad: "rubychat", kim: M.kendiTema, taban: "dark",
  renk: { background: "#1A1A1D", sidebar: "#212124", card: "#28282C", raised: "#333338", border: "#4A4A51", border_soft: "#36363B", text: "#EDEDED", text_soft: "#B2B2B8", accent: "#9DB4FF", error: "#F7A0B0", success: "#4FD08A", warning: "#F5C46B" },
};
function temaOku(dosya, metin) {
  const bas = metin.match(/^# (.+?)\. Colours by (.+?), /) ?? [];
  const renk = {};
  for (const [, ad, deger] of metin.matchAll(/^(\w+)\s*=\s*"(#[0-9A-Fa-f]{6})"/gm)) if (ad in RENK) renk[ad] = deger.toUpperCase();
  return { dosya, ad: (bas[1] ?? dosya).replace(" (dark, medium)", ""), kim: bas[2] ?? "", taban: /^base\s*=\s*"light"/m.test(metin) ? "light" : "dark", renk, metin };
}
const ustRenk = (h) => (parlaklik(h) > 0.2 ? "#10131F" : "#FFFFFF");

// Until someone chooses, the page follows the browser: Rosé Pine Dawn in light, the app's own theme in dark
// Biri seçene dek sayfa tarayıcıya uyar: aydınlıkta Rosé Pine Dawn, karanlıkta uygulamanın kendi teması
const aydinlik = matchMedia("(prefers-color-scheme: light)");
const varsayilan = () => (aydinlik.matches && temalar.find((t) => t.dosya === "rose-pine-dawn")) || KENDI;
// The page is already painted; the first colours are read back from it, so nothing flashes while the themes load
// Sayfa çoktan boyandı; ilk renkler ondan okunur, temalar yüklenirken görüntü zıplamaz
const ilkRenkler = () => {
  const s = getComputedStyle(kok);
  return Object.fromEntries(Object.entries(RENK).map(([ad, degisken]) => [ad, s.getPropertyValue(degisken).trim().toUpperCase()]));
};
let secili = kok.dataset.taban === "acik" ? { dosya: "rose-pine-dawn", ad: "Rosé Pine Dawn", kim: "Rosé Pine", taban: "light", renk: ilkRenkler() } : KENDI;
let ozgun = true; // not edited by hand yet · henüz elle değiştirilmedi
const dosyaAdi = () => (ozgun && secili.dosya ? secili.dosya : M.dosyaAdi);
// A store theme goes out as it is, with its look and its scenery; the page itself only knows the colours
// Mağazadaki tema biçimi ve manzarasıyla olduğu gibi verilir; sayfanın kendisi yalnızca renkleri bilir
const dosyaMetni = () => (ozgun && temalar.find((t) => t.dosya === secili.dosya)?.metin) || dosyaYaz(ozgun && secili.dosya ? `# ${secili.ad}. Colours by ${secili.kim}, MIT\n` : "", secili.taban, secili.renk);

// A theme in an address: a store theme by its name, any other as "dark-" and its twelve colours (tema.js). It stands behind the #, so
// the server never sees it. Whatever is not exactly that is refused.
// Adresteki tema: mağazadaki adıyla, ötekiler "dark-" ve on iki renk olarak (tema.js). # işaretinin ardındadır, sunucu onu hiç görmez.
// Tam bu biçimde olmayan reddedilir.
let temalar = [KENDI];
const kod = () => (ozgun ? secili.dosya || "rubychat" : kodYaz(secili.taban, secili.renk));
function kodOku(metin) {
  const hazir = temalar.find((t) => (t.dosya || "rubychat") === metin);
  if (hazir) return { tema: hazir, ozgun: true };
  const tema = kodCoz(metin);
  return tema && { tema: { dosya: "", ad: "", kim: "", ...tema }, ozgun: false };
}
function sakla() {
  try { localStorage.setItem("site.tema", kod()); } catch { /* private window · gizli pencere */ }
  // The address no longer tells the truth once another theme is on · Başka tema açılınca adresteki artık doğru değildir
  if (location.hash.startsWith("#tema=")) history.replaceState(null, "", location.pathname + location.search);
}

const canli = $("#canli");
/** Paints the app in the frame with the same file a user would write · Çerçevedeki uygulamayı, kullanıcının yazacağı dosyanın aynısıyla boyar */
function uygulamayaGonder() {
  const yaz = canli.contentWindow?.ayarDosyasiYaz;
  if (yaz) yaz('[appearance]\ntheme = "deneme"\n', dosyaMetni());
}
function boya() {
  for (const [ad, degisken] of Object.entries(RENK)) kok.style.setProperty(degisken, secili.renk[ad]);
  kok.style.setProperty("--vurgu-ustu", ustRenk(secili.renk.accent));
  kok.dataset.taban = secili.taban === "light" ? "acik" : "koyu";
  $("#dosya-ad").textContent = `${dosyaAdi()}.toml`;
  $("#dosya-satir").textContent = `theme = "${dosyaAdi()}"`;
  $("#dosya-icerik").replaceChildren(...dosyaMetni().trimEnd().split("\n").flatMap((s) => {
    if (s.startsWith("#")) return [oge("i", {}, s), "\n"];
    const [ad, deger] = s.split(/(?<= )(?=")/);
    return deger ? [ad, oge("b", {}, deger), "\n"] : [s, "\n"];
  }));
  for (const ad of Object.keys(RENK)) {
    const kutu = $(`[data-renk="${ad}"]`);
    kutu.style.background = secili.renk[ad];
    kutu.style.color = ustRenk(secili.renk[ad]);
    kutu.querySelector("input").value = secili.renk[ad].toLowerCase();
  }
  for (const k of document.querySelectorAll(".tema")) k.setAttribute("aria-pressed", String(ozgun && k.dataset.dosya === secili.dosya));
  $("#tema-gonder").href = `${ISTEK}${encodeURIComponent(`${ADRES}#tema=${kod()}`)}`;
  uygulamayaGonder();
  vaktiYaz();
}
function temaSec(tema, kaynak, hazir = true) {
  secili = { ...tema, renk: { ...tema.renk } };
  ozgun = hazir;
  if (!kaynak || !document.startViewTransition || azHareket.matches) return boya();
  const k = kaynak.getBoundingClientRect();
  kok.style.setProperty("--ox", `${k.left + k.width / 2}px`);
  kok.style.setProperty("--oy", `${k.top + k.height / 2}px`);
  document.startViewTransition(boya);
}

/** A small drawing of the app in the theme's own colours · Uygulamanın, temanın kendi renkleriyle küçük bir çizimi */
function onizleme({ renk: r }) {
  const d = (x, y, w, h, f, k = 3) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${k}" fill="${f}"/>`;
  const satir = (y, f, g) => `<circle cx="22" cy="${y}" r="8" fill="${f}"/>${d(36, y - 6, g, 4.5, r.text)}${d(36, y + 2.500, g - 10, 4, r.text_soft)}`;
  return `<svg viewBox="0 0 240 150" aria-hidden="true">${d(0, 0, 240, 150, r.background, 0)}${d(0, 0, 88, 150, r.sidebar, 0)}${d(6, 36, 76, 28, r.raised, 8)}
    ${satir(22, r.warning, 34)}${satir(50, r.accent, 38)}${satir(78, r.success, 30)}${satir(106, r.error, 36)}${satir(134, r.border, 28)}
    ${d(100, 16, 84, 26, r.card, 9)}${d(108, 24, 60, 4.500, r.text)}${d(108, 32, 40, 4, r.text_soft)}
    ${d(140, 50, 88, 22, r.accent, 9)}${d(149, 59, 62, 4.500, ustRenk(r.accent))}
    ${d(100, 80, 104, 26, r.card, 9)}${d(108, 88, 82, 4.500, r.text)}${d(108, 96, 54, 4, r.text_soft)}
    <rect x="100.500" y="120.500" width="127" height="20" rx="10" fill="${r.card}" stroke="${r.border}"/><circle cx="217" cy="130.500" r="6" fill="${r.accent}"/></svg>`;
}

$("#renkler").append(...Object.keys(RENK).map((ad) => {
  const giris = oge("input", { type: "color" });
  giris.setAttribute("aria-label", M.renk[ad]);
  giris.oninput = () => {
    ozgun = false;
    secili.renk[ad] = giris.value.toUpperCase();
    if (ad === "background") secili.taban = parlaklik(secili.renk[ad]) > 0.3 ? "light" : "dark";
    boya();
    sakla();
  };
  const kutu = oge("label", { className: "renk" }, giris, M.renk[ad]);
  kutu.dataset.renk = ad;
  return kutu;
}));
$("#dosya-kopyala").onclick = () => kopyala(dosyaMetni());
$("#dosya-indir").onclick = () => {
  const adres = URL.createObjectURL(new Blob([dosyaMetni()], { type: "application/toml" }));
  oge("a", { href: adres, download: `${dosyaAdi()}.toml` }).click();
  setTimeout(() => URL.revokeObjectURL(adres), 1000);
};

boya();
const adlar = await fetch(`${KOK}temalar/liste.json`).then((y) => y.json()).catch(() => []);
temalar = [KENDI, ...(await Promise.all(adlar.map((a) => fetch(`${KOK}temalar/${a}.toml`).then((y) => y.text()).then((m) => temaOku(a, m)).catch(() => null)))).filter(Boolean)];
$("#raf").append(...temalar.map((t) => {
  const kart = oge("button", { type: "button", className: "tema", innerHTML: onizleme(t) }, oge("span", {}, t.ad), oge("small", {}, t.kim));
  kart.dataset.dosya = t.dosya;
  kart.onclick = () => (temaSec(t, kart), sakla());
  return kart;
}));
/** The theme in the address, if there is one · Varsa adresteki tema */
function adrestenAc() {
  if (!location.hash.startsWith("#tema=")) return false;
  const gelen = kodOku(location.hash.slice(6));
  soyle(gelen ? M.baglantiyla : M.baglantiBozuk);
  if (gelen) temaSec(gelen.tema, null, gelen.ozgun);
  return !!gelen;
}
addEventListener("hashchange", adrestenAc);
const kayitli = () => {
  try { return kodOku(localStorage.getItem("site.tema") ?? ""); } catch { return null; /* private window · gizli pencere */ }
};
if (!adrestenAc()) {
  const o = kayitli();
  temaSec(o?.tema ?? varsayilan(), null, o?.ozgun ?? true);
}
aydinlik.addEventListener("change", () => {
  if (!kayitli() && !location.hash.startsWith("#tema=")) temaSec(varsayilan());
});
// The bare address: it opens in the reader's own language · Çıplak adres: okurun kendi dilinde açılır
$("#tema-paylas").onclick = () => kopyala(`${KOK}#tema=${kod()}`, M.baglantiKopyalandi);
// Only a theme of one's own, and only one that can be read · Yalnızca kişinin kendi teması, o da okunabiliyorsa
$("#tema-gonder").onclick = (e) => {
  const zor = zorOkunan(secili.renk);
  const engel = ozgun ? M.onceDegistir : zor && M.zorOkunur.replace("{ne}", M.renk[zor[0]]).replace("{zemin}", M.renk[zor[1]]);
  if (engel) (e.preventDefault(), soyle(engel));
};
$("#dil").onclick = (e) => {
  try { localStorage.setItem("site.dil", $("#dil").hreflang); } catch { /* private window · gizli pencere */ }
  // A theme that came with a link goes along; a chosen one is remembered anyway · Bağlantıyla gelen tema birlikte gider; seçilen zaten hatırlanır
  e.currentTarget.hash = location.hash.startsWith("#tema=") ? `tema=${kod()}` : "";
};

/* ---- the living app · canlı uygulama ---- */
$("#dene-tam").href = DENE;
const genisMi = matchMedia("(min-width: 801px)");
function uygulamayiAc() {
  if (canli.src || !genisMi.matches) return;
  canli.onload = () => {
    // The app starts by itself a moment after its page has loaded · Uygulama, sayfası yüklendikten az sonra kendiliğinden başlar
    const bak = setInterval(() => {
      const ic = canli.contentDocument;
      if (!canli.contentWindow?.ayarDosyasiYaz || !ic?.querySelector("#uygulama > *")) return;
      clearInterval(bak);
      uygulamayaGonder();
      // Opens on a chat with something in it; typing must stay with this page · İçi dolu bir sohbetle açılır; yazı imleci bu sayfada kalır
      [...ic.querySelectorAll("button")].find((b) => /Kitap kulübü|Book club/i.test(b.textContent))?.click();
      setTimeout(() => ic.activeElement?.blur(), 60);
      setTimeout(() => canli.classList.add("hazir"), 250);
    }, 120);
  };
  // No welcome card inside a small window; the site has already said hello · Küçük pencerede karşılama kartı çıkmaz; site zaten selam verdi
  try {
    localStorage.setItem("rubychat.tercihler", JSON.stringify({ ...JSON.parse(localStorage.getItem("rubychat.tercihler") ?? "{}"), turGoruldu: true, gezdir: false }));
  } catch { /* private window · gizli pencere */ }
  canli.src = DENE;
}
const deneIlk = $("#dene-ilk");
const deneAyarla = () => (deneIlk.href = genisMi.matches ? "#uygulama" : DENE);
genisMi.onchange = () => (deneAyarla(), uygulamayiAc());
deneAyarla();
// After the page itself: the app must not delay the first view · Sayfanın kendisinden sonra: uygulama ilk görüntüyü geciktirmesin
(window.requestIdleCallback ?? setTimeout)(uygulamayiAc);
for (const d of document.querySelectorAll("[data-boy]")) if (d.tagName === "BUTTON") d.onclick = () => {
  $(".pencere-yeri").dataset.boy = d.dataset.boy;
  for (const o of d.parentElement.children) o.setAttribute("aria-pressed", String(o === d));
};

/* ---- encryption, for real · gerçek şifreleme ---- */
const yazi = $("#sifre-yazi"), kapali = $("#sifre-kapali"), acik = $("#sifre-acik");
if (crypto.subtle) {
  // The app's Megolm also locks messages with AES-256-CBC · Uygulamanın Megolm'ü de mesajı AES-256-CBC ile kilitler
  const anahtar = await crypto.subtle.generateKey({ name: "AES-CBC", length: 256 }, false, ["encrypt", "decrypt"]);
  let sira = 0;
  const kilitle = async () => {
    const no = ++sira;
    const iv = crypto.getRandomValues(new Uint8Array(16));
    const kilitli = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, anahtar, new TextEncoder().encode(yazi.value));
    const cozuk = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, anahtar, kilitli));
    if (no !== sira) return;
    kapali.textContent = btoa(String.fromCharCode(...iv, ...new Uint8Array(kilitli)));
    acik.textContent = cozuk;
  };
  yazi.oninput = kilitle;
  kilitle();
}

/* ---- install · kurulum ---- */
const dosya = (ad) => `${DEPO}download/v${SURUM}/rubychat-${SURUM}${ad}`;
const SISTEM = {
  android: { indir: dosya(".apk") },
  windows: { indir: dosya("-x64-setup.exe") },
  flatpak: { komut: `flatpak install --user ${ADRES}rubychat.flatpakref`, oteki: "appimage" },
  fedora: { komut: `sudo curl -fsSLo /etc/yum.repos.d/rubychat.repo ${ADRES}rubychat.repo && sudo dnf install rubychat`, oteki: "appimage" },
  debian: { komut: `sudo wget -qO /etc/apt/sources.list.d/rubychat.sources ${ADRES}rubychat.sources && sudo apt update && sudo apt install rubychat`, oteki: "appimage" },
  appimage: { indir: dosya("-x86_64.AppImage"), oteki: "flatpak" },
};
for (const [kod, s] of Object.entries(SISTEM)) Object.assign(s, M.sistem[kod]);
const ua = navigator.userAgent;
const benim = /Android/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : /Fedora/.test(ua) ? "fedora" : /Ubuntu|Debian/.test(ua) ? "debian" : /Linux/.test(ua) ? "flatpak" : "";
const sekmeler = $("#sistemler"), govde = $("#sistem");
function sistemSec(kod, odak) {
  const s = SISTEM[kod];
  for (const b of sekmeler.children) {
    const bu = b.dataset.kod === kod;
    b.setAttribute("aria-selected", String(bu));
    b.tabIndex = bu ? 0 : -1;
    if (bu && odak) b.focus();
    if (bu) govde.setAttribute("aria-labelledby", b.id);
  }
  govde.replaceChildren(oge("h3", {}, s.baslik), oge("p", {}, s.yazi));
  if (s.komut) govde.append(oge("div", { className: "komut" }, oge("code", {}, s.komut), oge("button", { type: "button", className: "dugme kucuk", onclick: () => kopyala(s.komut) }, $("#dosya-kopyala").textContent)));
  if (s.indir) govde.append(oge("a", { className: "dugme", href: s.indir }, s.dugme));
  if (s.not) govde.append(oge("p", { className: "not" }, s.not));
  for (const p of balon.children) p.hidden = p.dataset.kod !== kod;
}
// Every text lies in the same cell, so the balloon is as tall as the longest one and the tabs do not move under the finger.
// Bütün metinler aynı hücrede durur: balon en uzununun boyundadır, sekmeler parmağın altından kaymaz.
const balon = $("#balon");
// It ducks behind the card and comes up again with the new words · Kartın arkasına iner, yeni sözle yeniden çıkar
const bak = () => $(".rehber .bas").animate([{ transform: "translateY(0)" }, { transform: "translateY(58%)", offset: .4 }, { transform: "translateY(0)" }], { duration: azHareket.matches ? 0 : 420, easing: "cubic-bezier(.3, 0, .2, 1)" });
balon.append(...Object.entries(SISTEM).map(([kod, s]) => {
  const p = oge("p", {}, s.rakun);
  p.dataset.kod = kod;
  if (s.oteki) p.append(" ", oge("button", { type: "button", onclick: () => { sistemSec(s.oteki); bak(); $(`#sekme-${s.oteki}`).focus({ preventScroll: true }); } }, s.otekine));
  return p;
}));
sekmeler.append(...Object.entries(SISTEM).map(([kod, s]) => {
  const b = oge("button", { type: "button", id: `sekme-${kod}`, onclick: () => { sistemSec(kod); bak(); } }, s.ad);
  b.dataset.kod = kod;
  b.setAttribute("role", "tab");
  b.setAttribute("aria-controls", "sistem");
  return b;
}));
sekmeler.onkeydown = (e) => {
  const yon = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (!yon) return;
  e.preventDefault();
  const kodlar = Object.keys(SISTEM);
  const su = kodlar.findIndex((k) => sekmeler.querySelector(`[data-kod="${k}"]`).getAttribute("aria-selected") === "true");
  sistemSec(kodlar[(su + yon + kodlar.length) % kodlar.length], true);
};
sistemSec(benim || "flatpak");
if (benim) $("#indir-ilk").textContent = M.icin[benim] ?? M.icin.linux;
