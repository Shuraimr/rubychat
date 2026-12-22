// Talks to rubychat's page on the Windows test machine through WebView2's debugging port: what is on screen, what the backend answers.
// Windows deneme makinesinde rubychat'in sayfasıyla WebView2'nin hata ayıklama kapısından konuşur: ekranda ne var, arka uç ne yanıtlıyor.
//
//   node paket/dene-sayfa.mjs <folder for pictures · görüntü klasörü>
import { writeFileSync } from "node:fs";

const cikti = process.argv[2];
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
const sayfa = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((s) => s.type === "page");
const ws = new WebSocket(sayfa.webSocketDebuggerUrl);
await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = x)));
let no = 0;
const bekleyen = new Map();
const gunluk = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) bekleyen.get(m.id)?.(m), bekleyen.delete(m.id);
  else if (m.method === "Runtime.exceptionThrown") gunluk.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
  else if (m.method === "Log.entryAdded" && m.params.entry.level === "error") gunluk.push(`${m.params.entry.text} ${m.params.entry.url ?? ""}`);
};
const yolla = (method, params = {}) => new Promise((r) => (bekleyen.set(++no, r), ws.send(JSON.stringify({ id: no, method, params }))));
async function calistir(kod) {
  const { result } = await yolla("Runtime.evaluate", { expression: `(async () => { ${kod} })()`, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
}
/** A backend command; its error comes back as text. · Arka uç komutu; hatası metin olarak döner. */
const komut = (ad, veri = {}) =>
  calistir(`try { return { tamam: await window.__TAURI_INTERNALS__.invoke(${JSON.stringify(ad)}, ${JSON.stringify(veri)}) } } catch (e) { return { hata: JSON.stringify(e) } }`);
async function cek(ad) {
  const { result } = await yolla("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${cikti}/${ad}.png`, Buffer.from(result.data, "base64"));
}
let hata = 0;
const bak = (kosul, m, ek = "") => (console.log(`${kosul ? "✓" : "✗"} ${m}${kosul ? "" : ` ${ek}`}`), kosul || hata++);

await yolla("Runtime.enable");
await yolla("Log.enable");
console.log("  adres:", await calistir("return location.href"), "·", await calistir("return navigator.userAgent"));
const metin = await calistir("return document.body.innerText");
console.log("  ekranda:", metin.replace(/\s+/g, " ").slice(0, 300));
bak(metin.trim().length > 30, "sayfa dolu");
bak(await calistir("return document.documentElement.scrollWidth <= innerWidth"), "yatay taşma yok");
await cek("sayfa-1-ilk");

const surum = await komut("uygulama_surumu");
bak(!!surum.tamam, `arka uç yanıt veriyor (${surum.tamam})`, surum.hata);
const rapor = await komut("kurulum_raporu");
for (const s of rapor.tamam ?? []) console.log(`  ${s.durum === "tamam" ? "·" : "!"} ${s.kimlik}: ${s.durum} ${s.deger ?? ""}`);
const satir = (k) => (rapor.tamam ?? []).find((s) => s.kimlik === k)?.durum;
bak(satir("anahtar_deposu") === "tamam", "parolalar Windows'un kasasına yazılıp okunuyor", JSON.stringify(rapor.hata ?? satir("anahtar_deposu")));
bak(satir("calisma_ortami") === "tamam", "WebView2 sürümü okunuyor");
const g = await komut("guncelleme_denetle", { beta: false });
bak(g.tamam?.paket === "kurucu", "güncelleyici kurucuyu tanıyor", JSON.stringify(g));

// The sign-in screen up to asking a real server; no account is used. · Gerçek bir sunucuya sormaya kadar giriş ekranı; hesap kullanılmaz.
const dugmeler = await calistir(`return [...document.querySelectorAll("button, input")].filter((e) => e.offsetParent).map((e) => (e.innerText || e.placeholder || e.ariaLabel || e.type).trim().replace(/\\s+/g, " ").slice(0, 40))`);
console.log("  düğmeler ve alanlar:", JSON.stringify(dugmeler));
await calistir(`[...document.querySelectorAll("button")].find((b) => /giriş|sign in|başla|start/i.test(b.innerText))?.click()`);
await uyu(2500);
await cek("sayfa-2-giris");
bak(gunluk.length === 0, "sayfada hata yok", `\n    ${gunluk.join("\n    ")}`);
ws.close();
process.exit(hata ? 1 : 0);
