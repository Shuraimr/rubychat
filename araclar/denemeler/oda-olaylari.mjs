// Lines about the room itself: which events share a row, and what the row says.
// Odanın kendisiyle ilgili satırlar: hangi olaylar bir satırı paylaşır ve satır ne der.
import assert from "node:assert/strict";

const T0 = new Date(2026, 0, 10, 12).getTime();
const bos = {
  gonderen: "@ali:x", gonderenAd: "Ali", kendi: false, tur: "metin", metin: "m", durum: "gonderildi", gonderenAvatarMxc: null, arama: null, medya: null, html: null,
  duzenlendi: false, tepkiler: [], yanit: null, okuyanlar: [], anket: null, silinebilir: false, sabit: false, duzenlenebilir: false, odaOlayi: null,
};
const kisi = (ad) => ({ id: `@${ad.toLowerCase()}:x`, ad, avatarMxc: null });
const okur = (ad, zaman = 1) => ({ ...kisi(ad), zaman });
let no = 0;
const m = (ek = {}) => ({ ...bos, id: `$m${++no}`, olayId: `$m${no}`, zaman: T0 + no * 1000, ...ek });
/** `yapan` did `ne` to `kim` · `yapan`, `kim`e `ne` yaptı */
const olay = (ne, yapan, kim = null, deger = null, ek = {}) => {
  const y = kisi(yapan);
  return { ...bos, id: `$o${++no}`, olayId: `$o${no}`, zaman: T0 + no * 1000, tur: "oda_olayi", metin: null, gonderen: y.id, gonderenAd: y.ad, kendi: yapan === "Ben", odaOlayi: { ne, kisi: kim && kisi(kim), deger }, ...ek };
};
const gelir = (ad) => olay("katildi", ad, ad);
const gider = (ad) => olay("ayrildi", ad, ad);
const tarih = () => ({ ...bos, id: `gun${++no}`, olayId: null, tur: "tarih_ayirici", zaman: T0 });

