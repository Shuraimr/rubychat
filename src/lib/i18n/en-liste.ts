// English strings: chat list sorting and folder editor sections (exact key parity with tr-liste.ts).
// İngilizce metinler (tr-liste.ts ile birebir aynı anahtarlar).
import type { trListe } from "./tr-liste";

export const enListe: Record<keyof typeof trListe, string> = {
  "liste.siralama": "Sort by",
  "liste.siraSon": "Latest",
  "liste.siraAd": "A–Z",
  "liste.siraOkunmamis": "Unread",
  "liste.siraSonAlt": "Chats with the newest messages stay on top.",
  "liste.siraAdAlt": "Chats are ordered alphabetically (A–Z).",
  "liste.siraOkunmamisAlt": "Unread chats stay on top, each group ordered by latest message.",
  "liste.klasorler": "Folders",
  "liste.sifreliMesaj": "Encrypted message",
  "liste.sen": "You",
  "liste.sessiz": "Muted",
  "liste.gonderiliyor": "Sending",
  "liste.gonderilemedi": "Not sent",
  "liste.isaretli": "Marked as unread",
  "liste.okunmadiYap": "Mark as unread",
  "liste.sessizeAl": "Mute",
  "liste.sesiAc": "Unmute",
};
