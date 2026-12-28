// Files waiting in a chat's message box: what has been chosen and how it will go out. Every room has a tray of its own, so files never end up in another
// chat, and like the unsent text they are still there on coming back. It lives here and not in the chat, so resizing the window or turning the
// phone (which rebuilds the chat) does not throw them away. A tap on one opens the editor (medya/MedyaAkisi.svelte); sending is the message box's.
// Sohbetin yazı kutusunda bekleyen dosyalar: ne seçildi, nasıl gidecek. Her odanın kendi tepsisi vardır; dosyalar başka sohbete gitmez ve
// gönderilmemiş yazı gibi, dönünce yerinde durur. Sohbetin içinde değil burada yaşar; pencere boyutu değişince ya da telefon dönünce (sohbet
// yeniden kurulur) kaybolmazlar. Birine dokunmak düzenleyiciyi açar (medya/MedyaAkisi.svelte); göndermek yazı kutusunun işidir.
import { bildirim } from "./bildirim.svelte";
import { medya, type EkYazisi, type GonderilecekOge } from "./medya.svelte";
import { tercihler } from "./tercihler.svelte";
import { GelenHatasi, KLASOR_EN_COK, type Gelen } from "../medya/gelen";
import { uzantidanTur } from "../medya/isleme";
import { m } from "../medya/metin";
import { AYNEN_GIDER, bosDuzenleme, duzenlendiMi, tahminiResimBoyutu, type MedyaKalitesi, type ResimOlcumu } from "../medya/resim";
import { resimIsi, resmiIncele } from "../medya/resimIsi";
import { resimUstveriSilinebilirMi } from "../medya/ustveri";
import { kareler, metaOku, posterAl, videoAc, videoKapat, videoPlani } from "../medya/video";

export interface SecilenOge extends GonderilecekOge {
  id: number;
  mime: string;
  /** blob URL of the file itself · dosyanın kendisinin blob adresi */
  url: string;
  /** Small picture for the strip and, once sent, for the chat; the file itself would be decoded at full size there. · Şerit ve gönderince sohbet için küçük resim; dosyanın kendisi orada tam boyutta çözülürdü. */
  kucukUrl: string | null;
  olcum: ResimOlcumu | null;
  /** The size (or that it cannot be read) is known · Boyutu (ya da okunamadığı) belli oldu */
  incelendi: boolean;
  kareler: string[];
}

export const EN_COK_OGE = 10;
const KARE_SAYISI = 9;
/** Wide enough for the picture in the chat while it is being sent · Gönderilirken sohbette duran resme yetecek kadar geniş */
const KUCUK_KENAR = 480;

export const duzenlenebilirMi = (o: SecilenOge) => o.tur === "resim" && !!o.boyut && !AYNEN_GIDER.includes(o.mime);

export class Tepsi {
  ogeler = $state<SecilenOge[]>([]);
  secili = $state(0);
  kalite = $state<MedyaKalitesi>(tercihler.d.resimKalitesi);
  /** A folder being packed ("" = files on their way), null = nothing is awaited · Paketlenen klasör ("" = dosyalar yolda), null = beklenen yok */
  bekleniyor = $state<string | null>(null);
  // Plain getters, not $derived: the tray outlives the message box that first asked for it, and a $derived freezes when the component it was made in closes.
  // $derived değil düz okuyucu: tepsi, onu ilk isteyen yazı kutusundan uzun yaşar; $derived ise içinde doğduğu bileşen kapanınca donar.
  get dolu(): boolean {
    return this.ogeler.length > 0 || this.bekleniyor !== null;
  }

  #sayac = 0;
  constructor(readonly odaId: string) {}

  /** Changes when the tray is emptied: what was still being read then belongs to no one. · Tepsi boşalınca değişir: o sırada okunmakta olan artık kimsenin değildir. */
  #acilis = 0;
  #sira: Promise<void> = Promise.resolve();

  get secilen(): SecilenOge | undefined {
    return this.ogeler[this.secili];
  }