export default async function (t, yukle) {
  const { topla, ozetle, ayrinti, duzYazi } = await yukle("/src/lib/odaOlaylari.ts");
  const { t: cevir } = await yukle("/src/lib/i18n/index.ts");
  const soyle = (...olaylar) => ozetle(olaylar, "@ben:x").map(duzYazi).join(" · ");
  const turler = (l) => l.map((o) => (o.odaOlaylari ? o.odaOlaylari.length : o.tur === "oda_olayi" ? 1 : o.tur));

  await t.test("art arda olaylar tek satır olur; mesaj ve gün araya girince yeni satır başlar", () => {
    const l = [m(), gelir("Can"), gelir("Burak"), m(), gelir("Deniz"), tarih(), gelir("Selin"), gider("Selin"), m()];
    const { ogeler } = topla(l, 0, true);
    assert.deepEqual(turler(ogeler), ["metin", 2, "metin", 1, "tarih_ayirici", 2, "metin"]);
    assert.equal(ogeler[1].olayId, l[2].olayId, "satır en yeni olayının adını taşır");
    assert.equal(ogeler[3], l[4], "tek olay kendisi kalır");
    assert.equal(topla([l[0], l[3]], 0, true).ogeler.length, 2);
  });

  await t.test("değişmeyen küme aynı nesne kalır; eskiler katılınca adı değişmez", () => {
    const l = [gelir("Can"), gelir("Burak"), m()];
    const bir = topla(l, 0, true).ogeler;
    assert.equal(topla([...l], 0, true).ogeler[0], bir[0]);
    const iki = topla([gelir("Ada"), ...l], 0, true).ogeler;
    assert.equal(iki[0].id, bir[0].id);
    assert.equal(iki[0].odaOlaylari.length, 3);
    const duz = [m(), m()];
    assert.equal(topla(duz, 0, true).ogeler, duz, "olay yoksa liste olduğu gibi döner");
  });

  await t.test("okunmamış çizgisi kümeyi bölmez, boşluk böler", () => {
    const cizgi = { ...bos, id: "c", olayId: null, tur: "okunmamis_ayirici" };
    const bosluk = { ...bos, id: "b", olayId: null, tur: "bosluk" };
    assert.deepEqual(turler(topla([m(), gelir("Can"), cizgi, gelir("Burak"), m()], 0, true).ogeler), ["metin", "okunmamis_ayirici", 2, "metin"]);
    assert.deepEqual(turler(topla([gelir("Can"), bosluk, gelir("Burak")], 0, true).ogeler), [1, "bosluk", 1]);
  });

  await t.test("arka ucun ilk satırı: hatırlananla paylaşılan küme de sayılır", () => {
    const l = [m(), gelir("Can"), gelir("Burak"), gelir("Deniz"), m(), m()];
    assert.equal(topla(l, 0, true).canliBas, 0);
    assert.equal(topla(l, 2, true).canliBas, 1, "kümenin bir kısmı arka uçta");
    assert.equal(topla(l, 4, true).canliBas, 2);
    assert.equal(topla(l, 6, true).canliBas, 4, "arka uçta hiçbiri yok");
    const gizli = [m(), olay("gizli", "Can"), m()];
    assert.equal(topla(gizli, 1, true).canliBas, 1);
  });

  await t.test("bir olaya dek okuyanın resmi önceki mesaja gider", () => {
    const l = [m({ okuyanlar: [okur("Ada", 5)] }), olay("gizli", "Can", null, null, { okuyanlar: [okur("Can", 9), okur("Ali")] }), gelir("Burak"), m()];
    l[2] = { ...l[2], okuyanlar: [okur("Deniz", 7), okur("Ada", 5)] };
    const { ogeler } = topla(l, 0, true);
    assert.deepEqual(turler(ogeler), ["metin", 1, "metin"], "gizli satır görünmez");
    assert.deepEqual(ogeler[0].okuyanlar.map((k) => k.ad), ["Can", "Deniz", "Ada"], "gönderen (Ali) kendi mesajının okuyanı olmaz");
    assert.equal(topla([...l], 0, true).ogeler[0], ogeler[0], "aynı okuyanlarla aynı nesne");
    assert.equal(l[0].okuyanlar.length, 1, "gelen satır değişmez");
  });

  await t.test("ayar kapalıyken gelen giden görünmez, çıkarma ve oda değişiklikleri görünür", () => {
    const l = [m(), gelir("Can"), olay("cikarildi", "Mert", "Can"), olay("oda_adi", "Mert", null, "Yeni"), gider("Ada"), m()];
    const { ogeler } = topla(l, 0, false);
    assert.deepEqual(turler(ogeler), ["metin", 2, "metin"]);
    assert.deepEqual(ogeler[1].odaOlaylari.map((o) => o.odaOlayi.ne), ["cikarildi", "oda_adi"]);
  });

  await t.test("ad süslü ayraç ya da $& taşısa da bozulmaz", () => {
    assert.equal(cevir("olay.dahasi", { a: "$& {n} $$", n: 3 }), "$& {n} $$ ve 3 kişi daha");
  });

  await t.test("kaç kişi olduğuna göre ad ya da sayı", () => {
    assert.equal(soyle(gelir("Can")), "Can katıldı");
    assert.equal(soyle(gelir("Can"), gelir("Burak")), "Can ve Burak katıldı");
    assert.equal(soyle(gelir("Can"), gelir("Burak"), gelir("Ada")), "Can, Burak ve Ada katıldı");
    assert.equal(soyle(gelir("Can"), gelir("Burak"), gelir("Ada"), gelir("Deniz"), gelir("Selin")), "Can, Burak ve 3 kişi daha katıldı");
    assert.equal(soyle(olay("davet_edildi", "Elif", "Can")), "Elif, Can'ı davet etti");
    assert.equal(soyle(olay("davet_edildi", "Elif", "Can"), olay("davet_edildi", "Elif", "Ayşe")), "Elif, Can ve Ayşe'yi davet etti");
    assert.equal(soyle(...["Can", "Burak", "Ada"].map((k) => olay("davet_edildi", "Elif", k))), "Elif 3 kişiyi davet etti");
    assert.equal(soyle(...["Can", "Burak", "Ada"].map((k) => olay("davet_edildi", "Ben", k))), "3 kişiyi davet ettin");
  });

  await t.test("belirtme eki son ünlüye uyar", async () => {
    const { belirtmeEki } = await yukle("/src/lib/i18n/ek.ts");
    const dene = (l) => l.map((ad) => ad + belirtmeEki(ad)).join(" ");
    assert.equal(dene(["Can", "Ayşe", "Umut", "Gül", "Ali", "Banu", "Ömer", "Selin Kaya", "Örgü", "Kırık", "Âlâ", "IŞIK", "İPEK"]), "Can'ı Ayşe'yi Umut'u Gül'ü Ali'yi Banu'yu Ömer'i Selin Kaya'yı Örgü'yü Kırık'ı Âlâ'yı IŞIK'ı İPEK'i");
    assert.deepEqual(["neo_99", "🦊", "Иван", "brrr", ""].map(belirtmeEki), Array(5).fill(" adlı kişiyi"));
  });

  await t.test("bir kişiye sonunda ne olduğu söylenir", () => {
    assert.equal(soyle(gelir("Can"), gelir("Burak"), gider("Burak")), "Can katıldı · Burak katılıp ayrıldı");
    assert.equal(soyle(gider("Can"), gelir("Can")), "Can ayrılıp geri döndü");
    assert.equal(soyle(olay("davet_edildi", "Elif", "Can"), gelir("Can")), "Can katıldı");
    assert.equal(soyle(olay("davet_edildi", "Elif", "Can"), olay("davet_reddedildi", "Can", "Can")), "Can daveti reddetti");
    assert.equal(soyle(gelir("Can"), olay("cikarildi", "Mert", "Can"), olay("yasaklandi", "Mert", "Can")), "Mert, Can'ı yasakladı");
    assert.equal(soyle(olay("adi_degisti", "Can", "Can", "C"), olay("adi_degisti", "Can", "Can", "Can Y.")), "Can adını Can Y. yaptı");
    assert.equal(soyle(gelir("Can"), olay("adi_degisti", "Can", "Can", "C")), "Can katıldı", "gelirken değişen ad haber değil");
    assert.equal(soyle(olay("adi_degisti", "Can", "Can", "C"), olay("adi_degisti", "Can", "Can", "Can")), "Can adını Can yaptı", "geri alınan değişiklik boş satır bırakmaz");
  });

  await t.test("benimle ilgili olan bana söylenir", () => {
    assert.equal(soyle(olay("davet_edildi", "Elif", "Ben")), "Elif seni davet etti");
    assert.equal(soyle(olay("davet_edildi", "Elif", "Ben"), gelir("Ben"), gelir("Can")), "Sohbete katıldın · Can katıldı");
    assert.equal(soyle(olay("cikarildi", "Ben", "Can")), "Can'ı çıkardın");
    assert.equal(soyle(olay("oda_adi", "Ben", null, "Kamp")), "Sohbetin adını “Kamp” yaptın");
  });

  await t.test("yeni oda: kuruluş ayarları tek söze iner", () => {
    const kur = [olay("kuruldu", "Ben"), gelir("Ben"), olay("katilma_kurali", "Ben", null, "davet"), olay("gecmis_kurali", "Ben", null, "davet"), olay("oda_adi", "Ben", null, "Kamp"), olay("sifreleme", "Ben")];
    assert.equal(soyle(...kur, olay("davet_edildi", "Ben", "Can"), olay("davet_edildi", "Ben", "Ada")), "Bu sohbeti sen başlattın · Can ve Ada'yı davet ettin");
    assert.equal(soyle(olay("kuruldu", "Elif"), gelir("Elif")), "Sohbeti Elif başlattı");
    // Renamed much later: that is news · Çok sonra adı değişti: bu haberdir
    assert.equal(soyle(kur[0], olay("oda_adi", "Ben", null, "Yaz kampı", { zaman: T0 + 9_000_000 })), "Bu sohbeti sen başlattın · Sohbetin adını “Yaz kampı” yaptın");
  });

  await t.test("odanın değişiklikleri: son hâli, sabitlenenlerin sayısı, uzun satırın kısası", () => {
    assert.equal(soyle(olay("oda_adi", "Elif", null, "A"), olay("oda_adi", "Elif", null, "B")), "Elif sohbetin adını “B” yaptı");
    assert.equal(soyle(olay("oda_konusu", "Elif")), "Elif konuyu kaldırdı");
    assert.equal(soyle(olay("sabitlendi", "Mert"), olay("sabitlendi", "Mert")), "Mert 2 mesaj sabitledi");
    assert.equal(
      soyle(olay("oda_resmi", "Elif", null, "mxc://x/y"), olay("sifreleme", "Elif"), olay("katilma_kurali", "Elif", null, "istek"), olay("gecmis_kurali", "Elif", null, "uyeler")),
      "Elif sohbetin resmini değiştirdi · Uçtan uca şifreleme açıldı · 2 değişiklik daha",
    );
    assert.equal(duzYazi(ayrinti(olay("oda_konusu", "Elif", null, `çok ${"uzun ".repeat(30)}`), null)).length < 90, true);
  });

  await t.test("her türün iki dilde de sözü var", async () => {
    const { trOda } = await yukle("/src/lib/i18n/tr-oda.ts");
    const { enOda } = await yukle("/src/lib/i18n/en-oda.ts");
    const eksik = [];
    const turleri = ["katildi", "ayrildi", "davet_edildi", "davet_reddedildi", "davet_geri_alindi", "cikarildi", "yasaklandi", "yasagi_kalkti", "girmek_istedi", "istek_geri_alindi", "istek_reddedildi", "adi_degisti"];
    for (const ne of turleri) for (const [yapan, kim] of [["Elif", "Can"], ["Elif", "Ben"], ["Ben", "Can"]]) {
      if (/olay\./.test(soyle(olay(ne, yapan, kim, "Yeni")))) eksik.push(`${ne} ${yapan}→${kim}`);
    }
    for (const ne of ["kuruldu", "oda_adi", "oda_konusu", "oda_resmi", "sifreleme", "sabitlendi"]) for (const yapan of ["Elif", "Ben"]) for (const deger of ["x", null]) {
      if (/olay\./.test(soyle(olay(ne, yapan, null, deger)))) eksik.push(`${ne} ${yapan} ${deger}`);
    }
    for (const k of ["acik", "alan", "davet", "istek", "diger"]) if (/olay\./.test(soyle(olay("katilma_kurali", "Elif", null, k)))) eksik.push(k);
    for (const k of ["herkes", "uyeler", "davet", "katilim", "diger"]) if (/olay\./.test(soyle(olay("gecmis_kurali", "Elif", null, k)))) eksik.push(k);
    assert.deepEqual(eksik, []);
    assert.deepEqual(Object.keys(trOda).filter((k) => !(k in enOda)), []);
    // Same blanks in both languages · İki dilde de aynı boşluklar
    const bosluklar = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
    const farkli = Object.keys(trOda).filter((k) => bosluklar(trOda[k]).replace("{kimi}", "{kim}") !== bosluklar(enOda[k]));
    assert.deepEqual(farkli, []);
  });
}
