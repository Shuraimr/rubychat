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
    assert.deepEqual(c.tema, { ad: "orman", renkler: { "--zemin": "#112233", "--yuzey-3": "#445566", "--yuzey-ust": "#445566" } });
    assert.deepEqual(c.gorunum, { tema: "acik", vurgu: "ozel", ozelRenk: "#A7C080" });
    assert.deepEqual(c.hatalar.map((h) => `${h.dosya} ${h.satir}:${h.tur}`), ["themes/orman.toml 6:renk", "themes/orman.toml 7:bilinmeyen"]);
    // An accent in the file goes before the theme's · Dosyadaki vurgu temanınkinin önüne geçer
    assert.equal(cozumle('[appearance]\naccent = "ruby"\ntheme = "orman"', temalar).gorunum.vurgu, "yakut");
  });
  await t.test("hazır tema eksiksiz ve hatasız", () => {
    const c = cozumle('appearance.theme = "everforest"', { everforest: readFileSync(new URL("../../src/lib/ayarDosyasi/everforest.toml", import.meta.url), "utf8") });
    assert.deepEqual(c.hatalar, []);
    assert.deepEqual(Object.keys(c.tema.renkler).sort(), Object.values(RENKLER).flat().sort());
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