  /** Files from outside. A slow clipboard shows at once that something is coming. · Dışarıdan gelen dosyalar. Yavaş pano bir şeyin geldiğini hemen gösterir. */
  async getir(gelen: Gelen[] | Promise<Gelen[]>): Promise<number> {
    const yavas = setTimeout(() => (this.bekleniyor ??= ""), 150);
    const liste = await Promise.resolve(gelen).catch(() => []);
    clearTimeout(yavas);
    await this.al(liste);
    return liste.length;
  }

  /** One group after the other, so two quick pastes keep their order. · Bir grup ötekinden sonra; hızlı iki yapıştırma sırasını korur. */
  al(gelenler: Gelen[]): Promise<void> {
    void medya.baslat();
    if (!this.ogeler.length) this.kalite = tercihler.d.resimKalitesi;
    const acilis = this.#acilis;
    return (this.#sira = this.#sira.then(async () => {
      for (const g of gelenler) {
        if (acilis !== this.#acilis) return;
        if (this.ogeler.length >= EN_COK_OGE) {
          bildirim.goster(m("enCokOge", { n: EN_COK_OGE }), 3500);
          break;
        }
        try {
          this.bekleniyor = g instanceof File ? "" : g.ad;
          const d = g instanceof File ? g : await g.paketle(medya.yuklemeSiniri);
          // An empty file is never sent: that is what a folder or a path we may not open turns into. · Boş dosya hiç gönderilmez: klasör ya da açamadığımız yol buna dönüşür.
          if (!d.size) throw new GelenHatasi("bos", d.name);
          if (acilis === this.#acilis) this.#ekle(d);
        } catch (e) {
          this.#alinamadi(e instanceof GelenHatasi ? e : new GelenHatasi("okunamadi", g instanceof File ? g.name : g.ad));
        }
      }
      if (acilis !== this.#acilis) return;
      this.bekleniyor = null;
    }));
  }

  #alinamadi(h: GelenHatasi) {
    const mb = Math.max(1, Math.round(medya.yuklemeSiniri / 1_048_576));
    bildirim.goster(m(`gelen_${h.neden}`, { ad: h.ad, mb, n: KLASOR_EN_COK }), 5000, { tur: "hata" });
  }

