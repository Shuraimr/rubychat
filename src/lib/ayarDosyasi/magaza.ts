// The themes of the gallery. Those the site had when this version was built are part of the app, so the page works at once and without a
// connection; the site is only asked whether there are new ones. Loaded with the page, never at start.
// Galerideki temalar. Bu sürüm derlenirken sitede olanlar uygulamanın içindedir; sayfa hemen ve bağlantısız çalışır. Siteye yalnızca
// yenisi var mı diye sorulur. Sayfayla birlikte yüklenir, açılışta asla.
import LISTE from "../../../site/temalar/liste.json";
import { magazaTemasi, type MagazaTemasi } from "./sema";

const METINLER = import.meta.glob<string>("../../../site/temalar/*.toml", { query: "?raw", import: "default", eager: true });
const SITE = "https://shuraimr.github.io/rubychat/temalar/";
const EN_COK = 64;
const AD = /^[a-z0-9-]{1,48}$/;

/** Themes whose dark and light were two of their own until 4.0: name then → name now · 4.0'a dek koyusu ve açığı iki ayrı tema olanlar: eski ad → bugünkü ad */
const ESKI_ADLAR: Readonly<Record<string, string>> = {
  "sakura-night": "sakura", "everforest-light": "everforest", "rose-pine-dawn": "rose-pine", "catppuccin-mocha": "catppuccin", "catppuccin-latte": "catppuccin",
};
export const hazirTemalar: readonly MagazaTemasi[] = LISTE.flatMap((ad) => magazaTemasi(ad, METINLER[`../../../site/temalar/${ad}.toml`] ?? "") ?? []);

async function iste(dosya: string): Promise<string> {
  const r = await fetch(SITE + dosya, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.text();
}

async function sor(): Promise<MagazaTemasi[]> {
  const adlar: unknown = JSON.parse(await iste("liste.json"));
  if (!Array.isArray(adlar)) return [];
  const yeni = adlar.filter((a): a is string => typeof a === "string" && AD.test(a) && !LISTE.includes(a) && !Object.hasOwn(ESKI_ADLAR, a)).slice(0, EN_COK);
  const gelen = await Promise.all(yeni.map((a) => iste(`${a}.toml`).then((m) => magazaTemasi(a, m), () => null)));
  return gelen.filter((x) => x !== null);
}

export const buguneGetir = (x: MagazaTemasi): MagazaTemasi | null => hazirTemalar.find((y) => y.dosya === (ESKI_ADLAR[x.dosya] ?? x.dosya) && y.es) ?? null;

let soz: Promise<MagazaTemasi[]> | null = null;
/** Asked once while the app is open; without an answer the built-in ones are all there is · Uygulama açıkken bir kez sorulur; cevap yoksa içindekiler yeter */
export function yeniTemalar(): Promise<MagazaTemasi[]> {
  soz ??= sor().catch(() => ((soz = null), []));
  return soz;
}
