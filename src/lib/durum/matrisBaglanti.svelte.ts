// Handles incoming Matrix links (matrix.to and MSC2312 matrix: URIs) from OS intents, D-Bus Open, in-app pills/links and the command palette.
// Queues links while signed out or waiting for initial sync, opens joined rooms/spaces directly (jumping to an event when given),
// previews unjoined rooms in OdaOnizlemeSayfasi, and opens user cards (or a DM when action=chat).
// İşletim sistemi niyetlerinden, D-Bus Open'dan, uygulama içi haplardan/bağlantılardan ve komut paletinden gelen Matrix bağlantılarını
// (matrix.to ve MSC2312 matrix:) işler. Oturum yokken ya da ilk eşitleme bitmemişken bekletir, katılınmış oda/alanları doğrudan açar
// (olay varsa oraya atlar), katılınmamış odaları OdaOnizlemeSayfasi ile önizler ve kullanıcı kartını (action=chat ise DM'i) açar.
import { baglantiOnizle, bekleyenBaglantilariAl } from "../api/komutlar";
import { matrisBaglantiGeldi } from "../api/olaylar";
import type { BulunanOda, Hata } from "../api/tipler";
import { hataCoz, zamanAsimli } from "../bilesenler/BosDurum.svelte";
import { bekleyenAndroidBaglanti } from "../disAc";
import { t } from "../i18n";
import { matrisBaglantiCoz } from "../matrisBaglanti";
import { bildirim } from "./bildirim.svelte";
import { gezinme } from "./gezinme.svelte";
import { kullaniciKartiAc } from "./kullaniciKarti.svelte";
import { odalar } from "./odalar.svelte";
import { icerideAc, odaEylemi, odayaGir } from "./odayaGir.svelte";
import { oturum } from "./oturum.svelte";

export interface OnizlemeDurumu {
  kimlik: string;
  via: string[];
  olay?: string;
  oda: BulunanOda | null;
  yukleniyor: boolean;
  sorun: OnizlemeSorunu | null;
}

/**
 * Why there is no preview: nobody has this address · the server shares nothing (joining may still work) · it could not be asked (offline, slow).
 * Neden önizleme yok: adres kimsenin değil · sunucu bir şey paylaşmıyor (katılmak yine olabilir) · sorulamadı (çevrimdışı, yavaş).
 */
export type OnizlemeSorunu = { tur: "yok" } | { tur: "gizli" } | { tur: "sorulamadi"; metin: string };

export function onizlemeSorunu(e: unknown): OnizlemeSorunu {
  const tur = (e as Partial<Hata> | undefined)?.tur;
  if (tur === "oda_bulunamadi") return { tur: "yok" };
  if (tur === "ag" || tur === "cok_sik") return { tur: "sorulamadi", metin: hataCoz(e).metin };
  return { tur: "gizli" };
}

/** A server that does not know the room asks others about it, one after the other · Odayı bilmeyen sunucu onu sırayla başkalarına sorar */
const ONIZLEME_SURESI = 45_000;

type Hedef = Pick<OnizlemeDurumu, "kimlik" | "via" | "olay">;
type Yanit = { oda: BulunanOda } | { sorun: OnizlemeSorunu };

const sor = (h: Hedef): Promise<Yanit> =>
  zamanAsimli(baglantiOnizle(h.kimlik, h.via), ONIZLEME_SURESI).then(
    (oda) => ({ oda }),
    (e) => ({ sorun: onizlemeSorunu(e) }),
  );

/** The room with this id or address, if I am in it · Bu kimlikteki ya da adresteki oda, içindeysem */
export const icindeBul = (kimlik: string) => odalar.liste.find((o) => !o.davet && (o.id === kimlik || (!!o.takmaAd && o.takmaAd === kimlik)));

function viaHazirla(kimlik: string, via: string[]): string[] {
  if (via.length > 0) return via;
  if (kimlik.startsWith("!") && kimlik.includes(":")) {
    const s = kimlik.slice(kimlik.indexOf(":") + 1);
    return s ? [s] : [];
  }
  return [];
}

