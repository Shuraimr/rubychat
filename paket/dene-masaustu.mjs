// Uses the installed Linux app the way a person does, through WebKitGTK's own driver (WebKitWebDriver), against the empty test server: signing in,
// writing, video and sound from others, a video of one's own, a file dragged in with the mouse, the settings file on the disk, opening its folder, and a restart.
// Kurulu Linux uygulamasını bir insan gibi kullanır; WebKitGTK'nın kendi sürücüsüyle (WebKitWebDriver), boş deneme sunucusuna karşı: giriş, yazışma,
// başkasından gelen video ve ses, kendi videosu, fareyle sürüklenen dosya, diskteki ayar dosyası, klasörünün açılması ve yeniden açılış.
//
//   node paket/dene-masaustu.mjs <program> <folder for pictures · görüntü klasörü> <folder with film.mp4, ses.ogg, ses.mp3, not.txt> <server · sunucu>
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const [program, cikti, ornekler, sunucu] = process.argv.slice(2);
const AYAR = join(process.env.XDG_CONFIG_HOME, "rubychat/config.toml");
const KAPI = 4488;
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
let hata = 0;
const bak = (kosul, m, ek = "") => (console.log(`${kosul ? "✓" : "✗"} ${m}${kosul || !ek ? "" : `\n    ${ek}`}`), kosul || hata++, !!kosul);

// ---- The other person: Ayşe · Karşıdaki kişi: Ayşe ----
const ayse = {};
async function http(yol, { veri, yontem = veri ? "POST" : "GET", tur = "application/json", kok = "client/v3" } = {}) {
  const y = await fetch(`${sunucu}/_matrix/${kok}/${yol}`, {
    method: yontem,
    headers: { "content-type": tur, ...(ayse.belirtec && { authorization: `Bearer ${ayse.belirtec}` }) },
    body: veri && (Buffer.isBuffer(veri) ? veri : JSON.stringify(veri)),
  });
  const j = await y.json();
  if (!y.ok) throw new Error(`${yol}: ${JSON.stringify(j)}`);
  return j;
}
let sayac = Date.now();
const gonder = (veri) => http(`rooms/${encodeURIComponent(ayse.oda)}/send/m.room.message/${sayac++}`, { veri, yontem: "PUT" });
async function dosyaGonder(ad, msgtype, info) {
  const veri = readFileSync(join(ornekler, ad));
  const { content_uri } = await http(`upload?filename=${ad}`, { veri, tur: info.mimetype, kok: "media/v3" });
  return (await gonder({ msgtype, body: ad, url: content_uri, info: { size: veri.length, ...info } })).event_id;
}
const sonrakiler = async () => (await http(`rooms/${encodeURIComponent(ayse.oda)}/messages?dir=b&limit=8`)).chunk;

// ---- The app · Uygulama ----
const surucu = spawn("WebKitWebDriver", [`--port=${KAPI}`], { stdio: "inherit", env: { ...process.env, TAURI_WEBVIEW_AUTOMATION: "true" } });
let oturum = "";
async function s(yol, veri, yontem = veri ? "POST" : "GET") {
  const y = await fetch(`http://127.0.0.1:${KAPI}${oturum && `/session/${oturum}`}${yol}`, { method: yontem, headers: { "content-type": "application/json" }, body: veri && JSON.stringify(veri) });
  const { value } = await y.json();
  if (!y.ok) throw new Error(`${yol}: ${value?.error} ${value?.message}`);
  return value;
}
async function ac() {
  oturum = "";
  const { sessionId } = await s("/session", { capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary: program, args: [] } } } });
  oturum = sessionId;
}
async function kapat() {
  await s("", undefined, "DELETE").catch(() => {});
  oturum = "";
  await uyu(2500);
}
async function calistir(kod, ...args) {
  const r = await s("/execute/async", { script: `const son = arguments[arguments.length - 1]; (async (...arg) => { ${kod} })(...arguments).then((d) => son({ d }), (e) => son({ e: String(e?.stack ?? e) }));`, args });
  if (r.e) throw new Error(r.e);
  return r.d;
}
async function bekle(kosul, sn = 20) {
  for (const son = Date.now() + sn * 1000; Date.now() < son; await uyu(200)) if (await calistir(`return !!(${kosul})`).catch(() => false)) return true;
  return false;
}
const ekran = async () => (await calistir("return document.body.innerText")).replace(/\s+/g, " ").slice(0, 400);
const cek = async (ad) => writeFileSync(join(cikti, `masa-${ad}.png`), Buffer.from(await s("/screenshot"), "base64"));
/** The visible element with this text or label · Bu yazıyı ya da etiketi taşıyan görünür öğe */
const YAZILI = (yazi, sec = "button") =>
  `[...document.querySelectorAll(${JSON.stringify(sec)})].find((e) => e.getClientRects().length && ((e.getAttribute("aria-label") ?? "") + "\\n" + e.innerText).split("\\n").some((x) => x.trim().startsWith(${JSON.stringify(yazi)})))`;
