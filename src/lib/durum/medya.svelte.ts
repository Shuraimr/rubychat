// Media sending queue: prepares each chosen item (image re-encode, video transcode, thumbnail), uploads it to the Rust cache and
// hands it to the send queue. While that runs, the item shows as a "pending" bubble (see medya/MedyaBekleyenler.svelte); once Rust
// has queued it, the SDK's own local echo (with upload progress) takes over in the timeline and the pending entry disappears.
// Medya gönderim kuyruğu: seçilen her öğeyi hazırlar (resim yeniden kodlama, video dönüşümü, küçük resim), Rust önbelleğine yükler ve
// gönderim kuyruğuna verir. Bu sürerken öğe "bekleyen" balon olarak görünür (bkz. medya/MedyaBekleyenler.svelte); Rust sıraya
// alınca zaman çizelgesinde SDK'nın kendi yerel yankısı (yükleme ilerlemesiyle) devralır ve bekleyen kayıt kalkar.
import { medyaGonder, medyaTemizle, medyaYetenekleri, videoAkilliSikistir, videoSikistirmayiIptal, yuklemeSiniri } from "../api/komutlar";
import { medyaIlerleme } from "../api/olaylar";
import type { AkilliVideoIstegi, AkilliVideoSonucu, Hata, MedyaTuru, MedyaYetenekleri } from "../api/tipler";
import {
  adDegistir,
  cizCanvas,
  dosyaYukle,
  duzenlendiMi,
  kucukResim,
  resimSigdir,
  uzantiBul,
  type Duzenleme,
  type HazirResim,
  type ResimKalitesi,
  uzantidanTur,
  AYNEN_GIDER,
} from "../medya/isleme";
import { gizliDosyaAdi, resimUstveriSil } from "../medya/ustveri";
import { t } from "../i18n";
import { m } from "../medya/metin";
import { posterAl, VARSAYILAN_SINIR_BAYT, videoPlani, type VideoKalitesi } from "../medya/video";
import { bildirim } from "./bildirim.svelte";
import { tercihler } from "./tercihler.svelte";

export interface VideoAyari {
  sure: number;
  basla: number;
  bitis: number;
  sessiz: boolean;
  kalite: VideoKalitesi;
  genislik: number;
  yukseklik: number;
}

/** One item the user chose in the flow · Kullanıcının akışta seçtiği tek öğe */
export interface GonderilecekOge {
  dosya: File;
  tur: MedyaTuru;
  /** decoded image (null for videos / files / undecodable images) · çözülmüş resim (video / dosya / çözülemeyen resimde null) */
  bitmap: ImageBitmap | null;
  duz: Duzenleme;
  kalite: ResimKalitesi;
  video: VideoAyari | null;
  /** loaded <video> used for the poster frame · poster karesi için yüklü <video> */
  videoEl: HTMLVideoElement | null;
  /** blob URL of a preview; ownership passes to the queue on send · önizleme blob adresi; gönderilince sahiplik kuyruğa geçer */
  onizlemeUrl: string | null;
}

export type BekleyenAsama = "hazirlaniyor" | "sikistiriliyor" | "yukleniyor" | "hata";

export interface Bekleyen {
  yerelId: string;
  odaId: string;
  tur: MedyaTuru;
  ad: string;
  onizleme: string | null;
  genislik: number | null;
  yukseklik: number | null;
  asama: BekleyenAsama;
  /** 0..100 */
  yuzde: number;
}

function birak(o: GonderilecekOge) {
  o.bitmap?.close();
  o.videoEl?.removeAttribute("src");
}

class MedyaDurumu {
  bekleyenler = $state<Bekleyen[]>([]);
  yetenek = $state<MedyaYetenekleri>({ videoSikistirma: false, sistemBildirimi: false });
  /** Homeserver upload limit in bytes (defaults to 100 MiB when unknown) · Sunucunun yükleme sınırı (bayt; bilinmiyorsa 100 MiB) */
  yuklemeSiniri = $state<number>(VARSAYILAN_SINIR_BAYT);
  #sayac = 0;
  #iptal = new Set<string>();
  #basladi = false;

