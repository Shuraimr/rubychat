<!--
  Empty / error state (design section 13): the raccoon mascot (pose per situation), a title, one sentence and at most one primary action.
  Without `maskot` it falls back to the old 48px icon box. `ikincil` is a quiet text button for the rare case with a second way out.
  Also exports shared form error classification (`hataCoz`) and timeout guard (`zamanAsimli`) for settings and creation forms.
  Boş / hata durumu (tasarım bölüm 13): rakun maskot (duruma göre poz), başlık, bir cümle ve en fazla bir birincil eylem.
  `maskot` verilmezse eski 48px simge kutusuna düşer. `ikincil`, ikinci bir çıkış yolu olan seyrek durum için sade metin düğmesidir.
  Ayrıca ayar ve oluşturma formları için ortak hata çözümleme (`hataCoz`) ve zaman aşımı sarmalayıcısı (`zamanAsimli`) dışa aktarır.
-->
<script lang="ts" module>
  import type { Hata } from "../api/tipler";
  import { t, type Anahtar } from "../i18n";

  export interface FormHata {
    metin: string;
    /** True for transient errors (network, timeout, server, rate limit) where "Retry" makes sense · Geçici hatalarda true ("Yeniden dene" anlamlı) */
    tekrarlanabilir: boolean;
  }

  /** The backend already knows what happened: its word counts, not words found in the technical text. A wrong password used to read "no permission", a server that was not found "the room was not found". `true`: asking again may help.
      Arka uç ne olduğunu zaten biliyor: teknik metinde bulunan sözcükler değil onun dediği geçer. Yanlış şifre "yetkin yok", bulunamayan sunucu "oda bulunamadı" diye okunuyordu. `true`: yeniden denemek işe yarayabilir. */
  const BILINEN: Partial<Record<Hata["tur"], [metin: Anahtar, tekrar: boolean]>> = {
    adres_dolu: ["hata.adres_dolu", false],
    davet_bitti: ["hata.davet_bitti", false],
    hesap_var: ["hata.hesap_var", false],
    dizin_kapali: ["hata.dizin_kapali", false],
    giris: ["hata.giris", false],
    yetki: ["ayarlar.hataYetkiYok", false],
    oturum_yok: ["hata.oturum_yok", false],
    oda_bulunamadi: ["ayarlar.hataBulunamadi", false],
    oda_turu: ["hata.oda_turu", false],
    dosya_buyuk: ["hata.dosya_buyuk", false],
    cok_sik: ["ayarlar.hataCokSik", true],
    sunucu_bulunamadi: ["hata.sunucu_bulunamadi", true],
    depolama: ["hata.depolama", true],
    sifreleme: ["hata.sifreleme", true],
  };

  /**
   * Maps any thrown command error (offline, timeout, Matrix errcodes, permission, alias in use, server 5xx) to a clear localised message
   * and whether offering a Retry action is helpful.
   * Fırlatılan herhangi bir komut hatasını (çevrimdışı, zaman aşımı, Matrix hata kodları, yetki, alınmış adres, sunucu 5xx) anlaşılır yerelleştirilmiş
   * bir mesaja ve "Yeniden dene" sunulup sunulmayacağına çevirir.
   */
  export function hataCoz(err: unknown): FormHata {
    const h = (err && typeof err === "object" ? err : {}) as Partial<Hata>;
    const tur = typeof h.tur === "string" ? h.tur : "diger";
    // Only explains a request that really failed to get through. · Yalnızca gerçekten ulaşamamış bir isteği açıklar.
    if (tur === "ag" && typeof navigator !== "undefined" && navigator.onLine === false) {
      return { metin: t("ayarlar.hataAgYok"), tekrarlanabilir: true };
    }
    const ham = (typeof h.mesaj === "string" ? h.mesaj : typeof err === "string" ? err : "").trim();
    const kucuk = ham.toLowerCase();

    const bilinen = BILINEN[tur as Hata["tur"]];
    if (bilinen) return { metin: t(bilinen[0]), tekrarlanabilir: bilinen[1] };
    // Only "ag", "matrix" and "diger" are left: here the text is all there is. Status codes count as whole numbers, not as digits inside an id.
    // Geriye "ag", "matrix" ve "diger" kaldı: burada elde yalnızca metin var. Durum kodları bütün sayı olarak aranır, kimlik içindeki rakam olarak değil.
    const kod = (...k: number[]) => k.some((n) => new RegExp(`(?<![\\w.-])${n}(?![\\w.-])`).test(ham));
    if (kucuk.includes("zaman_asimi") || kucuk.includes("timeout") || kucuk.includes("timed out") || kucuk.includes("etimedout")) {
      return { metin: t("ayarlar.hataZamanAsimi"), tekrarlanabilir: true };
    }
    if (tur === "ag") return { metin: t("hata.ag"), tekrarlanabilir: true };
    if (kucuk.includes("room_in_use") || kucuk.includes("already in use")) {
      return { metin: t("ayarlar.hataAdresAlinmis"), tekrarlanabilir: false };
    }
    // The server refused, but not for want of a permission in the room (that is "yetki"): its own rules · Sunucu reddetti ama odadaki yetki eksikliğinden değil (o "yetki"dir): kendi kuralları
    if (kucuk.includes("forbidden") || kod(403)) return { metin: t("ayarlar.hataSunucuIzin"), tekrarlanabilir: false };
    if (kucuk.includes("limit_exceeded") || kucuk.includes("too many") || kod(429)) {
      return { metin: t("ayarlar.hataCokSik"), tekrarlanabilir: true };
    }
    // Also a 404, but it means "no such request here", not "no such room" · Bu da 404'tür ama "böyle bir oda yok" değil, "burada böyle bir istek yok" demektir
    if (kucuk.includes("unrecognized")) return { metin: t("ayarlar.hataDesteklenmiyor"), tekrarlanabilir: false };
    if (kucuk.includes("m_not_found") || kucuk.includes("not found") || kod(404)) {
      return { metin: t("ayarlar.hataBulunamadi"), tekrarlanabilir: false };
    }
    if (kucuk.includes("m_invalid_param") || kucuk.includes("m_bad_json") || kucuk.includes("invalid") || kucuk.includes("geçersiz")) {
      return { metin: t("ayarlar.hataGecersizDeger"), tekrarlanabilir: false };
    }
    if (tur === "matrix" || kucuk.includes("internal server") || kucuk.includes("bad gateway") || kod(500, 502, 503, 504)) {
      return { metin: t("ayarlar.hataSunucu"), tekrarlanabilir: true };
    }
    return { metin: t("hata.diger"), tekrarlanabilir: true };
  }

  /**
   * Guards any backend promise with a client-side timeout so forms never hang forever on a stalled connection.
   * The system's own "you are offline" is not asked: it says so for a moment while the network changes (and in a Flatpak just after the start),
   * and by then the request is on its way. The room was created while the form claimed it had failed.
   * Arka uç çağrısını istemci tarafı zaman aşımıyla sarar; kopuk bağlantıda formlar sonsuza dek asılı kalmaz.
   * Sistemin "çevrimdışısın" sözüne bakılmaz: ağ değişirken (Flatpak'ta açılışın hemen ardından da) bir an öyle der, oysa istek çoktan yoldadır.
   * Oda kurulurken form başaramadığını söylüyordu.
   */
  export function zamanAsimli<T>(soz: Promise<T>, sureMs = 20_000): Promise<T> {
    return new Promise<T>((coz, reddet) => {
      const z = setTimeout(() => {
        reddet({ tur: "ag", mesaj: "zaman_asimi" } satisfies Hata);
      }, sureMs);
      soz.then(
        (v) => {
          clearTimeout(z);
          coz(v);
        },
        (e) => {
          clearTimeout(z);
          reddet(e);
        },
      );
    });
  }
