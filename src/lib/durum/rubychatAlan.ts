// Single source of truth for the official rubychat community Matrix space (used in Explore and Ben › About).
// Resmi rubychat topluluk Matrix alanı için tek tanım noktası (Keşfet ve Ben › Hakkında'da kullanılır).
import { alanlar } from "./alanlar.svelte";
import { odalar } from "./odalar.svelte";

export const RUBYCHAT_ALAN_ID = "!Clj948iPupQ3ExVC10OGOCQ2aNqDe14jgl73xwCK2OY";
export const RUBYCHAT_ALAN_AD = "rubychat";

/** Candidate `via` servers for joining the rubychat space: the user's own homeserver first, then matrix.org. */
/** rubychat alanına katılırken kullanılacak `via` sunucuları: önce kullanıcının kendi sunucusu, sonra matrix.org. */
export function rubychatVia(kullaniciId?: string | null): string[] {
  const benim = kullaniciId ? kullaniciId.split(":").slice(1).join(":") : "";
  return [...new Set([benim, "matrix.org"].filter(Boolean))];
}

/**
 * Whether the address really is a space. A plain room opened as a space shows an empty "no rooms here" page, so the answer comes from the
 * server (the room list, or the card's own look-up), never from the name of this file.
 * Adres gerçekten bir alan mı? Düz bir oda alan diye açılırsa "burada oda yok" yazan boş bir sayfa çıkar; bu yüzden cevap bu dosyanın
 * adından değil sunucudan gelir (oda listesi ya da kartın kendi sorgusu).
 */
export function rubychatAlanMi(): boolean {
  return odalar.liste.find((o) => o.id === RUBYCHAT_ALAN_ID)?.alan ?? alanlar.icerikler.get(RUBYCHAT_ALAN_ID)?.alan?.alan ?? false;
}

/** True when the current account is already a joined member of the rubychat space. */
/** Mevcut hesap rubychat alanının zaten katılmış bir üyesiyse true. */
export function rubychatUyeMi(): boolean {
  return (
    odalar.liste.some((o) => o.id === RUBYCHAT_ALAN_ID && !o.davet) ||
    (alanlar.grafik?.some((a) => a.id === RUBYCHAT_ALAN_ID) ?? false)
  );
}
