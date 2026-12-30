// The account page's addresses, and what an unknown request is called · Hesap sayfasının adresleri ve tanınmayan isteğin adı
import assert from "node:assert/strict";

export default async (t, yukle) => {
  const { hesapSayfasi, oturumKapatmaSayfasi } = await yukle("/src/lib/hesapSayfasi.ts");
  const { hataCoz } = await yukle("/src/lib/bilesenler/BosDurum.svelte");
  const b = (hesapUrl, ...eylemler) => ({ hesapUrl, eylemler });
  const yeni = b("https://hesap.ornek/account/", "org.matrix.devices_list", "org.matrix.device_delete", "org.matrix.session_end");

  await t.test("tek oturum doğru cihazla açılır", () => {
    assert.equal(oturumKapatmaSayfasi(yeni, "AB CD"), "https://hesap.ornek/account/?action=org.matrix.device_delete&device_id=AB%20CD");
    assert.equal(oturumKapatmaSayfasi(b("https://o/?dil=tr", "org.matrix.session_end"), "X"), "https://o/?dil=tr&action=org.matrix.session_end&device_id=X");
  });
  await t.test("tek oturumu açamayan sunucuda liste açılır", () => {
    assert.equal(oturumKapatmaSayfasi(b("https://o/", "org.matrix.sessions_list"), "X"), "https://o/?action=org.matrix.sessions_list");
  });
  await t.test("hesap sayfası yoksa adres de yok", () => {
    assert.equal(oturumKapatmaSayfasi(b(null), "X"), null);
    assert.equal(hesapSayfasi(null, "org.matrix.profile"), null);
  });
  await t.test("tanınmayan istek 'oda bulunamadı' sayılmaz", () => {
    const e = hataCoz({ tur: "matrix", mesaj: "[404 / M_UNRECOGNIZED] Unrecognized request" });
    assert.equal(e.metin, "Sunucun bunu uygulamadan yapmayı desteklemiyor.");
    assert.equal(hataCoz({ tur: "matrix", mesaj: "[404 / M_NOT_FOUND] Room not found" }).metin, "İstenen oda ya da kişi bulunamadı. Adresi kontrol et.");
  });
};
