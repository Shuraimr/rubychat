// The one send screen: which chat it is for, what has been chosen and how it will go out. It lives here and not in the chat, so resizing the window or
// turning the phone (which rebuilds the chat) no longer throws the chosen photos away, and a paste or a drop can add to the open screen.
// Tek gönderme ekranı: hangi sohbet için, ne seçildi, nasıl gidecek. Sohbetin içinde değil burada durur; pencere boyutu değişince ya da telefon
// dönünce (sohbet yeniden kurulur) seçilen fotoğraflar artık kaybolmaz ve yapıştırılan ya da bırakılan dosya açık ekrana eklenebilir.
import { bildirim } from "./bildirim.svelte";
import { medya, type GonderilecekOge } from "./medya.svelte";
import { tercihler } from "./tercihler.svelte";
import { GelenHatasi, KLASOR_EN_COK, type Gelen } from "../medya/gelen";
import { uzantidanTur } from "../medya/isleme";
import { m } from "../medya/metin";
import { AYNEN_GIDER, bosDuzenleme, duzenlendiMi, tahminiResimBoyutu, type MedyaKalitesi } from "../medya/resim";
import { resimIsi, resmiIncele } from "../medya/resimIsi";
import { resimUstveriSilinebilirMi } from "../medya/ustveri";
import { kareler, metaOku, videoAc, videoPlani } from "../medya/video";

export type Kaynak = "galeri" | "kamera" | "dosya";

export interface SecilenOge extends GonderilecekOge {
  id: number;
  mime: string;
  /** blob URL of the file itself · dosyanın kendisinin blob adresi */
  url: string;
  /** Small picture for the strip and, once sent, for the chat; the file itself would be decoded at full size there. · Şerit ve gönderince sohbet için küçük resim; dosyanın kendisi orada tam boyutta çözülürdü. */
  kucukUrl: string | null;
  /** The size (or that it cannot be read) is known · Boyutu (ya da okunamadığı) belli oldu */
  incelendi: boolean;
  kareler: string[];
  /** Real encoded size and what it was measured for · Gerçek kodlanmış boyut ve neyin ölçüsü olduğu */
  olcu: { anahtar: string; bayt: number } | null;
}

export const EN_COK_OGE = 10;
const KARE_SAYISI = 9;
/** Wide enough for the picture in the chat while it is being sent · Gönderilirken sohbette duran resme yetecek kadar geniş */
const KUCUK_KENAR = 480;

const olcuAnahtari = (o: SecilenOge, k: MedyaKalitesi) => `${k}|${JSON.stringify(o.duz)}`;
export const duzenlenebilirMi = (o: SecilenOge) => o.tur === "resim" && !!o.boyut && !AYNEN_GIDER.includes(o.mime);

class GonderEkrani {
  /** The chat it is open for; null = closed · Hangi sohbet için açık; null = kapalı */
  odaId = $state<string | null>(null);
  /** Opens the picker by itself; null = the files are on their way · Seçiciyi kendisi açar; null = dosyalar zaten geliyor */
  kaynak = $state<Kaynak | null>(null);
  ogeler = $state<SecilenOge[]>([]);
  secili = $state(0);
  aciklama = $state("");
  kalite = $state<MedyaKalitesi>("standart");
  /** A folder being packed ("" = files on their way), null = nothing is awaited · Paketlenen klasör ("" = dosyalar yolda), null = beklenen yok */
  bekleniyor = $state<string | null>(null);
  /** Where a drop or a paste goes: the chat whose message box is on the screen · Bırakılan ya da yapıştırılan nereye gider: yazı kutusu ekranda olan sohbet */
  alici = $state.raw<{ odaId: string; yazma: HTMLElement } | null>(null);

  #sayac = 0;
  /** Changes when the screen closes: what was still being read then belongs to no one. · Ekran kapanınca değişir: o sırada okunmakta olan artık kimsenin değildir. */
  #acilis = 0;
  #sira: Promise<void> = Promise.resolve();

  readonly secilen = $derived<SecilenOge | undefined>(this.ogeler[this.secili]);

  ac(odaId: string, kaynak: Kaynak | null) {
    if (this.odaId) return;
    void medya.baslat();
    this.kalite = tercihler.d.resimKalitesi;
    this.kaynak = kaynak;
    this.odaId = odaId;
  }

