// Invitations and join requests (the "İstekler" screen). The numbers follow the room list, so a new invitation shows up by itself.
// Davetler ve katılma istekleri ("İstekler" ekranı). Sayılar oda listesini izler; yeni davet kendiliğinden görünür.
import { davetKabul, davetReddet, istekleriAl, katilmaIstegi, katilmaYanitla } from "../api/komutlar";
import type { Hata, Istekler as Veri, KisiBilgisi } from "../api/tipler";

class Istekler {
  veri = $state.raw<Veri>({ gelen: [], giden: [], odalar: [] });
  acik = $state(false);
  yuklendi = $state(false);
  yukleniyor = $state(false);
  /** Keys being answered right now · Şu an yanıtlanan anahtarlar */
  suren = $state<Record<string, true>>({});
  /** Everything that waits for MY answer · BENİM yanıtımı bekleyen her şey */
  bekleyen = $derived(this.veri.gelen.length + this.veri.odalar.reduce((n, o) => n + o.kisiler.length, 0));

  ac() {
    this.acik = true;
    void this.yenile();
  }
  /** Closes the screen together with its back step; the open screen puts its own here · Ekranı geri adımıyla birlikte kapatır; açık ekran buraya kendisininkini koyar */
  kapat: () => void = () => (this.acik = false);
  async yenile() {
    this.yukleniyor = true;
    try {
      this.veri = (await istekleriAl()) ?? this.veri;
      this.yuklendi = true;
    } catch (e) {
      console.error(e);
    } finally {
      this.yukleniyor = false;
    }
  }
  /** People asking to enter one of my rooms · Odalarımdan birine girmek isteyenler */
  kapidakiler(odaId: string): KisiBilgisi[] {
    return this.veri.odalar.find((o) => o.oda.id === odaId)?.kisiler ?? [];
  }
  /**
   * Answers one entry. It leaves the list as soon as the server took the answer; the full list is fetched behind the scenes, because asking
   * every room for its requests takes seconds and the button would spin for all of them.
   * Bir girdiyi yanıtlar. Sunucu yanıtı alınca girdi listeden hemen çıkar; tam liste arkada yenilenir, çünkü her odaya isteklerini sormak
   * saniyeler sürer ve düğme o süre boyunca dönüp dururdu.
   */
  async #yap(anahtar: string, f: () => Promise<void>, cikar: (v: Veri) => Veri) {
    if (this.suren[anahtar]) return;
    this.suren[anahtar] = true;
    try {
      await f();
      this.veri = cikar(this.veri);
    } catch (e) {
      if ((e as Partial<Hata> | undefined)?.tur === "davet_bitti") this.veri = cikar(this.veri);
      throw e;
    } finally {
      delete this.suren[anahtar];
      void this.yenile();
    }
  }
  #davetsiz = (id: string) => (v: Veri) => ({ ...v, gelen: v.gelen.filter((g) => g.oda.id !== id) });
  kabul = (id: string) => this.#yap(id, () => davetKabul(id), this.#davetsiz(id));
  reddet = (id: string) => this.#yap(id, () => davetReddet(id), (v) => ({ ...this.#davetsiz(id)(v), giden: v.giden.filter((g) => g.id !== id) }));
  yanitla = (id: string, kisi: string, kabul: boolean) =>
    this.#yap(
      id + kisi,
      () => katilmaYanitla(id, kisi, kabul),
      (v) => ({ ...v, odalar: v.odalar.map((o) => (o.oda.id === id ? { ...o, kisiler: o.kisiler.filter((k) => k.id !== kisi) } : o)).filter((o) => o.kisiler.length > 0) }),
    );
  async iste(kimlik: string, via: string[], sebep: string | null) {
    await katilmaIstegi(kimlik, via, sebep);
    void this.yenile();
  }
  sifirla() {
    this.veri = { gelen: [], giden: [], odalar: [] };
    this.acik = false;
    this.yuklendi = false;
    this.yukleniyor = false;
  }
}
export const istekler = new Istekler();

/** The "ask to join" sheet · "Katılma isteği gönder" sayfası */
export interface IstekHedefi { kimlik: string; ad: string; via: string[] }
export const istekSayfasi = $state<{ hedef: IstekHedefi | null }>({ hedef: null });
export const istekAc = (h: IstekHedefi) => (istekSayfasi.hedef = h);
