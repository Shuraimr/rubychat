// Small tests of the interface's pure logic: `npm test` (a few seconds, no browser). Vite is already the build tool here and loads the
// TypeScript and Svelte modules, so no test package is needed. Each araclar/denemeler/*.mjs exports `(t, yukle) => …`.
// Arayüzün saf mantığının küçük denemeleri: `npm test` (birkaç saniye, tarayıcı yok). Vite zaten derleme aracımız ve TypeScript ile
// Svelte modüllerini yükler; deneme paketi gerekmez. Her araclar/denemeler/*.mjs `(t, yukle) => …` dışa verir.
import test from "node:test";
import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { createServer } from "vite";

// The words are tested in Turkish, whatever the computer speaks · Sözler, bilgisayarın dili ne olursa olsun Türkçe denenir
globalThis.localStorage = { getItem: (ad) => (ad === "rubychat.dil" ? "tr" : null), setItem() {}, removeItem() {}, key: () => null, length: 0 };
// The layout state asks the window for its width as it loads · Düzen durumu yüklenirken pencereye genişliğini sorar
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

const vite = await createServer({
  root: fileURLToPath(new URL("..", import.meta.url)),
  // The real config copies Element Call into public/ on every start; the tests do not need it. · Gerçek ayar her başlangıçta Element Call'u public/ içine kopyalar; denemelere gerekmez.
  configFile: false,
  plugins: [svelte()],
  appType: "custom",
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

const klasor = new URL("./denemeler/", import.meta.url);
for (const ad of readdirSync(klasor).filter((a) => a.endsWith(".mjs")).sort()) {
  const { default: dene } = await import(new URL(ad, klasor).href);
  await test(ad.replace(/\.mjs$/, ""), (t) => dene(t, (yol) => vite.ssrLoadModule(yol)));
}
await vite.close();
