// Room list state: initial snapshot from "odalar-guncellendi" / odalariAl, then incremental deltas from "odalar-fark", filtered locally.
// Oda listesi durumu: ilk anlık görüntü "odalar-guncellendi" / odalariAl ile, ardından "odalar-fark" artımlı farklarıyla güncellenir, yerelde süzülür.
import { esitlemeDurumuAl, odalariAl, taslaklariAl, taslakYaz } from "../api/komutlar";
import { esitlemeDurumu, odalarFark, odalarGuncellendi, zamanFark, zamanGuncellendi, zamanHazir } from "../api/olaylar";
import type { EsitlemeDurumu, OdaListeFarki, OdaOzeti, ZamanOgesi } from "../api/tipler";
import type { BahisKaydi } from "../bicim/bahis";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { untrack } from "svelte";
import { t } from "../i18n";
import { sohbetRenk } from "../kisiRenk";
import { ODA_ONBELLEK_ANAHTARI } from "./oturum.svelte";
import { paylas } from "../paylas";

// The top of the room list is remembered between runs so the app opens on it at once, before the backend has restored the session.
// Message previews are left out: the Matrix store on disk is encrypted, this browser storage is not.
// Oda listesinin üst kısmı çalıştırmalar arasında hatırlanır; uygulama arka uç oturumu geri yüklemeden hemen onunla açılır.
// Mesaj önizlemeleri alınmaz: diskteki Matrix deposu şifreli, bu tarayıcı deposu değil.
const ONBELLEK_ODA = 80;
function onbellekOku(kullaniciId: string): OdaOzeti[] {
  try {
    const v = JSON.parse(localStorage.getItem(ODA_ONBELLEK_ANAHTARI) ?? "null") as { k: string; o: OdaOzeti[] } | null;
    return v?.k === kullaniciId && Array.isArray(v.o) ? v.o.filter((o) => o && typeof o.id === "string" && typeof o.ad === "string") : [];
  } catch {
    return [];
  }
}
function onbellekYaz(kullaniciId: string, liste: OdaOzeti[]) {
  try {
    const o = liste.slice(0, ONBELLEK_ODA).map((x) => ({ ...x, sonMesaj: null }));
    localStorage.setItem(ODA_ONBELLEK_ANAHTARI, JSON.stringify({ k: kullaniciId, o }));
  } catch {
    /* full or blocked storage: the next start is only slower · depo dolu ya da engelli: sonraki açılış yalnızca yavaşlar */
  }
}

export type Siralama = "son" | "ad" | "okunmamis";

const SIRALAMA_ANAHTARI = "rubychat.sohbetSiralama";
function siralamaOku(): Siralama {
  try {
    const v = localStorage.getItem(SIRALAMA_ANAHTARI);
    if (v === "son" || v === "ad" || v === "okunmamis") return v;
  } catch {
    /* blocked storage: default · depo engelli: varsayılan */
  }
  return "son";
}

/**
 * Display name used for A–Z sorting: uses the visible room name, falling back to `takmaAd` (stripped of `#`)
 * when the room has no display name and fell back to a raw `!room_id`.
 * A–Z sıralaması için kullanılan ad: görünen oda adını kullanır; odanın görünen adı yoksa ve ham `!oda_id`'ye
 * düştüyse `#` önekini kaldırarak `takmaAd`'a düşer.
 */
