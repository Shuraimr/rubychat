// The first page's script. Without it the page is still readable; it adds the living app, the themes and the scenes that move with the scroll.
// İlk sayfanın betiği. O olmadan da sayfa okunur; canlı uygulamayı, temaları ve kaydırmayla ilerleyen sahneleri ekler.
import { manzara, oge, parcaciklar, pencere } from "./cizim.js";
import { $, ADRES, azHareket, baslat, dosyaMetni, KOK, kok, kopyala, M, sakla, temalar, temaSec, vaktiIlerlet } from "./palet.js";
import { murekkep } from "./tema.js";

const DIL = kok.lang;
const SURUM = "4.0.0";
const DEPO = "https://github.com/Shuraimr/rubychat/releases/";
// While developing, the app comes from the same Vite server; once published it lies in dene/ · Geliştirirken uygulama aynı Vite sunucusundan gelir; yayında dene/ klasöründedir
const DENE = KOK.endsWith("/site/") ? `/?vitrin&dil=${DIL}` : `${KOK}dene/?dil=${DIL}`;

/* ---- the sky · gökyüzü ---- */
const YILDIZ = [[40, 30], [300, 40], [342, 80], [418, 236], [498, 60], [560, 133], [648, 38], [742, 112], [820, 204], [906, 58], [1010, 160], [1108, 82], [940, 268], [700, 250], [220, 330], [1060, 330]];
for (const s of document.querySelectorAll(".yildizlar")) s.innerHTML = YILDIZ.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.4}"/>`).join("");
$(".gok").onclick = vaktiIlerlet;

