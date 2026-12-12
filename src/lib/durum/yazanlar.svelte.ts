// Client-wide typing state (roomId -> typing users, me excluded). Subscribes once to `yaziyor-guncellendi`
// so both the chat list (`SohbetSatiri`) and the open room (`zaman.svelte.ts` / `Oda.svelte`) read from one source.
// İstemci genelinde yazıyor durumu (odaId -> yazan kişiler, ben hariç). `yaziyor-guncellendi` olayına tek kez abone olur;
// hem sohbet listesi (`SohbetSatiri`) hem açık oda (`zaman.svelte.ts` / `Oda.svelte`) tek kaynaktan okur.
import { yaziyorGuncellendi } from "../api/olaylar";
import type { KisiBilgisi } from "../api/tipler";
import { t } from "../i18n";

const BOS: KisiBilgisi[] = [];

class Yazanlar {
  // Per-room typing lists: fine-grained reactive by roomId so typing in one chat never re-renders unrelated chat rows.
  // Oda başına yazan listeleri: odaId bazında ince taneli reaktif; bir sohbette yazılması ilgisiz satırları yeniden çizmez.
  #harita = $state<Record<string, KisiBilgisi[]>>({});
  #dinleyici: Promise<void> | null = null;

  /** Registers the single global Tauri listener for `yaziyor-guncellendi` (idempotent). · `yaziyor-guncellendi` için tek küresel Tauri dinleyicisini kurar (tekrar çağrılabilir). */
  baslat(): Promise<void> {
    if (!this.#dinleyici) {
      this.#dinleyici = yaziyorGuncellendi((g) => {
        this.guncelle(g.odaId, g.kisiler);
      })
        .then(() => {})
        .catch((e) => {
          this.#dinleyici = null;
          throw e;
        });
    }
    return this.#dinleyici;
  }

  /** Updates one room's typing list (used by the event listener and showcase). · Bir odanın yazanlar listesini günceller (olay dinleyicisi ve vitrin kullanır). */
  guncelle(odaId: string, kisiler: KisiBilgisi[]) {
    if (kisiler.length === 0) {
      if (odaId in this.#harita) delete this.#harita[odaId];
    } else {
      this.#harita[odaId] = kisiler;
    }
  }

  /** Returns the people currently typing in `odaId` (starts the listener lazily on first read). · `odaId` odasında şu an yazanları döndürür (ilk okumada dinleyiciyi başlatır). */
  al(odaId: string): KisiBilgisi[] {
    void this.baslat();
    return this.#harita[odaId] ?? BOS;
  }

  /** Clears all cached typing lists (call on logout / account switch). · Tüm yazanlar kayıtlarını temizler (çıkış / hesap değişiminde çağır). */
  temizle() {
    for (const id of Object.keys(this.#harita)) delete this.#harita[id];
  }
}

export const yazanlar = new Yazanlar();

/** Formats who is typing: short `"yazıyor…"` for DM chat-list rows, named forms everywhere else.
 *  Kimin yazdığını biçimlendirir: DM sohbet listesi satırlarında kısa `"yazıyor…"`, diğer her yerde adlarla. */
export function yazanMetniKur(kisiler: readonly KisiBilgisi[], kisa = false): string {
  if (kisiler.length === 0) return "";
  if (kisa) return t("yaziyor.kisa");
  if (kisiler.length === 1) return t("yaziyor.bir", { ad: kisiler[0].ad });
  if (kisiler.length === 2) return t("yaziyor.iki", { a: kisiler[0].ad, b: kisiler[1].ad });
  return t("yaziyor.cok", { n: kisiler.length });
}
