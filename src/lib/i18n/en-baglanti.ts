// Matrix link handling strings (matrix.to and matrix: URIs) · Matrix bağlantıları metinleri (matrix.to ve matrix: adresleri)
import type { trBaglanti } from "./tr-baglanti";

export const enBaglanti: Record<keyof typeof trBaglanti, string> = {
  "matrisBaglanti.acilamadi": "Couldn't open this link",
  "matrisBaglanti.yukleniyor": "Loading room details…",
  "matrisBaglanti.onizlemeYok": "This server doesn't share a preview for this room.",
  "matrisBaglanti.yok": "There is no room at this address. Check the spelling.",
  "matrisBaglanti.yokBaslik": "No such room",
  "matrisBaglanti.yokAlt": "The address may be mistyped or no longer in use.",
  "matrisBaglanti.sorulamadi": "Couldn't look up the room",
  "matrisBaglanti.paletAc": "Open link",
  "matrisBaglanti.ayarBaslik": "Open matrix.to links in rubychat",
};
