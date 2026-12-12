// Showcase mock additions for Task E: vertical (9:16), square (1:1) and dimensionless video/photo samples for `/?vitrin&medya`.
// Wired into `src/vitrin/kur.ts` by the integrator so parallel tasks never collide on `kur.ts`.
// Görev E için vitrin sahte veri eklentileri: `/?vitrin&medya` için dikey (9:16), kare (1:1) ve boyutsuz video/foto örnekleri.
// Paralel görevler `kur.ts` üzerinde çakışmasın diye birleştirici tarafından `kur.ts`'e bağlanır.
import type { ZamanOgesi } from "../lib/api/tipler";
import type { VitrinVerisi } from "./veri";

const DK = 60_000;

/**
 * Appends vertical, square, and metadata-less video/photo samples to the first showcase room when `?medya` is present.
 * Existing `src/vitrin/medya/m/*` assets are reused so every sample loads cleanly without extra binary files.
 * `?medya` parametresi varken ilk vitrin odasına dikey, kare ve üstverisiz video/foto örnekleri ekler.
 * Ek ikili dosya gerektirmeden her örneğin temiz yüklenmesi için mevcut `src/vitrin/medya/m/*` varlıkları yeniden kullanılır.
 */
export function ekMedyaVeriHazirla(veri: VitrinVerisi): void {
  if (typeof location === "undefined" || !new URLSearchParams(location.search).has("medya")) return;
  const [odaId] = Object.keys(veri.zamanlar);
  const liste = odaId ? veri.zamanlar[odaId] : undefined;
  const ornek = liste?.[liste.length - 1];
  if (!liste || !ornek) return;

  const tabanZaman = ornek.zaman + 10 * DK;
  const ekle = (ek: Partial<ZamanOgesi> & { id: string; tur: "resim" | "video"; medya: NonNullable<ZamanOgesi["medya"]> }, sira: number) => {
    liste.push({
      ...ornek,
      olayId: ek.id,
      metin: "",
      html: null,
      zaman: tabanZaman + (sira + 1) * DK,
      tepkiler: [],
      yanit: null,
      okuyanlar: [],
      ...ek,
    });
  };

  // Vertical 9:16 photo (explicit info.w/h) · Dikey 9:16 fotoğraf (açık info.w/h ile)
  ekle(
    {
      id: "$medya-dikey-foto",
      tur: "resim",
      metin: "Dikey fotoğraf (9:16)",
      medya: {
        tur: "resim",
        kaynakId: "uzun.png",
        kucukId: null,
        genislik: 900,
        yukseklik: 1600,
        sureMs: null,
        boyut: 148_000,
        dosyaAdi: "dikey-foto.png",
        mime: "image/png",
        ilerleme: null,
      },
    },
    0,
  );

  // Square 1:1 photo (matches kucuk.png's 1:1 natural aspect ratio so it renders as a 340px square card)
  // Kare 1:1 fotoğraf (kucuk.png'nin 1:1 doğal oranıyla eşleşir; 340px kare kart olarak çizilir)
  ekle(
    {
      id: "$medya-kare-foto",
      tur: "resim",
      metin: "Kare fotoğraf (1:1)",
      medya: {
        tur: "resim",
        kaynakId: "kucuk.png",
        kucukId: null,
        genislik: 800,
        yukseklik: 800,
        sureMs: null,
        boyut: 92_000,
        dosyaAdi: "kare-foto.png",
        mime: "image/png",
        ilerleme: null,
      },
    },
    1,
  );

  // Vertical 9:16 video (tests height cap, proportional width, narrow ⋮ menu, volume & ±10s double-tap)
  // Dikey 9:16 video (yükseklik sınırı, orantılı genişlik, dar ⋮ menü, ses ve ±10 sn çift dokunuşu sınar)
  ekle(
    {
      id: "$medya-dikey-video",
      tur: "video",
      metin: "Dikey video (9:16)",
      medya: {
        tur: "video",
        kaynakId: "ornek.webm",
        kucukId: "uzun.png",
        genislik: 360,
        yukseklik: 640,
        sureMs: 8000,
        boyut: 261_424,
        dosyaAdi: "dikey-video.webm",
        mime: "video/webm",
        ilerleme: null,
      },
    },
    2,
  );

  // Square 1:1 video (tests 340px square sizing and direct download button)
  // Kare 1:1 video (340px kare boyutlandırma ve doğrudan indir düğmesini sınar)
  ekle(
    {
      id: "$medya-kare-video",
      tur: "video",
      metin: "Kare video (1:1)",
      medya: {
        tur: "video",
        kaynakId: "ornek.webm",
        kucukId: "kucuk.png",
        genislik: 480,
        yukseklik: 480,
        sureMs: 8000,
        boyut: 261_424,
        dosyaAdi: "kare-video.webm",
        mime: "video/webm",
        ilerleme: null,
      },
    },
    3,
  );

  // Dimensionless video (tests 16:9 placeholder -> single loadedmetadata dimension update)
  // Boyutsuz video (16:9 yer tutucu -> tek seferlik loadedmetadata boyut güncellemesini sınar)
  ekle(
    {
      id: "$medya-boyutsuz-video",
      tur: "video",
      metin: "Üstverisiz video (loadedmetadata)",
      medya: {
        tur: "video",
        kaynakId: "ornek.webm",
        kucukId: null,
        genislik: null,
        yukseklik: null,
        sureMs: 8000,
        boyut: 261_424,
        dosyaAdi: "boyutsuz-video.webm",
        mime: "video/webm",
        ilerleme: null,
      },
    },
    4,
  );
}
