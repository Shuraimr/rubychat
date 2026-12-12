// English strings for Privacy settings and smart media compression (exact key parity with tr-gizlilik.ts).
// Gizlilik ayarları ve akıllı medya sıkıştırma için İngilizce metinler (tr-gizlilik.ts ile birebir aynı anahtarlar).
import type { trGizlilik } from "./tr-gizlilik";

export const enGizlilik: Record<keyof typeof trGizlilik, string> = {
  // Settings entry & page header · Ayar satırı ve sayfa başlığı
  "gizlilik.baslik": "Privacy",
  "gizlilik.benAlt": "Metadata, read receipts, typing and presence",
  "gizlilik.bolumMedya": "Media and files",
  "gizlilik.bolumEtkinlik": "Activity and status",

  // Media & file privacy toggles · Medya ve dosya gizliliği anahtarları
  "gizlilik.ustveriSil": "Strip file metadata",
  "gizlilik.ustveriSilAlt": "Removes location, device model and capture date from photos and videos. Unsupported formats (such as HEIC) can't be stripped; you'll be asked before sending.",
  "gizlilik.dosyaAdiGizle": "Hide file names",
  "gizlilik.dosyaAdiGizleAlt": "Sends foto.jpg, video.mp4 or dosya.pdf instead of the original name. File extension and size are still visible.",

  // Activity & presence toggles · Etkinlik ve durum anahtarları
  "gizlilik.gizliOkundu": "Private read receipts",
  "gizlilik.gizliOkunduAlt": "Other members can't see what you've read. Your server still knows; you still see others' read receipts.",
  "gizlilik.yaziyorKapat": "Don't send typing notices",
  "gizlilik.yaziyorKapatAlt": "Stops sending typing indicators while you write. You still see when others type, and sent message timestamps remain visible.",
  "gizlilik.cevrimiciGizle": "Hide online status",
  "gizlilik.cevrimiciGizleAlt": "Reports your presence as offline and does not share last-seen times. Your server still sees connection times by protocol.",

  // Plain protocol note · Sade protokol notu
  "gizlilik.notBaslik": "What Matrix can see",
  "gizlilik.notMetin": "By protocol, your server sees who sends a message or file to which room, when, and its size. In end-to-end encrypted rooms, message content and file details are encrypted.",
};