</script>

<script lang="ts">
  import Ikon, { type IkonAdi } from "./Ikon.svelte";
  import Maskot, { type MaskotPozu } from "./Maskot.svelte";

  let {
    ikon,
    maskot,
    baslik,
    metin,
    ton = "ton",
    eylem,
    onEylem,
    ikincil,
    onIkincil,
    boyut = 120,
  }: { ikon?: IkonAdi; maskot?: MaskotPozu; baslik: string; metin?: string; ton?: "ton" | "bekliyor" | "hata"; eylem?: string; onEylem?: () => void; ikincil?: string; onIkincil?: () => void; boyut?: number } = $props();
</script>

<div class="bos ay-tam">
  {#if maskot}<Maskot poz={maskot} {boyut} />{:else if ikon}<span class="kutu {ton}"><Ikon ad={ikon} boyut={24} /></span>{/if}
  <h2>{baslik}</h2>
  {#if metin}<p>{metin}</p>{/if}
  {#if eylem && onEylem}<button type="button" class="buton birincil" onclick={onEylem}>{eylem}</button>{/if}
  {#if ikincil && onIkincil}<button type="button" class="ikincil" onclick={onIkincil}>{ikincil}</button>{/if}
</div>

<style>
  .bos { padding: 2rem 1.25rem; display: grid; justify-items: center; gap: 8px; text-align: center; }
  .kutu { width: 48px; height: 48px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 8px; background: var(--ton); color: var(--ton-ustu); }
  .kutu.bekliyor { background: color-mix(in srgb, var(--bekliyor) 18%, var(--zemin)); color: var(--bekliyor); }
  .kutu.hata { background: color-mix(in srgb, var(--hata) 18%, var(--zemin)); color: var(--hata); }
  h2 { font-size: 1.0625rem; font-weight: 600; margin-top: 4px; }
  p { font-size: .875rem; line-height: 1.45; color: var(--yazi-2); max-width: 320px; text-wrap: balance; }
  .buton { width: auto; min-width: 140px; margin-top: 12px; }
  .ikincil { min-height: 44px; padding: 0 16px; border-radius: var(--kose-2); color: var(--vurgu); font-size: .875rem; font-weight: 600; }
  @media (hover: hover) { .ikincil:hover { background: var(--uzerine); } }
</style>
