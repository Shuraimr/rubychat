// Colours for code, without a package: one pass over the text finds comments, strings, numbers and keywords, nothing deeper. The result is
// plain data that is drawn as text, so whatever a received file holds can never become markup.
// Paketsiz kod renklendirme: metinden tek geçişte yorum, dize, sayı ve anahtar sözcükler bulunur, daha derini yok. Sonuç düz veridir ve metin
// olarak çizilir; gelen dosyada ne olursa olsun işaretlemeye dönüşemez.

export type Renk = "yorum" | "dize" | "sayi" | "sozcuk" | "etiket" | "gizli";
/** `r` null = plain text · `r` null = düz metin */
export interface Parca {
  m: string;
  r: Renk | null;
}

const SOZCUK =
  "abstract as async await break case catch class const continue def default defer del do elif else end enum except export extends extern false final finally fn for foreach from func function global go goto if impl implements import in include instanceof interface internal is lambda let local loop match mod module mut namespace new nil None not null nullptr operator or and override package pass private protected pub public raise readonly ref return self Self sealed select static struct super switch template then this throw throws trait True true try type typedef typeof undefined union unless unsafe until use using val var virtual void when where while with yield False echo elsif esac done fi int float double bool boolean char string str byte long short unsigned usize i32 i64 u8 u32 u64 f32 f64 object";
const SOZCUKLER = new Set(SOZCUK.split(" "));

const C_YORUM = String.raw`\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))|\/\/[^\n]*`;
const DIYEZ = String.raw`(?<=^|\s)#[^\n]*`;
const XML = String.raw`<!--[\s\S]*?(?:-->|$(?![\s\S]))`;
const SQL = String.raw`--[^\n]*|\/\*[\s\S]*?(?:\*\/|$(?![\s\S]))`;
// A quote that is not closed on its line is an apostrophe, not a string. · Satırında kapanmayan tırnak dize değil kesme işaretidir.
const DIZE = String.raw`"""[\s\S]*?(?:"""|$(?![\s\S]))|'''[\s\S]*?(?:'''|$(?![\s\S]))|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'`;
const TERS = "`(?:\\\\[\\s\\S]|[^`\\\\])*`";
const SAYI = String.raw`\b(?:0[xXbBoO][\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:[eE][+-]?\d+)?)\b`;
const AD = String.raw`[A-Za-z_$][\w$]*`;

type Aile = "c" | "diyez" | "xml" | "sql" | "duz";
const UZANTI: Record<Aile, string> = {
  c: "c h cc cpp hpp cxx cs java kt kts js mjs cjs jsx ts mts cts tsx go rs swift scala dart php css scss less json jsonc json5 zig v glsl wgsl frag vert proto gradle groovy sol m mm",
  diyez: "py pyi rb sh bash zsh fish nu pl r jl yml yaml toml ini cfg conf env properties nix tf cmake make mk dockerfile gitignore dockerignore editorconfig ex exs ps1 nim",
  xml: "html htm xml svg vue svelte astro xaml plist xsl",
  sql: "sql lua hs elm adb ads",
  duz: "txt md markdown log csv tsv rst adoc diff patch srt vtt lock license readme",
};
const AILE = new Map(Object.entries(UZANTI).flatMap(([a, u]) => u.split(" ").map((x) => [x, a as Aile] as const)));

/** `src/Makefile` → "makefile", `a.b.ts` → "ts" */
export function uzantisi(yol: string): string {
  const ad = yol.slice(yol.lastIndexOf("/") + 1).toLowerCase();
  if (ad === "makefile") return "mk";
  return ad.slice(ad.lastIndexOf(".") + 1);
}
/** A name whose content we can show as text · İçeriğini metin olarak gösterebileceğimiz ad */
export const metinUzantisi = (yol: string): boolean => AILE.has(uzantisi(yol));

const ORTAK = `(?<dize>${DIZE})|(?<sayi>${SAYI})|(?<ad>${AD})`;
const IFADE: Record<Exclude<Aile, "duz">, string> = {
  c: `(?<yorum>${C_YORUM})|(?<ters>${TERS})|${ORTAK}`,
  diyez: `(?<yorum>${DIYEZ})|${ORTAK}`,
  xml: `(?<yorum>${XML})|(?<etiket><\\/?[A-Za-z][\\w:.-]*|\\/?>)|${ORTAK}`,
  sql: `(?<yorum>${SQL})|${ORTAK}`,
};

/** Characters that reorder or hide text, so code reads differently from what it is ("Trojan Source") · Metnin sırasını değiştiren ya da gizleyen, kodu olduğundan başka okutan karakterler ("Trojan Source") */
const GIZLI = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
export const gizliAdi = (k: string): string => `U+${k.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
/** For file names: nothing that could disguise the extension · Dosya adları için: uzantıyı gizleyebilecek hiçbir şey kalmaz */
export const temizAd = (ad: string): string => ad.replace(GIZLI, "").replace(/[\u0000-\u001F\u007F]/g, "");

/** The text as lines of coloured parts; `ad` tells the language, unknown ones get the general rules. · Metin, renkli parçalardan satırlar olarak; dili `ad` söyler, bilinmeyen genel kurallarla çizilir. */
export function satirlar(metin: string, ad: string): { satirlar: Parca[][]; gizli: number } {
  const aile = AILE.get(uzantisi(ad)) ?? "c";
  const sonuc: Parca[][] = [[]];
  let gizli = 0;
  const ekle = (m: string, r: Renk | null) => {
    const parcalar = m.split("\n");
    parcalar.forEach((p, i) => {
      if (i) sonuc.push([]);
      const satir = sonuc[sonuc.length - 1];
      let son = 0;
      for (const e of p.matchAll(GIZLI)) {
        if (e.index > son) satir.push({ m: p.slice(son, e.index), r });
        satir.push({ m: gizliAdi(e[0]), r: "gizli" });
        gizli++;
        son = e.index + 1;
      }
      if (son < p.length) satir.push({ m: p.slice(son), r });
    });
  };
  const duz = metin.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // Colouring is for reading: a huge or minified file would only become a huge number of elements. · Renk okumak içindir: dev ya da küçültülmüş dosya yalnızca dev sayıda öğe olurdu.
  if (aile === "duz" || duz.length > 300_000 || /[^\n]{5000}/.test(duz)) {
    ekle(duz, null);
    return { satirlar: sonuc, gizli };
  }
  let son = 0;
  let bekleyen = "";
  for (const e of duz.matchAll(new RegExp(IFADE[aile], "gm"))) {
    const g = e.groups!;
    const r: Renk | null = g.yorum ? "yorum" : g.dize || g.ters ? "dize" : g.sayi ? "sayi" : g.etiket ? "etiket" : SOZCUKLER.has(g.ad) ? "sozcuk" : null;
    bekleyen += duz.slice(son, e.index);
    son = e.index + e[0].length;
    if (!r) {
      bekleyen += e[0];
      continue;
    }
    ekle(bekleyen, null);
    bekleyen = "";
    ekle(e[0], r);
  }
  ekle(bekleyen + duz.slice(son), null);
  return { satirlar: sonuc, gizli };
}
