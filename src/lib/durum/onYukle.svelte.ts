// Decides which rooms are kept warm. Score = how often and how recently the user visits (halves every 5 days) + unread / mention / pinned.
// Messages already on this device are always worth preparing: at start and offline too, so a tapped room opens with them. The network is only used
// when it is fair to: on mobile data for the best few, with low battery or data saver not at all. A hidden app prepares nothing.
// Hangi odaların sıcak tutulacağına karar verir. Puan = ne sıklıkla ve ne kadar yakında ziyaret edildiği (5 günde yarılanır) + okunmamış /
// bahsedilme / sabit. Bu cihazda zaten duran mesajları hazırlamak hep değer: açılışta ve çevrimdışıyken de; dokunulan oda onlarla açılır. Ağ yalnızca
// uygun olunca kullanılır: mobil veride en iyiler için, düşük pil ya da veri tasarrufunda hiç. Gizli uygulama hiçbir şey hazırlamaz.
import { odalariHazirla } from "../api/komutlar";
import type { OdaOzeti } from "../api/tipler";
import { dikkatIster } from "./odalar.svelte";

const DEPO = "rubychat.ziyaret";
const DEPO_OLCUM = "rubychat.acilisMs";
const YARILANMA = 5 * 24 * 3600e3;
/** Order: first these (high score + top visible rooms), the rest shortly after on Wi-Fi · Sıra: önce bunlar (yüksek puan + üstteki görünür odalar), kalanı Wi-Fi'de kısa süre sonra */
const ONCELIKLI = 6;
const MOBIL = 4;
const HEPSI = 12;

type Ziyaret = Record<string, { p: number; t: number }>;
function oku<T>(anahtar: string, yedek: T): T {
  try {
    return (JSON.parse(localStorage.getItem(anahtar) ?? "null") as T) ?? yedek;
  } catch {
    return yedek;
  }
}
function yaz(anahtar: string, deger: unknown) {
  try {
    localStorage.setItem(anahtar, JSON.stringify(deger));
  } catch {
    /* not persisted · saklanamadı */
  }
}

interface Baglanti { type?: string; saveData?: boolean; effectiveType?: string }
interface Pil { charging: boolean; level: number }
const baglanti = () => (navigator as unknown as { connection?: Baglanti }).connection;

class OnYukle {
  #ziyaret: Ziyaret = oku<Ziyaret>(DEPO, {});
  #liste: OdaOzeti[] = [];
  /** Optional visible room ids reported by the chat list viewport · Sohbet listesi görünümünün bildirdiği isteğe bağlı görünür oda kimlikleri */
  #gorunen: string[] = [];
  #acik: string | null = null;
  #cevrimici = false;
  #son = "";
  #z: ReturnType<typeof setTimeout> | undefined;
  #bosta: ReturnType<typeof setTimeout> | undefined;
  #pil: Pil | null = null;

