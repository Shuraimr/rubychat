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
import { cozumle, DOSYA, eldenTema, magazaTemasi, ornekYaz, temaKirp, type DosyaHatasi, type MagazaTemasi, type Tema } from "../ayarDosyasi/sema";
import EVERFOREST from "../ayarDosyasi/everforest.toml?raw";
import { klasorAc } from "../disAc";
import { t } from "../i18n";
import { ayarlar } from "./ayarlar.svelte";
import { bildirim } from "./bildirim.svelte";
import { sohbetGorunumu } from "./sohbetGorunum.svelte";
import { tercihler } from "./tercihler.svelte";

const ANAHTAR = "rubychat.ayarDosyasi";
/** The theme installed on the Temalar page. It is kept here and not in config.toml: phones have no such file, and nothing is written into the person's own.
 *  Temalar sayfasında kurulan tema. config.toml'da değil burada durur: telefonda öyle bir dosya yok, kişinin kendi dosyasına da hiçbir şey yazılmaz. */
const KURULU = "rubychat.tema";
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
  /** The theme file in use, if there is one · Kullanılan tema dosyası, varsa */
  tema = $state.raw<Tema | null>(null);
  kurulu = $state.raw<MagazaTemasi | null>(null);
  /** config.toml names the theme itself; an installed one waits until that line is gone · Temayı config.toml söylüyor; kurulu tema o satır kalkana dek bekler */
  dosyaBelirler = $state(false);
  /** What the person has set otherwise since installing it · Kurduktan sonra kişinin başka türlü seçtikleri */
  #birakilan: string[] = [];
  /** Choices the installed theme makes, so Görünüm can offer "Theme" there; and those of them it holds right now.
   *  Kurulu temanın belirlediği seçimler (Görünüm orada "Tema"yı da sunar) ve bunlardan şu an onun dediği gibi olanlar. */
  temada = $state.raw<ReadonlySet<string>>(new Set());
  temadan = $state.raw<ReadonlySet<string>>(new Set());
  #metin: Metin = { icerik: null, temalar: [] };
  /** The scenery that stands instead of the release's · Sürümünkinin yerinde duran manzara */
  manzara = $derived(tercihler.d.temaManzarasi ? (this.tema?.manzara ?? null) : null);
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
    ayarlar.kisiSecti = (a) => this.#kisiSecti(a);
    try {
      const k = JSON.parse(localStorage.getItem(KURULU) ?? "null") as { dosya: string; elden?: boolean; metin: string; birakilan?: string[] } | null;
      if (k) {
        this.kurulu = (k.elden ? eldenTema : magazaTemasi)(String(k.dosya), String(k.metin));
        this.#birakilan = Array.isArray(k.birakilan) ? k.birakilan : [];
      }
    } catch {
      /* the app's own look · uygulamanın kendi görünümü */
    }
    try {
      const ham = localStorage.getItem(ANAHTAR);
      if (ham || this.kurulu) this.#uygula(ham ? (JSON.parse(ham) as Metin) : this.#metin);
    } catch {
      /* blocked or corrupt storage: the file is read in a moment anyway · depolama engelli ya da bozuk: dosya zaten birazdan okunur */
    }
  }

  #uygula(m: Metin): Metin {
    this.#metin = m;
    const c = cozumle(m.icerik ?? "", Object.fromEntries(m.temalar.map((x) => [x.ad, x.icerik])), tercihler.kendi);
    // The decisions go straight into the stores, past the lock · Kararlar kilide takılmadan doğrudan depolara girer
    kilit.satirlar = c.satirlar;
    // Three layers: the person's own, the installed theme over it, the file over both · Üç kat: kişinin kendisi, üstünde kurulu tema, ikisinin üstünde dosya
    this.dosyaBelirler = c.satirlar.has("gorunum.tema");
    const k = this.dosyaBelirler ? null : this.kurulu;
    const bicim = Object.fromEntries(Object.entries(k?.gorunum ?? {}).filter(([a]) => !this.#birakilan.includes(a)));
    // A line in the file goes before the theme, so there is nothing to choose there · Dosyadaki satır temadan önce gelir; orada seçilecek bir şey yoktur
    this.temada = new Set(Object.keys(k?.gorunum ?? {}).filter((a) => !c.satirlar.has(`gorunum.${a}`)));
    this.temadan = new Set([...this.temada].filter((a) => a in bicim));
    this.tema = k ? temaKirp(k.tema, this.#birakilan) : c.tema;
    ayarlar.dosyaUygula({ ...bicim, ...c.gorunum }, this.tema);
    tercihler.dosyaUygula(c.tercih);
    sohbetGorunumu.dosyaUygula(c.sohbet);
    kisayollar.tuslar = c.tuslar;
    this.acik = m.icerik !== null;
    // The accent's colour is a second entry of the same line · Vurgunun rengi aynı satırın ikinci kaydıdır
    this.sayi = [...c.satirlar.keys()].filter((k) => k !== "gorunum.ozelRenk").length + Object.keys(c.tuslar).length;
    this.hatalar = c.hatalar;
    return { icerik: m.icerik === null ? null : c.ozet, temalar: m.temalar.filter((x) => x.ad === c.tema?.ad) };
  }

  #sakla() {
    try {
      if (this.kurulu) localStorage.setItem(KURULU, JSON.stringify({ dosya: this.kurulu.dosya, elden: this.kurulu.elden, metin: this.kurulu.metin, birakilan: this.#birakilan }));
      else localStorage.removeItem(KURULU);
    } catch {
      /* it holds until the app closes · uygulama kapanana dek geçerli */
    }
  }

  get birakilan(): readonly string[] {
    return tercihler.d.temaManzarasi ? this.#birakilan : [...this.#birakilan, "manzara"];
  }

  /** null = back to the person's own look; `birakilan` = what they would rather keep as it is · null = kişinin kendi görünümüne dön; `birakilan` = olduğu gibi kalmasını istedikleri */
  kur(tema: MagazaTemasi | null, birakilan: readonly string[] = []) {
    this.kurulu = tema;
    this.#birakilan = birakilan.filter((p) => p !== "manzara" && !tema?.zorunlu.includes(p));
    this.#sakla();
    this.#uygula(this.#metin);
    // Not asked here: the page has shown the scenery and said it comes along · Burada sorulmaz: sayfa manzarayı göstermiş, birlikte geleceğini söylemiştir
    if (tema?.tema.manzara && !kilit.satirlar.has("tercih.temaManzarasi")) tercihler.yaz("temaManzarasi", !birakilan.includes("manzara"));
  }

  /** Dark, light or system chosen by hand means the app's own look; anything else only takes that one thing from the theme.
   *  Elle seçilen koyu, açık ya da sistem uygulamanın kendi görünümü demektir; başka her seçim temadan yalnızca o şeyi alır. */
  #kisiSecti(anahtar: string) {
    if (!this.kurulu || this.dosyaBelirler) return;
    if (anahtar === "tema") return this.kur(null);
    const temaninki = this.kurulu.gorunum[anahtar as keyof typeof this.kurulu.gorunum];
    if (temaninki === undefined) return;
    // A switch has no third place for "Theme": put back to what the theme says, it is the theme's again · Anahtarda "Tema" için üçüncü yer yok: temanın dediğine geri çevrilince yine temanındır
    if (typeof temaninki === "boolean" && ayarlar[anahtar as "bulanik"] === temaninki) return this.temayaDon(anahtar);
    // The custom colour is half of the accent; they leave the theme together · Özel renk vurgunun yarısıdır; temadan birlikte ayrılırlar
    const birlikte = anahtar === "vurgu" || anahtar === "ozelRenk" ? ["vurgu", "ozelRenk"] : [anahtar];
    this.#birakilan = [...new Set([...this.#birakilan, ...birlikte])];
    this.temadan = new Set([...this.temadan].filter((a) => !birlikte.includes(a)));
    this.#sakla();
  }

  /** "Theme" chosen: these are again as the installed theme says · "Tema" seçildi: bunlar yine kurulu temanın dediği gibi */
  temayaDon(...anahtarlar: string[]) {
    this.#birakilan = this.#birakilan.filter((a) => !anahtarlar.includes(a));
    this.#sakla();
    this.#uygula(this.#metin);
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
    } else this.#manzaraSor();
  }

  /** A theme with a scenery of its own is asked about once; after that the switch in Görünüm decides · Kendi manzarası olan tema bir kez sorulur; sonrasında Görünüm'deki anahtar belirler */
  #manzaraSor() {
    const ad = this.tema?.manzara ? this.tema.ad : null;
    if (!ad || !tercihler.d.surumManzarasi || tercihler.d.temaManzarasi || kilit.satirlar.has("tercih.temaManzarasi") || tercihler.d.manzaraSorulan === ad) return;
    tercihler.yaz("manzaraSorulan", ad);
    bildirim.goster(t("gorunum.manzaraSor", { ad }), 12000, { eylem: { etiket: t("gorunum.manzaraGec"), calistir: () => tercihler.yaz("temaManzarasi", true) } });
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
