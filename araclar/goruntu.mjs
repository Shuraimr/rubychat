// Takes the README pictures from the demo mode, so the page never lags behind the app. Needs a running `npm run dev` and any Chromium.
// README görüntülerini vitrin kipinden alır; sayfa uygulamanın gerisinde kalmaz. Çalışan bir `npm run dev` ve herhangi bir Chromium ister.
//   TARAYICI=/usr/bin/chromium node araclar/goruntu.mjs http://localhost:1420 docs/readme [ad…]
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const bekle = (ms) => new Promise((r) => setTimeout(r, ms));

/** One hidden browser with its own throwaway profile. · Kendi geçici profiliyle tek bir görünmez tarayıcı. */
export async function tarayici(yol, kok) {
  const profil = await mkdtemp(join(kok, "profil-"));
  const surec = spawn(yol, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--no-first-run", "--hide-scrollbars", "--disable-extensions", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const adres = await new Promise((coz, hata) => {
    let yazi = "";
    surec.stderr.on("data", (d) => {
      yazi += d;
      const m = /ws:\/\/\S+/.exec(yazi);
      if (m) coz(m[0]);
    });
    surec.on("exit", () => hata(new Error(yazi)));
  });
  const ws = new WebSocket(adres);
  await new Promise((r) => (ws.onopen = r));
  let sira = 0;
  const bekleyen = new Map();
  ws.onmessage = (o) => {
    const m = JSON.parse(o.data);
    const b = bekleyen.get(m.id);
    if (!b) return;
    bekleyen.delete(m.id);
    m.error ? b[1](new Error(m.error.message)) : b[0](m.result);
  };
  const cagir = (method, params = {}, sessionId) =>
    new Promise((coz, hata) => {
      const no = ++sira;
      bekleyen.set(no, [coz, hata]);
      setTimeout(() => bekleyen.delete(no) && hata(new Error(`${method}: yanıt yok`)), 60000).unref();
      ws.send(JSON.stringify({ id: no, method, params, sessionId }));
    });
  return {
    async sayfa({ url, en, boy, olcek = 2, telefon = false, tema = "dark" }) {
      const { browserContextId } = await cagir("Target.createBrowserContext");
      const { targetId } = await cagir("Target.createTarget", { url: "about:blank", browserContextId, newWindow: true });
      const { sessionId } = await cagir("Target.attachToTarget", { targetId, flatten: true });
      const s = (m, p) => cagir(m, p, sessionId);
      await s("Page.enable");
      await s("Page.bringToFront");
      await s("Emulation.setDeviceMetricsOverride", { width: en, height: boy, deviceScaleFactor: olcek, mobile: telefon });
      if (telefon) await s("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
      await s("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: tema }, { name: "prefers-reduced-motion", value: "reduce" }] });
      await s("Page.navigate", { url });
      const js = async (kod) => {
        const r = await s("Runtime.evaluate", { expression: `(async()=>{${kod}})()`, awaitPromise: true, returnByValue: true, userGesture: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "js");
        return r.result.value;
      };
      const kadar = async (kosul, sure = 90000) => {
        for (const son = Date.now() + sure; Date.now() < son; await bekle(150)) if (await js(`return !!(${kosul})`).catch(() => false)) return;
        throw new Error(`gelmedi: ${kosul}`);
      };
      return {
        js,
        kadar,
        bekle,
        /** Clicks the visible element that shows this text (or matches the selector). · Bu yazıyı gösteren (ya da seçiciye uyan) görünür öğeye tıklar. */
        async tikla(ne) {
          const bul = `[...document.querySelectorAll(${JSON.stringify(ne.sec ?? "button,a,[role=button],[role=option],[role=tab],[role=menuitem],[role=switch],label")})].find(e=>{const k=e.getBoundingClientRect();return k.width&&k.height&&(${JSON.stringify(ne.yazi ?? "")}===""||(e.innerText+" "+(e.getAttribute("aria-label")??"")).includes(${JSON.stringify(ne.yazi ?? "")}))})`;
          await kadar(bul);
          await js(`(${bul}).click()`);
          await bekle(ne.sonra ?? 700);
        },
        async cek(dosya) {
          const { data } = await s("Page.captureScreenshot", { format: "png" });
          await writeFile(dosya, Buffer.from(data, "base64"));
        },
        // Some builds never answer this one; the browser is closed at the end anyway · Bazı sürümler buna yanıt vermez; tarayıcı sonda zaten kapanır
        kapat: () => Promise.race([cagir("Target.disposeBrowserContext", { browserContextId }).catch(() => {}), bekle(2000)]),
      };
    },
    async kapat() {
      const bitti = new Promise((r) => surec.once("exit", r));
      await cagir("Browser.close").catch(() => {});
      await Promise.race([bitti, bekle(4000)]);
      surec.kill();
      await rm(profil, { recursive: true, force: true });
    },
  };
}

// The pictures of README.md and README.tr.md. · README.md ve README.tr.md'deki görüntüler.
const MASA = { en: 1440, boy: 880 };
const TELEFON = { en: 412, boy: 915, telefon: true };
const DIL = {
  tr: { oda: "Kitap kulübü", masa: "ekran-masaustu-tr", acilis: "ekran-acilis-tr", liste: "ekran-telefon-liste-tr", sohbet: "ekran-telefon-oda-tr", acik: "ekran-telefon-acik-tr" },
  en: { oda: "Book Club", masa: "screen-desktop-en", acilis: "screen-start-en", liste: "screen-phone-list-en", sohbet: "screen-phone-room-en", acik: "screen-phone-light-en" },
};

async function readme(adres, klasor, secim) {
  const t = await tarayici(process.env.TARAYICI ?? "chromium", process.env.GECICI ?? klasor);
  try {
    for (const [dil, a] of Object.entries(DIL)) {
      const cek = async (ad, olcu, tema, saat, hazirla = async () => {}) => {
        if (secim.length && !secim.includes(ad)) return;
        const p = await t.sayfa({ url: `${adres}/?vitrin&dil=${dil}&saat=${saat}`, tema, ...olcu });
        await p.kadar(`document.body.innerText.includes(${JSON.stringify(a.oda)}) && !document.getElementById("on-acilis")`);
        await bekle(1200);
        await hazirla(p);
        await bekle(1200);
        await p.cek(join(klasor, `${ad}.png`));
        await p.kapat();
        console.log(ad);
      };
      const odaAc = (p) => p.tikla({ yazi: a.oda, sonra: 1200 });
      await cek(a.masa, MASA, "dark", 18, async (p) => {
        await odaAc(p);
        await p.js(`dispatchEvent(new KeyboardEvent("keydown",{key:"L",code:"KeyL",ctrlKey:true,shiftKey:true,bubbles:true}))`);
      });
      await cek(a.acilis, MASA, "dark", 18);
      await cek(a.liste, TELEFON, "dark", 18);
      await cek(a.sohbet, TELEFON, "dark", 18, odaAc);
      await cek(a.acik, TELEFON, "light", 12, odaAc);
    }
  } finally {
    await t.kapat();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [adres = "http://localhost:1420", klasor = "docs/readme", ...secim] = process.argv.slice(2);
  await readme(adres, klasor, secim);
}
