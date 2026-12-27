// Names, passwords, failures and the script that fills the server's page · Adlar, şifreler, hatalar ve sunucunun sayfasını dolduran betik
import assert from "node:assert/strict";
import vm from "node:vm";

export default async (t, yukle) => {
  const { adiDuzelt, adSorunu, epostaMi, sifreGucu, kayitHatasi, doldurBetigi } = await yukle("/src/lib/kayit.ts");
  await t.test("ad Matrix'in kabul ettiği hâle gelir", () => {
    for (const [g, c] of [["Ayşe Işık", "ayse_isik"], ["İREM", "irem"], ["@rakun:matrix.org", "rakun"], ["çağrı.öz-1", "cagri.oz-1"], ["a!b?c", "abc"], ["ŞÜKRÜ", "sukru"]]) assert.equal(adiDuzelt(g), c);
    assert.equal(adSorunu(""), "hesapAc.adBos");
    assert.equal(adSorunu("12345"), "hesapAc.adRakam");
    assert.equal(adSorunu("rakun1"), null);
  });
  await t.test("e-posta ve şifre", () => {
    for (const e of ["a@b.co", " a.b+c@d.org "]) assert.ok(epostaMi(e));
    for (const e of ["", "a@b", "a b@c.org", "a@@b.org"]) assert.ok(!epostaMi(e));
    assert.equal(sifreGucu("kisa1"), 0);
    for (const s of ["12345678", "aaaaaaaaaaaa", "password2024", "rakun-rakun-1"]) assert.equal(sifreGucu(s, "rakun"), 1, s);
    assert.equal(sifreGucu("Mavi42ev"), 2);
    assert.equal(sifreGucu("mavi bisiklet kahve"), 3);
  });
  await t.test("hata, düzeltileceği adımı bilir", () => {
    assert.deepEqual(kayitHatasi({ tur: "diger", mesaj: "kayit:ad_alinmis" }), { metin: "hesapAc.hata.adAlinmis", adim: "ad" });
    assert.equal(kayitHatasi({ tur: "diger", mesaj: "kayit:eposta_alinmis" }).adim, "eposta");
    assert.equal(kayitHatasi({ tur: "diger", mesaj: "kayit:sifre_zayif" }).adim, "sifre");
    assert.equal(kayitHatasi({ tur: "ag", mesaj: "x" }).metin, "giris.hataAgAlt");
    assert.equal(kayitHatasi(new Error("beklenmedik")).metin, "hesapAc.hata.sunucu");
  });
  await t.test("betik boş alanları doldurur, yazılmışa dokunmaz, hiçbir şey yollamaz", () => {
    const sifre = `a"b\\c</script>\u2028'\${x}`;
    const kos = (yol, alanlar) => {
      const tikler = [];
      let tik;
      class HTMLInputElement { set value(v) { this.v = v; } get value() { return this.v ?? ""; } dispatchEvent() {} }
      const e = {};
      const ekle = (ad, v) => { e[ad] = new HTMLInputElement(); e[ad].v = v; };
      for (const [ad, v] of Object.entries(alanlar)) ekle(ad, v);
      if (e.username) e.username.form = { querySelector: (s) => (assert.equal(s, 'button[type="button"]'), { click() { tikler.push(s); for (const ad of ["email", "password", "password_confirm"]) ekle(ad, ""); } }) };
      const govde = doldurBetigi({ kullanici: "rakun", eposta: "r@k.org", sifre });
      assert.ok(!govde.includes("</script") && !govde.includes("\u2028") && !/submit/i.test(govde));
      const pencere = { location: { pathname: yol }, HTMLInputElement, Event: class {}, document: { querySelector: (s) => e[/name="(\w+)"/.exec(s)[1]] ?? null }, setInterval: (f) => ((tik = f), 1), clearInterval: () => (tik = null) };
      pencere.window = pencere;
      vm.runInNewContext(govde, pencere);
      for (let i = 0; i < 100 && tik; i++) tik();
      return { e, tikler };
    };
    const { e, tikler } = kos("/register", { username: "" });
    assert.deepEqual([e.username.v, e.email.v, e.password.v, e.password_confirm.v, tikler.length], ["rakun", "r@k.org", sifre, sifre, 1]);
    assert.equal(kos("/register/password", { username: "baska", email: "", password: "", password_confirm: "" }).e.username.v, "baska");
    assert.equal(kos("/login", { username: "" }).e.username.v, "");
  });
};