async function oge(bul, sn = 15) {
  if (!(await bekle(bul, sn))) throw new Error(`yok: ${bul}\n    ekranda: ${await ekran()}`);
  return Object.values(await calistir(`const e = ${bul}; e.scrollIntoView({ block: "center" }); await new Promise((r) => setTimeout(r, 350)); return e;`))[0];
}
/** A real click, with a real pointer · Gerçek imleçle gerçek tıklama */
async function tikla(bul, sn) {
  // Something still moving may cover it for a moment. · Hâlâ hareket eden bir şey onu bir an örtebilir.
  for (let i = 0; ; i++) {
    try {
      return await s(`/element/${await oge(bul, sn)}/click`, {});
    } catch (e) {
      if (i > 5 || !/intercepted|stale|not interactable/.test(e.message)) throw e;
      await uyu(500);
    }
  }
}
const yazdir = async (bul, text) => s(`/element/${await oge(bul)}/value`, { text });
const TUS = { Ctrl: "\uE009", Alt: "\uE00A", Shift: "\uE008", Escape: "\uE00C", Space: " " };
async function bas(kombo) {
  const t = kombo.split("+").map((x) => TUS[x] ?? x.toLowerCase());
  const actions = [...t.map((value) => ({ type: "keyDown", value })), ...t.reverse().map((value) => ({ type: "keyUp", value }))];
  await s("/actions", { actions: [{ type: "key", id: "klavye", actions }] });
  await uyu(400);
}
/** One part of the test; if it breaks off the others still run. · Denemenin bir bölümü; yarıda kalırsa ötekiler yine çalışır. */
async function bolum(ad, is) {
  console.log(`== ${ad}`);
  try {
    await is();
  } catch (e) {
    bak(false, `${ad}: yarıda kaldı`, e.message);
  }
  await cek(ad.replace(/[^\p{L}\d]+/gu, "-")).catch(() => {});
}
const css = (ad) => `getComputedStyle(document.documentElement).getPropertyValue("${ad}").trim().toUpperCase()`;

/** Lets go of not.txt there, with a real mouse. The app's window stands in the corner of the bare screen, so the page's points are the screen's.
 *  not.txt'yi oraya gerçek fareyle bırakır. Uygulamanın penceresi çıplak ekranın köşesinde durur; sayfanın noktaları ekranınkilerdir. */
const birak = (x, y) => spawnSync("python3", ["paket/dene-surukle.py", join(ornekler, "not.txt"), x, y], { stdio: "inherit", timeout: 40000 });

for (let i = 0; i < 50; i++) if (await fetch(`http://127.0.0.1:${KAPI}/status`).then((y) => y.ok, () => false)) break; else await uyu(100);
await ac();

await bolum("girişten önce bırakılan dosya", async () => {
  await oge(YAZILI("Türkçe", ".diller *, button, [role=radio]"), 40);
  birak(550, 380);
  bak(await calistir(`return !!document.querySelector("#uygulama")?.childElementCount`), "uygulamanın yerine açılmadı", await ekran());
});

