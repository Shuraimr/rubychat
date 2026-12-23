// The two colours a room's picture is about, for the room's button in the chat header (OdaRengi.svelte).
// Bir oda resminin iki ana rengi; sohbetin üst çubuğundaki oda butonu için (OdaRengi.svelte).
import { kisiRenk } from "./kisiRenk";
import { avatarUrl } from "./medya";

export type RenkCifti = readonly [string, string];

const KENAR = 24;
const DILIM = 24; // 15° each · her biri 15°

/**
 * RGBA pixels → the strongest hue and a second one clearly apart from it. Near-white, near-black and grey pixels do not vote: a logo on a
 * white square is about the logo. Lightness is not taken from the picture but fixed, so every room is equally quiet behind the text.
 * RGBA pikseller → en güçlü ton ve ondan belirgin ayrı ikinci ton. Beyaza, siyaha yakın ve gri pikseller oy vermez: beyaz karedeki logonun
 * rengi logonunkidir. Açıklık resimden alınmaz, sabittir; böylece her oda yazının arkasında eşit derecede sakindir.
 */
export function renkleriBul(p: ArrayLike<number>): RenkCifti | null {
  const oy = new Float64Array(DILIM);
  const x = new Float64Array(DILIM);
  const y = new Float64Array(DILIM);
  let dolu = 0;
  let toplam = 0;
  for (let i = 0; i + 3 < p.length; i += 4) {
    if (p[i + 3] < 128) continue;
    dolu++;
    const r = p[i] / 255, g = p[i + 1] / 255, b = p[i + 2] / 255;
    const ust = Math.max(r, g, b), alt = Math.min(r, g, b), fark = ust - alt;
    if (fark < 0.12 || ust < 0.15) continue;
    const h = (ust === r ? ((g - b) / fark + 6) % 6 : ust === g ? (b - r) / fark + 2 : (r - g) / fark + 4) * 60;
    const d = Math.floor(h / (360 / DILIM)) % DILIM;
    const a = (h * Math.PI) / 180;
    oy[d] += fark;
    x[d] += Math.cos(a) * fark;
    y[d] += Math.sin(a) * fark;
    toplam += fark;
  }
  // A black-and-white picture has no colour to lend · Siyah beyaz resmin verecek rengi yok
  if (dolu === 0 || toplam / dolu < 0.03) return null;
  const ton = (d: number) => Math.round(((Math.atan2(y[d], x[d]) * 180) / Math.PI + 360) % 360);
  const sira = [...oy.keys()].filter((d) => oy[d] > 0).sort((a, b) => oy[b] - oy[a]);
  const bir = ton(sira[0]);
  const uzak = (h: number) => Math.min(Math.abs(h - bir), 360 - Math.abs(h - bir));
  const iki = sira.slice(1).find((d) => oy[d] > oy[sira[0]] * 0.15 && uzak(ton(d)) >= 40);
  const renk = (h: number) => `hsl(${h} 62% 56%)`;
  return [renk(bir), renk(iki === undefined ? (bir + 28) % 360 : ton(iki))];
}

const bellek = new Map<string, Promise<RenkCifti | null>>();

/** Colours of a room picture, read once per run; null when it cannot be read or has none · Oda resminin renkleri, çalışma başına bir kez okunur; okunamazsa ya da yoksa null */
export function resimRenkleri(mxc: string): Promise<RenkCifti | null> {
  const var_ = bellek.get(mxc);
  if (var_) return var_;
  const url = avatarUrl(mxc, KENAR);
  if (!url) return Promise.resolve(null);
  const is = new Promise<RenkCifti | null>((bitti) => {
    const r = new Image();
    // Without this the canvas may not be read back. `r=1` keeps the answer apart from the avatar's own cached one, which came without the permission.
    // Bu olmadan tuval geri okunamaz. `r=1`, yanıtı avatarın izinsiz gelen önbellekteki yanıtından ayrı tutar.
    r.crossOrigin = "anonymous";
    r.onload = () => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = KENAR;
        const k = c.getContext("2d", { willReadFrequently: true });
        if (!k) return bitti(null);
        k.drawImage(r, 0, 0, KENAR, KENAR);
        bitti(renkleriBul(k.getImageData(0, 0, KENAR, KENAR).data));
      } catch {
        bitti(null);
      }
    };
    r.onerror = () => {
      // Perhaps only offline: the next opening tries again · Belki yalnızca çevrimdışı: sonraki açılış yeniden dener
      bellek.delete(mxc);
      bitti(null);
    };
    r.src = `${url}&r=1`;
  });
  bellek.set(mxc, is);
  return is;
}

/** A room without a picture wears the colour of its letter tile · Resmi olmayan oda, harf karosunun rengini taşır */
export function harfRenkleri(anahtar: string): RenkCifti {
  const n = kisiRenk(anahtar);
  return [`var(--kisi-${n}-isim)`, `var(--kisi-${(n % 6) + 1}-isim)`];
}
