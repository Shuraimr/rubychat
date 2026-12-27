// Uses rubychat's page on the Windows test machine through WebView2's debugging port, and plays the other person over plain HTTP.
// Windows deneme makinesinde rubychat'in sayfasını WebView2'nin hata ayıklama kapısından kullanır; karşıdaki kişiyi düz HTTP ile canlandırır.
//
//   node paket/dene-sayfa.mjs <folder for pictures · görüntü klasörü> <acilis | giris | klasor | yaz | yeniden> [server · sunucu]
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const [cikti, asama, sunucu] = process.argv.slice(2);
const uyu = (ms) => new Promise((r) => setTimeout(r, ms));
let hata = 0;
const bak = (kosul, m, ek = "") => (console.log(`${kosul ? "✓" : "✗"} ${m}${kosul ? "" : ` ${ek}`}`), kosul || hata++, !!kosul);

// ---- The other person: Ayşe · Karşıdaki kişi: Ayşe ----
const DEFTER = `${cikti}/ayse.json`;
const defter = existsSync(DEFTER) ? JSON.parse(readFileSync(DEFTER, "utf8")) : {};
async function http(yol, veri, yontem = veri ? "POST" : "GET") {
  const y = await fetch(`${sunucu}/_matrix/client/v3/${yol}`, { method: yontem, headers: { authorization: `Bearer ${defter.belirtec}` }, body: veri && JSON.stringify(veri) });
  const j = await y.json();
  if (!y.ok) throw new Error(`${yol}: ${JSON.stringify(j)}`);
  return j;
}
const ayseYaz = (metin) => http(`rooms/${encodeURIComponent(defter.oda)}/send/m.room.message/${Date.now()}`, { msgtype: "m.text", body: metin }, "PUT");
if (asama === "yaz") {
  await ayseYaz("Akşam kitap kulübüne geliyor musun?");
  process.exit(0);
}

