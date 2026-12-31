// The user's own search (Ben › Sohbet › Gelişmiş). Off by default: then the search is one plain list, nothing to pick.
// Kullanıcının kendi araması (Ben › Sohbet › Gelişmiş). Varsayılan kapalıdır: o zaman arama tek sade listedir, seçilecek bir şey yoktur.
import { duzenOku, tasi, varsayilanDuzen, type Bolum, type Suzgec } from "../aramaDuzeni";
import { donanim } from "./donanim.svelte";

const ANAHTAR = "rubychat.aramaDuzeni";
const oku = () => {
  try {
    return duzenOku(localStorage.getItem(ANAHTAR));
  } catch {
    return varsayilanDuzen();
  }
};

class AramaDuzeniDurumu {
  #d = $state(oku());

  /** Only where its settings are shown, too: a phone always has the plain search · Yalnızca ayarının da göründüğü yerde: telefonda arama hep sadedir */
  acik = $derived(this.#d.acik && donanim.var);
  suzgecler = $derived(this.#d.suzgec.sira);
  bolumler = $derived(this.#d.bolum.sira);
  ilk = $derived(this.acik ? this.#d.ilk : varsayilanDuzen().ilk);
  /** Filter buttons on screen; only "All" left means no buttons · Ekrandaki süzgeç düğmeleri; yalnızca "Tümü" kaldıysa düğme yok */
  gorunenSuzgec = $derived(this.acik ? this.#d.suzgec.sira.filter((x) => !this.#d.suzgec.gizli.includes(x)) : []);
  gorunenBolum = $derived(this.acik ? this.#d.bolum.sira.filter((x) => !this.#d.bolum.gizli.includes(x)) : varsayilanDuzen().bolum.sira);
  /** Changed from how it came · Geldiği hâlden değiştirilmiş */
  degisik = $derived(JSON.stringify({ ...this.#d, acik: false }) !== JSON.stringify(varsayilanDuzen()));

  #kaydet() {
    try {
      localStorage.setItem(ANAHTAR, JSON.stringify($state.snapshot(this.#d)));
    } catch {
      /* not persisted; still applies for this session · saklanamadı; bu oturum için yine geçerli */
    }
  }
  acikYaz(v: boolean) {
    this.#d.acik = v;
    this.#kaydet();
  }
  ilkYaz(n: number) {
    this.#d.ilk = n;
    this.#kaydet();
  }
  gizliMi(tur: "suzgec" | "bolum", id: string): boolean {
    return (this.#d[tur].gizli as string[]).includes(id);
  }
  goster(tur: "suzgec" | "bolum", id: Suzgec | Bolum, goster: boolean) {
    const l = this.#d[tur] as { gizli: string[] };
    l.gizli = [...l.gizli.filter((x) => x !== id), ...(goster ? [] : [id])];
    this.#kaydet();
  }
  tasi(tur: "suzgec" | "bolum", id: Suzgec | Bolum, yon: -1 | 1, gosterilen: string[]) {
    const l = this.#d[tur] as { sira: string[] };
    l.sira = tasi(l.sira, id, yon, gosterilen);
    this.#kaydet();
  }
  sifirla() {
    this.#d = { ...varsayilanDuzen(), acik: this.#d.acik };
    this.#kaydet();
  }
}
export const aramaDuzeni = new AramaDuzeniDurumu();