await bolum("giriş", async () => {
  ayse.belirtec = (await http("login", { veri: { type: "m.login.password", identifier: { type: "m.id.user", user: "ayse" }, password: "deneme-parolasi" } })).access_token;
  await http("profile/@ayse:deneme.yerel/displayname", { veri: { displayname: "Ayşe" }, yontem: "PUT" });
  ayse.oda = (await http("createRoom", { veri: { name: "Kitap kulübü", preset: "private_chat", invite: ["@rakun:deneme.yerel"] } })).room_id;
  await gonder({ msgtype: "m.text", body: "Perşembe 19.00 herkese uyar mı?" });
  await tikla(YAZILI("Türkçe", ".diller *, button, [role=radio]"), 40);
  await tikla(`document.querySelector(".diller ~ .buton.birincil")`);
  await tikla(`document.querySelector(".taslar ~ .buton.birincil")`);
  if (await bekle(`document.querySelector(".rapor .altlik .birincil")`, 12)) {
    console.log("  kurulum raporu:", await ekran());
    await tikla(`document.querySelector(".rapor .altlik .birincil")`);
  }
  await tikla(`document.querySelector(".karsilama .tonlu-yuzey")`);
  await tikla(`document.querySelector(".sunucu-satir button")`);
  await calistir(`document.querySelector("form.kart input[autocomplete=url]").value = ""`);
  await yazdir(`document.querySelector("form.kart input[autocomplete=url]")`, sunucu);
  await yazdir(`document.querySelector("form.kart input[autocomplete=username]")`, "rakun");
  await yazdir(`document.querySelector("form.kart input[autocomplete=current-password]")`, "deneme-parolasi");
  await uyu(400);
  await tikla(`document.querySelector("form.kart button[type=submit]")`);
  bak(await bekle(`document.body.innerText.includes("Kitap kulübü")`, 60), "giriş yapıldı, davet geldi", await ekran());
  await tikla(`document.querySelector("[role=dialog] footer .buton.metin")`, 20).catch((e) => console.log("  anahtar hatırlatması:", e.message));
  await tikla(`document.querySelector(".kat .eylemler .buton.metin")`, 15).catch((e) => console.log("  rakun:", e.message));
  const k = await calistir(`try { await window.__TAURI_INTERNALS__.invoke("davet_kabul", { odaId: arg[0] }); return "" } catch (e) { return JSON.stringify(e) }`, ayse.oda);
  bak(!k, "davet kabul edildi", k);
  await tikla(`document.querySelector('[data-oda-id="${ayse.oda}"]')`, 20);
  bak(await bekle(`document.querySelector("textarea") && document.body.innerText.includes("Perşembe 19.00")`, 30), "oda açıldı", await ekran());
  await yazdir(`document.querySelector("textarea")`, "Bana uyar, selam Linux'tan");
  await tikla(`document.querySelector("button.gonder:not(:disabled)")`);
  let gitti = false;
  for (let i = 0; i < 40 && !gitti; i++, await uyu(300)) gitti = (await sonrakiler()).some((o) => o.content?.body?.includes("Linux'tan"));
  bak(gitti, "yazılan mesaj karşıya ulaştı", await ekran());
});

const oynat = (kim, etiket) =>
  bolum(etiket, async () => {
    const id = await kim();
    const kok = `document.querySelector('[data-olay-id="${id}"]')`;
    await tikla(`${kok}?.querySelector(".merkez-oynat, button[aria-label='Oynat']")`, 30);
    const el = `${kok}.querySelector("video, audio")`;
    const hal = () => calistir(`const e = ${el}; return e ? { an: e.currentTime, sure: e.duration, hazir: e.readyState, hata: e.error?.message ?? null, en: e.videoWidth ?? 0, dur: e.paused } : "öğe yok"`);
    bak(await bekle(`${el}?.currentTime > 1`, 25), `${etiket}: oynuyor`, JSON.stringify(await hal()));
    await calistir(`${el}.currentTime = 12`);
    bak(await bekle(`${el}.currentTime > 12.5 && ${el}.currentTime < 18`, 15), `${etiket}: sarılıyor`, JSON.stringify(await hal()));
    console.log("  ", JSON.stringify(await hal()));
    await calistir(`${el}.pause()`);
    // WebKit says "stalled" about 3 s later, though it has all it needs. · WebKit, gerekeni almış olsa da yaklaşık 3 sn sonra "stalled" der.
    await uyu(4000);
    bak(!(await calistir(`return !!${kok}.querySelector(".yuklenme")`)), `${etiket}: duraklatınca yükleniyor halkası dönmüyor`);
  });
