import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Copies the Element Call embedded build (npm: @element-hq/element-call-embedded, AGPL-3.0-only OR Element commercial; we use AGPL) into
 * public/element-call/ so it ships inside the app and is served from our own scheme (src-tauri/src/matrix/ec.rs). Runs in `config()`,
 * i.e. before Vite reads `public/`. If the package is not installed it only warns: the app still builds and falls back to the hosted EC.
 * Element Call gömülü derlemesini (npm: @element-hq/element-call-embedded, AGPL-3.0-only VEYA Element ticari; biz AGPL'yi kullanırız)
 * public/element-call/ içine kopyalar; uygulamayla birlikte gider ve kendi şemamızdan sunulur (src-tauri/src/matrix/ec.rs).
 * `config()` içinde, yani Vite `public/`i okumadan önce çalışır. Paket kurulu değilse yalnızca uyarır: uygulama yine derlenir, barındırılan EC'ye düşer.
 */
function elementCallKopyala() {
  return {
    name: "element-call-kopyala",
    config() {
      const paket = resolve("node_modules/@element-hq/element-call-embedded");
      const hedef = resolve("public/element-call");
      // The package layout is not verified here: prefer a dist/ folder, otherwise the package root.
      // Paket düzeni burada doğrulanmadı: önce dist/ klasörü, yoksa paket kökü.
      const kaynak = existsSync(resolve(paket, "dist/index.html")) ? resolve(paket, "dist") : existsSync(resolve(paket, "index.html")) ? paket : null;
      if (!kaynak) {
        console.warn("[element-call] @element-hq/element-call-embedded bulunamadı (npm install çalıştır); barındırılan EC yedeği kullanılacak.");
        return;
      }
      rmSync(hedef, { recursive: true, force: true });
      // Copy everything (the source path itself contains "node_modules", so no path filter) plus the AGPL text. · Hepsini kopyala (kaynak yolunun kendisi "node_modules" içerir, yol süzgeci yok) ve AGPL metnini ekle.
      cpSync(kaynak, hedef, { recursive: true });
      const lisans = resolve(paket, "LICENSE-AGPL-3.0");
      if (existsSync(lisans)) cpSync(lisans, resolve(hedef, "LICENSE-AGPL-3.0.txt"));
    },
  };
}

/**
 * Web demo only (`npm run vitrin`): ships the sample media of the demo mode as vitrin-medya/, where src/lib/medya/url.ts looks for them.
 * Yalnızca web denemesi (`npm run vitrin`): vitrin kipinin örnek medyasını vitrin-medya/ olarak ekler; src/lib/medya/url.ts orada arar.
 */
function vitrinMedyasi() {
  return {
    name: "vitrin-medyasi",
    generateBundle(this: { emitFile(dosya: { type: "asset"; fileName: string; source: Uint8Array }): string }) {
      const klasor = resolve("src/vitrin/medya/m");
      for (const ad of readdirSync(klasor)) this.emitFile({ type: "asset", fileName: `vitrin-medya/m/${ad}`, source: readFileSync(resolve(klasor, ad)) });
    },
  };
}

/**
 * What the first picture needs is ONE script and ONE style sheet. Vite cuts a piece wherever two lazy screens share something, and that had grown to
 * about 80 scripts and 28 style sheets before anything was drawn; on Android each of them is a separate trip through the app's own file server
 * (measured 2026-12-31). main.ts itself stays out: in the demo it waits for a module that needs this piece, and the two would wait for each other.
 * İlk resmin ihtiyacı TEK betik ve TEK stil dosyasıdır. Vite, iki tembel ekranın paylaştığı her yerden bir parça keser; bu, hiçbir şey çizilmeden önce
 * 80'e yakın betik ve 28 stil dosyasına varmıştı; Android'de her biri uygulamanın kendi dosya sunucusuna ayrı bir gidiştir (ölçüldü, 2026-12-31).
 * main.ts dışarıda kalır: vitrinde bu parçaya ihtiyacı olan bir modülü bekler, ikisi birbirini beklerdi.
 */
const GIRIS = resolve("src/main.ts");
let ilk: Set<string> | null = null;
function ilkResim(id: string, ctx: { getModuleInfo(id: string): { importedIds: string[] } | null }) {
  if (!ilk) {
    ilk = new Set([GIRIS]);
    // A Set also walks what is added while walking · Set, gezilirken eklenenleri de gezer
    for (const m of ilk) for (const x of ctx.getModuleInfo(m)?.importedIds ?? []) ilk.add(x);
  }
  return id !== GIRIS && ilk.has(id) ? "acilis" : null;
}

/**
 * The splash in index.html stands before the style sheets, or the browser holds it back until they are all read: the window stayed empty meanwhile.
 * The app's script still waits for them. · index.html'deki açılış ekranı stillerden önce durur; yoksa tarayıcı hepsi okunana dek onu bekletir ve
 * pencere o sürede boş kalırdı. Uygulamanın betiği onları yine bekler.
 */
function acilisOnce() {
  return {
    name: "acilis-once",
    transformIndexHtml: {
      order: "post" as const,
      handler(html: string) {
        const stiller = html.match(/[ \t]*<link rel="stylesheet"[^>]*>\n?/g) ?? [];
        for (const s of stiller) html = html.replace(s, "");
        return html.replace('<div id="uygulama">', `${stiller.map((s) => s.trim()).join("")}<div id="uygulama">`);
      },
    },
  };
}

// Tauri expects a fixed dev port and the dev host on mobile.
// Tauri sabit bir geliştirme portu ister; telefonda geliştirme sunucusuna ağ adresiyle bağlanır.
const host = process.env.TAURI_DEV_HOST;

export default defineConfig(({ mode }) => ({
  // The web demo has no calls, so it leaves out the 40 MB Element Call build · Web denemesinde arama yok; 40 MB'lık Element Call derlemesi girmez
  plugins: [svelte(), acilisOnce(), mode === "vitrin" ? vitrinMedyasi() : elementCallKopyala()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1421 } : undefined,
    watch: { ignored: ["**/src-tauri/**"] },
  },
  build: { target: "es2022", sourcemap: false, rolldownOptions: { output: { codeSplitting: { groups: [{ name: ilkResim }] } } } },
}));
