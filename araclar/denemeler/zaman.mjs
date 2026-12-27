// The message list against a made-up backend: gaps in the sync, renumbered rows, jumps to old places and late answers.
// Mesaj listesi, uydurma bir arka uca karşı: eşitlemede boşluklar, yeniden numaralanan satırlar, eski yere atlamalar ve geç gelen yanıtlar.
import assert from "node:assert/strict";

const GUN = 86_400_000;
const T0 = new Date(2026, 0, 10, 12).getTime();
const bos = {
  gonderen: "@a:x", gonderenAd: "A", kendi: false, tur: "metin", metin: "m", durum: "gonderildi", gonderenAvatarMxc: null, arama: null, medya: null, html: null,
  duzenlendi: false, tepkiler: [], yanit: null, okuyanlar: [], anket: null, silinebilir: false, sabit: false, duzenlenebilir: false,
};
/** Message `n`, one a minute; `satir` = the backend's row number · `n`. mesaj, dakikada bir; `satir` = arka ucun satır numarası */
const m = (n, satir = n, ek = {}) => ({ ...bos, id: String(satir), olayId: `$${n}`, zaman: T0 + n * 60_000, metin: `m${n}`, ...ek });
const tarih = (zaman = T0, satir = "t") => ({ ...bos, id: `${satir}`, olayId: null, gonderen: "", tur: "tarih_ayirici", metin: null, zaman });
const cizgi = { ...bos, id: "c", olayId: null, gonderen: "", tur: "okunmamis_ayirici", metin: null, zaman: 0 };
const yanki = (satir, ek = {}) => ({ ...bos, id: String(satir), olayId: null, kendi: true, gonderen: "@ben:x", durum: "gonderiliyor", metin: "benden", zaman: T0 + GUN / 4, ...ek });
/** `a`..`b`, rows numbered from `ilk` · `a`..`b`, satırlar `ilk`ten numaralı */
const dizi = (a, b, ilk = a) => Array.from({ length: b - a + 1 }, (_, i) => m(a + i, ilk + i));
const olaylar = (l) => l.filter((o) => o.olayId).map((o) => Number(o.olayId.slice(1)));
const turler = (l) => l.map((o) => (o.tur === "metin" ? (o.olayId ?? "yankı") : o.tur));

