// URLs of the Rust `medya` scheme for message media: `medya://localhost/m/<id>` (Android/Windows: `http://medya.localhost/m/<id>`).
// The id comes from `ZamanOgesi.medya.kaynakId` / `kucukId`; Rust decrypts encrypted media on the fly.
// Mesaj medyası için Rust `medya` şemasının adresleri: `medya://localhost/m/<id>` (Android/Windows: `http://medya.localhost/m/<id>`).
// Kimlik `ZamanOgesi.medya.kaynakId` / `kucukId`den gelir; Rust şifreli medyayı anında çözer.
const OZEL_SUNUM = /android|windows/i.test(navigator.userAgent);
// The browser-only vitrin (dev server, ?vitrin) serves its sample files from src/vitrin/medya; the condition is dropped from release builds.
// Yalnızca tarayıcıdaki vitrin (geliştirme sunucusu, ?vitrin) örnek dosyalarını src/vitrin/medya'dan sunar; koşul yayın derlemesinden atılır.
const VITRIN = import.meta.env.DEV && new URLSearchParams(location.search).has("vitrin");
const KOK = VITRIN ? "/src/vitrin/medya" : OZEL_SUNUM ? "http://medya.localhost" : "medya://localhost";

export const medyaUrl = (id: string): string => `${KOK}/m/${id}`;
