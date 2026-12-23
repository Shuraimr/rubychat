// English strings for the redesigned Explore showcase (exact key parity with tr-kesfet.ts).
// Yenilenen Keşfet vitrini için İngilizce metinler (tr-kesfet.ts ile birebir aynı anahtarlar).
import type { trKesfet } from "./tr-kesfet";

export const enKesfet: Record<keyof typeof trKesfet, string> = {
  // Showcase section headings and controls · Vitrin bölüm başlıkları ve denetimleri
  "kesfet.oneCikan": "Featured",
  "kesfet.populer": "Popular rooms",
  "kesfet.alanlarBolum": "Spaces",
  "kesfet.konular": "By topic",
  "kesfet.baskaSunucular": "Explore other servers",
  "kesfet.tumOdalar": "All rooms",
  "kesfet.filtrele": "Filter",
  "kesfet.konu": "Topic",
  "kesfet.digerOdalar": "More rooms",
  "kesfet.sonuclar": "Results",
  "kesfet.uzun": "Full descriptions",
  "kesfet.uzunAlt": "Larger text, not cut short",
  "kesfet.tumunuGor": "All ({n})",
  "kesfet.dahaAz": "Show less",
  "kesfet.suzgecKaldir": "Clear",
  "kesfet.sonucSayisi": "{n} rooms",
  "kesfet.yukleniyor": "Loading rooms…",
  "kesfet.dizinBosBaslik": "No public rooms here",
  "kesfet.baskaSunucuDene": "Try another server",
  "kesfet.aramaTemizle": "Clear search",

  // Server selector · Sunucu seçici
  "kesfet.sunucuSecBaslik": "Choose server",
  "kesfet.benimSunucum": "My server",
  "kesfet.genelDizin": "Public Matrix directory",
  "kesfet.sonSunucular": "Recently used",
  "kesfet.baskaSunucuEkle": "Another server…",
  "kesfet.sunucuGecersiz": "Enter a valid server name (e.g. matrix.org).",

  // Known public directory descriptions · Bilinen herkese açık dizin açıklamaları
  "kesfet.sunucuAciklama.matrix": "General communities and large rooms",
  "kesfet.sunucuAciklama.gnome": "GNOME desktop and apps",
  "kesfet.sunucuAciklama.kde": "KDE Plasma and free software",
  "kesfet.sunucuAciklama.mozilla": "Firefox, Rust and the open web",
  "kesfet.sunucuAciklama.fedora": "Fedora Linux community",

  // Client-side topic labels · İstemci tarafı konu etiketleri
  "kesfet.konu.yazilim": "Software",
  "kesfet.konu.linux": "Linux",
  "kesfet.konu.oyun": "Gaming",
  "kesfet.konu.muzik": "Music",
  "kesfet.konu.sanat": "Art & Design",
  "kesfet.konu.bilim": "Science",
  "kesfet.konu.fotograf": "Photography",
  "kesfet.konu.kitap": "Books",
  "kesfet.konu.spor": "Sports",
  "kesfet.konu.dil": "Languages",
  "kesfet.konu.yerel": "Local & Cities",

  // What a room or space says about itself
  "kesfet.aciklamaYok": "Its admin has not written a description yet.",
  "kesfet.kartOda": "A room on {sunucu}",
  "kesfet.kartAlan": "A space on {sunucu}",
  "kesfet.girisAcik": "Anyone can join",
  "kesfet.girisIstek": "You send a request first",
  "kesfet.girisDavet": "By invitation only",
  "kesfet.gecmisAcik": "Past messages are open to read",
  "kesfet.gecmisKapali": "Past messages open once you join",
  "kesfet.benzer": "Similar rooms",
  "kesfet.icindekiler": "Rooms inside",
  "kesfet.dahaOda": "and {n} more rooms",
  "kesfet.aciklamaEkle": "Add a description",
};
