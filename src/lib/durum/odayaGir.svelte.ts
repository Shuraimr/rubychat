// One way into a room, wherever it was found (Discover, a space, a link, an address). Each of those screens used to decide on its own and
// they disagreed: a room I was already invited to was "joined" from scratch, a closed one offered a button that could only fail.
// Nerede bulunursa bulunsun (Keşfet, alan, bağlantı, adres) odaya tek giriş yolu. Eskiden o ekranların her biri kendi karar veriyor ve
// birbirini tutmuyordu: zaten davetli olduğum odaya baştan "katılınıyor", kapalı oda yalnızca hata verebilecek bir düğme gösteriyordu.
import { atlama } from "../arama-mesaj/durum.svelte";
import { alanaKatil } from "../api/komutlar";
import type { Bekleyen, BulunanOda, GirisYolu, Hata } from "../api/tipler";
import { hataCoz, zamanAsimli } from "../bilesenler/BosDurum.svelte";
import { t, type Anahtar } from "../i18n";
import { alanlar } from "./alanlar.svelte";
import { bildirim } from "./bildirim.svelte";
import { duzen } from "./duzen.svelte";
import { gezinme } from "./gezinme.svelte";
import { istekAc, istekler } from "./istekler.svelte";
import { odalar } from "./odalar.svelte";

export type GirisEylemi = "ac" | "kabul" | "katil" | "iste" | "istendi" | "yasak" | "kapali";

/** What I can do about a room, from what the server says of it · Sunucunun söylediğine göre bir oda için ne yapabilirim */
export function girisEylemi(icinde: boolean, o: { katilim: GirisYolu; bekleyen: Bekleyen | null }): GirisEylemi {
  if (icinde) return "ac";
  if (o.bekleyen === "davet") return "kabul";
  if (o.bekleyen === "yasak") return "yasak";
  // It was opened to everyone after I asked: no need to wait any more. · İstekten sonra herkese açılmış: artık beklemeye gerek yok.
  if (o.katilim === "acik") return "katil";
  if (o.bekleyen === "istek") return "istendi";
  return o.katilim === "kapi" ? "iste" : "kapali";
}

/** Rooms I am in (true) or invited to (false) · İçinde olduğum (true) ya da davet edildiğim (false) odalar */
const benimkiler = $derived(new Map(odalar.liste.map((o) => [o.id, !o.davet])));
const istediklerim = $derived(new Set(istekler.veri.giden.map((o) => o.id)));

/**
 * The same, corrected by what happened since the server described the room: a card must turn into "Open" once I am in, and stop saying
 * "Accept" once I declined, without being fetched again.
 * Aynısı, sunucu odayı anlattığından beri olanlarla düzeltilmiş: içeri girince kart "Aç" olmalı, daveti reddedince "Kabul et" demeyi
 * bırakmalı; yeniden getirilmeden.
 */
export function odaEylemi(o: { odaId: string; uye: boolean; katilim: GirisYolu; bekleyen: Bekleyen | null }): GirisEylemi {
  const listeTam = odalar.ilkListeGeldi && !odalar.onbellekten;
  const benim = benimkiler.get(o.odaId);
  const icinde = benim ?? (o.uye && !listeTam);
  let bekleyen = benim === false ? "davet" : istediklerim.has(o.odaId) ? "istek" : o.bekleyen;
  if ((benim === undefined && bekleyen === "davet" && listeTam) || (bekleyen === "istek" && istekler.yuklendi && !istediklerim.has(o.odaId))) bekleyen = null;
  return girisEylemi(icinde, { katilim: o.katilim, bekleyen });
}

export const GIRIS_METNI: Record<GirisEylemi, Anahtar> = {
  ac: "kesfet.ac",
  kabul: "giris.kabul",
  katil: "kesfet.katil",
  iste: "kesfet.iste",
  istendi: "giris.istendi",
  yasak: "giris.yasak",
  kapali: "giris.kapali",
};
/** Why there is nothing to press · Neden basılacak bir şey yok */
export const GIRIS_NEDENI: Partial<Record<GirisEylemi, Anahtar>> = {
  kabul: "giris.davetlisin",
  iste: "giris.isteAlt",
  istendi: "giris.istendiAlt",
  yasak: "giris.yasakAlt",
  kapali: "giris.kapaliAlt",
};
export const girilemez = (e: GirisEylemi) => e === "istendi" || e === "yasak" || e === "kapali";

