// The folder tree of a ZIP or a repository, from its flat list of paths. · Düz yol listesinden ZIP'in ya da deponun klasör ağacı.
import { temizAd } from "./renk";

export interface Girdi {
  yol: string;
  boyut: number;
}
export interface Dal {
  /** Shown name; a folder that only holds one folder is joined with it ("src/lib") · Görünen ad; içinde tek klasör olan klasör onunla birleşir ("src/lib") */
  ad: string;
  yol: string;
  /** null = a file · null = dosya */
  cocuk: Dal[] | null;
  boyut: number;
}

export function agacKur(girdiler: Girdi[]): Dal[] {
  const kok: Dal = { ad: "", yol: "", cocuk: [], boyut: 0 };
  const klasorler = new Map<string, Dal>([["", kok]]);
  const klasor = (yol: string): Dal => {
    const var_ = klasorler.get(yol);
    if (var_) return var_;
    const kesik = yol.lastIndexOf("/");
    const d: Dal = { ad: temizAd(yol.slice(kesik + 1)), yol, cocuk: [], boyut: 0 };
    klasorler.set(yol, d);
    klasor(kesik < 0 ? "" : yol.slice(0, kesik)).cocuk!.push(d);
    return d;
  };
  for (const g of girdiler) {
    const kesik = g.yol.lastIndexOf("/");
    klasor(kesik < 0 ? "" : g.yol.slice(0, kesik)).cocuk!.push({ ad: temizAd(g.yol.slice(kesik + 1)), yol: g.yol, cocuk: null, boyut: g.boyut });
  }
  const duzenle = (d: Dal) => {
    d.cocuk!.sort((a, b) => Number(!a.cocuk) - Number(!b.cocuk) || a.ad.localeCompare(b.ad, undefined, { numeric: true }));
    d.cocuk!.forEach((c, i) => {
      if (!c.cocuk) return;
      while (c.cocuk!.length === 1 && c.cocuk![0].cocuk) {
        const tek: Dal = c.cocuk![0];
        [c.ad, c.yol, c.cocuk] = [`${c.ad}/${tek.ad}`, tek.yol, tek.cocuk];
      }
      d.cocuk![i] = c;
      duzenle(c);
    });
  };
  duzenle(kok);
  return kok.cocuk!;
}

/** What to open first: the top README, otherwise nothing is guessed. · İlk açılacak: en üstteki README; yoksa tahmin yürütülmez. */
export function ilkDosya(girdiler: Girdi[]): string | null {
  const okuBeni = girdiler.filter((g) => /(^|\/)readme(\.\w+)*$/i.test(g.yol)).sort((a, b) => a.yol.split("/").length - b.yol.split("/").length);
  return okuBeni[0]?.yol ?? null;
}