export default async function (t, yukle) {
  // The store's listeners and commands, in our hands · Deponun dinleyicileri ve komutları elimizde
  const dinleyiciler = {};
  const cagrilar = [];
  const yanitlar = {};
  const geriler = [];
  globalThis.document ??= { hidden: false, documentElement: {}, addEventListener() {}, removeEventListener() {} };
  globalThis.window ??= globalThis;
  globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.MutationObserver ??= class { observe() {} };
  globalThis.matchMedia ??= () => ({ addEventListener() {}, matches: false });
  const onceki = globalThis.__TAURI_INTERNALS__;
  globalThis.__TAURI_INTERNALS__ = {
    transformCallback: (f) => geriler.push(f) - 1,
    async invoke(ad, arg) {
      if (ad === "plugin:event|listen") {
        (dinleyiciler[arg.event] ??= []).push(geriler[arg.handler]);
        return 0;
      }
      cagrilar.push([ad, arg]);
      return typeof yanitlar[ad] === "function" ? yanitlar[ad](arg) : (yanitlar[ad] ?? null);
    },
  };
  globalThis.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener() {} };

  const { birlestir, dondur, adlandir, dilim } = await yukle("/src/lib/durum/zamanListe.ts");
  const { Gunler } = await yukle("/src/lib/durum/gunler.ts");
  const { zaman } = await yukle("/src/lib/durum/zaman.svelte.ts");

  const yay = (olay, payload) => dinleyiciler[olay]?.forEach((f) => f({ event: olay, payload }));
  const ortak = (ek) => ({ odaId: "!a:x", odak: null, basaUlasildi: false, sabitler: [], sabitleyebilir: false, yazabilir: true, yeniOda: null, ...ek });
  const tam = (ogeler, ek = {}) => yay("zaman-guncellendi", ortak({ ogeler, ...ek }));
  const fark = (sira, degisen, ek = {}) => yay("zaman-fark", ortak({ sira: sira.map(String), degisen, ...ek }));
  yanitlar.odayi_ac = ({ odaId }) => ({ id: odaId, ad: "A", avatarHarf: "A", sifreli: false, uyeSayisi: 3, avatarMxc: null, karsiKullanici: null });
  const ac = async (oda = "!a:x") => {
    await zaman.kapat();
    zaman.bellekSil();
    await zaman.ac(oda);
  };

  await t.test("aynı mesaj iki kez çizilmez: sıra değişse de, ad çakışsa da", () => {
    const [bir, iki, uc] = dizi(1, 3);
    const idler = (b) => b.ogeler.map((o) => o.id);
    // The order the backend gives now is not the one we remember · Arka ucun şimdiki sırası hatırladığımızla aynı değil
    assert.deepEqual(idler(birlestir([bir, iki], [iki, bir, uc], false)), ["2", "1", "3"]);
    assert.deepEqual(idler(birlestir([tarih(), bir, iki], [iki, bir, uc], false)), ["2", "1", "3"], "ardında mesaj kalmayan tarih de gider");
    // Two rows with one name in one answer: the newer place counts · Tek yanıtta aynı adlı iki satır: yeni yer geçerli
    assert.deepEqual(idler(birlestir([], [bir, iki, bir], false)), ["2", "1"]);
    const gunler = new Gunler().kur(birlestir([bir, iki], [iki, bir, uc], false).ogeler, null, true);
    const satirlar = gunler.flatMap((g) => g.satirlar.map((x) => x.id));
    assert.equal(new Set(satirlar).size, satirlar.length);
    const temiz = dizi(1, 3);
    assert.equal(birlestir([], temiz, false).ogeler, temiz, "yinelenen yoksa aynı liste döner");
  });

  await t.test("birleştirme: ortak mesajdan sonrası arka ucundur, değmiyorlarsa araya boşluk girer", () => {
    const eskiler = dondur([tarih(), ...dizi(1, 10)].map((o) => adlandir(o, new Map())));
    const canli = (l) => l.map((o) => adlandir(o, new Map()));
    const b1 = birlestir(eskiler, canli([tarih(), ...dizi(8, 12, 90)]), false);
    assert.deepEqual(olaylar(b1.ogeler), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    assert.equal(b1.ogeler.filter((o) => o.tur === "tarih_ayirici").length, 1, "gün ortasında ikinci tarih yok");
    assert.equal(b1.ogeler[b1.canliBas].olayId, "$8");
    const b2 = birlestir(eskiler, canli([tarih(), ...dizi(30, 31, 90)]), false);
    assert.deepEqual(turler(b2.ogeler).slice(-3), ["bosluk", "$30", "$31"]);
    assert.deepEqual(olaylar(birlestir(eskiler, canli(dizi(30, 31)), true).ogeler), [30, 31], "başa ulaşan arka uç tek başına durur");
    assert.deepEqual(olaylar(birlestir(dondur(canli(dizi(20, 25))), canli(dizi(1, 5)), false).ogeler), [1, 2, 3, 4, 5], "başka bir yer: karışmaz");
    // A message we never had sits where both lists meet · İki listenin buluştuğu yerde bizde hiç olmayan bir mesaj
    const b3 = birlestir(dondur(canli([m(1), m(2), m(4), m(5)])), canli([m(3), m(4), m(5), m(6)]), false);
    assert.deepEqual(olaylar(b3.ogeler), [1, 2, 3, 4, 5, 6]);
  });

  await t.test("dilim günüyle başlar; günler ve gruplar değişmeyince aynı nesnelerdir", () => {
    const l = [tarih(), ...dizi(1, 5), tarih(T0 + GUN, "t2"), m(2000), m(2001)].map((o) => adlandir(o, new Map()));
    assert.deepEqual(turler(dilim(l, 3)).slice(0, 2), ["tarih_ayirici", "$3"]);
    assert.equal(dilim(l, 0), l);
    const g = new Gunler();
    const bir = g.kur(l, "$4", false);
    assert.equal(bir.length, 2);
    assert.deepEqual(bir[0].satirlar.map((s) => s.tur), ["oge", "oge", "oge", "yeni", "oge", "oge"]);
    assert.deepEqual(bir[0].satirlar.filter((s) => s.tur === "oge").map((s) => [s.ilk, s.son]), [[true, false], [false, false], [false, true], [true, false], [false, true]]);
    const iki = g.kur([...l, adlandir(m(2002), new Map())], "$4", false);
    assert.equal(iki[0], bir[0], "dokunulmayan gün aynı nesne");
    assert.notEqual(iki[1], bir[1]);
    assert.equal(iki[1].satirlar[0], bir[1].satirlar[0]);
    // The same day twice must not share a key · Aynı gün iki kez: anahtar paylaşmamalı
    const ayniGun = g.kur([tarih(), m(1), tarih(T0 + GUN), m(2000), tarih(), m(3)].map((o) => adlandir(o, new Map())), null, false);
    assert.equal(new Set(ayniGun.map((x) => x.id)).size, 3);
  });

  await t.test("fark, listenin üstüne kurulur; değişmeyen mesajın nesnesi korunur", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 5)]);
    const uc = zaman.ogeler.find((o) => o.olayId === "$3");
    fark(["t", 1, 2, 3, 4, 5, 6], [m(4, 4, { metin: "düzeltildi" }), m(6)]);
    assert.deepEqual(olaylar(zaman.ogeler), [1, 2, 3, 4, 5, 6]);
    assert.equal(zaman.ogeler.find((o) => o.olayId === "$3"), uc);
    assert.equal(zaman.ogeler.find((o) => o.olayId === "$4").metin, "düzeltildi");
    const once = zaman.ogeler;
    tam([tarih(), ...dizi(1, 3), m(4, 4, { metin: "düzeltildi" }), m(5), m(6)]);
    assert.equal(zaman.ogeler, once, "aynı liste yeniden gelince hiçbir şey değişmez");
  });

  await t.test("satırlar yeniden numaralanınca mesajlar adını ve nesnesini korur", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 5)]);
    const once = zaman.ogeler;
    tam([tarih(T0, "900"), ...dizi(1, 5, 901)]);
    assert.equal(zaman.ogeler, once);
    fark([900, 901, 902, 903, 904, 905, 906], [m(6, 906)]);
    assert.deepEqual(olaylar(zaman.ogeler), [1, 2, 3, 4, 5, 6]);
  });

  await t.test("yolladığım mesaj onaylanınca aynı balon kalır", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 3)]);
    fark(["t", 1, 2, 3, 50], [yanki(50)]);
    const ad = zaman.ogeler.at(-1).id;
    assert.equal(ad, "50", "yeniden dene ve vazgeç arka ucun adına bakar");
    fark(["t", 1, 2, 3, 50], [yanki(50, { olayId: "$4", durum: "gonderildi" })]);
    assert.equal(zaman.ogeler.at(-1).id, ad);
    assert.equal(zaman.ogeler.at(-1).durum, "gonderildi");
  });

  await t.test("eşitlemede boşluk: eski mesajlar yerinde kalır, boşluk dolunca kapanır", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 40)]);
    const ilk = zaman.ogeler[1];
    // Woke up: 60 new ones, the backend has the last 10 · Uyandı: 60 yeni mesaj, arka uçta son 10'u var
    tam([tarih(T0, "500"), ...dizi(91, 100, 501)]);
    assert.equal(zaman.ogeler[1], ilk);
    assert.deepEqual(turler(zaman.ogeler).slice(40, 43), ["$40", "bosluk", "$91"]);
    assert.equal(zaman.ogeler[zaman.canliBas].olayId, "$91");
    const once = zaman.ogeler;
    fark(["500", ...dizi(91, 100, 501).map((o) => o.id)], []);
    assert.equal(zaman.ogeler, once, "boşluk dururken de liste gereksiz değişmez");
    tam([tarih(T0, "500"), ...dizi(61, 90, 601), ...dizi(91, 100, 501)]);
    assert.ok(turler(zaman.ogeler).includes("bosluk"));
    tam([tarih(T0, "500"), ...dizi(31, 60, 701), ...dizi(61, 90, 601), ...dizi(91, 100, 501)]);
    assert.deepEqual(olaylar(zaman.ogeler), Array.from({ length: 100 }, (_, i) => i + 1));
    assert.ok(!turler(zaman.ogeler).includes("bosluk"));
    // A second gap later does not bring the first one back · Sonraki ikinci boşluk ilkini geri getirmez
    tam([tarih(T0, "800"), ...dizi(150, 151, 801)]);
    assert.equal(turler(zaman.ogeler).filter((x) => x === "bosluk").length, 1);
  });

  await t.test("tek mesajın gitmesi boşluk sayılmaz; liste bir an boşalınca ekran boşalmaz", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 10)]);
    fark(["t", ...dizi(2, 10).map((o) => o.id)], []);
    assert.deepEqual(olaylar(zaman.ogeler), [2, 3, 4, 5, 6, 7, 8, 9, 10]);
    tam([]);
    assert.equal(olaylar(zaman.ogeler).length, 9);
    tam([tarih(), ...dizi(5, 11, 70)]);
    assert.deepEqual(olaylar(zaman.ogeler), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  await t.test("odaya dönünce ilk karede hatırlanan mesajlar durur, gelen liste onlara eklenir", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 30), yanki(77)], { basaUlasildi: true });
    await zaman.ac("!b:x");
    assert.equal(zaman.ogeler.length, 0);
    const bekle = zaman.ac("!a:x");
    assert.equal(olaylar(zaman.ogeler).length, 30, "beklemeden");
    assert.equal(zaman.onbellekten, true);
    assert.equal(zaman.basaUlasildi, true);
    assert.ok(!turler(zaman.ogeler).includes("yankı"));
    await bekle;
    tam([tarih(T0, "9"), m(31, 10)]);
    assert.equal(zaman.onbellekten, false);
    assert.deepEqual(turler(zaman.ogeler).slice(-3), ["$30", "bosluk", "$31"]);
    assert.equal(zaman.basaUlasildi, true, "hatırlanan kısım başa ulaşıyordu");
    assert.equal(zaman.arkaBasa, false, "arka uç ulaşmadı: istemeye devam");
  });

  await t.test("giden oda ekranı yalnızca kendi odasını kapatır", async () => {
    await ac();
    const komutlar = () => cagrilar.splice(0).filter(([ad]) => ad === "odayi_ac" || ad === "odayi_kapat").map(([ad, a]) => [ad.slice(6), a.odaId, a.acilis]);
    komutlar();
    // Room to room: the new screen opens first, the old one leaves after it · Odadan odaya: önce yeni ekran açar, eskisi ondan sonra gider
    const bir = zaman.biletAl();
    await zaman.ac("!a:x", bir);
    const iki = zaman.biletAl();
    const bekle = zaman.ac("!b:x", iki);
    await zaman.kapat(bir);
    await bekle;
    yay("zaman-guncellendi", ortak({ odaId: "!b:x", ogeler: [tarih(), ...dizi(1, 3)] }));
    assert.deepEqual(olaylar(zaman.ogeler), [1, 2, 3], "yeni oda açık kaldı");
    const [k, a] = komutlar();
    assert.deepEqual([k[0], k[1], a[0], a[1]], ["kapat", "!a:x", "ac", "!b:x"]);
    assert.ok(a[2] > k[2], "arka uç hangisinin yeni olduğunu bilir");
    // The window changes shape: another screen takes the same room over · Pencerenin şekli değişir: aynı odayı başka bir ekran devralır
    const uc = zaman.biletAl();
    await zaman.ac("!b:x", uc);
    await zaman.kapat(iki);
    yay("zaman-guncellendi", ortak({ odaId: "!b:x", ogeler: [tarih(), ...dizi(1, 4)] }));
    assert.deepEqual(olaylar(zaman.ogeler), [1, 2, 3, 4]);
    assert.deepEqual(komutlar(), [], "oda ne kapandı ne yeniden açıldı");
    // Opened again from scratch, then left · Baştan açılır, sonra bırakılır
    await zaman.yeniden("!b:x", iki);
    assert.deepEqual(komutlar(), [], "eski ekranın sözü geçmez");
    assert.equal(zaman.yanitVerdi, true);
    await zaman.yeniden("!b:x", uc);
    assert.equal(zaman.yanitVerdi, false);
    const [k2, a2] = komutlar();
    assert.ok(k2[0] === "kapat" && a2[0] === "ac" && a2[2] > k2[2]);
    await zaman.kapat(uc);
    assert.deepEqual(komutlar(), [["kapat", "!b:x", a2[2]]]);
    assert.equal(zaman.ogeler.length, 0);
  });

  await t.test("arka planda hazırlanan kısa liste, hatırlananların yerine geçmez", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 30)]);
    await zaman.kapat();
    zaman.hazirla({ bilgi: null, zaman: ortak({ ogeler: [tarih(), ...dizi(29, 33, 200)] }) });
    void zaman.ac("!a:x");
    assert.deepEqual(olaylar(zaman.ogeler), Array.from({ length: 33 }, (_, i) => i + 1));
  });

  await t.test("eski yere atlama: o yer gösterilir, dönünce canlı liste hemen gelir, geç haber yok sayılır", async () => {
    await ac();
    tam([tarih(), ...dizi(500, 520)]);
    yanitlar.olaya_git = () => {
      tam([tarih(T0, "o0"), ...dizi(95, 105).map((o) => ({ ...o, id: `o${o.id}` }))], { odak: "$100" });
      return true;
    };
    assert.equal(await zaman.yereGit("$100"), true);
    assert.equal(zaman.odak, "$100");
    assert.deepEqual(zaman.hedef, { olayId: "$100" });
    assert.deepEqual(olaylar(zaman.ogeler)[0], 95);
    fark(["o0", ...dizi(95, 110).map((o) => `o${o.id}`)], dizi(106, 110).map((o) => ({ ...o, id: `o${o.id}` })), { odak: "$100" });
    assert.equal(olaylar(zaman.ogeler).at(-1), 110);
    const don = zaman.canliyaDon();
    assert.equal(zaman.odak, null);
    assert.equal(olaylar(zaman.ogeler).at(-1), 520, "beklemeden");
    tam([tarih(T0, "o0"), ...dizi(95, 115)], { odak: "$100" });
    assert.equal(olaylar(zaman.ogeler).at(-1), 520, "eski yerin geç haberi");
    await don;
    tam([tarih(), ...dizi(500, 521)]);
    assert.equal(olaylar(zaman.ogeler).at(-1), 521);
    // Loaded already: no question to the backend · Zaten yüklü: arka uca soru yok
    cagrilar.length = 0;
    assert.equal(await zaman.yereGit("$505"), true);
    assert.ok(!cagrilar.some(([ad]) => ad === "olaya_git"));
    yanitlar.olaya_git = () => false;
    assert.equal(await zaman.yereGit("$yok"), false);
  });

  await t.test("eski yerden okuyarak en yenilere varınca ekrandaki kalır; oradan yollayınca oda eski hâline döner", async () => {
    await ac();
    tam([tarih(), ...dizi(500, 520)]);
    const eskiYer = (a, b) => [tarih(T0, "o0"), ...dizi(a, b).map((o) => ({ ...o, id: `o${o.id}` }))];
    tam(eskiYer(470, 498), { odak: "$480" });
    tam([tarih(), ...dizi(490, 520)]);
    assert.equal(zaman.odak, null);
    assert.deepEqual(olaylar(zaman.ogeler), Array.from({ length: 51 }, (_, i) => 470 + i));
    tam(eskiYer(10, 20), { odak: "$15" });
    tam([tarih(), ...dizi(490, 520), yanki(900)]);
    assert.ok(!turler(zaman.ogeler).includes("bosluk"));
    assert.equal(olaylar(zaman.ogeler)[0], 470);
    assert.equal(turler(zaman.ogeler).at(-1), "yankı");
  });

  await t.test("gelmeyen sayfa söylenir; bırakılan yerin sayfası yenisine karışmaz", async () => {
    await ac();
    tam([tarih(), ...dizi(1, 5)]);
    yanitlar.geri_sayfala = () => Promise.reject({ tur: "ag", mesaj: "" });
    const hatalar = console.error;
    console.error = () => {};
    await zaman.eskileriYukle(30);
    console.error = hatalar;
    assert.equal(zaman.eskiHata, true);
    assert.equal(zaman.eskiYukleniyor, false);
    const birak = [];
    yanitlar.geri_sayfala = () => new Promise((r) => birak.push(r));
    const sayfa = zaman.eskileriYukle(30);
    assert.equal(zaman.eskiHata, false);
    tam([m(900, "o1")], { odak: "$900" });
    assert.equal(zaman.eskiYukleniyor, false, "yeni yerin beklenen sayfası yok");
    const yeniSayfa = zaman.eskileriYukle(30);
    birak[0]();
    await sayfa;
    assert.equal(zaman.eskiYukleniyor, true, "eski yerin sayfası bitti, bu yerinki sürüyor");
    birak[1]();
    await yeniSayfa;
    assert.equal(zaman.eskiYukleniyor, false);
  });

  await t.test("engellenen kişinin hatırlanan mesajları da gider", async () => {
    await ac();
    tam([tarih(), m(1), m(2, 2, { gonderen: "@kotu:x" }), m(3), m(4), m(5)]);
    tam([tarih(T0, "70"), m(50, 71), m(51, 72, { gonderen: "@kotu:x" })]);
    zaman.kisiyiUnut("@kotu:x");
    assert.deepEqual(olaylar(zaman.ogeler), [1, 3, 4, 5, 50]);
  });

  await t.test("okunmamış çizgisi yalnızca okunmamış varken bellekten gelir", async () => {
    const { odalar } = await yukle("/src/lib/durum/odalar.svelte.ts");
    await ac();
    tam([tarih(), ...dizi(1, 5), cizgi, ...dizi(6, 8)]);
    await zaman.kapat();
    odalar.liste = [{ id: "!a:x", okunmamis: 0 }];
    void zaman.ac("!a:x");
    assert.ok(!turler(zaman.ogeler).includes("okunmamis_ayirici"));
    await zaman.kapat();
    zaman.hazirla({ bilgi: null, zaman: ortak({ ogeler: [tarih(), ...dizi(1, 5), cizgi, ...dizi(6, 9)] }) });
    odalar.liste = [{ id: "!a:x", okunmamis: 4 }];
    void zaman.ac("!a:x");
    assert.ok(turler(zaman.ogeler).includes("okunmamis_ayirici"));
    odalar.liste = [];
  });

  await t.test("ilk karede yalnızca ekranı dolduran mesajlar çizilir", async () => {
    const { doldurandan, enAzBoy } = await yukle("/src/lib/durum/zamanListe.ts");
    const kisa = dizi(1, 100);
    const bas = doldurandan(kisa, 700, 60);
    const boy = (l) => l.reduce((n, o) => n + enAzBoy(o), 0);
    // Fills the place, and not one row more · Yeri doldurur, bir satır bile fazla değil
    assert.ok(boy(kisa.slice(bas)) >= 700 && boy(kisa.slice(bas + 1)) < 700);
    // Long messages fill it with fewer rows · Uzun mesajlar daha az satırla doldurur
    const uzun = kisa.map((o) => ({ ...o, metin: "a".repeat(1000) }));
    assert.ok(doldurandan(uzun, 700, 60) > bas);
    // Never more than allowed, never before the first · İzin verilenden çok, ilkinden önce asla
    assert.equal(doldurandan(kisa, 1e6, 30), 70);
    assert.equal(doldurandan(kisa.slice(0, 3), 700, 60), 0);
    assert.equal(doldurandan([], 700, 60), 0);
  });

  await zaman.kapat();
  zaman.bellekSil();
  globalThis.__TAURI_INTERNALS__ = onceki;
}