// Depth by the mouse: near things shift, far ones hardly · Fareyle derinlik: yakındaki kayar, uzaktaki neredeyse hiç
if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
  let x = 0, hedef = 0, kare = 0;
  const ciz = () => {
    x += (hedef - x) * 0.09;
    const vardi = Math.abs(hedef - x) < 0.002;
    if (vardi) x = hedef;
    // Asked anew each time: a theme brings layers of its own · Her seferinde yeniden sorulur: tema kendi katmanlarını getirir
    for (const el of document.querySelectorAll(".manzara [data-kayma]")) el.style.transform = `translate3d(${(-x * el.dataset.kayma).toFixed(2)}px,0,0)`;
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

/* ---- the scroll moves the scenes · sahneleri kaydırma yürütür ---- */
const arasi = (p, bas, son) => Math.min(1, Math.max(0, (p - bas) / (son - bas)));
const izleyen = [];
let olcum = 0;
const olc = () => { olcum = 0; for (const f of izleyen) f(); };
const olcIste = () => (olcum ||= requestAnimationFrame(olc));
addEventListener("scroll", olcIste, { passive: true });
addEventListener("resize", olcIste);
/** A tall section whose stage stays on the screen; on a low or small screen it passes by like any other · Sahnesi ekranda duran uzun bölüm; alçak ya da küçük ekranda ötekiler gibi geçip gider */
const sabit = matchMedia("(min-width: 801px) and (min-height: 660px)");
function ilerleme(bolum, ic) {
  const k = bolum.getBoundingClientRect();
  if (sabit.matches) return arasi(-k.top, 0, k.height - innerHeight);
  // From when the drawing is in view until it nears the top · Çizim göründüğünde başlar, tepeye yaklaşınca biter
  const c = ic.getBoundingClientRect(), son = innerHeight * 0.25;
  return arasi(-c.top, -Math.max(innerHeight - c.height * 0.95, son + 180), -son);
}

/* A day in four themes: the next sun opens like a hole in the sky, then its theme floods the stage · Dört temada bir gün: sıradaki güneş gökte bir delik gibi açılır, sonra teması sahneyi kaplar */
const gunYolu = $("#gun-yol"), sahneler = [...document.querySelectorAll(".sahne")], gunSecim = $("#gun-secim");
// Where each sun stands, in parts of the stage: it climbs, sinks, and the moon comes up · Her güneşin yeri, sahnenin oranıyla: yükselir, iner, ay doğar
const GUNES = [[0.46, 0.3], [0.52, 0.13], [0.4, 0.44], [0.47, 0.16]];
const gunSabit = matchMedia("(min-height: 560px)");
function gunuKur() {
  for (const [i, s] of sahneler.entries()) {
    const t = temalar.find((x) => x.dosya === s.dataset.tema);
    if (!t?.manzara) { s.remove(); continue; }
    const m = t.manzara;
    for (const [ad, d] of Object.entries({ "--hava": m.gok[i], "--gok-yazi": murekkep(m.gok[i]), "--cisim": i === 3 ? m.ay : m.gunes, "--zemin": t.renk.background, "--vurgu": t.renk.accent, "--gx": `${GUNES[i][0] * 100}%`, "--gy": `${GUNES[i][1] * 100}%` })) s.style.setProperty(ad, d);
    s.prepend(oge("span", { className: "sahne-gunes" }), ...manzara(m, i), oge("span", { className: "sahne-yer" }), parcaciklar(t));
    s.append(pencere(t, M.ornek));
    s.querySelector("button").onclick = (e) => (temaSec(t, e.currentTarget), sakla());
  }
  const duragan = () => {
    gunYolu.toggleAttribute("data-sabit", gunSabit.matches && !azHareket.matches);
    olcIste();
  };
  for (const o of [gunSabit, azHareket]) o.addEventListener("change", duragan);
  duragan();
}
const ADIM = 3.45; // three openings and a rest at the end · üç açılış ve sonda bir dinlenme
function gunuYurut() {
  const pinli = gunYolu.hasAttribute("data-sabit");
  const k = gunYolu.getBoundingClientRect();
  const u = arasi(-k.top, 0, k.height - innerHeight) * ADIM;
  const en = gunYolu.firstElementChild.clientWidth, boy = gunYolu.firstElementChild.clientHeight;
  const acik = sahneler.map((_, i) => (i ? arasi(u, i - 0.6, i) : 1));
  const onde = acik.findLastIndex((a) => a > 0.5);
  for (const [i, s] of sahneler.entries()) {
    const a = acik[i], [x, y] = [GUNES[i][0] * en, GUNES[i][1] * boy];
    // First the sun itself, then everything · Önce güneşin kendisi, sonra her şey
    const gunes = Math.min(en, boy) * 0.075, hepsi = Math.hypot(Math.max(x, en - x), Math.max(y, boy - y));
    const r = a < 0.3 ? gunes * (a / 0.3) : gunes + (hepsi - gunes) * ((a - 0.3) / 0.7) ** 2;
    s.style.clipPath = pinli && a < 1 ? `circle(${r.toFixed(1)}px at ${x.toFixed(1)}px ${y.toFixed(1)}px)` : "";
    s.style.visibility = pinli && (a === 0 || acik[i + 1] === 1) ? "hidden" : "";
    s.style.setProperty("--p", pinli ? (u - i).toFixed(3) : 0);
    s.toggleAttribute("data-onde", !pinli || i === onde);
  }
  for (const [i, b] of [...gunSecim.children].entries()) b.setAttribute("aria-pressed", String(i === onde));
}
for (const [i, b] of [...gunSecim.children].entries()) b.onclick = () => {
  const k = gunYolu.getBoundingClientRect();
  scrollTo({ top: scrollY + k.top + ((k.height - innerHeight) * (i + (i < 3 ? 0.1 : 0.2))) / ADIM });
};
izleyen.push(gunuYurut);

/* The sea: a letter goes to both servers, one of them closes, the answer still comes · Deniz: mektup iki sunucuya da gider, biri kapanır, cevap yine gelir */
const deniz = $(".deniz"), adimlar = [...document.querySelectorAll("#ada-adim li")];
izleyen.push(() => {
  const p = azHareket.matches ? 0.2 : ilerleme(deniz, $(".ada-sahne"));
  for (const [ad, d] of Object.entries({ "--m": p, "--git": arasi(p, 0.04, 0.32), "--bat": arasi(p, 0.42, 0.58), "--gel": arasi(p, 0.66, 0.94) })) deniz.style.setProperty(ad, d.toFixed(3));
  const su = p < 0.4 ? 0 : p < 0.64 ? 1 : 2;
  for (const [i, a] of adimlar.entries()) a.toggleAttribute("data-su", i === su);
});

/** Paints the app in the frame with the same file a user would write · Çerçevedeki uygulamayı, kullanıcının yazacağı dosyanın aynısıyla boyar */
const canli = $("#canli");
const uygulamayaGonder = () => canli.contentWindow?.ayarDosyasiYaz?.('[appearance]\ntheme = "deneme"\n', dosyaMetni());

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
const yazi = $("#sifre-yazi"), kapali = $("#sifre-kapali"), acik = $("#sifre-acik"), derin = $(".derin");
if (crypto.subtle) {
  // The app's Megolm also locks messages with AES-256-CBC · Uygulamanın Megolm'ü de mesajı AES-256-CBC ile kilitler
  const anahtar = await crypto.subtle.generateKey({ name: "AES-CBC", length: 256 }, false, ["encrypt", "decrypt"]);
  let sira = 0, kilitliYazi = "", cozukYazi = "", yazdi = false;
  /** The way down locks the message letter by letter, the way on opens it again; whoever types sees all of it at once · İniş mesajı harf harf kilitler, devamı yeniden açar; yazan kişi hepsini birden görür */
  const goster = () => {
    const p = yazdi || azHareket.matches ? 1 : ilerleme(derin, $(".kilit"));
    derin.style.setProperty("--d", p.toFixed(3));
    kapali.textContent = kilitliYazi.slice(0, Math.ceil(kilitliYazi.length * arasi(p, 0.08, 0.45)));
    const harfler = [...cozukYazi], n = Math.floor(harfler.length * arasi(p, 0.55, 0.88));
    acik.textContent = p < 0.5 ? "" : harfler.map((h, i) => (i < n || h === " " ? h : kilitliYazi[(i * 7) % kilitliYazi.length])).join("");
  };
  const kilitle = async () => {
    const no = ++sira;
    const iv = crypto.getRandomValues(new Uint8Array(16));
    const kilitli = await crypto.subtle.encrypt({ name: "AES-CBC", iv }, anahtar, new TextEncoder().encode(yazi.value));
    const cozuk = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-CBC", iv }, anahtar, kilitli));
    if (no !== sira) return;
    kilitliYazi = btoa(String.fromCharCode(...iv, ...new Uint8Array(kilitli)));
    cozukYazi = cozuk;
    goster();
  };
  yazi.oninput = () => ((yazdi = true), kilitle());
  izleyen.push(goster);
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
  if (s.komut) govde.append(oge("div", { className: "komut" }, oge("code", {}, s.komut), oge("button", { type: "button", className: "dugme kucuk", onclick: () => kopyala(s.komut) }, M.kopyala)));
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

olc();
await baslat(uygulamayaGonder);
gunuKur();