export interface GirisHedefi {
  /** Address or id to join with · Katılırken kullanılacak adres ya da kimlik */
  kimlik: string;
  odaId?: string;
  ad: string;
  via: string[];
  eylem: GirisEylemi;
  /** The server told us nothing about it: trying is the only way to know · Sunucu hiçbir şey söylemedi: anlamanın tek yolu denemek */
  bilinmiyor?: boolean;
}

/** Joining a large room on another server takes a while, and it goes on there after we stop waiting. · Başka sunucudaki büyük odaya katılmak uzun sürer; biz beklemeyi bıraksak da orada devam eder. */
export const KATILMA_SURESI = 90_000;

export function katilmaHatasi(e: unknown): string {
  const h = e as Partial<Hata> | undefined;
  if (h?.mesaj === "zaman_asimi") return t("giris.uzun");
  if (h?.tur === "yetki") return t("giris.izinYok");
  return hataCoz(e).metin;
}

class OdayaGir {
  /** What is being entered right now, by address and by room id · Şu an girilenler, adrese ve oda kimliğine göre */
  suren = $state<Record<string, true>>({});

  /**
   * Goes in by whatever way is open and returns the room's id once I am inside. null = not inside: the "ask to join" sheet took over, or it
   * failed and the person was told why. `kapat` clears the sheet it was started from, before another one opens.
   * Hangi yol açıksa oradan girer; içerideysem odanın kimliğini döndürür. null = içeride değilim: "katılma isteği" sayfası devraldı ya da
   * olmadı ve nedeni söylendi. `kapat`, başka sayfa açılmadan başlatıldığı sayfayı kaldırır.
   */
  async gir(h: GirisHedefi, kapat?: () => void): Promise<string | null> {
    const { eylem } = h;
    if (eylem === "ac") {
      kapat?.();
      return h.odaId ?? null;
    }
    if (eylem === "iste") {
      this.#iste(h, kapat);
      return null;
    }
    if (girilemez(eylem)) {
      bildirim.goster(t(GIRIS_NEDENI[eylem]!), 4500);
      return null;
    }
    if (this.suren[h.kimlik]) return null;
    const anahtarlar = [h.kimlik, h.odaId ?? h.kimlik];
    for (const a of anahtarlar) this.suren[a] = true;
    try {
      let id = h.odaId;
      if (eylem === "kabul" && id) await zamanAsimli(istekler.kabul(id), KATILMA_SURESI);
      else id = await zamanAsimli(alanaKatil(h.kimlik, h.via), KATILMA_SURESI);
      kapat?.();
      return id;
    } catch (e) {
      // Nothing was known about the room and the door is shut: asking is what is left. · Oda hakkında bir şey bilinmiyordu ve kapı kapalı çıktı: geriye istemek kalır.
      if (h.bilinmiyor && (e as Partial<Hata> | undefined)?.tur === "yetki") this.#iste(h, kapat);
      else bildirim.goster(katilmaHatasi(e), 6000, { tur: "hata" });
      return null;
    } finally {
      for (const a of anahtarlar) delete this.suren[a];
    }
  }

  #iste(h: GirisHedefi, kapat?: () => void) {
    kapat?.();
    istekAc({ kimlik: h.kimlik, ad: h.ad, via: h.via });
  }
}
export const odayaGir = new OdayaGir();

/** Goes into a room found in a directory and opens it · Bir dizinde bulunan odaya girer ve onu açar */
export async function bulunanaGir(o: BulunanOda, sunucu: string, kapat?: () => void) {
  const ad = o.ad ?? o.adres ?? o.odaId;
  const id = await odayaGir.gir({ kimlik: o.adres ?? o.odaId, odaId: o.odaId, ad, via: [sunucu], eylem: odaEylemi(o) }, kapat);
  if (id) icerideAc(id, ad, o.alan);
}

/** Opens what I am in: a room as a chat (at a message, if one is given), a space in the Spaces tab · İçinde olduğumu açar: odayı sohbet olarak (verilmişse bir mesajında), alanı Alanlar sekmesinde */
export function icerideAc(id: string, ad: string, alan: boolean, olay?: string) {
  if (alan) {
    gezinme.sekmeSec("alanlar");
    // In a narrow window the list is a closed drawer: without this the space opened where nobody could see it · Dar pencerede liste kapalı bir çekmecedir: bu olmadan alan, kimsenin görmediği yerde açılıyordu
    duzen.listeGoster();
    alanlar.ac(id, ad);
  } else if (olay) atlama.git(id, olay);
  else gezinme.odaAc(id);
}
