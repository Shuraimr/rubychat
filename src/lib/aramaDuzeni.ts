// The shape of the advanced search, without storage or screen, so it can be tested: which filter buttons and which sections of results
// there are, in what order, which of them are hidden, and how many chats come before "N more".
// Gelişmiş aramanın biçimi; saklama ve ekran olmadan, denenebilsin diye: hangi süzgeç düğmeleri ve hangi sonuç bölümleri var, hangi
// sırada, hangileri gizli ve "N sohbet daha"dan önce kaç sohbet geliyor.
export type Suzgec = "tumu" | "okunmamis" | "kisiler" | "gruplar" | "alanlar" | "mesajlar" | "komutlar";
export type Bolum = "sohbetler" | "sonlar" | "komutlar" | "mesajlar";
export const SUZGECLER: readonly Suzgec[] = ["tumu", "okunmamis", "kisiler", "gruplar", "alanlar", "mesajlar", "komutlar"];
/** Messages last: they arrive a moment later, and nothing already on screen should move · Mesajlar sonda: bir an sonra gelirler, ekrandaki hiçbir şey kaymasın */
export const BOLUMLER: readonly Bolum[] = ["sohbetler", "sonlar", "komutlar", "mesajlar"];
export const ILK_SAYILAR = [3, 6, 12] as const;

export interface Sirali<T extends string> { sira: T[]; gizli: T[] }
export interface AramaDuzeni {
  acik: boolean;
  suzgec: Sirali<Suzgec>;
  bolum: Sirali<Bolum>;
  ilk: number;
}

export const varsayilanDuzen = (): AramaDuzeni => ({
  acik: false,
  suzgec: { sira: [...SUZGECLER], gizli: [] },
  bolum: { sira: [...BOLUMLER], gizli: [] },
  ilk: 6,
});

/** Unknown names are dropped, missing ones appended: a later version may add some · Bilinmeyen adlar atılır, eksikler sona eklenir: sonraki sürüm yenisini ekleyebilir */
function sirali<T extends string>(ham: unknown, hepsi: readonly T[]): Sirali<T> {
  const h = (ham ?? {}) as { sira?: unknown; gizli?: unknown };
  const al = (x: unknown): T[] => (Array.isArray(x) ? [...new Set(x)].filter((y): y is T => hepsi.includes(y as T)) : []);
  const sira = al(h.sira);
  return { sira: [...sira, ...hepsi.filter((x) => !sira.includes(x))], gizli: al(h.gizli) };
}

export function duzenOku(ham: string | null): AramaDuzeni {
  try {
    const h = (JSON.parse(ham ?? "null") ?? {}) as Record<string, unknown>;
    const suzgec = sirali(h.suzgec, SUZGECLER);
    // "All" is where every search starts: always there, always first. · Her arama "Tümü"nden başlar: hep vardır, hep baştadır.
    return {
      acik: h.acik === true,
      suzgec: { sira: ["tumu", ...suzgec.sira.filter((x) => x !== "tumu")], gizli: suzgec.gizli.filter((x) => x !== "tumu") },
      bolum: sirali(h.bolum, BOLUMLER),
      ilk: ILK_SAYILAR.includes(h.ilk as 3) ? (h.ilk as number) : 6,
    };
  } catch {
    return varsayilanDuzen();
  }
}

/** Swap with the next neighbour that is on the screen; `gosterilen` leaves out what this device does not have · Ekrandaki en yakın komşuyla yer değiştir; `gosterilen` bu cihazda olmayanı dışarıda bırakır */
export function tasi<T extends string>(sira: T[], id: T, yon: -1 | 1, gosterilen: T[]): T[] {
  const komsu = gosterilen[gosterilen.indexOf(id) + yon];
  if (!komsu || !gosterilen.includes(id)) return sira;
  const y = [...sira];
  const i = y.indexOf(id), j = y.indexOf(komsu);
  [y[i], y[j]] = [y[j], y[i]];
  return y;
}
