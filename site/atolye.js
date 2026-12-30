// The page for making a theme: start from one, change its colours, take it along or send it in. Nothing leaves the browser until a button says so.
// Tema yapma sayfası: birinden başla, renklerini değiştir, al ya da gönder. Bir düğmeye basılmadan tarayıcıdan hiçbir şey çıkmaz.
import { manzara, oge, parcaciklar, pencere } from "./cizim.js";
import { $, ADRES, baslat, dosyaAc, dosyaAdi, dosyaMetni, kod, kok, kopyala, M, ozgun, renkSec, secili, soyle, vaktiIlerlet, VAKITLER } from "./palet.js";
import { RENK, ustRenk, zorOkunan } from "./tema.js";

// The form is .github/ISSUE_TEMPLATE/tema.yml · Form: .github/ISSUE_TEMPLATE/tema.yml
const ISTEK = "https://github.com/Shuraimr/rubychat/issues/new?template=tema.yml&baglanti=";

$(".gok").onclick = () => (vaktiIlerlet(), aynayiCiz());

$("#renkler").append(...Object.keys(RENK).map((ad) => {
  const giris = oge("input", { type: "color" });
  giris.setAttribute("aria-label", M.renk[ad]);
  giris.oninput = () => renkSec(ad, giris.value);
  const kutu = oge("label", { className: "renk" }, giris, M.renk[ad]);
  kutu.dataset.renk = ad;
  return kutu;
}));

/** The sample window in front of the theme's own scenery · Örnek pencere, temanın kendi manzarasının önünde */
function aynayiCiz() {
  const m = secili.manzara;
  $("#ayna").replaceChildren(...(m ? manzara({ ...m, kenar: [] }, VAKITLER.indexOf(kok.dataset.vakit)) : []), oge("span", { className: "sahne-yer" }), parcaciklar(secili), pencere(secili, M.ornek));
}
function goster() {
  for (const ad of Object.keys(RENK)) {
    const kutu = $(`[data-renk="${ad}"]`);
    kutu.style.background = secili.renk[ad];
    kutu.style.color = ustRenk(secili.renk[ad]);
    kutu.querySelector("input").value = secili.renk[ad].toLowerCase();
  }
  $("#tema-gonder").href = `${ISTEK}${encodeURIComponent(`${ADRES}#tema=${kod()}`)}`;
  aynayiCiz();
}

async function ac(dosya) {
  // A theme of the store is under 60 KB; anything far beyond that is not one · Mağazadaki bir tema 60 KB'ın altındadır; çok üstü tema değildir
  const oldu = dosya && dosya.size < 400_000 && dosyaAc(dosya.name.replace(/\.toml$/i, ""), await dosya.text());
  soyle(oldu ? M.dosyaAcildi : M.dosyaBozuk);
}
const girdi = $("#dosya-gir"), birak = $("#birak");
$("#dosya-sec").onclick = () => girdi.click();
girdi.onchange = () => { if (girdi.files[0]) ac(girdi.files[0]); girdi.value = ""; };
// Dropping works anywhere on the page: missing the box must not open the file instead of the page · Sayfanın her yerine bırakılabilir: kutuyu ıskalamak sayfanın yerine dosyayı açmasın
addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) (e.preventDefault(), birak.toggleAttribute("data-ustunde", true)); });
addEventListener("dragleave", (e) => { if (!e.relatedTarget) birak.removeAttribute("data-ustunde"); });
addEventListener("drop", (e) => {
  if (!e.dataTransfer?.files.length) return;
  e.preventDefault();
  birak.removeAttribute("data-ustunde");
  ac(e.dataTransfer.files[0]);
});

$("#dosya-indir").onclick = () => {
  const adres = URL.createObjectURL(new Blob([dosyaMetni()], { type: "application/toml" }));
  oge("a", { href: adres, download: `${dosyaAdi()}.toml` }).click();
  setTimeout(() => URL.revokeObjectURL(adres), 1000);
};
// The link opens the first page, in the reader's own language · Bağlantı ilk sayfayı, okurun kendi dilinde açar
$("#tema-paylas").onclick = () => kopyala(`${new URL(M.enBas, location.href)}#tema=${kod()}`, M.baglantiKopyalandi);
// Only a theme of one's own, and only one that can be read · Yalnızca kişinin kendi teması, o da okunabiliyorsa
$("#tema-gonder").onclick = (e) => {
  const zor = zorOkunan(secili.renk);
  const engel = ozgun ? M.onceDegistir : zor && M.zorOkunur.replace("{ne}", M.renk[zor[0]]).replace("{zemin}", M.renk[zor[1]]);
  if (engel) (e.preventDefault(), soyle(engel));
};
await baslat(goster);
