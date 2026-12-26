// URLs of the Rust `medya` scheme for message media: `medya://localhost/m/<id>` (Android/Windows: `http://medya.localhost/m/<id>`).
// The id comes from `ZamanOgesi.medya.kaynakId` / `kucukId`; Rust decrypts encrypted media on the fly.
// Mesaj medyası için Rust `medya` şemasının adresleri: `medya://localhost/m/<id>` (Android/Windows: `http://medya.localhost/m/<id>`).
// Kimlik `ZamanOgesi.medya.kaynakId` / `kucukId`den gelir; Rust şifreli medyayı anında çözer.
export const OZEL_SUNUM = /android|windows/i.test(navigator.userAgent);
// The browser-only vitrin serves its sample files itself: from src/vitrin/medya on the dev server (?vitrin), from vitrin-medya/ in the web
// demo, where vite.config.ts copies them. Both conditions are dropped from release builds.
// Yalnızca tarayıcıdaki vitrin örnek dosyalarını kendisi sunar: geliştirme sunucusunda (?vitrin) src/vitrin/medya'dan, web denemesinde
// vite.config.ts'in kopyaladığı vitrin-medya/'dan. İki koşul da yayın derlemesinden atılır.
const KOK = import.meta.env.MODE === "vitrin" ? `${import.meta.env.BASE_URL}vitrin-medya`
  : import.meta.env.DEV && new URLSearchParams(location.search).has("vitrin") ? `${import.meta.env.BASE_URL}src/vitrin/medya`
  : OZEL_SUNUM ? "http://medya.localhost" : "medya://localhost";

export const medyaUrl = (id: string): string => `${KOK}/m/${id}`;
