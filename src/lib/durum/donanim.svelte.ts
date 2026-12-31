// Is there a keyboard or a mouse? A phone has neither, a tablet once one is attached. What only makes sense with them (the launcher's own settings,
// shortcut keys and the hints about them) stays away until then (user, 2026-12-31).
// Klavye ya da fare var mı? Telefonda ikisi de yok, tablette takılınca olur. Yalnızca onlarla anlamı olan şeyler (launcher'ın kendi ayarları,
// kısayol tuşları ve ipuçları) o zamana dek ortada durmaz (kullanıcı, 2026-12-31).
const fare = window.matchMedia("(any-hover: hover) and (any-pointer: fine)");

class Donanim {
  #fare = $state(fare.matches);
  #klavye = $state(false);
  var = $derived(this.#fare || this.#klavye);

  constructor() {
    fare.addEventListener("change", (e) => (this.#fare = e.matches));
    // A real key names itself; the one on the screen sends no `code` · Gerçek tuş adını söyler; ekrandaki klavye `code` göndermez
    const tus = (e: KeyboardEvent) => {
      if (!e.isTrusted || !/^(Key|Digit|Arrow|Tab|Escape|Control|Alt)/.test(e.code)) return;
      this.#klavye = true;
      window.removeEventListener("keydown", tus, true);
    };
    if (!fare.matches) window.addEventListener("keydown", tus, true);
    $effect.root(() => {
      $effect(() => {
        document.documentElement.toggleAttribute("data-klavyesiz", !this.var);
      });
    });
  }
}
export const donanim = new Donanim();
