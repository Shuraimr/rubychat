// Runs araclar/zorla.js in a separate, windowless Firefox at a real 60 frames a second, for every screen shape. A background browser tab draws one or
// two frames a second, so nothing there ever finishes closing. Needs the preview server and an empty profile folder:
//   node araclar/zorla-kos.mjs <profile folder · profil klasörü> [address · adres] [runs per shape · şekil başına koşu] [first seed · ilk tohum] [only this shape · yalnız bu şekil]
// araclar/zorla.js'i ayrı, penceresiz bir Firefox'ta gerçek 60 karede, her ekran şekli için koşar. Arka plandaki sekme saniyede bir iki kare çizer;
// orada hiçbir kapanış bitmez. Önizleme sunucusu ve boş bir profil klasörü ister.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [profil, adres = "http://localhost:1432/?vitrin", kez = "2", ilk = "1", yalniz = ""] = process.argv.slice(2);
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
// A random port: another browser on this computer may hold a fixed one · Rastgele kapı: sabit bir kapıyı bu bilgisayardaki başka bir tarayıcı tutuyor olabilir
const kapi = 9400 + Math.floor(Math.random() * 400);
const ff = spawn("firefox", ["--headless", "--no-remote", "--profile", profil, "--remote-debugging-port", String(kapi), "about:blank"], { stdio: "ignore" });
process.on("exit", () => ff.kill());
let ws;
for (let i = 0; i < 60 && !ws; i++) {
  await uyu(500);
  ws = await new Promise((r) => { const w = new WebSocket(`ws://127.0.0.1:${kapi}/session`); w.onopen = () => r(w); w.onerror = () => r(null); });
}
if (!ws) throw new Error("Firefox açılmadı");
let no = 0;
const bekleyen = new Map();
const adimlar = [];
ws.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.method === "log.entryAdded") { if (m.params.text?.startsWith("zorla:")) adimlar.push(m.params.text.slice(7)); return; } if (m.id) bekleyen.get(m.id)?.(m), bekleyen.delete(m.id); };
const yolla = (method, params = {}) => new Promise((r, x) => (bekleyen.set(++no, (m) => (m.type === "error" ? x(new Error(m.message)) : r(m.result))), ws.send(JSON.stringify({ id: no, method, params }))));
await yolla("session.new", { capabilities: {} });
await yolla("session.subscribe", { events: ["log.entryAdded"] });
const context = (await yolla("browsingContext.getTree")).contexts[0].context;
const calistir = async (kod) => {
  const y = await yolla("script.evaluate", { expression: `(async () => JSON.stringify(await (async () => { ${kod} })()))()`, target: { context }, awaitPromise: true });
  if (y.type === "exception") throw new Error(y.exceptionDetails.text);
  return y.result.value ? JSON.parse(y.result.value) : undefined;
};
let tohum = Number(ilk);
let kotu = 0;
for (const [ad, width, height] of [["genis", 1280, 760], ["kompakt", 900, 760], ["telefon", 375, 740], ["yatay", 800, 375]].filter(([a]) => !yalniz || a === yalniz))
  for (let i = 0; i < Number(kez); i++, tohum++) {
    await yolla("browsingContext.setViewport", { context, viewport: { width, height } });
    await yolla("browsingContext.navigate", { context, url: adres, wait: "complete" });
    await uyu(5000);
    let s;
    try {
      adimlar.length = 0;
      s = await Promise.race([calistir(`return (await import("/araclar/zorla.js")).zorla({ tohum: ${tohum}, sure: 15000 })`), uyu(75000)]);
      if (!s) { console.log(`✗ ${ad} tohum ${tohum}: dondu, son adımlar: ${adimlar.slice(-14).join(" > ")} (${adimlar.length})`); ff.kill("SIGKILL"); process.exit(1); }
    } catch (e) {
      kotu++;
      await uyu(1500);
      const url = (await yolla("browsingContext.getTree")).contexts[0].url;
      console.log(`✗ ${ad} tohum ${tohum}: sayfa gitti → ${url}`, await calistir("return sessionStorage.zorlaGitti ?? null").catch((h) => h.message));
      continue;
    }
    const { data } = await yolla("browsingContext.captureScreenshot", { context });
    writeFileSync(`${profil}/../${ad}-${tohum}.png`, Buffer.from(data, "base64"));
    const iyi = !s.kalan.length && !s.artik.length && !s.hatalar.length && !s.gecmis?.kat;
    if (!iyi) kotu++;
    console.log(`${iyi ? "✓" : "✗"} ${ad} tohum ${tohum}: ${s.adet} eylem, ${s.hiz}/sn, en uzun ara ${s.enUzunMs} ms, en çok ${s.enCok} katman, Esc ${s.esc}`);
    if (!iyi) console.log(JSON.stringify({ kalan: s.kalan, artik: s.artik, gecmis: s.gecmis, hatalar: s.hatalar }, null, 1));
    if (s.enCok > 3) console.log("   en çok:", s.enCokNe.join(" | "));
  }
await yolla("browser.close").catch(() => {});
process.exit(kotu ? 1 : 0);
