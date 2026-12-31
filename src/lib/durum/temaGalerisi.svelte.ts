// The gallery of themes (ekranlar/Temalar.svelte): whether it stands, and which theme's card it opened with. It lies over the page it was opened from,
// so back leads there again.
// Tema galerisi (ekranlar/Temalar.svelte): duruyor mu, hangi temanın kartıyla açıldı. Açıldığı sayfanın üstünde durur; geri, yine oraya döner.
import type { MagazaTemasi } from "../ayarDosyasi/sema";
import { gezinme } from "./gezinme.svelte";

class TemaGalerisiDurumu {
  acik = $state(false);
  ilk = $state<string | null>(null);
  /** Files the person opened; they stay in the gallery while the app is open · Kişinin açtığı dosyalar; uygulama açık kaldıkça galeride durur */
  eldekiler = $state.raw<MagazaTemasi[]>([]);
  #katman = 0;

  ac(ilk: string | null = null) {
    this.ilk = ilk;
    if (this.acik) return;
    this.acik = true;
    this.#katman = gezinme.katmanAc(() => {
      this.#katman = 0;
      this.acik = false;
    });
  }
  kapat() {
    this.acik = false;
    if (!this.#katman) return;
    const k = this.#katman;
    this.#katman = 0;
    gezinme.katmanBirak(k);
  }
}
export const temaGalerisi = new TemaGalerisiDurumu();
