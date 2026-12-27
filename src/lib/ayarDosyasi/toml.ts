// A small TOML reader for the settings file: tables, dotted and quoted keys, one-line strings, numbers, true / false, lists.
// Why our own: a library gives up on the whole file at the first mistake. Here one bad line costs only that line, and its number is kept so the
// app can say where it is. What settings never need (dates, inline tables, long strings) is named as such, not guessed at.
// Ayar dosyası için küçük bir TOML okuyucu: tablolar, noktalı ve tırnaklı adlar, tek satırlık metinler, sayılar, true / false, listeler.
// Neden kendimizin: kütüphane ilk yanlışta bütün dosyadan vazgeçer. Burada bozuk satır yalnızca kendini kaybettirir, numarası da tutulur ki
// uygulama yerini söyleyebilsin. Ayarların hiç gerektirmediği şeyler (tarih, satır içi tablo, uzun metin) tahmin edilmez, adıyla söylenir.

export type TomlDeger = string | number | boolean | TomlDeger[];
/** yazim: not readable · tirnak: text without quotes · yok: TOML, but not used here · tekrar: written twice
 *  yazim: okunamıyor · tirnak: tırnaksız metin · yok: TOML'da var, burada kullanılmıyor · tekrar: iki kez yazılmış */
export type TomlHataTuru = "yazim" | "tirnak" | "yok" | "tekrar";
export interface TomlSonuc {
  /** "appearance.theme" → value and line · "appearance.theme" → değer ve satır */
  degerler: Map<string, { deger: TomlDeger; satir: number }>;
  hatalar: { satir: number; tur: TomlHataTuru; ad: string }[];
}

class Yanlis extends Error {
  constructor(readonly tur: TomlHataTuru) {
    super(tur);
  }
}

const KACIS: Record<string, string> = { b: "\b", t: "\t", n: "\n", f: "\f", r: "\r", '"': '"', "\\": "\\" };
const SAYI = /^[+-]?(0|[1-9](_?\d)*)(\.\d(_?\d)*)?([eE][+-]?\d(_?\d)*)?$/;
/** Lists inside lists, deeper than anybody writes by hand · İç içe listeler, elle yazılandan daha derin */
const EN_DERIN = 8;
/** The longest name, and how many parts it may have; a page-long one repeated on every line would fill the memory · En uzun ad ve en çok parça; her satırda yinelenen sayfa boyu bir ad belleği doldururdu */
const EN_UZUN_AD = 64;
const EN_COK_PARCA = 4;

