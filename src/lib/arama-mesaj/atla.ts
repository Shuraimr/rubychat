// "Take me to that message in the open room": reply quotes, the pinned bar, search results and links all come through here. The store finds the
// message (or has its place in the history opened) and the list puts it in the middle of the screen (cizelge.svelte.ts).
// "Beni açık odadaki o mesaja götür": yanıt alıntıları, sabit çubuğu, arama sonuçları ve bağlantılar hep buradan geçer. Depo mesajı bulur (ya da
// geçmişteki yerini açtırır), liste onu ekranın ortasına koyar (cizelge.svelte.ts).
import { bildirim } from "../durum/bildirim.svelte";
import { zaman } from "../durum/zaman.svelte";
import { t } from "../i18n";
import { konumKaydet } from "../klavyeKisayol.svelte";

/** Returns whether the message was found · Mesajın bulunup bulunmadığını döndürür */
export async function mesajaGit(odaId: string, olayId: string, kaydet = true): Promise<boolean> {
  if (kaydet) konumKaydet(odaId, olayId);
  // Something old has to come from the server: say so if it takes a moment. · Eski bir şey sunucudan gelmeli: biraz sürerse söyle.
  let soylendi = false;
  const z = setTimeout(() => {
    soylendi = true;
    bildirim.goster(t("mesajAra.gidiliyor"), 20_000);
  }, 500);
  let bulundu = false;
  let hata = false;
  try {
    bulundu = await zaman.yereGit(olayId);
  } catch (e) {
    console.error(e);
    hata = true;
  }
  clearTimeout(z);
  if (!bulundu) bildirim.goster(t(hata ? "mesajAra.gidilemedi" : "mesajAra.bulunamadi"), 4000, { tur: "hata" });
  else if (soylendi) bildirim.kapat();
  return bulundu;
}
