// The settings file: reading TOML line by line, and turning it into decisions · Ayar dosyası: TOML'u satır satır okumak ve kararlara çevirmek
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export default async (t, yukle) => {
  const { tomlOku } = await yukle("/src/lib/ayarDosyasi/toml.ts");
  const { AYARLAR, KISAYOLLAR, RENKLER, cozumle: coz, ornekYaz } = await yukle("/src/lib/ayarDosyasi/sema.ts");
  const { komboOku } = await yukle("/src/lib/ayarDosyasi/kisayol.svelte.ts");
  const cozumle = (m, temalar = {}, kendi = {}) => coz(m, temalar, kendi);
  const deger = (m) => Object.fromEntries([...tomlOku(m).degerler].map(([k, v]) => [k, v.deger]));
  const hata = (m) => tomlOku(m).hatalar.map((h) => `${h.satir}:${h.tur}`);

  await t.test("TOML: değerler", () => {
    assert.deepEqual(
      deger('\uFEFFa = 1 # yorum\r\nb.c = "x # y"\n[ d . "e f" ]\ng = \'C:\\yol\'\nh = [1, "iki", # yorum\n  [true],\n]\ni = -1_000.5e1\nj = "\\u0131\\t\\U0001F99D"\n'),
      { a: 1, "b.c": "x # y", "d.e f.g": "C:\\yol", "d.e f.h": [1, "iki", [true]], "d.e f.i": -10005, "d.e f.j": "ı\t🦝" },
    );
    assert.deepEqual(deger(""), {});
    assert.deepEqual(deger("# yalnız yorum"), {});
  });
  await t.test("TOML: bozuk satır yalnızca kendini kaybettirir", () => {
    const m = 'a = dark\nb = 2\nc = #9DB4FF\nd = "yarım\ne = 5 6\n= 7\nf =\ng = {x = 1}\nh = 2026-12-27\nb = 3\ni = 010\nj = """\nx = 1\n"""\nk = true\n';
    assert.deepEqual(hata(m), ["1:tirnak", "3:tirnak", "4:yazim", "5:yazim", "6:yazim", "7:yazim", "8:yok", "9:yok", "10:tekrar", "11:tirnak", "12:yok"]);
    assert.deepEqual(deger(m), { b: 2, k: true });
    // The line after a long string still has its right number · Uzun metinden sonraki satırın numarası doğru kalır
    assert.equal(tomlOku(m).degerler.get("k").satir, 15);
  });
  await t.test("TOML: bozuk başlığın altı başka yere yazılmaz", () => {
    const m = "a = 1\n[x\nb = 2\n[[y]]\nc = 3\n[z]\nd = 4\n[z]\ne = 5\n";
    assert.deepEqual(deger(m), { a: 1, "z.d": 4, "z.e": 5 });
    assert.deepEqual(hata(m), ["2:yazim", "4:yok", "8:tekrar"]);
  });
  await t.test("TOML: rastgele metin hiç takılmaz, hiç atmaz", () => {
    const parca = ["[", "]", "=", '"', "'", '"""', "\\", "\n", "#", ",", "a", "1", ".", "{", "}", " ", "\\u", "true", "\u0000"];
    let s = 7;
    const r = () => (s = (s * 48271) % 2147483647);
    for (let i = 0; i < 4000; i++) tomlOku(Array.from({ length: r() % 40 }, () => parca[r() % parca.length]).join(""));
    tomlOku("a = " + "[".repeat(100_000));
  });

  await t.test("kararlar: adlar bizim değerlerimize döner, satırı bilinir", () => {
    const c = cozumle('[appearance]\ntheme = "dark"\naccent = "ruby"\ncorners = "round"\nchat_zoom = 1.2\nclock = "12h"\n[chat]\nbackground = "sand"\nenter_sends = false\n[keys]\nsearch = "alt+k"\n', {});
    assert.deepEqual(c.hatalar, []);
    assert.deepEqual(c.gorunum, { tema: "koyu", vurgu: "yakut", kose: "yuvarlak", sohbetOlcek: 1.2 });
    assert.deepEqual(c.tercih, { saat24: false, enterGonder: false });
    assert.deepEqual(c.sohbet, { zemin: "kum", resim: false });
    assert.deepEqual(c.tuslar.palet, { ctrl: false, shift: false, alt: true, tus: "k", yazi: "Alt+K" });
    assert.equal(c.satirlar.get("gorunum.tema"), 2);
  });
  await t.test("kararlar: yanlış olan dışarıda kalır, gerisi geçerlidir", () => {
    const c = cozumle('[appearance]\ntheme = "yok"\naccent = "red"\nchat_zoom = 9\nblack = "true"\ncorners = "constructor"\nfont = "maple"\n[keys]\nsearch = "K"\nreply = "Ctrl+M"\nedit = "ctrl+m"\n[secret]\ntoken = "x"\n__proto__ = 1\n', {});
    assert.deepEqual(c.hatalar.map((h) => `${h.satir}:${h.tur}`), ["2:temaYok", "3:deger", "4:sayi", "5:evet", "6:deger", "9:tus", "11:ayniTus", "13:bilinmeyen", "14:bilinmeyen"]);
    assert.deepEqual(c.gorunum, { yaziTipi: "maple" });
    assert.deepEqual(Object.keys(c.tuslar), ["yanitla"]);
  });
  await t.test("tema dosyası: yalnızca bilinen adlar ve renkler", () => {
    const temalar = { orman: 'base = "light"\n[colors]\nbackground = "#112233"\nraised = "#445566"\naccent = "#A7C080"\ntext = "red; } body { display: none"\nfont = "#000000"\n' };
    const c = cozumle('appearance.theme = "orman"', temalar);
    assert.deepEqual(c.tema, { ad: "orman", tarz: { avatar: null, odaRengi: true }, manzara: null, desen: null, parcacik: null, renkler: { "--zemin": "#112233", "--yuzey-3": "#445566", "--yuzey-ust": "#445566" } });
    assert.deepEqual(c.gorunum, { tema: "acik", vurgu: "ozel", ozelRenk: "#A7C080" });
    assert.deepEqual(c.hatalar.map((h) => `${h.dosya} ${h.satir}:${h.tur}`), ["themes/orman.toml 6:renk", "themes/orman.toml 7:bilinmeyen"]);
    // An accent in the file goes before the theme's · Dosyadaki vurgu temanınkinin önüne geçer
    assert.equal(cozumle('[appearance]\naccent = "ruby"\ntheme = "orman"', temalar).gorunum.vurgu, "yakut");
  });
  await t.test("tema dosyası: biçim, balon renkleri ve manzara; config.toml'daki satır önce gelir", () => {
    const temalar = { orman: '[colors]\nmy_bubble = "#112233"\n[look]\nmessages = "flat"\ncorners = "sharp"\nblur = true\nfont = "yok"\nkeys = "x"\n[scenery]\nsky_night = "#000011"\nmoon = "red"\n[scenery.hill]\npath = "M0 98C60 90 1200 130 1200 130H0z"\ncolor = "#445566"\ndepth = 5\n[scenery.bad]\npath = "M0 0\\"/><script>"\ncolor = "#445566"\n[scenery.far]\ncolor = "#445566"\ndepth = 9\n' };
    const c = cozumle('[appearance]\ntheme = "orman"\ncorners = "round"\n', temalar);
    assert.deepEqual(c.tema.renkler, { "--giden-dolgu": "#112233" });
    assert.deepEqual(c.tema.manzara, { gece: "#000011", katmanlar: [{ yol: "M0 98C60 90 1200 130 1200 130H0z", renk: "#445566", derinlik: 5 }], kenar: [] });
    assert.deepEqual([c.gorunum.mesajBicimi, c.gorunum.kose, c.gorunum.bulanik], ["duz", "yuvarlak", true]);
    assert.deepEqual(c.hatalar.map((h) => `${h.satir}:${h.tur}`), ["7:deger", "8:bilinmeyen", "11:renk", "17:cizim", "21:sayi"]);
  });
  await t.test("hazır tema eksiksiz ve hatasız", () => {
    const c = cozumle('appearance.theme = "everforest"', { everforest: readFileSync(new URL("../../src/lib/ayarDosyasi/everforest.toml", import.meta.url), "utf8") });
    assert.deepEqual(c.hatalar, []);
    for (const d of Object.values(RENKLER).flat()) assert.ok(c.tema.renkler[d], d);
  });

  await t.test("örnek dosya: kapalıyken hiçbir şeye karar vermez, açılınca bugünkü değerleri verir", async () => {
    const { ayarlar } = await yukle("/src/lib/durum/ayarlar.svelte.ts");
    const { tercihler } = await yukle("/src/lib/durum/tercihler.svelte.ts");
    const { VARSAYILAN_GORUNUM } = await yukle("/src/lib/durum/sohbetGorunum.svelte.ts");
    const suan = { gorunum: ayarlar, tercih: tercihler.d, sohbet: VARSAYILAN_GORUNUM };
    const metin = ornekYaz(suan, (a) => a, "başlık\niki");
    const kapali = cozumle(metin, {});
    assert.deepEqual([kapali.hatalar, kapali.satirlar.size, Object.keys(kapali.tuslar).length], [[], 0, 0]);
    const acik = cozumle(metin.replace(/^# (\w+ = )/gm, "$1"), {}, tercihler.kendi);
    assert.deepEqual(acik.hatalar, []);
    assert.equal(acik.satirlar.size, AYARLAR.length);
    assert.equal(Object.keys(acik.tuslar).length, Object.keys(KISAYOLLAR).length);
    for (const a of AYARLAR) assert.equal(acik[a.depo][a.alan], suan[a.depo][a.alan], a.yol);
  });
  await t.test("listedeki her alan depoda gerçekten var, kısayollar kendi komutlarının tuşu", async () => {
    const kaynak = readFileSync(new URL("../../src/lib/klavyeKisayol.svelte.ts", import.meta.url), "utf8");
    for (const [ad, k] of Object.entries(KISAYOLLAR)) assert.equal(kaynak.split(`    id: "${k.id}",`)[1]?.match(/ key: "(.+)"/)?.[1], k.tus, ad);
  });

  await t.test("depolar: dosya üstte durur, satır gidince kendi seçimin döner, dosyadaki değer saklanmaz", async () => {
    const { tercihler } = await yukle("/src/lib/durum/tercihler.svelte.ts");
    const { kilit } = await yukle("/src/lib/ayarDosyasi/kilit.ts");
    const eski = globalThis.localStorage.setItem;
    let yazilan = "";
    globalThis.localStorage.setItem = (_, v) => (yazilan = v);
    let uyari = 0;
    kilit.uyar = (satir) => (uyari = satir);
    kilit.satirlar = new Map([["tercih.saat24", 4]]);
    tercihler.dosyaUygula({ saat24: false });
    assert.equal(tercihler.d.saat24, false);
    tercihler.yaz("saat24", true);
    assert.deepEqual([tercihler.d.saat24, uyari, yazilan], [false, 4, ""]);
    tercihler.yaz("enterGonder", false);
    assert.deepEqual([JSON.parse(yazilan).saat24, JSON.parse(yazilan).enterGonder], [true, false]);
    kilit.satirlar = new Map();
    tercihler.dosyaUygula({});
    assert.deepEqual([tercihler.d.saat24, tercihler.d.enterGonder], [true, false]);
    globalThis.localStorage.setItem = eski;
    kilit.uyar = null;
  });

  await t.test("mağaza: sitedeki her tema eksiksiz okunur; künyesiz, eksik ya da dev dosya tema sayılmaz", async () => {
    const { magazaTemasi } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const { hazirTemalar } = await yukle("/src/lib/ayarDosyasi/magaza.ts");
    const klasor = new URL("../../site/temalar/", import.meta.url);
    const liste = JSON.parse(readFileSync(new URL("liste.json", klasor), "utf8"));
    assert.deepEqual(hazirTemalar.map((x) => x.dosya), liste);
    for (const x of hazirTemalar) assert.ok(x.ad && x.kim && x.lisans === "MIT" && x.gorunum.ozelRenk && !x.ad.includes("("), x.dosya);
    const metin = hazirTemalar[0].metin;
    assert.equal(magazaTemasi("a", metin.replace(/^#.*\n/, "")), null);
    assert.equal(magazaTemasi("a", metin.replace(/^background.*$/m, "")), null);
    assert.equal(magazaTemasi("a", metin + "#".repeat(70_000)), null);
    assert.ok(magazaTemasi("a", metin + '\n[gelecek]\nyeni = "1"\n'));
  });
  await t.test("mağaza: her temanın her bölgesinde yazı okunur, satırları hatasızdır, zorunlu dedikleri kendisinde vardır", async () => {
    const { hazirTemalar } = await yukle("/src/lib/ayarDosyasi/magaza.ts");
    const { eldenTema, temaParcalari } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const { karsitlik } = await yukle("/src/lib/renk.ts");
    for (const x of hazirTemalar) {
      const hatalar = [];
      eldenTema(x.dosya, x.metin, hatalar);
      assert.deepEqual(hatalar, [], x.dosya);
      // Every theme of the store is dark and light, says its whole style and what it promises · Mağazanın her teması hem koyu hem açıktır; tarzının tamamını ve vaadini söyler
      assert.ok(x.es && x.es.acik !== x.acik && x.es.es === x, x.dosya);
      assert.ok(x.soz?.tr && x.soz.en && x.tema.tarz.avatar, x.dosya);
      for (const a of ["mesajBicimi", "kose", "panelBirlesim", "panelSaydamlik", "bulanik", "cam", "yogunluk", "yaziTipi"]) assert.ok(Object.hasOwn(x.gorunum, a), `${x.dosya}: ${a}`);
    }
    for (const x of hazirTemalar.flatMap((y) => [y, y.es])) {
      const r = x.tema.renkler;
      for (const [yazi, zemin] of [["--yazi", "--zemin"], ["--yazi-2", "--zemin"], ["--yazi", "--liste-zemin"], ["--yazi-2", "--liste-zemin"], ["--yazi", "--sohbet-tema"], ["--yazi-2", "--sohbet-tema"], ["--cubuk-yazi", "--cubuk"], ["--baslik-zemin-yazi", "--baslik-zemin"], ["--secili-yazi", "--secili"]])
        if (r[zemin]) assert.ok(karsitlik(r[yazi], r[zemin]) >= 4.5, `${x.dosya}: ${zemin} üstünde ${yazi} ${karsitlik(r[yazi], r[zemin]).toFixed(2)}`);
      for (const p of x.zorunlu) assert.ok(temaParcalari(x).includes(p), `${x.dosya}: ${p}`);
    }
  });
  await t.test("tema dosyası: bölge, desen ve zorunlular; kırpınca yalnızca bırakılan gider, okunmayan zemin alınmaz", async () => {
    const { eldenTema, temaKirp, temaParcalari } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const hatalar = [];
    const x = eldenTema("a.toml", 'base = "dark"\nrequired = ["corners", "yok"]\n[colors]\ntext = "#EEEEEE"\nrail = "#FFFFFF"\nlist = "#DDDDDD"\nchat = "#101010"\n[look]\ncorners = "sharp"\n[pattern]\npath = "M0 0H9V9z"\ncolor = "#222222"\nsize = 9000\n', hatalar);
    assert.deepEqual(hatalar.map((h) => `${h.satir}:${h.tur}`), ["2:deger", "13:sayi"]);
    assert.deepEqual(x.tema.renkler, { "--yazi": "#EEEEEE", "--cubuk": "#FFFFFF", "--sohbet-tema": "#101010", "--cubuk-yazi": "#0A0A0A" });
    assert.deepEqual([x.tema.desen, x.zorunlu, temaParcalari(x)], [{ boy: 240, yol: "M0 0H9V9z", renk: "#222222" }, ["kose"], ["bolge", "desen", "kose"]]);
    assert.deepEqual(temaKirp(x.tema, ["bolge"]).renkler, { "--yazi": "#EEEEEE", "--sohbet-tema": "#101010" });
    assert.deepEqual([temaKirp(x.tema, ["desen"]).desen, temaKirp(x.tema, ["desen"]).renkler["--sohbet-tema"]], [null, undefined]);
  });
  await t.test("tema dosyası: süzülen parçacık, kenardaki çizim ve çok yere konan küçük yol; sınırı aşan satır yalnızca kendini kaybeder", async () => {
    const { eldenTema, temaKirp, temaParcalari } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const bas = 'base = "dark"\n[colors]\ntext = "#EEEEEE"\n';
    const hatalar = [];
    const x = eldenTema("a.toml", bas + '[particles]\nmotion = "fall"\ncolor = "#FFAABB"\nshade = "M0 0V9z"\nwind = -0.5\ncount = 9000\npath = "M0 0H9V9z"\n[scenery.hill]\ncolor = "#112233"\ndepth = 5\npath = "M0 98H1200V130H0z"\n[edge.leaf]\ncolor = "#445566"\npath = "M0 0H2V2z"\nat = "1 2 3 4, -5 6 .7 80"\n[edge.bad]\ncolor = "#445566"\npath = "M0 0H2V2z"\nat = "1 2 url(x) 4"\n', hatalar);
    assert.deepEqual(hatalar.map((h) => `${h.satir}:${h.tur}`), ["9:sayi", "22:cizim"]);
    assert.deepEqual([x.tema.parcacik.golge, x.tema.parcacik.ruzgar, x.tema.parcacik.adet], ["M0 0V9z", -0.5, 12]);
    assert.deepEqual(x.tema.manzara.kenar[0].yerler, [[1, 2, 3, 4], [-5, 6, 0.7, 80]]);
    assert.deepEqual(temaParcalari(x), ["parcacik", "manzara"]);
    assert.equal(temaKirp(x.tema, ["parcacik"]).parcacik, null);
    const cok = [];
    const y = eldenTema("b.toml", bas + Array.from({ length: 30 }, (_, i) => `[edge.k${i}]\ncolor = "#445566"\npath = "M0 0H2V2z"\n`).join(""), cok);
    assert.equal(y.tema.manzara.kenar.length, 24);
    assert.ok(cok.length);
  });
  await t.test("mağaza: tema kişinin seçiminin üstünde, dosyanın altında; elle seçilen önce gelir, kaldırınca hiçbir iz kalmaz", async () => {
    const { ayarDosyasi } = await yukle("/src/lib/durum/ayarDosyasi.svelte.ts");
    const { ayarlar } = await yukle("/src/lib/durum/ayarlar.svelte.ts");
    const { hazirTemalar } = await yukle("/src/lib/ayarDosyasi/magaza.ts");
    const onceki = { document: globalThis.document, window: globalThis.window };
    t.after(() => Object.assign(globalThis, onceki));
    const bos = { setProperty() {}, removeProperty() {} };
    globalThis.document = { documentElement: { dataset: {}, style: bos, setAttribute() {}, removeAttribute() {}, toggleAttribute() {} }, querySelector: () => null };
    globalThis.window = { matchMedia: globalThis.matchMedia };
    const tema = hazirTemalar.find((x) => x.gorunum.kose && x.gorunum.kose !== "koseli");
    ayarDosyasi.hatirla();
    const once = [ayarlar.tema, ayarlar.vurgu, ayarlar.kose];
    ayarDosyasi.kur(tema);
    assert.deepEqual([ayarlar.vurgu, ayarlar.ozelRenk, ayarlar.kose], ["ozel", tema.gorunum.ozelRenk, tema.gorunum.kose]);
    ayarDosyasi.kur(null);
    assert.deepEqual([ayarlar.tema, ayarlar.vurgu, ayarlar.kose], once);
    // Left out while installing: one's own stays; what the theme must have cannot be left out · Kurarken bırakılan: kişininki kalır; temanın zorunlu tuttuğu bırakılamaz
    ayarDosyasi.kur(tema, ["kose"]);
    assert.deepEqual([ayarlar.kose, ayarlar.vurgu, ayarDosyasi.temadan.has("kose")], [once[2], "ozel", false]);
    ayarDosyasi.temayaDon("kose");
    assert.deepEqual([ayarlar.kose, ayarDosyasi.temadan.has("kose")], [tema.gorunum.kose, true]);
    const cam = hazirTemalar.find((x) => x.zorunlu.includes("cam"));
    ayarDosyasi.kur(cam, ["cam"]);
    assert.equal(ayarlar.cam, true);
    ayarDosyasi.kur(tema);
    ayarlar.gorunumYaz("kose", "koseli");
    assert.deepEqual([ayarlar.kose, ayarlar.vurgu, ayarDosyasi.kurulu?.dosya], ["koseli", "ozel", tema.dosya]);
    // Dark and light are two halves of one theme · Koyu ve açık, aynı temanın iki hâlidir
    for (const [hal, acik] of [["acik", true], ["koyu", false]]) {
      ayarlar.gorunumYaz("tema", hal);
      const y = tema.acik === acik ? tema : tema.es;
      assert.deepEqual([ayarlar.tema, ayarDosyasi.kurulu, ayarDosyasi.acikRenk, ayarlar.ozelRenk, ayarDosyasi.tema.renkler["--zemin"]], [hal, tema, acik, y.gorunum.ozelRenk, y.tema.renkler["--zemin"]]);
    }
    // One that has no other half gives way · Öteki hâli olmayan yol verir
    const { eldenTema } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    ayarDosyasi.kur(eldenTema("tek.toml", 'base = "dark"\n[colors]\nbackground = "#112233"\n'));
    assert.equal(ayarlar.tema, "koyu");
    ayarlar.gorunumYaz("tema", "acik");
    assert.deepEqual([ayarlar.tema, ayarlar.vurgu, ayarDosyasi.kurulu, ayarDosyasi.tema], ["acik", once[1], null, null]);
    ayarlar.gorunumYaz("tema", once[0]);
    ayarlar.gorunumYaz("kose", once[2]);
    Object.assign(globalThis, onceki);
  });
  await t.test("tema dosyası: iki hâl; öteki yalnızca değişeni yazar, yanlışı bir kez söylenir, sistem hangisini istiyorsa o gelir", async () => {
    const { eldenTema, temaHali } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const hatalar = [];
    const metin = 'base = "dark"\n[about]\ntr = "Vaat"\n[colors]\nbackground = "#111111"\ntext = "#EEEEEE"\nyok = "#111111"\n[look]\navatars = "circle"\n[scenery.hill]\ncolor = "#222222"\npath = "M0 0H9V9z"\n[light.colors]\nbackground = "#FFFFFF"\ntext = "red"\n[light.scenery.hill]\ncolor = "#DDDDDD"\n';
    const x = eldenTema("a.toml", metin, hatalar);
    assert.deepEqual(hatalar.map((h) => `${h.satir}:${h.ad}`), ["7:colors.yok", "15:light.colors.text"]);
    assert.deepEqual([x.acik, x.es.acik, x.gorunum.tema, x.soz, x.tema.tarz.avatar], [false, true, undefined, { tr: "Vaat", en: "Vaat" }, "daire"]);
    assert.deepEqual([x.es.tema.renkler, x.es.tema.manzara.katmanlar], [{ "--zemin": "#FFFFFF", "--yazi": "#EEEEEE" }, [{ derinlik: 0, renk: "#DDDDDD", yol: "M0 0H9V9z" }]]);
    assert.deepEqual([temaHali(x, true), temaHali(x.es, false), temaHali(x, false)], [x.es, x, x]);
    const { cozumle: tam } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const oku = (acik) => tam('appearance.theme = "a"', { a: metin }, {}, acik);
    assert.deepEqual([oku(false).tema.renkler["--zemin"], oku(true).tema.renkler["--zemin"], oku(true).gorunum.tema], ["#111111", "#FFFFFF", "acik"]);
  });
  await t.test("mağaza: 4.0'da kurulmuş tek hâlli tema bugünküne geçer, görüntüsü ve seçimleri kalır", async () => {
    const { buguneGetir, hazirTemalar } = await yukle("/src/lib/ayarDosyasi/magaza.ts");
    const { eldenTema } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    for (const [eski, yeni] of [["sakura-night", "sakura"], ["catppuccin-latte", "catppuccin"], ["nord", "nord"]]) assert.equal(buguneGetir({ dosya: eski })?.dosya, yeni);
    assert.equal(buguneGetir({ dosya: "baska" }), null);
    assert.ok(eldenTema("a", hazirTemalar[0].metin).es);
  });
  await t.test("mağaza: içeri aktarılan dosya renk atlayabilir; hiç rengi olmayan ya da dev dosya reddedilir", async () => {
    const { eldenTema } = await yukle("/src/lib/ayarDosyasi/sema.ts");
    const hatalar = [];
    const x = eldenTema("Orman Yolu.toml", 'base = "light"\n[colors]\nbackground = "#112233"\naccent = "red; } body { display: none"\n', hatalar);
    assert.deepEqual([x.ad, x.elden, x.kim, x.acik, x.tema.renkler, x.gorunum, hatalar.length], ["Orman Yolu", true, "", true, { "--zemin": "#112233" }, { tema: "acik" }, 1]);
    assert.equal(eldenTema("a.toml", "merhaba"), null);
    assert.equal(eldenTema("a.toml", '[colors]\nbackground = "#112233"\n' + "#".repeat(70_000)), null);
  });
  await t.test("güvenlik: dosya korumayı sıkılaştırır, gevşetemez", async () => {
    const { tercihler } = await yukle("/src/lib/durum/tercihler.svelte.ts");
    const gevsek = '[privacy]\nstrip_metadata = false\nhide_file_names = false\nprivate_receipts = false\nhide_typing = false\nhide_online = false\n[chat]\nprevious = 1\npreviews_in_encrypted = true\nlink_previews = "all"\n[notifications]\nshow_message = true\n[updates]\ncheck = false\n';
    const siki = { ...tercihler.kendi, gizlilikUstveriSil: true, gizlilikDosyaAdiGizle: true, gizlilikGizliOkundu: true, gizlilikYaziyorKapat: true, gizlilikCevrimiciGizle: true, sifreliOnizle: false, baglantiOnizleme: "yt-gh", bildirimOnizleme: false, guncellemeOtomatik: true };
    const c = cozumle(gevsek, {}, siki);
    assert.deepEqual([c.tercih, c.satirlar.size, c.hatalar.filter((h) => h.tur === "koruma").length], [{}, 0, 9]);
    // The person loosened it in the app: the same line is fine now · Kişi uygulamada gevşetti: aynı satır artık geçerli
    assert.deepEqual(cozumle("privacy.hide_typing = false", {}, { ...siki, gizlilikYaziyorKapat: false }).tercih, { gizlilikYaziyorKapat: false });
    assert.deepEqual(cozumle('privacy.hide_typing = true\nchat.link_previews = "off"', {}, { gizlilikYaziyorKapat: false, baglantiOnizleme: "hepsi" }).tercih, { gizlilikYaziyorKapat: true, baglantiOnizleme: "kapali" });
    // Everything under [privacy] is a protection, a new one too · [privacy] altındaki her şey korumadır, yenisi de
    for (const a of AYARLAR) if (a.yol.startsWith("privacy.")) assert.ok(a.koruma, a.yol);
  });
  await t.test("güvenlik: hatırlanan metinde yalnızca geçerli satırlar var, numaraları aynı", () => {
    const m = '# token: gizli1\n[appearance]\ntheme = "dark" # gizli2\nparola = "gizli3"\naccent = "ruby"\nfont = gizli4\n[keys]\nsearch = "Alt+K"\n';
    const c = cozumle(m);
    assert.ok(!c.ozet.includes("gizli"), c.ozet);
    const g = cozumle(c.ozet);
    assert.deepEqual([g.gorunum, g.tuslar, [...g.satirlar], g.hatalar], [c.gorunum, c.tuslar, [...c.satirlar], []]);
  });
  await t.test("güvenlik: dev adlar ve binlerce hata belleği ve ekranı doldurmaz", () => {
    const uzun = "a".repeat(60_000);
    for (const m of [`["${uzun}"]\n${"k = 1\n".repeat(9000)}`, `${Array(60_000).fill("a").join(".")} = 1`, "x\n".repeat(65_000), "x = 1\n".repeat(20_000), `a = [${"1,".repeat(60_000)}]`]) {
      const c = cozumle(m);
      assert.ok(c.hatalar.length > 0 && c.hatalar.length <= 50 && c.hatalar.every((h) => h.ad.length < 400));
    }
  });

  await t.test("kısayol yazımı", () => {
    for (const [y, b] of [["ctrl + shift + l", "Ctrl+Shift+L"], ["Alt+Space", "Alt+Space"], ["F5", "F5"], ["Ctrl+/", "Ctrl+/"], ["Ctrl+Enter", "Ctrl+Enter"], ["Alt+ğ", "Alt+Ğ"]]) assert.equal(komboOku(y)?.yazi, b, y);
    for (const y of ["", "k", "Shift+K", "Super+K", "Ctrl+", "Ctrl+Alt+Q", "Ctrl+Ctrl+K", "Ctrl+Tab", "Enter", "Ctrl+constructor"]) assert.equal(komboOku(y), null, y);
  });
};