  /** One byte is enough to tell a readable file. It runs beside the preview, which would otherwise wait 100 ms for it. · Okunabilir dosyayı ayırmaya bir bayt yeter. Önizlemenin yanında yürür; yoksa önizleme onu 100 ms beklerdi. */
  async #yokla(o: SecilenOge): Promise<boolean> {
    const okunur = await o.dosya.slice(0, 1).arrayBuffer().then(() => true, () => false);
    const i = this.ogeler.indexOf(o);
    if (!okunur && i >= 0) {
      this.kaldir(i);
      this.#alinamadi(new GelenHatasi("okunamadi", o.dosya.name));
    }
    return okunur && i >= 0;
  }

  #ekle(dosya: File) {
    // Some pickers (Android above all) give an empty type: fall back to the extension. · Bazı seçiciler (özellikle Android) türü boş verir: uzantıya düş.
    const mime = dosya.type || uzantidanTur(dosya.name);
    const url = URL.createObjectURL(dosya);
    this.ogeler.push({
      id: this.#sayac++,
      dosya,
      mime,
      tur: mime.startsWith("image/") ? "resim" : mime.startsWith("video/") ? "video" : "dosya",
      url,
      onizlemeUrl: url,
      kucukUrl: null,
      boyut: null,
      olcum: null,
      incelendi: false,
      duz: bosDuzenleme(),
      kalite: this.kalite,
      video: null,
      videoEl: null,
      kareler: [],
    });
    const o = this.ogeler.at(-1)!;
    if (o.tur === "resim") void this.#resmiIncele(o);
    else if (o.tur === "video") void this.#videoyuIncele(o);
    void this.#yokla(o).then((okunur) => {
      if (okunur && o.tur === "dosya") o.incelendi = true;
    });
  }

  async #resmiIncele(o: SecilenOge) {
    const i = await resmiIncele(o.dosya, o.mime, KUCUK_KENAR, true).catch(() => null);
    if (!this.ogeler.includes(o)) return;
    o.boyut = i?.boyut ?? null;
    o.olcum = i?.olcum ?? null;
    o.kucukUrl = i && URL.createObjectURL(i.kucuk.blob);
    o.incelendi = true;
  }

  async #videoyuIncele(o: SecilenOge) {
    try {
      const v = await videoAc(o.url);
      // Taken out of the tray meanwhile · Bu arada tepsiden çıkarıldı
      if (!this.ogeler.includes(o)) return videoKapat(v);
      const { sure, genislik, yukseklik } = metaOku(v);
      o.videoEl = v;
      o.video = { sure, basla: 0, bitis: sure, sessiz: false, genislik, yukseklik };
    } catch {
      /* no codec for it here: it still goes, as it is · burada kod çözücüsü yok: yine de olduğu gibi gider */
    }
    o.incelendi = true;
    if (!o.video) return;
    // A second element: the preview and the poster frame must not be seeked under each other. · İkinci bir öğe: önizleme ile poster karesi birbirinin altında sarılmamalı.
    const v = await videoAc(o.url).catch(() => null);
    if (!v) return;
    // A sharp first frame for the tray and the editor; the strip's frames are only 96 px high. · Tepsi ve düzenleyici için net ilk kare; şeridin kareleri yalnızca 96 px yüksekliğindedir.
    const ilk = this.ogeler.includes(o) ? await posterAl(v) : null;
    if (ilk && this.ogeler.includes(o)) o.kucukUrl = URL.createObjectURL(ilk.blob);
    // Sent or removed already: nobody will see the strip. · Çoktan gönderildi ya da çıkarıldı: şeridi kimse görmeyecek.
    if (this.ogeler.includes(o)) o.kareler = await kareler(v, KARE_SAYISI).catch(() => []);
    videoKapat(v);
  }

  // ---- What it will weigh · Ne kadar tutacak ----

  videoPlan(o: SecilenOge, kalite = this.kalite) {
    const v = o.video!;
    return videoPlani(v.bitis - v.basla, v.sure, o.dosya.size, kalite, v.sessiz, medya.hedefSinir, v.genislik, v.yukseklik);
  }

  /** Bytes one item will take at a quality · Bir öğenin verilen kalitede tutacağı bayt */
  boyut(o: SecilenOge, kalite = this.kalite): number {
    if (o.tur === "video" && o.video && medya.yetenek.videoSikistirma) return this.videoPlan(o, kalite).tahminiBoyut;
    if (!duzenlenebilirMi(o) || (kalite === "orijinal" && !duzenlendiMi(o.duz))) return o.dosya.size;
    return Math.min(o.dosya.size, tahminiResimBoyutu(o.boyut!, o.duz, kalite, o.olcum));
  }

  /** The picture on the screen follows the edit; only the newest edit counts. · Ekrandaki resim düzenlemeyi izler; yalnızca en son düzenleme geçerlidir. */
  async yenidenCiz(o: SecilenOge) {
    const duz = $state.snapshot(o.duz);
    const [b, k] = duzenlendiMi(duz)
      ? [await resimIsi("ciz", o.dosya, { duz, kenar: 1600 }, true), await resimIsi("ciz", o.dosya, { duz, kenar: KUCUK_KENAR })]
      : [null, (await resmiIncele(o.dosya, o.mime, KUCUK_KENAR))?.kucuk.blob];
    if (!this.ogeler.includes(o) || JSON.stringify(duz) !== JSON.stringify(o.duz)) return;
    if (o.onizlemeUrl !== o.url) URL.revokeObjectURL(o.onizlemeUrl!);
    if (o.kucukUrl) URL.revokeObjectURL(o.kucukUrl);
    o.onizlemeUrl = b ? URL.createObjectURL(b) : o.url;
    o.kucukUrl = k ? URL.createObjectURL(k) : null;
  }

  dondur(o: SecilenOge) {
    o.duz.dondur = ((o.duz.dondur + 90) % 360) as typeof o.duz.dondur;
    o.duz.kirp = null; // it was drawn for the old orientation · eski yön için çizilmişti
    void this.yenidenCiz(o);
  }

  // ---- Before sending · Göndermeden önce ----

  /** With an encoder every video is written anew; without one (Windows) only the MP4 family can be cleaned. · Kodlayıcı varken her video yeniden yazılır; yokken (Windows) yalnızca MP4 ailesi temizlenebilir. */
  ustverisiKalir(o: SecilenOge): boolean {
    if (!tercihler.d.gizlilikUstveriSil || o.tur === "dosya" || AYNEN_GIDER.includes(o.mime)) return false;
    if (o.tur === "resim") return !resimUstveriSilinebilirMi(!!o.boyut, o.mime);
    return !o.video || (!medya.yetenek.videoSikistirma && !/^video\/(mp4|quicktime|x-m4v|3gpp)$/.test(o.mime));
  }

  /** "Original" videos the server would refuse · Sunucunun geri çevireceği "orijinal" videolar */
  get sinirAsiyor(): boolean {
    return this.kalite === "orijinal" && this.ogeler.some((o) => !!o.video && this.videoPlan(o).siniriAsiyor);
  }
  /** Only what has to be known first holds the button back: a photo can go while it is still being looked at. · Düğmeyi yalnızca önce bilinmesi gereken bekletir: fotoğraf incelenirken de gidebilir. */
  get hazir(): boolean {
    return this.ogeler.length > 0 && this.bekleniyor === null && !this.sinirAsiyor && this.ogeler.every((o) => o.incelendi || (o.tur === "resim" && !this.ustverisiKalir(o)));
  }

  gonder(yazi: EkYazisi) {
    if (!this.hazir) return;
    // Plain objects (not $state proxies) go to the queue, and with them the preview each one keeps in the chat. · Kuyruğa düz nesneler ($state vekilleri değil) gider; her birinin sohbette duran önizlemesi de onlarla.
    const liste = this.ogeler.map((o): GonderilecekOge => ({
      dosya: o.dosya,
      tur: o.tur,
      boyut: $state.snapshot(o.boyut),
      duz: $state.snapshot(o.duz),
      kalite: this.kalite,
      video: $state.snapshot(o.video),
      videoEl: o.videoEl,
      onizlemeUrl: (o.tur === "resim" && o.kucukUrl) || o.onizlemeUrl,
    }));
    const kalan = new Set(liste.map((o) => o.onizlemeUrl));
    medya.gonder(this.odaId, liste, yazi);
    this.bosalt(kalan);
  }

  kaldir(i: number) {
    const [o] = this.ogeler.splice(i, 1);
    if (o) this.#birak(o);
    if (!this.ogeler.length && gonderEkrani.duzenlenen === this) gonderEkrani.duzenlenen = null;
    this.secili = Math.max(0, Math.min(this.secili, this.ogeler.length - 1));
  }

  #birak(o: SecilenOge, kalan?: Set<string | null>) {
    for (const u of new Set([o.url, o.onizlemeUrl, o.kucukUrl])) if (u && !kalan?.has(u)) URL.revokeObjectURL(u);
    // What is on its way still needs it for the cover (medya.svelte.ts closes it). · Yola çıkanın kapağı için hâlâ gerekir (medya.svelte.ts kapatır).
    if (!kalan) videoKapat(o.videoEl);
  }

  bosalt(kalan?: Set<string | null>) {
    this.#acilis++;
    if (gonderEkrani.duzenlenen === this) gonderEkrani.duzenlenen = null;
    for (const o of this.ogeler) this.#birak(o, kalan);
    this.ogeler = [];
    this.secili = 0;
    this.bekleniyor = null;
  }
}

class GonderEkrani {
  /** Where a drop or a paste goes: the chat whose message box is on the screen · Bırakılan ya da yapıştırılan nereye gider: yazı kutusu ekranda olan sohbet */
  alici = $state.raw<{ odaId: string; yazma: HTMLElement } | null>(null);
  /** The tray whose chosen file is open in the editor · Seçili dosyası düzenleyicide açık olan tepsi */
  duzenlenen = $state.raw<Tepsi | null>(null);
  #tepsiler = new Map<string, Tepsi>();

  tepsi(odaId: string): Tepsi {
    let x = this.#tepsiler.get(odaId);
    if (!x) this.#tepsiler.set(odaId, (x = new Tepsi(odaId)));
    return x;
  }
  /** Signed out · Oturum kapandı */
  kapat() {
    for (const x of this.#tepsiler.values()) x.bosalt();
    this.#tepsiler.clear();
  }
}

export const gonderEkrani = new GonderEkrani();