function siralamaAdi(o: OdaOzeti): string {
  const ad = o.ad.trim();
  if (ad && ad !== o.id && !ad.startsWith("!")) return ad;
  const takma = o.takmaAd?.trim();
  if (takma) return takma.replace(/^#/, "");
  return ad || o.id;
}

function adKarsilastir(a: OdaOzeti, b: OdaOzeti): number {
  const x = siralamaAdi(a);
  const y = siralamaAdi(b);
  return x.localeCompare(y, "tr", { sensitivity: "base" }) || x.localeCompare(y, "tr");
}

/**
 * Does the room ask for attention? One rule for the badges, the "unread" folder, the sort order and the tray (esitleme.rs):
 * a muted room only does when it mentions me or when I marked it unread myself.
 * Oda dikkat istiyor mu? Rozetler, "okunmamış" klasörü, sıralama ve sistem tepsisi (esitleme.rs) için tek kural: sessize alınan oda
 * yalnızca benden bahsederse ya da onu kendim okunmadı yaptıysam ister.
 */
export const dikkatIster = (o: OdaOzeti) => o.bahsedilme > 0 || o.isaretli || (o.okunmamis > 0 && !o.sessiz);
/** What a room adds to a total · Bir odanın toplama kattığı */
export const dikkatSayisi = (o: OdaOzeti) => (!dikkatIster(o) ? 0 : o.sessiz ? Math.max(o.bahsedilme, 1) : o.okunmamis);

/**
 * The chats in the strip's folder. Places are given in this order: the open chat, whatever wants attention, pinned ones, the newest; they
 * are then SHOWN as in the list (pinned first, then newest). Showing them in the order they were picked made a chat jump away under the
 * pointer the moment it was read.
 * Şeritteki klasörde duran sohbetler. Yer şu sırayla verilir: açık sohbet, dikkat isteyenler, sabitliler, en yeniler; sonra listedeki
 * gibi GÖSTERİLİR (önce sabitliler, sonra en yeniler). Seçildikleri sırayla göstermek, okunan sohbeti imlecin altından kaçırıyordu.
 */
export function klasorSec(liste: OdaOzeti[], acikId: string | null, adet: number): OdaOzeti[] {
  const sohbetler = liste.filter((o) => !o.davet && !o.alan);
  const oncelik = (o: OdaOzeti) => (o.id === acikId ? 0 : dikkatIster(o) ? 1 : o.sabit ? 2 : 3);
  const secilen = new Set([...sohbetler].sort((a, b) => oncelik(a) - oncelik(b)).slice(0, adet));
  const sirali = sohbetler.filter((o) => secilen.has(o));
  return [...sirali.filter((o) => o.sabit), ...sirali.filter((o) => !o.sabit)];
}

/**
 * Room comparator shared across all sort modes. Invites always stay on top; joined rooms without a message timestamp
 * use `0` (bottom, never `MAX_SAFE_INTEGER`), matching Rust's `odalar::sirala` in default "son" mode.
 * Tüm sıralama kiplerinin ortak karşılaştırıcısı. Davetler her sırada en üstte kalır; mesaj zamanı olmayan katılınmış
 * odalar `0` (en alt, asla `MAX_SAFE_INTEGER`) alır; varsayılan "son" kipinde Rust `odalar::sirala` ile birebir aynıdır.
 */
export function odaSirala(a: OdaOzeti, b: OdaOzeti, kip: Siralama = "son"): number {
  if (a.davet !== b.davet) return a.davet ? -1 : 1;
  if (kip === "ad") {
    return adKarsilastir(a, b) || (b.sonZaman ?? 0) - (a.sonZaman ?? 0) || a.id.localeCompare(b.id);
  }
  if (kip === "okunmamis") {
    const aOkunmamis = dikkatIster(a);
    const bOkunmamis = dikkatIster(b);
    if (aOkunmamis !== bOkunmamis) return aOkunmamis ? -1 : 1;
  }
  const x = a.sonZaman ?? 0;
  const y = b.sonZaman ?? 0;
  return y - x || adKarsilastir(a, b) || a.id.localeCompare(b.id);
}

/** Preview text for a meaningful timeline item (`null` = divider, redaction, failed send, or non-message event). · Anlamlı bir çizelge öğesinin önizlemesi (`null` = ayırıcı, silme, hatalı gönderim ya da mesaj dışı olay). */
function zamanOnizleme(o: ZamanOgesi): string | null {
  if (o.durum === "hata") return null;
  switch (o.tur) {
    case "metin": {
      const ilk = o.metin?.split("\n", 1)[0]?.trim();
      return ilk || null;
    }
    case "resim":
      return t("oda.resim");
    case "video":
      return "Video";
    case "dosya":
      return o.medya?.mime?.startsWith("audio/") ? t("mesajBilgi.tur.ses") : t("ek.dosya");
    case "cikartma":
      return t("yanit.cikartma");
    case "anket": {
      const soru = o.anket?.soru?.trim();
      return soru ? `${t("ek.anket")}: ${soru}` : t("ek.anket");
    }
    case "arama":
      return t("arama.satir.yapildi");
    case "sifre_cozulemedi":
      return t("liste.sifreliMesaj");
    default:
      return null;
  }
}

function ayniOzet(a: OdaOzeti, b: OdaOzeti): boolean {
  return (
    a.id === b.id &&
    (a.takmaAd ?? null) === (b.takmaAd ?? null) &&
    a.ad === b.ad &&
    a.avatarHarf === b.avatarHarf &&
    a.avatarMxc === b.avatarMxc &&
    a.sonMesaj === b.sonMesaj &&
    a.sonZaman === b.sonZaman &&
    a.sonBenden === b.sonBenden &&
    a.sonGonderen === b.sonGonderen &&
    a.sonDurum === b.sonDurum &&
    a.sessiz === b.sessiz &&
    a.okunmamis === b.okunmamis &&
    a.isaretli === b.isaretli &&
    a.bahsedilme === b.bahsedilme &&
    a.sifreli === b.sifreli &&
    a.dm === b.dm &&
    a.dmKisi === b.dmKisi &&
    a.davet === b.davet &&
    a.alan === b.alan &&
    a.sabit === b.sabit
  );
}

export type Suzgec = "tumu" | "okunmamis" | "kisiler" | "gruplar" | "davetler";

class Odalar {
  // Raw: the list is only ever replaced whole, so a deep proxy over hundreds of rooms would be pure cost.
  // Ham: liste hep bütün olarak değiştirilir; yüzlerce oda üzerinde derin vekil saf maliyet olurdu.
  liste = $state.raw<OdaOzeti[]>([]);
  esitleme = $state<EsitlemeDurumu>({ durum: "basliyor", mesaj: null });
  /** true after the first room list arrived (to show a skeleton before) · ilk liste gelince true (öncesinde iskelet gösterilir) */
  ilkListeGeldi = $state(false);
  suzgec = $state<Suzgec>("tumu");
  /** Active sort order shared by all folders (persisted locally) · Tüm klasörlerde geçerli sıralama seçimi (yerelde saklanır) */
  siralama = $state<Siralama>(siralamaOku());
  /** Unsent composer text per room, also kept in the encrypted store (taslak.rs) → "Taslak:" in the chat row. · Oda başına gönderilmemiş yazı; şifreli depoda da durur (taslak.rs) → sohbet satırında "Taslak:". */
  taslaklar = $state<Record<string, string>>({});
  /** Mention spans remembered per room's draft (never leaked across rooms, cleared with draft / logout) · Her oda taslağının hatırlanan bahsetmeleri (odalar arası sızmaz, taslakla / çıkışta silinir) */
  taslakBahisleri = $state<Record<string, BahisKaydi[]>>({});
  /** Room whose composer takes the focus once its draft was changed for it (Bahset). · Taslağı onun için değiştirilince (Bahset) yazma alanı odaklanacak oda. */
  taslakOdagi: string | null = null;
  #taslakBekleyen = new Set<string>();
  #taslakZamani: ReturnType<typeof setTimeout> | null = null;
  /** Writes go one after another, so an older text never overwrites a newer one. · Kayıtlar sırayla gider; eski metin yenisinin üstüne yazmaz. */
  #taslakSirasi: Promise<unknown> = Promise.resolve();

  #abonelikler: UnlistenFn[] = [];
  /** Grows with every start and stop · Her başlatma ve durdurmada artar */
  #tur = 0;
  #kullanici = "";
  #yazZamanlayici: ReturnType<typeof setTimeout> | null = null;
  #tamListeGeldi = false;
  /** Deltas received while the initial `odalariAl()` call is still in flight, replayed right after it resolves. · İlk `odalariAl()` sürerken gelen farklar; yanıt dönünce üstüne uygulanır. */
  #bekleyenFarklar: OdaListeFarki[] = [];
  /** Short-lived local-echo guard so a mid-flight read-receipt delta does not revert an outgoing message before server echo arrives. · Uçuş hâlindeki yerel yankı koruması: sunucu yankısı gelmeden gelen okundu farkı giden mesajı geçici olarak geri almasın. */
  #yerelSon = new Map<string, { zaman: number; yama: Partial<OdaOzeti>; kayit: number }>();
  /** Per-filter memoization keyed by the current `(liste, siralama)` pair so multiple callers (header + pager tabs) filter once. · `(liste, siralama)` çiftine göre süzgeç önbelleği; başlık ve sekmeler aynı süzgeci tek kez hesaplar. */
  #suzKaynak: readonly OdaOzeti[] | null = null;
  #suzSiralama: Siralama = "son";
  #suzOnbellek: Partial<Record<Suzgec, OdaOzeti[]>> = {};
  /** Shown from the snapshot, the backend has not sent a list yet · Anlık görüntüden gösteriliyor, arka uç henüz liste yollamadı */
  onbellekten = $state(false);

  siralamaYaz(kip: Siralama) {
    if (this.siralama === kip) return;
    this.siralama = kip;
    this.#suzOnbellek = {};
    try {
      localStorage.setItem(SIRALAMA_ANAHTARI, kip);
    } catch {
      /* not persisted · saklanamadı */
    }
  }

  #onbellekPlanla() {
    if (!this.#kullanici || this.#yazZamanlayici || this.onbellekten) return;
    const k = this.#kullanici;
    this.#yazZamanlayici = setTimeout(() => {
      this.#yazZamanlayici = null;
      if (k === this.#kullanici) onbellekYaz(k, this.liste);
    }, 3000);
  }

  #yerelKoru(o: OdaOzeti): OdaOzeti {
    const y = this.#yerelSon.get(o.id);
    if (!y) return o;
    if (Date.now() - y.kayit < 15_000 && (o.sonZaman ?? 0) < y.zaman - 60_000) {
      return { ...o, ...y.yama };
    }
    this.#yerelSon.delete(o.id);
    return o;
  }

  /** Full snapshot from backend (initial emit or showcase mode). · Arka uçtan tam anlık görüntü (ilk yayın ya da vitrin kipi). */
  #gelenListe(odalar: OdaOzeti[]) {
    const sirali = odalar.map((o) => this.#yerelKoru(o)).sort((a, b) => odaSirala(a, b, "son"));
    // Unchanged rooms keep their objects: only the rows that really changed re-render. · Değişmeyen odalar nesnelerini korur: yalnızca gerçekten değişen satırlar yeniden çizilir.
    this.liste = paylas(this.liste, sirali, (o) => o.id);
    this.ilkListeGeldi = true;
    this.onbellekten = false;
    this.#tamListeGeldi = true;
    this.#onbellekPlanla();
  }

  /** Incremental delta from backend ("odalar-fark"): keeps exact object identity for all untouched rooms with zero JSON.stringify. · Arka uçtan artımlı fark ("odalar-fark"): değişmeyen tüm odaların nesne kimliğini JSON.stringify olmadan korur. */
  #farkUygula(fark: OdaListeFarki, tamponla = true) {
    if (fark.guncellenen.length === 0 && fark.silinen.length === 0) return;
    if (tamponla && !this.#tamListeGeldi) this.#bekleyenFarklar.push(fark);
    const harita = new Map<string, OdaOzeti>();
    for (const o of this.liste) harita.set(o.id, o);
    let degisti = false;
    for (const id of fark.silinen) {
      this.#yerelSon.delete(id);
      if (harita.delete(id)) degisti = true;
    }
    for (const ham of fark.guncellenen) {
      const o = this.#yerelKoru(ham);
      const eski = harita.get(o.id);
      if (eski && ayniOzet(eski, o)) continue;
      harita.set(o.id, o);
      degisti = true;
    }
    if (!degisti) return;
    const yeni = Array.from(harita.values()).sort((a, b) => odaSirala(a, b, "son"));
    this.liste = yeni;
    this.ilkListeGeldi = true;
    this.#onbellekPlanla();
  }

  /**
   * Mirrors newly observed meaningful messages from the open timeline (or preloader) straight into the room list.
   * Ensures our own sent messages move the chat to the top on frame 0 even for rooms outside the backend's LatestEvents listener cap.
   * Açık zaman çizelgesinden (ya da ön yükleyiciden) gelen yeni anlamlı mesajları doğrudan oda listesine yansıtır.
   * Arka ucun LatestEvents dinleyici sınırı dışındaki odalarda bile kendi gönderdiğimiz mesajların sohbeti 0. karede üste taşımasını sağlar.
   */
  #zamanOlayiIsle(odaId: string, ogeler: readonly ZamanOgesi[]) {
    if (ogeler.length === 0 || this.liste.length === 0) return;
    const i = this.liste.findIndex((o) => o.id === odaId);
    if (i < 0) return;
    const mevcut = this.liste[i];
    if (mevcut.davet || mevcut.alan) return;
    const taban = mevcut.sonZaman ?? 0;
    let enYeni: { zaman: number; metin: string; oge: ZamanOgesi } | null = null;
    for (const o of ogeler) {
      if (!o.zaman || o.zaman <= taban) continue;
      const metin = zamanOnizleme(o);
      if (!metin) continue;
      if (!enYeni || o.zaman > enYeni.zaman) enYeni = { zaman: o.zaman, metin, oge: o };
    }
    if (!enYeni) return;
    const { zaman, metin, oge } = enYeni;
    // The send state stays the backend's: it knows when it ends. · Gönderim hâli arka ucundur: ne zaman bittiğini o bilir.
    const yama: Partial<OdaOzeti> = { sonZaman: zaman, sonMesaj: metin, sonBenden: oge.kendi, sonGonderen: oge.kendi || mevcut.dm ? null : oge.gonderenAd, sonDurum: null };
    if (oge.durum === "gonderiliyor" || oge.durum === "bekliyor") {
      this.#yerelSon.set(odaId, { zaman, yama, kayit: Date.now() });
    } else {
      this.#yerelSon.delete(odaId);
    }
    const yeni = this.liste.slice();
    yeni[i] = { ...mevcut, ...yama };
    yeni.sort((a, b) => odaSirala(a, b, "son"));
    this.liste = yeni;
    this.#onbellekPlanla();
  }

  davetler = $derived(this.liste.filter((o) => o.davet));

  /** `sohbetRenk` where only the room's id is at hand (notices, calls) · Elde yalnızca odanın kimliği varken `sohbetRenk` (bildirimler, aramalar) */
  renk(odaId: string): string {
    return sohbetRenk(this.liste.find((o) => o.id === odaId) ?? { id: odaId });
  }

  /** Number of rooms with something unread (chip + nav badge) · Okunmamış bir şeyi olan oda sayısı (çip + menü rozeti) */
  okunmamisOda = $derived(this.liste.filter((o) => !o.davet && !o.alan && dikkatIster(o)).length);
  /** Joined spaces are not chats: they live under "Alanlar" and have no message timeline · Katılınan alanlar sohbet değildir: "Alanlar"da durur ve mesaj çizelgeleri yoktur */
  alanlar = $derived(this.liste.filter((o) => o.alan && !o.davet));

  /** Rooms of the quick switcher: pinned, filled up with the most recent ones · Hızlı geçişin odaları: sabitliler, yerini en yeniler doldurur */
  hizli = $derived.by(() => {
    const l = this.liste.filter((o) => !o.davet && !o.alan);
    const s = l.filter((o) => o.sabit);
    return s.length > 0 ? s.slice(0, 7) : l.slice(0, 6);
  });

  /** Invites are shown in their own card (and under the "Davetler" filter), so the other lists exclude them. · Davetler kendi kartında (ve "Davetler" süzgecinde) gösterilir; diğer listeler onları içermez. */
  suz(suzgec: Suzgec): OdaOzeti[] {
    const kaynak = this.liste;
    const kip = this.siralama;
    if (this.#suzKaynak !== kaynak || this.#suzSiralama !== kip) {
      this.#suzKaynak = kaynak;
      this.#suzSiralama = kip;
      this.#suzOnbellek = {};
    }
    const hazir = this.#suzOnbellek[suzgec];
    if (hazir) return hazir;
    const sabitler: OdaOzeti[] = [];
    const digerleri: OdaOzeti[] = [];
    for (const o of kaynak) {
      if (suzgec === "davetler") {
        if (!o.davet) continue;
      } else {
        if (o.davet || o.alan) continue;
        if (suzgec === "okunmamis" && !dikkatIster(o)) continue;
        if (suzgec === "kisiler" && !o.dm) continue;
        if (suzgec === "gruplar" && o.dm) continue;
      }
      if (o.sabit) sabitler.push(o);
      else digerleri.push(o);
    }
    // `this.liste` is already in canonical "son" order, so only non-default modes re-sort (no redundant double sort).
    // `this.liste` zaten kurallı "son" sırasındadır; yalnızca varsayılan dışındaki kiplerde yeniden sıralanır (gereksiz çift sıralama yok).
    if (kip !== "son") {
      const karsilastir = (a: OdaOzeti, b: OdaOzeti) => odaSirala(a, b, kip);
      if (sabitler.length > 1) sabitler.sort(karsilastir);
      if (digerleri.length > 1) digerleri.sort(karsilastir);
    }
    // Pinned rooms stay on top, each half follows the chosen sort order. · Sabitliler üstte; iki yarı da seçilen sıralamayı izler.
    const sonuc = sabitler.length > 0 ? [...sabitler, ...digerleri] : digerleri;
    this.#suzOnbellek[suzgec] = sonuc;
    return sonuc;
  }

  taslakYaz(odaId: string, metin: string, bahisler?: BahisKaydi[]) {
    const bosaldi = !metin.trim() && odaId in this.taslaklar;
    this.#taslakBekleyen.add(odaId);
    if (metin.trim()) {
      this.taslaklar[odaId] = metin;
      if (bahisler !== undefined) {
        if (bahisler.length > 0) this.taslakBahisleri[odaId] = [...bahisler];
        else delete this.taslakBahisleri[odaId];
      }
    } else {
      delete this.taslaklar[odaId];
      delete this.taslakBahisleri[odaId];
    }
    // A sent text must not come back after a restart, so an emptied draft is written at once. · Gönderilen yazı yeniden başlatınca geri gelmemeli; boşalan taslak hemen yazılır.
    if (bosaldi) this.taslaklariSakla();
    else this.#taslakZamani ??= setTimeout(() => this.taslaklariSakla(), 1000);
  }

  /** Writes the changed drafts to the encrypted store now (also when the app goes to the background). · Değişen taslakları şimdi şifreli depoya yazar (uygulama arka plana geçince de). */
  taslaklariSakla() {
    if (this.#taslakZamani) clearTimeout(this.#taslakZamani);
    this.#taslakZamani = null;
    const kim = this.#kullanici;
    // untrack: `baslat` runs inside an effect, which must not start following every keystroke. · untrack: `baslat` bir etkinin içinde çalışır; o etki her tuş vuruşunu izlemeye başlamamalı.
    untrack(() => {
      for (const odaId of this.#taslakBekleyen) {
        const taslak = { metin: this.taslaklar[odaId] ?? "", bahisler: [...(this.taslakBahisleri[odaId] ?? [])] };
        if (kim) this.#taslakSirasi = this.#taslakSirasi.then(() => taslakYaz(kim, odaId, taslak)).catch(() => {});
      }
    });
    this.#taslakBekleyen.clear();
  }

  /** After a restart; what was typed meanwhile wins. · Yeniden başlatmadan sonra; bu arada yazılan kazanır. */
  async #taslaklariYukle(kim: string) {
    await this.#taslakSirasi;
    const kayitli = await taslaklariAl().catch(() => null);
    if (!kayitli || kim !== this.#kullanici) return;
    for (const [odaId, t] of Object.entries(kayitli)) {
      if (odaId in this.taslaklar || this.#taslakBekleyen.has(odaId)) continue;
      this.taslaklar[odaId] = t.metin;
      if (t.bahisler.length > 0) this.taslakBahisleri[odaId] = t.bahisler;
    }
  }

  /** Appends an `@DisplayName ` mention to a room's draft and remembers its user id (used by KullaniciKarti › Bahset). · Oda taslağına `@GörünenAd ` bahsetmesi ekler ve kullanıcı kimliğini hatırlar (KullaniciKarti › Bahset kullanır). */
  taslakBahisEkle(odaId: string, kullaniciId: string, ad: string) {
    const eski = this.taslaklar[odaId] ?? "";
    const eskiBahisler = this.taslakBahisleri[odaId] ?? [];
    const ayirici = eski && !/\s$/.test(eski) ? " " : "";
    const bas = eski.length + ayirici.length;
    const etiket = `@${ad}`;
    const yeni = `${eski}${ayirici}${etiket} `;
    this.taslakOdagi = odaId;
    this.taslakYaz(odaId, yeni, [...eskiBahisler, { bas, son: bas + etiket.length, etiket, kullaniciId }]);
  }

  /** Without an argument it starts again for the same account ("Tekrar dene"). · Argümansız çağrı aynı hesap için yeniden başlatır ("Tekrar dene"). */
  async baslat(kullaniciId = this.#kullanici) {
    const ayniHesap = kullaniciId !== "" && kullaniciId === this.#kullanici;
    this.durdur(ayniHesap);
    const tur = this.#tur;
    this.#kullanici = kullaniciId;
    const onceki = kullaniciId ? onbellekOku(kullaniciId) : [];
    if (onceki.length > 0) {
      // Re-sort cached snapshot on load so stale/old-format cache entries never open out of order.
      // Önbellekteki anlık görüntüyü açılışta yeniden sırala; eski biçimli/bayat kayıtlar yanlış sırada açılmasın.
      this.liste = [...onceki].sort((a, b) => odaSirala(a, b, "son"));
      this.ilkListeGeldi = true;
      this.onbellekten = true;
    }
    const abonelikler = await Promise.all([
      odalarGuncellendi((odalar) => {
        this.#bekleyenFarklar = [];
        this.#gelenListe(odalar);
      }),
      odalarFark((fark) => this.#farkUygula(fark)),
      esitlemeDurumu((d) => (this.esitleme = d)),
      zamanGuncellendi((g) => this.#zamanOlayiIsle(g.odaId, g.ogeler)),
      zamanFark((f) => this.#zamanOlayiIsle(f.odaId, f.degisen)),
      zamanHazir((g) => this.#zamanOlayiIsle(g.zaman.odaId, g.zaman.ogeler)),
    ]);
    // Stopped or started again while subscribing: these listeners belong to nobody. · Abone olurken durduruldu ya da yeniden başlatıldı: bu dinleyiciler sahipsiz.
    if (tur !== this.#tur) {
      for (const kapat of abonelikler) kapat();
      return;
    }
    const gizlenince = () => document.hidden && this.taslaklariSakla();
    document.addEventListener("visibilitychange", gizlenince);
    this.#abonelikler = [...abonelikler, () => document.removeEventListener("visibilitychange", gizlenince)];
    if (kullaniciId && !ayniHesap) void this.#taslaklariYukle(kullaniciId);
    // The event may have fired before we subscribed, so ask once too. · Olay biz abone olmadan önce gelmiş olabilir; bir kez de isteriz.
    void esitlemeDurumuAl().then((d) => d && (this.esitleme = d)).catch(() => {});
    try {
      const mevcut = await odalariAl();
      if (!this.#tamListeGeldi && mevcut.length > 0) {
        const bekleyen = this.#bekleyenFarklar;
        this.#bekleyenFarklar = [];
        this.#gelenListe(mevcut);
        for (const f of bekleyen) this.#farkUygula(f, false);
      }
    } catch (e) {
      console.error(e);
    }
  }

  durdur(ayniHesap = false) {
    this.#tur++;
    if (this.#yazZamanlayici) clearTimeout(this.#yazZamanlayici);
    this.#yazZamanlayici = null;
    this.taslaklariSakla();
    this.#kullanici = "";
    this.#tamListeGeldi = false;
    this.#bekleyenFarklar = [];
    this.#yerelSon.clear();
    this.#suzKaynak = null;
    this.#suzOnbellek = {};
    this.onbellekten = false;
    for (const kapat of this.#abonelikler) kapat();
    this.#abonelikler = [];
    this.liste = [];
    this.ilkListeGeldi = false;
    if (!ayniHesap) {
      this.taslaklar = {};
      this.taslakBahisleri = {};
    }
    this.esitleme = { durum: "basliyor", mesaj: null };
  }
}

export const odalar = new Odalar();
