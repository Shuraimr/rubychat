// config.toml while the app runs: read at start, read again whenever it is saved, laid over the person's own choices. The app never writes into it
// once it is there: the comments and the order in it are the person's.
// What held last time is remembered (only the lines that hold), so the first picture of the next start already has the file's theme; the file itself is only known a moment later.
// Uygulama çalışırken config.toml: açılışta okunur, her kaydedilişinde yeniden okunur, kişinin kendi seçimlerinin üstüne konur. Dosya bir kez
// oluştuktan sonra uygulama içine hiç yazmaz: yorumlar ve sıra kişinindir.
// Geçen sefer geçerli olan hatırlanır (yalnızca geçerli satırlar); sonraki açılışın ilk görüntüsünde dosyanın teması hazır olur, dosyanın kendisi ancak biraz sonra öğrenilir.
import { ayarDosyasiOku, ayarDosyasiOlustur, gizlilikAyarla } from "../api/komutlar";
import { ayarDosyasiDegisti } from "../api/olaylar";
import type { AyarDosyasi } from "../api/tipler";
import { kilit } from "../ayarDosyasi/kilit";
import { kisayollar } from "../ayarDosyasi/kisayol.svelte";
import { cozumle, DOSYA, ornekYaz, type DosyaHatasi } from "../ayarDosyasi/sema";
import EVERFOREST from "../ayarDosyasi/everforest.toml?raw";
import { klasorAc } from "../disAc";
import { t } from "../i18n";
import { ayarlar } from "./ayarlar.svelte";
import { bildirim } from "./bildirim.svelte";
import { sohbetGorunumu } from "./sohbetGorunum.svelte";
import { tercihler } from "./tercihler.svelte";

const ANAHTAR = "rubychat.ayarDosyasi";
type Metin = Pick<AyarDosyasi, "icerik" | "temalar">;

/** "4. satır: …", in the person's language · "4. satır: …", kişinin dilinde */
export function hataMetni(h: DosyaHatasi): string {
  return t(`ayarDosyasi.hata.${h.tur}`, { ad: h.ad, olur: h.olur });
}

class AyarDosyasiDurumu {
  /** Where the file is or would be; null = this platform has none · Dosyanın olduğu ya da olacağı yer; null = bu platformda yok */
  yol = $state<string | null>(null);
  acik = $state(false);
  /** How many settings come from it · Kaç ayarın ondan geldiği */
  sayi = $state(0);
  hatalar = $state.raw<DosyaHatasi[]>([]);
  /** It is there but cannot be read · Orada ama okunamıyor */
  okunamadi = $state(false);
  #son = "";
  #sonUyari = 0;

  /** Before the first picture: what the file said last time · İlk görüntüden önce: dosyanın geçen sefer dediği */
  hatirla() {
    kilit.uyar = (satir) => {
      // A slider asks many times a second · Kaydırıcı saniyede çok kez sorar
      if (Date.now() - this.#sonUyari < 1500) return;
      this.#sonUyari = Date.now();
      bildirim.goster(t("ayarDosyasi.kilitli", { satir }), 5000, { eylem: { etiket: t("ayarDosyasi.goster"), calistir: () => void this.goster() } });
    };
    try {
      const ham = localStorage.getItem(ANAHTAR);
      if (ham) this.#uygula(JSON.parse(ham) as Metin);
    } catch {
      /* blocked or corrupt storage: the file is read in a moment anyway · depolama engelli ya da bozuk: dosya zaten birazdan okunur */
    }
  }

  #uygula(m: Metin): Metin {
    const c = cozumle(m.icerik ?? "", Object.fromEntries(m.temalar.map((x) => [x.ad, x.icerik])), tercihler.kendi);
    // The decisions go straight into the stores, past the lock · Kararlar kilide takılmadan doğrudan depolara girer
    kilit.satirlar = c.satirlar;
    ayarlar.dosyaUygula(c.gorunum, c.tema?.renkler ?? {});
    tercihler.dosyaUygula(c.tercih);
    sohbetGorunumu.dosyaUygula(c.sohbet);
    kisayollar.tuslar = c.tuslar;
    this.acik = m.icerik !== null;
    // The accent's colour is a second entry of the same line · Vurgunun rengi aynı satırın ikinci kaydıdır
    this.sayi = [...c.satirlar.keys()].filter((k) => k !== "gorunum.ozelRenk").length + Object.keys(c.tuslar).length;
    this.hatalar = c.hatalar;
    return { icerik: m.icerik === null ? null : c.ozet, temalar: m.temalar.filter((x) => x.ad === c.tema?.ad) };
  }

  async oku() {
    const d = await ayarDosyasiOku().catch(() => null);
    this.yol = d?.yol ?? null;
    this.okunamadi = d?.okunamadi ?? false;
    // What held until now goes on holding · O ana dek geçerli olan geçerli kalır
    if (this.okunamadi) return;
    const m: Metin = { icerik: d?.icerik ?? null, temalar: d?.temalar ?? [] };
    const metin = JSON.stringify(m);
    if (metin === this.#son) return;
    this.#son = metin;
    const hatirlanan = this.#uygula(m);
    try {
      if (m.icerik === null) localStorage.removeItem(ANAHTAR);
      else localStorage.setItem(ANAHTAR, JSON.stringify(hatirlanan));
    } catch {
      /* the next start shows the file's theme a moment later · sonraki açılış dosyanın temasını biraz geç gösterir */
    }
    void gizlilikAyarla({
      gizliOkundu: tercihler.d.gizlilikGizliOkundu,
      yaziyorKapat: tercihler.d.gizlilikYaziyorKapat,
      cevrimiciGizle: tercihler.d.gizlilikCevrimiciGizle,
    }).catch(() => {});
    const h = this.hatalar[0];
    if (h) {
      const fazla = this.hatalar.length > 1 ? ` ${t("ayarDosyasi.hataFazla", { n: this.hatalar.length - 1 })}` : "";
      bildirim.goster(`${h.dosya}, ${t("ayarDosyasi.satir", { n: h.satir })}: ${hataMetni(h)}${fazla}`, 8000, { tur: "hata" });
    }
  }

  async baslat() {
    await ayarDosyasiDegisti(() => void this.oku()).catch(() => {});
    await this.oku();
  }

  /** Writes the first file, every line switched off, and a theme to start from · İlk dosyayı her satırı kapalı yazar, yanına başlangıç için bir tema koyar */
  async olustur() {
    const suan = { gorunum: ayarlar, tercih: tercihler.d, sohbet: sohbetGorunumu.genel };
    await ayarDosyasiOlustur(ornekYaz(suan, (a) => t(a), t("ayarDosyasi.ornekBas")), EVERFOREST);
    await this.oku();
    await this.goster();
  }

  async goster() {
    if (this.yol) await klasorAc(this.yol).catch(() => bildirim.goster(t("guncelleme.klasorAcilamadi"), 4000, { tur: "hata" }));
  }
}
export const ayarDosyasi = new AyarDosyasiDurumu();
export { DOSYA };
