// Address of a received video or sound for the players. Everywhere but on Linux it is the `medya` address pictures use; WebKitGTK's player
// does not open that one, so there Rust hands out the files on this computer over http (why, and who can reach it: medya_sunucu.rs).
// Gelen bir videonun ya da sesin oynatıcılar için adresi. Linux dışında her yerde resimlerin kullandığı `medya` adresidir; WebKitGTK'nın
// oynatıcısı onu açmaz, bu yüzden orada dosyaları Rust bu bilgisayar içinde http ile verir (nedeni, kimin ulaşabildiği: medya_sunucu.rs).
import { medyaSunucusu } from "../api/komutlar";
import { medyaUrl, OZEL_SUNUM } from "./url";

let kok = $state<string | null>(null);

export const calmaUrl = (id: string): string => (kok ? `${kok}/m/${id}` : medyaUrl(id));

/** Once, at start; rows drawn before the answer follow it by themselves. · Bir kez, açılışta; yanıttan önce çizilen satırlar kendiliğinden uyar. */
export async function calmaHazirla(): Promise<void> {
  if (OZEL_SUNUM) return;
  kok = await medyaSunucusu().catch(() => null);
}