await oynat(() => dosyaGonder("film.mp4", "m.video", { mimetype: "video/mp4", w: 640, h: 360, duration: 20000 }), "gelen video");
await oynat(() => dosyaGonder("ses.ogg", "m.audio", { mimetype: "audio/ogg", duration: 20000 }), "gelen ses ogg");
await oynat(() => dosyaGonder("ses.mp3", "m.audio", { mimetype: "audio/mpeg", duration: 20000 }), "gelen ses mp3");

await bolum("gönderilecek video", async () => {
  const girdi = `[...document.querySelectorAll("input[type=file]")].find((e) => !e.accept || e.accept.includes("video"))`;
  if (!(await calistir(`return !!(${girdi})`))) await tikla(YAZILI("Ekle"));
  const id = Object.values(await calistir(`return ${girdi}`))[0];
  await s(`/element/${id}/value`, { text: resolve(ornekler, "film.mp4") });
  // The picture on the tile also goes out as the cover others see: it must have something on it. · Karodaki resim karşıdakinin göreceği kapak olarak da gider: üstünde bir şey olmalı.
  const KAPAK = `document.querySelector(".serit .kare img")`;
  const dolu = () => calistir(`const t = document.createElement("canvas"); t.width = 40; t.height = 24; const c = t.getContext("2d"); c.drawImage(${KAPAK}, 0, 0, 40, 24); const d = c.getImageData(0, 0, 40, 24).data; let n = 0; for (let i = 0; i < d.length; i += 4) n += d[i] + d[i + 1] + d[i + 2] > 60; return n / 960`);
  if (bak(await bekle(`${KAPAK}?.naturalWidth`, 30), "önizleme geldi", await ekran())) bak((await dolu()) > 0.8, "önizlemede videonun karesi var", String(await dolu()));
  await uyu(1500);
  bak((await ekran()).includes("0:20"), "süresi yazıyor", await ekran());
  await cek("video-onizleme");
  await bas("Escape");
});

await bolum("sürüklenen dosya", async () => {
  // The video of the step before still waits there. · Önceki adımın videosu hâlâ orada bekliyor.
  const BEKLEYEN = `document.querySelectorAll(".serit [role=listitem]")`;
  for (let i = 0; i < 3 && (await calistir(`return ${BEKLEYEN}.length`)); i++) await tikla(`document.querySelector(".serit .cikar")`), await uyu(500);
  bak(!(await calistir(`return ${BEKLEYEN}.length`)), "yazı kutusu boşaldı");
  await calistir(`window.__gorulen = new Set(); addEventListener("dragover", () => __gorulen.add(document.querySelector(".birak")?.innerText ?? "")); addEventListener("drop", (e) => __gorulen.add("türler: " + [...e.dataTransfer.types]), true)`);
  const [x, y] = await calistir(`const k = document.querySelector("textarea").getBoundingClientRect(); return [Math.round(k.x + k.width / 2), Math.round(innerHeight / 2)]`);
  birak(x, y);
  const gorulen = await calistir("return [...__gorulen]");
  bak(gorulen.some((g) => g.includes("Kitap kulübü")), "sürüklerken nereye gideceği yazıyor", JSON.stringify(gorulen));
  if (!bak(await bekle(`document.querySelector(".serit .kare[aria-label='not.txt']")`, 8), "dosya yazı kutusunda bekliyor", `${JSON.stringify(gorulen)} ${await ekran()}`)) return;
  await cek("birakilan");
  await tikla(`document.querySelector("button.gonder:not(:disabled)")`);
  let o; // Its name is hidden by default ("dosya.txt"). · Adı varsayılan olarak gizlenir ("dosya.txt").
  for (let i = 0; i < 40 && !o; i++, await uyu(300)) o = (await sonrakiler()).find((e) => e.content?.msgtype === "m.file");
  bak(o?.content.info?.size === readFileSync(join(ornekler, "not.txt")).length, "dosya karşıya dolu ulaştı", JSON.stringify(o?.content));
});

