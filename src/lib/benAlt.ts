// Which lazy screen a settings page is. Shared by the phone (Ben.svelte slides it over the list) and wide windows (App.svelte puts it on
// the right, beside the list).
// Bir ayar sayfasının hangi tembel ekran olduğu. Telefon (Ben.svelte onu listenin üstüne kaydırır) ve geniş pencere (App.svelte sağa,
// listenin yanına koyar) ortak kullanır.
import type { TembelAd } from "./tembel";

export const ALTLAR = ["gorunum", "sohbet", "aramaAyar", "bildirimler", "klavye", "gizlilik", "guncellemeler", "hakkinda", "profil", "hesap", "guvenlik"] as const satisfies readonly TembelAd[];

/** Anything unknown falls back to Güvenlik · Bilinmeyen her şey Güvenlik'e düşer */
export function altAd(ad: string | null): TembelAd {
  return (ALTLAR as readonly string[]).includes(ad ?? "") ? (ad as TembelAd) : "guvenlik";
}