  /** Files from outside: opens the screen, or adds to the open one. A slow clipboard shows the screen at once. · Dışarıdan gelen dosyalar: ekranı açar ya da açık olana ekler. Yavaş pano ekranı hemen gösterir. */
  async getir(odaId: string, gelen: Gelen[] | Promise<Gelen[]>): Promise<number> {
    const hedef = this.odaId ?? odaId;
    const yavas = setTimeout(() => {
      this.ac(hedef, null);
      this.bekleniyor ??= "";
    }, 150);
    const liste = await Promise.resolve(gelen).catch(() => []);
    clearTimeout(yavas);
    if (liste.length) this.ac(hedef, null);
    if (this.odaId) await this.al(liste);
    return liste.length;
  }

  /** One group after the other, so two quick pastes keep their order. · Bir grup ötekinden sonra; hızlı iki yapıştırma sırasını korur. */
  al(gelenler: Gelen[]): Promise<void> {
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
      if (!this.ogeler.length) this.kapat();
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
      incelendi: false,
      duz: bosDuzenleme(),
      kalite: this.kalite,
      video: null,
      videoEl: null,
      kareler: [],
      olcu: null,
    });
    const o = this.ogeler.at(-1)!;
    if (o.tur === "resim") void this.#resmiIncele(o);
    else if (o.tur === "video") void this.#videoyuIncele(o);
    void this.#yokla(o).then((okunur) => {
      if (okunur && o.tur === "dosya") o.incelendi = true;
    });
  }

  async #resmiIncele(o: SecilenOge) {
    const i = await resmiIncele(o.dosya, o.mime, KUCUK_KENAR).catch(() => null);
    if (!this.ogeler.includes(o)) return;
    o.boyut = i?.boyut ?? null;
    o.kucukUrl = i && URL.createObjectURL(i.kucuk.blob);
    o.incelendi = true;
  }

  async #videoyuIncele(o: SecilenOge) {
    try {
      const v = await videoAc(o.url);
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
    o.kareler = await kareler(v, KARE_SAYISI).catch(() => []);
    v.removeAttribute("src");
    v.load();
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
    if (o.olcu?.anahtar === olcuAnahtari(o, kalite)) return o.olcu.bayt;
    return Math.min(o.dosya.size, tahminiResimBoyutu(o.boyut!, o.duz, kalite));
  }

  /** Replaces the estimate of the picture on the screen with its real size. · Ekrandaki resmin tahminini gerçek boyutuyla değiştirir. */
  async olc(o: SecilenOge) {
    const anahtar = olcuAnahtari(o, this.kalite);
    if (!duzenlenebilirMi(o) || o.olcu?.anahtar === anahtar || (this.kalite === "orijinal" && !duzenlendiMi(o.duz))) return;
    const h = await resimIsi("uret", o.dosya, { duz: $state.snapshot(o.duz), kalite: this.kalite, maksBayt: medya.hedefSinir, mime: o.mime }, true).catch(() => null);
    if (h) o.olcu = { anahtar, bayt: duzenlendiMi(o.duz) ? h.blob.size : Math.min(h.blob.size, o.dosya.size) };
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
  readonly sinirAsiyor = $derived(this.kalite === "orijinal" && this.ogeler.some((o) => !!o.video && this.videoPlan(o).siniriAsiyor));
  /** Only what has to be known first holds the button back: a photo can go while it is still being looked at. · Düğmeyi yalnızca önce bilinmesi gereken bekletir: fotoğraf incelenirken de gidebilir. */
  readonly hazir = $derived(
    this.ogeler.length > 0 && this.bekleniyor === null && !this.sinirAsiyor && this.ogeler.every((o) => o.incelendi || (o.tur === "resim" && !this.ustverisiKalir(o))),
  );

  gonder() {
    if (!this.odaId || !this.hazir) return;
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
    medya.gonder(this.odaId, liste, this.aciklama);
    this.kapat(kalan);
  }

  kaldir(i: number) {
    const [o] = this.ogeler.splice(i, 1);
    if (o) this.#birak(o);
    if (!this.ogeler.length) this.kapat();
    else this.secili = Math.min(this.secili, this.ogeler.length - 1);
  }

  #birak(o: SecilenOge, kalan?: Set<string | null>) {
    for (const u of new Set([o.url, o.onizlemeUrl, o.kucukUrl])) if (u && !kalan?.has(u)) URL.revokeObjectURL(u);
  }

  kapat(kalan?: Set<string | null>) {
    this.#acilis++;
    this.odaId = null;
    for (const o of this.ogeler) this.#birak(o, kalan);
    this.ogeler = [];
    this.secili = 0;
    this.aciklama = "";
    this.bekleniyor = null;
  }
}

export const gonderEkrani = new GonderEkrani();
