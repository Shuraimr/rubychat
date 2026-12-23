// Preview: notices. `&bildirim` lets a few messages and a mention arrive, `&guncelleme` offers a newer version (`=hata`: the check fails),
// `&paket=deb|rpm|appimage|kurucu|diger` as that kind of installation, `&kur=komutla|vazgecildi`: how installing it ends.
// Vitrin: bildirimler. `&bildirim` birkaç mesaj ve bir bahsetme getirir, `&guncelleme` daha yeni bir sürüm sunar (`=hata`: denetim başarısız olur),
// `&paket=deb|rpm|appimage|kurucu|diger` o kurulum türündeymiş gibi, `&kur=komutla|vazgecildi`: kurulumun nasıl biteceği.
import type { GuncellemeBilgisi, OdaListeFarki, PaketTuru, UygulamaIciBildirim, YayimlananSurum } from "../lib/api/tipler";
import type { VitrinVerisi } from "./veri";

const adres = new URLSearchParams(location.search);

const NOTLAR = "## Yenilikler\n- Odaya **katılanlar ve ayrılanlar** sohbette görünür\n- Eski mesajlar kaydırırken beklemeden gelir\n- Kısa adres: `#kitap-kulubu`\n\n## Düzeltmeler\n- Davet kabul edilince oda hemen açılır";

const KOMUTLAR: Partial<Record<PaketTuru, string>> = {
  flatpak: "flatpak remote-add --user --if-not-exists rubychat https://shuraimr.github.io/rubychat/rubychat.flatpakrepo && flatpak install --user --reinstall rubychat dev.rubyyard.rubychat",
  deb: "sudo apt install {dosya}",
  rpm: "sudo dnf install {dosya}",
};
const paket = (adres.get("paket") ?? "flatpak") as PaketTuru;

function surum(ad: string): YayimlananSurum {
  return { surum: ad, etiket: `v${ad}`, notlar: NOTLAR, tarih: "2026-12-20T10:00:00Z", sayfa: "https://github.com/Shuraimr/rubychat/releases", dosya: paket === "diger" ? null : { ad: `rubychat.${paket}`, url: "https://github.com/Shuraimr/rubychat/releases", boyut: 48_000_000, sha256: null } };
}

export async function vitrinGuncelleme(mevcut: string): Promise<GuncellemeBilgisi> {
  await new Promise((r) => setTimeout(r, 900));
  const kip = adres.get("guncelleme");
  if (kip === "hata") throw { tur: "ag", mesaj: "GitHub HTTP 503" };
  return { mevcut, yeni: kip === null ? null : surum(mevcut.replace(/\d+$/, (n) => String(+n + 1))), kurulu: surum(mevcut), paket, komut: KOMUTLAR[paket] ?? null };
}

export async function vitrinKurulum(ilerlemeli: boolean, bildir: (yuzde: number) => void): Promise<string> {
  for (let y = 0; y <= 100; y += 20) {
    if (ilerlemeli) bildir(y);
    await new Promise((r) => setTimeout(r, 400));
  }
  return adres.get("kur") ?? "tamam";
}

/** Each message comes the way the backend sends it: the notice first, the list's new count a moment later. · Her mesaj arka ucun yolladığı gibi gelir: önce bildirim, az sonra listedeki yeni sayı. */
export function bildirimYolla(veri: VitrinVerisi, bildir: (b: UygulamaIciBildirim) => void, fark: (f: OdaListeFarki) => void) {
  if (!adres.has("bildirim")) return;
  const kisi = veri.odalar.find((o) => o.dm && !o.davet);
  const grup = veri.odalar.find((o) => !o.dm && !o.davet && !o.alan);
  const gelenler = [
    ...(kisi ? ["Akşam geliyor musun?", "Biletleri aldım bile", "7'de kapıda buluşalım. Salon değişmiş, artık üst kattaki büyük salondayız; girişte biletleri soruyorlarmış, telefonun şarjı bitmesin.\n\nBir de Ece gelirse ona da yer ayırdım, erken çıkarsan haber ver."].map((metin) => ({ oda: kisi, kim: kisi.ad, metin, bahsetme: false })) : []),
    ...(grup ? [{ oda: grup, kim: "Mert", metin: "@Sen bu hafta sıra sende", bahsetme: true }] : []),
  ];
  gelenler.forEach(({ oda, kim, metin, bahsetme }, i) =>
    setTimeout(() => {
      bildir({ odaId: oda.id, odaAd: oda.ad, gonderenAd: kim, metin, avatarMxc: oda.avatarMxc, arama: false, istek: false, bahsetme });
      const yeni = { ...veri.odalar.find((o) => o.id === oda.id)!, sonMesaj: metin, sonZaman: Date.now(), sonBenden: false };
      yeni.okunmamis += 1;
      if (bahsetme) yeni.bahsedilme += 1;
      veri.odalar = veri.odalar.map((o) => (o.id === oda.id ? yeni : o));
      setTimeout(() => fark({ guncellenen: [{ ...yeni }], silinen: [] }), 120);
    }, 2500 + i * 500),
  );
}