  baslat(): () => void {
    void (navigator as unknown as { getBattery?: () => Promise<Pil> }).getBattery?.().then((p) => (this.#pil = p)).catch(() => {});
    const gorunur = () => (document.hidden ? this.duraklat() : this.#planla(500));
    document.addEventListener("visibilitychange", gorunur);
    return () => {
      document.removeEventListener("visibilitychange", gorunur);
      clearTimeout(this.#z);
      clearTimeout(this.#bosta);
      this.#cevrimici = false;
      this.#liste = [];
      this.#gorunen = [];
      this.#son = "";
    };
  }

  /** The room list or the connection changed · Oda listesi ya da bağlantı değişti */
  guncelle(liste: OdaOzeti[], cevrimici: boolean) {
    const oncekiCevrimici = this.#cevrimici;
    this.#liste = liste;
    this.#cevrimici = cevrimici;
    // Do not keep pushing back an already-scheduled initial warmup on every incoming message tick.
    // Gelen her mesajda zaten planlanmış ilk ısınmayı sürekli erteleme.
    if (!this.#z || (!oncekiCevrimici && cevrimici)) this.#planla(this.#son ? 1000 : 150);
  }

  /** Optional hint from the chat list about which rooms are currently scrolled into view. · Sohbet listesinden şu an ekranda görünen odalar için isteğe bağlı ipucu. */
  gorunenler(idler: string[]) {
    this.#gorunen = idler.slice(0, HEPSI);
    if (!this.#z) this.#planla(500);
  }

  /** The user opened a room: count the visit and stay out of its way · Kullanıcı oda açtı: ziyareti say, yolundan çekil */
  odaAcildi(id: string) {
    const simdi = Date.now();
    this.#ziyaret[id] = { p: this.#puan(id, simdi) + 1, t: simdi };
    const sirali = Object.entries(this.#ziyaret).sort((a, b) => b[1].t - a[1].t);
    this.#ziyaret = Object.fromEntries(sirali.slice(0, 100));
    yaz(DEPO, this.#ziyaret);
    this.#acik = id;
    this.duraklat();
    this.#planla(2000);
  }
  odaKapandi(id: string) {
    if (this.#acik === id) this.#acik = null;
  }

  /** Nothing new starts; what is running (at most two rooms) finishes · Yenisi başlamaz; süren (en çok iki oda) biter */
  duraklat() {
    clearTimeout(this.#z);
    this.#z = undefined;
    clearTimeout(this.#bosta);
    this.#bosta = undefined;
    if (this.#son) void odalariHazirla([], false).catch(() => {});
    this.#son = "";
  }
  sil() {
    this.#ziyaret = {};
    this.#gorunen = [];
    this.#acik = null;
    try {
      localStorage.removeItem(DEPO);
    } catch {
      /* ignore · yoksay */
    }
  }

  #puan(id: string, simdi: number): number {
    const z = this.#ziyaret[id];
    return z ? z.p * 2 ** (-(simdi - z.t) / YARILANMA) : 0;
  }
  #planla(ms: number) {
    clearTimeout(this.#z);
    this.#z = setTimeout(() => {
      this.#z = undefined;
      this.#calistir();
    }, ms);
  }
  /** May the network be used for this? · Bunun için ağ kullanılabilir mi? */
  #agVar(): boolean {
    const b = baglanti();
    if (!this.#cevrimici || b?.saveData || /2g/.test(b?.effectiveType ?? "")) return false;
    return !this.#pil || this.#pil.charging || this.#pil.level >= 0.15;
  }
  #calistir() {
    if (document.hidden || this.#liste.length === 0) return;
    const ag = this.#agVar();
    const mobil = ag && baglanti()?.type === "cellular";
    const simdi = Date.now();
    const adaylar = this.#liste.filter((o) => !o.davet && !o.alan && o.id !== this.#acik);
    // Visible order matches the chat list: pinned first, then newest activity (or explicit viewport ids when reported).
    // Görünür sıra sohbet listesini izler: önce sabitliler, sonra en yeni etkinlik (veya bildirildiyse görünüm kimlikleri).
    const ustSirali = [...adaylar.filter((o) => o.sabit), ...adaylar.filter((o) => !o.sabit)].map((o) => o.id);
    const gorunenKume = new Set(this.#gorunen.length > 0 ? this.#gorunen : ustSirali.slice(0, ONCELIKLI));
    const puanli = adaylar
      .map((o) => {
        const gecen = o.sonZaman ? (simdi - o.sonZaman) / 3600e3 : 1e6;
        // Unread counts more while it is fresh; a room nobody visits does not win by noise alone. · Okunmamış tazeyken daha çok sayılır; kimsenin girmediği oda yalnızca gürültüyle öne geçmez.
        const taze = gecen < 24 ? 1 : 0.4;
        const okunmamis = o.bahsedilme > 0 ? 4 : dikkatIster(o) ? (o.dm ? 3 : 1.2) * taze : 0;
        // Visible rooms on the first screen get a gentle boost so fresh starts warm what the user is looking at right away.
        // İlk ekrandaki görünür odalar hafif öncelik alır; yeni açılışlarda kullanıcının baktığı odalar hemen ısınır.
        const gorunurEk = gorunenKume.has(o.id) ? 1.0 : 0;
        return { id: o.id, p: Math.min(8, this.#puan(o.id, simdi)) + okunmamis + (o.sabit ? 1.5 : 0) + gorunurEk };
      })
      .sort((x, y) => y.p - x.p);
    const ilkLimit = mobil ? MOBIL : ONCELIKLI;
    const iyi = puanli.filter((x) => x.p > 0.5).slice(0, ilkLimit).map((x) => x.id);
    // Fill any remaining slots in the first batch with the top visible rooms so opening them is instant even without visit history.
    // İlk grupta boş yer kalırsa üstteki görünür odalarla tamamla; ziyaret geçmişi olmadan da açılış anında olsun.
    for (const id of ustSirali) {
      if (iyi.length >= ilkLimit) break;
      if (!iyi.includes(id)) iyi.push(id);
    }
    const iyiImza = this.#imza(iyi, ag);
    // The wider list already starts with these: nothing new to ask. · Geniş liste zaten bunlarla başlıyor: istenecek yeni şey yok.
    if (iyi.length > 0 && (this.#son === iyiImza || this.#son.startsWith(`${iyiImza}|`))) return;
    this.#gonder(iyi, ag);
    // Wi-Fi / desktop: warm the next visible rooms shortly after instead of waiting 8 seconds. · Wi-Fi / masaüstü: 8 sn beklemek yerine kısa süre sonra sonraki görünür odaları da ısıt.
    clearTimeout(this.#bosta);
    if (!mobil) {
      const geri = ustSirali.filter((id) => !iyi.includes(id));
      if (geri.length > 0) {
        this.#bosta = setTimeout(() => {
          this.#bosta = undefined;
          // The first ones stay warm; all the others at least get their last messages onto this device, so a chat not opened for weeks
          // does not start by waiting for the server. · İlkler sıcak kalır; ötekilerin de hiç değilse son mesajları bu cihaza iner:
          // haftalardır açılmayan sohbet sunucuyu bekleyerek başlamasın.
          this.#gonder([...iyi, ...geri], ag);
        }, ag ? 2500 : 500);
      }
    }
  }
  #imza = (idler: string[], ag: boolean) => `${ag ? "ag" : "yerel"}|${idler.join("|")}`;
  #gonder(idler: string[], ag: boolean) {
    const imza = this.#imza(idler, ag);
    if (idler.length === 0 || imza === this.#son || document.hidden) return;
    this.#son = imza;
    void odalariHazirla(idler, ag).catch(() => {});
  }
}
export const onYukle = new OnYukle();

// ---- How long does opening take? (Hakkında shows the averages) · Açılış ne kadar sürüyor? (Hakkında ortalamaları gösterir) ----
interface Olcum { hazir: number[]; soguk: number[] }
/** Starts the clock; the returned function stops it at the first real list · Saati başlatır; dönen işlev ilk gerçek listede durdurur */
export function acilisOlc(hazirdi: boolean): () => void {
  const bas = performance.now();
  let bitti = false;
  return () => {
    if (bitti) return;
    bitti = true;
    const o = oku<Olcum>(DEPO_OLCUM, { hazir: [], soguk: [] });
    const dizi = hazirdi ? o.hazir : o.soguk;
    dizi.push(Math.round(performance.now() - bas));
    if (dizi.length > 20) dizi.shift();
    yaz(DEPO_OLCUM, o);
  };
}
export function acilisOrtalamasi(): { hazir: number | null; soguk: number | null } {
  const o = oku<Olcum>(DEPO_OLCUM, { hazir: [], soguk: [] });
  // Median: one slow opening must not hide the rest. · Ortanca: tek yavaş açılış gerisini gizlemesin.
  const orta = (d: number[]) => (d.length ? [...d].sort((a, b) => a - b)[d.length >> 1] : null);
  return { hazir: orta(o.hazir), soguk: orta(o.soguk) };
}
