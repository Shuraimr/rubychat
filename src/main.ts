// App entry: apply the saved appearance FIRST (attributes on <html>, so the first paint is already right),
// then global styles, then mount the root Svelte component. No inline script: CSP blocks it, so this module does the job.
// Uygulama girişi: ÖNCE kayıtlı görünümü uygula (<html> öznitelikleri; ilk çizim baştan doğru olsun), sonra genel stiller,
// sonra kök Svelte bileşeni. Satır içi betik yok: CSP engeller, işi bu modül yapar.
// Demo mode: on the dev server with ?vitrin, and always in the web demo (`npm run vitrin`). Release builds drop this branch and src/vitrin/.
// Vitrin kipi: geliştirme sunucusunda ?vitrin ile, web denemesinde (`npm run vitrin`) her zaman. Yayın derlemesi bu dalı ve src/vitrin/'i atar.
if (import.meta.env.MODE === "vitrin" || (import.meta.env.DEV && new URLSearchParams(location.search).has("vitrin"))) {
  await import("./vitrin/kur");
}

import { ayarlar } from "./lib/durum/ayarlar.svelte";
import { ayarDosyasi } from "./lib/durum/ayarDosyasi.svelte";
ayarDosyasi.hatirla();
ayarlar.uygula();

import "./styles/fontlar.css";
import "./styles/tokens.css";
import "./styles/temel.css";
import "./styles/kristal.css";
import "./styles/bolge.css";
import "./styles/cam.css";
import "./styles/buzlu.css";
import { dil, dilSecimi } from "./lib/i18n";
import { dilAyarla, gizlilikAyarla } from "./lib/api/komutlar";
import { tercihler } from "./lib/durum/tercihler.svelte";
import { calmaHazirla } from "./lib/medya/calma.svelte";
import { mount } from "svelte";
import App from "./App.svelte";

const hedef = document.getElementById("uygulama");
if (!hedef) throw new Error("#uygulama bulunamadı");

// Native texts (previews, notifications) follow the app language. · Yerel metinler (önizleme, bildirim) uygulama dilini izler.
const yerelKopru = (window as unknown as { RubyBaglanti?: { dil?: (d: string) => void } }).RubyBaglanti;
try {
  yerelKopru?.dil?.(dilSecimi() === "sistem" ? "" : dil);
} catch {
  /* not on Android · Android değil */
}
void dilAyarla(dil === "en").catch(() => {});
// Push saved privacy preferences before login/sync so Rust respects offline presence and private receipts right away.
// Kayıtlı gizlilik tercihlerini giriş/eşitlemeden önce Rust'a ilet; çevrimdışı durum ve gizli okundu baştan geçerli olsun.
void gizlilikAyarla({
  gizliOkundu: tercihler.d.gizlilikGizliOkundu,
  yaziyorKapat: tercihler.d.gizlilikYaziyorKapat,
  cevrimiciGizle: tercihler.d.gizlilikCevrimiciGizle,
}).catch(() => {});

void calmaHazirla();
// The settings file: what it says now, and every time it is saved. · Ayar dosyası: şimdi ne dediği ve her kaydedilişi.
void ayarDosyasi.baslat();

const uygulama = mount(App, { target: hedef });

// The app (or its Acilis splash, identical to the static one) is drawn: retire the instant splash from index.html with a short fade.
// Uygulama (ya da statik olanın aynısı Acilis) çizildi: index.html'deki anında açılış ekranını kısa bir solmayla kaldır.
const onAcilis = document.getElementById("on-acilis");
if (onAcilis) {
  const kaldir = () => onAcilis.remove();
  // Backstop: a throttled or paused animation must never leave the splash over the app. · Yedek: kısılan ya da duran bir animasyon açılış ekranını uygulamanın üstünde bırakmasın.
  setTimeout(kaldir, 800);
  requestAnimationFrame(() => {
    if (ayarlar.azAnimasyon === "acik" || matchMedia("(prefers-reduced-motion: reduce)").matches) kaldir();
    else onAcilis.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-out" }).onfinish = kaldir;
  });
}

export default uygulama;
