// Turns the drawn messages into what the room shows: days, sender groups (5 min), the "new messages" line and the row for missing messages.
// Rows and days whose content did not change come back as the very same objects, so their bubbles do no work.
// Çizilen mesajları odanın gösterdiğine çevirir: günler, gönderen grupları (5 dk), "yeni mesajlar" çizgisi ve eksik mesajların satırı.
// İçeriği değişmeyen satır ve günler aynı nesneler olarak döner; balonları iş yapmaz.
import type { ZamanOgesi } from "../api/tipler";
import { GRUP_ARALIGI } from "../gruplama";

/** `ilk` / `son`: first / last bubble of a sender group · `ilk` / `son`: gönderen grubunun ilk / son balonu */
export type MesajSatiri = { tur: "oge"; id: string; oge: ZamanOgesi; ilk: boolean; son: boolean };
export type Satir = MesajSatiri | { tur: "yeni"; id: string } | { tur: "bosluk"; id: string };
export interface Gun {
  id: string;
  /** null = no date came with these rows · null = bu satırlarla tarih gelmedi */
  zaman: number | null;
  satirlar: Satir[];
}

/** Not said by anybody: they end the bubbles before them and start nothing · Kimsenin sözü değil: önceki balonları bitirir, kendileri dizi başlatmaz */
const SATIR_ARASI = new Set(["arama", "oda_olayi"]);

export class Gunler {
  #satirlar = new Map<string, Satir>();
  #gunler = new Map<string, Gun>();

  /** `yeniId`: the first unread message; `boslukla`: show the row for missing messages · `yeniId`: ilk okunmamış mesaj; `boslukla`: eksik mesajların satırını göster */
  kur(ogeler: readonly ZamanOgesi[], yeniId: string | null, boslukla: boolean): Gun[] {
    const gunler: Gun[] = [];
    let gun: Gun = { id: "basla", zaman: null, satirlar: [] };
    gunler.push(gun);
    let onceki: MesajSatiri | null = null;
    for (const o of ogeler) {
      if (o.tur === "tarih_ayirici") {
        // Clocks of other servers can put a day in the list twice · Başka sunucuların saati bir günü listeye iki kez sokabilir
        const kacinci = gunler.filter((g) => g.id === o.id || g.id.startsWith(`${o.id}.`)).length;
        gun = { id: kacinci ? `${o.id}.${kacinci}` : o.id, zaman: o.zaman, satirlar: [] };
        gunler.push(gun);
        onceki = null;
        continue;
      }
      if (o.tur === "okunmamis_ayirici") continue;
      if (o.tur === "bosluk") {
        if (boslukla) {
          gun.satirlar.push({ tur: "bosluk", id: o.id });
          onceki = null;
        }
        continue;
      }
      if (o.id === yeniId) {
        gun.satirlar.push({ tur: "yeni", id: "yeni" });
        onceki = null;
      }
      const s: MesajSatiri = { tur: "oge", id: o.id, oge: o, ilk: true, son: true };
      if (onceki && !SATIR_ARASI.has(o.tur) && !SATIR_ARASI.has(onceki.oge.tur) && onceki.oge.gonderen === o.gonderen && o.zaman - onceki.oge.zaman < GRUP_ARALIGI) {
        onceki.son = false;
        s.ilk = false;
      }
      gun.satirlar.push(s);
      onceki = s;
    }

    const satirlar = new Map<string, Satir>();
    const sonuc: Gun[] = [];
    for (const g of gunler) {
      if (g.satirlar.length === 0) continue;
      g.satirlar = g.satirlar.map((x) => {
        const e = this.#satirlar.get(x.id);
        const ayni = e && e.tur === x.tur && (x.tur !== "oge" || (e.tur === "oge" && e.oge === x.oge && e.ilk === x.ilk && e.son === x.son));
        const r = ayni ? e : x;
        satirlar.set(r.id, r);
        return r;
      });
      const eski = this.#gunler.get(g.id);
      sonuc.push(eski && eski.zaman === g.zaman && eski.satirlar.length === g.satirlar.length && eski.satirlar.every((x, i) => x === g.satirlar[i]) ? eski : g);
    }
    this.#satirlar = satirlar;
    this.#gunler = new Map(sonuc.map((g) => [g.id, g]));
    return sonuc;
  }
}