  /** Target byte budget = 95% of the server's max upload size · Hedef bayt bütçesi = sunucu sınırının %95'i */
  get hedefSinir(): number {
    return Math.floor(this.yuklemeSiniri * 0.95);
  }

  /** Reads device capabilities, server upload limit (cached in Rust) and listens to compression progress. Safe to call many times. */
  /** Cihaz yeteneklerini ve sunucu yükleme sınırını (Rust'ta önbellekli) okur, sıkıştırma ilerlemesini dinler. Çok kez çağrılabilir. */
  async baslat() {
    void yuklemeSiniri()
      .then((s) => {
        if (s > 0) this.yuklemeSiniri = s;
      })
      .catch(() => {});
    if (this.#basladi) return;
    this.#basladi = true;
    try {
      this.yetenek = await medyaYetenekleri();
    } catch {
      /* keep the defaults · varsayılanları koru */
    }
    await medyaIlerleme((o) => {
      const b = this.bekleyenler.find((x) => x.yerelId === o.yerelId);
      // The first 15 % was copying the file into the cache, the rest is the native transcode. · İlk %15 dosyayı önbelleğe kopyalamaydı, kalanı yerel dönüşüm.
      if (b && b.asama !== "hata") b.yuzde = Math.round(15 + o.yuzde * 0.85);
    });
  }

  oda(odaId: string): Bekleyen[] {
    return this.bekleyenler.filter((b) => b.odaId === odaId);
  }

  /** Cancel while preparing; a running native transcode is stopped too. · Hazırlanırken iptal; süren yerel dönüşüm de durdurulur. */
  iptalEt(yerelId: string) {
    this.#iptal.add(yerelId);
    const b = this.bekleyenler.find((x) => x.yerelId === yerelId);
    if (b?.asama === "sikistiriliyor") void videoSikistirmayiIptal().catch(() => {});
    if (b?.asama === "hata") this.#kaldir(yerelId);
    // Not begun, or waiting for its turn: gone from the screen now; the work sees the mark when it gets there.
    // Başlamadı ya da sırasını bekliyor: ekrandan şimdi gider; iş oraya gelince işareti görür.
    if (b?.asama === "hazirlaniyor") this.#gizle(yerelId);
  }

  /** One video at a time in all chats together: the encoder, its progress and its stop button are one. Without the line, cancelling one video
   *  stopped another, and two at once finish later than one after the other. Null = cancelled while waiting.
   *  Bütün sohbetlerde birlikte her seferinde tek video: kodlayıcı, ilerlemesi ve durdurması tektir. Sıra yokken bir videonun iptali ötekini
   *  durduruyordu; ikisi birden, art arda olandan geç de biter. null = beklerken iptal edildi. */
  #videoSirasi: Promise<unknown> = Promise.resolve();
  #siraylaKodla(b: Bekleyen, istek: AkilliVideoIstegi): Promise<AkilliVideoSonucu | null> {
    const benim = this.#videoSirasi.then(() => {
      if (this.#iptal.has(b.yerelId)) return null;
      b.asama = "sikistiriliyor";
      return videoAkilliSikistir(istek);
    });
    this.#videoSirasi = benim.catch(() => {});
    return benim;
  }

  kapat(yerelId: string) {
    this.#kaldir(yerelId);
  }

  #gizle(yerelId: string) {
    const b = this.bekleyenler.find((x) => x.yerelId === yerelId);
    if (b?.onizleme) URL.revokeObjectURL(b.onizleme);
    this.bekleyenler = this.bekleyenler.filter((x) => x.yerelId !== yerelId);
  }

  #kaldir(yerelId: string) {
    this.#gizle(yerelId);
    this.#iptal.delete(yerelId);
  }

  /** Queues the items one after another. The caption goes on the first item. · Öğeleri sırayla kuyruğa alır. Açıklama ilk öğeye konur. */
  gonder(odaId: string, ogeler: GonderilecekOge[], aciklama: string) {
    void this.baslat();
    const kayitlar = ogeler.map((o, i) => {
      const b: Bekleyen = {
        yerelId: `y${Date.now().toString(36)}${this.#sayac++}`,
        odaId,
        tur: o.tur,
        ad: o.dosya.name,
        onizleme: o.onizlemeUrl,
        genislik: o.video?.genislik ?? o.bitmap?.width ?? null,
        yukseklik: o.video?.yukseklik ?? o.bitmap?.height ?? null,
        asama: "hazirlaniyor",
        yuzde: 0,
      };
      return { o, b, aciklama: i === 0 ? aciklama.trim() : "" };
    });
    this.bekleyenler = [...this.bekleyenler, ...kayitlar.map((k) => k.b)];
    // The Proxy wrappers of $state: always edit through the array element. · $state sarmalayıcıları: değişikliği hep dizi öğesinden yap.
    void (async () => {
      for (const k of kayitlar) {
        const canli = this.bekleyenler.find((x) => x.yerelId === k.b.yerelId);
        if (!canli) {
          // Cancelled before its turn · Sırası gelmeden iptal edildi
          this.#iptal.delete(k.b.yerelId);
          birak(k.o);
          continue;
        }
        await this.#isle(canli, k.o, k.aciklama);
      }
    })();
  }

  async #isle(b: Bekleyen, o: GonderilecekOge, aciklama: string) {
    const temizlenecek: string[] = [];
    try {
      const iptalli = () => this.#iptal.has(b.yerelId);
      let kimlik: string;
      let ad = o.dosya.name;
      let mime = o.dosya.type || "application/octet-stream";
      let genislik: number | null = null;
      let yukseklik: number | null = null;
      let sureMs: number | null = null;
      let kucuk: HazirResim | null = null;

      const ustveriSil = tercihler.d.gizlilikUstveriSil;
      const adGizle = tercihler.d.gizlilikDosyaAdiGizle;
      const hedefSinir = this.hedefSinir;

      if (o.tur === "resim") {
        if (!o.dosya.type) mime = uzantidanTur(ad) || mime;
        const duzenlenemez = !o.bitmap || AYNEN_GIDER.includes(mime);
        if (duzenlenemez) {
          // GIF / SVG or an image the WebView cannot decode (HEIC...): try lossless strip on JPEG/PNG/WebP when enabled.
          // GIF / SVG ya da WebView'in çözemediği resim (HEIC...): açıksa JPEG/PNG/WebP'de kayıpsız üstveri silmeyi dene.
          let gidecek: Blob = o.dosya;
          if (ustveriSil && !AYNEN_GIDER.includes(mime)) {
            const temiz = await resimUstveriSil(o.dosya, mime);
            if (temiz.durum === "temizlendi") gidecek = temiz.blob;
          }
          kimlik = await dosyaYukle(gidecek, uzantiBul(ad, mime), (r) => (b.yuzde = Math.round(r * 100)));
          if (o.bitmap) {
            genislik = o.bitmap.width;
            yukseklik = o.bitmap.height;
            kucuk = await kucukResim(o.bitmap);
          }
        } else if (o.kalite === "orijinal" && !duzenlendiMi(o.duz)) {
          // Untouched "Original": strip JPEG/PNG/WebP metadata losslessly when enabled; fall back to canvas only if EXIF
          // orientation must be baked into pixels or if the file exceeds 95% of the server's upload limit.
          // Dokunulmamış "Orijinal": açıksa JPEG/PNG/WebP üstverisini kayıpsız sil; yalnızca EXIF yönlendirmesi piksele
          // işlenecekse ya da dosya sunucu sınırının %95'ini aşıyorsa canvas'a düş.
          let gidecek: Blob | null = o.dosya;
          if (ustveriSil) {
            const temiz = await resimUstveriSil(o.dosya, mime);
            if (temiz.durum === "temizlendi") gidecek = temiz.blob;
            else gidecek = null;
          }
          if (gidecek && gidecek.size <= hedefSinir) {
            genislik = o.bitmap!.width;
            yukseklik = o.bitmap!.height;
            kucuk = await kucukResim(o.bitmap!);
            kimlik = await dosyaYukle(gidecek, uzantiBul(ad, mime), (r) => (b.yuzde = Math.round(r * 100)));
          } else {
            b.asama = "sikistiriliyor";
            const hazir = await resimSigdir(o.bitmap!, o.duz, "orijinal", hedefSinir, mime);
            genislik = hazir.genislik;
            yukseklik = hazir.yukseklik;
            mime = hazir.blob.type;
            ad = adDegistir(ad, mime === "image/webp" ? "webp" : mime === "image/png" ? "png" : "jpg");
            kucuk = await kucukResim(o.bitmap!);
            b.yuzde = 50;
            kimlik = await dosyaYukle(hazir.blob, uzantiBul(ad, mime), (r) => (b.yuzde = 50 + Math.round(r * 50)));
          }
        } else {
          b.asama = "sikistiriliyor";
          const hazir = await resimSigdir(o.bitmap!, o.duz, o.kalite, hedefSinir, mime);
          genislik = hazir.genislik;
          yukseklik = hazir.yukseklik;
          mime = hazir.blob.type;
          ad = adDegistir(ad, mime === "image/webp" ? "webp" : mime === "image/png" ? "png" : "jpg");
          kucuk = await kucukResim(cizCanvas(o.bitmap!, o.duz, 800));
          b.yuzde = 50;
          kimlik = await dosyaYukle(hazir.blob, uzantiBul(ad, mime), (r) => (b.yuzde = 50 + Math.round(r * 50)));
        }
      } else if (o.tur === "video" && o.video) {
        const v = o.video;
        kimlik = await dosyaYukle(o.dosya, uzantiBul(ad, mime), (r) => (b.yuzde = Math.round(r * 15)));
        temizlenecek.push(kimlik);
        genislik = v.genislik;
        yukseklik = v.yukseklik;
        sureMs = Math.round((v.bitis - v.basla) * 1000);
        const kesildi = v.basla > 0.05 || v.bitis < v.sure - 0.05;
        const plan = videoPlani(v.bitis - v.basla, v.sure, o.dosya.size, v.kalite, v.sessiz, hedefSinir, v.genislik, v.yukseklik);
        const yenidenKodlaAtla = !kesildi && !v.sessiz && !ustveriSil && (v.kalite === "orijinal" || plan.zatenUygun) && o.dosya.size <= hedefSinir;
        const yalnizRemux = !kesildi && !v.sessiz && (v.kalite === "orijinal" || plan.zatenUygun);
        // Without an encoder (Windows) the backend still takes the place, device and time out of the file.
        // Kodlayıcı yokken de (Windows) arka uç dosyadaki yer, cihaz ve zaman bilgisini siler.
        if ((this.yetenek.videoSikistirma || ustveriSil) && !yenidenKodlaAtla && !iptalli()) {
          const s = await this.#siraylaKodla(b, {
            yerelId: b.yerelId,
            kimlik,
            kalite: v.kalite,
            yukseklik: plan.yukseklik,
            bitrateBps: plan.bitrateBps,
            maksFps: plan.maksFps,
            maksBoyut: hedefSinir,
            baslaMs: Math.round(v.basla * 1000),
            bitisMs: v.bitis >= v.sure - 0.05 ? 0 : Math.round(v.bitis * 1000),
            sessiz: v.sessiz,
            ustveriSil,
            yalnizRemux,
          });
          if (s) {
            if (s.kimlik !== kimlik) {
              temizlenecek.push(s.kimlik);
              kimlik = s.kimlik;
            }
            // The user asked for metadata to be removed and it could not be: never send it silently (privacy choice wins).
            // Kullanıcı üstverinin silinmesini istedi ve silinemedi: asla sessizce gönderme (gizlilik tercihi önce gelir).
            if (ustveriSil && s.ustveriSilinemedi) throw { tur: "diger", mesaj: "ustveri_silinemedi:" } as Hata;
            genislik = s.genislik || genislik;
            yukseklik = s.yukseklik || yukseklik;
            sureMs = s.sureMs || sureMs;
            mime = s.mime || "video/mp4";
            if (!s.kodlayiciYok) ad = adDegistir(ad, "mp4");
            else if (this.yetenek.videoSikistirma) bildirim.goster(m("kodlayiciYokGonderildi"), 4500);
          }
        }
        if (o.videoEl) kucuk = await posterAl(o.videoEl, v.basla + 0.1);
        if (mime === "application/octet-stream") mime = "video/mp4";
      } else {
        kimlik = await dosyaYukle(o.dosya, uzantiBul(ad, mime), (r) => (b.yuzde = Math.round(r * 100)));
      }

      if (iptalli()) {
        await medyaTemizle([...temizlenecek, kimlik]).catch(() => {});
        this.#kaldir(b.yerelId);
        return;
      }

      const gidenAd = adGizle ? gizliDosyaAdi(o.tur, ad, mime) : ad;
      b.asama = "yukleniyor";
      let kucukKimlik: string | null = null;
      if (kucuk) {
        kucukKimlik = await dosyaYukle(kucuk.blob, kucuk.blob.type === "image/webp" ? "webp" : kucuk.blob.type === "image/png" ? "png" : "jpg");
      }
      await medyaGonder({
        odaId: b.odaId,
        tur: o.tur,
        kimlik,
        dosyaAdi: gidenAd,
        mime,
        genislik,
        yukseklik,
        sureMs,
        kucukKimlik,
        kucukMime: kucuk?.blob.type ?? null,
        kucukGenislik: kucuk?.genislik ?? null,
        kucukYukseklik: kucuk?.yukseklik ?? null,
        aciklama: aciklama || null,
      });
      // The Rust side removes the cache file it sent; ours (the pre-transcode copy) goes now. · Rust yolladığı önbellek dosyasını siler; bizimki (dönüşüm öncesi kopya) şimdi gider.
      await medyaTemizle(temizlenecek.filter((k) => k !== kimlik)).catch(() => {});
      this.#kaldir(b.yerelId);
    } catch (e) {
      await medyaTemizle(temizlenecek).catch(() => {});
      if (this.#iptal.has(b.yerelId)) {
        this.#kaldir(b.yerelId);
        return;
      }
      b.asama = "hata";
      const h = e as Hata;
      const mesaj = h?.mesaj;
      // The server would never take it: nothing to keep waiting for. · Sunucu bunu hiç almayacak: bekletecek bir şey yok.
      if (h?.tur === "dosya_buyuk" || mesaj?.startsWith("kodlayici_yok:") || mesaj?.startsWith("ustveri_silinemedi:")) this.#kaldir(b.yerelId);
      const bildirimMetni =
        h?.tur === "dosya_buyuk"
          ? t("hata.dosyaBuyukSinir", { mb: h.mesaj })
          : mesaj?.startsWith("ustveri_silinemedi:")
            ? m("ustveriSilinemediGonderilmedi")
            : mesaj?.startsWith("kodlayici_yok:")
            ? m("kodlayiciYokSinir", { mb: Math.max(1, Math.round(this.yuklemeSiniri / 1_048_576)) })
            : m("gonderilemedi");
      bildirim.goster(bildirimMetni, 5000, { tur: "hata" });
      console.warn("medya gönderilemedi", mesaj ?? e);
    } finally {
      // Decoded pixels and the poster video are not needed any more. · Çözülmüş pikseller ve poster videosu artık gerekmez.
      birak(o);
    }
  }
}

export const medya = new MedyaDurumu();
