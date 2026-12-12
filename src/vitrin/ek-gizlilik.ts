// Showcase ("vitrin") IPC mock handlers for Task H (privacy settings & smart media compression).
// Wired into src/vitrin/kur.ts by the integrator so parallel tasks never collide on kur.ts.
// Görev H (gizlilik ayarları ve akıllı medya sıkıştırma) için vitrin IPC taklit işleyicileri.
// Paralel görevler kur.ts üzerinde çakışmasın diye kur.ts içine bağlama sırasında eklenir.
import type { AkilliVideoIstegi, AkilliVideoSonucu, GizlilikAyarlari } from "../lib/api/tipler";

/** Default simulated homeserver upload limit in showcase mode (50 MiB). · Vitrin kipinde örnek sunucu yükleme sınırı (50 MiB). */
const VITRIN_YUKLEME_SINIRI = 50 * 1024 * 1024;

let sonGizlilik: GizlilikAyarlari = {
  gizliOkundu: false,
  yaziyorKapat: false,
  cevrimiciGizle: false,
};

/**
 * Handles Task H commands inside `kur.ts`'s `isleyici`. Returns `undefined` when the command belongs elsewhere.
 * `kur.ts` içindeki `isleyici`'de Görev H komutlarını yanıtlar. Komut başka bir özelliğe aitse `undefined` döner.
 */
export function ekGizlilikKomut(komut: string, arg: Record<string, unknown>): { yakalandi: true; sonuc: unknown } | { yakalandi: false } {
  switch (komut) {
    case "gizlilik_ayarla": {
      const a = arg.ayar as Partial<GizlilikAyarlari> | undefined;
      if (a) {
        sonGizlilik = {
          gizliOkundu: Boolean(a.gizliOkundu),
          yaziyorKapat: Boolean(a.yaziyorKapat),
          cevrimiciGizle: Boolean(a.cevrimiciGizle),
        };
      }
      return { yakalandi: true, sonuc: null };
    }
    case "yukleme_siniri":
      return { yakalandi: true, sonuc: VITRIN_YUKLEME_SINIRI };
    case "video_akilli_sikistir": {
      const istek = arg.istek as AkilliVideoIstegi | undefined;
      const sonuc: AkilliVideoSonucu = {
        kimlik: istek?.kimlik ?? "vitrin-video.mp4",
        boyut: Math.min(istek?.maksBoyut ?? VITRIN_YUKLEME_SINIRI, 4_200_000),
        genislik: istek?.yukseklik ? Math.round((istek.yukseklik * 16) / 9) : 1280,
        yukseklik: istek?.yukseklik || 720,
        sureMs: Math.max(1000, (istek?.bitisMs || 15_000) - (istek?.baslaMs || 0)),
        mime: "video/mp4",
        kodlayiciYok: false,
        ustveriSilinemedi: false,
      };
      return { yakalandi: true, sonuc };
    }
    default:
      return { yakalandi: false };
  }
}

export function ekGizlilikDurum(): GizlilikAyarlari {
  return { ...sonGizlilik };
}