// The theme has a dark and a light half and goes with the system. · Temanın koyu ve açık hâli var, sisteme uyar.
const EVERFOREST = (await calistir(`return matchMedia("(prefers-color-scheme: light)").matches`)) ? "#F3EAD3" : "#2D353B";
const yaz = async (m) => (writeFileSync(AYAR, m), uyu(1800));
await bolum("ayar dosyası", async () => {
  await tikla(YAZILI("Görünüm", "nav button"));
  await tikla(YAZILI("Gelişmiş"));
  await tikla(YAZILI("Oluştur"));
  // While there is no file the app looks for one every four seconds only (ayar_dosyasi.rs `izle`). · Dosya yokken uygulama yalnızca dört saniyede bir bakar (ayar_dosyasi.rs `izle`).
  await uyu(5000);
  bak(existsSync(AYAR) && existsSync(join(AYAR, "../themes/everforest.toml")), "config.toml ve themes/everforest.toml oluştu");
  bak(existsSync(process.env.DENEME_DOSYA_YONETICISI) && readFileSync(process.env.DENEME_DOSYA_YONETICISI, "utf8").includes("config.toml"), "dosya yöneticisi klasörü gösteriyor");
  const ilk = readFileSync(AYAR, "utf8");
  const zemin = await calistir(`return ${css("--zemin")}`);
  const boy = await calistir(`return getComputedStyle(document.documentElement).fontSize`);

  const ac = (m, ad, deger) => m.replace(new RegExp(`^# ${ad} = \\S+`, "m"), `${ad} = ${deger}`);
  await yaz(ac(ilk, "text_size", '"large"'));
  bak((await calistir(`return getComputedStyle(document.documentElement).fontSize`)) !== boy, "satır açılınca yazı hemen büyüdü");
  await yaz(ilk);
  bak((await calistir(`return getComputedStyle(document.documentElement).fontSize`)) === boy, "satır kapanınca eski boy geri geldi");

  await yaz(ac(ilk, "theme", '"everforest"'));
  bak((await calistir(`return ${css("--zemin")}`)) === EVERFOREST, "everforest teması uygulandı", await calistir(`return ${css("--zemin")}`));
  await cek("everforest");

  // Two wrong lines among good ones · Doğru satırların arasında iki yanlış satır
  await yaz(`[appearance]\ntheme = "everforest"\ntext_size = "huge"\ncorners = "sharp"\n\n[privacy]\nstrip_metadata = false\n\n[keys]\nsearch = "Alt+K"\n`);
  const m = await ekran();
  const tum = await calistir("return document.body.innerText");
  bak(tum.includes("3. satır") && tum.includes("7. satır"), "yanlış satırlar numarasıyla söyleniyor", m);
  bak(tum.includes("bir koruma"), "koruma dosyadan gevşetilemiyor", m);
  bak((await calistir(`return ${css("--zemin")}`)) === EVERFOREST, "öteki satırlar geçerli");
  await cek("hatali-satir");

  await tikla(YAZILI("Yazı boyutu", "nope, button")).catch(() => {});
  await tikla(`[...document.querySelectorAll("[role=radio], button")].find((e) => e.getClientRects().length && /^(Yuvarlak)/.test(e.innerText.trim()))`);
  bak(await bekle(`document.body.innerText.includes("config.toml'dan geliyor")`, 5), "dosyadan gelen ayar uygulamadan değişmiyor", await ekran());

  const palet = `document.querySelector(".palet input")`;
  await calistir("document.activeElement?.blur()");
  await bas("Ctrl+Space");
  bak(!(await bekle(palet, 1.5)), "eski kısayol bırakıldı");
  await bas("Alt+K");
  bak(await bekle(palet, 4), "yeni kısayol çalışıyor", await ekran());
  await cek("alt-k");
  await bas("Escape");
});

await bolum("yeniden açılış", async () => {
  await kapat();
  await ac();
  const renkler = [];
  // Before the app draws itself there is only the opening picture, in the system's colours (index.html). · Uygulama kendini çizmeden önce yalnızca sistemin renklerindeki açılış resmi vardır (index.html).
  for (let i = 0; i < 40; i++, await uyu(50)) renkler.push(await calistir(`return document.querySelector("#uygulama")?.childElementCount ? ${css("--zemin")} : ""`).catch(() => ""));
  const gorulen = [...new Set(renkler.filter(Boolean))];
  bak(gorulen.length === 1 && gorulen[0] === EVERFOREST, "ilk görüntüden beri everforest", gorulen.join(" → "));
  bak(await bekle(`document.body.innerText.includes("Kitap kulübü")`, 40), "oturum yerinde", await ekran());
});

await kapat();
surucu.kill();
console.log(hata ? `== ${hata} HATA` : "== tamam");
process.exit(hata ? 1 : 0);
