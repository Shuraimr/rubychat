// The one open file view (DosyaBakisi.svelte, drawn by App). · Açık olan tek dosya görünümü (DosyaBakisi.svelte, App çizer).
import type { Kaynak } from "./kaynak";

class DosyaBakisi {
  kaynak = $state.raw<Kaynak | null>(null);
  ac(k: Kaynak) {
    this.kaynak = k;
  }
  kapat() {
    this.kaynak = null;
  }
}
export const dosyaBakisi = new DosyaBakisi();
