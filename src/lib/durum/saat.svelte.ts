// The hour on the device's clock, for whatever changes with the time of day. Looked at once a minute and when the app comes back into view (a
// sleeping computer stops timers), and only while something on screen asks for it.
// Cihazın saatine göre şu anki saat; günün vaktiyle değişen her şey için. Dakikada bir ve uygulama yeniden görününce bakılır (uyuyan
// bilgisayarda zamanlayıcılar durur), o da yalnızca ekranda soran biri varken.
import { createSubscriber } from "svelte/reactivity";

class Saat {
  /** Set by the demo page only · Yalnızca deneme sayfası verir */
  deneme: number | null = null;
  #izle = createSubscriber((yenile) => {
    let son = new Date().getHours();
    const bak = () => {
      const simdi = new Date().getHours();
      if (simdi !== son) (son = simdi), yenile();
    };
    const z = setInterval(bak, 60_000);
    document.addEventListener("visibilitychange", bak);
    return () => {
      clearInterval(z);
      document.removeEventListener("visibilitychange", bak);
    };
  });
  get simdi(): number {
    this.#izle();
    return this.deneme ?? new Date().getHours();
  }
}
export const saat = new Saat();
