// English strings: blocking people and reporting messages.
// İngilizce metinler: kişi engelleme ve mesaj şikâyeti.
import type { trEngel } from "./tr-engel";

export const enEngel: Record<keyof typeof trEngel, string> = {
  "engel.engelle": "Block",
  "engel.kaldir": "Unblock",
  "engel.sor": "Block {ad}?",
  "engel.sorAlt": "You will not see their messages or invitations on any of your devices. They are not told.",
  "engel.engellendi": "Blocked",
  "engel.kaldirildi": "Unblocked",
  "engel.baslik": "Blocked people",
  "engel.bos": "You have not blocked anybody",
  "engel.bosAlt": "To block someone, tap their name and open their profile.",
  "engel.yuklenemedi": "Could not load the list",
  "engel.onceKaldir": "You blocked this person. Unblock them before you write.",

  "sikayet.menu": "Report",
  "sikayet.baslik": "Report message",
  "sikayet.alt": "The administrators of {sunucu} see the message and your reason. It is not deleted by itself.",
  "sikayet.altSifreli": "This room is encrypted: the administrators of {sunucu} cannot read the message. Say briefly what is wrong.",
  "sikayet.neden": "Reason",
  "sikayet.nedenYer": "Spam, harassment, threats…",
  "sikayet.engelleDe": "Also block {ad}",
  "sikayet.gonder": "Report",
  "sikayet.gonderildi": "Report sent",
};