class MatrisBaglantiDurumu {
  /** Link queued until login + initial room list / sync are ready · Giriş + ilk oda listesi / eşitleme hazır olana dek bekleyen bağlantı */
  bekleyen = $state<string | null>(null);
  /** Global preview sheet state (mounted once in App.svelte) · Global önizleme alt sayfası durumu (App.svelte'te bir kez çizilir) */
  onizleme = $state<OnizlemeDurumu | null>(null);
  #istekNo = 0;

  get hazir(): boolean {
    return !!oturum.ben && (odalar.esitleme.durum === "calisiyor" || (odalar.ilkListeGeldi && !odalar.onbellekten));
  }

  kapat() {
    this.#istekNo++;
    this.onizleme = null;
  }

  /** Consumes any link that waited for login / sync. · Giriş / eşitleme için bekleyen bağlantıyı çalıştırır. */
  bekleyeniIsle() {
    const url = this.bekleyen;
    if (!url || !this.hazir) return;
    this.bekleyen = null;
    void baglantiAc(url);
  }

  async onizle(kimlik: string, via: string[], olay?: string) {
    const hedef: Hedef = { kimlik, via: viaHazirla(kimlik, via), olay };
    const bu = ++this.#istekNo;
    this.onizleme = { ...hedef, oda: null, yukleniyor: true, sorun: null };
    const yanit = await sor(hedef);
    if (bu === this.#istekNo && this.onizleme) this.#yerlestir(hedef, yanit);
  }

  yeniden() {
    const p = this.onizleme;
    if (p) void this.onizle(p.kimlik, p.via, p.olay);
  }

  /**
   * For a form: looks first, and opens only what is there, so a mistyped address can be put right where it was typed. `hata` = what to say
   * next to the field, `ac` = opens the room; null = it was closed meanwhile.
   * Form için: önce bakar, yalnızca var olanı açar; yanlış yazılan adres yazıldığı yerde düzeltilebilsin. `hata` = alanın yanında söylenecek,
   * `ac` = odayı açar; null = bu arada kapatılmış.
   */
  async ara(kimlik: string, via: string[], olay?: string): Promise<{ hata: string } | { ac: () => void } | null> {
    const hedef: Hedef = { kimlik, via: viaHazirla(kimlik, via), olay };
    const bu = ++this.#istekNo;
    const yanit = await sor(hedef);
    if (bu !== this.#istekNo) return null;
    if ("sorun" in yanit && yanit.sorun.tur === "yok") return { hata: t("matrisBaglanti.yok") };
    if ("sorun" in yanit && yanit.sorun.tur === "sorulamadi") return { hata: yanit.sorun.metin };
    return { ac: () => this.#yerlestir(hedef, yanit) };
  }

  #yerlestir(hedef: Hedef, yanit: Yanit) {
    if ("oda" in yanit && yanit.oda.uye) {
      const { oda } = yanit;
      this.onizleme = null;
      icerideAc(oda.odaId, oda.ad ?? oda.adres ?? oda.odaId, oda.alan, hedef.olay);
      return;
    }
    this.onizleme = { ...hedef, yukleniyor: false, oda: "oda" in yanit ? yanit.oda : null, sorun: "sorun" in yanit ? yanit.sorun : null };
  }

  /** What the button of the preview goes in with · Önizlemenin düğmesi neyle girecek */
  get girisKimligi(): string {
    const p = this.onizleme;
    return p ? (p.oda?.adres ?? (p.kimlik.startsWith("#") ? p.kimlik : (p.oda?.odaId ?? p.kimlik))) : "";
  }

  async katil() {
    const p = this.onizleme;
    if (!p || p.yukleniyor) return;
    const bu = this.#istekNo;
    const id = await odayaGir.gir(
      {
        kimlik: this.girisKimligi,
        odaId: p.oda?.odaId,
        ad: p.oda?.ad ?? p.oda?.adres ?? p.kimlik,
        via: p.via,
        eylem: p.oda ? odaEylemi(p.oda) : "katil",
        bilinmiyor: !p.oda,
      },
      () => {
        if (bu === this.#istekNo) this.onizleme = null;
      },
    );
    // Closed while it was joining: it is in the list, nobody is pulled into it. · Katılırken kapatılmış: listede duruyor, kimse içine çekilmez.
    if (!id || bu !== this.#istekNo) return;
    // Without a preview we do not know yet whether this is a space. · Önizleme yoksa bunun alan olup olmadığını henüz bilmiyoruz.
    const oda = p.oda ?? (await baglantiOnizle(id, p.via).catch(() => null));
    if (bu === this.#istekNo) icerideAc(id, oda?.ad ?? oda?.adres ?? p.kimlik, oda?.alan ?? false, p.olay);
  }
}

export const matrisBaglanti = new MatrisBaglantiDurumu();

/** Opens a `matrix.to` or `matrix:` link inside rubychat. · `matrix.to` ya da `matrix:` bağlantısını rubychat içinde açar. */
export async function baglantiAc(url: string): Promise<void> {
  const hedef = matrisBaglantiCoz(url);
  if (!hedef) {
    bildirim.goster(t("matrisBaglanti.acilamadi"), 4000, { tur: "hata" });
    return;
  }
  if (!matrisBaglanti.hazir) {
    matrisBaglanti.bekleyen = url;
    return;
  }
  if (hedef.tur === "kullanici") {
    // A link must not message anybody by itself: an existing chat opens, otherwise the person's card with its button.
    // Bağlantı kendi başına kimseye yazmamalı: var olan sohbet açılır, yoksa düğmesiyle birlikte kişinin kartı.
    const sohbet = hedef.sohbet && odalar.liste.find((o) => o.dm && !o.davet && o.dmKisi === hedef.kimlik);
    if (sohbet) gezinme.odaAc(sohbet.id);
    else kullaniciKartiAc(hedef.kimlik);
    return;
  }
  // Already joined (match by room id or canonical alias) → open directly · Zaten katılmışım (oda kimliği ya da takma adla eşle) → doğrudan aç
  const mevcut = icindeBul(hedef.kimlik);
  if (mevcut) {
    icerideAc(mevcut.id, mevcut.ad, mevcut.alan, hedef.olay);
    return;
  }
  await matrisBaglanti.onizle(hedef.kimlik, hedef.via, hedef.olay);
}

/**
 * Starts listening for OS-delivered Matrix links (Android CustomEvent + Tauri desktop D-Bus event) and drains any cold-start link.
 * İşletim sisteminden gelen Matrix bağlantılarını dinlemeye başlar (Android CustomEvent + masaüstü Tauri olayı) ve soğuk açılış bağlantısını tüketir.
 */
export function matrisBaglantiBaslat(): () => void {
  const pencereOlayi = (e: Event) => {
    const url = (e as CustomEvent<string>).detail;
    if (typeof url === "string" && url.trim()) void baglantiAc(url);
  };
  window.addEventListener("rubychat-baglanti", pencereOlayi);

  let kapandi = false;
  let tauriBirak: (() => void) | null = null;
  if ("__TAURI_INTERNALS__" in window) {
    void matrisBaglantiGeldi((url) => {
      if (url.trim()) void baglantiAc(url);
    })
      .then((f) => {
        if (kapandi) f();
        else tauriBirak = f;
      })
      .catch(() => {});
    // Cold-start desktop argv / early D-Bus links · Soğuk açılış masaüstü argv / erken D-Bus bağlantıları
    void bekleyenBaglantilariAl()
      .then((liste) => {
        const son = liste.at(-1);
        if (son) void baglantiAc(son);
      })
      .catch(() => {});
  }

  // Cold-start Android intent link (also marks MainActivity ready for future onNewIntent events)
  // Soğuk açılış Android niyet bağlantısı (MainActivity'yi sonraki onNewIntent olaylarına hazır işaretler)
  const androidBekleyen = bekleyenAndroidBaglanti();
  if (androidBekleyen) void baglantiAc(androidBekleyen);

  return () => {
    kapandi = true;
    window.removeEventListener("rubychat-baglanti", pencereOlayi);
    tauriBirak?.();
  };
}