export function tomlOku(ham: string): TomlSonuc {
  const metin = ham.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const degerler: TomlSonuc["degerler"] = new Map();
  const hatalar: TomlSonuc["hatalar"] = [];
  const tablolar = new Set<string>();
  let i = 0;
  let satir = 1;
  /** null = the table's own line was wrong: its lines belong nowhere and are passed over · null = tablo satırı yanlıştı: altındakiler hiçbir yere ait değil, geçilir */
  let tablo: string[] | null = [];

  const bosluk = () => {
    while (metin[i] === " " || metin[i] === "\t") i++;
  };
  const satirSonuna = () => {
    while (i < metin.length && metin[i] !== "\n") i++;
  };
  /** Only a comment may follow on the line · Satırda ardından yalnızca yorum gelebilir */
  const bitti = () => {
    bosluk();
    if (metin[i] === "#") satirSonuna();
    if (i < metin.length && metin[i] !== "\n") throw new Yanlis("yazim");
  };

  function tirnakli(): string {
    const t = metin[i];
    if (metin.startsWith(t.repeat(3), i)) {
      // Step over the whole of it, or every line inside would be reported too · Tamamı atlanır; yoksa içindeki her satır da hata sayılırdı
      const son = metin.indexOf(t.repeat(3), i + 3);
      const bitis = son < 0 ? metin.length : son + 3;
      for (; i < bitis; i++) if (metin[i] === "\n") satir++;
      throw new Yanlis("yok");
    }
    let s = "";
    for (i++; ; i++) {
      const c = metin[i];
      if (c === undefined || c === "\n") throw new Yanlis("yazim");
      if (c === t) break;
      if (c !== "\\" || t === "'") {
        s += c;
        continue;
      }
      const k = metin[++i];
      if (k === "u" || k === "U") {
        const h = metin.slice(i + 1, i + 1 + (k === "u" ? 4 : 8));
        const kod = /^([0-9a-f]{4}|[0-9a-f]{8})$/i.test(h) ? parseInt(h, 16) : NaN;
        if (!(kod <= 0x10ffff) || (kod >= 0xd800 && kod <= 0xdfff)) throw new Yanlis("yazim");
        s += String.fromCodePoint(kod);
        i += h.length;
      } else if (k !== undefined && Object.hasOwn(KACIS, k)) s += KACIS[k];
      else throw new Yanlis("yazim");
    }
    i++;
    return s;
  }

  function ad(): string[] {
    const parca: string[] = [];
    for (;;) {
      bosluk();
      if (parca.length === EN_COK_PARCA) throw new Yanlis("yazim");
      if (metin[i] === '"' || metin[i] === "'") {
        const p = tirnakli();
        if (p.length > EN_UZUN_AD) throw new Yanlis("yazim");
        parca.push(p);
      } else {
        const m = /^[A-Za-z0-9_-]+/.exec(metin.slice(i, i + EN_UZUN_AD));
        if (!m) throw new Yanlis("yazim");
        parca.push(m[0]);
        i += m[0].length;
      }
      bosluk();
      if (metin[i] !== ".") return parca;
      i++;
    }
  }

  function deger(derin = 0): TomlDeger {
    const c = metin[i];
    if (c === '"' || c === "'") return tirnakli();
    if (c === "{") throw new Yanlis("yok");
    if (c === "[") {
      if (derin >= EN_DERIN) throw new Yanlis("yok");
      const liste: TomlDeger[] = [];
      const ara = () => {
        for (;;) {
          bosluk();
          if (metin[i] === "#") satirSonuna();
          if (metin[i] !== "\n") return;
          satir++;
          i++;
        }
      };
      i++;
      for (;;) {
        ara();
        if (metin[i] === "]") break;
        liste.push(deger(derin + 1));
        ara();
        if (metin[i] === ",") i++;
        else if (metin[i] !== "]") throw new Yanlis("yazim");
      }
      i++;
      return liste;
    }
    const m = /^[^\s,\]#]+/.exec(metin.slice(i, i + 256))?.[0];
    // Nothing, or a colour that turned into a comment (accent = #9DB4FF) · Hiçbir şey ya da yoruma dönüşmüş renk (accent = #9DB4FF)
    if (!m) throw new Yanlis(c === "#" ? "tirnak" : "yazim");
    i += m.length;
    if (m === "true") return true;
    if (m === "false") return false;
    if (SAYI.test(m)) return Number(m.replaceAll("_", ""));
    throw new Yanlis(/^\d{4}-\d\d-\d\d|^\d\d:\d\d/.test(m) ? "yok" : "tirnak");
  }

  while (i < metin.length) {
    bosluk();
    if (metin[i] === "#") satirSonuna();
    if (metin[i] === "\n" || i >= metin.length) {
      satir++;
      i++;
      continue;
    }
    const bas = satir;
    let suan = "";
    try {
      if (metin[i] === "[") {
        tablo = null;
        if (metin[i + 1] === "[") throw new Yanlis("yok");
        i++;
        const yol = ad();
        suan = yol.join(".");
        if (metin[i] !== "]") throw new Yanlis("yazim");
        i++;
        bitti();
        // Said twice, but what stands under it is still meant: keep reading · İki kez yazılmış ama altındakiler yine kastedilmiş: okumaya devam
        tablo = yol;
        if (tablolar.has(suan)) throw new Yanlis("tekrar");
        tablolar.add(suan);
      } else {
        const yol = ad();
        suan = [...(tablo ?? []), ...yol].join(".");
        if (metin[i] !== "=") throw new Yanlis("yazim");
        i++;
        bosluk();
        const d = deger();
        bitti();
        if (tablo) {
          if (degerler.has(suan)) throw new Yanlis("tekrar");
          degerler.set(suan, { deger: d, satir: bas });
        }
      }
    } catch (e) {
      if (!(e instanceof Yanlis)) throw e;
      hatalar.push({ satir: bas, tur: e.tur, ad: suan });
      satirSonuna();
    }
  }
  return { degerler, hatalar };
}