// ---- The page · Sayfa ----
const sayfa = (await (await fetch("http://127.0.0.1:9222/json/list")).json()).find((s) => s.type === "page");
const ws = new WebSocket(sayfa.webSocketDebuggerUrl);
await new Promise((r, x) => ((ws.onopen = r), (ws.onerror = x)));
let no = 0;
const bekleyen = new Map();
const gunluk = [];
ws.onmessage = ({ data }) => {
  const m = JSON.parse(data);
  if (m.id) bekleyen.get(m.id)?.(m), bekleyen.delete(m.id);
  // The app catches a drawing error and shows its own page for it: the reason is only in the console. · Uygulama çizim hatasını yakalayıp kendi sayfasını gösterir: neden yalnızca konsoldadır.
  else if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") gunluk.push(m.params.args.map((a) => a.description ?? a.value ?? "").join(" "));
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
async function bekle(kod, sn = 30) {
  for (const son = Date.now() + sn * 1000; Date.now() < son; await uyu(250)) if (await calistir(`return !!(${kod})`)) return true;
  return false;
}
const ekran = async () => (await calistir("return document.body.innerText")).replace(/\s+/g, " ").slice(0, 300);
const tikla = (secici) => calistir(`document.querySelector(${JSON.stringify(secici)}).click()`);
/** Real key events, as from a keyboard · Klavyeden gelmiş gibi gerçek tuşlar */
async function yazdir(secici, metin) {
  await calistir(`const e = document.querySelector(${JSON.stringify(secici)}); e.focus(); e.select?.()`);
  await yolla("Input.insertText", { text: metin });
}
/** A stage that breaks off still says what the page complained about. · Yarıda kesilen aşama da sayfanın neden yakındığını söyler. */
process.on("uncaughtException", async (e) => {
  console.log(`  ${e.stack}\n  sayfanın hataları:\n    ${gunluk.join("\n    ") || "yok"}`);
  await cek("sayfa-kesildi").catch(() => {});
  process.exit(1);
});
await yolla("Runtime.enable");
await yolla("Log.enable");

if (asama === "acilis") {
  console.log("  adres:", await calistir("return location.href"), "·", await calistir("return navigator.userAgent"));
  console.log("  ekranda:", await ekran());
  bak((await ekran()).length > 30, "sayfa dolu");
  bak(await calistir("return document.documentElement.scrollWidth <= innerWidth"), "yatay taşma yok");
  const surum = await komut("uygulama_surumu");
  bak(!!surum.tamam, `arka uç yanıt veriyor (${surum.tamam})`, surum.hata);
  const rapor = await komut("kurulum_raporu");
  for (const s of rapor.tamam ?? []) console.log(`  ${s.durum === "tamam" ? "·" : "!"} ${s.kimlik}: ${s.durum} ${s.deger ?? ""}`);
  const satir = (k) => (rapor.tamam ?? []).find((s) => s.kimlik === k)?.durum;
  bak(satir("anahtar_deposu") === "tamam", "parolalar Windows'un kasasına yazılıp okunuyor", rapor.hata ?? satir("anahtar_deposu"));
  bak(satir("calisma_ortami") === "tamam", "WebView2 sürümü okunuyor");
  const g = await komut("guncelleme_denetle", { beta: false });
  bak(g.tamam?.paket === "kurucu", "güncelleyici Windows kurucusunu arıyor", JSON.stringify(g));
  // The first run asks for the language, then the look; both already stand as the device has them. · İlk açılış önce dili, sonra görünümü sorar; ikisi de cihazdaki gibi seçili gelir.
  await cek("sayfa-0-dil");
  await tikla(".diller ~ .buton.birincil");
  bak(await bekle(`document.querySelector(".taslar ~ .buton.birincil")`, 5), "dilden sonra görünüm soruluyor", await ekran());
  await uyu(600);
  await cek("sayfa-0-gorunum");
  await tikla(".taslar ~ .buton.birincil");
  // The setup report comes by itself only when something needs putting right; a person reads it and presses "Done". · Kurulum raporu yalnızca düzeltilecek bir şey varsa kendiliğinden gelir; insan okuyup "Tamam"a basar.
  const bitti = ".rapor .altlik .birincil";
  const sorunlu = (rapor.tamam ?? []).some((s) => s.durum !== "tamam");
  const geldi = await bekle(`document.querySelector("${bitti}")`, sorunlu ? 15 : 4);
  bak(geldi === sorunlu, sorunlu ? "kurulum raporu sorunu gösteriyor" : "her şey yolundayken kurulum raporu araya girmiyor", await ekran());
  if (geldi) {
    await uyu(1500);
    await cek("sayfa-0-rapor");
    await tikla(bitti);
    bak(await bekle(`!document.querySelector("${bitti}")`, 5), "rapor kapanıyor");
  }
  // One question first: open an account, or "I already have one" · Önce tek soru: hesap aç ya da "Zaten hesabım var"
  const varim = ".karsilama .tonlu-yuzey";
  bak(await bekle(`document.querySelector("${varim}")`, 10), "karşılama geliyor", await ekran());
  await uyu(800);
  await cek("sayfa-0-karsilama");
  await tikla(varim);
  bak(await bekle(`document.querySelector("form.kart input[autocomplete=username]")`, 10), "giriş ekranı geliyor", await ekran());
  await uyu(800);
}

if (asama === "giris") {
  const y = await fetch(`${sunucu}/_matrix/client/v3/login`, { method: "POST", body: JSON.stringify({ type: "m.login.password", identifier: { type: "m.id.user", user: "ayse" }, password: "deneme-parolasi" }) });
  defter.belirtec = (await y.json()).access_token;
  await http("profile/@ayse:deneme.yerel/displayname", { displayname: "Ayşe" }, "PUT");
  defter.oda = (await http("createRoom", { name: "Kitap kulübü", preset: "private_chat", invite: ["@rakun:deneme.yerel"] })).room_id;
  writeFileSync(DEFTER, JSON.stringify(defter));
  for (const m of ["Bu ay hangi kitabı okuyoruz?", "Ben Tutunamayanlar diyorum 📚", "Perşembe 19.00 herkese uyar mı?"]) await ayseYaz(m);

  await tikla(".sunucu-satir button");
  await uyu(300);
  await yazdir("form.kart input[autocomplete=url]", sunucu);
  await yazdir("form.kart input[autocomplete=username]", "rakun");
  await yazdir("form.kart input[autocomplete=current-password]", "deneme-parolasi");
  await uyu(400);
  await cek("sayfa-1-giris");
  await tikla("form.kart button[type=submit]");
  bak(await bekle(`!document.querySelector("form.kart") && document.querySelector("[data-oda-id], nav")`, 60), "giriş yapıldı", await ekran());
  bak(await bekle(`document.body.innerText.includes("Kitap kulübü")`, 40), "davet geldi", await ekran());
  // A new account is asked for a recovery key; here the person puts it off. · Yeni hesaptan kurtarma anahtarı istenir; buradaki kişi erteler.
  const gec = "[role=dialog] footer .buton.metin";
  bak(await bekle(`document.querySelector("${gec}")`, 20), "kurtarma anahtarı hatırlatılıyor", await ekran());
  await uyu(1500);
  await cek("sayfa-2-anahtar");
  await calistir(`document.querySelector("${gec}")?.click()`);
  bak(await bekle(`!document.querySelector("${gec}")`, 5), "hatırlatma ertelenebiliyor");
  // With nothing else asking, the raccoon offers to show the menus; this person says no. · Başka soran kalmayınca rakun menüleri göstermeyi önerir; buradaki kişi istemez.
  const istemem = ".kat .eylemler .buton.metin";
  bak(await bekle(`document.querySelector("${istemem}")`, 15), "rakun menüleri göstermeyi öneriyor", await ekran());
  await uyu(1000);
  await cek("sayfa-2-rakun");
  await calistir(`document.querySelector("${istemem}")?.click()`);
  bak(await bekle(`!document.querySelector("${istemem}")`, 5), "öneri geri çevrilebiliyor");
  await uyu(1000);
  await cek("sayfa-2-davet");
  const k = await komut("davet_kabul", { odaId: defter.oda });
  bak(!k.hata, "davet kabul edildi", k.hata);
  const satir = `[data-oda-id="${defter.oda}"]`;
  await bekle(`document.querySelector(${JSON.stringify(satir)})`, 20);
  await uyu(1500);
  await tikla(satir);
  // The list shows the last message too, so the message box is what tells the room is open. · Son mesajı liste de gösterir; odanın açıldığını yazı kutusu söyler.
  bak(await bekle(`document.querySelector("textarea") && document.body.innerText.includes("Perşembe 19.00")`, 30), "oda açıldı, eski mesajlar geldi", `${await ekran()} ${gunluk.join(" | ")}`);
  await yazdir("textarea", "Perşembe bana uyar, selam Windows'tan 👋");
  await bekle(`document.querySelector("button.gonder:not(:disabled)")`, 5);
  await tikla("button.gonder");
  let gitti = false;
  for (let i = 0; i < 60 && !gitti; i++, await uyu(300)) {
    const { chunk } = await http(`rooms/${encodeURIComponent(defter.oda)}/messages?dir=b&limit=5`);
    gitti = chunk.some((o) => o.sender === "@rakun:deneme.yerel" && o.content?.body?.includes("Windows'tan"));
  }
  bak(gitti, "yazılan mesaj karşıya ulaştı", await ekran());
  await ayseYaz("Harika, o zaman görüşürüz! 🎉");
  bak(await bekle(`document.body.innerText.includes("Harika, o zaman")`, 20), "yanıt kendiliğinden geldi", await ekran());
  await uyu(1200);
  await cek("sayfa-3-sohbet");
}

if (asama === "klasor") {
  // Used to arrive as an empty file: the ZIP is fetched from the server and must hold both files. · Eskiden boş dosya olarak giderdi: ZIP sunucudan indirilir, iki dosya da içinde olmalı.
  // The file waits in the message box (EkTepsisi.svelte) and goes with the same button as the text. · Dosya yazı kutusunda bekler (EkTepsisi.svelte) ve yazıyla aynı düğmeden gider.
  const gonder = ".gonder";
  const tepsi = "[role=listitem]";
  const dene = async (nasil, ver) => {
    const once = Date.now();
    await ver();
    if (!bak(await bekle(`document.querySelector('.kutu ${tepsi}') && document.querySelector('${gonder}:not(:disabled)')`, 20), `${nasil}: dosya yazı kutusunda bekliyor`, await ekran())) return;
    await uyu(800);
    await cek(`sayfa-klasor-${nasil}`);
    await tikla(gonder);
    let o;
    for (let i = 0; i < 60 && !o; i++, await uyu(500)) {
      const { chunk } = await http(`rooms/${encodeURIComponent(defter.oda)}/messages?dir=b&limit=5`);
      o = chunk.find((x) => x.sender === "@rakun:deneme.yerel" && x.content?.msgtype === "m.file" && x.origin_server_ts >= once - 2000);
    }
    if (!bak(!!o, `${nasil}: dosya karşıya ulaştı`, await ekran())) return;
    const y = await fetch(`${sunucu}/_matrix/client/v1/media/download/${o.content.url.slice(6)}`, { headers: { authorization: `Bearer ${defter.belirtec}` } });
    const zip = Buffer.from(await y.arrayBuffer());
    const icinde = ["proje/oku.txt", "proje/src/ana.js"].every((a) => zip.includes(a));
    bak(y.ok && zip.subarray(0, 2).toString() === "PK" && icinde, `${nasil}: ${o.content.body} dolu geldi (${zip.length} bayt)`, `${y.status}`);
    await bekle(`!document.querySelector('.kutu ${tepsi}')`, 10);
  };
  await dene("yapistir", async () => {
    await calistir(`document.querySelector("textarea").focus()`);
    const tus = { modifiers: 2, key: "v", code: "KeyV", windowsVirtualKeyCode: 86 };
    await yolla("Input.dispatchKeyEvent", { type: "rawKeyDown", ...tus, commands: ["paste"] });
    await yolla("Input.dispatchKeyEvent", { type: "keyUp", ...tus });
  });
  await dene("birak", async () => {
    const data = { items: [], files: [process.env.DENEME_KLASORU], dragOperationsMask: 1 };
    const [x, y] = await calistir("return [innerWidth * 0.6, innerHeight * 0.5]");
    for (const type of ["dragEnter", "dragOver", "drop"]) await yolla("Input.dispatchDragEvent", { type, x, y, data }), await uyu(300);
  });
}

if (asama === "yeniden") {
  bak(await bekle(`document.body.innerText.includes("Kitap kulübü")`, 40), "yeniden açılınca oturum yerinde", await ekran());
  await uyu(1500);
  await cek("sayfa-4-yeniden");
}

bak(gunluk.length === 0, "sayfada hata yok", `\n    ${gunluk.join("\n    ")}`);
ws.close();
process.exit(hata ? 1 : 0);
